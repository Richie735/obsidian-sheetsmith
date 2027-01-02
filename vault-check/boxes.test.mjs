// @vitest-environment happy-dom
/*
 * How a check measures a box, and what a failure calls it.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { called, lowBoxes, px } from './boxes.mjs';

const low = (selector) => (0, eval)(lowBoxes(`document.querySelectorAll(${JSON.stringify(selector)})`));

/** Draw this markup, each input of it as high as one of these. */
function draw(markup, ...heights) {
	document.body.innerHTML = markup;
	for (const [at, el] of [...document.querySelectorAll('input')].entries()) el.getBoundingClientRect = () => ({ left: 16, top: 100 + at, right: 364.0000305, bottom: 100 + at + heights[at], height: heights[at] });
}

afterEach(() => document.body.replaceChildren());

describe('the height a finger needs', () => {
	it('is held in hundredths of a pixel, so a float that is off by less is no failure and a real one is', () => {
		expect([px(43.996), px(43.98), px(364.0000305)]).toEqual([44, 43.98, 364]);
		draw('<input class="one"><input class="two">', 43.996, 43.98);
		expect(low('input')).toEqual([{ name: 'input.two', high: 43.98, left: 16, top: 101, right: 364, bottom: 144.98 }]);
	});
});

describe('what an element is called in a failure', () => {
	it('is its text, then its accessible name, then its class, then its tag and place', () => {
		document.body.innerHTML = `
			<p id="words">Under the heading</p><label for="named">Name</label>
			<button class="one">  Add
				variable </button><button aria-label="Close" class="two"></button><input id="named" class="three">
			<input aria-labelledby="words"><input placeholder="Search"><input class="four five"><input>`;
		expect([...document.querySelectorAll('button, input')].map(called)).toEqual(['Add variable', 'Close', 'Name', 'Under the heading', 'Search', 'input.four.five', 'input 5']);
	});
});
