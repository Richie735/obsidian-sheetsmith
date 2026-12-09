// @vitest-environment happy-dom
/*
 * No path that acts on a live character acts on a snapshot of one
 * (`docs/features/character-snapshots.md` § No path treats a snapshot as a
 * character): one case per row of that table, each against a snapshot the take
 * wrote beside the character it was taken of, on the same layout.
 *
 * A file of its own at `src/`, on `expression-context-coverage.test.ts`'s
 * argument: it guards paths in four modules and belongs to none of them. The
 * routing rows (auto-open, **Open as sheet**) and the snapshot view's own lack
 * of a trigger bar are `view/snapshot-view.test.ts`'s, which opens the views
 * they route between; a `SheetView` handed a snapshot is here.
 */

import type { App as ObsidianApp } from 'obsidian';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrateComponentRename } from './component-rename-migration';
import { notesReadingId } from './id-rename-report';
import { countNotesNaming, layoutCandidates } from './layout-notes';
import { listLayouts } from './layouts';
import type SheetsmithPlugin from './main';
import { Layout } from './parse/layout';
import { countAdoptions } from './section-adoption';
import { takeSnapshot } from './snapshots';
import { App, TFile } from './test/obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from './test/plugin';
import { settle } from './test/sheet-on-note';
import { openView } from './test/workspace';
import { ComponentConfig } from './types';
import { SheetView } from './view/sheet-view';

const LAYOUT: Layout = {
	name: 'L',
	components: [
		{ id: 'pool', type: 'pool', label: 'HP', position: { col: 1, row: 1, width: 2, height: 1 } },
		{
			id: 'inventory',
			type: 'table',
			label: 'Inventory',
			position: { col: 1, row: 2, width: 6, height: 2 },
			rowHeader: 'Item',
			openRows: true,
			columns: [{ key: 'Effect', type: 'modifier' }],
		} as ComponentConfig,
	],
	// What a sheet acts on once it has a character: a reset to draw and a value
	// to write into the note's frontmatter. The snapshot must reach neither.
	triggers: ['Long rest'],
	promotedFields: [{ name: 'pool', property: 'hp' }],
};
const CHARACTER = 'Characters/Aramil.md';
const CHARACTER_TEXT =
	'---\nsheet-layout: L\n---\n\n## HP\n```sheet\ncurrent: 7\n```\n\n## Inventory\n\n| Item | Effect |\n|---|---|\n| Amulet | pool += 2 |\n';

let app: App;

/** The file at `path`, or a failure naming the path. */
function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}
let plugin: SheetsmithPlugin;
let snapshot: string;
const obsidian = (): ObsidianApp => app as unknown as ObsidianApp;

beforeEach(async () => {
	app = new App();
	plugin = fakePlugin(app);
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/L.json`, JSON.stringify(LAYOUT));
	await app.vault.createFolder('Characters');
	const file = await app.vault.create(CHARACTER, CHARACTER_TEXT);
	const source = { file, flushSave: async () => undefined, getViewData: () => CHARACTER_TEXT };
	const taken = await takeSnapshot(plugin, source as never, 'Level 3', new Date(2026, 11, 7, 14, 32));
	if (!taken.ok) throw new Error(taken.error);
	snapshot = taken.path;
});

describe('a snapshot beside its character, on the same layout', () => {
	it('is no candidate for the layout, and is not counted as naming it', async () => {
		expect(layoutCandidates(obsidian(), 'L').map(({ file }) => file.path)).toEqual([CHARACTER]);
		expect(await countNotesNaming(obsidian(), 'L')).toBe(1);
	});

	it('is left byte for byte by a label rename that migrates the character', async () => {
		const before = app.vault.rawContent(snapshot);

		const summary = await migrateComponentRename(obsidian(), 'L', { kind: 'label', from: 'HP', to: 'Hit points' });

		expect(summary.renamed).toBe(1);
		expect(app.vault.rawContent(CHARACTER)).toContain('## Hit points\n');
		expect(app.vault.rawContent(snapshot)).toBe(before);
	});

	it('is not counted by the adoption report', async () => {
		expect(await countAdoptions(obsidian(), 'L', ['HP', 'Inventory'])).toEqual({
			notes: 1,
			labels: ['HP', 'Inventory'],
		});
	});

	it('is not named by the id rename report', async () => {
		expect(await notesReadingId(obsidian(), LAYOUT, 'L', 'pool')).toEqual({
			names: ['Aramil'],
			unreadable: 0,
		});
	});

	it('is not counted by the level reorder report, which asks for one label', async () => {
		// The question `layout-editor.ts`'s `persistReorder` and the JSON view's
		// Apply put, for the component whose level list moved.
		expect((await countAdoptions(obsidian(), 'L', ['HP'])).notes).toBe(1);
	});

	it('is refused by a sheet handed it: no reset, no promoted write', async () => {
		const sheetOn = async (path: string): Promise<SheetView> => {
			const view = await openView(app, document.body, SheetView, plugin);
			await (view as unknown as { onLoadFile(file: TFile): Promise<void> }).onLoadFile(fileAt(path));
			await settle();
			return view;
		};
		// The control: the same sheet on the character draws the reset and
		// writes the promoted value, so the absence below is the snapshot's.
		const live = await sheetOn(CHARACTER);
		expect(live.containerEl.querySelector('.sheetsmith-triggers')).not.toBeNull();
		expect(live.getViewData()).toContain('\nhp: 7\n');
		const before = app.vault.rawContent(snapshot);

		const refused = await sheetOn(snapshot);

		expect(refused.containerEl.textContent).toContain('Note has no sheet-layout property in its frontmatter.');
		expect(refused.containerEl.querySelector('.sheetsmith-triggers, .sheetsmith-trigger')).toBeNull();
		expect(refused.getViewData()).toBe(before);
		await refused.save();
		expect(app.vault.rawContent(snapshot)).toBe(before);
	});

	it('is never offered by the layout picker, even moved into the layout folder', async () => {
		await app.fileManager.renameFile(fileAt(snapshot), `${LAYOUT_FOLDER}/Aramil - Level 3.md`);

		expect(listLayouts(obsidian(), LAYOUT_FOLDER).map((file) => file.basename)).toEqual(['L']);
	});

	it('is the plugin’s own output, holding the character’s sections', () => {
		const file = fileAt(snapshot);
		expect(app.vault.rawContent(snapshot)).toContain('| Amulet | pool += 2 |');
		expect(app.metadataCache.getFileCache(file)?.frontmatter?.['sheet-layout']).toBeUndefined();
	});
});
