/*
 * The chrome a sheet draws above its grid while it compares with a snapshot
 * (`docs/features/snapshot-compare.md` § The banner, and its redesign,
 * `docs/features/snapshot-banner.md`).
 *
 * **Two siblings, each a direct child of the view's content, drawn as one
 * panel**, in this order before the grid: the banner (chip, name, date, live
 * region) is the panel's upper part, and the controls line is its footer. The
 * controls line is not inside the banner because `position: sticky` never
 * leaves its containing block: inside the banner it would scroll away with it,
 * and as a child of the view's scroller it sticks for the whole sheet. So the
 * stylesheet joins the two, the line painting its half of the panel on a
 * `::before`.
 *
 * **The footer is one line, in the DOM as on screen**: **Changes**, then
 * **Previous** and **Next** as left and right arrows directly after it, at the
 * line's start; **Marked | Clean**, and at full width **Back to now**, at its
 * end (`docs/features/snapshot-banner.md` § Owner amendment, 2026-12-13).
 * Changes opens the list of every marked place and every layout change in the
 * shared anchored panel (`ui/anchored-panel.ts`), which floats and so never
 * moves the sheet. The button and its list are `compare-changes.ts`'s; this
 * places them.
 *
 * **None of it is frozen.** The read-only pass runs over the grid alone, so
 * nothing here needs a view-only mark, and nothing here writes.
 *
 * **The banner is kept across a compare's redraws; the line is drawn again**
 * (`docs/features/snapshot-switcher.md` § The select is kept across a
 * redraw). The banner's label is a switch of the character's snapshots
 * (`snapshot-switch.ts`) wherever there is more than one, and removing it
 * would drop its focus and close an open picker under the reader, so a redraw
 * hands the last banner back as `kept` and it is updated in place. The view
 * empties everything else (`sheet-view.ts`), so the line drawn after it lands
 * where it always did.
 *
 * It draws and reports presses; what a press does is the sheet view's.
 */

import { setIcon, type TFile } from 'obsidian';
import { TEXT } from '../en';
import type { FoundSnapshot } from '../snapshot-scan';
import { ChangesOptions, CountState, drawChanges } from './compare-changes';
import { BannerParts, BannerSnapshot, drawPlainLabel, drawSnapshotBanner, snapshotLabel } from './snapshot-banner';
import { drawSnapshotSwitch, offersSwitch, SnapshotSwitch, withCompared } from './snapshot-switch';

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
export interface CompareChromeOptions extends CompareBannerOptions, ChangesOptions {
	/** The banner the last draw made, updated in place; null on a fresh enter. */
	kept: CompareBanner | null;
	/** A snapshot picked from the banner's switch. */
	onSwitch: (file: TFile) => void;
	/**
	 * The switch, holding focus, gave way to the plain label: where focus goes
	 * is the view's, as it is for every press.
	 */
	onSlotLost: () => void;
	onPrevious: () => void;
	onNext: () => void;
	/** The mode chosen differs from the one the session holds: flip it. */
	onToggleHide: () => void;
	onBack: () => void;
}

/** What the sheet view holds of the chrome between presses. */
export interface CompareChrome {
	/** The banner, kept for the next draw. */
	banner: CompareBanner;
	/** The banner's polite live region. */
	live: HTMLElement;
	/** Write the Changes button's words and the stepping buttons' state. */
	setCount(state: CountState): void;
	/** Check the mode the session holds: *Clean* where marks are hidden. */
	setHidden(hidden: boolean): void;
	/** The controls line's **Back to now**, the full-width one, for focus. */
	back: HTMLElement;
	/** The **Changes** button, where focus lands when a redraw closes its list. */
	changes: HTMLElement;
	/** Whether **Changes** is a button at this count, or *No changes* drawn as text. */
	changesPressable(): boolean;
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
 * Draw the banner, or the kept one updated in place, and then the controls
 * line, at the end of `root`, before the grid is drawn.
 */
export function drawCompareChrome(root: HTMLElement, options: CompareChromeOptions): CompareChrome {
	// Kept only where the view left it in place, as the first child; anything
	// else draws afresh, as a fresh enter does.
	const kept = options.kept !== null && options.kept.banner.parentElement === root ? options.kept : null;
	kept?.update(options);
	const banner = kept ?? drawCompareBanner(root, options);
	const { live } = banner;
	const layout = options.strip.length > 0;

	// **Changes, Previous, Next, the modes, Back to now**, in the DOM as on
	// screen, so reading order is the screen's with no `order` anywhere. The
	// arrows are left and right, not up and down: they step along a line of
	// changes, and the chevron is the sheet's one sign for a list
	// (`docs/UI.md` §9), which Changes wears.
	const controls = root.createDiv('sheetsmith-compare-controls');
	let hidden = false;
	const changes = drawChanges(controls, options, () => hidden);
	const previous = iconButton(controls, 'arrow-left', 'Previous change', options.onPrevious);
	previous.addClass('sheetsmith-compare-previous');
	const next = iconButton(controls, 'arrow-right', 'Next change', options.onNext);
	const modes = drawModes(controls, () => {
		if (modes.clean.checked !== hidden) options.onToggleHide();
	});
	const back = backButton(controls, 'sheetsmith-compare-back sheetsmith-compare-back-line', options.onBack);

	return {
		banner,
		live,
		back,
		changes: changes.button,
		changesPressable: () => changes.pressable(),
		setCount(state) {
			changes.write(state, layout);
			const stuck = state.hidden || state.total === 0;
			for (const button of [previous, next]) {
				if (stuck) button.setAttribute('aria-disabled', 'true');
				else button.removeAttribute('aria-disabled');
			}
		},
		setHidden(isHidden) {
			hidden = isHidden;
			modes.clean.checked = isHidden;
			modes.marked.checked = !isHidden;
		},
	};
}

/** The two modes and their radios. */
interface Modes {
	marked: HTMLInputElement;
	clean: HTMLInputElement;
}

let groups = 0;

/**
 * **Marked | Clean**, a native radio group named *Marks*: two labels, each a
 * visually hidden radio, an icon and a word, so the platform gives one tab
 * stop, arrow keys, the checked state and *1 of 2* with no script. Desktop
 * shows the words and a phone the icons; the words are the names at both.
 */
function drawModes(into: HTMLElement, onChange: () => void): Modes {
	const id = ++groups;
	const group = into.createDiv('sheetsmith-compare-modes');
	group.setAttribute('role', 'radiogroup');
	const name = group.createSpan({ cls: 'sheetsmith-sr-only', text: 'Marks' });
	name.id = `sheetsmith-compare-marks-${id}`;
	group.setAttribute('aria-labelledby', name.id);
	const mode = (word: string, icon: string): HTMLInputElement => {
		const label = group.createEl('label', { cls: 'sheetsmith-compare-mode' });
		const radio = label.createEl('input', { cls: 'sheetsmith-sr-only sheetsmith-compare-mode-radio' });
		radio.type = 'radio';
		radio.name = `sheetsmith-compare-marks-${id}`;
		// The visible half follows the radio, so its states read the radio's
		// own `:checked` and `:focus-visible` through `+`, with no `:has()`.
		const face = label.createSpan({ cls: 'sheetsmith-compare-mode-face' });
		const glyph = face.createSpan({ cls: 'sheetsmith-compare-mode-icon' });
		glyph.setAttribute('aria-hidden', 'true');
		setIcon(glyph, icon);
		face.createSpan({ cls: 'sheetsmith-compare-mode-word', text: word });
		radio.addEventListener('change', onChange);
		return radio;
	};
	const marked = mode(TEXT.markedMode, 'highlighter');
	const clean = mode(TEXT.cleanMode, 'eye-off');
	marked.checked = true;
	return { marked, clean };
}

/**
 * What a compare adds to the banner: nothing. The chip says *Snapshot* and
 * its age, and the date stands alone, since the panel and the chip already
 * say what it is. The chip carries the date too, which a phone draws there
 * in place of the meta line, so its three rows are the chip's, the name's
 * and the controls'.
 */
const COMPARING_PARTS: BannerParts = { chip: [], meta: [], dated: true };

/**
 * The banner, its label a switch where the character has more than one
 * snapshot and plain where it has one, since a menu of one offers nothing.
 */
function drawCompareBanner(root: HTMLElement, options: CompareChromeOptions): CompareBanner {
	const { onSwitch, onBack, onSlotLost } = options;
	let slot: HTMLElement | null = null;
	let switcher: SnapshotSwitch | null = null;
	/** The banner's meta line, inline after the switch's chevron where one is drawn. */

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
		COMPARING_PARTS,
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
			drawn.update(heading.snapshot, COMPARING_PARTS);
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
