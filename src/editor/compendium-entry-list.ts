/*
 * The entries of one kind in the compendium editor: the search, the filters and a
 * row for each (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * It follows the picker, whose search and page size it shares
 * (`compendium-list.ts`), and never draws more than the pages asked for.
 */

import type { Draft } from '../compendium-drafts';
import { answersSearch, folded, PAGE, searchWords } from '../compendium-list';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { byNameThenBook, CompendiumEntry, CompendiumSystem, isReplaced, tieKey } from '../parse/compendium';
import type { CompendiumKind } from '../types';
import { drawEntryCheck } from '../ui/entry-check';
import { countOf, grouped, nounInSentence, pluralInSentence, pluralOf } from '../ui/noun-in-sentence';
import { drawSelectFace } from '../ui/select-face';
import { drawGone, noKindsSaid } from './compendium-kinds';
import { BackWords, drawButton, drawTitle, focusedKey, focusKey, keyOf, PageHost, Shown } from './compendium-page';
import { drawBack } from './compendium-page-head';
import { drawLost, drawUnsaved } from './compendium-unsaved';

/** What the list is set to, kept while the tab is open. */
export class ListSettings {
	/** A kind's id, or null for the game's first. */
	kind: string | null = null;
	search = '';
	/** A book's id, folded, or nothing for all. */
	book = '';
	replaced = false;
	pages = 1;
	/** Where the list stood when it was left, and when a search began, for when that is cleared. */
	at = 0;
	searchedAt: number | null = null;

	/** Go to another kind. The search and the book stay. */
	toKind(id: string | null): void {
		if (id !== null && this.kind !== null && tieKey(id) === tieKey(this.kind)) return;
		this.kind = id;
		this.pages = 1;
		this.at = 0;
		this.searchedAt = null;
	}

	/** Let go of everything that keeps an entry out of the list, but for what is replaced. */
	clear(): void {
		this.search = '';
		this.book = '';
		this.pages = 1;
		this.at = 0;
		this.searchedAt = null;
	}
}

/** The kind the list is of, or null where the game has none. */
export function kindShown({ kinds }: CompendiumSystem, { kind }: Pick<ListSettings, 'kind'>): CompendiumKind | null {
	return kinds.find(({ id }) => kind !== null && tieKey(id) === tieKey(kind)) ?? kinds[0] ?? null;
}

export interface ListHost extends Pick<PageHost, 'drafts' | 'own' | 'addKind' | 'write'> {
	settings: ListSettings;
	/** What is shown in the list's place. */
	shown: () => Shown;
	open: (shown: Shown) => void;
	newGame: () => void;
	startImport: () => void;
	/** Show the kinds, on a narrow tab. */
	toKinds: () => void;
	/** What that is called. */
	backWords: () => BackWords;
	/** What stays at the top of `scroller` while it scrolls, just drawn. */
	sticks: (scroller: HTMLElement, row: HTMLElement | null) => void;
}

/** What is drawn where there is no game to show. */
export interface NoGame {
	gone: string;
	wrong: readonly string[];
	/** Everything not saved, and the ways to begin, where no left side offers them. */
	alone: readonly Draft[] | null;
}

let drawn = 0;

export class EntryList {
	private readonly id = `sheetsmith-compendium-list-${++drawn}`;
	/** How many entries the filters leave. One for the tab's life, since a region is heard when it changes and not as it arrives. */
	private readonly status: HTMLElement;
	private readonly into: HTMLElement;
	private opened: OpenSystem | null = null;
	private search: HTMLInputElement | null = null;
	private found: HTMLElement | null = null;
	/** The rows as they were last drawn, by key, for the one that took a row's place. */
	private rows: readonly string[] = [];
	/** The row of the entry that is open, by its key, and where it last was: the files may change it out of the rows meanwhile. */
	private left = { key: '', at: -1 };
	/** Each entry with text waiting, as the rows last said it. */
	private waiting = '';

	constructor(
		private readonly host: ListHost,
		private readonly scroller: HTMLElement,
	) {
		this.status = scroller.createDiv({ cls: 'sheetsmith-sr-only', attr: { role: 'status' } });
		this.into = scroller.createDiv();
	}

	/* --- What the editor asks ---------------------------------------------------- */

	/** Draw all of it for a game. */
	draw(opened: OpenSystem): void {
		const { into, host } = this;
		const had = focusedKey(into);
		const caret = had === 'search' ? (this.search?.selectionStart ?? null) : null;
		const at = had === null ? -1 : this.rows.indexOf(had);
		this.empty();
		this.opened = opened;
		const { system } = opened;
		const kind = kindShown(system, host.settings);
		if (kind === null) {
			this.status.setText('');
			into.createEl('p', { text: noKindsSaid(system.name) });
			drawButton(into.createDiv('sheetsmith-compendium-editor-buttons'), TEXT.addKind, () => host.addKind(), 'mod-cta').dataset.key = 'add-kind';
		} else this.drawKind(system, kind);
		host.sticks(this.scroller, into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-search'));
		if (had === null) return;
		if (!focusKey(into, had)) this.focusAt(at);
		else if (caret !== null) this.search?.setSelectionRange(caret, caret);
	}

	/** Draw why there is no game. */
	drawNone({ gone, wrong, alone }: NoGame): void {
		const { into, host } = this;
		const had = focusedKey(into);
		this.empty();
		this.status.setText('');
		host.sticks(this.scroller, null);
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

	/** Keep where it stands, which an element that is not displayed loses. */
	rest(): void {
		this.host.settings.at = this.scroller.scrollTop;
	}

	/**
	 * Take focus back to an entry's row, where the list was left. Where that row is
	 * gone, to the one in its place, and with none, to the search.
	 */
	returnTo(tie: string): void {
		const { opened, host: { settings } } = this;
		const key = keyOf({ page: 'entry', tie });
		const at = this.left.key === key ? this.left.at : this.rows.indexOf(key);
		const kind = opened === null ? null : kindShown(opened.system, settings);
		const index = opened === null || kind === null ? -1 : this.matching(opened, kind).findIndex((one) => tieKey(one.tie) === tieKey(tie));
		if (index >= settings.pages * PAGE) {
			settings.pages = Math.floor(index / PAGE) + 1;
			this.drawRows();
		}
		this.settle();
		if (!focusKey(this.into, key)) this.focusAt(at);
	}

	/** Stand where the list was left. */
	settle(): void {
		this.scroller.scrollTop = this.host.settings.at;
	}

	/** Focus what has a key, where it is here. */
	focusKey(key: string): boolean {
		return focusKey(this.into, key);
	}

	/** Focus the first entry the filters leave, or the first of what there is. */
	focusFirst(): void {
		(this.into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-found .sheetsmith-compendium-editor-row') ?? this.search ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	/** Focus the heading over the entries. */
	focusTitle(): void {
		(this.into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-title') ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	/* --- Around the rows ----------------------------------------------------------- */

	private empty(): void {
		this.into.empty();
		this.opened = null;
		this.search = this.found = null;
	}

	/** The row at a place, or the last there is, or the search. */
	private focusAt(at: number): void {
		const key = at < 0 ? undefined : (this.rows[at] ?? this.rows.at(-1));
		if (key === undefined || !focusKey(this.into, key)) (this.search ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	private drawKind(system: CompendiumSystem, kind: CompendiumKind): void {
		const { into, host: { settings } } = this;
		if (!system.books.some(({ id }) => tieKey(id) === settings.book)) settings.book = '';
		const top = into.createDiv('sheetsmith-compendium-editor-over');
		drawTitle(top, pluralOf(kind.name)).dataset.key = 'title';
		const buttons = top.createDiv('sheetsmith-compendium-editor-buttons');
		drawButton(buttons, 'Edit fields', () => this.host.open({ page: 'kind', id: kind.id })).dataset.key = 'edit-fields';
		this.drawNew(buttons, kind);
		this.drawSearch(kind);
		this.drawFilters(system);
		this.found = into.createDiv('sheetsmith-compendium-editor-found');
		this.found.addEventListener('keydown', (event) => this.onRowKey(event));
		this.drawRows();
	}

	/** **New spell**, which takes the name searched for along where nothing had it. */
	private drawNew(into: HTMLElement, kind: CompendiumKind): HTMLButtonElement {
		const button = drawButton(into, `New ${nounInSentence(kind.name)}`, () => {
			const { opened, host } = this;
			host.write(kind.id, opened !== null && this.matching(opened, kind).length === 0 ? host.settings.search.trim() : '');
		});
		button.dataset.key = 'new';
		return button;
	}

	/** Over the filters and not among them, so it stays put while the rows scroll under it. */
	private drawSearch({ name }: CompendiumKind): void {
		const { host, scroller } = this;
		const { settings } = host;
		const row = this.into.createDiv('sheetsmith-compendium-editor-search');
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
				this.showResults(row);
				return;
			}
			scroller.scrollTop = settings.searchedAt;
			settings.searchedAt = null;
		});
		search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing) return;
			event.preventDefault();
			this.found?.querySelector<HTMLElement>('.sheetsmith-compendium-editor-row')?.focus();
		});
	}

	private drawFilters({ books, replacedBy }: CompendiumSystem): void {
		const { settings } = this.host;
		const filters = this.into.createDiv('sheetsmith-compendium-editor-filters');
		const holder = filters.createDiv('sheetsmith-compendium-editor-filter');
		holder.createEl('label', { text: 'Book', attr: { for: `${this.id}-book` } });
		const select = holder.createEl('select', { cls: 'dropdown', attr: { id: `${this.id}-book`, 'data-key': 'menu book' } });
		select.createEl('option', { value: '', text: 'All' });
		for (const { id, name } of books) select.createEl('option', { value: tieKey(id), text: name });
		select.value = settings.book;
		drawSelectFace(select);
		select.addEventListener('change', () => {
			settings.book = select.value;
			this.refilter();
		});
		if (replacedBy.size === 0) return;
		const { el, box } = drawEntryCheck(filters, 'sheetsmith-compendium-editor-switch');
		box.dataset.key = 'replaced';
		box.checked = settings.replaced;
		el.createSpan({ text: TEXT.showReplacedEntries });
		box.addEventListener('change', () => {
			settings.replaced = box.checked;
			this.refilter();
		});
	}

	private refilter(): void {
		this.host.settings.pages = 1;
		this.drawRows();
		this.scroller.scrollTop = 0;
	}

	private clear(): void {
		this.host.settings.clear();
		if (this.opened !== null) this.draw(this.opened);
		this.scroller.scrollTop = 0;
		this.search?.focus();
	}

	/**
	 * After a search, bring the results up under the box where not one of them would
	 * be in sight, which over a phone's keyboard is what the rows above leave.
	 */
	private showResults(searching: HTMLElement): void {
		const { scroller, found } = this;
		if (found === null) return;
		const { top } = scroller.getBoundingClientRect();
		const first = found.querySelector('.sheetsmith-compendium-editor-row') ?? found.firstElementChild ?? found;
		if (first.getBoundingClientRect().bottom <= top + scroller.clientHeight) return;
		scroller.scrollTop += found.getBoundingClientRect().top - top - searching.getBoundingClientRect().height;
	}

	/* --- The rows ----------------------------------------------------------------------- */

	/** The entries the filters leave, by name. */
	private matching({ system }: OpenSystem, { id }: CompendiumKind): readonly CompendiumEntry[] {
		const { search, book, replaced } = this.host.settings;
		const words = searchWords(search);
		return system.entries
			.filter(
				(entry) =>
					entry.kind === id &&
					(replaced || !isReplaced(system, entry.tie)) &&
					(book === '' || tieKey(entry.tie).startsWith(`${book}/`)) &&
					answersSearch(folded(entry.name), words),
			)
			.sort(byNameThenBook);
	}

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
		const { opened, found, into, host } = this;
		const { settings } = host;
		const kind = opened === null ? null : kindShown(opened.system, settings);
		if (opened === null || kind === null || found === null) return;
		const had = found.contains(into.ownerDocument.activeElement) ? focusedKey(into) : null;
		const { system } = opened;
		this.waiting = this.waitingNow();
		found.empty();
		const matching = this.matching(opened, kind);
		const page = matching.slice(0, settings.pages * PAGE);
		this.keepPlace();
		this.rows = page.map(({ tie }) => keyOf({ page: 'entry', tie }));
		const said = matching.length === 0 ? this.drawNothing(system, kind) : page.length < matching.length ? `Showing ${grouped(page.length)} of ${grouped(matching.length)}` : countOf(matching.length, kind.name);
		if (this.status.textContent !== said) this.status.setText(said);
		if (matching.length > 0) {
			const list = found.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows', attr: { 'aria-label': pluralOf(kind.name) } });
			const waiting = this.waitingTies();
			for (const { tie, name, book } of page) {
				const button = list.createEl('li').createEl('button', { cls: 'sheetsmith-compendium-editor-row', attr: { type: 'button' } });
				button.dataset.key = keyOf({ page: 'entry', tie });
				button.createSpan({ cls: 'sheetsmith-compendium-editor-row-name', text: name });
				button.createSpan({
					cls: 'sheetsmith-compendium-editor-row-detail',
					text: [book, ...(isReplaced(system, tie) ? ['Replaced'] : []), ...(waiting.has(tieKey(tie)) ? ['Not saved'] : [])].join(' · '),
				});
				button.addEventListener('click', () => host.open({ page: 'entry', tie }));
			}
			const foot = found.createDiv('sheetsmith-compendium-editor-foot');
			foot.createSpan({ text: said });
			const left = matching.length - page.length;
			if (left > 0) {
				drawButton(foot, `Show ${Math.min(left, PAGE)} more`, () => {
					settings.pages++;
					this.drawRows();
					const next = this.rows[page.length];
					if (next !== undefined) focusKey(into, next);
				}).dataset.key = 'more';
			}
		}
		if (had !== null && !focusKey(into, had)) this.search?.focus();
	}

	/** Hold where the open entry's row is, before the rows are drawn anew. */
	private keepPlace(): void {
		const key = keyOf(this.host.shown());
		const at = this.rows.indexOf(key);
		if (at !== -1) this.left = { key, at };
	}

	/** Why the list is empty, and what to do. Answers the sentence. */
	private drawNothing({ name, books, entries }: CompendiumSystem, kind: CompendiumKind): string {
		const { found, host: { settings: { book } } } = this;
		if (found === null) return '';
		const none = found.createDiv('sheetsmith-compendium-editor-none');
		const any = entries.some((entry) => entry.kind === kind.id);
		// A book that holds none of the kind has nothing a search could find.
		const empty = any && book !== '' && !entries.some((entry) => entry.kind === kind.id && tieKey(entry.tie).startsWith(`${book}/`));
		const where = empty ? (books.find(({ id }) => tieKey(id) === book)?.name ?? book) : name;
		const said = any && !empty ? `No ${pluralInSentence(kind.name)} match.` : `${where} has no ${pluralInSentence(kind.name)} yet.`;
		none.createEl('p', { text: said });
		const buttons = none.createDiv('sheetsmith-compendium-editor-buttons');
		if (any) drawButton(buttons, 'Clear filters', () => this.clear()).dataset.key = 'clear';
		this.drawNew(buttons, kind).dataset.key = 'new-again';
		return said;
	}

	/** Arrows move between rows, and up out of the first to the search. Enter is a button's own. */
	private onRowKey(event: KeyboardEvent): void {
		if (event.metaKey || event.ctrlKey || event.altKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
		const rows = Array.from(this.found?.querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-row') ?? []);
		const at = rows.indexOf(event.target as HTMLElement);
		if (at === -1) return;
		event.preventDefault();
		if (event.key === 'ArrowUp' && at === 0) this.search?.focus();
		else rows[at + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
	}
}
