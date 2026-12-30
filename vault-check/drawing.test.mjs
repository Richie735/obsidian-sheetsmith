/*
 * The window kept drawing, and the end of a run where it does not, without the app:
 * a stand-in window that is throttled or not, and a page that draws or does not.
 */

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stateStore } from './app-state.mjs';
import { draws, drawingGuard, frameRate, keepDrawing, keepDrawingOn, LEAST_RATE, NotDrawing, putThrottlingBack, readThrottling } from './drawing.mjs';
import { clickAt, setMobileEmulation } from './drive.mjs';
import { NoAnswer } from './obsidian-cli.mjs';

let dir;
let file;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'drawing-'));
	file = join(dir, 'app-state.json');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A window that is throttled or not, and one that never takes what it is told where it is `stuck`. */
function windowOf(on, { stuck = false } = {}) {
	const state = { on, set: [] };
	return {
		state,
		session: {
			appState: stateStore(file, { vault: '/vault' }),
			evaluate: async (code) => {
				const told = /setBackgroundThrottling\((true|false)\)/.exec(code);
				if (told === null) return state.on;
				state.set.push([told[1] === 'true', stateStore(file).read().throttling]);
				if (!stuck) state.on = told[1] === 'true';
				return true;
			},
		},
	};
}

describe('the throttling of the window', () => {
	it.each([true, false])('is off for the run, and back to %s after it', async (was) => {
		const { state, session } = windowOf(was);
		expect(await keepDrawing(session)).toBe(was);
		expect(state.on).toBe(false);
		await putThrottlingBack(session);
		expect(state.on).toBe(was);
		expect(existsSync(file)).toBe(false);
	});

	it('is held before it is changed, so the run after one that was killed puts it back', async () => {
		const { state, session } = windowOf(true);
		await keepDrawing(session);
		expect(state.set).toEqual([[false, { was: true }]]);
		await putThrottlingBack({ ...session, appState: stateStore(file) });
		expect(state.on).toBe(true);
	});

	it('is still held where the app did not take it back', async () => {
		const { session } = windowOf(false);
		session.appState.hold({ throttling: { was: true } });
		await expect(putThrottlingBack({ ...session, evaluate: async () => false })).rejects.toThrow('was to be true, and is false');
		expect(session.appState.read().throttling).toEqual({ was: true });
	});

	it('is left alone where nothing is held, and never guessed at where the app does not say', async () => {
		const { state, session } = windowOf(true);
		await putThrottlingBack(session);
		expect(state.set).toEqual([]);
		await expect(keepDrawing({ ...session, evaluate: async () => null })).rejects.toThrow('does not say');
		expect(existsSync(file)).toBe(false);
	});

	it('fails the run where it did not take', async () => {
		await expect(keepDrawing(windowOf(true, { stuck: true }).session)).rejects.toThrow('was to be false, and is true');
	});

	it('is read as the app says it', async () => {
		expect(await readThrottling({ evaluate: async () => true })).toBe(true);
	});
});

/** A window whose page was loaded again: when it comes into view, and how often it draws then. */
function loadedAgain({ shows = 0, rates = [120] } = {}) {
	const did = [];
	let polls = 0;
	return {
		did,
		evaluate: async (code) => {
			if (code.includes('showInactive')) return did.push('show') > 0;
			if (code.includes('isVisible')) return polls++ >= shows;
			if (code.includes('requestAnimationFrame')) {
				const rate = rates.length > 1 ? rates.shift() : rates[0];
				did.push(rate);
				return rate;
			}
			if (code.includes('setBackgroundThrottling')) return did.push('unthrottle') > 0;
			return false;
		},
	};
}

describe('a page that was loaded again', () => {
	const options = { bound: 1000, sleep: async () => undefined };

	it('is shown and draws before its throttling is turned off, and its frames are counted again after', async () => {
		const page = loadedAgain({ rates: [0, 1, 118, 120] });
		expect(await keepDrawingOn(page, drawingGuard(page), options)).toBe(120);
		expect(page.did).toEqual(['show', 0, 1, 118, 'unthrottle', 120]);
	});

	it('is waited for until it is in view, though it draws', async () => {
		const page = loadedAgain({ shows: 2 });
		await keepDrawingOn(page, drawingGuard(page), options);
		expect(page.did).toEqual(['show', 120, 120, 120, 'unthrottle', 120]);
	});

	it.each([
		['is not in view', { shows: Infinity }, 'could not be shown after the page was loaded again: it is not in view'],
		['draws one frame a second', { rates: [1] }, 'could not be shown after the page was loaded again: it draws 1 frames a second'],
	])('ends the run where it %s, with the throttling left alone', async (_, given, why) => {
		const page = loadedAgain(given);
		const guard = drawingGuard(page);
		await expect(keepDrawingOn(page, guard, options)).rejects.toThrow(why);
		expect(guard.stopped).toBe(true);
		expect(page.did).not.toContain('unthrottle');
	});

	it('ends the run where it is slow once the throttling is off', async () => {
		const page = loadedAgain({ rates: [120, 1] });
		const guard = drawingGuard(page);
		await expect(keepDrawingOn(page, guard, options)).rejects.toThrow('the window stopped drawing');
		expect(guard.stopped).toBe(true);
	});
});

describe('the frames a second', () => {
	/** The page's own code, run here with a frame every `every` ms, or none. */
	const page = (every) => ({
		evaluate: (code) =>
			runInNewContext(code, {
				setTimeout,
				performance,
				requestAnimationFrame: (run) => (every === null ? 0 : setTimeout(run, every)),
				cancelAnimationFrame: (id) => clearTimeout(id),
			}),
	});

	it('are counted over the stretch, and are none where the page draws nothing', async () => {
		expect(await frameRate(page(5), 200)).toBeGreaterThan(LEAST_RATE);
		expect(await frameRate(page(null), 20)).toBe(0);
		// One frame came, which is not a page that draws.
		expect(await frameRate(page(150), 200)).toBeLessThan(LEAST_RATE);
	});

	it('are counted once more over a longer stretch where they were too few, as for a page busy for a moment', async () => {
		const evaluate = vi.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(90);
		expect(await draws({ evaluate })).toBe(true);
		expect(evaluate).toHaveBeenCalledTimes(2);
		expect(await draws({ evaluate: async () => LEAST_RATE - 1 })).toBe(false);
		expect(await draws({ evaluate: async () => LEAST_RATE })).toBe(true);
	});
});

describe('the guard', () => {
	const silent = async () => {
		throw new NoAnswer('obsidian dev:cdp: printed nothing within 30s');
	};
	const press = ['Input.dispatchMouseEvent', {}];

	it('lets a step start on a page that draws, and ends the run on one that does not', async () => {
		const drawn = drawingGuard({ evaluate: async () => 120 });
		expect(await drawn.require()).toBe(120);
		expect(drawn.stopped).toBe(false);
		const still = drawingGuard({ evaluate: async () => 1 });
		await expect(still.require()).rejects.toThrow(new NotDrawing('it draws 1 frames a second, and a run needs 30'));
		expect(still.stopped).toBe(true);
	});

	it('says that the window stopped drawing where that is why a press got no answer', async () => {
		const guard = drawingGuard({ evaluate: async () => 0, send: silent });
		await expect(guard.send(...press)).rejects.toThrow('the window stopped drawing');
		expect(guard.stopped).toBe(true);
	});

	it('leaves the failure as it is where the page draws, or does not answer that either', async () => {
		for (const evaluate of [async () => 120, silent]) {
			const guard = drawingGuard({ evaluate, send: silent });
			await expect(guard.send(...press)).rejects.toThrow('printed nothing within 30s');
			expect(guard.stopped).toBe(false);
		}
	});

	it('asks nothing of the page where a press was answered, failed for another reason, or was no press', async () => {
		const evaluate = vi.fn(async () => 0);
		const fails = async () => {
			throw new Error('the run was interrupted');
		};
		expect(await drawingGuard({ evaluate, send: async () => 'done' }).send(...press)).toBe('done');
		await expect(drawingGuard({ evaluate, send: fails }).send(...press)).rejects.toThrow('interrupted');
		await expect(drawingGuard({ evaluate, send: silent }).send('Page.captureScreenshot')).rejects.toThrow('printed nothing');
		expect(evaluate).not.toHaveBeenCalled();
	});

	it.each([
		['Emulation.setDeviceMetricsOverride', { width: 380, mobile: true }],
		['Emulation.setTouchEmulationEnabled', { enabled: true }],
	])('counts the frames again once %s emulates a phone', async (...call) => {
		const send = vi.fn(async () => 'done');
		expect(await drawingGuard({ evaluate: async () => 120, send }).send(...call)).toBe('done');
		const slowed = drawingGuard({ evaluate: async () => 1, send });
		await expect(slowed.send(...call)).rejects.toThrow('the window stopped drawing');
		expect(slowed.stopped).toBe(true);
	});

	it('does not where the size is a desktop one, or the touch is turned off', async () => {
		const evaluate = vi.fn(async () => 120);
		const guard = drawingGuard({ evaluate, send: async () => 'done' });
		await guard.send('Emulation.setDeviceMetricsOverride', { width: 1190, mobile: false });
		await guard.send('Emulation.setTouchEmulationEnabled', { enabled: false });
		expect(evaluate).not.toHaveBeenCalled();
	});
});

describe('the drive', () => {
	it('says of a press the app did not answer why, and what the page heard of it', async () => {
		const evaluate = async (code) => (code.includes('requestAnimationFrame') ? 0 : code.includes('scrollIntoView') ? { x: 1, y: 1 } : []);
		const drawing = drawingGuard({
			evaluate,
			send: async () => {
				throw new NoAnswer('obsidian dev:cdp: printed nothing within 30s');
			},
		});
		await expect(clickAt({ evaluate, send: drawing.send, drawing }, 'el', 'Save')).rejects.toThrow(
			'the window stopped drawing: it draws 0 frames a second, and a run needs 30. It was the press on Save, of which the page heard nothing.',
		);
	});

	it('tells the run of a phone emulated, which loads the page again', async () => {
		const reloaded = vi.fn(async () => undefined);
		const evaluate = async (code) => (code.includes('layoutReady') ? { reloaded: true, ready: true, mobile: true } : true);
		await setMobileEmulation({ evaluate, reloaded, log: () => undefined }, true);
		expect(reloaded).toHaveBeenCalledOnce();
	});

	it('has the page answer before it loads again, and does not take a lost answer for one', async () => {
		const did = [];
		const later = [];
		const page = { window: {}, setTimeout: (run, after) => later.push([run, after]), app: { emulateMobile: (on) => did.push(`loads again as a ${on ? 'phone' : 'desktop'}`) } };
		const evaluate = async (code) => {
			if (code.includes('layoutReady')) return { reloaded: true, ready: true, mobile: true };
			const answer = runInNewContext(code, page);
			did.push(`answers ${answer}`);
			for (const [run, after] of later.splice(0)) {
				expect(after).toBeGreaterThan(0);
				run();
			}
			return answer;
		};
		await setMobileEmulation({ evaluate, log: () => undefined }, true);
		expect(did).toEqual(['answers true', 'loads again as a phone']);
		const lost = async () => {
			throw new NoAnswer('obsidian dev:cdp: printed nothing within 30s');
		};
		await expect(setMobileEmulation({ evaluate: lost, log: () => undefined }, true)).rejects.toThrow(NoAnswer);
	});
});
