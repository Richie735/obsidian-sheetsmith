/*
 * A finger answers a control by finishing a tap on it, never by passing over it.
 *
 * A finger that scrolls the sheet, or swipes Obsidian's sidebar open, goes down
 * on whatever is under it, exactly as a tap does. So a control acting on
 * `pointerdown` is changed by every scroll that starts on it. This module holds
 * the one rule every such control follows, decided **per press by
 * `pointerType`** and never by platform: a mouse or a pen keeps the answer it
 * has on the way down, and a finger waits for the end.
 *
 * **The end is `click`, not `pointerup`.** The two ways of passing over end
 * differently, and only `click` tells both from a tap:
 *
 * - a scroll the browser took ends in `pointercancel`;
 * - a sidebar swipe ends in an ordinary `pointerup`, because the app handles it
 *   itself and cancels each `touchmove`, so nothing ever claims the pointer;
 * - neither is followed by a `click`, while a tap that wobbles a few pixels is.
 *
 * It is also the event a phone raises its keyboard from, and one a snapshot
 * already cancels (`view/freeze-controls.ts`), where it lets `pointerup` by.
 *
 * It owns no outcome: what a tap does is each caller's.
 *
 * **While a finger is down it also holds every run of taps still waiting to be
 * written** (`commit-window.ts`), in any sheet and whichever control it went down on: the
 * write would redraw the control under it. They count again once it lifts or is
 * taken away.
 */

import { holdFingerRuns, releaseFingerRuns } from './commit-window';

/**
 * How far a finger may drift and still be holding still. Ten pixels is iOS's own
 * allowance for a long press; the app decides a swipe at five.
 */
const DRIFT = 10;

/** Whether a press is a finger's, and so is answered at its end. */
export function byFinger(event: PointerEvent): boolean {
	return event.pointerType === 'touch';
}

/** Whether the pointer has left the spot it went down on. */
export function hasDrifted(down: PointerEvent, now: PointerEvent): boolean {
	return Math.hypot(now.clientX - down.clientX, now.clientY - down.clientY) > DRIFT;
}

/**
 * Hold every sheet's waiting runs until this finger lifts or is taken away.
 *
 * Heard on the window and not on what was pressed, which another sheet's write
 * may have taken out of the document by then: its end would never arrive there,
 * and the runs would wait for the next press. Capturing, so a run counts again
 * before the control adds the step this press made.
 */
function holdRunsFor(press: PointerEvent, win: Window): void {
	holdFingerRuns();
	const ends = ['pointerup', 'pointercancel'] as const;
	const over = (event: PointerEvent): void => {
		if (event.pointerId !== press.pointerId) return;
		for (const end of ends) win.removeEventListener(end, over, true);
		releaseFingerRuns();
	};
	for (const end of ends) win.addEventListener(end, over, true);
}

/**
 * Call `tap` when a finger finishes a tap on `el`, with the `click` that ended
 * it. Calls nothing for a mouse, a pen, a key or a screen reader, whose routes
 * stay the caller's own.
 *
 * `claims` says which presses are the caller's, where `el` holds controls with
 * answers of their own. A claimed press is prevented on the way down: it stops
 * neither a scroll nor the `click`, and it keeps the browser's own mouse events
 * from moving focus off the field in use before the tap is over.
 */
export function onFingerTap(
	el: HTMLElement,
	tap: (event: MouseEvent) => void,
	claims: (event: PointerEvent) => boolean = () => true,
): void {
	let down = false;

	el.addEventListener('pointerdown', (event) => {
		// Claimed or not: a write under the finger would rebuild whatever it is on.
		if (byFinger(event)) holdRunsFor(event, el.win);
		down = byFinger(event) && claims(event);
		if (down) event.preventDefault();
	});
	el.addEventListener('pointercancel', () => {
		down = false;
	});
	el.addEventListener('click', (event) => {
		// A key's click, and a screen reader's, carries no count, whatever came
		// before it.
		if (!down || event.detail === 0) return;
		down = false;
		tap(event);
	});
}

/**
 * Call `act` as a press on `el` is sure to be one, before the browser acts on
 * it: on the way down for a mouse or a pen, and for a finger at the `mousedown`
 * the browser sends only for a tap that finished.
 *
 * For a control whose answer is the browser's own, where `click` is too late:
 * that `mousedown` is what focuses a button and opens a menu. It may run twice
 * for a mouse, so `act` says what holds rather than what changes.
 */
export function onPressSettled(el: HTMLElement, act: () => void): void {
	el.addEventListener('pointerdown', (event) => {
		if (!byFinger(event)) act();
	});
	el.addEventListener('mousedown', act);
}
