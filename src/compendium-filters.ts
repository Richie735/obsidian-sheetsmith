/*
 * Filters that take several values, as the compendium picker and the compendium
 * editor both draw them: a button for each, the checkboxes it opens, and which
 * entries they leave (`docs/features/compendium.md`, **The filters**).
 *
 * **What is around them is whoever's they are**: how they fold in a narrow place, the
 * count, what empties them, and Escape. The picker is a window whose own Escape has to
 * be held off by a scope, and the editor is a tab with nothing to close.
 */

import { setIcon } from 'obsidian';
import { hearPresses, onPressEnd } from './interaction/press-outside';
import { series } from './parse/spelled';
import { drawEntryCheck } from './ui/entry-check';
import { grouped } from './ui/noun-in-sentence';

/** A filter's button names this many of its values and counts the rest, and so does a sentence about them. */
export const NAMED = 2;
/** The checkboxes keep this far from the edge of what they must stay inside. */
const EDGE = 8;
/** Where a list is laid and how high it may be, for the stylesheet. */
const LEFT = '--sheetsmith-picker-options-left';
const TOP = '--sheetsmith-picker-options-top';
const ROOM = '--sheetsmith-picker-options-room';

export interface FilterOf {
	label: string;
	/** Each value, in the order a reader is offered them. */
	options: readonly string[];
	/** Those ticked from the start. */
	start?: readonly string[];
	/** What a value reads as, where that is not the value itself. */
	said?: (value: string) => string;
	/** What finds its button again, once all of this is drawn anew. */
	key?: string;
	/**
	 * Where it is drawn, where that is not with the rest: something that opens itself, over
	 * whatever is under it. **Its list is laid in place there** at every width, and stays
	 * open as a press or the focus goes elsewhere, since closing it would move what is in
	 * there from under them. Whoever's that is closes both.
	 */
	into?: HTMLElement;
}

export interface CompendiumFiltersHost {
	/** What the buttons are drawn into. */
	into: HTMLElement;
	/** The positioned element a list is laid from, which holds `into` or is it. */
	around: HTMLElement;
	/** What a list must end above the foot of. */
	within: HTMLElement;
	/** What a list may not go past the sides of. */
	across: HTMLElement;
	/**
	 * Whether the buttons are in a row with their lists over what is under it, asked each
	 * time. Where it is given, **no tick changes the size of a button**: one in the row says
	 * how many values it has ticked, and so does any other while its list is open. Which
	 * they are is then in its name, that the app also shows under a resting mouse. Its
	 * `data-longest` is the most it can count, for a stylesheet to keep room for. One that
	 * has a line of its own says its values once its list closes. And a press that closes a
	 * list of the row is over before `toggled` lets go of what is around it. Without this a
	 * button says its values always and grows.
	 */
	inRow?: () => boolean;
	/** Tells these ids from any others in the document. */
	id: string;
	/** What every class here starts with, so each place keeps its own rules. */
	prefix: string;
	/** Whether a button has an arrow after its words. */
	arrow: boolean;
	/** Whether a press or a focus outside an open list closes it, asked each time. */
	closesOutside: () => boolean;
	/** A value was ticked or unticked, and the buttons already say so. */
	changed: () => void;
	/** A list is about to open: in place where its filter was given one of its own, or under its button. */
	opens?: (inPlace: boolean) => void;
	/** A list opened, or closed with its button let go. */
	toggled: () => void;
}

/** One filter, and what it is drawn as. */
interface Filter {
	label: string;
	options: readonly string[];
	said: (value: string) => string;
	ticked: Set<string>;
	/** Whether its list lies in place, wherever its filter is drawn. */
	inPlace: boolean;
	holder: HTMLElement;
	button: HTMLButtonElement;
	words: HTMLElement;
	list: HTMLElement;
	boxes: HTMLInputElement[];
}

/** `Level`, or `Level (2)` with two of what it counts. */
export const countWords = (label: string, count: number): string => (count === 0 ? label : `${label} (${grouped(count)})`);

/** `Level`, `Level: 1st, 2nd`, or `Level: 1st, 2nd and 3 more`. */
export function filterWords(label: string, ticked: readonly string[]): string {
	if (ticked.length === 0) return label;
	const rest = ticked.length - NAMED;
	const named = ticked.slice(0, NAMED).join(', ');
	return `${label}: ${rest > 0 ? series([named, `${grouped(rest)} more`]) : named}`;
}

export class CompendiumFilters {
	private readonly filters: readonly Filter[];
	private open: Filter | null = null;
	/** Stops waiting for that press to end. */
	private stopWaiting: (() => void) | null = null;
	/** Stops hearing the presses that may close the open list. */
	private stopHearing: (() => void) | null = null;
	/** Whether the last thing heard was a press, whose own target decides what closes. */
	private pressing = false;

	constructor(
		private readonly host: CompendiumFiltersHost,
		filters: readonly FilterOf[],
	) {
		const { around, id } = host;
		this.filters = filters.map((filter, at) => this.draw(filter, `${id}-filter-${at}`));
		// Focus that moves on by a key closes the checkboxes behind it. A press says for
		// itself: where they push what follows down, closing at once would move what is
		// being pressed.
		around.addEventListener('focusout', ({ relatedTarget: to }) => {
			if (this.open === null || this.open.inPlace || this.pressing || to === null || !host.closesOutside()) return;
			if (!this.open.holder.contains(to as Node)) this.close();
		});
		around.addEventListener('keydown', () => (this.pressing = false));
		this.paint();
	}

	/** How many filters are set, whatever each has ticked. */
	get count(): number {
		return this.filters.filter(({ ticked }) => ticked.size > 0).length;
	}

	/** Whether a filter's checkboxes are open. */
	get opened(): boolean {
		return this.open !== null;
	}

	/** Whether those are of a filter that was given a place of its own. */
	get openedInPlace(): boolean {
		return this.open?.inPlace === true;
	}

	/** What each filter has ticked, in the order it offers it. */
	get ticked(): readonly (readonly string[])[] {
		return this.filters.map(({ options, ticked }) => options.filter((option) => ticked.has(option)));
	}

	/** Whether an entry is left, by its values for each filter in their order. */
	keeps(facets: readonly (readonly string[])[]): boolean {
		return this.filters.every(({ ticked }, at) => ticked.size === 0 || (facets[at] ?? []).some((value) => ticked.has(value)));
	}

	/** Untick everything, and say nothing of it. */
	empty(): void {
		for (const { ticked, boxes } of this.filters) {
			ticked.clear();
			for (const box of boxes) box.checked = false;
		}
		this.paint();
	}

	/** Close the open checkboxes, and with `back` put the reader on their button. */
	close(back = false): void {
		if (this.open === null && this.stopWaiting === null) return;
		this.putAway(back);
		this.letGo();
	}

	/** What is around them has another size: an open list goes under its button as that is now. */
	lay(): void {
		if (this.open !== null) this.place(this.open);
	}

	/** Take the open list away. One in the row leaves every button as it is, and another says its values again. */
	private putAway(back: boolean): void {
		const { open } = this;
		if (open === null) return;
		this.open = null;
		this.stopHearing?.();
		this.stopHearing = null;
		// Before the list goes, since focus in it would go with it.
		if (back) open.button.focus();
		open.list.hidden = true;
		open.button.setAttribute('aria-expanded', 'false');
		this.paint();
	}

	/** Let go of whatever stayed as it was for the open list. */
	private letGo(): void {
		this.stopWaiting?.();
		this.stopWaiting = null;
		this.host.toggled();
	}

	private get inRow(): boolean {
		return this.host.inRow?.() === true;
	}

	private draw({ label, options, start = [], said = (value) => value, key, into }: FilterOf, id: string): Filter {
		const { prefix, arrow } = this.host;
		const holder = (into ?? this.host.into).createDiv(`${prefix}filter`);
		const button = holder.createEl('button', `${prefix}filter-button`);
		button.setAttribute('aria-expanded', 'false');
		button.setAttribute('aria-controls', id);
		if (key !== undefined) button.dataset.key = key;
		if (this.host.inRow !== undefined) button.dataset.longest = countWords(label, options.length);
		const words = button.createSpan(`${prefix}filter-words`);
		if (arrow) {
			const glyph = button.createSpan({ cls: `${prefix}filter-arrow`, attr: { 'aria-hidden': 'true' } });
			setIcon(glyph, 'chevron-down');
		}
		const list = holder.createDiv({ cls: `${prefix}options`, attr: { role: 'group', 'aria-label': label } });
		list.id = id;
		list.hidden = true;
		const filter: Filter = { label, options, said, ticked: new Set(start), inPlace: into !== undefined, holder, button, words, list, boxes: [] };
		button.addEventListener('click', () => {
			if (this.open === filter) this.close(true);
			else this.show(filter);
		});
		list.addEventListener('keydown', (event) => this.onKey(event, filter));
		return filter;
	}

	/** A checkbox for each value, drawn the first time they are asked for. */
	private drawOptions({ list, options, said, ticked, boxes }: Filter): void {
		if (boxes.length > 0) return;
		for (const option of options) {
			const { el, box } = drawEntryCheck(list, `${this.host.prefix}option`);
			el.createSpan({ text: said(option) });
			box.checked = ticked.has(option);
			box.addEventListener('change', () => {
				if (box.checked) ticked.add(option);
				else ticked.delete(option);
				this.paint();
				this.host.changed();
			});
			boxes.push(box);
		}
	}

	/** Say in each button what it is set to. Also for whoever's these are, once `inRow` answers anew. */
	paint(): void {
		const { inRow } = this;
		for (const filter of this.filters) {
			const { label, options, said, ticked, inPlace, holder, button, words } = filter;
			const values = options.filter((option) => ticked.has(option)).map(said);
			// The boxes under an open one say which, and its size stays.
			const counts = (inRow && !inPlace) || (this.host.inRow !== undefined && filter === this.open);
			holder.toggleClass(`${this.host.prefix}set`, ticked.size > 0);
			words.setText(counts ? countWords(label, values.length) : filterWords(label, values));
			if (counts && values.length > 0) button.setAttribute('aria-label', `${label}: ${values.join(', ')}`);
			else button.removeAttribute('aria-label');
		}
	}

	private show(filter: Filter): void {
		this.close();
		this.host.opens?.(filter.inPlace);
		this.open = filter;
		this.drawOptions(filter);
		filter.list.hidden = false;
		filter.button.setAttribute('aria-expanded', 'true');
		// Before anything is measured, since it may be a line lower than closed.
		this.paint();
		this.place(filter);
		this.stopHearing = hearPresses(this.host.around, this.onPress);
		this.host.toggled();
		this.showName(filter);
		(filter.boxes.find((box) => box.checked) ?? filter.boxes[0])?.focus();
	}

	/**
	 * Where lists lie in place, one that closed over this may have taken it up and out of
	 * sight, behind what sticks there. A ticked box further down is brought into sight after this.
	 */
	private showName({ button, inPlace }: Filter): void {
		if (this.host.inRow === undefined || (this.inRow && !inPlace)) return;
		button.scrollIntoView({ block: 'nearest' });
	}

	/**
	 * Under its button as that is now. Not measured again at a tick, so the checkboxes stay
	 * where they opened, also where the button's words grow. A stylesheet that lays them in
	 * place reads none of it.
	 */
	private place({ button, list, inPlace }: Filter): void {
		if (!inPlace) layUnder(list, button, this.host);
	}

	/**
	 * A press outside the open checkboxes closes them. One on a filter's button is that
	 * button's to answer. Where nothing may move, what is around the list is let go once the
	 * press is over, since what was pressed may go with it.
	 */
	private readonly onPress = ({ target }: Event): void => {
		this.pressing = true;
		const on = target as Node;
		if (this.open?.holder.contains(on) === true || this.filters.some(({ button }) => button.contains(on))) return;
		if (this.open === null || this.open.inPlace || !this.host.closesOutside()) return;
		if (!this.inRow) {
			this.close();
			return;
		}
		this.putAway(false);
		this.stopWaiting = onPressEnd(this.host.around.win, on, () => this.letGo());
	};

	private onKey(event: KeyboardEvent, { boxes }: Filter): void {
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
		if (step === 0 || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		boxes[boxes.indexOf(event.target as HTMLInputElement) + step]?.focus();
	}
}

/** Say where something that opens under a button is laid: inside the sides of `across`, and above the foot of `within`. */
export function layUnder(opened: HTMLElement, button: HTMLElement, { around, within, across }: Pick<CompendiumFiltersHost, 'around' | 'within' | 'across'>): void {
	const [from, at, foot, sides] = [around, button, within, across].map((el) => el.getBoundingClientRect());
	if (from === undefined || at === undefined || foot === undefined || sides === undefined) return;
	const left = Math.max(sides.left, Math.min(at.left, sides.right - opened.offsetWidth)) - from.left;
	opened.style.setProperty(LEFT, `${left}px`);
	opened.style.setProperty(TOP, `${at.bottom - from.top}px`);
	opened.style.setProperty(ROOM, `${Math.max(0, foot.bottom - at.bottom - EDGE)}px`);
}
