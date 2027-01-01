import { describe, expect, it } from 'vitest';
import { homesOf, sameHome, startOf, variableHomesOf } from './compendium-kind-home';
import { OwnBooks } from './compendium-own';
import { EMBERFALL_FILES, MY_TABLE, systemOf } from './test/compendium-example';

const MORE = 'homebrew/my-table-more.json';
const mishap = { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'prose' }] };
const mood = { id: 'spell', fields: [{ id: 'mood', name: 'Mood', type: 'text' }] };
const kept = (own: readonly string[]) => ({ held: () => own, keep: () => Promise.resolve() });
const own = (books: readonly string[], game = false): OwnBooks =>
	new OwnBooks(kept(books.map((book) => `emberfall/${book}`)), kept(game ? ['emberfall'] : []));
const declaring = systemOf({ ...EMBERFALL_FILES, 'homebrew/my-table.json': { ...MY_TABLE, kinds: [mishap] } });
const split = systemOf({
	...EMBERFALL_FILES,
	'homebrew/my-table.json': { ...MY_TABLE, kinds: [mishap] },
	[MORE]: { book: MY_TABLE.book, kinds: [mood], entries: [] },
});
const table = { id: 'my-table', name: 'My table' };

describe("where a kind can go", () => {
	it("is any book of the user's, in a game that is not", () => {
		const system = systemOf(EMBERFALL_FILES);
		expect(homesOf(system, own([]), 'spell')).toEqual([]);
		const homes = homesOf(system, own(['my-table', 'core-rules']), 'spell');
		expect(homes.map(({ book }) => book?.id)).toEqual(['core-rules', 'my-table']);
		expect(startOf(homes, 'core-rules')?.book?.id).toBe('core-rules');
		expect(startOf(homes, null)?.book?.id).toBe('my-table');
	});

	it('is only system.json in their own game, unless a book of theirs declares part of it', () => {
		const game = { book: null, file: 'system.json' };
		expect(homesOf(systemOf(EMBERFALL_FILES), own(['my-table'], true), 'spell')).toEqual([game]);
		expect(homesOf(declaring, own([], true), 'spell')).toEqual([game]);
		const homes = homesOf(declaring, own(['my-table'], true), 'spell');
		expect(homes).toEqual([game, { book: table, file: 'homebrew/my-table.json' }]);
		expect(startOf(homes, null)?.book).toEqual(table);
		// Nothing of the kind is there yet, so the game takes it.
		expect(homesOf(declaring, own(['my-table'], true), null)).toEqual([game]);
	});

	it('starts on what declares it, before the book saved to last', () => {
		const homes = homesOf(declaring, own(['my-table', 'core-rules']), 'spell');
		expect(startOf(homes, 'core-rules')?.book?.id).toBe('my-table');
	});

	it('is each of two files of one book that declare it', () => {
		const homes = homesOf(split, own(['my-table']), 'spell');
		expect(homes).toHaveLength(2);
		expect(homes.map(({ file }) => file)).toEqual(expect.arrayContaining(['homebrew/my-table.json', MORE]));
		const [one, other] = homes;
		expect(one !== undefined && other !== undefined && sameHome(one, other)).toBe(false);
	});
});

describe('where a new variable goes', () => {
	const lists = systemOf({ ...EMBERFALL_FILES, 'homebrew/my-table.json': { ...MY_TABLE, variables: [{ id: 'hp' }] } });

	it("is only the game's own file in the user's game, whatever a book of theirs lists", () => {
		expect(variableHomesOf(lists, own(['my-table'], true))).toEqual([{ book: null, file: 'system.json' }]);
	});

	it('is otherwise a book of theirs, one that lists some before the one saved to last', () => {
		const homes = variableHomesOf(lists, own(['my-table', 'core-rules']));
		expect(homes.map(({ book, file }) => [book?.id, file])).toEqual([['core-rules', null], ['my-table', 'homebrew/my-table.json']]);
		expect(startOf(homes, 'core-rules')?.book?.id).toBe('my-table');
		expect(startOf(variableHomesOf(systemOf(EMBERFALL_FILES), own(['my-table', 'core-rules'])), 'core-rules')?.book?.id).toBe('core-rules');
		expect(variableHomesOf(lists, own([]))).toEqual([]);
	});
});
