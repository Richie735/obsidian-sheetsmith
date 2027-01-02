/*
 * The focus ring is the keyboard's.
 *
 * A control that a pointer focused wears a class until a key is pressed on it or
 * it loses focus, and the stylesheet reads the class to draw no ring. Spelled
 * here rather than trusted to `:focus-visible` alone: a focus given by script,
 * as a finger's tap on a step button and the view's own restore after a rebuild
 * are, is visible or not by what was focused before it, so one gesture would
 * draw two different answers.
 */

/** The class a control wears while a pointer, not a key, gave it focus. */
export const POINTER_FOCUS = 'sheetsmith-pointer-focus';

/** Mark `el` as focused by a pointer, until a key or a blur says otherwise. */
export function markPointerFocus(el: HTMLElement): void {
	if (el.classList.contains(POINTER_FOCUS)) return;
	el.classList.add(POINTER_FOCUS);
	const clear = (): void => {
		el.classList.remove(POINTER_FOCUS);
		el.removeEventListener('keydown', clear);
		el.removeEventListener('blur', clear);
	};
	el.addEventListener('keydown', clear);
	el.addEventListener('blur', clear);
}
