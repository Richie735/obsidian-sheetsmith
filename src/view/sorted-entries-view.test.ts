// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type SheetsmithPlugin from '../main';
import { takeSnapshot } from '../snapshots';
import { App, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin } from '../test/plugin-shell';
import { openView, showFile } from '../test/workspace';
import { closeAnchoredPanel } from '../ui/anchored-panel';
import { SheetView } from './sheet-view';
import { SnapshotView } from './snapshot-view';

/*
 * Where the reader's sort reaches and where it stops
 * (`docs/features/sorted-entries.md` D14): the sheet view hands a component its
 * sort outside compare and never inside it, the snapshot view never does, and
 * closing compare gives the live sheet back sorted, scrolled where it was, with
 * the stored entry untouched throughout.
 */

const LAYOUT = {
	name: 'L',
	components: [
		{
			id: 'gear',
			type: 'table',
			label: 'Gear',
			position: { col: 1, row: 1, width: 12, height: 5 },
			rowHeader: 'Item',
			openRows: true,
			columns: [{ key: 'Weight', type: 'number' }],
		},
		{
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: { col: 1, row: 6, width: 12, height: 5 },
			fields: [{ key: 'Level', type: 'number' }],
		},
	],
};
const CHARACTER = 'Characters/Mira.md';
const TEXT = [
	'---',
	'sheet-layout: L',
	'---',
	'',
	'## Gear',
	'',
	'| Item | Weight |',
	'|---|---|',
	'| Rations | 0.5 |',
	'| Rope | 10 |',
	'| Dagger | 1 |',
	'',
	'## Spells',
	'',
	...[
		['Fireball', '3'],
		['Shield', '1'],
		['Wish', '9'],
	].flatMap(([name, level]) => [`### ${name}`, '```sheet', `Level: ${level}`, '```', '']),
].join('\n');
const KEY = 'sheetsmith-sort:L';
const SORT = { version: 1, components: { gear: [{ by: 'Weight', dir: 'desc' }], spells: [{ by: 'Level', dir: 'asc' }] } };

let app: App;
let plugin: SheetsmithPlugin;
let snapshotPath: string;

const settle = async (): Promise<void> => {
	for (let i = 0; i < 4; i++) await new Promise((resolve) => window.setTimeout(resolve, 0));
};

function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}

/** The stored entry as the device holds it, compared as text. */
const stored = (): string => JSON.stringify(app.loadLocalStorage(KEY));

beforeEach(async () => {
	app = new App();
	document.body.replaceChildren();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/L.json`, JSON.stringify(LAYOUT));
	await app.vault.createFolder('Characters');
	const file = await app.vault.create(CHARACTER, TEXT);
	plugin = await loadPlugin(app);
	const source = { file, flushSave: async () => undefined, getViewData: () => TEXT };
	const taken = await takeSnapshot(plugin, source as never, 'Before', new Date(2026, 10, 20, 19, 0));
	if (!taken.ok) throw new Error(taken.error);
	snapshotPath = taken.path;
	app.saveLocalStorage(KEY, SORT);
});

afterEach(() => {
	closeAnchoredPanel();
	document.body.replaceChildren();
});

async function sheet(): Promise<SheetView> {
	const view = await openView(app, document.body, SheetView, plugin);
	await showFile(view, CHARACTER);
	await settle();
	return view;
}

const cell = (root: HTMLElement, id: string): HTMLElement | null =>
	root.querySelector<HTMLElement>(`[data-sheetsmith-component="${id}"]`);

/** The Table's row names in drawn order, read from the input or the text. */
function gear(root: HTMLElement): string[] {
	return Array.from(cell(root, 'gear')?.querySelectorAll<HTMLElement>('tbody tr th') ?? [])
		.map((th) => th.querySelector('input')?.value ?? th.textContent ?? '')
		.map((name) => name.trim())
		.filter((name) => name !== '');
}

/** The Record set's record names in drawn order. */
function spells(root: HTMLElement): string[] {
	return Array.from(cell(root, 'spells')?.querySelectorAll<HTMLElement>('.sheetsmith-record') ?? []).map(
		(record) =>
			record.querySelector<HTMLInputElement>('.sheetsmith-record-name-input')?.value ??
			record.querySelector('summary, .sheetsmith-record-summary')?.textContent?.trim() ??
			'',
	);
}

const buttons = (root: HTMLElement): number => root.querySelectorAll('.sheetsmith-sort-button').length;

describe('the sort on a view', () => {
	it('is handed to the components of a live sheet, and draws the sorted order', async () => {
		const view = await sheet();
		const root = view.contentEl;
		expect(buttons(root)).toBe(2);
		expect(gear(root)).toEqual(['Rope', 'Dagger', 'Rations']);
		expect(spells(root)).toEqual(['Shield', 'Fireball', 'Wish']);
	});

	it('is not handed over while comparing, which draws the note order with no button', async () => {
		const view = await sheet();
		expect(await view.enterCompare(fileAt(snapshotPath) as never)).toBeNull();
		await settle();
		const root = view.contentEl;
		expect(root.classList.contains('sheetsmith-comparing')).toBe(true);
		expect(buttons(root)).toBe(0);
		expect(gear(root)).toEqual(['Rations', 'Rope', 'Dagger']);
		expect(spells(root)).toEqual(['Fireball', 'Shield', 'Wish']);
		expect(stored()).toBe(JSON.stringify(SORT));
	});

	it('is never handed over by the snapshot view', async () => {
		const view = await openView(app, document.body, SnapshotView, plugin);
		await showFile(view, snapshotPath);
		await settle();
		const root = view.contentEl;
		expect(cell(root, 'gear')).not.toBeNull();
		expect(buttons(root)).toBe(0);
		expect(gear(root)).toEqual(['Rations', 'Rope', 'Dagger']);
		expect(spells(root)).toEqual(['Fireball', 'Shield', 'Wish']);
	});
});

describe('closing compare', () => {
	it('restores the sort and the scroll, and the stored entry never changes', async () => {
		const view = await sheet();
		const before = stored();
		expect(before).toBe(JSON.stringify(SORT));
		await view.enterCompare(fileAt(snapshotPath) as never);
		await settle();
		const root = view.contentEl;
		expect(gear(root)).toEqual(['Rations', 'Rope', 'Dagger']);
		expect(stored()).toBe(before);

		// Scrolled down and sideways while comparing: what closing finds.
		const wrapper = cell(root, 'gear')?.querySelector<HTMLElement>('.sheetsmith-table-wrapper');
		if (!wrapper) throw new Error('expected the table scroller');
		wrapper.scrollLeft = 140;
		root.scrollTop = 260;

		await view.leaveCompare('view');
		await settle();

		expect(root.classList.contains('sheetsmith-comparing')).toBe(false);
		expect(buttons(root)).toBe(2);
		expect(gear(root)).toEqual(['Rope', 'Dagger', 'Rations']);
		expect(spells(root)).toEqual(['Shield', 'Fireball', 'Wish']);
		expect(root.scrollTop).toBe(260);
		expect(cell(root, 'gear')?.querySelector<HTMLElement>('.sheetsmith-table-wrapper')?.scrollLeft).toBe(140);
		expect(stored()).toBe(before);
	});
});
