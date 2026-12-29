/*
 * Obsidian's own menus as a check can press them: drawn in the page.
 *
 * On a Mac the app hands a menu to the system, which nothing here can press. So the
 * app is told for as long as `body` takes that it does not, in memory, and what the
 * vault's settings say is not changed. What a menu holds and what its items do are the
 * same either way.
 */

import { clickAt, OPEN_BOUND_MS, until } from './drive.mjs';

/** How many of these are running, since one may be inside another. */
const DEEP = 'window.__sheetsmithPageMenus';

export async function withPageMenus(ctx, body) {
	await ctx.evaluate(`(() => {
		const { vault } = app;
		${DEEP} = (${DEEP} ?? 0) + 1;
		if (${DEEP} > 1) return true;
		// On the object, over the prototype's own, which is all there is again after.
		vault.getConfig = function (key) {
			return key === 'nativeMenus' ? false : Object.getPrototypeOf(vault).getConfig.call(vault, key);
		};
		app.updateUseNativeMenu();
		return true;
	})()`);
	try {
		return await body();
	} finally {
		await ctx.evaluate(`(() => {
			${DEEP}--;
			if (${DEEP} > 0) return true;
			delete ${DEEP};
			delete app.vault.getConfig;
			app.updateUseNativeMenu();
			return true;
		})()`);
	}
}

/** Press an item of the menu that is open, by its words or by any of several. */
export async function pressItem(ctx, words, by = clickAt) {
	const any = [words].flat();
	const item = `[...document.querySelectorAll('.menu .menu-item')].find((el) => ${JSON.stringify(any)}.includes(el.querySelector('.menu-item-title')?.textContent))`;
	await until(() => ctx.evaluate(`${item} !== undefined`), OPEN_BOUND_MS, `The menu has no ${any.join(' and no ')}. Obsidian has to be in English for this check.`);
	await by(ctx, item, any[0]);
}
