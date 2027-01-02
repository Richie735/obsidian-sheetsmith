// @vitest-environment happy-dom
/*
 * The finger tap check's fixture, without the app: that the sheet it draws holds
 * every control a finger is put down on, and that each line a tap changes is in
 * the note once.
 */

import { describe, expect, it } from 'vitest';

import { parseLayout } from '../src/parse/layout';
import { sheetOn } from '../src/test/sheet-on-note';
import { EDITED, FILES, LAYOUT, NOTE, SECOND, TAPS, TARGETS } from './finger-tap-fixture.mjs';

describe('the finger tap fixture', () => {
	it('draws every control a finger is put down on', async () => {
		const { components } = parseLayout(FILES[LAYOUT]);
		const { cell } = await sheetOn(components, FILES[NOTE].replace('sheet-layout: Pool variations', 'sheet-layout: L'));
		for (const { what, selector, at } of Object.values(TARGETS)) expect({ what, drawn: cell.querySelectorAll(selector)[at] !== undefined }).toEqual({ what, drawn: true });
		const labels = [...cell.querySelectorAll('.sheetsmith-component-label')].map((label) => label.textContent);
		expect(labels).toContain(EDITED);
	});

	/** Every number a note holds, by its line's key, a maximum with its own. */
	const numbersOf = (text) => Object.fromEntries([...text.matchAll(/^(value|current|HP): (\d+)(?: \/ (\d+))?$/gm)].flatMap(([, key, value, max], at) => [[`${key} ${at}`, value], ...(max === undefined ? [] : [[`${key} ${at} max`, max]])]));

	it('shares no value between its two notes, so a tap written into the wrong one shows', () => {
		const [first, second] = [FILES[NOTE], FILES[SECOND]].map(numbersOf);
		expect(Object.keys(first)).toHaveLength(5);
		expect(Object.keys(second)).toEqual(Object.keys(first));
		for (const key of Object.keys(first)) expect({ key, same: first[key] === second[key] }).toEqual({ key, same: false });
	});

	it('has room for every tap the check counts, under each maximum', () => {
		const pool = JSON.parse(FILES[LAYOUT]).components.find(({ id }) => id === 'hp');
		const [, points] = /current: (\d+)/.exec(FILES[NOTE]);
		const [, held, most] = /HP: (\d+) \/ (\d+)/.exec(FILES[NOTE]);
		expect(Number(points) + TAPS).toBeLessThan(Number(pool.max));
		expect(Number(held) + TAPS).toBeLessThan(Number(most));
	});

	it('holds each line a tap changes once', () => {
		for (const { what, writes } of Object.values(TARGETS)) {
			if (writes !== undefined) expect({ what, times: FILES[NOTE].split(writes[0]).length - 1 }).toEqual({ what, times: 1 });
		}
	});
});
