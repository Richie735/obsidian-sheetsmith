/*
 * The pointer gestures a test presses a control with.
 *
 * Extracted because `press` had been redeclared three times inside
 * `pool.test.ts` and once more in `table.test.ts`, over some thirty dispatch
 * sites, which is past PATTERNS §1's extract-at-three by any reading. The event
 * shape is the thing shared: `pointerId` is what `scrub.ts` and `track.ts`
 * match a move against its own down, and `button: 0` is what `pool.ts` and
 * `scrub.ts` check before treating a press as one.
 *
 * **The rule is the shape, not the event name**, and `cancel` arrived on the
 * second consumer rather than the third for that reason: a `pointercancel`
 * carrying a `pointerId` and no coordinates is the same one-step tier §1 puts a
 * timing or a set on, so a guard test over two copies could only assert they
 * still agree — which is what one name says for free. It was found the way that
 * section's other gaps were: the guard beside this module enumerated
 * `pointerdown|pointerup` and so could not see a third bare type. It names all
 * three now.
 *
 * `src/test/` rather than beside a component, because §2 names this folder for
 * scaffolding and no component owns a gesture every component is driven by.
 *
 * Not here, and both exclusions are the same rule — a gesture belongs to this
 * module only where the event shape is the whole of what is shared:
 *
 * - **The drag sequences.** A scrub is a down, a run of moves at rising
 *   `clientX`, and an up at the last of them — spelled once per test that needs
 *   it, because each one chooses its own coordinates.
 * - **The keyboard presses.** `card.test.ts`, `track.test.ts` and
 *   `layout-editor.test.ts` each keep a `pressKey`. **Three is where §1's ladder
 *   extracts, so this is a departure**, and it does not turn on the count —
 *   which is what the earlier wording here got wrong, arguing from "two
 *   consumers" and going stale the moment a third arrived.
 *
 *   What it turns on: **a key carries nothing a caller can silently get wrong.**
 *   `pointerId` is what a later move or up is matched against, and `button: 0` is
 *   what production checks before treating a press as one, so a test that spells
 *   either wrong drives nothing and passes anyway. That silent class is the whole
 *   of what this module prevents. A `keydown`'s one load-bearing field is `key`,
 *   and it is the argument — spell it wrong and the assertion behind it fails.
 *
 *   Nor are the three one shape. Each resolves its own target: Card's takes the
 *   input, Track's takes the card and finds the run inside it, the editor's
 *   addresses a block by focus token because the block it pressed is detached by
 *   the time the next key goes out. And they disagree about `cancelable` — the
 *   editor's sets it and asserts on `defaultPrevented`, Card's does not set it,
 *   Track's sets it and reads it nowhere. §1's test for merging is that the only
 *   thing a guard could check is that the copies still agree; a merge here would
 *   have to pick one of three answers to that field.
 *
 *   Named `pressKey` rather than `press` so that `press` means one gesture across
 *   the repository: the retired backlog row counted Card's keyboard helper as a
 *   fifth copy of the pointer press, which is the mistake the shared name
 *   invites.
 */

import { vi } from 'vitest';

/**
 * The element a gesture lands on.
 *
 * Nullable for one reason: `noUncheckedIndexedAccess` types `steps[0]` off a
 * `NodeListOf` as `HTMLButtonElement | undefined`, and threading a guard through
 * thirty call sites to say so buys nothing.
 *
 * **It is not a licence for a query that missed, and the caller owes the
 * assertion this cannot make.** These helpers no-op on nothing, where
 * `table.test.ts`'s own `press` took a non-optional `HTMLElement` and threw. So
 * a gesture test whose selector stops matching now presses nothing and reports
 * nothing, unless something after the gesture dereferences the element without
 * `?.` — a later `.click()`, a `.getAttribute()`, or an explicit throw. That
 * deref is what keeps the test from passing vacuously (§10), and it is the
 * caller's to write.
 */
type Target = Element | null | undefined;

/**
 * Put the pointer down and leave it there.
 *
 * The half a hold is made of, and on its own the whole of a press that must not
 * end: a `pointerup` cancels the long-press timer, so a test waiting for one
 * presses without releasing.
 *
 * **`cancelable`, because a real `pointerdown` is** — and without it the
 * instrument was kinder than the thing in a way that hid a whole fact. A control
 * that takes the press from something underneath it does so with
 * `preventDefault`, and on a non-cancelable event that call runs and observes as
 * nothing: `defaultPrevented` stays false whether the line is there or not. So a
 * gesture whose entire reason was taking the press could not be driven, and
 * deleting the line left the suite green (`docs/UI.md` §11's own rule about the
 * instrument agreeing with the thing). Overridable through `init` for a case that
 * wants the other shape.
 */
export function pressDown(el: Target, init: PointerEventInit = {}): void {
	el?.dispatchEvent(
		new PointerEvent('pointerdown', {
			pointerId: 1,
			button: 0,
			cancelable: true,
			...init,
		}),
	);
}

/**
 * Press, and report whether the control took the press for itself.
 *
 * The observable half of `preventDefault` on a `pointerdown`, which is how a
 * control claims a gesture the browser would otherwise spend on it. It exists
 * now to assert the *negative*: a modifier cell has one gesture, so nothing
 * takes its press away, and a case saying so is what keeps the second gesture
 * from being reintroduced quietly. It asserts the positive too: the canvas's
 * select step claims a press only on a block a touch may drag
 * (`schematic-gestures.test.ts`). Here rather than in a component's own cases
 * because it is a gesture a test presses a control with, which is what this
 * file holds (`docs/PATTERNS.md` §2).
 *
 * `init` carries what a press on a grid needs besides, its coordinates; it is
 * spread under `pointerType`, so the pointer named here is the one pressed even
 * where `init` names another (`layout-editor-pane.ts`'s `at` names a mouse).
 */
export function prevented(
	el: Target,
	pointerType: string,
	init: PointerEventInit = {},
): boolean {
	const down = new PointerEvent('pointerdown', {
		pointerId: 1,
		button: 0,
		cancelable: true,
		...init,
		pointerType,
	});
	el?.dispatchEvent(down);
	return down.defaultPrevented;
}

/** Lift the pointer, ending whatever gesture was under it. */
export function release(el: Target, init: PointerEventInit = {}): void {
	el?.dispatchEvent(
		new PointerEvent('pointerup', {
			pointerId: 1,
			button: 0,
			cancelable: true,
			...init,
		}),
	);
}

/**
 * Take the pointer away, the way a system gesture or a lost device does.
 *
 * Named for the event and not for what a control does about it, which is the
 * whole of why it can be shared. The two callers disagree about the policy:
 * `schematic-gestures.test.ts` drives a schematic that treats a cancel as an abandon
 * and puts the block back, and `pool.test.ts` drives a stepper that keeps what a
 * hold had already reached — the repeat stops and that value is still written. A
 * name carrying either answer would be wrong at the other site.
 *
 * The `pointerId` is not read by either: `hold-repeat.ts` and the schematic both
 * treat a cancel as unconditional. It stays because it is what makes this a
 * *bare* pointer event to the guard beside this module, whose predicate is a
 * `pointerId` or a `button` with no coordinates. Drop it as dead weight and a
 * hand-written cancel stops being something that check can see, which is how the
 * two copies got here in the first place.
 */
export function cancel(el: Target, init: PointerEventInit = {}): void {
	el?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, ...init }));
}

/**
 * A full pointer press: down, then up.
 *
 * A mouse's or a pen's, which is what a press with no `pointerType` stands for
 * here; a finger's is `fingerTap`. A stepper lands its step on the way down —
 * feedback belongs on the press — and its commit on the way up, so a hold writes
 * the note once rather than once per repeat. Both halves carry `init`, because a
 * modifier held through a press is held through both.
 */
export function press(el: Target, init: PointerEventInit = {}): void {
	pressDown(el, init);
	el?.dispatchEvent(
		new PointerEvent('pointerup', { pointerId: 1, button: 0, ...init }),
	);
}

/**
 * Press and keep holding for `ms` of fake time. Requires fake timers.
 *
 * The gesture repeat and the long press are both timing the control owns, and
 * §10 puts that beside the control's other gesture tests rather than in a file
 * of its own. Releasing is the caller's, because what the release proves — that
 * the run commits once, that a bubble was already open — is the assertion.
 */
export function hold(el: Target, ms: number, init: PointerEventInit = {}): void {
	pressDown(el, init);
	vi.advanceTimersByTime(ms);
}

/**
 * Press a field the way a browser does when the press focuses it: down, focus,
 * up, click (`docs/features/number-field-focus-select.md`).
 *
 * Focus is the one step a dispatched event does not cause under happy-dom, so
 * it is called here, and only where the field is not already focused — a press
 * into a focused field moves no focus in a browser either, which is what the
 * second-press rule is about. On a phone the focus comes after `pointerup`,
 * from the synthesised mouse events; nothing under test reads that order, and
 * `click` is last on every engine, which is what the touch reselect rides on.
 */
export function pressToFocus(field: HTMLElement, pointerType: string): void {
	pressDown(field, { pointerType });
	if (field.ownerDocument.activeElement !== field) field.focus();
	release(field, { pointerType });
	field.click();
}

/**
 * A finger's whole tap: down, held still for `ms` of fake time where given, up,
 * the browser's own `mousedown`, and the `click` that ends it.
 *
 * `click` is what a control answers a finger on (`interaction/finger-tap.ts`),
 * and it carries a count of 1: a count of 0 is a key's or a screen reader's, so
 * `el.click()` would drive their route and pass for a tap. `mousedown` is sent
 * only where the press was not prevented, which is the browser's rule and what
 * moves focus there. It is not followed by a focus here: `pressToFocus` is the
 * tap that gives a field one.
 */
export function fingerTap(el: Target, { x = 0, y = 0, ms = 0 } = {}): void {
	const shape = { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y };
	const down = new PointerEvent('pointerdown', { ...shape, pointerId: 1, pointerType: 'touch' });
	el?.dispatchEvent(down);
	if (ms > 0) vi.advanceTimersByTime(ms);
	el?.dispatchEvent(new PointerEvent('pointerup', { ...shape, pointerId: 1, pointerType: 'touch' }));
	if (!down.defaultPrevented) el?.dispatchEvent(new MouseEvent('mousedown', { ...shape, detail: 1 }));
	el?.dispatchEvent(new MouseEvent('click', { ...shape, detail: 1 }));
}

/** How a finger that only passes over a control leaves it. */
export type PassEnd = 'lift' | 'cancel';

/**
 * A finger that lands on a control on its way somewhere else: down, two moves
 * sideways, and then one of the two ends a browser gives it. **`cancel`** is a
 * scroll the browser took; **`lift`** is Obsidian's sidebar swipe, which the app
 * handles itself by cancelling each `touchmove`, so no scroll claims the
 * pointer and the page sees an ordinary `pointerup`. Neither ends in a `click`.
 *
 * Here although a drag is not (the header), because no caller chooses anything
 * about it but where it lands: what is shared is the sequence and its missing
 * `click`. It travels past every threshold a control has and bubbles as the
 * browser's own events do, since a Pool's card hears a press from inside it.
 */
export function fingerPass(el: Target, end: PassEnd, from = { x: 0, y: 0 }): void {
	const at = (type: string, x: number): void => {
		el?.dispatchEvent(
			new PointerEvent(type, {
				pointerId: 1,
				pointerType: 'touch',
				button: type === 'pointermove' ? -1 : 0,
				bubbles: true,
				cancelable: type !== 'pointercancel',
				clientX: x,
				clientY: from.y,
			}),
		);
	};
	at('pointerdown', from.x);
	at('pointermove', from.x + 20);
	at('pointermove', from.x + 40);
	at(end === 'lift' ? 'pointerup' : 'pointercancel', from.x + 40);
}
