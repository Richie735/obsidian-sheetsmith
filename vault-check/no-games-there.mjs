/*
 * The compendium folder set to one that does not exist, so the editor has no games
 * and nothing has to be made or taken away for it
 * (`docs/features/compendium-editor-layout.md` § More, one line per cell, and smaller
 * items).
 *
 * **The setting is only ever in memory**, which the plugin reads each time: a save made
 * meanwhile, by anything, keeps the folder there was, and loading the plugin again or
 * quitting the app drops the other. **The page puts it back by itself after a while**
 * too, since a run that is stopped can ask the app for nothing more.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { savedSettings } from './compendium-editor-state.mjs';
import { thenAlways } from './drive.mjs';
import { expectBytes } from './expectation.mjs';

/** A folder no vault of the checks has. */
export const NOWHERE = 'Sheetsmith check, no such folder';

/** How long the page leaves the setting, where the run never asks for it back. */
const BOUND_MS = 120_000;

/** Runs in the page, so it uses nothing of this file. Returns `{ stopped }` with the reason where it changed nothing. */
export function setFolder({ folder, bound }) {
	const plugin = app.plugins.plugins.sheetsmith;
	const { compendiums, saveData } = plugin;
	const was = plugin.settings.compendiumFolder;
	if (window.__sheetsmithFolder !== undefined) return { stopped: 'the folder is set to another already' };
	if (app.vault.getAbstractFileByPath(folder) !== null) return { stopped: `the vault has "${folder}"` };
	// One that is open keeps the game it has, and would say that this is gone.
	if (app.workspace.getLeavesOfType('sheetsmith-compendium-editor').length > 0) return { stopped: 'the compendium editor is open' };
	const putBack = () => {
		clearTimeout(timer);
		delete window.__sheetsmithFolder;
		plugin.settings.compendiumFolder = was;
		delete plugin.saveData;
		compendiums.moved();
	};
	const timer = setTimeout(putBack, bound);
	window.__sheetsmithFolder = { putBack };
	plugin.saveData = (held) => saveData.call(plugin, { ...held, compendiumFolder: was });
	plugin.settings.compendiumFolder = folder;
	compendiums.moved();
	return { was };
}

/** Runs in the page. Says whether the folder was still the other one, and what the plugin has now. */
export function putFolderBack() {
	const held = window.__sheetsmithFolder !== undefined;
	window.__sheetsmithFolder?.putBack();
	const plugin = app.plugins.plugins.sheetsmith;
	return { held, setting: plugin.settings.compendiumFolder, read: plugin.compendiums.folder, saves: !Object.hasOwn(plugin, 'saveData') };
}

/** Run `body` with no games, and put the setting back whatever comes of it, then hold it and its file to what they were. */
export async function withNoGames(ctx, body, { folder = NOWHERE, bound = BOUND_MS } = {}) {
	const absent = (when) => ctx.expect(existsSync(join(ctx.vault, folder)), false, `there is no folder "${folder}" ${when}`);
	const settings = () => savedSettings(ctx).bytes ?? Buffer.alloc(0);
	absent('before');
	const saved = settings();
	const { was, stopped } = await ctx.evaluate(`(${setFolder})(${JSON.stringify({ folder, bound })})`);
	if (stopped !== undefined) throw new Error(`The compendium folder was not set: ${stopped}.`);
	await thenAlways(body, async () => {
		const now = await ctx.evaluate(`(${putFolderBack})()`);
		ctx.expect(now, { held: true, setting: was, read: was, saves: true }, 'the compendium folder was the other one until now, and is as it was');
		expectBytes(settings(), saved, "the plugin's settings file is byte-identical");
		absent('after');
	});
}
