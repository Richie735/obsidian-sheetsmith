// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { convertJsonCompendiums } from '../compendium-conversion';
import { registerCompendiumEvents } from '../compendiums';
import { parseLayout, serialiseLayout } from '../parse/layout';
import { NO_CHANGES } from '../parse/safe-text-changes';
import { takeSnapshot } from '../snapshots';
import { STARTERS } from '../starters';
import { EMBERFALL_FILES, EMBERFALL_LAYOUT, systemOf } from '../test/compendium-example';
import { character } from '../test/compendium-sheet';
import { EMBERFALL_PATH, openEmberfall, settled } from '../test/emberfall-vault';
import { openView, showFile } from '../test/workspace';
import { Notice } from '../test/obsidian-stub';
import { compendiumContext, tieSource } from './compendium-context';
import { SheetView } from './sheet-view';
import { SnapshotView } from './snapshot-view';

/*
 * What a sheet reads, draws and offers of a compendium, and what one that uses
 * none does not. The pick itself is `compendium-picker.test.ts`'s.
 */

const PICKED = character(
	'\n## Spells\n\n### Typed\n\nMine.\n\n### Lash\n\n```sheet\nLevel: 0\nCompendium entry: core-rules/ember-lash\n```\n\nSparks.\n\n### Step\n\n```sheet\nCompendium entry: core-rules/tide-step\n```\n',
);
const SOURCE = '.sheetsmith-record-source';
const PICK = '.sheetsmith-record-pick';
const ALL_FILES = ['core-revised.json', 'core-rules.json', 'homebrew/my-table.json', 'system.json'];

const open = (root: HTMLElement, name: string): void => {
	root.querySelector<HTMLButtonElement>(`[aria-label="Open ${name}"]`)?.click();
};
const lines = (root: HTMLElement): string[] =>
	Array.from(root.querySelectorAll(SOURCE)).map((line) => line.textContent ?? '');

beforeEach(() => document.body.replaceChildren());

describe('what a tie leads to', () => {
	const { 'core-rules.json': _gone, ...without } = EMBERFALL_FILES;

	it('is the entry, or every entry that replaced it, or nothing', () => {
		expect(tieSource('core-rules/ember-lash', 'emberfall', systemOf(EMBERFALL_FILES))).toEqual({
			state: 'found',
			title: 'Ember lash (Core rules)',
		});
		const system = systemOf(without);
		expect(tieSource('core-rules/tide-step', 'emberfall', system)).toEqual({
			state: 'gone',
			system: 'Emberfall',
			replacedBy: ['Tide step (Core rules, revised)', 'Tide step, the long way (My table)'],
		});
		expect(tieSource('core-rules/gone', 'emberfall', system)).toMatchObject({ state: 'gone', replacedBy: [] });
		expect(tieSource('core-rules/gone', 'emberfall', null)).toEqual({ state: 'no system', system: 'emberfall' });
	});
});

describe('when a sheet reads the compendium', () => {
	it('is once a picked record is opened, and once for two of them', async () => {
		const { section, reads } = await openEmberfall(PICKED);
		open(section('spells'), 'Typed');
		await settled();
		expect(reads).toEqual([]);
		open(section('spells'), 'Lash');
		await settled();
		open(section('spells'), 'Step');
		await settled();
		expect([...reads].map((path) => path.replace('Emberfall/', '')).sort()).toEqual(ALL_FILES);
		expect(lines(section('spells'))).toEqual(['From Ember lash (Core rules)', 'From Tide step (Core rules)']);
	});

	it('is never where the layout names no system, and the record keeps its bytes', async () => {
		const { compendium: _none, ...layout } = EMBERFALL_LAYOUT;
		const { section, reads, text } = await openEmberfall(PICKED, { layout });
		const list = section('spells');
		open(list, 'Lash');
		await settled();
		expect([reads, lines(list), list.querySelector(PICK)]).toEqual([[], [], null]);
		const range = section('spells').querySelector<HTMLInputElement>('[aria-label="Lash Range"]');
		if (range === null) throw new Error('no field');
		range.focus();
		range.value = 'Near';
		range.dispatchEvent(new Event('input', { bubbles: true }));
		range.dispatchEvent(new Event('change', { bubbles: true }));
		range.blur();
		await settled();
		expect(text()).toBe(
			PICKED.replace('core-rules/ember-lash\n', 'core-rules/ember-lash\nRange: Near\n'),
		);
		expect(reads).toEqual([]);
	});
});

/** A tie is a book and an entry and holds no path (`docs/features/compendium-file-type.md`, **Q3**). */
describe('a picked record whose book\'s file has another name', () => {
	/** What the records that are open say. */
	const told = (root: HTMLElement): string[] => lines(root).filter((one) => one !== '');

	it.each<[string, (path: string) => string | null]>([
		['renamed', () => 'Our rules.json'],
		['moved within the game', () => 'books/core-rules.json'],
		['converted, with every other', () => null],
	])('finds its entry where that was %s, and the note keeps its bytes', async (_, to) => {
		const { app, plugin, section, text } = await openEmberfall(PICKED);
		registerCompendiumEvents({ ...plugin, registerEvent: () => undefined } as never);
		open(section('spells'), 'Lash');
		await settled();
		expect(told(section('spells'))).toEqual(['From Ember lash (Core rules)']);
		const [file] = app.vault.getFiles().filter(({ path }) => path === `${EMBERFALL_PATH}/core-rules.json`);
		if (file === undefined) throw new Error('no book');
		const path = to(file.path);
		if (path === null) await convertJsonCompendiums(plugin);
		else {
			if (path.includes('/')) await app.vault.createFolder(`${EMBERFALL_PATH}/books`);
			await app.fileManager.renameFile(file, `${EMBERFALL_PATH}/${path}`);
		}
		await settled();
		expect(file.path).not.toBe(`${EMBERFALL_PATH}/core-rules.json`);
		open(section('spells'), 'Step');
		await settled();
		expect(lines(section('spells'))).toEqual(['From Ember lash (Core rules)', 'From Tide step (Core rules)']);
		expect(text()).toBe(PICKED);
	});

	it('stays, and says its entry is gone, where the file was deleted', async () => {
		const { app, plugin, section, text } = await openEmberfall(PICKED);
		registerCompendiumEvents({ ...plugin, registerEvent: () => undefined } as never);
		await app.vault.delete(app.vault.getFileByPath(`${EMBERFALL_PATH}/core-rules.json`)!);
		open(section('spells'), 'Lash');
		await settled();
		expect(told(section('spells'))).toEqual([expect.stringMatching(/^From core-rules\/ember-lash, which is not in the Emberfall compendium\./)]);
		expect(text()).toBe(PICKED);
	});
});

describe('an edit under a record that is open', () => {
	const held = PICKED.replace('core-rules/tide-step\n', 'core-rules/tide-step\nRange: Far\n');
	type Sheet = Awaited<ReturnType<typeof openEmberfall>>;
	const lineOf = (sheet: Sheet): HTMLButtonElement => sheet.section('spells').querySelectorAll<HTMLButtonElement>('.sheetsmith-record-source-open')[0]!;
	const field = (sheet: Sheet, name: string): HTMLInputElement => sheet.section('spells').querySelector<HTMLInputElement>(`[aria-label="${name}"]`)!;
	/** Type in Lash, go on to something else, and answer about the entry only when told. */
	async function editing(sheet: Sheet, to: (sheet: Sheet) => HTMLElement, fails = false): Promise<() => Promise<void>> {
		const { compendiums } = sheet.plugin;
		const real = compendiums.open.bind(compendiums);
		let go = (): void => undefined;
		const gate = new Promise<void>((resolve) => (go = resolve));
		compendiums.open = async (id) => {
			await gate;
			if (fails) throw new Error('disk gone');
			return real(id);
		};
		const range = field(sheet, 'Lash Range');
		range.focus();
		range.value = 'Near';
		range.dispatchEvent(new Event('input', { bubbles: true }));
		const next = to(sheet);
		next.focus();
		range.dispatchEvent(new Event('change', { bubbles: true }));
		await settled();
		expect([next.isConnected, sheet.text().includes('Range: Near')]).toEqual([false, true]);
		return async () => {
			go();
			await settled();
		};
	}
	async function lashOpen(): Promise<Sheet> {
		const sheet = await openEmberfall(held);
		registerCompendiumEvents({ ...sheet.plugin, registerEvent: () => undefined } as never);
		open(sheet.section('spells'), 'Lash');
		await settled();
		return sheet;
	}

	it('leaves focus on the line of a found entry, before its answer and after', async () => {
		const sheet = await lashOpen();
		const answer = await editing(sheet, lineOf);
		expect([document.activeElement === lineOf(sheet), lineOf(sheet).textContent]).toEqual([true, '']);
		await answer();
		expect([document.activeElement === lineOf(sheet), lineOf(sheet).textContent]).toEqual([true, 'From Ember lash (Core rules)']);
	});

	it.each<[string, boolean, boolean]>([['found', false, false], ['gone', true, false], ['not to be read', false, true]])('leaves focus on a field of a later record, with an entry that is %s', async (_, gone, fails) => {
		const sheet = await lashOpen();
		if (gone) await sheet.app.vault.delete(sheet.app.vault.getFileByPath(`${EMBERFALL_PATH}/core-rules.json`)!);
		await settled();
		const answer = await editing(sheet, (one) => field(one, 'Step Range'), fails);
		expect(document.activeElement).toBe(field(sheet, 'Step Range'));
		await answer();
		expect([document.activeElement === field(sheet, 'Step Range'), lineOf(sheet).hidden]).toEqual([true, gone || fails]);
	});
});

describe('a pick that cannot be written', () => {
	it('says so where the check itself fails, and adds nothing', async () => {
		const { app, plugin } = await openEmberfall(PICKED);
		const added: unknown[] = [];
		const context = compendiumContext({
			app: app as never,
			compendiums: plugin.compendiums,
			system: 'emberfall',
			names: new Map(),
			refusal: () => Promise.reject(new Error('disk gone')),
			trial: () => {
				throw new Error('nothing was picked');
			},
		});
		Notice.messages.length = 0;
		context.pick({
			kind: 'spell',
			noun: 'Spell',
			ties: [],
			names: [],
			convert: ({ tie, name }) => ({ tie, name, fields: {}, body: '', shown: [], does: [], said: [], changed: NO_CHANGES, mark: null }),
			together: (picks) => picks.map(({ record }) => record),
			word: () => null,
			add: (records) => added.push(...records),
		});
		await settled();
		document.querySelector<HTMLInputElement>('.sheetsmith-compendium-picker-row input')?.click();
		document.querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-add')?.click();
		await settled();
		expect(added).toEqual([]);
		expect(Notice.messages).toEqual(['No spell was added: disk gone']);
	});
});

describe('a snapshot and a compare', () => {
	it('draw neither the button nor the source line', async () => {
		const { app, plugin, view, file } = await openEmberfall(PICKED);
		const taken = await takeSnapshot(plugin, view, 'Then', new Date(2026, 11, 7, 14, 32));
		if (!taken.ok) throw new Error(taken.error);
		const snapshot = await openView(app, document.body, SnapshotView, plugin);
		await showFile(snapshot, taken.path);
		await settled();
		open(snapshot.contentEl, 'Lash');
		await settled();
		expect(snapshot.contentEl.querySelector('.sheetsmith-record')).not.toBeNull();
		expect(snapshot.contentEl.querySelector(`${PICK}, ${SOURCE}`)).toBeNull();

		const sheet = await openView(app, document.body, SheetView, plugin);
		await showFile(sheet, file.path);
		await settled();
		expect(sheet.contentEl.querySelector(PICK)).not.toBeNull();
		const { compare } = sheet as unknown as { compare: { enter: (file: unknown) => Promise<string | null> } };
		expect(await compare.enter(app.vault.getFileByPath(taken.path))).toBeNull();
		await settled();
		expect(sheet.contentEl.querySelector('.sheetsmith-record')).not.toBeNull();
		expect(sheet.contentEl.querySelector(`${PICK}, ${SOURCE}`)).toBeNull();
	});
});

describe('a layout that uses no compendium', () => {
	it.each(STARTERS.map(({ name, source }) => [name, source] as const))(
		'%s: saves the same bytes, draws nothing new and reads nothing',
		async (_name, source) => {
			const text = JSON.stringify(source, null, '\t') + '\n';
			expect(serialiseLayout(parseLayout(text))).toBe(text);
			const { view, reads, text: held } = await openEmberfall(character(), { layout: source });
			const before = held();
			expect(view.contentEl.querySelector('.sheetsmith-grid')).not.toBeNull();
			expect(view.contentEl.querySelector(`${PICK}, ${SOURCE}, .sheetsmith-record-foot`)).toBeNull();
			// The foot to the byte as it was before there was a compendium: **Add**
			// and the sort button, straight in the box after the list.
			for (const box of Array.from(view.contentEl.querySelectorAll('.sheetsmith-record-set-box'))) {
				const [add, sort] = Array.from(box.children).slice(-2);
				expect(box.querySelectorAll('button.sheetsmith-record-add')).toHaveLength(1);
				expect(add?.outerHTML).toMatch(
					/^<button class="sheetsmith-record-add" data-sheetsmith-write-only="remove" type="button"><span class="sheetsmith-record-add-label">Add [^<]+<\/span><\/button>$/,
				);
				expect(sort?.className).toBe('sheetsmith-sort-button sheetsmith-record-sort');
			}
			for (const add of Array.from(view.contentEl.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-add')).slice(0, 1)) {
				add.click();
				await settled();
				expect(held()).not.toBe(before);
			}
			expect(reads).toEqual([]);
		},
	);
});
