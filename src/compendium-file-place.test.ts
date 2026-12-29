// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { FilePlace, placeOfFile } from './compendium-file-place';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from './test/compendium-example';
import { Bench, bench } from './test/compendium-writer-bench';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH } from './test/emberfall-vault';

const OUTSIDE = `Sheetsmith does not read this file, because it is not in a game's folder in "${COMPENDIUM_FOLDER}". Move it into its game's folder there.`;
const TO_FIX = 'Use a text editor. Sheetsmith does not change a file it cannot read.';
const place = ({ app, compendiums }: Bench, path: string): Promise<FilePlace> => placeOfFile(app as never, compendiums, path);
const inGame = async (path: string, files: Readonly<Record<string, unknown>> = {}): Promise<FilePlace> =>
	place(await bench({ ...EMBERFALL_FILES, ...files }), `${EMBERFALL_PATH}/${path}`);

describe('what a selected file comes to', () => {
	it('is its game for the game\'s own', async () => {
		const game = { is: 'game', game: 'emberfall' };
		expect(await inGame('system.json')).toEqual(game);
		expect(await inGame('System.SHEETBOOK', { 'System.SHEETBOOK': EMBERFALL_SYSTEM })).toEqual(game);
	});

	it('is its book too where that has no entries, on the game\'s first kind, and its game where that has no kinds', async () => {
		const files = { 'empty.sheetbook': { book: { id: 'empty', name: 'Empty' }, entries: [] } };
		expect(await inGame('empty.sheetbook', files)).toEqual({ is: 'book', game: 'emberfall', book: 'empty', kind: 'spell' });
		const bare = { 'system.json': { system: EMBERFALL_SYSTEM.system, kinds: [] } };
		expect(await place(await bench({ ...files, ...bare }), `${EMBERFALL_PATH}/empty.sheetbook`)).toEqual({ is: 'game', game: 'emberfall' });
	});

	it('is its book, on the first of the game\'s kinds that it has an entry of', async () => {
		const its = { is: 'book', game: 'emberfall', book: 'my-table' };
		expect(await inGame('homebrew/my-table.json')).toEqual({ ...its, kind: 'spell' });
		const knacks = { ...MY_TABLE, entries: MY_TABLE.entries.filter(({ kind }) => kind === 'knack') };
		expect(await inGame('homebrew/my-table.sheetbook', { 'homebrew/my-table.sheetbook': knacks })).toEqual({ ...its, kind: 'knack' });
	});

	it('is why, and how to fix it, for one that cannot be read', async () => {
		const broken = await inGame('core-rules.sheetbook', { 'core-rules.sheetbook': JSON.stringify(CORE_RULES).slice(0, -1) });
		expect(broken).toMatchObject({ is: 'unused', game: 'emberfall', said: [expect.stringMatching(/^It is not valid JSON/) as string, TO_FIX] });
		const game = await inGame('system.sheetbook', { 'system.sheetbook': '{' });
		expect(game).toMatchObject({ is: 'unused', game: null, said: [expect.stringMatching(/^It is not valid JSON/) as string, TO_FIX] });
	});

	it('is its line of the problems list for one left out, for its name or as a copy', async () => {
		for (const [path, files, said] of [
			['core-rules.json', { 'core-rules.sheetbook': CORE_RULES }, /^It is left out, because core-rules\.sheetbook has the same name/],
			['system.json', { 'system.sheetbook': EMBERFALL_SYSTEM }, /^It is left out, because system\.sheetbook has the same name/],
			['homebrew/my-table 1.json', { 'homebrew/my-table 1.json': MY_TABLE }, /^It looks like a copy of homebrew\/my-table\.json/],
			['system 1.json', { 'system 1.json': EMBERFALL_SYSTEM }, /^It describes a game, and only system\.json does/],
		] as const) {
			expect(await inGame(path, files)).toEqual({ is: 'unused', game: 'emberfall', shown: path, said: [expect.stringMatching(said) as string] });
		}
	});

	it('is where to put it for one outside the folder, or in it and in no game\'s', async () => {
		const at = await bench();
		await at.app.vault.createFolder('Notes');
		await at.app.vault.create('Notes/loose.sheetbook', JSON.stringify(MY_TABLE));
		await at.app.vault.create(`${COMPENDIUM_FOLDER}/loose.sheetbook`, JSON.stringify(MY_TABLE));
		for (const [path, shown] of [['Notes/loose.sheetbook', 'Notes/loose.sheetbook'], [`${COMPENDIUM_FOLDER}/loose.sheetbook`, 'loose.sheetbook']] as const) {
			expect(await place(at, path)).toEqual({ is: 'unused', game: null, shown, said: [OUTSIDE] });
		}
	});

	it('is a folder to make for a game\'s own file outside one, which has none to go into', async () => {
		const at = await bench();
		for (const path of ['system.sheetbook', `${COMPENDIUM_FOLDER}/System.sheetbook`]) {
			await at.app.vault.create(path, JSON.stringify(EMBERFALL_SYSTEM));
			expect(await place(at, path)).toMatchObject({
				is: 'unused',
				said: [`Sheetsmith does not read this file, because it is not in a game's folder in "${COMPENDIUM_FOLDER}". Put it in a folder of its own there, with the game's books.`],
			});
		}
	});

	it('is its ending for one in a game\'s folder that ends in neither, whose folder is right', async () => {
		const said = 'Sheetsmith does not read this file, because its name does not end in .sheetbook or .json. If it is a compendium file, rename it to end in .sheetbook.';
		const at = await bench();
		for (const path of ['homebrew/my-table.txt', 'my-table.sheetbook.bak']) {
			await at.app.vault.create(`${EMBERFALL_PATH}/${path}`, JSON.stringify(MY_TABLE));
			expect(await place(at, `${EMBERFALL_PATH}/${path}`)).toEqual({ is: 'unused', game: null, shown: path, said: [said] });
		}
	});

	it('is the folder\'s own reason in one with no game, with a broken one, and in a copy of one', async () => {
		const bare = await bench({ 'my-table.sheetbook': MY_TABLE });
		expect(await place(bare, `${EMBERFALL_PATH}/my-table.sheetbook`)).toMatchObject({ is: 'unused', said: [expect.stringMatching(/^Emberfall: It has no system\.sheetbook or system\.json/) as string] });
		const broken = await bench({ 'system.json': '{', 'my-table.sheetbook': MY_TABLE });
		expect(await place(broken, `${EMBERFALL_PATH}/my-table.sheetbook`)).toMatchObject({ is: 'unused', said: [expect.stringMatching(/^Emberfall\/system\.json: It is not valid JSON/) as string] });
		const copied = await bench();
		await copied.app.vault.createFolder(`${COMPENDIUM_FOLDER}/Emberfall 1`);
		for (const [path, value] of [['system.sheetbook', EMBERFALL_SYSTEM], ['my-table.sheetbook', MY_TABLE]] as const) {
			await copied.app.vault.create(`${COMPENDIUM_FOLDER}/Emberfall 1/${path}`, JSON.stringify(value));
			expect(await place(copied, `${COMPENDIUM_FOLDER}/Emberfall 1/${path}`)).toMatchObject({ is: 'unused', shown: `Emberfall 1/${path}`, said: [expect.stringContaining('so the folder Emberfall 1 is left out') as string] });
		}
	});

	it('is that it is gone for one that was deleted', async () => {
		expect(await inGame('gone.sheetbook')).toEqual({ is: 'unused', game: null, shown: 'gone.sheetbook', said: ['This file is no longer in the vault.'] });
	});
});
