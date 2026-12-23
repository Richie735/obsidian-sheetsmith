/*
 * Moving drawn elements without losing the reader's focus
 * (`docs/features/sorted-entries.md` D9, D11).
 *
 * A sorted list reorders the entries it already drew rather than drawing them
 * again, so an open record stays open and a draft keeps its text. But a browser
 * drops focus from an element the moment it, or an ancestor, is moved in the
 * document, so a reorder would leave the reader on the body. **One copy**,
 * because a Table and a Record set each move entries at a re-sort and at a
 * release, and a fifth copy of a three-line put-back is the one that forgets
 * `preventScroll`.
 */

/**
 * Run `move`, then put focus back on the element that had it, where the move
 * dropped it and the element is still in the document. It does not scroll:
 * the reader is where they were, only the entries around them moved.
 */
export function moveKeepingFocus(doc: Document, move: () => void): void {
	const active = doc.activeElement;
	move();
	if (active !== null && active.instanceOf(HTMLElement) && active.isConnected && doc.activeElement !== active) {
		active.focus({ preventScroll: true });
	}
}
