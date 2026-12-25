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
import { CompendiumSystem, tieKey } from './parse/compendium';
import { BookName, CutEntry, isJsonObject, JsonObject } from './parse/compendium-edit';
import { isUntouched, settled, TypedEntry, withTyped } from './parse/compendium-typed';
import { sameJson } from './parse/json-splice';

/** The two calls the store is kept through, or a stand-in in memory. */
export interface DraftStorage {
	load(key: string): unknown;
	/** Null takes the key away. Throws where the device refuses. */
	save(key: string, value: unknown): void;
}

/** One entry with unsaved text. */
export interface EntryDraft {
	/** Which form it belongs to (`tagOf`). Never written to a file. */
	tag: string;
	system: string;
	kind: string;
	book: BookName;
	/** The book does not exist yet, and is made with this entry. */
	newBook?: true;
	/** The entry's file and id when it was read, or null for one never saved. */
	file: string | null;
	id: string | null;
	/** The id a new entry was about to be written under, kept from before the write. */
	pending?: string;
	/** What the entry said when what was typed began. */
	base: JsonObject;
	typed: TypedEntry;
}

/** One entry deleted here, and what puts it back. */
export interface DeletedEntry {
	tag: string;
	system: string;
	kind: string;
	book: BookName;
	file: string;
	id: string;
	name: string;
	cut: CutEntry;
	/** The entry is in its file again, and only its unsaved text is left to put back. */
	back?: true;
	/** Its unsaved text, which comes back with it. */
	draft?: EntryDraft;
}

export const DRAFT_KEYS = 100;
export const DELETED_KEY = 'sheetsmith-compendium-deleted';
/** The book saved to last, by game. A few letters each, so it is outside the count of `DRAFT_ROOM`. */
export const LAST_BOOK_KEY = 'sheetsmith-compendium-last-book';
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

/** A tag of its own for something new. */
export function newTag(): string {
	return `new:${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Whether what a draft holds is in the files already: it was saved, and Obsidian
 * closed before the draft was dropped.
 */
export function isSaved(draft: EntryDraft, system: CompendiumSystem): boolean {
	const id = draft.id ?? draft.pending;
	if (id === undefined || tieKey(system.id) !== tieKey(draft.system)) return false;
	const held = system.places.get(tieKey(`${draft.book.id}/${id}`));
	if (held === undefined) return false;
	if (draft.id !== null) return isUntouched(settled(draft.typed, held.raw));
	return sameJson(besidesId(held.raw), besidesId(withTyped(draft.base, draft.typed)));
}

/** A new entry without the two parts its save adds. */
function besidesId(entry: JsonObject): JsonObject {
	return Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'id' && key !== 'kind'));
}

function isBook(value: unknown): value is BookName {
	return isJsonObject(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

/** Whether a stored value is a draft, as far as what reads one relies on. */
function isDraft(value: unknown): value is EntryDraft {
	return (
		isJsonObject(value) &&
		['tag', 'system', 'kind'].every((key) => typeof value[key] === 'string') &&
		['file', 'id'].every((key) => value[key] === null || typeof value[key] === 'string') &&
		isBook(value.book) &&
		isJsonObject(value.base) &&
		isJsonObject(value.typed)
	);
}

function isDeleted(value: unknown): value is DeletedEntry {
	return (
		isJsonObject(value) &&
		['tag', 'system', 'kind', 'file', 'id', 'name'].every((key) => typeof value[key] === 'string') &&
		isBook(value.book) &&
		isJsonObject(value.cut) &&
		['element', 'cut', 'left'].every((key) => typeof (value.cut as JsonObject)[key] === 'string')
	);
}

const sizeOf = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

interface Held {
	draft: EntryDraft;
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
	private gone: DeletedEntry[] = [];
	private goneSize = 0;
	private goneStored = true;
	/** What the last delete pushed out, by its tag: back again where that delete did not happen. */
	private pushedOut: { by: string; gone: readonly DeletedEntry[] } = { by: '', gone: [] };
	/** The deletes asked for and not yet known to have happened, by tag. */
	private readonly undecided = new Set<string>();
	/** The writes on their way, by the draft each was asked for. */
	private readonly writes = new Map<string, Promise<void>>();
	/** What each new entry became when it was saved, nothing typed, by the draft it had before. */
	private readonly saved = new Map<string, EntryDraft>();
	private loaded = false;
	private readonly listeners = new Set<DraftListener>();
	private readonly store = debounce(() => this.write(), DRAFT_WAIT, true);

	constructor(private readonly storage: DraftStorage) {}

	/** Every draft of a game, the oldest first. */
	of(system: string): readonly EntryDraft[] {
		this.open();
		return [...this.held.values()]
			.map(({ draft }) => draft)
			.filter((draft) => tieKey(draft.system) === tieKey(system));
	}

	get(tag: string): EntryDraft | null {
		this.open();
		return this.held.get(tag)?.draft ?? null;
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
	keep(draft: EntryDraft, by?: unknown): void {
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
	becomes(tag: string, entry: EntryDraft, by?: unknown): void {
		this.saved.set(tag, { ...entry, typed: {} });
		// Told whether or not a draft was held, since a form nobody typed in is saved too.
		if (this.held.has(tag)) this.drop(tag, by);
		else this.tell(tag, by);
		if (entry.tag === tag) this.saved.delete(tag);
	}

	/** What an entry became when it was saved, by the draft it had, or null where it was not. */
	becameOf(tag: string): EntryDraft | null {
		return this.saved.get(tag) ?? null;
	}

	/** Store now whatever is waiting: the tab closes, or the app goes to the background. */
	flush(): void {
		this.store.cancel();
		this.write();
	}

	/** The game's entries deleted here, the last first. */
	deletedIn(system: string): readonly DeletedEntry[] {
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
	keepDeleted(entry: DeletedEntry): void {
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
	isBack(left: DeletedEntry): void {
		this.open();
		this.writeDeleted([left, ...this.gone.filter(({ tag }) => tag !== left.tag)]);
		this.tell('', this);
	}

	/** The deleted entries as they were before this one. */
	private besidesDeleted(tag: string): readonly DeletedEntry[] {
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
				this.held.set(value.tag, { draft: value, slot, size: sizeOf(value), dirty: false, problem: null });
			} else this.unreadable.set(slot, value === undefined ? 0 : sizeOf(value));
		}
		const gone = this.load(DELETED_KEY);
		this.gone = Array.isArray(gone) ? (gone as unknown[]).filter(isDeleted) : [];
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
	private writeDeleted(gone: readonly DeletedEntry[]): void {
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
	private storeDeleted(gone: readonly DeletedEntry[]): boolean {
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
