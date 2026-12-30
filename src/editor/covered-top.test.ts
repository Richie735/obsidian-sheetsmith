// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../test/obsidian-stub';
import { openEditorTab } from '../test/compendium-editor-tab';
import { WorkspaceLeaf } from '../test/obsidian-stub';
import { createCoveredTop, STUCK } from './covered-top';

/** The window's own observer, saying what it was asked and calling back when told to. */
class StubObserver {
	static made: StubObserver[] = [];
	readonly observed = new Set<Element>();
	constructor(readonly callback: () => void) {
		StubObserver.made.push(this);
	}
	observe(target: Element): void {
		this.observed.add(target);
	}
	unobserve(target: Element): void {
		this.observed.delete(target);
	}
	disconnect(): void {
		this.observed.clear();
	}
}

const view = window as unknown as { ResizeObserver?: unknown };
const real = view.ResizeObserver;
beforeEach(() => {
	StubObserver.made = [];
	view.ResizeObserver = StubObserver;
});
afterEach(() => {
	view.ResizeObserver = real;
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

const said = (scroller: HTMLElement): string => scroller.style.getPropertyValue('--sheetsmith-covered-top');

/** A scroller, and a row at its top as tall as `size.height` says. */
function part(size: { height: number }): { scroller: HTMLElement; row: HTMLElement } {
	const scroller = document.body.createDiv();
	const row = scroller.createDiv();
	row.getBoundingClientRect = () => new DOMRect(0, 0, 100, size.height);
	return { scroller, row };
}

describe('what covers the top of a scroller', () => {
	it('is as tall as its row, at once and whenever that changes, for each scroller alone', () => {
		const [list, page] = [{ height: 40 }, { height: 67.2 }];
		const [one, two] = [part(list), part(page)];
		const covered = createCoveredTop(document.body);
		covered.watch(one.scroller, one.row);
		covered.watch(two.scroller, two.row);
		expect([said(one.scroller), said(two.scroller)]).toEqual(['40px', '68px']);
		const [observer] = StubObserver.made;
		expect(StubObserver.made).toHaveLength(1);
		page.height = 107;
		observer?.callback();
		expect([said(one.scroller), said(two.scroller)]).toEqual(['40px', '107px']);
	});

	it('is the row drawn last, and nothing where there is none', () => {
		const first = part({ height: 40 });
		const covered = createCoveredTop(document.body);
		covered.watch(first.scroller, first.row);
		const { row } = part({ height: 90 });
		covered.watch(first.scroller, row);
		expect(said(first.scroller)).toBe('90px');
		expect([...(StubObserver.made[0]?.observed ?? [])]).toEqual([row]);
		covered.watch(first.scroller, null);
		expect(said(first.scroller)).toBe('0px');
		expect(StubObserver.made[0]?.observed.size).toBe(0);
	});

	it('marks its row while something is behind it, and not at rest or once it is another\'s', () => {
		const { scroller, row } = part({ height: 40 });
		let top = 30;
		row.getBoundingClientRect = () => new DOMRect(0, top, 100, 40);
		const covered = createCoveredTop(document.body);
		const scrollTo = (to: number, at: number): boolean => {
			scroller.scrollTop = to;
			top = at;
			scroller.dispatchEvent(new Event('scroll'));
			return row.classList.contains(STUCK);
		};
		covered.watch(scroller, row);
		expect([row.classList.contains(STUCK), scrollTo(10, 20), scrollTo(60, 0), scrollTo(0, 30)]).toEqual([false, false, true, false]);
		// One that is drawn where the last one was scrolled to is marked at once.
		scroller.scrollTop = 60;
		const next = scroller.createDiv();
		covered.watch(scroller, next);
		expect(next.classList.contains(STUCK)).toBe(true);
		covered.stop();
		expect(scrollTo(60, 0)).toBe(false);
	});

	it('is measured once where the window has no observer', () => {
		view.ResizeObserver = undefined;
		const { scroller, row } = part({ height: 40 });
		createCoveredTop(document.body).watch(scroller, row);
		expect(said(scroller)).toBe('40px');
	});

	it('is watched by one observer for the tab, on the search and the head it shows, until the tab closes', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(StubObserver.made).toHaveLength(1);
		const observed = StubObserver.made[0]?.observed ?? new Set();
		expect([...observed].map((el) => el.className).sort()).toEqual(['sheetsmith-compendium-editor-head sheetsmith-compendium-editor-saves', 'sheetsmith-compendium-editor-search']);
		expect([...observed].every((el) => el.isConnected)).toBe(true);
		await (tab.view.leaf as unknown as WorkspaceLeaf).detach();
		expect(observed.size).toBe(0);
	});
});
