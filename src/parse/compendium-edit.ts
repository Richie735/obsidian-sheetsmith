/*
 * One change to one compendium file: the new text, or the reason there is none
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * **It decides whether a file may be written at all**: only a file this can read
 * as a book, with a list of entries, or as a game, with a list of kinds. And it
 * never trusts its own splice. What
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

import { BYTE_ORDER_MARK, isCompendiumId, tieKey, withoutMark } from './compendium';
import { lineAt, syntaxErrorOffset } from './json-position';
import { originsOf } from './compendium-origins';
import { keepsNumbers, KnownItems, spellingOf } from './json-spelling';
import {
	appendElement,
	appendLine,
	cutElement,
	elementsOf,
	insertElement,
	memberSpan,
	newJson,
	rootSpan,
	sameJson,
	Span,
	Spelling,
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

/** A book by its name alone, as its own file and a draft hold it. */
export function bookName({ id, name, updates }: BookName): BookName {
	return { id, name, ...(updates === undefined ? {} : { updates }) };
}

/** A file that may be changed. */
export interface OpenedFile {
	ok: true;
	file: string;
	/** The file's byte order mark, or nothing. */
	mark: string;
	/** The file after it. */
	text: string;
	root: JsonObject;
}

/** A book's file, whose entries may be changed. */
export interface OpenedBook extends OpenedFile {
	/** The book's id, as written. */
	book: string;
	entries: readonly unknown[];
}

/** A file whose kinds may be changed: a book's, or the game's own. */
export interface OpenedKinds extends OpenedFile {
	/** The book's id, as written, or null for the game's own. */
	book: string | null;
	/** None where a book has no such list yet. */
	kinds: readonly unknown[];
}

/** A game's own file, whose name may be changed as well. */
export interface OpenedSystem extends OpenedKinds {
	book: null;
	system: JsonObject;
}

/** A file whose variables may be changed: a book's, or the game's own. */
export interface OpenedVariables extends OpenedFile {
	/** The book's id, as written, or null for the game's own. */
	book: string | null;
	/** None where the file has no such list yet. */
	variables: readonly unknown[];
}

/** The id of the game a file is of, as written, or null where it is no game's own. */
export function gameOf({ root }: OpenedFile): string | null {
	return namedIn(root, 'system');
}

export type Changed = { ok: true; text: string } | Refusal;

export function isJsonObject(value: unknown): value is JsonObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const refuseIn = (file: string, said: string): Refusal => ({ ok: false, said: `${file} ${said}` });

/** The start of every change: the text as JSON, its mark set aside. `null` for a root that is no object. */
function openJson(whole: string, file: string): (Omit<OpenedFile, 'root'> & { root: JsonObject | null }) | Refusal {
	const mark = whole.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : '';
	const text = whole.slice(mark.length);
	let root: unknown;
	try {
		root = JSON.parse(text);
	} catch {
		const offset = syntaxErrorOffset(text);
		const where = offset === null ? '' : ` at line ${lineAt(text, offset)}`;
		return refuseIn(file, `is not valid JSON${where}. Fix it there in a text editor, then try again.`);
	}
	return { ok: true, file, mark, text, root: isJsonObject(root) ? root : null };
}

/** The usable id a root names under `key`, or null. */
function namedIn(root: JsonObject | null, key: 'book' | 'system'): string | null {
	const named = root?.[key];
	const id = isJsonObject(named) && typeof named.id === 'string' ? named.id.trim() : '';
	return isCompendiumId(id) ? id : null;
}

/** Read a book's whole text for a change to an entry. `file` is its path inside the game's folder. */
export function openBook(whole: string, file: string): OpenedBook | Refusal {
	const open = openJson(whole, file);
	if (!open.ok) return open;
	const { root } = open;
	const book = namedIn(root, 'book');
	if (root === null || book === null) {
		return refuseIn(file, 'names no book. Give it "book": { "id": "…", "name": "…" } in a text editor, then try again.');
	}
	if (!Array.isArray(root.entries)) {
		return refuseIn(file, 'has no "entries" list. Give it one in a text editor, then try again.');
	}
	return { ...open, root, book, entries: root.entries as unknown[] };
}

/** The same for a change to a kind it declares. One that declares none yet gets the list with its first. */
export function openBookKinds(whole: string, file: string): OpenedKinds | Refusal {
	const open = openBook(whole, file);
	if (!open.ok) return open;
	const { kinds } = open.root;
	if (kinds !== undefined && !Array.isArray(kinds)) {
		return refuseIn(file, 'holds "kinds" that is not a list. Make it a list in a text editor, then try again.');
	}
	return { ...open, kinds: (kinds ?? []) as unknown[] };
}

/** Read a game's own file for a change to the game's name or to a kind. */
export function openSystem(whole: string, file: string): OpenedSystem | Refusal {
	const open = openJson(whole, file);
	if (!open.ok) return open;
	const { root } = open;
	if (root === null || namedIn(root, 'system') === null) {
		return refuseIn(file, 'names no system. Give it "system": { "id": "…", "name": "…" } in a text editor, then try again.');
	}
	if (!Array.isArray(root.kinds)) {
		return refuseIn(file, 'has no "kinds" list. Give it one in a text editor, then try again.');
	}
	return { ...open, root, book: null, kinds: root.kinds as unknown[], system: root.system as JsonObject };
}

/** Read a file for a change to a variable. One that lists none yet gets the list with its first. */
function openVariables(open: OpenedBook | OpenedSystem | Refusal): OpenedVariables | Refusal {
	if (!open.ok) return open;
	const { variables } = open.root;
	if (variables !== undefined && !Array.isArray(variables)) {
		return { ok: false, said: `The "variables" of ${open.file} is not a list. Make it a list, then add this.` };
	}
	return { ...open, variables: (variables ?? []) as unknown[] };
}

export const openBookVariables = (whole: string, file: string): OpenedVariables | Refusal => openVariables(openBook(whole, file));
export const openSystemVariables = (whole: string, file: string): OpenedVariables | Refusal => openVariables(openSystem(whole, file));

/** Why a file that is not UTF-8 is not written. */
export function notUtf8(file: string, line: number): string {
	return `${file} is not saved as UTF-8 text (line ${line}), so saving here would damage it. Save it as UTF-8 in a text editor, then try again.`;
}

/** A list of a file's that a change is made in. */
interface ListIn {
	open: OpenedFile;
	key: 'entries' | 'kinds' | 'variables';
	items: readonly unknown[];
}

const entriesOf = (open: OpenedBook): ListIn => ({ open, key: 'entries', items: open.entries });
const kindsOf = (open: OpenedKinds): ListIn => ({ open, key: 'kinds', items: open.kinds });
const variablesOf = (open: OpenedVariables): ListIn => ({ open, key: 'variables', items: open.variables });

/** Where the list is in the text, or null where the file has none yet. */
function listSpan({ open: { text }, key }: ListIn): Span | null {
	return memberSpan(text, rootSpan(text), key);
}

/** The changed text with its mark back in front, where it says what it should and nothing else. */
function checked(open: OpenedFile, text: string, now: JsonObject, known: KnownItems | null = null): Changed {
	let said: unknown;
	try {
		said = JSON.parse(text);
	} catch {
		said = undefined;
	}
	if (sameJson(said, { ...open.root, ...now }) && keepsNumbers(open.text, text, known)) return { ok: true, text: open.mark + text };
	return unsure(open);
}

/** The change cannot be made alone, or nothing can tell whether it was. */
function unsure({ file }: OpenedFile): Refusal {
	return {
		ok: false,
		said: `${file} could not be changed without changing something else in it, so it was left as it is. Make this change in a text editor.`,
	};
}

function changeIn(list: ListIn, at: number, now: JsonObject, splice: Splice, from: readonly number[] | null = null, spelled?: Spelling): Changed {
	const { open, key, items } = list;
	const span = elementsOf(open.text, listSpan(list) as Span)[at] as Span;
	const text = splice(open.text, span, now, from === null ? null : { list: now.modifiers, from }, spelled);
	const known = from === null ? null : { way: [key, at, 'modifiers'], from };
	return checked(open, text, { [key]: items.map((one, index) => (index === at ? now : one)) }, known);
}

function addTo(list: ListIn, item: unknown, spelled: Spelling | undefined): Changed {
	const { open, key, items } = list;
	const span = listSpan(list);
	const now = { [key]: [...items, item] };
	const text = span === null
		? spliceValue(open.text, rootSpan(open.text), { ...open.root, ...now }, null, { [key]: { [items.length]: spelled } })
		: appendElement(open.text, span, item, spelled);
	return checked(open, text, now);
}

/**
 * Turn the entry at `at` into `now`. What it keeps, it keeps as it was written.
 * `readAs` has what each of its modifiers was read as, undefined for a new one,
 * where they were changed: a modifier has no id to tell which it is. `spelled` is of
 * what the file may not have, such as a modifier an Undo brought back.
 */
export function changeEntry(
	open: OpenedBook,
	at: number,
	now: JsonObject,
	readAs: readonly unknown[] | null = null,
	spelled?: Spelling,
	splice: Splice = spliceValue,
): Changed {
	const { text } = open;
	const list = entriesOf(open);
	const span = elementsOf(text, listSpan(list) as Span)[at] as Span;
	const items = readAs === null || !Array.isArray(now.modifiers) ? null : memberSpan(text, span, 'modifiers');
	if (readAs === null || items === null) return changeIn(list, at, now, splice, null, spelled);
	const from = originsOf(elementsOf(text, items).map(({ start, end }) => text.slice(start, end)), readAs);
	return from === null ? unsure(open) : changeIn(list, at, now, splice, from, spelled);
}

/** Add an entry after the ones there are, its numbers spelled as they were where it is a copy. */
export function addEntry(open: OpenedBook, entry: JsonObject, spelled?: Spelling): Changed {
	return addTo(entriesOf(open), entry, spelled);
}

/** The same two of a kind. */
export function changeKind(open: OpenedKinds, at: number, now: JsonObject, splice: Splice = spliceValue): Changed {
	return changeIn(kindsOf(open), at, now, splice);
}

export function addKind(open: OpenedKinds, kind: JsonObject, spelled?: Spelling): Changed {
	return addTo(kindsOf(open), kind, spelled);
}

/** Turn the variable at `at` into `now`. */
export function changeVariable(open: OpenedVariables, at: number, now: JsonObject, splice: Splice = spliceValue): Changed {
	return changeIn(variablesOf(open), at, now, splice);
}

/** The text with these at the end of its `variables`, each on a line of its own. */
function withVariables(text: string, added: readonly JsonObject[], spelled: readonly (Spelling | undefined)[]): string {
	return added.reduce((held, one, at) => appendLine(held, memberSpan(held, rootSpan(held), 'variables') as Span, one, spelled[at]), text);
}

/** Add variables after the ones there are, their numbers spelled as they were. The first of a file adds the list. */
export function addVariables(open: OpenedVariables, added: readonly JsonObject[], spelled: readonly (Spelling | undefined)[] = []): Changed {
	const root = rootSpan(open.text);
	const started = listSpan(variablesOf(open)) === null ? spliceValue(open.text, root, { ...open.root, variables: [] }) : open.text;
	return checked(open, withVariables(started, added, spelled), { variables: [...open.variables, ...added] });
}

/** How the numbers of one item of a file that can be read are spelled. */
export function spellingIn(whole: string, key: ListIn['key'], at: number): Spelling | undefined {
	const text = withoutMark(whole);
	const list = memberSpan(text, rootSpan(text), key);
	const item = list === null ? undefined : elementsOf(text, list)[at];
	return item === undefined ? undefined : spellingOf(text.slice(item.start, item.end));
}

/** Which of a file's kinds the reader uses under `id`, or -1. */
export function kindIndex({ kinds }: Pick<OpenedKinds, 'kinds'>, id: string): number {
	return kinds.findIndex((one) => tieKey(idOf(one)) === tieKey(id));
}

/** Which of a file's variables the reader uses first under a spelling, which it compares exactly, or -1. */
export function variableIndex({ variables }: Pick<OpenedVariables, 'variables'>, id: string): number {
	return variables.findIndex((one) => idOf(one) === id);
}

/** How many of a file's variables have a spelling. */
export function spelledSo({ variables }: Pick<OpenedVariables, 'variables'>, id: string): number {
	return variables.filter((one) => idOf(one) === id).length;
}

/** Give the game another name. */
export function renameGame(open: OpenedSystem, name: string, splice: Splice = spliceValue): Changed {
	const span = memberSpan(open.text, rootSpan(open.text), 'system') as Span;
	const system = { ...open.system, name };
	return checked(open, splice(open.text, span, system), { system });
}

/** What a delete of an entry, a kind or a variable took out, and what puts it back. */
export interface CutItem {
	/** Its own characters. */
	element: string;
	/** Everything that was removed, and where it goes back while nothing else has changed. */
	cut: string;
	at: number;
	/** What the file was left as, to tell that nothing has. */
	left: string;
	/** The id of the one before it, or null where it was the first. */
	after: string | null;
	/** The other files of its book that held its id already, which is no reason to refuse it back. */
	beside?: readonly string[];
	/** Of a variable, how many more its own file listed under its spelling, which is none either. */
	twins?: number;
}

export type Removed = { ok: true; text: string; cut: CutItem } | Refusal;

function idOf(entry: unknown): string {
	return isJsonObject(entry) && typeof entry.id === 'string' ? entry.id.trim() : '';
}

function takeOut(list: ListIn, at: number): Removed {
	const { open, key, items } = list;
	const cut = cutElement(open.text, listSpan(list) as Span, at);
	if (cut === null) throw new RangeError(`${open.file} has nothing at ${at} of "${key}"`);
	const { text } = cut;
	const done = checked(open, text, { [key]: items.filter((_, index) => index !== at) });
	if (!done.ok) return done;
	const before = items[at - 1];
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

function putBackIn(list: ListIn, cut: CutItem): Changed {
	const { open, key, items } = list;
	const span = listSpan(list);
	const item = JSON.parse(cut.element) as unknown;
	// The list itself went meanwhile.
	if (span === null) return addTo(list, item, spellingOf(cut.element));
	const back = (text: string, at: number): Changed =>
		checked(open, text, { [key]: [...items.slice(0, at), item, ...items.slice(at)] });
	if (isAsLeft(open, cut)) {
		const before = elementsOf(open.text, span).filter(({ start }) => start < cut.at);
		return back(open.text.slice(0, cut.at) + cut.cut + open.text.slice(cut.at), before.length);
	}
	const found = cut.after === null ? -1 : items.findIndex((one) => idOf(one) === cut.after);
	const after = cut.after !== null && found === -1 ? items.length - 1 : found;
	return back(insertElement(open.text, span, after, cut.element), after + 1);
}

/** Whether a file is as a delete left it, so that what went goes back whatever else it holds. */
export function isAsLeft({ text }: OpenedFile, { left }: CutItem): boolean {
	return fingerprint(text) === left;
}

/** Take the entry at `at` out. */
export function removeEntry(open: OpenedBook, at: number): Removed {
	return takeOut(entriesOf(open), at);
}

export function removeKind(open: OpenedKinds, at: number): Removed {
	return takeOut(kindsOf(open), at);
}

export function removeVariable(open: OpenedVariables, at: number): Removed {
	return takeOut(variablesOf(open), at);
}

/**
 * Put a deleted entry back: byte for byte where the file is as the delete left
 * it, and otherwise after the entry it followed, or last where that one is gone.
 */
export function putEntryBack(open: OpenedBook, cut: CutItem): Changed {
	return putBackIn(entriesOf(open), cut);
}

export function putKindBack(open: OpenedKinds, cut: CutItem): Changed {
	return putBackIn(kindsOf(open), cut);
}

export function putVariableBack(open: OpenedVariables, cut: CutItem): Changed {
	return putBackIn(variablesOf(open), cut);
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
export function newBookText(book: BookName, entry: JsonObject, spelled?: Spelling): string {
	return newJson({ book: bookName(book), entries: [entry] }, { entries: { 0: spelled } });
}

/** The same with nothing in it yet: the empty list the reader asks every book for. */
export function newEmptyBook(book: BookName): string {
	return newJson({ book: bookName(book), entries: [] });
}

/** The same holding a kind, beside the empty list the reader asks every book for. */
export function newBookOfKind(book: BookName, kind: JsonObject, spelled?: Spelling): string {
	return newJson({ book: bookName(book), kinds: [kind], entries: [] }, { kinds: { 0: spelled } });
}

/** The same holding variables. */
export function newBookOfVariables(book: BookName, variables: readonly JsonObject[], spelled: readonly (Spelling | undefined)[] = []): string {
	return withVariables(newJson({ book: bookName(book), variables: [], entries: [] }), variables, spelled);
}

/** A new game's own file, with no kinds unless told. */
export function newSystemText(system: { id: string; name: string }, kinds: readonly JsonObject[] = []): string {
	return newJson({ system: { id: system.id, name: system.name }, kinds });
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
