/*
 * What a run holds of the app until it is back, and what is put back over what
 * somebody did since: the cases where a mistake loses text that is nowhere else.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETED_KEY, DRAFT_KEYS, draftKey, LAST_BOOK_KEY, LAST_GAME_KEY } from '../src/compendium-drafts';
import { describeHeld, KEYS, marksBack, mergeKept, sameSettings, settingIsRuns, stateStore, tabsBeyond, tabsSince, textIsRuns } from './app-state.mjs';

describe('the file it is held in', () => {
	let dir;
	let file;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'app-state-'));
		file = join(dir, 'out/app-state.json');
	});
	afterEach(() => {
		vi.useRealTimers();
		rmSync(dir, { recursive: true, force: true });
	});

	it('holds each part beside the others, and goes with the last of them', () => {
		const store = stateStore(file, { vault: '/vault', pid: 7, mobile: false });
		expect(store.read()).toEqual({});
		store.hold({ compendium: { keys: {} } });
		store.hold({ settings: { a: 1 } });
		expect(stateStore(file).read()).toEqual({ vault: '/vault', pid: 7, mobile: false, compendium: { keys: {} }, settings: { a: 1 } });
		store.drop('compendium');
		expect(stateStore(file).read()).toEqual({ vault: '/vault', pid: 7, mobile: false, settings: { a: 1 } });
		store.drop('settings');
		expect(existsSync(file)).toBe(false);
	});

	it('is whole after a run was killed while it was writing', () => {
		const vault = '/vault';
		stateStore(file, { vault }).hold({ compendium: { keys: { a: 'b' } } });
		writeFileSync(`${file}.new`, '{"comp');
		expect(stateStore(file).read()).toEqual({ vault, compendium: { keys: { a: 'b' } } });
		stateStore(file).hold({ settings: {} });
		expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ vault, compendium: { keys: { a: 'b' } }, settings: {} });
	});

	it('is not taken for one that holds nothing where it cannot be read', () => {
		stateStore(file, { vault: '/vault' }).hold({ settings: {} });
		for (const text of ['', '{"vault": "/va', 'null', '[]', '{}']) {
			writeFileSync(file, text);
			expect(() => stateStore(file).read()).toThrow(file);
		}
	});

	it('keeps saying that its run is alive, and only its own run does', () => {
		vi.useFakeTimers();
		const old = new Date(1000);
		const store = stateStore(file, { vault: '/vault' });
		store.hold({ settings: {} });
		utimesSync(file, old, old);
		vi.advanceTimersByTime(1500);
		expect(statSync(file).mtimeMs).toBeGreaterThan(1000);
		store.drop('settings');
		vi.advanceTimersByTime(5000);
		expect(existsSync(file)).toBe(false);

		writeFileSync(file, '{"vault":"/vault","settings":{},"compendium":{}}');
		stateStore(file).drop('settings');
		utimesSync(file, old, old);
		vi.advanceTimersByTime(5000);
		expect(statSync(file).mtimeMs).toBe(1000);
	});

	it("says of itself what the run that writes it is, and nothing of one before it", () => {
		stateStore(file, { vault: '/vault', pid: 7, mobile: false }).hold({ settings: {} });
		stateStore(file).ended();
		stateStore(file, { vault: '/vault', pid: 8, mobile: true }).hold({ compendium: {} });
		expect(stateStore(file).read()).toEqual({ vault: '/vault', pid: 8, mobile: true, settings: {}, compendium: {} });
	});

	it('says when its run ended however often it is written after', () => {
		stateStore(file, { vault: '/vault' }).hold({ settings: {}, compendium: {} });
		utimesSync(file, new Date(5000), new Date(5000));
		expect(stateStore(file).ended()).toBe(5000);
		stateStore(file).drop('settings');
		expect(stateStore(file).ended()).toBe(5000);
	});

	it('says in words what it holds', () => {
		expect(describeHeld({ vault: '/vault' })).toBe('');
		expect(
			describeHeld({
				settings: { promptDelete: {} },
				throttling: { was: true },
				compendium: { put: [], keys: { [draftKey(0)]: '{"typed":{"name":"Test"}}', [DELETED_KEY]: '[{"tag":"a","name":"Gone"}]' }, tabs: [{}, {}] },
			}),
		).toBe("the setting promptDelete, the throttling of Obsidian's window, unsaved text (Test), deleted entries (Gone), what is marked as yours, 2 of the compendium editor's tabs");
	});
});

describe('a setting', () => {
	it('is put back from what the run set, and not from what somebody chose since', () => {
		const held = { was: {}, put: false };
		expect(settingIsRuns(held, { value: false })).toBe(true);
		expect(settingIsRuns(held, {})).toBe(true);
		expect(settingIsRuns(held, { value: true })).toBe(false);
	});

	it('has the bytes of its file back only where nothing else in it changed', () => {
		const said = (text) => Buffer.from(text);
		expect(sameSettings(said('{"a":1,"b":2}'), said('{ "b": 2, "a": 1 }'))).toBe(true);
		expect(sameSettings(said('{"a":1}'), said('{"a":1,"b":2}'))).toBe(false);
		expect(sameSettings(said('{"a":1,"b":2}'), said('{"a":1}'), ['b'])).toBe(true);
		expect(sameSettings(said('{}'), null)).toBe(true);
	});
});

describe('the text the compendium editor keeps', () => {
	const slot = draftKey;
	const GAME = LAST_GAME_KEY;
	const draft = (tag, name) => JSON.stringify({ tag, typed: { name } });
	const test = draft('new:1', 'Test');
	const none = () => false;
	const all = () => true;
	const back = (keys) => ({ keys, kept: [], left: {}, clash: [], full: [] });

	it('is under every key the plugin uses', () => {
		expect([...KEYS].sort()).toEqual([DELETED_KEY, LAST_BOOK_KEY, LAST_GAME_KEY, ...Array.from({ length: DRAFT_KEYS }, (_, at) => draftKey(at))].sort());
	});

	it('is back whole where the run left nothing, or only its own', () => {
		const saved = { [slot(0)]: test, [GAME]: '"emberfall"' };
		expect(mergeKept(saved, {}, none)).toEqual(back(saved));
		expect(mergeKept(saved, { [slot(0)]: draft('new:2', 'Mine'), [slot(1)]: draft('new:3', 'More'), [GAME]: '"other"' }, all)).toEqual(back(saved));
	});

	it('is back beside a draft typed since, which took its number', () => {
		const theirs = draft('new:2', 'Typed since');
		const more = draft('new:3', 'And another');
		const { keys, kept, left } = mergeKept({ [slot(0)]: test }, { [slot(0)]: theirs, [slot(1)]: more }, none);
		expect(keys).toEqual({ [slot(0)]: test, [slot(1)]: theirs, [slot(2)]: more });
		expect([kept, left]).toEqual([['Typed since', 'And another'], {}]);
	});

	it('is the same again where putting it back was stopped halfway', () => {
		for (const theirs of [draft('new:2', 'Typed since'), '{"half', '{"no":"tag"}']) {
			const saved = { [slot(0)]: test };
			const once = mergeKept(saved, { [slot(0)]: theirs }, none);
			expect(once.keys).toEqual({ [slot(0)]: test, [slot(1)]: theirs });
			expect(mergeKept(saved, once.keys, none)).toEqual(once);
			expect(mergeKept(once.keys, { [slot(0)]: theirs }, none).keys).toEqual(once.keys);
		}
	});

	it('is back but for what was written again since, which alone is left', () => {
		const older = draft('new:2', 'Older');
		const newer = draft('new:2', 'Newer');
		const saved = { [slot(0)]: test, [slot(1)]: older };
		const came = mergeKept(saved, { [slot(0)]: newer }, none);
		expect(came).toEqual({ keys: { [slot(0)]: test, [slot(1)]: newer }, kept: ['Newer'], left: { [slot(1)]: older }, clash: ['Older'], full: [] });
		// Still there: nothing changes. Gone: the older is back.
		expect(mergeKept(came.left, came.keys, none)).toMatchObject({ keys: came.keys, left: came.left });
		expect(mergeKept(came.left, { [slot(0)]: test }, none)).toMatchObject({ keys: saved, left: {}, clash: [] });
	});

	it('leaves one where every number is taken, and says that it is for that', () => {
		const saved = Object.fromEntries(Array.from({ length: DRAFT_KEYS }, (_, at) => [slot(at), draft(`new:${at}`, `${at}`)]));
		const { keys, kept, left, clash, full } = mergeKept(saved, { [slot(0)]: draft('new:x', 'One more') }, none);
		expect(Object.keys(keys)).toHaveLength(DRAFT_KEYS);
		expect([kept, clash, full, Object.keys(left)]).toEqual([['One more'], [], ['0'], [slot(0)]]);
		expect(new Set([...Object.values(keys), ...Object.values(left)]).size).toBe(DRAFT_KEYS + 1);
	});

	it('has what was deleted before and since, and leaves only what was deleted again', () => {
		const gone = (tag, name) => ({ tag, name });
		const saved = { [DELETED_KEY]: JSON.stringify([gone('a', 'Before'), gone('c', 'Other')]) };
		const since = mergeKept(saved, { [DELETED_KEY]: JSON.stringify([gone('b', 'Since'), gone('a', 'Again')]) }, none);
		expect(JSON.parse(since.keys[DELETED_KEY])).toEqual([gone('b', 'Since'), gone('a', 'Again'), gone('c', 'Other')]);
		expect([since.kept, since.clash, JSON.parse(since.left[DELETED_KEY])]).toEqual([['Since', 'Again'], ['Before'], [gone('a', 'Before')]]);
	});

	it('loses no list of what was deleted that cannot be read, on either side', () => {
		const list = '[{"tag":"a","name":"Before"}]';
		for (const broken of ['{"half', '{}', 'null', '[null]', '["a"]']) {
			for (const [saved, now] of [[list, broken], [broken, list]]) {
				expect(mergeKept({ [DELETED_KEY]: saved }, { [DELETED_KEY]: now }, none)).toMatchObject({ keys: { [DELETED_KEY]: now }, left: { [DELETED_KEY]: saved }, clash: ['what was deleted'] });
			}
		}
		// With none saved there is nothing to lose.
		expect(mergeKept({}, { [DELETED_KEY]: '{"half' }, none)).toEqual(back({ [DELETED_KEY]: '{"half' }));
	});

	it('starts on the game used since', () => {
		expect(mergeKept({ [GAME]: '"emberfall"' }, { [GAME]: '"driftwood"' }, none)).toEqual(back({ [GAME]: '"driftwood"' }));
	});
});

describe('whose it is', () => {
	const ENDED = 100_000;
	const SOON = ENDED + 2000;
	const LATER = ENDED + 60_000;

	it("is the run's where the app noted the text while the run was alive, or a moment after", () => {
		const written = { a: { raw: 'x', at: SOON }, b: { raw: 'x', at: LATER } };
		const isRuns = textIsRuns(written, ENDED);
		expect(isRuns('a', 'x')).toBe(true);
		expect(isRuns('b', 'x')).toBe(false);
	});

	it("is somebody's where the note says another text, or there is none, as after a restart", () => {
		expect(textIsRuns({ a: { raw: 'x', at: SOON } }, ENDED)('a', 'y')).toBe(false);
		expect(textIsRuns({}, ENDED)('a', 'x')).toBe(false);
	});

	it("is all the run's while it is the run itself that asks", () => {
		expect(textIsRuns({}, null)('a', 'x')).toBe(true);
		expect(tabsSince([{ used: 0, state: {} }], [], null)).toEqual([]);
	});

	it('of a mark is told by when the settings were saved, and by what the run marked', () => {
		const held = { marks: { own: ['mine'], games: [] }, put: ['of the run'] };
		const now = { own: ['of the run', 'since'], games: ['a game'] };
		expect(marksBack(held, now, SOON, ENDED)).toEqual({ marks: held.marks, kept: [] });
		expect(marksBack(held, now, LATER, null)).toEqual({ marks: held.marks, kept: [] });
		expect(marksBack(held, now, LATER, ENDED)).toEqual({ marks: { own: ['mine', 'since'], games: ['a game'] }, kept: ['the mark on since', 'the mark on a game'] });
		expect(marksBack({ ...held, putGames: ['a game'] }, now, LATER, ENDED).marks.games).toEqual(held.marks.games);
	});

	it("of a tab is somebody's where it was used since, or was never looked at", () => {
		const tab = (game, used) => ({ used, state: { state: { game } } });
		const [held, run, since, behind] = [tab('held', 5), tab('run', SOON), tab('since', LATER), tab('behind', 0)];
		expect(tabsSince([tab('held', LATER), run, since, behind], [held], ENDED)).toEqual([since, behind]);
	});
});

describe('the tabs', () => {
	const tab = (game) => ({ state: { type: 'editor', state: { game } } });

	it('are those that no other stands for, one for one', () => {
		expect(tabsBeyond([tab('a'), tab('a'), tab('b')], [tab('a')])).toEqual([tab('a'), tab('b')]);
		expect(tabsBeyond([tab('a')], [tab('a'), tab('b')])).toEqual([]);
	});
});
