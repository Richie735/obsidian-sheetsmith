/*
 * The compendium editor: a game's entries beside a page
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * What this owns is which game, which page, and when either is drawn again. The
 * list is `compendium-entry-list.ts`'s and each page is a module of its own.
 *
 * **One thing decides what a page is**: `route`, from what the files and the
 * marks say now. A form stays a form while it holds unsaved text, whatever became
 * of its entry, and with nothing typed an entry that can no longer be written
 * becomes a page to read. So a change anywhere, here or on disk, ends in one
 * place.
 *
 * **On a narrow tab one half shows at a time.** Which one is a class, and whether
 * the tab is narrow is the stylesheet's to say, so it is read off the button only
 * a narrow tab shows.
 */

import { Notice, setIcon } from 'obsidian';
import { Deleted, Draft, EntryDraft, entryTag, isSaved, KindDraft, kindTag, newTag, versionTag } from '../compendium-drafts';
import { FilePlace, placeOfFile } from '../compendium-file-place';
import type { OpenSystem, SystemList } from '../compendiums';
import { messageOf } from '../error-message';
import { TEXT } from '../en';
import { HOMEBREW_BOOK } from '../compendium-own';
import { EntryPlace, fileNow, kindIn, leftOut, leftOutIn, missingSystem, nameOnOneLine, problemText, tieKey } from '../parse/compendium';
import { BookName, bookName, JsonObject } from '../parse/compendium-edit';
import { drawSelectFace } from '../ui/select-face';
import { EntryForm } from './compendium-entry-form';
import { EntryList, ListSettings } from './compendium-entry-list';
import { EntryPage, ReadEntry, versionOf } from './compendium-entry-page';
import type { EntryStanding } from './compendium-entry-session';
import { FilePage } from './compendium-file-page';
import { GamePage } from './compendium-game-form';
import { KindForm } from './compendium-kind-form';
import { ImportPage } from './compendium-import-page';
import { ImportSession, ImportStart } from './compendium-import-session';
import { fileOfKind, kindDraftOf, KindStanding } from './compendium-kind-session';
import { NewGameForm } from './compendium-new-game-form';
import { CoveredTop, createCoveredTop } from './covered-top';
import { drawButton, EditorServices, Page, PageHost, Shown, shownOf } from './compendium-page';
import { putBackDeleted } from './compendium-put-back';

/** What the tab remembers. */
export interface EditorState {
	game: string | null;
	shown: Shown;
	/** What the list is set to: a kind, and a book by its id folded. Absent where that is all of them. */
	kind?: string;
	book?: string;
}

/** What somebody outside asks the editor to open. */
export interface EditorTarget {
	/** The game, or null for a new one. */
	game: string | null;
	/** An entry, by its tie. */
	entry?: string;
	/** A new entry of a kind, with a name to begin with. */
	write?: { kind: string; name: string };
	/** A kind, by its id. */
	kind?: string;
	/** The import of a file: what the tab has begun, or a new one. */
	import?: true;
}

export interface EditorHost extends EditorServices {
	/** The state changed, and is to be kept with the workspace. */
	changed: () => void;
	/** Whether the tab holds an import now, which nothing else may take the place of. */
	holds: (importing: boolean) => void;
}

const NOTHING: Shown = { page: 'none' };

const IDLE = 'Choose an entry, or write a new one.';

let drawn = 0;

/** A page that only says something. */
class MessagePage implements Page {
	private readonly el: HTMLElement;

	constructor(into: HTMLElement, readonly shown: Shown, text: string) {
		into.empty();
		this.el = into.createEl('p', { cls: 'sheetsmith-compendium-editor-message', text, attr: { tabindex: '-1' } });
	}

	focus(): void {
		this.el.focus();
	}

	destroy(): void {
		// Only a sentence.
	}
}

export class CompendiumEditor implements PageHost {
	readonly app: EditorServices['app'];
	readonly compendiums: EditorServices['compendiums'];
	readonly writer: EditorServices['writer'];
	readonly drafts: EditorServices['drafts'];
	readonly own: EditorServices['own'];
	readonly owner: EditorServices['owner'];

	private games: SystemList | null = null;
	private opened: OpenSystem | null = null;
	private game: string | null = null;
	private showing: Shown = NOTHING;
	private page: Page = { shown: NOTHING, focus: () => undefined, destroy: () => undefined };
	/** Each new form nothing was typed in yet, which no store holds. */
	private fresh: Draft | null = null;
	/** The import being made, which stays while the tab is open: its file cannot be read again without being chosen. */
	private importing: ImportSession | null = null;
	/** Moves with every read, so one overtaken by the next draws nothing. */
	private turn = 0;
	private closed = false;
	/** The games whose finished drafts were looked for. */
	private readonly swept = new Set<string>();

	private readonly menuId = `sheetsmith-compendium-editor-${++drawn}-game`;
	private readonly root: HTMLElement;
	private readonly gameRow: HTMLElement;
	private readonly list: EntryList;
	private readonly back: HTMLButtonElement;
	private readonly beside: HTMLElement;
	private readonly scroller: HTMLElement;
	private readonly live: HTMLElement;
	/** What is about to be said, which something said after it takes the place of. */
	private saying = 0;
	private readonly covered: CoveredTop;
	private readonly settings: ListSettings = { search: '', kind: null, book: '', replaced: false, pages: 1 };
	private readonly stops: (() => void)[];

	constructor(
		private readonly host: EditorHost,
		into: HTMLElement,
	) {
		this.app = host.app;
		this.compendiums = host.compendiums;
		this.writer = host.writer;
		this.drafts = host.drafts;
		this.own = host.own;
		this.owner = host.owner;
		this.root = into.createDiv('sheetsmith-compendium-editor');
		this.covered = createCoveredTop(this.root);
		const half = this.root.createDiv('sheetsmith-compendium-editor-list');
		this.gameRow = half.createDiv('sheetsmith-compendium-editor-game');
		this.list = new EntryList(
			{
				drafts: this.drafts,
				own: this.own,
				settings: this.settings,
				shown: () => this.showing,
				open: (shown) => this.show(shown),
				write: (kind, name) => this.write(kind, name),
				newGame: () => this.newGame(),
				startImport: () => this.startImport(),
				addKind: () => this.addKind(),
				sticks: (scroller, row) => this.covered.watch(scroller, row),
			},
			half.createDiv('sheetsmith-compendium-editor-scroller'),
		);
		this.scroller = this.root.createDiv('sheetsmith-compendium-editor-page');
		this.back = this.scroller.createEl('button', { cls: 'sheetsmith-compendium-editor-back', attr: { type: 'button' } });
		const glyph = this.back.createSpan({ attr: { 'aria-hidden': 'true' } });
		setIcon(glyph, 'chevron-left');
		this.back.createSpan({ text: 'Back to the list' });
		this.back.addEventListener('click', () => this.toList());
		this.beside = this.scroller.createDiv('sheetsmith-compendium-editor-beside');
		this.live = this.root.createDiv({ cls: 'sheetsmith-sr-only', attr: { 'aria-live': 'polite' } });
		this.stops = [
			this.compendiums.onChange(() => void this.refresh()),
			this.own.onChange(() => void this.refresh()),
			this.drafts.onChange(() => this.onDraft()),
		];
	}

	get state(): EditorState {
		const { kind, book } = this.settings;
		return { game: this.game, shown: this.showing, ...(kind === null ? {} : { kind }), ...(book === '' ? {} : { book }) };
	}

	destroy(): void {
		this.closed = true;
		for (const stop of this.stops) stop();
		this.covered.stop();
		this.page.destroy();
		this.drafts.flush();
	}

	/** Show what the tab showed when Obsidian last had it. */
	async restore({ game, shown, kind, book = '' }: EditorState): Promise<void> {
		this.game = game;
		Object.assign(this.settings, { kind: kind ?? null, book });
		this.showing = shown.page === 'import' && this.importing === null ? NOTHING : shown;
		await this.refresh();
	}

	/** Show what was asked for from outside the tab. What was being typed is kept. */
	async open({ game, entry, write, kind, import: importing }: EditorTarget): Promise<void> {
		if (importing === true) {
			this.startImport(game === null ? {} : { game });
			return;
		}
		if (game === null) {
			this.newGame();
			return;
		}
		this.switchTo(game);
		if (entry !== undefined) this.showing = { page: 'entry', tie: entry };
		else if (kind !== undefined) this.showing = { page: 'kind', id: kind };
		else if (write === undefined) this.showing = { page: 'game' };
		await this.refresh();
		if (write !== undefined) this.write(write.kind, write.name);
		else if (entry !== undefined) {
			this.settings.kind = this.opened?.system.byTie.get(tieKey(entry))?.kind ?? this.settings.kind;
			this.drawList();
			this.page.focus();
		} else this.page.focus();
	}

	/**
	 * Show what a file selected in Obsidian is. What was being typed is kept, and
	 * focus stays where it is: whoever walks the file explorer goes on walking it.
	 */
	async openFile(path: string): Promise<void> {
		this.showing = { page: 'file', path };
		await this.refresh();
	}

	/** A file has another path, or is gone from the one it had. */
	fileMoved(from: string, to: string): void {
		if (this.showing.page !== 'file' || this.showing.path !== from) return;
		this.showing = { page: 'file', path: to };
		this.host.changed();
		void this.refresh();
	}

	/** Move focus to what is shown: a page, or the entries where only the list is. */
	focus(): void {
		if (this.showing.page === 'none') this.list.focusFirst();
		else this.page.focus();
	}

	async save(): Promise<void> {
		await this.page.save?.();
	}

	get canSave(): boolean {
		return this.page.save !== undefined;
	}

	/* --- What a page asks ---------------------------------------------------- */

	show(shown: Shown, game = ''): void {
		this.switchTo(game);
		this.showing = shown;
		this.follow();
		const { showing } = this;
		this.host.changed();
		void this.refresh().then(() => {
			if (this.showing !== showing || this.closed) return;
			if (shown.page !== 'none') this.scroller.scrollTop = 0;
			// Beside its row on a wide tab, so the list can be walked with the keys.
			if (this.narrow || !this.root.contains(this.root.ownerDocument.activeElement) || !this.onRow) this.page.focus();
		});
	}

	moved(shown: Shown, game = ''): void {
		this.switchTo(game);
		this.showing = shown;
		this.host.changed();
		void this.refresh();
	}

	start(draft: Draft): void {
		this.fresh = draft;
		this.show({ page: 'draft', tag: draft.tag });
	}

	leave(said?: string): void {
		const was = this.showing;
		this.fresh = null;
		if (said === undefined) this.showing = NOTHING;
		this.mount(() => new MessagePage(this.beside, this.showing, said ?? IDLE));
		this.host.changed();
		void this.refresh();
		this.drawHalves();
		if (said === undefined) this.list.focus(was);
		else this.page.focus();
	}

	startImport(start: ImportStart = {}): void {
		if (this.importing?.startsFrom(start) !== true) this.hold(new ImportSession(this, start, this.opened?.system.id ?? null));
		this.show({ page: 'import' });
	}

	dropImport(): void {
		this.hold(null);
		this.leave();
	}

	private hold(session: ImportSession | null): void {
		this.importing = session;
		this.host.holds(session !== null);
	}

	showEntries(game: string, kind: string, book: string): void {
		this.toEntries(game, kind, book);
		this.host.changed();
		void this.refresh().then(() => this.list.focusFirst());
	}

	/** Set the list to the entries of one kind in one book, with no page beside it. */
	private toEntries(game: string, kind: string, book: string): void {
		this.switchTo(game);
		Object.assign(this.settings, { search: '', kind, book: tieKey(book), pages: 1 });
		this.showing = NOTHING;
	}

	putBack(gone: Deleted, undoing = false): void {
		void this.bringBack(gone, undoing);
	}

	sticks(row: HTMLElement | null): void {
		this.covered.watch(this.scroller, row);
	}

	say(sentence: string): void {
		const { win } = this.live;
		win.clearTimeout(this.saying);
		this.live.setText('');
		// Emptied first, since a region that is given the same words says nothing.
		if (sentence !== '') this.saying = win.setTimeout(() => this.live.setText(sentence), 50);
	}

	/* --- Reading and drawing --------------------------------------------------- */

	/** Read the game as it is now, and draw what that changes. */
	private async refresh(): Promise<void> {
		const turn = ++this.turn;
		const stale = (): boolean => turn !== this.turn || this.closed;
		let games: SystemList;
		let opened: OpenSystem | null = null;
		let place: FilePlace | null = null;
		try {
			const { showing } = this;
			if (showing.page === 'file') {
				place = await placeOfFile(this.app, this.compendiums, showing.path);
				if (stale()) return;
				this.goTo(place, showing);
			}
			games = await this.compendiums.list();
			const only = games.systems.length === 1 ? games.systems[0]?.id : undefined;
			const game = this.game ?? only ?? games.systems[0]?.id ?? null;
			if (game !== null) opened = await this.compendiums.openAt(game);
			if (stale()) return;
			this.game = game;
		} catch (error) {
			if (stale()) return;
			this.games = null;
			this.list.draw(null, `The compendium could not be read: ${messageOf(error)}`);
			return;
		}
		this.games = games;
		this.opened = opened;
		if (opened !== null) this.dropSaved(opened);
		if (this.follow()) {
			// It became something of another game, which is to be read first.
			void this.refresh();
			return;
		}
		const fresh = this.newGameShown() ?? this.importShown() ?? this.fileShown(place);
		const page = fresh ?? (opened === null ? null : await this.route(opened, this.showing, stale));
		if (stale()) return;
		page?.();
		if (page === null) {
			const gone = this.game === null ? '' : missingSystem(this.game, this.compendiums.folder);
			this.mount(() => new MessagePage(this.beside, this.showing, this.showing.page === 'none' ? '' : gone));
		}
		this.drawGames();
		this.drawList();
		this.drawHalves();
	}

	/**
	 * Let go of each draft whose entry says the same already: Obsidian ended after
	 * the write and before the draft was dropped. Once a game, as it is first read
	 * here, since later the forms settle their own.
	 */
	private dropSaved({ system }: OpenSystem): void {
		const key = tieKey(system.id);
		if (this.swept.has(key)) return;
		this.swept.add(key);
		for (const draft of [...this.drafts.every(system.id), ...this.drafts.every('')]) {
			if (!this.drafts.isWriting(draft.tag) && isSaved(draft, system)) this.drafts.drop(draft.tag, this);
		}
	}

	/** Something new that was saved meanwhile is shown under its own name. Answers whether that took the tab to another game. */
	private follow(): boolean {
		const { showing, game } = this;
		if (showing.page !== 'draft' || this.drafts.get<Draft>(showing.tag) !== null) return false;
		const became = this.drafts.becameOf<Draft>(showing.tag);
		if (became === null) return false;
		this.switchTo(became.system);
		this.showing = shownOf(became);
		return this.game !== game;
	}

	/** The form on a new game, which needs no game to be there, where that is what is shown. */
	private newGameShown(): (() => void) | null {
		const { showing, page } = this;
		const draft = showing.page === 'draft' ? this.draftBy(showing.tag) : null;
		if (draft?.what !== 'game') return null;
		return () => (page instanceof NewGameForm && page.tag === draft.tag ? page.refresh() : this.mount(() => new NewGameForm(this, this.beside, draft)));
	}

	/** The page of an import, which needs no game to be there either. */
	private importShown(): (() => void) | null {
		const { importing, page } = this;
		if (this.showing.page !== 'import' || importing === null) return null;
		return () => (page instanceof ImportPage && page.session === importing ? page.refresh() : this.mount(() => new ImportPage(this, this.beside, importing)));
	}

	/** Show what a selected file is: a game, a book in the list, or the file itself where it is not used, over its game's list where it is in one's folder. */
	private goTo(place: FilePlace, file: Shown): void {
		if (place.is === 'unused') {
			this.switchTo(place.game ?? '');
			this.showing = file;
			return;
		}
		if (place.is === 'book') this.toEntries(place.game, place.kind, place.book);
		else {
			this.switchTo(place.game);
			this.showing = { page: 'game' };
		}
		this.host.changed();
	}

	/** The page of a file that is not used, which may be in no game. */
	private fileShown(place: FilePlace | null): (() => void) | null {
		const { showing, page } = this;
		if (showing.page !== 'file' || place?.is !== 'unused') return null;
		const { shown, said } = place;
		return () => {
			if (!(page instanceof FilePage) || !page.says(showing.path, shown, said)) this.mount(() => new FilePage(this.beside, showing, shown, said));
		};
	}

	/** Something new by its draft's tag, whether or not anything is typed in it yet. */
	private draftBy(tag: string): Draft | null {
		return this.drafts.get<Draft>(tag) ?? (this.fresh?.tag === tag ? this.fresh : null);
	}

	/** What to draw beside the list for `shown`, as the files are. */
	private async route(opened: OpenSystem, shown: Shown, stale: () => boolean): Promise<() => void> {
		const { page } = this;
		if (shown.page === 'game') {
			const problem = this.own.hasGame(opened.system.id) ? await this.writer.problemIn(opened, opened.system.file) : null;
			return () =>
				page instanceof GamePage && tieKey(page.game) === tieKey(opened.system.id)
					? page.refresh(opened, problem)
					: this.mount(() => new GamePage(this, this.beside, opened, problem));
		}
		if (shown.page === 'kind') return this.routeKind(opened, shown.id, shown);
		if (shown.page === 'draft') {
			const draft = this.draftBy(shown.tag);
			if (draft?.what === 'kind') return this.kindForm(opened, draft);
			return this.form(draft?.what === undefined ? draft : null, { opened, place: null, problem: null }, shown);
		}
		if (shown.page === 'none' || shown.page === 'import' || shown.page === 'file') return () => this.mount(() => new MessagePage(this.beside, shown, IDLE));

		const { system } = opened;
		const place = system.places.get(tieKey(shown.tie)) ?? null;
		const [bookId = '', id = ''] = shown.tie.split('/');
		const tag = entryTag(system.id, bookId, id);
		const waiting = this.drafts.get(tag);
		const own = this.own.has(system.id, bookId);
		// What was last read of it, where a form or a page to read had it open.
		const last = page instanceof EntryForm && page.tag === tag ? page.held : null;
		const file = place?.file ?? waiting?.file ?? last?.file ?? null;
		const problem = own && file !== null ? await this.writer.problemIn(opened, file) : null;
		if (stale()) return () => undefined;
		const standing: EntryStanding = { opened, place, problem };
		if (waiting !== null) return this.form(waiting, standing, shown);
		const held = place === null ? last : draftOf(system.id, system.books, tag, place);
		// In its file still, but with no name or no kind the game has. Not gone, so a form stays.
		const out = place === null ? leftOutIn(system, bookId, id) : null;
		if (held === null) {
			// Told already, by the page that saw it go.
			if (page instanceof MessagePage && page.shown === shown) return () => undefined;
			const said = out === null ? `${shown.tie} is not in ${system.name} any more.` : leftOut(out, id);
			return () => this.mount(() => new MessagePage(this.beside, shown, said));
		}
		if (own && (place !== null || out !== null) && problem === null) return this.form(held, standing, shown);
		if (place === null && out === null && problem === null) {
			const { name } = held.base;
			const said = `${typeof name === 'string' ? nameOnOneLine(name) : shown.tie} is no longer in ${held.file === null ? held.book.name : (fileNow(system, held.file) ?? held.file)}.`;
			return () => {
				// Said by the focus on it where whoever was here is taken to it.
				if (!this.mount(() => new MessagePage(this.beside, shown, said))) this.say(said);
			};
		}
		const entry: ReadEntry = { tie: shown.tie, book: held.book, kind: held.kind, raw: held.base, spelled: held.spelled };
		return () => this.mount(() => new EntryPage(this, this.beside, opened, entry, problem, () => this.makeVersion(entry)));
	}

	/** The same for a kind. It is always a form, since something can be added to any. */
	private async routeKind(opened: OpenSystem, id: string, shown: Shown): Promise<() => void> {
		const { page } = this;
		const tag = kindTag(opened.system.id, id);
		const waiting = this.drafts.get<KindDraft>(tag);
		const last = page instanceof KindForm && page.tag === tag ? page.held : null;
		if (waiting === null && kindIn(opened.system, id) === null) {
			// Told already, by the page that saw it go.
			if (page instanceof MessagePage && page.shown === shown) return () => undefined;
			const said = last === null
				? `${opened.system.name} has no kind called "${id}" any more.`
				: `${typeof last.base.name === 'string' ? nameOnOneLine(last.base.name) : id} is no longer in ${wasIn(opened, last)}.`;
			return () => {
				// Said by the focus on it where whoever was here is taken to it.
				if (!this.mount(() => new MessagePage(this.beside, shown, said)) && last !== null) this.say(said);
			};
		}
		return this.kindForm(opened, waiting ?? last ?? kindDraftOf(this, opened, tag, id));
	}

	/** A form on a kind's draft, knowing whether the file it goes into can be written. */
	private async kindForm(opened: OpenSystem, draft: KindDraft): Promise<() => void> {
		const { page } = this;
		const open = page instanceof KindForm && page.tag === draft.tag ? page : null;
		// The open one may have been sent to another file with nothing typed yet, which no store holds.
		const at = open?.held ?? draft;
		const standing: KindStanding = { opened, problem: at.newBook === true ? null : await this.writer.problemIn(opened, fileOfKind(this, opened, at), 'kinds') };
		return () => (open !== null && this.page === open ? open.refresh(standing) : this.mount(() => new KindForm(this, this.beside, draft, standing)));
	}

	/** A form on a draft: the one that is open, or a new one. */
	private form(draft: EntryDraft | null, standing: EntryStanding, shown: Shown): () => void {
		if (draft === null) return () => this.mount(() => new MessagePage(this.beside, shown, 'This was saved or discarded.'));
		const { page } = this;
		if (page instanceof EntryForm && page.tag === draft.tag) return () => page.refresh(standing);
		return () => this.mount(() => new EntryForm(this, this.beside, draft, standing));
	}

	/** Put another page beside the list. Whoever was on the one before is on this one's title: answers whether they were. */
	private mount(draw: () => Page): boolean {
		const had = this.beside.contains(this.root.ownerDocument.activeElement);
		const { page } = this;
		page.destroy();
		// What it came to was read, and its Undo goes with it.
		if (page instanceof ImportPage && page.session === this.importing && page.session.finished !== null) this.hold(null);
		this.covered.watch(this.scroller, null);
		this.page = draw();
		const taken = had && this.page.shown.page !== 'none';
		if (taken) this.page.focus();
		return taken;
	}

	private drawGames(): void {
		const { gameRow, games, game } = this;
		const had = gameRow.contains(gameRow.ownerDocument.activeElement) ? Array.from(gameRow.querySelectorAll('select, button')).indexOf(gameRow.ownerDocument.activeElement as HTMLElement) : -1;
		gameRow.empty();
		// With no game there the list says so, over the same button.
		if (games === null || games.systems.length === 0) return;
		const id = this.menuId;
		// Two halves, so a long name puts both buttons under it and is not cut by them.
		const menu = gameRow.createDiv();
		menu.createEl('label', { text: 'Game', attr: { for: id } });
		const select = menu.createEl('select', { cls: 'dropdown', attr: { id } });
		for (const one of games.systems) select.createEl('option', { value: one.id, text: one.name });
		const known = games.systems.find((one) => game !== null && tieKey(one.id) === tieKey(game));
		if (known === undefined && game !== null) select.createEl('option', { value: game, text: game });
		select.value = known?.id ?? game ?? '';
		drawSelectFace(select);
		select.addEventListener('change', () => {
			this.toGame(select.value);
			this.host.changed();
			void this.refresh();
		});
		const buttons = gameRow.createDiv();
		drawButton(buttons, TEXT.newGame, () => this.newGame());
		drawButton(buttons, TEXT.importFile, () => this.startImport());
		gameRow.querySelectorAll<HTMLElement>('select, button')[had]?.focus();
	}

	/** Go to a game, or stay where it is the one that is open or none is named. */
	private switchTo(game: string): void {
		if (game !== '' && (this.game === null || tieKey(this.game) !== tieKey(game))) this.toGame(game);
	}

	private toGame(game: string): void {
		this.game = game;
		this.showing = NOTHING;
		this.fresh = null;
		Object.assign(this.settings, { search: '', kind: null, book: '', pages: 1 });
	}

	private drawList(): void {
		const { games, opened, game } = this;
		if (opened !== null) {
			const same = (games?.sameGames ?? []).filter(({ used }) => used === opened.folder);
			this.list.draw(opened, null, same.map(({ problem }) => problemText(problem)));
			return;
		}
		const { folder } = this.compendiums;
		this.list.draw(
			null,
			game === null ? `No game is in "${folder}" yet.` : missingSystem(game, folder),
			(games?.problems ?? []).map(problemText),
			[...(game === null ? [] : this.drafts.every(game)), ...this.drafts.every('')],
			games !== null && games.systems.length === 0,
		);
	}

	/** Which half a narrow tab shows. */
	private drawHalves(): void {
		this.root.toggleClass('sheetsmith-compendium-editor-on-page', this.showing.page !== 'none');
	}

	private get narrow(): boolean {
		return this.back.win.getComputedStyle(this.back).display !== 'none';
	}

	private get onRow(): boolean {
		return this.root.ownerDocument.activeElement?.classList.contains('sheetsmith-compendium-editor-row') === true;
	}

	private toList(): void {
		const was = this.showing;
		this.showing = NOTHING;
		this.host.changed();
		this.drawHalves();
		this.list.focus(was);
		void this.refresh();
	}

	/** Something was typed, saved, dropped or deleted, here or in another tab. */
	private onDraft(): void {
		if (this.page instanceof GamePage) this.page.paintLists();
		this.list.repaint();
	}

	/* --- Starting something new -------------------------------------------------- */

	/** The user's book a new entry starts in, or a new one where they have none. */
	private bookToWrite(opened: OpenSystem): Pick<EntryDraft, 'book' | 'newBook'> {
		const { system } = opened;
		const mine = this.own.booksOf(system);
		const last = this.drafts.lastBook(system.id);
		const book = mine.find(({ id }) => last !== null && tieKey(id) === tieKey(last)) ?? mine.at(-1);
		return book === undefined
			? { newBook: true, book: this.writer.newBook(opened, HOMEBREW_BOOK) }
			: { book: bookName(book) };
	}

	/** A new entry of a kind, on its own page. */
	private write(kind: string, name: string): void {
		const { opened } = this;
		if (opened === null) return;
		this.settings.kind = kind;
		const draft: EntryDraft = {
			tag: newTag(),
			system: opened.system.id,
			kind,
			...this.bookToWrite(opened),
			file: null,
			id: null,
			base: {},
			typed: name === '' ? {} : { name },
		};
		this.drafts.keep(draft, this);
		this.start(draft);
	}

	/** The user's own version of somebody else's entry: a copy, naming what it replaces. */
	private makeVersion({ tie, kind, raw, spelled }: ReadEntry): void {
		const { opened } = this;
		if (opened === null) return;
		const tag = versionTag(opened.system.id, tie);
		const mine = versionOf(this, opened, tie);
		if (mine !== null) {
			this.show({ page: 'entry', tie: mine.tie });
			return;
		}
		if (this.drafts.get(tag) !== null) {
			this.show({ page: 'draft', tag });
			return;
		}
		this.start({
			tag,
			system: opened.system.id,
			kind,
			...this.bookToWrite(opened),
			file: null,
			id: null,
			base: { ...raw, replaces: tie },
			spelled,
			typed: {},
		});
	}

	/** The form on a new kind. */
	addKind(): void {
		const { opened } = this;
		if (opened !== null) this.start(kindDraftOf(this, opened, newTag(), null));
	}

	/** The form on a new game. */
	private newGame(): void {
		this.start({ what: 'game', tag: newTag(), system: '', book: null, file: null, id: null, base: {}, typed: {} });
	}

	private async bringBack(asked: Deleted, undoing: boolean): Promise<void> {
		const said = await putBackDeleted(this, asked, undoing);
		if (said === null) return;
		if (this.closed) {
			new Notice(said);
			return;
		}
		this.say(said);
		if (this.game === null || tieKey(this.game) !== tieKey(asked.system) || this.showing.page === 'game') return;
		this.show(asked.what === 'kind' ? { page: 'kind', id: asked.id } : { page: 'entry', tie: `${asked.book.id}/${asked.id}` });
	}
}

/** What a kind was in, as that is called now. */
function wasIn({ system }: OpenSystem, { file, book }: KindDraft): string {
	if (book === null) return system.file;
	return file === null ? book.name : (fileNow(system, file) ?? file);
}

/** An entry as it stands in its file, nothing typed. */
function draftOf(system: string, books: readonly BookName[], tag: string, { file, book, id, raw, spelled }: EntryPlace): EntryDraft {
	return {
		tag,
		system,
		kind: String((raw as JsonObject & { kind?: string }).kind),
		book: bookName(books.find((one) => tieKey(one.id) === tieKey(book)) ?? { id: book, name: book }),
		file,
		id,
		base: raw,
		spelled,
		typed: {},
	};
}
