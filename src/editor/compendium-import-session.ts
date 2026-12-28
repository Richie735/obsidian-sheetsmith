/*
 * What an import in the compendium editor is set to, and what that comes to
 * (`docs/features/compendium-import.md`, **Q1**, **Q2**, **Q5**, **The page**).
 *
 * **It holds what the user chose and works out the rest**, each time anything
 * changes, out of the file and of the game as it is then. So a menu that nobody
 * touched follows the ones that somebody did, and a page kept open over a change of
 * the files shows the files.
 *
 * It outlives its page: the editor keeps it while the tab is open, since the file
 * cannot be read again without being chosen. It draws nothing and knows no element.
 */

import type { Compendiums, ListedSystem, OpenSystem } from '../compendiums';
import { editionGone, ImportOutcome, ImportPlan, ImportRequest, MadeOnTheWay, showsSame, UpdateUndo } from '../compendium-import-writer';
import type { CompendiumWriter } from '../compendium-writer';
import { TEXT } from '../en';
import { messageOf } from '../error-message';
import { CompendiumBook, filesOf, kindIn, tieKey } from '../parse/compendium';
import { BookName, bookName, isJsonObject } from '../parse/compendium-edit';
import { kindShared } from '../parse/import-editions';
import { namedRecords, recordName } from '../parse/import-entries';
import { ChosenFile, notRead, readChosen } from '../parse/import-file';
import { idOf, idPlace, idPlaces, idText, onlyNumbers } from '../parse/import-ids';
import { Fit, fitOf, ImportKey, readImportKey } from '../parse/import-key';
import { kindNamed } from '../parse/import-kinds';
import { FoundList, namePlaces, samePlace } from '../parse/import-lists';
import { filledFields, FilledField, Match, matchKind, matchNew, matchSaved, Placement } from '../parse/import-match';
import { bookNameFor, kindNameFor } from '../parse/import-names';
import { rowsOf, SourceRow } from '../parse/import-rows';
import { isEmptyValue, placeKey, SourceValue, Steps, valueAt } from '../parse/import-value';
import type { CompendiumKind, KindField } from '../types';

/** A book an import made, and what its file says of that. */
export interface ImportedBook {
	book: CompendiumBook;
	key: ImportKey;
}

/** What an import starts with where it is not from nothing. */
export interface ImportStart {
	/** The game it goes into, or the one that is open. */
	game?: string;
	/** The book to update. */
	book?: BookName;
	/** A file read already, for another list of it. */
	file?: ChosenFile;
}

/** What the page shows, worked out of what was chosen and of the files. */
export interface Standing {
	games: readonly ListedSystem[];
	/** The game chosen, as it is. Null for a new one. */
	opened: OpenSystem | null;
	/** Every book of it that an import made. */
	imported: readonly ImportedBook[];
	/** The one that is updated, or null for a new one. */
	book: ImportedBook | null;
	/** One this file does not fit. */
	differs: { book: ImportedBook; fit: Fit & { fits: false } } | null;
	/** The kind the entries go into, or null for a new one. */
	kind: CompendiumKind | null;
	/** Where each record's name is, or null while that is to be chosen. */
	name: Steps | null;
	id: Steps;
	/** Every place each of the two may be chosen from. `ids` is empty where the book has settled it. */
	names: readonly Steps[];
	ids: readonly Steps[];
	/** Whether what they are recognized by is only numbers. */
	numbers: boolean;
	/** The records that become entries. */
	records: readonly SourceValue[];
	rows: readonly SourceRow[];
	match: Match;
	/** The rows this file has and the last one had not, still left out. */
	fresh: readonly SourceRow[];
	/** The rows to draw first, the others, and those behind a fold: only what is left out, and not by the user here. */
	first: readonly SourceRow[];
	rest: readonly SourceRow[];
	folded: readonly SourceRow[];
	/** Every row that is not written. */
	out: readonly SourceRow[];
	/** The fields the last import filled and this file has nothing for. */
	unfilled: readonly KindField[];
	filled: readonly FilledField[];
	/** What the new kind is called that a kind of the game is called too. */
	taken: string | null;
	/** What it comes to, or null where it cannot be written as it stands. */
	plan: ImportPlan | null;
	/** Why it cannot, where that is no field's to say. */
	refused: string | null;
	/** The names it was worked out by, as one text. */
	typed: string;
}

/** An import that was written. */
export interface Finished {
	plan: ImportPlan;
	/** The game's id. */
	system: string;
	/** The game's folder, by its own name. */
	folder: string;
	/** The game where this import made it, whichever press did. */
	made: MadeOnTheWay['game'];
	undo: UpdateUndo | null;
	standing: Standing;
	/** The book it was said to be a newer version of. */
	updates: BookName | null;
	/** Whether entries the file lacks were taken out. */
	removed: boolean;
	/** Whether the file has more lists than the one. */
	several: boolean;
}

/** What the page that shows a session draws again. */
export interface SessionView {
	/** All of it. */
	draw: () => void;
	/** Only what is said, since somebody is typing. */
	paint: () => void;
}

/** What it works through. */
export interface SessionServices {
	compendiums: Compendiums;
	writer: Pick<CompendiumWriter, 'imports'>;
}

/** All of one match, before what the user moved. */
interface Matched extends Pick<Standing, 'book' | 'kind' | 'name' | 'id' | 'records' | 'rows' | 'match' | 'fresh' | 'unfilled'> {
	/** The kind that is gone from the game, where the book is of one. */
	kindId: string | null;
}

const OUT: Placement = { to: 'out' };

const same = (one: string, other: string): boolean => tieKey(one) === tieKey(other);

export class ImportSession {
	view: SessionView = { draw: () => undefined, paint: () => undefined };
	chosen: ChosenFile | null = null;
	list: FoundList | null = null;
	/** Only of what is new. */
	bookName = '';
	gameName = '';
	kindName = '';
	updates: BookName | null = null;
	/** A book chosen to be updated by this one, and no longer one that can be. */
	noEdition: string | null = null;
	remove = false;
	/** Which entry is the example. Below nothing until the page picks one. */
	example = -1;
	/** What the last press, or the last file chosen, came to where that was nothing. */
	said: string | null = null;
	reading = false;
	writing = false;
	now: Standing | null = null;
	finished: Finished | null = null;

	/** The game chosen, null for a new one. */
	private game: string | null;
	/** What the user chose in each menu. Undefined where nobody did. */
	private bookChoice: string | null | undefined;
	private kindChoice: string | null | undefined;
	private nameChoice: Steps | null = null;
	private idChoice: Steps | null = null;
	private moved = new Map<string, Placement>();
	/** The rows the user moved, which stay in sight wherever they are put. */
	private readonly touched = new Set<string>();
	/** The kind the user moved rows in, null for a new one, which it stays from then on. Undefined before that. */
	private placedIn: string | null | undefined;
	/** The book that is updated though the file does not fit it. */
	private anyway: string | null = null;
	/** The book it was started from, and its game, since another may have one of that id. */
	private readonly asked: { game: string; book: BookName } | null;
	/** The book that this file was found to be of, by the game and the list that was asked for. */
	private auto: { game: string; list: FoundList; book: string | null } | null = null;
	private read: { list: FoundList; name: Steps | null; records: readonly SourceValue[]; rows: readonly SourceRow[] } | null = null;
	/** The game this import made, though its book was not written then. */
	private made: MadeOnTheWay['game'] = null;
	private turn = 0;
	private draws = false;

	constructor(
		private readonly services: SessionServices,
		{ game, book, file }: ImportStart,
		open: string | null,
	) {
		this.game = game ?? open;
		this.asked = book === undefined ? null : { game: this.game ?? '', book };
		if (file !== undefined) this.take(file);
	}

	/** Whether this is what such a start asks for, so that it goes on: any import, or an update of just this book that is one still. */
	startsFrom({ game = '', book, file }: ImportStart): boolean {
		const { asked, bookChoice } = this;
		if (file !== undefined || this.finished !== null) return false;
		if (book === undefined) return true;
		return asked !== null && same(asked.book.id, book.id) && same(asked.game, game) && same(this.game ?? '', game) && (bookChoice === undefined || (bookChoice !== null && same(bookChoice, book.id)));
	}

	/** The book it is an update of: the one the file is for, or before that is known the one it was started from. */
	get updated(): BookName | null {
		const { now, asked, list } = this;
		if (now !== null && list !== null) return now.book?.book ?? null;
		if (asked === null || now === null) return asked?.book ?? null;
		return now.opened !== null && same(now.opened.system.id, asked.game) ? (now.imported.find(({ book }) => same(book.id, asked.book.id))?.book ?? null) : null;
	}

	/* --- What the user does --------------------------------------------------- */

	/** Read a file. Answers whether it is one to import. */
	async choose(file: { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> }): Promise<boolean> {
		const turn = ++this.turn;
		this.said = notRead(file.name, file.size, this.services.compendiums.folder);
		if (this.said !== null) return this.refuse();
		this.reading = true;
		this.view.paint();
		try {
			const read = readChosen(file.name, new Uint8Array(await file.arrayBuffer()), this.services.compendiums.folder);
			if (turn !== this.turn) return false;
			this.reading = false;
			if (read.ok) {
				this.take(read.file);
				await this.settle();
				return true;
			}
			this.said = read.said;
		} catch (error) {
			if (turn !== this.turn) return false;
			this.said = `${file.name} could not be read: ${messageOf(error)}. Choose it again.`;
		}
		this.reading = false;
		return this.refuse();
	}

	private refuse(): false {
		this.view.draw();
		// What was being worked out of the file before was given up for this one.
		if (this.chosen !== null && this.now === null) void this.settle();
		return false;
	}

	private take(file: ChosenFile): void {
		this.chosen = file;
		this.now = null;
		this.toList(null);
		const { lists, likeOne } = file.lists;
		const [only] = lists;
		if (lists.length === 1 && !likeOne && only !== undefined) this.toList(only);
	}

	/** Take one of the file's lists, by its place, or none yet. */
	private toList(list: FoundList | null): void {
		this.list = list;
		this.nameChoice = null;
		this.idChoice = null;
		this.bookChoice = undefined;
		this.kindChoice = undefined;
		this.anyway = null;
		this.moved.clear();
		this.touched.clear();
		this.placedIn = undefined;
		this.example = -1;
		this.updates = null;
		this.noEdition = null;
		this.remove = false;
		this.said = null;
		if (list === null || this.chosen === null) return;
		const { name, lists: { lists } } = this.chosen;
		this.bookName = bookNameFor(name, list.at, lists.length > 1);
		this.kindName = kindNameFor(name, list.at);
	}

	chooseList(at: number): Promise<void> {
		this.toList(this.chosen?.lists.lists[at] ?? null);
		return this.change();
	}

	/** A book to update, or null for a new one. */
	chooseBook(id: string | null): Promise<void> {
		this.bookChoice = id;
		this.anyway = null;
		return this.rematch();
	}

	updateAnyway(id: string): Promise<void> {
		this.bookChoice = id;
		this.anyway = id;
		return this.rematch();
	}

	private rematch(): Promise<void> {
		this.moved.clear();
		this.touched.clear();
		this.nameChoice = null;
		this.idChoice = null;
		this.remove = false;
		return this.change();
	}

	chooseGame(id: string | null): Promise<void> {
		this.game = id;
		this.bookChoice = undefined;
		this.kindChoice = undefined;
		this.anyway = null;
		this.placedIn = undefined;
		this.leaveFields();
		return this.change();
	}

	chooseKind(id: string | null): Promise<void> {
		this.kindChoice = id;
		this.placedIn = undefined;
		this.leaveFields();
		return this.change();
	}

	/** Forget which rows were put in a field that is none of these, as those are another kind's or gone. */
	private leaveFields(held: readonly KindField[] = []): void {
		for (const [key, placed] of this.moved) {
			if (placed.to !== 'field' || held.some(({ id }) => id === placed.id)) continue;
			this.moved.delete(key);
			this.touched.delete(key);
		}
	}

	chooseName(place: Steps): Promise<void> {
		this.nameChoice = place;
		this.example = -1;
		return this.change();
	}

	chooseId(place: Steps): Promise<void> {
		this.idChoice = place;
		return this.change();
	}

	place({ from }: SourceRow, placement: Placement): Promise<void> {
		this.moved.set(placeKey(from), placement);
		this.touched.add(placeKey(from));
		this.placedIn = this.now?.book?.key.kind ?? this.now?.kind?.id ?? null;
		return this.change();
	}

	chooseUpdates(id: string | null): Promise<void> {
		const found = this.now?.plan?.editions.find(({ book }) => id !== null && same(book.id, id));
		this.updates = found === undefined ? null : bookName(found.book);
		this.noEdition = null;
		return this.change();
	}

	setRemove(on: boolean): Promise<void> {
		this.remove = on;
		return this.change();
	}

	/** A name of something new was typed. */
	typeName(what: 'bookName' | 'gameName' | 'kindName', name: string): Promise<void> {
		this[what] = name;
		return this.change(false);
	}

	/** What was said is of what is changed now. */
	private change(draws = true): Promise<void> {
		this.said = null;
		return this.settle(draws);
	}

	/** Step to the example before or after, round the ends. */
	step(by: number): void {
		const count = this.now?.records.length ?? 0;
		if (count === 0) return;
		this.example = (this.example + by + count) % count;
		this.view.draw();
	}

	/* --- What that comes to ---------------------------------------------------- */

	/** The files changed: work all of it out again. */
	refresh(): Promise<void> {
		this.auto = null;
		return this.settle();
	}

	/** Work out what is shown, and have it drawn, or only said again. */
	async settle(draws = true): Promise<void> {
		if (this.finished !== null || this.writing || this.reading) return;
		const turn = ++this.turn;
		this.draws ||= draws;
		const now = await this.work(() => turn !== this.turn);
		if (now === null || turn !== this.turn) return;
		this.now = now;
		const { updates } = this;
		if (now.book === null && now.plan !== null && updates !== null && !now.plan.editions.some(({ book }) => same(book.id, updates.id))) {
			this.updates = null;
			this.noEdition = updates.name;
			this.draws = true;
		}
		const all = this.draws;
		this.draws = false;
		if (all) this.view.draw();
		else this.view.paint();
	}

	private async work(stale: () => boolean): Promise<Standing | null> {
		const { compendiums } = this.services;
		const { systems: games } = await compendiums.list();
		if (this.game !== null && !games.some(({ id }) => same(id, this.game ?? ''))) this.game = null;
		const opened = this.game === null ? null : await compendiums.openAt(this.game);
		if (stale()) return null;
		const imported = opened === null ? [] : importedOf(opened);
		const from = this.asked !== null && opened !== null && same(this.asked.game, opened.system.id) ? this.asked.book.id : null;
		const asked = from === null ? undefined : imported.find(({ book }) => same(book.id, from));
		if (this.list === null && this.chosen !== null && asked !== undefined && this.bookChoice === undefined) {
			const { lists, likeOne } = this.chosen.lists;
			const its = likeOne ? undefined : lists.find(({ at }) => samePlace(at, asked.key.list));
			if (its !== undefined) this.toList(its);
		}
		const { list } = this;
		if (list === null) return { ...NOTHING, games, opened, imported, typed: this.typed };

		const { book, differs } = await this.bookFor(list, opened, imported, asked ?? null);
		if (stale()) return null;
		const matched = this.matched(list, opened, book, differs?.book.key.kind);
		const { kind, name, id, records, rows, fresh, kindId } = matched;
		// It went from under them, by a book or a file that changed.
		if (this.placedIn !== undefined && tieKey(this.placedIn ?? '') !== tieKey(kindId ?? '')) {
			this.leaveFields();
			this.placedIn = kindId;
		} else if (kind !== null) this.leaveFields(kind.fields);
		const names = namePlaces(list.items, name);
		const match = this.withMoved(matched.match);
		const placed = (row: SourceRow): Placement => match.get(placeKey(row.from)) ?? OUT;
		// The one that only says which entry it is has a row of its own above.
		const shown = rows.filter((row) => !(row.machine && samePlace(row.from, id) && placed(row).to === 'out'));
		const isFresh = (row: SourceRow): boolean => fresh.includes(row);
		const folds = (row: SourceRow): boolean => {
			const was = matched.match.get(placeKey(row.from)) ?? OUT;
			return was.to === 'out' && was.tooFew === undefined && was.gone === undefined && placed(row).to === 'out' && !isFresh(row) && !this.touched.has(placeKey(row.from));
		};
		// It may be the name, which is still to be chosen, so it is not left out yet.
		const maybeName = (row: SourceRow): boolean => name === null && names.some((place) => samePlace(place, row.from));
		const filled = filledFields(rows, match, kind, records.length);
		const settled = book !== null && holds(records, book.key.id);
		const taken = kind === null && opened !== null ? (kindNamed(opened.system, this.kindName)?.name ?? null) : null;
		const standing: Standing = {
			...matched,
			typed: this.typed,
			games,
			opened,
			imported,
			differs,
			names,
			ids: name === null || settled ? [] : idPlaces(records, name),
			numbers: name !== null && !samePlace(id, name) && onlyNumbers(records, id),
			match,
			fresh: fresh.filter((row) => placed(row).to === 'out'),
			first: shown.filter(isFresh),
			rest: shown.filter((row) => !isFresh(row) && !folds(row)),
			folded: shown.filter((row) => folds(row) && !maybeName(row)),
			out: shown.filter((row) => placed(row).to === 'out'),
			filled,
			taken: book === null ? taken : null,
			plan: null,
			refused: null,
		};
		if (name === null || standing.taken !== null) return standing;
		const look = await this.services.writer.imports.look(this.requestFor(list, standing, matched.kindId));
		if (stale()) return null;
		if (!look.ok) return { ...standing, refused: look.said };
		return { ...standing, plan: look.plan };
	}

	/** Which book this is for, and one that it looks like an update of and does not fit. */
	private async bookFor(
		list: FoundList,
		opened: OpenSystem | null,
		imported: readonly ImportedBook[],
		asked: ImportedBook | null,
	): Promise<Pick<Standing, 'book' | 'differs'>> {
		const { bookChoice } = this;
		const none = { book: null, differs: null };
		if (opened === null || bookChoice === null) return none;
		const wanted = bookChoice === undefined ? asked : imported.find(({ book }) => same(book.id, bookChoice));
		if (wanted != null) {
			const fit = fitOf(wanted.key, list);
			if (fit.fits || (this.anyway !== null && same(this.anyway, wanted.book.id))) return { book: wanted, differs: null };
			return { book: null, differs: { book: wanted, fit } };
		}
		if (bookChoice !== undefined) return none;
		const { auto } = this;
		let found = auto !== null && auto.list === list && same(auto.game, opened.system.id) ? auto.book : undefined;
		if (found === undefined) {
			found = await this.findBook(list, opened, imported);
			this.auto = { game: opened.system.id, list, book: found };
		}
		const book = imported.find((one) => found !== null && found !== undefined && same(one.book.id, found));
		if (book !== undefined) return { book, differs: null };
		for (const one of imported) {
			const fit = one.key.file === this.chosen?.name ? fitOf(one.key, list) : null;
			if (fit?.fits === false) return { book: null, differs: { book: one, fit } };
		}
		return none;
	}

	/** The one book laid out like this file that has at least half of its entries in it. */
	private async findBook(list: FoundList, opened: OpenSystem, imported: readonly ImportedBook[]): Promise<string | null> {
		const found: string[] = [];
		for (const one of imported) {
			if (!fitOf(one.key, list).fits) continue;
			const matched = this.matched(list, opened, one);
			const filled = filledFields(matched.rows, matched.match, matched.kind, matched.records.length);
			const look = await this.services.writer.imports.look(this.requestFor(list, { ...matched, opened, filled }, matched.kindId));
			if (look.ok && look.plan.merged.held > 0 && look.plan.merged.found * 2 >= look.plan.merged.held) found.push(one.book.id);
		}
		const [only] = found;
		return found.length === 1 && only !== undefined ? only : null;
	}

	/** Where everything goes before the user moves any of it. `like` is the kind of a book this file looks like one more of. */
	private matched(list: FoundList, opened: OpenSystem | null, book: ImportedBook | null, like?: string): Matched {
		const saved = book !== null && holds(list.items, book.key.name) ? book.key.name : null;
		const name = this.nameChoice ?? saved ?? list.name;
		const { records, rows } = this.readFor(list, name);
		const known = book !== null && holds(records, book.key.id) ? book.key.id : null;
		const own = name === null ? [] : idPlaces(records, name);
		const { idChoice } = this;
		const chosen = idChoice === null ? undefined : own.find((place) => samePlace(place, idChoice));
		const id = known ?? chosen ?? (name === null ? [] : idPlace(records, name));
		const kindId = book !== null ? book.key.kind : this.kindIdFor(opened, { records, name, id }, like);
		const kind = kindId === null || opened === null ? null : kindIn(opened.system, kindId);
		const base = { book, kind, kindId, name, id, records, rows };
		if (book !== null && kind !== null) return { ...base, ...matchSaved(rows, kind, book.key) };
		const match = kindId === null ? matchNew(rows, id) : kind === null ? new Map() : matchKind(rows, kind, id);
		return { ...base, match, fresh: [], unfilled: [] };
	}

	/** The kind chosen, or the one rows were moved in, or the one that half of these entries are of in some book, or the game's own one called what the file is of. */
	private kindIdFor(opened: OpenSystem | null, { records, name, id }: Pick<Standing, 'records' | 'name' | 'id'>, like?: string): string | null {
		if (opened === null) return null;
		// One that is gone gives way, or a page with no other kind to choose would only refuse.
		for (const kept of [this.kindChoice, this.placedIn]) {
			if (kept === null || (kept !== undefined && kindIn(opened.system, kept) !== null)) return kept;
		}
		if (name !== null) {
			const said = (record: SourceValue): string => (samePlace(id, name) ? '' : idText(record, id));
			const shared = kindShared(opened.system, records.map((record) => idOf({ said: said(record), name: recordName(record, name) }, 'entry')));
			if (shared !== null && kindIn(opened.system, shared) !== null) return shared;
		}
		return kindNamed(opened.system, kindNameFor(this.chosen?.name ?? '', this.list?.at ?? []))?.id ?? (like === undefined ? null : (kindIn(opened.system, like)?.id ?? null));
	}

	/** The records and their rows, read once for each name chosen. */
	private readFor(list: FoundList, name: Steps | null): { records: readonly SourceValue[]; rows: readonly SourceRow[] } {
		const { read } = this;
		if (read !== null && read.list === list && placeKey(read.name ?? []) === placeKey(name ?? [])) return read;
		const records = name === null ? list.items.filter(({ value }) => isJsonObject(value)) : namedRecords(list.items, name);
		this.read = { list, name, records, rows: rowsOf(records, name) };
		return this.read;
	}

	/** The match with what the user moved in it. A field goes to one row, and theirs has it. One of another name's rows has none. */
	private withMoved(match: Match): Match {
		const { moved } = this;
		const theirs = new Set([...moved].flatMap(([key, one]) => (one.to === 'field' && match.has(key) ? [one.id] : [])));
		return new Map([...match].map(([key, was]) => [key, moved.get(key) ?? (was.to === 'field' && theirs.has(was.id) ? OUT : was)]));
	}

	private requestFor(
		list: FoundList,
		{ opened, book, name, id, rows, filled }: Pick<Standing, 'opened' | 'book' | 'name' | 'id' | 'rows' | 'filled'>,
		kind: string | null,
	): ImportRequest {
		return {
			file: this.chosen?.name ?? '',
			list: list.at,
			items: list.items,
			rows,
			name: name ?? [],
			id,
			filled,
			game: opened === null ? { name: this.gameName } : { id: opened.system.id },
			kind: kind === null ? { name: this.kindName } : { id: kind },
			book: book === null ? { name: this.bookName } : { id: book.book.id },
			updates: book === null ? this.updates : null,
			remove: book !== null && this.remove,
		};
	}

	/* --- Writing it ------------------------------------------------------------- */

	private get typed(): string {
		return JSON.stringify([this.bookName, this.gameName, this.kindName]);
	}

	private movedSaid({ isUpdate, book, game }: ImportPlan): string {
		return `${isUpdate ? book.name : game.name} changed just now. Check the numbers and press ${isUpdate ? 'Update' : TEXT.importFile} again.`;
	}

	/**
	 * What a press is for: the plan on the page, with a name taken in that was typed
	 * just before it. Null where there is none, or where the files have moved on since
	 * it was drawn, which is said and has to be seen first.
	 */
	async ready(): Promise<ImportPlan | null> {
		const { now: shown, updates } = this;
		this.said = null;
		await this.settle(false);
		const plan = this.now?.plan ?? null;
		if (plan === null) return null;
		if (updates !== null && this.updates === null) this.said = editionGone(updates.name, plan.game.name);
		else if (shown?.plan != null ? !showsSame(plan, shown.plan, shown.typed !== this.now?.typed) : plan.isUpdate) this.said = this.movedSaid(plan);
		else return plan;
		this.view.draw();
		return null;
	}

	/** Import, or update, where that still comes to what the page `showed`. Answers whether it was written. */
	async write(showed: ImportPlan): Promise<boolean> {
		const { now, list, chosen } = this;
		if (this.writing || now?.plan == null || list === null || chosen === null) return false;
		this.writing = true;
		this.said = null;
		const request = this.requestFor(list, now, now.kind?.id ?? null);
		let outcome: ImportOutcome;
		try {
			outcome = await this.services.writer.imports.write(request, showed);
		} catch (error) {
			outcome = { state: 'refused', said: messageOf(error) };
		} finally {
			this.writing = false;
		}
		if (outcome.state === 'done') {
			// One made for another game, whose book then failed, is none of this import's.
			const made = outcome.made?.game ?? (this.made !== null && same(this.made.id, outcome.system) ? this.made : null);
			const folder = made?.folder ?? now.opened?.folder ?? '';
			this.finished = {
				plan: outcome.plan,
				system: outcome.system,
				folder: folder.slice(folder.lastIndexOf('/') + 1),
				made,
				undo: outcome.undo,
				standing: now,
				updates: request.updates,
				removed: request.remove,
				several: chosen.lists.lists.length > 1,
			};
			this.view.draw();
			return true;
		}
		if (outcome.state === 'failed') this.goOn(outcome.made, now);
		const said = outcome.state === 'moved' ? this.movedSaid(outcome.plan) : outcome.said;
		await this.refresh();
		this.said = said;
		this.view.draw();
		return false;
	}

	/** Go on from what was written before the book failed, so that the next press finishes it and makes nothing twice. */
	private goOn(made: MadeOnTheWay | null, { rows, match }: Standing): void {
		if (made === null) return;
		if (made.game !== null) {
			this.made = made.game;
			this.game = made.game.id;
		}
		this.kindChoice = made.kind;
		this.placedIn = made.kind;
		// Every row, or one left out would be matched by its name now that there is a kind.
		this.moved = new Map(
			rows.map(({ from }) => {
				const id = made.fields.get(placeKey(from));
				const was = match.get(placeKey(from)) ?? OUT;
				return [placeKey(from), id !== undefined ? { to: 'field', id } : was.to === 'out' ? was : OUT];
			}),
		);
	}

	/** Take an update back. Answers why not, where it was not. */
	async undo(): Promise<string | null> {
		const undo = this.finished?.undo ?? null;
		return undo === null ? null : this.services.writer.imports.undo(undo);
	}
}

/** Nothing to show of a list yet. */
const NOTHING: Omit<Standing, 'games' | 'opened' | 'imported' | 'typed'> = {
	book: null,
	differs: null,
	kind: null,
	name: null,
	id: [],
	names: [],
	ids: [],
	numbers: false,
	records: [],
	rows: [],
	match: new Map(),
	fresh: [],
	first: [],
	rest: [],
	folded: [],
	out: [],
	unfilled: [],
	filled: [],
	taken: null,
	plan: null,
	refused: null,
};

/** Whether any record says something at a place. */
function holds(records: readonly SourceValue[], place: Steps): boolean {
	return records.some((one) => !isEmptyValue(valueAt(one, place).value));
}

/** The books of a game that carry the sign of an import. */
export function importedOf({ system }: OpenSystem): readonly ImportedBook[] {
	return system.books.flatMap((book) => {
		const [key] = filesOf(system, book.id).flatMap(({ imported }) => readImportKey(imported) ?? []);
		return key === undefined ? [] : [{ book, key }];
	});
}
