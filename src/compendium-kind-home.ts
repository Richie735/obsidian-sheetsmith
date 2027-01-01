/*
 * Which file a kind, or a field added to one, goes into
 * (`docs/features/compendium-entry-editor.md`, **Whose `system.json` it is**), and
 * a variable by the same rules (`docs/features/compendium-variables.md`, **Where it is saved**).
 *
 * In the user's own game that is the game's own file, unless a book of theirs declares
 * part of the kind already. In any other game it is always a book of theirs, or a
 * new one, since the next copy of the game would erase what was added to it.
 */

import type { OwnBooks } from './compendium-own';
import { BookName, bookName } from './parse/compendium-edit';
import { CompendiumSystem, KindPlace, placesOf, tieKey } from './parse/compendium';
import { sameName } from './parse/compendium-file';

/** One place a kind can go. */
export interface KindHome {
	/** Null for the game's own file. */
	book: BookName | null;
	/** The file there that declares some of the kind already, or null. */
	file: string | null;
}

type Own = Pick<OwnBooks, 'booksOf' | 'hasGame'>;

/**
 * The places there are for a kind, `id` null for a new one, besides a new book.
 * None where only a new book is left.
 */
export function homesOf(system: CompendiumSystem, own: Own, id: string | null): readonly KindHome[] {
	const places = id === null ? [] : placesOf(system, id);
	const inBook = ({ id: book }: BookName): readonly KindPlace[] =>
		places.filter((one) => one.book !== null && tieKey(one.book) === tieKey(book));
	const mine = own.booksOf(system);
	const declaring = mine.flatMap((book) => inBook(book).map(({ file }): KindHome => ({ book: bookName(book), file })));
	if (own.hasGame(system.id)) {
		const game: KindHome = { book: null, file: system.file };
		if (declaring.length === 0) return [game];
		return places.some(({ book }) => book === null) ? [game, ...declaring] : declaring;
	}
	return mine.flatMap((book): KindHome[] => {
		const its = declaring.filter((one) => one.book !== null && tieKey(one.book.id) === tieKey(book.id));
		return its.length > 0 ? its : [{ book: bookName(book), file: null }];
	});
}

/** The places there are for a new variable, besides a new book, each with the file there that lists some already. */
export function variableHomesOf(system: CompendiumSystem, own: Own): readonly KindHome[] {
	if (own.hasGame(system.id)) return [{ book: null, file: system.file }];
	return own.booksOf(system).map((book): KindHome => ({
		book: bookName(book),
		file: system.listed.find((one) => one.book !== null && tieKey(one.book) === tieKey(book.id))?.file ?? null,
	}));
}

/** The place a form starts on: a book that declares some of the kind or lists variables, or the book saved to `last`, or null for a new one. */
export function startOf(homes: readonly KindHome[], last: string | null): KindHome | null {
	const books = homes.filter(({ book }) => book !== null);
	const declaring = books.filter(({ file }) => file !== null);
	const among = declaring.length > 0 ? declaring : books;
	const saved = among.find(({ book }) => last !== null && book !== null && tieKey(book.id) === tieKey(last));
	return saved ?? (declaring.length > 0 ? declaring[0] : books.at(-1)) ?? homes[0] ?? null;
}

/** Whether two are one place. */
export function sameHome(left: KindHome, right: KindHome): boolean {
	const key = ({ book }: KindHome): string | null => (book === null ? null : tieKey(book.id));
	return key(left) === key(right) && (left.book === null || sameName(left.file, right.file));
}
