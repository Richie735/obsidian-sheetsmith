/*
 * The stored identity a drawn list entry carries while its drawn order is not
 * its stored one (`docs/features/sorted-entries.md` D10).
 *
 * A sorted Table or Record set draws its rows in an order the note does not
 * hold, so the view's focus restore, which finds a control by its index among
 * its cell's controls, would name another entry after a re-sort. Each entry is
 * stamped with the position it was built from — `row:<at>`, `declared:<index>`
 * or `record:<at>` — and the restore tries that first.
 *
 * **One attribute, one writer, one finder**, because the components stamp it
 * and `view/cell-focus.ts` reads it, and a spelling that drifted on one side
 * would fall back to the index without a word. `ui/` rather than `view/` or
 * `components/`, since it knows neither: an attribute name and two DOM helpers
 * are the whole vocabulary (`docs/PATTERNS.md` §2).
 *
 * **On the sheet, stamped only while a list is sorted**, so an unsorted list's
 * markup is exactly what it was before sorting existed. A copy nobody sees
 * (`RenderContext.unseen`) has every entry stamped: `view/sheet-trial.ts` tells
 * one entry's `?` from another's by it, and a new record moves the rest of a
 * grouped list with no sort at all.
 */

/** The attribute itself. */
export const FOCUS_KEY_ATTRIBUTE = 'data-sheetsmith-focus-key';

/** Stamp an entry with its stored identity. */
export function stampFocusKey(entry: HTMLElement, key: string): void {
	entry.setAttribute(FOCUS_KEY_ATTRIBUTE, key);
}

/** The entry inside `scope` whose stored identity is `key`, or null. */
export function keyedEntry(scope: ParentNode, key: string): HTMLElement | null {
	for (const entry of Array.from(scope.querySelectorAll(`[${FOCUS_KEY_ATTRIBUTE}]`))) {
		if (entry.getAttribute(FOCUS_KEY_ATTRIBUTE) === key && entry.instanceOf(HTMLElement)) {
			return entry;
		}
	}
	return null;
}
