/*
 * An id for something a user names in the compendium editor
 * (`docs/features/compendium-entry-editor.md`, **Q4**).
 *
 * Made once, when the thing is first saved, and never again: a picked record is
 * tied to it, so a new name leaves it alone.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { CompendiumSystem, filesOf, tieKey, UnreadFile } from './compendium';
import { isFileOf, mayHold } from './compendium-unread';

/** An id out of a name, or `otherwise` where the name holds no letter or digit. */
export function idFromName(name: string, otherwise: string): string {
	const id = name
		.normalize('NFC')
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
		// An id starts with a letter or a digit, and a mark follows the letter it is on.
		.replace(/^[-\p{M}]+|-+$/gu, '');
	return id === '' ? otherwise : id;
}

/** Whether two names make one id. One with no letter or digit makes none, so it is no other's. */
export function sameByName(name: string, other: string): boolean {
	const id = idFromName(name, '');
	return id !== '' && id === idFromName(other, '');
}

/**
 * `id`, or the first of `id-2`, `id-3` … that none of `taken` is, whatever their
 * case, and that no file of `unread` may hold.
 */
export function freeId(id: string, taken: Iterable<string>, unread: readonly UnreadFile[] = []): string {
	const held = new Set([...taken].map(tieKey));
	let free = id;
	for (let n = 2; held.has(tieKey(free)) || unread.some(({ text }) => mayHold(text, free)); n++) free = `${id}-${n}`;
	return free;
}

/** The id that `freeId` may have added a number to, or the same one where it ends in no number that it adds. */
export const beforeFreed = (id: string): string => id.replace(/-(?:[2-9]|[1-9]\d+)$/, '');

/**
 * The files that cannot be read and are a reason not to write in `book`.
 *
 * Any that may be the book's and may hold `id`, since a second copy of one entry
 * leaves one of the two out once the file is fixed. Where the book has no file
 * that reads, any that is the book's or names it, since that is the one to write
 * in. One that is certainly another book's never is, whatever ids its entries have.
 */
export function unreadInTheWay(
	{ files, unread }: Pick<CompendiumSystem, 'files' | 'unread'>,
	book: string,
	id: string | null = null,
): readonly UnreadFile[] {
	const alone = filesOf({ files }, book).length === 0;
	return unread.filter((one) => {
		const its = isFileOf(one, book);
		if (its === false) return false;
		if (id !== null && (mayHold(one.text, id) || (its === true && one.text === ''))) return true;
		return alone && (its === true || mayHold(one.text, book));
	});
}

/**
 * The ids a new entry in `book` may not take: every one written in the book, in
 * any of its files, and every one in a book it updates, since sharing an id with
 * one of those is how an entry replaces another.
 *
 * `replaces` is the entry it is to replace, whose own id it may share.
 */
export function takenIds(
	system: Pick<CompendiumSystem, 'books' | 'files'>,
	book: string,
	replaces: string | null = null,
): readonly string[] {
	const chain = new Set<string>();
	for (let next: string | undefined = book; next !== undefined && !chain.has(tieKey(next)); ) {
		const key = tieKey(next);
		chain.add(key);
		next = system.books.find(({ id }) => tieKey(id) === key)?.updates;
	}
	const old = replaces === null ? null : tieKey(replaces);
	return system.files
		.filter((file) => chain.has(tieKey(file.book)))
		.flatMap((file) =>
			tieKey(file.book) === tieKey(book)
				? file.ids
				: file.ids.filter((id) => tieKey(`${file.book}/${id}`) !== old),
		);
}
