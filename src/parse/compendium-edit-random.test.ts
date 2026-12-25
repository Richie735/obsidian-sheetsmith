/*
 * Removals, changes and additions of one save, at random, over a file whose
 * numbers no parse gives back: everything nobody touched keeps its own characters
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 */

import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { chances } from '../test/chances';
import { changeEntry, changeKind, JsonObject, openBook, openSystem } from './compendium-edit';
import { TypedModifier, withTyped } from './compendium-typed';
import { heldFields, TypedField, withTypedKind } from './compendium-typed-kind';
import { keepsNumbers } from './json-spelling';
import { elementsOf, memberSpan, rootSpan, Span } from './json-splice';

const NUMBERS = ['2.0', '2', '1e2', '100', '0.10', '-0.0', '7'];

/** The text of each item of a list, found by the keys and places that lead to it. */
function itemsAt(text: string, ...way: readonly (string | number)[]): string[] {
	const list = way.reduce<Span>(
		(span, step) => (typeof step === 'string' ? memberSpan(text, span, step) : elementsOf(text, span)[step]) as Span,
		rootSpan(text),
	);
	return elementsOf(text, list).map(({ start, end }) => text.slice(start, end));
}

/** What no form shows: a number of twenty digits, and one spelled its own way. */
function unknownKeys(random: () => number, at: number): string {
	const digits = Array.from({ length: 17 }, () => Math.floor(random() * 10)).join('');
	const spelled = NUMBERS[Math.floor(random() * NUMBERS.length)] ?? '2.0';
	return `"ref": ${String(100 + at)}${digits}, "in": { "weight": ${spelled} }`;
}

const seeds = Array.from({ length: 300 }, (_, seed) => seed + 1);

describe('what nobody touched keeps every character', () => {
	it.each(seeds)('in the fields of a kind, %i', (seed) => {
		const random = chances(seed);
		const was = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, at) =>
			`{ "id": "f${at}", ${unknownKeys(random, at)}, "name": "Field ${at}", "type": "text" }`,
		);
		const text = `{ "system": { "id": "a", "name": "A" }, "kinds": [ { "id": "k", "fields": [ ${was.join(' ,  ')} ], "rate": 3.0 } ] }`;
		const open = openSystem(text, 'system.json');
		if (!open.ok) throw new Error(open.said);
		const fields: Record<string, TypedField> = {};
		const wanted = was.flatMap((one, at) => {
			const what = random();
			if (what < 0.35) fields[`f${at}`] = { removed: true };
			else if (what < 0.7) fields[`f${at}`] = { name: `New ${at}` };
			return what < 0.35 ? [] : [what < 0.7 ? one.replace(`Field ${at}`, `New ${at}`) : one];
		});
		const added = random() < 0.5 ? [{ tag: 't', name: 'More', type: 'number', filter: false } as const] : [];
		const now = withTypedKind(open.kinds[0] as JsonObject, { fields, added }, new Map([['t', 'more']]));
		const made = changeKind(open, 0, now);
		if (!made.ok) throw new Error(made.said);
		expect(itemsAt(made.text, 'kinds', 0, 'fields').slice(0, wanted.length)).toEqual(wanted);
		expect(heldFields(now)).toHaveLength(wanted.length + added.length);
		expect(made.text).toContain('"rate": 3.0');
	});

	it.each(seeds)('in the modifiers of an entry, %i', (seed) => {
		const random = chances(seed);
		const was = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, at) =>
			`{ ${random() < 0.7 ? `${unknownKeys(random, at)}, ` : ''}"change": "armor += ${at}", "applies": "always" }`,
		);
		const text = `{ "book": { "id": "b", "name": "B" }, "entries": [ { "id": "e", "modifiers": [ ${was.join(' ,  ')} ], "rate": 3.0 } ] }`;
		const open = openBook(text, 'b.json');
		if (!open.ok) throw new Error(open.said);
		const typed: TypedModifier[] = [];
		const wanted = was.flatMap((one, at) => {
			const what = random();
			if (what < 0.35) return [];
			const raw = JSON.parse(one) as unknown;
			typed.push(what < 0.7 ? { was: raw, typed: { change: `might += 1${at}`, applies: 'always' } } : { was: raw });
			return [what < 0.7 ? one.replace(`armor += ${at}`, `might += 1${at}`) : one];
		});
		if (random() < 0.5) typed.push({ typed: { change: 'speed += 1', applies: 'always' } });
		const made = changeEntry(open, 0, withTyped(open.entries[0] as JsonObject, { modifiers: typed }), typed.map(({ was }) => was));
		if (!made.ok) throw new Error(made.said);
		if (typed.length > 0) expect(itemsAt(made.text, 'entries', 0, 'modifiers').slice(0, wanted.length)).toEqual(wanted);
		expect(made.text).toContain('"rate": 3.0');
	});
});

/** A modifier as its file has it, with a number no form shows spelled as given, or none. */
const modifier = (change: string, applies: string, ref: string | null): string =>
	`{ "change": "${change}", "applies": "${applies}"${ref === null ? '' : `, "ref": ${ref}, "by": "x"`} }`;

/** Few enough that two often read the same, some of them spelled in other digits. */
const CHANGES = ['a += 1', 'b += 1', 'c += 1'];
const APPLIES = ['always', 'while on'] as const;
const REFS = ['12345678901234567891', '12345678901234567892', '2.0', '2', '100', null];

const entryOf = (modifiers: readonly string[]): string => `{ "book": { "id": "b" }, "entries": [ { "id": "e", "modifiers": [ ${modifiers.join(' ,  ')} ] } ] }`;

/** Save these rows over these modifiers, and answer the text of each that is there then, or null where it is refused. */
function savedOver(was: readonly string[], rows: readonly TypedModifier[]): string[] | null {
	const open = openBook(entryOf(was), 'b.json');
	if (!open.ok) throw new Error(open.said);
	const now = withTyped(open.entries[0] as JsonObject, { modifiers: rows });
	const made = changeEntry(open, 0, now, rows.map((row) => row.was));
	if (!made.ok) return null;
	expect((JSON.parse(made.text) as { entries: unknown[] }).entries[0]).toEqual(now);
	return rows.length === 0 ? [] : itemsAt(made.text, 'entries', 0, 'modifiers');
}

describe('a modifier is the one its row was read from, whatever it says now', () => {
	const read = (text: string): unknown => JSON.parse(text) as unknown;
	const one = <T>(random: () => number, of: readonly T[]): T => of[Math.floor(random() * of.length)] as T;

	it.each([
		[
			'one retyped to say what one taken out said',
			[modifier('a += 1', 'always', '100'), modifier('b += 1', 'while on', '12345678901234567891')],
			[{ at: 1, change: 'a += 1', applies: 'always' }],
			[modifier('a += 1', 'always', '12345678901234567891')],
		],
		[
			'one retyped, and a new one that says what it said',
			[modifier('a += 1', 'always', '2.0')],
			[{ at: 0, change: 'b += 1', applies: 'while on' }, { change: 'a += 1', applies: 'always' }],
			[modifier('b += 1', 'while on', '2.0'), '{"change": "a += 1", "applies": "always"}'],
		],
		[
			'the second of three, retyped to say what the first did, which is taken out',
			[modifier('a += 1', 'always', '100'), modifier('b += 1', 'while on', '2.0'), modifier('c += 1', 'always', '7')],
			[{ at: 1, change: 'a += 1', applies: 'always' }, { at: 2 }],
			[modifier('a += 1', 'always', '2.0'), modifier('c += 1', 'always', '7')],
		],
	] as const)('%s', (_, was, rows, wanted) => {
		const typed = rows.map((row): TypedModifier => ({
			...('at' in row ? { was: read(was[row.at] as string) } : {}),
			...('change' in row ? { typed: { change: row.change, applies: row.applies } } : {}),
		}));
		expect(savedOver(was, typed)).toEqual(wanted);
	});

	it.each(Array.from({ length: Number(env.ORIGINS ?? 1500) }, (_, seed) => seed + 1 + Number(env.FROM ?? 0)))('at random, %i', (seed) => {
		const random = chances(seed);
		const some = (): string => modifier(one(random, CHANGES), one(random, APPLIES), one(random, REFS));
		const was = Array.from({ length: 1 + Math.floor(random() * 4) }, some);
		if (random() < 0.2) {
			// "Use these": the original's in place of all of them. What is there already stays as it is written.
			const theirs = Array.from({ length: 1 + Math.floor(random() * 4) }, some);
			const made = savedOver(was, theirs.map((text) => ({ was: read(text) })));
			for (const text of made ?? []) {
				const reads = (held: string): boolean => JSON.stringify(read(held)) === JSON.stringify(read(text));
				const same = was.filter(reads);
				if (same.length >= theirs.filter(reads).length) expect(same).toContain(text);
			}
			return;
		}
		const wanted: string[] = [];
		const rows = was.flatMap((text): TypedModifier[] => {
			const what = random();
			if (what < 0.35) return [];
			const [change, applies] = [one(random, CHANGES), one(random, APPLIES)];
			wanted.push(what < 0.7 ? text.replace(/"change": "[^"]*", "applies": "[^"]*"/, `"change": "${change}", "applies": "${applies}"`) : text);
			return [what < 0.7 ? { was: read(text), typed: { change, applies } } : { was: read(text) }];
		});
		while (random() < 0.3) rows.push({ typed: { change: one(random, CHANGES), applies: one(random, APPLIES) } });
		const made = savedOver(was, rows);
		// Every way the file's could have come to these rows: refused where they differ in their characters, and only there.
		const ways = Array.from({ length: 2 ** was.length }, (_, kept) => was.filter((__, at) => (kept >> at) % 2 === 1)).filter(
			(left) => JSON.stringify(left.map(read)) === JSON.stringify(rows.flatMap((row) => (row.was === undefined ? [] : [row.was]))),
		);
		expect(made === null).toBe(new Set(ways.map((left) => left.join())).size > 1);
		if (made !== null) {
			expect(made.slice(0, wanted.length)).toEqual(wanted);
			expect(made).toHaveLength(rows.length);
		}
	});

	it('keeps its numbers where the file says another change by now', () => {
		const row = { was: read(modifier('a += 1', 'always', '12345678901234567891')), typed: { change: 'c += 1', applies: 'always' } } as const;
		const file = [modifier('b += 1', 'always', '100'), modifier('a += 9', 'always', '12345678901234567891')];
		expect(savedOver(file, [row])).toEqual([modifier('c += 1', 'always', '12345678901234567891')]);
		// Either of two, and their digits differ.
		expect(savedOver([...file, modifier('a += 8', 'always', '12345678901234567892')], [row])).toBeNull();
	});

	it('is refused where one of two that read the same went, and their numbers differ', () => {
		const twins = ['12345678901234567891', '12345678901234567892'].map((ref) => modifier('a += 1', 'always', ref));
		expect(savedOver(twins, [{ was: read(twins[0] as string) }])).toBeNull();
		expect(savedOver([twins[0] as string, twins[0] as string], [{ was: read(twins[0] as string) }])).toEqual([twins[0]]);
	});

	it('is as it is written in a new place, where the original\'s come in another order', () => {
		const was = [modifier('a += 1', 'always', '1e2'), modifier('b += 1', 'always', '12345678901234567891')];
		const theirs = [...was].reverse();
		expect(savedOver(was, theirs.map((text) => ({ was: read(text) })))).toEqual(theirs);
	});
});

describe('the check on what a change wrote', () => {
	const FIELDS = '{ "a": [ { "id": "x", "n": 1.0 }, { "id": "y", "ref": 12345678901234567890 } ], "b": 2.0 }';

	it.each([
		['a number of another member printed again', '{ "a": [ { "id": "x", "n": 1.0 }, { "id": "y", "ref": 12345678901234567890 } ], "b": 2 }'],
		['one in an item that changed', '{ "a": [ { "id": "y", "ref": 12345678901234567000, "m": 1 } ], "b": 2.0 }'],
		['one in an item that did not', '{ "a": [ { "id": "x", "n": 1 }, { "id": "y", "ref": 12345678901234567890 } ], "b": 2.0 }'],
	])('sees %s', (_, now) => {
		expect(keepsNumbers(FIELDS, now)).toBe(false);
	});

	it('lets a number be changed, added and taken out', () => {
		expect(keepsNumbers(FIELDS, '{ "a": [ { "id": "x", "n": 5 }, { "id": "z", "n": 2 } ], "b": 1, "c": 2 }')).toBe(true);
		expect(keepsNumbers('[2.0, "2.0", 3]', '["2.0", 3, 4]')).toBe(true);
		expect(keepsNumbers('[2.0, 3]', '[2, 3]')).toBe(false);
	});

	it.each([
		['two in the place of one, with its number written plainly', '[{ "change": "a", "n": 2.0 }]', [{ change: 'b', n: 2 }, { change: 'c', n: 2 }]],
		['three in the place of two', '[{ "change": "a", "n": 2.0 }, { "change": "b", "n": 2.0 }]', [{ change: 'c', n: 2 }, { change: 'd', n: 2 }, { change: 'e', n: 2 }]],
	])('lets modifiers be replaced by %s', (_, was, modifiers) => {
		const open = openBook(`{ "book": { "id": "b" }, "entries": [ { "id": "e", "modifiers": ${was} } ] }`, 'b.json');
		if (!open.ok) throw new Error(open.said);
		const made = changeEntry(open, 0, { id: 'e', modifiers });
		if (!made.ok) throw new Error(made.said);
		// The ones written over keep it as it was, and only what is new is plain.
		expect(made.text.split('"n": 2.0')).toHaveLength(was.split('2.0').length);
	});

	it('pairs an item with one other at most, whichever comes first', () => {
		expect(keepsNumbers('[{ "a": 1, "n": 2.0 }]', '[{ "a": 2, "n": 2 }, { "a": 3, "n": 2.0 }]')).toBe(true);
		expect(keepsNumbers('[{ "a": 1, "n": 2.0 }]', '[{ "a": 2, "n": 2 }]')).toBe(false);
		expect(keepsNumbers('[{ "id": "x", "n": 2 }]', '[{ "id": "x", "n": 2.0 }, { "id": "x", "n": 2 }]')).toBe(true);
	});

	it('holds an item to the one it is known to be', () => {
		const was = '{ "a": [{ "n": 100 }, { "n": 12345678901234567891 }] }';
		const now = '{ "a": [{ "n": 12345678901234567000 }] }';
		expect(keepsNumbers(was, now, { way: ['a'], from: [1] })).toBe(false);
		expect(keepsNumbers(was, now, { way: ['a'], from: [-1] })).toBe(true);
	});

	it('refuses a splice that says the same in other digits', () => {
		const open = openBook('{ "book": { "id": "b" }, "entries": [ { "id": "e", "ref": 2.0 } ] }', 'b.json');
		if (!open.ok) throw new Error(open.said);
		const made = changeEntry(open, 0, { id: 'e', ref: 2, name: 'E' }, null, (text) => text.replace('"ref": 2.0', '"ref": 2, "name": "E"'));
		expect(made.ok).toBe(false);
	});
});
