// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EditorTab, enter, openEditorTab, unsavedRows } from '../test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES } from '../test/compendium-example';
import { COMPENDIUM_FOLDER, settled } from '../test/emberfall-vault';
import { Menu, Notice } from '../test/obsidian-stub';

/*
 * The top of the left side: which game, and what else can be done with games
 * (`docs/features/compendium-editor-layout.md`, **The left side**).
 */

const games = (tab: EditorTab): HTMLSelectElement => tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!;
const offered = (tab: EditorTab): (string | null)[] => Array.from(games(tab).options).map(({ text }) => text);
const more = (tab: EditorTab): HTMLButtonElement => tab.el.querySelector<HTMLButtonElement>('[data-key="more-options"]')!;
/** What `[...]` lists, a line between two groups of them. */
function menu(tab: EditorTab): string[] {
	more(tab).click();
	const listed = Array.from(Menu.open?.dom.querySelectorAll('.menu-item-title, .menu-separator') ?? []).map((one) => one.textContent || '---');
	Menu.open?.hide();
	return listed;
}
const addGame = async (tab: EditorTab, name: string): Promise<void> => {
	await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/${name}`);
	await tab.app.vault.create(`${COMPENDIUM_FOLDER}/${name}/system.sheetbook`, JSON.stringify({ system: { id: name.toLowerCase(), name }, kinds: [] }));
	await settled();
};

/** A file of the game is written by something else, so all of it is read again. */
const changed = async (tab: EditorTab): Promise<void> => {
	await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, note: 'read again' }));
	await settled();
};

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('More options', () => {
	it('is a menu of what is done with games, named for the open one', async () => {
		const tab = await openEditorTab();
		expect([more(tab).getAttribute('aria-label'), more(tab).getAttribute('aria-haspopup')]).toEqual(['More options for Emberfall', 'menu']);
		expect(menu(tab)).toEqual(['New game', 'Import', '---', 'Game settings']);
	});

	it('leads to what was deleted lately, once something was, at its heading', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Delete');
		expect(menu(tab)).toEqual(['New game', 'Import', '---', 'Game settings', 'Deleted lately']);
		await tab.choose('Deleted lately');
		expect(document.activeElement?.textContent).toBe('Deleted lately');
		expect(tab.has('Put back Salt oath')).toBe(true);
	});

	it('is not there where no game is, whose two ways to begin are buttons', async () => {
		const tab = await openEditorTab({ files: null });
		expect(more(tab)?.closest('.sheetsmith-compendium-editor-no-side') ?? null).not.toBeNull();
		expect([tab.has('New game'), tab.has('Import')]).toEqual([true, true]);
	});
});

describe('the games', () => {
	it('are chosen between, and one that is not there keeps its id', async () => {
		const tab = await openEditorTab();
		await addGame(tab, 'Saltmarsh');
		expect(offered(tab)).toEqual(['Emberfall', 'Saltmarsh']);
		enter(games(tab), 'saltmarsh');
		await settled();
		expect(tab.view.getState()).toEqual({ game: 'saltmarsh', shown: { page: 'none' } });
		await tab.app.vault.delete(tab.app.vault.getFileByPath(`${COMPENDIUM_FOLDER}/Saltmarsh/system.sheetbook`)!);
		await settled();
		expect(offered(tab)).toEqual(['Emberfall', 'saltmarsh']);
		expect(menu(tab)).toEqual(['New game', 'Import']);
	});

	it('hold a new one that is not saved, which is listed under no other', async () => {
		const tab = await openEditorTab();
		await addGame(tab, 'Saltmarsh');
		await tab.choose('New game');
		tab.type('name', 'Salt road');
		expect(offered(tab)).toEqual(['Emberfall', 'Saltmarsh', 'Salt road (not saved)']);
		expect(games(tab).selectedOptions[0]?.text).toBe('Salt road (not saved)');
		// Nothing of another game is under it until it is saved.
		expect(tab.el.querySelectorAll('.sheetsmith-compendium-editor-line-row')).toHaveLength(0);
		for (const game of ['emberfall', 'saltmarsh']) {
			enter(games(tab), game);
			await settled();
			expect(unsavedRows(tab)).toEqual([]);
			expect(offered(tab)).toContain('Salt road (not saved)');
		}
		enter(games(tab), games(tab).options[2]!.value);
		await settled();
		expect(tab.control('name').value).toBe('Salt road');
	});

	it('keep a new one opened again from here as its name is emptied, with its form', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		tab.type('name', 'Salt road');
		enter(games(tab), 'emberfall');
		await settled();
		enter(games(tab), games(tab).options[1]!.value);
		await settled();
		tab.type('name', '');
		await changed(tab);
		expect(offered(tab)).toEqual(['Emberfall', 'Unnamed game (not saved)']);
		tab.type('name', 'Salt');
		expect(offered(tab)).toEqual(['Emberfall', 'Salt (not saved)']);
	});

	it('go back to the one that was open once a new one is discarded', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		tab.type('name', 'Salt road');
		await tab.press('Discard');
		expect(offered(tab)).toEqual(['Emberfall']);
		expect(tab.view.getState()).toMatchObject({ game: 'emberfall', shown: { page: 'none' } });
	});

	it('lead a new one to its first kind once it is saved', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		tab.type('name', 'Salt road');
		await tab.press('Save');
		expect(offered(tab)).toEqual(['Emberfall', 'Salt road']);
		expect(tab.view.getState()).toMatchObject({ game: 'salt-road', shown: { page: 'none' } });
		expect(document.activeElement?.textContent).toBe('Add kind');
	});

	it('list a new one that is not saved in the empty tab, where there is no game to choose', async () => {
		const tab = await openEditorTab({ files: null });
		await tab.press('New game');
		tab.type('name', 'Salt road');
		await tab.press('Back');
		expect(unsavedRows(tab).map((one) => one.textContent)).toEqual(['Salt roadNew game']);
		unsavedRows(tab)[0]?.click();
		await settled();
		expect(tab.control('name').value).toBe('Salt road');
	});
});

it('keeps what was typed in a game\'s name under that game', async () => {
	const tab = await openEditorTab({ files: EMBERFALL_FILES, games: ['emberfall'] });
	await tab.choose('Game settings');
	tab.type('name', 'Embers');
	expect(offered(tab)).toEqual(['Emberfall']);
	expect(unsavedRows(tab).map((one) => one.textContent)).toEqual(['EmbersName of the game']);
});
