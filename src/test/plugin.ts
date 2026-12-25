/*
 * The plugin object a surface is constructed with, outside the app.
 *
 * Scaffolding, not a test case (`docs/PATTERNS.md` §2), and a module rather than
 * a helper in a test file for the reason `workspace.ts` gives beside it: the cast
 * is the point. The real class extends Obsidian's `Plugin`, the stub is a double
 * for that rather than an implementation of it, and every call site would
 * otherwise carry the same `as unknown` and the same paragraph explaining it.
 *
 * **The member list is the whole value of having one copy.** It is what the
 * surfaces actually reach and nothing else, so a surface that grows a
 * dependency on the plugin fails here and has to be added deliberately. Three
 * copies had drifted that way already: the harness's declared
 * `markdownOverrides`, `loadSettings`, `addSettingTab`, `registerView`,
 * `registerEvent` and `addCommand`, none of which anything ever called, which is
 * exactly the "pretending otherwise would hide which members are reached" the
 * comment above it was warning about.
 */

import type { App as ObsidianApp } from 'obsidian';
import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import { OwnBooks } from '../compendium-own';
import { CompendiumWriter } from '../compendium-writer';
import { Compendiums } from '../compendiums';
import type SheetsmithPlugin from '../main';
import { UnsavedLayouts } from '../editor/unsaved-layouts';
import { DEFAULT_SETTINGS } from '../settings';
import { App } from './obsidian-stub';

/**
 * The folder the stand-in plugin looks for layouts in.
 *
 * Shared because it has to agree in two places at once: the plugin's own
 * `layoutFolder`, and the paths a caller writes its layout files to. Two copies
 * of that agreeing is what one name says for free.
 */
export const LAYOUT_FOLDER = 'Sheetsmith layouts';

export function fakePlugin(app: App): SheetsmithPlugin {
	const settings = { ...DEFAULT_SETTINGS, layoutFolder: LAYOUT_FOLDER };
	const real = app as unknown as ObsidianApp;
	const compendiums = new Compendiums(real, () => settings.compendiumFolder);
	const ownBooks = new OwnBooks(
		{ held: () => settings.ownBooks, keep: async (books) => void (settings.ownBooks = books) },
		{ held: () => settings.ownGames, keep: async (games) => void (settings.ownGames = games) },
	);
	return {
		app,
		settings,
		compendiums,
		ownBooks,
		compendiumWriter: new CompendiumWriter(real, compendiums, ownBooks),
		compendiumDrafts: new CompendiumDrafts(deviceStorage(app)),
		unsavedLayouts: new UnsavedLayouts(),
		jsonLayouts: new Set<string>(),
		async saveSettings() {},
	} as unknown as SheetsmithPlugin;
}
