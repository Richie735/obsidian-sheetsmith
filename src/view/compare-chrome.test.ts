// @vitest-environment happy-dom
import type { TFile } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import type { FoundSnapshot } from '../snapshot-scan';
import { TFile as StubFile } from '../test/obsidian-stub';
import { closeAnchoredPanel } from '../ui/anchored-panel';
import type { ComparePlace } from './compare-decorations';
import { CompareChrome, CompareChromeOptions, drawCompareChrome, markStuck, STUCK_CLASS } from './compare-chrome';

/*
 * A compare's chrome (`docs/features/snapshot-compare.md` § The banner, and its
 * redesign, `docs/features/snapshot-banner.md`): the panel's chip and date, the
 * footer's order, and Marked | Clean. Changes and its list are
 * `compare-changes.test.ts`'s.
 */

afterEach(() => {
	closeAnchoredPanel();
	document.body.replaceChildren();
});

const noop = (): void => undefined;

/** A snapshot file as far as the chrome reads one: its path, name and creation. */
function fileOf(name: string): TFile {
	const file = new StubFile(`Snapshots/${name}.md`, null as never);
	file.stat = { ctime: 0, mtime: 0, size: 0 };
	return file as never;
}

const LEVEL_5 = fileOf('Mira - Level 5');
const SESSION_12 = fileOf('Mira - Session 12');
const FOUND: FoundSnapshot[] = [
	{ file: SESSION_12, label: 'Session 12', taken: '2026-12-08T20:00' },
	{ file: LEVEL_5, label: 'Level 5', taken: '2026-11-20T19:00' },
];

/** Marked places as the decoration pass hands them over, on elements of their own. */
function placesOf(...named: [string, string][]): ComparePlace[] {
	return named.map(([name, detail]) => ({ element: document.createElement('div'), kind: 'changed', name, detail }));
}

function options(overrides: Partial<CompareChromeOptions> = {}): CompareChromeOptions {
	return {
		snapshot: { fields: { label: 'Level 5', taken: '2026-11-20T19:00' }, basename: 'Mira - Level 5' },
		compared: LEVEL_5,
		snapshots: [],
		kept: null,
		onSwitch: noop,
		onSlotLost: noop,
		strip: [],
		places: () => [],
		onPrevious: noop,
		onNext: noop,
		onStepTo: noop,
		onToggleHide: noop,
		onBack: noop,
		...overrides,
	};
}

function draw(strip: string[], overrides: Partial<CompareChromeOptions> = {}): HTMLElement {
	const root = document.body.createDiv();
	drawCompareChrome(root, options({ strip, ...overrides }));
	return root;
}

/** The chrome drawn with `total` places and `strip`, its count written as the session writes it. */
function drawn(total: number, strip: string[] = [], overrides: Partial<CompareChromeOptions> = {}) {
	const root = document.body.createDiv();
	const places = placesOf(...Array.from({ length: total }, (_, at): [string, string] => [`Place ${at + 1}`, 'Changed']));
	const chrome = drawCompareChrome(root, options({ strip, places: () => places, ...overrides }));
	chrome.setCount({ total, step: null, hidden: false });
	chrome.setHidden(false);
	const changes = root.querySelector<HTMLButtonElement>('.sheetsmith-compare-changes') as HTMLButtonElement;
	return { root, chrome, changes, places };
}

describe('the footer', () => {
	it('draws Back to now twice, at the controls line end and at the banner heading line end, each leaving', () => {
		let left = 0;
		const root = document.body.createDiv();
		drawCompareChrome(root, options({ onBack: () => (left += 1) }));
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

	it('heads the panel with the chip, then the name, then the date alone', () => {
		const root = draw([]);
		const banner = root.querySelector('.sheetsmith-snapshot-banner');
		expect(banner?.firstElementChild?.classList.contains('sheetsmith-snapshot-chip')).toBe(true);
		expect(banner?.querySelector('.sheetsmith-snapshot-chip-words')?.textContent).toMatch(/^Snapshot · .+ ago$/);
		expect(root.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe('November 20, 2026, 7:00 PM');
	});

	it('gives the chip the date too, for a phone, with Snapshot in a span of its own', () => {
		/*
		 * A phone draws the chip and the date on one line and hides the meta
		 * (`docs/features/snapshot-banner.md` § Owner amendment, 2026-12-12):
		 * the stylesheet decides what shows, so here both are drawn, the
		 * chip's date after its words and the kind a span the phone drops from
		 * sight.
		 */
		const root = draw([]);
		const chip = root.querySelector('.sheetsmith-snapshot-chip');
		expect(chip?.querySelector('.sheetsmith-snapshot-chip-kind')?.textContent).toBe('Snapshot · ');
		const date = chip?.querySelector('.sheetsmith-snapshot-chip-date');
		expect(date?.previousElementSibling?.classList.contains('sheetsmith-snapshot-chip-words')).toBe(true);
		expect(date?.textContent).toBe(' · November 20, 2026, 7:00 PM');
		// The chip stays outside the switch's press target.
		expect(chip?.closest('.sheetsmith-snapshot-switch')).toBeNull();
	});

	it('keeps the controls in order: Changes, Previous, Next, the modes, Back to now', () => {
		const root = draw([]);
		const controls = root.querySelector('.sheetsmith-compare-controls');
		expect(controls?.parentElement).toBe(root);
		const named = Array.from(controls?.children ?? []).map((el) =>
			el.classList.contains('sheetsmith-compare-changes-slot')
				? 'Changes'
				: el.getAttribute('role') === 'radiogroup'
					? 'modes'
					: (el.getAttribute('aria-label') ?? el.textContent),
		);
		expect(named).toEqual(['Changes', 'Previous change', 'Next change', 'modes', 'Back to now']);
		// Left and right arrows, not chevrons: the chevron is Changes' sign for a list.
		const icons = ['Previous change', 'Next change'].map((name) => controls?.querySelector<HTMLElement>(`[aria-label="${name}"]`)?.dataset.icon);
		expect(icons).toEqual(['arrow-left', 'arrow-right']);
	});

	it('draws no key, no strip and no Hide marks', () => {
		const root = draw(['a', 'b', 'c', 'd', 'e']);
		for (const gone of ['key', 'strip', 'hide', 'count']) {
			expect(root.querySelector(`.sheetsmith-compare-${gone}`)).toBeNull();
		}
		expect(Array.from(root.children).map((child) => child.className.split(' ')[0])).toEqual([
			'sheetsmith-snapshot-banner',
			'sheetsmith-compare-controls',
		]);
	});
});

describe('Marked | Clean', () => {
	function modes(chrome: CompareChrome, root: HTMLElement) {
		const group = root.querySelector('[role="radiogroup"]') as HTMLElement;
		const radios = Array.from(group.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
		return { group, radios, chrome };
	}

	it('is a radio group named Marks, two radios in one name, Marked checked', () => {
		const { root, chrome } = drawn(10);
		const { group, radios } = modes(chrome, root);
		const name = root.querySelector(`#${group.getAttribute('aria-labelledby') ?? ''}`);
		expect(name?.textContent).toBe('Marks');
		expect(radios).toHaveLength(2);
		expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
		expect(radios.map((radio) => radio.closest('label')?.querySelector('.sheetsmith-compare-mode-word')?.textContent)).toEqual(['Marked', 'Clean']);
		expect(radios.map((radio) => radio.checked)).toEqual([true, false]);
		for (const mode of Array.from(group.querySelectorAll('.sheetsmith-compare-mode'))) {
			expect(mode.hasAttribute('aria-label')).toBe(false);
			expect(mode.hasAttribute('aria-pressed')).toBe(false);
			expect(mode.hasAttribute('title')).toBe(false);
		}
	});

	it('checks Clean on setHidden(true)', () => {
		const { root, chrome } = drawn(10);
		chrome.setHidden(true);
		expect(modes(chrome, root).radios.map((radio) => radio.checked)).toEqual([false, true]);
	});

	it('calls the toggle once on a change to the other mode, and nothing on the checked one', () => {
		let flips = 0;
		const { root, chrome } = drawn(10, [], { onToggleHide: () => (flips += 1) });
		const [marked, clean] = modes(chrome, root).radios;
		marked?.dispatchEvent(new Event('change'));
		expect(flips).toBe(0);
		if (clean !== undefined) clean.checked = true;
		clean?.dispatchEvent(new Event('change'));
		expect(flips).toBe(1);
	});
});

describe('the banner and its switch', () => {
	const SWITCH = '.sheetsmith-snapshot-heading > .sheetsmith-snapshot-switch';

	it('heads the banner with a switch where the character has more than one snapshot, a plain label where it has one', () => {
		const several = document.body.createDiv();
		drawCompareChrome(several, options({ snapshots: FOUND }));
		expect(several.querySelector(SWITCH)).not.toBeNull();
		expect(several.querySelector('.sheetsmith-snapshot-heading > .sheetsmith-snapshot-label')).toBeNull();
		// In the label's place, first on the line, Back to now after it.
		expect(several.querySelector('.sheetsmith-snapshot-heading')?.firstElementChild?.matches('.sheetsmith-snapshot-switch')).toBe(true);
		expect(several.querySelector('select')?.value).toBe(LEVEL_5.path);

		const one = document.body.createDiv();
		drawCompareChrome(one, options({ snapshots: [FOUND[1] as FoundSnapshot] }));
		expect(one.querySelector('select')).toBeNull();
		expect(one.querySelector('.sheetsmith-snapshot-heading > .sheetsmith-snapshot-label')?.textContent).toBe('Level 5');
	});

	it("puts the meta line in the switch's block, after the select, and leaves it the banner's beside a plain label", () => {
		const several = document.body.createDiv();
		drawCompareChrome(several, options({ snapshots: FOUND }));
		const block = several.querySelector(SWITCH);
		const line = several.querySelector('.sheetsmith-snapshot-meta');
		expect(line?.parentElement).toBe(block);
		expect(block?.lastElementChild).toBe(line);

		const one = document.body.createDiv();
		const { banner } = drawCompareChrome(one, options({ snapshots: [FOUND[1] as FoundSnapshot] }));
		const plain = one.querySelector('.sheetsmith-snapshot-meta');
		expect(plain?.parentElement).toBe(banner.banner);
		expect(plain?.previousElementSibling?.classList.contains('sheetsmith-snapshot-heading')).toBe(true);
	});

	it('adds the compared snapshot where the list no longer holds it, so the switch shows it chosen', () => {
		const root = document.body.createDiv();
		// Two others, neither of them the compared one.
		const other = fileOf('Mira - Session 3');
		drawCompareChrome(root, options({ snapshots: [FOUND[0] as FoundSnapshot, { file: other, label: 'Session 3', taken: '2026-12-01T20:00' }] }));
		const select = root.querySelector('select');
		expect(Array.from(select?.options ?? []).map((option) => option.text)).toEqual(['Level 5', 'Session 12', 'Session 3']);
		expect(select?.value).toBe(LEVEL_5.path);
	});

	it('reports a pick through onSwitch', () => {
		const picked: TFile[] = [];
		const root = document.body.createDiv();
		drawCompareChrome(root, options({ snapshots: FOUND, onSwitch: (file) => picked.push(file) }));
		const select = root.querySelector('select') as HTMLSelectElement;
		select.value = SESSION_12.path;
		select.dispatchEvent(new Event('change'));
		expect(picked).toEqual([SESSION_12]);
	});

	it('keeps a kept banner and its switch, updating them in place, and draws the rest again after it', () => {
		const root = document.body.createDiv();
		const first = drawCompareChrome(root, options({ snapshots: FOUND, strip: ['a'] }));
		const select = root.querySelector('select') as HTMLSelectElement;
		select.focus();
		// What the view does between draws: everything but the kept banner goes.
		for (const child of Array.from(root.children)) if (child !== first.banner.banner) child.remove();
		const second = drawCompareChrome(
			root,
			options({
				snapshot: { fields: { label: 'Session 12', taken: '2026-12-08T20:00' }, basename: 'Mira - Session 12' },
				compared: SESSION_12,
				snapshots: FOUND,
				kept: first.banner,
			}),
		);
		expect(second.banner).toBe(first.banner);
		expect(second.live).toBe(first.live);
		expect(root.querySelector('select')).toBe(select);
		expect(select.value).toBe(SESSION_12.path);
		expect(document.activeElement).toBe(select);
		expect(root.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe('December 8, 2026, 8:00 PM');
		expect(Array.from(root.children).map((child) => child.className.split(' ')[0])).toEqual([
			'sheetsmith-snapshot-banner',
			'sheetsmith-compare-controls',
		]);
	});

	it('draws a new banner where the kept one is no longer in the root', () => {
		const root = document.body.createDiv();
		const first = drawCompareChrome(root, options({ snapshots: FOUND }));
		root.empty();
		const second = drawCompareChrome(root, options({ snapshots: FOUND, kept: first.banner }));
		expect(second.banner).not.toBe(first.banner);
		expect(root.querySelectorAll('.sheetsmith-snapshot-banner')).toHaveLength(1);
	});

	it('swaps the slot between switch and plain label only when the count crosses one, saying when the switch held focus', () => {
		const root = document.body.createDiv();
		let lost = 0;
		const first = drawCompareChrome(root, options({ snapshots: FOUND, onSlotLost: () => lost++ }));
		(root.querySelector('select') as HTMLSelectElement).focus();
		const heading = root.querySelector('.sheetsmith-snapshot-heading');
		const line = root.querySelector('.sheetsmith-snapshot-meta');

		first.banner.update(options({ snapshots: [FOUND[1] as FoundSnapshot] }));
		expect(root.querySelector('select')).toBeNull();
		expect(heading?.firstElementChild?.textContent).toBe('Level 5');
		expect(heading?.firstElementChild?.classList.contains('sheetsmith-snapshot-label')).toBe(true);
		expect(lost).toBe(1);
		// The same meta line, moved back out under the heading.
		expect(root.querySelector('.sheetsmith-snapshot-meta')).toBe(line);
		expect(line?.parentElement).toBe(first.banner.banner);
		expect(line?.previousElementSibling).toBe(heading);

		first.banner.update(options({ snapshots: FOUND }));
		expect(heading?.firstElementChild?.matches('.sheetsmith-snapshot-switch')).toBe(true);
		expect(heading?.lastElementChild?.classList.contains('sheetsmith-compare-back-banner')).toBe(true);
		expect(first.banner.switcher()?.select).toBe(root.querySelector('select'));
		expect(line?.parentElement).toBe(heading?.firstElementChild);
	});

	it('renames a plain label in place', () => {
		const root = document.body.createDiv();
		const first = drawCompareChrome(root, options());
		const label = root.querySelector('.sheetsmith-snapshot-label');
		first.banner.update(options({ snapshot: { fields: {}, basename: 'Mira - Level five' } }));
		expect(root.querySelector('.sheetsmith-snapshot-label')).toBe(label);
		expect(label?.textContent).toBe('Mira - Level five');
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
