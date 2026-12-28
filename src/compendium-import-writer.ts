/*
 * What an import comes to, and what is written for it
 * (`docs/features/compendium-import.md`, **Q4**, **Q11**, **Data and file model**).
 *
 * It decides and never writes: every read and every write is the writer's
 * (`compendium-writer.ts`).
 *
 * **Permission is the sign and not the mark.** A book is written over only where its
 * own file says that an import made it, as its bytes are at that moment. What is
 * marked as the user's is still written, which is why `ImportPlan` says so: the page
 * asks first.
 *
 * **Everything is decided twice**, for the page to show and again at the press.
 * Where the two differ nothing is written and the page shows the second.
 *
 * At most two writes, each leaving whole files: the game's own first, where the game
 * is the user's and lacks something, and then the book in one. So an import that
 * stops halfway has declared what it needs and written no entry, and the next press
 * finishes it.
 */

import type { TFile } from 'obsidian';
import type { Compendiums, OpenSystem } from './compendiums';
import { TEXT } from './en';
import type { KindWriter } from './compendium-kind-writer';
import { IMPORTED_FOLDER, OwnBooks } from './compendium-own';
import { couldNotWrite, Decided, Failed, keepsChanging, Refused, refused, WriterHands } from './compendium-write-outcome';
import { filesOf, kindGone, kindIn, missingSystem, placesOf, tieKey } from './parse/compendium';
import { addKind, BookName, bookName, changeKind, gameOf, JsonObject, kindIndex, openBook, OpenedBook, openSystem } from './parse/compendium-edit';
import { SYSTEM_FILE } from './parse/compendium-file';
import { freeId, idFromName, unreadInTheWay } from './parse/compendium-id';
import { Edition, editionsOf } from './parse/import-editions';
import { MadeEntries, makeEntries, MergedEntries, mergeEntries } from './parse/import-entries';
import { importKeyFor, importKeyOf, wasChanged, withImportKey } from './parse/import-key';
import { Declaration, kindNamed, kindsWith, missingIn, withDeclared } from './parse/import-kinds';
import type { FilledField } from './parse/import-match';
import { bookIdFor } from './parse/import-names';
import type { SourceRow } from './parse/import-rows';
import { placeKey, SourceValue, Steps } from './parse/import-value';
import { spellingOf } from './parse/json-spelling';
import { newJson, spellingAt, spellingsIn } from './parse/json-splice';

/** What the user asks for. */
export interface ImportRequest {
	/** The chosen file's name. */
	file: string;
	/** Where its list is, and everything in it. */
	list: Steps;
	items: readonly SourceValue[];
	/** All the records hold, placed or not. */
	rows: readonly SourceRow[];
	name: Steps;
	id: Steps;
	filled: readonly FilledField[];
	/** One the folder has, or the name of a new one. */
	game: { id: string } | { name: string };
	/** One the game has, or the name of a new one. */
	kind: { id: string } | { name: string };
	/** One an import made, or the name of a new one. */
	book: { id: string } | { name: string };
	/** The book a new one is a newer edition of. */
	updates: BookName | null;
	/** Whether entries the file lacks are taken out. */
	remove: boolean;
}

/** What an import would come to as the files are now. */
export interface ImportPlan {
	/** The game's name, and its id, or null where it is only now made. */
	game: { id: string | null; name: string };
	/** The game's own file, by its path inside the game's folder. */
	system: string;
	kind: { id: string; name: string };
	book: BookName;
	/** The book's file, by its path inside the game's folder. */
	file: string;
	/** Whether the book is there. */
	isUpdate: boolean;
	made: MadeEntries;
	merged: MergedEntries;
	/** What is declared for it, and whether in the game's own file. Null where nothing is missing. */
	declares: { declaration: Declaration; inSystem: boolean } | null;
	/** Whether the game is the user's, so its kinds are kept in its own file. */
	ownGame: boolean;
	/** Whether the book was changed since an import wrote it, and whether it is marked as the user's. */
	changed: boolean;
	marked: boolean;
	/** What a new book may be a newer edition of. */
	editions: readonly Edition[];
	/** How many bytes the entries take. */
	size: number;
}

export type Look = { ok: true; plan: ImportPlan } | { ok: false; said: string };

/** What was made on the way, for a page to go on from and to name what to delete. */
export interface MadeOnTheWay {
	/** The game, where this import made it. */
	game: { id: string; name: string; folder: string; there: boolean } | null;
	/** The kind as the game's own file has it, by id. */
	kind: string;
	/** What each new field of it is called there, by the place it is filled from. */
	fields: ReadonlyMap<string, string>;
}

/** A book's file before an update and after it. */
export interface UpdateUndo {
	/** The game's id. */
	system: string;
	/** The game's folder then, for where the game cannot be read any more. */
	folder: string;
	file: TFile;
	name: string;
	was: string;
	now: string;
}

export type ImportOutcome =
	| { state: 'done'; plan: ImportPlan; system: string; made: MadeOnTheWay | null; undo: UpdateUndo | null }
	/** The files are not what the page showed. */
	| { state: 'moved'; plan: ImportPlan }
	| Refused
	/** `made` is what was written before the book failed. */
	| (Failed & { made: MadeOnTheWay | null });

/** The book's file as it is to be, and what it was. */
interface Decision {
	plan: ImportPlan;
	folder: string;
	opened: OpenSystem | null;
	/** The book's file as it is, where there is one. */
	read: { file: TFile; from: string } | null;
	text: () => string;
}

const isSaid = (decided: Decision | Refused): decided is Refused => 'state' in decided;

/** Why a new kind cannot have the name of one that is there. */
export function kindTaken(game: string, name: string): string {
	return `${game} already has a kind called ${name}. Choose it under Kind.`;
}

export class ImportWriter {
	/** The entries last made, since a page asks again at every key typed in a name. */
	private last: { items: readonly SourceValue[]; from: string | null; key: string; made: MadeEntries; merged: MergedEntries; size: number } | null = null;

	constructor(
		private readonly compendiums: Compendiums,
		private readonly own: OwnBooks,
		private readonly kinds: KindWriter,
		private readonly hands: WriterHands,
	) {}

	/** What an import would come to. Reads, and writes nothing. */
	async look(request: ImportRequest): Promise<Look> {
		const decided = await this.decide(request);
		return isSaid(decided) ? { ok: false, said: decided.said } : { ok: true, plan: decided.plan };
	}

	/** Import, where that still comes to what the page `showed`. */
	async write(request: ImportRequest, showed: ImportPlan): Promise<ImportOutcome> {
		const decided = await this.decide(request);
		if (isSaid(decided)) return decided;
		const { plan, folder } = decided;
		const { updates } = request;
		if (updates !== null && !plan.isUpdate && !plan.editions.some(({ book }) => tieKey(book.id) === tieKey(updates.id))) {
			return refused(editionGone(updates.name, plan.game.name));
		}
		if (!showsSame(plan, showed)) return { state: 'moved', plan };

		const declared = await this.declare(request, decided);
		if (declared !== null && 'state' in declared) return declared.state === 'failed' ? { ...declared, made: null } : declared;
		const made = declared;
		const system = made?.game?.id ?? plan.game.id ?? '';
		const text = decided.text();
		const stopped = (said: string): ImportOutcome => ({ state: 'failed', said: notFinished(said, plan, made), made });
		try {
			if (decided.read === null) {
				const isMade = await this.hands.create(system, { path: `${made?.game?.folder ?? folder}/${plan.file}`, text, unmarks: plan.book });
				if (!isMade) return stopped(`Another file came to be called ${plan.file} just now.`);
			} else if ((await this.hands.replace({ system, folder }, decided.read.file, decided.read.from, text)) !== null) return stopped(`${plan.file} changed just now.`);
		} catch (error) {
			return stopped(`${couldNotWrite(plan.file, error).said}.`);
		}
		return {
			state: 'done',
			plan,
			system,
			made,
			undo: decided.read === null ? null : { system, folder, file: decided.read.file, name: plan.book.name, was: decided.read.from, now: text },
		};
	}

	/**
	 * Put a book's file back as it was before an update, wherever in its game's
	 * folder it is by now, and where it is still used and nothing has changed it.
	 * Answers why not.
	 */
	async undo({ file, name, was, now, ...game }: UpdateUndo): Promise<string | null> {
		try {
			const left = await this.hands.replace(game, file, now, was);
			return left === null ? null : `${name} was changed, moved or replaced after the update, so it was left as it is.`;
		} catch (error) {
			return couldNotWrite(file.name, error).said;
		}
	}

	private async decide(request: ImportRequest): Promise<Decision | Refused> {
		if ('name' in request.game) return this.decideNew(request, null);
		const opened = await this.compendiums.openAt(request.game.id);
		if (opened === null) return refused(missingSystem(request.game.id, this.compendiums.folder));
		if ('id' in request.kind && kindIn(opened.system, request.kind.id) === null) return refused(kindGone(opened.system, request.kind.id));
		if (this.own.hasGame(opened.system.id)) {
			const system = await this.hands.read(opened.folder, opened.system.file, openSystem);
			if (system?.open.ok === false) return refused(system.open.said);
		}
		return 'id' in request.book ? this.decideUpdate(request, opened, request.book.id) : this.decideNew(request, opened);
	}

	private async decideNew(request: ImportRequest, opened: OpenSystem | null): Promise<Decision | Refused> {
		const game = 'name' in request.game ? request.game.name.trim() : (opened?.system.name ?? '');
		const name = 'name' in request.book ? request.book.name.trim() : '';
		const taken = 'name' in request.kind && opened !== null ? kindNamed(opened.system, request.kind.name) : null;
		if (taken !== null) return refused(kindTaken(game, taken.name));
		const place = 'name' in request.game ? this.kinds.folderFor(game) : null;
		const folder = opened?.folder ?? (place?.ok === true ? place.path : `${this.compendiums.folder}/`);
		// What is in the folder already is this game's from then on.
		const held = opened ?? { folder, system: place?.ok === true && place.there ? await this.hands.booksIn(folder) : { books: [], unread: [] } };
		const book = this.hands.newBook(held, name, bookIdFor(name));
		const kind = this.kindOf(request, opened);
		const file = this.hands.newFile(folder, book, IMPORTED_FOLDER);
		const { made, merged, size } = this.entries(request, kind.id, null);
		const plan: ImportPlan = {
			game: { id: opened?.system.id ?? null, name: game },
			system: opened?.system.file ?? SYSTEM_FILE,
			kind,
			book,
			file,
			isUpdate: false,
			made,
			merged,
			declares: this.declares(request, opened, kind, null),
			ownGame: opened === null || this.own.hasGame(opened.system.id),
			changed: false,
			marked: false,
			editions: opened === null ? [] : editionsOf(opened.system, made.entries.map(({ id }) => id), kind.id, book.id),
			size,
		};
		const text = (): string => {
			const kinds = plan.declares === null || plan.declares.inSystem ? {} : { kinds: kindsWith([], plan.declares.declaration) };
			const updates = request.updates === null ? {} : { updates: request.updates.id };
			const root = { book: bookName({ ...book, ...updates }), ...kinds, entries: merged.entries };
			return newJson(withImportKey(root, this.keyFor(request, kind.id), false), { entries: merged.spelled });
		};
		return { plan, folder, opened, read: null, text };
	}

	private async decideUpdate(request: ImportRequest, opened: OpenSystem, id: string): Promise<Decision | Refused> {
		const { folder, system } = opened;
		const book = system.books.find((one) => tieKey(one.id) === tieKey(id));
		const files = filesOf(system, id);
		const [only] = files;
		if (book === undefined || only === undefined) return refused(`There is no book "${id}" in ${system.name} any more. Import this as a new book.`);
		if (files.length > 1) return refused(`${book.name} is in ${files.length} files, so it cannot be updated. Import this as a new book.`);
		const read = await this.hands.read<OpenedBook>(folder, only.file, openBook);
		if (read === null) return keepsChangingAs(only.file);
		const { open, from, file } = read;
		if (!open.ok) return refused(open.said);
		if (tieKey(open.book) !== tieKey(id)) return keepsChangingAs(only.file);
		if (importKeyOf(open.root) === null) return refused(`${book.name} was not made by an import, so it is not written over. Import this as a new book.`);
		const kind = this.kindOf(request, opened);
		const { made, merged, size } = this.entries(request, kind.id, { open, from });
		const added = system.unread.length === 0 ? [] : merged.entries.slice(merged.entries.length - merged.added);
		for (const one of added) {
			const [inTheWay] = unreadInTheWay(system, id, (one as { id: string }).id);
			if (inTheWay === undefined) continue;
			const broken = await this.hands.read(folder, inTheWay.file, openBook);
			return broken?.open.ok === false ? refused(broken.open.said) : keepsChangingAs(inTheWay.file);
		}
		const changed = wasChanged(open.root);
		const plan: ImportPlan = {
			game: { id: system.id, name: system.name },
			system: system.file,
			kind,
			book,
			file: only.file,
			isUpdate: true,
			made,
			merged,
			declares: this.declares(request, opened, kind, open.book),
			ownGame: this.own.hasGame(system.id),
			changed,
			marked: this.own.has(system.id, id),
			editions: [],
			size,
		};
		const text = (): string => {
			const { declares } = plan;
			const { root } = open;
			const kinds = declares === null || declares.inSystem ? root.kinds : kindsWith(Array.isArray(root.kinds) ? root.kinds : [], declares.declaration);
			const next = Object.fromEntries(
				Object.entries(root).flatMap(([key, value]): [string, unknown][] => {
					if (key === 'kinds') return [[key, kinds]];
					if (key !== 'entries') return [[key, value]];
					return [...(kinds === undefined || Object.hasOwn(root, 'kinds') ? [] : [['kinds', kinds] as [string, unknown]]), [key, merged.entries]];
				}),
			);
			const spelled = { ...spellingsIn(spellingOf(open.text)), import: undefined, entries: merged.spelled };
			return open.mark + newJson(withImportKey(next, this.keyFor(request, kind.id), changed), spelled);
		};
		return { plan, folder, opened, read: { file, from }, text };
	}

	private keyFor({ file, list, name, id, filled, rows }: ImportRequest, kind: string): ReturnType<typeof importKeyFor> {
		return importKeyFor({ file, list, kind, name, id, fields: filled.map(({ from, field }) => ({ from, to: field.id })) }, rows);
	}

	private kindOf({ kind }: ImportRequest, opened: OpenSystem | null): { id: string; name: string } {
		if ('id' in kind) {
			const held = opened === null ? null : kindIn(opened.system, kind.id);
			return { id: held?.id ?? kind.id, name: held?.name ?? kind.id };
		}
		const name = kind.name.trim();
		const system = opened?.system;
		return { id: freeId(idFromName(name, 'kind'), system?.declared.map(({ id }) => id) ?? [], system?.unread ?? []), name };
	}

	private declares(
		{ filled }: ImportRequest,
		opened: OpenSystem | null,
		kind: { id: string; name: string },
		book: string | null,
	): ImportPlan['declares'] {
		const missing = missingIn(opened?.system ?? null, kind, filled.map(({ field }) => field));
		if (missing === null) return null;
		if (opened === null || this.own.hasGame(opened.system.id)) return { declaration: missing, inSystem: true };
		// What the book declares already, from an import before.
		const its = book === null ? undefined : placesOf(opened.system, kind.id).find((one) => one.book !== null && tieKey(one.book) === tieKey(book));
		const fields = missing.fields.filter(({ id }) => its?.fields.some((one) => one.id === id) !== true);
		return its !== undefined && fields.length === 0 ? null : { declaration: { ...missing, fields, there: its !== undefined || missing.there }, inSystem: false };
	}

	private entries(request: ImportRequest, kind: string, book: { open: OpenedBook; from: string } | null): { made: MadeEntries; merged: MergedEntries; size: number } {
		const { items, name, id, filled, remove } = request;
		const key = JSON.stringify([name, id, filled.map(({ from, field }) => [from, field.id, field.type]), kind, remove]);
		const { last: before } = this;
		if (before !== null && before.items === items && before.key === key && before.from === (book?.from ?? null)) return before;
		const held = book?.open.entries ?? [];
		const last = book === null ? undefined : importKeyOf(book.open.root)?.fields.map(({ to }) => to);
		const made = makeEntries(items, { kind, name, id, filled, ...(last === undefined ? {} : { last }) }, held);
		const merged = mergeEntries(
			{ entries: held, spelled: book === null ? undefined : spellingAt(spellingOf(book.open.text), 'entries') },
			made.entries,
			{ kind, filled },
			remove,
		);
		const size = new TextEncoder().encode(newJson(merged.entries)).length;
		this.last = { items, from: book?.from ?? null, key, made, merged, size };
		return this.last;
	}

	/** Write what the entries need in the game's own file. Null where that is nothing. */
	private async declare({ filled, game }: ImportRequest, { plan, opened }: Decision): Promise<MadeOnTheWay | Refused | Failed | null> {
		const { declares, kind } = plan;
		const fields = new Map(filled.map(({ from, field }) => [placeKey(from), field.id]));
		if (opened === null) {
			const name = 'name' in game ? game.name.trim() : '';
			const place = this.kinds.folderFor(name);
			if (!place.ok) return refused(place.said);
			const made = await this.kinds.create(name, () => undefined, declares === null ? [] : [withDeclared(declares.declaration)]);
			if (made.state !== 'saved') return made;
			return { game: { id: made.id, name, folder: place.path, there: place.there }, kind: kind.id, fields };
		}
		if (declares === null || !declares.inSystem) return null;
		const { declaration } = declares;
		const written = await this.hands.inFile<{ state: 'saved' } | Refused>({ system: opened.system.id, book: null }, async ({ folder, system: { file: own } }): Promise<Decided<{ state: 'saved' } | Refused>> => {
			const read = await this.hands.read(folder, own, openSystem);
			if (read === null) return { outcome: keepsChangingAs(own) };
			const { open, from, file } = read;
			if (!open.ok) return { outcome: refused(open.said) };
			if (tieKey(gameOf(open) ?? '') !== tieKey(opened.system.id)) return { outcome: keepsChangingAs(own) };
			const at = kindIndex(open, declaration.id);
			const changed = at === -1 ? addKind(open, withDeclared(declaration)) : changeKind(open, at, withDeclared(declaration, open.kinds[at] as JsonObject));
			return changed.ok ? { write: { file, from, to: changed.text }, done: { state: 'saved' } } : { outcome: refused(changed.said) };
		});
		return written.state === 'saved' ? { game: null, kind: kind.id, fields } : written;
	}
}

/** That a file moved on between two reads, as a refusal: nothing was tried. */
const keepsChangingAs = (file: string): Refused => refused(keepsChanging(file).said);

/** Why the book chosen under **Newer version of** is not written as that. */
export function editionGone(name: string, game: string): string {
	return `${name} is no longer in ${game}, or shares too few entries now. Check ${TEXT.newerVersionOf} and press ${TEXT.importFile} again.`;
}

/** Whether two plans show the same. `renamed` leaves out what follows from a name typed between them. */
export function showsSame(one: ImportPlan, other: ImportPlan, renamed = false): boolean {
	return showing(one, renamed) === showing(other, renamed);
}

/** All a page shows of a plan that a press relies on. */
function showing({ book, kind, file, made, merged, declares, changed, marked, ownGame }: ImportPlan, renamed: boolean): string {
	return JSON.stringify([
		...(renamed ? [] : [book.id, kind.id, file, declares?.declaration.id]),
		made.entries.length,
		made.nameless,
		merged.added,
		merged.changed,
		merged.gone,
		declares === null ? null : [declares.inSystem, declares.declaration.fields.map(({ id, type }) => [id, type])],
		changed,
		marked,
		ownGame,
	]);
}

/** What a book that could not be written leaves behind, and that pressing again finishes. */
function notFinished(said: string, { kind, declares, game, system }: ImportPlan, made: MadeOnTheWay | null): string {
	if (made === null) return `${said} No entries were written. Try again.`;
	const added = declares === null || declares.declaration.there ? `${kind.name} has its new fields in ${system}` : `${kind.name} was added to ${system}`;
	return `Not finished. ${said} ${made.game === null ? added : `${game.name} was made with ${kind.name} in it`}, and no entries were written. Try again.`;
}
