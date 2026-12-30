/*
 * The runner's wait for the app's window to be in view, before it touches
 * anything (`docs/features/vault-check.md` § What one run does, step 1).
 *
 * **It refuses a window that draws nothing only, and logs focus without acting on it.**
 * Before the runner turns its throttling off (`drawing.mjs`), one out of view draws no
 * frame, so a shot would be stale. A frame is asked for, since what the page says of its
 * own visibility is not that. Focus is read and
 * printed beside it, but `document.hasFocus()` read from outside the window
 * follows the last reload or the last input the page received, not the
 * owner's click: the owner activated the window by hand and both `dev:cdp`
 * and `obsidian eval` still read it false, and every true reading seen before
 * came straight after a reload. So a gate on it refuses a window that is in
 * front. A check that needs focus asserts it at the point it matters, as
 * `snapshot-compare.mjs`'s forced-colors step does before it reads a ring.
 *
 * Pure: the reading, the clock and the sleep are passed in, so
 * `focus-wait.test.mjs` holds the polling without the app. `run.mjs` reads the
 * window through the CLI's `dev:cdp`, its one channel to the app.
 */

/** How often the window is read. */
export const SHOWN_POLL_MS = 2000;

/** How long the run waits for it before refusing. */
export const SHOWN_BOUND_MS = 120000;

/** Whether one reading, `{ draws, focused }`, is a window a check may run in: one that draws, whatever its focus. */
export const isShown = (reading) => reading.draws === true;

/** A reading as the line the runner logs. */
export const describeReading = (reading, elapsed) =>
	`${(elapsed / 1000).toFixed(1)}s draws ${reading.draws}, focused ${reading.focused}`;

/**
 * Read the window until it is shown, every `every` ms for up to `bound` ms,
 * logging each reading, focus included. Resolves to `{ shown, readings }`:
 * `shown` is whether the last reading was, and `readings` every one taken with
 * its elapsed time. The first reading is taken at once, and one more is taken
 * at the bound itself, so a window shown in the last interval is not refused.
 */
export async function waitForShown({
	read,
	log = () => {},
	now = Date.now,
	sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	every = SHOWN_POLL_MS,
	bound = SHOWN_BOUND_MS,
}) {
	const start = now();
	const readings = [];
	for (;;) {
		const reading = await read();
		const elapsed = now() - start;
		readings.push({ ...reading, elapsed });
		log(describeReading(reading, elapsed));
		if (isShown(reading)) return { shown: true, readings };
		if (elapsed >= bound) return { shown: false, readings };
		await sleep(Math.min(every, bound - elapsed));
	}
}
