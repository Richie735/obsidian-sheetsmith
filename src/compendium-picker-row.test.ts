// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { ADDS_ANOTHER, SheetMarks } from './compendium-picker-marks';
import { drawPickerRow, RowWords } from './compendium-picker-row';

/* The parts of one row. What each says of a real entry is `compendium-picker.test.ts`'s. */

const NO_MARKS: SheetMarks = { label: null, earlier: null, heard: [], warned: [] };
const PREFIX = 'sheetsmith-compendium-picker-';
let into: HTMLElement;

beforeEach(() => {
	into = document.createElement('ul');
	document.body.replaceChildren(into);
});

const draw = (words: Partial<RowWords> = {}) =>
	drawPickerRow(into, 'r', { name: 'Bless', fields: ['Abjuration', '', 'V'], book: 'Core', marks: NO_MARKS, replaced: null, wrong: null, ...words });
const all = (part: string): (string | null)[] => Array.from(into.querySelectorAll(`.${PREFIX}${part}`)).map((el) => el.textContent);

describe('drawPickerRow', () => {
	it('names the box and the button by the whole row, a blank column left out', () => {
		const { box, button } = draw();
		expect([box, button].map((control) => control.getAttribute('aria-label'))).toEqual(['Bless, Abjuration, V, Core', 'Bless, Abjuration, V, Core']);
		expect(all('value')).toEqual(['Abjuration', '', 'V']);
		expect([button.getAttribute('aria-expanded'), button.getAttribute('aria-controls')]).toEqual(['false', 'r-preview']);
	});

	it('draws no place for columns where there are none', () => {
		draw({ fields: [] });
		expect(into.querySelector(`.${PREFIX}values`)).toBeNull();
		expect(all('book')).toEqual(['Core']);
	});

	it('is marked, and has a label both ways in one place, only where there is one', () => {
		expect(draw().el.classList.contains(`${PREFIX}here`)).toBe(false);
		const { el } = draw({ marks: { ...NO_MARKS, label: { icon: 'check', said: 'On the sheet' } } });
		expect(el.classList.contains(`${PREFIX}here`)).toBe(true);
		expect(Array.from(el.querySelectorAll(`.${PREFIX}label > *`)).map((face) => face.textContent)).toEqual(['On the sheet', ADDS_ANOTHER.said]);
	});

	it('draws a label\'s first words apart from the ones a narrow window leaves out, and is heard whole', () => {
		const label = { icon: 'equal', said: 'Same name on the sheet', brief: 'Same name' };
		const { box, button } = draw({ marks: { ...NO_MARKS, label, heard: [label.said] } });
		expect(all('resting')).toEqual(['Same name on the sheet']);
		expect(all('wide-words')).toEqual([' on the sheet']);
		for (const control of [box, button]) {
			expect(document.getElementById(control.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Same name on the sheet');
		}
		into.replaceChildren();
		draw({ marks: { ...NO_MARKS, label: { icon: 'check', said: 'On the sheet' } } });
		expect(all('wide-words')).toEqual([]);
	});

	it('describes the box by the sheet and the fault, and the button by what replaced it too', () => {
		const { box, button } = draw({
			marks: { ...NO_MARKS, heard: ['On the sheet'] },
			replaced: 'Replaced by Aid (More)',
			wrong: 'Range left blank',
		});
		const described = (control: HTMLElement) => document.getElementById(control.getAttribute('aria-describedby') ?? '');
		expect(described(box)?.textContent).toBe('On the sheet. Range left blank');
		expect(described(button)?.textContent).toBe('On the sheet. Replaced by Aid (More). Range left blank');
		for (const control of [box, button]) expect(described(control)?.hidden).toBe(true);
	});

	it('describes neither where there is nothing to say', () => {
		const { box, button } = draw();
		expect([box, button].map((control) => control.getAttribute('aria-describedby'))).toEqual([null, null]);
	});
});
