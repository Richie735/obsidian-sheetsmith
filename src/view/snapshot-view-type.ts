/*
 * The view type a snapshot opens in, and the state that asks a leaf for it
 * (`docs/features/character-snapshots.md`).
 *
 * Its own module, as `layout-view-types.ts` is, because the list and the take
 * open a snapshot while the snapshot view's own menu opens the list: kept in
 * `snapshot-view.ts`, the name made the list import the view that imports it.
 */

import type { ViewState } from 'obsidian';

export const VIEW_TYPE_SNAPSHOT = 'sheetsmith-snapshot';

/** What a leaf is asked for in order to show `path` as a snapshot; `sheetViewState`'s twin. */
export function snapshotViewState(path: string): ViewState {
	return { type: VIEW_TYPE_SNAPSHOT, state: { file: path } };
}
