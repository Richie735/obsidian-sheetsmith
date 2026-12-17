// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markViewOnly } from '../interaction/view-only';
import { markWriteOnly } from '../interaction/write-only';
import { freezeControls } from './freeze-controls';

/*
 * The freeze pass over a drawn sheet (`docs/features/character-snapshots.md`
 * § Read-only), on hand-built DOM shaped as components draw it. The pass over
 * real components, inside the snapshot view, is `snapshot-view.test.ts`'s.
 */

let root: HTMLElement;
let onBlocked: ReturnType<typeof vi.fn<() => void>>;

function control<K extends keyof HTMLElementTagNameMap>(tag: K, into: HTMLElement = root): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	into.appendChild(el);
	return el;
}

beforeEach(() => {
	document.body.replaceChildren();
	root = document.createElement('div');
	document.body.appendChild(root);
	onBlocked = vi.fn<() => void>();
});

describe('what the pass disables', () => {
	it('makes text fields read-only, disables every other field, and stills anything editable', () => {
		const input = control('input');
		const number = control('input');
		number.type = 'number';
		const area = control('textarea');
		const select = control('select');
		const others = (['checkbox', 'radio', 'range', 'color'] as const).map((type) => {
			const el = control('input');
			el.type = type;
			return el;
		});
		const editable = control('div');
		editable.setAttribute('contenteditable', 'true');

		freezeControls(root, onBlocked);

		for (const field of [input, number, area]) {
			expect([field.readOnly, field.disabled]).toEqual([true, false]);
		}
		for (const field of [select, ...others]) expect(field.disabled).toBe(true);
		expect(editable.getAttribute('contenteditable')).toBe('false');
	});

	it('takes every write-only control out of the tab order and the tree, unmarked', () => {
		const stepper = control('button');
		markWriteOnly(stepper, 'keep');
		const steps = control('span');
		markWriteOnly(steps, 'keep');
		const inSteps = control('button', steps);
		const add = control('button');
		markWriteOnly(add, 'remove');
		const ring = control('button');

		freezeControls(root, onBlocked);

		for (const el of [stepper, steps, add]) expect(el.hasAttribute('inert')).toBe(true);
		for (const el of [stepper, inSteps, add]) expect(el.hasAttribute('aria-disabled')).toBe(false);
		expect(ring.hasAttribute('inert')).toBe(false);
		expect(ring.getAttribute('aria-disabled')).toBe('true');
	});

	it('shows a clipped input’s whole value on hover, and nothing for one that fits', () => {
		const clipped = control('input');
		clipped.value = 'Magic Missile';
		const fits = control('input');
		fits.value = '3';
		// happy-dom lays nothing out, so the clipping is stated.
		Object.defineProperty(clipped, 'scrollWidth', { value: 120 });
		Object.defineProperty(clipped, 'clientWidth', { value: 80 });

		freezeControls(root, onBlocked);
		for (const field of [clipped, fits]) field.dispatchEvent(new PointerEvent('pointerenter'));

		expect(clipped.title).toBe('Magic Missile');
		expect(fits.hasAttribute('title')).toBe(false);
	});

	it('marks every button unavailable but the view-only ones', () => {
		const stepper = control('button');
		const ring = control('div');
		ring.setAttribute('role', 'button');
		const tab = control('button');
		markViewOnly(tab);
		const strip = control('div');
		markViewOnly(strip);
		const inStrip = control('button', strip);

		freezeControls(root, onBlocked);

		expect(stepper.getAttribute('aria-disabled')).toBe('true');
		expect(ring.getAttribute('aria-disabled')).toBe('true');
		expect(tab.hasAttribute('aria-disabled')).toBe(false);
		expect(inStrip.hasAttribute('aria-disabled')).toBe(false);
	});
});

describe('what the pass blocks', () => {
	it('stops a press and a key before the control’s own handler', () => {
		const stepper = control('button');
		const handler = vi.fn();
		for (const type of ['pointerdown', 'mousedown', 'click', 'keydown']) stepper.addEventListener(type, handler);
		freezeControls(root, onBlocked);

		const events = [
			new PointerEvent('pointerdown', { bubbles: true, cancelable: true }),
			new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
			new MouseEvent('click', { bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
		];
		for (const event of events) stepper.dispatchEvent(event);

		expect(handler).not.toHaveBeenCalled();
		expect(events.every((event) => event.defaultPrevented)).toBe(true);
	});

	it('lets Tab, Escape and a Mod chord through', () => {
		const stepper = control('button');
		const handler = vi.fn();
		stepper.addEventListener('keydown', handler);
		freezeControls(root, onBlocked);

		for (const init of [{ key: 'Tab' }, { key: 'Tab', shiftKey: true }, { key: 'Escape' }, { key: 'c', metaKey: true }, { key: 'c', ctrlKey: true }]) {
			stepper.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true }));
		}

		expect(handler).toHaveBeenCalledTimes(5);
	});

	it('stops a press on plain text without cancelling it, so text still selects', () => {
		const card = control('div');
		const handler = vi.fn();
		card.addEventListener('pointerdown', handler);
		card.textContent = 'Chain mail';
		freezeControls(root, onBlocked);

		const press = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
		card.dispatchEvent(press);

		expect(handler).not.toHaveBeenCalled();
		expect(press.defaultPrevented).toBe(false);
		expect(onBlocked).not.toHaveBeenCalled();
	});

	it('treats the root as no control, whatever it carries', () => {
		root.setAttribute('tabindex', '-1');
		const text = control('p');
		freezeControls(root, onBlocked);

		text.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		expect(onBlocked).not.toHaveBeenCalled();
	});
});

describe('a read-only field', () => {
	const key = (k: string): KeyboardEvent => new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });

	it('keeps focus, selection and copy, and runs no handler of its own', () => {
		const field = control('input');
		field.value = 'Thora Ironhelm of Mirabar';
		const handler = vi.fn();
		for (const type of ['pointerdown', 'mousedown', 'click', 'keydown', 'copy']) field.addEventListener(type, handler);
		freezeControls(root, onBlocked);

		const kept = [
			new PointerEvent('pointerdown', { bubbles: true, cancelable: true }),
			new MouseEvent('mousedown', { bubbles: true, cancelable: true }),
			new MouseEvent('click', { bubbles: true, cancelable: true }),
			key('Home'),
			key('End'),
			new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true, bubbles: true, cancelable: true }),
		];
		for (const event of kept) field.dispatchEvent(event);
		const copy = new Event('copy', { bubbles: true, cancelable: true });
		field.dispatchEvent(copy);

		expect(kept.some((event) => event.defaultPrevented)).toBe(false);
		expect(copy.defaultPrevented).toBe(false);
		// Copy is no control's business, so it is not stopped; every other one is.
		expect(handler).toHaveBeenCalledTimes(1);
		expect(onBlocked).not.toHaveBeenCalled();
	});

	it('cancels Enter, Up, Down, the page keys, typing, paste, cut, drop and change on an input, saying why once', () => {
		const field = control('input');
		const handler = vi.fn();
		for (const type of ['keydown', 'beforeinput', 'paste', 'cut', 'drop', 'change']) field.addEventListener(type, handler);
		freezeControls(root, onBlocked);

		const refused = [
			...['Enter', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', '9', 'Backspace', 'Delete'].map(key),
			new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: '漢', bubbles: true, cancelable: true }),
			new Event('paste', { bubbles: true, cancelable: true }),
			new Event('cut', { bubbles: true, cancelable: true }),
			new Event('drop', { bubbles: true, cancelable: true }),
			new Event('change', { bubbles: true, cancelable: true }),
		];
		for (const event of refused) field.dispatchEvent(event);

		expect(refused.filter((event) => !event.defaultPrevented).map((event) => event.type)).toEqual([]);
		expect(handler).not.toHaveBeenCalled();
		expect(onBlocked).toHaveBeenCalledOnce();
	});

	it('lets Left, Right, Home, End and Shift with any arrow through an input, and no handler of its own runs', () => {
		// happy-dom has no caret to move, so what is asserted is that the key
		// keeps its default and that no component hears it; vault:check presses
		// them in the app and reads the selection.
		const field = control('input');
		field.value = 'Thora Ironhelm of Mirabar';
		const handler = vi.fn();
		field.addEventListener('keydown', handler);
		freezeControls(root, onBlocked);

		const moves = [
			key('ArrowLeft'),
			key('ArrowRight'),
			key('Home'),
			key('End'),
			new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true }),
			new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true, cancelable: true }),
		];
		for (const event of moves) field.dispatchEvent(event);

		expect(moves.filter((event) => event.defaultPrevented).map((event) => event.key)).toEqual([]);
		expect(handler).not.toHaveBeenCalled();
		expect(onBlocked).not.toHaveBeenCalled();
	});

	it('lets the whole value be selected', () => {
		const field = control('input');
		field.value = 'Thora Ironhelm of Mirabar';
		freezeControls(root, onBlocked);

		field.focus();
		field.select();

		expect(document.activeElement).toBe(field);
		expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
	});

	it('makes the date and time inputs read-only rather than disabled', () => {
		const fields = (['date', 'time', 'datetime-local', 'month', 'week'] as const).map((type) => {
			const el = control('input');
			el.type = type;
			return el;
		});
		freezeControls(root, onBlocked);

		for (const field of fields) expect([field.type, field.readOnly, field.disabled]).toEqual([field.type, true, false]);
	});

	it('lets a textarea’s caret move, and cancels its Enter', () => {
		const area = control('textarea');
		freezeControls(root, onBlocked);

		const moves = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].map(key);
		for (const event of moves) area.dispatchEvent(event);
		const enter = key('Enter');
		area.dispatchEvent(enter);

		expect(moves.some((event) => event.defaultPrevented)).toBe(false);
		expect(enter.defaultPrevented).toBe(true);
	});
});

describe('what the pass lets through', () => {
	it('lets a link open', () => {
		const link = control('a');
		link.className = 'internal-link';
		const handler = vi.fn();
		link.addEventListener('click', handler);
		freezeControls(root, onBlocked);

		const press = new MouseEvent('click', { bubbles: true, cancelable: true });
		link.dispatchEvent(press);

		expect(handler).toHaveBeenCalledOnce();
		expect(press.defaultPrevented).toBe(false);
	});

	it('lets a view-only control have every press and every key', () => {
		const strip = control('div');
		markViewOnly(strip);
		const tab = control('button', strip);
		const handler = vi.fn();
		tab.addEventListener('click', handler);
		tab.addEventListener('keydown', handler);
		freezeControls(root, onBlocked);

		tab.click();
		tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

		expect(handler).toHaveBeenCalledTimes(2);
		expect(onBlocked).not.toHaveBeenCalled();
	});
});

describe('a host revealing something read-only', () => {
	it('asks reveal before cancelling, and an answered press says nothing and runs no handler', () => {
		const number = control('div');
		number.textContent = '16';
		const own = vi.fn();
		number.addEventListener('click', own);
		const field = control('input');
		const reveal = vi.fn((target: Element) => target === number);

		freezeControls(root, onBlocked, reveal);
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		number.dispatchEvent(click);
		expect(reveal).toHaveBeenCalledWith(number);
		expect(click.defaultPrevented).toBe(true);
		expect(own).not.toHaveBeenCalled();
		expect(onBlocked).not.toHaveBeenCalled();

		number.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		number.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
		expect(reveal).toHaveBeenCalledTimes(3);
		expect(onBlocked).not.toHaveBeenCalled();

		// Unanswered, the press is blocked as before and the sentence said.
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		expect(onBlocked).toHaveBeenCalledTimes(1);
	});

	it('never asks about a pointerdown or a plain key', () => {
		const number = control('div');
		const reveal = vi.fn(() => true);
		freezeControls(root, onBlocked, reveal);
		number.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
		number.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }));
		expect(reveal).not.toHaveBeenCalled();
	});
});

describe('saying why', () => {
	it('says it once per freeze, on the first blocked press', () => {
		const stepper = control('button');
		const frozen = freezeControls(root, onBlocked);

		stepper.click();
		stepper.click();
		stepper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(onBlocked).toHaveBeenCalledOnce();

		frozen.release();
		freezeControls(root, onBlocked);
		stepper.click();
		expect(onBlocked).toHaveBeenCalledTimes(2);
	});

	it('takes its listener off on release', () => {
		const stepper = control('button');
		const handler = vi.fn();
		stepper.addEventListener('click', handler);
		freezeControls(root, onBlocked).release();

		stepper.click();

		expect(handler).toHaveBeenCalledOnce();
	});
});

describe('the pass names no component', () => {
	it('spells no sheetsmith class in its source', () => {
		const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'freeze-controls.ts'), 'utf8');
		const classes = source.match(/sheetsmith-[a-z-]+/g) ?? [];
		// The one shared mark is spelled in `interaction/view-only.ts`, and
		// named here only through its constant.
		expect(classes.filter((name) => name !== 'sheetsmith-view-only')).toEqual([]);
	});
});
