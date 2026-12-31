// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT } from '../en';
import { character } from '../test/compendium-sheet';
import { chooseFile, EditorTab, enter, openEditorTab, restarted, tick, unsavedRows } from '../test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, openEmberfall, OpenedSheet, settled, writeCompendium } from '../test/emberfall-vault';
import { SPELLS, textOf } from '../test/import-example';
import { App, Notice, Scope, WorkspaceLeaf } from '../test/obsidian-stub';
import { commandOf, loadPlugin, pressCommand } from '../test/plugin-shell';
import { OPENS_RECORD_ATTRIBUTE, OPENS_TIE_ATTRIBUTE } from '../types';
import { CompendiumEditorView, openCompendiumEditor, VIEW_TYPE_COMPENDIUM_EDITOR } from './compendium-editor-view';
import { showFile } from '../test/workspace';
import { SheetView } from './sheet-view';
import { VIEW_TYPE_SHEET } from './sheet-view-type';
import { sortStoreFor } from './sort-store';

/*
 * The editor's tab as the workspace holds it: opened from a picker on a real
 * sheet, and back to it (`docs/features/compendium-entry-editor.md`, **Q3**).
 */

beforeEach(() => {
	document.body.replaceChildren();
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => void vi.restoreAllMocks());

interface Opened {
	sheet: OpenedSheet;
	leaf: WorkspaceLeaf;
	editor: () => CompendiumEditorView;
	button: (words: string) => HTMLButtonElement | undefined;
}

/** A sheet open, with a workspace that swaps views in as the app does. */
async function opened(note = character('\n## Spells\n\n### Ember lash\n\nBurns.\n')): Promise<Opened> {
	const sheet = await openEmberfall(note);
	const { app, plugin } = sheet;
	app.workspace.swapsViews = true;
	app.viewRegistry.viewByType[VIEW_TYPE_COMPENDIUM_EDITOR] = (leaf) => new CompendiumEditorView(leaf as never, plugin) as never;
	app.viewRegistry.viewByType[VIEW_TYPE_SHEET] = (leaf) => new SheetView(leaf as never, plugin) as never;
	plugin.settings.ownBooks = ['emberfall/my-table'];
	const [leaf] = app.workspace.leaves;
	if (leaf === undefined) throw new Error('no sheet');
	await app.workspace.revealLeaf(leaf);
	const editor = (): CompendiumEditorView => {
		const [found] = app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR);
		if (found === undefined) throw new Error('no editor');
		return found.view as unknown as CompendiumEditorView;
	};
	return {
		sheet,
		leaf,
		editor,
		button: (words) => Array.from(editor().contentEl.querySelectorAll('button')).find((one) => one.textContent === words),
	};
}

/** Open the user's version of Tide step from the picker of the Spells list. */
async function fromPicker(on: Opened): Promise<void> {
	on.sheet.section('spells').querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
	await settled();
	const row = Array.from(document.querySelectorAll<HTMLElement>('.sheetsmith-compendium-picker-row')).find((one) =>
		one.textContent?.includes('Tide step, the long way'),
	);
	row?.querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-open')?.click();
	document.querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-edit')?.click();
	await settled();
}

describe('opened from the line of a picked record', () => {
	const record = (name: string, tie: string): string => `\n### ${name}\n\n\`\`\`sheet\nCompendium entry: ${tie}\n\`\`\`\n`;
	const lines = (sheet: OpenedSheet): HTMLButtonElement[] => Array.from(sheet.section('spells').querySelectorAll<HTMLButtonElement>('.sheetsmith-record-source-open'));
	const disclose = async (sheet: OpenedSheet): Promise<void> => {
		for (const one of Array.from(sheet.section('spells').querySelectorAll<HTMLButtonElement>('.sheetsmith-record-disclosure'))) one.click();
		await settled();
	};
	const go = async (on: Opened, at: number): Promise<void> => {
		lines(on.sheet)[at]?.click();
		await settled();
	};
	const back = async (on: Opened): Promise<void> => {
		on.button('Back to Mira')?.click();
		await settled();
	};
	const NOTE = character(`\n## Spells\n${record('First', 'core-rules/ember-lash')}${record('Second', 'core-rules/ember-lash')}${record('Third', 'core-rules/tide-step')}`);

	it('shows the entry, and goes back to the line of the very record, with the note as it was', async () => {
		const on = await opened(NOTE);
		await disclose(on.sheet);
		for (const at of [1, 0, 2]) {
			await go(on, at);
			expect(on.editor().contentEl.querySelector('.sheetsmith-compendium-editor-beside h3')?.textContent).toBe(at === 2 ? 'Tide step' : 'Ember lash');
			await back(on);
			expect(lines(on.sheet).indexOf(document.activeElement as HTMLButtonElement)).toBe(at);
		}
		expect(on.sheet.text()).toBe(NOTE);
	});

	it('goes to the first line of the same entry where another record has the place, and to the pick button with none', async () => {
		const on = await opened(NOTE);
		await disclose(on.sheet);
		await go(on, 1);
		const [, second, third] = lines(on.sheet);
		// As a list that was drawn anew since has them.
		second!.setAttribute(OPENS_TIE_ATTRIBUTE, 'core-rules/tide-step');
		await back(on);
		expect(document.activeElement).toBe(lines(on.sheet)[0]);
		await go(on, 2);
		third!.hidden = second!.hidden = true;
		await back(on);
		expect(document.activeElement).toBe(on.sheet.section('spells').querySelector('.sheetsmith-record-pick'));
	});

	it('finds the record by its place in the note where the list is sorted', async () => {
		const on = await opened(NOTE);
		sortStoreFor(on.sheet.app).contextFor('Emberfall', 'spells', () => ['spells']).onSort?.([{ by: '', dir: 'desc' }]);
		// Drawn again, as an edit does.
		on.sheet.view.setViewData(`${NOTE}\n`, false);
		await settled();
		await disclose(on.sheet);
		expect(lines(on.sheet).map((one) => one.getAttribute(OPENS_RECORD_ATTRIBUTE))).toEqual(['2', '1', '0']);
		for (const at of [1, 2]) {
			await go(on, at);
			await back(on);
			expect(lines(on.sheet).indexOf(document.activeElement as HTMLButtonElement)).toBe(at);
		}
	});

	it('keeps the record out of what the tab remembers', async () => {
		const on = await opened(NOTE);
		await disclose(on.sheet);
		await go(on, 1);
		expect(on.editor().getState().back).toEqual({ note: 'Mira.md', component: 'spells' });
	});
});

describe('opened from a picker', () => {
	it('leaves the sheet\'s tab as it was, then and after a save, and shows it again', async () => {
		const on = await opened();
		const { sheet, leaf } = on;
		const asked = leaf.viewStates.length;
		const list = sheet.section('spells');
		await fromPicker(on);
		const box = on.editor().contentEl.querySelector<HTMLTextAreaElement>('[data-field="field-range"] textarea')!;
		enter(box, '45 paces');
		on.button('Save')?.click();
		await settled();
		expect(await sheet.app.vault.read(sheet.app.vault.getFileByPath('Sheetsmith compendiums/Emberfall/homebrew/my-table.json')!)).toContain('45 paces');
		expect(leaf.viewStates).toHaveLength(asked);
		// The very elements: a sheet drawn again has others.
		expect(sheet.section('spells')).toBe(list);
		expect(sheet.app.workspace.activeLeaf).not.toBe(leaf);

		on.button('Back to Mira')?.click();
		await settled();
		expect(sheet.app.workspace.activeLeaf).toBe(leaf);
		expect(document.activeElement).toBe(list.querySelector('.sheetsmith-record-pick'));
		expect(leaf.viewStates).toHaveLength(asked);
		// The editor stays open, and nothing asked.
		expect(on.editor()).toBeDefined();
		expect(document.querySelector('.modal')).toBeNull();
	});

	it('opens the note in a new tab where that tab is gone or shows another', async () => {
		const on = await opened();
		const { app, file } = on.sheet;
		await fromPicker(on);
		app.workspace.leaves = app.workspace.leaves.filter((leaf) => leaf !== on.leaf);
		const back = async (): Promise<unknown> => {
			on.button('Back to Mira')?.click();
			await settled();
			return app.workspace.leaves.at(-1)?.viewStates;
		};
		expect(await back()).toEqual([{ type: 'markdown', state: { file: file.path } }]);
		expect(app.workspace.activeLeaf).toBe(app.workspace.leaves.at(-1));

		const other = await app.vault.create('Other.md', character());
		await on.leaf.setViewState({ type: VIEW_TYPE_SHEET, state: { file: other.path } });
		app.workspace.leaves = [on.leaf, ...app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR)];
		expect(await back()).toEqual([{ type: 'markdown', state: { file: file.path } }]);
	});

	it('follows a rename, and goes with a deleted note', async () => {
		const on = await opened();
		const { app, file } = on.sheet;
		await fromPicker(on);
		await app.vault.rename(file, 'Aramil.md');
		expect(on.button('Back to Mira')).toBeUndefined();
		expect(on.button('Back to Aramil')).toBeDefined();
		await app.vault.delete(file);
		expect(on.button('Back to Aramil')).toBeUndefined();
	});

	it('uses the editor that is open, and keeps what was unsaved in it', async () => {
		const on = await opened();
		await openCompendiumEditor(on.sheet.plugin, { game: 'emberfall', entry: 'my-table/salt-oath' });
		await settled();
		enter(on.editor().contentEl.querySelector<HTMLTextAreaElement>('[data-field="field-rank"] textarea')!, '3');
		await fromPicker(on);
		expect(on.sheet.app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR)).toHaveLength(1);
		expect(on.editor().contentEl.textContent).toContain('my-table/long-tide-step');
		expect(on.sheet.plugin.compendiumDrafts.of('emberfall')).toHaveLength(1);
	});

	it('remembers the way back, its game and its page over a restart', async () => {
		const on = await opened();
		await fromPicker(on);
		const state = on.editor().getState();
		expect(JSON.parse(JSON.stringify(state))).toEqual({
			game: 'emberfall',
			shown: { page: 'entry', tie: 'my-table/long-tide-step' },
			kind: 'spell',
			back: { note: 'Mira.md', component: 'spells' },
		});
		const again = on.sheet.app.workspace.getLeaf(true);
		await again.setViewState({ type: VIEW_TYPE_COMPENDIUM_EDITOR, state: JSON.parse(JSON.stringify(state)) as Record<string, unknown> });
		await settled();
		const view = again.view as unknown as CompendiumEditorView;
		expect(view.contentEl.textContent).toContain('Back to Mira');
		expect(view.contentEl.textContent).toContain('my-table/long-tide-step');
	});
});

describe('opened by its command', () => {
	it('starts from settings of a version that knew no games of one\'s own, and remembers a kind\'s page', async () => {
		const app = new App();
		await writeCompendium(app);
		const plugin = await loadPlugin(app, { ownBooks: ['emberfall/my-table'] });
		expect(plugin.settings).toMatchObject({ ownBooks: ['emberfall/my-table'], ownGames: [] });
		expect((await loadPlugin(new App(), { ownGames: 'emberfall' })).settings.ownGames).toEqual([]);
		app.workspace.swapsViews = true;
		await openCompendiumEditor(plugin, { game: 'emberfall', kind: 'knack' });
		await settled();
		const [leaf] = app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR);
		const view = leaf?.view as unknown as CompendiumEditorView;
		const state = view.getState();
		expect(state).toMatchObject({ game: 'emberfall', shown: { page: 'kind', id: 'knack' } });
		await view.setState({ ...state, shown: { page: 'none' } }, { history: false });
		await view.setState(state, { history: false });
		await settled();
		expect(view.contentEl.querySelector('.sheetsmith-compendium-editor-beside h3')?.textContent).toBe('Knack');
	});

	it('has no way back, and saves by a command only while a form is open', async () => {
		const app = new App();
		await writeCompendium(app);
		const plugin = await loadPlugin(app, { ownBooks: ['emberfall/my-table'] });
		app.workspace.swapsViews = true;
		for (const id of ['open-compendium-editor', 'save-in-compendium-editor']) {
			expect(commandOf(plugin, id)).not.toHaveProperty('hotkeys');
		}
		await commandOf(plugin, 'open-compendium-editor').callback?.();
		await settled();
		const [leaf] = app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR);
		const view = leaf?.view as unknown as CompendiumEditorView;
		expect(view.contentEl.querySelector<HTMLElement>('.sheetsmith-compendium-editor-back-to')?.hidden).toBe(true);
		expect(view.contentEl.querySelector('[data-key="kind spell"]')?.getAttribute('aria-label')).toBe('Spells, 4 entries');
		expect(pressCommand(plugin, 'save-in-compendium-editor', true)).toBe(false);
		await view.show({ game: 'emberfall', entry: 'my-table/salt-oath' }, null);
		await settled();
		enter(view.contentEl.querySelector<HTMLTextAreaElement>('[data-field="field-rank"] textarea')!, '3');
		expect(pressCommand(plugin, 'save-in-compendium-editor', true)).toBe(true);
		pressCommand(plugin, 'save-in-compendium-editor');
		await settled();
		expect(view.contentEl.textContent).toContain('Saved in homebrew/my-table.json');
	});

	it('leaves a tab that is open already as it is', async () => {
		const app = new App();
		await writeCompendium(app);
		// Before Emberfall in the menu, so that is not what a tab begins on.
		await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Ashfall`);
		await app.vault.create(`${COMPENDIUM_FOLDER}/Ashfall/system.json`, JSON.stringify({ system: { id: 'ashfall', name: 'Ashfall' }, kinds: [] }));
		const plugin = await loadPlugin(app);
		app.workspace.swapsViews = true;
		const run = async (): Promise<HTMLElement> => {
			await commandOf(plugin, 'open-compendium-editor').callback?.();
			await settled();
			const leaves = app.workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR);
			expect(leaves).toHaveLength(1);
			return (leaves[0]?.view as unknown as CompendiumEditorView).contentEl;
		};
		const el = await run();
		const game = (): HTMLSelectElement => el.querySelector<HTMLSelectElement>('.sheetsmith-compendium-editor-game select')!;
		const search = (): HTMLInputElement => el.querySelector<HTMLInputElement>('[data-key="search"]')!;
		const rows = (): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-entry'));
		expect(game().selectedOptions[0]?.textContent).toBe('Ashfall');
		enter(game(), 'emberfall');
		await settled();
		el.querySelector<HTMLElement>('[data-key="kind knack"]')?.click();
		await settled();
		const every = rows().length;
		enter(search(), 'salt');
		await settled();
		const [box, found] = [search(), rows()];
		expect(found.map((one) => one.textContent)).toEqual(['Salt oath']);
		expect(every).toBeGreaterThan(1);

		expect(await run()).toBe(el);
		expect(game().selectedOptions[0]?.textContent).toBe('Emberfall');
		expect(el.querySelector('[data-key^="kind "][aria-current]')?.getAttribute('data-key')).toBe('kind knack');
		// The very elements: a table drawn again has others.
		expect(search()).toBe(box);
		expect(box.value).toBe('salt');
		expect(rows()).toEqual(found);
		expect(rows()[0]).toBe(found[0]);
	});
});

describe('the books the table is of, over a restart', () => {
	/** What it is set to, or its words where that is nothing. */
	const words = (tab: EditorTab): string | null | undefined => {
		const button = tab.el.querySelector('[data-key="filter /book"]');
		return button?.getAttribute('aria-label') ?? button?.textContent;
	};
	const again = async (from: EditorTab, state: Record<string, unknown>): Promise<EditorTab> => {
		const tab = await restarted(from);
		await tab.view.setState(JSON.parse(JSON.stringify(state)), { history: false });
		await settled();
		return tab;
	};

	it('are one by itself, as it always was, or a list, and the fields start over', async () => {
		const tab = await openEditorTab();
		expect(tab.view.getState()).not.toHaveProperty('book');
		tick(tab, '/book', 'My table');
		tick(tab, 'level', '2');
		expect(tab.view.getState()).toMatchObject({ book: 'my-table' });
		const one = await again(tab, tab.view.getState());
		expect([words(one), one.el.querySelector('[data-key="filter level"]')?.textContent]).toEqual(['Book: My table', 'Level']);
		tick(one, '/book', 'Core rules, revised');
		expect(one.view.getState()).toMatchObject({ book: ['core-revised', 'my-table'] });
		expect(words(await again(one, one.view.getState()))).toBe('Book: Core rules, revised, My table');
	});

	it('are all that is kept: the search, the sort and Show start over', async () => {
		const tab = await openEditorTab();
		const line = ({ el }: EditorTab): string | null | undefined => el.querySelector('.sheetsmith-compendium-editor-shows')?.textContent;
		const sorted = ({ el }: EditorTab): (string | null | undefined)[] => Array.from(el.querySelectorAll('thead [aria-sort]'), (one) => one.querySelector('[data-key]')?.getAttribute('data-key'));
		const first = [line(tab), sorted(tab)];
		await tab.press('Show replaced entries');
		tab.el.querySelector<HTMLElement>('[data-key="sort level"]')?.click();
		enter(tab.el.querySelector<HTMLInputElement>('[data-key="search"]')!, 'tide');
		expect([line(tab), sorted(tab)]).not.toEqual(first);
		const over = await again(tab, tab.view.getState());
		expect([line(over), sorted(over), over.el.querySelector<HTMLInputElement>('[data-key="search"]')?.value]).toEqual([...first, '']);
	});

	it('leave out one that is gone, and what is no book', async () => {
		const tab = await openEditorTab();
		await tab.view.setState({ ...tab.view.getState(), book: ['my-table', 'burned', 7, null] }, { history: false });
		expect(words(tab)).toBe('Book: My table');
		await tab.view.setState({ ...tab.view.getState(), book: 7 }, { history: false });
		expect(words(tab)).toBe('Book');
	});
});

it('takes Mod+S before the app does', async () => {
	const on = await opened();
	await openCompendiumEditor(on.sheet.plugin, { game: 'emberfall', entry: 'my-table/salt-oath' });
	await settled();
	enter(on.editor().contentEl.querySelector<HTMLTextAreaElement>('[data-field="field-rank"] textarea')!, '3');
	const scope = on.editor().scope as unknown as Scope;
	expect(scope.press(['Mod'], 's')).toBe(true);
	await settled();
	expect(on.editor().contentEl.textContent).toContain('Saved in homebrew/my-table.json');
});

describe('handed a file that was selected', () => {
	const LISTED = '.sheetsmith-compendium-editor-entries';
	const title = (tab: EditorTab): string | null | undefined => tab.page().querySelector('h3')?.textContent;
	const unsaved = (tab: EditorTab): (string | null)[] => unsavedRows(tab).map((one) => one.textContent);
	const select = async (tab: EditorTab, path: string): Promise<void> => {
		await showFile(tab.view, path);
		await settled();
	};
	const FILES = {
		...EMBERFALL_FILES,
		'empty.sheetbook': { book: { id: 'empty', name: 'Empty' }, entries: [] },
		'broken.sheetbook': JSON.stringify({ book: { id: 'late', name: 'Late' }, entries: [] }).slice(0, -1),
		'core-rules.sheetbook': CORE_RULES,
		'homebrew/my-table 1.sheetbook': MY_TABLE,
	};
	const TO_FIX = 'Use a text editor. Sheetsmith does not change a file it cannot read.';
	const OUTSIDE = `Sheetsmith does not read this file, because it is not in a game's folder in "${COMPENDIUM_FOLDER}". Move it into its game's folder there.`;

	/** The editor on a game, with text typed in an entry and somewhere to select everything the table names. */
	async function typed(): Promise<EditorTab> {
		const tab = await openEditorTab({ files: FILES });
		await tab.app.vault.create('loose.sheetbook', JSON.stringify(MY_TABLE));
		await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/Bare`);
		await tab.app.vault.create(`${COMPENDIUM_FOLDER}/Bare/book.sheetbook`, JSON.stringify(MY_TABLE));
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		return tab;
	}

	it.each<[string, string, (tab: EditorTab) => void]>([
		['the game\'s kinds for its own file', `${EMBERFALL_PATH}/system.json`, (tab) => {
			expect(tab.view.getState()).toEqual({ game: 'emberfall', shown: { page: 'none' } });
			expect(tab.el.querySelector(LISTED)?.textContent).toContain('Cinder lash');
		}],
		['a book with no entries as one that has none', `${EMBERFALL_PATH}/empty.sheetbook`, (tab) => {
			expect(tab.view.getState()).toMatchObject({ openBook: { id: 'empty' }, entries: true });
			expect(tab.el.querySelector(LISTED)?.textContent).toContain('Empty has no entries yet.');
		}],
		['the page of a book, on its first tab', `${EMBERFALL_PATH}/homebrew/my-table.json`, (tab) => {
			expect(tab.view.getState()).toMatchObject({ game: 'emberfall', shown: { page: 'none' }, openBook: { id: 'my-table', kind: 'spell' } });
			expect(tab.view.getState()).not.toHaveProperty('file');
			expect(tab.el.querySelector(LISTED)?.textContent).toContain('Tide step, the long way');
			expect(tab.el.querySelector(LISTED)?.textContent).not.toContain('Ember lash');
		}],
		['why one cannot be read, titled with its path in the game\'s folder', `${EMBERFALL_PATH}/broken.sheetbook`, (tab) => {
			expect(title(tab)).toBe('broken.sheetbook');
			expect(tab.page().textContent).toContain('It is not valid JSON');
			expect(tab.page().textContent).toContain(TO_FIX);
		}],
		['where to put one outside the folder', 'loose.sheetbook', (tab) => {
			expect(title(tab)).toBe('loose.sheetbook');
			expect(tab.page().textContent).toContain(OUTSIDE);
		}],
		['the folder\'s reason where that has no game', `${COMPENDIUM_FOLDER}/Bare/book.sheetbook`, (tab) => expect(tab.page().textContent).toContain('Bare: It has no system.sheetbook or system.json')],
		['why one is left out for its name', `${EMBERFALL_PATH}/core-rules.json`, (tab) => expect(tab.page().textContent).toContain('It is left out, because core-rules.sheetbook has the same name')],
		['why a copy is not used', `${EMBERFALL_PATH}/homebrew/my-table 1.sheetbook`, (tab) => {
			expect(title(tab)).toBe('homebrew/my-table 1.sheetbook');
			expect(tab.page().textContent).toContain('It looks like a copy of homebrew/my-table.json');
		}],
	])('shows %s, and keeps what was typed', async (_, path, shows) => {
		const tab = await typed();
		await select(tab, path);
		shows(tab);
		expect(unsaved(tab)).toEqual(['Salt oathKnack in My table']);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('field-rank').value).toBe('3');
		await tab.press('Save');
		expect(await tab.text('homebrew/my-table.json')).toContain('"rank":3');
	});

	it('becomes a page of the game once the file is mended, and follows it to another name', async () => {
		const tab = await typed();
		await select(tab, `${EMBERFALL_PATH}/broken.sheetbook`);
		await tab.app.vault.rename(tab.file('broken.sheetbook'), `${EMBERFALL_PATH}/late.sheetbook`);
		await settled();
		expect(title(tab)).toBe('late.sheetbook');
		await tab.app.vault.modify(tab.file('late.sheetbook'), JSON.stringify({ book: { id: 'late', name: 'Late' }, entries: [{ id: 'fog', kind: 'knack', name: 'Fog' }] }));
		await settled();
		expect(tab.view.getState()).toMatchObject({ openBook: { id: 'late', kind: 'knack' } });
		expect(tab.el.querySelector(LISTED)?.textContent).toContain('Fog');
	});

	it('says what the name has to end in once the open file was given another ending, and keeps what was typed', async () => {
		const tab = await typed();
		await select(tab, `${EMBERFALL_PATH}/broken.sheetbook`);
		expect(tab.page().textContent).toContain('It is not valid JSON');
		await tab.app.vault.rename(tab.file('broken.sheetbook'), `${EMBERFALL_PATH}/broken.txt`);
		await settled();
		expect(title(tab)).toBe('broken.txt');
		expect(tab.page().textContent).toContain('its name does not end in .sheetbook or .json. If it is a compendium file, rename it to end in .sheetbook.');
		expect(unsaved(tab)).toEqual(['Salt oathKnack in My table']);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('field-rank').value).toBe('3');
	});

	it('says a deleted one is gone', async () => {
		const tab = await typed();
		await select(tab, `${EMBERFALL_PATH}/broken.sheetbook`);
		await tab.app.vault.delete(tab.file('broken.sheetbook'));
		await settled();
		expect(tab.page().textContent).toContain('This file is no longer in the vault.');
	});

	it('has the app keep what was shown for Back, and is shown again from the tab\'s state', async () => {
		const tab = await typed();
		const was = tab.view.getState();
		const result = { history: false };
		await tab.view.setState({ file: `${EMBERFALL_PATH}/broken.sheetbook` }, result);
		await settled();
		expect(result.history).toBe(true);
		const file = tab.view.getState();
		expect(file).toMatchObject({ shown: { page: 'file', path: `${EMBERFALL_PATH}/broken.sheetbook` } });
		const back = { history: false };
		await tab.view.setState(was, back);
		await settled();
		expect([tab.control('field-rank').value, back.history]).toEqual(['3', false]);
		await tab.view.setState(JSON.parse(JSON.stringify(file)), { history: false });
		await settled();
		expect(title(tab)).toBe('broken.sheetbook');
	});

	it('moves focus to it only where the app asks for that', async () => {
		const tab = await typed();
		const outside = document.body.createEl('button');
		outside.focus();
		await select(tab, `${EMBERFALL_PATH}/broken.sheetbook`);
		tab.view.setEphemeralState({});
		expect(document.activeElement).toBe(outside);
		tab.view.setEphemeralState({ focus: true });
		expect(tab.page().contains(document.activeElement)).toBe(true);
		// Only for the file: coming back to the tab leaves whoever is in it where they were.
		outside.focus();
		tab.view.setEphemeralState({ focus: true });
		expect(document.activeElement).toBe(outside);
	});

	it('is let into the tab except while that holds an import', async () => {
		const tab = await typed();
		expect(tab.view.navigation).toBe(true);
		await tab.choose(TEXT.importFile);
		expect(tab.view.navigation).toBe(false);
		await chooseFile(tab, textOf(SPELLS), 'spells.json');
		// Still held behind another page of the same tab.
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.view.navigation).toBe(false);
		await tab.view.show({ game: 'emberfall', import: true }, null);
		await settled();
		await tab.press('Cancel');
		expect(tab.view.navigation).toBe(true);
	});
});
