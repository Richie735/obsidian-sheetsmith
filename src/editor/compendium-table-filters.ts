/*
 * What filters the compendium editor's table, and what sorts it where a column has no
 * heading (`docs/features/compendium-editor-layout.md`, **Filter buttons**): a button
 * for each field the kind's author marked **Offer as a filter**, then **Book**, **Sort
 * by** and **Show replaced entries**.
 *
 * **One set of them, and the stylesheet decides where it lies**: beside the search or
 * under it on a wide tab, and behind **Filter** on a narrow one, which is drawn always
 * and hidden where there is room. The same for **Sort by**, by the widths that show the
 * columns.
 *
 * What is ticked is kept in the table's settings, which outlive this: it is drawn anew
 * whenever the files change.
 */

import { CompendiumFilters, FilterOf } from '../compendium-filters';
import { TEXT } from '../en';
import { drawEntryCheck } from '../ui/entry-check';
import { drawSelectFace } from '../ui/select-face';
import type { TableSettings } from './compendium-entry-table';
import { drawButton } from './compendium-page';

const PREFIX = 'sheetsmith-compendium-editor-';
/** What finds the button of **Book**. No field's id has a `/` in it. */
const BOOK_FILTER = 'filter /book';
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
	private readonly toggle: HTMLButtonElement;
	private readonly sort: HTMLSelectElement;
	private readonly replaced: HTMLInputElement | null;
	/** How the tab was as a list opened, or as that was last laid. */
	private was = { narrow: false, width: 0 };

	constructor(
		private readonly host: TableFiltersHost,
		{ fields, books, sorts, sort, sortedOut, replaces }: TableFiltersOf,
	) {
		const { row, into, scroller, id, settings } = host;
		this.toggle = drawButton(row, 'Filter', () => this.fold(!settings.filtering));
		this.toggle.addClass('sheetsmith-compendium-editor-on-narrow');
		this.toggle.dataset.key = 'filter';
		this.toggle.setAttribute('aria-controls', `${id}-filters`);
		this.el = into.createDiv({ cls: 'sheetsmith-compendium-editor-filters', attr: { id: `${id}-filters` } });
		// With a name alone to sort by and nothing to filter by, a wide tab has nothing here.
		if (fields.length === 0 && books === null) this.el.addClass('sheetsmith-compendium-editor-on-narrow');
		this.filters = new CompendiumFilters(
			{
				into: this.el,
				around: this.el,
				within: scroller,
				across: into,
				scrolls: scroller,
				id,
				prefix: PREFIX,
				arrow: false,
				holds: () => !host.narrow(),
				closesOutside: () => !host.narrow(),
				changed: () => this.onTick(fields.map((one) => one.id)),
				toggled: () => this.onToggle(),
			},
			[
				...fields.map(({ id: field, label, options }): FilterOf => ({ label, options, start: settings.fields.get(field) ?? [], key: `filter ${field}` })),
				...(books === null
					? []
					: [{ label: 'Book', options: books.map(([book]) => book), start: settings.books, said: (book: string) => new Map(books).get(book) ?? book, key: BOOK_FILTER }]),
			],
		);
		// Heard here, since a tab has no window whose own Escape would close it.
		this.el.addEventListener('keydown', (event) => {
			if (event.key !== 'Escape' || event.isComposing || !this.filters.opened) return;
			event.preventDefault();
			event.stopPropagation();
			this.filters.close(true);
		});
		this.sort = this.drawSort(sorts, sort, sortedOut);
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

	/** Close an open list, with whoever is in it on its button: what follows may draw all of this anew. */
	close(): void {
		const { activeElement } = this.el.ownerDocument;
		this.filters.close(this.el.contains(activeElement) && activeElement?.closest(`.${PREFIX}options`) != null);
	}

	/** The tab has another size, and an open list goes with its button. */
	resized(): void {
		const { filters, was, host: { scroller, narrow, laid, settings } } = this;
		if (!filters.opened) return;
		if (narrow() !== was.narrow) {
			const { activeElement, body } = this.el.ownerDocument;
			// The browser may have let go of the focus already, with the box it was on.
			const lost = activeElement === null || activeElement === body || this.el.contains(activeElement);
			this.close();
			// Its button is out of sight now, behind **Filter**.
			if (lost && narrow() && !settings.filtering) this.toggle.focus();
			return;
		}
		filters.lay(scroller.clientWidth !== was.width);
		was.width = scroller.clientWidth;
		laid();
	}

	private drawSort(sorts: TableFiltersOf['sorts'], sort: string, sortedOut: string): HTMLSelectElement {
		const id = `${this.host.id}-sort`;
		const holder = this.el.createDiv('sheetsmith-compendium-editor-sort');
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
		const { filters, host: { into, scroller, narrow, laid } } = this;
		if (filters.opened) {
			this.was = { narrow: narrow(), width: scroller.clientWidth };
			return;
		}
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
		const { toggle, el, filters: { count }, host: { settings: { filtering } } } = this;
		el.toggleClass('sheetsmith-compendium-editor-filtering', filtering);
		toggle.setAttribute('aria-expanded', String(filtering));
		toggle.setText(filtering || count === 0 ? 'Filter' : `Filter (${count})`);
	}
}
