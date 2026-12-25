/*
 * The one module that writes a compendium file
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**, SPEC §3.4).
 *
 * It writes only when asked to save, delete or put back one entry, and only in a
 * book marked as the user's own. It creates a book's file and the folder it sits
 * in, and deletes, renames and moves nothing.
 *
 * **Every write is made on the file as it is now.** The bytes are read and
 * decoded first, since `vault.process` hands over text that has already lost what
 * was not UTF-8, and its callback cannot wait. Everything is decided from that
 * text, and the callback writes only where it is handed the same text: a file
 * that changed in between is read and decided again. So a callback run twice
 * writes one change, and an app that altered the text on the way would be refused
 * rather than believed.
 *
 * Every outcome is a value (`docs/PATTERNS.md` §4). A refusal carries its reason
 * and not what was being done, which whoever shows it says first.
 */

import { App, normalizePath, TFile, TFolder } from 'obsidian';
import type { Compendiums, OpenSystem } from './compendiums';
import { HOMEBREW_FOLDER, notMarkedSentence, OwnBooks } from './compendium-own';
import { messageOf } from './error-message';
import { entryIndex, kindGone, kindIn, leftOut, missingSystem, tieKey } from './parse/compendium';
import {
	addEntry,
	BookName,
	changeEntry,
	CutEntry,
	ENTRY_KEYS,
	holdsId,
	idsIn,
	isJsonObject,
	JsonObject,
	newBookText,
	notUtf8,
	openBook,
	OpenedBook,
	putEntryBack,
	Refusal,
	removeEntry,
} from './parse/compendium-edit';
import { freeId, idFromName, takenIds, unreadInTheWay } from './parse/compendium-id';
import { comparedFields, differenceOf, TypedEntry, unfitFor, withTyped } from './parse/compendium-typed';
import { sameJson } from './parse/json-splice';
import { decodeUtf8 } from './parse/utf8';

/** An entry, as every request here names one. */
export interface EntryAddress {
	/** The game's id. */
	system: string;
	kind: string;
	book: BookName;
	/** Its file when it was read, by its path inside the game's folder. */
	file: string | null;
	/** Null for one that has never been saved. */
	id: string | null;
}

export interface SaveRequest extends EntryAddress {
	/** What the entry said when the form was drawn from it. */
	base: JsonObject;
	typed: TypedEntry;
	/** The book does not exist yet, and is made with this entry. */
	newBook?: boolean;
	/** The entry is gone, and the user asked for it to be saved again. */
	again?: boolean;
	/** Ids a new entry may not take besides those in the files: text waits for an entry that had one. */
	besides?: readonly string[];
	/** Hear the id a new entry is about to be written under, before it is. */
	reserve?: (id: string, book: BookName) => void;
}

export type Refused = { state: 'refused'; said: string; why?: 'mark' };
/** The write itself did not happen. Asking again may work. */
export type Failed = { state: 'failed'; said: string };
export type Changed = { state: 'changed'; file: string; now: JsonObject };
export type Gone = { state: 'gone'; file: string };
export type Saved = { state: 'saved'; book: BookName; id: string; file: string; entry: JsonObject };

export type SaveOutcome = Saved | Changed | Gone | Refused | Failed;
export type DeleteOutcome = { state: 'deleted'; file: string } | Changed | Gone | Refused | Failed;
export type PutBackOutcome = { state: 'back'; file: string } | Refused | Failed;

/** A change worked out and ready to be written, or an outcome that needs no write. */
type Decided<T> =
	| { write: { file: TFile; from: string; to: string }; done: T }
	/** `marks` is a book to mark as the user's with it. */
	| { create: { path: string; text: string; marks?: BookName }; done: T }
	| { outcome: T };

/** How many times a file that changes while it is being saved is read again. */
const ATTEMPTS = 3;

/** Thrown inside `vault.process` to leave the file alone. */
class LeftAlone extends Error {}

/** An entry found in a file that may be written. */
interface Found {
	open: OpenedBook;
	from: string;
	file: TFile;
	at: number;
	raw: JsonObject;
}

/** Whether an error says that there is no such file. */
const isMissing = (error: unknown): boolean => messageOf(error).startsWith('ENOENT');

/** Why a file could not be used, without the path on the disk that the app ends such a reason with. */
const reasonOf = (error: unknown): string => messageOf(error).replace(/,? \w+ '[^']*'$/, '');

const refused = (said: string): Refused => ({ state: 'refused', said });

const keepsChanging = (file: string): Failed => ({ state: 'failed', said: `${file} keeps changing. Try again in a moment.` });

/** Why a save in a book that is not the user's goes nowhere. */
function notMarked(book: BookName): Refused {
	return { state: 'refused', said: notMarkedSentence(book.name), why: 'mark' };
}

export class CompendiumWriter {
	constructor(
		private readonly app: App,
		private readonly compendiums: Compendiums,
		private readonly own: OwnBooks,
	) {}

	/** Why this file cannot be written, or null where it can or is not there. */
	async problemIn({ folder }: OpenSystem, file: string): Promise<string | null> {
		const read = await this.read(folder, file);
		return read === null || read.open.ok ? null : read.open.said;
	}

	/**
	 * A new book named `name`, under an id no book of the game has, and none that a
	 * file of the game is named for, in any folder and any case. A file that cannot
	 * be read holds a book too, and one the editor made is named for its id, or
	 * its text says it. Fixed later, it would share the id, and the two would be one
	 * book.
	 */
	newBook({ folder, system }: OpenSystem, name: string): BookName {
		const named = this.app.vault
			.getFiles()
			.filter(({ path }) => path.startsWith(`${folder}/`) && path.toLowerCase().endsWith('.json'))
			.map(({ path }) => path.slice(path.lastIndexOf('/') + 1, -'.json'.length));
		return { id: freeId(idFromName(name, 'book'), [...system.books.map(({ id }) => id), ...named], system.unread), name };
	}

	/**
	 * The file a new entry goes into, by its path inside the game's folder. A book
	 * none of whose files can be read has one all the same, which is the one to fix:
	 * a second one made beside it would leave out what the two share.
	 */
	fileFor({ folder, system }: OpenSystem, book: BookName, kind: string): string {
		const files = system.files.filter((one) => tieKey(one.book) === tieKey(book.id));
		const [first] = files;
		if (first === undefined) return unreadInTheWay(system, book.id)[0]?.file ?? this.newFile(folder, book);
		const withKind = files.filter(({ kinds }) => kinds.some((one) => tieKey(one) === tieKey(kind)));
		return (withKind.at(-1) ?? first).file;
	}

	/** Write what was typed in one entry, and nothing else in its file. */
	save(request: SaveRequest): Promise<SaveOutcome> {
		return this.inBook(request, (opened) =>
			request.id === null ? this.decideNew(opened, request) : this.decideSave(opened, request, request.id),
		);
	}

	/**
	 * Take one entry out of its file. `before` is handed what was cut, and is
	 * called before anything is written, so the way back exists first.
	 */
	remove(
		request: EntryAddress & { base: JsonObject },
		before: (cut: CutEntry, file: string) => void,
	): Promise<DeleteOutcome> {
		return this.inBook<DeleteOutcome>(request, async (opened) => {
			const found = await this.find(opened, request, request.id ?? '');
			if ('state' in found) return { outcome: found };
			const { open, from, file, at, raw } = found;
			// The whole of it and not only what the form shows, since all of it goes.
			if (!sameJson(raw, request.base)) return { outcome: { state: 'changed', file: open.file, now: raw } };
			const gone = removeEntry(open, at);
			if (!gone.ok) return { outcome: refused(gone.said) };
			before(gone.cut, open.file);
			return { write: { file, from, to: gone.text }, done: { state: 'deleted', file: open.file } };
		});
	}

	/** Put back an entry deleted from a book. */
	putBack(request: EntryAddress, cut: CutEntry): Promise<PutBackOutcome> {
		return this.inBook<PutBackOutcome>(request, async (opened) => {
			const { system, folder } = opened;
			const id = request.id ?? '';
			const files = system.files.filter(({ book }) => tieKey(book) === tieKey(request.book.id));
			const inUse = refused(
				`${request.book.name} already has an entry with the id "${id}". Give that one another id in a text editor, then try again.`,
			);
			if (files.some(({ ids }) => ids.some((one) => tieKey(one) === tieKey(id)))) return { outcome: inUse };
			// Those that cannot be read first, since one that may hold it has to be fixed before.
			const names = [...unreadInTheWay(system, request.book.id, id), ...(request.file === null ? [] : [{ file: request.file }]), ...files].map(({ file }) => file);
			for (const name of new Set(names)) {
				const read = await this.read(folder, name);
				if (read === null) continue;
				const { open, from, file } = read;
				if (!open.ok) return { outcome: refused(open.said) };
				if (tieKey(open.book) !== tieKey(request.book.id)) continue;
				if (holdsId(open, id)) return { outcome: inUse };
				const back = putEntryBack(open, cut);
				return back.ok
					? { write: { file, from, to: back.text }, done: { state: 'back', file: open.file } }
					: { outcome: refused(back.said) };
			}
			const entry = JSON.parse(cut.element) as JsonObject;
			const { path, inside } = this.againAt(folder, request);
			return { create: { path, text: newBookText(request.book, entry) }, done: { state: 'back', file: inside } };
		});
	}

	/** Decide a change in a book that is the user's, and write it, on the files as they are now. */
	private async inBook<T extends { state: string }>(
		{ system: id, kind, book, newBook }: EntryAddress & { newBook?: boolean },
		decide: (opened: OpenSystem) => Promise<Decided<T>>,
	): Promise<T | Refused | Failed> {
		let last = book.name;
		try {
			for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
				const opened = await this.compendiums.openAt(id);
				if (opened === null) return refused(missingSystem(id, this.compendiums.folder));
				if (newBook !== true && !this.own.has(id, book.id)) return notMarked(book);
				const { system } = opened;
				if (kindIn(system, kind) === null) return refused(kindGone(system, kind));
				const decided = await decide(opened);
				if ('outcome' in decided) return decided.outcome;
				if ('create' in decided) {
					await this.create(id, decided.create);
					return decided.done;
				}
				const { file, from, to } = decided.write;
				last = file.path.slice(opened.folder.length + 1);
				const written = await this.replace(file, from, to, () =>
					!this.own.has(id, book.id) ? 'unmarked' : this.compendiums.holdsKinds(opened.folder) ? null : 'moved',
				);
				if (written === 'unmarked') return notMarked(book);
				if (written === null) return decided.done;
			}
		} catch (error) {
			return { state: 'failed', said: `${last} could not be written: ${reasonOf(error)}` };
		}
		return keepsChanging(last);
	}

	/** Write `to` where the file still reads `from`, or say why it was left alone. */
	private async replace(
		file: TFile,
		from: string,
		to: string,
		stop: () => 'unmarked' | 'moved' | null,
	): Promise<'unmarked' | 'moved' | null> {
		let left: 'unmarked' | 'moved' | null = this.app.vault.getFileByPath(file.path) === file ? null : 'moved';
		if (left !== null) return left;
		try {
			await this.app.vault.process(file, (now) => {
				// Afresh each time it is run: nothing promises that it is run once.
				left = stop() ?? (now === from ? null : 'moved');
				if (left !== null) throw new LeftAlone();
				return to;
			});
		} catch (error) {
			// Deleted since it was read, perhaps before the app has heard: what that comes to is decided afresh.
			if (isMissing(error)) return 'moved';
			if (!(error instanceof LeftAlone) && left === null) throw error;
		}
		return left;
	}

	/**
	 * Make a file, and mark a book it makes: first, so one the editor made is never
	 * one it will not write, and taken back where there is no file after all, or a
	 * book of that id received later would be written without a question.
	 */
	private async create(
		system: string,
		{ path, text, marks }: { path: string; text: string; marks?: BookName },
	): Promise<void> {
		const marked = marks !== undefined && !this.own.has(system, marks.id) ? marks : null;
		const folder = path.slice(0, path.lastIndexOf('/'));
		try {
			if (marked !== null) await this.own.mark(system, marked.id);
			if (this.app.vault.getFolderByPath(folder) === null) await this.app.vault.createFolder(folder);
			await this.app.vault.create(path, text);
		} catch (error) {
			if (marked !== null) await this.own.takeBack(system, marked.id);
			throw error;
		}
	}

	private async decideSave(
		opened: OpenSystem,
		request: SaveRequest,
		id: string,
	): Promise<Decided<SaveOutcome>> {
		const { base, typed, book, again } = request;
		const found = await this.find(opened, request, id);
		const made = { ...withTyped(base, typed), id };
		if ('state' in found) {
			if (found.state !== 'gone' || again !== true) return { outcome: found };
			return this.decideAdded(opened, request, made, (held) => (held.some((one) => tieKey(one) === tieKey(id)) ? null : id));
		}
		const { open, from, file, at, raw } = found;
		if (differenceOf(base, raw, comparedFields(kindIn(opened.system, request.kind), typed)) !== null) {
			return { outcome: { state: 'changed', file: open.file, now: raw } };
		}
		const unfit = unfitFor(raw, typed);
		if (unfit !== null) return { outcome: refused(`${open.file}: ${unfit}`) };
		const now = withTyped(raw, typed);
		const done: Saved = { state: 'saved', book, id, file: open.file, entry: now };
		if (sameJson(now, raw)) return { outcome: done };
		const changed = changeEntry(open, at, now);
		return changed.ok ? { write: { file, from, to: changed.text }, done } : { outcome: refused(changed.said) };
	}

	private async decideNew(opened: OpenSystem, request: SaveRequest): Promise<Decided<SaveOutcome>> {
		const { base, typed, kind } = request;
		// Afresh with each read, since a book may have come with its id meanwhile.
		const book = request.newBook === true ? this.newBook(opened, request.book.name) : request.book;
		const entry = withTyped(base, typed);
		const name = typeof entry.name === 'string' ? entry.name : '';
		// A copy keeps the id of what it replaces, where its book has that free.
		const wanted = typeof base.id === 'string' ? base.id : idFromName(name, kind);
		const replaces = typeof base.replaces === 'string' ? base.replaces : null;
		const taken = [...takenIds(opened.system, book.id, replaces), ...(request.besides ?? [])];
		return this.decideAdded(opened, { ...request, book }, entry, (held) => {
			const id = freeId(wanted, [...taken, ...held], opened.system.unread);
			request.reserve?.(id, book);
			return id;
		});
	}

	/**
	 * Add a whole entry to its book, whose file is made where it has none. `idFor`
	 * is handed every id in the file as it is now, which may be newer than what was
	 * last read of the game, and answers null where there is none to give.
	 */
	private async decideAdded(
		{ folder, system }: OpenSystem,
		request: SaveRequest,
		held: JsonObject,
		idFor: (held: readonly string[]) => string | null,
	): Promise<Decided<SaveOutcome>> {
		const { book, kind, newBook } = request;
		const inside = this.fileFor({ folder, system }, book, kind);
		const read = newBook === true ? null : await this.read(folder, inside);
		const open = read?.open;
		if (open?.ok === false) return { outcome: refused(open.said) };
		if (open !== undefined && tieKey(open.book) !== tieKey(book.id)) return { outcome: keepsChanging(inside) };
		const id = idFor(open === undefined ? [] : idsIn(open));
		if (id === null) return { outcome: keepsChanging(inside) };
		const entry = inOrder({ ...held, id, kind: typeof held.kind === 'string' ? held.kind : kind });
		const done = (file: string): Saved => ({ state: 'saved', book, id, file, entry });
		if (read === null || open === undefined) {
			const { path, inside: made } =
				newBook === true ? { path: `${folder}/${inside}`, inside } : this.againAt(folder, request);
			return {
				create: { path, text: newBookText(book, entry), ...(newBook === true ? { marks: book } : {}) },
				done: done(made),
			};
		}
		const added = addEntry(open, entry);
		return added.ok
			? { write: { file: read.file, from: read.from, to: added.text }, done: done(inside) }
			: { outcome: refused(added.said) };
	}

	/** The entry by its id: in the file it was read from, and then in its book's others. */
	private async find(
		{ folder, system }: OpenSystem,
		{ book, file: own }: EntryAddress,
		id: string,
	): Promise<Found | Gone | Refused> {
		const others = system.files.filter((one) => tieKey(one.book) === tieKey(book.id)).map(({ file }) => file);
		// Those that cannot be read come last: what is not found before may be there, and is not gone.
		others.push(...unreadInTheWay(system, book.id, id).map(({ file }) => file));
		for (const name of new Set(own === null ? others : [own, ...others])) {
			const read = await this.read(folder, name);
			if (read === null) continue;
			const { open, from, file } = read;
			if (!open.ok) return refused(open.said);
			if (tieKey(open.book) !== tieKey(book.id)) continue;
			const at = entryIndex(open.entries, id, system.kinds);
			const raw = open.entries[at];
			if (isJsonObject(raw)) return { open, from, file, at, raw };
			// There, and not gone: to say otherwise is to have it written a second time.
			if (holdsId(open, id)) return refused(leftOut(name, id));
		}
		return { state: 'gone', file: own ?? others[0] ?? book.name };
	}

	/** A file's exact text and what it holds, or null where there is no such file. */
	private async read(
		folder: string,
		inside: string,
	): Promise<{ file: TFile; from: string; open: OpenedBook | Refusal } | null> {
		const file = this.app.vault.getFileByPath(`${folder}/${inside}`);
		if (file === null) return null;
		let bytes: ArrayBuffer;
		try {
			bytes = await this.app.vault.readBinary(file);
		} catch (error) {
			if (isMissing(error)) return null;
			const said = `${inside} could not be read: ${reasonOf(error)}. Check that it opens, then try again.`;
			return { file, from: '', open: { ok: false, said } };
		}
		const decoded = decodeUtf8(new Uint8Array(bytes));
		return decoded.ok
			? { file, from: decoded.text, open: openBook(decoded.text, inside) }
			: { file, from: '', open: { ok: false, said: notUtf8(inside, decoded.line) } };
	}

	/** Where a book whose files are gone is made again: at its old path, where that is free. */
	private againAt(folder: string, { file, book }: EntryAddress): { path: string; inside: string } {
		const inside = file !== null && !this.taken(`${folder}/${file}`) ? file : this.newFile(folder, book);
		return { path: `${folder}/${inside}`, inside };
	}

	/** A free path for a new book, in the game's homebrew folder whatever its case. */
	private newFile(folder: string, { id }: BookName): string {
		// By the folders and not by the files in them, since an empty one is there too.
		const home = this.app.vault
			.getFolderByPath(folder)
			?.children.find((one) => one instanceof TFolder && one.name.toLowerCase() === HOMEBREW_FOLDER)?.name;
		const at = (name: string): string => `${home ?? HOMEBREW_FOLDER}/${name}.json`;
		let name = id;
		for (let n = 2; this.taken(`${folder}/${at(name)}`); n++) name = `${id}-${n}`;
		return at(name);
	}

	/** Whether anything sits at a path, whatever its case, since some disks fold it. */
	private taken(path: string): boolean {
		const { vault } = this.app;
		const wanted = normalizePath(path).toLowerCase();
		return (
			vault.getAbstractFileByPath(normalizePath(path)) !== null ||
			vault.getFiles().some((file) => file.path.toLowerCase() === wanted)
		);
	}
}

/** A new entry's keys as the format's examples write them, with anything else after. */
function inOrder(entry: JsonObject): JsonObject {
	const known = ENTRY_KEYS.filter((key) => entry[key] !== undefined);
	const more = Object.keys(entry).filter((key) => !ENTRY_KEYS.includes(key));
	return Object.fromEntries([...known, ...more].map((key) => [key, entry[key]]));
}
