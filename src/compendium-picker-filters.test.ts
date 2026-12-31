// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Modal } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilterOf, filterWords } from './compendium-filters';
import { PickerFilters } from './compendium-picker-filters';
import { App } from './test/obsidian-stub';

/* The filters alone. With a list under them they are `compendium-picker.test.ts`'s. */

const RANKS: FilterOf = { label: 'Rank', options: ['Low', 'Middle', 'High'] };
const BOOKS: FilterOf = { label: 'Book', options: ['Core', 'More'] };
let modal: Modal;
let closed: { mock: unknown };
let changed: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => document.body.replaceChildren());
afterEach(() => vi.restoreAllMocks());

function filters(...given: FilterOf[]): PickerFilters {
	modal = new Modal(new App() as never);
	closed = vi.spyOn(modal, 'close');
	const into = document.body.appendChild(document.createElement('div'));
	changed = vi.fn<() => void>();
	return new PickerFilters({ modal, head: into, into, id: 'p', noun: 'Spell', changed, clear: () => undefined }, given);
}
const buttons = (made: PickerFilters): HTMLButtonElement[] => Array.from(made.el.querySelectorAll('.sheetsmith-compendium-picker-filter-button'));

describe('filterWords', () => {
	it.each([
		[[], 'Rank'],
		[['Low'], 'Rank: Low'],
		[['Low', 'High'], 'Rank: Low, High'],
		[['Low', 'Middle', 'High'], 'Rank: Low, Middle and 1 more'],
		[Array.from({ length: 1203 }, (_, at) => `v${at}`), 'Rank: v0, v1 and 1,201 more'],
	])('says %j', (ticked, said) => {
		expect(filterWords('Rank', ticked)).toBe(said);
	});
});

describe('PickerFilters', () => {
	it('keeps an entry with any value ticked, in every filter that is set', () => {
		const made = filters({ ...RANKS, start: ['Low', 'High'] }, BOOKS);
		expect(made.set).toBe(true);
		expect([[['Low'], ['Core']], [['Middle', 'High'], []], [['Middle'], ['Core']], [[], ['Core']]].map((facets) => made.keeps(facets))).toEqual([true, true, false, false]);
		made.empty();
		expect([made.set, made.keeps([[], []])]).toEqual([false, true]);
		// Whoever empties them says so, and asks for the list once.
		expect(changed).not.toHaveBeenCalled();
	});

	it('draws a filter\'s checkboxes the first time it is opened, as they are ticked', () => {
		const made = filters({ ...RANKS, start: ['Middle'] });
		expect(made.el.querySelectorAll('input')).toHaveLength(0);
		buttons(made)[0]?.click();
		const boxes = Array.from(made.el.querySelectorAll('input'));
		expect(boxes.map((box) => box.checked)).toEqual([false, true, false]);
		boxes[0]?.click();
		expect(changed).toHaveBeenCalledTimes(1);
		// In the values' order, and not the order they were ticked in.
		expect(buttons(made)[0]?.textContent).toBe('Rank: Low, Middle');
		expect(made.el.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Rank');
	});

	it('says what is left of what there is, with the noun where the number alone says less', () => {
		const made = filters(RANKS);
		const seen = (): (string | null | undefined)[] => ['total', 'back'].map((part) => made.el.querySelector(`.sheetsmith-compendium-picker-${part}`)?.textContent);
		expect([made.say(320, 320, false), ...seen()]).toEqual(['320 spells', '320 spells', 'Show 320 spells']);
		expect([made.say(1, 1320, true), ...seen()]).toEqual(['1 of 1,320 spells', '1 of 1,320', 'Show 1 spell']);
	});

	it('closes the picker at the first Escape where the window was widened with the filters in place of the list', () => {
		const made = filters(RANKS);
		const toggle = document.querySelector<HTMLElement>('.sheetsmith-compendium-picker-filter-toggle');
		toggle?.click();
		// What the stylesheet does to it in a wide window.
		toggle?.setCssStyles({ display: 'none' });
		(modal.app as unknown as App).keymap.scopes.at(-1)?.press([], 'Escape');
		expect(closed).toHaveBeenCalledTimes(1);
		expect((modal.app as unknown as App).keymap.scopes).toEqual([]);
		expect(made.set).toBe(false);
	});

	it('has an arrow in each button, which the editor\'s have not', () => {
		const made = filters(RANKS, BOOKS);
		expect(buttons(made).map((button) => button.querySelectorAll('.sheetsmith-compendium-picker-filter-arrow').length)).toEqual([1, 1]);
	});

	it('listens for no hover and no drag, with a list open and at a press outside', () => {
		const outside = document.body.appendChild(document.createElement('div'));
		// What every element and the document have it from here, and the window its own.
		const added = [Object.getPrototypeOf(Node.prototype) as EventTarget, window].map((target) => vi.spyOn(target, 'addEventListener'));
		const made = filters(RANKS, BOOKS);
		buttons(made)[0]?.click();
		made.el.querySelector('input')?.click();
		outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(made.el.querySelector('[aria-expanded="true"]')).toBeNull();
		// It follows a tab to another window by the animation the app runs there.
		expect([...new Set(added.flatMap(({ mock }) => mock.calls.map(([type]) => type)))].sort()).toEqual(['animationstart', 'change', 'click', 'focusout', 'keydown', 'pointerdown']);
	});

	it.each(['row', 'preview'])('is over a %s that adds no listener of its own', (part) => {
		expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), `compendium-picker-${part}.ts`), 'utf8')).not.toContain('addEventListener');
	});
});
