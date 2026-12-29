/* A setting of Obsidian's that somebody changed since is named before the file lets go of it: after that, nothing else says so. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { putSettingsBack } from './app-settings.mjs';
import { stateStore } from './app-state.mjs';

vi.mock('./drive.mjs', async (original) => ({ ...(await original()), wait: async () => {} }));

let vault;
beforeEach(() => {
	vault = mkdtempSync(join(tmpdir(), 'app-settings-'));
	mkdirSync(join(vault, '.obsidian'));
	writeFileSync(join(vault, '.obsidian/app.json'), '{"other":true}');
});
afterEach(() => rmSync(vault, { recursive: true, force: true }));

it('names a setting somebody changed while it is still held, though the next one cannot be put back', async () => {
	const appState = stateStore(join(vault, 'app-state.json'), { vault });
	appState.hold({ settings: { stuck: { was: { value: 1 }, put: 2, file: null }, changed: { was: { value: 1 }, put: 2, file: null } } });
	// The app never takes what it is told, so the first of them is not put back.
	const evaluate = async (script) => (script.includes('setConfig') ? true : { value: script.includes('"changed"') ? 3 : 2 });
	const named = [];
	await expect(putSettingsBack({ vault, appState, evaluate }, (words) => named.push([words, Object.keys(appState.read().settings)]))).rejects.toThrow('stuck');
	expect(named).toEqual([[expect.stringContaining('setting changed was 1, a run set it to 2, and it is 3 now'), ['stuck', 'changed']]]);
	expect(Object.keys(appState.read().settings)).toEqual(['stuck']);
});
