/*
 * Telling the reader where an entry of a sorted list went, across the rebuild
 * the move rides on (`docs/features/sorted-entries.md` D10, D11).
 *
 * **Why it is carried.** A commit that moves its row is said after the render
 * the commit causes, since only that render knows where the row now is, and
 * the status region the commit's render drew is replaced by it. So the commit
 * leaves a notice, a move or a release's composed sentence, in the view's
 * posture (`types.ts`, `placementNotice`), and the next render reads it once,
 * clears it, and says it in its own region. A release whose region is about to
 * be replaced does the same, so the placement is said by the region that
 * replaces it and never by both.
 *
 * **The view's, not this module's**: a notice kept here by component id would
 * be read by whichever sheet on the layout rendered next, which in a split pane
 * is another character's.
 *
 * **One copy for both lists**, since how a placement is worded, when a new
 * region is set and which region a release speaks in are policy
 * (`docs/PATTERNS.md` §1): a Table and a Record set said them in two copies
 * before this module.
 */

import type { PlacementNotice, RenderContext } from '../types';

/** The posture pair a component's context carries the notice in. */
type NoticePair = Pick<RenderContext, 'placementNotice' | 'onPlacementNotice'>;

/** `Moved to row 3 of 9`, counted over the whole drawn list (D10, D11). */
export function movedSentence(noun: string, index: number, count: number): string {
	return `Moved to ${noun} ${index + 1} of ${count}`;
}

/** At a commit, leave the move from the entry keyed `key`, drawn at `from`, for the next render. */
export function armMove(context: NoticePair, key: string, from: number): void {
	context.onPlacementNotice?.({ key, from });
}

/**
 * Say a release's placement (D11): where a write from this render is on its
 * way, its rebuild replaces `status`, so the sentence is left for that render;
 * otherwise it is said here, now, and nothing is left.
 */
export function sayPlacement(context: NoticePair, status: HTMLElement, said: string, wrote: boolean): void {
	if (wrote) {
		context.onPlacementNotice?.({ said });
		return;
	}
	context.onPlacementNotice?.(null);
	status.textContent = said;
}

/**
 * What a notice says once this render has drawn: the composed sentence, or
 * where the moved entry is now, or nothing where it did not move or is gone.
 * `drawnIndex` finds an entry's drawn index by its focus key, -1 for none.
 */
export function noticeSentence(
	notice: PlacementNotice,
	noun: string,
	count: number,
	drawnIndex: (key: string) => number,
): string | null {
	if ('said' in notice) return notice.said;
	const now = drawnIndex(notice.key);
	if (now < 0 || now === notice.from) return null;
	return movedSentence(noun, now, count);
}

/**
 * At the end of a render, take the notice the last commit left, whatever this
 * render does with it, and say it in `status` where the list is sorted.
 */
export function sayCarried(
	context: NoticePair,
	status: HTMLElement,
	sorted: boolean,
	noun: string,
	count: number,
	drawnIndex: (key: string) => number,
): void {
	const notice = context.placementNotice;
	if (notice === undefined) return;
	context.onPlacementNotice?.(null);
	if (!sorted) return;
	const said = noticeSentence(notice, noun, count, drawnIndex);
	if (said !== null) announceAfterRender(status, said);
}

/**
 * Set a status region's text once the region is in the accessibility tree.
 *
 * **One task later, for a region this render made.** A live region created and
 * filled in one task reads to a screen reader as a region that started with
 * that text, which is not a change to announce. A region that already stood,
 * the panel's or a release's, is set at once by the caller.
 */
export function announceAfterRender(status: HTMLElement, said: string): void {
	const view = status.ownerDocument.defaultView;
	if (view === null) {
		status.textContent = said;
		return;
	}
	view.setTimeout(() => {
		if (status.isConnected) status.textContent = said;
	}, 0);
}
