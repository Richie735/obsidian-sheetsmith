/*
 * Obsidian's own file explorer as a check drives it: showing a file in it,
 * selecting one, and copying one from its menu.
 *
 * **It is put back as it was found**: the sidebar's own tab, which folders were
 * open, and the setting that lists every file. The sidebar's width and whether it
 * is shown are the runner's (`paneState`).
 *
 * **Its menu is the app's own, drawn in the page** (`page-menus.mjs`).
 */

import { withAppSetting } from './app-settings.mjs';
import { clickAt, OPEN_BOUND_MS, press, thenAlways, until, wait } from './drive.mjs';
import { pressItem, withPageMenus } from './page-menus.mjs';

const LEAF = "app.workspace.getLeavesOfType('file-explorer')[0]";

/** The tab a reader was last in, in the main area. */
export const ACTIVE = 'app.workspace.getMostRecentLeaf()';

/** The row of a file or a folder, by its path in the vault. */
export const explorerRow = (path) =>
	`[...(${LEAF}?.view.containerEl.querySelectorAll('.nav-file-title, .nav-folder-title') ?? [])].find((el) => el.dataset.path === ${JSON.stringify(path)} && el.offsetParent !== null)`;

/** Run `body` with the file explorer shown and only the files Obsidian opens listed, and put it back whatever came of it. */
export async function withExplorer(ctx, body) {
	const found = await ctx.evaluate(`(async () => {
		const leaf = ${LEAF};
		if (leaf === undefined) return null;
		const tab = leaf.parent.currentTab ?? null;
		const was = ${ACTIVE};
		await app.workspace.revealLeaf(leaf);
		app.workspace.setActiveLeaf(was, { focus: true });
		const open = Object.entries(leaf.view.fileItems).filter(([, item]) => item.collapsed === false).map(([path]) => path);
		return { tab, open };
	})()`);
	if (found === null) throw new Error('The file explorer is not open in the sidebar. Turn the core plugin Files on.');
	await thenAlways(
		() => withAppSetting(ctx, 'showUnsupportedFiles', false, () => withPageMenus(ctx, body)),
		() => ctx.evaluate(`(async () => {
			const leaf = ${LEAF};
			const open = new Set(${JSON.stringify(found.open)});
			for (const [path, item] of Object.entries(leaf.view.fileItems)) {
				if (item.collapsed === false && !open.has(path)) await item.setCollapsed(true, false);
			}
			if (${found.tab} !== null) leaf.parent.selectTabIndex(${found.tab});
			return true;
		})()`),
	);
}

/** Open the folders a file is in, and leave the reader's own tab the active one. */
export async function showInExplorer(ctx, path) {
	await ctx.evaluate(`(async () => {
		const was = ${ACTIVE};
		${LEAF}.view.revealInFolder(app.vault.getAbstractFileByPath(${JSON.stringify(path)}));
		// It makes the explorer active a moment later, which somebody who only looks at it does not.
		await new Promise((resolve) => setTimeout(resolve, 300));
		app.workspace.setActiveLeaf(was, { focus: true });
		return true;
	})()`);
	await until(() => ctx.evaluate(`${explorerRow(path)} !== undefined`), OPEN_BOUND_MS, `${path} is not in the file explorer.`);
}

/** Select a file in the explorer, with the app's Mod held for a tab of its own. */
export async function selectInExplorer(ctx, path, { mod = false } = {}) {
	await showInExplorer(ctx, path);
	await clickAt(ctx, explorerRow(path), `${path} in the file explorer`, { mod });
}

/** Copy a file or a folder from its menu, and wait until the app has the copy. */
export async function copyInExplorer(ctx, path, copy) {
	await showInExplorer(ctx, path);
	await clickAt(ctx, explorerRow(path), `${path} in the file explorer`, { button: 'right' });
	await pressItem(ctx, ['Duplicate', 'Make a copy']);
	await until(() => ctx.evaluate(`app.vault.getAbstractFileByPath(${JSON.stringify(copy)}) !== null`), OPEN_BOUND_MS, `${copy} was not made.`);
	// A copied folder is then renamed in the explorer. It keeps the name it was given.
	const naming = "document.querySelector('.is-being-renamed') !== null";
	await wait(700);
	if (await ctx.evaluate(naming)) await press(ctx, 'Escape');
	await until(async () => !(await ctx.evaluate(naming)), OPEN_BOUND_MS, 'The name of the copy is still being typed.');
}
