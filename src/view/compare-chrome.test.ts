// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { countWords, drawCompareChrome, markStuck, STUCK_CLASS } from './compare-chrome';

/*
 * A compare's chrome (`docs/features/snapshot-compare.md` § The banner, § The
 * **Layout changed since** strip): the count's words and the strip's cap.
 */

afterEach(() => {
	document.body.replaceChildren();
});

const noop = (): void => undefined;

function draw(strip: string[]): HTMLElement {
	const root = document.body.createDiv();
	drawCompareChrome(root, {
		snapshot: { fields: { label: 'Level 5', taken: '2026-11-20T19:00' }, basename: 'Mira - Level 5' },
		strip,
		stripOpen: false,
		kinds: new Set(['changed']),
		onPrevious: noop,
		onNext: noop,
		onToggleHide: noop,
		onBack: noop,
		onToggleStrip: noop,
	});
	return root;
}

describe('the count', () => {
	it('counts until the reader steps, then says where they are', () => {
		expect(countWords({ total: 9, step: null, hidden: false }).wide).toBe('9 differences');
		expect(countWords({ total: 1, step: null, hidden: false }).wide).toBe('1 difference');
		expect(countWords({ total: 0, step: null, hidden: false }).wide).toBe('No differences');
		expect(countWords({ total: 9, step: 2, hidden: false })).toEqual({
			wide: '3 of 9',
			narrow: '3/9',
			spoken: 'Difference 3 of 9',
		});
		expect(countWords({ total: 9, step: 2, hidden: true }).wide).toBe('Marks hidden');
	});
});

describe('the strip', () => {
	it('shows three entries and +2 more, which shows five and reads Show fewer', () => {
		const root = draw(['a', 'b', 'c', 'd', 'e']);
		const shown = (): number =>
			Array.from(root.querySelectorAll<HTMLElement>('.sheetsmith-compare-strip li')).filter((li) => !li.hidden).length;
		const more = root.querySelector<HTMLElement>('.sheetsmith-compare-strip-more');
		expect(shown()).toBe(3);
		expect(more?.textContent).toBe('+2 more');
		expect(more?.getAttribute('aria-expanded')).toBe('false');
		more?.click();
		expect(shown()).toBe(5);
		expect(more?.textContent).toBe('Show fewer');
		expect(more?.getAttribute('aria-expanded')).toBe('true');
	});

	it('draws nothing where nothing changed, and no button under the cap', () => {
		expect(draw([]).querySelector('.sheetsmith-compare-strip')).toBeNull();
		expect(draw(['a', 'b']).querySelector('.sheetsmith-compare-strip-more')).toBeNull();
	});

	it('draws Back to now twice, at the controls line end and at the banner heading line end, each leaving', () => {
		let left = 0;
		const root = document.body.createDiv();
		drawCompareChrome(root, {
			snapshot: { fields: { label: 'Level 5', taken: '2026-11-20T19:00' }, basename: 'Mira - Level 5' },
			strip: [],
			stripOpen: false,
			kinds: new Set(['changed']),
			onPrevious: noop,
			onNext: noop,
			onToggleHide: noop,
			onBack: () => (left += 1),
			onToggleStrip: noop,
		});
		const heading = root.querySelector('.sheetsmith-snapshot-banner > .sheetsmith-snapshot-heading');
		expect(heading?.firstElementChild?.classList.contains('sheetsmith-snapshot-label')).toBe(true);
		const banner = heading?.lastElementChild as HTMLElement;
		expect(banner.classList.contains('sheetsmith-compare-back-banner')).toBe(true);
		expect(banner.textContent).toBe('Back to now');
		const line = root.querySelector('.sheetsmith-compare-controls')?.lastElementChild as HTMLElement;
		expect(line.classList.contains('sheetsmith-compare-back-line')).toBe(true);
		expect(root.querySelectorAll('.sheetsmith-compare-back')).toHaveLength(2);
		banner.click();
		line.click();
		expect(left).toBe(2);
	});

	it('reads the meta line date · Comparing, and keeps the controls in order', () => {
		const root = draw([]);
		expect(root.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe('November 20, 2026, 7:00 PM · Comparing');
		const controls = root.querySelector('.sheetsmith-compare-controls');
		expect(controls?.parentElement).toBe(root);
		expect(controls?.lastElementChild?.textContent).toBe('Back to now');
		// Previous, the count, Next, Hide marks, Back to now: the screen's order
		// at every width, so reading order is the screen's with no `order`.
		const named = Array.from(controls?.children ?? []).map(
			(el) => el.getAttribute('aria-label') ?? (el.classList.contains('sheetsmith-compare-count') ? 'count' : el.textContent),
		);
		expect(named).toEqual(['Previous difference', 'count', 'Next difference', 'Hide marks', 'Back to now']);
	});
});

describe('the stuck line', () => {
	/** A scroller at `top`, scrolled by `scrolled`, whose line reads `lineTop`. */
	function at(scrolled: number, lineTop: number): HTMLElement {
		const root = draw([]);
		const line = root.querySelector<HTMLElement>('.sheetsmith-compare-controls') as HTMLElement;
		root.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
		line.getBoundingClientRect = () => ({ top: lineTop }) as DOMRect;
		Object.defineProperty(root, 'scrollTop', { value: scrolled, configurable: true });
		markStuck(root);
		return line;
	}

	it('is stuck only where the scroller has moved and the line sits at its visible top', () => {
		expect(at(200, 100).classList.contains(STUCK_CLASS)).toBe(true);
		// At rest the banner is above it.
		expect(at(0, 180).classList.contains(STUCK_CLASS)).toBe(false);
		// Scrolled a little, the line not yet at the top.
		expect(at(20, 160).classList.contains(STUCK_CLASS)).toBe(false);
	});
});
