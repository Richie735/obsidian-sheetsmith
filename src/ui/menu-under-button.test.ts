// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import type { Menu as AppMenu } from 'obsidian';
import { Menu } from '../test/obsidian-stub';
import { showMenuFrom } from './menu-under-button';

afterEach(() => {
	Menu.open?.hide();
	document.body.replaceChildren();
});

it.each([
	['at the pointer, for a press of one', 1, ['300px', '200px']],
	['under the button, for a press from the keyboard', 0, ['40px', '64px']],
])('opens %s', (_, detail, at) => {
	const button = document.body.createEl('button');
	vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 32, 32, 32));
	const menu = new Menu();
	button.addEventListener('click', (event) => showMenuFrom(menu as unknown as AppMenu, event, button));
	button.dispatchEvent(new MouseEvent('click', { detail, clientX: 300, clientY: 200 }));
	expect([menu.dom.style.left, menu.dom.style.top]).toEqual(at);
});
