/*
 * The runner's wait for a shown window, without the app: a stand-in clock and
 * reader, so the polling, the bound and the refusal are held exactly, and so
 * is the rule that focus is logged and never refused on.
 */

import { describe, expect, it } from 'vitest';

import { describeReading, isShown, SHOWN_BOUND_MS, SHOWN_POLL_MS, waitForShown } from './focus-wait.mjs';

/** A clock that only moves when the wait sleeps, and a reader replaying `script` (its last entry repeating). */
function standIn(script) {
	let time = 0;
	let at = 0;
	const lines = [];
	return {
		lines,
		options: {
			now: () => time,
			sleep: async (ms) => {
				time += ms;
			},
			read: async () => script[Math.min(at++, script.length - 1)],
			log: (line) => lines.push(line),
		},
	};
}

const SHOWN_FOCUSED = { draws: true, focused: true };
const SHOWN_BLURRED = { draws: true, focused: false };
const HIDDEN = { draws: false, focused: false };

describe('a window a check may run in', () => {
	it('is one that draws, focused or not', () => {
		expect(isShown(SHOWN_FOCUSED)).toBe(true);
		expect(isShown(SHOWN_BLURRED)).toBe(true);
		expect(isShown(HIDDEN)).toBe(false);
		expect(isShown({ focused: true })).toBe(false);
	});
});

describe('the shown wait', () => {
	it('polls every 2s for up to 120s', () => {
		expect(SHOWN_POLL_MS).toBe(2000);
		expect(SHOWN_BOUND_MS).toBe(120000);
	});

	it('passes at once on a window that draws, whose focus reads false, and logs the focus', async () => {
		const { options, lines } = standIn([SHOWN_BLURRED]);
		const done = await waitForShown(options);
		expect(done.shown).toBe(true);
		expect(done.readings).toHaveLength(1);
		expect(lines).toEqual(['0.0s draws true, focused false']);
	});

	it('waits out a window that draws nothing, logging every reading', async () => {
		const { options, lines } = standIn([HIDDEN, HIDDEN, SHOWN_FOCUSED]);
		const done = await waitForShown(options);
		expect(done.shown).toBe(true);
		expect(done.readings.map((one) => one.elapsed)).toEqual([0, 2000, 4000]);
		expect(lines).toEqual([
			'0.0s draws false, focused false',
			'2.0s draws false, focused false',
			'4.0s draws true, focused true',
		]);
	});

	it('refuses a window that draws nothing yet at the bound, with a last reading taken at the bound itself', async () => {
		const { options } = standIn([HIDDEN]);
		const done = await waitForShown(options);
		expect(done.shown).toBe(false);
		expect(done.readings.at(-1).elapsed).toBe(SHOWN_BOUND_MS);
		expect(done.readings).toHaveLength(SHOWN_BOUND_MS / SHOWN_POLL_MS + 1);
	});

	it('takes the last reading at the bound even where the interval does not divide it', async () => {
		const { options } = standIn([HIDDEN]);
		const done = await waitForShown({ ...options, every: 3000, bound: 7000 });
		expect(done.readings.map((one) => one.elapsed)).toEqual([0, 3000, 6000, 7000]);
	});

	it('words a reading with its elapsed seconds', () => {
		expect(describeReading(SHOWN_BLURRED, 12345)).toBe('12.3s draws true, focused false');
	});
});
