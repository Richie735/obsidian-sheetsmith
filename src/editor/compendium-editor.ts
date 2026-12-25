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
import { DeletedEntry, EntryDraft, entryTag, isSaved, newTag, versionTag } from '../compendium-drafts';
import type { OpenSystem, SystemList } from '../compendiums';
import { messageOf } from '../error-message';
import { EntryPlace, leftOut, leftOutIn, missingSystem, nameOnOneLine, problemText, SYSTEM_FILE, tieKey } from '../parse/compendium';
import { BookName, JsonObject } from '../parse/compendium-edit';
import { isUntouched, settled } from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { drawSelectFace } from '../ui/select-face';
import { offerUndo } from '../ui/undo-notice';
import { EntryForm } from './compendium-entry-form';
import { EntryList, ListSettings } from './compendium-entry-list';
import { EntryPage, ReadEntry, versionOf } from './compendium-entry-page';
import type { EntryStanding } from './compendium-entry-session';
import { GamePage } from './compendium-game-form';
import { CoveredTop, createCoveredTop } from './covered-top';
import { EditorServices, Page, PageHost, Shown } from './compendium-page';

/** What the tab remembers. */
export interface EditorState {
	game: string | null;
	shown: Shown;
}

/** What somebody outside asks the editor to open. */
export interface EditorTarget {
	game: string;
	/** An entry, by its tie. */
	entry?: string;
	/** A new entry of a kind, with a name to begin with. */
	write?: { kind: string; name: string };
}

export interface EditorHost extends EditorServices {
	/** The state changed, and is to be kept with the workspace. */
	changed: () => void;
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
	private fresh: EntryDraft | null = null;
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
		return { game: this.game, shown: this.showing };
	}

	destroy(): void {
		this.closed = true;
		for (const stop of this.stops) stop();
		this.covered.stop();
		this.page.destroy();
		this.drafts.flush();
	}

	/** Show what the tab showed when Obsidian last had it. */
	async restore({ game, shown }: EditorState): Promise<void> {
		this.game = game;
		this.showing = shown;
		await this.refresh();
	}

	/** Show what was asked for from outside the tab. What was being typed is kept. */
	async open({ game, entry, write }: EditorTarget): Promise<void> {
		if (this.game === null || tieKey(this.game) !== tieKey(game)) this.toGame(game);
		if (entry !== undefined) this.showing = { page: 'entry', tie: entry };
		await this.refresh();
		if (write !== undefined) this.write(write.kind, write.name);
		else if (entry !== undefined) {
			this.settings.kind = this.opened?.system.byTie.get(tieKey(entry))?.kind ?? this.settings.kind;
			this.drawList();
			this.page.focus();
		}
	}

	async save(): Promise<void> {
		if (this.page instanceof EntryForm) await this.page.save();
	}

	get canSave(): boolean {
		return this.page instanceof EntryForm;
	}

	/* --- What a page asks ---------------------------------------------------- */

	show(shown: Shown): void {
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

	moved(shown: Shown): void {
		this.showing = shown;
		this.host.changed();
		void this.refresh();
	}

	start(draft: EntryDraft): void {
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

	putBack(entry: DeletedEntry, undoing = false): void {
		void this.bringBack(entry, undoing);
	}

	sticks(row: HTMLElement): void {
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
		try {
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
		this.follow();
		const page = opened === null ? null : await this.route(opened, this.showing, stale);
		if (stale()) return;
		page?.();
		if (opened === null) {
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
		for (const draft of this.drafts.of(system.id)) {
			if (!this.drafts.isWriting(draft.tag) && isSaved(draft, system)) this.drafts.drop(draft.tag, this);
		}
	}

	/** A new entry that was saved meanwhile is shown under its own name. */
	private follow(): void {
		const { showing } = this;
		if (showing.page !== 'draft' || this.drafts.get(showing.tag) !== null) return;
		const became = this.drafts.becameOf(showing.tag);
		if (became !== null) this.showing = { page: 'entry', tie: `${became.book.id}/${became.id}` };
	}

	/** What to draw beside the list for `shown`, as the files are. */
	private async route(opened: OpenSystem, shown: Shown, stale: () => boolean): Promise<() => void> {
		const { page } = this;
		if (shown.page === 'game') {
			return () => (page instanceof GamePage ? page.refresh(opened) : this.mount(() => new GamePage(this, this.beside, opened)));
		}
		if (shown.page === 'draft') {
			const draft = this.drafts.get(shown.tag) ?? (this.fresh?.tag === shown.tag ? this.fresh : null);
			return this.form(draft, { opened, place: null, problem: null }, shown);
		}
		if (shown.page === 'none') return () => this.mount(() => new MessagePage(this.beside, shown, IDLE));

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
			const said = `${typeof name === 'string' ? nameOnOneLine(name) : shown.tie} is no longer in ${held.file ?? held.book.name}.`;
			return () => {
				// Said by the focus on it where whoever was here is taken to it.
				if (!this.mount(() => new MessagePage(this.beside, shown, said))) this.say(said);
			};
		}
		const entry: ReadEntry = { tie: shown.tie, book: held.book, kind: held.kind, raw: held.base };
		return () => this.mount(() => new EntryPage(this, this.beside, opened, entry, problem, () => this.makeVersion(entry)));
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
		this.page.destroy();
		this.covered.watch(this.scroller, null);
		this.page = draw();
		const taken = had && this.page.shown.page !== 'none';
		if (taken) this.page.focus();
		return taken;
	}

	private drawGames(): void {
		const { gameRow, games, game } = this;
		gameRow.empty();
		if (games === null || games.systems.length === 0) return;
		const id = this.menuId;
		gameRow.createEl('label', { text: 'Game', attr: { for: id } });
		const select = gameRow.createEl('select', { cls: 'dropdown', attr: { id } });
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
			this.list.draw(opened, null);
			return;
		}
		const { folder } = this.compendiums;
		this.list.draw(
			null,
			game === null
				? `No game is in "${folder}" yet. A game is a folder there with a ${SYSTEM_FILE} file in it. The Sheetsmith guide has one to copy.`
				: missingSystem(game, folder),
			(games?.problems ?? []).map(problemText),
			game === null ? [] : this.drafts.of(game),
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
		if (this.page instanceof GamePage && this.opened !== null) this.page.refresh(this.opened);
		this.list.repaint();
	}

	/* --- Starting something new -------------------------------------------------- */

	/** The user's book a new entry starts in, or a new one where they have none. */
	private bookToWrite(opened: OpenSystem): Pick<EntryDraft, 'book' | 'newBook'> {
		const { system } = opened;
		const mine = system.books.filter(({ id }) => this.own.has(system.id, id));
		const last = this.drafts.lastBook(system.id);
		const book = mine.find(({ id }) => last !== null && tieKey(id) === tieKey(last)) ?? mine.at(-1);
		return book === undefined
			? { newBook: true, book: this.writer.newBook(opened, 'Homebrew') }
			: { book: named(book) };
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
	private makeVersion({ tie, kind, raw }: ReadEntry): void {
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
			typed: {},
		});
	}

	private async bringBack(asked: DeletedEntry, undoing: boolean): Promise<void> {
		// A notice may hold it as it was before another way back was pressed.
		const entry = this.drafts.deletedIn(asked.system).find(({ tag }) => tag === asked.tag) ?? asked;
		if (this.typedSince(entry)) {
			this.refuseBack(entry, undoing);
			return;
		}
		// Back already, unless it was deleted once more since.
		const there = entry.back === true ? await this.placeOf(entry) : null;
		const outcome = there === null ? await this.writer.putBack(entry, entry.cut) : { state: 'back' as const, file: there.file };
		if (outcome.state !== 'back') {
			const said = `Not put back. ${outcome.said}`;
			new Notice(said);
			this.say(said);
			return;
		}
		// Text put back for it while it was gone may be what the entry says, now that it is there.
		const waiting = this.drafts.get(entryTag(entry.system, entry.book.id, entry.id));
		const opened = waiting === null ? null : await this.compendiums.openAt(entry.system).catch(() => null);
		if (waiting !== null && opened !== null && isSaved(waiting, opened.system)) this.drafts.drop(waiting.tag, this);
		// Typed or brought back while it went: the entry is there, and the text kept with it waits its turn.
		const left: DeletedEntry = { ...entry, file: outcome.file, back: true };
		if (this.typedSince(left)) {
			this.drafts.isBack(left);
			this.refuseBack(left, undoing);
			return;
		}
		// Its unsaved text first, so a copy too many is the worst an ending here leaves.
		const { draft } = entry;
		if (draft !== undefined && this.drafts.get(draft.tag) === null) {
			this.drafts.keep(draft);
			this.drafts.flush();
		}
		this.drafts.dropDeleted(entry.tag);
		const said = `Put back ${entry.name} in ${outcome.file}.`;
		if (this.closed) {
			new Notice(said);
			return;
		}
		this.say(said);
		if (this.game !== null && tieKey(this.game) === tieKey(entry.system) && this.showing.page !== 'game') {
			this.show({ page: 'entry', tie: `${entry.book.id}/${entry.id}` });
		}
	}

	/** Where a deleted entry is in the files now, or null where it is in none. */
	private async placeOf({ system, book, id }: DeletedEntry): Promise<EntryPlace | null> {
		const opened = await this.compendiums.openAt(system).catch(() => null);
		return opened?.system.places.get(tieKey(`${book.id}/${id}`)) ?? null;
	}

	/** One entry holds one unsaved text, and neither of these is anywhere else. */
	private refuseBack(entry: DeletedEntry, undoing: boolean): void {
		const said = `${undoing ? 'Not undone' : 'Not put back'}. You have typed in ${entry.name} since. Save or discard that first.`;
		if (undoing) offerUndo(said, () => this.putBack(entry, true));
		else new Notice(said);
		this.say(said);
	}

	/** Whether other text waits for a deleted entry than what was kept with it, and says more than the entry does. */
	private typedSince({ system, book, id, cut, draft, back }: DeletedEntry): boolean {
		const waiting = this.drafts.get(entryTag(system, book.id, id));
		if (waiting === null || draft === undefined || sameJson(waiting.typed, draft.typed)) return false;
		// Once it is back its file says for itself, and anything that waits is a change.
		return back === true || !isUntouched(settled(waiting.typed, JSON.parse(cut.element) as JsonObject));
	}
}

/** A book as a draft holds one. */
function named({ id, name, updates }: BookName): BookName {
	return { id, name, ...(updates === undefined ? {} : { updates }) };
}

/** An entry as it stands in its file, nothing typed. */
function draftOf(system: string, books: readonly BookName[], tag: string, { file, book, id, raw }: EntryPlace): EntryDraft {
	return {
		tag,
		system,
		kind: String((raw as JsonObject & { kind?: string }).kind),
		book: named(books.find((one) => tieKey(one.id) === tieKey(book)) ?? { id: book, name: book }),
		file,
		id,
		base: raw,
		typed: {},
	};
}
