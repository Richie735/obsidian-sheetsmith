/*
 * The compendium editor: a game's kinds and books, and beside them the entries of
 * one or a page (`docs/features/compendium-editor-layout.md`).
 *
 * What this owns is which game, which kind or book, which page, where the way back
 * leads, and when any of it is drawn again. The left side is `compendium-game-bar.ts`'s and
 * `compendium-kinds.ts`'s, the entries are `compendium-entry-table.ts`'s, and each
 * page is a module of its own.
 *
 * **One thing decides what a page is**: `route`, from what the files and the
 * marks say now. A form stays a form while it holds unsaved text, whatever became
 * of its entry, and with nothing typed an entry that can no longer be written
 * becomes a page to read. So a change anywhere, here or on disk, ends in one
 * place.
 *
 * **A book is in the table's place and is no page** (`OpenBook`), so an entry opens
 * over it and goes back to it as over a kind's table.
 *
 * **On a narrow tab one of three shows at a time**: the kinds, the entries, or a
 * page. Which one is a class, and whether the tab is narrow is the stylesheet's to
 * say, in a custom property of its own.
 */

import { Notice } from 'obsidian';
import { Deleted, Draft, EntryDraft, entryTag, gameTag, isSaved, KindDraft, kindTag, newTag, VariableDraft, variableTag, versionTag } from '../compendium-drafts';
import { FilePlace, placeOfFile } from '../compendium-file-place';
import type { OpenSystem, SystemList } from '../compendiums';
import { answersSearch, folded, searchWords } from '../compendium-list';
import { messageOf } from '../error-message';
import { HOMEBREW_BOOK } from '../compendium-own';
import { EntryPlace, fileNow, isReplaced, kindIn, leftOut, leftOutIn, missingSystem, nameOnOneLine, problemText, tieKey } from '../parse/compendium';
import { BookName, bookName, JsonObject } from '../parse/compendium-edit';
import { heldVariable } from '../parse/compendium-typed-variable';
import { sameJson } from '../parse/json-splice';
import { pluralInSentence } from '../ui/noun-in-sentence';
import { EntryForm } from './compendium-entry-form';
import { EntryPage, ReadEntry, versionOf } from './compendium-entry-page';
import type { EntryStanding } from './compendium-entry-session';
import { EntryTable, kindShown, TableSettings } from './compendium-entry-table';
import { factsOfBook } from './compendium-book-facts';
import { BooksPage } from './compendium-books-page';
import { beginsWith, BOOK_MORE, bookRowKey, NEW, NEW_ENTRY, OpenBook, OpenBookState, tabKey } from './compendium-open-book';
import { FilePage } from './compendium-file-page';
import { GameBar } from './compendium-game-bar';
import { GamePage } from './compendium-game-form';
import { KindForm } from './compendium-kind-form';
import { ImportPage } from './compendium-import-page';
import { ImportSession, ImportStart } from './compendium-import-session';
import { fileOfKind, kindDraftOf, KindStanding } from './compendium-kind-session';
import { Kinds } from './compendium-kinds';
import { MessagePage } from './compendium-message-page';
import { NewGameForm } from './compendium-new-game-form';
import { CoveredTop, createCoveredTop } from './covered-top';
import { BackWords, EditorServices, focusedKey, focusKey, keyOf, Page, PageHost, Shown, shownOf } from './compendium-page';
import { sayBack } from './compendium-page-head';
import { putBackDeleted } from './compendium-put-back';
import { VariableForm } from './compendium-variable-form';
import { fileOfVariable, variableDraftOf, VariableStanding } from './compendium-variable-session';
import { VariableSettings, VariablesPage } from './compendium-variables-page';

/** What the tab remembers. */
export interface EditorState {
	game: string | null;
	shown: Shown;
	/** The kind the table is of. Absent where that is the first. */
	kind?: string;
	/** The books it is of, by their ids folded: one alone, or a list of several. Absent where it is of all. */
	book?: string | readonly string[];
	/** The book whose page is in the table's place, and its tab. */
	openBook?: OpenBookState;
	/** That a narrow tab with no page showed the entries, and not the kinds. */
	entries?: true;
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

/** What is said where there is no game yet, over the ways to make one. */
const NO_GAMES = 'You have no games yet. A game holds the spells, items and other entries your sheets pick from.';
const NOTHING: Shown = { page: 'none' };
const BOOKS: Shown = { page: 'books' };
const VARIABLES: Shown = { page: 'variables' };

/**
 * Where something is opened from: what is beside the kinds, the left side, or an
 * **Undo**, which may be pressed long after. What is of the open book goes back to
 * it from each, and anything else only from the first.
 */
type OpenedFrom = 'here' | 'side' | 'undo';

/** No page, so the entries show. */
const NO_PAGE: Page = { shown: NOTHING, focus: () => undefined, destroy: () => undefined };

export class CompendiumEditor implements PageHost {
	readonly app: EditorServices['app'];
	readonly compendiums: EditorServices['compendiums'];
	readonly writer: EditorServices['writer'];
	readonly drafts: EditorServices['drafts'];
	readonly own: EditorServices['own'];
	readonly owner: EditorServices['owner'];
	readonly openLayoutEditor: EditorServices['openLayoutEditor'];

	private games: SystemList | null = null;
	private opened: OpenSystem | null = null;
	private game: string | null = null;
	private showing: Shown = NOTHING;
	private page: Page = NO_PAGE;
	/** The book whose page is in the table's place, or null where a kind's entries are. */
	private book: OpenBook | null = null;
	/** Whether the page that is shown was opened from that book, and goes back to it at every width. */
	private overBook = false;
	/** The same of the page of all books, behind a page that is of no kind and no entry. */
	private overBooks = false;
	/** Whether a narrow tab with no page shows the entries, and not the kinds. */
	private onEntries = false;
	/** The control a page was opened from, by its key, for the way back. */
	private from: string | null = null;
	/** The new thing whose form is shown, which no store holds while nothing is typed in it: before that, or emptied again. */
	private fresh: Draft | null = null;
	/** The import being made, which stays while the tab is open: its file cannot be read again without being chosen. */
	private importing: ImportSession | null = null;
	/** Something was done here since the game was last kept as the one used last. */
	private using = false;
	/** Moves with every read, so one overtaken by the next draws nothing. */
	private turn = 0;
	private closed = false;
	/** The games whose finished drafts were looked for. */
	private readonly swept = new Set<string>();

	private readonly root: HTMLElement;
	/** Whether the tab was narrow as it was last in sight, and wide before it ever was: a filter that says too little for a moment moves nothing. */
	private wasNarrow = false;
	private readonly bar: GameBar;
	private readonly side: HTMLElement;
	private readonly kinds: Kinds;
	private readonly entries: HTMLElement;
	private readonly table: EntryTable;
	private readonly beside: HTMLElement;
	private readonly scroller: HTMLElement;
	private readonly live: HTMLElement;
	/** What is about to be said, which something said after it takes the place of. */
	private saying = 0;
	private readonly covered: CoveredTop;
	private readonly settings = new TableSettings();
	/** What the page of the variables is set to, of the game that is open. */
	private variables = new VariableSettings();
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
		this.openLayoutEditor = host.openLayoutEditor;
		this.root = into.createDiv('sheetsmith-compendium-editor');
		this.covered = createCoveredTop(this.root);
		this.side = this.root.createDiv('sheetsmith-compendium-editor-side');
		this.bar = new GameBar(
			{
				choose: (game) => {
					this.toGame(game);
					this.changed();
					void this.refresh();
				},
				openNew: (tag) => this.go({ page: 'draft', tag }, 'side'),
				newGame: () => this.newGame(),
				startImport: () => this.beginImport({}, 'side'),
				settings: (at) => this.go({ page: 'game', ...(at === undefined ? {} : { at }) }, 'side'),
			},
			this.side.createDiv('sheetsmith-compendium-editor-game'),
		);
		this.kinds = new Kinds(
			{
				drafts: this.drafts,
				openKind: (id) => this.openKind(id),
				addKind: () => this.beginKind('side'),
				openBook: (id) => this.openBook(id),
				books: () => this.seeBooks('side'),
				variables: () => this.seeVariables(),
				onVariables: () => this.showing.page === 'variables' || this.onVariable(this.showing),
				importBook: () => this.beginImport({}, 'side'),
				open: (shown) => this.go(shown, 'side'),
				own: this.own,
				kind: () => this.kindOpen,
				book: () => this.book?.id ?? null,
				onBook: () => this.book !== null && (this.overBook || this.showing.page === 'none'),
				shown: () => this.showing,
			},
			this.side.createDiv('sheetsmith-compendium-editor-scroller'),
		);
		this.entries = this.root.createDiv('sheetsmith-compendium-editor-entries');
		this.table = new EntryTable(
			{
				app: this.app,
				drafts: this.drafts,
				own: this.own,
				settings: () => this.book?.settings ?? this.settings,
				book: () => this.book,
				toTab: (kind) => this.toTab(kind),
				seeBooks: () => this.seeBooks('here'),
				shown: () => this.showing,
				say: (sentence) => this.say(sentence),
				open: (shown) => this.show(shown),
				write: (kind, name) => this.write(kind, name),
				addKind: () => this.addKind(),
				newGame: () => this.newGame(),
				startImport: (start) => this.startImport(start),
				toKinds: () => this.toKinds(),
				backWords: () => ({ wide: '', narrow: this.book?.fromBooks === true ? BACK_TO_BOOKS : this.backToFirst }),
				sticks: (scroller, row, filters) => this.covered.watch(scroller, row, filters),
				narrow: () => this.narrow,
			},
			this.entries,
		);
		this.scroller = this.root.createDiv('sheetsmith-compendium-editor-page');
		this.beside = this.scroller.createDiv('sheetsmith-compendium-editor-beside');
		this.live = this.root.createDiv({ cls: 'sheetsmith-sr-only', attr: { 'aria-live': 'polite' } });
		this.stops = [
			this.compendiums.onChange(() => void this.refresh()),
			this.own.onChange(() => void this.refresh()),
			this.drafts.onChange(() => this.onDraft()),
		];
	}

	get state(): EditorState {
		const { settings: { kind, books }, book: open, onEntries } = this;
		const [book, ...others] = books;
		return {
			game: this.game,
			shown: this.showing,
			...(kind === null ? {} : { kind }),
			...(book === undefined ? {} : { book: others.length === 0 ? book : books }),
			...(open === null ? {} : { openBook: open.state }),
			...(onEntries ? { entries: true as const } : {}),
		};
	}

	/** The tab has another size. One behind another tab has none, and is told again as it comes back. */
	resized(): void {
		if (this.inSight) this.table.resized();
	}

	destroy(): void {
		this.closed = true;
		this.table.destroy();
		for (const stop of this.stops) stop();
		this.covered.stop();
		this.page.destroy();
		this.drafts.flush();
	}

	/** Show what the tab showed when Obsidian last had it. */
	async restore({ game, shown, kind, book = [], openBook, entries }: EditorState): Promise<void> {
		this.game = game;
		this.book = openBook === undefined ? null : new OpenBook(openBook.id, this.settings.sorts, openBook.kind);
		this.overBook = this.isOfKind(shown);
		this.overBooks = false;
		this.settings.toKind(kind ?? null);
		this.settings.books = typeof book === 'string' ? [book] : book;
		this.onEntries = entries === true;
		this.showing = shown.page === 'import' && this.importing === null ? NOTHING : shown;
		await this.refresh();
	}

	/** Show what was asked for from outside the tab. What was being typed is kept. */
	async open({ game, entry, write, kind, import: importing }: EditorTarget): Promise<void> {
		if (importing === true) {
			this.beginImport(game === null ? {} : { game }, 'side');
			return;
		}
		if (game === null) {
			this.newGame();
			return;
		}
		this.leaveTable();
		this.switchTo(game);
		// Nobody outside asks for one of a book, so all of it goes back to its kind.
		this.leaveBook();
		if (entry !== undefined) {
			// Nothing that was set for something else may keep its row out of the table.
			this.settings.clear();
			this.showing = { page: 'entry', tie: entry };
		} else if (kind !== undefined) this.showing = { page: 'kind', id: kind };
		else if (write === undefined) {
			this.toFirst();
		}
		this.using = true;
		await this.refresh();
		const { opened } = this;
		if (write !== undefined) {
			this.write(write.kind, write.name);
			return;
		}
		if (entry !== undefined && opened !== null && isReplaced(opened.system, entry)) {
			this.settings.replaced = true;
			this.drawTable();
		}
		if (this.page === NO_PAGE) this.table.settle();
		this.focus();
	}

	/**
	 * Show what a file selected in Obsidian is. What was being typed is kept, and
	 * focus stays where it is: whoever walks the file explorer goes on walking it.
	 */
	async openFile(path: string): Promise<void> {
		this.leaveTable();
		this.settleBehind({ page: 'file', path }, 'side');
		this.showing = { page: 'file', path };
		await this.refresh();
		if (this.page === NO_PAGE) this.table.settle();
	}

	/** A file has another path, or is gone from the one it had. */
	fileMoved(from: string, to: string): void {
		if (this.showing.page !== 'file' || this.showing.path !== from) return;
		this.showing = { page: 'file', path: to };
		this.host.changed();
		void this.refresh();
	}

	/** Move focus to what is shown: a page, the first entry, or the kinds where only those are. */
	focus(): void {
		const { showing } = this;
		if (showing.page !== 'none') this.page.focus('at' in showing ? showing.at : undefined);
		else if (this.narrow && !this.showsEntries) this.focusSide();
		else this.table.focusFirst();
	}

	async save(): Promise<void> {
		await this.page.save?.();
	}

	get canSave(): boolean {
		return this.page.save !== undefined;
	}

	/* --- What a page asks ---------------------------------------------------- */

	show(shown: Shown, game = ''): void {
		this.go(shown, 'here', game);
	}

	showAgain(shown: Shown, game = ''): void {
		this.go(shown, 'undo', game);
	}

	private go(shown: Shown, from: OpenedFrom, game = ''): void {
		this.leaveTable();
		this.switchTo(game);
		this.settleBehind(shown, from);
		this.showing = shown;
		this.follow();
		const { showing } = this;
		this.changed();
		void this.refresh().then(() => {
			if (this.showing !== showing || this.closed) return;
			this.scroller.scrollTop = 0;
			this.focus();
		});
	}

	/**
	 * Settle what is behind a page about to be shown, which is where its way back
	 * leads. An entry and a kind's page are of a kind, and leave the book that is open
	 * unless they were opened from it or are of it. Anything else leaves it there.
	 */
	private settleBehind(shown: Shown, from: OpenedFrom): void {
		// What is of the variables leads back to their page, whatever was open before.
		if (shown.page === 'variables' || this.onVariable(shown)) {
			this.leaveBook();
			return;
		}
		const { book, showing } = this;
		/** From the book's own page, or from what was opened from that. */
		const here = from === 'here' && (showing.page === 'none' || this.overBook);
		if (!this.isOfKind(shown)) {
			this.overBooks = showing.page === 'books' || this.overBooks;
			this.overBook = book !== null && here;
			if (showing.page === 'none') book?.rest();
			return;
		}
		this.overBooks = false;
		if (book === null) return;
		const draft = shown.page === 'draft' ? this.draftBy(shown.tag) : null;
		const tie = shown.page === 'entry' ? shown.tie : draft === null || draft.what !== undefined ? '' : `${draft.book.id}/`;
		const its = book.holds(tie);
		if (!here && !its) {
			this.leaveBook();
			return;
		}
		if (showing.page === 'none' || !here) book.rest();
		this.overBook = true;
		if (its && shown.page === 'entry') book.row = shown.tie;
		if (its && !here && draft !== null && draft.what === undefined) this.beginInBook(book, draft.kind);
	}

	/** Whether what is shown is an entry or a kind's own page, saved or not, and no new kind. */
	private isOfKind(shown: Shown): boolean {
		if (shown.page === 'draft') return this.draftBy(shown.tag)?.what === undefined;
		return shown.page === 'entry' || shown.page === 'kind';
	}

	/** Whether it is one variable's page, saved or not. The form of one just let go of is still that. */
	private onVariable(shown: Shown): boolean {
		const { page } = this;
		if (shown.page !== 'draft') return shown.page === 'variable';
		return this.draftBy(shown.tag)?.what === 'variable' || (page instanceof VariableForm && page.tag === shown.tag);
	}

	/** Keep which button of a book's page a new entry was begun with, and open its kind's tab where there is one. */
	private beginInBook(book: OpenBook, kind: string): void {
		const facts = this.opened === null ? null : factsOfBook(this.opened.system, book.id);
		if (facts === null) return;
		book.began = beginsWith(facts, kind);
		if (facts.held.some((one) => one.kind.id === kind)) book.toTab(kind);
	}

	/** The table is of a kind again, with what was set over it. */
	private leaveBook(): void {
		this.book = null;
		this.overBook = this.overBooks = false;
	}

	moved(shown: Shown, game = ''): void {
		this.switchTo(game);
		if (shown.page === 'game' && this.page instanceof NewGameForm) {
			this.madeGame(game);
			return;
		}
		// What was new is a saved kind now, so it leads to its own table, unless it was begun from the page of the book that is open.
		if (shown.page === 'kind' && !this.overBook) this.leaveBook();
		this.showing = shown;
		this.changed();
		void this.refresh();
	}

	/** A new game was saved: it is open with no kinds, and its first is what comes next. What was typed in its name since stays in sight. */
	private madeGame(game: string): void {
		const had = this.beside.contains(this.root.ownerDocument.activeElement);
		const typed = this.drafts.get(gameTag(game)) !== null;
		this.showing = typed ? { page: 'game' } : NOTHING;
		this.onEntries = false;
		this.changed();
		void this.refresh().then(() => {
			if (had && !typed && !this.closed && this.showing === NOTHING) this.focusKey('add-kind');
		});
	}

	start(draft: Draft): void {
		this.begin(draft, 'here');
	}

	private begin(draft: Draft, from: OpenedFrom): void {
		this.fresh = draft;
		this.go({ page: 'draft', tag: draft.tag }, from);
	}

	leave(said?: string): void {
		this.fresh = null;
		// What is new was begun by **New spell** or **Add kind**, whichever page or row that was asked from.
		if (this.showing.page === 'draft') {
			if (this.page instanceof EntryForm) this.from = null;
			else if (this.page instanceof KindForm) this.from = 'add-kind';
		}
		if (said === undefined) {
			this.goBack();
			return;
		}
		this.mount(() => new MessagePage(this, this.beside, this.showing, said));
		this.changed();
		void this.refresh();
		this.page.focus();
	}

	/* --- Going back -------------------------------------------------------------- */

	/**
	 * Go back by place, and not by what was seen before: an entry and a kind's page
	 * lead to the kind's table, or to the book they were opened from, and anything
	 * else to the kinds, which a wide tab has in sight beside the table.
	 */
	goBack(): void {
		const { showing: was, page, from, book } = this;
		if (this.onVariable(was)) {
			this.toVariables(was.page === 'variable' ? was.id : null);
			return;
		}
		if (this.overBooks) {
			this.toBooks(from);
			return;
		}
		const isKind = page instanceof KindForm;
		const isEntry = page instanceof EntryForm || was.page === 'entry';
		const inBook = this.overBook ? book : null;
		this.onEntries = this.leadsToEntries;
		this.overBook = false;
		this.showing = NOTHING;
		this.changed();
		if (inBook !== null && was.page === 'entry') this.showRow(inBook, was.tie);
		this.drawHalves();
		const focus = (): void => {
			this.table.settle();
			// To its heading, whichever row of it was open last.
			if ((was.page === 'books' || was.page === 'variables') && this.focusKey(was.page)) return;
			if (inBook !== null) this.focusInBook(inBook, was, from);
			else if (was.page === 'entry' && this.showsRows && book === null) this.table.returnTo(was.tie);
			else if (from !== null && this.focusKey(from)) return;
			else if (isEntry && this.focusKey('new')) return;
			else if (isKind && was.page === 'draft' && this.focusKey('add-kind')) return;
			else if (this.narrow && !this.showsEntries) this.focusSide();
			else this.table.focusTitle();
		};
		this.from = null;
		focus();
		const { showing } = this;
		void this.refresh().then(() => {
			if (this.showing !== showing || this.closed) return;
			if (book === null && was.page === 'kind' && this.opened !== null && kindIn(this.opened.system, was.id) === null) {
				// It was deleted, so its table is another kind's.
				this.onEntries = false;
				this.changed();
				this.drawHalves();
				this.focusSide();
				return;
			}
			// What was left may be gone from under the focus.
			if (!this.root.contains(this.root.ownerDocument.activeElement)) focus();
		});
	}

	/** An entry begun as the first of its kind in the book is what is gone back to, so no search made of another kind hides it. One begun by **New spell** leaves what was set. */
	private showRow(book: OpenBook, tie: string): void {
		if (book.began === null || book.began === NEW) return;
		const entry = this.opened?.system.byTie.get(tieKey(tie));
		if (entry === undefined || !book.holds(tie) || answersSearch(folded(entry.name), searchWords(book.settings.search))) return;
		book.settings.clear();
		this.drawTable();
	}

	/** The row a book's entry was opened from, or what else led away from its page. */
	private focusInBook(book: OpenBook, was: Shown, from: string | null): void {
		const { table } = this;
		if (was.page === 'entry' && book.holds(was.tie)) table.returnTo(was.tie);
		else if (book.began !== null) {
			if (!table.focusKey(book.began) && !table.focusKey(BOOK_MORE)) table.focusTitle();
		} else if (book.row !== null) table.returnTo(book.row);
		else if (from === null || !this.focusKey(from)) table.focusTitle();
	}

	/** Whether the way back from what is shown leads to the entries, on a tab too narrow for the kinds beside them. */
	private get leadsToEntries(): boolean {
		const { showing, page, opened } = this;
		if (opened === null || !this.showsRows) return false;
		if (this.book !== null) return this.overBook;
		if (showing.page === 'kind') return kindIn(opened.system, showing.id) !== null;
		return showing.page === 'entry' || (showing.page === 'draft' && !(page instanceof KindForm) && !(page instanceof NewGameForm) && !this.onVariable(showing));
	}

	/** What a narrow tab's way back to its first screen is called. */
	private get backToFirst(): string {
		const { opened } = this;
		return opened !== null && opened.system.kinds.length === 0 ? `Back to ${opened.system.name}` : 'Back to kinds';
	}

	backWords(): BackWords {
		const { opened, book, backToFirst } = this;
		if (opened === null) return { wide: 'Back', narrow: 'Back' };
		if (this.onVariable(this.showing)) return { wide: BACK_TO_VARIABLES, narrow: BACK_TO_VARIABLES };
		if (this.overBooks) return { wide: BACK_TO_BOOKS, narrow: BACK_TO_BOOKS };
		if (this.showing.page === 'books' || this.showing.page === 'variables') return { wide: backToFirst, narrow: backToFirst };
		const kind = kindShown(opened.system, this.settings);
		if (book === null && kind === null) return { wide: backToFirst, narrow: backToFirst };
		const table = `Back to ${book?.name ?? pluralInSentence(kind?.name ?? '')}`;
		return { wide: table, narrow: this.leadsToEntries ? table : backToFirst };
	}

	/** Go back from a narrow tab's entries: to the page of all books where that led to them, or to the row of the kind or the book that is open. */
	private toKinds(): void {
		if (this.book?.fromBooks === true) {
			this.toBooks(bookRowKey(this.book.id));
			return;
		}
		this.leaveTable();
		this.onEntries = false;
		this.changed();
		this.drawHalves();
		this.focusSide();
	}

	/** Focus the row of what is open, among the kinds and the books. */
	private focusSide(): void {
		if (this.book === null || !this.kinds.focusKey(bookRowKey(this.book.id))) this.kinds.focus(this.kindOpen);
	}

	/* --- Books ------------------------------------------------------------------- */

	/** Show every book. On a wide tab whoever pressed the heading stays on it. */
	private seeBooks(from: OpenedFrom): void {
		const stays = from === 'side' && !this.narrow;
		this.leaveTable();
		this.showBooks();
		void this.refresh().then(() => {
			if (this.showing !== BOOKS || this.closed) return;
			this.scroller.scrollTop = 0;
			if (!stays) this.page.focus();
		});
	}

	/** Go back to the page of all books, to a control of it by its key. */
	private toBooks(key: string | null): void {
		this.showBooks();
		void this.refresh().then(() => {
			if (this.showing !== BOOKS || this.closed || (key !== null && focusKey(this.beside, key))) return;
			// What is on the left of it began that on a wide tab.
			if (key === null || this.narrow || !(this.kinds.focusKey(key) || this.bar.focusKey(key))) this.page.focus();
		});
	}

	private showBooks(): void {
		this.leaveBook();
		this.fresh = null;
		this.showing = BOOKS;
		this.changed();
	}

	/* --- Variables ------------------------------------------------------------------- */

	/** Show the game's variables. On a wide tab whoever pressed the row stays on it. */
	private seeVariables(): void {
		const stays = !this.narrow;
		const again = this.page instanceof VariablesPage;
		this.leaveTable();
		this.showVariables((page) => {
			if (!again) this.scroller.scrollTop = this.variables.at;
			if (!stays) page.focus();
		});
	}

	/** Go back to the page of the variables: to one of them by its spelling, or to what began a new one. */
	private toVariables(id: string | null): void {
		this.showVariables((page) => {
			this.scroller.scrollTop = this.variables.at;
			page.returnTo(id);
		});
	}

	private showVariables(then: (page: VariablesPage) => void): void {
		this.leaveBook();
		this.fresh = null;
		this.showing = VARIABLES;
		this.changed();
		void this.refresh().then(() => {
			if (this.showing === VARIABLES && !this.closed && this.page instanceof VariablesPage) then(this.page);
		});
	}

	/** Open a book's page. The one that is open stays as it is. */
	private openBook(id: string, fromBooks = false): void {
		this.leaveTable();
		if (this.book === null || tieKey(this.book.id) !== tieKey(id)) this.takeBook(id);
		if (this.book !== null) this.book.fromBooks = fromBooks;
		this.showing = NOTHING;
		this.overBook = this.overBooks = false;
		this.fresh = null;
		this.onEntries = true;
		this.changed();
		void this.refresh().then(() => {
			if (this.closed || this.showing !== NOTHING) return;
			this.table.settle();
			// Beside its row on a wide tab, as a kind's.
			if (this.narrow || fromBooks) this.table.focusTitle();
		});
	}

	/** Open the page of a book that was just made, on what comes next: its first entry, or the first kind of a game with none. */
	private openNewBook(id: string): void {
		this.openBook(id, true);
		void this.refresh().then(() => {
			if (!this.closed && this.showing === NOTHING && !this.table.focusKey(NEW_ENTRY)) this.table.focusKey('add-kind');
		});
	}

	/** Put a book in the table's place with nothing set, on its first tab or on the one that is asked for. */
	private takeBook(id: string, kind: string | null = null): void {
		this.book = new OpenBook(id, this.settings.sorts, kind);
		this.overBook = this.overBooks = false;
	}

	/** Show another tab of the open book. The search stays. */
	private toTab(kind: string): void {
		this.book?.toTab(kind);
		this.changed();
		this.drawTable();
		this.table.focusKey(tabKey(kind));
	}

	/** Show the entries of a kind. */
	private openKind(id: string): void {
		this.leaveTable();
		this.leaveBook();
		this.toKind(this.opened, id);
		this.showing = NOTHING;
		this.fresh = null;
		this.onEntries = true;
		this.changed();
		void this.refresh().then(() => {
			if (this.closed || this.showing !== NOTHING) return;
			this.table.settle();
			// Beside its row on a wide tab, so the kinds can be walked with the keys.
			if (this.narrow) this.table.focusTitle();
		});
	}

	/** Keep where the table stands, where it is in sight, and which control was pressed, before a page takes its place. */
	private leaveTable(): void {
		if (this.showing.page === 'none' && (!this.narrow || this.showsEntries)) this.table.rest();
		this.from =
			focusedKey(this.side) ??
			focusedKey(this.entries) ??
			(this.showing.page === 'books' ? focusedKey(this.beside) : null) ??
			(this.showing.page === 'none' || this.showing.page === 'books' ? null : this.from);
	}

	/** Focus a control beside the page by its key, where it is in sight. */
	private focusKey(key: string): boolean {
		const { narrow, showsEntries } = this;
		return ((!narrow || showsEntries) && this.table.focusKey(key)) || ((!narrow || !showsEntries) && this.kinds.focusKey(key)) || this.bar.focusKey(key);
	}

	startImport(start: ImportStart = {}): void {
		this.beginImport(start, 'here');
	}

	private beginImport(start: ImportStart, from: OpenedFrom): void {
		if (this.importing?.startsFrom(start) !== true) this.hold(new ImportSession(this, start, this.opened?.system.id ?? null));
		this.go({ page: 'import' }, from);
	}

	dropImport(): void {
		this.hold(null);
		this.leave();
	}

	private hold(session: ImportSession | null): void {
		this.importing = session;
		this.host.holds(session !== null);
	}

	importedInto(game: string): void {
		if (this.game !== null && tieKey(this.game) === tieKey(game)) return;
		const { showing, overBooks, from } = this;
		this.switchTo(game);
		// Still by the way it came, which every game has: one begun on the page of all books goes back to this game's.
		this.overBooks = overBooks;
		this.from = from;
		this.moved(showing);
	}

	showEntries(game: string, kind: string, book: string): void {
		this.switchTo(game);
		this.takeBook(book, kind);
		this.onEntries = true;
		this.showing = NOTHING;
		this.changed();
		void this.refresh().then(() => this.table.focusFirst());
	}

	/** Show the game from its first kind, with nothing set before keeping an entry out. */
	private toFirst(): void {
		const { settings } = this;
		this.leaveBook();
		settings.toKind(null);
		settings.clear();
		this.onEntries = false;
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
			const game = this.game ?? this.startsOn(games);
			if (game !== null) opened = await this.compendiums.openAt(game);
			if (stale()) return;
			this.game = game;
		} catch (error) {
			if (stale()) return;
			this.games = null;
			this.opened = null;
			this.table.drawNone({ gone: `The compendium could not be read: ${messageOf(error)}`, wrong: [], alone: null });
			this.drawHalves();
			return;
		}
		this.games = games;
		this.opened = opened;
		this.keepUsed();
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
			if (this.showing.page === 'none') this.mount(() => NO_PAGE);
			else this.mount(() => new MessagePage(this, this.beside, this.showing, this.game === null ? 'No game is open.' : missingSystem(this.game, this.compendiums.folder)));
		}
		if (opened !== null) this.followKind(opened);
		this.drawSide();
		this.drawTable();
		this.drawHalves();
		const back = this.beside.querySelector<HTMLElement>('.sheetsmith-compendium-editor-back');
		if (back !== null) sayBack(back, this.backWords());
	}

	/** The game a tab with none of its own starts on: the one used last, or the first where that is gone or none was. */
	private startsOn({ systems }: SystemList): string | null {
		const last = this.drafts.lastGame();
		return (systems.find(({ id }) => last !== null && tieKey(id) === tieKey(last)) ?? systems[0])?.id ?? null;
	}

	/** What the tab shows changed by what was done in it, so the workspace is to keep it, and the game is the one used last. */
	private changed(): void {
		this.host.changed();
		this.using = true;
		this.keepUsed();
	}

	/**
	 * Keep the game as the one used last, once it was read: not one that is gone or
	 * not saved yet, nor that of a tab that is only restored or read again.
	 */
	private keepUsed(): void {
		const { using, opened, game } = this;
		if (!using || opened === null || game === null || tieKey(opened.system.id) !== tieKey(game)) return;
		this.using = false;
		this.drafts.used(opened.system.id);
	}

	/** Have the table be of a kind. The first may be open with none chosen, and then nothing set over it goes. */
	private toKind(opened: OpenSystem | null, id: string | null | undefined): void {
		const { settings } = this;
		if (id === null || id === undefined) return;
		if (opened !== null && tieKey(kindShown(opened.system, settings)?.id ?? '') === tieKey(id)) settings.kind = id;
		else settings.toKind(id);
	}

	/** The table behind a page is of the kind that page is of, since that is where the way back leads. */
	private followKind(opened: OpenSystem): void {
		const { system } = opened;
		const { showing, page, book } = this;
		if (book !== null) {
			// To the tab of one of its entries. What is not saved has no row in any.
			const its = this.overBook && showing.page === 'entry' && book.holds(showing.tie) ? system.byTie.get(tieKey(showing.tie)) : undefined;
			if (its !== undefined) book.settings.toKind(its.kind);
			return;
		}
		if (showing.page === 'kind') this.toKind(opened, kindIn(system, showing.id)?.id);
		else if (page instanceof EntryForm) this.toKind(opened, page.held.kind);
		else if (showing.page === 'entry') this.toKind(opened, system.byTie.get(tieKey(showing.tie))?.kind);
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
		if (showing.page !== 'draft') return false;
		const kept = this.drafts.get<Draft>(showing.tag);
		if (kept !== null) {
			// Emptied again, the store lets go of it, and its form is still the one shown.
			this.fresh = { ...kept, typed: {} };
			return false;
		}
		const became = this.drafts.becameOf<Draft>(showing.tag);
		if (became === null) return false;
		this.switchTo(became.system);
		// A new game that was saved elsewhere is open with nothing in it yet.
		this.showing = became.what === 'game' ? NOTHING : shownOf(became);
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

	/** Show what a selected file is: a game, a book, or the file itself where it is not used, over its game where it is in one's folder. */
	private goTo(place: FilePlace, file: Shown): void {
		if (place.is === 'unused') {
			this.switchTo(place.game ?? '');
			this.showing = file;
			return;
		}
		this.switchTo(place.game);
		if (place.is === 'game') this.toFirst();
		else {
			this.takeBook(place.book);
			this.onEntries = true;
			this.showing = NOTHING;
		}
		this.changed();
	}

	/** The page of a file that is not used, which may be in no game. */
	private fileShown(place: FilePlace | null): (() => void) | null {
		const { showing, page } = this;
		if (showing.page !== 'file' || place?.is !== 'unused') return null;
		const { shown, said } = place;
		return () => {
			if (!(page instanceof FilePage) || !page.says(showing.path, shown, said)) this.mount(() => new FilePage(this, this.beside, showing, shown, said));
		};
	}

	/** Something new by its draft's tag, whether or not anything is typed in it yet. */
	private draftBy(tag: string): Draft | null {
		return this.drafts.get<Draft>(tag) ?? (this.fresh?.tag === tag ? this.fresh : null);
	}

	/** What to draw for `shown`, as the files are. */
	private async route(opened: OpenSystem, shown: Shown, stale: () => boolean): Promise<() => void> {
		const { page } = this;
		if (shown.page === 'game') {
			const problem = this.own.hasGame(opened.system.id) ? await this.writer.problemIn(opened, opened.system.file) : null;
			return () =>
				page instanceof GamePage && tieKey(page.game) === tieKey(opened.system.id)
					? page.refresh(opened, problem)
					: this.mount(() => new GamePage(this, this.beside, opened, problem));
		}
		if (shown.page === 'books') {
			return () =>
				page instanceof BooksPage
					? page.refresh(opened)
					: this.mount(() => new BooksPage(this, this.beside, opened, { open: (id) => this.openBook(id, true), made: (id) => this.openNewBook(id) }));
		}
		if (shown.page === 'variables') {
			return () =>
				page instanceof VariablesPage && tieKey(page.game) === tieKey(opened.system.id)
					? page.refresh(opened)
					: this.mount(() => new VariablesPage(this, this.beside, this.scroller, opened, this.variables));
		}
		if (shown.page === 'kind') return this.routeKind(opened, shown.id, shown);
		if (shown.page === 'variable') return this.routeVariable(opened, shown.id, shown);
		if (shown.page === 'draft') {
			const draft = this.draftBy(shown.tag);
			if (draft?.what === 'kind') return this.kindForm(opened, draft);
			if (draft?.what === 'variable') return this.variableForm(opened, draft);
			return this.form(draft?.what === undefined ? draft : null, { opened, place: null, problem: null }, shown);
		}
		if (shown.page === 'none' || shown.page === 'import' || shown.page === 'file') return () => this.mount(() => NO_PAGE);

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
			return () => this.mount(() => new MessagePage(this, this.beside, shown, said));
		}
		if (own && (place !== null || out !== null) && problem === null) return this.form(held, standing, shown);
		if (place === null && out === null && problem === null) {
			const { name } = held.base;
			const said = `${typeof name === 'string' ? nameOnOneLine(name) : shown.tie} is no longer in ${held.file === null ? held.book.name : (fileNow(system, held.file) ?? held.file)}.`;
			return () => {
				// Said by the focus on it where whoever was here is taken to it.
				if (!this.mount(() => new MessagePage(this, this.beside, shown, said))) this.say(said);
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
				if (!this.mount(() => new MessagePage(this, this.beside, shown, said)) && last !== null) this.say(said);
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

	/** The same for a variable: the one of its spelling that is used, unless text waits for another. */
	private async routeVariable(opened: OpenSystem, id: string, shown: Shown): Promise<() => void> {
		const { page } = this;
		const { system } = opened;
		const tag = variableTag(system.id, id);
		const waiting = this.drafts.get<VariableDraft>(tag);
		const used = system.variables.find((one) => one.id === id);
		if (waiting !== null) return this.variableForm(opened, waiting);
		if (used !== undefined) return this.variableForm(opened, variableDraftOf(system, used));
		const last = page instanceof VariableForm && page.tag === tag ? page.held : null;
		// In a file that cannot be read now, or being written, so not gone.
		if (last !== null && (this.drafts.isWriting(tag) || system.unread.some(({ file }) => file === last.file))) return this.variableForm(opened, last);
		// Told already, by the page that saw it go.
		if (page instanceof MessagePage && page.shown === shown) return () => undefined;
		const said = last === null ? `${id} is not a variable of ${system.name} any more.` : `${nameHeld(last)} is no longer in ${wasIn(opened, last)}.`;
		return () => {
			// Said by the focus on it where whoever was here is taken to it.
			if (!this.mount(() => new MessagePage(this, this.beside, shown, said)) && last !== null) this.say(said);
		};
	}

	/** A form on a variable's draft, knowing whether the file it goes into can be written. One with nothing typed follows the one that is used now. */
	private async variableForm(opened: OpenSystem, draft: VariableDraft): Promise<() => void> {
		const { page } = this;
		const open = page instanceof VariableForm && page.tag === draft.tag && (draft.id === null || inOnePlace(page.held, draft)) ? page : null;
		const at = open?.held ?? draft;
		const standing: VariableStanding = { opened, problem: at.newBook === true ? null : await this.writer.problemIn(opened, fileOfVariable(this, opened, at), 'variables') };
		return () => (open !== null && this.page === open ? open.refresh(standing) : this.mount(() => new VariableForm(this, this.beside, draft, standing)));
	}

	/** A form on a draft: the one that is open, or a new one. */
	private form(draft: EntryDraft | null, standing: EntryStanding, shown: Shown): () => void {
		if (draft === null) return () => this.mount(() => new MessagePage(this, this.beside, shown, 'This was saved or discarded.'));
		const { page } = this;
		if (page instanceof EntryForm && page.tag === draft.tag) return () => page.refresh(standing);
		return () => this.mount(() => new EntryForm(this, this.beside, draft, standing));
	}

	/**
	 * Put another page beside the kinds. Whoever was on the one before is on this
	 * one's title, or on the control they were on where it is the same entry read
	 * again: answers whether anyone was.
	 */
	private mount(draw: () => Page): boolean {
		const had = this.beside.contains(this.root.ownerDocument.activeElement);
		const on = focusedKey(this.beside);
		const { page } = this;
		page.destroy();
		// What it came to was read, and its Undo goes with it.
		if (page instanceof ImportPage && page.session === this.importing && page.session.finished !== null) this.hold(null);
		this.covered.watch(this.scroller, null);
		this.beside.empty();
		this.page = draw();
		const taken = had && this.page.shown.page !== 'none';
		const again = page instanceof EntryPage && this.page instanceof EntryPage && keyOf(page.shown) === keyOf(this.page.shown);
		if (page instanceof EntryPage && this.page instanceof EntryPage && again) this.page.follow(page);
		if (taken && !(again && on !== null && focusKey(this.beside, on))) this.page.focus();
		return taken;
	}

	/** Go to a game, or stay where it is the one that is open or none is named. */
	private switchTo(game: string): void {
		if (game !== '' && (this.game === null || tieKey(this.game) !== tieKey(game))) this.toGame(game);
	}

	private toGame(game: string): void {
		this.game = game;
		this.showing = NOTHING;
		this.fresh = null;
		this.from = null;
		this.onEntries = false;
		this.leaveBook();
		this.settings.clear();
		this.settings.toKind(null);
		this.variables = new VariableSettings(this.variables.several);
	}

	/** The kind the right side is of, by its id: its entries, one of them, or its own page. None where a book is open. */
	private get kindOpen(): string | null {
		const { opened, showing, page, settings, book } = this;
		if (opened === null || book !== null || ['game', 'books', 'variables', 'variable', 'import', 'file'].includes(showing.page)) return null;
		if (showing.page === 'draft' && !(page instanceof EntryForm)) return null;
		return kindShown(opened.system, settings)?.id ?? null;
	}

	/** Each new game that is not saved, the one just begun too, whose form is the only place it is. */
	private get newGames(): readonly Draft[] {
		const kept = this.drafts.every('');
		const { fresh, showing } = this;
		const begun = fresh?.what === 'game' && showing.page === 'draft' && showing.tag === fresh.tag && !kept.some(({ tag }) => tag === fresh.tag);
		return begun ? [...kept, fresh] : kept;
	}

	/** The form of a new game, which has nothing under it on the left. */
	private get onNewGame(): string | null {
		const { showing, newGames } = this;
		return showing.page === 'draft' ? (newGames.find(({ tag }) => tag === showing.tag)?.tag ?? null) : null;
	}

	private drawBar(): void {
		const { games, game, opened, newGames, onNewGame } = this;
		this.bar.draw({
			games: games?.systems ?? [],
			game,
			name: opened?.system.name ?? null,
			fresh: newGames,
			shown: onNewGame,
			deleted: opened !== null && this.drafts.everyDeleted(opened.system.id).length > 0,
		});
	}

	/** Why there is no game, where that is so. */
	private get gone(): string | null {
		const { game, opened, compendiums: { folder } } = this;
		return opened !== null ? null : game === null ? NO_GAMES : missingSystem(game, folder);
	}

	/** What is wrong with the files besides the game's own problems. */
	private get wrong(): readonly string[] {
		const { games, opened } = this;
		return opened === null ? (games?.problems ?? []).map(problemText) : (games?.sameGames ?? []).filter(({ used }) => used === opened.folder).map(({ problem }) => problemText(problem));
	}

	private get unsaved(): readonly Draft[] {
		return this.game === null ? [] : this.drafts.every(this.game);
	}

	private drawSide(): void {
		this.drawBar();
		if (!this.saysGame) this.kinds.draw({ opened: null, gone: null, wrong: [], drafts: [] });
		else this.kinds.draw({ opened: this.opened, gone: this.gone, wrong: this.wrong, drafts: this.unsaved });
	}

	private drawTable(): void {
		const { opened, wrong, gone } = this;
		if (gone === null && opened !== null) this.table.draw(opened, wrong);
		else this.table.drawNone({ gone: gone ?? '', wrong, alone: this.hasSide ? null : [...this.unsaved, ...this.drafts.every('')] });
	}

	/** Whether there is a game to choose, without which there is no left side. */
	private get hasSide(): boolean {
		return this.games !== null && this.games.systems.length > 0;
	}

	/** Whether the left side says anything under the games: not beside the form of a new one, nor where it is not shown. */
	private get saysGame(): boolean {
		return this.hasSide && this.onNewGame === null;
	}

	/** Whether the entries are what a tab with no page shows, where only one of the two fits. */
	private get showsEntries(): boolean {
		return !this.hasSide || (this.onEntries && this.showsRows);
	}

	/** Whether there is a table of entries to go back to. */
	private get showsRows(): boolean {
		return this.opened !== null && (this.book !== null || this.opened.system.kinds.length > 0);
	}

	/** Which of the three a narrow tab shows. */
	private drawHalves(): void {
		const { root } = this;
		root.toggleClass('sheetsmith-compendium-editor-on-page', this.showing.page !== 'none');
		root.toggleClass('sheetsmith-compendium-editor-on-entries', this.showsEntries);
		root.toggleClass('sheetsmith-compendium-editor-no-side', !this.hasSide);
	}

	/** Whether the tab is drawn at all, and not behind another one. */
	private get inSight(): boolean {
		return this.root.getClientRects().length > 0;
	}

	/**
	 * The stylesheet's own answer, since how wide the tab is, is its to measure. Behind
	 * another tab it has no width to answer for, which would read as narrow, so what it was
	 * stands until it is in sight again.
	 */
	private get narrow(): boolean {
		if (this.inSight) this.wasNarrow = this.root.win.getComputedStyle(this.root).getPropertyValue('--sheetsmith-compendium-wide').trim() === '';
		return this.wasNarrow;
	}

	/** Something was typed, saved, dropped or deleted, here or in another tab. */
	private onDraft(): void {
		if (this.page instanceof GamePage) this.page.paintLists();
		if (this.page instanceof VariablesPage) this.page.repaint();
		this.drawBar();
		if (this.saysGame) this.kinds.repaint(this.unsaved);
		if (this.opened === null && !this.hasSide) this.drawTable();
		else this.table.repaint();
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

	/** A new entry of a kind, on its own page. One begun over a book that may be changed is to go into that one, whichever was saved to last. */
	write(kind: string, name: string): void {
		const { opened } = this;
		if (opened === null) return;
		const over = this.overBook || this.showing.page === 'none' ? this.book : null;
		const its = over === null || !this.own.has(opened.system.id, over.id) ? undefined : opened.system.books.find(({ id }) => over.holds(`${id}/`));
		if (over === null) {
			this.leaveBook();
			this.toKind(opened, kind);
		}
		const draft: EntryDraft = {
			tag: newTag(),
			system: opened.system.id,
			kind,
			...(its === undefined ? this.bookToWrite(opened) : { book: bookName(its) }),
			file: null,
			id: null,
			base: {},
			typed: name === '' ? {} : { name },
		};
		this.drafts.keep(draft, this);
		this.start(draft);
		if (over !== null) this.beginInBook(over, kind);
	}

	/** The user's own copy of somebody else's entry, naming what it replaces. */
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
		this.beginKind('here');
	}

	private beginKind(from: OpenedFrom): void {
		const { opened } = this;
		if (opened !== null) this.begin(kindDraftOf(this, opened, newTag(), null), from);
	}

	/** The form on a new game. */
	private newGame(): void {
		this.begin({ what: 'game', tag: newTag(), system: '', book: null, file: null, id: null, base: {}, typed: {} }, 'side');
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
		this.showAgain(asked.what === undefined ? { page: 'entry', tie: `${asked.book.id}/${asked.id}` } : { page: asked.what, id: asked.id });
	}
}

const BACK_TO_BOOKS = 'Back to books';
const BACK_TO_VARIABLES = 'Back to variables';

/** What a variable's file calls it. */
const nameHeld = ({ base }: VariableDraft): string => heldVariable(base).name;

/** Whether two drafts are of one file's variable. A file that only has another name is found by its book. */
const inOnePlace = (one: VariableDraft, other: VariableDraft): boolean =>
	tieKey(one.book?.id ?? '/') === tieKey(other.book?.id ?? '/') && (one.file === other.file || sameJson(one.base, other.base));

/** What a kind or a variable was in, as that is called now. */
function wasIn({ system }: OpenSystem, { file, book }: Pick<KindDraft, 'file' | 'book'>): string {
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
