import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { formsOf, sharedEnds } from '../test/json-forms';
import { BYTE_ORDER_MARK, entryIndex } from './compendium';
import {
	addEntry,
	changeEntry,
	fingerprint,
	holdsId,
	JsonObject,
	newBookText,
	openBook,
	OpenedBook,
	putEntryBack,
	removeEntry,
} from './compendium-edit';

type Loose = Record<string, unknown>;

function opened(text: string, file = 'homebrew/my-table.json'): OpenedBook {
	const open = openBook(text, file);
	if (!open.ok) throw new Error(open.said);
	return open;
}

function text(result: { ok: true; text: string } | { ok: false; said: string }): string {
	if (!result.ok) throw new Error(result.said);
	return result.text;
}

/** An entry as a hand leaves one: a number spelled its own way, and more than any field shows. */
const HAND = `{
	"book": { "id": "my-table", "name": "My table" },
	"note": "mine",
	"entries": [
		{ "id": "first", "kind": "knack", "name": "First", "fields": { "rank": 1.0 } },
		{
			"id": "long-tide-step",
			"page": 12,
			"kind": "spell",
			"name": "Tide step, the long way",
			"fields": { "level": 2.0, "mood": "grim", "range": "40 paces" },
			"modifiers": [
				{ "why": "salt", "change": "armor  +=  2", "applies": "always" },
				{ "change": "might += 1", "applies": "while on" }
			]
		}
	]
}`;
const LONG = (JSON.parse(HAND) as { entries: [Loose, Loose] }).entries[1];
const FIELDS = LONG.fields as Loose;
const MODIFIERS = LONG.modifiers as [Loose, Loose];

describe('changing one entry', () => {
	it('changes one value and no other byte, with everything no field shows kept', () => {
		const now = { ...LONG, fields: { ...FIELDS, range: '60 paces' } };
		expect(text(changeEntry(opened(HAND), 1, now))).toBe(HAND.replace('40 paces', '60 paces'));
	});

	it("keeps a modifier's unknown key when its amount changes, and the other whole", () => {
		const now = { ...LONG, modifiers: [{ ...MODIFIERS[0], change: 'armor += 3' }, MODIFIERS[1]] };
		expect(text(changeEntry(opened(HAND), 1, now))).toBe(HAND.replace('armor  +=  2', 'armor += 3'));
	});

	it('takes an emptied field out, and both where it is written twice', () => {
		const twice = HAND.replace('"mood": "grim"', '"mood": "grim", "range": "5 paces"');
		const now = { ...LONG, fields: { level: 2, mood: 'grim' } };
		expect(text(changeEntry(opened(twice), 1, now))).toBe(HAND.replace(', "range": "40 paces"', ''));
	});

	it('changes the last of a key written twice, as that is the one read', () => {
		const twice = HAND.replace('"mood": "grim"', '"range": "5 paces", "mood": "grim"');
		const now = { ...LONG, fields: { ...FIELDS, range: '60 paces' } };
		expect(text(changeEntry(opened(twice), 1, now))).toBe(twice.replace('40 paces', '60 paces'));
	});

	it('changes the first of two entries with one id, the one the reader uses', () => {
		const kinds = EMBERFALL_SYSTEM.kinds as never;
		const same = { ...LONG, name: 'Another' };
		const entries = [{ id: 'long-tide-step' }, LONG, same];
		expect(entryIndex(entries, 'LONG-tide-step', kinds)).toBe(1);
		expect(entryIndex(entries, 'fog-walk', kinds)).toBe(-1);
	});

	it('refuses a result that differs in anything else', () => {
		const wrong = changeEntry(opened(HAND), 1, { ...LONG, name: 'New' }, null, undefined, (whole) =>
			whole.replace('Tide step, the long way', 'New').replace('"mine"', '"yours"'),
		);
		expect(wrong).toEqual({
			ok: false,
			said: 'homebrew/my-table.json could not be changed without changing something else in it, so it was left as it is. Make this change in a text editor.',
		});
		expect(changeEntry(opened(HAND), 1, LONG, null, undefined, () => '{').ok).toBe(false);
	});
});

describe.each(Object.entries(formsOf(MY_TABLE)))('%s', (_, form) => {
	it.each([
		['with a byte order mark', BYTE_ORDER_MARK],
		['with none', ''],
	])('changes, adds, deletes and puts back, %s', (__, mark) => {
		const whole = mark + form;
		const open = opened(whole);
		const [first, last] = open.entries as [JsonObject, JsonObject];

		const renamed = text(changeEntry(open, 0, { ...first, name: 'Fog walk' }));
		expect(renamed).toBe(whole.replace('Tide step, the long way', 'Fog walk'));
		expect(text(changeEntry(opened(renamed), 0, first))).toBe(whole);

		const more = text(addEntry(open, { id: 'fog-walk', kind: 'spell', name: 'Fog walk' }));
		const shared = sharedEnds(whole, more);
		expect(shared.start + shared.end).toBe(whole.length);
		expect(more.lastIndexOf(BYTE_ORDER_MARK)).toBe(mark === '' ? -1 : 0);

		for (const at of [0, 1]) {
			const gone = removeEntry(open, at);
			if (!gone.ok) throw new Error(gone.said);
			expect(gone.text.startsWith(mark)).toBe(true);
			expect(opened(gone.text).entries).toEqual([at === 0 ? last : first]);
			expect(text(putEntryBack(opened(gone.text), gone.cut))).toBe(whole);
		}
	});
});

describe('putting back', () => {
	const cutAt = (at: number, from = HAND) => {
		const gone = removeEntry(opened(from), at);
		if (!gone.ok) throw new Error(gone.said);
		return gone;
	};
	const names = (whole: string): string[] =>
		(opened(whole).entries as { name: string }[]).map(({ name }) => name);

	it('goes back after the entry it followed once the file has changed', () => {
		const three = text(addEntry(opened(HAND), { id: 'third', kind: 'knack', name: 'Third' }));
		const gone = cutAt(1, three);
		const changed = gone.text.replace('"mine"', '"ours"');
		const back = text(putEntryBack(opened(changed), gone.cut));
		expect(names(back)).toEqual(['First', 'Tide step, the long way', 'Third']);
		expect(back).toContain(gone.cut.element);
		expect(back).toContain('"ours"');
	});

	it('goes last where that one is gone, and first where it was first', () => {
		const { text: left, cut } = cutAt(1);
		expect(names(text(putEntryBack(opened(left.replace('"first"', '"other"')), cut)))).toEqual([
			'First',
			'Tide step, the long way',
		]);
		const first = cutAt(0);
		expect(names(text(putEntryBack(opened(first.text.replace('"mine"', '"ours"')), first.cut)))).toEqual([
			'First',
			'Tide step, the long way',
		]);
	});

	it('restores the only entry, and one beside another with the same id', () => {
		const only = '{ "book": { "id": "b" }, "entries": [ { "id": "a", "n": 1.0 } ] }';
		const gone = cutAt(0, only);
		expect(gone.text).toBe('{ "book": { "id": "b" }, "entries": [] }');
		expect(text(putEntryBack(opened(gone.text), gone.cut))).toBe(only);
		const twins = '{"book":{"id":"b"},"entries":[{"id":"a"},{"id":"a","n":2},{"id":"c"}]}';
		const twin = cutAt(1, twins);
		expect(text(putEntryBack(opened(twin.text), twin.cut))).toBe(twins);
		const last = cutAt(2, twins);
		expect(text(putEntryBack(opened(last.text), last.cut))).toBe(twins);
	});

	it('restores each of two that say the same with a number spelled two ways, the file changed or not', () => {
		for (const twins of ['2.0,"b":[1.0]},{"id":"a","n":2,"b":[1]}', '2,"b":[1]},{"id":"a","n":2.0,"b":[1.0]}']) {
			const whole = `{"book":{"id":"b"},"entries":[{"id":"a","n":${twins}]}`;
			for (const at of [0, 1]) {
				const gone = cutAt(at, whole);
				expect(text(putEntryBack(opened(gone.text), gone.cut))).toBe(whole);
				const changed = gone.text.replace('{"id":"b"}', '{"id":"b","name":"B"}');
				expect(text(putEntryBack(opened(changed), gone.cut))).toContain(gone.cut.element);
			}
		}
	});
});

describe('a file that is not written', () => {
	it.each([
		[
			'{\n  "book":',
			'broken.json is not valid JSON at line 2. Fix it there in a text editor, then try again.',
		],
		[
			'{ "entries": [] }',
			'broken.json names no book. Give it "book": { "id": "…", "name": "…" } in a text editor, then try again.',
		],
		['[]', 'broken.json names no book. Give it "book": { "id": "…", "name": "…" } in a text editor, then try again.'],
		[
			'{ "book": { "id": "a" }, "entries": {} }',
			'broken.json has no "entries" list. Give it one in a text editor, then try again.',
		],
		['{ "book": { "id": "a" } }', 'broken.json has no "entries" list. Give it one in a text editor, then try again.'],
	])('%j', (whole, said) => {
		expect(openBook(whole, 'broken.json')).toEqual({ ok: false, said });
		expect(openBook(BYTE_ORDER_MARK + whole, 'broken.json')).toEqual({ ok: false, said });
	});

	it('is never one that only holds a � the author typed', () => {
		const typed = HAND.replace('grim', 'gr\ufffdm');
		const now = { ...LONG, fields: { ...FIELDS, mood: 'gr\ufffdm', range: '60 paces' } };
		expect(text(changeEntry(opened(typed), 1, now))).toBe(typed.replace('40 paces', '60 paces'));
	});
});

it('writes a new book with its first entry', () => {
	const entry = { id: 'fog-walk', kind: 'spell', name: 'Fog walk' };
	const made = opened(newBookText({ id: 'homebrew', name: 'Homebrew' }, entry));
	expect(made.root).toEqual({ book: { id: 'homebrew', name: 'Homebrew' }, entries: [entry] });
	expect(newBookText({ id: 'b', name: 'B', updates: 'a' }, entry)).toContain('"updates": "a"');
});

it('knows an id in an entry the reader leaves out', () => {
	const open = opened('{"book":{"id":"b"},"entries":[{"id":"Fog-walk"},3]}');
	expect(holdsId(open, 'fog-WALK')).toBe(true);
	expect(holdsId(open, 'fog')).toBe(false);
});

it('tells two texts apart', () => {
	expect(fingerprint('a b')).toBe(fingerprint('a b'));
	expect(fingerprint('a b')).not.toBe(fingerprint('b a'));
});
