import { describe, expect, it } from 'vitest';
import { findLists, FoundList, Lists, namePlaces } from './import-lists';

const LASH = { index: 'ember-lash', name: 'Ember lash', text: 'A whip of sparks strikes one foe you can see.' };
const WARD = { index: 'lantern-ward', name: 'Lantern ward', text: 'A pane of warm light hangs between you and harm.' };

function found(lists: Lists): Lists & { state: 'found' } {
	if (lists.state !== 'found') throw new Error(lists.state);
	return lists;
}
const only = (root: unknown): FoundList => {
	const { lists } = found(findLists(root));
	expect(lists).toHaveLength(1);
	return lists[0] as FoundList;
};

/** The same records with their name under another key. */
const called = (key: string, ...records: { name: string }[]): unknown[] =>
	records.map(({ name, ...rest }) => ({ ...rest, [key]: name }));

describe('findLists', () => {
	it.each([
		['the root', [LASH, WARD], []],
		['a key', { count: 2, results: [LASH, WARD] }, ['results']],
		['three keys', { data: { book: { spells: [LASH, WARD] } } }, ['data', 'book', 'spells']],
	])('finds a list at %s', (_, root, at) => {
		expect(only(root)).toMatchObject({ at, name: ['name'] });
	});

	it('looks no further than three keys down, and never inside a list', () => {
		expect(findLists({ a: { b: { c: { d: [LASH, WARD] } } } }).state).toBe('none');
		expect(findLists([[LASH, WARD]]).state).toBe('none');
	});

	it.each(['Name', 'TITLE', 'label'])('takes %s for the name', (key) => {
		expect(only(called(key, LASH, WARD)).name).toEqual([key]);
	});

	it('prefers name to title, and a key spelled just so to one in capitals', () => {
		expect(only([{ title: 'A', Name: 'B', name: 'C' }]).name).toEqual(['name']);
		expect(only([{ title: 'A', Name: 'B' }]).name).toEqual(['Name']);
	});

	it('looks inside a wrapper, and beside it first', () => {
		const wrapped = [LASH, WARD].map((fields, at) => ({ model: 'spells.spell', pk: at + 1, fields }));
		expect(only(wrapped)).toMatchObject({ name: ['fields', 'name'] });
		expect(only(wrapped.map((one) => ({ ...one, name: 'Outside' }))).name).toEqual(['name']);
	});

	it('looks for no name in an object among many keys', () => {
		const list = only([LASH, WARD].map(({ index, text }) => ({ index, text, a: 1, b: 2, more: { name: 'Inside' } })));
		expect(list).toMatchObject({ name: null });
	});

	it('offers twelve lists of one file', () => {
		const root = Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`list${at}`, [LASH, WARD]]));
		const { lists, likeOne } = found(findLists(root));
		expect(lists.map(({ at }) => at)).toEqual(Object.keys(root).map((key) => [key]));
		expect(likeOne).toBe(false);
	});

	it('offers a list with no name it knows where that is all there is', () => {
		const list = only(called('nome', LASH, WARD));
		expect(list.name).toBeNull();
		expect(namePlaces(list.items)).toEqual([['index'], ['text'], ['nome']]);
	});

	it('offers the texts in the one object of each record, and in the one the name is in however many keys there are', () => {
		const items = (more: object): FoundList['items'] => only([LASH, WARD].map(({ name, ...rest }) => ({ nome: 'x', ...more, fields: { ...rest, titolo: name } }))).items;
		const inside = [['fields', 'index'], ['fields', 'text'], ['fields', 'titolo']];
		expect(namePlaces(items({}))).toEqual([['nome'], ...inside]);
		const many = { a: 1, b: 2, c: 3 };
		expect(namePlaces(items(many))).toEqual([['nome']]);
		expect(namePlaces(items(many), ['fields', 'titolo'])).toEqual([['nome'], ...inside]);
	});

	it('names the lists without names in a file that has some with them', () => {
		const { lists, nameless } = found(findLists({ spells: [LASH, WARD], sizes: [{ size: 1 }] }));
		expect(lists.map(({ at }) => at)).toEqual([['spells']]);
		expect(nameless.map(({ at }) => at)).toEqual([['sizes']]);
	});

	it('offers every list where those with names hold under half of the file', () => {
		const { lists } = found(findLists({ spells: called('nome', LASH, WARD, LASH, WARD), authors: [{ name: 'A' }] }));
		expect(lists.map(({ at }) => at)).toEqual([['spells'], ['authors']]);
	});

	it('refuses a tree of entries whose one named list is its authors', () => {
		const tree = { title: 'x', authors: [{ name: 'Somebody' }], moves: { fire: { ember: LASH, lantern: WARD } } };
		expect(findLists(tree).state).toBe('none');
	});

	it('refuses a file that is one entry, and asks where it has a list of its own', () => {
		expect(findLists({ ...LASH, tags: ['Fire'] }).state).toBe('one');
		expect(findLists({ ...LASH, attacks: [{ name: 'Bite' }] }).state).toBe('one');
		const attacks = [LASH, WARD, LASH, WARD];
		expect(found(findLists({ id: 'drake', name: 'Drake', attacks })).likeOne).toBe(true);
		expect(found(findLists({ name: 'Drake', attacks })).likeOne).toBe(false);
	});

	it.each([
		['nothing', []],
		['words', ['one', 'two']],
		['a number', 4],
		['null', null],
		['an empty object', {}],
	])('refuses %s', (_, root) => {
		expect(findLists(root).state).toBe('none');
	});

	it('allows one item in ten that is no record, and keeps it to be counted', () => {
		const ten = [...Array.from({ length: 9 }, () => LASH), 'a note'];
		expect(only(ten).items).toHaveLength(10);
		expect(findLists([LASH, 'a note']).state).toBe('none');
	});

	it('finds nothing under a key every object inherits', () => {
		const lists = findLists(JSON.parse(`{"__proto__": [${JSON.stringify(LASH)}], "constructor": [${JSON.stringify(WARD)}]}`));
		expect(found(lists).lists.map(({ at }) => at)).toEqual([['__proto__'], ['constructor']]);
		expect(namePlaces(only([{ index: 'a' }]).items)).toEqual([['index']]);
	});
});
