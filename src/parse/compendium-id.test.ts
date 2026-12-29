import { describe, expect, it } from 'vitest';
import { isCompendiumId } from './compendium';
import { CORE_REVISED, CORE_RULES, EMBERFALL_FILES, MY_TABLE, systemOf } from '../test/compendium-example';
import { beforeFreed, freeId, idFromName, sameByName, takenIds, unreadInTheWay } from './compendium-id';

describe('an id from a name', () => {
	it.each([
		['Tide step, the long way', 'tide-step-the-long-way'],
		['Salt oath', 'salt-oath'],
		['  Ember   lash!  ', 'ember-lash'],
		['霧の歩み', '霧の歩み'],
		['हिन्दी', 'हिन्दी'],
		['Éclat', 'éclat'],
		['E\u0301clat', 'éclat'],
		['+1 Longsword', '1-longsword'],
		['\u0301a', 'a'],
	])('%s', (name, id) => {
		expect(idFromName(name, 'spell')).toBe(id);
		expect(isCompendiumId(id)).toBe(true);
	});

	it.each(['***', '', '—', '\u0301'])('is the kind where %j has no letter or digit', (name) => {
		expect(idFromName(name, 'spell')).toBe('spell');
	});
});

describe('two names that are one', () => {
	it.each([
		['Casting time', 'casting_time', true],
		['Éclat', ' E\u0301CLAT! ', true],
		['Casting time', 'Castingtime', false],
		['***', '???', false],
		['', '', false],
	])('%j and %j: %s', (name, other, same) => {
		expect(sameByName(name, other)).toBe(same);
	});
});

describe('an id nothing has', () => {
	it('is told from the one that was taken', () => {
		const taken = ['tide-step'];
		while (taken.length < 120) taken.push(freeId('tide-step', taken));
		expect(taken.at(-1)).toBe('tide-step-120');
		for (const id of taken) expect(beforeFreed(id), id).toBe('tide-step');
		expect(beforeFreed(freeId('ward-2', ['ward-2']))).toBe('ward-2');
		for (const id of ['ward-1', 'ward-0', 'ward-02', 'ward2']) expect(beforeFreed(id)).toBe(id);
	});

	it('counts up from 2, whatever the case', () => {
		expect(freeId('tide-step', [])).toBe('tide-step');
		expect(freeId('tide-step', ['Tide-Step'])).toBe('tide-step-2');
		expect(freeId('tide-step', ['tide-step', 'tide-step-2'])).toBe('tide-step-3');
	});
});

describe('an id nothing has, beside a file that cannot be read', () => {
	it.each([['"id": "salt-oath", }', 'salt-oath-2'], ['"id": "salt-oath-2"', 'salt-oath']])('that says %s', (text, id) => {
		expect(freeId('salt-oath', [], [{ file: 'a.json', text }])).toBe(id);
	});
});

describe('a file that cannot be read, in the way of a book', () => {
	const healthy = [{ file: 'a.json', book: 'my-table', ids: [], kinds: [] }];
	const inTheWay = (text: string, { file = 'junk.json', alone = false, id }: { file?: string; alone?: boolean; id?: string } = {}): boolean =>
		unreadInTheWay({ files: alone ? [] : healthy, unread: [{ file, text }] }, 'my-table', id).length > 0;
	const holding = (book: string): string => `{ ${book}, "entries": [{ "id": "salt-oath", "kind": "knack" },] }`;

	it.each([
		'"book": { "name": "Mine", "id": " My-Table " }',
		'"book": { "name": "[WIP] My {table}", "id": "my-table" }',
		'"book": { "name": "My \\"best\\" table", "id": "my-table" }',
		// Twice, where the last counts.
		'"book": { "id": "friend", "id": "my-table" }',
		'"book": { "tags": ["a", { "id": "b" }], "id": "my-table" }',
		// A brace, a colon, a comma or a quote lost, there or anywhere before.
		'"book": "id": "my-table", "name": "My table" }',
		'"book" { "id": "my-table" }',
		'"book": { "name": "My table" "id": "my-table" }',
		'"book": { "id": "my-table, "name": "My table" }',
		'"book": { "id": my-table", "name": "My table" }',
		'"book": { "name": "My table, "id": "my-table" }',
		'"book": { "name": "My table\n "id": "my-table" }',
		'"book: { "id": "my-table" }',
		// Its own id is the mistake, so nothing says whose it is.
		'"book": { "name": "My table" }',
		'"book": { "name": "My table"',
		'"book": { "id": "my\\u002dtable" }',
		'\u201cbook\u201d: { \u201cid\u201d: \u201cmy-table\u201d }',
		"'book': { 'id': 'my-table' }",
	])('is one that may be the book\'s and holds the entry: %s', (book) => {
		expect(inTheWay(holding(book), { id: 'salt-oath' })).toBe(true);
		// Not where the entry is another: the book has a file that reads.
		expect(inTheWay(holding(book), { id: 'tide-step' })).toBe(false);
	});

	it.each([
		'"book": { "id": "friend", "name": "A friend\'s [book]" }',
		'"book": "id": "friend", "name": "A friend\'s" }',
	])('is not one of another book, whatever ids its entries have: %s', (book) => {
		for (const alone of [true, false]) {
			const text = holding(book).replace('salt-oath', 'my-table');
			expect(inTheWay(text, { alone })).toBe(false);
			expect(inTheWay(text, { alone, id: 'my-table' })).toBe(false);
			expect(inTheWay(holding(book), { alone, id: 'salt-oath' })).toBe(false);
		}
	});

	it('is one that is the book\'s only file, by its text or its name', () => {
		expect(inTheWay('{ "book": { "id": "my-table" }, "entries": [,] }', { alone: true })).toBe(true);
		expect(inTheWay('{ "book": { "id": "my-table, "name": "M" } }', { alone: true })).toBe(true);
		expect(inTheWay('{', { alone: true, file: 'homebrew/My-table.json' })).toBe(true);
		expect(inTheWay('{', { alone: true })).toBe(false);
		expect(inTheWay('{', { file: 'homebrew/My-table.json', id: 'salt-oath' })).toBe(false);
	});

	it('is one named for the book that the disk gives nothing of, since it may hold any entry', () => {
		expect(inTheWay('', { file: 'homebrew/my-table.json', id: 'salt-oath' })).toBe(true);
		expect(inTheWay('', { id: 'salt-oath' })).toBe(false);
	});

	it('is told by its book and not by a field or a kind of that name', () => {
		const text = '{ "kinds": [{ "id": "book", "name": "Book" }], "entries": [{ "fields": { "book": "Core", "page": "3" } },], "book": { "id": "friend" } }';
		expect(inTheWay(text, { alone: true, id: 'core' })).toBe(false);
	});

	it('takes no longer than its text', () => {
		const text = holding('"book": { "id": "friend" }').replace('{ "id": "salt-oath"', `${'{ "book": { "name": "x" }, "id": "e" }, '.repeat(40_000)}{ "id": "salt-oath"`);
		const start = performance.now();
		inTheWay(text, { id: 'salt-oath' });
		expect(performance.now() - start).toBeLessThan(2000);
	});
});

describe('the ids a new entry avoids', () => {
	const next = (files: Record<string, unknown>, book: string, name: string): string =>
		freeId(idFromName(name, 'spell'), takenIds(systemOf({ ...EMBERFALL_FILES, ...files }), book));

	it("are the book's own, in any of its files, whatever the case", () => {
		const more = { book: MY_TABLE.book, entries: [{ id: 'Glass-Oath', kind: 'knack', name: 'Glass oath' }] };
		expect(next({ 'more.json': more }, 'my-table', 'Glass oath')).toBe('glass-oath-2');
		expect(next({ 'more.json': more }, 'my-table', 'Salt oath')).toBe('salt-oath-2');
	});

	it('include an entry the reader leaves out', () => {
		const more = { book: MY_TABLE.book, entries: [{ id: 'fog-walk' }] };
		expect(next({ 'more.json': more }, 'my-table', 'Fog walk')).toBe('fog-walk-2');
	});

	it('include those of a book it updates, and of the one that updates', () => {
		expect(next({}, 'core-revised', 'Tide step')).toBe('tide-step-2');
		expect(next({}, 'core-revised', 'Ember lash')).toBe('ember-lash-2');
		const third = { book: { id: 'third', name: 'Third', updates: CORE_REVISED.book.id }, entries: [] };
		expect(next({ 'third.json': third }, 'third', CORE_RULES.entries[0]?.name ?? '')).toBe('ember-lash-2');
	});

	it('leave out the one entry a new one stands in for, in the book it updates', () => {
		const files = systemOf(EMBERFALL_FILES);
		const avoided = (replaces: string): string => freeId('ember-lash', takenIds(files, 'core-revised', replaces));
		expect(avoided('core-rules/Ember-Lash')).toBe('ember-lash');
		expect(avoided('core-rules/fog-walk')).toBe('ember-lash-2');
		// Its own book's stay taken: two entries there may not share one.
		const own = CORE_REVISED.entries[0]?.id ?? '';
		expect(freeId(own, takenIds(files, 'core-revised', `core-revised/${own}`))).toBe(`${own}-2`);
	});

	it('leave out any other book, since a tie holds its book', () => {
		expect(next({}, 'my-table', 'Ember lash')).toBe('ember-lash');
	});
});
