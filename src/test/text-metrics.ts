/*
 * Text widths for a test that measures where a cut name's "…" ends, which
 * happy-dom cannot answer: it lays nothing out, so every rect is empty.
 *
 * Each start of a text is `CHARACTER` px a character through `Range`, and a
 * "…" probe is `ELLIPSIS` px; every other element's rect is 0 wide. The face's
 * box is given separately, by `setClip` (`clipped.ts`).
 *
 * Shared on `docs/PATTERNS.md` §1's one-step tier: `view/switch-fit.test.ts`
 * and `view/compare-session.test.ts` both compute an expected width from
 * these numbers, so two copies could drift with each test still asserting a
 * width worked out from its own.
 */

import { vi } from 'vitest';

/** The width of each character, in px. */
export const CHARACTER = 10;
/** The width of a "…", in px. */
export const ELLIPSIS = 8;

/** Install the widths; the returned function takes them away again. */
export function fakeTextMetrics(): () => void {
	const ranges = vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
		return new DOMRect(0, 0, this.endOffset * CHARACTER, 20);
	});
	const boxes = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return new DOMRect(0, 0, this.textContent === '…' ? ELLIPSIS : 0, 20);
	});
	return () => {
		ranges.mockRestore();
		boxes.mockRestore();
	};
}
