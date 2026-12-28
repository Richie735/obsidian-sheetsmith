/*
 * What a compendium's files are called: the two endings, which file a name means,
 * the order they are read in, and what a copy of one is
 * (`docs/features/compendium-file-type.md`, **Q1**, **Q7**).
 *
 * **A name is a path without its ending, in any letter case.** Two files of one
 * name are never read together: one is used and the other is left out. So a path
 * kept from before still finds its file once that was given the other ending.
 *
 * Which of a folder's files that comes to is `Compendiums`'s to say
 * (`src/compendiums.ts`), and every read and every write asks it.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { tieKey } from './tie-key';

/** The ending Sheetsmith registers, and gives every file it makes. */
export const COMPENDIUM_EXTENSION = 'sheetbook';

/** The one that people write by hand and share. Read and saved in place, never made. */
export const JSON_EXTENSION = 'json';

/** The one that wins a name first. */
const ENDINGS = [`.${COMPENDIUM_EXTENSION}`, `.${JSON_EXTENSION}`];

/** The one name with a meaning: it declares the game its folder holds. */
const SYSTEM_NAME = 'system';

/** A game's own file, as a new one is called. */
export const SYSTEM_FILE = `${SYSTEM_NAME}.${COMPENDIUM_EXTENSION}`;

/** Which of `ENDINGS` a path has, in any letter case, or -1. */
const endingOf = (path: string): number => ENDINGS.findIndex((ending) => path.toLowerCase().endsWith(ending));

/** Whether a file is one a compendium may hold, by its ending. */
export const isCompendiumFile = (path: string): boolean => endingOf(path) !== -1;

/** Whether a file has the ending that new ones get. */
export const isSheetbook = (path: string): boolean => endingOf(path) === 0;

/** A path without its ending, where that is one of the two. */
export function withoutEnding(path: string): string {
	return path.slice(0, path.length - (ENDINGS[endingOf(path)]?.length ?? 0));
}

/** What the paths of one name share. */
export function nameKey(path: string): string {
	return tieKey(withoutEnding(path));
}

/** Whether two paths are of one name, `null` being no path. */
export function sameName(one: string | null, other: string | null): boolean {
	return one === null || other === null ? one === other : nameKey(one) === nameKey(other);
}

/** Whether a path inside a game's folder is that of the game's own file. */
export const isSystemFile = (inside: string): boolean => nameKey(inside) === SYSTEM_NAME;

/** The path a file of this name has as a new one. */
export const asSheetbook = (path: string): string => `${withoutEnding(path)}.${COMPENDIUM_EXTENSION}`;

const compared = <T extends string | number>(left: T, right: T): number => (left < right ? -1 : left > right ? 1 : 0);

/**
 * These in the order every "first" in a compendium means: **by path**, compared
 * folder by folder, without the ending and in any letter case, the shorter first.
 * The name of a copy that Obsidian made goes on from the original's, so the
 * original comes first whatever the two end in. Compared as they are written, the
 * space that a copy's name goes on with would come before a `.` and a `/`.
 *
 * Of two with one name, the one that is used comes first (`namesOf`).
 */
export function inPathOrder<T>(files: readonly T[], pathOf: (file: T) => string): T[] {
	return files
		.map((file) => {
			const path = pathOf(file);
			return { file, path, parts: nameKey(path).split('/'), ending: endingOf(path) };
		})
		.sort((left, right) => {
			for (const [at, part] of left.parts.entries()) {
				const other = right.parts[at];
				if (other === undefined) return 1;
				if (part !== other) return compared(part, other);
			}
			return (
				compared(left.parts.length, right.parts.length) || compared(left.ending, right.ending) || compared(left.path, right.path)
			);
		})
		.map(({ file }) => file);
}

/** One file whose name another one has, and that one, which is used instead. */
export interface LeftOut<T> {
	file: T;
	by: T;
}

/**
 * The files a folder's names mean, and those left out for them, both by path. The
 * `.sheetbook` of a name is used **whatever either holds**: falling back to a
 * `.json` that reads would save into the older one, and that work would be gone
 * once the other was fixed.
 */
export function namesOf<T>(files: readonly T[], pathOf: (file: T) => string): { used: T[]; leftOut: LeftOut<T>[] } {
	const used = new Map<string, T>();
	const leftOut: LeftOut<T>[] = [];
	for (const file of inPathOrder(files, pathOf)) {
		const key = nameKey(pathOf(file));
		const by = used.get(key);
		if (by === undefined) used.set(key, file);
		else leftOut.push({ file, by });
	}
	return { used: [...used.values()], leftOut };
}

/** Why a file is left out for the one of its name that is used. */
export function leftOutSaid(file: string, by: string): string {
	const rename = isSystemFile(file) ? '' : ', or rename this one if it is a different book';
	const hidden = isSheetbook(file) ? '' : ' To see it in the file explorer, turn on Show all file types under Settings\u00a0→ Files\u00a0and\u00a0links.';
	return `It is left out, because ${by} has the same name and is used instead. Delete the one you do not want${rename}.${hidden}`;
}

/* --- Copies ------------------------------------------------------------------ */

/** What a copy's name has that the other's has not: a space and a number, as Obsidian adds, or something else. */
export type Added = 'number' | 'words';

/**
 * What was added to the end of one or more parts of `other`'s path to make this
 * one, the endings aside, or null where it is not that path with anything added.
 * A copy of a copy has a number added twice.
 */
export function addedTo(path: string, other: string): Added | null {
	const parts = nameKey(path).split('/');
	const others = nameKey(other).split('/');
	if (parts.length !== others.length || !parts.every((part, at) => part.startsWith(others[at] ?? ''))) return null;
	const added = parts.map((part, at) => part.slice(others[at]?.length ?? 0));
	if (added.every((one) => one === '')) return null;
	return added.every((one) => /^(?: \d+)*$/.test(one)) ? 'number' : 'words';
}

/** Whether a path inside a game's folder is that of a copy of the game's own file. */
export const isSystemCopy = (inside: string): boolean => addedTo(inside, SYSTEM_NAME) === 'number';

/**
 * Where a file comes among those of its book, by its name in whatever folder: 0 where
 * that is the book's id, as the plugin names one, 2 where it is that with a space and a
 * number, and whatever was typed after them, and 1 for any other. **The one rule of
 * which of two files is the original**, for the order they are read in, for which would
 * be the copy, and for whether one may still be written.
 *
 * Obsidian offers a new name for a copy as soon as it is made, and `backup` comes before
 * `my-table`. An original can be given one too, and `my-table 1` comes before `table`.
 */
export function rankIn(path: string, book: string): 0 | 1 | 2 {
	const name = nameKey(path.slice(path.lastIndexOf('/') + 1));
	const id = tieKey(book);
	if (name === id) return 0;
	return name.startsWith(id) && /^ \d+(?![\p{L}\p{N}_])/u.test(name.slice(id.length)) ? 2 : 1;
}

/**
 * A game's files in the order they are read: by path, but each book's by their rank
 * first (`rankIn`). A book's files change places among themselves only, so nothing else
 * about the order moves. `bookOf` is null for a file that says no book.
 */
export function inBookOrder<T>(files: readonly T[], pathOf: (file: T) => string, bookOf: (file: T) => string | null): T[] {
	const books = new Map<string, { file: T; rank: number }[]>();
	const ordered = inPathOrder(files, pathOf).map((file) => {
		const book = bookOf(file);
		if (book === null) return { file, its: undefined };
		const its = books.get(tieKey(book)) ?? [];
		books.set(tieKey(book), its);
		its.push({ file, rank: rankIn(pathOf(file), book) });
		return { file, its };
	});
	for (const its of books.values()) its.sort((one, other) => one.rank - other.rank);
	return ordered.map(({ file, its }) => its?.shift()?.file ?? file);
}

/** One file of a book, as far as telling a copy needs. */
export interface CopySide {
	file: string;
	/** Its book's id. */
	book: string;
	/** Every id its entries have. */
	ids: readonly string[];
	/** How many entries it holds, those with no id included. */
	count: number;
}

/** How many ids two files must share before what they share is more than a slip. */
export const MANY_SHARED = 3;

/** Whether so many of a file's entries are another's too that the file is that one over again. */
export const isMostly = (shared: number, count: number): boolean => shared * 2 >= count;

/**
 * Whether a file has the name Obsidian gives a copy of another one of its book.
 * **That is enough, whatever either holds.** What the two share gets less with every
 * entry deleted from the original, and a copy told by that would come back into the
 * game with all of them.
 */
export const isNumberedCopy = (one: CopySide, other: CopySide): boolean =>
	tieKey(one.book) === tieKey(other.book) && addedTo(one.file, other.file) === 'number';

/**
 * Whether a file is a copy of another one of its book, where one of the two was given
 * a name since. The names say only which would be the copy: the one of the later rank,
 * or of two that have the same, the one that goes on from the other's name. A part of a
 * split book may be named each of these ways, so what the file holds has to say that it
 * is one.
 */
export function isRenamedCopy(one: CopySide, other: CopySide): boolean {
	if (tieKey(one.book) !== tieKey(other.book)) return false;
	const later = rankIn(one.file, one.book) - rankIn(other.file, other.book);
	if (later < 0 || (later === 0 && addedTo(one.file, other.file) === null)) return false;
	const held = new Set(other.ids.map(tieKey));
	const shared = one.ids.filter((id) => held.has(tieKey(id))).length;
	return shared >= MANY_SHARED && isMostly(shared, one.count);
}
