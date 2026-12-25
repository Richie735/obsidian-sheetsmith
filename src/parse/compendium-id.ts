/*
 * An id for something a user names in the compendium editor
 * (`docs/features/compendium-entry-editor.md`, **Q4**).
 *
 * Made once, when the thing is first saved, and never again: a picked record is
 * tied to it, so a new name leaves it alone.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { CompendiumSystem, tieKey, UnreadFile } from './compendium';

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

/** What an id goes on with, on either side, so that one is not found inside a longer one. */
const MORE_BEFORE = /[\p{L}\p{M}\p{N}_-]$/u;
const MORE_AFTER = /^[\p{L}\p{M}\p{N}_-]/u;

/**
 * Whether a file that cannot be read may hold an id: it is in the text, as a whole
 * word. Whatever is around it, since the quotes may be the mistake: a text editor
 * can turn every one of them curly. A sentence that names it counts too, since once
 * the file is fixed two things under one id would leave one of them out, while an
 * id given up for no reason costs nothing.
 */
export function mayHold(text: string, id: string): boolean {
	const key = tieKey(id);
	const all = tieKey(text);
	if (key === '') return false;
	for (let at = all.indexOf(key); at !== -1; at = all.indexOf(key, at + 1)) {
		const end = at + key.length;
		// Two units on each side, for a letter that takes both.
		if (!MORE_BEFORE.test(all.slice(Math.max(0, at - 2), at)) && !MORE_AFTER.test(all.slice(end, end + 2))) return true;
	}
	return false;
}

/** One piece of JSON text: a string, or a bracket or mark on its own. */
const PIECE = /"(?:[^"\\\n\r]|\\.)*"|[{}[\]:,]/g;
/** What may follow a string where every quote before it is right. A comma may be the mistake. */
const AFTER_STRING = /\s*(?:[:,}\]"]|$)/y;
/** Where a book starts, with its brace or without it, and not a field or a kind that is called "book". */
const BOOK = /"book"\s*:?\s*(?=\{|"[^"\n\r]*"\s*:)/g;

/**
 * The `id` of the book that starts at `from`, or null where the mistake keeps it
 * from being certain. A string that ends where none can has lost a quote, and
 * from there on inside and outside may be swapped, so nothing after it is believed.
 */
function bookIdAt(text: string, from: number): string | null {
	const inside = text[from] === '{' ? 1 : 0;
	let depth = 0;
	let id: string | null = null;
	/** The last two pieces, which are `"id"` and `:` where a value is the id. */
	let before = '';
	PIECE.lastIndex = from;
	for (let piece = PIECE.exec(text); piece !== null; piece = PIECE.exec(text)) {
		const [part] = piece;
		if (part === '{' || part === '[') depth++;
		else if (part === '}' || part === ']') depth--;
		if (depth < inside) break;
		if (part.startsWith('"')) {
			AFTER_STRING.lastIndex = PIECE.lastIndex;
			if (!AFTER_STRING.test(text)) break;
			// Beside the book, whose brace is lost, or whose id is.
			if (depth === inside && (part === '"entries"' || part === '"kinds"')) break;
			// The last of two, as JSON has it.
			if (depth === inside && before === '"id":') id = part.includes('\\') ? null : part.slice(1, -1).trim();
		}
		before = part === ':' ? `${before}:` : part;
	}
	return id;
}

/** Whether a file that cannot be read is a book's, or null where it cannot be told. */
function isFileOf({ file, text }: UnreadFile, book: string): boolean | null {
	const said = [...text.matchAll(BOOK)].map((at) => bookIdAt(text, at.index + at[0].length));
	if (said.some((id) => id !== null && tieKey(id) === tieKey(book))) return true;
	if (said.length > 0 && !said.includes(null)) return false;
	// The editor names a book's file for its id.
	return tieKey(file.slice(file.lastIndexOf('/') + 1)) === `${tieKey(book)}.json` ? true : null;
}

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
	const alone = !files.some((one) => tieKey(one.book) === tieKey(book));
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
