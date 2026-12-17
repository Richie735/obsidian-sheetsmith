// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Menu as AppMenu } from 'obsidian';
import { Menu, MenuItem, Notice } from '../test/obsidian-stub';
import { triggerMenu, unboundReason } from './trigger-menu';
import { TriggerContext } from './trigger-context';

/*
 * The header action's menu (`docs/features/placed-trigger-buttons.md`
 * § The menu), read without standing up a sheet view.
 */

/**
 * The stub's menu, whose items and settings a test can read: `triggerMenu`
 * returns the app's type, and under vitest the instance is the stub's.
 */
const stub = (menu: AppMenu): Menu => menu as unknown as Menu;

function context(declared: string[], bound: string[], pressed: string[] = []): TriggerContext {
	return {
		declared,
		binds: (name) => bound.includes(name),
		press: (name) => void pressed.push(name),
	};
}

const items = (menu: AppMenu): MenuItem[] => stub(menu).items;
const title = (item: MenuItem): string =>
	item.dom.querySelector('.menu-item-title')?.textContent ?? '';

describe('the trigger menu', () => {
	it('opts out of icons and of a native menu', () => {
		const menu = stub(triggerMenu(context(['Long rest'], ['Long rest'])));
		expect(menu.dom.classList.contains('mod-no-icon')).toBe(true);
		expect(menu.useNativeMenu).toBe(false);
	});

	it('lists one item per declared trigger, in order', () => {
		const menu = triggerMenu(context(['Short rest', 'Long rest', 'Dawn'], ['Short rest', 'Long rest', 'Dawn']));
		expect(items(menu).map(title)).toEqual(['Short rest', 'Long rest', 'Dawn']);
	});

	it('lists a trigger nothing binds to muted but selectable, with the reason under the name', () => {
		const menu = triggerMenu(context(['Long rest', 'Unbound'], ['Long rest']));
		const [bound, unbound] = items(menu);
		// Selectable, so the app's menu reaches it from the keyboard.
		expect([bound!.disabled, unbound!.disabled]).toEqual([false, false]);
		expect(unbound!.dom.classList.contains('is-disabled')).toBe(false);
		const spans = Array.from(unbound!.dom.querySelectorAll('.menu-item-title > span')).map((span) => [
			span.className,
			span.textContent,
		]);
		expect(spans).toEqual([
			['sheetsmith-trigger-name', 'Unbound'],
			['sheetsmith-trigger-reason', unboundReason('Unbound')],
		]);
		expect(unboundReason('Unbound')).toBe('Nothing on this sheet resets on Unbound.');
		// A bound trigger's title is its plain name: no span to mute.
		expect(bound!.dom.querySelector('.sheetsmith-trigger-name')).toBeNull();
	});

	it('presses a bound item by its name, and says an unbound one\'s reason without pressing', () => {
		Notice.messages = [];
		const pressed: string[] = [];
		const menu = triggerMenu(context(['Long rest', 'Unbound'], ['Long rest'], pressed));
		menu.showAtPosition({ x: 0, y: 0 });
		const [, unbound] = items(menu);
		unbound!.dom.click();
		expect(pressed).toEqual([]);
		expect(Notice.messages).toEqual(['Nothing on this sheet resets on Unbound.']);
		const again = triggerMenu(context(['Long rest', 'Unbound'], ['Long rest'], pressed));
		again.showAtPosition({ x: 0, y: 0 });
		items(again)[0]!.dom.click();
		expect(pressed).toEqual(['Long rest']);
	});

	it('holds no items for a layout declaring none', () => {
		expect(items(triggerMenu(context([], [])))).toHaveLength(0);
	});
});
