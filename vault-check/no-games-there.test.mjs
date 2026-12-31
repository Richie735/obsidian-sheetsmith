// @vitest-environment happy-dom
/*
 * That the check of the page with no games leaves the folder setting as it was,
 * whatever comes of it, saves nothing of it and makes no folder.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openEditorTab } from '../src/test/compendium-editor-tab';
import { EMBERFALL_FILES } from '../src/test/compendium-example';
import { settled, writeCompendium } from '../src/test/emberfall-vault';
import { App } from '../src/test/obsidian-stub';
import { loadPlugin } from '../src/test/plugin-shell';
import { expect as holds } from './expectation.mjs';
import { NOWHERE, setFolder, withNoGames } from './no-games-there.mjs';

const SAVED = '{\n  "compendiumFolder": "Sheetsmith compendiums"\n}';
const SAYS = 'You have no games yet. A game holds the spells, items and other entries your sheets pick from.New gameImport';

describe('the page with no games', () => {
	let vault;
	let app;
	let plugin;
	let own;
	let ctx;
	beforeEach(async () => {
		vault = mkdtempSync(join(tmpdir(), 'no-games-'));
		mkdirSync(join(vault, '.obsidian/plugins/sheetsmith'), { recursive: true });
		writeFileSync(join(vault, '.obsidian/plugins/sheetsmith/data.json'), SAVED);
		app = new App();
		await writeCompendium(app, EMBERFALL_FILES);
		plugin = await loadPlugin(app);
		own = plugin.settings.compendiumFolder;
		vi.stubGlobal('app', { plugins: { plugins: { sheetsmith: plugin } }, vault: app.vault, workspace: app.workspace });
		ctx = { vault, expect: holds, evaluate: async (code) => new Function(`return (${code})`)() };
	});
	afterEach(() => {
		window.__sheetsmithFolder?.putBack();
		vi.useRealTimers();
		vi.unstubAllGlobals();
		document.body.replaceChildren();
		rmSync(vault, { recursive: true, force: true });
	});
	const now = () => [plugin.settings.compendiumFolder, plugin.compendiums.folder, Object.hasOwn(plugin, 'saveData')];
	const paths = () => [...app.vault.getFiles().map(({ path }) => path).sort(), app.vault.getFolderByPath(NOWHERE)];
	const said = (tab) => tab.el.querySelector('.sheetsmith-compendium-editor-entries').textContent;
	const openTab = (over) => openEditorTab({ app: over, files: null, ...(over === app ? { plugin } : {}) });

	it('is what a folder that does not exist shows, as an empty one does, and the games are back after it with nothing made', async () => {
		const before = paths();
		let tab;
		await withNoGames(ctx, async () => {
			tab = await openTab(app);
			expect(said(tab)).toBe(SAYS);
			expect(now()).toEqual([NOWHERE, NOWHERE, true]);
		});
		await settled();
		expect(now()).toEqual([own, own, false]);
		expect(said(tab)).toContain('Cinder lash');
		expect(paths()).toEqual(before);
		expect(readFileSync(join(vault, '.obsidian/plugins/sheetsmith/data.json'), 'utf8')).toBe(SAVED);

		const empty = new App();
		await empty.vault.createFolder(own);
		expect(said(await openTab(empty))).toBe(SAYS);
	});

	it('puts the setting back where the step fails, and says why it failed', async () => {
		await expect(withNoGames(ctx, async () => Promise.reject(new Error('no picture')))).rejects.toThrow('no picture');
		expect(now()).toEqual([own, own, false]);
	});

	it('never saves the folder it set, even where something saves meanwhile', async () => {
		await withNoGames(ctx, () => plugin.saveSettings());
		expect((await plugin.loadData()).compendiumFolder).toBe(own);
	});

	it('changes nothing where the vault has that folder, or where the editor is open on a game', async () => {
		await app.vault.createFolder(NOWHERE);
		await expect(withNoGames(ctx, vi.fn())).rejects.toThrow(`the vault has "${NOWHERE}"`);
		await openTab(app);
		await expect(withNoGames(ctx, vi.fn(), { folder: 'Nor this' })).rejects.toThrow('the compendium editor is open');
		mkdirSync(join(vault, 'On disk alone'));
		await expect(withNoGames(ctx, vi.fn(), { folder: 'On disk alone' })).rejects.toThrow('there is no folder "On disk alone" before');
		expect(now()).toEqual([own, own, false]);
	});

	it('is over after a while where the run was stopped, and a run that is only slow is told', async () => {
		vi.useFakeTimers();
		setFolder({ folder: NOWHERE, bound: 1000 });
		vi.advanceTimersByTime(1000);
		expect(now()).toEqual([own, own, false]);
		await expect(withNoGames(ctx, async () => vi.advanceTimersByTime(1000), { bound: 1000 })).rejects.toThrow('was the other one until now');
	});
});
