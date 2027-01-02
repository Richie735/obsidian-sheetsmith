/*
 * A run of adjustments held open and written once: the one end-of-run write
 * Pool, Track and Stat block's steppers share, and the rule for when a run a
 * finger opened may still be written.
 */

/**
 * How long a run of adjustments stays open before it is written: how long a
 * player has to make the next one before the last is treated as finished. One
 * number, since two controls disagreeing about it would feel different for no
 * reason a player could name.
 *
 * Three taps down and a correcting tap up is one gesture and one commit, not
 * four. And because the run is measured from where it began rather than
 * accumulated, the correction unwinds what the earlier taps did instead of
 * being applied on top of them — which is what lets a caller holding a buffer
 * refund it rather than double-count. Every path that ends an interaction
 * flushes early, so the window is only ever waiting to see whether another
 * adjustment is coming.
 */
export const GESTURE_COMMIT = 700;

/** A run of adjustments, held open and written once. */
export interface CommitWindow {
	/**
	 * Keep the run open: write when no adjustment has come for the window.
	 * A function property rather than a method, so a caller may hold it bare.
	 */
	soon: () => void;
	/** End the run now and write, which every path leaving the control takes. */
	now: () => void;
	/**
	 * `soon`, for a step a finger made. Its focus is on a button rather than in
	 * the field, so no field's blur is there to end the run, and a tap is the
	 * one press that can leave another field's edit behind it, whose own write
	 * rebuilds the sheet. So the run is also written by `writeFingerRuns`.
	 */
	soonByFinger: () => void;
	/** `now`, where a finger opened the run, and nothing where none did. */
	leftByFinger: () => void;
	/**
	 * A press is down on the control, so a run already waiting stops counting: a
	 * write under the press would rebuild the button before its release, or save
	 * a step a cancel is about to take back. Nothing waiting, nothing to hold.
	 *
	 * **A mouse's and a pen's too**: a press made while the one before it waits
	 * joins it in one write, a whole window after the release, and a hold begun
	 * then repeats for as long as it is held.
	 */
	hold: () => void;
	/** The press is over: a run that was held waits its window again. */
	release: () => void;
}

/** A run a finger opened and nothing has written yet. */
interface FingerRun {
	anchor: Node;
	/** Write it, whether or not the view has left the document already. */
	finish: () => void;
	/** Forget it, and everything its control would still write. */
	drop: () => void;
	hold: () => void;
	release: () => void;
}

/** Every one of them. Each leaves as it is written or dropped. */
const fingerRuns = new Set<FingerRun>();

/** What was drawn from text the note no longer holds (`retireFingerRuns`). */
const retired = new WeakSet<Node>();

const isRetired = (anchor: Node): boolean => {
	for (let at: Node | null = anchor; at !== null; at = at.parentNode) if (retired.has(at)) return true;
	return false;
};

const runsUnder = (root: Node): FingerRun[] => [...fingerRuns].filter((run) => root.contains(run.anchor));

/**
 * Write every run a finger left open under `root`, now.
 *
 * For the view, at the moments that take the control away without moving focus
 * off it, or that write something else over the text the run was made on: a
 * rebuild, another edit, another note in the leaf, the sheet closing. Stat block
 * calls it for itself where turning its face takes the steppers away. **Only a
 * finger's**: a mouse or a pen leaves its focus in the field, whose blur ends
 * that run.
 */
export function writeFingerRuns(root: Node): void {
	for (const run of runsUnder(root)) run.finish();
}

/**
 * Drop every run a finger left open in what `root` holds, and every one it opens
 * there later: what is drawn now came from text that is gone.
 *
 * **A run carries the value it reached, not the change it made**, so written
 * over text it was not made on it puts an old number over a new one, or over
 * another record's. For text that came from outside: this view's own edits write
 * the waiting runs first. It marks what is drawn rather than `root`, so the next
 * drawing starts unmarked.
 */
export function retireFingerRuns(root: Node): void {
	for (const child of Array.from(root.childNodes)) retired.add(child);
	for (const run of runsUnder(root)) run.drop();
}

/** A finger is down on a control: every waiting run a finger opened is held. */
export function holdFingerRuns(): void {
	for (const run of fingerRuns) run.hold();
}

/** That finger has lifted, or was taken away. */
export function releaseFingerRuns(): void {
	for (const run of fingerRuns) run.release();
}

/**
 * The end-of-run write Pool, Track and Stat block's steppers share: a timer the
 * next adjustment resets, a flush that cancels it, and a guard that writes
 * nothing once a rebuild has replaced the control.
 *
 * **Extracted on the third consumer** (PATTERNS §1): three copies of a timer
 * and its flush are three places for the reschedule or the guard to go missing
 * in one of them. The guard is the caller's `anchor`, so each still names what
 * a rebuild replaces — a Pool's or a stepper's field, a Track's card — and
 * this module names neither.
 */
export function commitWindow(
	view: Window | null | undefined,
	/** The element a rebuild replaces; a commit after it has gone writes nothing. */
	anchor: Node,
	write: () => void,
): CommitWindow {
	let timer: number | undefined;
	/** Whether a press is holding a run that was waiting. */
	let paused = false;
	/** Whether a finger's steps are in the draft that no text is left for. */
	let dropped = false;
	const quiet = (): void => {
		if (timer !== undefined) view?.clearTimeout(timer);
		timer = undefined;
		paused = false;
	};
	/** End the run: nothing waits on it any more. */
	const end = (): void => {
		quiet();
		fingerRuns.delete(held);
	};
	const now = (): void => {
		end();
		// A rebuild replaces the control, and a commit arriving after that would
		// be writing values read out of a detached one.
		if (dropped || !anchor.isConnected) return;
		write();
	};
	const soon = (): void => {
		quiet();
		timer = view?.setTimeout(now, GESTURE_COMMIT);
	};
	const hold = (): void => {
		if (timer === undefined) return;
		quiet();
		paused = true;
	};
	const release = (): void => {
		if (paused) soon();
	};
	const drop = (): void => {
		end();
		dropped = true;
	};
	const held: FingerRun = {
		anchor,
		finish: () => {
			end();
			write();
		},
		drop,
		hold,
		release,
	};
	return {
		now,
		soon,
		soonByFinger: () => {
			if (isRetired(anchor)) {
				drop();
				return;
			}
			fingerRuns.add(held);
			soon();
		},
		leftByFinger: () => {
			if (fingerRuns.has(held)) now();
		},
		hold,
		release,
	};
}
