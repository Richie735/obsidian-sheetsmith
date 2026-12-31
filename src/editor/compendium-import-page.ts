/*
 * The page that imports a file (`docs/features/compendium-import.md`, **The page**).
 *
 * A session holds what was chosen and says what it comes to
 * (`compendium-import-session.ts`). What this owns is what of it is shown, where an
 * error lands, and the press.
 *
 * **The input is on the page and stays there**, since iOS ignores a press on one
 * that is not, and is under everything that is drawn again. It takes any file: a
 * limit to `.json` greys the files out on Android.
 */

import { ImportPlan, kindTaken } from '../compendium-import-writer';
import { TEXT } from '../en';
import { tieKey } from '../parse/compendium';
import { samePlace } from '../parse/import-lists';
import { recordName } from '../parse/import-entries';
import type { SourceRow } from '../parse/import-rows';
import { isEmptyValue, placeKey, Steps, valueAt } from '../parse/import-value';
import { drawEntryCheck } from '../ui/entry-check';
import { ConfirmModal } from '../ui/confirm-modal';
import { grouped } from '../ui/noun-in-sentence';
import { FormField } from './compendium-form-field';
import { FormFrame, FormHead, FormMessage } from './compendium-form-frame';
import { folderIsThere, NAME_THE_GAME } from './compendium-game-name';
import { drawImportDone } from './compendium-import-done';
import { drawFieldRow, drawImportHeads, drawImportRow, exampleOf, ImportRow } from './compendium-import-row';
import * as said from './compendium-import-said';
import type { ImportSession, SessionView, Standing } from './compendium-import-session';
import { drawMenu } from './compendium-modifier-form';
import { drawNameBox, NameBox } from './compendium-name-box';
import { drawButton, Page, PageHost, Shown } from './compendium-page';

/** What a menu's first option is worth, for something new or for nothing chosen. */
const NEW = '';

/** How many of the entries a file lacks are named before **Show all**. */
const GONE_SHOWN = 5;

/** What is said where something has no name yet: at its field, and at the top. */
const NAME_THE_KIND = 'Give the kind a name, such as spell or item.';
const CHOOSE_THE_NAME = 'Choose which field is the name.';
const RECOGNIZED_BY = 'Recognized by';

/** How much of a value is shown beside its key in a menu. */
const PEEK = 40;

export class ImportPage implements Page, SessionView {
	readonly shown: Shown = { page: 'import' };
	private readonly input: HTMLInputElement;
	private readonly body: HTMLElement;
	private readonly frame: FormFrame;
	private title: HTMLElement | null = null;
	/** Whether the rows left out are in sight, and every entry that is gone. */
	private unfolded = false;
	/** Whether **Recognized by** is unfolded, and whether it warned as it was last drawn. */
	private recognizes = { open: false, warned: false };
	private allGone = false;
	/** What each thing the page may ask for is asked in. */
	private listField: FormField | null = null;
	private names: { book: NameBox | null; game: NameBox | null; kind: NameBox | null } = { book: null, game: null, kind: null };
	private nameRow: ImportRow | null = null;
	private saved: HTMLElement | null = null;
	private counted: HTMLElement | null = null;
	private editions: HTMLElement | null = null;
	/** A press is being answered: worked out, asked about or written. */
	private pressing = false;

	constructor(
		private readonly host: PageHost,
		into: HTMLElement,
		readonly session: ImportSession,
	) {
		into.empty();
		this.input = into.createEl('input', { cls: 'sheetsmith-sr-only', type: 'file', attr: { tabindex: '-1', 'aria-hidden': 'true' } });
		this.input.addEventListener('change', () => {
			const file = this.input.files?.[0];
			if (file !== undefined) void this.choose(file);
			// The same file can be chosen again, once it was fixed.
			this.input.value = '';
		});
		this.body = into.createDiv('sheetsmith-compendium-import');
		this.frame = new FormFrame(host, this.body, { discard: () => host.dropImport(), save: () => void this.press() }, { discard: 'Cancel', save: TEXT.importFile });
		session.view = this;
		this.draw();
		void session.refresh();
	}

	focus(): void {
		(this.title ?? this.frame.title).focus();
	}

	/** The files changed. */
	refresh(): void {
		void this.session.refresh();
	}

	destroy(): void {
		this.session.view = { draw: () => undefined, paint: () => undefined };
	}

	/* --- Choosing a file -------------------------------------------------------- */

	private async choose(file: File): Promise<void> {
		const { session, frame, host } = this;
		this.unfolded = false;
		this.recognizes = { open: false, warned: false };
		this.allGone = false;
		if (!(await session.choose(file))) {
			if (session.said !== null) frame.showAnswer();
			return;
		}
		this.focus();
		const { now, list, chosen } = session;
		host.say(list === null ? `Read ${chosen?.lists.lists.length ?? 0} lists` : `Read ${said.entriesOf(now?.records.length ?? 0)}`);
	}

	/* --- Drawing ----------------------------------------------------------------- */

	draw(): void {
		const { session, body, host } = this;
		if (session.finished !== null) {
			const had = body.contains(body.ownerDocument.activeElement);
			this.title = drawImportDone(body, host, session);
			host.importedInto(session.finished.system);
			if (had) this.title.focus();
			return;
		}
		this.frame.redraw(() => {
			this.listField = null;
			this.names = { book: null, game: null, kind: null };
			this.nameRow = null;
			this.saved = null;
			this.counted = null;
			this.editions = null;
			this.drawFile();
			if (session.list !== null && session.now !== null) this.drawMatch(session.now);
			this.paint();
		});
	}

	/** Only what a name typed changes. */
	paint(): void {
		const { session, frame } = this;
		const { now, list, finished } = session;
		if (finished !== null) return;
		const { updated } = session;
		frame.paintHead({ title: updated === null ? 'Import from a file' : `Update ${updated.name}`, ...this.stateSaid(), lost: null, discards: true });
		frame.nameSave(this.pressSaid());
		frame.paintMessages(this.messages());
		if (now === null || list === null) return;
		const { plan } = now;
		this.saved?.setText(plan === null || (now.book === null && session.bookName.trim() === '') ? '' : said.savedSaid(plan));
		this.paintCounts(now);
		this.paintEditions(now);
		const { game, kind } = this.names;
		if (game !== null && !game.field.failed) {
			const name = session.gameName.trim();
			const folder = name === '' ? null : this.host.writer.kinds.folderFor(name);
			game.field.say('hint', folder === null ? null : !folder.ok ? folder.said : folder.there ? folderIsThere(folder.name) : null);
		}
		// Typing clears it, and what a press said of an empty box stays.
		if (now.taken !== null) kind?.field.fail(kindTaken(now.opened?.system.name ?? '', now.taken));
	}

	/** The one thing that matters most: what a press waits for, what an update comes to, or what does not fit. */
	private stateSaid(): Pick<FormHead, 'state' | 'warns'> {
		const { reading, chosen, list, now } = this.session;
		const plain = (state: string): Pick<FormHead, 'state' | 'warns'> => ({ state, warns: false });
		if (reading) return plain('Reading the file…');
		if (chosen === null) return plain('');
		if (list === null) return plain(`${chosen.lists.lists.length} ${chosen.lists.lists.length === 1 ? 'list' : 'lists'}. Nothing is written yet.`);
		if (now === null) return plain('');
		const { plan, records } = now;
		const entries = said.entriesOf(plan?.made.entries.length ?? records.length);
		const wants = this.wantsSaid(now);
		if (wants !== null) return { state: `${entries}. ${wants}`, warns: true };
		if (now.book !== null && plan !== null) {
			return plain(said.hasNews(plan, false) ? said.countsSaid(plan) : `This file has nothing new for ${plan.book.name}.`);
		}
		const unfit = plan === null ? null : said.doNotFitSaid(plan);
		return unfit === null ? plain(`${entries}. Nothing is written yet.`) : { state: `${entries}. ${unfit}`, warns: true };
	}

	/** The first thing that is missing, in the order of the page, or null. */
	private wantsSaid({ book, opened, kind, name }: Standing): string | null {
		const { bookName, gameName, kindName } = this.session;
		if (book === null) {
			if (bookName.trim() === '') return TEXT.nameTheBook;
			if (opened === null && gameName.trim() === '') return NAME_THE_GAME;
			if (kind === null && kindName.trim() === '') return NAME_THE_KIND;
		}
		return name === null ? CHOOSE_THE_NAME : null;
	}

	/** What the main button says, or null where there is nothing to press. */
	private pressSaid(): string | null {
		const { list, now, remove } = this.session;
		if (list === null || now === null) return null;
		const { plan, name, book } = now;
		if (book !== null) return plan !== null && !said.hasNews(plan, remove) ? null : 'Update';
		return name === null ? TEXT.importFile : `${TEXT.importFile} ${said.entriesOf(plan?.made.entries.length ?? now.records.length)}`;
	}

	private messages(): FormMessage[] {
		const { session } = this;
		const { now } = session;
		const messages: FormMessage[] = [];
		if (session.said !== null) messages.push({ said: session.said, buttons: [] });
		if (now === null || session.list === null) return messages;
		const { differs, refused } = now;
		if (differs !== null) {
			const { book: { id, name } } = differs.book;
			messages.push({
				said: said.differsSaid(name, differs.fit),
				buttons: [[said.anywaySaid(name), () => void session.updateAnyway(id).then(() => this.focus())]],
			});
		}
		if (refused !== null && refused !== session.said) messages.push({ said: refused, buttons: [] });
		return messages;
	}

	private drawFile(): void {
		const { body, session } = this;
		const { chosen } = session;
		const pick = (): void => this.input.click();
		if (chosen === null) {
			body.createEl('p', {
				cls: 'sheetsmith-compendium-import-text',
				text: `Choose a JSON file on this device. It is read here and sent nowhere, and nothing is written until you select ${session.updated === null ? TEXT.importFile : 'Update'}.`,
			});
			drawButton(body.createDiv('sheetsmith-compendium-editor-buttons'), 'Choose a file', pick, 'mod-cta').dataset.key = 'choose';
			return;
		}
		const row = body.createDiv('sheetsmith-compendium-import-file');
		row.createSpan({ text: chosen.name });
		drawButton(row, 'Choose another file', pick).dataset.key = 'choose';
		const { lists, likeOne, nameless } = chosen.lists;
		if (lists.length > 1 || likeOne) {
			const field = new FormField(body, 'List', 'list');
			this.listField = field;
			const at = session.list === null ? NEW : String(lists.findIndex((one) => session.list !== null && samePlace(one.at, session.list.at)));
			const options = lists.map(({ at: place, items }, index) => [String(index), `${said.listName(place)} (${grouped(items.length)})`] as const);
			drawMenu(field, [...(session.list === null ? [[NEW, 'Choose a list'] as const] : []), ...options], at, (value) => void session.chooseList(Number(value)));
			if (session.list === null) field.say('hint', likeOne ? 'This file looks like one entry with a list inside it.' : 'Choose which list of the file to import.');
		}
		if (nameless.length > 0) this.note(said.namelessSaid(nameless));
	}

	private note(text: string): HTMLElement {
		return this.body.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text });
	}

	private drawMatch(now: Standing): void {
		const { body, session } = this;
		const { games, opened, imported, book, kind } = now;
		this.menu('Book', 'book', [[NEW, 'New book'], ...imported.map(({ book: { id, name } }) => [id, `Update ${name}`] as const)], book?.book.id ?? NEW, (id) =>
			void session.chooseBook(id === NEW ? null : id),
		);
		if (book === null) {
			this.names.book = this.nameBox('Name of the new book', 'bookName', TEXT.nameTheBook);
			this.menu('Game', 'game', [...games.map(({ id, name }) => [id, name] as const), [NEW, 'New game…']], opened?.system.id ?? NEW, (id) =>
				void session.chooseGame(id === NEW ? null : id),
			);
			if (opened === null) this.names.game = this.nameBox('Name of the new game', 'gameName', NAME_THE_GAME);
			const kinds = opened?.system.kinds ?? [];
			this.menu('Kind', 'kind', [...kinds.map(({ id, name }) => [id, name] as const), [NEW, 'New kind…']], kind?.id ?? NEW, (id) =>
				void session.chooseKind(id === NEW ? null : id),
			);
			if (kind === null) this.names.kind = this.nameBox('Name of the new kind', 'kindName', NAME_THE_KIND);
			this.editions = body.createDiv();
		} else this.note(`In ${opened?.system.name ?? ''}, as ${kind?.name ?? book.key.kind}.`);
		this.saved = this.note('');
		this.counted = body.createDiv();
		this.drawRows(now);
	}

	/**
	 * A menu of what is there and of something new, while there is a choice. **One
	 * option is always the new one**, whose name box says what it is for by itself.
	 */
	private menu(label: string, key: string, options: readonly (readonly [string, string])[], chosen: string, onChosen: (value: string) => void): void {
		if (options.length > 1) drawMenu(new FormField(this.body, label, key), options, chosen, onChosen);
	}

	private nameBox(label: string, what: 'bookName' | 'gameName' | 'kindName', none: string): NameBox {
		const { session } = this;
		return drawNameBox(this.body, { label, key: what, name: () => session[what], typed: () => true, none, onName: (name) => void session.typeName(what, name) });
	}

	/** What an update comes to, what of the file is no entry, and what a book keeps. */
	private paintCounts(now: Standing): void {
		const { counted } = this;
		if (counted === null) return;
		const { plan, book, unfilled, name } = now;
		const active = counted.ownerDocument.activeElement as HTMLElement | null;
		const had = active !== null && counted.contains(active) ? active.dataset.key : undefined;
		counted.empty();
		if (plan === null) return;
		const line = (text: string, cls = 'sheetsmith-compendium-editor-note'): void => void counted.createEl('p', { cls, text });
		if (book !== null) {
			line(said.changedSaid(plan), plan.changed ? 'sheetsmith-compendium-editor-message' : undefined);
			this.drawGone(counted, plan.merged.gone, plan.changed);
			if (unfilled.length > 0) line(said.unfilledSaid(unfilled));
		}
		for (const text of name === null ? [] : said.itemsSaid(plan, said.sharedSaid(now))) line(text);
		if (had !== undefined) (counted.querySelector<HTMLElement>(`[data-key="${CSS.escape(had)}"]`) ?? this.frame.title).focus();
	}

	/** The switch that takes out what the file has no more, always off to begin with. */
	private drawGone(into: HTMLElement, gone: readonly string[], changed: boolean): void {
		if (gone.length === 0) return;
		const { session } = this;
		const { el, box } = drawEntryCheck(into, 'sheetsmith-compendium-editor-switch');
		box.checked = session.remove;
		box.dataset.key = 'remove';
		el.createSpan({ text: gone.length === 1 ? 'Remove the 1 entry that is not in this file' : `Remove the ${grouped(gone.length)} entries that are not in this file` });
		box.addEventListener('change', () => void session.setRemove(box.checked));
		const shown = this.allGone ? gone : gone.slice(0, GONE_SHOWN);
		const names = into.createDiv('sheetsmith-compendium-import-gone');
		names.createSpan({ text: `${shown.join(', ')}${shown.length < gone.length ? '…' : ''}` });
		if (shown.length < gone.length) {
			drawButton(names, 'Show all', () => {
				this.allGone = true;
				this.draw();
			}).dataset.key = 'all-gone';
		}
		into.createEl('p', {
			cls: 'sheetsmith-compendium-import-gone',
			text: `Characters who picked ${gone.length === 1 ? 'it keep it' : 'them keep them'}.${changed ? (gone.length === 1 ? ' It may be an entry you wrote in this book.' : ' Some may be entries you wrote in this book.') : ''}`,
		});
	}

	/** **Newer version of**, only while some book qualifies. */
	private paintEditions({ plan }: Standing): void {
		const { editions: into, session } = this;
		if (into === null) return;
		const editions = plan?.editions ?? [];
		const had = into.contains(into.ownerDocument.activeElement);
		into.empty();
		if (editions.length > 0) {
			const count = plan?.made.entries.length ?? 0;
			const field = new FormField(into, TEXT.newerVersionOf, 'updates');
			const twice = (name: string): boolean => editions.filter(({ book }) => book.name === name).length > 1;
			drawMenu(
				field,
				[
					[NEW, 'None'],
					...editions.map(({ book: { id, name }, shared }) => [id, `${name}${twice(name) ? ` (${id})` : ''}, ${grouped(shared)} of ${grouped(count)} shared`] as const),
				],
				editions.find(({ book: { id } }) => session.updates !== null && tieKey(id) === tieKey(session.updates.id))?.book.id ?? NEW,
				(id) => void session.chooseUpdates(id === NEW ? null : id),
			);
			field.say('hint', `Choose a book if this file is a newer edition of it. The picker then shows the newer of each shared entry, and keeps the older one behind ${TEXT.showReplacedEntries}.`);
			if (had) field.focus();
		}
		if (session.noEdition !== null) {
			into.createEl('p', { cls: 'sheetsmith-compendium-editor-message', text: `${TEXT.newerVersionOf} is None again, since ${session.noEdition} no longer shares half of these entries.` });
		}
		if (had && editions.length === 0) this.frame.title.focus();
	}

	/* --- The rows ------------------------------------------------------------------- */

	private drawRows(now: Standing): void {
		const { body, session, host } = this;
		const { records, name, id, names, ids, numbers, rows, fresh, first, rest, folded, match, kind, filled } = now;
		const example = records[this.exampleAt(now)];
		const called = example === undefined || name === null ? '' : recordName(example, name);
		const head = body.createDiv('sheetsmith-compendium-import-example');
		head.createEl('h4', { text: called === '' ? 'Example' : `Example: ${called}` });
		if (records.length > 1) {
			const buttons = head.createDiv('sheetsmith-compendium-editor-actions');
			for (const [words, by] of [['Previous', -1], ['Next', 1]] as const) {
				const button = drawButton(buttons, words, () => {
					this.step(now, by);
					const at = session.now?.records[session.example];
					if (at !== undefined && name !== null) host.say(`Example: ${recordName(at, name)}`);
				});
				button.dataset.key = words;
				button.setAttribute('aria-label', `${words} example`);
			}
		}
		this.note('This is how one entry will be saved. If something is in the wrong place, change its menu.');
		const table = body.createDiv('sheetsmith-compendium-import-rows');
		const options = (places: readonly Steps[], chosen: Steps | null, none: string | null, peek: (place: Steps) => string = () => '') => (select: HTMLSelectElement): void => {
			if (none !== null) select.createEl('option', { value: NEW, text: none });
			for (const place of places) select.createEl('option', { value: placeKey(place), text: `${said.keyName(place, name)}${peek(place)}` });
			select.value = chosen === null ? NEW : placeKey(chosen);
		};
		const places = name === null || names.some((one) => samePlace(one, name)) ? names : [name, ...names];
		// What each says in the example. The one chosen says it on the row.
		const says = (place: Steps): string => {
			const text = example === undefined || (name !== null && samePlace(place, name)) ? '' : recordName(example, place);
			return text === '' ? '' : `: ${text.length > PEEK ? `${text.slice(0, PEEK).trimEnd()}…` : text}`;
		};
		this.nameRow = drawImportRow(table, {
			key: 'name',
			label: 'Name',
			value: name === null ? '' : called,
			muted: false,
			notes: [],
			asks: name === null ? CHOOSE_THE_NAME : null,
			menu: options(places, name, name === null ? 'Choose a field' : null, says),
			onChosen: (value) => {
				const place = places.find((one) => placeKey(one) === value);
				if (place !== undefined) void session.chooseName(place);
			},
		});
		if (name !== null) {
			const recognized = example === undefined ? null : samePlace(id, name) ? called : exampleOf(valueAt(example, id), 'text').value;
			drawImportRow(this.drawRecognizes(table, `${RECOGNIZED_BY} ${said.keyName(id, name)}${ids.length === 0 ? ', as last time' : ''}`, numbers), {
				key: 'id',
				label: RECOGNIZED_BY,
				value: recognized,
				muted: false,
				notes: [
					...(ids.length === 0
						? [`By ${said.keyName(id, name)}, as last time.`]
						: ['A later import finds each entry by this, so choose something that will not change.']),
					...(numbers ? ['These are only numbers. If they are just positions in the list, a later import mixes the entries up.'] : []),
				],
				menu: ids.length === 0 ? null : options(ids.some((one) => samePlace(one, id)) ? ids : [id, ...ids], id, null),
				onChosen: (value) => {
					const place = ids.find((one) => placeKey(one) === value);
					if (place !== undefined) void session.chooseId(place);
				},
			});
		}
		const taken = new Set(filled.map(({ field }) => field.id));
		const draw = (into: HTMLElement) => (row: SourceRow): void =>
			drawFieldRow(into, {
				row,
				at: rows.indexOf(row),
				placement: match.get(placeKey(row.from)) ?? { to: 'out' },
				kind,
				taken,
				example,
				entries: records.length,
				onPlaced: (placement) => void session.place(row, placement),
			});
		if (fresh.length > 0) table.createEl('p', { cls: 'sheetsmith-compendium-import-fresh', text: said.freshSaid(fresh) });
		if (first.length + rest.length > 0) drawImportHeads(table);
		first.forEach(draw(table));
		rest.forEach(draw(table));
		if (folded.length === 0) return;
		const details = body.createEl('details', 'sheetsmith-compendium-import-out');
		details.open = this.unfolded;
		details.createEl('summary', { text: said.outSaid(folded), attr: { 'data-key': 'out' } });
		const inside = details.createDiv('sheetsmith-compendium-import-rows');
		let filledIn = false;
		const fill = (): void => {
			if (filledIn) return;
			filledIn = true;
			folded.forEach(draw(inside));
		};
		if (this.unfolded) fill();
		details.addEventListener('toggle', () => {
			this.unfolded = details.open;
			if (details.open) fill();
		});
	}

	/**
	 * What is folded round **Recognized by**, whose closed line says what was chosen. It
	 * opens by itself where that comes to warn, and is otherwise as the user left it.
	 */
	private drawRecognizes(into: HTMLElement, says: string, warns: boolean): HTMLElement {
		const { recognizes } = this;
		if (warns && !recognizes.warned) recognizes.open = true;
		recognizes.warned = warns;
		const details = into.createEl('details', 'sheetsmith-compendium-import-by');
		details.open = recognizes.open;
		details.createEl('summary', { text: says, attr: { 'data-key': 'recognized' } });
		details.addEventListener('toggle', () => (recognizes.open = details.open));
		return details;
	}

	/** The entry shown: the one stepped to, or the one that fills the most rows. */
	private exampleAt({ records, rows }: Standing): number {
		const { session } = this;
		if (session.example >= 0) return Math.min(session.example, Math.max(records.length - 1, 0));
		let best = 0;
		let most = -1;
		for (const [at, record] of records.entries()) {
			const has = rows.filter(({ from }) => !isEmptyValue(valueAt(record, from).value)).length;
			if (has <= most) continue;
			most = has;
			best = at;
			if (has === rows.length) break;
		}
		session.example = best;
		return best;
	}

	private step(now: Standing, by: number): void {
		this.exampleAt(now);
		this.session.step(by);
	}

	/* --- Pressing -------------------------------------------------------------------- */

	/** The first thing that is still to be said, focused. Null where there is none. */
	private missing(): boolean {
		const { session, names, nameRow, host } = this;
		const { now } = session;
		const { book, game, kind } = names;
		for (const one of [book, game, kind]) one?.check();
		const name = session.gameName.trim();
		if (game !== null && !game.field.failed) {
			const folder = host.writer.kinds.folderFor(name);
			if (!folder.ok) game.field.fail(folder.said);
		}
		if (now?.taken != null) kind?.field.fail(kindTaken(now.opened?.system.name ?? '', now.taken));
		if (now?.name === null) nameRow?.fail();
		const wrong = [book, game, kind].find((one) => one?.field.failed === true);
		if (wrong != null) wrong.field.focus();
		else if (now?.name === null) nameRow?.focus();
		else return false;
		return true;
	}

	private async press(): Promise<void> {
		const { session, host } = this;
		if (session.writing || this.pressing || this.missing()) return;
		this.pressing = true;
		let asks = false;
		try {
			const plan = await session.ready();
			if (plan === null) this.showWhy();
			else if (!plan.isUpdate || (!plan.changed && !plan.marked)) await this.write(plan);
			else {
				const { said: question, lines } = said.updateQuestion(plan, session.remove);
				asks = true;
				new ConfirmModal(host.app, question, 'Update', () => void this.write(plan), lines, () => (this.pressing = false)).open();
			}
		} finally {
			if (!asks) this.pressing = false;
		}
	}

	private async write(plan: ImportPlan): Promise<void> {
		if (await this.session.write(plan)) this.focus();
		else this.showWhy();
	}

	/** Bring the reason nothing was written to whoever pressed. */
	private showWhy(): void {
		const { said: why, now } = this.session;
		if (why !== null || now?.refused != null) this.frame.showAnswer();
	}
}
