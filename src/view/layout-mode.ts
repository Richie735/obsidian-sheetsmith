/*
 * Which of its two views a layout file opens in, and the one switch between
 * them (`docs/features/layout-json-view.md` §1, §2).
 *
 * **One function behind every door**, the `open-as-sheet.ts` precedent: the
 * layout editor's **Edit as JSON** header action, its two blocks that offer the
 * same, the JSON view's **Edit in layout editor** action, and the **Toggle JSON
 * editing** command all call `toggleLayoutMode`, so the four cannot come to
 * switch four ways.
 *
 * **The mode is remembered per file, in memory only.** The plugin holds a set
 * of paths open as JSON (`SheetsmithPlugin.jsonLayouts`), which the toggle
 * writes, the vault's rename and delete follow (`layout-file-events.ts`), and
 * the layout editor reads on load to hand the leaf straight on. It is never
 * written to `data.json`, so it is gone when the plugin stops, and a leaf the
 * workspace restores comes back as whichever view it was, as any view does.
 *
 * **The leaf it is pressed in switches**, through `setViewState` with the other
 * type and the same file, so the switch goes through the path any file open
 * takes: the view being left lets go of its file (a pending visual edit written,
 * a dirty draft kept), and the next one loads it.
 */

import type { TFile, WorkspaceLeaf } from 'obsidian';
import type SheetsmithPlugin from '../main';
import { VIEW_TYPE_LAYOUT_EDITOR, VIEW_TYPE_LAYOUT_JSON } from './layout-view-types';

/** What the toggle needs of whichever view it is pressed in. */
export interface LayoutModeView {
	readonly leaf: WorkspaceLeaf;
	readonly file: TFile | null;
	/** The view's own element, whose window the deferred hand-off runs on. */
	readonly containerEl: HTMLElement;
	getViewType(): string;
	/**
	 * Called just before the leaf switches away, so a view that would otherwise
	 * say where its unsaved text went can stay quiet: the leaf is about to show
	 * the same file, and the next view says it (§5).
	 */
	leavingForToggle?(): void;
}

/** Whether `path` was last switched to the JSON view this session. */
export function opensAsJson(plugin: SheetsmithPlugin, path: string): boolean {
	return plugin.jsonLayouts.has(path);
}

/**
 * Switch the leaf `view` is in to the other view of the same file, and
 * remember which one the file is now in.
 */
export async function toggleLayoutMode(
	plugin: SheetsmithPlugin,
	view: LayoutModeView,
): Promise<void> {
	const file = view.file;
	if (file === null) return;
	const toJson = view.getViewType() !== VIEW_TYPE_LAYOUT_JSON;
	if (toJson) plugin.jsonLayouts.add(file.path);
	else plugin.jsonLayouts.delete(file.path);
	view.leavingForToggle?.();
	await view.leaf.setViewState({
		type: toJson ? VIEW_TYPE_LAYOUT_JSON : VIEW_TYPE_LAYOUT_EDITOR,
		state: { file: file.path },
	});
}

/**
 * Hand a leaf the layout editor just loaded `file` into on to the JSON view,
 * where that is the mode the file was last in.
 *
 * **Deferred by one turn**, never awaited from inside the load: the app is
 * still inside the `setViewState` that loaded the file, and a second one
 * started from within it would swap the view out from under the first. The
 * layout editor draws nothing for a file this returns true for, so the reader
 * never sees the visual pane flash.
 */
export function redirectToJson(
	plugin: SheetsmithPlugin,
	view: LayoutModeView,
	file: TFile,
): boolean {
	if (!opensAsJson(plugin, file.path)) return false;
	// The view's own window, which is a popout's where the leaf is in one
	// (`docs/PATTERNS.md` §5).
	view.containerEl.win.setTimeout(() => {
		// Gone, or moved on to another file, in the meantime: nothing to hand on.
		if (view.file !== file || view.leaf.view !== (view as unknown)) return;
		void view.leaf.setViewState({
			type: VIEW_TYPE_LAYOUT_JSON,
			state: { file: file.path },
		});
	}, 0);
	return true;
}

/** Follow a vault rename: a path open as JSON stays so under its new name. */
export function renameJsonLayout(
	plugin: SheetsmithPlugin,
	from: string,
	to: string,
): void {
	if (!plugin.jsonLayouts.delete(from)) return;
	plugin.jsonLayouts.add(to);
}

/** Follow a vault delete: a gone file is open in no mode. */
export function forgetJsonLayout(plugin: SheetsmithPlugin, path: string): void {
	plugin.jsonLayouts.delete(path);
}
