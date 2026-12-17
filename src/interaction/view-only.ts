/*
 * The mark a control wears where its press changes what is shown and writes
 * nothing to the note (`docs/features/character-snapshots.md` § Read-only).
 *
 * A snapshot is drawn read-only by one pass over the finished grid,
 * `view/freeze-controls.ts`, which blocks every control it finds. A few controls
 * only move the reader's posture — a tab, a record's disclosure, a group's
 * collapse — and a snapshot that could not open its second tab would hide half
 * of what the sheet showed. Those carry this attribute and the pass lets them
 * through.
 *
 * **One constant in the gesture vocabulary**, because two parties read it: the
 * components that set it and the pass that honours it. In `interaction/` rather
 * than in either, since a component may import from here and the pass in
 * `view/` must name no component. A component that forgets the mark has its
 * control blocked in a snapshot, which fails safe: nothing writes, and the
 * reader loses a view of something rather than the character.
 *
 * **Not a §4.1 member.** It changes nothing on a live sheet, where nothing
 * reads it.
 */

/** The attribute itself, as a selector reads it. */
export const VIEW_ONLY_ATTRIBUTE = 'data-sheetsmith-view-only';

/**
 * Mark `element` as a control whose press changes only what is shown. Set on
 * the element that receives the press, or on a row that owns the press for
 * everything inside it.
 */
export function markViewOnly(element: HTMLElement): void {
	element.setAttribute(VIEW_ONLY_ATTRIBUTE, '');
}
