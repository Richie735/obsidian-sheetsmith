// @vitest-environment happy-dom
import type { TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoundSnapshot } from '../snapshot-scan';
import { setClip } from '../test/clipped';
import { fakeTextMetrics } from '../test/text-metrics';
import { TFile as StubFile } from '../test/obsidian-stub';
import { drawSnapshotSwitch } from './snapshot-switch';
import { createSwitchFit, fitSwitchName, SWITCH_NAME_WIDTH } from './switch-fit';

/*
 * The switch's name column ended at the name's "…"
 * (`docs/features/snapshot-banner.md` § Phone width, item 3).
 *
 * **What happy-dom can drive, and what it cannot.** It lays nothing out, so
 * the widths here are given: the face clipped by `setClip`, each start of the
 * name 10px a character through `Range`, the "…" 8px. What these prove is the
 * arithmetic (the column set from the measure), when it runs (on a pick, on
 * an update, on a resize), that it clears, and that the observer is released.
 * That the engine cuts the same characters at the measured width, and that
 * the chevron then sits within 8px of the "…", only a real engine can show:
 * the vault check measures both at 380px and at 1280px. The widths are
 * `test/text-metrics.ts`'s.
 */

beforeEach(() => {
	fakeTextMetrics();
});

afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

/**
 * A switch as `snapshot-switch.ts` draws it, reduced to what the fit reads,
 * in a compare's view: the banner and its heading line, then the controls line.
 */
function switchOf(name: string): { root: HTMLElement; element: HTMLElement; face: HTMLElement } {
	const root = document.body.createDiv('sheetsmith-view sheetsmith-comparing');
	const element = root.createDiv('sheetsmith-snapshot-banner').createDiv('sheetsmith-snapshot-heading').createDiv('sheetsmith-snapshot-switch');
	root.createDiv('sheetsmith-compare-controls');
	const stack = element.createSpan('sheetsmith-select-stack');
	stack.createEl('select');
	const face = stack.createSpan({ cls: 'sheetsmith-select-face', text: name });
	return { root, element, face };
}

const widthOf = (element: HTMLElement): string => element.style.getPropertyValue(SWITCH_NAME_WIDTH);

describe('fitSwitchName', () => {
	it('ends the column where the cut name and its "…" end', () => {
		// 100px of room: nine characters and the "…" fit (90 + 8), ten do not.
		const { element, face } = switchOf('Level 5, the night before the siege');
		setClip(face, 350, 100);
		fitSwitchName(element);
		expect(widthOf(element)).toBe('98px');
	});

	it('sets nothing where the name fits, and clears a width set before', () => {
		const { element, face } = switchOf('Level 5, the night before the siege');
		setClip(face, 350, 100);
		fitSwitchName(element);
		expect(widthOf(element)).toBe('98px');
		// Widened until the name fits.
		setClip(face, 70, 100);
		fitSwitchName(element);
		expect(widthOf(element)).toBe('');
	});

	it('sets nothing where nothing can be measured', () => {
		const { element } = switchOf('Level 5, the night before the siege');
		fitSwitchName(element);
		expect(widthOf(element)).toBe('');
	});

	it('leaves the face as it found it, and the select and focus alone', () => {
		const { element, face } = switchOf('Level 5, the night before the siege');
		const select = element.querySelector('select') as HTMLSelectElement;
		select.focus();
		setClip(face, 350, 100);
		fitSwitchName(element);
		expect(face.textContent).toBe('Level 5, the night before the siege');
		expect(face.childElementCount).toBe(0);
		expect(element.querySelector('select')).toBe(select);
		expect(document.activeElement).toBe(select);
	});
});

/** A `ResizeObserver` stand-in, recording what it was asked. */
class StubObserver {
	static made: StubObserver[] = [];
	observed = new Set<Element>();
	constructor(readonly callback: ResizeObserverCallback) {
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
	fire(): void {
		this.callback([], this);
	}
}

describe('createSwitchFit', () => {
	beforeEach(() => {
		StubObserver.made = [];
	});

	it('fits at once, observes the view, and refits on its resize', () => {
		const fit = createSwitchFit(StubObserver);
		const { root, element, face } = switchOf('Level 5, the night before the siege');
		setClip(face, 350, 100);
		fit.watch(root);
		expect(widthOf(element)).toBe('98px');
		const [observer] = StubObserver.made;
		expect(observer?.observed).toEqual(new Set([root]));
		// Narrowed to 60px: five characters and the "…".
		setClip(face, 350, 60);
		observer?.fire();
		expect(widthOf(element)).toBe('58px');
	});

	it('drops the last view on the next watch and on disconnect, with one observer for its life', () => {
		const fit = createSwitchFit(StubObserver);
		const first = switchOf('One');
		const second = switchOf('Two');
		fit.watch(first.root);
		fit.watch(second.root);
		const [observer] = StubObserver.made;
		expect(StubObserver.made).toHaveLength(1);
		expect(observer?.observed).toEqual(new Set([second.root]));
		fit.watch(first.root);
		fit.disconnect();
		expect(observer?.observed.size).toBe(0);
		// A resize arriving after the release fits nothing.
		setClip(first.face, 350, 100);
		observer?.fire();
		expect(widthOf(first.element)).toBe('');
	});

	it('still fits once where the window has no observer', () => {
		const { root, element, face } = switchOf('Level 5, the night before the siege');
		setClip(face, 350, 100);
		createSwitchFit(undefined).watch(root);
		expect(widthOf(element)).toBe('98px');
	});

	it('refits the watched view on asking, with no resize, and nothing once let go', () => {
		/*
		 * A theme or font change moves where the "…" ends and resizes nothing
		 * the observer watches, so the view asks (`sheet-view.ts`, `css-change`).
		 * The stub observer is never fired here.
		 */
		for (const Observer of [StubObserver, undefined]) {
			const fit = createSwitchFit(Observer);
			const { root, element, face } = switchOf('Level 5, the night before the siege');
			setClip(face, 350, 100);
			fit.watch(root);
			expect(widthOf(element)).toBe('98px');
			// The new theme's font: the same box, five characters and the "…".
			setClip(face, 350, 60);
			fit.refit();
			expect(widthOf(element)).toBe('58px');
			fit.disconnect();
			setClip(face, 350, 100);
			fit.refit();
			expect(widthOf(element)).toBe('58px');
		}
	});
});

describe('the switch refits itself', () => {
	function fileOf(name: string): TFile {
		const file = new StubFile(`Snapshots/${name}.md`, null as never);
		file.stat = { ctime: 0, mtime: 0, size: 0 };
		return file as never;
	}
	const LONG = fileOf('Mira - Long');
	const SHORT = fileOf('Mira - Short');
	const LIST: FoundSnapshot[] = [
		{ file: LONG, label: 'Level 5, the night before the siege', taken: null },
		{ file: SHORT, label: 'Session 12', taken: null },
	];

	it('on an update and on a pick', async () => {
		const into = document.body.createDiv('sheetsmith-snapshot-heading');
		const drawn = drawSnapshotSwitch(into, LIST, SHORT, () => undefined);
		const face = drawn.element.querySelector('.sheetsmith-select-face') as HTMLElement;
		setClip(face, 350, 100);
		drawn.update(LIST, LONG);
		expect(widthOf(drawn.element)).toBe('98px');
		// A pick, measured after the face has rewritten itself: narrowed
		// between the two, so only a refit on the pick reads 58px.
		setClip(face, 350, 60);
		drawn.select.value = LONG.path;
		drawn.select.dispatchEvent(new Event('change'));
		await Promise.resolve();
		await Promise.resolve();
		expect(widthOf(drawn.element)).toBe('58px');
	});

	it('keeps the select focused through a pick, its refit, the redraw the pick asks for, and the resize refit after', async () => {
		/*
		 * Everything this change runs after a pick, in the order it runs, the
		 * name cut each time so the refit takes its measuring branch (the "…"
		 * probe added to the face and removed): the switch's own refit on the
		 * pick, the update a redraw makes of the kept banner, the view's
		 * rebuild of everything but the banner, and the view's refit of the
		 * name on the watch and on a resize. The redraw is the
		 * view's (`sheet-view.ts`): every child but the kept banner removed,
		 * the controls line drawn again after it.
		 */
		StubObserver.made = [];
		const fit = createSwitchFit(StubObserver);
		const root = document.body.createDiv('sheetsmith-view sheetsmith-comparing');
		const banner = root.createDiv('sheetsmith-snapshot-banner');
		const heading = banner.createDiv('sheetsmith-snapshot-heading');
		let drawn: ReturnType<typeof drawSnapshotSwitch> | null = null;
		const redraw = (picked: TFile): void => {
			for (const child of Array.from(root.childNodes)) if (child !== banner) child.remove();
			drawn?.update(LIST, picked);
			root.createDiv('sheetsmith-compare-controls');
			fit.watch(root);
		};
		drawn = drawSnapshotSwitch(heading, LIST, SHORT, (picked) => queueMicrotask(() => redraw(picked)));
		const { select } = drawn;
		const face = drawn.element.querySelector('.sheetsmith-select-face') as HTMLElement;
		redraw(SHORT);
		select.focus();
		expect(document.activeElement).toBe(select);

		setClip(face, 350, 100);
		select.value = LONG.path;
		select.dispatchEvent(new Event('change'));
		for (let tick = 0; tick < 4; tick++) await Promise.resolve();
		expect(widthOf(drawn.element)).toBe('98px');
		expect(root.querySelector('select')).toBe(select);
		expect(select.value).toBe(LONG.path);
		expect(document.activeElement).toBe(select);

		// A resize after: narrowed, the name refit.
		setClip(face, 350, 60);
		StubObserver.made[0]?.fire();
		expect(widthOf(drawn.element)).toBe('58px');
		expect(face.childElementCount).toBe(0);
		expect(document.activeElement).toBe(select);
	});
});
