// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { chooseFile, countWrites, EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { Notice } from '../test/obsidian-stub';

/*
 * **Save** in the head of a form (`docs/features/compendium-editor-layout.md`, **A
 * new entry, and Save**): muted while there is nothing to save, and never
 * `disabled`, so that a press still says why and a save keeps the focus.
 */

const muted = (tab: EditorTab): boolean => tab.button('Save').getAttribute('aria-disabled') === 'true';

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('Save', () => {
	it.each<[string, (tab: EditorTab) => Promise<void>, string]>([
		['a saved entry', (tab) => tab.open({ entry: 'my-table/salt-oath' }), 'field-rank'],
		['a saved kind', (tab) => tab.open({ kind: 'spell' }), 'name'],
		['a game\'s name', (tab) => tab.choose('Game settings'), 'name'],
		['a new entry', (tab) => tab.press('New spell'), 'name'],
		['a new kind', (tab) => tab.press('Add kind'), 'name'],
		['a new game', (tab) => tab.choose('New game'), 'name'],
	])('is muted for %s until something is typed, and again once that is taken back', async (_, open, key) => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await open(tab);
		expect(muted(tab)).toBe(true);
		expect(tab.button('Save').disabled).toBe(false);
		const was = tab.control(key).value;
		tab.type(key, '7');
		expect(muted(tab)).toBe(false);
		tab.type(key, was);
		expect(muted(tab)).toBe(true);
	});

	it('keeps the focus after it saved, muted again', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		await tab.press('Save');
		expect(muted(tab)).toBe(true);
		expect(document.activeElement).toBe(tab.button('Save'));
	});

	it('has something to save in a copy, in a name carried from the search and in a value that was converted', async () => {
		const [, oath] = MY_TABLE.entries;
		const text = { ...MY_TABLE, entries: [{ ...oath, fields: { rank: '2' } }] };
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'homebrew/my-table.json': text } });
		await tab.open({ entry: 'core-rules/ember-lash' });
		await tab.press('Edit a copy');
		expect(muted(tab)).toBe(false);
		await tab.open({ write: { kind: 'spell', name: 'Moonrise' } });
		expect(muted(tab)).toBe(false);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.page().textContent).toContain('Not saved');
		expect(muted(tab)).toBe(false);
	});

	it('marks the name of something new with nothing typed, and says there is nothing to save of the rest', async () => {
		const tab = await openEditorTab();
		const writes = countWrites(tab.app);
		await tab.press('New spell');
		await tab.press('Save');
		expect(document.activeElement).toBe(tab.control('name'));
		expect(tab.control('name').getAttribute('aria-invalid')).toBe('true');
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Save');
		await new Promise((resolve) => window.setTimeout(resolve, 60));
		expect(tab.el.querySelector('[aria-live]')?.textContent).toBe('Nothing has changed, so there is nothing to save.');
		// In sight too, and not a second place that speaks.
		const state = tab.page().querySelector('.sheetsmith-compendium-editor-state');
		expect(state?.textContent).toBe('Nothing has changed, so there is nothing to save.');
		expect([state?.getAttribute('role'), state?.getAttribute('aria-live')]).toEqual([null, null]);
		tab.type('field-rank', '7');
		expect(state?.textContent).toBe('Not saved, kept on this device');
		tab.type('field-rank', '1');
		await tab.press('Discard');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-state')?.textContent).toBe('Saved in homebrew/my-table.json');
		expect(writes).toEqual([]);
	});
});

describe('the head', () => {
	const lacks = (tab: EditorTab): [boolean, boolean] => {
		const head = tab.page().querySelector('.sheetsmith-compendium-editor-head');
		return [head?.classList.contains('sheetsmith-compendium-editor-no-save') === true, head?.classList.contains('sheetsmith-compendium-editor-one-line') === true];
	};

	it('keeps no room for a button or a state that is not there', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(lacks(tab)).toEqual([false, false]);
		await tab.choose('Game settings');
		expect(lacks(tab)).toEqual([true, true]);
		await tab.choose('Import');
		expect(lacks(tab)).toEqual([true, true]);
		expect(tab.has('Cancel')).toBe(true);
		await chooseFile(tab, JSON.stringify({ a: [{ name: 'A' }, { name: 'B' }], b: [{ name: 'C' }, { name: 'D' }] }), 'two.json');
		// What the file holds is said, and which list is still to be chosen.
		expect(lacks(tab)).toEqual([true, false]);
	});
});

describe('a new entry', () => {
	it('asks for its name, then the kind\'s fields and its modifiers, and says at the end where it is saved', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		const keys = Array.from(tab.page().querySelectorAll<HTMLElement>('[data-field]')).map((one) => one.dataset.field);
		expect(keys.slice(0, 7)).toEqual(['name', 'field-level', 'field-casting', 'field-range', 'field-paths', 'field-text', 'field-stronger']);
		const controls = Array.from(tab.page().querySelectorAll('textarea, select'));
		expect(controls[1]).toBe(tab.control('field-level'));
		const saves = tab.page().querySelector('.sheetsmith-compendium-editor-saves-to');
		expect(saves?.textContent).toBe('Saves to My table (homebrew/my-table.json)Change');
		expect(controls.every((one) => one.compareDocumentPosition(saves!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
	});
});
