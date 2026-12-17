// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { LayoutEditorView } from './layout-editor-view';
import { LayoutJsonView } from './layout-json-view';
import type SheetsmithPlugin from '../main';
import { serialiseLayout } from '../parse/layout';
import { App } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin, pressCommand } from '../test/plugin-shell';
import { openView, showFile } from '../test/workspace';

/*
 * Which view a layout file opens in, and the switch between them
 * (`docs/features/layout-json-view.md` §1): the same leaf both ways, a fresh
 * open of a path last switched to JSON landing there again, the memory
 * following a rename and a delete, and none of it reaching plugin data.
 */

const ALPHA = `${LAYOUT_FOLDER}/Alpha.sheetsmith`;
const BETA = `${LAYOUT_FOLDER}/Beta.sheetsmith`;

function layout(name: string): string {
	return serialiseLayout({
		name,
		columns: 6,
		components: [
			{ id: 'hp', type: 'card', label: 'HP', position: { col: 1, row: 1, width: 2, height: 1 } },
		],
	});
}

async function tick(): Promise<void> {
	await new Promise((resolve) => window.setTimeout(resolve, 0));
}

async function opened(): Promise<{ app: App; plugin: SheetsmithPlugin; pane: LayoutEditorView }> {
	const app = new App();
	app.workspace.swapsViews = true;
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(ALPHA, layout('Alpha'));
	await app.vault.create(BETA, layout('Beta'));
	const plugin = await loadPlugin(app);
	const pane = await openView(app, document.body, LayoutEditorView, plugin);
	await showFile(pane, ALPHA);
	await app.workspace.revealLeaf(pane.leaf as never);
	return { app, plugin, pane };
}

/** The view showing in the pane's leaf now. */
function shown(pane: LayoutEditorView): unknown {
	return (pane.leaf as unknown as { view: unknown }).view;
}

async function toggle(plugin: SheetsmithPlugin): Promise<void> {
	pressCommand(plugin, 'toggle-layout-json');
	await tick();
	await tick();
}

describe('switching a layout between its two views', () => {
	it('switches the same leaf both ways, on the same file', async () => {
		const { plugin, pane } = await opened();
		const leaf = pane.leaf;

		await toggle(plugin);
		const json = shown(pane);
		expect(json).toBeInstanceOf(LayoutJsonView);
		expect((json as LayoutJsonView).leaf).toBe(leaf);
		expect((json as LayoutJsonView).file?.path).toBe(ALPHA);
		expect(plugin.jsonLayouts.has(ALPHA)).toBe(true);

		await toggle(plugin);
		const visual = shown(pane);
		expect(visual).toBeInstanceOf(LayoutEditorView);
		expect((visual as LayoutEditorView).file?.path).toBe(ALPHA);
		expect(plugin.jsonLayouts.has(ALPHA)).toBe(false);
	});

	it('offers the command only while either view is active on a file', async () => {
		const { app, plugin } = await opened();
		expect(pressCommand(plugin, 'toggle-layout-json', true)).toBe(true);
		await app.workspace.revealLeaf(app.workspace.getLeaf(true));
		expect(pressCommand(plugin, 'toggle-layout-json', true)).toBe(false);
	});

	it('opens a path last switched to JSON in the JSON view again, before drawing it', async () => {
		const { plugin, pane } = await opened();
		await toggle(plugin);
		const json = shown(pane) as LayoutJsonView;
		// Elsewhere, and back to Alpha through the layout editor: as a click in
		// the file explorer opens a `.sheetsmith` file.
		await json.leaf.setViewState({ type: 'sheetsmith-layout-editor', state: { file: BETA } });
		await tick();
		const visual = shown(pane) as LayoutEditorView;
		expect(visual.file?.path).toBe(BETA);

		await showFile(visual, ALPHA);
		await tick();

		const again = shown(pane);
		expect(again).toBeInstanceOf(LayoutJsonView);
		expect((again as LayoutJsonView).file?.path).toBe(ALPHA);
	});

	it('follows a rename, and forgets a deleted file', async () => {
		const { app, plugin } = await opened();
		await toggle(plugin);
		const moved = `${LAYOUT_FOLDER}/Gamma.sheetsmith`;

		await app.vault.rename(app.vault.getFileByPath(ALPHA)!, moved);
		expect(plugin.jsonLayouts.has(ALPHA)).toBe(false);
		expect(plugin.jsonLayouts.has(moved)).toBe(true);

		await app.vault.delete(app.vault.getFileByPath(moved)!);
		expect(plugin.jsonLayouts.has(moved)).toBe(false);
	});

	it('writes nothing to plugin data', async () => {
		const { plugin } = await opened();
		const save = vi.spyOn(plugin, 'saveData');

		await toggle(plugin);
		await toggle(plugin);

		expect(save).not.toHaveBeenCalled();
	});
});
