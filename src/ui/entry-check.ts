/**
 * **A checkbox in a label of its own**, so the whole label is what a finger
 * presses. The class it stamps is the one the stylesheet's forced-colors mark
 * is scoped to, so a checkbox made here keeps its state in that mode.
 *
 * `checkField` in `editor/list-fields.ts` is the layout editor's, which draws a
 * settings row round its own.
 */
export function drawEntryCheck(into: HTMLElement, className: string): { el: HTMLElement; box: HTMLInputElement } {
	const el = into.createEl('label', { cls: 'sheetsmith-entry-check' });
	el.addClass(className);
	return { el, box: el.createEl('input', { type: 'checkbox' }) };
}
