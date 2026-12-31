/*
 * A press outside something that is open, which closes it: every press of its window
 * heard, and what is let go only once the press that closed it is over. What opened, and
 * what of it is held until then, is whoever's asks.
 */

/** How long a press that ended may still be about to click, which a finger's does after its end. */
const CLICKS_WITHIN = 300;
/** What a press ends with, or what comes after one whose end was not heard. */
const ENDS = ['click', 'pointerup', 'pointercancel', 'pointermove', 'keydown', 'change', 'focusout'] as const;

/** Hear every press in the window an element is in, and in another once its tab is moved there. Answers how to stop. */
export function hearPresses(within: HTMLElement, heard: (event: Event) => void): () => void {
	let doc = within.ownerDocument;
	const stopFollowing = within.onWindowMigrated((win) => {
		doc.removeEventListener('pointerdown', heard, true);
		doc = win.document;
		doc.addEventListener('pointerdown', heard, true);
	});
	doc.addEventListener('pointerdown', heard, true);
	return () => {
		stopFollowing();
		doc.removeEventListener('pointerdown', heard, true);
	};
}

/**
 * Do something once the press that is down on `pressed` has been answered, and answer
 * how to call it off. **One on a menu is over when that has a choice, or is left**: it
 * opens as it is pressed, where it was then, and what is heard of the pointer over it
 * says nothing of whether it is still open.
 */
export function onPressEnd(win: Window, pressed: Node, act: () => void): () => void {
	const menuOf = (on: EventTarget | null): Element | null => (on as Partial<Element> | null)?.closest?.('select') ?? null;
	const menu = menuOf(pressed);
	let timer = 0;
	const isEnd = ({ type, target, buttons }: Event & { buttons?: number }): boolean => {
		if (menu !== null && menuOf(target) === menu) return type === 'change' || type === 'focusout';
		return type !== 'focusout' && (type !== 'pointermove' || buttons === 0);
	};
	const onEnd = (event: Event): void => {
		if (!isEnd(event)) return;
		win.clearTimeout(timer);
		// After every listener of this event, since what was pressed is one of them.
		timer = win.setTimeout(act, event.type === 'pointerup' ? CLICKS_WITHIN : 0);
	};
	for (const name of ENDS) win.addEventListener(name, onEnd, true);
	return () => {
		win.clearTimeout(timer);
		for (const name of ENDS) win.removeEventListener(name, onEnd, true);
	};
}
