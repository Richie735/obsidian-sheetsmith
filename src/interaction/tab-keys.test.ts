// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { onTabArrows } from './tab-keys';

/** Three tabs, and which one was last asked for. */
function strip(): { tabs: HTMLElement[]; asked: number[] } {
	const asked: number[] = [];
	const tabs = Array.from({ length: 3 }, (_, at) => {
		const tab = document.body.createEl('button');
		onTabArrows(tab, at, 3, (to) => asked.push(to));
		return tab;
	});
	return { tabs, asked };
}
const press = (tab: HTMLElement | undefined, key: string): boolean => tab?.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true })) ?? true;

describe('the arrows of a strip of tabs', () => {
	it('open the next one either way, and go round at the ends', () => {
		const { tabs, asked } = strip();
		press(tabs[0], 'ArrowRight');
		press(tabs[2], 'ArrowRight');
		press(tabs[1], 'ArrowLeft');
		press(tabs[0], 'ArrowLeft');
		expect(asked).toEqual([1, 0, 0, 2]);
	});

	it('take only their own two keys, and those from the page', () => {
		const { tabs, asked } = strip();
		expect(['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Tab'].map((key) => press(tabs[0], key))).toEqual([true, true, true, true, true]);
		expect(asked).toEqual([]);
		expect(press(tabs[0], 'ArrowRight')).toBe(false);
	});
});
