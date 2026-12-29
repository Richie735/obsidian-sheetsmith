// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMBERFALL_FILES } from '../test/compendium-example';
import { chooseFile, EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { SPELLS, textOf } from '../test/import-example';
import { Notice } from '../test/obsidian-stub';
import { showFile } from '../test/workspace';

/*
 * The way back in the head of every page (`docs/features/compendium-editor-layout.md`,
 * **A new entry, and Save**), the four included that are no form.
 */

const back = (tab: EditorTab): HTMLElement | null => tab.page().querySelector<HTMLElement>('.sheetsmith-compendium-editor-head > [data-key="back"]');

/** Each page there is, what opens it, and what its way back is called on a wide tab and on a narrow one. */
const PAGES: [name: string, open: (tab: EditorTab) => Promise<unknown>, wide: string, narrow: string][] = [
	['an entry', (tab) => tab.open({ entry: 'my-table/long-tide-step' }), 'Back to spells', 'Back to spells'],
	['an entry to read', (tab) => tab.open({ entry: 'core-rules/ember-lash' }), 'Back to spells', 'Back to spells'],
	['a new entry', (tab) => tab.open({ write: { kind: 'knack', name: '' } }), 'Back to knacks', 'Back to knacks'],
	['a kind', (tab) => tab.open({ kind: 'knack' }), 'Back to knacks', 'Back to knacks'],
	['a new kind', (tab) => tab.press('Add kind'), 'Back to spells', 'Back to kinds'],
	['Game settings', (tab) => tab.choose('Game settings'), 'Back to spells', 'Back to kinds'],
	['a new game', (tab) => tab.choose('New game'), 'Back to spells', 'Back to kinds'],
	['an import', (tab) => tab.choose('Import'), 'Back to spells', 'Back to kinds'],
	['what an import came to', async (tab) => {
		await tab.choose('Import');
		await chooseFile(tab, textOf(SPELLS), 'spells.json');
		await tab.press(Array.from(tab.page().querySelectorAll('button.mod-cta')).at(-1)?.textContent ?? '');
		expect(tab.has('Show the entries')).toBe(true);
	}, 'Back to spells', 'Back to kinds'],
	['a file that is not used', async (tab) => {
		await showFile(tab.view, `${EMBERFALL_PATH}/broken.json`);
		await settled();
	}, 'Back to spells', 'Back to kinds'],
	['a sentence', (tab) => tab.open({ entry: 'my-table/nothing' }), 'Back to spells', 'Back to spells'],
];

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the way back', () => {
	it.each(PAGES)('is first in the head of %s, by a name for each width, and leaves by it', async (_, open, wide, narrow) => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' } });
		await open(tab);
		expect(tab.page().querySelectorAll('[data-key="back"]')).toHaveLength(1);
		expect(tab.page().querySelector('button')).toBe(back(tab));
		expect(tab.button(wide)).toBe(back(tab));
		tab.width(false);
		expect(tab.button(narrow)).toBe(back(tab));
		await tab.press(narrow);
		expect(tab.view.getState()).toMatchObject({ shown: { page: 'none' } });
	});

	it.each(PAGES)('keeps the focus while %s is drawn again', async (_, open) => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' } });
		await open(tab);
		back(tab)?.focus();
		await tab.app.vault.modify(tab.file('core-rules.json'), `${await tab.text('core-rules.json')} `);
		await settled();
		expect(document.activeElement).toBe(back(tab));
	});

	it('is not lost by a form that is drawn again', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.open({ kind: 'knack' });
		back(tab)?.focus();
		const text = await tab.text('system.json');
		await tab.app.vault.modify(tab.file('system.json'), text.replace('"Rank"', '"Standing"'));
		await settled();
		expect(tab.control('kind-rank-name').value).toBe('Standing');
		expect(document.activeElement).toBe(back(tab));
	});

	it('is to the game where that has no kinds', async () => {
		const tab = await openEditorTab({ files: { 'system.json': { system: { id: 'emberfall', name: 'Emberfall' }, kinds: [] } } });
		await tab.press('Add kind');
		tab.width(false);
		await tab.press('Back to Emberfall');
		expect(document.activeElement).toBe(tab.button('Add kind'));
	});
});
