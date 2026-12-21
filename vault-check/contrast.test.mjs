/*
 * The arithmetic a dropdown's contrast is read with, held without the app: the
 * page runs these same functions, sent in as their own source.
 */

import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { contrastRatio, dropdownsIn, flatten, isThemeMuted, MIN_RATIO, MUTED_ROOTS, over, PAGE_HELPERS, paintedBox, readColour, sameColour, shortfalls, washesOver, washOf } from './contrast.mjs';

const WHITE = [255, 255, 255, 1];
const BLACK = [0, 0, 0, 1];

describe('readColour', () => {
	it('reads rgb() and rgba(), comma-separated', () => {
		expect(readColour('rgb(246, 246, 246)')).toEqual([246, 246, 246, 1]);
		expect(readColour('rgba(0, 0, 0, 0.5)')).toEqual([0, 0, 0, 0.5]);
		expect(readColour('rgba(0, 0, 0, 0)')).toEqual([0, 0, 0, 0]);
	});

	it('reads the space-and-slash syntax, and percentages', () => {
		expect(readColour('rgb(10 20 30)')).toEqual([10, 20, 30, 1]);
		expect(readColour('rgb(10 20 30 / 0.25)')).toEqual([10, 20, 30, 0.25]);
		expect(readColour('rgb(100% 0% 50% / 50%)')).toEqual([255, 0, 127.5, 0.5]);
	});

	it('reads color(srgb …) as 0–1 channels scaled to 0–255, with its alpha', () => {
		expect(readColour('color(srgb 1 0 0.5)')).toEqual([255, 0, 127.5, 1]);
		const tag = readColour('color(srgb 0.597615 0.451304 0.967696 / 0.85)');
		expect(tag[0]).toBeCloseTo(152.39, 2);
		expect(tag[1]).toBeCloseTo(115.08, 2);
		expect(tag[2]).toBeCloseTo(246.76, 2);
		expect(tag[3]).toBe(0.85);
	});

	it("reads the default theme's hover token, oklch(0 0 none / 0.067)", () => {
		expect(readColour('oklch(0 0 none / 0.067)')).toEqual([0, 0, 0, 0.067]);
	});

	// Read once in Chrome as `color-mix(in srgb, c, c)`, within half a level a channel (Chrome
	// converts through XYZ, a hair off the OKLab matrices): color(srgb 0.251614 0.694282 0.717111)
	// for the first, and color(srgb 0.445569 0.289618 0.668696 / 0.5) for the second.
	it('reads a chromatic oklch() to the sRGB the browser gives', () => {
		const teal = readColour('oklch(0.7 0.1 200)');
		[0.251614, 0.694282, 0.717111].forEach((v, i) => expect(teal[i]).toBeCloseTo(v * 255, 0));
		expect(teal[3]).toBe(1);
		const violet = readColour('oklch(0.5 0.15 300deg / 0.5)');
		[0.445569, 0.289618, 0.668696].forEach((v, i) => expect(violet[i]).toBeCloseTo(v * 255, 0));
		expect(violet[3]).toBe(0.5);
	});

	// Chrome: oklch(55% 0.12 145) is color(srgb 0.243679 0.51547 0.261711).
	it('reads a percentage lightness', () => {
		const green = readColour('oklch(55% 0.12 145)');
		[0.243679, 0.51547, 0.261711].forEach((v, i) => expect(green[i]).toBeCloseTo(v * 255, 0));
		expect(readColour('oklch(100% 0 0)').slice(0, 3).map(Math.round)).toEqual([255, 255, 255]);
	});

	it('is null for anything it cannot read, never a guess', () => {
		for (const css of ['', 'transparent', 'red', 'lab(50% 40 59)', 'oklch(0.7 0.1)', 'color(display-p3 1 0 0)', 'linear-gradient(red, blue)', 'rgb(1, 2)', undefined, null]) {
			expect(readColour(css)).toBeNull();
		}
	});
});

describe('flatten', () => {
	it('lays the layers above the first opaque one onto it, bottom up', () => {
		expect(flatten([[0, 0, 0, 0.5], WHITE])).toEqual([127.5, 127.5, 127.5, 1]);
		expect(flatten([[0, 0, 0, 0.5], [0, 0, 0, 0.5], WHITE])).toEqual([63.75, 63.75, 63.75, 1]);
		expect(flatten([[1, 2, 3, 0], BLACK, WHITE])).toEqual(BLACK);
	});

	it('is null where no layer is opaque', () => {
		expect(flatten([[0, 0, 0, 0.5]])).toBeNull();
		expect(flatten([])).toBeNull();
	});
});

describe('compositing before measuring', () => {
	// The Level tag in default light, as the app serialised it in the run that
	// found the old parser misreading `color(srgb …)` as near-black: the tag's
	// fill, over its tint layer, over the panel surface.
	const fill = readColour('color(srgb 0.597615 0.451304 0.967696 / 0.85)');
	const tint = readColour('color(srgb 0.597615 0.451304 0.967696 / 0.12)');
	const surface = readColour('rgb(246, 246, 246)');
	const ground = flatten([fill, tint, surface]);

	it('reads the tint out of its computed background image', () => {
		const wash = washOf('linear-gradient(color(srgb 0.597615 0.451304 0.967696 / 0.12), color(srgb 0.597615 0.451304 0.967696 / 0.12))');
		expect(wash).toEqual(tint);
	});

	it('reads black on the light Level tag at about 7.25:1, and white at about 2.9:1', () => {
		expect(contrastRatio(BLACK, ground)).toBeCloseTo(7.25, 1);
		expect(contrastRatio(WHITE, ground)).toBeCloseTo(2.9, 1);
	});

	it("reads it the same way through the page's groundOf: the tag's fill, its box's tint, the box's surface", () => {
		const element = (style, parentElement = null, right = 100) => ({
			style: { backgroundImage: 'none', backgroundSize: 'auto', backgroundPositionX: '0%', backgroundPositionY: '0%', backgroundRepeat: 'repeat', ...style },
			parentElement,
			getBoundingClientRect: () => ({ left: 0, top: 0, right, bottom: 20 }),
		});
		const box = element({
			backgroundColor: 'rgb(246, 246, 246)',
			backgroundImage: 'linear-gradient(color(srgb 0.597615 0.451304 0.967696 / 0.12), color(srgb 0.597615 0.451304 0.967696 / 0.12))',
		});
		const tag = element({ backgroundColor: 'color(srgb 0.597615 0.451304 0.967696 / 0.85)' }, box);
		const context = { tag, document: { body: element({ backgroundColor: 'rgb(255, 255, 255)' }) }, getComputedStyle: (el) => el.style, result: null };
		new Script(`${PAGE_HELPERS}; result = [contrastRatio([0, 0, 0, 1], groundOf(tag)), contrastRatio([255, 255, 255, 1], groundOf(tag))];`).runInNewContext(context);
		expect(context.result[0]).toBeCloseTo(7.25, 1);
		expect(context.result[1]).toBeCloseTo(2.9, 1);
	});

	it("is null through groundOf where a surface's image is not a wash it can read", () => {
		const element = (style, parentElement = null) => ({
			style: { backgroundImage: 'none', backgroundSize: 'auto', backgroundPositionX: '0%', backgroundPositionY: '0%', backgroundRepeat: 'repeat', ...style },
			parentElement,
			getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 20 }),
		});
		const box = element({ backgroundColor: 'rgb(246, 246, 246)', backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.2))' });
		const tag = element({ backgroundColor: 'rgba(0, 0, 0, 0)' }, box);
		const context = { tag, document: { body: element({ backgroundColor: 'rgb(255, 255, 255)' }) }, getComputedStyle: (el) => el.style, result: undefined };
		new Script(`${PAGE_HELPERS}; result = groundOf(tag);`).runInNewContext(context);
		expect(context.result).toBeNull();
	});

	it('reads the same tag as a pass for black, where the old parse read the fill as near-black', () => {
		expect(contrastRatio(BLACK, ground)).toBeGreaterThan(MIN_RATIO);
		expect(contrastRatio(WHITE, ground)).toBeLessThan(MIN_RATIO);
	});
});

describe('washOf', () => {
	it('reads a flat gradient, identical stops, as one wash', () => {
		expect(washOf('linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.5))')).toEqual([0, 0, 0, 0.5]);
	});

	it('is null for a gradient whose stops differ, a url(), or one it cannot read', () => {
		expect(washOf('linear-gradient(rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.4))')).toBeNull();
		expect(washOf('linear-gradient(to left, rgb(1, 2, 3), rgba(0, 0, 0, 0))')).toBeNull();
		expect(washOf('linear-gradient(lab(50% 40 59), lab(50% 40 59))')).toBeNull();
		expect(washOf('radial-gradient(ellipse, rgb(1, 2, 3) 48%, rgba(0, 0, 0, 0) 50%)')).toBeNull();
		expect(washOf('url("x.svg")')).toBeNull();
		expect(washOf(undefined)).toBeNull();
	});
});

// Obsidian's `.dropdown` as Chromium serialises it: a url() chevron and a
// radial 2em backdrop, both no-repeat at the far end, on a 200 × 30 select
// whose face text sits on the near side.
const SELECT_AREA = { left: 0, top: 0, width: 200, height: 30 };
const FACE_TEXT = { left: 12, top: 6, right: 160, bottom: 24 };
const DROPDOWN = {
	backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E"), radial-gradient(ellipse, rgb(240, 240, 240) 48%, rgba(0, 0, 0, 0) 50%)',
	backgroundSize: '16px auto, 26px 26px, 100%',
	backgroundPositionX: 'right 8px, right 1.95px, 0px',
	backgroundPositionY: 'top 50%, top 50%, 0px',
	backgroundRepeat: 'no-repeat, no-repeat, repeat',
};

describe('paintedBox', () => {
	it("places Obsidian's chevron and its backdrop at the select's far end", () => {
		expect(paintedBox({ size: '16px auto', x: 'right 8px', y: 'top 50%', repeat: 'no-repeat' }, SELECT_AREA)).toEqual({ left: 176, top: 0, right: 192, bottom: 30 });
		const backdrop = paintedBox({ size: '26px 26px', x: 'right 1.95px', y: 'top 50%', repeat: 'no-repeat' }, SELECT_AREA);
		expect(backdrop.left).toBeCloseTo(172.05, 2);
		expect(backdrop.top).toBe(2);
	});

	it("places a wide table's scroll shadow at the right edge", () => {
		expect(paintedBox({ size: '24px 100%', x: '100%', y: '50%', repeat: 'no-repeat' }, { left: 0, top: 0, width: 600, height: 200 })).toEqual({ left: 576, top: 0, right: 600, bottom: 200 });
	});

	it("reads a calc() offset, and fills the area for auto and cover", () => {
		expect(paintedBox({ size: '10px 10px', x: 'calc(100% - 4px)', y: '0px', repeat: 'no-repeat' }, SELECT_AREA)).toEqual({ left: 186, top: 0, right: 196, bottom: 10 });
		expect(paintedBox({ size: 'cover', x: '0%', y: '0%', repeat: 'no-repeat' }, SELECT_AREA)).toEqual({ left: 0, top: 0, right: 200, bottom: 30 });
	});

	it('says a tiling layer repeats, and is null for a value it cannot place', () => {
		expect(paintedBox({ size: '10px 10px', x: '0px', y: '0px', repeat: 'repeat' }, SELECT_AREA)).toBe('repeats');
		expect(paintedBox({ size: '10px 10px', x: '0px', y: '0px', repeat: 'repeat-x' }, SELECT_AREA)).toBe('repeats');
		expect(paintedBox({ size: '10px 10px', x: 'calc(50% + 1em)', y: '0px', repeat: 'no-repeat' }, SELECT_AREA)).toBeNull();
	});
});

describe('washesOver', () => {
	it("sets Obsidian's dropdown images aside where the face text is on the near side", () => {
		expect(washesOver(DROPDOWN, SELECT_AREA, FACE_TEXT)).toEqual([]);
	});

	it('is null where an unreadable layer lies under the text', () => {
		expect(washesOver(DROPDOWN, SELECT_AREA, { ...FACE_TEXT, right: 190 })).toBeNull();
		expect(washesOver({ ...DROPDOWN, backgroundPositionX: 'left 8px, left 1.95px, 0px' }, SELECT_AREA, FACE_TEXT)).toBeNull();
	});

	it('takes a tiling layer as a wash it must resolve, wherever the text is', () => {
		const tint = 'linear-gradient(rgba(0, 0, 0, 0.12), rgba(0, 0, 0, 0.12))';
		const tiled = { backgroundImage: tint, backgroundSize: 'auto', backgroundPositionX: '0%', backgroundPositionY: '0%', backgroundRepeat: 'repeat' };
		expect(washesOver(tiled, SELECT_AREA, FACE_TEXT)).toEqual([[0, 0, 0, 0.12]]);
		expect(washesOver({ ...tiled, backgroundImage: 'url("x.png")' }, SELECT_AREA, FACE_TEXT)).toBeNull();
		expect(washesOver({ ...tiled, backgroundImage: 'radial-gradient(red, blue)' }, SELECT_AREA, { left: 0, top: 0, right: 1, bottom: 1 })).toBeNull();
	});

	it('is nothing for none', () => {
		expect(washesOver({ backgroundImage: 'none' }, SELECT_AREA, FACE_TEXT)).toEqual([]);
	});
});

describe('contrastRatio', () => {
	it('is 21 for black on white and 1 for a colour on itself', () => {
		expect(contrastRatio(BLACK, WHITE)).toBe(21);
		expect(contrastRatio(WHITE, WHITE)).toBe(1);
	});

	it("reads Obsidian's light text-normal on white well over the floor", () => {
		expect(contrastRatio([34, 34, 34, 1], WHITE)).toBeGreaterThan(15);
	});

	it('reads transparent text as 1:1, on any ground: issue 6', () => {
		expect(contrastRatio([0, 0, 0, 0], WHITE)).toBe(1);
		expect(contrastRatio([0, 0, 0, 0], [30, 30, 30, 1])).toBe(1);
	});

	it("counts the text's alpha", () => {
		expect(contrastRatio([0, 0, 0, 0.5], WHITE)).toBeLessThan(contrastRatio(BLACK, WHITE));
	});
});

describe('over', () => {
	it('lays a translucent colour over an opaque one', () => {
		expect(over([0, 0, 0, 0.5], WHITE)).toEqual([127.5, 127.5, 127.5, 1]);
		expect(over([10, 20, 30, 0], WHITE)).toEqual(WHITE);
		expect(over([10, 20, 30, 1], WHITE)).toEqual([10, 20, 30, 1]);
	});
});

describe('sameColour', () => {
	it('allows a serialiser rounding and nothing more', () => {
		expect(sameColour([92, 102, 112, 1], [92.4, 101.6, 112, 1])).toBe(true);
		expect(sameColour([92, 102, 112, 1], [93, 102, 112, 1])).toBe(false);
		expect(sameColour([92, 102, 112, 1], [92, 102, 112, 0.98])).toBe(false);
		expect(sameColour(null, [0, 0, 0, 1])).toBe(false);
	});
});

describe('isThemeMuted', () => {
	it('passes the theme muted read at its own ratio, and nothing else', () => {
		expect(isThemeMuted({ exact: true, sameRatio: true })).toBe(true);
		expect(isThemeMuted({ exact: true, sameRatio: false })).toBe(false);
		expect(isThemeMuted({ exact: false, sameRatio: true })).toBe(false);
		expect(isThemeMuted(null)).toBe(false);
	});
});

describe('the page expression', () => {
	it('carries the parser and the arithmetic as their own source, and compiles (never run here)', () => {
		const expression = dropdownsIn('document.body');
		for (const name of ['readColour', 'over', 'flatten', 'splitList', 'washOf', 'paintedBox', 'washesOver', 'contrastRatio']) {
			expect(expression).toContain(`const ${name} = function ${name}(`);
		}
		expect(expression).toContain('const sameColour = function sameColour(');
		for (const name of ['inset', 'groundOf', 'inkOf', 'hexOf', 'colourIn', 'themeMutedIn', 'readsThemeMuted']) expect(expression).toContain(`const ${name} = (`);
		expect(() => new Script(expression)).not.toThrow();
	});

	it('runs the same parser in a page context as in Node', () => {
		const context = { result: null };
		new Script(`${PAGE_HELPERS}; result = readColour('color(srgb 1 0 0.5 / 0.5)');`).runInNewContext(context);
		expect(Array.from(context.result)).toEqual(readColour('color(srgb 1 0 0.5 / 0.5)'));
	});
});

describe('readsThemeMuted', () => {
	// A record name on a theme surface inside a sheet view whose root captured
	// a muted grey (#5c6670), on a pale primary-alt (#eef3fd).
	const run = ({ ink, capture = 'rgb(92, 102, 112)' }) => {
		const styles = new Map();
		const element = (style, parentElement = null, classes = []) => {
			const el = {
				parentElement,
				classes,
				getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 20 }),
				closest: (selector) => {
					for (let at = el; at; at = at.parentElement) if (selector.split(', ').some((one) => at.classes.includes(one.slice(1)))) return at;
					return null;
				},
				appendChild: () => {},
			};
			styles.set(el, { backgroundImage: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', getPropertyValue: () => '', ...style });
			return el;
		};
		const root = element({ backgroundColor: 'rgb(238, 243, 253)', getPropertyValue: (name) => (name === '--sheetsmith-theme-muted' && capture !== null ? capture : '') }, null, ['sheetsmith-view']);
		const name = element({ color: ink }, root);
		const document = {
			body: element({ backgroundColor: 'rgb(255, 255, 255)' }),
			createElement: () => {
				const probe = { style: {}, remove: () => {} };
				styles.set(probe, { get color() { return probe.style.color === 'var(--sheetsmith-theme-muted)' ? capture : 'rgb(0, 0, 0)'; } });
				return probe;
			},
		};
		const context = { name, document, getComputedStyle: (el) => styles.get(el), result: undefined };
		new Script(`${PAGE_HELPERS}; result = readsThemeMuted(name);`).runInNewContext(context);
		return context.result;
	};

	it("is exact where the ink is the root's captured muted, and reads what that pair reads", () => {
		const reading = run({ ink: 'rgb(92, 102, 112)' });
		expect(reading.exact).toBe(true);
		expect(reading.sameRatio).toBe(true);
		expect(reading.mutedRatio).toBe(contrastRatio([92, 102, 112, 1], [238, 243, 253, 1]));
	});

	it('is not exact where a composed surface raised the ink above a theme surface', () => {
		const reading = run({ ink: 'rgb(82, 91, 100)' });
		expect(reading.exact).toBe(false);
		expect(reading.ratio).toBeGreaterThan(reading.mutedRatio);
	});

	it('is null where the root captured nothing, rather than a pass', () => {
		expect(run({ ink: 'rgb(92, 102, 112)', capture: null })).toBeNull();
	});

	it("reads the body's --text-muted for an element outside every root, Obsidian's own menu say", () => {
		const styles = new Map();
		const body = { parentElement: null, appendChild: () => {}, getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 20 }) };
		styles.set(body, { backgroundImage: 'none', backgroundColor: 'rgb(248, 251, 255)', getPropertyValue: () => '' });
		const item = { parentElement: body, closest: () => null, getBoundingClientRect: body.getBoundingClientRect };
		styles.set(item, { backgroundImage: 'none', backgroundColor: 'rgba(0, 0, 0, 0)', color: 'rgb(92, 102, 112)', getPropertyValue: () => '' });
		const document = {
			body,
			createElement: () => {
				const probe = { style: {}, remove: () => {} };
				styles.set(probe, { get color() { return probe.style.color === 'var(--text-muted)' ? 'rgb(92, 102, 112)' : 'rgb(0, 0, 0)'; } });
				return probe;
			},
		};
		const context = { item, document, getComputedStyle: (el) => styles.get(el), result: undefined };
		new Script(`${PAGE_HELPERS}; result = readsThemeMuted(item);`).runInNewContext(context);
		expect(context.result.exact).toBe(true);
		expect(context.result.ratio).toBe(contrastRatio([92, 102, 112, 1], [248, 251, 255, 1]));
	});

	/*
	 * The stylesheet's capture rule is the one list: its first `:where()` names
	 * the roots (`src/styles/tokens.css`), so a root added there and not here
	 * would read the body's muted as the theme's.
	 */
	it('names exactly the roots the stylesheet captures on', () => {
		const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ');
		const capture = /([^{}]+)\{[^{}]*--sheetsmith-theme-muted\s*:/.exec(css);
		expect(capture).not.toBeNull();
		const list = /^:where\(([^()]*)\)/.exec(capture[1].trim());
		expect(list).not.toBeNull();
		expect(MUTED_ROOTS.split(', ')).toEqual(list[1].split(',').map((one) => one.trim()));
	});
});

describe('shortfalls', () => {
	const reading = (closed, ratio) => ({
		classes: 'sheetsmith-card-select sheetsmith-select-faced',
		name: 'Heritage',
		closed,
		items: [{ kind: 'option', text: 'Elf', ratio, color: 'c', fill: 'f', background: 'b' }],
	});

	it('is empty where the face and every option read at the floor', () => {
		expect(shortfalls([reading(MIN_RATIO, MIN_RATIO)], 'sheet')).toEqual([]);
	});

	it('names the select and the option that fall short', () => {
		expect(shortfalls([reading(12, 1)], 'sheet')).toEqual(['sheet: Heritage option "Elf" 1:1 (color c, fill f, background b)']);
		expect(shortfalls([reading(1, 12)], 'sheet')).toEqual(['sheet: Heritage closed face 1:1']);
	});

	it('fails a colour that did not read, rather than passing it', () => {
		expect(shortfalls([reading(null, 12)], 'sheet')).toEqual(['sheet: Heritage closed face unreadable']);
		expect(shortfalls([reading(12, null)], 'sheet')).toHaveLength(1);
	});
});
