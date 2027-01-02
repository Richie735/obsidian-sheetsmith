/*
 * What the runner does to the app after a check that failed, without the app: a
 * stand-in that answers `clearStage` as a page with modals open and a phone
 * emulated would.
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearStage, scrollAt, swipeAt, tapAt, tapsAt, waitForWrite, writtenOnce } from './drive.mjs';

/** An app with `modals` open, each taking `escapes` presses, or only its close button where that is infinite. */
function app({ modals = 0, escapes = 1, mobile = false, silent = 0, stuck = false } = {}) {
	const state = { modals, mobile, touch: true, metrics: true, pressed: 0, unanswered: silent, emulated: [] };
	let toGo = escapes;
	const close = () => {
		state.modals--;
		toGo = escapes;
	};
	return {
		state,
		log: () => undefined,
		evaluate: async (code) => {
			if (state.unanswered > 0) {
				state.unanswered--;
				throw new Error('Command "dev:cdp" not found');
			}
			const switched = /app\.emulateMobile\((true|false)\)/.exec(code);
			if (switched !== null) {
				state.mobile = switched[1] === 'true';
				state.modals = 0;
				state.emulated.push(state.mobile);
				return true;
			}
			if (code.includes('layoutReady')) return { reloaded: true, ready: true, mobile: state.mobile };
			if (code.includes('app.isMobile')) return { mobile: state.mobile };
			if (code.includes('.modal-close-button')) return { x: 10, y: 10 };
			return state.modals;
		},
		send: async (method, params) => {
			if (method === 'Emulation.setTouchEmulationEnabled') state.touch = params.enabled;
			if (method === 'Emulation.clearDeviceMetricsOverride') state.metrics = false;
			if (method === 'Input.dispatchKeyEvent' && params.type === 'keyDown' && params.key === 'Escape' && state.modals > 0) {
				state.pressed++;
				if (--toGo === 0) close();
			}
			if (method === 'Input.dispatchMouseEvent' && params.type === 'mouseReleased' && !stuck) close();
		},
	};
}

describe('clearing the screen after a failed check', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	/** Run it to its end on a clock that does not wait, and return what it threw, if anything. */
	async function clear(ctx, mobile = false) {
		const done = clearStage(ctx, { mobile }).then(
			() => null,
			(thrown) => thrown.message,
		);
		await vi.advanceTimersByTimeAsync(120000);
		return done;
	}

	it('turns touch and the phone size off, and touches nothing else, where nothing was left', async () => {
		const ctx = app();
		expect(await clear(ctx)).toBeNull();
		expect(ctx.state).toMatchObject({ touch: false, metrics: false, pressed: 0, emulated: [] });
	});

	it('closes every modal with Escape, a menu over one included', async () => {
		const ctx = app({ modals: 2, escapes: 2 });
		expect(await clear(ctx)).toBeNull();
		expect(ctx.state).toMatchObject({ modals: 0, pressed: 4 });
	});

	it('closes a modal Escape does not close by its own button', async () => {
		const ctx = app({ modals: 1, escapes: Infinity });
		expect(await clear(ctx)).toBeNull();
		expect(ctx.state.modals).toBe(0);
	});

	it('says so where a modal will not close at all', async () => {
		expect(await clear(app({ modals: 1, escapes: Infinity, stuck: true }))).toContain('did not close');
	});

	it('takes the app back to the mode it started in, whichever that was', async () => {
		const phone = app({ mobile: true, modals: 1 });
		expect(await clear(phone)).toBeNull();
		expect(phone.state).toMatchObject({ mobile: false, modals: 0, emulated: [false] });

		const kept = app({ mobile: true });
		expect(await clear(kept, true)).toBeNull();
		expect(kept.state.emulated).toEqual([]);
	});

	it('waits for an app in the middle of a reload', async () => {
		const ctx = app({ modals: 1, silent: 5 });
		expect(await clear(ctx)).toBeNull();
		expect(ctx.state.modals).toBe(0);
	});
});

describe('a finger', () => {
	/** What is sent to the page for it, with what it aims at found at 100, 200. */
	async function sent(gesture) {
		const calls = [];
		await gesture({
			log: () => undefined,
			evaluate: async () => ({ x: 100, y: 200 }),
			send: async (method, params) => void calls.push({ method, at: Date.now(), ...params }),
		});
		return calls;
	}

	it('passes over what it starts on in one call, up for a scroll and to the right for a swipe', async () => {
		const up = await sent((ctx) => scrollAt(ctx, 'x', 'the card', { distance: 90 }));
		const across = await sent((ctx) => swipeAt(ctx, 'x', 'the card', { distance: 80 }));
		const stopped = await sent((ctx) => swipeAt(ctx, 'x', 'the card', { stops: true }));
		expect(up).toHaveLength(1);
		expect(up[0]).toMatchObject({ method: 'Input.synthesizeScrollGesture', x: 100, y: 200, xDistance: 0, yDistance: -90, gestureSourceType: 'touch' });
		expect(across).toHaveLength(1);
		expect(across[0]).toMatchObject({ method: 'Input.synthesizeScrollGesture', x: 100, y: 200, xDistance: 80, yDistance: 0, gestureSourceType: 'touch' });
		// Only a swipe lifts while it still moves, and only where it is not asked to stop.
		expect([up, across, stopped].map(([{ preventFling }]) => preventFling)).toEqual([true, false, true]);
	});

	it('taps on a clock of its own, however long each call takes', async () => {
		const at = [];
		const ctx = {
			evaluate: async (code) => (code.includes('return { down, up }') ? { down: [0, 100, 205], up: [40, 145, 250] } : code.includes('__sheetsmithVaultCheckTaps') ? true : { x: 1, y: 2 }),
			send: async (method, { type }) => {
				at.push([type, Date.now()]);
				await new Promise((done) => setTimeout(done, 300));
			},
		};
		const gaps = await tapsAt(ctx, 'x', 'the button', { times: 3, every: 100, down: 40 });
		expect(at.map(([type]) => type)).toEqual(['touchStart', 'touchEnd', 'touchStart', 'touchEnd', 'touchStart', 'touchEnd']);
		for (const [n, due] of [0, 40, 100, 140, 200, 240].entries()) expect(Math.abs(at[n][1] - at[0][1] - due)).toBeLessThan(30);
		expect(gaps).toEqual([{ from: 60, to: 105 }, { from: 60, to: 105 }]);
	});

	it('stays down for as long as a hold is asked for', async () => {
		const [down, up] = await sent((ctx) => tapAt(ctx, 'x', 'the button', { held: 60 }));
		expect([down.type, up.type]).toEqual(['touchStart', 'touchEnd']);
		expect(up.at - down.at).toBeGreaterThanOrEqual(55);
	});
});

describe('waiting for a write', () => {
	let vault;
	beforeEach(() => void (vault = mkdtempSync(join(tmpdir(), 'sheetsmith-drive-'))));
	afterEach(() => rmSync(vault, { recursive: true }));

	it('takes neither an emptied file nor one half written for what was written', async () => {
		const put = (text) => writeFileSync(join(vault, 'note.md'), text);
		put('before');
		const written = waitForWrite({ vault }, 'note.md', Buffer.from('before'));
		// As the app writes: emptied, then filled, with the machine busy in between.
		for (const [after, text] of [[50, ''], [300, 'aft'], [350, 'after']]) setTimeout(() => put(text), after);
		expect((await written).toString()).toBe('after');
	});

	it('says a file that stays empty was emptied, and one left alone was not written', async () => {
		writeFileSync(join(vault, 'note.md'), '');
		await expect(waitForWrite({ vault }, 'note.md', Buffer.from('before'), 200)).rejects.toThrow('note.md was emptied, and nothing was in it after 0.2s.');
		writeFileSync(join(vault, 'note.md'), 'before');
		await expect(waitForWrite({ vault }, 'note.md', Buffer.from('before'), 200)).rejects.toThrow('Nothing was written to note.md within 0.2s.');
	});

	it('takes no write for the one asked for where another follows it', async () => {
		const put = (text) => writeFileSync(join(vault, 'note.md'), text);
		for (const [texts, fails] of [[['right'], false], [['right', 'wrong'], true], [['wrong', 'right'], true]]) {
			put('before');
			for (const [at, text] of texts.entries()) setTimeout(() => put(text), 50 + at * 300);
			const written = writtenOnce({ vault }, 'note.md', Buffer.from('before'), { after: 500 });
			if (fails) await expect(written).rejects.toThrow('note.md was written again after the first time');
			else expect((await written).toString()).toBe('right');
		}
	});
});
