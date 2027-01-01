/*
 * What the compendium editor keeps that no file of the vault holds, set aside for a
 * check and put back: its unsaved text on the device, what is marked as the user's in
 * the plugin's settings, and its open tabs.
 *
 * **In this order, every time**: the tabs are closed, then the keys are written, then
 * the plugin is loaded again, then the tabs are opened. A tab stores what is typed in
 * it as it closes, over keys put back before that, and the plugin reads the keys once.
 *
 * **Keys go as the text the device has**, never parsed and written again, and from the
 * file they are saved in, which the app reads itself: all of them together can be a
 * megabyte, which is more than a command line takes.
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { KEYS, marksBack, mergeKept, sameSettings, tabsSince, textIsRuns } from './app-state.mjs';
import { PLUGIN, RELOAD_BOUND_MS, reloadPlugin, thenAlways, until } from './drive.mjs';

export const TAB = 'sheetsmith-compendium-editor';

const LEAVES = `app.workspace.getLeavesOfType(${JSON.stringify(TAB)})`;
/** What was written to the device while a check has it, by key: the text, and when. It outlives a reload of the app. */
const LOG = "'sheetsmith-vault-check-written'";

/** The plugin's saved settings: where they are, and their bytes, or null where none were ever saved. */
export function savedSettings(ctx) {
	const path = join(ctx.vault, '.obsidian/plugins/sheetsmith/data.json');
	return { path, bytes: existsSync(path) ? readFileSync(path) : null };
}

const MARKS = `(({ ownBooks, ownGames }) => ({ own: [...(ownBooks ?? [])], games: [...(ownGames ?? [])] }))(${PLUGIN}.settings)`;

/** What is marked as the user's now, in both settings. */
export const marks = (ctx) => ctx.evaluate(MARKS);

/** The editor's open tabs: what each shows, its place, and when it was last used. */
export const editorTabs = (session) =>
	session.evaluate(`${LEAVES}.map((leaf) => ({
		state: leaf.getViewState(),
		group: leaf.parent.id,
		index: leaf.parent.children.indexOf(leaf),
		current: leaf.parent.children[leaf.parent.currentTab] === leaf,
		used: leaf.activeTime ?? 0,
	}))`);

/**
 * What the plugin holds and the device would not take, by name: all the numbers are
 * taken, or there is no room. It is nowhere but in the plugin's memory, so it is gone
 * once the plugin is loaded again, and nothing may load it again before that is settled.
 */
export const heldOnly = (session) =>
	session.evaluate(`((drafts) => {
		if (drafts === undefined) return [];
		drafts.flush();
		const names = [...drafts.held.values()].filter(({ problem }) => problem !== null).map(({ draft }) => draft.typed.name ?? draft.base.name ?? draft.id ?? 'a text with no name');
		return drafts.deletedStay ? names : [...names, 'what was deleted last'];
	})(${PLUGIN}?.compendiumDrafts)`);

/** All of it as it is now, with what is typed and not stored yet stored first. As JSON, which spells what a raw text may not survive the way as. */
const readKept = async (session) =>
	JSON.parse(
		await session.evaluate(`(() => {
			${PLUGIN}.compendiumDrafts.flush();
			const keys = {};
			for (const key of ${JSON.stringify(KEYS)}) {
				const raw = localStorage.getItem(app.appId + '-' + key);
				if (raw !== null) keys[key] = raw;
			}
			return JSON.stringify({ keys, marks: ${MARKS}, written: JSON.parse(sessionStorage.getItem(${LOG}) ?? '{}') });
		})()`),
	);

/**
 * Mark these and close every tab, then `keys`, a statement over `storage`, writes the
 * device, and the plugin is loaded again.
 */
async function change(session, { own, games }, keys) {
	await session.evaluate(`(async () => {
		const plugin = ${PLUGIN};
		plugin.settings.ownBooks = ${JSON.stringify(own)};
		plugin.settings.ownGames = ${JSON.stringify(games)};
		await plugin.saveData(plugin.settings);
		${LEAVES}.forEach((leaf) => leaf.detach());
		await new Promise((resolve) => setTimeout(resolve, 100));
		const write = (key, raw) => raw === undefined ? localStorage.removeItem(app.appId + '-' + key) : localStorage.setItem(app.appId + '-' + key, raw);
		${keys}
		return true;
	})()`);
	await reloadPlugin(session);
}

/** Nothing kept on the device, and from here on what is written there is noted with its time, so a run killed now can tell its own text from somebody's. */
const CLEAR = `
	for (const key of ${JSON.stringify(KEYS)}) write(key);
	sessionStorage.setItem(${LOG}, '{}');
	app.saveLocalStorage = function (key, value) {
		Object.getPrototypeOf(app).saveLocalStorage.call(app, key, value);
		if (!key.startsWith('sheetsmith-compendium-')) return;
		const written = JSON.parse(sessionStorage.getItem(${LOG}) ?? '{}');
		written[key] = { raw: localStorage.getItem(app.appId + '-' + key), at: Date.now() };
		try { sessionStorage.setItem(${LOG}, JSON.stringify(written)); } catch { /* Then it reads as somebody's, and is kept. */ }
	};`;

/** The keys as the file says they are to be, and no notes any more. */
const fromFile = (file) => `
	const { keys } = JSON.parse(require('fs').readFileSync(${JSON.stringify(file)}, 'utf8')).compendium.target;
	for (const key of ${JSON.stringify(KEYS)}) write(key, keys[key]);
	delete app.saveLocalStorage;
	sessionStorage.removeItem(${LOG});`;

/** Open these again, each in the tabs it was in where those are still there, and in its place among them, under the tab that was over it. */
const openTabs = (session, tabs) =>
	session.evaluate(`(async () => {
		const { workspace } = app;
		const was = workspace.getMostRecentLeaf();
		const groups = new Map();
		workspace.iterateAllLeaves((leaf) => groups.set(leaf.parent.id, leaf.parent));
		// What the app leaves where the last tab of all was closed.
		let empty = was.getViewState().type === 'empty' ? was : null;
		const made = ${JSON.stringify([...tabs].sort((a, b) => a.index - b.index))}.map((tab) => {
			const group = groups.get(tab.group);
			const leaf = group === undefined && empty !== null ? empty : workspace.createLeafInParent(group ?? was.parent, Math.min(tab.index, (group ?? was.parent).children.length));
			if (leaf === empty) empty = null;
			return { ...tab, leaf };
		});
		workspace.setActiveLeaf(was);
		for (const { current, leaf } of made) if (current) workspace.setActiveLeaf(leaf);
		// Once they are behind the others, so that the app loads one only when it is looked at, as after a start.
		for (const { state, leaf } of made) {
			await leaf.setViewState(state);
			if (state.pinned) leaf.setPinned(true);
		}
		return made.filter(({ leaf }) => leaf.view.getViewType() === ${JSON.stringify(TAB)}).length;
	})()`);

/** The marks as the plugin's settings have them saved, or none. */
const marksIn = (bytes) => (({ ownBooks = [], ownGames = [] }) => ({ own: ownBooks, games: ownGames }))(bytes === null ? {} : JSON.parse(bytes.toString('utf8')));

/** Put these keys and marks back, and throw unless the app and its files then read so. No tab is open after it. */
async function putBack(session, target) {
	const { compendium } = session.appState.read();
	session.appState.hold({ compendium: { ...compendium, target } });
	await change(session, target.marks, fromFile(session.appState.file));
	const { path, bytes } = savedSettings(session);
	const saved = compendium.data === null ? null : Buffer.from(compendium.data, 'base64');
	// Byte for byte, but where another of its settings was changed since, or a mark is kept beside those it has.
	if (saved !== null && sameSettings(bytes, saved, ['ownBooks', 'ownGames']) && isDeepStrictEqual(target.marks, marksIn(saved))) writeFileSync(path, saved);
	const now = await readKept(session);
	session.expect(now.keys, target.keys, 'the device keeps what it did before');
	session.expect([now.marks, marksIn(savedSettings(session).bytes)], [target.marks, target.marks], 'the marks are put back as the run found them, in the plugin and in its file');
}

/** Run `body` with these books, each as `<system>/<book>`, and these games marked and nothing kept, and put both back after it. The tabs are opened again as the run ends. */
export async function staged(ctx, own, body, games = []) {
	const store = ctx.appState;
	const { compendium: held } = store.read();
	// What a check could not put back is still held as the run found it, and is what
	// the next one puts back to. Otherwise it is back, and is read as it is now.
	const found = held?.put ? held : await (async () => {
		const { keys, marks: marked } = await readKept(ctx);
		return { keys, marks: marked, data: savedSettings(ctx).bytes?.toString('base64') ?? null, tabs: held?.tabs ?? ctx.editorTabs };
	})();
	store.hold({ compendium: { ...found, put: own, putGames: games } });
	await ctx.close();
	await change(ctx, { own, games }, CLEAR);
	await thenAlways(async () => {
		await ctx.open();
		await body();
	}, async () => {
		await ctx.close();
		await putBack(ctx, { keys: found.keys, marks: found.marks });
		// Back, but for the tabs.
		store.hold({ compendium: { ...found, keys: {}, put: null } });
	});
}

/**
 * Put back whatever is still held, with the tabs, once the checks are over: by the run
 * itself, or by the next one where `ended` says when a run that was killed was last
 * alive. `put`, with `putGames`, is what the run marked while the text is set aside, or null once that is
 * back and only the tabs, and what there was no place for, are held.
 *
 * Answers with the names of what somebody made since and is kept beside it, and of what
 * has no place (`mergeKept`), which alone is still held then.
 */
export async function putEditorBack(session, ended = null) {
	const store = session.appState;
	const { compendium: held } = store.read();
	if (held === undefined) return { kept: [], clash: [], full: [] };
	// A run can be stopped while the app or the plugin is loading again.
	await until(() => session.evaluate('app.workspace?.layoutReady === true').catch(() => false), RELOAD_BOUND_MS, 'The app did not answer.');
	if (!(await session.evaluate(`${PLUGIN}?._loaded === true`))) await reloadPlugin(session);

	const now = await readKept(session);
	const isBack = held.put === null;
	// Worked out from what was found and what is there, each time, so stopped halfway it comes to the same.
	const { keys, kept, left, clash, full } = mergeKept(held.keys, now.keys, isBack ? () => false : textIsRuns(now.written, ended));
	// Only what has no place is still held. A file with nothing in it would read as a killed run's.
	const letGo = () => {
		if (Object.keys(left).length > 0) store.hold({ compendium: { ...held, keys: left, put: null, tabs: [], kept: [] } });
		else store.drop('compendium');
	};
	// With nothing to change, somebody's tabs are not closed for it.
	if (isBack && held.tabs.length === 0 && isDeepStrictEqual(keys, now.keys)) {
		letGo();
		return { kept: held.kept ?? [], clash, full };
	}
	const { path } = savedSettings(session);
	const marked = isBack ? { marks: now.marks, kept: [] } : marksBack(held, now.marks, existsSync(path) ? statSync(path).mtimeMs : 0, ended);
	const tabs = [...held.tabs, ...tabsSince(await editorTabs(session), held.tabs, ended)];
	const beside = [...(held.kept ?? []), ...(isBack ? [] : [...kept, ...marked.kept])];

	store.hold({ compendium: { ...held, tabs } });
	await putBack(session, { keys, marks: marked.marks });
	store.hold({ compendium: { ...held, keys: left, put: null, kept: beside, tabs } });
	// Only that they are open: what one shows can change as it opens, as a draft of what
	// is saved already goes, and an import begins again.
	session.expect(await openTabs(session, tabs), tabs.length, "how many of the compendium editor's tabs are open again");
	letGo();
	return { kept: beside, clash, full };
}
