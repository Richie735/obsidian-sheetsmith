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

	it('scrolls as far as a tick moves a list that is open in place', () => {
		const scrolls = document.createElement('div');
		scrolls.scrollTop = 100;
		let top = 60;
		filters({ scrolls, changed: () => (top += 20) });
		buttons()[0]?.click();
		const list = around.querySelector<HTMLElement>('.mine-options')!;
		list.getBoundingClientRect = () => new DOMRect(40, top, 160, 80);
		list.querySelector('input')?.click();
		expect(scrolls.scrollTop).toBe(120);
	});

	describe('where a list holds its button', () => {
		/** A button as wide as its words at 10px a letter, or as it is held, and a line high for each time that they fill it. */
		function measured(given: Partial<CompendiumFiltersHost> = {}): CompendiumFilters {
			const made = filters({ holds: () => true, ...given });
			for (const button of buttons()) {
				button.getBoundingClientRect = () => {
					const [asks, held] = [(button.textContent?.length ?? 0) * 10, Number.parseFloat(button.style.getPropertyValue('--sheetsmith-filter-held-width'))];
					return Number.isNaN(held) ? new DOMRect(0, 0, asks, 30) : new DOMRect(0, 0, held, 30 * Math.ceil(asks / held));
				};
			}
			return made;
		}
		const held = (): string[] => buttons().map((button) => ['width', 'height'].map((side) => button.style.getPropertyValue(`--sheetsmith-filter-held-${side}`)).join(' '));
		const says = (): unknown[] => [buttons()[1]?.textContent, buttons()[1]?.getAttribute('aria-label')];
		const boxes = (): HTMLInputElement[] => Array.from(buttons()[1]?.parentElement?.querySelectorAll('input') ?? []);

		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		it('keeps its size at a tick, and shows its values once the list is closed', () => {
			const made = measured();
			buttons()[1]?.click();
			expect(held()).toEqual([' ', '40px 30px']);
			boxes()[0]?.click();
			// Its name alone, since the rest would take a second line. It is heard whole.
			expect([says(), held()]).toEqual([['Deck', 'Deck: Lower'], [' ', '40px 30px']]);
			made.close();
			expect([says(), held()]).toEqual([['Deck: Lower', null], [' ', ' ']]);
		});

		it('holds none where its place asks for none, as the picker does, and a press outside is the end of it', () => {
			measured({ holds: undefined });
			buttons()[1]?.click();
			boxes()[0]?.click();
			expect([says(), held()]).toEqual([['Deck: Lower', null], [' ', ' ']]);
			toggled.mockClear();
			press(outside);
			expect(toggled).toHaveBeenCalledTimes(1);
		});

		it('shows its values as they are ticked where they fit in the size it has', () => {
			const made = measured();
			buttons()[1]?.click();
			boxes()[0]?.click();
			boxes()[1]?.click();
			made.close();
			buttons()[1]?.click();
			expect([says(), held()]).toEqual([['Deck: Lower, Upper', null], [' ', '180px 30px']]);
			boxes()[0]?.click();
			expect([says(), held()]).toEqual([['Deck: Upper', null], [' ', '180px 30px']]);
		});

		it('is held until a press outside has been answered, and not a moment less', () => {
			measured();
			const heldAt: string[] = [];
			outside.addEventListener('click', () => heldAt.push(held()[1] ?? ''));
			buttons()[1]?.click();
			boxes()[0]?.click();
			toggled.mockClear();
			press(outside);
			expect([buttons()[1]?.getAttribute('aria-expanded'), held()[1], toggled.mock.calls.length]).toEqual(['false', '40px 30px', 0]);
			// A finger's click comes a moment after it is lifted.
			outside.dispatchEvent(new Event('pointerup', { bubbles: true }));
			vi.advanceTimersByTime(100);
			outside.click();
			expect(heldAt).toEqual(['40px 30px']);
			vi.runAllTimers();
			expect([says(), held()[1], toggled.mock.calls.length]).toEqual([['Deck: Lower', null], ' ', 1]);
		});

		it('is let go where a press ends in no click, and stays held while the pointer is down', () => {
			measured();
			buttons()[1]?.click();
			press(outside);
			outside.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1 }));
			vi.runAllTimers();
			expect(held()[1]).toBe('40px 30px');
			outside.dispatchEvent(new Event('pointerup', { bubbles: true }));
			vi.runAllTimers();
			expect(held()[1]).toBe(' ');
		});

		it.each(['change', 'focusout'])('is held under a menu that was pressed until its %s', (last) => {
			const menu = document.body.appendChild(document.createElement('select'));
			measured();
			buttons()[1]?.click();
			for (const type of ['pointerdown', 'pointerup', 'click', 'pointermove', 'keydown']) menu.dispatchEvent(new Event(type, { bubbles: true }));
			vi.runAllTimers();
			expect(held()[1]).toBe('40px 30px');
			menu.dispatchEvent(new Event(last, { bubbles: true }));
			vi.runAllTimers();
			expect(held()[1]).toBe(' ');
		});

		it('is let go at once by another filter, whose own list then opens', () => {
			measured();
			buttons()[1]?.click();
			boxes()[0]?.click();
			press(buttons()[0]!);
			expect(buttons()[1]?.getAttribute('aria-expanded')).toBe('true');
			buttons()[0]?.click();
			expect([buttons().map((button) => button.getAttribute('aria-expanded')), held(), says()]).toEqual([['true', 'false'], ['40px 30px', ' '], ['Deck: Lower', null]]);
		});

		it('takes the size its words ask for where what is around it has another one', () => {
			const made = measured();
			buttons()[1]?.click();
			boxes()[0]?.click();
			made.lay(false);
			expect(says()).toEqual(['Deck', 'Deck: Lower']);
			made.lay(true);
			expect([says(), held()[1]]).toEqual([['Deck: Lower', null], '110px 30px']);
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
			filters({ holds: () => true });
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
			const made = filters({ holds: () => true });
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
