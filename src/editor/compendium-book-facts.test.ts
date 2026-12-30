import { describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_FILES, MY_TABLE, systemOf } from '../test/compendium-example';
import { bookOf, booksOf, gameOf, TWELVE_BOOKS } from '../test/many-books';
import { countSaid, factsOfBook, factsOfBooks, holdsSaid, kindSaid, listedBooks, nameApart, replacedBy, replacesSaid } from './compendium-book-facts';

/*
 * What a book comes to (`docs/features/compendium-editor-layout.md`, **What a count
 * counts**).
 */

const system = systemOf(EMBERFALL_FILES);
const facts = (id: string, of = system) => {
	const found = factsOfBook(of, id);
	if (found === null) throw new Error(`no book "${id}"`);
	return found;
};

describe('what a book holds', () => {
	it('is every entry of it by kind, those that are replaced too, and adds up to its count', () => {
		const core = facts('core-rules');
		expect(core.held.map(({ kind, count }) => [kind.id, count])).toEqual([['spell', 3], ['knack', 2]]);
		expect([core.count, core.replaced, core.without]).toEqual([5, 3, []]);
		for (const { held, count } of factsOfBooks(system)) expect(held.reduce((sum, one) => sum + one.count, 0)).toBe(count);
	});

	it('is in the game\'s order of kinds, with the kinds it has none of the same way', () => {
		const one = facts('mixed', systemOf(gameOf(['Spell', 'Relic', 'Vow', 'Boat'], { Mixed: { vow: 1, spell: 2 } })));
		expect(one.held.map(({ kind }) => kind.id)).toEqual(['spell', 'vow']);
		expect(one.without.map(({ id }) => id)).toEqual(['relic', 'boat']);
	});

	it('is of all the files of one book, whatever the case of its id', () => {
		const of = systemOf({ ...gameOf(['Spell'], { Core: { spell: 2 } }), 'more.sheetbook': { ...bookOf('Core', {}), entries: [{ id: 'more', kind: 'spell', name: 'More' }] } });
		expect(factsOfBooks(of)).toHaveLength(1);
		expect(facts('CORE', of).count).toBe(3);
		expect(factsOfBook(of, 'cor')).toBeNull();
	});
});

describe('what a book replaces', () => {
	it('is counted by the books those are in, by `replaces` and by `updates`', () => {
		// Two by the book it updates, one by the entry it names.
		expect(replacedBy(system, 'core-revised').map(({ book, count }) => [book.id, count])).toEqual([['core-rules', 3]]);
		expect(replacesSaid(system, 'my-table')).toEqual(['1 in Core rules']);
		expect(replacesSaid(system, 'core-rules')).toEqual([]);
	});

	it('is each entry once, and none of a book that is absent', () => {
		const [first] = MY_TABLE.entries;
		const table = { ...MY_TABLE, entries: [first, { ...first, id: 'again' }, { ...first, id: 'lost', replaces: 'gone-book/tide-step' }] };
		const of = systemOf({ 'system.json': EMBERFALL_FILES['system.json'], 'core-rules.json': CORE_RULES, 'my-table.json': table });
		expect(replacesSaid(of, 'my-table')).toEqual(['1 in Core rules']);
	});
});

describe('which books are listed', () => {
	const books = factsOfBooks(systemOf(TWELVE_BOOKS));
	const names = (open: string | null, of = books): string[] => listedBooks(of, open).map(({ book }) => book.name.slice(-2));

	it('is the first six, and the open one sixth where it is none of them', () => {
		expect(names(null)).toEqual(['01', '02', '03', '04', '05', '06']);
		expect(names('book-06')).toEqual(names(null));
		expect(names('book-12')).toEqual(['01', '02', '03', '04', '05', '12']);
		expect(names('gone')).toEqual(names(null));
	});

	it('is all of six or fewer', () => {
		expect(names('book-06', factsOfBooks(systemOf(gameOf(['Spell'], booksOf(6)))))).toHaveLength(6);
	});
});

describe('the words', () => {
	it('say what a book holds a kind at a time, and only its count says that all of it is replaced', () => {
		expect(holdsSaid(facts('core-rules'))).toEqual(['3 spells', '2 knacks']);
		expect(countSaid(facts('core-rules'))).toBe('5 entries');
		const old = { ...bookOf('Old', { spell: 2 }) };
		const of = systemOf({ ...gameOf(['Spell'], { Bare: {} }), 'old.sheetbook': old, 'tide.sheetbook': { ...old, book: { id: 'tide', name: 'Tide', updates: 'old' } } });
		expect([...holdsSaid(facts('bare', of)), countSaid(facts('bare', of))]).toEqual(['No entries yet', '0 entries']);
		expect([...holdsSaid(facts('old', of)), countSaid(facts('old', of))]).toEqual(['2 spells', '2 entries, all replaced']);
		expect(countSaid({ ...facts('old', of), count: 1, replaced: 1 })).toBe('1 entry, replaced');
	});

	it('call a kind by its plural and its count, and a book by its id too where two have one name', () => {
		expect([kindSaid({ name: 'Spell' }, 1), kindSaid({ name: 'Feats' }, 3)]).toEqual(['Spells, 1 entry', 'Feats, 3 entries']);
		const books = [{ id: 'core', name: 'Core' }, { id: 'other', name: 'core ' }, { id: 'mine', name: 'Mine' }];
		expect(books.map(nameApart(books))).toEqual(['Core (core)', 'core  (other)', 'Mine']);
	});
});
