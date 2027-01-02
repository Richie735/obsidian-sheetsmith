/*
 * What a check is about to picture, where there is nothing of it to see.
 *
 * An element in a tab that is not in front, or one the page has let go of, is still
 * found and is at rest (`at-rest.mjs`): it has no size and does not move. The capture
 * then fails with *Cannot take screenshot with 0 width*, which says nothing of why. So
 * this is asked in the call that reads the clip, and what it answers is of that moment.
 */

/**
 * Keep the plugin as it is loaded now, so that `unseen` can tell another from it. The
 * runner asks this as each check begins. Runs in the page.
 */
export function notePlugin() {
	const plugin = window.app?.plugins?.plugins?.sheetsmith;
	// Weakly, so one that is unloaded is not kept for this. Held by nothing else, it is gone.
	window.__sheetsmithVaultCheckPlugin = plugin === undefined ? undefined : new WeakRef(plugin);
	return true;
}

/**
 * Null where there is something to see: `el` has a size, and so has `clip`, the part of
 * it inside the window. Otherwise what the page can say of it. Runs in the page, so it
 * uses nothing of this file.
 */
export function unseen(el, clip) {
	const { width, height } = el.getBoundingClientRect();
	if (width > 0 && height > 0 && clip.width > 0 && clip.height > 0) return null;
	const app = window.app;
	const view = app?.workspace?.activeLeaf?.view;
	const began = window.__sheetsmithVaultCheckPlugin;
	const plugin = app?.plugins?.plugins?.sheetsmith;
	return {
		size: [width, height],
		clip: [Math.max(0, clip.width), Math.max(0, clip.height)],
		// What is made up of several boxes is no element, and is in no page.
		isIn: el instanceof Element ? el.isConnected : null,
		active: view === undefined || view === null ? null : { file: view.file?.path ?? null, type: view.getViewType?.() ?? null },
		window: [innerWidth, innerHeight],
		// Null where the page itself was loaded again since, as phone mode does.
		reloaded: plugin === undefined ? 'gone' : began === undefined ? null : began.deref() !== plugin,
	};
}

const sized = ([width, height]) => `${Math.round(width * 100) / 100} by ${Math.round(height * 100) / 100}`;

/** The failure of a picture of `what`, by what `unseen` answered. */
export function nothingToPicture(what, { size, clip, isIn, active, window: shown, reloaded }) {
	const has = size[0] > 0 && size[1] > 0 ? `has nothing inside the window to picture (it is ${sized(size)}, and ${sized(clip)} of it would be pictured)` : `has no size to picture (${sized(size)})`;
	const place = isIn === null ? 'It is several boxes, not one element.' : isIn ? 'It is still in the page.' : 'It is no longer in the page.';
	const tab = active === null ? 'No tab is active.' : `The active tab shows ${active.file ?? 'no file'}, as ${active.type ?? 'no known view'}.`;
	const plugin =
		reloaded === null
			? 'The page was loaded again during the check, and Sheetsmith with it.'
			: reloaded === 'gone'
				? 'Sheetsmith is not loaded.'
				: `Sheetsmith was ${reloaded ? '' : 'not '}loaded again during the check.`;
	return new Error(`${what} ${has}. ${place} ${tab} The window is ${sized(shown)}. ${plugin}`);
}
