/*
 * What filters the compendium editor's table, and what sorts it where a column has no
 * heading (`docs/features/compendium-editor-layout.md`, **Filter buttons**): a button
 * for each field the kind's author marked **Show as a column and filter**, then **Book**,
 * **Sort by** and **Show replaced entries**.
 *
 * **From five filters on, only the first three are in the row on a wide tab**, and the
 * rest are behind **More** with **Sort by** (`compendium-more-panel.ts`). It goes by their
 * number alone, so no button moves in or out of there while the kind is as it is.
 *
 * **One set of them, and the stylesheet decides where it lies**: beside the search or
 * under it on a wide tab, and behind **Filter** on a narrow one, which is drawn always
 * and hidden where there is room. The same for **Sort by**, by the widths that show the
 * columns.
 *
 * **What a button says goes by that too**: how many values it has ticked in the row of a
 * wide tab, and which ones where it has a line of its own, while its list is closed. The
 * stylesheet's one answer to whether the tab is narrow is asked each time (`inRow`), and again as the tab turns.
 *
 * What is ticked is kept in the table's settings, which outlive this: it is drawn anew
 * whenever the files change.
 */

import { CompendiumFilters, countWords, FilterOf } from '../compendium-filters';
import { TEXT } from '../en';
import { drawEntryCheck } from '../ui/entry-check';
import { drawSelectFace } from '../ui/select-face';
import type { TableSettings } from './compendium-entry-table';
import { MorePanel } from './compendium-more-panel';
import { drawButton } from './compendium-page';

const PREFIX = 'sheetsmith-compendium-editor-';
/** What finds the button of **Book**. No field's id has a `/` in it. */
const BOOK_FILTER = 'filter /book';
/** The most filters that are all in the row of a wide tab, and how many are where there are more. */
const IN_ROW = 4;
const FIRST = 3;
/** The least height of the table while a list is open over it, so that what is scrolled to stays. */
const HELD = '--sheetsmith-compendium-held';

export interface TableFiltersHost {
	/** The row Search is on, which **Filter** joins. */
	row: HTMLElement;
	/** What holds the search, these and the table, and is as wide as that. */
	into: HTMLElement;
	scroller: HTMLElement;
	/** Tells these ids from another table's. */
	id: string;
	settings: TableSettings;
	narrow: () => boolean;
	/** A value was ticked, and the settings have it. It scrolls nothing. */
	changed: () => void;
	/** The buttons may lie on other lines than they did. */
	laid: () => void;
	/** By the value of the menu. */
	sortBy: (value: string) => void;
	showReplaced: (on: boolean) => void;
}

export interface TableFiltersOf {
	/** Each field, by its id, with the values the entries hold. */
	fields: readonly (Pick<FilterOf, 'label' | 'options'> & { id: string })[];
	/** Every book by its id folded and what it is called, or null where the table is of one. */
	books: readonly (readonly [id: string, name: string])[] | null;
	/** What it can be sorted by, and is. */
	sorts: readonly (readonly [value: string, text: string])[];
	sort: string;
	/** What hides **Sort by** where every column has a heading. Empty where one never has. */
	sortedOut: string;
	/** Whether there is anything replaced to show. */
	replaces: boolean;
}

export class TableFilters {
	readonly el: HTMLElement;
	private readonly filters: CompendiumFilters;
	/** What is behind **More**, or null where all are in the row. */
	private readonly more: MorePanel | null;
	private readonly toggle: HTMLButtonElement;
	private readonly sort: HTMLSelectElement;
	private readonly replaced: HTMLInputElement | null;
	/** What in here has the focus, or had it as the stylesheet put it out of sight. */
	private last: HTMLElement | null = null;
	/** Whether the tab was narrow as something opened, or as it last had another size. */
	private wasNarrow: boolean;

	constructor(
		private readonly host: TableFiltersHost,
		{ fields, books, sorts, sort, sortedOut, replaces }: TableFiltersOf,
	) {
		const { row, into, scroller, id, settings } = host;
		this.toggle = drawButton(row, 'Filter', () => this.fold(!settings.filtering), 'sheetsmith-compendium-editor-on-narrow sheetsmith-compendium-editor-filter-toggle');
		this.toggle.dataset.key = 'filter';
		this.toggle.setAttribute('aria-controls', `${id}-filters`);
		this.el = into.createDiv({ cls: 'sheetsmith-compendium-editor-filters', attr: { id: `${id}-filters` } });
		// With a name alone to sort by and nothing to filter by, a wide tab has nothing here.
		if (fields.length === 0 && books === null) this.el.addClass('sheetsmith-compendium-editor-on-narrow');
		this.wasNarrow = host.narrow();
		const all: FilterOf[] = [
			...fields.map(({ id: field, label, options }): FilterOf => ({ label, options, start: settings.fields.get(field) ?? [], key: `filter ${field}` })),
			...(books === null
				? []
				: [{ label: 'Book', options: books.map(([book]) => book), start: settings.books, said: (book: string) => new Map(books).get(book) ?? book, key: BOOK_FILTER }]),
		];
		const laid = { around: this.el, within: scroller, across: into, id };
		this.more = all.length <= IN_ROW ? null : new MorePanel({ ...laid, most: all.length - FIRST, closeList: () => this.filters.close(), toggled: () => this.onToggle() });
		const behind = this.more?.el;
		this.filters = new CompendiumFilters(
			{
				...laid,
				into: this.el,
				prefix: PREFIX,
				arrow: true,
				inRow: () => !host.narrow(),
				closesOutside: () => !host.narrow(),
				changed: () => this.onTick(fields.map((one) => one.id)),
				opens: (inPlace) => {
					if (!inPlace) this.more?.close();
				},
				toggled: () => this.onToggle(),
			},
			behind === undefined ? all : all.map((filter, at) => (at < FIRST ? filter : { ...filter, into: behind })),
		);
		this.more?.putLast();
		// Heard here, since a tab has no window whose own Escape would close it.
		this.el.addEventListener('keydown', (event) => {
			const open = this.filters.opened ? this.filters : this.more?.opened === true ? this.more : null;
			if (event.key !== 'Escape' || event.isComposing || open === null) return;
			event.preventDefault();
			event.stopPropagation();
			open.close(true);
		});
		this.el.addEventListener('focusin', ({ target }) => (this.last = target as HTMLElement));
		// Nothing says why the focus left. It was let go of where what had it is not drawn anymore, and went elsewhere on its own where that is.
		this.el.addEventListener('focusout', () => {
			if (this.last !== null && this.last.getClientRects().length > 0) this.last = null;
		});
		this.sort = this.drawSort(behind ?? this.el, sorts, sort, sortedOut);
		this.replaced = replaces ? this.drawReplaced() : null;
		this.paint();
	}

	/** Whether an entry is left, by its values for each field and then its book. */
	keeps(facets: readonly (readonly string[])[]): boolean {
		return this.filters.keeps(facets);
	}

	/** Say what the table is sorted by now. */
	showSort(value: string): void {
		this.sort.value = value;
		drawSelectFace(this.sort);
	}

	/** Say whether what is replaced is shown. */
	showReplaced(on: boolean): void {
		if (this.replaced !== null) this.replaced.checked = on;
	}

	/** Close what is open, with whoever is in it on its button: what follows may draw all of this anew. */
	close(): void {
		const { activeElement } = this.el.ownerDocument;
		this.more?.close(this.more.contains(activeElement));
		this.filters.close(this.el.contains(activeElement) && activeElement?.closest(`.${PREFIX}options`) != null);
	}

	/** The tab has another size, and what is open goes with its button. */
	resized(): void {
		const { filters, more, host: { narrow, laid } } = this;
		if (narrow() !== this.wasNarrow) {
			this.wasNarrow = narrow();
			this.turned();
			return;
		}
		if (!filters.opened && more?.opened !== true) return;
		filters.lay();
		more?.lay();
		laid();
	}

	/**
	 * The tab turned narrow, or wide: what is open closes, and focus on what is out of
	 * sight now goes to what leads there. That is **Filter** on a narrow tab, and **More**
	 * on a wide one. The buttons say what they do at this width.
	 */
	private turned(): void {
		const { filters, more, toggle, wasNarrow, host: { settings } } = this;
		const { activeElement, body } = this.el.ownerDocument;
		// The stylesheet is ahead of this, so the browser may have let go of the focus already, with what it was on.
		const nowhere = activeElement === null || activeElement === body;
		const on = nowhere ? this.last : activeElement;
		// Answered for here, once. What takes the focus under this says so itself.
		if (nowhere) this.last = null;
		const lost = nowhere && on !== null && (filters.opened || more?.opened === true);
		const behind = more !== null && (more.contains(on) || (lost && (more.opened || filters.openedInPlace)));
		const mine = lost || this.el.contains(on);
		this.close();
		filters.paint();
		if (!mine) return;
		if (wasNarrow) {
			if (behind || !settings.filtering) toggle.focus();
		} else if (behind) more.button.focus();
	}

	private drawSort(into: HTMLElement, sorts: TableFiltersOf['sorts'], sort: string, sortedOut: string): HTMLSelectElement {
		const id = `${this.host.id}-sort`;
		const holder = into.createDiv('sheetsmith-compendium-editor-sort');
		if (sortedOut !== '') holder.addClass(sortedOut);
		holder.createEl('label', { text: 'Sort by', attr: { for: id } });
		const select = holder.createEl('select', { cls: 'dropdown', attr: { id, 'data-key': 'menu sort' } });
		for (const [value, text] of sorts) select.createEl('option', { value, text });
		select.value = sort;
		drawSelectFace(select);
		select.addEventListener('change', () => this.host.sortBy(select.value));
		return select;
	}

	/** On a narrow tab only: on a wide one the line over the table has the way. */
	private drawReplaced(): HTMLInputElement {
		const { host } = this;
		const { el, box } = drawEntryCheck(this.el, 'sheetsmith-compendium-editor-switch');
		el.addClass('sheetsmith-compendium-editor-on-narrow');
		box.dataset.key = 'replaced';
		box.checked = host.settings.replaced;
		el.createSpan({ text: TEXT.showReplacedEntries });
		box.addEventListener('change', () => host.showReplaced(box.checked));
		return box;
	}

	private onTick(fields: readonly string[]): void {
		const { host } = this;
		const { settings, into, scroller } = host;
		const { ticked } = this.filters;
		settings.fields.clear();
		fields.forEach((field, at) => {
			const values = ticked[at] ?? [];
			if (values.length > 0) settings.fields.set(field, values);
		});
		settings.books = ticked[fields.length] ?? [];
		this.paint();
		// On a wide tab the table goes to its top, and no further: over that is the head, which would push the search and the open list down.
		const over = into.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		const at = host.narrow() ? scroller.scrollTop : Math.min(scroller.scrollTop, Math.ceil(scroller.scrollTop + over));
		// Fewer rows may leave less than was scrolled past, and the box that was pressed would go down with the rest.
		into.style.setProperty(HELD, `${Math.max(0, scroller.clientHeight - over + at - scroller.scrollTop)}px`);
		host.changed();
		if (!host.narrow()) scroller.scrollTop = at;
	}

	private onToggle(): void {
		const { filters, more, host: { into, narrow, laid } } = this;
		if (filters.opened || more?.holds === true) {
			this.wasNarrow = narrow();
			return;
		}
		// What closed took the focus out of sight itself, so where it is not back by now it was let go of.
		if (this.last !== this.el.ownerDocument.activeElement) this.last = null;
		into.style.removeProperty(HELD);
		laid();
	}

	/** Put these in sight on a narrow tab, or away. */
	private fold(filtering: boolean): void {
		this.filters.close();
		this.host.settings.filtering = filtering;
		this.paint();
	}

	/** Whether they are in sight on a narrow tab, and with them away, how many are set. */
	private paint(): void {
		const { toggle, el, more, filters: { count, ticked }, host: { settings: { filtering } } } = this;
		el.toggleClass('sheetsmith-compendium-editor-filtering', filtering);
		toggle.setAttribute('aria-expanded', String(filtering));
		toggle.setText(countWords('Filter', filtering ? 0 : count));
		toggle.toggleClass('sheetsmith-compendium-editor-set', count > 0);
		more?.say(ticked.slice(FIRST).filter((values) => values.length > 0).length);
	}
}
