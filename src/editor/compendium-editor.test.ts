// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { convertJsonCompendiums } from '../compendium-conversion';
import { DELETED_KEPT } from '../compendium-drafts';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { answer, bookMenu, countWrites, EditorTab, enter, offers, openEditorTab, pick, restarted, savesTo, tick, undo, unsavedRows } from '../test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { formsOf } from '../test/json-forms';
import { lastNotice } from '../test/notice';
import { App, Notice } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';

type Loose = Record<string, unknown>;
interface Book {
	book: Loose;
	entries: Loose[];
}

const MINE = 'homebrew/my-table.json';

const bookIn = async (tab: EditorTab, path: string): Promise<Book> => JSON.parse(await tab.text(path)) as Book;

/** The rows of the table, in order. */
const entries = (tab: EditorTab): HTMLButtonElement[] => Array.from(tab.el.querySelectorAll<HTMLButtonElement>('.sheetsmith-compendium-editor-entry'));

/** The row of the table with a name. */
const row = (tab: EditorTab, name: string): HTMLButtonElement | undefined => entries(tab).find((one) => one.textContent === name);

const names = (tab: EditorTab): (string | null)[] => entries(tab).map((one) => one.textContent);

/** What the tab shows in place of a page. */
const said = (tab: EditorTab): string => tab.el.querySelector('.sheetsmith-compendium-editor-entries')?.textContent ?? '';

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the table', () => {
	it('filters by the picker\'s rule, by book, and shows replaced entries when asked', async () => {
		const tab = await openEditorTab();
		const search = tab.el.querySelector<HTMLInputElement>('[type="search"]')!;
		enter(search, 'step tide');
		expect(names(tab)).toEqual(['Tide step', 'Tide step, the long way']);
		enter(search, '');
		tick(tab, '/book', 'My table');
		expect(names(tab)).toEqual(['Tide step, the long way']);
		tick(tab, '/book', 'My table');
		tab.el.querySelector<HTMLInputElement>('[data-key="replaced"]')!.click();
		expect(names(tab)).toHaveLength(7);
		await tab.press('Knacks, 3 entries');
		expect(names(tab)).toEqual(['Rooftop runner', 'Salt oath', 'Ward training']);
	});

	it('names a copy of the game among its problems, and of no other game', async () => {
		const tab = await openEditorTab();
		const problems = (): (string | null)[] => Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-editor-wrongs li')).map((one) => one.textContent);
		expect(problems()).toEqual([]);
		expect(tab.el.querySelector('[data-key="problems"]')).toBeNull();
		const add = async (folder: string, value: unknown): Promise<void> => {
			await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/${folder}`);
			await tab.app.vault.create(`${COMPENDIUM_FOLDER}/${folder}/system.sheetbook`, JSON.stringify(value));
		};
		await add('Emberfall 1', EMBERFALL_SYSTEM);
		await add('Saltmarsh', { system: { id: 'saltmarsh', name: 'Saltmarsh' }, kinds: [] });
		await add('Saltmarsh 1', { system: { id: 'saltmarsh', name: 'Saltmarsh' }, kinds: [] });
		await settled();
		expect(problems()).toEqual([
			'Emberfall 1/system.sheetbook: Its id "emberfall" is already used by the game in the folder Emberfall, so the folder Emberfall 1 is left out. If it is a copy, keep it as a backup, or delete it. If it is another game, give it an id of its own.',
		]);
		expect(tab.el.querySelector('[data-key="problems"]')?.getAttribute('aria-label')).toBe('Problems, 1');
	});

	it('draws a hundred rows at a time', async () => {
		const many = {
			book: { id: 'many', name: 'Many' },
			entries: Array.from({ length: 230 }, (_, at) => ({ id: `s${at}`, kind: 'spell', name: `Spell ${at}` })),
		};
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'many.json': many } });
		expect(names(tab)).toHaveLength(100);
		expect(tab.el.querySelector('.sheetsmith-compendium-editor-foot')?.textContent).toBe('Showing 100 of 230Show 100 more');
		await tab.press('Show 100 more');
		expect(names(tab)).toHaveLength(200);
		expect(document.activeElement).toBe(entries(tab)[100]);
		await tab.press('Show 30 more');
		expect(names(tab)).toHaveLength(230);
	});
});

describe('Edit a copy', () => {
	/** What it writes of `entry`, with My table holding `held`. */
	async function made(entry: string, held: readonly Loose[]): Promise<{ tab: EditorTab; entry: Loose | undefined }> {
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries: held } },
		});
		const core = await tab.text('core-rules.json');
		await tab.open({ entry });
		await tab.press('Edit a copy');
		await tab.press('Save');
		expect(await tab.text('core-rules.json')).toBe(core);
		return { tab, entry: (await bookIn(tab, MINE)).entries.at(-1) };
	}
	const step = CORE_RULES.entries.find(({ id }) => id === 'tide-step');
	const mine = { ...step, replaces: 'core-rules/tide-step' };

	it('is a copy that names what it replaces, with the id where it is free', async () => {
		const { entry } = await made('core-rules/ember-lash', []);
		expect(entry).toEqual({ ...CORE_RULES.entries[0], replaces: 'core-rules/ember-lash' });
	});

	it('takes the next id where an unrelated entry holds it', async () => {
		const { entry } = await made('core-rules/tide-step', [{ id: 'tide-step', kind: 'spell', name: 'Another' }]);
		expect(entry).toMatchObject({ id: 'tide-step-2', replaces: 'core-rules/tide-step' });
	});

	it('takes the next id beside a version of another book\'s', async () => {
		const { tab, entry } = await made('core-revised/tide-step', [mine]);
		expect(entry).toMatchObject({ id: 'tide-step-2', replaces: 'core-revised/tide-step' });
		expect((await bookIn(tab, MINE)).entries).toHaveLength(2);
	});

	it('is Open my copy where there is one', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries: [mine] } } });
		await tab.open({ entry: 'core-rules/tide-step' });
		expect(tab.has('Edit a copy')).toBe(false);
		await tab.press('Open my copy');
		expect(tab.page().textContent).toContain('my-table/tide-step');
		expect(tab.has('Save')).toBe(true);
	});

	it('keeps what no field shows', async () => {
		const core = { ...CORE_RULES, entries: [{ ...CORE_RULES.entries[0], page: 12, fields: { ...CORE_RULES.entries[0]?.fields, mood: 'dark' } }] };
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core } });
		await tab.open({ entry: 'core-rules/ember-lash' });
		await tab.press('Edit a copy');
		expect(tab.page().textContent).toContain('This entry also holds mood and page, which no field shows. Saving keeps them.');
		await tab.press('Save');
		expect((await bookIn(tab, MINE)).entries.at(-1)).toEqual({ ...core.entries[0], replaces: 'core-rules/ember-lash' });
	});
});

describe('searching', () => {
	const typing = (tab: EditorTab, words: string): void => enter(tab.el.querySelector<HTMLInputElement>('[type="search"]')!, words);

	it('says how many are left through one region, which outlasts every key', async () => {
		const tab = await openEditorTab();
		const regions = () => Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-editor-entries [role="status"]'));
		const [status, ...more] = regions();
		expect(more).toEqual([]);
		expect(status?.textContent).toBe('4 spells, 3 replaced hidden');
		typing(tab, 'tide');
		expect(regions()).toEqual([status]);
		expect(status?.textContent).toBe('2 of 4 spells match, 1 replaced hidden');
		typing(tab, 'Moonrise');
		expect(regions()).toEqual([status]);
		expect(status?.textContent).toBe('No spells match.');
		await tab.app.vault.modify(tab.file(MINE), `${await tab.text(MINE)} `);
		await settled();
		expect(regions()).toEqual([status]);
	});

	it('brings the results up under the search only where none would be in sight, and puts the table back', async () => {
		const tab = await openEditorTab();
		const scroller = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
		/** Where the first row ends, under everything over it. */
		let ends = 230;
		Object.defineProperty(scroller, 'clientHeight', { value: 200, configurable: true });
		const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
			const top = this === scroller ? 100 : 100 + ends - 50 - scroller.scrollTop;
			return { top, bottom: top + 50, height: this.classList.contains('sheetsmith-compendium-editor-search') ? 40 : 0 } as DOMRect;
		});
		scroller.scrollTop = 15;
		typing(tab, 'ti');
		expect(scroller.scrollTop).toBe(140);
		typing(tab, 'tid');
		expect(scroller.scrollTop).toBe(140);
		typing(tab, '');
		expect(scroller.scrollTop).toBe(15);
		// One row in sight, more than half of the way down.
		ends = 200;
		typing(tab, 'tide');
		expect(scroller.scrollTop).toBe(0);
		spy.mockRestore();
	});
});

describe('the ways on from a read-only entry', () => {
	const book = (id: string, entry = 'one'): Loose => ({
		book: { id, name: 'House' },
		entries: [{ id: entry, kind: 'spell', name: entry }],
	});
	/** The buttons after the way back, and which sentence **Details** has. */
	async function ways(files: Readonly<Record<string, unknown>>, folder = 'Emberfall'): Promise<string[]> {
		const app = new App();
		await app.vault.createFolder(COMPENDIUM_FOLDER);
		for (const [path, value] of Object.entries({ 'system.json': EMBERFALL_SYSTEM, ...files })) {
			const at = `${COMPENDIUM_FOLDER}/${folder}/${path}`;
			const parts = at.split('/').slice(0, -1);
			for (let depth = 2; depth <= parts.length; depth++) {
				const into = parts.slice(0, depth).join('/');
				if (app.vault.getFolderByPath(into) === null) await app.vault.createFolder(into);
			}
			await app.vault.create(at, JSON.stringify(value));
		}
		const writes = countWrites(app);
		const tab = await openEditorTab({ app, files: null, own: [] });
		await tab.open({ entry: 'house/one' });
		expect(writes).toEqual([]);
		expect(tab.plugin.settings.ownBooks).toEqual([]);
		const shown = Array.from(tab.page().querySelectorAll<HTMLButtonElement>('button:not([data-key="back"])'));
		expect(shown.filter((one) => one.classList.contains('mod-cta'))).toEqual([]);
		expect(await offers(tab, 'entry-more')).toEqual(['Allow editing']);
		const said = tab.page().querySelector('.sheetsmith-compendium-editor-details')?.textContent ?? '';
		return [...shown.map((one) => one.getAttribute('aria-label') ?? one.textContent ?? ''), said.includes('Allow editing if House is your book.') ? 'may be yours' : said.includes('House is not changed here') ? 'is not' : '?'];
	}
	const MAYBE = ['Edit a copy', 'More options for one', 'may be yours'];
	const NOT = ['Edit a copy', 'More options for one', 'is not'];

	it('are the same in every folder, whose name chooses only the sentence', async () => {
		expect(await ways({ 'homebrew/house.json': book('house') })).toEqual(MAYBE);
		expect(await ways({ 'Homebrew/house/house.json': book('house') })).toEqual(MAYBE);
		expect(await ways({ 'homebrew/a.json': book('house'), 'homebrew/b.json': book('house', 'two') })).toEqual(MAYBE);
		expect(await ways({ 'house.json': book('house') })).toEqual(NOT);
		expect(await ways({ 'homebrew/a.json': book('house'), 'b.json': book('house', 'two') })).toEqual(NOT);
		expect(await ways({ 'homebrew-old/house.json': book('house') })).toEqual(NOT);
		expect(await ways({ 'house.json': book('house') }, 'homebrew')).toEqual(NOT);
	});

	it('asks once, then the page is a form', async () => {
		const tab = await openEditorTab({ own: [] });
		const writes = countWrites(tab.app);
		await tab.open({ entry: 'my-table/salt-oath' });
		await pick(tab, 'entry-more', 'Allow editing');
		await answer('Allow editing');
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
		expect(tab.has('Save')).toBe(true);
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		expect(writes).toEqual([]);
	});
});

describe('deleting', () => {
	const three = { ...MY_TABLE, entries: [...MY_TABLE.entries, { id: 'last', kind: 'spell', name: 'Last bell' }] };
	const only = { ...MY_TABLE, entries: MY_TABLE.entries.slice(1) };

	for (const [form, text] of Object.entries(formsOf(three))) {
		it(`undoes the first, middle and last byte for byte: ${form}`, async () => {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: text } });
			for (const id of ['long-tide-step', 'salt-oath', 'last']) {
				await tab.open({ entry: `my-table/${id}` });
				await tab.press('Delete');
				expect((await bookIn(tab, MINE)).entries).toHaveLength(2);
				await undo();
				expect(await tab.text(MINE)).toBe(text);
			}
		});
	}

	it('puts the only entry back from Deleted lately, byte for byte', async () => {
		const text = JSON.stringify(only, null, 2);
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: text } });
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.page().textContent).toContain('Characters who picked it keep it.');
		await tab.press('Delete');
		expect((await bookIn(tab, MINE)).entries).toEqual([]);
		expect(Notice.instances.at(-1)?.messageEl.textContent).toContain('Deleted Salt oath from homebrew/my-table.json.');
		await tab.choose('Game settings');
		await tab.press('Put back Salt oath');
		expect(await tab.text(MINE)).toBe(text);
		expect(tab.page().textContent).toContain('Nothing.');
	});

	it('keeps the last twenty, once the file is written', async () => {
		const many = Array.from({ length: DELETED_KEPT + 1 }, (_, at) => ({ id: `e${at}`, kind: 'spell', name: `Entry ${at}` }));
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries: many } } });
		for (const { id } of many) {
			await tab.open({ entry: `my-table/${id}` });
			await tab.press('Delete');
		}
		const kept = tab.plugin.compendiumDrafts.deletedIn('emberfall').map(({ id }) => id);
		expect([kept.length, kept[0], kept.at(-1)]).toEqual([DELETED_KEPT, `e${DELETED_KEPT}`, 'e1']);
	});

	it('keeps what changed since', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Delete');
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces'));
		await settled();
		await undo();
		const { entries } = await bookIn(tab, MINE);
		expect(entries.map(({ id }) => id)).toEqual(['long-tide-step', 'salt-oath']);
		expect(await tab.text(MINE)).toContain('60 paces');
	});

	it('keeps both of two texts typed in it, whichever way back is pressed first', async () => {
		// In one field, and in two, where the later text alone would be missed.
		for (const [first, then] of [['field-rank', 'field-rank'], ['field-rank', 'name']] as const) {
			for (const by of ['Undo', 'Put back'] as const) {
				const tab = await openEditorTab();
				await tab.open({ entry: 'my-table/salt-oath' });
				tab.type(first, '71');
				await tab.press('Discard');
				const discarded = Notice.instances.at(-1);
				tab.type(then, '82');
				await tab.press('Delete');
				const deleted = Notice.instances.at(-1);
				await undo(discarded);
				const before = await tab.text('homebrew/my-table.json');
				if (by === 'Undo') await undo(deleted);
				else {
					await tab.choose('Game settings');
					await tab.press('Put back Salt oath');
				}
				const why = 'You have typed in Salt oath since. Save or discard that first.';
				const refused = Notice.instances.at(-1);
				if (by === 'Undo') expect(refused?.messageEl.textContent).toBe(`Not undone. ${why} Undo`);
				else expect(Notice.messages.at(-1)).toBe(`Not put back. ${why}`);
				expect(await tab.text('homebrew/my-table.json')).toBe(before);
				const drafts = tab.plugin.compendiumDrafts;
				expect(JSON.stringify(drafts.of('emberfall'))).toContain('71');
				expect(JSON.stringify(drafts.deletedIn('emberfall'))).toContain('82');

				// Once the one is settled the other comes back whole.
				await tab.open({ entry: 'my-table/salt-oath' });
				await tab.press('Discard');
				if (by === 'Undo') await undo(refused);
				else {
					await tab.choose('Game settings');
					await tab.press('Put back Salt oath');
					await tab.open({ entry: 'my-table/salt-oath' });
				}
				expect(tab.control(then).value).toBe('82');
				expect(drafts.deletedIn('emberfall')).toEqual([]);
			}
		}
	});

	it('keeps both where one is brought back while the entry itself still goes back', async () => {
		for (const by of ['Undo', 'Put back'] as const) {
			for (const settle of ['Discard', 'Save'] as const) {
				const tab = await openEditorTab();
				await tab.open({ entry: 'my-table/salt-oath' });
				tab.type('field-rank', '71');
				await tab.press('Discard');
				const discarded = Notice.instances.at(-1);
				tab.type('name', 'Salt oath, 82');
				await tab.press('Delete');
				const deleted = Notice.instances.at(-1);
				const { vault } = tab.app;
				const real = vault.process.bind(vault);
				let land = (): void => undefined;
				vault.process = async (file, change) => {
					await new Promise<void>((resolve) => (land = resolve));
					return real(file, change);
				};
				await undo(deleted);
				await undo(discarded);
				vault.process = real;
				land();
				await settled();
				const refused = Notice.instances.at(-1);
				expect(refused?.messageEl.textContent).toBe('Not undone. You have typed in Salt oath since. Save or discard that first. Undo');
				// The entry is there, one text waits for it, and the other is kept.
				expect((await bookIn(tab, MINE)).entries).toHaveLength(2);
				const drafts = tab.plugin.compendiumDrafts;
				expect(JSON.stringify(drafts.of('emberfall'))).toContain('71');
				expect(JSON.stringify(drafts.deletedIn('emberfall'))).toContain('Salt oath, 82');

				await tab.open({ entry: 'my-table/salt-oath' });
				const again = async (): Promise<void> => {
					if (by === 'Undo') return undo(Notice.instances.at(-1));
					await tab.choose('Game settings');
					await tab.press('Put back Salt oath');
					await tab.open({ entry: 'my-table/salt-oath' });
				};
				const was = '2';
				await tab.press(settle);
				if (settle === 'Save') {
					// What the entry said when it was deleted is a change by now, and is kept as one.
					tab.type('field-rank', was);
					await again();
					expect(tab.control('field-rank').value).toBe(was);
					expect(JSON.stringify(drafts.deletedIn('emberfall'))).toContain('Salt oath, 82');
					await tab.press('Discard');
				}
				if (by === 'Undo') await undo(refused);
				else await again();
				expect(tab.control('name').value).toBe('Salt oath, 82');
				expect(drafts.deletedIn('emberfall')).toEqual([]);
				expect((await bookIn(tab, MINE)).entries).toHaveLength(2);
			}
		}
	});

	it('puts an entry back that was deleted once more, from its older row too', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('name', 'Salt oath, 82');
		await tab.press('Delete');
		const drafts = tab.plugin.compendiumDrafts;
		const [older] = drafts.deletedIn('emberfall');
		if (older?.draft === undefined) throw new Error('nothing was kept');
		// Back in its file with only its text left, as other text brought back meanwhile leaves it.
		await undo();
		drafts.drop(older.draft.tag);
		drafts.isBack({ ...older, back: true });
		await settled();
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Delete');
		expect((await bookIn(tab, MINE)).entries).toHaveLength(1);

		await tab.choose('Game settings');
		const offered = Array.from(tab.page().querySelectorAll<HTMLButtonElement>('button')).filter(({ textContent }) => textContent === 'Put back');
		expect(offered).toHaveLength(2);
		offered[1]?.click();
		await settled();
		expect((await bookIn(tab, MINE)).entries.map(({ id }) => id)).toEqual(['long-tide-step', 'salt-oath']);
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('name').value).toBe('Salt oath, 82');
	});

	it('says what a deleted version leaves offered', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		// The revised rules replace it as well, so it stays out of the picker.
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-delete span')?.textContent).toBe('Characters who picked it keep it.');
		await tab.app.vault.delete(tab.file('core-revised.json'));
		await settled();
		expect(tab.page().textContent).toContain('Characters who picked it keep it. Tide step (Core rules) is offered again.');
	});

	it('is not undone in a book that is read-only again, or in a file that cannot be read', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Delete');
		const after = await tab.text(MINE);
		await tab.plugin.ownBooks.takeBack('emberfall', 'my-table');
		await undo();
		expect(await tab.text(MINE)).toBe(after);
		expect(Notice.messages.at(-1)).toContain('Not put back. My table is read-only, so it is not changed.');
		await tab.plugin.ownBooks.mark('emberfall', 'my-table');
		await tab.app.vault.modify(tab.file(MINE), '{ "book":');
		await settled();
		await tab.choose('Game settings');
		await tab.press('Put back Salt oath');
		expect(await tab.text(MINE)).toBe('{ "book":');
		expect(Notice.messages.at(-1)).toMatch(/^Not put back\. homebrew\/my-table\.json is not valid JSON at line 1/);
		expect(tab.has('Put back Salt oath')).toBe(true);
	});
});

describe('with nothing to list', () => {
	it('says what a game is where there is none, and fills in when one arrives', async () => {
		const tab = await openEditorTab({ files: null });
		expect(said(tab)).toBe('You have no games yet. A game holds the spells, items and other entries your sheets pick from.New gameImport');
		await tab.app.vault.createFolder(COMPENDIUM_FOLDER);
		await tab.app.vault.createFolder(EMBERFALL_PATH);
		await tab.app.vault.create(`${EMBERFALL_PATH}/system.json`, JSON.stringify(EMBERFALL_SYSTEM));
		await tab.app.vault.create(`${EMBERFALL_PATH}/core.json`, JSON.stringify(CORE_RULES));
		await settled();
		expect(names(tab)).toContain('Ember lash');
	});

	it('names a system.json it could not read', async () => {
		const tab = await openEditorTab({ files: { 'system.json': '{ "system":' } });
		expect(said(tab)).toContain('You have no games yet.');
		expect(said(tab)).toContain('Emberfall/system.json');
	});

	it('says how a game gets kinds', async () => {
		const tab = await openEditorTab({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [] } } });
		expect(said(tab)).toContain('Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.');
		await tab.press('Add kind');
		expect(tab.page().querySelector('h3')?.textContent).toBe('New kind');
	});

	it('offers a new entry where a kind has none and where nothing matches', async () => {
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM } });
		expect(said(tab)).toContain('Emberfall has no spells yet.');
		expect(tab.has('Clear filters')).toBe(false);
		expect(tab.has('New spell')).toBe(true);

		const full = await openEditorTab();
		enter(full.el.querySelector<HTMLInputElement>('[type="search"]')!, 'Moonrise');
		expect(said(full)).toContain('No spells match.');
		await full.press('New spell');
		expect(full.control('name').value).toBe('Moonrise');
		await full.press('Back to spells');
		await full.press('Clear filters');
		expect(names(full)).toHaveLength(4);
	});

	it('still lists unsaved text where the game is gone', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		for (const path of Object.keys(EMBERFALL_FILES)) await tab.app.vault.delete(tab.file(path));
		await settled();
		expect(said(tab)).toContain('No compendium called "emberfall" is in "Sheetsmith compendiums".');
		expect(said(tab)).toContain('Salt oath');
	});
});

describe('changing under the form', () => {
	const change = async (tab: EditorTab, edit: (text: string) => string): Promise<void> => {
		await tab.app.vault.modify(tab.file(MINE), edit(await tab.text(MINE)));
		await settled();
	};
	const without = (text: string, id: string): string => {
		const book = JSON.parse(text) as Book;
		return JSON.stringify({ ...book, entries: book.entries.filter((one) => one.id !== id) });
	};

	it('shows the new text where nothing was typed', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		await change(tab, (text) => text.replace('40 paces', '60 paces'));
		expect(tab.control('field-range').value).toBe('60 paces');
	});

	it('says an entry is gone and closes where nothing was typed', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		await change(tab, (text) => without(text, 'long-tide-step'));
		expect(tab.page().textContent).toBe('Back to spellsTide step, the long way is no longer in homebrew/my-table.json.');
	});

	it('asks where the same entry changed, and saves only what was typed', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-casting', '1 reaction');
		await change(tab, (text) => text.replace('40 paces', '60 paces'));
		expect(tab.page().textContent).toContain('Tide step, the long way changed in homebrew/my-table.json since you opened it.');
		expect(tab.field('field-range').textContent).toContain('The file now says 60 paces. Saving keeps that.');
		expect(tab.control('field-casting').value).toBe('1 reaction');
		await tab.press('Save my changes');
		expect((await bookIn(tab, MINE)).entries[0]?.fields).toMatchObject({ casting: '1 reaction', range: '60 paces' });
	});

	it('says a save keeps what the file says only where nothing was typed', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		await change(tab, (text) => {
			const book = JSON.parse(text) as { entries: { id: string; name: string; fields: Record<string, unknown>; modifiers?: unknown }[] };
			const entry = book.entries.find(({ id }) => id === 'long-tide-step');
			if (entry === undefined) throw new Error('no entry');
			entry.name = 'Tide step, at last.';
			Object.assign(entry.fields, { range: '60 paces', level: 7, text: 'One line.\nAnother.' });
			entry.modifiers = [{ change: 'speed += 2', applies: 'always' }];
			return JSON.stringify(book);
		});
		const now = (key: string) => tab.field(key).querySelector('.sheetsmith-compendium-editor-now')?.textContent;
		expect(now('field-range')).toBe('The file now says 60 paces');
		expect(now('field-level')).toBe('The file now says 7. Saving keeps that.');
		expect(now('name')).toBe('The file now says Tide step, at last. Saving keeps that.');
		expect(now('field-text')).toBe('The file now saysOne line.\nAnother.Saving keeps that.');
		expect(now('modifiers')).toMatch(/^The file now says speed \+= 2.*\. Saving keeps that\.$/);
		// All of it is heard with the box but what is quoted.
		const heard = (tab.control('field-text').getAttribute('aria-describedby') ?? '')
			.split(' ')
			.map((id) => tab.page().querySelector(`#${id}`)?.textContent);
		expect(heard).toEqual(expect.arrayContaining(['The file now says', 'Saving keeps that.']));

		await tab.press('Save my changes');
		expect((await bookIn(tab, MINE)).entries.find(({ id }) => id === 'long-tide-step')).toMatchObject({
			name: 'Tide step, at last.',
			fields: { range: '45 paces', level: 7, text: 'One line.\nAnother.' },
			modifiers: [{ change: 'speed += 2' }],
		});
	});

	it('discards what was typed as Discard does, with a way back', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		for (const words of ['Discard my changes', 'Discard']) {
			tab.type('field-range', '45 paces');
			await change(tab, (text) => text.replace(/(40|60|70) paces/, words === 'Discard' ? '70 paces' : '60 paces'));
			await tab.press(words);
			expect(tab.control('field-range').value).toBe(words === 'Discard' ? '70 paces' : '60 paces');
			expect(lastNotice()).toContain('Discarded what you typed in Tide step, the long way.');
			await undo();
			expect(tab.control('field-range').value).toBe('45 paces');
			await tab.press('Discard my changes');
		}
	});

	it('takes the file\'s kind with the rest of it', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		await change(tab, (text) => text.replace('"kind":"knack"', '"kind":"spell"'));
		await tab.press('Discard my changes');
		expect(tab.page().textContent).toContain('Spell in My table');
		expect(tab.control('field-range').value).toBe('');
	});

	it('saves what was typed over an entry that became another kind, as that kind', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('name', 'Salt vow');
		await change(tab, (text) => text.replace('"kind":"knack"', '"kind":"spell"'));
		await tab.press('Save my changes');
		expect((await bookIn(tab, MINE)).entries.find(({ id }) => id === 'salt-oath')).toMatchObject({ kind: 'spell', name: 'Salt vow' });
		expect(tab.page().textContent).toContain('Spell in My table');
		// The form is the new kind's, or its boxes would write fields the entry has none of.
		expect(tab.control('field-range').value).toBe('');
		expect(tab.page().querySelector('[data-field="field-rank"]')).toBeNull();
	});

	it('asks where the entry went, and saves it again with its id', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		await change(tab, (text) => without(text, 'long-tide-step'));
		expect(tab.page().textContent).toContain('Tide step, the long way is no longer in homebrew/my-table.json.');
		const foot = () => tab.page().querySelector('.sheetsmith-compendium-editor-delete');
		expect(foot()?.hasAttribute('hidden'), 'nothing is left to delete').toBe(true);
		await tab.press('Save it again');
		expect(foot()?.hasAttribute('hidden')).toBe(false);
		expect((await bookIn(tab, MINE)).entries.at(-1)).toMatchObject({ id: 'long-tide-step', fields: { range: '45 paces' } });
	});

	it('asks where the whole file went, and makes it again only when told to', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		await tab.app.vault.delete(tab.file(MINE));
		await settled();
		expect(tab.page().textContent).toContain('Tide step, the long way is no longer in homebrew/my-table.json.');
		await tab.press('Save');
		expect(tab.app.vault.getFileByPath(`${EMBERFALL_PATH}/${MINE}`)).toBeNull();
		expect(tab.has('Save it again')).toBe(true);
		await tab.press('Save it again');
		const made = await bookIn(tab, 'homebrew/my-table.sheetbook');
		expect(made.book).toEqual(MY_TABLE.book);
		expect(made.entries).toMatchObject([{ id: 'long-tide-step', fields: { range: '45 paces' } }]);
	});

	it('is a page to read where its file cannot be read, and keeps a form with text in it', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		await change(tab, (text) => text.slice(0, -1));
		expect(tab.has('Save')).toBe(false);
		expect(tab.page().textContent).toContain('homebrew/my-table.json is not valid JSON');
		await change(tab, (text) => `${text}}`);
		tab.type('field-rank', '3');
		await change(tab, (text) => text.slice(0, -1));
		expect(tab.control('field-rank').value).toBe('3');
		await tab.press('Save');
		expect(tab.page().textContent).toContain('Not saved. homebrew/my-table.json is not valid JSON at line 1');
	});

	it('lists text typed in a field that went', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		const system = {
			...EMBERFALL_SYSTEM,
			kinds: EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, fields: kind.fields.filter(({ id }) => id !== 'range') })),
		};
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify(system));
		await settled();
		expect(tab.page().textContent).toContain('You typed this in "range", which has no field here now.');
		expect(tab.page().textContent).toContain('45 paces');
	});

	it('says what the file says in a field that went, where both changed it', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		const kinds = EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, fields: kind.fields.filter(({ id }) => id !== 'range') }));
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds }));
		await change(tab, (text) => text.replace('40 paces', '90 paces'));
		expect(tab.page().textContent).toContain('changed in homebrew/my-table.json since you opened it.');
		expect(tab.page().textContent).toContain('The file now says 90 paces');
		await tab.press('Save my changes');
		expect((await bookIn(tab, MINE)).entries[0]?.fields).toMatchObject({ range: '45 paces' });
	});

	const LEFT_OUT = '"salt-oath" is in homebrew/my-table.json, but the game leaves it out. Give it a name, and a kind the game has, in a text editor.';

	it('keeps an entry whose kind was mistyped in the file, and never says it is gone', async () => {
		for (const typed of [false, true]) {
			const tab = await openEditorTab();
			await tab.open({ entry: 'my-table/salt-oath' });
			if (typed) tab.type('field-rank', '3');
			await change(tab, (text) => text.replace('"kind":"knack"', '"kind":"knak"'));
			expect(await tab.text(MINE)).toContain('knak');
			expect(tab.page().textContent).toContain(`${typed ? 'Not saved. ' : ''}${LEFT_OUT}`);
			expect(tab.page().textContent).not.toContain('no longer in');
			expect(tab.has('Save it again')).toBe(false);
			await tab.open({ entry: 'core-rules/ember-lash' });
			await tab.open({ entry: 'my-table/salt-oath' });
			expect(tab.page().textContent).toContain(LEFT_OUT);
			await change(tab, (text) => text.replace('knak', 'knack'));
			expect(tab.control('field-rank').value).toBe(typed ? '3' : '2');
			expect(tab.page().textContent).not.toContain('Not saved. ');
		}
	});

	it('redraws from a kind that went and came back, with nothing typed too', async () => {
		for (const typed of [false, true]) {
			const tab = await openEditorTab();
			await tab.open({ entry: 'my-table/salt-oath' });
			if (typed) tab.type('field-rank', '3');
			const kinds = EMBERFALL_SYSTEM.kinds.filter(({ id }) => id !== 'knack');
			await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds }));
			await settled();
			expect(tab.page().textContent).toContain(
				`${typed ? 'Not saved. ' : ''}Emberfall has no kind called "knack" any more. Put it back in system.json or in a book, then try again.`,
			);
			expect(tab.page().textContent).not.toContain('no longer in');
			expect(tab.control('name').value).toBe('Salt oath');
			await tab.app.vault.modify(tab.file('system.json'), JSON.stringify(EMBERFALL_SYSTEM));
			await settled();
			expect(tab.control('field-rank').value).toBe(typed ? '3' : '2');
		}
	});

	it('is a page to read where the file cannot be read by the app, and opens text that waits there', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		await tab.open({ entry: 'core-rules/ember-lash' });
		tab.app.vault.readBinary = () => Promise.reject(new Error('EACCES'));
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.control('field-rank').value).toBe('3');
		expect(tab.page().textContent).toContain('homebrew/my-table.json could not be read: EACCES.');
	});

	it('is a page to read once its book is read-only again, and offers to allow it where text waits', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.plugin.ownBooks.takeBack('emberfall', 'my-table');
		await settled();
		expect(tab.has('Save')).toBe(false);
		await tab.plugin.ownBooks.mark('emberfall', 'my-table');
		await settled();
		tab.type('field-rank', '3');
		await tab.plugin.ownBooks.takeBack('emberfall', 'my-table');
		await settled();
		await tab.press('Save');
		expect(tab.page().textContent).toContain('Not saved. My table is read-only, so it is not changed.');
		await tab.press('Allow editing');
		await answer('Allow editing');
		await tab.press('Save');
		expect((await bookIn(tab, MINE)).entries[1]?.fields).toMatchObject({ rank: 3 });
	});
});

describe('by hand', () => {
	/** Enter on a button or a row, as a browser turns it into a press. */
	const enterOn = async (el: HTMLElement): Promise<void> => {
		el.focus();
		expect(document.activeElement).toBe(el);
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		if (el.dispatchEvent(event)) el.click();
		await settled();
	};
	const byClick = async (el: HTMLElement): Promise<void> => {
		el.click();
		await settled();
	};

	for (const [how, press] of [['keys', enterOn], ['clicks', byClick]] as const) {
		it(`adds, changes and deletes with ${how} alone`, async () => {
			const tab = await openEditorTab();
			await press(tab.button('New spell'));
			tab.type('name', 'Moonrise');
			await press(tab.button('Save'));
			expect((await bookIn(tab, MINE)).entries.at(-1)).toEqual({ id: 'moonrise', kind: 'spell', name: 'Moonrise' });
			await press(row(tab, 'Moonrise')!);
			tab.type('field-level', '3');
			await press(tab.button('Save'));
			expect((await bookIn(tab, MINE)).entries.at(-1)).toMatchObject({ fields: { level: 3 } });
			await press(tab.button('Delete'));
			expect((await bookIn(tab, MINE)).entries).toHaveLength(2);
		});
	}

	it('walks the rows with the arrows, from the search and back', async () => {
		const tab = await openEditorTab();
		const search = tab.el.querySelector<HTMLInputElement>('[type="search"]')!;
		const key = (name: string): boolean =>
			document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
		search.focus();
		key('ArrowDown');
		expect(document.activeElement).toBe(row(tab, 'Cinder lash'));
		key('ArrowDown');
		expect(document.activeElement).toBe(row(tab, 'Lantern ward'));
		key('ArrowUp');
		key('ArrowUp');
		expect(document.activeElement).toBe(search);
	});

	it('listens for no drag, and for no hover but over a value in the table, which its entry has whole', async () => {
		const heard = new Set<string>();
		// The document's own, which here is not Node's of the same name.
		const proto = Object.getPrototypeOf(Node.prototype) as { addEventListener: (this: EventTarget, ...args: unknown[]) => void };
		const real = proto.addEventListener;
		proto.addEventListener = function (this: EventTarget, type: string, ...rest: unknown[]) {
			if (!(type === 'pointerenter' && this instanceof HTMLTableCellElement && this.tagName === 'TD')) heard.add(type);
			real.call(this, type, ...rest);
		} as typeof real;
		try {
			const tab = await openEditorTab();
			await tab.open({ entry: 'my-table/salt-oath' });
			await tab.open({ entry: 'core-rules/tide-step' });
			await tab.choose('Game settings');
		} finally {
			proto.addEventListener = real;
		}
		expect(heard).toContain('click');
		expect([...heard].filter((type) => /mouse(?!down|up)|pointer(?!down|up)|drag|drop|touchmove/.test(type))).toEqual([]);
	});
});

describe('a new entry', () => {
	it('goes into the book saved to last, and says the file before it is saved', async () => {
		const other = { book: { id: 'other', name: 'Other table' }, entries: [{ id: 'x', kind: 'spell', name: 'X' }] };
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, 'homebrew/a.json': other },
			own: ['emberfall/my-table', 'emberfall/other'],
		});
		await tab.open({ entry: 'other/x' });
		tab.type('field-level', '1');
		await tab.press('Save');
		await tab.open({ write: { kind: 'spell', name: '' } });
		expect(savesTo(tab)).toBe('Saves to Other table (homebrew/a.json)');
		enter(bookMenu(tab), 'my-table');
		expect(savesTo(tab)).toBe('Saves to My table (homebrew/my-table.json)');

		// And after the tab closed, and after Obsidian did.
		await tab.view.onClose();
		const restarted = fakePlugin(tab.app);
		for (const plugin of [tab.plugin, restarted]) {
			const again = await openEditorTab({ app: tab.app, files: null, own: ['emberfall/my-table', 'emberfall/other'], plugin });
			await again.open({ write: { kind: 'spell', name: '' } });
			expect(savesTo(again)).toBe('Saves to Other table (homebrew/a.json)');
		}
	});

	it('makes a book with the first thing saved in it, and nothing before', async () => {
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': CORE_RULES }, own: [] });
		const writes = countWrites(tab.app);
		await tab.press('New spell');
		expect(savesTo(tab)).toBe('Saves to a new book, Homebrew (homebrew/homebrew.sheetbook)');
		tab.type('name', 'Moonrise');
		expect(writes).toEqual([]);
		await tab.press('Save');
		expect(await bookIn(tab, 'homebrew/homebrew.sheetbook')).toEqual({
			book: { id: 'homebrew', name: 'Homebrew' },
			entries: [{ id: 'moonrise', kind: 'spell', name: 'Moonrise' }],
		});
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/homebrew']);
	});

	it('says a book\'s name is taken', async () => {
		const taken = { book: { id: 'homebrew', name: 'Homebrew' }, entries: [] };
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'theirs.json': taken }, own: [] });
		await tab.press('New spell');
		expect(savesTo(tab)).toBe('Saves to a new book, Homebrew (homebrew/homebrew-2.sheetbook)');
		bookMenu(tab);
		expect(tab.field('book-name').textContent).toContain(
			'Emberfall already has a book called Homebrew. This one is saved as homebrew-2.',
		);
		const theirs = await tab.text('theirs.json');
		tab.type('name', 'Moonrise');
		await tab.press('Save');
		expect(await bookIn(tab, 'homebrew/homebrew-2.sheetbook')).toEqual({
			book: { id: 'homebrew-2', name: 'Homebrew' },
			entries: [{ id: 'moonrise', kind: 'spell', name: 'Moonrise' }],
		});
		expect(await tab.text('theirs.json')).toBe(theirs);
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/homebrew-2']);
	});

	it('says a name the book has already, and saves it all the same', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Tide step, the long way');
		expect(tab.field('name').textContent).toContain('My table already has a spell called Tide step, the long way.');
		await tab.press('Save');
		expect((await bookIn(tab, MINE)).entries.at(-1)?.id).toBe('tide-step-the-long-way');
	});
});

/** What the file explorer can do to a game's files now (`docs/features/compendium-file-type.md`, **Q3**). */
describe('a file renamed, moved or deleted while text waits', () => {
	const NEW = (path: string): string => path.replace(/json$/, 'sheetbook');
	const move = async (tab: EditorTab, from: string, to: string): Promise<void> => {
		await tab.app.vault.rename(tab.file(from), to.startsWith('/') ? to.slice(1) : `${EMBERFALL_PATH}/${to}`);
		await settled();
	};
	const kindsIn = async (tab: EditorTab, path: string): Promise<Loose[]> => (JSON.parse(await tab.text(path)) as { kinds: Loose[] }).kinds;

	/** Text in an entry, in a kind and in the game's name, with the entry's form open. */
	async function typed(): Promise<EditorTab> {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Game settings');
		tab.type('name', 'Embers');
		await tab.open({ kind: 'spell' });
		tab.type('name', 'Charm');
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		expect(unsavedRows(tab)).toHaveLength(3);
		return tab;
	}
	/** Save the kind and the game's name, and read both back from the game's own file. */
	async function savesRest(tab: EditorTab, system: string): Promise<void> {
		await tab.open({ kind: 'spell' });
		expect(tab.control('name').value).toBe('Charm');
		await tab.press('Save');
		expect((await kindsIn(tab, system))[0]?.name).toBe('Charm');
		await tab.choose('Game settings');
		expect(tab.control('name').value).toBe('Embers');
		await tab.press('Save');
		expect(JSON.parse(await tab.text(system))).toMatchObject({ system: { id: 'emberfall', name: 'Embers' } });
		expect(unsavedRows(tab)).toEqual([]);
	}

	it.each([
		['renamed', 'homebrew/mine.json'],
		['moved within its game', 'my-table.json'],
		['given the new ending', NEW(MINE)],
	])('saves all of it where the book\'s file was %s, and leaves the page as it was', async (_, to) => {
		const tab = await typed();
		const box = tab.control('field-range');
		await move(tab, MINE, to);
		expect(tab.control('field-range')).toBe(box);
		await tab.press('Save');
		expect((await bookIn(tab, to)).entries.find(({ id }) => id === 'long-tide-step')).toMatchObject({ fields: { range: '45 paces' } });
		await savesRest(tab, 'system.json');
	});

	it.each<[string, (tab: EditorTab) => Promise<unknown>]>([
		['deleted', (tab) => tab.app.vault.delete(tab.file(MINE))],
		['moved out of the game', (tab) => move(tab, MINE, '/my-table.json')],
	])('asks about the entry, saves it again under its old name and keeps the rest where the book\'s file was %s', async (_, go) => {
		const tab = await typed();
		await go(tab);
		await settled();
		expect(tab.control('field-range').value).toBe('45 paces');
		expect(tab.page().textContent).toContain('is no longer in homebrew/my-table.json.');
		await tab.press('Save');
		await tab.press('Save it again');
		expect((await bookIn(tab, NEW(MINE))).entries).toMatchObject([{ id: 'long-tide-step', fields: { range: '45 paces' } }]);
		await savesRest(tab, 'system.json');
	});

	it('says a page to read is of an entry that is gone where the book\'s file went', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		await tab.app.vault.delete(tab.file(MINE));
		await settled();
		expect(tab.page().textContent).toContain('Tide step, the long way is no longer in homebrew/my-table.json.');
	});

	it.each<[string, (tab: EditorTab) => Promise<unknown>]>([
		['renamed', (tab) => move(tab, 'system.json', 'game.json')],
		['moved', (tab) => move(tab, 'system.json', 'homebrew/system.json')],
		['deleted', (tab) => tab.app.vault.delete(tab.file('system.json'))],
	])('keeps all of it under Unsaved where the game\'s own file was %s, and has it back with the name', async (_, go) => {
		const tab = await typed();
		await go(tab);
		await settled();
		expect(tab.el.textContent).toContain('No compendium called "emberfall"');
		expect(tab.el.textContent).toContain('It has no system.sheetbook or system.json, so it is not a compendium. If you renamed that file, change its name back.');
		expect(unsavedRows(tab)).toHaveLength(3);
		for (const path of ['game.json', 'homebrew/system.json']) {
			const there = tab.app.vault.getFileByPath(`${EMBERFALL_PATH}/${path}`);
			if (there !== null) await tab.app.vault.delete(there);
		}
		// Back under either ending.
		await tab.app.vault.create(`${EMBERFALL_PATH}/system.sheetbook`, JSON.stringify(EMBERFALL_SYSTEM));
		await settled();
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(tab.control('field-range').value).toBe('45 paces');
		await tab.press('Save');
		expect((await bookIn(tab, MINE)).entries.find(({ id }) => id === 'long-tide-step')).toMatchObject({ fields: { range: '45 paces' } });
		await savesRest(tab, 'system.sheetbook');
	});

	describe('in a book\'s part of a kind', () => {
		const PART = { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'prose' }] };
		const LUCK = [{ ...PART, fields: [{ ...PART.fields[0], name: 'Bad luck' }] }];
		async function typedPart(): Promise<EditorTab> {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds: [PART] } } });
			await tab.open({ kind: 'spell' });
			tab.type('kind-mishap-name', 'Bad luck');
			expect(unsavedRows(tab)).toHaveLength(1);
			return tab;
		}
		const saved = async (tab: EditorTab, path: string): Promise<void> => {
			expect(await kindsIn(tab, path)).toEqual(LUCK);
			expect(unsavedRows(tab)).toEqual([]);
		};

		it.each([
			['renamed', 'homebrew/mine.json'],
			['moved within its game', 'my-table.json'],
			['given the new ending', NEW(MINE)],
		])('saves it where the file was %s, which the form then names', async (_, to) => {
			const tab = await typedPart();
			const system = await tab.text('system.json');
			await move(tab, MINE, to);
			expect(tab.control('kind-mishap-name').value).toBe('Bad luck');
			await tab.press('Save');
			expect(tab.page().textContent).toContain(`Saved in ${to}`);
			await saved(tab, to);
			expect(await tab.text('system.json')).toBe(system);
		});

		it.each<[string, (tab: EditorTab) => Promise<unknown>]>([
			['deleted', (tab) => tab.app.vault.delete(tab.file(MINE))],
			['moved out of the game', (tab) => move(tab, MINE, '/my-table.json')],
		])('asks, and saves it again under its old name, where the file was %s', async (_, go) => {
			const tab = await typedPart();
			await go(tab);
			await settled();
			expect(tab.control('kind-mishap-name').value).toBe('Bad luck');
			await tab.press('Save');
			expect(tab.page().textContent).toContain('is no longer in homebrew/my-table.json.');
			await tab.press('Save it again');
			await saved(tab, NEW(MINE));
		});

		it('keeps it while the game\'s own file is gone, and saves it once that is back', async () => {
			const tab = await typedPart();
			await move(tab, 'system.json', 'game.json');
			expect(unsavedRows(tab)).toHaveLength(1);
			await move(tab, 'game.json', 'system.json');
			await tab.open({ kind: 'spell' });
			expect(tab.control('kind-mishap-name').value).toBe('Bad luck');
			await tab.press('Save');
			await saved(tab, MINE);
		});

		it('saves it once every file was converted, after a restart too', async () => {
			const before = await typedPart();
			await convertJsonCompendiums(before.plugin);
			await settled();
			before.plugin.compendiumDrafts.flush();
			const tab = await restarted(before);
			await tab.open({ kind: 'spell' });
			expect(tab.control('kind-mishap-name').value).toBe('Bad luck');
			await tab.press('Save');
			await saved(tab, NEW(MINE));
		});
	});

	it('saves all of it once every file was converted, after a restart too', async () => {
		const before = await typed();
		await convertJsonCompendiums(before.plugin);
		await settled();
		expect(before.control('field-range').value).toBe('45 paces');
		before.plugin.compendiumDrafts.flush();
		const tab = await restarted(before);
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(tab.control('field-range').value).toBe('45 paces');
		await tab.press('Save');
		expect((await bookIn(tab, NEW(MINE))).entries.find(({ id }) => id === 'long-tide-step')).toMatchObject({ fields: { range: '45 paces' } });
		await savesRest(tab, 'system.sheetbook');
	});
});
