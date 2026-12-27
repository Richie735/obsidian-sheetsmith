import { describe, expect, it } from 'vitest';
import { idPlace, idPlaces, idsFor, idText, Numbered, onlyNumbers, Unnumbered } from './import-ids';
import type { SourceValue } from './import-value';

const records = (...all: unknown[]): SourceValue[] => all.map((value) => ({ value, spelled: undefined }));
const NAMES = ['Ember lash', 'Lantern ward', 'Tide step'];
const keyed = (key: string, ids: readonly unknown[]): SourceValue[] => records(...NAMES.map((name, at) => ({ name, [key]: ids[at] })));

describe('idPlace', () => {
	it.each(['id', '_id', 'index', 'slug', 'key', 'pk', 'uuid'])('takes %s where it tells every entry apart', (key) => {
		expect(idPlace(keyed(key, ['a', 'b', 'c']), ['name'])).toEqual([key]);
	});

	it('takes the first that serves, and else the name', () => {
		expect(idPlace(records({ name: 'A', index: 'x', slug: 'a' }, { name: 'B', index: 'x', slug: 'b' }), ['name'])).toEqual(['slug']);
		expect(idPlace(keyed('id', ['a', 'b', undefined]), ['name'])).toEqual(['name']);
		expect(idPlace(keyed('id', ['a', 'A', 'c']), ['name'])).toEqual(['name']);
	});

	it.each([
		['numbers', [1, 2, 3]],
		['text', ['1', '2', '3']],
	])('passes over ids that are only whole numbers, as %s', (_, ids) => {
		expect(idPlace(keyed('id', ids), ['name'])).toEqual(['name']);
		expect(onlyNumbers(keyed('id', ids), ['id'])).toBe(true);
	});

	it('passes over whole numbers that are spelled with a point', () => {
		const pointed = NAMES.map((name, at) => ({ value: { name, id: at + 1 }, spelled: { id: `${at + 1}.0` } }));
		expect(idPlace(pointed, ['name'])).toEqual(['name']);
		expect(onlyNumbers(pointed, ['id'])).toBe(true);
		expect(onlyNumbers(keyed('id', ['1.0', '2.50', '3']), ['id'])).toBe(false);
	});

	it('takes one where a single value is anything else', () => {
		expect(idPlace(keyed('id', [1, 2, '3b']), ['name'])).toEqual(['id']);
	});

	it('looks beside a wrapper and then in it, past numbers on either side', () => {
		const wrapped = (more: (at: number) => object): SourceValue[] =>
			records(...NAMES.map((name, at) => ({ pk: at + 1, fields: { name, ...more(at) } })));
		expect(idPlace(wrapped((at) => ({ uuid: `u${at}` })), ['fields', 'name'])).toEqual(['fields', 'uuid']);
		expect(idPlace(wrapped(() => ({})), ['fields', 'name'])).toEqual(['fields', 'name']);
	});

	it('offers the name and every place no two share', () => {
		const all = records({ name: 'A', id: 1, code: 'x', same: 'y' }, { name: 'B', id: 2, code: 'z', same: 'y' });
		expect(idPlaces(all, ['name'])).toEqual([['name'], ['id'], ['code']]);
	});

	it('reads a number by its own characters', () => {
		const long = { value: { id: Number('12345678901234567890') }, spelled: { id: '12345678901234567890' } };
		expect(idText(long, ['id'])).toBe('12345678901234567890');
	});
});

const entry = (name: string, content = name, said = ''): Unnumbered => ({ said, name, content });
const held = (id: string, content: string, name = 'Aid'): Numbered => ({ id, name, content });
const ids = (all: readonly Unnumbered[], were: readonly Numbered[] = [], taken: readonly string[] = []): readonly (string | null)[] => idsFor(all, 'spell', were, taken).ids;

describe('idsFor', () => {
	it('keeps an id that can be one, and makes one of anything else', () => {
		expect(ids([entry('A', 'A', 'Ember_Lash'), entry('B', 'B', 'classic/moves/swear'), entry('Fire & ice', 'C'), entry('?!', 'D')])).toEqual([
			'Ember_Lash',
			'classic-moves-swear',
			'fire-ice',
			'spell',
		]);
	});

	it.each([
		['__proto__', 'proto'],
		['constructor', 'constructor'],
		['../../x/con', 'x-con'],
	])('makes a safe id of %s', (said, id) => {
		expect(ids([entry('A', 'A', said)])).toEqual([id]);
	});

	it('keeps one of two that say the same, and numbers two that do not', () => {
		expect(idsFor([entry('Aid', '1'), entry('Aid', '1'), entry('AID', '2'), entry('Aid', '3', 'Aid-2')], 'spell')).toEqual({ ids: ['aid', null, 'aid-3', 'Aid-2'], numbered: 1 });
	});

	it('finds each of its name again by what it says, whatever the order', () => {
		const were = [held('aid', 'one'), held('aid-2', 'two'), held('aid-3', 'three')];
		expect(ids([entry('Aid', 'three'), entry('Aid', 'one'), entry('Aid', 'two')], were)).toEqual(['aid-3', 'aid', 'aid-2']);
	});

	it('gives one put in front a number of its own', () => {
		const were = [held('aid', 'one'), held('aid-2', 'two')];
		expect(ids([entry('Aid', 'new'), entry('Aid', 'one'), entry('Aid', 'two')], were)).toEqual(['aid-3', 'aid', 'aid-2']);
	});

	it('takes the rest by their order', () => {
		const were = [held('aid', 'one'), held('aid-2', 'two')];
		expect(ids([entry('Aid', 'one, changed'), entry('Aid', 'two')], were)).toEqual(['aid', 'aid-2']);
		expect(ids([entry('Aid', 'one, changed')], were)).toEqual(['aid']);
	});

	it('leaves one its number once its namesake is gone, or where another kind has the plain id', () => {
		expect(ids([entry('Aid', 'two, changed')], [held('aid-2', 'two')])).toEqual(['aid-2']);
		expect(ids([entry('Lamp oil', 'changed')], [held('lamp-oil-2', 'one', 'Lamp oil')], ['lamp-oil'])).toEqual(['lamp-oil-2']);
		expect(ids([entry('Lamp oil', 'changed', 'oil')], [held('oil-2', 'one', 'Lamp oil')], ['oil'])).toEqual(['oil-2']);
	});

	it('takes no number from an entry that only ends in one', () => {
		expect(ids([entry('Level')], [held('level-2', 'x', 'Level 2')])).toEqual(['level']);
		expect(ids([entry('Rune')], [held('rune-2', 'x', 'Something else')])).toEqual(['rune']);
		// By a key of the file, "aid-2" may be what the file called it.
		expect(ids([entry('Aid', 'new', 'aid')], [held('aid-2', 'x')])).toEqual(['aid']);
	});

	it('never takes an id of the book that is not its to match', () => {
		expect(ids([entry('Aid')], [], ['Aid', 'aid-2'])).toEqual(['aid-3']);
	});

	it('spells an id as the book does', () => {
		expect(ids([entry('Aid', 'x', 'AID')], [held('Aid', 'x')])).toEqual(['Aid']);
	});
});
