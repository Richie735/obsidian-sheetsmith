/*
 * A kind's entries as a table, or a book's of one kind: the search, the line that says
 * what is shown and what is not, and the rows, with the filters between them
 * (`compendium-table-filters.ts`)
 * (`docs/features/compendium-editor-layout.md`, **The table**, **A book's page**).
 *
 * **A book's is the same table under another head** (`compendium-book-head.ts`). It
 * has no **Book** column or filter, it always shows what is replaced and says by what,
 * and what is set over it is its own (`OpenBook`).
 *
 * Its columns are the fields the kind's author marked **Show as a column and filter**. **How
 * many of them fit is the stylesheet's to say**, from the table's own width: every
 * value is drawn in its column and again under the name, and one of the two is not
 * displayed, so it is read once and nothing is drawn again as the tab is resized.
 *
 * It follows the picker, whose search, page size and words for a value it shares
 * (`compendium-list.ts`, `compendium-values.ts`), and never draws more rows than the
 * pages asked for.
 */

import { setIcon } from 'obsidian';
import type { Draft } from '../compendium-drafts';
import { NAMED } from '../compendium-filters';
import { answersSearch, folded, PAGE, searchWords } from '../compendium-list';
import type { OpenSystem } from '../compendiums';
import { FilterField, filterValuesOf, FilterValues, sortReading } from '../compendium-values';
import { TEXT } from '../en';
import { onRowArrows } from '../interaction/row-keys';
import { byNameThenBook, CompendiumEntry, CompendiumSystem, entryTitle, isReplaced, placesOf, replacementsOf, tieKey } from '../parse/compendium';
import { EntryReading, orderEntries, SortDirection } from '../parse/entry-order';
import { valueText } from '../parse/entry-template';
import { series } from '../parse/spelled';
import type { CompendiumKind, EntryValue, KindFieldType } from '../types';
import { revealWhenTruncated } from '../ui/truncation';
import { countOf, grouped, nounInSentence, pluralInSentence, pluralOf } from '../ui/noun-in-sentence';
import { allReplacedSaid, BookFacts, bookOf, factsOfBook, nameApart } from './compendium-book-facts';
import { BookHeadHost, drawBookHead, drawNewEntry, drawTabs, newSaid } from './compendium-book-head';
import { writeTheFirst } from './compendium-kind-next';
import { drawGone, noKindsSaid } from './compendium-kinds';
import { NEW, OpenBook, tabKey } from './compendium-open-book';
import { BackWords, drawButton, drawTitle, focusedKey, focusKey, keyOf, PageHost, Shown, yesOrNo } from './compendium-page';
import { drawBack } from './compendium-page-head';
import { TableFilters } from './compendium-table-filters';
import { drawLost, drawUnsaved } from './compendium-unsaved';

/** The most fields that are columns, each of which the stylesheet has a rule for. Any more are under the name at every width. */
export const COLUMNS = 5;

/** A name that has room beside the arrow of a sorted heading in the narrowest column: five characters at most, of Latin, Greek or Cyrillic, whose letters are about as wide as each other's. */
const SHORT_NAME = /^[ -\u052f]{1,5}$/;

const EDIT_FIELDS = 'Edit fields';

/** What the table is sorted by: a field by its id, or one of the two that every entry has. No id starts with a `/`. */
const NAME = '/name';
const BOOK = '/book';
interface Sort {
	by: string;
	dir: SortDirection;
}
const BY_NAME: Sort = { by: NAME, dir: 'asc' };

/** What the table is set to, kept while the tab is open. */
export class TableSettings {
	/** A kind's id, or null for the game's first. */
	kind: string | null = null;
	search = '';
	/** The books it is of, by their ids folded. None is all of them. */
	books: readonly string[] = [];
	/** What is ticked of each field, by the field's id. One with nothing ticked is not here. */
	readonly fields = new Map<string, readonly string[]>();
	replaced = false;
	pages = 1;
	/** Whether a narrow tab has the filters in sight. */
	filtering = false;
	/** Where the table stood when it was left, and when a search began, for when that is cleared. */
	at = 0;
	searchedAt: number | null = null;

	/** `sorts` is how each kind is sorted, by its game and its id, which every table of a kind shares. */
	constructor(readonly sorts = new Map<string, Sort>()) {}

	/** Go to another kind, which has other fields. The search and the books stay. */
	toKind(id: string | null): void {
		if (id !== null && this.kind !== null && tieKey(id) === tieKey(this.kind)) return;
		this.kind = id;
		this.fields.clear();
		this.pages = 1;
		this.at = 0;
		this.searchedAt = null;
	}

	/** Let go of everything that keeps an entry out of the table, but for what is replaced. */
	clear(): void {
		this.search = '';
		this.books = [];
		this.fields.clear();
		this.pages = 1;
		this.at = 0;
		this.searchedAt = null;
	}
}

/** The kind the table is of, or null where the game has none. */
export function kindShown({ kinds }: Pick<CompendiumSystem, 'kinds'>, { kind }: Pick<TableSettings, 'kind'>): CompendiumKind | null {
	return kinds.find(({ id }) => kind !== null && tieKey(id) === tieKey(kind)) ?? kinds[0] ?? null;
}

export interface TableHost extends BookHeadHost, Pick<PageHost, 'drafts' | 'say' | 'addKind'> {
	/** What the table is set to: the kinds' own, or that of the open book. */
	settings: () => TableSettings;
	/** The book whose page it is, or null where it is a kind's. */
	book: () => OpenBook | null;
	/** What is shown in the table's place. */
	shown: () => Shown;
	open: (shown: Shown) => void;
	newGame: () => void;
	/** Show every book. */
	seeBooks: () => void;
	/** Go where a narrow tab came from: the kinds, or the page of all books. */
	toKinds: () => void;
	/** What that is called. */
	backWords: () => BackWords;
	/** What stays at the top of `scroller` while it scrolls, just drawn or of another size now. Answers how much that covers. */
	sticks: (scroller: HTMLElement, row: HTMLElement | null, filters: HTMLElement | null) => number;
	/** Whether the tab is too narrow for the kinds beside the table. */
	narrow: () => boolean;
}

/** What is drawn where there is no game to show. */
export interface NoGame {
	gone: string;
	wrong: readonly string[];
	/** Everything not saved, and the ways to begin, where no left side offers them. */
	alone: readonly Draft[] | null;
}

/** One entry as the table reads it. */
interface Listed extends FilterValues {
	entry: CompendiumEntry;
	key: string;
	name: string;
	replaced: boolean;
}

/** What a column is called, by its place and by what it holds. */
interface Column {
	by: string;
	label: string;
	type: KindFieldType;
}

let drawn = 0;

export class EntryTable {
	private readonly id = `sheetsmith-compendium-table-${++drawn}`;
	/** What the filters leave. One for the tab's life, since a region is heard when it changes and not as it arrives. */
	private readonly status: HTMLElement;
	private readonly into: HTMLElement;
	private opened: OpenSystem | null = null;
	/** The kind it is of, or null where it has no rows. */
	private kind: CompendiumKind | null = null;
	/** What is wrong beside the game's folder, which like its own problems may be why something is not here. */
	private wrong: readonly string[] = [];
	private listed: readonly Listed[] = [];
	private fields: readonly FilterField[] = [];
	private search: HTMLInputElement | null = null;
	private filters: TableFilters | null = null;
	private line: HTMLElement | null = null;
	private found: HTMLElement | null = null;
	/** **New spell** over the table, where it has one. */
	private begins: HTMLElement | null = null;
	/** The game, the kind and the book it was last drawn of. */
	private of = '';
	/** The rows as they were last drawn, by key, for the one that took a row's place. */
	private rows: readonly string[] = [];
	/** The row of the entry that is open, by its key, and where it last was: the files may change it out of the rows meanwhile. */
	private left = { key: '', at: -1 };
	/** Each entry with text waiting, as the rows last said it. */
	private waiting = '';

	constructor(
		private readonly host: TableHost,
		private readonly scroller: HTMLElement,
	) {
		this.status = scroller.createDiv({ cls: 'sheetsmith-sr-only', attr: { role: 'status' } });
		this.into = scroller.createDiv();
	}

	private get settings(): TableSettings {
		return this.host.settings();
	}

	/* --- What the editor asks ---------------------------------------------------- */

	/** Draw all of it for a game, with what is wrong beside its folder. */
	draw(opened: OpenSystem, wrong: readonly string[] = []): void {
		const { into, settings, host } = this;
		this.filters?.close();
		const had = focusedKey(into);
		const caret = had === 'search' ? (this.search?.selectionStart ?? null) : null;
		const at = had === null ? -1 : this.rows.indexOf(had);
		this.empty();
		this.opened = opened;
		const { system } = opened;
		this.wrong = wrong;
		const book = host.book();
		if (book !== null) this.drawBook(opened, book);
		else {
			this.kind = kindShown(system, settings);
			if (this.kind === null) this.drawNoKinds(system);
			else this.drawKind(system, this.kind);
		}
		// Another table than was here, so it does not stand where that one did.
		const of = JSON.stringify([system.id, this.kind?.id, settings.books, book?.id]);
		if (of !== this.of) this.settle();
		this.of = of;
		this.stick();
		if (had === null) return;
		if (book?.went === true && !this.isOver(had)) this.focusTab();
		else if (book !== null && this.kind === null && !focusKey(into, had)) this.focusTitle();
		else if (!focusKey(into, had)) this.focusAt(at);
		else if (caret !== null) this.search?.setSelectionRange(caret, caret);
	}

	/** Draw why there is no game. */
	drawNone({ gone, wrong, alone }: NoGame): void {
		const { into, host } = this;
		const had = focusedKey(into);
		this.empty();
		this.status.setText('');
		this.host.sticks(this.scroller, null, null);
		drawGone(into, gone, wrong);
		if (alone !== null) {
			const buttons = into.createDiv('sheetsmith-compendium-editor-buttons');
			drawButton(buttons, TEXT.newGame, () => host.newGame(), 'mod-cta').dataset.key = 'new-game';
			drawButton(buttons, TEXT.importFile, () => host.startImport()).dataset.key = 'import';
			if (alone.length > 0) {
				into.createEl('h4', { text: 'Unsaved' });
				drawUnsaved(into, alone, null, 'Unsaved', (shown) => host.open(shown));
			}
			drawLost(into, host.drafts);
		}
		if (had !== null && !focusKey(into, had)) into.querySelector<HTMLElement>('button')?.focus();
	}

	/** Only what a draft changes: which rows say **Not saved**. */
	repaint(): void {
		if (this.opened !== null && this.found !== null && this.waiting !== this.waitingNow()) this.drawRows();
	}

	/**
	 * Keep where it stands, which an element that is not displayed loses. A list that is
	 * open closes, and what it pushed down on a narrow tab stands as it did.
	 */
	rest(): void {
		const { scroller, found } = this;
		const stood = found?.getBoundingClientRect().top ?? 0;
		this.filters?.close();
		scroller.scrollTop += (found?.getBoundingClientRect().top ?? 0) - stood;
		this.settings.at = scroller.scrollTop;
	}

	/** The tab has another size. */
	resized(): void {
		this.filters?.resized();
	}

	/** The tab closes. */
	destroy(): void {
		this.filters?.close();
	}

	/**
	 * Take focus back to an entry's row, where the table was left. Where that row is
	 * gone, to the one in its place, and with none, to the search. In a book whose tab
	 * went with it, to the tab that took its place, and where the whole book went, to
	 * what says so.
	 */
	returnTo(tie: string): void {
		const { settings } = this;
		const key = keyOf({ page: 'entry', tie });
		const at = this.left.key === key ? this.left.at : this.rows.indexOf(key);
		const index = this.shown().findIndex((one) => one.key === tieKey(tie));
		if (index >= settings.pages * PAGE) {
			settings.pages = Math.floor(index / PAGE) + 1;
			this.drawRows();
		}
		this.settle();
		if (focusKey(this.into, key)) return;
		if (this.kind === null) this.focusTitle();
		else if (this.host.book()?.went === true) this.focusTab();
		else this.focusAt(at);
	}

	/** Stand where the table was left. */
	settle(): void {
		this.scroller.scrollTop = this.settings.at;
	}

	/** Focus what has a key, where it is here. */
	focusKey(key: string): boolean {
		return focusKey(this.into, key);
	}

	/** Focus the first entry the filters leave, or the first of what there is. */
	focusFirst(): void {
		(this.into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entry') ?? this.search ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	/** Focus the heading over the entries. */
	focusTitle(): void {
		(this.into.querySelector<HTMLElement>(`.sheetsmith-compendium-editor-title, .${GONE_BOOK}`) ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	/** Focus the open tab of a book, or its name where it has none. */
	private focusTab(): void {
		if (this.kind === null || !focusKey(this.into, tabKey(this.kind.id))) this.focusTitle();
	}

	/** Whether what has a key is over the tabs of a book, where nothing goes with a tab. */
	private isOver(key: string): boolean {
		return this.into.querySelector(`.sheetsmith-compendium-editor-over [data-key="${CSS.escape(key)}"]`) !== null;
	}

	/* --- Around the rows ----------------------------------------------------------- */

	private empty(): void {
		this.filters?.close();
		this.into.empty();
		this.opened = this.kind = null;
		this.search = this.line = this.found = this.begins = null;
		this.filters = null;
		this.listed = [];
		this.fields = [];
	}

	/** Say what stays at the top, and answer how much of the table it covers. */
	private stick(): number {
		const { host, scroller, into, filters } = this;
		return host.sticks(scroller, into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-search'), filters?.el ?? null);
	}

	/** The row at a place, or the last there is, or the search. */
	private focusAt(at: number): void {
		const key = at < 0 ? undefined : (this.rows[at] ?? this.rows.at(-1));
		if (key === undefined || !focusKey(this.into, key)) (this.search ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	private drawNoKinds({ name }: CompendiumSystem): void {
		const { into, host } = this;
		this.status.setText('');
		into.createEl('p', { text: noKindsSaid(name) });
		drawButton(into.createDiv('sheetsmith-compendium-editor-buttons'), TEXT.addKind, () => host.addKind(), 'mod-cta').dataset.key = 'add-kind';
	}

	private drawKind(system: CompendiumSystem, kind: CompendiumKind): void {
		const { into } = this;
		this.list(system, kind, system.entries.filter((entry) => entry.kind === kind.id));
		const top = into.createDiv('sheetsmith-compendium-editor-over');
		const title = drawTitle(top, pluralOf(kind.name));
		title.id = `${this.id}-title`;
		title.dataset.key = 'title';
		const buttons = top.createDiv('sheetsmith-compendium-editor-buttons');
		this.drawEditFields(buttons, kind.id).dataset.key = 'edit-fields';
		this.begins = this.drawNew(buttons, kind);
		this.drawUnderHead(into, system, kind);
	}

	/** A book's page: its head, a tab for each kind it has, and the entries of the open one. */
	private drawBook(opened: OpenSystem, book: OpenBook): void {
		const { into, host } = this;
		const { system } = opened;
		const facts = factsOfBook(system, book.id);
		if (facts === null) {
			this.drawGoneBook(system, book);
			return;
		}
		const tab = book.settle(facts, host.shown().page !== 'none');
		this.kind = tab;
		const says = { opened, facts, tab };
		const own = host.own.has(system.id, book.id);
		drawBookHead(into, host, says, (buttons) => {
			if (own && tab !== null) this.begins = this.drawNew(buttons, tab);
		});
		if (tab === null) {
			this.drawEmptyBook(system, facts, own);
			return;
		}
		const panel = drawTabs(into, host, says, this.id);
		this.list(system, tab, system.entries.filter(({ kind, tie }) => kind === tab.id && book.holds(tie)));
		this.drawUnderHead(panel, system, tab);
	}

	/** A book with no entry: that it has none, and what to do where it may be edited. */
	private drawEmptyBook(system: CompendiumSystem, facts: BookFacts, own: boolean): void {
		const { into, host } = this;
		this.drawBackAlone();
		if (system.kinds.length === 0) {
			this.drawNoKinds(system);
			return;
		}
		const none = into.createDiv('sheetsmith-compendium-editor-none');
		this.sayAlone(none, `${facts.book.name} has no entries yet.`);
		if (own) drawNewEntry(none.createDiv('sheetsmith-compendium-editor-buttons'), host, facts);
	}

	/** A book that is in no file any more, or in one that cannot be read. Should it come back, so does its page. */
	private drawGoneBook({ name, problems }: CompendiumSystem, book: OpenBook): void {
		const { into, host } = this;
		this.drawBackAlone();
		const none = into.createDiv('sheetsmith-compendium-editor-none');
		// It stands where the title does, and takes the focus as that would.
		const said = this.sayAlone(none, `${book.name} is no longer in ${name}.`);
		said.addClass(GONE_BOOK);
		said.tabIndex = -1;
		if (problems.length + this.wrong.length > 0) none.createEl('p', { text: SEE_PROBLEMS });
		drawButton(none.createDiv('sheetsmith-compendium-editor-buttons'), 'See all books', () => host.seeBooks()).dataset.key = 'see-books';
	}

	/** What a page with no rows says, to who hears it too. */
	private sayAlone(into: HTMLElement, text: string): HTMLElement {
		if (this.status.textContent !== text) this.status.setText(text);
		return into.createEl('p', { text });
	}

	/** The row that stays in view of a table with nothing to search: on a narrow tab only the way back. */
	private drawBackAlone(): void {
		const { into, host } = this;
		drawBack(into.createDiv('sheetsmith-compendium-editor-search sheetsmith-compendium-editor-on-narrow'), host.backWords(), () => host.toKinds());
	}

	/** Read the entries it is of, sorted by name. */
	private list(system: CompendiumSystem, kind: CompendiumKind, entries: CompendiumEntry[]): void {
		const { settings } = this;
		entries.sort(byNameThenBook);
		const { fields, values } = filterValuesOf(kind, entries);
		this.fields = fields;
		this.listed = entries.map((entry, at) => ({
			entry,
			key: tieKey(entry.tie),
			name: folded(entry.name),
			replaced: isReplaced(system, entry.tie),
			...(values[at] ?? { words: [], said: [] }),
		}));
		// What was ticked may be gone, and would then hide everything with nothing to see.
		settings.books = system.books.map(({ id }) => tieKey(id)).filter((id) => settings.books.includes(id));
		for (const [id, ticked] of [...settings.fields]) {
			const left = fields.find(({ field }) => field.id === id)?.options.filter((option) => ticked.includes(option)) ?? [];
			if (left.length > 0) settings.fields.set(id, left);
			else settings.fields.delete(id);
		}
	}

	/** The search, its filters, the line over the rows, and the rows. */
	private drawUnderHead(into: HTMLElement, system: CompendiumSystem, kind: CompendiumKind): void {
		const listing = into.createDiv('sheetsmith-compendium-editor-listing');
		this.drawFilters(listing, this.drawSearch(listing, kind), system);
		this.line = listing.createDiv('sheetsmith-compendium-editor-shows');
		this.found = listing.createDiv('sheetsmith-compendium-editor-found');
		onRowArrows(this.found, '.sheetsmith-compendium-editor-entry', () => this.search?.focus());
		this.drawRows();
	}

	private drawEditFields(into: HTMLElement, id: string): HTMLButtonElement {
		return drawButton(into, EDIT_FIELDS, () => this.host.open({ page: 'kind', id }));
	}

	/** **New spell**, which takes the name searched for along where nothing had it. */
	private drawNew(into: HTMLElement, kind: CompendiumKind): HTMLButtonElement {
		const button = drawButton(into, newSaid(kind), () => {
			this.host.write(kind.id, this.matching().length === 0 ? this.settings.search.trim() : '');
		});
		button.dataset.key = NEW;
		return button;
	}

	private drawSearch(into: HTMLElement, { name }: CompendiumKind): HTMLElement {
		const { host, scroller, settings } = this;
		const row = into.createDiv('sheetsmith-compendium-editor-search');
		drawBack(row, host.backWords(), () => host.toKinds());
		const words = `Search ${pluralInSentence(name)}`;
		const search = row.createEl('input', {
			type: 'search',
			attr: { placeholder: words, 'aria-label': words, autocomplete: 'off', spellcheck: 'false', 'data-key': 'search' },
		});
		this.search = search;
		search.value = settings.search;
		search.addEventListener('input', () => {
			settings.searchedAt ??= scroller.scrollTop;
			settings.search = search.value;
			this.refilter();
			if (settings.search.trim() !== '') {
				this.showResults();
				return;
			}
			scroller.scrollTop = settings.searchedAt;
			settings.searchedAt = null;
		});
		search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing) return;
			event.preventDefault();
			this.into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entry')?.focus();
		});
		return row;
	}

	private drawFilters(into: HTMLElement, row: HTMLElement, system: CompendiumSystem): void {
		const { fields, settings, host, scroller, id } = this;
		const ofBook = host.book() !== null;
		const called = nameApart(system.books);
		const { by, dir } = this.sort;
		this.filters = new TableFilters(
			{
				row,
				into,
				scroller,
				id,
				settings,
				narrow: () => host.narrow(),
				changed: () => this.refilter(true),
				laid: () => void this.stick(),
				sortBy: (value) => {
					const [way = 'asc', to = NAME] = value.split(' ');
					this.sortBy({ by: to, dir: way === 'desc' ? 'desc' : 'asc' });
				},
				showReplaced: (on) => this.showReplaced(on, true),
			},
			{
				fields: fields.map(({ field, label, options }) => ({ id: field.id, label, options: options.filter((one) => one !== '') })),
				books: ofBook ? null : system.books.map((book) => [tieKey(book.id), called(book)] as const),
				sorts: this.columns().flatMap((one) => (['asc', 'desc'] as const).map((way) => [`${way} ${one.by}`, `${one.label}, ${wayOf(one.type, way)}`] as const)),
				sort: `${dir} ${by}`,
				// Every field has a heading from the width that shows the last of them, and the book has with the first.
				sortedOut: fields.length > COLUMNS ? '' : `sheetsmith-compendium-editor-sort-${Math.max(fields.length, 1)}`,
				replaces: !ofBook && system.replacedBy.size > 0,
			},
		);
	}

	/** How many filters leave anything out. */
	private get set(): number {
		const { books, fields } = this.settings;
		return (books.length === 0 ? 0 : 1) + fields.size;
	}

	/** Whether the search or a filter may leave anything out. */
	private get narrowed(): boolean {
		return this.settings.search.trim() !== '' || this.set > 0;
	}

	/* --- What is shown, and in what order --------------------------------------------- */

	private columns(): readonly Column[] {
		return [
			{ by: NAME, label: 'Name', type: 'text' },
			...this.fields.map(({ field: { id, type }, label }): Column => ({ by: id, label, type })),
			...(this.host.book() === null ? [{ by: BOOK, label: 'Book', type: 'text' } as const] : []),
		];
	}

	/** How the open kind is sorted: by name, where it is by a field that is no column now. */
	private get sort(): Sort {
		const { opened, kind, settings } = this;
		const sort = opened === null || kind === null ? undefined : settings.sorts.get(sortKey(opened, kind));
		return sort !== undefined && this.columns().some(({ by }) => by === sort.by) ? sort : BY_NAME;
	}

	private sortBy(sort: Sort): void {
		const { opened, kind, settings, host } = this;
		const column = this.columns().find(({ by }) => by === sort.by);
		if (opened === null || kind === null || column === undefined) return;
		settings.sorts.set(sortKey(opened, kind), sort);
		settings.pages = 1;
		this.filters?.showSort(`${sort.dir} ${sort.by}`);
		this.drawRows();
		host.say(`Sorted by ${column.label}, ${wayOf(column.type, sort.dir)}.`);
	}

	/** Every entry the search and the filters leave, replaced ones too. */
	private matching(): readonly Listed[] {
		const { filters } = this;
		const words = searchWords(this.settings.search);
		return this.listed.filter((one) => answersSearch(one.name, words) && filters?.keeps([...one.words, [bookOf(one.key)]]) !== false);
	}

	/** A book has all of its entries in it, whatever is set. */
	private get showsReplaced(): boolean {
		return this.host.book() !== null || this.settings.replaced;
	}

	/** Those that are in the table, in its order. A tie goes by name, then by book. */
	private shown(matching = this.matching()): readonly Listed[] {
		const { by, dir } = this.sort;
		const left = this.showsReplaced ? matching : matching.filter(({ replaced }) => !replaced);
		const read = ({ entry }: Listed): EntryReading => {
			if (by === NAME) return { value: entry.name };
			return by === BOOK ? { value: entry.book } : sortReading(entry.values.get(by));
		};
		return orderEntries(left, [dir], read);
	}

	/** Draw what is left now, from the top of the page unless `stays`: a box over the rows was pressed, which would go from under the finger. */
	private refilter(stays = false): void {
		this.settings.pages = 1;
		this.drawRows();
		if (!stays) this.scroller.scrollTop = 0;
		this.stick();
	}

	/** `ticked` says that it was by the box, which only a narrow tab has. */
	private showReplaced(on: boolean, ticked = false): void {
		this.settings.replaced = on;
		this.filters?.showReplaced(on);
		this.refilter(ticked);
	}

	private clear(): void {
		this.settings.clear();
		if (this.opened !== null) this.draw(this.opened, this.wrong);
		this.scroller.scrollTop = 0;
		this.search?.focus();
	}

	/**
	 * After a search, bring the results up under the box where not one of them would
	 * be in sight, which over a phone's keyboard is what open filters leave.
	 */
	private showResults(): void {
		const { scroller, found } = this;
		if (found === null) return;
		const { top } = scroller.getBoundingClientRect();
		const first = found.querySelector('.sheetsmith-compendium-editor-entry') ?? found.firstElementChild ?? found;
		if (first.getBoundingClientRect().bottom <= top + scroller.clientHeight) return;
		scroller.scrollTop += found.getBoundingClientRect().top - top - this.stick();
	}

	/* --- The rows ----------------------------------------------------------------------- */

	/** Each entry with text waiting, by its tie. */
	private waitingTies(): ReadonlySet<string> {
		const { opened, host } = this;
		return new Set(opened === null ? [] : host.drafts.of(opened.system.id).flatMap(({ id, book }) => (id === null ? [] : [tieKey(`${book.id}/${id}`)])));
	}

	private waitingNow(): string {
		return [...this.waitingTies()].sort().join('\n');
	}

	/** Everything the filters change, with whoever was on a control there still on it. */
	private drawRows(): void {
		const { opened, kind, found, line, into, settings } = this;
		if (opened === null || kind === null || found === null || line === null) return;
		const active = into.ownerDocument.activeElement;
		const had = found.contains(active) || line.contains(active) ? focusedKey(into) : null;
		this.waiting = this.waitingNow();
		found.empty();
		line.empty();
		const matching = this.matching();
		const shown = this.shown(matching);
		const ofBook = this.host.book() !== null;
		const said =
			shown.length === 0
				? ofBook
					? this.drawNoMatch(found, opened.system, kind)
					: this.drawNothing(opened.system, kind, matching)
				: ofBook
					? this.drawBookLine(line, kind, shown)
					: this.drawLine(kind, matching, shown);
		if (this.status.textContent !== said) this.status.setText(said);
		const page = shown.slice(0, settings.pages * PAGE);
		this.keepPlace();
		this.rows = page.map(({ entry: { tie } }) => keyOf({ page: 'entry', tie }));
		if (page.length > 0) this.drawTable(found, page);
		if (page.length < shown.length) this.drawMore(found, page.length, shown.length);
		this.paintMain();
		if (had !== null && !focusKey(into, had)) this.search?.focus();
	}

	/** **One main button in sight**: the one over the table, unless what was drawn under it has its own, as an empty kind does. */
	private paintMain(): void {
		const { begins, into } = this;
		begins?.removeClass('mod-cta');
		if (into.querySelector('.mod-cta') === null) begins?.addClass('mod-cta');
	}

	/** Hold where the open entry's row is, before the rows are drawn anew. */
	private keepPlace(): void {
		const key = keyOf(this.host.shown());
		const at = this.rows.indexOf(key);
		if (at !== -1) this.left = { key, at };
	}

	/** What is in the table and what is not, over it. Answers it as a sentence. */
	private drawLine({ id, name }: CompendiumKind, matching: readonly Listed[], shown: readonly Listed[]): string {
		const { line, opened, settings, narrowed } = this;
		if (line === null || opened === null) return '';
		const all = settings.replaced ? this.listed.length : this.listed.filter(({ replaced }) => !replaced).length;
		const replaced = matching.filter((one) => one.replaced).length;
		const count = narrowed ? matchSaid(shown.length, all, name) : countOf(all, name);
		const said = [
			`${count}${settings.replaced && replaced > 0 ? `, ${grouped(replaced)} of them replaced` : ''}`,
			...(!settings.replaced && replaced > 0 ? [`${grouped(replaced)} replaced hidden`] : []),
		];
		const words = line.createSpan();
		said.forEach((text, at) => {
			if (at > 0) words.appendText(' · ');
			const part = words.createSpan({ text });
			if (at === 0) this.drawSortSaid(part);
		});
		if (!settings.replaced && replaced > 0) {
			const show = drawButton(line, 'Show', () => this.showReplaced(true), SHOWS_REPLACED);
			show.setAttribute('aria-label', TEXT.showReplacedEntries);
			show.dataset.key = 'show-replaced';
		}
		if (settings.replaced && this.listed.some((one) => one.replaced)) drawButton(line, 'Hide replaced', () => this.showReplaced(false), SHOWS_REPLACED).dataset.key = 'show-replaced';
		if (narrowed) this.drawClear(line);
		this.drawHint(line, id);
		return said.join(', ');
	}

	/**
	 * The same over a book's, where the tab says how many there are and the rows which
	 * are replaced: only what a search left, the sort where it has no heading, and how to
	 * have columns. Answers all of it, since the tab is not heard as it changes.
	 */
	private drawBookLine(line: HTMLElement, { id, name }: CompendiumKind, shown: readonly Listed[]): string {
		const { listed, narrowed } = this;
		const replaced = shown.filter((one) => one.replaced).length;
		const count = narrowed ? matchSaid(shown.length, listed.length, name) : countOf(listed.length, name);
		const how = replaced === 0 ? '' : replaced === listed.length ? allReplacedSaid(listed.length) : `, ${grouped(replaced)} of them replaced`;
		const said = `${count}${how}`;
		const words = line.createSpan({ text: said });
		this.drawSortSaid(words);
		// The sort alone, which is said only at the widths where it has no heading: the count goes with it.
		const sorted = words.querySelector('span');
		if (!narrowed) {
			if (sorted === null) words.remove();
			else words.className = sorted.className;
		}
		if (narrowed) this.drawClear(line);
		this.drawHint(line, id);
		line.toggleClass('sheetsmith-compendium-editor-shows-sort', !narrowed && line.children.length === 1 && sorted !== null);
		return said;
	}

	/** How to have columns, where there are none: only for who can do it, since a field of somebody else's file cannot be marked. */
	private drawHint(into: HTMLElement, kind: string): void {
		const { opened, fields, host: { own } } = this;
		if (opened === null || fields.length > 0) return;
		const { system } = opened;
		const mayMark = own.hasGame(system.id) || placesOf(system, kind).some((one) => one.book !== null && own.has(system.id, one.book) && one.fields.length > 0);
		if (!mayMark) return;
		const hint = into.createDiv('sheetsmith-compendium-editor-hint');
		hint.createSpan({ text: `To add columns, turn on "${TEXT.columnAndFilter}" for a field.` });
		this.drawEditFields(hint, kind).dataset.key = 'mark-fields';
	}

	/**
	 * How it is sorted, after its count, for where the heading that says so is no
	 * column. **Which widths those are is the stylesheet's**, by the classes of what is
	 * under the name there. Nothing of the name, whose heading always is one.
	 */
	private drawSortSaid(into: HTMLElement): void {
		const { by, dir } = this.sort;
		if (by === NAME) return;
		const at = this.columns().findIndex((one) => one.by === by);
		const column = this.columns()[at];
		if (column === undefined) return;
		into.createSpan({
			cls: by === BOOK ? UNDER_BOOK : underOf(at - 1),
			text: `, by ${column.label}${dir === 'asc' ? '' : `, ${wayOf(column.type, dir)}`}`,
		});
	}

	/** Why the table is empty, and what to do. Answers the sentence. */
	private drawNothing(system: CompendiumSystem, kind: CompendiumKind, matching: readonly Listed[]): string {
		const { found, listed, settings } = this;
		if (found === null) return '';
		const plural = pluralInSentence(kind.name);
		const { books } = settings;
		const where = books.length === 0 ? system.name : booksSaid(system, books);
		const inBooks = listed.filter(({ key }) => books.length === 0 || books.includes(bookOf(key))).length;
		const none = found.createDiv('sheetsmith-compendium-editor-none');
		const say = (text: string): string => {
			none.createEl('p', { text });
			if (system.problems.length + this.wrong.length > 0) none.createEl('p', { text: SEE_PROBLEMS });
			return text;
		};
		const { length } = matching;
		let said: string;
		const buttons = (): HTMLElement => none.createDiv('sheetsmith-compendium-editor-buttons');
		if (listed.length === 0) {
			said = say(`${system.name} has no ${plural} yet.`);
			const row = buttons();
			// An entry of a kind with no fields has only a name, so its first field is what comes first.
			const bare = kind.fields.length === 0;
			if (bare) drawButton(row, TEXT.addField, () => this.host.open({ page: 'kind', id: kind.id, at: 'new-field' }), 'mod-cta').dataset.key = 'add-field';
			drawButton(row, writeTheFirst(kind), () => this.host.write(kind.id, settings.search.trim()), bare ? '' : 'mod-cta').dataset.key = 'write-first';
			if (!bare) this.drawEditFields(row, kind.id).dataset.key = 'edit-fields-again';
		} else if (inBooks === 0) {
			said = say(`${where} ${books.length > 1 ? 'have' : 'has'} no ${plural} yet.`);
			const row = buttons();
			this.drawNew(row, kind).dataset.key = 'new-again';
			this.drawClear(row);
		} else if (length > 0) {
			const one = length === 1;
			said = say(
				settings.search.trim() !== '' || settings.fields.size > 0
					? `${countOf(length, kind.name)} ${one ? 'matches, and it is' : 'match, and all are'} replaced.`
					: one
						? `The only ${nounInSentence(kind.name)} in ${where} is replaced by another entry.`
						: `All ${countOf(length, kind.name)} in ${where} are replaced by other entries.`,
			);
			const row = buttons();
			drawButton(row, TEXT.showReplacedEntries, () => {
				this.showReplaced(true);
				this.focusFirst();
			}).dataset.key = 'show-replaced';
			this.drawNew(row, kind).dataset.key = 'new-again';
		} else return this.drawNoMatch(found, system, kind, none);
		return said;
	}

	/** That nothing is left by the search and the filters. */
	private drawNoMatch(into: HTMLElement, system: CompendiumSystem, kind: CompendiumKind, none = into.createDiv('sheetsmith-compendium-editor-none')): string {
		const said = `No ${pluralInSentence(kind.name)} match.`;
		none.createEl('p', { text: said });
		if (system.problems.length + this.wrong.length > 0) none.createEl('p', { text: SEE_PROBLEMS });
		const book = this.host.book();
		const row = none.createDiv('sheetsmith-compendium-editor-buttons');
		this.drawClear(row);
		if (book === null || this.host.own.has(system.id, book.id)) this.drawNew(row, kind).dataset.key = 'new-again';
		return said;
	}

	private drawClear(into: HTMLElement): void {
		drawButton(into, CLEAR_FILTERS, () => this.clear()).dataset.key = 'clear';
	}

	private drawTable(into: HTMLElement, page: readonly Listed[]): void {
		const { opened, sort } = this;
		const ofBook = this.host.book() !== null;
		const columns = this.columns().filter(({ by }, at) => by === BOOK || at <= COLUMNS);
		const table = into.createEl('table', { cls: `sheetsmith-compendium-editor-table${ofBook ? ' sheetsmith-compendium-editor-table-of-book' : ''}`, attr: ofBook ? { 'aria-label': pluralOf(this.kind?.name ?? '') } : { 'aria-labelledby': `${this.id}-title` } });
		const clsOf = (at: number, by: string): string =>
			`sheetsmith-compendium-editor-column-${by === NAME ? 'name' : by === BOOK ? 'book' : String(at)}`;
		// With every column there is, the first of numbers that has a short name is narrower, and the book's as much wider.
		const gives = ofBook || columns.length < COLUMNS + 2 ? undefined : columns.find(({ type, label }) => type === 'number' && SHORT_NAME.test(label));
		const widthOf = (by: string): string =>
			gives === undefined ? '' : by === gives.by ? ' sheetsmith-compendium-editor-column-gives' : by === BOOK ? ' sheetsmith-compendium-editor-column-takes' : '';
		const up = sort.dir === 'asc';
		const heads = table.createEl('thead').createEl('tr');
		columns.forEach(({ by, label }, at) => {
			const th = heads.createEl('th', { cls: clsOf(at, by) + widthOf(by), attr: { scope: 'col' } });
			const sorted = sort.by === by;
			if (sorted) th.setAttribute('aria-sort', up ? 'ascending' : 'descending');
			const button = drawButton(th, '', () => this.sortBy({ by, dir: sorted && up ? 'desc' : 'asc' }));
			button.dataset.key = `sort ${by}`;
			button.createSpan({ text: label });
			if (!sorted) return;
			const arrow = button.createSpan({ cls: 'sheetsmith-compendium-editor-sorted', attr: { 'aria-hidden': 'true' } });
			setIcon(arrow, up ? 'arrow-up' : 'arrow-down');
		});
		const waiting = this.waitingTies();
		const body = table.createEl('tbody');
		for (const one of page) {
			const { entry: { tie, name: called, book: its, values }, said, replaced, key } = one;
			const row = body.createEl('tr');
			row.addEventListener('click', () => this.host.open({ page: 'entry', tie }));
			const th = row.createEl('th', { cls: clsOf(0, NAME), attr: { scope: 'row' } });
			const later = ofBook && replaced && opened !== null ? replacementsOf(opened.system, tie) : [];
			// In a book, on the line of the name: the note is of the whole row, and not a value of it.
			const first = later.length > 0 ? th.createDiv('sheetsmith-compendium-editor-replaced') : th;
			const button = first.createEl('button', { cls: 'sheetsmith-compendium-editor-entry', text: called, attr: { type: 'button', 'data-key': keyOf({ page: 'entry', tie }) } });
			if (later.length > 0) first.createSpan({ text: `Replaced by ${series([...new Set(later.map(({ book }) => book))])}` });
			const under = th.createDiv('sheetsmith-compendium-editor-under').createDiv();
			const marks = [...(waiting.has(key) ? ['Not saved'] : []), ...(replaced && this.showsReplaced && later.length === 0 ? ['Replaced'] : [])];
			for (const mark of marks) under.createSpan({ cls: 'sheetsmith-compendium-editor-mark', text: mark });
			// With the name, which two entries may share: one of them is then replaced. By which entry too, where the row says only its book.
			const says = [...marks, ...(later.length > 0 ? [`Replaced by ${series(later.map(entryTitle))}`] : [])];
			if (says.length > 0) button.setAttribute('aria-label', [called, ...says].join(', '));
			said.forEach((text, at) => {
				if (text !== '') under.createSpan({ cls: underOf(at), text });
			});
			if (!ofBook) under.createSpan({ cls: UNDER_BOOK, text: its });
			columns.forEach(({ by }, at) => {
				if (by === NAME) return;
				// One line, which the stylesheet cuts, and the whole of it to who rests on it.
				revealWhenTruncated(row.createEl('td', { cls: clsOf(at, by), text: by === BOOK ? its : cellText(values.get(by)) }));
			});
		}
	}

	private drawMore(into: HTMLElement, drew: number, all: number): void {
		const { settings } = this;
		const foot = into.createDiv('sheetsmith-compendium-editor-foot');
		foot.createSpan({ text: `Showing ${grouped(drew)} of ${grouped(all)}` });
		drawButton(foot, `Show ${Math.min(all - drew, PAGE)} more`, () => {
			settings.pages++;
			this.drawRows();
			const next = this.rows[drew];
			if (next !== undefined) focusKey(this.into, next);
		}).dataset.key = 'more';
	}
}

/** How many of so many the search and the filters leave. */
const matchSaid = (count: number, all: number, kind: string): string => `${grouped(count)} of ${countOf(all, kind)} ${all === 1 ? 'matches' : 'match'}`;

/** `Blank pages, Homebrew and 2 more`, in the order the filter lists them. */
function booksSaid({ books }: CompendiumSystem, ticked: readonly string[]): string {
	const names = books.filter(({ id }) => ticked.includes(tieKey(id))).map(nameApart(books));
	const rest = names.length - NAMED;
	return series([...names.slice(0, NAMED), ...(rest > 0 ? [`${grouped(rest)} more`] : [])]);
}

/** Two games may each have a kind of one id. */
const sortKey = ({ system }: OpenSystem, { id }: CompendiumKind): string => tieKey(`${system.id}/${id}`);

/** What is shown only where a field, by its place among them, has no column. The later ones never have one. */
const underOf = (at: number): string => (at < COLUMNS ? `sheetsmith-compendium-editor-under-${at + 1}` : '');
const UNDER_BOOK = 'sheetsmith-compendium-editor-under-book';

/** What the line over the rows shows replaced entries with, which a narrow tab leaves to the filters while they are in sight. */
const SHOWS_REPLACED = 'sheetsmith-compendium-editor-shows-replaced';

const GONE_BOOK = 'sheetsmith-compendium-editor-gone-book';

const CLEAR_FILTERS = 'Clear filters';
/** Names the line of the left side, so with its capital. */
const SEE_PROBLEMS = `Something may be missing. See ${TEXT.compendiumProblems}.`;

/** Which way a sort goes, as a reader says it of what the column holds. */
function wayOf(type: KindFieldType, dir: SortDirection): string {
	const up = dir === 'asc';
	if (type === 'number') return up ? 'lowest first' : 'highest first';
	if (type === 'toggle') return up ? 'no first' : 'yes first';
	return up ? 'A to Z' : 'Z to A';
}

/** A value in its column, under a heading that names it. Nothing where the entry has none. */
function cellText(value: EntryValue | undefined): string {
	if (value === undefined) return '';
	if (typeof value === 'boolean') return yesOrNo(value);
	return valueText(value);
}
