/*
 * The compendium picker's filters: a button for each, the checkboxes under it, the
 * count with **Clear**, and the way they fold behind one button in a narrow window
 * (`docs/features/compendium.md`, **The filters**).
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

import { Modal, Scope, setIcon } from 'obsidian';
import { series } from './parse/spelled';
import { drawEntryCheck } from './ui/entry-check';
import { countOf, grouped } from './ui/noun-in-sentence';

/** A filter's button names this many of its values and counts the rest. */
const NAMED = 2;
/** The checkboxes keep this far from the window's edge. */
const EDGE = 8;

export interface FilterOf {
	label: string;
	/** Each value, as a reader is offered it. */
	options: readonly string[];
	/** Those ticked as the picker opens. */
	start?: readonly string[];
}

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

/** One filter, and what it is drawn as. */
interface Filter {
	label: string;
	options: readonly string[];
	ticked: Set<string>;
	holder: HTMLElement;
	button: HTMLButtonElement;
	words: HTMLElement;
	list: HTMLElement;
	boxes: HTMLInputElement[];
}

/** `Level`, `Level: 1st, 2nd`, or `Level: 1st, 2nd and 3 more`. */
export function filterWords(label: string, ticked: readonly string[]): string {
	if (ticked.length === 0) return label;
	const rest = ticked.length - NAMED;
	const named = ticked.slice(0, NAMED).join(', ');
	return `${label}: ${rest > 0 ? series([named, `${grouped(rest)} more`]) : named}`;
}

export class PickerFilters {
	readonly el: HTMLElement;
	private readonly filters: readonly Filter[];
	private readonly toggle: HTMLButtonElement;
	private readonly total: HTMLElement;
	private readonly clearButton: HTMLButtonElement;
	private readonly back: HTMLButtonElement;
	private open: Filter | null = null;
	/** Whether a narrow window shows these in place of the list. */
	private filling = false;
	/** What takes Escape while anything here is open. */
	private scope: Scope | null = null;
	/** Whether the last thing heard was a press, whose own target decides what closes. */
	private pressing = false;

	constructor(
		private readonly host: FiltersHost,
		filters: readonly FilterOf[],
	) {
		const { head, into, id } = host;
		this.toggle = head.createEl('button', 'sheetsmith-compendium-picker-filter-toggle');
		this.toggle.addEventListener('click', () => this.fill(!this.filling));
		this.el = into.createDiv('sheetsmith-compendium-picker-filters');
		this.el.id = `${id}-filters`;
		this.toggle.setAttribute('aria-controls', this.el.id);
		const each = this.el.createDiv('sheetsmith-compendium-picker-filter-set');
		this.filters = filters.map((filter, at) => this.draw(each, filter, `${id}-filter-${at}`));
		const ends = this.el.createDiv('sheetsmith-compendium-picker-filter-ends');
		this.total = ends.createSpan('sheetsmith-compendium-picker-total');
		this.clearButton = ends.createEl('button', { cls: 'sheetsmith-compendium-picker-clear', text: 'Clear' });
		this.clearButton.addEventListener('click', () => host.clear());
		this.back = ends.createEl('button', 'mod-cta sheetsmith-compendium-picker-back');
		this.back.addEventListener('click', () => {
			this.fill(false);
			this.toggle.focus();
		});
		// Focus that moves on by a key closes the checkboxes behind it. A press says for
		// itself: in a narrow window closing at once would move what is being pressed.
		this.el.addEventListener('focusout', ({ relatedTarget: to }) => {
			if (this.open === null || this.pressing || to === null) return;
			if (!this.open.holder.contains(to as Node)) this.close();
		});
		this.el.addEventListener('keydown', () => (this.pressing = false));
		this.paint();
	}

	/** Whether any filter is set. */
	get set(): boolean {
		return this.filters.some(({ ticked }) => ticked.size > 0);
	}

	/** Whether an entry is left, by its words for each filter in their order. */
	keeps(facets: readonly (readonly string[])[]): boolean {
		return this.filters.every(({ ticked }, at) => ticked.size === 0 || (facets[at] ?? []).some((word) => ticked.has(word)));
	}

	/** Untick everything, and say nothing of it. */
	empty(): void {
		for (const { ticked, boxes } of this.filters) {
			ticked.clear();
			for (const box of boxes) box.checked = false;
		}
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
		this.close();
		this.fill(false);
	}

	private draw(into: HTMLElement, { label, options, start = [] }: FilterOf, id: string): Filter {
		const holder = into.createDiv('sheetsmith-compendium-picker-filter');
		const button = holder.createEl('button', 'sheetsmith-compendium-picker-filter-button');
		button.setAttribute('aria-expanded', 'false');
		button.setAttribute('aria-controls', id);
		const words = button.createSpan('sheetsmith-compendium-picker-filter-words');
		const arrow = button.createSpan({ cls: 'sheetsmith-compendium-picker-filter-arrow', attr: { 'aria-hidden': 'true' } });
		setIcon(arrow, 'chevron-down');
		const list = holder.createDiv({ cls: 'sheetsmith-compendium-picker-options', attr: { role: 'group', 'aria-label': label } });
		list.id = id;
		list.hidden = true;
		const filter: Filter = { label, options, ticked: new Set(start), holder, button, words, list, boxes: [] };
		button.addEventListener('click', () => {
			if (this.open === filter) this.close(true);
			else this.show(filter);
		});
		list.addEventListener('keydown', (event) => this.onKey(event, filter));
		return filter;
	}

	/** A checkbox for each value, drawn the first time they are asked for. */
	private drawOptions(filter: Filter): void {
		if (filter.boxes.length > 0) return;
		for (const option of filter.options) {
			const { el, box } = drawEntryCheck(filter.list, 'sheetsmith-compendium-picker-option');
			el.createSpan({ text: option });
			box.checked = filter.ticked.has(option);
			box.addEventListener('change', () => {
				if (box.checked) filter.ticked.add(option);
				else filter.ticked.delete(option);
				this.paint();
				this.host.changed();
			});
			filter.boxes.push(box);
		}
	}

	private paint(): void {
		for (const { label, options, ticked, holder, words } of this.filters) {
			words.setText(filterWords(label, options.filter((option) => ticked.has(option))));
			holder.toggleClass('sheetsmith-compendium-picker-set', ticked.size > 0);
		}
		const count = this.filters.filter(({ ticked }) => ticked.size > 0).length;
		this.toggle.setText(count === 0 ? 'Filter' : `Filter (${count})`);
		this.toggle.setAttribute('aria-expanded', String(this.filling));
	}

	private show(filter: Filter): void {
		this.close();
		this.open = filter;
		this.drawOptions(filter);
		filter.list.hidden = false;
		filter.button.setAttribute('aria-expanded', 'true');
		this.place(filter);
		this.el.ownerDocument.addEventListener('pointerdown', this.onPress, true);
		this.takeEscape();
		(filter.boxes.find((box) => box.checked) ?? filter.boxes[0])?.focus();
	}

	/**
	 * Under its button as that is now. Measured once, so the checkboxes stay where they
	 * opened while the button's words grow. A narrow window's stylesheet reads none of it.
	 */
	private place({ button, list }: Filter): void {
		const [from, at, window] = [this.el, button, this.host.modal.modalEl].map((el) => el.getBoundingClientRect());
		if (from === undefined || at === undefined || window === undefined) return;
		const left = Math.max(0, Math.min(at.left - from.left, from.width - list.offsetWidth));
		list.style.setProperty('--sheetsmith-picker-options-left', `${left}px`);
		list.style.setProperty('--sheetsmith-picker-options-top', `${at.bottom - from.top}px`);
		list.style.setProperty('--sheetsmith-picker-options-room', `${Math.max(0, window.bottom - at.bottom - EDGE)}px`);
	}

	private close(back = false): void {
		const { open } = this;
		if (open === null) return;
		this.open = null;
		this.el.ownerDocument.removeEventListener('pointerdown', this.onPress, true);
		// Before the list goes, since focus in it would go with it.
		if (back) open.button.focus();
		open.list.hidden = true;
		open.button.setAttribute('aria-expanded', 'false');
		this.takeEscape();
	}

	/** A press outside the open checkboxes closes them. One on a filter's button is that button's to answer. */
	private readonly onPress = ({ target }: Event): void => {
		this.pressing = true;
		const on = target as Node;
		if (this.open?.holder.contains(on) === true || this.filters.some(({ button }) => button.contains(on))) return;
		this.close();
	};

	private onKey(event: KeyboardEvent, { boxes }: Filter): void {
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
		if (step === 0 || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		boxes[boxes.indexOf(event.target as HTMLInputElement) + step]?.focus();
	}

	/** Put these in place of a narrow window's list, or give it back. */
	private fill(on: boolean): void {
		this.close();
		this.filling = on;
		this.host.modal.modalEl.toggleClass('sheetsmith-compendium-picker-filtering', on);
		this.paint();
		this.takeEscape();
	}

	/** Take Escape while something here is open, one thing at a time, and give it back after. */
	private takeEscape(): void {
		const { modal } = this.host;
		const needed = this.open !== null || this.filling;
		if (needed && this.scope === null) {
			this.scope = new Scope(modal.scope);
			this.scope.register([], 'Escape', () => {
				if (this.open !== null) this.close(true);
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
