/*
 * The chrome a sheet draws above its grid while it compares with a snapshot
 * (`docs/features/snapshot-compare.md` § The banner, § The **Layout changed
 * since** strip, § Phone width).
 *
 * **Four siblings, each a direct child of the view's content**, in this order
 * before the grid: the banner (label, meta, live region), the controls line,
 * the key, and the strip. The controls line is not inside the banner because
 * `position: sticky` never leaves its containing block: inside the banner it
 * would scroll away with it, and as a child of the view's scroller it sticks
 * for the whole sheet.
 *
 * **None of it is frozen.** The read-only pass runs over the grid alone, so
 * nothing here needs a view-only mark, and nothing here writes.
 *
 * It draws and reports presses; what a press does is the sheet view's.
 */

import { setIcon } from 'obsidian';
import { TEXT } from '../en';
import { BannerSnapshot, drawSnapshotBanner } from './snapshot-banner';

/** How many strip entries show before **+N more**. */
export const STRIP_CAP = 3;

/** What the chrome is drawn from. */
export interface CompareChromeOptions {
	/** The snapshot the banner heads, which reads its own label and time. */
	snapshot: BannerSnapshot;
	/** The strip's lines, in order; nothing is drawn where there are none. */
	strip: readonly string[];
	/** Whether the strip shows every line rather than the first three. */
	stripOpen: boolean;
	/** The kinds of mark the sheet holds, which the key names. */
	kinds: ReadonlySet<'changed' | 'added' | 'removed'>;
	onPrevious: () => void;
	onNext: () => void;
	onToggleHide: () => void;
	onBack: () => void;
	onToggleStrip: (open: boolean) => void;
}

/** What the sheet view holds of the chrome between presses. */
export interface CompareChrome {
	/** The banner's polite live region. */
	live: HTMLElement;
	/** Write the count and the stepping buttons' state. */
	setCount(state: CountState): void;
	/** Show the pressed state of **Hide marks**. */
	setHidden(hidden: boolean): void;
	/** The controls line's **Back to now**, the full-width one, for focus. */
	back: HTMLElement;
}

/** What the count says. */
export interface CountState {
	total: number;
	/** The place last stepped to, from 0, or null before the reader steps. */
	step: number | null;
	hidden: boolean;
}

/** The count's words: visible at full width, at a phone's, and spoken. */
export function countWords(state: CountState): { wide: string; narrow: string; spoken: string } {
	if (state.hidden) return { wide: 'Marks hidden', narrow: 'Marks hidden', spoken: 'Marks hidden' };
	if (state.step === null) {
		const words = differences(state.total);
		return { wide: words, narrow: words, spoken: words };
	}
	const at = state.step + 1;
	return { wide: `${at} of ${state.total}`, narrow: `${at}/${state.total}`, spoken: `Difference ${at} of ${state.total}` };
}

/** *9 differences*, *1 difference*, *No differences*. */
export function differences(total: number): string {
	if (total === 0) return 'No differences';
	return total === 1 ? '1 difference' : `${total} differences`;
}

/** Draw the four siblings at the end of `root`, before the grid is drawn. */
/** The class the controls line takes while it is stuck at the scroller's top. */
export const STUCK_CLASS = 'is-stuck';

/**
 * Mark the controls line stuck where it sits at its scroller's visible top
 * and the scroller has moved, so its lower rule shows only then: at rest the
 * banner is above it and nothing passes under it. Read on every scroll of
 * the view and after each compare draw. A class flip and an inset shadow,
 * so the line never changes size when it sticks.
 */
export function markStuck(scroller: HTMLElement): void {
	const line = scroller.querySelector<HTMLElement>(':scope > .sheetsmith-compare-controls');
	if (line === null) return;
	const visibleTop = scroller.getBoundingClientRect().top + scroller.clientTop;
	const stuck = scroller.scrollTop > 0 && line.getBoundingClientRect().top <= visibleTop + 0.5;
	line.toggleClass(STUCK_CLASS, stuck);
}

export function drawCompareChrome(root: HTMLElement, options: CompareChromeOptions): CompareChrome {
	/*
	 * **Two Back to now buttons, one ever drawn.** At full width it ends the
	 * sticky controls line; on a phone it moves to the banner's heading line,
	 * beside the label, so the sticky line keeps one row of 44px targets. One
	 * node cannot be moved between the two by CSS: the line has to be a direct
	 * child of the view for `position: sticky` to hold, the heading is the
	 * banner's, and merging the two with `display: contents` would make the
	 * whole view a grid on every sheet. So each container query draws one and
	 * `display: none`s the other, which takes it out of the tab order and the
	 * accessibility tree alike: only the one on screen is ever reachable.
	 */
	const { live } = drawSnapshotBanner(root, options.snapshot, ['Comparing'], (heading) => {
		backButton(heading, 'sheetsmith-compare-back sheetsmith-compare-back-banner', options.onBack);
	});

	// **Previous, the count, Next**, at every width, in the DOM as on screen:
	// the count sits between its two steps, so reading order is the screen's
	// with no `order` anywhere (design wave). Hide marks and Back to now follow.
	const controls = root.createDiv('sheetsmith-compare-controls');
	const previous = iconButton(controls, 'chevron-up', 'Previous difference', options.onPrevious);
	previous.addClass('sheetsmith-compare-previous');
	const count = controls.createDiv('sheetsmith-compare-count');
	const wide = count.createSpan({ cls: 'sheetsmith-compare-count-wide' });
	wide.setAttribute('aria-hidden', 'true');
	const narrow = count.createSpan({ cls: 'sheetsmith-compare-count-narrow' });
	narrow.setAttribute('aria-hidden', 'true');
	const spoken = count.createSpan({ cls: 'sheetsmith-sr-only' });
	const next = iconButton(controls, 'chevron-down', 'Next difference', options.onNext);

	const hide = controls.createEl('button', { cls: 'sheetsmith-compare-hide' });
	hide.type = 'button';
	const eye = hide.createSpan({ cls: 'sheetsmith-compare-hide-icon' });
	eye.setAttribute('aria-hidden', 'true');
	setIcon(eye, 'eye-off');
	hide.createSpan({ cls: 'sheetsmith-compare-hide-text', text: 'Hide marks' });
	hide.addEventListener('click', () => options.onToggleHide());

	const back = backButton(controls, 'sheetsmith-compare-back sheetsmith-compare-back-line', options.onBack);

	const keyParts = [
		...(options.kinds.has('changed') ? ['Tinted: different now'] : []),
		...(options.kinds.has('added') ? ['Struck: not in this snapshot'] : []),
		...(options.kinds.has('removed') ? ['Now removed: no longer on the sheet'] : []),
	];
	if (keyParts.length > 0) root.createDiv({ cls: 'sheetsmith-compare-key', text: keyParts.join(' · ') });

	if (options.strip.length > 0) drawStrip(root, options);

	let total = 0;
	return {
		live,
		back,
		setCount(state) {
			total = state.total;
			const words = countWords(state);
			wide.textContent = words.wide;
			narrow.textContent = words.narrow;
			spoken.textContent = words.spoken;
			const stuck = state.hidden || total === 0;
			for (const button of [previous, next]) {
				if (stuck) button.setAttribute('aria-disabled', 'true');
				else button.removeAttribute('aria-disabled');
			}
		},
		setHidden(hidden) {
			hide.setAttribute('aria-pressed', String(hidden));
			hide.classList.toggle('is-active', hidden);
		},
	};
}

/** A `clickable-icon` button, named for a reader and a pointer's hover alike. */
/** A **Back to now** button with its words, at the end of `into`. */
function backButton(into: HTMLElement, cls: string, onBack: () => void): HTMLElement {
	const back = into.createEl('button', { cls, text: TEXT.backToNow });
	back.type = 'button';
	back.addEventListener('click', () => onBack());
	return back;
}

function iconButton(into: HTMLElement, icon: string, name: string, onPress: () => void): HTMLElement {
	const button = into.createEl('button', { cls: 'clickable-icon sheetsmith-compare-step' });
	button.type = 'button';
	button.setAttribute('aria-label', name);
	setIcon(button, icon);
	button.addEventListener('click', () => {
		if (button.getAttribute('aria-disabled') === 'true') return;
		onPress();
	});
	return button;
}

let strips = 0;

/**
 * The **Layout changed since** strip: a heading, a list capped at three lines,
 * and **+N more**, which shows the rest in place and becomes **Show fewer**.
 */
function drawStrip(root: HTMLElement, options: CompareChromeOptions): void {
	const strip = root.createDiv('sheetsmith-compare-strip');
	strip.createDiv({ cls: 'sheetsmith-compare-strip-heading', text: 'Layout changed since this snapshot' });
	const list = strip.createEl('ul', { cls: 'sheetsmith-compare-strip-list' });
	list.id = `sheetsmith-compare-strip-${++strips}`;
	const items = options.strip.map((line) => list.createEl('li', { text: line }));
	const more = options.strip.length - STRIP_CAP;
	if (more <= 0) return;
	const toggle = strip.createEl('button', { cls: 'sheetsmith-compare-strip-more' });
	toggle.type = 'button';
	toggle.setAttribute('aria-controls', list.id);
	let open = options.stripOpen;
	const paint = (): void => {
		items.forEach((item, index) => {
			item.hidden = !open && index >= STRIP_CAP;
		});
		toggle.textContent = open ? 'Show fewer' : `+${more} more`;
		toggle.setAttribute('aria-expanded', String(open));
	};
	toggle.addEventListener('click', () => {
		open = !open;
		paint();
		options.onToggleStrip(open);
	});
	paint();
}
