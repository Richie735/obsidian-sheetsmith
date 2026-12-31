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
import { series } from './parse/spelled';
import { drawEntryCheck } from './ui/entry-check';
import { grouped } from './ui/noun-in-sentence';

/** A filter's button names this many of its values and counts the rest, and so does a sentence about them. */
export const NAMED = 2;
/** The checkboxes keep this far from the edge of what they must stay inside. */
const EDGE = 8;
/** Where a list is laid, for the stylesheet. */
const LEFT = '--sheetsmith-picker-options-left';
const TOP = '--sheetsmith-picker-options-top';
/** The size a button is held at, for the stylesheet of a place that asks for it. */
const WIDTH = '--sheetsmith-filter-held-width';
const HEIGHT = '--sheetsmith-filter-held-height';
/** How long a press that ended may still be about to click, which a finger's does after its end. */
const CLICKS_WITHIN = 300;
/** What a press ends with, or what comes after one whose end was not heard. */
const ENDS = ['click', 'pointerup', 'pointercancel', 'pointermove', 'keydown', 'change', 'focusout'] as const;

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
	 * What scrolls with a list that is open in place. Where it is given, a tick leaves
	 * that list where it is on the screen, however far the tick moved its button.
	 */
	scrolls?: HTMLElement;
	/**
	 * Whether a list that opens now holds its button at the size it has, so that no tick
	 * moves any button and the list stays under its own. Until it closes, the button says
	 * its values only where they fit. Without this none is held.
	 */
	holds?: () => boolean;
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
	/** A list opened, or closed with its button let go. */
	toggled: () => void;
}

/** One filter, and what it is drawn as. */
interface Filter {
	label: string;
	options: readonly string[];
	said: (value: string) => string;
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

export class CompendiumFilters {
	private readonly filters: readonly Filter[];
	private open: Filter | null = null;
	/** The filter whose button is held, which outlasts its list by the press that closed that. */
	private held: Filter | null = null;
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
			if (this.open === null || this.pressing || to === null || !host.closesOutside()) return;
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

	/**
	 * What is around them has another size: an open list goes under its button as that is
	 * now. With `anew` the button takes the size its words ask for first.
	 */
	lay(anew: boolean): void {
		const { open } = this;
		if (open === null) return;
		if (anew) {
			this.unhold();
			this.hold(open);
		}
		this.place(open);
	}

	/** Take the open list away, and leave every button where it is. */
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
	}

	/** Let the button go, so that all of them lie as their words ask. */
	private letGo(): void {
		this.stopWaiting?.();
		this.stopWaiting = null;
		this.unhold();
		this.host.toggled();
	}

	private hold(filter: Filter): void {
		if (this.host.holds?.() !== true) return;
		const { width, height } = filter.button.getBoundingClientRect();
		filter.button.style.setProperty(WIDTH, `${width}px`);
		filter.button.style.setProperty(HEIGHT, `${height}px`);
		this.held = filter;
	}

	private unhold(): void {
		const { held } = this;
		if (held === null) return;
		this.held = null;
		held.button.style.removeProperty(WIDTH);
		held.button.style.removeProperty(HEIGHT);
		this.paint();
	}

	private draw({ label, options, start = [], said = (value) => value, key }: FilterOf, id: string): Filter {
		const { into, prefix, arrow } = this.host;
		const holder = into.createDiv(`${prefix}filter`);
		const button = holder.createEl('button', `${prefix}filter-button`);
		button.setAttribute('aria-expanded', 'false');
		button.setAttribute('aria-controls', id);
		if (key !== undefined) button.dataset.key = key;
		const words = button.createSpan(`${prefix}filter-words`);
		if (arrow) {
			const glyph = button.createSpan({ cls: `${prefix}filter-arrow`, attr: { 'aria-hidden': 'true' } });
			setIcon(glyph, 'chevron-down');
		}
		const list = holder.createDiv({ cls: `${prefix}options`, attr: { role: 'group', 'aria-label': label } });
		list.id = id;
		list.hidden = true;
		const filter: Filter = { label, options, said, ticked: new Set(start), holder, button, words, list, boxes: [] };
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
				this.still(list, () => {
					this.paint();
					this.host.changed();
				});
			});
			boxes.push(box);
		}
	}

	private paint(): void {
		for (const filter of this.filters) {
			const { label, options, said, ticked, holder, button, words } = filter;
			const all = filterWords(label, options.filter((option) => ticked.has(option)).map(said));
			words.setText(all);
			holder.toggleClass(`${this.host.prefix}set`, ticked.size > 0);
			button.removeAttribute('aria-label');
			if (filter !== this.held || button.getBoundingClientRect().height <= Number.parseFloat(button.style.getPropertyValue(HEIGHT)) + 0.5) continue;
			// A line more than it had. The boxes under it say what is ticked, and a screen reader is told here.
			words.setText(label);
			button.setAttribute('aria-label', all);
		}
	}

	private show(filter: Filter): void {
		this.close();
		this.open = filter;
		this.drawOptions(filter);
		filter.list.hidden = false;
		filter.button.setAttribute('aria-expanded', 'true');
		this.hold(filter);
		this.place(filter);
		this.stopHearing = hearPresses(this.host.around, this.onPress);
		this.host.toggled();
		(filter.boxes.find((box) => box.checked) ?? filter.boxes[0])?.focus();
	}

	/**
	 * Under its button as that is now. Not measured again at a tick, so the checkboxes stay
	 * where they opened while the button's words grow. A stylesheet that lays them in place
	 * reads none of it.
	 */
	private place({ button, list }: Filter): void {
		const { host } = this;
		const [from, at, within, across] = [host.around, button, host.within, host.across].map((el) => el.getBoundingClientRect());
		if (from === undefined || at === undefined || within === undefined || across === undefined) return;
		const left = Math.max(across.left, Math.min(at.left, across.right - list.offsetWidth)) - from.left;
		list.style.setProperty(LEFT, `${left}px`);
		list.style.setProperty(TOP, `${at.bottom - from.top}px`);
		list.style.setProperty('--sheetsmith-picker-options-room', `${Math.max(0, within.bottom - at.bottom - EDGE)}px`);
	}

	/** Leave an open list where it is on the screen while `act` moves what is over it. One under a held button stays by itself. */
	private still(list: HTMLElement, act: () => void): void {
		const { scrolls } = this.host;
		if (scrolls === undefined || this.held !== null) {
			act();
			return;
		}
		const was = list.getBoundingClientRect().top;
		act();
		scrolls.scrollTop += list.getBoundingClientRect().top - was;
	}

	/**
	 * A press outside the open checkboxes closes them. One on a filter's button is that
	 * button's to answer. A held button is let go once the press is over, since that moves
	 * the others, and what was pressed may be one of them or under them.
	 */
	private readonly onPress = ({ target }: Event): void => {
		this.pressing = true;
		const on = target as Node;
		if (this.open?.holder.contains(on) === true || this.filters.some(({ button }) => button.contains(on))) return;
		if (this.open === null || !this.host.closesOutside()) return;
		if (this.held === null) {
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

/** Hear every press in the window an element is in, and in another once its tab is moved there. Answers how to stop. */
function hearPresses(within: HTMLElement, heard: (event: Event) => void): () => void {
	let doc = within.ownerDocument;
	const stopFollowing = within.onWindowMigrated((win) => {
		doc.removeEventListener('pointerdown', heard, true);
		doc = win.document;
		doc.addEventListener('pointerdown', heard, true);
	});
	doc.addEventListener('pointerdown', heard, true);
	return () => {
		stopFollowing();
		doc.removeEventListener('pointerdown', heard, true);
	};
}

/**
 * Do something once the press that is down on `pressed` has been answered, and answer
 * how to call it off. **One on a menu is over when that has a choice, or is left**: it
 * opens as it is pressed, where it was then, and what is heard of the pointer over it
 * says nothing of whether it is still open.
 */
function onPressEnd(win: Window, pressed: Node, act: () => void): () => void {
	const menuOf = (on: EventTarget | null): Element | null => (on as Partial<Element> | null)?.closest?.('select') ?? null;
	const menu = menuOf(pressed);
	let timer = 0;
	const isEnd = ({ type, target, buttons }: Event & { buttons?: number }): boolean => {
		if (menu !== null && menuOf(target) === menu) return type === 'change' || type === 'focusout';
		return type !== 'focusout' && (type !== 'pointermove' || buttons === 0);
	};
	const onEnd = (event: Event): void => {
		if (!isEnd(event)) return;
		win.clearTimeout(timer);
		// After every listener of this event, since what was pressed is one of them.
		timer = win.setTimeout(act, event.type === 'pointerup' ? CLICKS_WITHIN : 0);
	};
	for (const name of ENDS) win.addEventListener(name, onEnd, true);
	return () => {
		win.clearTimeout(timer);
		for (const name of ENDS) win.removeEventListener(name, onEnd, true);
	};
}
