/*
 * What a change to a game or to one of its kinds comes to
 * (`docs/features/compendium-entry-editor.md`, **Whose `system.json` it is**, **Q2**).
 *
 * It decides and never writes: every read and every write is the writer's
 * (`compendium-writer.ts`), which keeps one order for all of them and is the only
 * module that touches a file.
 *
 * **A kind may be declared in parts, by several files, and a change is to one
 * file's part.** The game's own file holds it where the game is the user's, and one of
 * their books where it is not. So a request names the file it began from, and what
 * that file said, which is nothing where its book is only now to declare the kind.
 */

import type { App } from 'obsidian';
import type { Compendiums, OpenSystem } from './compendiums';
import {
	Changed,
	couldNotWrite,
	Decided,
	DeleteOutcome,
	Failed,
	Gone,
	fileRefuses,
	keepsChanging,
	PutBackOutcome,
	Refused,
	refused,
	Target,
	WriterHands,
} from './compendium-write-outcome';
import { CompendiumSystem, fileNow, filesOf, kindGone, kindIn, KindPlace, placesOf, tieKey } from './parse/compendium';
import {
	addKind,
	BookName,
	changeKind,
	CutItem,
	gameOf,
	isAsLeft,
	JsonObject,
	kindIndex,
	newBookOfKind,
	newSystemText,
	openBookKinds,
	OpenedKinds,
	openSystem,
	putKindBack,
	removeKind,
	renameGame,
	spellingIn,
} from './parse/compendium-edit';
import { sameName, SYSTEM_FILE } from './parse/compendium-file';
import { freeId, idFromName, unreadInTheWay } from './parse/compendium-id';
import {
	declaredFieldIds,
	declares,
	heldFields,
	idsForAdded,
	partChanged,
	spellingTypedKind,
	TypedKind,
	unfitForKind,
	withTypedKind,
} from './parse/compendium-typed-kind';
import { folderNameOf } from './parse/file-name';
import { spellingOf } from './parse/json-spelling';
import { sameJson, Spelling } from './parse/json-splice';

/** One file's part of a kind, as every request here names it. */
export interface KindAddress extends Target {
	/** Null for a kind that has never been saved. */
	id: string | null;
	/** The file that declares it, by its path inside the game's folder, or null where its book does not yet. */
	file: string | null;
}

export interface SaveKindRequest extends KindAddress {
	/** What the file said of the kind when the form was drawn from it. Nothing where it said nothing. */
	base: JsonObject;
	/** How its numbers were spelled, for where it is written whole. */
	spelled: Spelling | undefined;
	typed: TypedKind;
	/** The file's part is gone, and the user asked for it to be saved again. */
	again?: boolean;
	/** Ids a new kind may not take besides those in the files. */
	besides?: readonly string[];
	/** Hear the id and the book a kind is about to be written under, before it is, where its file does not declare it yet. */
	reserve?: (id: string, book: BookName | null) => void;
}

export interface SavedKind {
	state: 'saved';
	book: BookName | null;
	id: string;
	file: string;
	/** The file's part of the kind as it is now. */
	entry: JsonObject;
	/** How its numbers are spelled there. */
	spelled: Spelling | undefined;
	/** The id each added field got, by its tag. */
	ids: ReadonlyMap<string, string>;
}

/** The game's name, or a new game, saved. */
export interface SavedGame {
	state: 'saved';
	id: string;
	file: string;
	entry: JsonObject;
}

export type SaveKindOutcome = SavedKind | Changed | Gone | Refused | Failed;
export type SaveGameOutcome = SavedGame | Changed | Refused | Failed;

/** The folder a new game would be made in, and what is there already. */
export type GameFolder =
	| { ok: true; name: string; path: string; there: boolean }
	/** The name leaves no folder, or the folder is a game's. */
	| { ok: false; said: string };

/** A file's part of a kind, found in a file that may be written. */
interface Found {
	open: OpenedKinds;
	from: string;
	file: Parameters<App['vault']['process']>[0];
	at: number;
	raw: JsonObject;
}

const isRefused = (found: object): found is Refused => 'state' in found;

const openAs = (book: BookName | null): ((whole: string, file: string) => OpenedKinds | { ok: false; said: string }) =>
	book === null ? openSystem : openBookKinds;

export class KindWriter {
	constructor(
		private readonly app: App,
		private readonly compendiums: Compendiums,
		private readonly hands: WriterHands,
	) {}

	/**
	 * The file a kind of a book's goes into: the one that declares it already, or
	 * else any kind, or else the first (**Whose `system.json` it is**).
	 */
	fileFor({ folder, system }: OpenSystem, book: BookName | null, id: string | null): string {
		if (book === null) return system.file;
		const its = system.declared.filter(isBooks(book));
		const [declaring] = its.filter((one) => id !== null && tieKey(one.id) === tieKey(id));
		const [first] = filesOf(system, book.id);
		return (
			declaring?.file ?? its[0]?.file ?? first?.file ?? unreadInTheWay(system, book.id)[0]?.file ?? this.hands.newFile(folder, book)
		);
	}

	/** Write what was typed in one file's part of a kind, and nothing else in the file. */
	save(request: SaveKindRequest): Promise<SaveKindOutcome> {
		return this.inKinds<SaveKindOutcome>(request, (opened) =>
			request.id === null ? this.decideNew(opened, request) : this.decideSave(opened, request, request.id),
		);
	}

	/** Take one file's part of a kind out of it. `before` is handed what was cut, before anything is written. */
	remove(request: KindAddress & { base: JsonObject }, before: (cut: CutItem, file: string) => void): Promise<DeleteOutcome> {
		return this.inKinds<DeleteOutcome>(request, async (opened) => {
			const found = await this.find(opened, request, request.base, request.id ?? '');
			if (found === null) return { outcome: this.goneFrom(opened, request) };
			if (isRefused(found)) return { outcome: found };
			const { open, from, file, at, raw } = found;
			if (!sameJson(raw, request.base)) return { outcome: { state: 'changed', file: open.file, now: raw, spelled: spellingIn(from, 'kinds', at) } };
			const gone = removeKind(open, at);
			if (!gone.ok) return { outcome: refused(gone.said) };
			before(gone.cut, open.file);
			return { write: { file, from, to: gone.text }, done: { state: 'deleted', file: open.file } };
		});
	}

	/** Put back what a delete took out, in the file it was in, or in its book where that file is gone. */
	putBack(request: KindAddress, cut: CutItem): Promise<PutBackOutcome> {
		return this.inKinds<PutBackOutcome>(request, async (opened) => {
			const { folder, system } = opened;
			const { book, file: was } = request;
			const id = request.id ?? '';
			for (const name of new Set([...(was === null ? [] : [was]), this.fileFor(opened, book, null)])) {
				const read = await this.hands.read(folder, name, openAs(book));
				if (read === null) continue;
				const { open, from, file } = read;
				if (!open.ok) return { outcome: refused(open.said) };
				if (!isOf(open, request)) continue;
				if (kindIndex(open, id) !== -1 && !isAsLeft(open, cut)) {
					return { outcome: refused(`${open.file} has a kind with the id "${id}" already. Delete that one, or give it another id in a text editor, then try again.`) };
				}
				const back = putKindBack(open, cut);
				return back.ok
					? { write: { file, from, to: back.text }, done: { state: 'back', file: open.file } }
					: { outcome: refused(back.said) };
			}
			if (book === null) return { outcome: keepsChanging(system.file) };
			if (filesOf(system, book.id).length > 0) return { outcome: keepsChanging(book.name) };
			const { path, inside } = this.hands.againAt(folder, { file: was, book });
			return {
				create: { path, text: newBookOfKind(book, JSON.parse(cut.element) as JsonObject, spellingOf(cut.element)) },
				done: { state: 'back', file: inside },
			};
		});
	}

	/** Give a game another name. `was` is what its file said when the form was drawn from it. */
	rename(system: string, was: unknown, name: string): Promise<SaveGameOutcome> {
		return this.inKinds<SaveGameOutcome>({ system, book: null }, async ({ folder, system: { id, file: own } }) => {
			const read = await this.hands.read(folder, own, openSystem);
			if (read === null) return { outcome: keepsChanging(own) };
			const { open, from, file } = read;
			if (!open.ok) return { outcome: refused(open.said) };
			if (!isOf(open, { system, book: null })) return { outcome: keepsChanging(own) };
			const now = open.system;
			const done: SavedGame = { state: 'saved', id, file: open.file, entry: { ...now, name } };
			if (now.name === name) return { outcome: done };
			if (!sameJson(now.name ?? null, was ?? null)) return { outcome: { state: 'changed', file: open.file, now, spelled: undefined } };
			const renamed = renameGame(open, name);
			return renamed.ok ? { write: { file, from, to: renamed.text }, done } : { outcome: refused(renamed.said) };
		});
	}

	/**
	 * Where a new game of this name would go: a folder named for it in the
	 * compendium folder, or the one there is, whatever its case.
	 */
	folderFor(name: string): GameFolder {
		const wanted = folderNameOf(name);
		if (wanted === '') return { ok: false, said: 'Give the game a name with a letter or a digit in it, since its folder is named for it.' };
		const { folder } = this.compendiums;
		const { vault } = this.app;
		const at = `${folder}/${wanted}`.toLowerCase();
		const there = vault.getFolderByPath(folder)?.children.find((one) => one.path.toLowerCase() === at)?.path;
		const path = there ?? `${folder}/${wanted}`;
		const own = path.slice(folder.length + 1);
		if (there !== undefined && vault.getFolderByPath(there) === null) {
			return { ok: false, said: `"${own}" is a file in "${folder}" already. Give the game another name.` };
		}
		if (this.compendiums.filesNamed(`${path}/${SYSTEM_FILE}`).length > 0) return { ok: false, said: hasGame(own) };
		return { ok: true, name: own, path, there: there !== undefined };
	}

	/** Make a game: its folder and its own file, marked as the user's, with `kinds` in it. `reserve` hears its id first. */
	async create(name: string, reserve: (id: string) => void, kinds: readonly JsonObject[] = []): Promise<SavedGame | Refused | Failed> {
		const inside = (path: string): string => path.slice(this.compendiums.folder.length + 1);
		let file = SYSTEM_FILE;
		try {
			const { systems, unread } = await this.compendiums.list();
			const at = this.folderFor(name);
			if (!at.ok) return refused(at.said);
			const id = freeId(idFromName(name, 'game'), systems.map((one) => one.id), unread);
			const path = `${at.path}/${SYSTEM_FILE}`;
			file = inside(path);
			reserve(id);
			const made = await this.hands.create(id, { path, text: newSystemText({ id, name }, kinds), marks: 'game' });
			if (!made) return refused(hasGame(at.name));
			return { state: 'saved', id, file, entry: { id, name } };
		} catch (error) {
			return couldNotWrite(file, error);
		}
	}

	/** Every change here depends on what every other file declares, so on nothing having changed since. */
	private inKinds<T extends { state: string }>(target: Target, decide: (opened: OpenSystem) => Promise<Decided<T>>): Promise<T | Refused | Failed> {
		const { system, book, newBook } = target;
		return this.hands.inFile<T>({ system, book, ...(newBook === true ? { newBook } : {}) }, decide, (opened) => this.compendiums.isCurrent(opened));
	}

	private async decideSave(opened: OpenSystem, request: SaveKindRequest, id: string): Promise<Decided<SaveKindOutcome>> {
		const { base, typed, book, again, reserve } = request;
		const { system } = opened;
		const found = await this.find(opened, request, base, id);
		if (found !== null && isRefused(found)) return { outcome: found };
		if (found === null) {
			if (declares(base) && again !== true) return { outcome: this.goneFrom(opened, request) };
			// Its book adds to what the game has, and this one the game has no more.
			if (!declares(base) && kindIn(system, id) === null) return { outcome: refused(kindGone(system, id)) };
			const taken = takenBy(system, id, typed);
			if (taken !== null) return { outcome: refused(taken) };
			const ids = idsForAdded(typed, [...declaredFieldIds(system, id), ...heldFields(base).map((field) => field.id)]);
			const spelled = kindIn(system, id)?.id ?? id;
			const into = this.bookFor(opened, request);
			reserve?.(id, into);
			return this.decideAdded(opened, { ...request, book: into }, spelled, withTypedKind({ id: spelled, ...base }, typed, ids), ids);
		}
		const { open, from, file, at, raw } = found;
		if (partChanged(request, raw) !== null) return { outcome: { state: 'changed', file: open.file, now: raw, spelled: spellingIn(from, 'kinds', at) } };
		const unfit = unfitForKind(raw, typed);
		if (unfit !== null) return { outcome: refused(`${open.file}: ${unfit}`) };
		const taken = takenBy(system, id, typed);
		if (taken !== null) return { outcome: refused(taken) };
		const ids = idsForAdded(typed, [...declaredFieldIds(system, id), ...heldFields(raw).map((field) => field.id)]);
		const now = withTypedKind(raw, typed, ids);
		const done = (text: string): SavedKind => ({ state: 'saved', book, id, file: open.file, entry: now, spelled: spellingIn(text, 'kinds', at), ids });
		if (sameJson(now, raw)) return { outcome: done(from) };
		const made = changeKind(open, at, now);
		return made.ok ? { write: { file, from, to: made.text }, done: done(made.text) } : { outcome: refused(made.said) };
	}

	private async decideNew(opened: OpenSystem, request: SaveKindRequest): Promise<Decided<SaveKindOutcome>> {
		const { typed, besides = [], reserve } = request;
		const { system } = opened;
		const book = this.bookFor(opened, request);
		// One that entries name and nothing declares is what putting a kind back has to give.
		const id = freeId(idFromName(typed.name ?? '', 'kind'), [...system.declared.map((one) => one.id), ...besides], system.unread);
		const ids = idsForAdded(typed, []);
		reserve?.(id, book);
		return this.decideAdded(opened, { ...request, book }, id, withTypedKind({ id }, typed, ids), ids);
	}

	/** The book it goes into: a new one's id afresh with each read, since a book may have come with it meanwhile. */
	private bookFor(opened: OpenSystem, { book, newBook }: Target): BookName | null {
		return newBook === true && book !== null ? this.hands.newBook(opened, book.name) : book;
	}

	/** Add a kind to the file its book, or the game, keeps them in. The book's file is made where it has none. */
	private async decideAdded(
		opened: OpenSystem,
		request: SaveKindRequest,
		id: string,
		entry: JsonObject,
		ids: ReadonlyMap<string, string>,
	): Promise<Decided<SaveKindOutcome>> {
		const { folder, system } = opened;
		const { book, file: was, newBook } = request;
		const spelled = spellingTypedKind(request.base, request.typed, request.spelled);
		const done = (file: string, text: string, at: number): SavedKind => ({ state: 'saved', book, id, file, entry, spelled: spellingIn(text, 'kinds', at), ids });
		const inside = newBook === true && book !== null ? this.hands.newFile(folder, book) : this.fileAgain(opened, book, was, id);
		const read = newBook === true ? null : await this.hands.read(folder, inside, openAs(book));
		if (read === null) {
			if (book === null) return { outcome: keepsChanging(system.file) };
			if (newBook !== true && system.files.some((one) => one.file === inside)) return { outcome: keepsChanging(inside) };
			const { path, inside: made } = newBook === true ? { path: `${folder}/${inside}`, inside } : this.hands.againAt(folder, { file: was, book });
			const text = newBookOfKind(book, entry, spelled);
			return { create: { path, text, ...(newBook === true ? { marks: book } : {}) }, done: done(made, text, 0) };
		}
		const { open, from, file } = read;
		if (!open.ok) return { outcome: fileRefuses(open.said) };
		if (!isOf(open, request)) return { outcome: keepsChanging(inside) };
		const place = kindIndex(open, id);
		const there = open.kinds[place] as JsonObject | undefined;
		// Its part was moved here and changed, so what is asked is the same as of any other change.
		if (there !== undefined) return { outcome: declares(request.base) ? { state: 'changed', file: inside, now: there, spelled: spellingIn(from, 'kinds', place) } : keepsChanging(inside) };
		const added = addKind(open, entry, spelled);
		return added.ok ? { write: { file, from, to: added.text }, done: done(inside, added.text, open.kinds.length) } : { outcome: fileRefuses(added.said) };
	}

	/** The file a part goes into: the one it was in, where that is its book's still. */
	private fileAgain(opened: OpenSystem, book: BookName | null, was: string | null, id: string): string {
		const still = book === null ? undefined : filesOf(opened.system, book.id).find(({ file }) => sameName(file, was));
		return still?.file ?? this.fileFor(opened, book, id);
	}

	/**
	 * One file's part of a kind: in the file it was read from, and then in its
	 * book's others, where one that says the same is that part moved. Null where it
	 * is in none.
	 */
	private async find(opened: OpenSystem, address: KindAddress, base: JsonObject, id: string): Promise<Found | Refused | null> {
		const { folder, system } = opened;
		const { book, file: was } = address;
		const others = book === null ? [] : placesOf(system, id).filter(isBooks(book)).map(({ file }) => file);
		const names = book === null ? [system.file] : [...(was === null ? [] : [was]), ...others];
		for (const name of new Set(names)) {
			const read = await this.hands.read(folder, name, openAs(book));
			if (read === null) continue;
			const { open, from, file } = read;
			if (!open.ok) return fileRefuses(open.said);
			if (!isOf(open, address)) continue;
			const at = kindIndex(open, id);
			const raw = open.kinds[at] as JsonObject | undefined;
			if (raw === undefined || (!sameName(name, was) && declares(base) && !sameJson(raw, base))) continue;
			return { open, from, file, at, raw };
		}
		return null;
	}

	private goneFrom({ system }: OpenSystem, { book, file }: KindAddress): Gone {
		return { state: 'gone', file: book === null ? system.file : file === null ? (filesOf(system, book.id)[0]?.file ?? book.name) : (fileNow(system, file) ?? file) };
	}
}

/** Why a new game cannot have a folder. */
const hasGame = (folder: string): string => `The folder "${folder}" has a game already. Give this one another name.`;

/** Whether an open file is the book's, or the game's own: another game's may have taken its place. */
function isOf(open: OpenedKinds, { system, book }: Pick<Target, 'system' | 'book'>): boolean {
	return open.book === null ? book === null && tieKey(gameOf(open) ?? '') === tieKey(system) : book !== null && tieKey(open.book) === tieKey(book.id);
}

/** Whether what a file declares is a book's. */
const isBooks = ({ id }: BookName) => ({ book }: KindPlace): boolean => book !== null && tieKey(book) === tieKey(id);

/** Why a field cannot be added under the id it was to have: the kind has come to have one. */
function takenBy(system: CompendiumSystem, kind: string, typed: TypedKind): string | null {
	const held = declaredFieldIds(system, kind);
	const taken = (typed.added ?? []).find(({ id }) => id !== undefined && held.includes(id));
	return taken === undefined
		? null
		: `${kindIn(system, kind)?.name ?? kind} has a field with the id "${taken.id}" already. Remove ${taken.name.trim() || 'yours'} here, then try again.`;
}
