/*
 * The three hops a write to a layout file makes into every open sheet view.
 *
 * **Three consumers, so one module** (`docs/PATTERNS.md` §1): the layout editor
 * pane after its own writes, the JSON view after an Apply
 * (`docs/features/layout-json-view.md` §7), and the vault's own file events
 * (`layout-file-events.ts`), which redraw a sheet whose layout arrived, moved
 * or went. Each kept its own loop over `openSheetViews` until the third came,
 * and a loop is short enough that the copies would only ever drift in what they
 * do between the sheets, which is the part that matters.
 *
 * **Sequential, never `Promise.all`**, for the flush and the reload: these are
 * vault writes and reads, and the migration that runs between them reads every
 * one of the same files. The count is the number of sheets a reader has open.
 */

import type { App } from 'obsidian';
import { openSheetViews } from './sheet-view';

/** Redraw every open sheet from what it holds, which re-resolves its layout. */
export function refreshSheets(app: App): void {
	for (const sheet of openSheetViews(app)) sheet.refresh();
}

/**
 * Every open sheet writes what it holds, before something rewrites or counts
 * the notes underneath them: a sheet's edits reach disk through a two-second
 * debounce, so a scan would read what the reader typed a moment ago as absent.
 */
export async function flushSheets(app: App): Promise<void> {
	for (const sheet of openSheetViews(app)) await sheet.flushSave();
}

/**
 * Every open sheet re-reads its file and redraws: the pair of `flushSheets`,
 * for after the notes were rewritten. A sheet refreshed from its own memory
 * would draw a renamed component blank and then save the old heading back.
 */
export async function reloadSheets(app: App): Promise<void> {
	for (const sheet of openSheetViews(app)) await sheet.reload();
}
