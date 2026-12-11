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
 * **The banner is kept across a compare's redraws; the other three are drawn
 * again** (`docs/features/snapshot-switcher.md` § The select is kept across a
 * redraw). The banner's label is a switch of the character's snapshots
 * (`snapshot-switch.ts`) wherever there is more than one, and removing it
 * would drop its focus and close an open picker under the reader, so a redraw
 * hands the last banner back as `kept` and it is updated in place. The view
 * empties everything else (`sheet-view.ts`), so the siblings drawn after it
 * land in the order they always had.
 *
 * It draws and reports presses; what a press does is the sheet view's.
 */

import { setIcon, type TFile } from 'obsidian';
import { TEXT } from '../en';
import type { FoundSnapshot } from '../snapshot-scan';
import { BannerSnapshot, drawPlainLabel, drawSnapshotBanner, snapshotLabel } from './snapshot-banner';
import { drawSnapshotSwitch, offersSwitch, SnapshotSwitch, withCompared } from './snapshot-switch';

/** How many strip entries show before **+N more**. */
export const STRIP_CAP = 3;

/** What the banner is headed with: the snapshot, and the character's others to switch to. */
export interface CompareBannerOptions {
	/** The snapshot the banner heads, which reads its own label and time. */
	snapshot: BannerSnapshot;
	/** The compared snapshot's file, the one the switch shows chosen. */
	compared: TFile;
	/** The character's snapshots, newest first (`snapshotsOf`). */
	snapshots: readonly FoundSnapshot[];
}

/** The banner a compare keeps between draws. */
export interface CompareBanner {
	banner: HTMLElement;
	/** The banner's polite live region. */
	live: HTMLElement;
	/** The switch in the label's place, or null where the label is plain. */
	switcher(): SnapshotSwitch | null;
	/** Head it with `options`, in place. */
	update(options: CompareBannerOptions): void;
}

/** What the chrome is drawn from. */
export interface CompareChromeOptions extends CompareBannerOptions {
	/** The banner the last draw made, updated in place; null on a fresh enter. */
	kept: CompareBanner | null;
	/** A snapshot picked from the banner's switch. */
	onSwitch: (file: TFile) => void;
	/**
	 * The switch, holding focus, gave way to the plain label: where focus goes
	 * is the view's, as it is for every press.
	 */
	onSlotLost: () => void;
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
	/** The banner, kept for the next draw. */
	banner: CompareBanner;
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

/**
 * Draw the four siblings at the end of `root`, before the grid is drawn: the
 * banner, or the kept one updated in place, and then the rest.
 */
export function drawCompareChrome(root: HTMLElement, options: CompareChromeOptions): CompareChrome {
	// Kept only where the view left it in place, as the first child; anything
	// else draws afresh, as a fresh enter does.
	const kept = options.kept !== null && options.kept.banner.parentElement === root ? options.kept : null;
	kept?.update(options);
	const banner = kept ?? drawCompareBanner(root, options);
	const { live } = banner;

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
		banner,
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

/** The banner's meta line after the time while comparing, the same at every draw. */
const COMPARING_META = ['Comparing'] as const;

/**
 * The banner, its label a switch where the character has more than one
 * snapshot and plain where it has one, since a menu of one offers nothing.
 */
function drawCompareBanner(root: HTMLElement, options: CompareChromeOptions): CompareBanner {
	const { onSwitch, onBack, onSlotLost } = options;
	let slot: HTMLElement | null = null;
	let switcher: SnapshotSwitch | null = null;
	/** The banner's meta line, the switch's second row where one is drawn. */
	let meta: HTMLElement | null = null;
	const listOf = (heading: CompareBannerOptions): FoundSnapshot[] =>
		withCompared(heading.snapshots, {
			file: heading.compared,
			label: snapshotLabel(heading.snapshot),
			taken: heading.snapshot.fields.taken ?? null,
		});
	const drawSlot = (into: HTMLElement, heading: CompareBannerOptions): HTMLElement => {
		const list = listOf(heading);
		switcher = offersSwitch(list) ? drawSnapshotSwitch(into, list, heading.compared, onSwitch, meta ?? undefined) : null;
		return switcher?.element ?? drawPlainLabel(into, snapshotLabel(heading.snapshot));
	};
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
	const drawn = drawSnapshotBanner(
		root,
		options.snapshot,
		COMPARING_META,
		(heading) => {
			backButton(heading, 'sheetsmith-compare-back sheetsmith-compare-back-banner', onBack);
		},
		(heading, _text, adopted) => {
			meta = adopted;
			slot = drawSlot(heading, options);
		},
	);
	return {
		banner: drawn.banner,
		live: drawn.live,
		switcher: () => switcher,
		update(heading) {
			drawn.update(heading.snapshot, COMPARING_META);
			const list = listOf(heading);
			const current: SnapshotSwitch | null = switcher;
			if (current !== null && offersSwitch(list)) {
				current.update(list, heading.compared);
				return;
			}
			const old: HTMLElement | null = slot;
			if (old === null) return;
			if (current === null && !offersSwitch(list)) {
				old.setText(snapshotLabel(heading.snapshot));
				return;
			}
			// **The slot changes kind only when it must**: from one snapshot to
			// two, or two to one. Focus cannot stand on a plain label, so where
			// the switch had it, the view is told and places it.
			const held = old.contains(old.ownerDocument.activeElement);
			const fresh = drawSlot(old.parentElement ?? drawn.banner, heading);
			// A plain label presses nothing, so the meta goes back to the banner
			// before the switch holding it is removed.
			if (switcher === null) drawn.releaseMeta();
			old.replaceWith(fresh);
			slot = fresh;
			if (held && switcher === null) onSlotLost();
		},
	};
}

/** A **Back to now** button with its words, at the end of `into`. */
function backButton(into: HTMLElement, cls: string, onBack: () => void): HTMLElement {
	const back = into.createEl('button', { cls, text: TEXT.backToNow });
	back.type = 'button';
	back.addEventListener('click', () => onBack());
	return back;
}

/** A `clickable-icon` button, named for a reader and a pointer's hover alike. */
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
