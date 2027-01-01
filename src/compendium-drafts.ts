/*
 * What a user typed in the compendium editor and has not saved, what they deleted
 * there, and the book they saved to last, kept on this device
 * (`docs/features/compendium-entry-editor.md`, **Q5**, **Q9**, **Q10**).
 *
 * **One key for each draft, so typing writes only the draft being typed.** The
 * app lists no keys, so the numbers are the list: all of them are read once, when
 * the editor first asks, and a new draft takes the first free one. There is no
 * index to fall out of step, so a draft is one write, and none can be written and
 * then not found.
 *
 * **It is one store for every tab.** Everything is held here and mirrored to the
 * device, so two tabs never take one number, and a draft the device will not take
 * stays while Obsidian is open and says so.
 *
 * **It is also where a form learns what became of its entry**, since the form that
 * asked for a write may be closed, and another opened on the same entry, before
 * the write is over: which entries are being written, and which entry each new
 * one became. What a form held itself may be old by then, and this never is.
 *
 * Never a vault file, which would be a write nobody asked for, and never the
 * plugin's settings, which may sync, so two devices would erase each other's text.
 */

import { debounce } from 'obsidian';
import { CompendiumSystem, KindPlace, kindIn, tieKey } from './parse/compendium';
import { BookName, CutItem, isJsonObject, JsonObject } from './parse/compendium-edit';
import { sameName } from './parse/compendium-file';
import { conversionsOf, copiedFrom, isUntouched, settled, TypedEntry, TypedModifier, withoutNone, withTyped } from './parse/compendium-typed';
import { settledKind, TypedKind, typedOnto } from './parse/compendium-typed-kind';
import { settledVariable, TypedVariable } from './parse/compendium-typed-variable';
import type { VariablePlace } from './parse/compendium-variables';
import { restored } from './parse/json-spelling';
import { sameJson, Spelling } from './parse/json-splice';

/** The two calls the store is kept through, or a stand-in in memory. */
export interface DraftStorage {
	load(key: string): unknown;
	/** Null takes the key away. Throws where the device refuses. */
	save(key: string, value: unknown): void;
}

/** One thing with unsaved text: an entry, a kind, a variable, or a game's name. */
interface Unsaved<Typed> {
	/** Which form it belongs to (`entryTag`). Never written to a file. */
	tag: string;
	/** The game's id. Nothing for a new game. */
	system: string;
	/** Its book, or null where it is in the game's own file. */
	book: BookName | null;
	/** The book does not exist yet, and is made with this. */
	newBook?: true;
	/** Its file and id when it was read, or null for one never saved. */
	file: string | null;
	id: string | null;
	/** The id a new one was about to be written under, kept from before the write. */
	pending?: string;
	/** What it said when what was typed began. */
	base: JsonObject;
	/**
	 * How its file spelled its numbers. Absent where that is how their values print,
	 * and in one stored before this was held, whose numbers are written from their values.
	 */
	spelled?: Spelling;
	typed: Typed;
}

/** An entry. It says no `what`, as those stored before there was another. */
export interface EntryDraft extends Unsaved<TypedEntry> {
	what?: undefined;
	kind: string;
	book: BookName;
}

/**
 * One file's part of a kind, or a whole new one. `file` is null and `base` empty
 * where the book it goes into does not declare the kind yet.
 */
export interface KindDraft extends Unsaved<TypedKind> {
	what: 'kind';
}

/** A variable of the file that lists it, or a new one. */
export interface VariableDraft extends Unsaved<TypedVariable> {
	what: 'variable';
}

/** What was typed of a game: its name. */
export interface TypedGame {
	name?: string;
}

/** A game's name, or a new game. */
export interface GameDraft extends Unsaved<TypedGame> {
	what: 'game';
	book: null;
}

export type Draft = EntryDraft | KindDraft | VariableDraft | GameDraft;

/** One thing deleted here, and what puts it back. */
interface Gone {
	tag: string;
	system: string;
	/** Its kind's id. A kind's own, and nothing for a variable. */
	kind: string;
	file: string;
	id: string;
	name: string;
	cut: CutItem;
	/** It is in its file again, and only its unsaved text is left to put back. */
	back?: true;
}

export interface DeletedEntry extends Gone {
	what?: undefined;
	book: BookName;
	/** Its unsaved text, which comes back with it. */
	draft?: EntryDraft;
}

/** One file's part of a kind. */
export interface DeletedKind extends Gone {
	what: 'kind';
	book: BookName | null;
	draft?: KindDraft;
}

export interface DeletedVariable extends Gone {
	what: 'variable';
	book: BookName | null;
	draft?: VariableDraft;
}

export type Deleted = DeletedEntry | DeletedKind | DeletedVariable;

export const DRAFT_KEYS = 100;
export const DELETED_KEY = 'sheetsmith-compendium-deleted';
/** The book saved to last, by game. A few letters each, so it is outside the count of `DRAFT_ROOM`. */
export const LAST_BOOK_KEY = 'sheetsmith-compendium-last-book';
/** The game used last, by its id. As small, and outside that count too. */
export const LAST_GAME_KEY = 'sheetsmith-compendium-last-game';
export const draftKey = (slot: number): string => `sheetsmith-compendium-draft-${slot}`;
/** How many deleted entries are kept. */
export const DELETED_KEPT = 20;
/** All the keys together, in bytes. */
export const DRAFT_ROOM = 1024 * 1024;
/** How long after the last key typed text is stored. */
export const DRAFT_WAIT = 500;

const LOST = 'Not saved, and lost if Obsidian closes';
export const TOO_MANY = `${LOST}: ${DRAFT_KEYS} unsaved texts are already waiting. Save or discard one.`;
export const NO_ROOM = `${LOST}: there is no room left on this device.`;

/** The draft an entry's form has: one for each entry, whichever tab it is in. */
export function entryTag(system: string, book: string, id: string): string {
	return `entry:${tieKey(`${system}/${book}/${id}`)}`;
}

/** The draft of the user's version of another entry, so that asking twice finds the first. */
export function versionTag(system: string, tie: string): string {
	return `version:${tieKey(`${system}/${tie}`)}`;
}

/** The one draft of a kind, whichever file it is to go into. */
export function kindTag(system: string, id: string): string {
	return `kind:${tieKey(`${system}/${id}`)}`;
}

/** The one draft of a variable. Its spelling is told apart by its capitals, as a formula does. */
export function variableTag(system: string, id: string): string {
	return `variable:${tieKey(system)}/${id}`;
}

/** The draft of a game's name. */
export function gameTag(system: string): string {
	return `game:${tieKey(system)}`;
}

/** The draft of what a deleted thing was. */
export function tagOfDeleted(gone: Deleted): string {
	switch (gone.what) {
		case 'kind':
			return kindTag(gone.system, gone.id);
		case 'variable':
			return variableTag(gone.system, gone.id);
		default:
			return entryTag(gone.system, gone.book.id, gone.id);
	}
}

/**
 * One file's part of a kind as things stand, or undefined where that file declares
 * none. The game's own part is the one of no book, whatever its file is called now.
 */
export function kindPlaceOf(
	{ declared }: Pick<CompendiumSystem, 'declared'>,
	{ id, book, file }: Pick<KindDraft, 'id' | 'book' | 'file'>,
): KindPlace | undefined {
	return declared.find(
		(one) =>
			id !== null &&
			tieKey(one.id) === tieKey(id) &&
			(book === null
				? one.book === null
				: one.book !== null && tieKey(one.book) === tieKey(book.id) && (file === null || sameName(one.file, file))),
	);
}

/** One file's variable as things stand, whether or not it is the one of its spelling that is used. */
export function variablePlaceOf(
	{ listed }: Pick<CompendiumSystem, 'listed'>,
	{ id, book, file }: Pick<VariableDraft, 'id' | 'book' | 'file'>,
): VariablePlace | undefined {
	return listed.find(
		(one) =>
			one.id === id &&
			(book === null
				? one.book === null
				: one.book !== null && tieKey(one.book) === tieKey(book.id) && (file === null || sameName(one.file, file))),
	);
}

/**
 * A draft over what its file says now, `spelled` being how that spells its numbers.
 * It takes both, so a draft moved to another reading never keeps the spelling of the last.
 */
export function begunFrom<D extends Draft>(draft: D, now: JsonObject, spelled: Spelling | undefined): D {
	const { spelled: _, ...rest } = draft;
	return { ...rest, base: now, ...(spelled === undefined ? {} : { spelled }) } as D;
}

/** Where a draft's thing is in the files now, or null where it is nowhere. */
export function placeOf(draft: Draft, system: CompendiumSystem, id = draft.id): { file: string; raw: JsonObject; spelled?: Spelling } | null {
	if (draft.what === 'game') return id === null ? null : { file: system.file, raw: system.raw };
	if (draft.what === 'kind') return kindPlaceOf(system, { ...draft, id }) ?? null;
	if (draft.what === 'variable') return variablePlaceOf(system, { ...draft, id }) ?? null;
	return id === null ? null : (system.places.get(tieKey(`${draft.book.id}/${id}`)) ?? null);
}

/** What was typed, by whatever a draft is of, without what `now` already says. */
export function settledIn<D extends Draft>(draft: D, now: JsonObject): D['typed'] {
	switch (draft.what) {
		case 'kind':
			return settledKind(draft.typed, now, draft.base);
		case 'variable':
			return settledVariable(draft.typed, now);
		case 'game':
			// Of a new one, an emptied name is nothing typed. Of a game whose file has none, it is a change, and cannot be saved.
			return draft.typed.name === undefined || draft.typed.name.trim() === (now.name ?? (draft.id === null ? '' : undefined)) ? {} : draft.typed;
		default:
			return settled(draft.typed, now);
	}
}

/** What was typed, to be held over the thing as its file has it now, which may say something else than its `base`. */
export function typedOver<D extends Draft>(draft: D, now: JsonObject): D['typed'] {
	return draft.what === 'kind' ? typedOnto(draft.typed, draft.base, now) : settledIn(draft, now);
}

/** A tag of its own for something new. */
export function newTag(): string {
	return `new:${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Whether what a draft holds is in the files already: it was saved, and Obsidian
 * closed before the draft was dropped.
 */
export function isSaved(draft: Draft, system: CompendiumSystem): boolean {
	const id = draft.id ?? draft.pending;
	if (id === undefined) return false;
	// A new game's draft names no game: it is the one it was about to be.
	if (tieKey(system.id) !== tieKey(draft.what === 'game' ? id : draft.system)) return false;
	// A variable saved under another spelling is found by that one, once the one it had is gone.
	const respelled = draft.what === 'variable' && draft.pending !== undefined && placeOf(draft, system, id) === null ? draft.pending : id;
	const held = placeOf(draft, system, respelled);
	if (held === null) return false;
	if (draft.id !== null || draft.what !== undefined) return isUntouched(settledIn(draft, held.raw));
	// What it converts is no typing, so its draft never holds it, and its save writes it.
	const fields = { ...conversionsOf(draft, kindIn(system, draft.kind)?.fields ?? [], copiedFrom(draft.base, system)), ...draft.typed.fields };
	return sameJson(besidesId(held.raw), besidesId(withTyped(draft.base, withoutNone({ ...draft.typed, fields }))));
}

/** A new entry without the two parts its save adds. */
function besidesId(entry: JsonObject): JsonObject {
	return Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'id' && key !== 'kind'));
}

function isBook(value: unknown): value is BookName {
	return isJsonObject(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

/** Whether a stored value is a draft, as far as what reads one relies on. */
function isDraft(value: unknown): value is Draft {
	if (
		!isJsonObject(value) ||
		!['tag', 'system'].every((key) => typeof value[key] === 'string') ||
		!['file', 'id'].every((key) => value[key] === null || typeof value[key] === 'string') ||
		!isJsonObject(value.base) ||
		!isJsonObject(value.typed)
	) return false;
	switch (value.what) {
		case undefined:
			return typeof value.kind === 'string' && isBook(value.book);
		case 'kind':
		case 'variable':
			return value.book === null || isBook(value.book);
		default:
			return value.what === 'game' && value.book === null;
	}
}

function isDeleted(value: unknown): value is Deleted {
	return (
		isJsonObject(value) &&
		(value.what === undefined || value.what === 'kind' || value.what === 'variable') &&
		['tag', 'system', 'kind', 'file', 'id', 'name'].every((key) => typeof value[key] === 'string') &&
		(isBook(value.book) || (value.what !== undefined && value.book === null)) &&
		isJsonObject(value.cut) &&
		['element', 'cut', 'left'].every((key) => typeof (value.cut as JsonObject)[key] === 'string')
	);
}

/** A stored draft with the numbers that JSON has only `null` for, which its spelling still tells. */
function asKept(draft: Draft): Draft {
	const held = { ...draft, base: restored(draft.base, draft.spelled) as JsonObject };
	if (held.what !== undefined || !Array.isArray(held.typed.modifiers)) return held;
	const kept = (one: TypedModifier): TypedModifier => (isJsonObject(one) && 'was' in one ? { ...one, was: restored(one.was, (one as TypedModifier).spelled) } : one);
	return { ...held, typed: { ...held.typed, modifiers: (held.typed.modifiers as TypedModifier[]).map(kept) } };
}

/** The same of the text kept with something deleted. */
function deletedAsKept(gone: Deleted): Deleted {
	return isDraft(gone.draft) ? ({ ...gone, draft: asKept(gone.draft) } as Deleted) : gone;
}

const sizeOf = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

interface Held {
	draft: Draft;
	/** Its key's number, or null while the device does not have it. */
	slot: number | null;
	/** What its key takes. */
	size: number;
	dirty: boolean;
	/** Why the device does not have what is held. */
	problem: string | null;
}

/** Hears of a draft that changed, by its tag, and who changed it. An empty tag is a deleted entry. */
export type DraftListener = (tag: string, by: unknown) => void;

export class CompendiumDrafts {
	private readonly held = new Map<string, Held>();
	/** Numbers whose key holds something that cannot be read, and what it takes. */
	private readonly unreadable = new Map<number, number>();
	private gone: Deleted[] = [];
	private goneSize = 0;
	private goneStored = true;
	/** What the last delete pushed out, by its tag: back again where that delete did not happen. */
	private pushedOut: { by: string; gone: readonly Deleted[] } = { by: '', gone: [] };
	/** The deletes asked for and not yet known to have happened, by tag. */
	private readonly undecided = new Set<string>();
	/** The writes on their way, by the draft each was asked for. */
	private readonly writes = new Map<string, Promise<void>>();
	/** What each new one became when it was saved, nothing typed, by the draft it had before. */
	private readonly saved = new Map<string, Draft>();
	private loaded = false;
	private readonly listeners = new Set<DraftListener>();
	private readonly store = debounce(() => this.write(), DRAFT_WAIT, true);

	constructor(private readonly storage: DraftStorage) {}

	/** Every draft of an entry of a game, the oldest first. */
	of(system: string): readonly EntryDraft[] {
		return this.every(system).filter((draft): draft is EntryDraft => draft.what === undefined);
	}

	/** Every draft of a game, its kinds', its variables' and its name's included, the oldest first. A new game's is under no name. */
	every(system: string): readonly Draft[] {
		this.open();
		return [...this.held.values()]
			.map(({ draft }) => draft)
			.filter((draft) => tieKey(draft.system) === tieKey(system));
	}

	/** One draft. A tag is made for one kind of thing, so whoever has it knows which. */
	get<D extends Draft = EntryDraft>(tag: string): D | null {
		this.open();
		return (this.held.get(tag)?.draft ?? null) as D | null;
	}

	/** How many keys hold something that cannot be read. They are left as they are. */
	get lost(): number {
		this.open();
		return this.unreadable.size;
	}

	/** Why this draft goes when Obsidian does, or null where it stays. */
	problemOf(tag: string): string | null {
		return this.held.get(tag)?.problem ?? null;
	}

	/** Hold a draft, and store it a moment after the last of these. One that says nothing new is dropped. */
	keep(draft: Draft, by?: unknown): void {
		this.open();
		// A version's tag is used again once that version was deleted.
		this.saved.delete(draft.tag);
		if (isUntouched(draft.typed)) {
			this.drop(draft.tag, by);
			return;
		}
		const before = this.held.get(draft.tag);
		this.held.set(draft.tag, {
			slot: before?.slot ?? null,
			size: before?.size ?? 0,
			problem: before?.problem ?? null,
			draft,
			dirty: true,
		});
		this.store();
		this.tell(draft.tag, by);
	}

	drop(tag: string, by?: unknown): void {
		this.open();
		const held = this.held.get(tag);
		if (held === undefined) return;
		this.held.delete(tag);
		if (held.slot !== null) this.clear(held.slot);
		// One that found no room may have it now.
		if ([...this.held.values()].some(({ problem }) => problem !== null)) this.store();
		this.tell(tag, by);
	}

	/** Whether a draft's entry is being written, whichever form asked for it. */
	isWriting(tag: string): boolean {
		return this.writes.has(tag);
	}

	/**
	 * Run one write of a draft's entry, from asking for it to settling the draft,
	 * which `work` does before it ends. Every other form on the draft then hears.
	 */
	async writing(tag: string, work: () => Promise<void>, by?: unknown): Promise<void> {
		let end = (): void => undefined;
		this.writes.set(tag, new Promise((resolve) => (end = resolve)));
		try {
			await work();
		} finally {
			this.writes.delete(tag);
			end();
			this.tell(tag, by);
		}
	}

	/** Wait until nothing is being written of a draft's entry. */
	async idle(tag: string): Promise<void> {
		let last: Promise<void> | undefined;
		for (let write = this.writes.get(tag); write !== undefined && write !== last; write = this.writes.get(tag)) {
			last = write;
			await write;
		}
	}

	/**
	 * An entry was saved, with nothing typed since: the draft is done with, and the
	 * entry is `entry` from here on. A new one is found by the draft it had for as
	 * long as somebody may ask. One saved before is said only to the forms on it, which
	 * would hold what it said until they read the file.
	 */
	becomes(tag: string, entry: Draft, by?: unknown): void {
		this.saved.set(tag, { ...entry, typed: {} });
		// Told whether or not a draft was held, since a form nobody typed in is saved too.
		if (this.held.has(tag)) this.drop(tag, by);
		else this.tell(tag, by);
		if (entry.tag === tag) this.saved.delete(tag);
	}

	/** What an entry became when it was saved, by the draft it had, or null where it was not. */
	becameOf<D extends Draft = EntryDraft>(tag: string): D | null {
		return (this.saved.get(tag) ?? null) as D | null;
	}

	/** Store now whatever is waiting: the tab closes, or the app goes to the background. */
	flush(): void {
		this.store.cancel();
		this.write();
	}

	/** The game's entries deleted here, the last first. */
	deletedIn(system: string): readonly DeletedEntry[] {
		return this.everyDeleted(system).filter((one): one is DeletedEntry => one.what === undefined);
	}

	/** The same with its kinds and its variables. */
	everyDeleted(system: string): readonly Deleted[] {
		this.open();
		return this.gone.filter((one) => tieKey(one.system) === tieKey(system));
	}

	/** Whether the deleted entries outlast Obsidian closing. */
	get deletedStay(): boolean {
		return this.goneStored;
	}

	/**
	 * Keep an entry about to be deleted, before it is. A second try takes the place
	 * of the first. **Nothing older makes way for it yet**, over the limits if need
	 * be, since the delete may not happen and the app may end before it is known:
	 * `settleDeleted` does that, once the file is written.
	 */
	keepDeleted(entry: Deleted): void {
		this.open();
		this.undecided.add(entry.tag);
		const before = this.besidesDeleted(entry.tag);
		const all = [entry, ...before];
		if (!this.storeDeleted(all)) this.writeDeleted(all.slice(0, DELETED_KEPT));
		this.pushedOut = { by: entry.tag, gone: before.filter((one) => !this.gone.includes(one)) };
		this.tell('', this);
	}

	/**
	 * This delete happened, so the oldest go, down to as many as are kept and there
	 * is room for. **Not while another is on its way**, which may not happen, and
	 * would have cost one of them for nothing.
	 */
	settleDeleted(tag: string): void {
		this.undecided.delete(tag);
		this.pushedOut = { by: '', gone: [] };
		this.trimDeleted();
	}

	private trimDeleted(): void {
		if (this.undecided.size > 0 || (this.gone.length <= DELETED_KEPT && this.room >= 0)) return;
		this.writeDeleted(this.gone.slice(0, DELETED_KEPT));
		this.tell('', this);
	}

	/** Let go of one that is back in its file, or never left it. */
	dropDeleted(tag: string): void {
		this.open();
		this.undecided.delete(tag);
		const { by, gone } = this.pushedOut;
		// One pushed out may still have been put back, by the notice that holds it.
		this.pushedOut = { by, gone: gone.filter((one) => one.tag !== tag) };
		if (!this.gone.some((one) => one.tag === tag)) return;
		this.writeDeleted(this.besidesDeleted(tag));
		this.trimDeleted();
		this.tell('', this);
	}

	/** A deleted entry is in its file again, and `left` is what there still is to put back. */
	isBack(left: Deleted): void {
		this.open();
		this.writeDeleted([left, ...this.gone.filter(({ tag }) => tag !== left.tag)]);
		this.tell('', this);
	}

	/** The deleted entries as they were before this one. */
	private besidesDeleted(tag: string): readonly Deleted[] {
		const { by, gone } = this.pushedOut;
		return [...this.gone.filter((one) => one.tag !== tag), ...(by === tag ? gone : [])];
	}

	/** The id of the book of a game that was saved to last, whatever became of it. */
	lastBook(system: string): string | null {
		const kept = this.load(LAST_BOOK_KEY);
		const book = isJsonObject(kept) && Object.hasOwn(kept, tieKey(system)) ? kept[tieKey(system)] : null;
		return typeof book === 'string' ? book : null;
	}

	savedTo(system: string, book: string): void {
		if (this.lastBook(system) === book) return;
		const kept = this.load(LAST_BOOK_KEY);
		try {
			this.storage.save(LAST_BOOK_KEY, { ...(isJsonObject(kept) ? kept : {}), [tieKey(system)]: book });
		} catch {
			// Only which book a menu starts on.
		}
	}

	/** The id of the game that was used last, whatever became of it. */
	lastGame(): string | null {
		const kept = this.load(LAST_GAME_KEY);
		return typeof kept === 'string' ? kept : null;
	}

	used(system: string): void {
		if (this.lastGame() === system) return;
		try {
			this.storage.save(LAST_GAME_KEY, system);
		} catch {
			// Only which game a tab starts on.
		}
	}

	onChange(listener: DraftListener): () => void {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	private tell(tag: string, by: unknown): void {
		for (const listener of [...this.listeners]) listener(tag, by);
	}

	/** Read every key, once, the first time anything is asked. */
	private open(): void {
		if (this.loaded) return;
		this.loaded = true;
		for (let slot = 0; slot < DRAFT_KEYS; slot++) {
			const value = this.load(draftKey(slot));
			if (value === null) continue;
			// Two keys with one tag can only be a copy too many. The later is left alone.
			if (isDraft(value) && !this.held.has(value.tag)) {
				this.held.set(value.tag, { draft: asKept(value), slot, size: sizeOf(value), dirty: false, problem: null });
			} else this.unreadable.set(slot, value === undefined ? 0 : sizeOf(value));
		}
		const gone = this.load(DELETED_KEY);
		this.gone = Array.isArray(gone) ? (gone as unknown[]).filter(isDeleted).map(deletedAsKept) : [];
		this.goneSize = this.gone.length === 0 ? 0 : sizeOf(this.gone);
	}

	/** A key's value: null where there is none, undefined where it cannot be read. */
	private load(key: string): unknown {
		try {
			return this.storage.load(key) ?? null;
		} catch {
			return undefined;
		}
	}

	private get room(): number {
		let used = this.goneSize;
		for (const size of this.unreadable.values()) used += size;
		for (const { size } of this.held.values()) used += size;
		return DRAFT_ROOM - used;
	}

	private write(): void {
		for (const [tag, held] of this.held) {
			if (!held.dirty && held.problem === null) continue;
			const problem = this.writeDraft(held);
			const told = problem !== held.problem;
			held.problem = problem;
			held.dirty = false;
			if (told) this.tell(tag, this);
		}
	}

	/** Store one draft, or say why it is not. What its key held before then stays. */
	private writeDraft(held: Held): string | null {
		const slot = held.slot ?? this.freeSlot();
		if (slot === null) return TOO_MANY;
		const size = sizeOf(held.draft);
		if (size > DRAFT_ROOM) return NO_ROOM;
		// None is taken for a draft that all of them together would not make room for.
		if (this.room + this.goneSize + held.size < size) return NO_ROOM;
		// The oldest deleted entries make way for text nobody has saved.
		while (this.room + held.size < size && this.gone.length > 0) this.writeDeleted(this.gone.slice(0, -1));
		try {
			this.storage.save(draftKey(slot), held.draft);
		} catch {
			return NO_ROOM;
		}
		held.slot = slot;
		held.size = size;
		return null;
	}

	private freeSlot(): number | null {
		const taken = new Set([...this.held.values()].map(({ slot }) => slot));
		for (let slot = 0; slot < DRAFT_KEYS; slot++) {
			if (!taken.has(slot) && !this.unreadable.has(slot)) return slot;
		}
		return null;
	}

	/** Hold the deleted entries, and store as many of them, from the last, as there is room for. */
	private writeDeleted(gone: readonly Deleted[]): void {
		const free = this.room + this.goneSize;
		let kept = gone.length;
		while (kept > 1 && sizeOf(gone.slice(0, kept)) > free) kept--;
		// The last one deleted is held whatever its size, since it is the only way back. Where it
		// does not fit alone, dropping the others would make no room for it.
		if (kept === 1 && sizeOf(gone.slice(0, 1)) > free) kept = gone.length;
		const held = gone.slice(0, kept);
		const fits = sizeOf(held) <= free || kept === 0;
		// Without the last one, which alone is over: the others stay on the device.
		if (!this.storeDeleted(fits ? held : held.slice(1)) || !fits) this.goneStored = false;
		this.gone = held;
	}

	/** Store these deleted entries, whatever they take, and answer whether the device did. */
	private storeDeleted(gone: readonly Deleted[]): boolean {
		try {
			this.storage.save(DELETED_KEY, gone.length === 0 ? null : gone);
		} catch {
			// Held while Obsidian is open, and `deletedStay` says that is all.
			return false;
		}
		this.gone = [...gone];
		this.goneStored = true;
		this.goneSize = gone.length === 0 ? 0 : sizeOf(gone);
		return true;
	}

	private clear(slot: number): void {
		try {
			this.storage.save(draftKey(slot), null);
		} catch {
			// The key keeps a draft that is done with, and the next start offers it again.
		}
	}
}

/** The app's own two calls, which keep a value by vault and by device. */
export function deviceStorage(app: {
	loadLocalStorage(key: string): unknown;
	saveLocalStorage(key: string, data: unknown): void;
}): DraftStorage {
	return {
		load: (key) => app.loadLocalStorage(key),
		save: (key, value) => app.saveLocalStorage(key, value),
	};
}
