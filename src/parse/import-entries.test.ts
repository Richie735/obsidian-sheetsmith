import { describe, expect, it } from 'vitest';
import { listOf, SPELLS, SPELLS_NEXT, textOf } from '../test/import-example';
import type { JsonObject } from './compendium-edit';
import { EntryMatch, makeEntries, MadeEntry, mergeEntries, MergedEntries } from './import-entries';
import { idPlace } from './import-ids';
import { filledFields, matchNew } from './import-match';
import { rowsOf } from './import-rows';
import { newJson, Spelling } from './json-splice';

/** The match a first import of a list would make. */
function matched(value: unknown): EntryMatch {
	const { items, name } = listOf(value);
	const id = idPlace(items, name ?? []);
	const rows = rowsOf(items, name);
	return { kind: 'spell', name: name ?? [], id, filled: filledFields(rows, matchNew(rows, id), null, items.length) };
}
const asBook = (made: readonly MadeEntry[]): JsonObject[] => made.map(({ id, name, fields }) => ({ id, kind: 'spell', name, fields }));
const counts = ({ added, changed, gone }: MergedEntries): unknown => [added, changed, gone];

const match = matched(SPELLS);
const first = makeEntries(listOf(SPELLS).items, match);
const book = asBook(first.entries);
const update = (value: unknown, was: readonly unknown[] = book, remove = false, own = match, spelled?: Spelling): MergedEntries =>
	mergeEntries({ entries: was, spelled }, makeEntries(listOf(value).items, own, was).entries, own, remove);

describe('makeEntries', () => {
	it('makes one of each record that has a name, its empty values left out', () => {
		expect(first.entries).toHaveLength(12);
		expect(first.entries[1]).toMatchObject({
			id: 'lantern-ward',
			name: 'Lantern ward',
			fields: { level: 1, 'casting-time': '1 action', school: 'Ash', price: 2.5, ritual: 'no' },
			spelled: { price: '2.50' },
		});
		const some = makeEntries(listOf([...SPELLS, { name: ' ', level: 1 }, { ...SPELLS[0], index: 'x', name: 'Bare\n spell', level: '' }]).items, match);
		expect(some.nameless).toBe(1);
		expect(some.entries.at(-1)?.name).toBe('Bare spell');
		expect(some.entries.at(-1)?.fields).not.toHaveProperty('level');
	});

	it('leaves a value that does not fit out of its entry, and says whose', () => {
		const wrong = SPELLS.map((one, at) => (at < 5 ? { ...one, level: '4th-level' } : one));
		const made = makeEntries(listOf(wrong).items, match);
		expect([...made.unfit.values()]).toEqual([{ count: 5, of: 12, names: ['Ember lash', 'Lantern ward', 'Tide step'] }]);
		expect(made.entries).toHaveLength(12);
		expect(made.entries[0]?.fields).not.toHaveProperty('level');
	});

	it('counts one written twice once, and numbers two that differ', () => {
		const [lash] = SPELLS;
		const made = makeEntries(listOf([...SPELLS, lash, { ...lash, level: 9 }]).items, match);
		expect([made.entries.length, made.repeats, made.numbered]).toEqual([13, 1, 1]);
		expect(made.entries.at(-1)?.id).toBe('ember-lash-2');
	});
});

describe('mergeEntries', () => {
	it('counts what is new, changed and gone', () => {
		expect(counts(update(SPELLS_NEXT))).toEqual([1, 3, ['Undertow']]);
	});

	it('finds nothing to change in the same file, whatever its order, repeats included', () => {
		const twice = [...SPELLS, { ...SPELLS[0], level: 9 }, { ...SPELLS[0], level: 8 }];
		const was = asBook(makeEntries(listOf(twice).items, match).entries);
		expect(was).toHaveLength(14);
		expect(counts(update([...twice].reverse(), was))).toEqual([0, 0, []]);
	});

	it('adds one put in front, by its name, and changes no other', () => {
		const numbered = SPELLS.map(({ index: _, ...rest }, at) => ({ id: at + 1, ...rest }));
		const own = matched(numbered);
		expect(own.id).toEqual(['name']);
		const front = [{ ...numbered[0], name: 'Put in front' }, ...numbered].map((one, at) => ({ ...one, id: at + 1 }));
		const was = asBook(makeEntries(listOf(numbered).items, own).entries);
		expect(counts(update(front, was, false, own))).toEqual([1, 0, []]);
		// What the numbers would have done, chosen by hand.
		const byNumber = { ...own, id: ['id'] };
		const wrong = asBook(makeEntries(listOf(numbered).items, byNumber).entries);
		expect(wrong[0]?.id).toBe('1');
		expect(counts(update(front, wrong, false, byNumber))).toEqual([1, 12, []]);
	});

	it('adds one put in front of wrapped records with a numbered pk, and changes no other', () => {
		const wrapped = (list: readonly object[]): object[] => list.map((fields, at) => ({ model: 'spell', pk: at + 1, fields }));
		const bare = SPELLS.map(({ index: _, ...rest }) => rest);
		const own = matched(wrapped(bare));
		expect(own.id).toEqual(['fields', 'name']);
		const was = asBook(makeEntries(listOf(wrapped(bare)).items, own).entries);
		expect(was).toHaveLength(12);
		expect(counts(update(wrapped([{ ...bare[0], name: 'Put in front' }, ...bare]), was, false, own))).toEqual([1, 0, []]);
	});

	it('finds each of a name by what was filled last time, and not by a field that is only now', () => {
		const aid = (level: number, more: object = {}): object => ({ name: 'Aid', level, ...more });
		const own = matched([aid(1), aid(2)]);
		const was = asBook(makeEntries(listOf([aid(1), aid(2)]).items, own).entries);
		const next = [aid(7, { school: 'New' }), aid(1, { school: 'Ash' }), aid(2, { school: 'Salt' })];
		const more = { ...matched(next), last: ['level'] };
		const made = makeEntries(listOf(next).items, more, was);
		expect(made.entries.map(({ id, fields }) => [id, fields.level])).toEqual([['aid-3', 7], ['aid', 1], ['aid-2', 2]]);
		// What is new still tells two of them apart.
		const two = makeEntries(listOf([aid(1, { school: 'Ash' }), aid(1, { school: 'Salt' })]).items, more, was);
		expect(two.entries.map(({ id }) => id)).toEqual(['aid', 'aid-2']);
	});

	it('keeps all an import does not write, and drops a value the file dropped', () => {
		const mine = { id: 'ember-lash', kind: 'spell', name: 'Old', replaces: 'core-rules/ember-lash', note: 'mine', fields: { price: 3, level: 0, mishap: 'Kept' }, modifiers: [{ change: 'armor += 2', applies: 'always' }] };
		const { price: _, ...rest } = SPELLS[0] as Record<string, unknown>;
		const [entry] = update([rest, ...SPELLS.slice(1)], [mine, ...book.slice(1)]).entries as JsonObject[];
		expect(entry).toMatchObject({ id: 'ember-lash', name: 'Ember lash', replaces: mine.replaces, note: 'mine', modifiers: mine.modifiers });
		expect(entry?.fields).toMatchObject({ level: 0, mishap: 'Kept' });
		expect(entry?.fields).not.toHaveProperty('price');
	});

	it('keeps each entry where it was, the new ones after them', () => {
		const ids = (update(SPELLS_NEXT).entries as JsonObject[]).map(({ id }) => id);
		expect(ids).toEqual([...book.map(({ id }) => id), 'lamp-oil']);
	});

	it('takes out what the file lacks only when told to', () => {
		expect((update(SPELLS_NEXT, book, true).entries as JsonObject[]).map(({ id }) => id)).not.toContain('undertow');
		expect((update(SPELLS_NEXT).entries as JsonObject[]).map(({ id }) => id)).toContain('undertow');
	});

	it('leaves an entry of another kind alone, and never takes its id', () => {
		const knack = { id: 'lamp-oil', kind: 'knack', name: 'Lamp oil' };
		const merged = update(SPELLS_NEXT, [...book, knack], true);
		expect(merged.gone).toEqual(['Undertow']);
		expect(merged.entries).toContainEqual(knack);
		expect((merged.entries as JsonObject[]).at(-1)?.id).toBe('lamp-oil-2');
	});

	it('spells every number as the file, or the book, has it', () => {
		const was = [...book, { id: 'mine', kind: 'spell', name: 'Mine', fields: { cost: Number('12345678901234567890') } }];
		const { entries, spelled } = update(SPELLS, was, false, match, { 12: { fields: { cost: '12345678901234567890' } }, 0: { fields: { price: '0.0' }, page: '1.0' } });
		const text = newJson({ entries }, { entries: spelled });
		expect(textOf(SPELLS)).toContain('"price": 2.50');
		expect(text).toContain('"price": 2.50');
		expect(text).toContain('12345678901234567890');
		expect(text).not.toContain('0.0');
	});

	it('writes no fields where there are none', () => {
		const { entries } = mergeEntries({ entries: [], spelled: undefined }, [{ id: 'a', name: 'A', fields: {}, spelled: {} }], match, false);
		expect(entries).toEqual([{ id: 'a', kind: 'spell', name: 'A' }]);
	});
});
