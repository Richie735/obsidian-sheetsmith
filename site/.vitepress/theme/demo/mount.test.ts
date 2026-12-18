// @vitest-environment happy-dom
import { Platform } from 'obsidian';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exampleNamed } from '../../../samples';
import { exampleSort, isPhone, mountExample, pictureResource } from './mount';

/*
 * The live example's page-level staging: the first example on a page decides
 * whether it is a phone and marks `body` as the app does, the theme follows the
 * site's switch, and the last example to leave puts `body` back as the site had
 * it (`docs/features/user-docs-site.md`).
 */

/** A window as `isPhone` reads it: a pointer query and a screen. */
function device(coarse: boolean, width: number, height: number): Window {
	return {
		matchMedia: (query: string) => ({ matches: query === '(pointer: coarse)' && coarse }),
		screen: { width, height },
	} as unknown as Window;
}

describe('isPhone', () => {
	it('is a coarse pointer on a screen whose short side is under 600', () => {
		expect(isPhone(device(true, 390, 844))).toBe(true);
		expect(isPhone(device(true, 844, 390))).toBe(true);
		expect(isPhone(device(true, 599, 1000))).toBe(true);
	});

	it('is not a phone at 600 or over, nor with a fine pointer', () => {
		expect(isPhone(device(true, 600, 1000))).toBe(false);
		expect(isPhone(device(true, 820, 1180))).toBe(false);
		expect(isPhone(device(false, 390, 844))).toBe(false);
	});
});

describe('mountExample', () => {
	const wasMobile = Platform.isMobile;

	afterEach(() => {
		vi.restoreAllMocks();
		Platform.isMobile = wasMobile;
		document.body.replaceChildren();
		document.body.className = '';
	});

	function host(): { sheet: HTMLElement; note: HTMLElement } {
		const sheet = document.body.createDiv();
		const note = document.body.createDiv();
		return { sheet, note };
	}

	function stagePhone(phone: boolean): void {
		vi.spyOn(window, 'matchMedia').mockImplementation(
			(query: string) => ({ matches: query === '(pointer: coarse)' && phone }) as MediaQueryList,
		);
		vi.spyOn(window.screen, 'width', 'get').mockReturnValue(phone ? 390 : 1440);
		vi.spyOn(window.screen, 'height', 'get').mockReturnValue(phone ? 844 : 900);
	}

	it('stages a phone once for two examples, and clears body when the last one leaves', () => {
		stagePhone(true);
		const first = host();
		const second = host();
		const a = mountExample(first.sheet, first.note, 'pool', false);
		const b = mountExample(second.sheet, second.note, 'track', false);
		expect(Platform.isMobile).toBe(true);
		expect(document.body.classList.contains('is-mobile')).toBe(true);
		expect(document.body.classList.contains('is-phone')).toBe(true);
		expect(document.body.classList.contains('theme-light')).toBe(true);
		expect(first.sheet.querySelector('.sheetsmith-view')).not.toBeNull();
		expect(second.sheet.querySelector('.sheetsmith-view')).not.toBeNull();

		a.destroy();
		// One example is still on the page, so body keeps what it needs.
		expect(document.body.classList.contains('is-phone')).toBe(true);
		expect(document.body.classList.contains('theme-light')).toBe(true);
		expect(first.sheet.childElementCount).toBe(0);
		expect(first.note.childElementCount).toBe(0);

		b.destroy();
		for (const name of ['is-mobile', 'is-phone', 'theme-light', 'theme-dark']) {
			expect(document.body.classList.contains(name), name).toBe(false);
		}
	});

	it('stages no phone on a desktop, and follows the theme switch', () => {
		stagePhone(false);
		const { sheet, note } = host();
		const mounted = mountExample(sheet, note, 'pool', true);
		expect(Platform.isMobile).toBe(false);
		expect(document.body.classList.contains('is-phone')).toBe(false);
		expect(document.body.classList.contains('theme-dark')).toBe(true);
		mounted.setDark(false);
		expect(document.body.classList.contains('theme-dark')).toBe(false);
		expect(document.body.classList.contains('theme-light')).toBe(true);
		mounted.destroy();
		expect(document.body.classList.contains('theme-light')).toBe(false);
	});

	it('shows the note as the example starts', () => {
		stagePhone(false);
		const { sheet, note } = host();
		const mounted = mountExample(sheet, note, 'pool', false);
		expect(note.querySelector('summary')?.textContent).toBe('What the note holds now');
		expect(note.querySelector('code')?.textContent).toContain('sheet-layout: Pool example');
		mounted.destroy();
	});

	it("draws a sample's picture from the site's own file, under the base path", () => {
		stagePhone(false);
		const { sheet, note } = host();
		const mounted = mountExample(sheet, note, 'image', false, (path) => `/base${path}`);
		const img = sheet.querySelector('img');
		expect(img?.getAttribute('src')).toBe('/base/images/samples/portrait.svg');
		mounted.destroy();
	});

	/** Which records of the Record set are open, by their disclosures, in drawn order. */
	function opened(sheet: HTMLElement): string[] {
		return Array.from(sheet.querySelectorAll('.sheetsmith-record-disclosure'), (button) =>
			button.getAttribute('aria-expanded') ?? '',
		);
	}

	/** Type into a field and leave it, which is what commits an edit. */
	function commit(field: HTMLInputElement | null, value: string): void {
		if (field === null) throw new Error('No field to type into.');
		field.focus();
		field.dispatchEvent(new FocusEvent('focus'));
		field.value = value;
		field.dispatchEvent(new Event('input', { bubbles: true }));
		field.blur();
		field.dispatchEvent(new FocusEvent('blur'));
	}

	it('keeps a record open after an edit inside it is committed', () => {
		stagePhone(false);
		const { sheet, note } = host();
		const mounted = mountExample(sheet, note, 'record-set', false);
		sheet.querySelector<HTMLElement>('[aria-label="Open Steady Breath"]')?.click();
		const before = opened(sheet);
		expect(before.filter((expanded) => expanded === 'true')).toHaveLength(1);
		commit(sheet.querySelector<HTMLInputElement>('input[aria-label="Steady Breath Uses"]'), '1');
		expect(note.querySelector('code')?.textContent).toContain('Uses: 1 / 1');
		expect(opened(sheet)).toEqual(before);
		mounted.destroy();
	});

	it('keeps the chosen tab after a redraw', () => {
		stagePhone(false);
		const { sheet, note } = host();
		const mounted = mountExample(sheet, note, 'tab-set', false);
		const tab = (name: string) =>
			Array.from(sheet.querySelectorAll<HTMLElement>('[role="tab"]')).find((one) => one.textContent === name);
		tab('Notes')?.click();
		expect(tab('Notes')?.getAttribute('aria-selected')).toBe('true');
		// A commit anywhere redraws the whole sheet; the closed tab's card is still drawn.
		commit(sheet.querySelector<HTMLInputElement>('input[aria-label="Armor class"]'), '16');
		expect(note.querySelector('code')?.textContent).toContain('value: 16');
		expect(tab('Notes')?.getAttribute('aria-selected')).toBe('true');
		expect(tab('Combat')?.getAttribute('aria-selected')).toBe('false');
		mounted.destroy();
	});
});

describe('pictureResource', () => {
	it('answers a mapped target through the base, and null for any other', () => {
		const resource = pictureResource({ 'Portrait.png': '/images/samples/portrait.svg' }, (path) => `/site${path}`);
		expect(resource('Portrait.png')).toBe('/site/images/samples/portrait.svg');
		expect(resource('Other.png')).toBeNull();
		expect(resource('https://example.com/Portrait.png')).toBeNull();
		expect(pictureResource(undefined, (path) => path)('Portrait.png')).toBeNull();
	});
});

describe('exampleSort', () => {
	it('hands no pair to an example that offers no sort', () => {
		const example = exampleNamed('death-saves');
		if (example === undefined) throw new Error('No death saves recipe.');
		expect(exampleSort(example)('death_saves')).toEqual({});
	});

	it("starts from the example's keys, and keeps a change for the page's life alone", () => {
		const example = exampleNamed('pf2e-bulk');
		if (example === undefined) throw new Error('No PF2e Bulk recipe.');
		const page = exampleSort(example);
		expect(page('inventory').sortKeys).toEqual([{ by: 'Bulk', dir: 'asc' }]);
		page('inventory').onSort?.([{ by: '', dir: 'desc' }]);
		expect(page('inventory').sortKeys).toEqual([{ by: '', dir: 'desc' }]);
		// A reload is a new mount, which starts from the example again.
		expect(exampleSort(example)('inventory').sortKeys).toEqual([{ by: 'Bulk', dir: 'asc' }]);
	});

	it('draws the button on a sortable page example when mounted', () => {
		const sheet = document.body.createDiv();
		const note = document.body.createDiv();
		const mounted = mountExample(sheet, note, 'table', false);
		expect(sheet.querySelectorAll('.sheetsmith-sort-button')).toHaveLength(1);
		mounted.destroy();
	});
});
