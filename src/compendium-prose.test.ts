// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { App, Component, MarkdownRenderer } from './test/obsidian-stub';
import { changeNotes, drawInertProse, drawSaid } from './compendium-prose';
import { safeText } from './parse/safe-text';
import { NO_CHANGES } from './parse/safe-text-changes';
import { STRAY_NOTES, STRAY_TEXT } from './test/entry-text-forms';
import type { App as RealApp, Component as RealComponent } from 'obsidian';

const draw = (text: string, into: HTMLElement): Promise<void> =>
	drawInertProse(new App() as unknown as RealApp, safeText(text), into, new Component() as unknown as RealComponent);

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

it('says each change once for one and once for more, in one order', () => {
	expect(changeNotes(safeText(STRAY_TEXT).changes)).toEqual(STRAY_NOTES);
	const two = Object.fromEntries(Object.keys(NO_CHANGES).map((key) => [key, 2])) as unknown as typeof NO_CHANGES;
	expect(changeNotes(two)).toEqual([
		'2 code blocks are shown as plain code.',
		'2 inline Dataview scripts will not run.',
		'2 inline Dataview queries will not run.',
		'2 web pictures or embeds are shown as links.',
		'2 pictures or embeds do not show.',
		'2 HTML tags are shown as text.',
		'2 math commands are shown as text.',
		'2 Templater commands will not run.',
	]);
	expect(changeNotes(NO_CHANGES)).toEqual([]);
});

it('draws a list only where there is something to say', () => {
	const into = document.createElement('div');
	drawSaid(into, []);
	expect(into.childElementCount).toBe(0);
	drawSaid(into, ['One.', 'Two.']);
	expect(Array.from(into.querySelectorAll('ul > li')).map((one) => one.textContent)).toEqual(['One.', 'Two.']);
});
