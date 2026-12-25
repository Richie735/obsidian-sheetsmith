// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import { CORE_RULES, EMBERFALL_FILES } from '../test/compendium-example';
import { answer, countWrites, EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { Notice } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';

const GAME = 'Emberfall: books and deleted entries';
const box = (tab: EditorTab, name: string): HTMLInputElement =>
	tab.page().querySelector<HTMLInputElement>(`[aria-label="Mine, ${name}"]`)!;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

it('lists each book with its files', async () => {
	const more = { ...CORE_RULES, entries: [{ id: 'more', kind: 'spell', name: 'More' }] };
	const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules-more.json': more } });
	await tab.press(GAME);
	const books = Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-books > li')).map((one) =>
		Array.from(one.querySelectorAll('.sheetsmith-compendium-editor-row-text > *')).map((part) => part.textContent),
	);
	expect(books).toContainEqual(['Core rules', 'core-rules-more.json', 'core-rules.json']);
	expect(books).toContainEqual(['My table', 'homebrew/my-table.json']);
	expect(box(tab, 'My table').checked).toBe(true);
	expect(box(tab, 'Core rules').checked).toBe(false);
});

it('marks a book once the question is answered, takes it back at once, and writes no file', async () => {
	const tab = await openEditorTab();
	const writes = countWrites(tab.app);
	await tab.press(GAME);
	box(tab, 'Core rules').click();
	await settled();
	expect(document.querySelector('.modal')?.textContent).toContain(
		'Mark Core rules as yours? Saving an entry then changes its file. If someone else sends you a newer copy of that file, replacing it loses what you changed.',
	);
	await answer('Cancel');
	expect(box(tab, 'Core rules').checked).toBe(false);
	box(tab, 'Core rules').click();
	await settled();
	await answer('Mark as mine');
	expect(box(tab, 'Core rules').checked).toBe(true);
	expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table', 'emberfall/core-rules']);
	box(tab, 'Core rules').click();
	await settled();
	expect(box(tab, 'Core rules').checked).toBe(false);
	expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
	expect(writes).toEqual([]);
});

it('keeps what was deleted lately over a restart', async () => {
	const tab = await openEditorTab();
	const before = await tab.text('homebrew/my-table.json');
	await tab.open({ entry: 'my-table/salt-oath' });
	await tab.press('Delete');
	tab.plugin.compendiumDrafts.flush();

	const plugin = fakePlugin(tab.app);
	plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(tab.app));
	const again = await openEditorTab({ app: tab.app, files: null, plugin });
	await again.press(GAME);
	expect(again.page().textContent).toContain('My table, homebrew/my-table.json');
	await again.press('Put back Salt oath');
	expect(await again.text('homebrew/my-table.json')).toBe(before);
});
