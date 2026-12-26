// @vitest-environment happy-dom
import type { App as ObsidianApp } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Compendiums } from './compendiums';
import { readBook } from './parse/compendium';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from './test/compendium-example';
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
