// @vitest-environment happy-dom
/*
 * What a check says when a press opened no picker with rows, each case by the page
 * it would find: the code the check sends is run here on a small sheet.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openPicker } from './compendium-drive.mjs';
import { clickAt, tapAt } from './drive.mjs';
import { pressSaid } from './press-watch.mjs';

vi.mock('./drive.mjs', async (real) => {
	const drive = await real();
	const pressing = (types) => async (ctx, expression) => {
		const control = await ctx.evaluate(expression);
		if (control == null) throw new Error('did not settle.');
		for (const type of types) (ctx.target?.(type, control) ?? control).dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
	};
	return {
		...drive,
		clickAt: pressing(['click']),
		tapAt: pressing(['touchstart', 'click']),
		// One look, and no wait for the bound.
		until: async (probe, _, what) => {
			const value = await probe();
			if (value) return value;
			throw new Error(what);
		},
	};
});

const WATCH = '__sheetsmithVaultCheckPress';
const NONE = 'The picker listed no entries.';
const draw = () => {
	const cell = document.createElement('div');
	cell.innerHTML = '<div class="sheetsmith-component-label">Spells</div><div><button class="sheetsmith-record-pick"><span>From compendium</span></button></div>';
	return cell;
};
const picker = (body) => document.body.insertAdjacentHTML('beforeend', `<div class="modal-container"><div class="sheetsmith-compendium-picker-modal">${body}</div></div>`);
const ROWS = '<ul><li class="sheetsmith-compendium-picker-row">Cinder lash</li></ul>';

let ctx;
let sheet;
/** Every listener put on the window and taken off it. */
let put;
let taken;
beforeEach(() => {
	sheet = document.body.appendChild(document.createElement('div'));
	sheet.append(draw());
	window.__sheetsmithVaultCheck = { leaf: { view: { containerEl: sheet } } };
	put = vi.spyOn(window, 'addEventListener');
	taken = vi.spyOn(window, 'removeEventListener');
	// What the page is sent, run as the page runs it.
	ctx = { log: vi.fn(), evaluate: vi.fn(async (code) => new Function(`return (${code})`)()) };
});
afterEach(() => {
	expect(WATCH in window).toBe(false);
	expect(taken.mock.calls).toEqual(put.mock.calls);
	expect(put.mock.calls.every(([, , options]) => options.capture && options.passive)).toBe(true);
	vi.restoreAllMocks();
	document.body.replaceChildren();
	delete window.__sheetsmithVaultCheck;
});
const opens = (what) => sheet.addEventListener('click', what);
const failed = (by) => openPicker(ctx, 'Spells', by).then(() => 'opened', ({ message }) => message);

describe('a press that opens the picker', () => {
	it('takes no more calls than the press, the look for its rows and the wait for it to be at rest', async () => {
		opens(() => picker(ROWS));
		await openPicker(ctx, 'Spells', tapAt);
		expect(ctx.evaluate).toHaveBeenCalledTimes(3);
		// Four of the watch on the press, and one of that wait.
		expect(put).toHaveBeenCalledTimes(5);
	});
});

describe('a press after which no entry is listed', () => {
	it('says that the picker was open and what it showed', async () => {
		opens(() => picker('<h2>Add spells</h2> <p>Reading the compendium…</p>'));
		expect(await failed(tapAt)).toBe(
			`${NONE} The picker was open, and showed "Add spells Reading the compendium…". From compendium in "Spells" got the touch and the click. It is still the button the press was aimed at.`,
		);
	});

	it('says only the click where that is all that was sent, and keeps a long text short', async () => {
		opens(() => picker(`<p>${'word '.repeat(200)}</p>`));
		const said = await failed(clickAt);
		expect(said).toContain('got the click.');
		expect(said).not.toContain('touch');
		expect(said.length).toBeLessThan(600);
	});

	it('says that the button got it and nothing opened, with the error where there was one', async () => {
		opens(() => window.dispatchEvent(Object.assign(new Event('error'), { message: 'Uncaught TypeError: no sheet' })));
		expect(await failed(tapAt)).toBe(
			`${NONE} No picker was open by then. No other window, menu or notice was open. From compendium in "Spells" got the touch and the click. It is still the button the press was aimed at. The app reported an error meanwhile: "Uncaught TypeError: no sheet".`,
		);
	});

	it.each([['an error', new Error('no kind')], ['a plain string', 'no kind']])('says that the picker stopped on %s while it was read', async (_, reason) => {
		opens(() => {
			picker('Reading the compendium…');
			window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
		});
		expect(await failed(tapAt)).toContain('The app reported an error meanwhile: "no kind".');
	});

	it('takes a picture that did not load for no error of the app', async () => {
		opens(() => sheet.appendChild(document.createElement('img')).dispatchEvent(new Event('error')));
		expect(await failed(tapAt)).not.toContain('error');
	});

	it('says that another click went elsewhere after the one the button got, which may have closed the picker', async () => {
		opens(() => queueMicrotask(() => {
			document.body.dispatchEvent(new Event('click', { bubbles: true }));
			sheet.dispatchEvent(new Event('click', { bubbles: true }));
		}));
		expect(await failed(clickAt)).toContain('No picker was open by then. No other window, menu or notice was open. From compendium in "Spells" got the click (then another went to body).');
	});

	it('says where the click went, and what else is open', async () => {
		const cover = document.body.appendChild(document.createElement('div'));
		cover.className = 'mobile-navbar is-shown';
		ctx.target = (type) => (type === 'click' ? cover : null);
		document.body.insertAdjacentHTML('beforeend', '<div class="modal-container">Trust this vault?</div><div class="menu">Rename</div><div class="notice">Saved</div>');
		const said = await failed(tapAt);
		expect(said).toContain('No picker was open by then. What was: "Trust this vault?", "Rename", "Saved".');
		expect(said).toContain('got the touch and no click (it went to div.mobile-navbar.is-shown).');
	});

	it('says that the button was drawn again between the touch and the click, and got the click', async () => {
		ctx.target = (type) => {
			if (type !== 'click') return null;
			sheet.replaceChildren(draw());
			return sheet.querySelector('.sheetsmith-record-pick span');
		};
		expect(await failed(tapAt)).toContain('got the touch and the click. It was drawn again since, as another element.');
	});

	it('says that no click came where the button was drawn again under the touch', async () => {
		ctx.target = (type, control) => {
			if (type !== 'click') return null;
			sheet.replaceChildren(draw());
			return control;
		};
		expect(await failed(tapAt)).toContain('got the touch and no click. It was drawn again since, as another element.');
	});

	it('says that the button is gone, or that the watch is', async () => {
		opens(() => sheet.replaceChildren());
		expect(await failed(tapAt)).toContain('It is not on the sheet any more.');
		sheet.append(draw());
		opens(() => window[WATCH].stop());
		expect(await failed(tapAt)).toContain('The watch was gone, as after a reload of the app');
	});

	it('keeps the failure it had where the page cannot be asked, and one of the press itself', async () => {
		const { evaluate } = ctx;
		let stop = () => undefined;
		ctx.evaluate = async (code) => {
			if (!code.includes('pressSeen')) return evaluate(code);
			stop = window[WATCH].stop;
			throw new Error('no answer');
		};
		expect(await failed(tapAt)).toBe(NONE);
		expect(ctx.log).toHaveBeenCalledWith(expect.stringContaining('no answer'));
		stop();
		ctx.evaluate = evaluate;
		sheet.replaceChildren();
		expect(await failed(tapAt)).toBe('did not settle.');
	});
});

describe('the words for what was seen', () => {
	it('say that a picker was empty, and that a click missed first', () => {
		const none = { hits: 0, before: null, after: null };
		const seen = { press: { touch: none, click: { hits: 1, before: 'div.menu', after: null }, error: null }, control: 'same', open: '', over: [] };
		expect(pressSaid(seen, { control: 'The button', isTap: true })).toBe('The picker was open and empty. The button got no touch and the click (after one went to div.menu). It is still the button the press was aimed at.');
	});
});
