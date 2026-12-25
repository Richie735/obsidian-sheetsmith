// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { character } from '../test/compendium-sheet';
import { enter } from '../test/compendium-editor-tab';
import { openEmberfall, OpenedSheet, settled, writeCompendium } from '../test/emberfall-vault';
import { App, Notice, Scope, WorkspaceLeaf } from '../test/obsidian-stub';
import { commandOf, loadPlugin, pressCommand } from '../test/plugin-shell';
import { CompendiumEditorView, openCompendiumEditor, VIEW_TYPE_COMPENDIUM_EDITOR } from './compendium-editor-view';
import { SheetView } from './sheet-view';
import { VIEW_TYPE_SHEET } from './sheet-view-type';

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
async function opened(): Promise<Opened> {
	const sheet = await openEmberfall(character('\n## Spells\n\n### Ember lash\n\nBurns.\n'));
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
		expect(view.contentEl.textContent).toContain('Emberfall: kinds and books');
		expect(pressCommand(plugin, 'save-in-compendium-editor', true)).toBe(false);
		await view.show({ game: 'emberfall', entry: 'my-table/salt-oath' }, null);
		await settled();
		enter(view.contentEl.querySelector<HTMLTextAreaElement>('[data-field="field-rank"] textarea')!, '3');
		expect(pressCommand(plugin, 'save-in-compendium-editor', true)).toBe(true);
		pressCommand(plugin, 'save-in-compendium-editor');
		await settled();
		expect(view.contentEl.textContent).toContain('Saved in homebrew/my-table.json');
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
