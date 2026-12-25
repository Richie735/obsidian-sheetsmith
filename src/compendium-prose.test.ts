// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { App, Component, MarkdownRenderer } from './test/obsidian-stub';
import { drawInertProse } from './compendium-prose';
import type { App as RealApp, Component as RealComponent } from 'obsidian';

const draw = (text: string, into: HTMLElement): Promise<void> =>
	drawInertProse(new App() as unknown as RealApp, text, into, new Component() as unknown as RealComponent);

it('keeps a link in the text from leading anywhere, and leaves another press alone', async () => {
	const into = document.createElement('div');
	document.body.append(into);
	await draw('Mist gathers.', into);
	expect(into.textContent).toBe('Mist gathers.');
	const link = into.createEl('a', { cls: 'internal-link', text: 'Fog' });
	const press = (on: HTMLElement): boolean => {
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		on.dispatchEvent(click);
		return click.defaultPrevented;
	};
	expect(press(link)).toBe(true);
	expect(press(into)).toBe(false);
});

it('shows the text as written where it cannot be drawn', async () => {
	const into = document.createElement('div');
	MarkdownRenderer.failNextRender = true;
	await draw('**Mist** gathers.', into);
	expect(into.textContent).toBe('**Mist** gathers.');
});
