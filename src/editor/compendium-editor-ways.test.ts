// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { EditorTab, openEditorTab, undo, unsavedRows } from '../test/compendium-editor-tab';
import { EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { Notice } from '../test/obsidian-stub';
import { WIDE_FILES } from '../test/wide-compendium';
import { showFile } from '../test/workspace';

/*
 * What going back leads to in the compendium editor, and what it keeps
 * (`docs/features/compendium-editor-layout.md`, **Going back, and where focus goes**).
 */

const entries = (tab: EditorTab): HTMLElement => tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
/** What is shown on a narrow tab: the kinds, the entries or a page. */
const shows = (tab: EditorTab): string => {
	const { classList } = tab.el.querySelector('.sheetsmith-compendium-editor')!;
	if (classList.contains('sheetsmith-compendium-editor-on-page')) return 'page';
	return classList.contains('sheetsmith-compendium-editor-on-entries') ? 'entries' : 'kinds';
};
const select = async (tab: EditorTab, path: string): Promise<void> => {
	await showFile(tab.view, `${EMBERFALL_PATH}/${path}`);
	await settled();
};
const focused = (): string | null | undefined => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('going back from an entry', () => {
	it('is to the row that took its place where it is gone, and Undo opens it again', async () => {
		const tab = await openEditorTab();
		await tab.press('Knacks, 3 entries');
		tab.row('my-table/salt-oath').click();
		await settled();
		await tab.press('Delete');
		expect(document.activeElement).toBe(tab.row('core-rules/ward-training'));
		await undo();
		expect(tab.page().querySelector('h3')?.textContent).toBe('Salt oath');
	});

	it('is to New spell from a new one that is discarded', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Moonrise');
		await tab.press('Discard');
		expect(focused()).toBe('New spell');
		await undo();
		expect(tab.control('name').value).toBe('Moonrise');
	});
});

it('keeps the form of a new entry opened again under Unsaved as its name is emptied', async () => {
	const tab = await openEditorTab();
	await tab.press('New spell');
	tab.type('name', 'Fog');
	await tab.press('Knacks, 3 entries');
	unsavedRows(tab)[0]?.click();
	await settled();
	tab.type('name', '');
	await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, note: 'read again' }));
	await settled();
	expect(tab.control('name').value).toBe('');
	expect(tab.page().textContent).not.toContain('This was saved or discarded.');
	tab.type('name', 'Fog again');
	expect(unsavedRows(tab)).toHaveLength(1);
});

describe('going back from the rest', () => {
	it('is to the button or the row that led there', async () => {
		const tab = await openEditorTab();
		await tab.press('Edit fields');
		await tab.press('Back to spells');
		expect(focused()).toBe('Edit fields');
		await tab.press('Add kind');
		await tab.press('Back to spells');
		expect(focused()).toBe('Add kind');
		await tab.press('Books, 3');
		await tab.press('Back to spells');
		expect(focused()).toBe('Books, 3');
		await tab.choose('Game settings');
		await tab.press('Back to spells');
		expect(tab.el.contains(document.activeElement)).toBe(true);
	});

	it('is to the kinds after a kind is deleted', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'system.json': { ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, { id: 'vow', name: 'Vow', fields: [] }] } }, games: ['emberfall'], wide: false });
		await tab.open({ kind: 'vow' });
		await tab.press('Delete');
		expect(shows(tab)).toBe('kinds');
		expect(focused()).toBe('Spells, 4 entries');
	});
});

describe('on a narrow tab', () => {
	it('shows the kinds, then the entries of one, then an entry, and back by the same', async () => {
		const tab = await openEditorTab({ wide: false });
		expect(shows(tab)).toBe('kinds');
		await tab.press('Knacks, 3 entries');
		expect([shows(tab), focused()]).toEqual(['entries', 'Knacks']);
		tab.row('my-table/salt-oath').click();
		await settled();
		expect([shows(tab), focused()]).toEqual(['page', 'Salt oath']);
		await tab.press('Back to knacks');
		expect(shows(tab)).toBe('entries');
		expect(document.activeElement).toBe(tab.row('my-table/salt-oath'));
		await tab.press('Back to kinds');
		expect([shows(tab), focused()]).toEqual(['kinds', 'Knacks, 3 entries']);
	});

	it('keeps where the entries stood over a look at the kinds, and over a file that is not used', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' }, wide: false });
		await tab.press('Knacks, 3 entries');
		entries(tab).scrollTop = 120;
		await tab.press('Back to kinds');
		// An element that is not displayed loses where it stood.
		entries(tab).scrollTop = 0;
		await tab.press('Knacks, 3 entries');
		expect(entries(tab).scrollTop).toBe(120);
		entries(tab).scrollTop = 140;
		await select(tab, 'broken.json');
		entries(tab).scrollTop = 0;
		await tab.press('Back to kinds');
		await tab.press('Knacks, 3 entries');
		expect(entries(tab).scrollTop).toBe(140);
	});

	it('keeps focus on the heading over the entries as the files are read again', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.press('Knacks, 3 entries');
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, note: 'read again' }));
		await settled();
		expect(document.activeElement).toBe(entries(tab).querySelector('h3'));
	});

	it('starts the search row with the way back, for a kind with no entries too, and a wide one has none', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES, wide: false });
		await tab.press('Vows, 0 entries');
		const row = entries(tab).querySelector('.sheetsmith-compendium-editor-search');
		expect(row?.firstElementChild).toBe(tab.button('Back to kinds'));
		await tab.press('Back to kinds');
		expect(focused()).toBe('Vows, 0 entries');
		tab.width(true);
		expect(tab.has('Back to kinds')).toBe(false);
	});

	it('leads back to the kinds from what is of no kind', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.press('Books, 3');
		await tab.press('Back to kinds');
		expect([shows(tab), focused()]).toEqual(['kinds', 'Books, 3']);
		await tab.choose('Game settings');
		await tab.press('Back to kinds');
		expect(shows(tab)).toBe('kinds');
	});

	it('is told by the stylesheet\'s own property, so a tab made wider draws nothing again', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.open({ entry: 'my-table/salt-oath' });
		const box = tab.control('field-rank');
		tab.width(true);
		expect(tab.control('field-rank')).toBe(box);
		await tab.press('Back to knacks');
		expect(document.activeElement).toBe(tab.row('my-table/salt-oath'));
	});

	it('says in the kinds\' place why there are none', async () => {
		const tab = await openEditorTab({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [] } }, wide: false });
		const side = tab.el.querySelector('.sheetsmith-compendium-editor-side');
		expect([shows(tab), side?.textContent]).toEqual(['kinds', expect.stringContaining('Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.')]);
		await tab.press('Add kind');
		expect(tab.page().querySelector('h3')?.textContent).toBe('New kind');
	});
});

it('says why the files cannot be read at all, and shows no way that needs them', async () => {
	const tab = await openEditorTab();
	tab.plugin.compendiums.list = () => Promise.reject(new Error('EACCES'));
	await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify(CORE_RULES));
	await settled();
	expect(entries(tab).textContent).toBe('The compendium could not be read: EACCES');
});
