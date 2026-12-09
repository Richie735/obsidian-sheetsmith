/*
 * The snapshots modal's chrome, measured in the harness
 * (`docs/features/character-snapshots.md` § The snapshots modal): the gap
 * between the title and the file-name line under it, whether a focus ring has
 * room inside the edges that clip it, and the chevron's and the take error's
 * contrast. Desktop and phone, light and dark.
 *
 *   npm run harness && node harness/measure-snapshot-modal.mjs
 */

import { fileURLToPath } from 'node:url';
import { CHROME, launch, loadStaged } from './cdp.mjs';

if (!CHROME) {
	console.error('No Chrome-family browser found.');
	process.exit(1);
}
const root = fileURLToPath(new URL('.', import.meta.url));

const measure = `(() => {
	const parse = (value) => {
		const found = value.match(/rgba?\\(([^)]+)\\)/);
		if (!found) return null;
		const [r, g, b, a = '1'] = found[1].split(/[ ,/]+/).filter(Boolean);
		return [Number(r), Number(g), Number(b), Number(a)];
	};
	const lum = (rgb) => {
		const [r, g, b] = rgb.slice(0, 3).map((c) => {
			const s = c / 255;
			return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const ratio = (a, b) => {
		const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
		return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
	};
	const backdrop = (el) => {
		for (let at = el; at; at = at.parentElement) {
			const bg = parse(getComputedStyle(at).backgroundColor);
			if (bg && bg[3] >= 1) return bg;
		}
		return [255, 255, 255];
	};
	const modal = document.querySelector('.sheetsmith-snapshots-modal');
	const title = modal.querySelector('.modal-title').getBoundingClientRect();
	const name = modal.querySelector('.sheetsmith-snapshots-character').getBoundingClientRect();
	const ring = parseFloat(getComputedStyle(modal).getPropertyValue('--input-border-width-focus')) || 2;
	const timeline = modal.querySelector('.sheetsmith-snapshots-timeline');
	const bar = modal.querySelector('.sheetsmith-snapshots-topbar');
	const lastOpen = [...modal.querySelectorAll('.sheetsmith-snapshots-open')].at(-1);
	const newButton = modal.querySelector('.sheetsmith-snapshots-new');
	const chevron = modal.querySelector('.sheetsmith-snapshots-chevron');
	const error = modal.querySelector('.sheetsmith-snapshots-error');
	return {
		titleToName: Math.round(name.top - title.bottom),
		ringRoomBelowLastRow: lastOpen ? Math.round(timeline.getBoundingClientRect().bottom - lastOpen.getBoundingClientRect().bottom) : null,
		ringRoomRightOfNew: newButton ? Math.round(bar.parentElement.getBoundingClientRect().right - newButton.getBoundingClientRect().right) : null,
		ring,
		chevron: chevron ? ratio(parse(getComputedStyle(chevron).color), backdrop(chevron)) : null,
		error: error ? ratio(parse(getComputedStyle(error).color), backdrop(error)) : null,
	};
})()`;

// A browser per frame: a staged platform outlives a navigation, so a phone
// load would leave its classes on the next desktop one.
for (const theme of ['light', 'dark']) {
	for (const [where, size] of [
		['desktop', { width: 1000, height: 700, platform: null }],
		['phone', { width: 380, height: 800, platform: 'phone' }],
	]) {
		for (const state of ['deleted', 'deleted-last', 'error']) {
			const browser = await launch();
			try {
				await loadStaged(browser, `file://${root}index.html?surface=snapshot&theme=${theme}&modal=${state}&bar=off`, size);
				console.log(theme, where, state, JSON.stringify(await browser.evaluate(measure)));
			} finally {
				await browser.close();
			}
		}
	}
}
