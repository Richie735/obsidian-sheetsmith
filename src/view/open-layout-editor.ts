/*
 * Opening the layout editor, for the command, the settings tab, the compendium
 * editor's **Use it in a layout**, and the compendium picker's way to the list whose
 * setup is at fault.
 *
 * Its own module, as `sheet-view-type.ts` is: the layout editor's view opens the
 * compendium editor, whose view opens this.
 */

import type { FileView, TFile } from 'obsidian';
import { listLayouts } from '../layouts';
import type SheetsmithPlugin from '../main';
import { VIEW_TYPE_LAYOUT_EDITOR } from './layout-view-types';

/**
 * Show the layout editor, reusing the pane when one is already open.
 *
 * A tab rather than a split. Where the pane sits relative to a sheet is the
 * author's arrangement to make, and opening into a split would decide it for
 * them every time.
 *
 * An open pane is revealed rather than re-opened, and that is not tidiness: a
 * `setViewState` on the leaf would hand the view a state naming another file,
 * so running the command while the pane was open on the third layout would land
 * the author back on the first.
 *
 * **With none open, a new tab opens on the first layout in the folder** — the
 * pane is bound to a file and never chooses one for itself once open, so the
 * command is where "the first layout" is still decided — or on the vacant state
 * where the folder holds none.
 */
export async function openLayoutEditor(
	plugin: SheetsmithPlugin,
): Promise<void> {
	const { workspace } = plugin.app;
	const open = workspace.getLeavesOfType(VIEW_TYPE_LAYOUT_EDITOR)[0];
	if (open) {
		await workspace.revealLeaf(open);
		return;
	}
	const first = listLayouts(plugin.app, plugin.settings.layoutFolder)[0];
	const leaf = workspace.getLeaf('tab');
	await leaf.setViewState({
		type: VIEW_TYPE_LAYOUT_EDITOR,
		active: true,
		state: first ? { file: first.path } : {},
	});
	await workspace.revealLeaf(leaf);
}

/**
 * Show one layout with one of its components selected, in the tab already on that
 * layout or in a new one.
 *
 * **A layout last edited as JSON opens in the visual editor**, since there is
 * nothing to select in its text; a tab that shows the text stays as it is.
 */
export async function openLayoutEditorOn(plugin: SheetsmithPlugin, layout: TFile, component: string): Promise<void> {
	const { workspace } = plugin.app;
	const open = workspace
		.getLeavesOfType(VIEW_TYPE_LAYOUT_EDITOR)
		.find((leaf) => (leaf.view as Partial<FileView>).file === layout || leaf.getViewState().state?.file === layout.path);
	const selected = { selection: component };
	if (open !== undefined) {
		await workspace.revealLeaf(open);
		open.setEphemeralState(selected);
		return;
	}
	plugin.jsonLayouts.delete(layout.path);
	const leaf = workspace.getLeaf('tab');
	await leaf.setViewState({ type: VIEW_TYPE_LAYOUT_EDITOR, active: true, state: { file: layout.path } }, selected);
	await workspace.revealLeaf(leaf);
}
