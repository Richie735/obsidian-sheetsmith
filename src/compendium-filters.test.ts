// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Window as HappyWindow } from 'happy-dom';
import { CompendiumFilters, CompendiumFiltersHost, FilterOf } from './compendium-filters';
import { Listeners, watchListeners } from './test/listeners';
import { movedTo } from './test/obsidian-stub';

/* What each place asks of the shared filters. The rest is seen through the picker,
   in `compendium-picker-filters.test.ts` and `compendium-picker.test.ts`. */

const SHIPS: FilterOf = { label: 'Ship', options: ['heron', 'heron-2'], said: (id) => (id === 'heron' ? 'Heron' : 'Heron (heron-2)') };
const DECKS: FilterOf = { label: 'Deck', options: ['Lower', 'Upper'] };
let around: HTMLElement;
let outside: HTMLButtonElement;
let toggled: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
	document.body.replaceChildren();
	around = document.body.appendChild(document.createElement('div'));
	outside = document.body.appendChild(document.createElement('button'));
	toggled = vi.fn<() => void>();
});

/** Each of these is closed after its test, or a press in the next one would be heard by it too. */
const all: CompendiumFilters[] = [];
afterEach(() => {
	for (const made of all.splice(0)) made.close();
});

function filters(given: Partial<CompendiumFiltersHost> = {}): CompendiumFilters {
	const host = { into: around, around, within: document.body, across: document.body, id: 't', prefix: 'mine-', arrow: false, closesOutside: () => true, changed: () => undefined, toggled };
	const made = new CompendiumFilters({ ...host, ...given }, [SHIPS, DECKS]);
	all.push(made);
	return made;
}
const buttons = (): HTMLButtonElement[] => Array.from(around.querySelectorAll('.mine-filter-button'));
const press = (on: HTMLElement): boolean => on.dispatchEvent(new Event('pointerdown', { bubbles: true }));

describe('CompendiumFilters', () => {
	it('shows a value by its own words, and keeps entries by the value', () => {
		const made = filters();
		buttons()[0]?.click();
		const options = Array.from(around.querySelectorAll('.mine-option'));
		expect(options.map((option) => option.textContent)).toEqual(['Heron', 'Heron (heron-2)']);
		options[1]?.querySelector('input')?.click();
		expect(buttons()[0]?.textContent).toBe('Ship: Heron (heron-2)');
		expect([[['heron-2'], []], [['heron'], []]].map((facets) => made.keeps(facets))).toEqual([true, false]);
	});

	it('counts filters and not ticks', () => {
		const made = filters();
		buttons()[0]?.click();
		for (const box of Array.from(around.querySelectorAll('input'))) box.click();
		expect(made.count).toBe(1);
		made.empty();
		expect(made.count).toBe(0);
	});

	it.each([[true], [false]])('leaves it to its place whether a press or a focus outside closes the list: %j', (closes) => {
		const made = filters({ closesOutside: () => closes });
		buttons()[0]?.click();
		press(outside);
		expect(made.opened).toBe(!closes);
		made.close();
		buttons()[0]?.click();
		// By a key, so the press before it is over.
		document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
		outside.focus();
		expect(made.opened).toBe(!closes);
	});

	it.each([
		['nothing for a place that has no row to tell apart, as the picker', undefined, ['box']],
		['the name of one that opens in place', () => false, ['button', 'box']],
		['nothing for one whose list is over the table', () => true, ['box']],
	])('brings into sight, before the focus goes to a value, %s', (_what, inRow, expected) => {
		const seen: string[] = [];
		const into = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement, how) {
			seen.push(this === buttons()[0] ? 'button' : 'other');
			expect(how).toEqual({ block: 'nearest' });
		});
		filters(inRow === undefined ? {} : { inRow });
		around.addEventListener('focusin', () => seen.push('box'));
		buttons()[0]?.click();
		into.mockRestore();
		expect(seen).toEqual(expected);
	});

	describe('where no tick may resize a button', () => {
		const MANY: FilterOf = { label: 'Level', options: Array.from({ length: 30 }, (_, at) => `${at}`), said: (value) => `L${value}` };
		let inRow: boolean;
		const made = (given: readonly FilterOf[]): CompendiumFilters => {
			const host = { into: around, around, within: document.body, across: document.body, id: 't', prefix: 'mine-', arrow: false, inRow: () => inRow, closesOutside: () => true, changed: () => undefined, toggled };
			const its = new CompendiumFilters(host, given);
			all.push(its);
			return its;
		};
		const says = (at = 0): unknown[] => [buttons()[at]?.textContent, buttons()[at]?.getAttribute('aria-label')];
		const boxes = (): HTMLInputElement[] => Array.from(around.querySelectorAll('.mine-options:not([hidden]) input'));
		const closed = (): string | null | undefined => buttons()[0]?.getAttribute('aria-expanded');

		beforeEach(() => {
			inRow = true;
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		it('says how many values are ticked, and every one of them in its name, in their order and own words', () => {
			made([MANY]);
			expect(says()).toEqual(['Level', null]);
			buttons()[0]?.click();
			boxes()[7]?.click();
			expect(says()).toEqual(['Level (1)', 'Level: L7']);
			boxes()[2]?.click();
			expect(says()).toEqual(['Level (2)', 'Level: L2, L7']);
			for (const box of boxes()) if (!box.checked) box.click();
			expect(says()).toEqual(['Level (30)', `Level: ${MANY.options.map((value) => `L${value}`).join(', ')}`]);
			for (const box of boxes()) box.click();
			expect(says()).toEqual(['Level', null]);
		});

		it('says from the start the most it can say, and is given no size, open or not', () => {
			const its = made([MANY, { label: 'Deck', options: [] }]);
			const sizes = (): unknown => buttons().map((button) => [button.dataset.longest, button.getAttribute('style')]);
			const was = [['Level (30)', null], ['Deck', null]];
			expect(sizes()).toEqual(was);
			buttons()[0]?.click();
			boxes()[0]?.click();
			expect(sizes()).toEqual(was);
			its.close();
			expect(sizes()).toEqual(was);
		});

		it('says its values once it has a line of its own, and counts them once more after', () => {
			const its = made([{ ...MANY, start: ['1', '2', '3'] }]);
			for (const [now, words] of [[false, ['Level: L1, L2 and 1 more', null]], [true, ['Level (3)', 'Level: L1, L2, L3']]] as const) {
				inRow = now;
				its.paint();
				expect(says()).toEqual(words);
			}
		});

		it('holds what is around it until a press outside has been answered, and not a moment less', () => {
			made([MANY]);
			buttons()[0]?.click();
			toggled.mockClear();
			press(outside);
			expect([closed(), toggled.mock.calls.length]).toEqual(['false', 0]);
			// A finger's click comes a moment after it is lifted.
			outside.dispatchEvent(new Event('pointerup', { bubbles: true }));
			vi.advanceTimersByTime(100);
			outside.click();
			expect(toggled).not.toHaveBeenCalled();
			vi.runAllTimers();
			expect(toggled).toHaveBeenCalledTimes(1);
		});

		it('lets go where a press ends in no click, and not while the pointer is down', () => {
			made([MANY]);
			buttons()[0]?.click();
			toggled.mockClear();
			press(outside);
			outside.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1 }));
			vi.runAllTimers();
			expect(toggled).not.toHaveBeenCalled();
			outside.dispatchEvent(new Event('pointerup', { bubbles: true }));
			vi.runAllTimers();
			expect(toggled).toHaveBeenCalledTimes(1);
		});

		it.each(['change', 'focusout'])('waits under a menu that was pressed until its %s', (last) => {
			const menu = document.body.appendChild(document.createElement('select'));
			made([MANY]);
			buttons()[0]?.click();
			toggled.mockClear();
			for (const type of ['pointerdown', 'pointerup', 'click', 'pointermove', 'keydown']) menu.dispatchEvent(new Event(type, { bubbles: true }));
			vi.runAllTimers();
			expect(toggled).not.toHaveBeenCalled();
			menu.dispatchEvent(new Event(last, { bubbles: true }));
			vi.runAllTimers();
			expect(toggled).toHaveBeenCalledTimes(1);
		});

		it('is as it was where its place asks for none of it, as the picker does', () => {
			filters();
			expect(buttons().map((button) => button.outerHTML)).toEqual(['Ship', 'Deck'].map((label, at) => `<button class="mine-filter-button" aria-expanded="false" aria-controls="t-filter-${at}"><span class="mine-filter-words">${label}</span></button>`));
			buttons()[1]?.click();
			boxes()[0]?.click();
			boxes()[1]?.click();
			expect(says(1)).toEqual(['Deck: Lower, Upper', null]);
			toggled.mockClear();
			press(outside);
			expect(toggled).toHaveBeenCalledTimes(1);
			expect(buttons()[1]?.outerHTML).toBe('<button class="mine-filter-button" aria-expanded="false" aria-controls="t-filter-1"><span class="mine-filter-words">Deck: Lower, Upper</span></button>');
		});

		describe.each([
			['in a row, with a place of its own', true, true],
			['in no row', false, false],
			['in no row, with a place of its own', false, true],
		])('one with a line of its own, %s', (_what, row, apart) => {
			const drawn = (start: readonly string[] = []): CompendiumFilters => {
				inRow = row;
				return made([{ ...MANY, start, ...(apart ? { into: around.appendChild(document.createElement('div')) } : {}) }]);
			};

			it('counts its values while its list is open and is called by all of them, and says them once that closes', () => {
				const its = drawn();
				expect([says(), buttons()[0]?.dataset.longest]).toEqual([['Level', null], 'Level (30)']);
				buttons()[0]?.click();
				expect(says()).toEqual(['Level', null]);
				const open: unknown[] = [];
				const shut: unknown[] = [];
				for (const at of [0, 1, 2, 3]) {
					boxes()[at]?.click();
					open.push(says());
					buttons()[0]?.click();
					shut.push(says());
					buttons()[0]?.click();
					expect(says()).toEqual(open.at(-1));
				}
				expect(open).toEqual([['Level (1)', 'Level: L0'], ['Level (2)', 'Level: L0, L1'], ['Level (3)', 'Level: L0, L1, L2'], ['Level (4)', 'Level: L0, L1, L2, L3']]);
				expect(shut).toEqual([['Level: L0', null], ['Level: L0, L1', null], ['Level: L0, L1 and 1 more', null], ['Level: L0, L1 and 2 more', null]]);
				its.close();
				expect(says()).toEqual(shut.at(-1));
				expect(buttons()[0]?.hasAttribute('style')).toBe(false);
			});

			it('says its values as another opens, before anything there is measured or has the focus', () => {
				inRow = row;
				const into = apart ? around.appendChild(document.createElement('div')) : undefined;
				made([{ ...MANY, start: ['1'], into }, { ...DECKS, start: ['Lower', 'Upper'], into }]);
				buttons()[0]?.click();
				expect([says(0), says(1)]).toEqual([['Level (1)', 'Level: L1'], ['Deck: Lower, Upper', null]]);
				let focused: unknown = null;
				around.addEventListener('focusin', () => (focused ??= [says(0), says(1)]));
				buttons()[1]?.click();
				expect(focused).toEqual([['Level: L1', null], ['Deck (2)', 'Deck: Lower, Upper']]);
			});
		});
	});

	describe('what is heard in the document and the window', () => {
		let heard: Listeners;
		const ENDS = ['change', 'click', 'focusout', 'keydown', 'pointercancel', 'pointermove', 'pointerup'].map((type) => `window ${type}`);

		beforeEach(() => {
			vi.useFakeTimers();
			heard = watchListeners();
		});
		afterEach(() => {
			vi.useRealTimers();
			vi.restoreAllMocks();
		});

		it('is a press while a list is open, then what ends that press, and then nothing', () => {
			filters({ inRow: () => true });
			expect(heard.now()).toEqual([]);
			buttons()[0]?.click();
			expect(heard.now()).toEqual(['document pointerdown']);
			press(outside);
			expect(heard.now()).toEqual(ENDS);
			outside.click();
			vi.runAllTimers();
			expect(heard.now()).toEqual([]);
		});

		it.each([['an open list', false], ['a press that is not over', true]])('is let go by close with %s, which then does nothing more', (_, pressed) => {
			const made = filters({ inRow: () => true });
			buttons()[0]?.click();
			if (pressed) press(outside);
			toggled.mockClear();
			made.close();
			expect([heard.now(), toggled.mock.calls.length, vi.getTimerCount()]).toEqual([[], 1, 0]);
			outside.click();
			vi.runAllTimers();
			expect(toggled).toHaveBeenCalledTimes(1);
		});

		it('goes along to the window that the tab is moved to, where a press closes the list', () => {
			const other = new HappyWindow() as unknown as Window;
			const there = watchListeners({ document: other.document });
			const made = filters();
			buttons()[0]?.click();
			movedTo(other, around);
			expect([heard.now(), there.now()]).toEqual([[], ['document pointerdown']]);
			press(outside);
			expect(made.opened).toBe(true);
			other.document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
			expect([made.opened, there.now()]).toEqual([false, []]);
			// With its list closed it follows the tab no further.
			const third = new HappyWindow() as unknown as Window;
			const last = watchListeners({ document: third.document });
			movedTo(third, around);
			expect([there.now(), last.now()]).toEqual([[], []]);
		});
	});

	it('has one list open at a time, whatever a press outside does', () => {
		filters({ closesOutside: () => false });
		for (const button of buttons()) {
			press(button);
			button.click();
		}
		expect(buttons().map((button) => button.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
	});

	describe('with a filter given a place of its own', () => {
		let apart: HTMLElement;
		let opens: ReturnType<typeof vi.fn<(inPlace: boolean) => void>>;
		/** Ship with the rest, and Deck in there. */
		function both(): CompendiumFilters {
			apart = around.appendChild(document.createElement('div'));
			opens = vi.fn<(inPlace: boolean) => void>();
			const host = { into: around, around, within: document.body, across: document.body, id: 't', prefix: 'mine-', arrow: false, inRow: () => true, closesOutside: () => true, changed: () => undefined, opens, toggled };
			const made = new CompendiumFilters(host, [SHIPS, { ...DECKS, into: apart }]);
			all.push(made);
			return made;
		}
		const button = (label: string): HTMLButtonElement => buttons().find((one) => one.textContent?.startsWith(label))!;
		const open = (): (string | null)[] => Array.from(around.querySelectorAll('.mine-options:not([hidden])'), (one) => one.getAttribute('aria-label'));

		it('draws it there, and has one list open over both, saying before it opens which', () => {
			both();
			expect([apart.contains(button('Deck')), apart.contains(button('Ship'))]).toEqual([true, false]);
			button('Ship').click();
			button('Deck').click();
			expect(open()).toEqual(['Deck']);
			button('Ship').click();
			expect([open(), opens.mock.calls]).toEqual([['Ship'], [[false], [true], [false]]]);
		});

		it('keeps what is ticked, and what an entry is asked for, in the one order they were given in', () => {
			const made = both();
			button('Deck').click();
			apart.querySelector('input')?.click();
			expect([made.ticked, made.count, made.openedInPlace]).toEqual([[[], ['Lower']], 1, true]);
			expect([[['heron'], ['Lower']], [['heron'], ['Upper']]].map((facets) => made.keeps(facets))).toEqual([true, false]);
		});

		it('leaves its list open at a press and a focus outside, and lays it nowhere', () => {
			const made = both();
			button('Deck').click();
			const list = apart.querySelector<HTMLElement>('.mine-options')!;
			expect(list.style.getPropertyValue('--sheetsmith-picker-options-top')).toBe('');
			press(outside);
			document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
			outside.focus();
			expect(open()).toEqual(['Deck']);
			made.close();
			expect(open()).toEqual([]);
		});
	});

	it('goes back to its button when asked to, and says that it closed', () => {
		const made = filters();
		buttons()[1]?.click();
		expect(document.activeElement).toBe(around.querySelector('input'));
		toggled.mockClear();
		made.close(true);
		expect(document.activeElement).toBe(buttons()[1]);
		expect(toggled).toHaveBeenCalledTimes(1);
	});
});
