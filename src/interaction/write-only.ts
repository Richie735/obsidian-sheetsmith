/*
 * The mark a control wears where it exists only to write
 * (`docs/features/character-snapshots.md` § Read-only).
 *
 * A stepper, an add-row, a remove-row: each shows nothing of the character and
 * only changes it. On a snapshot such a control can never do the one thing it
 * is for, so the freeze pass (`view/freeze-controls.ts`) takes it out of the
 * tab order and the accessibility tree, and the snapshot's stylesheet hides it.
 * A control that also shows state (a Track segment, a level ring, a checkbox,
 * a modifier door's account) does not carry this mark: it stays drawn and is
 * blocked, since hiding it would hide what the character was.
 *
 * **Two ways out of sight**, chosen by the component, which is the one that
 * knows its own layout: `'remove'` where the control's absence moves nothing
 * else (an add row at a card's foot), `'keep'` where it would (the steppers a
 * Pool's number sits between, a remove column a table's widths count on), so
 * the control keeps its space and the component does not reflow.
 *
 * **The view-only mark's twin, in `interaction/` for the same reason**
 * (`interaction/view-only.ts`): two parties read it, the components that set it
 * and the pass that honours it, and a component may import from here where the
 * pass in `view/` must name no component. It says nothing about snapshots: on a
 * live sheet nothing reads it.
 *
 * **Not a §4.1 member.** It changes nothing on a live sheet.
 */

/** The attribute itself; its value is the space the control keeps. */
export const WRITE_ONLY_ATTRIBUTE = 'data-sheetsmith-write-only';

/** Whether a hidden write-only control gives up its space or keeps it. */
export type WriteOnlySpace = 'remove' | 'keep';

/**
 * Mark `element` as a control whose press only writes: a snapshot hides it.
 * Set on the control, or on a wrapper holding nothing but such controls.
 */
export function markWriteOnly(element: HTMLElement, space: WriteOnlySpace): void {
	element.setAttribute(WRITE_ONLY_ATTRIBUTE, space);
}
