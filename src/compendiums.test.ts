// @vitest-environment happy-dom
import type { App as ObsidianApp } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Compendiums } from './compendiums';
import { readBook } from './parse/compendium';
import type { JsonObject } from './parse/compendium-edit';
import { BOTH_ENDINGS, CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from './test/compendium-example';
import { bench, Bench, TABLE } from './test/compendium-writer-bench';
import { EMBERFALL_PATH } from './test/emberfall-vault';
import { App, TFile } from './test/obsidian-stub';
import { loadPlugin } from './test/plugin-shell';

/** In the text of a file whose parse is made to throw, since no text is known to do it. */
const THROWS = '"a parse throws on this"';
vi.mock('./parse/compendium', async (importOriginal) => {
	const real = await importOriginal<typeof import('./parse/compendium')>();
	const throwing = <T>(parse: (text: string, file: string) => T) => vi.fn((text: string, file: string): T => {
		if (text.includes(THROWS)) throw new RangeError('Maximum call stack size exceeded');
		return parse(text, file);
	});
	return { ...real, readBook: throwing(real.readBook), readSystem: throwing(real.readSystem) };
});

/*
 * When the compendium's files are read (`docs/features/compendium.md`, Q5). The
 * claims are about reads, so every case counts them at the vault.
 */

const ROOT = 'Sheetsmith compendiums';
const FOLDER = `${ROOT}/Emberfall`;

let app: App;
/** Every path read since it was last emptied, by either of the vault's two reads. */
let reads: string[];

beforeEach(async () => {
	app = new App();
	await app.vault.createFolder(FOLDER);
	for (const [path, file] of Object.entries(EMBERFALL_FILES)) {
		await app.vault.create(`${FOLDER}/${path}`, JSON.stringify(file));
	}
	reads = [];
	for (const name of ['read', 'cachedRead'] as const) {
		const original = app.vault[name].bind(app.vault);
		vi.spyOn(app.vault, name).mockImplementation(async (file: TFile) => {
			if (name === 'cachedRead' || file.path.startsWith(ROOT)) reads.push(file.path);
			return name === 'cachedRead' ? (app.vault.rawContent(file.path) ?? '') : original(file);
		});
	}
});

const file = (path: string): TFile => app.vault.getFileByPath(`${FOLDER}/${path}`)!;
const reader = (setting = ROOT): Compendiums =>
	new Compendiums(app as unknown as ObsidianApp, () => setting);

describe('what is read, and when', () => {
	it('reads nothing before it is asked, the plugin loading included', async () => {
		const plugin = await loadPlugin(app);
		expect(reads).toEqual([]);
		await plugin.compendiums.open('emberfall');
		expect(reads).toHaveLength(4);
	});

	it('reads once for two uses, asked one after the other or at once', async () => {
		const compendiums = reader();
		const [one, two] = await Promise.all([
			compendiums.open('emberfall'),
			compendiums.open('emberfall'),
		]);
		expect(one?.entries).toHaveLength(10);
		expect(two).toBe(one);
		expect(await compendiums.open('Emberfall')).toBe(one);
		expect(reads).toHaveLength(4);
	});

	it('lists the systems from their system.json alone', async () => {
		const compendiums = reader();
		expect(await compendiums.list()).toEqual({
			systems: [{ folder: FOLDER, id: 'emberfall', name: 'Emberfall' }],
			problems: [],
			sameGames: [],
			unread: [],
		});
		expect(reads).toEqual([`${FOLDER}/system.json`]);
		await compendiums.list();
		expect(reads).toHaveLength(1);
	});

	it('answers null for a system the folder does not hold', async () => {
		expect(await reader().open('gone')).toBeNull();
		expect(await reader('Nowhere').open('emberfall')).toBeNull();
	});

	it('reads another folder once the setting names one', async () => {
		let setting = ROOT;
		const compendiums = new Compendiums(app as unknown as ObsidianApp, () => setting);
		expect(await compendiums.open('emberfall')).not.toBeNull();
		setting = 'Elsewhere';
		expect(await compendiums.open('emberfall')).toBeNull();
	});

	it('tells whoever is listening that the setting names another folder', () => {
		const compendiums = new Compendiums(app as unknown as ObsidianApp, () => ROOT);
		let heard = 0;
		const stop = compendiums.onChange(() => (heard += 1));
		compendiums.moved();
		expect(heard).toBe(1);
		stop();
		compendiums.moved();
		expect(heard).toBe(1);
	});
});

describe('a file that changed', () => {
	const more = {
		book: { id: 'more', name: 'More' },
		entries: [{ id: 'one', kind: 'knack', name: 'One' }],
	};

	it.each<[string, () => Promise<unknown>, string[], number]>([
		[
			'create',
			() => app.vault.create(`${FOLDER}/deep/more.json`, JSON.stringify(more)),
			['deep/more.json'],
			11,
		],
		[
			'modify',
			() =>
				app.vault.modify(
					file('core-rules.json'),
					JSON.stringify({ ...CORE_RULES, entries: CORE_RULES.entries.slice(0, 1) }),
				),
			['core-rules.json'],
			6,
		],
		['delete', () => app.vault.delete(file('core-rules.json')), [], 5],
		[
			'rename',
			() => app.vault.rename(file('core-rules.json'), `${FOLDER}/first.json`),
			['first.json'],
			10,
		],
	])('is the only one read again after %s', async (_, change, again, entries) => {
		const { compendiums } = await loadPlugin(app);
		const before = await compendiums.open('emberfall');
		const heard = vi.fn();
		compendiums.onChange(heard);
		reads = [];
		await change();
		expect(heard).toHaveBeenCalledTimes(1);
		expect(reads).toEqual([]);

		const after = await compendiums.open('emberfall');
		expect(after).not.toBe(before);
		expect(after?.entries).toHaveLength(entries);
		expect(reads).toEqual(again.map((path) => `${FOLDER}/${path}`));
		expect(await compendiums.open('emberfall')).toBe(after);
	});

	it('is noticed where it changed while the read was under way', async () => {
		const compendiums = reader();
		const reading = compendiums.open('emberfall');
		await Promise.resolve();
		compendiums.changed(`${FOLDER}/core-rules.json`);
		const first = await reading;
		expect(await compendiums.open('emberfall')).not.toBe(first);
	});

	it('is nothing to do with this folder where it sits outside it', async () => {
		const { compendiums } = await loadPlugin(app);
		const before = await compendiums.open('emberfall');
		const heard = vi.fn();
		const stop = compendiums.onChange(heard);
		await app.vault.create(`${ROOT} old.json`, '{}');
		expect(heard).not.toHaveBeenCalled();
		expect(await compendiums.open('emberfall')).toBe(before);
		stop();
		await app.vault.create(`${FOLDER}/more.json`, JSON.stringify(more));
		expect(heard).not.toHaveBeenCalled();
	});
});

describe('a folder that is not a compendium', () => {
	it('is reported and not listed, and a second system with one id neither', async () => {
		await app.vault.create(`${ROOT}/Bare/book.json`, '{}');
		await app.vault.create(`${ROOT}/Broken/system.json`, '{');
		await app.vault.create(`${ROOT}/Other/system.json`, JSON.stringify(EMBERFALL_SYSTEM));
		const { systems, problems } = await reader().list();
		expect(systems.map((one) => one.folder)).toEqual([FOLDER]);
		expect(problems.map((one) => one.file)).toEqual([
			'Bare',
			'Broken/system.json',
			'Other/system.json',
		]);
	});

	it('leaves a file out where the vault would not hand it over', async () => {
		vi.spyOn(app.vault, 'cachedRead').mockImplementation(async (one: TFile) => {
			if (one.path.endsWith('core-rules.json')) throw new Error('gone');
			return app.vault.rawContent(one.path) ?? '';
		});
		const system = await reader().open('emberfall');
		expect(system?.entries).toHaveLength(5);
		expect(system?.problems.map((one) => one.file)).toEqual(['core-rules.json']);
	});
});

describe('a file whose parse throws', () => {
	const said = expect.stringMatching(/^It opens, but .* Undo its last change/) as string;

	it('is left out alone where it is a book, and named, with its text', async () => {
		await app.vault.create(`${FOLDER}/bad.json`, THROWS);
		const system = await reader().open('emberfall');
		expect(system?.entries).toHaveLength(10);
		expect(system?.problems).toEqual([{ file: 'bad.json', said }]);
		expect(system?.unread).toEqual([expect.objectContaining({ file: 'bad.json', text: THROWS })]);
	});

	it('takes only its own game where it is a system.json', async () => {
		await app.vault.create(`${ROOT}/Bad/system.json`, THROWS);
		const compendiums = reader();
		expect(await compendiums.list()).toEqual({
			systems: [{ folder: FOLDER, id: 'emberfall', name: 'Emberfall' }],
			problems: [{ file: 'Bad/system.json', said }],
			sameGames: [],
			unread: [{ file: 'Bad/system.json', text: THROWS }],
		});
		expect((await compendiums.open('emberfall'))?.entries).toHaveLength(10);
	});

	it('is not read again until it changes, and is whole once it is put right', async () => {
		await app.vault.create(`${FOLDER}/bad.json`, THROWS);
		const { compendiums } = await loadPlugin(app);
		await compendiums.open('emberfall');
		reads = [];
		vi.mocked(readBook).mockClear();
		await app.vault.modify(file('core-rules.json'), JSON.stringify(CORE_RULES));
		expect((await compendiums.open('emberfall'))?.problems).toHaveLength(1);
		expect(reads).toEqual([`${FOLDER}/core-rules.json`]);
		expect(readBook).toHaveBeenCalledTimes(1);

		await app.vault.modify(file('bad.json'), JSON.stringify({ book: { id: 'more', name: 'More' }, entries: [{ id: 'one', kind: 'knack', name: 'One' }] }));
		const mended = await compendiums.open('emberfall');
		expect(mended?.problems).toEqual([]);
		expect(mended?.entries).toHaveLength(11);
	});
});

describe('whether the kinds are still the ones read', () => {
	it('is no once a file that declares any changed, and yes again once it is read', async () => {
		const compendiums = reader();
		await app.vault.create(`${FOLDER}/kinds.json`, JSON.stringify({ book: { id: 'kinds', name: 'Kinds' }, kinds: [{ id: 'vessel' }], entries: [] }));
		await compendiums.open('emberfall');
		expect(compendiums.holdsKinds(FOLDER)).toBe(true);
		// One that declares none says nothing of them.
		compendiums.changed(`${FOLDER}/core-rules.json`);
		expect(compendiums.holdsKinds(FOLDER)).toBe(true);
		for (const path of ['kinds.json', 'system.json']) {
			compendiums.changed(`${FOLDER}/${path}`);
			expect(compendiums.holdsKinds(FOLDER)).toBe(false);
			await compendiums.open('emberfall');
			expect(compendiums.holdsKinds(FOLDER)).toBe(true);
		}
	});
});

/** A game with some files besides, read whole and as the folder lists it. */
async function read(files: Readonly<Record<string, unknown>>): Promise<{ at: Bench; said: string[]; listed: string[]; entries: string[] }> {
	const at = await bench(files);
	const { problems } = await at.compendiums.list();
	const system = await at.compendiums.open('emberfall');
	return {
		at,
		listed: problems.map(({ file, said }) => `${file}: ${said}`),
		said: (system?.problems ?? []).map(({ file, said }) => `${file}: ${said}`),
		entries: (system?.entries ?? []).map(({ tie }) => tie),
	};
}
const text = (value: unknown): string => JSON.stringify(value);
const HIDDEN = ' To see it in the file explorer, turn on Show all file types under Settings\u00a0→ Files\u00a0and\u00a0links.';

describe('files of two endings', () => {
	it('are one game, read whole, whatever the case of either', async () => {
		const { said, entries } = await read(BOTH_ENDINGS);
		expect([said, entries.length]).toEqual([[], 10]);
		const shouted = Object.fromEntries(Object.entries(BOTH_ENDINGS).map(([path, value]) => [path.toUpperCase(), value]));
		expect(await read(shouted)).toMatchObject({ said: [], entries: { length: 10 } });
	});

	it('of one name leave the .json out, which is named once and shown nowhere', async () => {
		const old = { ...CORE_RULES, entries: [...CORE_RULES.entries, { id: 'only-old', kind: 'spell', name: 'Only old' }] };
		const { said, entries, at } = await read({ ...EMBERFALL_FILES, 'core-rules.json': old, 'core-rules.sheetbook': CORE_RULES });
		expect(said).toEqual([
			`core-rules.json: It is left out, because core-rules.sheetbook has the same name and is used instead. Delete the one you do not want, or rename this one if it is a different book.${HIDDEN}`,
		]);
		expect(entries).toHaveLength(10);
		expect(entries).not.toContain('core-rules/only-old');
		expect(at.compendiums.fileAt(EMBERFALL_PATH, 'core-rules.json')?.path).toBe(`${EMBERFALL_PATH}/core-rules.sheetbook`);
	});

	it('that both declare the game use the .sheetbook, and name the other once', async () => {
		const old = { system: { id: 'old', name: 'Old' }, kinds: [] };
		const { said, listed, entries } = await read({ ...EMBERFALL_FILES, 'system.json': old, 'system.sheetbook': EMBERFALL_SYSTEM });
		expect(said).toEqual([`system.json: It is left out, because system.sheetbook has the same name and is used instead. Delete the one you do not want.${HIDDEN}`]);
		expect([listed, entries.length]).toEqual([[], 10]);
	});

	it('use the .sheetbook where it cannot be read, a book or the game', async () => {
		const book = await read({ ...EMBERFALL_FILES, 'core-rules.sheetbook': text(CORE_RULES).slice(0, -1) });
		expect(book.said.map((line) => line.split(':')[0])).toEqual(['core-rules.json', 'core-rules.sheetbook']);
		expect(book.entries).toHaveLength(5);
		const game = await read({ ...EMBERFALL_FILES, 'system.sheetbook': '{' });
		expect(game.entries).toEqual([]);
		expect(game.listed.map((line) => line.split(':')[0])).toEqual(['Emberfall/system.sheetbook', 'Emberfall/system.json']);
	});

	it('make the kinds change where one takes the place of a file that declares some', async () => {
		const kinds = { book: { id: 'kinds', name: 'Kinds' }, kinds: [{ id: 'vessel' }], entries: [] };
		for (const [name, value] of [['kinds', kinds], ['system', EMBERFALL_SYSTEM]] as const) {
			const at = await bench({ ...EMBERFALL_FILES, 'kinds.json': kinds });
			await at.compendiums.open('emberfall');
			expect(at.compendiums.holdsKinds(EMBERFALL_PATH)).toBe(true);
			await at.app.vault.create(`${EMBERFALL_PATH}/${name}.sheetbook`, text(value));
			expect(at.compendiums.holdsKinds(EMBERFALL_PATH)).toBe(false);
			await at.compendiums.open('emberfall');
			expect(at.compendiums.holdsKinds(EMBERFALL_PATH)).toBe(true);
		}
	});

	it('say which name a folder with no game wants', async () => {
		const at = await bench({ 'game.sheetbook': EMBERFALL_SYSTEM });
		expect((await at.compendiums.list()).problems).toEqual([{
			file: 'Emberfall',
			said: 'It has no system.sheetbook or system.json, so it is not a compendium. If you renamed that file, change its name back. If not, add one, or move the folder out.',
		}]);
	});
});

describe('a game whose folder was copied', () => {
	const MINE = 'homebrew/my-table';
	/** Copy every file of the game into another folder, as the file explorer does. */
	async function copied(at: Bench, name: string): Promise<() => string[]> {
		const from = at.app.vault.getFiles().filter(({ path }) => path.startsWith(`${EMBERFALL_PATH}/`));
		await at.app.vault.createFolder(`${ROOT}/${name}`);
		await at.app.vault.createFolder(`${ROOT}/${name}/homebrew`);
		for (const { path } of from) await at.app.vault.create(path.replace(EMBERFALL_PATH, `${ROOT}/${name}`), at.app.vault.rawContent(path) ?? '');
		return () => at.app.vault.getFiles().filter(({ path }) => path.startsWith(`${ROOT}/${name}/`)).map(({ path }) => `${path} ${at.app.vault.rawContent(path) ?? ''}`).sort();
	}
	const renamed = (ending: string): Record<string, unknown> => Object.fromEntries(Object.entries(EMBERFALL_FILES).map(([path, value]) => [path.replace('.json', ending), value]));

	const ENDED = [['.json', renamed('.json')], ['.sheetbook', renamed('.sheetbook')], ['of each', BOTH_ENDINGS]] as const;
	// The last two come before the original by path.
	const COPIES = ['Emberfall 1', 'Backup', 'Copy of Emberfall'].flatMap((name) => ENDED.map(([ending, files]) => [name, ending, files] as const));
	it.each(COPIES)('opens the original, which every write lands in: %s, %s', async (name, _, files) => {
		const at = await bench(files, ['emberfall/my-table'], ['emberfall']);
		const own = Object.keys(files).find((path) => path.startsWith('system')) ?? '';
		const mine = Object.keys(files).find((path) => path.startsWith(MINE)) ?? '';
		const copy = await copied(at, name);
		const before = copy();
		expect(before).toHaveLength(4);
		const { systems, problems, sameGames } = await at.compendiums.list();
		expect(sameGames).toEqual([{ used: EMBERFALL_PATH, isCopy: name === 'Emberfall 1', problem: problems[0] }]);
		expect(systems).toEqual([{ folder: EMBERFALL_PATH, id: 'emberfall', name: 'Emberfall' }]);
		expect(problems).toEqual([{
			file: `${name}/${own}`,
			said: `Its id "emberfall" is already used by the game in the folder Emberfall, so the folder ${name} is left out. If it is a copy, keep it as a backup, or delete it. If it is another game, give it an id of its own.`,
		}]);

		const { writer } = at;
		const add = { system: 'emberfall', kind: 'spell', book: TABLE, file: null, id: null, base: {}, spelled: undefined, typed: { name: 'Salt wall' } };
		expect(await writer.save(await at.request('my-table/long-tide-step', { fields: { range: { type: 'text', value: '60 paces' } } }))).toMatchObject({ state: 'saved', file: mine });
		expect(await writer.save(add)).toMatchObject({ state: 'saved', file: mine });
		expect(await writer.remove(await at.request('my-table/salt-oath', {}), () => undefined)).toMatchObject({ state: 'deleted', file: mine });
		const [spell] = EMBERFALL_SYSTEM.kinds;
		const added = [{ tag: 'a', name: 'Mishap', type: 'prose' as const, filter: false }];
		const kind = { system: 'emberfall', id: 'spell', spelled: undefined, typed: { added } };
		expect(await writer.kinds.save({ ...kind, book: null, file: own, base: spell as unknown as JsonObject })).toMatchObject({ state: 'saved', file: own });
		expect(await writer.kinds.save({ ...kind, book: TABLE, file: null, base: {}, typed: { added: [{ ...added[0], name: 'Mood' }] as typeof added } })).toMatchObject({ state: 'saved', file: mine });
		expect(copy()).toEqual(before);
		expect(new Set(at.writes.filter((one) => one.startsWith('process')))).toEqual(new Set([`process ${mine}`, `process ${own}`]));
	});

	it.each(['Emberfall 1', 'Backup'])('is left out too while the original\'s own file cannot be read, and opens once that is gone: %s', async (name) => {
		const at = await bench();
		await copied(at, name);
		await at.outside('system.json', text(EMBERFALL_SYSTEM).slice(0, -1));
		const { systems, problems } = await at.compendiums.list();
		expect(systems).toEqual([]);
		expect(problems).toHaveLength(2);
		expect(problems).toContainEqual({
			file: `${name}/system.json`,
			said: `It may be a copy of Emberfall/system.json, which cannot be read, so the folder ${name} is left out. Fix that file, or delete its folder to use this one.`,
		});
		await at.app.vault.delete(at.file('system.json'));
		expect((await at.compendiums.openAt('emberfall'))?.folder).toBe(`${ROOT}/${name}`);
	});

	it('that comes while the game is open takes nothing, and the original opens after it is gone and back', async () => {
		const at = await bench();
		const request = await at.request('my-table/long-tide-step', { fields: { range: { type: 'text', value: '60 paces' } } });
		const copy = await copied(at, 'Backup');
		const before = copy();
		expect(await at.writer.save(request)).toMatchObject({ state: 'saved' });
		expect([copy(), at.text('homebrew/my-table.json').includes('60 paces')]).toEqual([before, true]);
		const own = at.text('system.json');
		await at.app.vault.delete(at.file('system.json'));
		expect((await at.compendiums.openAt('emberfall'))?.folder).toBe(`${ROOT}/Backup`);
		await at.app.vault.create(`${EMBERFALL_PATH}/system.json`, own);
		expect((await at.compendiums.openAt('emberfall'))?.folder).toBe(EMBERFALL_PATH);
	});

	it('moves no other game and no other problem, and each copy has a line where its folder comes', async () => {
		const at = await bench();
		for (const name of ['Backup', 'Copy of Emberfall', 'Emberfall 1']) await copied(at, name);
		for (const [name, value] of [['Awry', '{'], ['Dunmere', text({ ...EMBERFALL_SYSTEM, system: { id: 'dunmere', name: 'Dunmere' } })], ['Zephyr', '{']] as const) {
			await at.app.vault.createFolder(`${ROOT}/${name}`);
			await at.app.vault.create(`${ROOT}/${name}/system.json`, value);
		}
		const { systems, problems, sameGames } = await at.compendiums.list();
		expect(systems.map(({ name }) => name)).toEqual(['Dunmere', 'Emberfall']);
		expect(problems.map(({ file }) => file)).toEqual(['Awry', 'Backup', 'Copy of Emberfall', 'Emberfall 1', 'Zephyr'].map((name) => `${name}/system.json`));
		expect(sameGames.map(({ used, problem }) => [used, problem])).toEqual(problems.slice(1, 4).map((problem) => [EMBERFALL_PATH, problem]));
	});

	it('is no copy by its name where it has another one, and is left out all the same', async () => {
		const at = await bench();
		await copied(at, 'Emberfall at sea');
		const { systems, problems, sameGames } = await at.compendiums.list();
		expect([systems.length, sameGames]).toEqual([1, [{ used: EMBERFALL_PATH, isCopy: false, problem: problems[0] }]]);
	});

	it('is another game where its own file has another id, broken neighbor or not', async () => {
		const at = await bench();
		await copied(at, 'Emberfall 2');
		await at.app.vault.modify(at.app.vault.getFileByPath(`${ROOT}/Emberfall 2/system.json`)!, text({ ...EMBERFALL_SYSTEM, system: { id: 'second', name: 'Second' } }));
		await at.outside('system.json', '{');
		expect((await at.compendiums.list()).systems.map(({ id }) => id)).toEqual(['second']);
	});
});

describe('whether a file may be written', () => {
	it('is no for one left out for its name, for a copy, and for one outside any game', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'core-rules.sheetbook': CORE_RULES, 'homebrew/my-table 1.json': MY_TABLE });
		await at.app.vault.create('loose.json', text(MY_TABLE));
		const opened = await at.compendiums.openAt('emberfall');
		const may = (path: string): boolean => at.compendiums.mayWrite(at.file(path) as never, EMBERFALL_PATH, opened);
		expect(['core-rules.sheetbook', 'core-rules.json', 'homebrew/my-table.json', 'homebrew/my-table 1.json', 'system.json'].map(may)).toEqual([true, false, true, false, true]);
		expect(at.compendiums.mayWrite(at.app.vault.getFileByPath('loose.json') as never, EMBERFALL_PATH, opened)).toBe(false);
		// Nor for a file of this game that is in another one's folder by now, read or not.
		for (const now of [opened, null]) expect(at.compendiums.mayWrite(at.file('system.json') as never, `${ROOT}/Saltmarsh`, now)).toBe(false);
		// Neither the game as it was read nor its name alone would have the copy written.
		await at.outside('core-rules.sheetbook', text(CORE_RULES));
		expect(['homebrew/my-table.json', 'homebrew/my-table 1.json'].map(may)).toEqual([true, false]);
	});

	it('is no for one that a file of the book\'s own name came beside since the game was read', async () => {
		const { 'homebrew/my-table.json': mine, ...rest } = EMBERFALL_FILES;
		const at = await bench({ ...rest, 'backup.json': mine });
		const opened = await at.compendiums.openAt('emberfall');
		const may = (now = opened): boolean => at.compendiums.mayWrite(at.file('backup.json') as never, EMBERFALL_PATH, now);
		await at.app.vault.create(`${EMBERFALL_PATH}/notes.json`, '{}');
		expect(may()).toBe(true);
		await at.app.vault.create(`${EMBERFALL_PATH}/homebrew/my-table.sheetbook`, text(mine));
		expect(may()).toBe(false);
	});

	describe('with the name of a copy, as a backup that was gone back to keeps', () => {
		const NUMBERED = 'homebrew/my-table 1.json';
		async function restored(more: Readonly<Record<string, unknown>> = {}): Promise<{ at: Awaited<ReturnType<typeof bench>>; may: () => boolean }> {
			const { 'homebrew/my-table.json': mine, ...rest } = EMBERFALL_FILES;
			const at = await bench({ ...rest, [NUMBERED]: mine, ...more });
			const opened = await at.compendiums.openAt('emberfall');
			return { at, may: () => at.compendiums.mayWrite(at.file(NUMBERED) as never, EMBERFALL_PATH, opened) };
		}

		it('is yes where its own file changed, or one that comes after it', async () => {
			const { at, may } = await restored({ 'homebrew/my-table 1 1.json': MY_TABLE });
			for (const path of ['system.json', 'homebrew/my-table 1 1.json']) {
				await at.outside(path, `${at.text(path)}\n`);
				expect(may(), path).toBe(true);
			}
		});

		it('is no where one that comes before it changed, whatever that held, and yes once the game is read again', async () => {
			for (const path of ['broken.json', 'core-rules.json']) {
				const { at, may } = await restored({ 'broken.json': '{' });
				await at.outside('system.json', `${at.text('system.json')}\n`);
				expect(may(), path).toBe(true);
				await at.outside(path, `${at.text(path)}\n`);
				expect(may(), path).toBe(false);
				const now = await at.compendiums.openAt('emberfall');
				await at.outside('system.json', `${at.text('system.json')}\n`);
				expect(at.compendiums.mayWrite(at.file(NUMBERED) as never, EMBERFALL_PATH, now), path).toBe(true);
			}
		});

		it('is no where the game cannot be read and the original is there', async () => {
			const { at } = await restored();
			const may = (): boolean => at.compendiums.mayWrite(at.file(NUMBERED) as never, EMBERFALL_PATH, null);
			await at.outside('system.json', '{');
			expect(may()).toBe(true);
			await at.app.vault.create(`${EMBERFALL_PATH}/homebrew/my-table.sheetbook`, text(MY_TABLE));
			expect(may()).toBe(false);
		});

		it('is no where one came that its book would have before it, and yes for one that comes after', async () => {
			for (const [path, is] of [['homebrew/table.json', false], ['homebrew/my-table.sheetbook', false], ['homebrew/my-table 2.json', true], ['homebrew/my-table 1 1.json', true]] as const) {
				const { at, may } = await restored();
				await at.app.vault.create(`${EMBERFALL_PATH}/${path}`, text(MY_TABLE));
				expect(may(), path).toBe(is);
			}
		});
	});

	it('is no for a part of a book with words after its name where the file named for the book changed, and yes where another did', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'homebrew/my-table-more.json': { book: { id: 'my-table', name: 'My table' }, entries: [{ id: 'x', kind: 'spell', name: 'X' }] } });
		const opened = await at.compendiums.openAt('emberfall');
		for (const [path, is] of [['core-rules.json', true], ['homebrew/my-table.json', false]] as const) {
			await at.outside(path, `${at.text(path)}\n`);
			expect(at.compendiums.mayWrite(at.file('homebrew/my-table-more.json') as never, EMBERFALL_PATH, opened), path).toBe(is);
		}
	});

	it('knows every file of a name, in any folder of the vault', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'Core-Rules.SHEETBOOK': CORE_RULES });
		await at.app.vault.create('core-rules.sheetbook', '{}');
		await at.app.vault.create(`${EMBERFALL_PATH}/core-rules.md`, '');
		expect(at.compendiums.filesNamed(`${EMBERFALL_PATH}/core-rules.sheetbook`).map(({ path }) => path).sort()).toEqual([`${EMBERFALL_PATH}/Core-Rules.SHEETBOOK`, `${EMBERFALL_PATH}/core-rules.json`]);
	});
});
