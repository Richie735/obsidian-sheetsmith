/*
 * What the compendium picker puts round its filters: the count with **Clear**, and
 * the way they fold behind one button in a narrow window
 * (`docs/features/compendium.md`, **The filters**). The buttons and their checkboxes
 * are `compendium-filters.ts`, which the compendium editor shares.
 *
 * **One set of filters, and the stylesheet decides where it lies**: a row over the
 * list, or in place of the list and the bar. Nothing here measures the window. What
 * a narrow one adds, **Filter** and the button back to the list, is drawn always and
 * hidden where there is room.
 *
 * **The checkboxes are in the window and not `ui/anchored-panel.ts`**, whose Escape
 * listens on the document. The app's keymap hears a key before that, and its own
 * Escape would close the picker, so what is open here takes the key by a scope.
 */

import { Modal, Scope } from 'obsidian';
import { CompendiumFilters, FilterOf } from './compendium-filters';
import { countOf, grouped } from './ui/noun-in-sentence';

export interface FiltersHost {
	modal: Modal;
	/** The line Search is on, which **Filter** joins. */
	head: HTMLElement;
	into: HTMLElement;
	/** Tells one picker's ids from the next one's. */
	id: string;
	noun: string;
	/** A value was ticked, or everything was emptied. */
	changed: () => void;
	/** Empty the search too, and put the reader in it. */
	clear: () => void;
}

export class PickerFilters {
	readonly el: HTMLElement;
	private readonly filters: CompendiumFilters;
	private readonly toggle: HTMLButtonElement;
	private readonly total: HTMLElement;
	private readonly clearButton: HTMLButtonElement;
	private readonly back: HTMLButtonElement;
	/** Whether a narrow window shows these in place of the list. */
	private filling = false;
	/** What takes Escape while anything here is open. */
	private scope: Scope | null = null;

	constructor(
		private readonly host: FiltersHost,
		filters: readonly FilterOf[],
	) {
		const { modal, head, into, id } = host;
		this.toggle = head.createEl('button', 'sheetsmith-compendium-picker-filter-toggle');
		this.toggle.addEventListener('click', () => this.fill(!this.filling));
		this.el = into.createDiv('sheetsmith-compendium-picker-filters');
		this.el.id = `${id}-filters`;
		this.toggle.setAttribute('aria-controls', this.el.id);
		this.filters = new CompendiumFilters(
			{
				into: this.el.createDiv('sheetsmith-compendium-picker-filter-set'),
				around: this.el,
				within: modal.modalEl,
				across: this.el,
				id,
				prefix: 'sheetsmith-compendium-picker-',
				arrow: true,
				closesOutside: () => true,
				changed: () => {
					this.paint();
					host.changed();
				},
				toggled: () => this.takeEscape(),
			},
			filters,
		);
		const ends = this.el.createDiv('sheetsmith-compendium-picker-filter-ends');
		this.total = ends.createSpan('sheetsmith-compendium-picker-total');
		this.clearButton = ends.createEl('button', { cls: 'sheetsmith-compendium-picker-clear', text: 'Clear' });
		this.clearButton.addEventListener('click', () => host.clear());
		this.back = ends.createEl('button', 'mod-cta sheetsmith-compendium-picker-back');
		this.back.addEventListener('click', () => {
			this.fill(false);
			this.toggle.focus();
		});
		this.paint();
	}

	/** Whether any filter is set. */
	get set(): boolean {
		return this.filters.count > 0;
	}

	/** Whether an entry is left, by its words for each filter in their order. */
	keeps(facets: readonly (readonly string[])[]): boolean {
		return this.filters.keeps(facets);
	}

	/** Untick everything, and say nothing of it. */
	empty(): void {
		this.filters.empty();
		this.paint();
	}

	/** Say how many are left of how many, and whether there is anything to clear. */
	say(left: number, all: number, clears: boolean): string {
		const { noun } = this.host;
		this.total.setText(left === all ? countOf(all, noun) : `${grouped(left)} of ${grouped(all)}`);
		this.clearButton.hidden = !clears;
		this.back.setText(`Show ${countOf(left, noun)}`);
		return left === all ? countOf(all, noun) : `${grouped(left)} of ${countOf(all, noun)}`;
	}

	/** Close whatever is open, as the picker itself closes. */
	shut(): void {
		this.fill(false);
	}

	private paint(): void {
		const { count } = this.filters;
		this.toggle.setText(count === 0 ? 'Filter' : `Filter (${count})`);
		this.toggle.setAttribute('aria-expanded', String(this.filling));
	}

	/** Put these in place of a narrow window's list, or give it back. */
	private fill(on: boolean): void {
		this.filters.close();
		this.filling = on;
		this.host.modal.modalEl.toggleClass('sheetsmith-compendium-picker-filtering', on);
		this.paint();
		this.takeEscape();
	}

	/** Take Escape while something here is open, one thing at a time, and give it back after. */
	private takeEscape(): void {
		const { modal } = this.host;
		const needed = this.filters.opened || this.filling;
		if (needed && this.scope === null) {
			this.scope = new Scope(modal.scope);
			this.scope.register([], 'Escape', () => {
				if (this.filters.opened) this.filters.close(true);
				else {
					this.fill(false);
					// A window widened since shows no **Filter** and nothing left to close but itself.
					if (getComputedStyle(this.toggle).display === 'none') modal.close();
					else this.toggle.focus();
				}
				return false;
			});
			modal.app.keymap.pushScope(this.scope);
		} else if (!needed && this.scope !== null) {
			modal.app.keymap.popScope(this.scope);
			this.scope = null;
		}
	}
}
