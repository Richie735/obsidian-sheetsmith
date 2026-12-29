/*
 * Where the app's menu opens from the button that opens it: at the pointer, or
 * under the button for a press from the keyboard, which has no place of its own.
 *
 * The menu is whoever fills it's. Which files may is held by
 * `components/isolation.test.ts`, and this one only takes the type.
 */

import type { Menu } from 'obsidian';

export function showMenuFrom(menu: Menu, event: MouseEvent, button: HTMLElement): void {
	if (event.detail !== 0) {
		menu.showAtMouseEvent(event);
		return;
	}
	const { left, bottom } = button.getBoundingClientRect();
	menu.showAtPosition({ x: left, y: bottom }, button.ownerDocument);
}
