// @vitest-environment happy-dom
/*
 * That the check of the convert command leaves the folder setting as it was,
 * whatever comes of it, and converts nothing outside the folder it is given.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { EMBERFALL_SYSTEM } from '../src/test/compendium-example';
import { App } from '../src/test/obsidian-stub';
import { commandOf, loadPlugin } from '../src/test/plugin-shell';
import { convertThere } from './convert-there.mjs';

const OWN = 'Sheetsmith compendiums';
const FOLDER = 'Theirs';
const ASKED = { folder: FOLDER, files: ['system.json', 'system.sheetbook'].map((name) => `${FOLDER}/Emberfall/${name}`), system: 'emberfall', command: 'sheetsmith:convert-json-compendium-files', bound: 1000 };
const text = JSON.stringify(EMBERFALL_SYSTEM);

/** The app as the page has it: the plugin, the command, a sheet with one record, and where notices go. */
async function page(notes = {}) {
	const app = new App();
	for (const path of Object.keys(notes)) await app.vault.create(path, '');
	for (const root of [OWN, FOLDER]) await app.vault.create(`${root}/Emberfall/system.json`, text);
	const plugin = await loadPlugin(app);
	const own = plugin.settings.compendiumFolder;
	const convert = commandOf(plugin, 'convert-json-compendium-files');
	const run = vi.fn(() => {
		convert.callback();
		const said = document.body.appendChild(document.createElement('div'));
		said.className = 'notice';
		setTimeout(() => (said.textContent = 'Converted 1 compendium file to .sheetbook.'), 100);
	});
	const sheet = document.createElement('div');
	sheet.innerHTML = '<button class="sheetsmith-record-disclosure" aria-expanded="false"></button><div class="sheetsmith-record-source"><span class="sheetsmith-record-source-words"></span><button class="sheetsmith-record-source-open"></button></div>';
	const button = sheet.querySelector('.sheetsmith-record-disclosure');
	// Held from the start, as the plugin holds it: once it is out of the line, nothing it is given is seen.
	const opens = sheet.querySelector('.sheetsmith-record-source-open');
	button.addEventListener('click', () => {
		const open = button.getAttribute('aria-expanded') !== 'true';
		button.setAttribute('aria-expanded', String(open));
		if (open) opens.textContent = `Read from ${plugin.compendiums.folder}`;
	});
	vi.stubGlobal('app', { plugins: { plugins: { sheetsmith: plugin } }, commands: { executeCommandById: run }, vault: app.vault, metadataCache: { getFileCache: ({ path }) => notes[path] ?? null } });
	window.__sheetsmithVaultCheck = { leaf: { view: { containerEl: sheet } } };
	return { app, plugin, own, run, paths: () => app.vault.getFiles().map(({ path }) => path).sort() };
}
const UNTOUCHED = [`${OWN}/Emberfall/system.json`, `${FOLDER}/Emberfall/system.json`];

afterEach(() => {
	vi.unstubAllGlobals();
	delete window.__sheetsmithVaultCheck;
	document.body.replaceChildren();
});

describe('the convert command in a folder of the check', () => {
	it('converts that folder, says what was read before and after, and puts the setting back', async () => {
		const { plugin, own, paths } = await page();
		expect(await convertThere(ASKED)).toEqual({
			said: 'Converted 1 compendium file to .sheetbook.',
			before: { file: 'system.json', source: `Read from ${FOLDER}` },
			after: { file: 'system.sheetbook', source: `Read from ${FOLDER}` },
			saved: 0,
		});
		expect(paths()).toEqual([`${OWN}/Emberfall/system.json`, `${FOLDER}/Emberfall/system.sheetbook`]);
		expect([plugin.settings.compendiumFolder, plugin.compendiums.folder, Object.hasOwn(plugin, 'saveData')]).toEqual([own, OWN, false]);
	});

	it('runs nothing where the folder is not the one it set', async () => {
		const { plugin, own, run, paths } = await page();
		vi.spyOn(plugin.compendiums, 'folder', 'get').mockReturnValue(OWN);
		expect(await convertThere(ASKED)).toEqual({ stopped: `the compendium folder is "${OWN}"` });
		expect(run).not.toHaveBeenCalled();
		expect(paths()).toEqual(UNTOUCHED);
		expect(plugin.settings.compendiumFolder).toBe(own);
	});

	it('runs nothing where the plugin was loaded again meanwhile, whose command would take the folder that is saved', async () => {
		const { plugin, own, run, paths } = await page();
		const { compendiums } = plugin;
		const open = compendiums.open.bind(compendiums);
		vi.spyOn(compendiums, 'open').mockImplementation((id) => {
			globalThis.app.plugins.plugins.sheetsmith = { settings: { compendiumFolder: OWN } };
			return open(id);
		});
		expect((await convertThere(ASKED)).stopped).toContain('loaded again');
		expect(run).not.toHaveBeenCalled();
		expect(paths()).toEqual(UNTOUCHED);
		expect(plugin.settings.compendiumFolder).toBe(own);
	});

	it.each([
		[{ links: [{ link: 'system.json' }] }],
		[{ links: [{ link: 'system' }] }],
		[{ embeds: [{ link: 'Emberfall/System.sheetbook#Kinds' }] }],
		[{ frontmatterLinks: [{ link: '../Theirs/Emberfall/system' }] }],
		[{ links: [{ link: 'Theirs/Emberfall/system%2Ejson' }] }],
	])('runs nothing where a note has a link the rename may write: %j', async (cache) => {
		const { plugin, own, run, paths } = await page({ 'Mine.md': cache });
		expect((await convertThere(ASKED)).stopped).toContain('Mine.md links to');
		expect(run).not.toHaveBeenCalled();
		expect(paths()).toEqual(['Mine.md', ...UNTOUCHED].sort());
		expect(plugin.settings.compendiumFolder).toBe(own);
	});

	it('runs where the links of the notes are to others', async () => {
		await page({ 'Mine.md': { links: ['ecosystem', 'Ecosystem.json', 'Saltmarsh/system.json', '#system', '100%', ''].map((link) => ({ link })) } });
		expect((await convertThere(ASKED)).stopped).toBeUndefined();
	});

	it('puts the setting back where something fails, and where nothing is said in time', async () => {
		const { plugin, own, run, paths } = await page();
		run.mockImplementationOnce(() => {
			throw new Error('no such command');
		});
		await expect(convertThere(ASKED)).rejects.toThrow('no such command');
		expect(plugin.compendiums.folder).toBe(own);
		run.mockImplementationOnce(() => undefined);
		await expect(convertThere({ ...ASKED, bound: 100 })).rejects.toThrow('The command said nothing.');
		expect(plugin.compendiums.folder).toBe(own);
		expect(paths()).toEqual(UNTOUCHED);
	});

	it('never saves the folder it set, even where something saves meanwhile', async () => {
		const { plugin, own, run } = await page();
		const convert = run.getMockImplementation();
		run.mockImplementationOnce(() => {
			void plugin.saveSettings();
			convert();
		});
		expect((await convertThere(ASKED)).saved).toBe(1);
		expect((await plugin.loadData()).compendiumFolder).toBe(own);
	});
});
