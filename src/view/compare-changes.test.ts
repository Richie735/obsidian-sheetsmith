// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { escapeHeardAfter } from '../test/escape';
import { closeAnchoredPanel, openAnchoredPanelKey } from '../ui/anchored-panel';
import { CHANGES_LIST_KEY, ChangesOptions, countWords, CountState, drawChanges } from './compare-changes';
import type { ComparePlace } from './compare-decorations';

/*
 * **Changes** and its list (`docs/features/snapshot-banner.md` § The footer,
 * § The Changes list): the button's words and its accessible name, read off
 * what it draws, and the dialog of places and layout lines. Where it sits in
 * the footer is `compare-chrome.test.ts`'s.
 */

afterEach(() => {
	closeAnchoredPanel();
	document.body.replaceChildren();
});

const noop = (): void => undefined;

/** Marked places as the decoration pass hands them over, on elements of their own. */
function placesOf(...named: [string, string][]): ComparePlace[] {
	return named.map(([name, detail]) => ({ element: document.createElement('div'), kind: 'changed', name, detail }));
}

/**
 * Changes drawn with `total` places and `strip`, its words written as the
 * chrome writes them, and the mode it reads settable as the chrome sets it.
 */
function drawn(
	total: number,
	strip: string[] = [],
	overrides: { onStepTo?: ChangesOptions['onStepTo']; places?: readonly ComparePlace[] } = {},
) {
	const into = document.body.createDiv();
	const places =
		overrides.places ?? placesOf(...Array.from({ length: total }, (_, at): [string, string] => [`Place ${at + 1}`, 'Changed']));
	let hidden = false;
	const drawnChanges = drawChanges(into, { strip, onStepTo: overrides.onStepTo ?? noop, places: () => places }, () => hidden);
	const write = (state: CountState): void => drawnChanges.write(state, strip.length > 0);
	write({ total, step: null, hidden: false });
	return {
		changes: drawnChanges.button,
		plain: drawnChanges.plain,
		slot: drawnChanges.slot,
		pressable: (): boolean => drawnChanges.pressable(),
		write,
		setHidden: (now: boolean): void => {
			hidden = now;
		},
	};
}

/** What a reader hears a button called: its text, without what it hides from them. */
function nameOf(el: Element): string {
	const copy = el.cloneNode(true) as HTMLElement;
	for (const hidden of Array.from(copy.querySelectorAll('[aria-hidden="true"], [hidden]'))) hidden.remove();
	return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** What a button shows: its count and any suffix drawn, without the hidden lead. */
function shownOf(changes: Element): string {
	const shown = changes.querySelector('.sheetsmith-compare-changes-count')?.textContent ?? '';
	const suffix = changes.querySelector<HTMLElement>('.sheetsmith-compare-changes-suffix');
	return suffix === null || suffix.hidden ? shown : `${shown}${suffix.textContent ?? ''}`;
}

describe('the Changes words', () => {
	it('counts until the reader steps, then says where they are', () => {
		expect(countWords({ total: 10, step: null, hidden: false }, false).shown).toBe('10 changes');
		expect(countWords({ total: 1, step: null, hidden: false }, false).shown).toBe('1 change');
		expect(countWords({ total: 0, step: null, hidden: false }, false).shown).toBe('No changes');
		expect(countWords({ total: 10, step: 2, hidden: false }, false)).toEqual({
			shown: '3 of 10',
			suffix: false,
			led: true,
		});
	});

	it('adds layout changed where the strip has lines, and reads Layout changed with no places', () => {
		expect(countWords({ total: 10, step: null, hidden: false }, true)).toEqual({
			shown: '10 changes',
			suffix: true,
			led: false,
		});
		expect(countWords({ total: 0, step: null, hidden: false }, true)).toEqual({
			shown: 'Layout changed',
			suffix: false,
			led: true,
		});
	});

	it('keeps the count while the marks are hidden', () => {
		expect(countWords({ total: 10, step: null, hidden: true }, false).shown).toBe('10 changes');
	});

	it('draws the words, the suffix and an accessible name led by Changes after a step', () => {
		const { write, changes } = drawn(10, ['a']);
		expect(shownOf(changes)).toBe('10 changes · layout changed');
		expect(nameOf(changes)).toBe('10 changes, layout changed');
		write({ total: 10, step: 2, hidden: false });
		expect(shownOf(changes)).toBe('3 of 10 · layout changed');
		expect(nameOf(changes)).toBe('Changes, 3 of 10, layout changed');
		const plain = drawn(1).changes;
		expect(shownOf(plain)).toBe('1 change');
		expect(nameOf(plain)).toBe('1 change');
	});

	it('names a layout-only Changes by what it draws, led once by Changes', () => {
		// The name is the button's text, so it cannot disagree with what is
		// drawn: once a second derivation said *layout changed* where the
		// button drew *Layout changed*.
		const { changes } = drawn(0, ['a']);
		expect(shownOf(changes)).toBe('Layout changed');
		expect(nameOf(changes)).toBe('Changes, Layout changed');
		expect(nameOf(drawn(0).changes)).toBe('No changes');
	});

	it('holds its width with hidden copies of both forms at 999, suffix and all, so a step moves nothing', () => {
		const { changes, write } = drawn(10, ['a']);
		const slot = changes.parentElement;
		expect(slot?.classList.contains('sheetsmith-compare-changes-slot')).toBe(true);
		// The button first, so a query for Changes finds it, then the copies.
		expect(slot?.firstElementChild).toBe(changes);
		const reserves = Array.from(slot?.querySelectorAll('.sheetsmith-compare-changes-reserve') ?? []);
		expect(reserves.map((reserve) => shownOf(reserve))).toEqual(['999 changes · layout changed', '999 of 999 · layout changed']);
		for (const reserve of reserves) {
			// Never read, reached or pressed: hidden from the tree, out of the
			// tab order, and inert.
			expect(reserve.getAttribute('aria-hidden')).toBe('true');
			expect(reserve.getAttribute('tabindex')).toBe('-1');
			expect(reserve.hasAttribute('inert')).toBe(true);
		}
		// The button holds the shown words alone: no sizer inside it to leave a
		// gap between *1 of 10* and its suffix; the room the reserve leaves is
		// the stylesheet's, after the words.
		write({ total: 10, step: 0, hidden: false });
		expect(changes.querySelector('.sheetsmith-compare-changes-count')?.textContent).toBe('1 of 10');
		expect(changes.querySelectorAll('.sheetsmith-compare-changes-count')).toHaveLength(1);
		expect(changes.querySelector('.sheetsmith-compare-changes-count')?.children).toHaveLength(0);
		expect(shownOf(changes)).toBe('1 of 10 · layout changed');
		// A step leaves the copies as they were.
		expect(reserves.map((reserve) => shownOf(reserve))).toEqual(['999 changes · layout changed', '999 of 999 · layout changed']);
	});

	it('reserves the same width whatever this compare says, so a pick moves nothing either', () => {
		// Owner amendment, 2026-12-13: the copies do not read the count.
		const forms = (total: number, strip: string[]): string[] => {
			const { changes } = drawn(total, strip);
			return Array.from(changes.parentElement?.querySelectorAll('.sheetsmith-compare-changes-reserve') ?? []).map((reserve) => shownOf(reserve));
		};
		const held = ['999 changes · layout changed', '999 of 999 · layout changed'];
		expect(forms(0, [])).toEqual(held);
		expect(forms(0, ['a'])).toEqual(held);
		expect(forms(1, [])).toEqual(held);
		expect(forms(10, ['a'])).toEqual(held);
		expect(forms(999, [])).toEqual(held);
		// Past three digits the copies read the total: the one case the slot widens.
		expect(forms(1000, [])).toEqual(['1000 changes · layout changed', '1000 of 1000 · layout changed']);
	});

	it('is plain text with nothing to list: no button, chevron, popup or tab stop, in the same cell', () => {
		const { changes, plain, slot, pressable } = drawn(0);
		// The button gives way; the words stand in its cell, read where it was.
		expect(changes.hidden).toBe(true);
		expect(pressable()).toBe(false);
		expect(plain.hidden).toBe(false);
		expect(plain.tagName).toBe('SPAN');
		expect(plain.textContent).toBe('No changes');
		expect(plain.parentElement).toBe(slot);
		expect(plain.hasAttribute('tabindex')).toBe(false);
		expect(plain.hasAttribute('aria-haspopup')).toBe(false);
		expect(plain.classList.contains('sheetsmith-compare-changes')).toBe(false);
		// The copies that size the slot read the reserved forms, so the width is the same.
		expect(Array.from(slot.querySelectorAll('.sheetsmith-compare-changes-reserve .sheetsmith-compare-changes-count')).map((one) => one.textContent)).toEqual([
			'999 changes',
			'999 of 999',
		]);
		changes.click();
		expect(openAnchoredPanelKey()).toBeNull();
	});

	it('stays a button where the layout changed with no marked place, which the list still names', () => {
		const { changes, plain, pressable } = drawn(0, ['a']);
		expect(shownOf(changes)).toBe('Layout changed');
		expect(changes.hidden).toBe(false);
		expect(pressable()).toBe(true);
		expect(plain.hidden).toBe(true);
		expect(changes.getAttribute('aria-haspopup')).toBe('dialog');
		expect(changes.hasAttribute('aria-disabled')).toBe(false);
	});

	it('goes back to a button when a write finds something to list', () => {
		const { changes, plain, write, pressable } = drawn(0);
		write({ total: 3, step: null, hidden: false });
		expect(changes.hidden).toBe(false);
		expect(plain.hidden).toBe(true);
		expect(pressable()).toBe(true);
		expect(shownOf(changes)).toBe('3 changes');
	});
});

describe('the Changes list', () => {
	const rowsOf = (): string[][] =>
		Array.from(document.querySelectorAll('.sheetsmith-compare-list-row')).map((row) => [
			row.querySelector('.sheetsmith-compare-list-name')?.textContent ?? '',
			row.querySelector('.sheetsmith-compare-list-detail')?.textContent ?? '',
		]);

	it('opens as a dialog under the button, its rows the places in reading order, then every layout line', () => {
		const places = placesOf(['Level', 'Changed · now 7'], ['Abilities · Dexterity', 'Changed · now 16'], ['Class features · Tough', 'Now removed']);
		const { changes } = drawn(3, ['a', 'b', 'c', 'd', 'e'], { places });
		expect(changes.getAttribute('aria-haspopup')).toBe('dialog');
		expect(changes.getAttribute('aria-expanded')).toBe('false');
		changes.click();
		expect(openAnchoredPanelKey()).toBe(CHANGES_LIST_KEY);
		const dialog = document.querySelector('.sheetsmith-panel');
		expect(dialog?.getAttribute('aria-label')).toBe('Changes');
		expect(changes.getAttribute('aria-expanded')).toBe('true');
		expect(changes.getAttribute('aria-controls')).toBe(dialog?.id);
		expect(rowsOf()).toEqual([
			['Level', 'Changed · now 7'],
			['Abilities · Dexterity', 'Changed · now 16'],
			['Class features · Tough', 'Now removed'],
		]);
		expect(nameOf(document.querySelector('.sheetsmith-compare-list-row') as Element)).toBe('Level, Changed · now 7');
		expect(document.activeElement).toBe(document.querySelector('.sheetsmith-compare-list-row'));
		expect(document.querySelector('.sheetsmith-compare-list-heading')?.textContent).toBe('Layout changed since this snapshot');
		expect(Array.from(document.querySelectorAll('.sheetsmith-compare-list-layout li')).map((li) => li.textContent)).toEqual([
			'a',
			'b',
			'c',
			'd',
			'e',
		]);
		// A second press closes it, and the button says so.
		changes.click();
		expect(openAnchoredPanelKey()).toBeNull();
		expect(changes.getAttribute('aria-expanded')).toBe('false');
		expect(changes.hasAttribute('aria-controls')).toBe(false);
	});

	it('draws no layout section without layout lines', () => {
		const { changes } = drawn(2);
		changes.click();
		expect(rowsOf()).toHaveLength(2);
		expect(document.querySelector('.sheetsmith-compare-list-heading')).toBeNull();
		expect(document.querySelector('.sheetsmith-compare-list-layout')).toBeNull();
	});

	it('steps to a row on a press, closing without sending focus back', () => {
		const stepped: number[] = [];
		const { changes } = drawn(3, [], { onStepTo: (index) => stepped.push(index) });
		changes.click();
		(document.querySelectorAll<HTMLElement>('.sheetsmith-compare-list-row')[1] as HTMLElement).click();
		expect(stepped).toEqual([1]);
		expect(openAnchoredPanelKey()).toBeNull();
		expect(document.activeElement).not.toBe(changes);
	});

	it('disables its rows while Clean is chosen, and leads with the way back', () => {
		const stepped: number[] = [];
		const { setHidden, changes } = drawn(2, [], { onStepTo: (index) => stepped.push(index) });
		setHidden(true);
		changes.click();
		expect(document.querySelector('.sheetsmith-compare-list-lead')?.textContent).toBe('Choose Marked to step to these.');
		const rows = Array.from(document.querySelectorAll<HTMLElement>('.sheetsmith-compare-list-row'));
		expect(rows.every((row) => row.getAttribute('aria-disabled') === 'true')).toBe(true);
		rows[0]?.click();
		expect(stepped).toEqual([]);
	});

	it('spends the Escape that closes it, so nothing after it hears the key, and focus goes back to Changes', () => {
		let changes: HTMLElement | null = null;
		const outcome = escapeHeardAfter(() => {
			changes = drawn(2).changes;
			changes.click();
		});
		expect(outcome).toEqual({ opened: true, closed: true, heard: false });
		expect(document.activeElement).toBe(changes);
	});

	it('takes focus itself where it holds layout lines alone', () => {
		const { changes } = drawn(0, ['a']);
		changes.click();
		expect(rowsOf()).toEqual([]);
		expect(document.activeElement).toBe(document.querySelector('.sheetsmith-compare-list'));
	});
});
