// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { getComponent } from '../components';
import { COMPARE_NAME_ATTRIBUTE, COMPARE_PART_ATTRIBUTE, COMPARE_ROW_ATTRIBUTE, stampFrame } from '../components/compare-part';
import { VIEW_ONLY_ATTRIBUTE } from '../interaction/view-only';
import { TINT_ATTRIBUTE } from '../types';
import { closePopover } from '../ui/popover';
import { applyCompareMarks, COMPARE_MARK_ROW, COMPARE_REMOVED, COMPARE_STRUCK, nowText, openAround, tagOf } from './compare-decorations';
import { COMPARE_BOX, COMPARE_MARK, COMPONENT_ATTRIBUTE, IN_PLAY_BOX, IN_PLAY_MARK, TAG_ANCHOR } from './placement-decorations';

/*
 * The marks a compare paints on a drawn sheet (`docs/features/snapshot-compare.md`
 * § The marks), over hand-built cells: the pass reads only the stamps a
 * component writes, so a cell carrying them is all it needs.
 */

afterEach(() => {
	closePopover();
	document.body.replaceChildren();
	document.adoptedStyleSheets = [];
});

/** What a frame's own stylesheet would say about clipping and layout, by class. */
function adoptFrameStyles(): void {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync('.sheetsmith-test-flex { display: flex } .sheetsmith-test-clip { overflow: hidden } .sheetsmith-test-scroll { overflow-x: auto }');
	document.adoptedStyleSheets = [sheet];
}

/** A grid with one placement per id, each holding its own box. */
function grid(...ids: string[]): HTMLElement {
	const root = document.body.createDiv('sheetsmith-grid');
	for (const id of ids) {
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, id);
		cell.createDiv('sheetsmith-placed');
	}
	return root;
}

const cellOf = (root: HTMLElement, id: string): HTMLElement =>
	root.querySelector<HTMLElement>(`[${COMPONENT_ATTRIBUTE}="${id}"]`) as HTMLElement;

/** A part inside a cell's box, with its name slot. */
function part(root: HTMLElement, id: string, key: string, name: string): HTMLElement {
	const box = cellOf(root, id).firstElementChild as HTMLElement;
	const el = box.createDiv('sheetsmith-card');
	el.setAttribute(COMPARE_PART_ATTRIBUTE, key);
	const label = el.createDiv({ text: name });
	label.setAttribute(COMPARE_NAME_ATTRIBUTE, '');
	return el;
}

describe('a changed box', () => {
	it('takes the compare class, the accent and one tag reading the current value', () => {
		const root = grid('level');
		const { places } = applyCompareMarks(root, [
			{ id: 'level', label: 'Level', marks: [{ part: null, kind: 'changed', now: '7' }] },
		]);
		const box = cellOf(root, 'level').firstElementChild as HTMLElement;

		expect(box.classList.contains(COMPARE_BOX)).toBe(true);
		expect(box.classList.contains(IN_PLAY_BOX)).toBe(false);
		expect(box.getAttribute(TINT_ATTRIBUTE)).toBe('accent');
		const tags = box.querySelectorAll<HTMLElement>(`.${COMPARE_MARK}`);
		expect(tags).toHaveLength(1);
		expect(tags[0]?.textContent).toBe('Now 7');
		expect(tags[0]?.classList.contains(IN_PLAY_MARK)).toBe(false);
		expect(tags[0]?.tagName).toBe('BUTTON');
		expect(tags[0]?.hasAttribute(VIEW_ONLY_ATTRIBUTE)).toBe(true);
		expect(tags[0]?.getAttribute('aria-label')).toBe('Level: now 7');
		expect(tags[0]?.getAttribute('title')).toBe('Now: 7');
		expect(places.map((place) => place.element)).toEqual([box]);
		expect(places.map(({ name, detail }) => [name, detail])).toEqual([['Level', 'Changed · now 7']]);
	});

	it("marks a whole placement on its component's frame, never on the label above it", () => {
		const root = document.body.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'inventory');
		const label = cell.createDiv('sheetsmith-component-label');
		const frame = cell.createDiv('sheetsmith-table-wrapper');
		stampFrame(frame);
		applyCompareMarks(root, [{ id: 'inventory', label: 'Inventory', marks: [{ part: null, kind: 'changed', now: null }] }]);

		expect(label.classList.contains(COMPARE_BOX)).toBe(false);
		expect(frame.classList.contains(COMPARE_BOX)).toBe(true);
		expect(frame.querySelectorAll(`.${COMPARE_MARK}`)).toHaveLength(1);
	});

	it("puts a clipping frame's tag in the frame's parent, so its foot is not cut off", () => {
		adoptFrameStyles();
		const root = document.body.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'forms');
		const placed = cell.createDiv('sheetsmith-placed');
		placed.addClass('sheetsmith-test-flex');
		placed.createDiv('sheetsmith-component-label');
		const frame = placed.createDiv('sheetsmith-placed-box');
		frame.addClass('sheetsmith-test-clip');
		stampFrame(frame);
		applyCompareMarks(root, [{ id: 'forms', label: 'Forms', marks: [{ part: null, kind: 'changed', now: null }] }]);

		expect(frame.classList.contains(COMPARE_BOX)).toBe(true);
		expect(frame.querySelector(`.${COMPARE_MARK}`)).toBeNull();
		expect(placed.querySelector(`:scope > .${COMPARE_MARK}`)).not.toBeNull();
		expect(placed.classList.contains('sheetsmith-compare-marked')).toBe(true);
	});

	it("hangs a clipping frame's tag in a block parent from a line of no height right after the frame", () => {
		adoptFrameStyles();
		const root = document.body.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'inventory');
		cell.createDiv('sheetsmith-table-label');
		const frame = cell.createDiv('sheetsmith-table-wrapper');
		frame.addClass('sheetsmith-test-scroll');
		stampFrame(frame);
		applyCompareMarks(root, [{ id: 'inventory', label: 'Inventory', marks: [{ part: null, kind: 'changed', now: null }] }]);

		const anchor = frame.nextElementSibling;
		expect(anchor?.classList.contains(TAG_ANCHOR)).toBe(true);
		expect(anchor?.querySelector(`:scope > .${COMPARE_MARK}`)).not.toBeNull();
		expect(cell.querySelector(`:scope > .${COMPARE_MARK}`)).toBeNull();
	});

	it("keeps the tag inside a clipping frame whose component declared it inside, naming no component", () => {
		adoptFrameStyles();
		const root = document.body.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'hp');
		// Not a Pool's class: the declaration alone decides.
		const frame = cell.createDiv('sheetsmith-test-clip');
		stampFrame(frame, 'inside');
		applyCompareMarks(root, [{ id: 'hp', label: 'Hit points', marks: [{ part: null, kind: 'changed', now: '52' }] }]);

		expect(frame.querySelector(`:scope > .${COMPARE_MARK}`)?.textContent).toBe('Now 52');
		expect(frame.nextElementSibling).toBeNull();
		expect(cell.querySelector(`.${TAG_ANCHOR}`)).toBeNull();
	});

	it("takes only its own cell's frame, not a child component's inside a container", () => {
		const root = document.body.createDiv('sheetsmith-grid');
		const outer = root.createDiv('sheetsmith-cell');
		outer.setAttribute(COMPONENT_ATTRIBUTE, 'book');
		const own = outer.createDiv('sheetsmith-tabset');
		const inner = own.createDiv('sheetsmith-cell');
		inner.setAttribute(COMPONENT_ATTRIBUTE, 'inventory');
		stampFrame(inner.createDiv('sheetsmith-table-wrapper'));
		applyCompareMarks(root, [{ id: 'book', label: 'Book', marks: [{ part: null, kind: 'changed', now: null }] }]);

		expect(own.classList.contains(COMPARE_BOX)).toBe(true);
	});

	it.each([
		['table', { columns: [{ key: 'Qty', type: 'number' }] }, 'sheetsmith-table-wrapper'],
		['table', { columns: [{ key: 'Qty', type: 'number' }], openRows: true }, 'sheetsmith-table-box'],
		['stat-block', { fields: [{ key: 'Active', type: 'toggle' }] }, 'sheetsmith-placed-box'],
		['rich-text', {}, 'sheetsmith-placed-box'],
		['record-set', { fields: [{ key: 'Uses', type: 'number' }] }, 'sheetsmith-placed-box'],
		['card', {}, 'sheetsmith-card'],
		['pool', { max: '10' }, 'sheetsmith-pool'],
	])("marks a whole %s on its own frame", (type, extra, frameClass) => {
		const root = document.body.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'x');
		const config = { id: 'x', type, label: 'X', position: { col: 1, row: 1, width: 6, height: 3 }, ...extra };
		getComponent(type)?.render(cell, config, null, { resolved: {}, resolveField: () => 1, onChange: () => undefined });
		applyCompareMarks(root, [{ id: 'x', label: 'X', marks: [{ part: null, kind: 'changed', now: null }] }]);

		const boxes = Array.from(cell.querySelectorAll(`.${COMPARE_BOX}`));
		expect(boxes).toHaveLength(1);
		expect(boxes[0]?.classList.contains(frameClass)).toBe(true);
		// A Pool's tag stays its direct child, where its corner rule reads it.
		if (type === 'pool') expect(boxes[0]?.querySelector(`:scope > .${COMPARE_MARK}`)).not.toBeNull();
	});

	it('opens the current value on a press', () => {
		const root = grid('level');
		applyCompareMarks(root, [{ id: 'level', label: 'Level', marks: [{ part: null, kind: 'changed', now: '7' }] }]);
		root.querySelector<HTMLElement>(`.${COMPARE_MARK}`)?.click();

		expect(document.body.querySelector('.sheetsmith-popover')?.textContent).toBe('Now: 7');
	});

	it('reads Changed for a value over eight characters, or none', () => {
		expect(tagOf('123456789')).toEqual({ text: 'Changed', spoken: 'changed', popover: 'Now: 123456789' });
		expect(tagOf(null)).toEqual({
			text: 'Changed',
			spoken: 'changed',
			popover: 'Different now. Select Back to now to see it.',
		});
		expect(tagOf('12345678').text).toBe('Now 12345678');
		// Cleared since: no empty *Now*, and no empty popover.
		expect(tagOf('')).toEqual(tagOf(null));
	});

	it('leaves the form colour on a box a form is in, for Hide marks to show', () => {
		const root = grid('level');
		const box = cellOf(root, 'level').firstElementChild as HTMLElement;
		box.classList.add(IN_PLAY_BOX);
		box.setAttribute(TINT_ATTRIBUTE, 'green');
		applyCompareMarks(root, [{ id: 'level', label: 'Level', marks: [{ part: null, kind: 'changed', now: '7' }] }]);

		expect(box.getAttribute(TINT_ATTRIBUTE)).toBe('green');
		expect(box.classList.contains(COMPARE_BOX)).toBe(true);
	});
});

describe('parts', () => {
	it('marks one card of a set by its key, named for the card, and counts a box once', () => {
		const root = grid('abilities');
		part(root, 'abilities', 'STR', 'STR');
		const dex = part(root, 'abilities', 'DEX', 'DEX');
		const { places } = applyCompareMarks(root, [
			{
				id: 'abilities',
				label: 'Abilities',
				marks: [
					{ part: 'DEX', kind: 'changed', now: '16' },
					{ part: 'DEX', kind: 'changed', now: '16' },
				],
			},
		]);

		expect(places.map((place) => place.element)).toEqual([dex]);
		expect(places.map(({ name, detail }) => [name, detail])).toEqual([['Abilities · DEX', 'Changed · now 16']]);
		expect(dex.querySelector(`.${COMPARE_MARK}`)?.getAttribute('aria-label')).toBe('DEX: now 16');
		expect(root.querySelectorAll(`.${COMPARE_BOX}`)).toHaveLength(1);
	});

	it('dims a part added since at its name, and never counts it', () => {
		const root = grid('abilities');
		const wis = part(root, 'abilities', 'WIS', 'WIS');
		const { places } = applyCompareMarks(root, [
			{ id: 'abilities', label: 'Abilities', marks: [{ part: 'WIS', kind: 'layout-added', now: null }] },
		]);

		expect(wis.classList.contains('sheetsmith-compare-layout-added')).toBe(true);
		expect(wis.querySelector(`[${COMPARE_NAME_ATTRIBUTE}] .sheetsmith-sr-only`)?.textContent).toBe(
			' Added since this snapshot',
		);
		expect(places).toEqual([]);
	});

	it('names a place by its label alone where its part has no name, or the same one', () => {
		const root = grid('hp', 'notes');
		const same = part(root, 'hp', 'Hit points', 'Hit points');
		const box = cellOf(root, 'notes').firstElementChild as HTMLElement;
		box.setAttribute(COMPARE_PART_ATTRIBUTE, 'body');
		const { places } = applyCompareMarks(root, [
			{ id: 'hp', label: 'Hit points', marks: [{ part: 'Hit points', kind: 'changed', now: 'a long value now' }] },
			{ id: 'notes', label: 'Notes', marks: [{ part: 'body', kind: 'changed', now: '' }] },
		]);
		expect(places.map((place) => place.element)).toEqual([same, box]);
		expect(places.map(({ name, detail }) => [name, detail])).toEqual([
			['Hit points', 'Changed'],
			['Notes', 'Changed'],
		]);
	});

	it('strikes added records and tags removed ones Now removed, in reading order', () => {
		const root = grid('features');
		const first = part(root, 'features', '0', 'Second wind');
		const tough = part(root, 'features', '1', 'Tough');
		const added = part(root, 'features', '2', 'Indomitable');
		added.createEl('button', { cls: 'sheetsmith-record-disclosure' });
		const { places } = applyCompareMarks(root, [
			{
				id: 'features',
				label: 'Features',
				marks: [
					{ part: '2', kind: 'added', now: null },
					{ part: '0', kind: 'changed', now: null },
					{ part: '1', kind: 'removed', now: null },
				],
			},
		]);

		expect(places.map((place) => place.element)).toEqual([first, tough, added]);
		// What the Changes list calls each, in the sheet's own words.
		expect(places.map(({ name, detail }) => [name, detail])).toEqual([
			['Features · Second wind', 'Changed'],
			['Features · Tough', 'Now removed'],
			['Features · Indomitable', 'Not in this snapshot'],
		]);
		expect(added.classList.contains(COMPARE_STRUCK)).toBe(true);
		expect(tough.classList.contains(COMPARE_REMOVED)).toBe(true);
		expect(added.querySelector(`[${COMPARE_NAME_ATTRIBUTE}]`)?.textContent).toContain('Not in this snapshot');
		// A removed record is drawn as it was: no tint, and the tag's name
		// carries its meaning, so no hidden words join its name.
		expect(tough.classList.contains(COMPARE_BOX)).toBe(false);
		expect(tough.querySelector(`[${COMPARE_NAME_ATTRIBUTE}]`)?.textContent).toBe('Tough');
		const gone = tough.querySelector<HTMLButtonElement>(`:scope > .${COMPARE_MARK}`);
		expect(gone?.textContent).toBe('Now removed');
		expect(gone?.getAttribute('aria-label')).toBe('Tough: now removed');
		expect(gone?.getAttribute('title')).toBe('No longer on the sheet.');
		expect(gone?.hasAttribute(VIEW_ONLY_ATTRIBUTE)).toBe(true);
		expect(added.querySelector('.sheetsmith-record-disclosure')?.textContent).toBe('');
		expect(first.querySelector(`.${COMPARE_MARK}`)?.getAttribute('aria-label')).toBe('Second wind: changed');
	});

	it("puts a removed record's tag inside its own row's end, not on a bottom edge, and gives it no outline", () => {
		const root = grid('features');
		const tough = part(root, 'features', '1', 'Tough');
		const row = tough.createDiv('sheetsmith-record-summary');
		row.setAttribute(COMPARE_ROW_ATTRIBUTE, '');
		// A nested part's row is not this record's.
		const nested = tough.createDiv();
		nested.setAttribute(COMPARE_PART_ATTRIBUTE, 'inner');
		nested.createDiv().setAttribute(COMPARE_ROW_ATTRIBUTE, '');
		applyCompareMarks(root, [{ id: 'features', label: 'Features', marks: [{ part: '1', kind: 'removed', now: null }] }]);

		const tag = row.querySelector<HTMLElement>(`:scope > .${COMPARE_MARK}`);
		expect(tag?.classList.contains(COMPARE_MARK_ROW)).toBe(true);
		expect(row.classList.contains('sheetsmith-compare-marked')).toBe(true);
		expect(tough.classList.contains(COMPARE_BOX)).toBe(false);
		expect(tough.querySelectorAll(`.${COMPARE_MARK}`)).toHaveLength(1);
	});

	it('describes a name field with its words, since the field is named by its label', () => {
		const root = grid('features');
		const added = part(root, 'features', '0', '');
		const field = (added.querySelector(`[${COMPARE_NAME_ATTRIBUTE}]`) as HTMLElement).createEl('input');
		applyCompareMarks(root, [{ id: 'features', label: 'Features', marks: [{ part: '0', kind: 'added', now: null }] }]);

		const said = document.getElementById(field.getAttribute('aria-describedby') ?? '');
		expect(said?.textContent).toBe(' Not in this snapshot');
	});
});

describe('opening what holds a place', () => {
	it('presses the control naming each closed region, outermost first', () => {
		const root = document.body.createDiv();
		const order: string[] = [];
		const tab = root.createEl('button');
		tab.setAttribute('aria-controls', 'panel');
		const panel = root.createDiv();
		panel.id = 'panel';
		panel.setAttribute('inert', '');
		const toggle = panel.createEl('button');
		toggle.setAttribute('aria-controls', 'body');
		const body = panel.createDiv();
		body.id = 'body';
		body.setAttribute('hidden', 'until-found');
		const place = body.createDiv();
		tab.addEventListener('click', () => {
			order.push('tab');
			panel.removeAttribute('inert');
		});
		toggle.addEventListener('click', () => {
			order.push('record');
			body.removeAttribute('hidden');
		});
		openAround(place);

		expect(order).toEqual(['tab', 'record']);
	});

	it("presses its own sheet's control when another sheet on the same layout holds the same ids", () => {
		// Two views of one layout: the region ids repeat, and the other sheet's
		// tab comes first in the document.
		const sheet = (): { tab: HTMLElement; panel: HTMLElement; place: HTMLElement } => {
			const view = document.body.createDiv('sheetsmith-view');
			const tab = view.createEl('button');
			tab.setAttribute('aria-controls', 'sheetsmith-panel-book-1');
			const panel = view.createDiv();
			panel.id = 'sheetsmith-panel-book-1';
			panel.setAttribute('inert', '');
			tab.addEventListener('click', () => panel.removeAttribute('inert'));
			return { tab, panel, place: panel.createDiv() };
		};
		const other = sheet();
		const mine = sheet();
		openAround(mine.place);

		expect(mine.panel.hasAttribute('inert')).toBe(false);
		expect(other.panel.hasAttribute('inert')).toBe(true);
	});
});

describe('a derived number pressed in compare', () => {
	it('says its current value, signed where it was drawn signed', () => {
		expect(nowText(16, '15')).toBe('Now: 16');
		expect(nowText(4, '+3')).toBe('Now: +4');
		expect(nowText(undefined, '3')).toBe('Different now. Select Back to now to see it.');
	});
});

describe('no compare mark changes layout (docs/UI.md § Compare)', () => {
	/*
	 * Under the real stylesheet: a record marked changed, struck or removed has
	 * the border, padding and margin an unmarked one has, so marking one moves
	 * nothing around it. happy-dom lays nothing out, so the box's edges are
	 * compared rather than its size; the edges are what a mark could change.
	 */
	it('gives a marked record the box edges an unmarked one has', () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles.css'), 'utf8'));
		document.adoptedStyleSheets = [sheet];
		const view = document.body.createDiv('sheetsmith-view sheetsmith-comparing');
		const root = view.createDiv('sheetsmith-grid');
		const cell = root.createDiv('sheetsmith-cell');
		cell.setAttribute(COMPONENT_ATTRIBUTE, 'features');
		const box = cell.createDiv('sheetsmith-placed-box');
		const record = (key: string, name: string): HTMLElement => {
			const el = box.createDiv('sheetsmith-record');
			el.setAttribute(COMPARE_PART_ATTRIBUTE, key);
			const summary = el.createDiv('sheetsmith-record-summary');
			summary.setAttribute(COMPARE_ROW_ATTRIBUTE, '');
			summary.createDiv({ cls: 'sheetsmith-record-name', text: name }).setAttribute(COMPARE_NAME_ATTRIBUTE, '');
			return el;
		};
		const plain = record('0', 'Action surge');
		const marked = [record('1', 'Second wind'), record('2', 'Tough'), record('3', 'Indomitable')];
		applyCompareMarks(root, [
			{
				id: 'features',
				label: 'Features',
				marks: [
					{ part: '1', kind: 'changed', now: null },
					{ part: '2', kind: 'removed', now: null },
					{ part: '3', kind: 'added', now: null },
				],
			},
		]);
		const edges = (el: HTMLElement): string[] => {
			const style = getComputedStyle(el);
			return ['top', 'right', 'bottom', 'left'].flatMap((side) => [
				style.getPropertyValue(`border-${side}-width`),
				style.getPropertyValue(`padding-${side}`),
				style.getPropertyValue(`margin-${side}`),
			]);
		};
		// The marks did land, so the comparison is between marked and unmarked.
		expect(marked[0]?.classList.contains(COMPARE_BOX)).toBe(true);
		expect(marked[1]?.classList.contains(COMPARE_REMOVED)).toBe(true);
		expect(marked[2]?.classList.contains(COMPARE_STRUCK)).toBe(true);
		for (const one of marked) expect(edges(one)).toEqual(edges(plain));
		// The removed record's tag is in its row, and the row keeps its edges too.
		const row = (el: HTMLElement | undefined) => el?.querySelector<HTMLElement>('.sheetsmith-record-summary') as HTMLElement;
		expect(row(marked[1]).querySelector(`:scope > .${COMPARE_MARK}`)).not.toBeNull();
		expect(edges(row(marked[1]))).toEqual(edges(row(plain)));
		document.adoptedStyleSheets = [];
	});
});
