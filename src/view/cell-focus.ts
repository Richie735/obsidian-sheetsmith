/*
 * Putting focus back after the sheet rebuilds.
 *
 * The view re-renders on every committed edit, which detaches whatever control
 * the user had tabbed or clicked into while the rebuild's layout read was in
 * flight. Structural identity survives that rebuild where the layout has not
 * changed — which cell, which control inside it, where the caret was — so it is
 * captured before the grid is emptied and applied after it is rebuilt.
 *
 * Its own module because it is the part with no view in it: two pure functions
 * over a root element, which is what makes the one rule with a trap in it
 * testable at all. `SheetView` cannot be built without a workspace around it.
 */

import { markPointerFocus, POINTER_FOCUS } from '../interaction/pointer-focus';
import { FOCUS_KEY_ATTRIBUTE, keyedEntry } from '../ui/focus-key';

/**
 * What counts as a control for the purpose of putting focus back.
 *
 * One constant because capture and restore have to agree exactly: they identify
 * a control by its index among these, so a selector that listed one more kind on
 * one side than the other would restore focus to the wrong control rather than
 * fail visibly. Anchors are here because a cell may hold a rendered wikilink.
 *
 * Exported because the component tests that assert a control keeps its index
 * across a rebuild were each carrying their own copy of it, which is three
 * answers to "what does the view count?" and two of them silently stale the
 * moment this one grows a kind (PATTERNS §1).
 */
export const FOCUSABLE = 'input, select, textarea, button, a[href]';

/**
 * The sheet's cells, in document order: what a saved cell index counts.
 *
 * One function because an index captured against one list and restored against
 * another lands on the wrong cell rather than failing, and four sites across this
 * module and `cell-scroll.ts` were each spelling the query (`docs/PATTERNS.md`
 * §1, share the application).
 */
export function sheetCells(root: HTMLElement): Element[] {
	return Array.from(root.querySelectorAll('.sheetsmith-cell'));
}

export interface CapturedFocus {
	cell: number;
	control: number;
	start: number | null;
	end: number | null;
	/** Whether a pointer focused it, so it goes on drawing no ring. */
	byPointer: boolean;
	/**
	 * The nearest entry around the control that carries a stored identity, and
	 * the control's index among that entry's controls: null where none does.
	 * A sorted list stamps one per row or record, since a re-sort makes the
	 * cell-wide index name another entry (`docs/features/sorted-entries.md` D10).
	 */
	keyed: { key: string; control: number } | null;
}

/**
 * Where `active` sits by stored identity: its nearest keyed entry inside
 * `scope` (`ui/focus-key.ts`), and its index among that entry's controls.
 */
function keyedPosition(
	scope: Element,
	active: Element,
): { key: string; control: number } | null {
	const entry = active.closest(`[${FOCUS_KEY_ATTRIBUTE}]`);
	if (!entry || !scope.contains(entry)) return null;
	const key = entry.getAttribute(FOCUS_KEY_ATTRIBUTE);
	if (key === null) return null;
	const control = Array.from(entry.querySelectorAll(FOCUSABLE)).indexOf(active);
	return control < 0 ? null : { key, control };
}

/** The control a keyed position names inside `scope`, or null. */
function keyedControl(
	scope: ParentNode,
	position: { key: string; control: number },
): HTMLElement | null {
	const entry = keyedEntry(scope, position.key);
	const control = entry?.querySelectorAll(FOCUSABLE)[position.control];
	return control && control.instanceOf(HTMLElement) ? control : null;
}

/**
 * The cell holding this element, as an index into `root`'s cells, or -1.
 *
 * **The innermost one.** A container's children each get a cell of their own on
 * the container's inner grid, so a control inside a group sits in two cells at
 * once, and `querySelectorAll` returns them in document order with the ancestor
 * first. Taking the first match would number every child's controls against the
 * whole group — so adding a card to a group would renumber every control after
 * it, and a commit racing a rebuild would land focus on a different component.
 * The last match is the cell the control actually belongs to, which is what
 * keeps a control's identity local to its own component.
 *
 * A reverse scan rather than `findLastIndex`, which is ES2023 and past what
 * `tsconfig.json` declares.
 *
 * Exported because `cell-scroll.ts` keys a scroller by the same cell, for the
 * same reason, and a second copy is a second answer to which cell that is.
 */
export function innermostCell(cells: readonly Element[], active: Element): number {
	for (let i = cells.length - 1; i >= 0; i--) {
		if (cells[i]?.contains(active)) return i;
	}
	return -1;
}

export function captureFocus(root: HTMLElement): CapturedFocus | null {
	const active = root.ownerDocument.activeElement;
	// instanceOf rather than instanceof: constructors are per-window, and the
	// sheet may live in a popout.
	if (!active || !active.instanceOf(HTMLElement) || !root.contains(active)) {
		return null;
	}
	const cells = sheetCells(root);
	const cellIndex = innermostCell(cells, active);
	if (cellIndex < 0) return null;
	const controls = Array.from(
		(cells[cellIndex] as Element).querySelectorAll(FOCUSABLE),
	);
	const controlIndex = controls.indexOf(active);
	if (controlIndex < 0) return null;
	const input = active.instanceOf(HTMLInputElement) ? active : null;
	return {
		cell: cellIndex,
		control: controlIndex,
		start: input ? input.selectionStart : null,
		end: input ? input.selectionEnd : null,
		byPointer: active.classList.contains(POINTER_FOCUS),
		keyed: keyedPosition(cells[cellIndex] as Element, active),
	};
}

/**
 * Put focus back. Returns the control where it was found **by its entry's
 * stored identity**, which the caller brings into view once the sheet's own
 * scroll is back (`sheet-posture.ts`), and null otherwise.
 *
 * **The key first, the index second.** A key is stamped only while a list is
 * sorted, so an unsorted list never reaches the first branch and restores
 * exactly as it always has. Where the keyed entry is gone (the row was
 * deleted), the cell-wide index takes over, as it would have anyway.
 */
export function restoreFocus(
	root: HTMLElement,
	saved: CapturedFocus | null,
): HTMLElement | null {
	if (!saved) return null;
	const cell = sheetCells(root)[saved.cell];
	if (!cell) return null;
	const byKey = saved.keyed === null ? null : keyedControl(cell, saved.keyed);
	if (byKey !== null) {
		focusWithCaret(byKey, saved);
		return byKey;
	}
	const controls = cell.querySelectorAll(FOCUSABLE);
	/*
	 * **A saved index past the end lands on the cell's last control, not on
	 * nothing.** The cell can hold *fewer* controls after a rebuild than before
	 * one, and the index then resolves to `undefined` — which used to return
	 * silently and drop focus to the body, the exact outcome PATTERNS §5 records
	 * as the reason not to repaint a cell optimistically.
	 *
	 * The case that made it reachable is a Rich text block drawn by the app's own
	 * renderer. Its rendered layer is tabbable whenever its field is not focused,
	 * so Shift-Tab backwards out of an edited field in the next component lands on
	 * the last anchor in the block — and that same Shift-Tab commits, which
	 * rebuilds the sheet. `MarkdownRenderer.render` is asynchronous, so at restore
	 * time the block holds its textarea and an empty layer, and an anchor captured
	 * at index 2 has nowhere to go. Measured, not reasoned: `cell-focus.test.ts`
	 * drives it, and the fallback painter is synchronous so the harness cannot
	 * show it.
	 *
	 * A near-miss rather than a cure, and the difference is worth stating: the
	 * anchor the reader was on does not exist yet and cannot be restored by index
	 * or by identity. What this buys is that focus stays inside the component the
	 * reader was in, so one more Shift-Tab resumes where they were going instead of
	 * starting again from the top of the sheet. `docs/UI.md` §12 holds the residue.
	 *
	 * It is also the right answer for the cases that were already reachable and
	 * silently doing nothing — a table row deleted under the caret, a card that
	 * lost a field to a layout edit — where the last remaining control in the cell
	 * is the nearest thing to where focus was.
	 */
	const control = controls[saved.control] ?? controls[controls.length - 1];
	if (!control || !control.instanceOf(HTMLElement)) return null;
	focusWithCaret(control, saved);
	return null;
}

/** Focus a restored control without scrolling, and put a field's caret back where it was. */
function focusWithCaret(control: HTMLElement, saved: CapturedFocus): void {
	control.focus({ preventScroll: true });
	if (saved.byPointer) markPointerFocus(control);
	if (control.instanceOf(HTMLInputElement) && saved.start !== null) {
		control.setSelectionRange(saved.start, saved.end);
	}
}

/**
 * Bring `control` into view vertically inside `root` and every scroller between
 * them, by the least distance, and only where it is outside one. WCAG 2.2's
 * Focus Not Obscured: a row a re-sort moved off screen would otherwise keep
 * focus out of sight, since the restore above passes `preventScroll`.
 *
 * **Vertical only, and by hand rather than `scrollIntoView`**, whose inline
 * axis would move a Table's sideways offset, which is
 * `table-scroll-across-rebuild.md`'s to keep. A scroller between is one whose
 * content overflows it; the root always counts, being the sheet's scroller.
 */
export function revealVertically(root: HTMLElement, control: HTMLElement): void {
	const scrollers: HTMLElement[] = [];
	for (let node = control.parentElement; node !== null; node = node.parentElement) {
		if (node === root) break;
		if (node.scrollHeight > node.clientHeight) scrollers.push(node);
	}
	if (root.contains(control)) scrollers.push(root);
	for (const scroller of scrollers) {
		const box = scroller.getBoundingClientRect();
		const rect = control.getBoundingClientRect();
		if (rect.top < box.top) scroller.scrollTop -= box.top - rect.top;
		else if (rect.bottom > box.bottom) {
			scroller.scrollTop += Math.min(rect.bottom - box.bottom, rect.top - box.top);
		}
	}
}
