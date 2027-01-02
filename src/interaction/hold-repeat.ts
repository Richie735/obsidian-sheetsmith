/*
 * A button that repeats while it is held.
 *
 * Gesture, not component: what it steps, what the step is called and what the
 * button looks like are all the caller's. It owns the timing — when a hold
 * starts repeating, how the repeat accelerates, and the floor it accelerates
 * to — because those are the numbers that decide whether holding a button
 * feels like holding a button, and a second control choosing its own would
 * mean two controls that behave differently for no reason a user could name.
 *
 * The class name is passed in rather than chosen here. This module has no
 * business naming the caller's surface, and the caller already owns the
 * stylesheet rule.
 */

import type { CommitWindow } from './commit-window';
import { byFinger, hasDrifted, onFingerTap } from './finger-tap';
import { markPointerFocus } from './pointer-focus';

/** How far one press moves the value, and how far with Shift held. */
const STEP = 1;
const STEP_SHIFT = 10;

/** Before a held step button starts repeating, and the floor it accelerates to. */
const HOLD_DELAY = 400;
const HOLD_FLOOR = 40;
/**
 * A ten-step gets a slower floor than a one-step. The ramp accelerates how
 * often a step lands, and Shift multiplies how far each one goes — together
 * they reached 250 a second, which covers ground faster than any flick while
 * the throw beside it is bounded to a quarter of the range. Either the bound
 * is a principle or it is not.
 */
const HOLD_FLOOR_SHIFT = 120;
/** Each repeat lands sooner than the last, so a long press covers real ground. */
const HOLD_RAMP = 0.8;

/** What a step button moves: the caller's draft, never the note. */
export interface SteppedDraft {
	step: (delta: number) => void;
	/** Remember the draft as it stands, and answer how to put it back. */
	mark: () => () => void;
}

/** The run each step button belongs to, which its opposite shares. */
const runOf = new WeakMap<Element, CommitWindow>();

/**
 * A step button that repeats while held.
 *
 * Typically the most-pressed control on a surface, and the case it was built
 * for is a change of seven arriving at once — seven discrete presses for one
 * change was the largest single miss in the first caller. It answers a mouse
 * or a pen on pointer-down rather than on click, because feedback that waits for
 * release reads as lag.
 *
 * **A finger steps when its tap ends**, since on the way down a tap and a scroll
 * are the same press (`finger-tap.ts`). Held still for the same delay it starts
 * repeating, and the click that may follow that hold is swallowed. It takes the
 * focus onto the button and not the field, where it would raise a keyboard over
 * the sheet on every press, and leaves it alone where the field has it already.
 *
 * **A press cancelled before it repeats never happened**: the draft goes back to
 * what it held, rather than one step back, since a step held at a bound is not
 * undone by its opposite. One cancelled after keeps what it reached, which the
 * reader watched it reach.
 *
 * Every repeat moves the draft only; persistence happens once, on release.
 * Feedback continuous, persistence discrete (SPEC §4.2 states it for the first
 * caller, but it is the rule that keeps a two-second hold from committing
 * twenty times and rebuilding the surface under the finger).
 */
export function stepButton(
	doc: Document,
	field: HTMLInputElement,
	name: string,
	direction: 1 | -1,
	/** Class for the button. This module does not name the caller's surface. */
	className: string,
	draft: SteppedDraft,
	/**
	 * The run these steps belong to, kept open rather than closed by each.
	 * Consecutive taps are one gesture, and one commit; leaving the control
	 * flushes it.
	 */
	run: CommitWindow,
): HTMLButtonElement {
	// Parentless, and this one is a **design choice rather than something the
	// helper cannot do** (`PATTERNS.md` §5). A parent could be added to the
	// signature — both call sites have `controls` in hand — and the honest
	// argument against is not that the module refuses the caller's vocabulary,
	// since it already takes `className`, which is more of the caller's surface
	// than an element is.
	//
	// It is that returning a control and placing one are different jobs. The
	// caller composes its row from several of these plus an amount control, and
	// a builder that attached itself would decide the order of that row from
	// inside a module that knows nothing about it. Reversible, and cheap to
	// reverse; it is not a limit being reported.
	//
	// So the *global* `createEl`, which is the API member for exactly this: an
	// element with no parent. The prototype helper is that function with
	// `parent` filled in, which is the thing this deliberately has not got.
	const button = createEl('button', {
		cls: className,
		text: direction === 1 ? '+' : '−',
	});
	button.type = 'button';
	const verb = direction === 1 ? 'Increase' : 'Decrease';
	button.setAttribute('aria-label', `${verb} ${name}`);
	// Shift for ten was implemented and announced nowhere, which makes it an
	// affordance nobody can find. The tooltip is the cheapest place to say so.
	button.title = `${verb} ${name}. Hold to repeat, Shift for ten.`;

	runOf.set(button, run);

	const view = doc.defaultView;
	let timer: number | undefined;
	let delay = HOLD_DELAY;
	/** Removes the live Shift listeners for the hold in progress. */
	let untrackShift: (() => void) | null = null;
	/** Whether this press has repeated, which is what makes it a hold. */
	let repeated = false;
	/** Puts back what the press changed, until it repeats. */
	let undo: (() => void) | null = null;
	/** The finger's press, while one is down and has not drifted. */
	let finger: PointerEvent | null = null;

	const step = (shift: boolean): void => draft.step(direction * (shift ? STEP_SHIFT : STEP));

	const stop = (): void => {
		if (timer !== undefined) view?.clearTimeout(timer);
		timer = undefined;
		delay = HOLD_DELAY;
		untrackShift?.();
		untrackShift = null;
		undo = null;
		finger = null;
	};

	/** Whether this is a button of the run, which its opposite is too. */
	const inRun = (el: Element | null): el is HTMLElement => el !== null && runOf.get(el) === run;

	/** Focus where a finger's steps leave it: on the run, unless the field has it. */
	const takeFocus = (): void => {
		if (doc.activeElement === field) return;
		// Asked for, because iOS gives a tapped button no focus of its own.
		if (!inRun(doc.activeElement)) button.focus({ preventScroll: true });
		if (inRun(doc.activeElement)) markPointerFocus(doc.activeElement);
	};

	const begin = (event: PointerEvent): void => {
		// A second pointer arriving before the first lifts would overwrite the
		// timer and leave the old one repeating forever. Stylus plus finger is
		// enough to do it.
		stop();
		repeated = false;
		run.hold();
		const touched = byFinger(event);
		if (touched) finger = event;
		else {
			// Take focus deliberately rather than letting the press put it wherever
			// the browser would. It is the field the buttons adjust, so the arrow
			// keys carry on from here — and it gives the run a blur to flush on,
			// which is the only signal the caller gets that the user has moved away.
			event.preventDefault();
			field.focus();
			button.setPointerCapture(event.pointerId);
		}

		// Read per tick rather than once: a hold is a continuous gesture, so
		// pressing or releasing Shift part-way through has to change what the
		// rest of it does. Captured once, the key was inert after the press.
		let shift = event.shiftKey;
		const watch = (key: KeyboardEvent): void => {
			shift = key.shiftKey;
		};
		doc.addEventListener('keydown', watch);
		doc.addEventListener('keyup', watch);
		untrackShift = () => {
			doc.removeEventListener('keydown', watch);
			doc.removeEventListener('keyup', watch);
		};

		if (!touched) {
			undo = draft.mark();
			step(shift);
		}
		const tick = (): void => {
			// A rebuild took the button away under the press, so its release never
			// arrives here and nothing else would end this.
			if (!button.isConnected) {
				stop();
				return;
			}
			repeated = true;
			undo = null;
			step(shift);
			if (touched) run.soonByFinger();
			delay = Math.max(shift ? HOLD_FLOOR_SHIFT : HOLD_FLOOR, delay * HOLD_RAMP);
			timer = view?.setTimeout(tick, delay);
		};
		timer = view?.setTimeout(tick, HOLD_DELAY);
	};

	button.addEventListener('pointerdown', begin);
	button.addEventListener('pointermove', (event) => {
		// A finger on its way somewhere is not holding still. Once it repeats it
		// is a hold, and a drift does not end it.
		if (finger !== null && !repeated && hasDrifted(finger, event)) stop();
	});
	button.addEventListener('pointerup', () => {
		run.release();
		// A pointerup with no press behind it — capture lost, or a release that
		// began outside — has nothing to commit.
		if (timer === undefined) return;
		const touched = finger !== null;
		stop();
		if (!touched) run.soon();
		else if (repeated) {
			// Here and not on the click, which iOS sends none of after a hold.
			takeFocus();
			run.soonByFinger();
		}
		// A tap is the click's, below.
	});
	button.addEventListener('pointercancel', () => {
		const touched = finger !== null;
		const back = undo;
		const held = timer !== undefined && repeated;
		stop();
		run.release();
		if (held) (touched ? run.soonByFinger : run.soon)();
		// The run is left as it was: taps before this press are still waiting on
		// it, and with none there is nothing to write.
		else back?.();
	});
	onFingerTap(button, (event) => {
		if (repeated) return;
		// Focus first, so a field being left settles and commits what it holds
		// before this step is made.
		takeFocus();
		step(event.shiftKey);
		run.soonByFinger();
	});
	button.addEventListener('blur', (event) => {
		const to = event.relatedTarget;
		if (to === field || (to instanceof Element && inRun(to))) return;
		run.leftByFinger();
	});
	// A keyboard activation produces a click with no preceding pointerdown;
	// detail is 0 there and non-zero for a pointer, which is what tells the
	// two apart without double-stepping a mouse press.
	button.addEventListener('click', (event) => {
		if (event.detail !== 0) return;
		step(event.shiftKey);
		run.soon();
	});

	return button;
}
