/*
 * The compare banner's switch fitted to its width: the name's column ended
 * at the name's ellipsis (`docs/features/snapshot-banner.md` § Phone width,
 * item 3).
 *
 * **Why the name needs a script too.** The name's column
 * is already as wide as the name and allowed to shrink (`minmax(0,
 * max-content)`), so a name that fits has the chevron right after it. A name
 * that does not fit is cut by the engine: it drops whole characters until the
 * name and its "…" fit the box, which leaves up to one glyph of empty box after
 * the "…". At the title's rank that is 4px to 22px, measured in Chrome, and
 * the chevron sits after the box, not after the "…". No CSS sizes a box to its
 * truncated text, so this measures where the "…" ends and caps the name's
 * stack there, through one custom property the stylesheet reads. Capped at
 * exactly that width, the engine cuts the same characters, so nothing the
 * reader sees moves but the chevron.
 *
 * **The name's fit sets a width, never a height, and touches nothing it does
 * not own.** Only the name column changes; the row's height is the face's line, the same
 * either way. The select, its value, its name and focus are never touched,
 * and the one node added to measure the "…" is inside the face, which is
 * `aria-hidden`, and gone before the function returns, so nothing paints it.
 *
 * **When it runs**: the switch refits itself on every update and every pick
 * (`snapshot-switch.ts`), and the view's one observer refits it when the
 * view is resized (`createSwitchFit`, owned by `sheet-view.ts`, on
 * `headline-fit.ts`'s lifecycle: `docs/PATTERNS.md` §5). The view also
 * refits it on the workspace's `css-change`, through `refit`: a theme, a
 * snippet or a font change moves where the "…" ends without resizing the
 * view, so no observer hears it, and the width measured under the old theme
 * would stand (ITS Theme at 380px: the chevron 19.7px after the "…"). Every
 * other change to it is a redraw, which watches afresh. The observer watches
 * the view, a scroller whose size the fit does not change, so a refit cannot
 * trigger another.
 *
 * **It once also read which row the controls line had wrapped onto**
 * (`markOneRow`, the 2026-12-12 amendment's one-row panel). The 2026-12-13
 * amendment draws the panel as three rows at every width, so there is no
 * wrap to read and that half is gone.
 *
 * Imports nothing from `obsidian`, so the harness and a test run it as is.
 */

import type { ObserverConstructor } from './headline-fit';

/** The custom property the stylesheet caps the name's stack with. */
export const SWITCH_NAME_WIDTH = '--sheetsmith-switch-name-width';

/** Fit the switch in a compare drawn in `root`, where its banner draws one. */
export function fitBanner(root: HTMLElement): void {
	const element = root.querySelector<HTMLElement>(':scope > .sheetsmith-snapshot-banner .sheetsmith-snapshot-switch');
	if (element !== null) fitSwitchName(element);
}

/**
 * End the switch's name column where its face's "…" ends, or let it size to
 * the name where the name fits, or where nothing can be measured (a switch
 * not yet in the document, a right-to-left name).
 */
export function fitSwitchName(element: HTMLElement): void {
	element.style.removeProperty(SWITCH_NAME_WIDTH);
	const face = element.querySelector<HTMLElement>(':scope > .sheetsmith-select-stack > .sheetsmith-select-face');
	const text = face?.firstChild;
	if (face === null || face === undefined || text === null || text === undefined || text.nodeType !== Node.TEXT_NODE) return;
	if (face.scrollWidth <= face.clientWidth) return;
	const style = face.ownerDocument.defaultView?.getComputedStyle(face);
	if (style === undefined || style.direction === 'rtl') return;
	const start = parseFloat(style.paddingLeft) || 0;
	const room = face.clientWidth - start - (parseFloat(style.paddingRight) || 0);
	if (room <= 0) return;
	const left = face.getBoundingClientRect().left + face.clientLeft + start;
	const ellipsis = ellipsisWidth(face);
	const range = face.ownerDocument.createRange();
	const endOf = (count: number): number => {
		if (count === 0) return left;
		range.setStart(text, 0);
		range.setEnd(text, count);
		return range.getBoundingClientRect().right;
	};
	// The longest start of the name that leaves room for the "…", as the
	// engine cuts it. A start's end only grows with its length, so a halving
	// search finds it in a handful of reads.
	let low = 0;
	let high = text.textContent?.length ?? 0;
	while (low < high) {
		const mid = Math.ceil((low + high) / 2);
		if (endOf(mid) <= left + room - ellipsis) low = mid;
		else high = mid - 1;
	}
	const width = Math.min(room, Math.ceil(endOf(low) + ellipsis - left));
	element.style.setProperty(SWITCH_NAME_WIDTH, `${width}px`);
}

/** The "…" in the face's own font, measured inside the face and removed at once. */
function ellipsisWidth(face: HTMLElement): number {
	const probe = face.createSpan({ text: '…' });
	const width = probe.getBoundingClientRect().width;
	probe.remove();
	return width;
}

/** The refit a view owns: the compare it drew, observed through the view. */
export interface SwitchFit {
	/** Fit the compare in `root` now and on every resize of `root`, dropping the last one watched. */
	watch(root: HTMLElement): void;
	/**
	 * Fit the compare watched now, without waiting for a resize: the view's
	 * `css-change`. Nothing where none is watched, so after a disconnect.
	 */
	refit(): void;
	/** Stop observing. Before a rebuild, on leaving a compare, and on close. */
	disconnect(): void;
}

/**
 * The refit for one view. `Observer` is the window's own `ResizeObserver`
 * (`resizeObserverOf`), so a popout's is used and a test can hand in a stub;
 * where there is none, `watch` still fits once and `refit` still refits.
 */
export function createSwitchFit(Observer: ObserverConstructor | undefined): SwitchFit {
	let watched: HTMLElement | null = null;
	/** Made on the first watch and kept: a disconnected observer observes again. */
	let observer: ResizeObserver | null = null;
	const refit = (): void => {
		if (watched !== null) fitBanner(watched);
	};
	const disconnect = (): void => {
		observer?.disconnect();
		watched = null;
	};
	return {
		watch(root) {
			disconnect();
			// Held before the observer is asked for, so `refit` reaches a view
			// whose window offers none.
			watched = root;
			fitBanner(root);
			if (Observer === undefined) return;
			observer ??= new Observer(refit);
			observer.observe(root);
		},
		refit,
		disconnect,
	};
}

