/*
 * Games made of as many books as a test asks for, each with so many entries of each
 * kind: for what the invented game of the documents has too few books to show. They
 * are in Emberfall's place and under its name, so a tab opens them as it opens that
 * one.
 */

/** An id as the editor makes one of a plain name. */
const idOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** What a book has: how many entries of each kind, by the kind's id. */
export type Holds = Readonly<Record<string, number>>;

/** A game with these kinds, each with a number to filter by, and a file for each of these books, by its name. */
export function gameOf(kinds: readonly string[], books: Readonly<Record<string, Holds>>): Record<string, unknown> {
	return {
		'system.sheetbook': {
			system: { id: 'emberfall', name: 'Emberfall' },
			kinds: kinds.map((name) => ({ id: idOf(name), name, fields: [{ id: 'level', name: 'Level', type: 'number', filter: true }, { id: 'text', name: 'Text', type: 'prose' }] })),
		},
		...Object.fromEntries(Object.entries(books).map(([name, holds]) => [`${idOf(name)}.sheetbook`, bookOf(name, holds)])),
	};
}

/** One of those files: its entries are called `Book 01 spell 1`. */
export function bookOf(name: string, holds: Holds): { book: { id: string; name: string }; entries: unknown[] } {
	return {
		book: { id: idOf(name), name },
		entries: Object.entries(holds).flatMap(([kind, count]) =>
			Array.from({ length: count }, (_, at) => ({ id: `${kind}-${at + 1}`, kind, name: `${name} ${kind} ${at + 1}`, fields: { level: at } })),
		),
	};
}

/** So many books with a spell each, called `Book 01` and so on. */
export const booksOf = (count: number): Readonly<Record<string, Holds>> =>
	Object.fromEntries(Array.from({ length: count }, (_, at) => [`Book ${String(at + 1).padStart(2, '0')}`, { spell: 1 }]));

/** More books than are listed. */
export const TWELVE_BOOKS = gameOf(['Spell', 'Relic', 'Vow'], booksOf(12));
