/*
 * The window kept drawing while it is out of view, and the run ended where it does
 * not draw all the same.
 *
 * **Out of view, Electron throttles a page**: it draws no frames, no resize observer
 * fires, and a press waits seconds for its answer or never gets one. A run then
 * failed at whatever came next, with words about that and none about the window. So
 * the runner turns the throttling off for the run, and puts back what it found.
 *
 * **It is turned off again after every load of the page**, which starts throttled
 * whatever the app says of it: read back, the setting is still off then. The window is
 * brought into view for that (`keepDrawingOn`), without taking the focus.
 *
 * **Drawing is told by how many frames come**, and by nothing the page says of itself.
 * Whether it is visible is no answer: of a window out of view that draws, it says yes or
 * no. One frame is none either: a page slowed down still draws about one a second.
 *
 * The app is asked through the session passed in, so `drawing.test.mjs` holds this
 * without it.
 */

import { NoAnswer } from './obsidian-cli.mjs';

const WINDOW = 'window.electron.remote.getCurrentWindow()';
const CONTENTS = `${WINDOW}.webContents`;

/** The fewest frames a second of a page that draws. One slowed down out of view still draws one or so. */
export const LEAST_RATE = 30;

/** How long frames are counted for, in ms, and how long once more where those were too few: a page may be busy for a moment. */
export const STRETCH_MS = 250;
export const LONGER_MS = 1000;

/** How long a phone's size or its touch has to come to anything, before frames are counted again. */
const EMULATED_MS = 300;

/** How long the window has to be in view and drawing once it is asked to show, and how often that is read. */
const SHOW_BOUND_MS = 10000;
const SHOW_POLL_MS = 250;

/** The run cannot go on: nothing it does would be drawn in time. */
export class NotDrawing extends Error {
	constructor(why = '') {
		super(`the window stopped drawing${why === '' ? '' : `: ${why}`}`);
	}
}

/** The same, where the window did not come into view for a page that was loaded again. */
export class NotShown extends Error {
	constructor(why) {
		super(`the window could not be shown after the page was loaded again: ${why}`);
	}
}

/** Whether the app throttles this window out of view. Fails where it does not say, since what is not known cannot be put back. */
export async function readThrottling({ evaluate }) {
	const on = await evaluate(`${CONTENTS}.getBackgroundThrottling?.() ?? null`);
	if (typeof on !== 'boolean') throw new Error('Obsidian does not say whether its window is throttled out of view, so that is not changed');
	return on;
}

async function setThrottling(session, on) {
	await session.evaluate(`(() => { ${CONTENTS}.setBackgroundThrottling(${on}); return true; })()`);
	const now = await readThrottling(session);
	if (now !== on) throw new Error(`The throttling of Obsidian's window was to be ${on}, and is ${now}`);
}

/** Keep the window drawing until `putThrottlingBack`. What was found is held first, so a run that is killed leaves it to the next. */
export async function keepDrawing(session) {
	const was = await readThrottling(session);
	session.appState.hold({ throttling: { was } });
	await setThrottling(session, false);
	return was;
}

/** Put back what `keepDrawing` found, and read it back. */
export async function putThrottlingBack(session) {
	const { throttling } = session.appState.read();
	if (throttling === undefined) return;
	await setThrottling(session, throttling.was);
	session.appState.drop('throttling');
}

/** How many frames a second the page draws, over a stretch of `ms`. A timer ends it, since a page that draws nothing would not. */
export const frameRate = ({ evaluate }, ms = STRETCH_MS) =>
	evaluate(`new Promise((resolve) => {
		const began = performance.now();
		let drawn = 0;
		let frame = 0;
		const next = () => {
			drawn++;
			frame = requestAnimationFrame(next);
		};
		frame = requestAnimationFrame(next);
		setTimeout(() => {
			cancelAnimationFrame(frame);
			resolve(Math.round((drawn * 1000) / (performance.now() - began)));
		}, ${ms});
	})`);

/** The rate of a page that draws, or of one that was too slow twice, the second time over a longer stretch. */
async function steadyRate(session) {
	const rate = await frameRate(session);
	return rate >= LEAST_RATE ? rate : frameRate(session, LONGER_MS);
}

/** Whether the page draws as often as a run needs. */
export const draws = async (session) => (await steadyRate(session)) >= LEAST_RATE;

/**
 * Keep a page that was loaded again drawing. **The window is in view first, and draws,
 * and only then is the throttling turned off**: turned off for a page that was loaded out
 * of view, it lets the page draw until a phone is emulated in it and about once a second
 * from then on, and turning it off again changes nothing. Answers with the rate.
 */
export async function keepDrawingOn(session, guard, { bound = SHOW_BOUND_MS, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
	await session.evaluate(`(() => { ${WINDOW}.showInactive(); return true; })()`);
	for (let left = Math.ceil(bound / SHOW_POLL_MS); ; left--) {
		const visible = await session.evaluate(`${WINDOW}.isVisible()`);
		const rate = await frameRate(session);
		if (visible && rate >= LEAST_RATE) break;
		if (left <= 0) {
			guard.stopped = true;
			throw new NotShown(visible ? `it draws ${rate} frames a second` : 'it is not in view');
		}
		await sleep(SHOW_POLL_MS);
	}
	await setThrottling(session, false);
	return guard.require();
}

/** Whether a call emulates a phone's size or its touch, after which a page that was loaded out of view draws next to nothing. */
const emulatesPhone = (method, params) =>
	(method === 'Emulation.setDeviceMetricsOverride' && params?.mobile === true) || (method === 'Emulation.setTouchEmulationEnabled' && params?.enabled === true);

/**
 * The guard of one run: `require` fails with `NotDrawing` where the page draws too few
 * frames, and answers with how many it does. `stopped` says from then on that it failed,
 * whatever a check made of that. `send` is the session's own, which asks where a press got
 * no answer, and once a phone is emulated.
 */
export function drawingGuard({ evaluate, send }) {
	const guard = {
		stopped: false,
		async require() {
			const rate = await steadyRate({ evaluate });
			if (rate >= LEAST_RATE) return rate;
			guard.stopped = true;
			throw new NotDrawing(`it draws ${rate} frames a second, and a run needs ${LEAST_RATE}`);
		},
		async send(method, params) {
			let answer;
			try {
				answer = await send(method, params);
			} catch (error) {
				if (error instanceof NoAnswer && method.startsWith('Input.')) {
					// A page that does not answer this either says nothing of its frames.
					await guard.require().catch((why) => {
						if (why instanceof NotDrawing) throw why;
					});
				}
				throw error;
			}
			if (emulatesPhone(method, params)) {
				await new Promise((resolve) => setTimeout(resolve, EMULATED_MS));
				await guard.require();
			}
			return answer;
		},
	};
	return guard;
}
