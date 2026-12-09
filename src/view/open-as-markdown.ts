/*
 * The way from a drawn note to its text: the sheet's **Open as Markdown**, and
 * the snapshot view's (`docs/features/character-snapshots.md`).
 *
 * One function for two views because what it does is a rule rather than a
 * call: the choice is remembered for the session in `markdownOverrides`, so
 * auto-open does not flip the note back at its next arrival (`auto-open.ts`),
 * and **Open as sheet** is the way back. A view that forgot the first half
 * would flip back the moment the reader looked away.
 */

import type { TFile, WorkspaceLeaf } from 'obsidian';
import type SheetsmithPlugin from '../main';

/** Show `file` as plain markdown in `leaf`, and remember the choice for the session. */
export function showAsMarkdown(
	plugin: SheetsmithPlugin,
	leaf: WorkspaceLeaf,
	file: TFile | null,
): void {
	if (!file) return;
	plugin.markdownOverrides.add(file.path);
	void leaf.setViewState({ type: 'markdown', state: { file: file.path } });
}
