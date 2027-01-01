// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	CompendiumDrafts,
	deviceStorage,
	DELETED_KEPT,
	DELETED_KEY,
	DeletedEntry,
	DRAFT_KEYS,
	DRAFT_ROOM,
	DRAFT_WAIT,
	draftKey,
	DraftStorage,
	EntryDraft,
	entryTag,
	isSaved,
	LAST_GAME_KEY,
	newTag,
	NO_ROOM,
	TOO_MANY,
	VariableDraft,
	variableTag,
	versionTag,
} from './compendium-drafts';
import { CORE_RULES, EMBERFALL_FILES, MY_TABLE, systemOf } from './test/compendium-example';
import { EditorTab, enter, openEditorTab, restarted, undo, unsavedRows } from './test/compendium-editor-tab';
import { EMBERFALL_PATH, settled } from './test/emberfall-vault';
import { App, WorkspaceLeaf } from './test/obsidian-stub';

/** The device's storage, as text by key, and every key written since the last look. */
class Device implements DraftStorage {
	readonly held = new Map<string, string>();
	written: string[] = [];
	/** How many more writes it takes before it stops, as an app that died would. */
	left = Infinity;
	full = false;

	load(key: string): unknown {
		const value = this.held.get(key);
		return value === undefined ? null : JSON.parse(value);
	}

	save(key: string, value: unknown): void {
		if (this.full) throw new Error('QuotaExceededError');
		if (this.left <= 0) return;
		this.left--;
		this.written.push(key);
		if (value === null) this.held.delete(key);
		else this.held.set(key, JSON.stringify(value));
	}
}

it('keeps the id of the game used last, written once, and takes anything else there for none', () => {
	const device = new Device();
	const drafts = new CompendiumDrafts(device);
	expect(drafts.lastGame()).toBeNull();
	drafts.used('emberfall');
	drafts.used('emberfall');
	expect([drafts.lastGame(), device.written]).toEqual(['emberfall', [LAST_GAME_KEY]]);
	device.full = true;
	drafts.used('saltmarsh');
	expect(new CompendiumDrafts(device).lastGame()).toBe('emberfall');
	device.held.set(LAST_GAME_KEY, '{"id":"emberfall"}');
	expect(drafts.lastGame()).toBeNull();
});

const draft = (tag: string, name: string, more: Partial<EntryDraft> = {}): EntryDraft => ({
	tag,
	system: 'emberfall',
	kind: 'spell',
	book: { id: 'my-table', name: 'My table' },
	file: null,
	id: null,
	base: {},
	typed: { name },
	...more,
});

const gone = (id: string, more: Partial<DeletedEntry> = {}): DeletedEntry => ({
	tag: `gone-${id}`,
	system: 'emberfall',
	kind: 'spell',
	book: { id: 'my-table', name: 'My table' },
	file: 'homebrew/my-table.json',
	id,
	name: id,
	cut: { element: '{}', cut: '{}', at: 1, left: 'x', after: null },
	...more,
});

const namesOf = (drafts: CompendiumDrafts): (string | undefined)[] =>
	drafts.of('emberfall').map(({ typed }) => typed.name);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('unsaved text', () => {
	it('is stored half a second after the last key, and at once when asked', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		drafts.keep(draft('a', 'F'));
		vi.advanceTimersByTime(DRAFT_WAIT - 1);
		drafts.keep(draft('a', 'Fo'));
		vi.advanceTimersByTime(DRAFT_WAIT - 1);
		expect(device.written).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(device.written).toEqual([draftKey(0)]);
		drafts.keep(draft('a', 'Fog'));
		drafts.flush();
		expect(device.load(draftKey(0))).toMatchObject({ typed: { name: 'Fog' } });
		vi.advanceTimersByTime(DRAFT_WAIT * 2);
		expect(device.written).toHaveLength(2);
	});

	it('writes the key of the draft being typed and no other', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (const tag of ['a', 'b', 'c']) drafts.keep(draft(tag, tag));
		drafts.keepDeleted(gone('x'));
		drafts.flush();
		device.written = [];
		drafts.keep(draft('b', 'bee'));
		drafts.flush();
		expect(device.written).toEqual([draftKey(1)]);
	});

	it('is found again wherever it was, by its game', () => {
		const device = new Device();
		for (const slot of [0, 7, 99]) device.save(draftKey(slot), draft(`at-${slot}`, `At ${slot}`));
		device.save(draftKey(3), draft('other', 'Other', { system: 'elsewhere' }));
		const drafts = new CompendiumDrafts(device);
		expect(namesOf(drafts)).toEqual(['At 0', 'At 7', 'At 99']);
		drafts.keep(draft('new', 'New'));
		drafts.flush();
		expect(device.written.at(-1)).toBe(draftKey(1));
	});

	it('leaves a key it cannot read, and does not use its number', () => {
		const device = new Device();
		device.held.set(draftKey(0), '{"tag"');
		device.save(draftKey(1), { from: 'a later version' });
		const before = new Map(device.held);
		const drafts = new CompendiumDrafts(device);
		expect(drafts.lost).toBe(2);
		drafts.keep(draft('a', 'A'));
		drafts.flush();
		expect(device.written.at(-1)).toBe(draftKey(2));
		for (const [key, value] of before) expect(device.held.get(key)).toBe(value);
	});

	it('keeps two new entries with one name apart, and none for an untouched form', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		drafts.keep(draft(newTag(), 'Fog walk'));
		drafts.keep(draft(newTag(), 'Fog walk'));
		drafts.keep(draft(newTag(), '', { typed: {} }));
		drafts.flush();
		expect(namesOf(new CompendiumDrafts(device))).toEqual(['Fog walk', 'Fog walk']);
	});

	it('goes when it is dropped or put back as it was, and frees its number', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		drafts.keep(draft('a', 'A'));
		drafts.keep(draft('b', 'B'));
		drafts.flush();
		drafts.drop('a');
		drafts.keep(draft('b', 'B', { typed: {} }));
		expect(device.held.size).toBe(0);
		drafts.keep(draft('c', 'C'));
		drafts.flush();
		expect(device.written.at(-1)).toBe(draftKey(0));
	});

	it('tells every tab, and by whom', () => {
		const drafts = new CompendiumDrafts(new Device());
		const heard = vi.fn();
		const stop = drafts.onChange(heard);
		const me = {};
		drafts.keep(draft('a', 'A'), me);
		drafts.drop('a', me);
		expect(heard.mock.calls).toEqual([['a', me], ['a', me]]);
		stop();
		drafts.keep(draft('a', 'A'));
		expect(heard).toHaveBeenCalledTimes(2);
	});
});

describe('the limits', () => {
	it('refuse a hundred and first draft, which stays while Obsidian is open and takes the next free number', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (let at = 0; at <= DRAFT_KEYS; at++) drafts.keep(draft(`t${at}`, `T${at}`));
		drafts.flush();
		expect(device.held.size).toBe(DRAFT_KEYS);
		expect(drafts.problemOf('t100')).toBe(TOO_MANY);
		expect(drafts.get('t100')).not.toBeNull();
		drafts.drop('t5');
		vi.advanceTimersByTime(DRAFT_WAIT);
		expect(drafts.problemOf('t100')).toBeNull();
		expect(device.load(draftKey(5))).toMatchObject({ tag: 't100' });
	});

	const big = (letters: number): Partial<EntryDraft> => ({ typed: { name: 'x'.repeat(letters) } });

	it('count every key, and take a deleted entry before any draft', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (const id of ['a', 'b', 'c']) drafts.keepDeleted(gone(id, { name: 'y'.repeat(200_000) }));
		drafts.keep(draft('one', '', big(400_000)));
		drafts.flush();
		expect(drafts.deletedIn('emberfall').map(({ id }) => id)).toEqual(['c', 'b', 'a']);
		drafts.keep(draft('two', '', big(200_000)));
		drafts.flush();
		expect(drafts.deletedIn('emberfall').map(({ id }) => id)).toEqual(['c', 'b']);
		drafts.keep(draft('three', '', big(400_000)));
		drafts.flush();
		expect(drafts.deletedIn('emberfall')).toEqual([]);
		drafts.keep(draft('four', '', big(100_000)));
		drafts.flush();
		expect(drafts.problemOf('four')).toBe(NO_ROOM);
		expect(['one', 'two', 'three'].map((tag) => drafts.problemOf(tag))).toEqual([null, null, null]);
		const used = [...device.held.values()].reduce((sum, value) => sum + value.length, 0);
		expect(used).toBeLessThanOrEqual(1024 * 1024);
	});

	it('take no deleted entry for a draft that would not fit without them either', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		drafts.keepDeleted(gone('a', { name: 'y'.repeat(200_000) }));
		drafts.keep(draft('one', '', big(500_000)));
		drafts.flush();
		drafts.keep(draft('two', '', big(700_000)));
		drafts.flush();
		expect(drafts.problemOf('two')).toBe(NO_ROOM);
		expect(drafts.deletedIn('emberfall').map(({ id }) => id)).toEqual(['a']);
		expect(new CompendiumDrafts(device).deletedIn('emberfall')).toHaveLength(1);
	});

	it('hold what a refusing device will not, and say so', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		device.full = true;
		drafts.keep(draft('a', 'A'));
		drafts.keepDeleted(gone('x'));
		drafts.flush();
		expect(drafts.problemOf('a')).toBe(NO_ROOM);
		expect(drafts.deletedStay).toBe(false);
		expect(drafts.deletedIn('emberfall')).toHaveLength(1);
		device.full = false;
		drafts.keep(draft('a', 'Ab'));
		drafts.flush();
		expect(drafts.problemOf('a')).toBeNull();
	});
});

describe('deleted entries', () => {
	/** A delete, whose write happened. */
	const removed = (drafts: CompendiumDrafts, entry: DeletedEntry): void => {
		drafts.keepDeleted(entry);
		drafts.settleDeleted(entry.tag);
	};

	it('are kept, the last twenty, with their unsaved text', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (let at = 0; at < DELETED_KEPT + 3; at++) removed(drafts, gone(`e${at}`));
		removed(drafts, gone('last', { draft: draft('a', 'A') }));
		const again = new CompendiumDrafts(device).deletedIn('emberfall');
		expect(again).toHaveLength(DELETED_KEPT);
		expect(again[0]).toMatchObject({ id: 'last', draft: { typed: { name: 'A' } } });
		expect(again.at(-1)?.id).toBe('e4');
		drafts.dropDeleted('gone-last');
		expect(new CompendiumDrafts(device).deletedIn('emberfall')[0]?.id).toBe('e22');
		expect(new CompendiumDrafts(device).deletedIn('elsewhere')).toEqual([]);
	});

	it('all stay until the file is written, over both limits, and go only then', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		/** What a start after an app that ended here would find. */
		const after = (): string[] => new CompendiumDrafts(device).deletedIn('emberfall').map(({ id }) => id);
		for (let at = 0; at < DELETED_KEPT; at++) removed(drafts, gone(`e${at}`));
		drafts.keepDeleted(gone('last'));
		drafts.keepDeleted(gone('last', { name: 'Second try' }));
		expect(after()).toHaveLength(DELETED_KEPT + 1);
		expect(drafts.deletedIn('emberfall').filter(({ id }) => id === 'last').map(({ name }) => name)).toEqual(['Second try']);
		drafts.dropDeleted('gone-last');
		expect([after().length, after().at(-1)]).toEqual([DELETED_KEPT, 'e0']);
		drafts.keepDeleted(gone('big', { name: 'y'.repeat(DRAFT_ROOM - 500) }));
		expect(after()).toHaveLength(DELETED_KEPT + 1);
		drafts.settleDeleted('gone-big');
		const left = after();
		expect(left[0]).toBe('big');
		expect(left.length).toBeLessThan(DELETED_KEPT);
	});

	it('go for no delete that may still fail, whichever of two is over first', () => {
		for (const [first, then] of [['fails', 'happens'], ['happens', 'fails']] as const) {
			const device = new Device();
			const drafts = new CompendiumDrafts(device);
			for (let at = 0; at < DELETED_KEPT; at++) removed(drafts, gone(`e${at}`));
			drafts.keepDeleted(gone('slow'));
			drafts.keepDeleted(gone('quick'));
			for (const [id, how] of [['quick', first], ['slow', then]] as const) {
				if (how === 'happens') drafts.settleDeleted(`gone-${id}`);
				else drafts.dropDeleted(`gone-${id}`);
			}
			const left = new CompendiumDrafts(device).deletedIn('emberfall').map(({ id }) => id);
			expect([left.length, left.at(-1)]).toEqual([DELETED_KEPT, 'e1']);
		}
	});

	it('come back where the device took the last one only in their place, and it did not happen', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (const id of ['a', 'b']) removed(drafts, gone(id, { name: 'y'.repeat(400_000) }));
		const save = device.save.bind(device);
		device.save = (key, value) => {
			if (JSON.stringify(value).length > DRAFT_ROOM) throw new Error('QuotaExceededError');
			save(key, value);
		};
		drafts.keepDeleted(gone('c', { name: 'y'.repeat(700_000) }));
		expect(drafts.deletedIn('emberfall').map(({ id }) => id)).toEqual(['c']);
		drafts.dropDeleted('gone-c');
		expect(new CompendiumDrafts(device).deletedIn('emberfall').map(({ id }) => id)).toEqual(['b', 'a']);
	});

	it('stay on the device where the last one would not fit there even alone', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		for (const id of ['a', 'b']) removed(drafts, gone(id));
		drafts.keep(draft('one', 'x'.repeat(500_000)));
		drafts.flush();
		removed(drafts, gone('huge', { name: 'y'.repeat(700_000) }));
		expect(drafts.deletedStay).toBe(false);
		// Held while Obsidian is open, all of them, and the two are still there after it.
		expect(drafts.deletedIn('emberfall').map(({ id }) => id)).toEqual(['huge', 'b', 'a']);
		expect(new CompendiumDrafts(device).deletedIn('emberfall').map(({ id }) => id)).toEqual(['b', 'a']);
	});

	it('are dropped from the list where they cannot be read', () => {
		const device = new Device();
		device.save(DELETED_KEY, [gone('a'), { id: 'b' }]);
		expect(new CompendiumDrafts(device).deletedIn('emberfall').map(({ id }) => id)).toEqual(['a']);
	});
});

describe('an app that died', () => {
	/** Everything the device still has, wherever it is. */
	const text = (device: Device): string => [...device.held.values()].join();

	it.each([0, 1, 2, 3])('%i writes into a delete, has the unsaved text', (writes) => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		const typed = draft('a', 'Unsaved words');
		drafts.keep(typed);
		drafts.flush();
		device.left = writes;
		drafts.keepDeleted(gone('a', { draft: typed }));
		drafts.drop('a');
		expect(text(device)).toContain('Unsaved words');
	});

	it.each([0, 1, 2, 3])('%i writes into putting one back, has it too', (writes) => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		const typed = draft('a', 'Unsaved words');
		drafts.keepDeleted(gone('a', { draft: typed }));
		device.left = writes;
		drafts.keep(typed);
		drafts.flush();
		drafts.dropDeleted('gone-a');
		expect(text(device)).toContain('Unsaved words');
	});

	it('between a write and the drop, leaves an entry that says the same', () => {
		const system = systemOf(EMBERFALL_FILES);
		const tide = system.places.get('my-table/long-tide-step')?.raw as Record<string, unknown>;
		const { id: _id, kind: _kind, ...base } = tide;
		const made = draft('new', 'Tide step, the long way', { base: { ...base, name: 'Old' } });
		expect(isSaved(made, system)).toBe(false);
		expect(isSaved({ ...made, pending: 'long-tide-step' }, system)).toBe(true);
		expect(isSaved({ ...made, pending: 'long-tide-step', typed: { name: 'Other' } }, system)).toBe(false);
		expect(isSaved({ ...made, pending: 'none' }, system)).toBe(false);
		expect(isSaved({ ...made, id: 'long-tide-step' }, system)).toBe(true);
	});

	it('between a write and the drop, leaves a version whose save converted a value', () => {
		const [step, ...rest] = CORE_RULES.entries;
		const version = { name: step?.name, fields: { range: 3 }, replaces: `core-rules/${step?.id ?? ''}` };
		const system = systemOf({
			...EMBERFALL_FILES,
			'core-rules.json': { ...CORE_RULES, entries: [{ ...step, fields: { range: 3 } }, ...rest] },
			// The number as the text its field holds, which nobody typed.
			'homebrew/my-table.json': { ...MY_TABLE, entries: [{ id: 'mine', kind: 'spell', ...version, name: 'Mine', fields: { range: '3' } }] },
		});
		const made = { ...draft('new', 'Mine', { base: version }), pending: 'mine' };
		expect(isSaved(made, system)).toBe(true);
		expect(isSaved({ ...made, base: { ...version, fields: { range: 4 } } }, system)).toBe(false);
	});
});

describe('in the editor\'s tab', () => {
	const MINE = 'homebrew/my-table.json';
	const SALT = 'my-table/salt-oath';
	beforeEach(() => void vi.useRealTimers());
	afterEach(() => document.body.replaceChildren());

	/** What the device holds of drafts, by the store's own reading. */
	const kept = (app: App): (string | undefined)[] =>
		new CompendiumDrafts(deviceStorage(app)).of('emberfall').map(({ typed }) => {
			const rank = typed.fields?.rank;
			return rank === undefined ? typed.name : String(rank.value);
		});

	async function typing(): Promise<EditorTab> {
		const tab = await openEditorTab();
		await tab.open({ entry: SALT });
		tab.type('field-rank', '3');
		expect(kept(tab.app)).toEqual([]);
		return tab;
	}

	it('is stored at once as the app goes to the background, the page goes or the tab closes', async () => {
		const hidden = await typing();
		const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
		document.dispatchEvent(new Event('visibilitychange'));
		state.mockRestore();
		expect(kept(hidden.app)).toEqual(['3']);

		const page = await typing();
		window.dispatchEvent(new Event('pagehide'));
		expect(kept(page.app)).toEqual(['3']);

		const closed = await typing();
		await (closed.view.leaf as unknown as WorkspaceLeaf).detach();
		expect(kept(closed.app)).toEqual(['3']);
	});

	it('is said in the form where the device refuses it, and stays there', async () => {
		const app = new App();
		app.saveLocalStorage = () => {
			throw new Error('QuotaExceededError');
		};
		const tab = await openEditorTab({ app });
		await tab.open({ entry: SALT });
		tab.type('field-rank', '3');
		tab.plugin.compendiumDrafts.flush();
		expect(tab.page().textContent).toContain(NO_ROOM);
		expect(tab.control('field-rank').value).toBe('3');
	});

	it('is back after a restart, and asks where the entry changed meanwhile', async () => {
		const tab = await typing();
		tab.plugin.compendiumDrafts.flush();
		const again = await restarted(tab);
		await again.open({ entry: SALT });
		expect(again.control('field-rank').value).toBe('3');
		expect(again.page().textContent).toContain('Not saved, kept on this device');
		expect(again.has('Save my changes')).toBe(false);

		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('at sea', 'at port'));
		const later = await restarted(tab);
		await later.open({ entry: SALT });
		expect(later.control('field-rank').value).toBe('3');
		expect(later.has('Save my changes')).toBe(true);
	});

	it('of two new entries with one name stays apart after a restart, and an untouched form leaves none', async () => {
		const tab = await openEditorTab();
		for (let one = 0; one < 2; one++) {
			await tab.open({ write: { kind: 'spell', name: '' } });
			tab.type('name', 'Fog walk');
		}
		await tab.open({ write: { kind: 'spell', name: '' } });
		tab.plugin.compendiumDrafts.flush();
		const again = await restarted(tab);
		const rows = unsavedRows(again);
		expect(rows.map((row) => row.textContent)).toEqual(['Fog walkNew spell in My table', 'Fog walkNew spell in My table']);
	});

	it('leaves one entry and no draft where it ended between the write and the drop', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Fog walk');
		const { app } = tab;
		const real = app.vault.process.bind(app.vault);
		const save = app.saveLocalStorage.bind(app);
		app.vault.process = async (file, change) => {
			const done = await real(file, change);
			// Nothing reaches the device from here on, as if the app had died.
			app.saveLocalStorage = () => undefined;
			return done;
		};
		await tab.press('Save');
		app.saveLocalStorage = save;
		app.vault.process = real;
		expect(kept(app)).toEqual(['Fog walk']);
		const again = await restarted(tab);
		expect(unsavedRows(again)).toEqual([]);
		again.plugin.compendiumDrafts.flush();
		expect(kept(app)).toEqual([]);
		expect((await again.text(MINE)).split('"Fog walk"')).toHaveLength(2);
	});

	it('stays where its entry left the file and a new entry would take its id', async () => {
		const tab = await typing();
		const now = JSON.parse(await tab.text(MINE)) as { entries: { id: string }[] };
		now.entries = now.entries.filter(({ id }) => id !== 'salt-oath');
		await tab.app.vault.modify(tab.file(MINE), JSON.stringify(now));
		await tab.open({ write: { kind: 'knack', name: '' } });
		tab.type('name', 'Salt oath');
		await tab.press('Save');
		expect(await tab.text(MINE)).toContain('"id":"salt-oath-2"');
		tab.plugin.compendiumDrafts.flush();
		expect(kept(tab.app)).toEqual(['3']);
	});

	it('comes back with an entry that is put back, and with its bytes', async () => {
		const tab = await typing();
		const before = await tab.text(MINE);
		await tab.press('Delete');
		expect(kept(tab.app)).toEqual([]);
		await undo();
		expect(await tab.text(MINE)).toBe(before);
		expect(kept(tab.app)).toEqual(['3']);
		await tab.open({ entry: SALT });
		expect(tab.control('field-rank').value).toBe('3');
	});

	it.each([0, 1, 2, 3])('is on the device or in the file wherever a delete or its Undo ended: %i writes in', async (writes) => {
		const tab = await typing();
		const { app } = tab;
		tab.plugin.compendiumDrafts.flush();
		const save = app.saveLocalStorage.bind(app);
		/** Whether the unsaved text and the entry can each still be reached from what is stored. */
		const reachable = async (): Promise<[boolean, boolean]> => {
			const stored = new CompendiumDrafts(deviceStorage(app));
			const gone = stored.deletedIn('emberfall');
			return [
				kept(app).includes('3') || gone.some(({ draft: one }) => one?.typed.fields?.rank !== undefined),
				(await tab.text(MINE)).includes('salt-oath') || gone.some(({ id }) => id === 'salt-oath'),
			];
		};
		const dying = async (press: () => Promise<void>): Promise<void> => {
			let left = writes;
			const process = app.vault.process.bind(app.vault);
			app.saveLocalStorage = (key, value) => void (left-- > 0 && save(key, value));
			app.vault.process = async (file, change) => {
				const done = await process(file, change);
				// Seen as the write lands, which is where an app dies between the two.
				expect(await reachable()).toEqual(writes === 0 && !done.includes('salt-oath') ? [true, false] : [true, true]);
				return done;
			};
			await press();
			app.saveLocalStorage = save;
			app.vault.process = process;
		};
		await dying(() => tab.press('Delete'));
		expect(await reachable()).toEqual([true, writes > 0]);
		// The whole of a delete, and then an Undo cut short.
		await undo();
		await tab.press('Delete');
		expect(kept(app)).toEqual([]);
		await dying(() => undo());
		expect(await reachable()).toEqual([true, true]);
	});

	it.each([0, 1, 2, 3, 4, 5])('is on the device or in the file, and never twice, wherever a save ended: %i writes in', async (writes) => {
		for (const start of ['old', 'new'] as const) {
			const tab = await openEditorTab();
			if (start === 'new') await tab.press('New spell');
			else await tab.open({ entry: SALT });
			tab.type('name', 'Tide oath');
			const { app } = tab;
			tab.plugin.compendiumDrafts.flush();
			const save = app.saveLocalStorage.bind(app);
			const process = app.vault.process.bind(app.vault);
			let left = writes;
			/** Counted with the device's own, since either can be the last thing that happened. */
			const last = (): boolean => left-- > 0;
			app.saveLocalStorage = (key, value) => void (last() && save(key, value));
			app.vault.process = async (file, change) => (last() ? process(file, change) : change(app.vault.rawContent(file.path) ?? ''));
			await tab.press('Save');
			tab.plugin.compendiumDrafts.flush();
			app.saveLocalStorage = save;
			app.vault.process = process;
			const inFile = (await tab.text(MINE)).split('"Tide oath"').length - 1;
			expect(kept(app).includes('Tide oath') || inFile === 1).toBe(true);
			// Obsidian starts again, and what is waiting is saved: still one entry.
			const again = await restarted(tab);
			const [row] = unsavedRows(again);
			expect(row === undefined).toBe(inFile === 1);
			row?.click();
			await settled();
			if (row !== undefined) await again.press('Save');
			expect((await again.text(MINE)).split('"Tide oath"')).toHaveLength(2);
			again.plugin.compendiumDrafts.flush();
			expect(kept(app)).toEqual([]);
			document.body.replaceChildren();
		}
	});

	it('is one store for two tabs, each keeping its own new entry', async () => {
		const first = await openEditorTab();
		await first.press('New spell');
		first.type('name', 'One');
		const second = await openEditorTab({ app: first.app, files: null, plugin: first.plugin });
		await second.press('New spell');
		second.type('name', 'Two');
		first.plugin.compendiumDrafts.flush();
		expect(kept(first.app)).toEqual(['One', 'Two']);
		enter(first.control('name'), 'One more');
		await first.press('Save');
		first.plugin.compendiumDrafts.flush();
		expect(kept(first.app)).toEqual(['Two']);
		expect(second.control('name').value).toBe('Two');
	});
});

it('tells one entry from another as a tie does', () => {
	expect(entryTag('Emberfall', 'my-table', 'Salt')).toBe(entryTag('emberfall', 'My-table', 'salt'));
	expect(entryTag('emberfall', 'a', 'b')).not.toBe(versionTag('emberfall', 'a/b'));
	expect(newTag()).not.toBe(newTag());
});

/** As landing 1 stored them, letter for letter, and not as anything here would write them now. */
describe('what the version before kinds left on the device', () => {
	beforeEach(() => void vi.useRealTimers());
	afterEach(() => document.body.replaceChildren());

	const MINE = 'homebrew/my-table.json';
	const SALT = {
		id: 'salt-oath',
		kind: 'knack',
		name: 'Salt oath',
		fields: { rank: 2, text: 'You keep a promise made at sea, and it keeps you.' },
		modifiers: [{ change: 'armor += floor(might / 2)', applies: 'always' }],
	};
	const book = { id: 'my-table', name: 'My table' };

	async function left(stored: Readonly<Record<string, unknown>>, files: Readonly<Record<string, unknown>> = EMBERFALL_FILES): Promise<EditorTab> {
		const app = new App();
		for (const [key, value] of Object.entries(stored)) app.saveLocalStorage(key, value);
		return openEditorTab({ app, files });
	}
	const rows = (tab: EditorTab): (string | null)[] =>
		unsavedRows(tab).map((row) => row.textContent);

	it('is listed, shown, and saved', async () => {
		const tab = await left({
			'sheetsmith-compendium-draft-0': {
				tag: 'entry:emberfall/my-table/salt-oath', system: 'emberfall', kind: 'knack', book, file: MINE, id: 'salt-oath', base: SALT,
				typed: { fields: { rank: { type: 'number', value: '3' } } },
			},
			'sheetsmith-compendium-draft-4': {
				tag: 'new:mbx1-abc', system: 'emberfall', kind: 'spell', newBook: true, book: { id: 'homebrew', name: 'Homebrew' }, file: null, id: null, base: {},
				typed: { name: 'Fog walk' },
			},
		});
		expect(rows(tab)).toEqual(['Salt oathKnack in My table', 'Fog walkNew spell in Homebrew']);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('field-rank').value).toBe('3');
		await tab.press('Save');
		expect(JSON.parse(await tab.text(MINE))).toMatchObject({ entries: [{}, { id: 'salt-oath', fields: { rank: 3 } }] });
		await tab.press('Fog walkNew spell in Homebrew');
		expect(tab.control('name').value).toBe('Fog walk');
		await tab.press('Save');
		expect(JSON.parse(await tab.text('homebrew/homebrew.sheetbook'))).toMatchObject({ entries: [{ id: 'fog-walk', kind: 'spell', name: 'Fog walk' }] });
		expect(rows(tab)).toEqual([]);
		expect(tab.app.loadLocalStorage('sheetsmith-compendium-draft-0')).toBeNull();
	});

	it('is put back, with the text that waited for it', async () => {
		const before = JSON.stringify(EMBERFALL_FILES[MINE]);
		const element = JSON.stringify(SALT);
		const cut = { element, cut: `,${element}`, at: before.indexOf(`,${element}`), left: '', after: 'long-tide-step' };
		const without = before.replace(cut.cut, '');
		expect(without).not.toBe(before);
		const gone = {
			tag: 'new:mbx1-del', system: 'emberfall', kind: 'knack', book, file: MINE, id: 'salt-oath', name: 'Salt oath', cut,
			draft: {
				tag: 'entry:emberfall/my-table/salt-oath', system: 'emberfall', kind: 'knack', book, file: MINE, id: 'salt-oath', base: SALT,
				typed: { fields: { rank: { type: 'number', value: '5' } } },
			},
		};
		const tab = await left({ [DELETED_KEY]: [gone] }, { ...EMBERFALL_FILES, [MINE]: without });
		await tab.choose('Game settings');
		expect(tab.page().textContent).toContain('With text not saved');
		await tab.press('Put back Salt oath');
		expect(await tab.text(MINE)).toBe(before);
		expect(rows(tab)).toEqual(['Salt oathKnack in My table']);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('field-rank').value).toBe('5');
	});
});

describe('something in Deleted lately, once its file has another name', () => {
	beforeEach(() => void vi.useRealTimers());
	afterEach(() => document.body.replaceChildren());
	const MINE = 'homebrew/my-table.json';

	it.each([
		['renamed', 'homebrew/mine.json'],
		['converted', 'homebrew/my-table.sheetbook'],
	])('goes back into it where that was %s, and its row names it', async (_, to) => {
		const kinds = [{ id: 'vessel', name: 'Vessel', fields: [] }];
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...(EMBERFALL_FILES[MINE] as object), kinds } } });
		const before = await tab.text(MINE);
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Delete');
		await tab.open({ kind: 'vessel' });
		await tab.press('Delete');
		await tab.app.vault.rename(tab.file(MINE), `${EMBERFALL_PATH}/${to}`);
		await settled();
		await tab.choose('Game settings');
		const details = Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-row-detail')).map((one) => one.textContent);
		// Named as it is now where its name is known still, and by its book alone where it is not.
		expect(details.filter((one) => one?.includes('.json') === true && one.includes('my-table'))).toEqual([]);
		expect(details).toContain(to.endsWith('.sheetbook') ? `My table, ${to}` : 'My table');
		await tab.press('Put back Vessel');
		await tab.choose('Game settings');
		await tab.press('Put back Salt oath');
		expect(await tab.text(to)).toBe(before);
	});
});

describe('a variable', () => {
	const variable = (more: Partial<VariableDraft> = {}): VariableDraft => ({
		tag: variableTag('emberfall', 'armor'),
		what: 'variable',
		system: 'emberfall',
		book: null,
		file: 'system.json',
		id: 'armor',
		base: { id: 'armor', name: 'Armor' },
		typed: { id: 'ward' },
		...more,
	});
	const listing = (...ids: readonly string[]) =>
		systemOf({
			...EMBERFALL_FILES,
			'system.json': { ...(EMBERFALL_FILES['system.json'] as object), variables: ids.map((id) => ({ id, name: 'Armor' })) },
		});

	it('is told apart by its capitals, as a formula tells it', () => {
		expect(variableTag('Emberfall', 'might')).toBe(variableTag('emberfall', 'might'));
		expect(variableTag('emberfall', 'Might')).not.toBe(variableTag('emberfall', 'might'));
	});

	it('comes back from the device, typed and deleted', () => {
		const device = new Device();
		const drafts = new CompendiumDrafts(device);
		drafts.keep(variable());
		drafts.flush();
		drafts.keepDeleted({
			tag: 'gone-armor',
			what: 'variable',
			system: 'emberfall',
			kind: '',
			book: null,
			file: 'system.json',
			id: 'armor',
			name: 'Armor',
			cut: { element: '{}', cut: '{}', at: 1, left: '[]', after: null },
		});
		const again = new CompendiumDrafts(device);
		expect(again.every('emberfall')).toEqual([variable()]);
		expect(again.everyDeleted('emberfall').map(({ id }) => id)).toEqual(['armor']);
		// Neither is an entry.
		expect(again.deletedIn('emberfall')).toEqual([]);
	});

	it('is saved between the write and the drop, under a changed spelling too', () => {
		// The write is not there yet.
		expect(isSaved(variable({ pending: 'ward' }), listing('armor'))).toBe(false);
		expect(isSaved(variable({ pending: 'ward' }), listing('ward'))).toBe(true);
		expect(isSaved(variable({ pending: 'ward', typed: { id: 'ward', name: 'Ward' } }), listing('ward'))).toBe(false);
		// Another one of that spelling, while its own is where it was.
		expect(isSaved(variable({ pending: 'ward' }), listing('armor', 'ward'))).toBe(false);
	});

	it('that is new is saved once what it was about to be is there', () => {
		const made = variable({ tag: newTag(), id: null, file: null, base: {}, typed: { id: 'ward', name: 'Armor' } });
		expect(isSaved(made, listing('ward'))).toBe(false);
		expect(isSaved({ ...made, pending: 'ward' }, listing('ward'))).toBe(true);
	});
});
