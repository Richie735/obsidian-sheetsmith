// @vitest-environment happy-dom
/*
 * What a picture says where there is nothing to see: the code the app's page gets, run
 * here on elements given the sizes a hidden, a detached and a drawn one have.
 */

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { frameShot, screenshotElement } from './drive.mjs';
import { notePlugin } from './pictured.mjs';

/** The element every case pictures, as a check names one: kept by a handle, so found wherever it is. */
const EL = 'window.pictured';
const PICTURES = [
	['screenshotElement', screenshotElement],
	['frameShot', frameShot],
];

let folder;
let ctx;
let status;
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), 'sheetsmith-pictured-'));
	document.body.innerHTML = '<div class="leaf"><div class="sheet"></div></div><div class="status-bar"></div>';
	status = document.querySelector('.status-bar');
	window.pictured = document.querySelector('.sheet');
	window.innerWidth = 1280;
	window.innerHeight = 700;
	window.app = {
		workspace: { activeLeaf: { view: { file: { path: 'Characters/Mira.md' }, getViewType: () => 'sheetsmith-sheet' } } },
		plugins: { plugins: { sheetsmith: {} } },
	};
	notePlugin();
	ctx = {
		// What the page is sent, run as the page runs it.
		evaluate: (code) => (0, eval)(code),
		send: vi.fn(async () => ({ data: Buffer.from('a picture').toString('base64') })),
	};
});
afterEach(() => {
	rmSync(folder, { recursive: true, force: true });
	delete window.pictured;
	delete window.app;
	delete window.__sheetsmithVaultCheckPlugin;
});

/** Draw it at a place and size; none of either is what a hidden or a detached element reads. */
function at(x, y, width, height) {
	window.pictured.getBoundingClientRect = () => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height });
}
const take = (picture, options) => picture(ctx, EL, join(folder, 'banner-1280.png'), ...(picture === frameShot ? [{}, options] : [options])).then(({ file, ...rest } = {}) => file ?? rest, (thrown) => thrown.message);

describe.each(PICTURES)('a picture by %s', (_, picture) => {
	afterEach(() => expect(status.style.visibility).toBe(''));

	it('is taken of what has a size', async () => {
		at(10, 20, 300, 200);
		await picture(ctx, EL, join(folder, 'banner-1280.png'));
		expect(existsSync(join(folder, 'banner-1280.png'))).toBe(true);
		expect(ctx.send).toHaveBeenCalledTimes(1);
	});

	it('says that what has no size is in the page, and which tab is in front of it', async () => {
		at(0, 0, 0, 0);
		expect(await take(picture)).toBe(
			'What is to be pictured in banner-1280.png has no size to picture (0 by 0). It is still in the page. ' +
				'The active tab shows Characters/Mira.md, as sheetsmith-sheet. The window is 1280 by 700. Sheetsmith was not loaded again during the check.',
		);
		expect(ctx.send).not.toHaveBeenCalled();
	});

	it('says that one the page let go of is no longer in it', async () => {
		at(0, 0, 0, 0);
		window.pictured.remove();
		expect(await take(picture)).toContain('has no size to picture (0 by 0). It is no longer in the page.');
		expect(ctx.send).not.toHaveBeenCalled();
	});

	it('refuses one with a width and no height, however much room is asked around it', async () => {
		at(10, 20, 300, 0);
		expect(await take(picture, { pad: 16, margin: 16 })).toContain('has no size to picture (300 by 0)');
		expect(ctx.send).not.toHaveBeenCalled();
	});

	it('refuses one that lies outside the window, and says so', async () => {
		at(1400, 20, 300, 200);
		expect(await take(picture)).toMatch(/has nothing inside the window to picture \(it is 300 by 200, and 0 by 2\d\d of it would be pictured\)/);
		expect(ctx.send).not.toHaveBeenCalled();
	});

	it('says what it can of the app and the plugin', async () => {
		at(0, 0, 0, 0);
		window.app.plugins.plugins.sheetsmith = {};
		expect(await take(picture)).toContain('Sheetsmith was loaded again during the check.');
		delete window.app.plugins.plugins.sheetsmith;
		expect(await take(picture)).toContain('Sheetsmith is not loaded.');
		window.app.plugins.plugins.sheetsmith = {};
		delete window.__sheetsmithVaultCheckPlugin;
		expect(await take(picture)).toContain('The page was loaded again during the check, and Sheetsmith with it.');
		window.app.workspace.activeLeaf = null;
		expect(await take(picture)).toContain('No tab is active.');
		window.app.workspace.activeLeaf = { view: { getViewType: () => 'empty' } };
		expect(await take(picture)).toContain('The active tab shows no file, as empty.');
	});
});
