/*
 * One change to one compendium file: the new text, or the reason there is none
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * **It decides whether a file may be written at all**: only a file this can read
 * as a book, with a list of entries. And it never trusts its own splice. What
 * comes out is parsed again and has to be the old file with that one change, or
 * the change is refused and the file stays as it is.
 *
 * A byte order mark is set aside first and put back last, since `JSON.parse`
 * refuses one. Every offset here counts from after it.
 *
 * A refusal is one sentence naming the file, the line where there is one, and the
 * fix. Whoever shows it says first that nothing was saved.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { BYTE_ORDER_MARK, isCompendiumId, tieKey } from './compendium';
import { lineAt, syntaxErrorOffset } from './json-position';
import {
	appendElement,
	cutElement,
	elementsOf,
	insertElement,
	memberSpan,
	newJson,
	rootSpan,
	sameJson,
	Span,
	Splice,
	spliceValue,
} from './json-splice';

/** A parsed JSON object. */
export type JsonObject = Readonly<Record<string, unknown>>;

export interface Refusal {
	ok: false;
	said: string;
}

/** An entry's own keys, in the order the format's examples write them. The form shows each, whatever the kind. */
export const ENTRY_KEYS: readonly string[] = ['id', 'kind', 'name', 'replaces', 'fields', 'modifiers'];

/** A book as its file names it. */
export interface BookName {
	id: string;
	name: string;
	/** The id of the book it revises. */
	updates?: string;
}

/** A file that may be changed. */
export interface OpenedBook {
	ok: true;
	file: string;
	/** The file's byte order mark, or nothing. */
	mark: string;
	/** The file after it. */
	text: string;
	root: JsonObject;
	/** The book's id, as written. */
	book: string;
	entries: readonly unknown[];
}

export type Changed = { ok: true; text: string } | Refusal;

export function isJsonObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read a file's whole text for a change. `file` is its path inside the game's folder. */
export function openBook(whole: string, file: string): OpenedBook | Refusal {
	const refuse = (said: string): Refusal => ({ ok: false, said: `${file} ${said}` });
	const mark = whole.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
	const text = whole.slice(mark.length);
	let root: unknown;
	try {
		root = JSON.parse(text);
	} catch {
		const offset = syntaxErrorOffset(text);
		const where = offset === null ? '' : ` at line ${lineAt(text, offset)}`;
		return refuse(`is not valid JSON${where}. Fix it there in a text editor, then try again.`);
	}
	const named = isJsonObject(root) ? root.book : undefined;
	const id = isJsonObject(named) && typeof named.id === 'string' ? named.id.trim() : '';
	if (!isJsonObject(root) || !isCompendiumId(id)) {
		return refuse('names no book. Give it "book": { "id": "…", "name": "…" } in a text editor, then try again.');
	}
	if (!Array.isArray(root.entries)) {
		return refuse('has no "entries" list. Give it one in a text editor, then try again.');
	}
	return { ok: true, file, mark, text, root, book: id, entries: root.entries as unknown[] };
}

/** Why a file that is not UTF-8 is not written. */
export function notUtf8(file: string, line: number): string {
	return `${file} is not saved as UTF-8 text (line ${line}), so saving here would damage it. Save it as UTF-8 in a text editor, then try again.`;
}

/** Where the entries are in the text. */
function entriesSpan({ text }: OpenedBook): Span {
	return memberSpan(text, rootSpan(text), 'entries') as Span;
}

/** The changed text with its mark back in front, where it says what it should and nothing else. */
function checked(open: OpenedBook, text: string, entries: readonly unknown[]): Changed {
	let said: unknown;
	try {
		said = JSON.parse(text);
	} catch {
		said = undefined;
	}
	if (sameJson(said, { ...open.root, entries })) return { ok: true, text: open.mark + text };
	return {
		ok: false,
		said: `${open.file} could not be changed without changing something else in it, so it was left as it is. Make this change in a text editor.`,
	};
}

/** Turn the entry at `at` into `now`. What it keeps, it keeps as it was written. */
export function changeEntry(
	open: OpenedBook,
	at: number,
	now: JsonObject,
	splice: Splice = spliceValue,
): Changed {
	const span = elementsOf(open.text, entriesSpan(open))[at] as Span;
	return checked(open, splice(open.text, span, now), open.entries.map((one, index) => (index === at ? now : one)));
}

/** Add an entry after the ones there are. */
export function addEntry(open: OpenedBook, entry: JsonObject): Changed {
	return checked(open, appendElement(open.text, entriesSpan(open), entry), [...open.entries, entry]);
}

/** What a delete took out, and what puts it back. */
export interface CutEntry {
	/** The entry's own characters. */
	element: string;
	/** Everything that was removed, and where it goes back while nothing else has changed. */
	cut: string;
	at: number;
	/** What the file was left as, to tell that nothing has. */
	left: string;
	/** The id of the entry before it, or null where it was the first. */
	after: string | null;
}

export type Removed = { ok: true; text: string; cut: CutEntry } | Refusal;

function idOf(entry: unknown): string {
	return isJsonObject(entry) && typeof entry.id === 'string' ? entry.id.trim() : '';
}

/** Take the entry at `at` out. */
export function removeEntry(open: OpenedBook, at: number): Removed {
	const cut = cutElement(open.text, entriesSpan(open), at);
	if (cut === null) throw new RangeError(`${open.file} has no entry ${at}`);
	const { text } = cut;
	const done = checked(open, text, open.entries.filter((_, index) => index !== at));
	if (!done.ok) return done;
	const before = open.entries[at - 1];
	return {
		ok: true,
		text: done.text,
		cut: {
			element: cut.element,
			cut: cut.cut,
			at: cut.at,
			left: fingerprint(text),
			after: before === undefined ? null : idOf(before),
		},
	};
}

/**
 * Put a deleted entry back: byte for byte where the file is as the delete left
 * it, and otherwise after the entry it followed, or last where that one is gone.
 */
export function putEntryBack(open: OpenedBook, cut: CutEntry): Changed {
	const entry = JSON.parse(cut.element) as unknown;
	const back = (text: string, at: number): Changed =>
		checked(open, text, [...open.entries.slice(0, at), entry, ...open.entries.slice(at)]);
	if (fingerprint(open.text) === cut.left) {
		const before = elementsOf(open.text, entriesSpan(open)).filter(({ start }) => start < cut.at);
		return back(open.text.slice(0, cut.at) + cut.cut + open.text.slice(cut.at), before.length);
	}
	const found = cut.after === null ? -1 : open.entries.findIndex((one) => idOf(one) === cut.after);
	const after = cut.after !== null && found === -1 ? open.entries.length - 1 : found;
	return back(insertElement(open.text, entriesSpan(open), after, cut.element), after + 1);
}

/** Every id in a file, those of entries the reader leaves out included. */
export function idsIn(open: OpenedBook): readonly string[] {
	return open.entries.map(idOf).filter((id) => id !== '');
}

/** Whether any of a file's entries has this id. */
export function holdsId(open: OpenedBook, id: string): boolean {
	return idsIn(open).some((one) => tieKey(one) === tieKey(id));
}

/** A new book's file, holding its first entry. */
export function newBookText(book: BookName, entry: JsonObject): string {
	const { id, name, updates } = book;
	return newJson({ book: { id, name, ...(updates === undefined ? {} : { updates }) }, entries: [entry] });
}

/**
 * A short stand-in for a text, to tell whether it changed: its length and a
 * 53-bit hash. Not a promise that two texts are equal, which is why what is
 * spliced on its word is checked like every other change.
 */
export function fingerprint(text: string): string {
	let [high, low] = [0xdeadbeef, 0x41c6ce57];
	for (let at = 0; at < text.length; at++) {
		const code = text.charCodeAt(at);
		high = Math.imul(high ^ code, 2654435761);
		low = Math.imul(low ^ code, 1597334677);
	}
	high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
	low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
	return `${text.length}-${(4294967296 * (2097151 & low) + (high >>> 0)).toString(36)}`;
}
