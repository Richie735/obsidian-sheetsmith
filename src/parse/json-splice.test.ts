import { describe, expect, it } from 'vitest';
import { CORE_REVISED, CORE_RULES, MY_TABLE } from '../test/compendium-example';
import { formsOf, sharedEnds } from '../test/json-forms';
import {
	appendElement,
	cutElement,
	elementsOf,
	insertElement,
	memberSpan,
	newJson,
	rootSpan,
	sameJson,
	Span,
	spliceValue,
} from './json-splice';

const BOOKS = { 'core rules': CORE_RULES, 'core rules, revised': CORE_REVISED, 'my table': MY_TABLE };

const entries = (text: string): Span => memberSpan(text, rootSpan(text), 'entries') as Span;
const element = (text: string, at: number): Span => elementsOf(text, entries(text))[at] as Span;
/** Change the whole of a small document. */
const changed = (text: string, now: unknown): string => spliceValue(text, rootSpan(text), now);

const CASES = Object.entries(BOOKS).flatMap(([book, value]) =>
	Object.entries(formsOf(value)).flatMap(([form, text]) =>
		value.entries.map((entry, at) => ({ book, form, text, at, entry: entry })),
	),
);

describe.each(CASES)('$book, $form, entry $at', ({ text, at, entry }) => {
	it('renames it and nothing else, and back', () => {
		const span = element(text, at);
		const after = spliceValue(text, span, { ...entry, name: 'Fog walk' });
		const name = memberSpan(text, span, 'name') as Span;
		expect(after).toBe(`${text.slice(0, name.start)}"Fog walk"${text.slice(name.end)}`);
		expect(spliceValue(after, element(after, at), entry)).toBe(text);
	});

	it('gives it a new key in one place, and takes it out again', () => {
		const span = element(text, at);
		const now = { ...entry, page: { from: 12 } };
		const after = spliceValue(text, span, now);
		expect((JSON.parse(after) as { entries: unknown[] }).entries[at]).toEqual(now);
		const { start, end } = sharedEnds(text, after);
		expect(start + end).toBe(text.length);
		expect(spliceValue(after, element(after, at), entry)).toBe(text);
	});

	it('takes it out and puts it back', () => {
		const out = cutElement(text, entries(text), at);
		if (out === null) throw new Error('nothing was cut');
		expect((JSON.parse(out.text) as { entries: unknown[] }).entries).not.toContainEqual(entry);
		expect(out.text.slice(0, out.at) + out.cut + out.text.slice(out.at)).toBe(text);
	});
});

describe('what is added follows what is there', () => {
	it.each(Object.entries(formsOf(MY_TABLE)))('%s', (_, text) => {
		const added = { id: 'fog-walk', kind: 'spell', name: 'Fog walk', fields: { level: 1, paths: ['Tide', 'Ash'] } };
		const after = appendElement(text, entries(text), added);
		expect((JSON.parse(after) as { entries: unknown[] }).entries).toEqual([...MY_TABLE.entries, added]);
		const lines = after.split(/\r\n|\n/);
		expect(after.replaceAll('\r\n', '').includes('\n')).toBe(!text.includes('\r\n') && text.includes('\n'));
		if (!text.includes('\n')) return expect(lines).toHaveLength(1);
		const indent = (key: string, from: string): string =>
			/^\s*/.exec(from.split(/\r?\n/).find((line) => line.includes(key)) ?? '')?.[0] ?? '';
		expect(indent('"Fog walk"', after)).toBe(indent('"Salt oath"', text));
	});

	it('lays the first entry of an empty list out by the file', () => {
		const text = '{\n\t"book": {},\n\t"entries": []\n}\n';
		expect(appendElement(text, entries(text), { id: 'a' })).toBe(
			'{\n\t"book": {},\n\t"entries": [\n\t\t{\n\t\t\t"id": "a"\n\t\t}\n\t]\n}\n',
		);
	});

	it('keeps an entry on one line where the others are', () => {
		const text = '{"entries": [\n  {"id": "a"},\n  {"id": "b"}\n]}';
		expect(appendElement(text, entries(text), { id: 'c' })).toBe(
			'{"entries": [\n  {"id": "a"},\n  {"id": "b"},\n  { "id": "c" }\n]}',
		);
	});
});

describe('one value', () => {
	it('changes the last of two equal keys, and takes both out', () => {
		const text = '{ "a": 1, "b": 2, "a": 3 }';
		expect(changed(text, { a: 4, b: 2 })).toBe('{ "a": 1, "b": 2, "a": 4 }');
		expect(changed(text, { b: 2 })).toBe('{ "b": 2 }');
	});

	it('keeps a number as it is spelled where it says the same', () => {
		expect(changed('{"a": 2.0, "b": 1e2, "c": 1}', { a: 2, b: 100, c: 5 })).toBe('{"a": 2.0, "b": 1e2, "c": 5}');
	});

	it.each([
		['{}', { a: 1 }, '{"a": 1}'],
		['{"a":1}', { a: 1, b: 2 }, '{"a":1,"b":2}'],
		['{ "a": 1 }', { a: 1, b: [] }, '{ "a": 1, "b": [] }'],
		['{\n  "a": 1\n}', {}, '{}'],
		['{\n  "a": {},\n  "b": 1\n}', { a: { c: 'd' }, b: 1 }, '{\n  "a": {\n    "c": "d"\n  },\n  "b": 1\n}'],
	])('%s to %j', (text, now, after) => {
		expect(changed(text, now)).toBe(after);
	});

	it('writes and passes over quotes, line breaks and brackets inside a text', () => {
		const text = '{"a": "a \\"}] \\\\", "b": 1}';
		expect(changed(text, { a: 'a "}] \\', b: 'x\n"y"\r\n' })).toBe('{"a": "a \\"}] \\\\", "b": "x\\n\\"y\\"\\r\\n"}');
	});

	it.each([
		['one line', '["a", "b", "c"]', '["a", "x", "c"]', '["a", "b", "c", "d"]', '["a", "c"]', '["z", "a", "b", "c"]'],
		[
			'several lines',
			'[\n\t"a",\n\t"b",\n\t"c"\n]',
			'[\n\t"a",\n\t"x",\n\t"c"\n]',
			'[\n\t"a",\n\t"b",\n\t"c",\n\t"d"\n]',
			'[\n\t"a",\n\t"c"\n]',
			'[\n\t"z",\n\t"a",\n\t"b",\n\t"c"\n]',
		],
	])('changes, adds to and takes from a list on %s', (_, text, one, more, fewer, before) => {
		expect(changed(text, ['a', 'x', 'c'])).toBe(one);
		expect(changed(text, ['a', 'b', 'c', 'd'])).toBe(more);
		expect(changed(text, ['a', 'c'])).toBe(fewer);
		expect(changed(text, ['z', 'a', 'b', 'c'])).toBe(before);
	});

	it('keeps every item that stays as it is spelled, whatever goes around it', () => {
		const text = '[{"n":1.0}, {"n":2.0},{"n":3.0} ,{"n":4.0}]';
		expect(changed(text, [{ n: 2 }, { n: 9 }, { n: 4 }, { n: 5 }])).toBe('[{"n":2.0},{"n":9} ,{"n":4.0}, {"n": 5}]');
		expect(changed(text, [{ n: 4 }])).toBe('[{"n":4.0}]');
		expect(changed(text, [{ n: 1 }])).toBe('[{"n":1.0}]');
	});

	it('writes no item over one with another id, however alike the two are', () => {
		const text = '[{ "id": "a",  "n": 2.0,  "text": "one", "name": "Same" }, 5]';
		const other = { id: 'b', n: 2, text: 'one', name: 'Same' };
		expect(changed(text, [other, 5])).toBe('[{ "id": "b", "n": 2, "text": "one", "name": "Same" }, 5]'.replace('{ ', '{').replace(' }', '}'));
		// With the id it has, it is that one, and keeps what it says as it is spelled.
		expect(changed(text, [{ ...other, id: 'a', name: 'New' }, 5])).toBe(text.replace('Same', 'New'));
	});

	it('changes nothing where nothing changed', () => {
		const text = ' { "b" : [ 1.0 ,2 ] , "a":null }\r\n';
		expect(changed(text, { a: null, b: [1, 2] })).toBe(text);
	});

	it('comes out right whatever is asked', () => {
		// Every pair of a set of awkward values, each way.
		const values: unknown[] = [
			{}, [], [1], ['a', 'b'], [{ a: 1 }, { b: 2 }], { a: [] }, { a: { b: { c: [1, { d: 2 }] } } },
			{ a: 1, b: 2, c: 3 }, { c: 3, d: 4 }, [[1], [2, 3]], [{ a: 1, x: 1 }, { b: 2 }, 'c'], null, 'text', 2.5,
		];
		for (const was of values) {
			for (const now of values) {
				for (const text of Object.values(formsOf(was))) {
					expect(JSON.parse(changed(text, now))).toEqual(now);
				}
			}
		}
	});
});

it('puts an element first, in the middle and last', () => {
	const text = '["a",  "b"]';
	const at = (after: number): string => insertElement(text, rootSpan(text), after, '"c"');
	expect([at(-1), at(0), at(1)]).toEqual(['["c",  "a",  "b"]', '["a",  "c",  "b"]', '["a",  "b",  "c"]']);
});

it('compares what two values say', () => {
	expect(sameJson({ a: 1, b: [2] }, { b: [2], a: 1 })).toBe(true);
	expect(sameJson({ a: undefined }, { b: 1 })).toBe(false);
	expect(sameJson([1, 2], [2, 1])).toBe(false);
	expect(sameJson({}, [])).toBe(false);
	expect(sameJson({}, null)).toBe(false);
});

it('writes a new file as the examples are written', () => {
	expect(newJson({ book: { id: 'a' }, entries: [{ id: 'b', fields: { paths: ['x', 'y'] }, modifiers: [{ change: 'c' }] }] }))
		.toBe(`{
  "book": {
    "id": "a"
  },
  "entries": [
    {
      "id": "b",
      "fields": {
        "paths": ["x", "y"]
      },
      "modifiers": [{ "change": "c" }]
    }
  ]
}
`);
});
