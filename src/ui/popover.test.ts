// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fingerPass, hold } from '../test/pointer';
import { bindLongPress, closePopover, LONG_PRESS, showPopover } from './popover';

/*
 * The popover is the one piece of DOM this plugin puts outside its own views
 * — it attaches to document.body to escape the table's overflow clip, and
 * takes capture-phase listeners on the document and the window with it. What
 * matters is that closing releases every one of them: the callers that close
 * it are teardown paths (view close, plugin unload) with nothing after them
 * to catch what was left behind.
 */

afterEach(() => closePopover());

function anchor(): HTMLElement {
	const el = document.createElement('button');
	document.body.appendChild(el);
	return el;
}

describe('a long press', () => {
	it('opens under a still finger, and not under one on its way across', () => {
		vi.useFakeTimers();
		try {
			const el = anchor();
			bindLongPress(el, () => 'Expertise');
			hold(el, LONG_PRESS, { pointerType: 'touch' });
			expect(document.querySelector('.sheetsmith-popover')).not.toBeNull();
			closePopover();
			hold(el, LONG_PRESS - 100, { pointerType: 'touch' });
			el.dispatchEvent(
				new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 20 }),
			);
			vi.advanceTimersByTime(1000);
			expect(document.querySelector('.sheetsmith-popover')).toBeNull();
			fingerPass(el, 'lift');
			vi.advanceTimersByTime(1000);
			expect(document.querySelector('.sheetsmith-popover')).toBeNull();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('a long press with a pen', () => {
	it('opens though the pen drifts, as it always has', () => {
		vi.useFakeTimers();
		try {
			const el = anchor();
			bindLongPress(el, () => 'Expertise');
			hold(el, LONG_PRESS - 100, { pointerType: 'pen' });
			el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'pen', clientX: 20 }));
			vi.advanceTimersByTime(100);
			expect(document.querySelector('.sheetsmith-popover')).not.toBeNull();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('popover', () => {
	it('names its anchor while open, and stops when closed', () => {
		const el = anchor();
		showPopover(el, 'Expertise');
		const bubble = document.querySelector('.sheetsmith-popover');
		expect(bubble?.textContent).toBe('Expertise');
		expect(el.getAttribute('aria-describedby')).toBe(bubble?.id);

		closePopover();
		expect(document.querySelector('.sheetsmith-popover')).toBeNull();
		expect(el.hasAttribute('aria-describedby')).toBe(false);
	});

	it('gives the anchor back the description it had before', () => {
		const el = anchor();
		el.setAttribute('aria-describedby', 'its-own-twin');
		showPopover(el, 'Expertise');
		expect(el.getAttribute('aria-describedby')).not.toBe('its-own-twin');
		closePopover();
		expect(el.getAttribute('aria-describedby')).toBe('its-own-twin');
		// And again when a second popover replaces the first on the same anchor,
		// so the restore is not taken from the first bubble's id.
		showPopover(el, 'one');
		showPopover(el, 'two');
		closePopover();
		expect(el.getAttribute('aria-describedby')).toBe('its-own-twin');
	});

	it('releases every listener it registered', () => {
		const onDoc = vi.spyOn(document, 'addEventListener');
		const offDoc = vi.spyOn(document, 'removeEventListener');
		const onWin = vi.spyOn(window, 'addEventListener');
		const offWin = vi.spyOn(window, 'removeEventListener');
		try {
			showPopover(anchor(), 'Expertise');
			closePopover();
			// Whatever it hooks, it unhooks — counted rather than named, so a
			// listener added later is not quietly exempt from the teardown.
			expect(offDoc.mock.calls.length).toBe(onDoc.mock.calls.length);
			expect(offWin.mock.calls.length).toBe(onWin.mock.calls.length);
		} finally {
			onDoc.mockRestore();
			offDoc.mockRestore();
			onWin.mockRestore();
			offWin.mockRestore();
		}
	});

	it('closes on the next press anywhere', () => {
		showPopover(anchor(), 'Expertise');
		document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(document.querySelector('.sheetsmith-popover')).toBeNull();
	});

	it('leaves only one behind however many are opened', () => {
		const first = anchor();
		showPopover(first, 'One');
		showPopover(anchor(), 'Two');
		expect(document.querySelectorAll('.sheetsmith-popover')).toHaveLength(1);
		// The one it replaced gives up its description too.
		expect(first.hasAttribute('aria-describedby')).toBe(false);
	});

	it('stops the Escape it closes on, so an ancestor never sees it', () => {
		const el = anchor();
		const seen = vi.fn();
		document.body.addEventListener('keydown', seen);
		try {
			showPopover(el, 'Now: 7');
			const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			el.dispatchEvent(escape);
			expect(document.querySelector('.sheetsmith-popover')).toBeNull();
			expect(escape.defaultPrevented).toBe(true);
			expect(seen).not.toHaveBeenCalled();
			// With nothing open, Escape is the page's again.
			el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			expect(seen).toHaveBeenCalledTimes(1);
		} finally {
			document.body.removeEventListener('keydown', seen);
		}
	});

	it('is safe to close when nothing is open, and to close twice', () => {
		expect(() => closePopover()).not.toThrow();
		showPopover(anchor(), 'Expertise');
		closePopover();
		expect(() => closePopover()).not.toThrow();
	});
});
