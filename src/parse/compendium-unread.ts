/*
 * What the text of a compendium file that cannot be read still says: whether an id
 * is in it, whose book it is, which game it is, and which entries it has. Such a file is written by hand and broken by a
 * slip, so what it holds is one correction away and has to be reckoned with
 * (`docs/features/compendium-entry-editor.md`, **Q4**).
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { UnreadFile } from './compendium';
import { isCompendiumFile, rankIn } from './compendium-file';
import { tieKey } from './tie-key';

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

/**
 * The `id` of the book or the game that starts at `from`, or null where the mistake keeps it
 * from being certain. A string that ends where none can has lost a quote, and
 * from there on inside and outside may be swapped, so nothing after it is believed.
 */
function idAt(text: string, from: number): string | null {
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
			// Beside the book or the game, whose brace is lost, or whose id is.
			if (depth === inside && (part === '"entries"' || part === '"kinds"')) break;
			// The last of two, as JSON has it.
			if (depth === inside && before === '"id":') id = part.includes('\\') ? null : part.slice(1, -1).trim();
		}
		before = part === ':' ? `${before}:` : part;
	}
	return id;
}

/** What `idAt` says of each book or game in the text: where one starts, with its brace or without it, and not a field or a kind that is called that. */
function idsOf(text: string, key: 'book' | 'system'): (string | null)[] {
	const starts = new RegExp(String.raw`"${key}"\s*:?\s*(?=\{|"[^"\n\r]*"\s*:)`, 'g');
	return [...text.matchAll(starts)].map((at) => idAt(text, at.index + at[0].length));
}

/** Whether a file that cannot be read is a book's, or null where it cannot be told. */
export function isFileOf({ file, text }: UnreadFile, book: string): boolean | null {
	const said = idsOf(text, 'book');
	if (said.some((id) => id !== null && tieKey(id) === tieKey(book))) return true;
	if (said.length > 0 && !said.includes(null)) return false;
	// The editor names a book's file for its id.
	return isCompendiumFile(file) && rankIn(file, book) === 0 ? true : null;
}

/** Whether a file that cannot be read names a book, and is not certainly another's. */
export function namesBook(unread: UnreadFile, book: string): boolean {
	return mayHold(unread.text, book) && isFileOf(unread, book) !== false;
}

/** A quote, straight or curly, or none where that is the mistake. */
const QUOTE = `["'\u2018-\u201f]?`;
/**
 * The start of a list of entries, the start of a list of kinds, or an id and what it
 * is. A list of kinds is told from a value of an entry by the braces in it.
 */
const LISTS_AND_IDS = new RegExp(
	String.raw`(?:^|[^\p{L}\p{M}\p{N}_-])(?:(entries)[^\p{L}\p{M}\p{N}[\]{}]*(?=[[{])|(kinds)${QUOTE}\s*:?\s*(?=\[\s*\{)|id(?:["'\u2018-\u201f]\s*:?|\s*:)\s*${QUOTE}\s*([\p{L}\p{M}\p{N}_-]+))`,
	'gu',
);

/**
 * Every id the entries of a book's file that cannot be read have, folded as a tie is,
 * each once. **Only what follows an `id` key:** a class a spell lists is no entry, and
 * may be one in another part of the book. Nor is the id of a kind or of its fields, or
 * the book's own.
 */
export function entryIdsIn(text: string, book: string): ReadonlySet<string> {
	const ids = new Set<string>();
	let inKinds = false;
	for (const [, entries, kinds, id] of tieKey(text).matchAll(LISTS_AND_IDS)) {
		if (id === undefined) inKinds = entries === undefined && kinds !== undefined;
		else if (!inKinds && id !== tieKey(book)) ids.add(id);
	}
	return ids;
}

/**
 * Whether a game's own file that cannot be read gives the game this id. Its name may
 * have the same word, and so may a kind, and neither says so. Where the mistake is in
 * the id's own quotes, any `id` outside the kinds is taken for the game's.
 */
export function isGame(text: string, id: string): boolean {
	const key = tieKey(id);
	return idsOf(text, 'system').some((one) => one !== null && tieKey(one) === key) || entryIdsIn(text, '').has(key);
}
