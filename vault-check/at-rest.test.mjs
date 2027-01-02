// @vitest-environment happy-dom
/*
 * The wait for the page to come to rest, run here on windows that are moved by a clock:
 * the code is the one the app's page gets, with frames and a time of its own.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { atRest, REST_BOUND_MS, STILL_MS } from './at-rest.mjs';
import { clickAt } from './drive.mjs';

/** A frame of the stand-in clock, in ms. */
const FRAME = 16;
const ctx = { evaluate: (code) => (0, eval)(code), log: () => undefined };
const MODAL = "document.querySelector('.modal')";

/** An element that is drawn, with its top, in pixels, as `topAt` has it so long after it was made. */
function drawn(markup, topAt, height = 44) {
	document.body.insertAdjacentHTML('beforeend', markup);
	const el = document.body.lastElementChild;
	const made = performance.now();
	const box = () => {
		const y = topAt(performance.now() - made);
		return { x: 10, y, left: 10, top: y, width: 200, height, right: 210, bottom: y + height };
	};
	el.getBoundingClientRect = box;
	el.getClientRects = () => [box()];
	return el;
}

/** From the foot of the screen to 100px, over 400ms that begin after `delay`. */
const slides = (delay, from) => (at) => (at < delay ? from : at >= delay + 400 ? 100 : from - ((from - 100) * (at - delay)) / 400);

/** Wait for it, and answer how long that took, or what it threw, with when. */
async function waited(expr = MODAL, options) {
	const began = performance.now();
	let over = null;
	atRest(ctx, expr, 'The window', options).then(
		() => (over = { took: performance.now() - began }),
		(thrown) => (over = { took: performance.now() - began, says: thrown.message }),
	);
	for (let left = 1000; over === null && left > 0; left--) await vi.advanceTimersByTimeAsync(FRAME);
	return over;
}

describe('the wait for the page to come to rest', () => {
	beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }));
	afterEach(() => {
		document.body.replaceChildren();
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('is over soon where nothing moves', async () => {
		drawn('<div class="modal"></div>', () => 100);
		const { took, says } = await waited();
		expect(says).toBeUndefined();
		expect(took).toBeGreaterThanOrEqual(STILL_MS);
		expect(took).toBeLessThan(STILL_MS + 5 * FRAME);
	});

	it('waits out a window that moves and then stops', async () => {
		drawn('<div class="modal"></div>', slides(0, 800));
		const { took, says } = await waited();
		expect(says).toBeUndefined();
		expect(took).toBeGreaterThanOrEqual(400 + STILL_MS);
	});

	it('does not take one for still that has yet to begin, and stands where the app opens it', async () => {
		// One pixel of it is in sight, and it is held there far longer than `STILL_MS`.
		drawn('<div class="modal"></div>', slides(1000, innerHeight - 1));
		const { took, says } = await waited();
		expect(says).toBeUndefined();
		expect(took).toBeGreaterThanOrEqual(1400 + STILL_MS);
	});

	it('does not either where it begins from a place in sight, within a tenth of a second', async () => {
		drawn('<div class="modal"></div>', slides(100, 500));
		expect((await waited()).took).toBeGreaterThanOrEqual(500 + STILL_MS);
	});

	it('fails at its bound where one never stops, and says what moved and where', async () => {
		drawn('<div class="modal">Add a variable</div>', (at) => 100 + at / 10);
		const { took, says } = await waited();
		expect(took).toBeGreaterThanOrEqual(REST_BOUND_MS);
		expect(took).toBeLessThan(REST_BOUND_MS + 3 * FRAME);
		expect(says).toMatch(/^The window did not come to rest within 5\.?\d*s: Add a variable went from 10, [\d.]+, 200, 44 to 10, [\d.]+, 200, 44 \(left, top, width and height\)\.$/);
	});

	it('waits for what is over the page too, one that closes among them', async () => {
		drawn('<div class="page"></div>', () => 0);
		const closing = drawn('<div class="modal"></div>', (at) => 100 + at);
		setTimeout(() => closing.remove(), 300);
		const { took, says } = await waited("document.querySelector('.page')");
		expect(says).toBeUndefined();
		expect(took).toBeGreaterThanOrEqual(300 + STILL_MS);
	});

	it('waits for what is drawn again, and for a scroll', async () => {
		const page = drawn('<div class="page"></div>', () => 0);
		setTimeout(() => page.append(document.createElement('p')), 100);
		setTimeout(() => page.dispatchEvent(new Event('scroll')), 200);
		expect((await waited("document.querySelector('.page')")).took).toBeGreaterThanOrEqual(200 + STILL_MS);
	});

	it('waits for an animation that ends, and not for one that does not', async () => {
		const modal = drawn('<div class="modal"></div>', () => 100);
		let fades = true;
		const animation = (endTime, runs) => ({ get playState() { return runs() ? 'running' : 'finished'; }, effect: { getComputedTiming: () => ({ endTime }) } });
		modal.getAnimations = () => [animation(Infinity, () => true), animation(300, () => fades)];
		setTimeout(() => (fades = false), 300);
		const { took, says } = await waited();
		expect(says).toBeUndefined();
		// From the last frame that saw it run.
		expect(took).toBeGreaterThanOrEqual(300 - FRAME + STILL_MS);
	});

	it('fails where there is nothing, and where the page draws no frame', async () => {
		expect((await waited()).says).toContain('it is not there');
		drawn('<div class="modal"></div>', () => 100);
		vi.stubGlobal('requestAnimationFrame', () => 0);
		expect((await waited()).says).toContain('the page drew no frame');
	});

	it('looks once a frame', async () => {
		const modal = drawn('<div class="modal"></div>', () => 100);
		const box = vi.spyOn(modal, 'getBoundingClientRect');
		const { took } = await waited();
		expect(box.mock.calls.length).toBeLessThanOrEqual(Math.ceil(took / FRAME) + 1);
	});
});

describe('a press in a window of a phone', () => {
	afterEach(() => {
		document.body.replaceChildren();
		vi.unstubAllGlobals();
	});

	it('waits while the app holds the window off its place, though it stands still', async () => {
		const modal = drawn('<div class="modal" style="transform: translateY(300px)"><button>Add</button></div>', () => 100);
		const button = modal.querySelector('button');
		button.getBoundingClientRect = () => ({ x: 10, y: 100, width: 50, height: 44 });
		button.scrollIntoView = () => undefined;
		document.elementFromPoint = () => button;
		vi.stubGlobal('app', { isMobile: true });
		const sent = [];
		const at = { ...ctx, send: async (method) => void sent.push(method) };
		await expect(clickAt(at, "document.querySelector('.modal button')", 'Add', { bound: 200 })).rejects.toThrow('Add did not settle');
		expect(sent).toEqual([]);
		modal.style.transform = '';
		await clickAt(at, "document.querySelector('.modal button')", 'Add', { bound: 200 });
		expect(sent).toHaveLength(3);
	});
});
