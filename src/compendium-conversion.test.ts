// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { compendiumConversionSaid, convertJsonCompendiums } from './compendium-conversion';
import type SheetsmithPlugin from './main';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from './test/compendium-example';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, settled, writeCompendium } from './test/emberfall-vault';
import { App, Notice } from './test/obsidian-stub';
import { fakePlugin } from './test/plugin';
import { commandOf, loadPlugin } from './test/plugin-shell';

/** A vault holding a game and whatever else is asked for, by path in the vault. */
async function vault(files: Readonly<Record<string, unknown>> = EMBERFALL_FILES, more: Readonly<Record<string, string>> = {}): Promise<{ app: App; plugin: SheetsmithPlugin }> {
	const app = new App();
	await writeCompendium(app, files);
	for (const [path, text] of Object.entries(more)) await app.vault.create(path, text);
	return { app, plugin: fakePlugin(app) };
}
const held = (app: App): [string, string | null][] => app.vault.getFiles().map(({ path }): [string, string | null] => [path, app.vault.rawContent(path)]).sort();

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});

describe('Convert JSON compendium files', () => {
	it('gives every one the new ending, keeps its bytes, and leaves the rest of the vault', async () => {
		const { app, plugin } = await vault(EMBERFALL_FILES, { 'other.json': JSON.stringify(CORE_RULES), [`${COMPENDIUM_FOLDER}/Emberfall/notes.md`]: 'mine' });
		const before = held(app);
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual(['Converted 4 compendium files to .sheetbook.']);
		expect(held(app)).toEqual(
			before.map(([path, text]) => [path.startsWith(`${COMPENDIUM_FOLDER}/`) ? path.replace(/\.json$/, '.sheetbook') : path, text]).sort(),
		);
		expect((await plugin.compendiums.open('emberfall'))?.entries).toHaveLength(10);
	});

	it('keeps every byte of a file that lists variables', async () => {
		const text = `${JSON.stringify({ ...EMBERFALL_SYSTEM, variables: [{ id: 'hp', weight: 0 }] }, null, 3).replace('"weight": 0', '"weight": 2.50')}\r\n`;
		const { app, plugin } = await vault({ 'system.json': text });
		await convertJsonCompendiums(plugin);
		expect(held(app)).toEqual([[`${EMBERFALL_PATH}/system.sheetbook`, text]]);
	});

	it('skips a name that is taken, in any letter case, and leaves both', async () => {
		const { app, plugin } = await vault({ 'system.sheetbook': EMBERFALL_SYSTEM, 'core-rules.json': CORE_RULES, 'Core-Rules.sheetbook': CORE_RULES });
		const before = held(app);
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual(['Skipped 1, because a .sheetbook file already has its name: Emberfall/core-rules.json.']);
		expect(held(app)).toEqual(before);
	});

	it('skips one whose name is taken while it is being read', async () => {
		const { app, plugin } = await vault({ 'system.json': EMBERFALL_SYSTEM });
		const read = app.vault.cachedRead.bind(app.vault);
		app.vault.cachedRead = async (file) => {
			const text = await read(file);
			await app.vault.create(`${EMBERFALL_PATH}/system.sheetbook`, 'theirs');
			return text;
		};
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual(['Skipped 1, because a .sheetbook file already has its name: Emberfall/system.json.']);
		expect(app.vault.rawContent(`${EMBERFALL_PATH}/system.sheetbook`)).toBe('theirs');
	});

	it('leaves what is no compendium file, another tool\'s and a broken one, and names it', async () => {
		const { app, plugin } = await vault({ ...EMBERFALL_FILES, 'notes.json': { a: 1 }, 'broken.json': '{' });
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual([
			'Converted 4 compendium files to .sheetbook. Left 2 that Sheetsmith cannot read as compendium files: Emberfall/broken.json and Emberfall/notes.json.',
		]);
		expect([app.vault.rawContent(`${EMBERFALL_PATH}/notes.json`), app.vault.rawContent(`${EMBERFALL_PATH}/broken.json`)]).toEqual(['{"a":1}', '{']);
	});

	it('says why one could not be converted, goes on with the rest, and stays until it is dismissed', async () => {
		const { app, plugin } = await vault();
		const rename = app.fileManager.renameFile.bind(app.fileManager);
		app.fileManager.renameFile = async (file, path) => {
			if (file.path.endsWith('core-rules.json')) throw new Error('EACCES: permission denied');
			await rename(file, path);
		};
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual(['Converted 3 compendium files to .sheetbook. Could not convert 1: EACCES: permission denied.']);
		expect(Notice.instances[0]?.timeout).toBe(0);
		expect(app.vault.getFileByPath(`${EMBERFALL_PATH}/core-rules.json`)).not.toBeNull();
	});

	it('says so where there is nothing to convert', async () => {
		const { plugin } = await vault({ 'system.sheetbook': EMBERFALL_SYSTEM });
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual([`No .json compendium files in "${COMPENDIUM_FOLDER}".`]);
	});

	it('names five at most', () => {
		const files = Array.from({ length: 8 }, (_, at) => `Emberfall/${at + 1}.json`);
		const said = compendiumConversionSaid({ converted: files.slice(0, 1), skipped: files, left: files.slice(0, 1), failed: [] }, COMPENDIUM_FOLDER);
		expect(said).toBe(
			'Converted 1 compendium file to .sheetbook. Skipped 8, because .sheetbook files already have their names: ' +
			'Emberfall/1.json, Emberfall/2.json, Emberfall/3.json, Emberfall/4.json, Emberfall/5.json and 3 more. ' +
			'Left 1 that Sheetsmith cannot read as a compendium file: Emberfall/1.json.',
		);
	});

	it('waits for a file that is being made', async () => {
		const { app, plugin } = await vault({ 'system.json': EMBERFALL_SYSTEM });
		let done: () => void = () => undefined;
		void plugin.compendiumWriter.inMaking(() => new Promise<void>((resolve) => (done = resolve)));
		const asked = convertJsonCompendiums(plugin);
		await settled();
		expect(app.vault.getFileByPath(`${EMBERFALL_PATH}/system.json`)).not.toBeNull();
		done();
		await asked;
		expect(app.vault.getFileByPath(`${EMBERFALL_PATH}/system.sheetbook`)).not.toBeNull();
	});

	it('converts in the folder it was asked in, where the setting changes while it waits', async () => {
		const { app, plugin } = await vault({ 'system.json': EMBERFALL_SYSTEM }, { 'Another/Emberfall/system.json': JSON.stringify(EMBERFALL_SYSTEM) });
		let done: () => void = () => undefined;
		void plugin.compendiumWriter.inMaking(() => new Promise<void>((resolve) => (done = resolve)));
		const asked = convertJsonCompendiums(plugin);
		plugin.settings.compendiumFolder = 'Another';
		plugin.compendiums.moved();
		expect(plugin.compendiums.folder).toBe('Another');
		await settled();
		done();
		await asked;
		expect(held(app).map(([path]) => path)).toEqual(['Another/Emberfall/system.json', `${EMBERFALL_PATH}/system.sheetbook`]);
		expect(Notice.messages).toEqual(['Converted 1 compendium file to .sheetbook.']);
	});

	it('is a command, and nothing is said of it on load', async () => {
		const app = new App();
		await writeCompendium(app);
		const plugin = await loadPlugin(app);
		await settled();
		expect(Notice.messages).toEqual([]);
		expect(commandOf(plugin, 'convert-json-compendium-files').name).toBe('Convert JSON compendium files');
		await commandOf(plugin, 'convert-json-compendium-files').callback?.();
		await settled();
		expect(Notice.messages).toEqual(['Converted 4 compendium files to .sheetbook.']);
	});
});
