/*
 * When what a run holds of the compendium editor is let go of: a file left with
 * nothing in it reads as a killed run's, and the next run then puts back to that.
 *
 * The app is a stand-in, told apart by what each script asks of it.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stateStore } from './app-state.mjs';
import { putEditorBack, staged } from './compendium-editor-state.mjs';
import { expect as holds } from './expectation.mjs';

vi.mock('./drive.mjs', async (original) => ({ ...(await original()), reloadPlugin: async () => {} }));

const SLOT = 'sheetsmith-compendium-draft-0';
const draft = (name) => JSON.stringify({ tag: 'new:1', typed: { name } });
const tab = (game) => ({ state: { type: 'sheetsmith-compendium-editor', state: { game } }, group: 'g', index: 0, current: true, used: 1 });
const NO_MARKS = { own: [], games: [] };

describe('what is held of the compendium editor', () => {
	let vault;
	let file;
	let app;
	beforeEach(() => {
		vault = mkdtempSync(join(tmpdir(), 'editor-state-'));
		file = join(vault, 'app-state.json');
		app = { device: {}, tabs: [] };
	});
	afterEach(() => rmSync(vault, { recursive: true, force: true }));

	const evaluate = async (script) => {
		if (script.includes('layoutReady') || script.includes('_loaded')) return true;
		if (script.includes('JSON.stringify({ keys, marks')) return JSON.stringify({ keys: app.device, marks: NO_MARKS, written: {} });
		if (script.includes('createLeafInParent')) {
			app.tabs = JSON.parse(/const made = (\[.*\])\.map\(\(tab\)/.exec(script)[1]);
			return app.tabs.length;
		}
		if (script.includes('saveData')) {
			app.tabs = [];
			app.device = script.includes('compendium.target') ? JSON.parse(readFileSync(file, 'utf8')).compendium.target.keys : {};
			return true;
		}
		if (script.includes('used: leaf.activeTime')) return app.tabs;
		throw new Error(`The stand-in was asked ${script.slice(0, 80)}`);
	};
	const session = (appState) => ({ vault, appState, evaluate, expect: holds, editorTabs: app.tabs, open: async () => {}, close: async () => {} });
	const run = (pid) => session(stateStore(file, { vault, pid, mobile: false }));
	/** What the next run does first, where there is a file. */
	const recover = () => {
		const store = stateStore(file);
		return putEditorBack(session(store), store.ended());
	};

	it.each([['an empty device', {}], ['a draft', { [SLOT]: draft('Test') }]])('is let go of by a run that began with no tab open, over %s', async (_what, device) => {
		app.device = device;
		const ctx = run(1);
		await staged(ctx, [], async () => expect(app.device).toEqual({}));
		await putEditorBack(ctx);
		expect(app).toEqual({ device, tabs: [] });
		expect(existsSync(file)).toBe(false);
	});

	it('is let go of where a run was killed as it had put back everything, and what is beside it is named once', async () => {
		run(1).appState.hold({ compendium: { keys: {}, marks: NO_MARKS, data: null, tabs: [], put: null, kept: ['Mine'] } });
		expect(await recover()).toEqual({ kept: ['Mine'], clash: [], full: [] });
		expect(existsSync(file)).toBe(false);
	});

	it('is let go of where what had no place is there already', async () => {
		app.device = { [SLOT]: draft('Test') };
		run(1).appState.hold({ compendium: { keys: app.device, marks: NO_MARKS, data: null, tabs: [], put: null } });
		expect(await recover()).toEqual({ kept: [], clash: [], full: [] });
		expect(existsSync(file)).toBe(false);
	});

	it('stays while there is newer text of the same', async () => {
		app.device = { [SLOT]: draft('Newer') };
		run(1).appState.hold({ compendium: { keys: { [SLOT]: draft('Older') }, marks: NO_MARKS, data: null, tabs: [], put: null } });
		expect((await recover()).clash).toEqual(['Older']);
		expect(stateStore(file).read().compendium.keys).toEqual({ [SLOT]: draft('Older') });
		expect(app.device).toEqual({ [SLOT]: draft('Newer') });
	});

	it("is a second run's own, after one that began with no tab open", async () => {
		const first = run(1);
		await staged(first, [], async () => {});
		await putEditorBack(first);
		if (existsSync(file)) await recover();

		app.tabs = [tab('driftwood')];
		const second = run(2);
		await staged(second, [], async () => {
			const { pid, ended, compendium } = stateStore(file).read();
			expect({ pid, ended, tabs: compendium.tabs }).toEqual({ pid: 2, ended: undefined, tabs: [tab('driftwood')] });
		});
		await putEditorBack(second);
		expect(app.tabs).toEqual([tab('driftwood')]);
		expect(existsSync(file)).toBe(false);
	});
});
