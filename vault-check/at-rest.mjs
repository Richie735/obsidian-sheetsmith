/*
 * The one wait for the page to come to rest, before anything of it is measured or
 * pictured.
 *
 * **By where things are, frame after frame, and not by what the page says of itself.**
 * On a phone the app slides a window up from the foot of the screen, and begins that two
 * frames after it is open, or a tenth of a second where no frame comes. Until then
 * nothing says that it will move: no animation runs, and its box stays the same.
 *
 * So at rest is all of this, for `STILL_MS` and at least `STILL_FRAMES` frames in one run:
 *
 * - what is asked about, and every window, list, menu and notice over the page, is the
 *   same element in the same place and as large, to the last digit;
 * - none of those windows is still below the screen, where one waits to slide in;
 * - nothing was drawn again in them, and nothing scrolled;
 * - no animation or transition that ends runs in them.
 *
 * `STILL_MS` is over the tenth of a second a window may wait. Each look is in a frame of
 * its own, asked for in the page. Where it never comes to rest, the wait fails and says
 * what moved last.
 */

import { called } from './boxes.mjs';

/** How long nothing may move, and for how many frames at least. */
export const STILL_MS = 150;
export const STILL_FRAMES = 5;

/** How long it may take to come to that. The app's own slide is over in half a second. */
export const REST_BOUND_MS = 5000;

/** Watch what `find` yields, and what is over the page. Runs in the page, with what it uses handed to it. */
export function watchRest(find, { still, frames, bound }, called) {
	const OVER = '.modal, .prompt, .suggestion-container, .menu, .notice';
	return new Promise((resolve) => {
		const began = performance.now();
		let redrawn = false;
		let scrolled = false;
		let roots = [];
		let last = null;
		let since = began;
		let count = 0;
		let looks = 0;
		let moved = 'it was not looked at yet';
		let over = false;

		const observer = new MutationObserver(() => (redrawn = true));
		const onScroll = () => (scrolled = true);
		const options = { capture: true, passive: true };
		window.addEventListener('scroll', onScroll, options);
		const end = (moving) => {
			if (over) return;
			over = true;
			observer.disconnect();
			window.removeEventListener('scroll', onScroll, options);
			resolve({ moving, took: Math.round(performance.now() - began) });
		};

		const at = ({ box }) => box.join(', ');
		/** What is not at rest in these, as they are now beside how they were, or null. */
		const notStill = (now) => {
			for (const [index, one] of now.entries()) {
				const was = last?.[index];
				if (one.busy !== null) return `${one.name} ${one.busy}`;
				if (was?.el !== one.el) return `${one.name} came, or was drawn again`;
				if (one.box.some((side, place) => side !== was.box[place])) return `${one.name} went from ${at(was)} to ${at(one)} (left, top, width and height)`;
			}
			if (last.length > now.length) return `${last[now.length].name} went away`;
			// Behind what is over it, so that the rest is said first.
			if (redrawn) return 'something in it was drawn again';
			return scrolled ? 'something scrolled' : null;
		};
		const read = () => {
			let asked = null;
			try {
				asked = find() ?? null;
			} catch {
				// What it is looked for in is not there.
			}
			if (asked === null) return [{ el: null, name: 'it', busy: 'is not there', box: [] }];
			const windows = [...document.querySelectorAll(OVER)].filter((el) => el !== asked && el.getClientRects().length > 0);
			return [asked, ...windows].map((el) => {
				const { x, y, width, height } = el.getBoundingClientRect();
				// What a check made up of several boxes is no element: only where it is counts.
				const isElement = el instanceof Element;
				const animated = isElement && (el.getAnimations?.({ subtree: true }) ?? []).some((one) => one.playState === 'running' && (one.effect?.getComputedTiming().endTime ?? Infinity) <= bound);
				const below = isElement && el.matches(OVER) && y >= innerHeight - 2;
				return { el: isElement ? el : 'no element', name: isElement ? called(el) : 'it', busy: below ? 'is still below the screen' : animated ? 'is animated' : null, box: [x, y, width, height] };
			});
		};
		/** Hear of what is drawn in these. Of the whole page only the open view: elsewhere in it the app counts words and the like. */
		const follow = (now) => {
			const next = now.map(({ el }) => (el === document.body ? window.app?.workspace?.activeLeaf?.view?.containerEl : el)).filter((el) => el instanceof Element);
			if (next.length === roots.length && next.every((el, index) => el === roots[index])) return;
			observer.disconnect();
			roots = next;
			for (const el of roots) observer.observe(el, { childList: true, characterData: true, subtree: true });
		};

		const look = () => {
			if (over) return;
			looks++;
			const now = read();
			const why = last === null ? 'it was looked at once' : notStill(now);
			follow(now);
			last = now;
			redrawn = scrolled = false;
			if (why !== null) {
				moved = why;
				since = performance.now();
				count = 0;
			} else if (++count >= frames && performance.now() - since >= still) return end(null);
			requestAnimationFrame(look);
		};
		requestAnimationFrame(look);
		// A timer, since a page that draws nothing would never end it.
		setTimeout(() => end(looks === 0 ? 'the page drew no frame' : moved), bound);
	});
}

/** Page code that waits for what `elementExpr` yields to be at rest: `{ moving, took }`, where `moving` is null or what still moved at the bound. */
export const restExpr = (elementExpr, { still = STILL_MS, frames = STILL_FRAMES, bound = REST_BOUND_MS } = {}) =>
	`(${watchRest})(() => ${elementExpr}, ${JSON.stringify({ still, frames, bound })}, ${called})`;

/** The failure of a wait that came to nothing. */
export const notAtRest = (what, { moving, took }) => new Error(`${what} did not come to rest within ${took / 1000}s: ${moving}.`);

/** Wait until what `elementExpr` yields, and everything over the page, is at rest. */
export async function atRest(ctx, elementExpr, what, options = {}) {
	const seen = await ctx.evaluate(restExpr(elementExpr, options));
	if (seen.moving !== null) throw notAtRest(what, seen);
}
