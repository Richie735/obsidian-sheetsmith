// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRowArrows } from './row-keys';

/** Three rows, with a button among them that is none. */
function table(over?: () => void): { rows: HTMLElement[]; other: HTMLElement } {
	const into = document.body.createDiv();
	const rows = Array.from({ length: 3 }, () => into.createEl('button', { cls: 'sheetsmith-row' }));
	const other = into.createEl('button');
	onRowArrows(into, '.sheetsmith-row', over);
	return { rows, other };
}
/** Press a key on it, and answer whether the page was left the key. */
const press = (on: HTMLElement | undefined, key: string, held: KeyboardEventInit = {}): boolean => {
	on?.focus();
	return on?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...held })) ?? true;
};

afterEach(() => document.body.replaceChildren());

describe('the arrows of a table whose rows open something', () => {
	it('move between the rows and stop at the last', () => {
		const { rows } = table();
		press(rows[0], 'ArrowDown');
		expect(document.activeElement).toBe(rows[1]);
		press(rows[1], 'ArrowUp');
		expect(document.activeElement).toBe(rows[0]);
		press(rows[2], 'ArrowDown');
		expect(document.activeElement).toBe(rows[2]);
	});

	it('go up out of the first to what is over them, or stay', () => {
		const over = vi.fn();
		press(table(over).rows[0], 'ArrowUp');
		expect(over).toHaveBeenCalledOnce();
		const { rows } = table();
		press(rows[0], 'ArrowUp');
		expect(document.activeElement).toBe(rows[0]);
	});

	it('take only those two keys, alone, and only on a row', () => {
		const { rows, other } = table();
		expect(['ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Tab'].map((key) => press(rows[0], key))).toEqual([true, true, true, true, true]);
		expect([{ metaKey: true }, { ctrlKey: true }, { altKey: true }].map((held) => press(rows[0], 'ArrowDown', held))).toEqual([true, true, true]);
		expect(press(other, 'ArrowDown')).toBe(true);
		expect(press(rows[0], 'ArrowDown')).toBe(false);
	});
});
