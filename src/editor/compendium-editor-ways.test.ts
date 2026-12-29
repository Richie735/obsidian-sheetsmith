// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { EditorTab, enter, openEditorTab, undo, unsavedRows } from '../test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { Notice } from '../test/obsidian-stub';
import { WIDE_FILES } from '../test/wide-compendium';
import { showFile } from '../test/workspace';

/*
 * What each way into the compendium editor lands on, and what going back leads to
 * and keeps (`docs/features/compendium-editor-layout.md`, **Ways in**, **Going
 * back, and where focus goes**). The way in from a picker is
 * `view/compendium-editor-view.test.ts`'s.
 */

const entries = (tab: EditorTab): HTMLElement => tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
const names = (tab: EditorTab): (string | null)[] => Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-entry')).map((one) => one.textContent);
const search = (tab: EditorTab): HTMLInputElement => tab.el.querySelector<HTMLInputElement>('[type="search"]')!;
const key = (tab: EditorTab, which: string): HTMLElement => {
	const found = entries(tab).querySelector<HTMLElement>(`[data-key="${which}"]`);
	if (found === null) throw new Error(`nothing is "${which}"`);
	return found;
};
/** What is shown on a narrow tab: the kinds, the entries or a page. */
const shows = (tab: EditorTab): string => {
	const { classList } = tab.el.querySelector('.sheetsmith-compendium-editor')!;
	if (classList.contains('sheetsmith-compendium-editor-on-page')) return 'page';
	return classList.contains('sheetsmith-compendium-editor-on-entries') ? 'entries' : 'kinds';
};
const select = async (tab: EditorTab, path: string): Promise<void> => {
	await showFile(tab.view, `${EMBERFALL_PATH}/${path}`);
	await settled();
};
const focused = (): string | null | undefined => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the ways in', () => {
	it('is the first kind of the game by Edit compendium of a layout, and its kinds on a narrow tab', async () => {
		const tab = await openEditorTab({ wide: false });
		expect([shows(tab), names(tab)[0]]).toEqual(['kinds', 'Cinder lash']);
		await tab.open({});
		expect(focused()).toBe('Spells, 4 entries');
		tab.width(true);
		await tab.open({});
		expect(focused()).toBe('Cinder lash');
	});

	it('is the same for a game\'s own file, whatever was shown before', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.open({ entry: 'my-table/salt-oath' });
		await select(tab, 'system.json');
		expect([shows(tab), tab.view.getState()]).toEqual(['kinds', { game: 'emberfall', shown: { page: 'none' } }]);
		await tab.open({ kind: 'knack' });
		await tab.open({});
		expect([shows(tab), names(tab)[0]]).toEqual(['kinds', 'Cinder lash']);
	});

	it('is a book\'s first kind for its file, with the menu that says so in sight', async () => {
		const tab = await openEditorTab({ wide: false });
		await select(tab, 'core-rules.json');
		expect(shows(tab)).toBe('entries');
		expect(entries(tab).textContent).toContain('All 3 spells in Core rules are replaced by other entries.');
		expect(entries(tab).textContent).not.toContain('No spells match.');
		expect(key(tab, 'menu book').closest('[hidden]')).toBeNull();
		expect((key(tab, 'menu book') as HTMLSelectElement).value).toBe('core-rules');
		// The explorer keeps the focus.
		expect(tab.el.contains(document.activeElement)).toBe(false);
	});

	it.each([
		['the game\'s own file', (tab: EditorTab) => select(tab, 'system.sheetbook'), ''],
		['Edit compendium', (tab: EditorTab) => tab.open({}), ''],
		['a book\'s file', (tab: EditorTab) => select(tab, 'core-rules.sheetbook'), 'core-rules'],
	])('lets go of an old search and old filters by %s, and keeps Show and each kind\'s sort', async (_, enters, book) => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		key(tab, 'sort rank').click();
		key(tab, 'sort rank').click();
		const { settings } = (tab.view as unknown as { editor: { settings: { replaced: boolean } } }).editor;
		settings.replaced = true;
		enter(search(tab), 'zzz');
		enter(key(tab, 'menu slot') as HTMLSelectElement, 'Belt');
		enter(key(tab, 'menu book') as HTMLSelectElement, 'bestiary');
		entries(tab).scrollTop = 90;
		await enters(tab);
		await settled();
		expect([search(tab).value, (key(tab, 'menu slot') as HTMLSelectElement).value, (key(tab, 'menu book') as HTMLSelectElement).value]).toEqual(['', '', book]);
		expect(names(tab)).toEqual(['Quiet bell', 'Salt compass', 'Brass tide clock', 'Moth lantern']);
		expect([entries(tab).scrollTop, settings.replaced]).toEqual([0, true]);
	});

	it('is that a book has none, for the file of an empty one', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await select(tab, 'homebrew/blank-pages.sheetbook');
		expect(entries(tab).textContent).toContain('Blank pages has no relics yet.');
		expect(tab.has('Clear filters')).toBe(true);
	});

	it('is the reason beside the game\'s kinds for a file that is not used', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' } });
		await select(tab, 'broken.json');
		expect(shows(tab)).toBe('page');
		expect(tab.page().textContent).toContain('It is not valid JSON');
		expect(tab.has('Spells, 4 entries')).toBe(true);
	});

	it('is an entry, a new one by its name, a kind, or a new game, where that is asked for', async () => {
		const tab = await openEditorTab();
		enter(search(tab), 'cinder');
		await tab.open({ entry: 'core-revised/tide-step' });
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		await tab.press('Back to spells');
		// Nothing that was set for something else keeps its row out.
		expect(document.activeElement).toBe(tab.row('core-revised/tide-step'));
		await tab.open({ write: { kind: 'knack', name: 'Moonrise' } });
		expect(tab.control('name').value).toBe('Moonrise');
		await tab.open({ kind: 'knack' });
		expect(tab.page().querySelector('h3')?.textContent).toBe('Knack');
		await tab.view.show({ game: null }, null);
		await settled();
		expect(tab.page().querySelector('h3')?.textContent).toBe('New game');
	});

	it('is a replaced entry\'s own row on the way back from it too', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'core-rules/tide-step' });
		await tab.press('Back to spells');
		expect(document.activeElement).toBe(tab.row('core-rules/tide-step'));
	});

	it('is what the tab showed, after a restart', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.press('Knacks, 3 entries');
		const state = JSON.parse(JSON.stringify(tab.view.getState())) as Record<string, unknown>;
		expect(state).toMatchObject({ kind: 'knack', entries: true });
		const again = await openEditorTab({ app: tab.app, files: null, wide: false });
		await again.view.setState(state, { history: false });
		await settled();
		expect([shows(again), names(again)[0]]).toEqual(['entries', 'Rooftop runner']);
	});
});

describe('the game a tab starts on', () => {
	const LAST = 'sheetsmith-compendium-last-game';
	const game = (tab: EditorTab): unknown => tab.view.getState().game;
	const last = (tab: EditorTab): unknown => tab.app.loadLocalStorage(LAST);
	const system = (id: string, name: string) => JSON.stringify({ system: { id, name }, kinds: [{ id: 'spell', name: 'Spell', fields: [] }] });

	/** Emberfall, with a game before it and one after it by their names. */
	async function three(): Promise<EditorTab> {
		const tab = await openEditorTab();
		for (const name of ['Ashmark', 'Saltmarsh']) {
			await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/${name}`);
			await tab.app.vault.create(`${COMPENDIUM_FOLDER}/${name}/system.json`, system(name.toLowerCase(), name));
		}
		await settled();
		return tab;
	}
	const again = (tab: EditorTab): Promise<EditorTab> => openEditorTab({ app: tab.app, files: null });

	it('is the one used last, after a restart too, and the first where that is gone or none was', async () => {
		const tab = await three();
		// Looked at and nothing more.
		expect([last(tab), game(await again(tab))]).toEqual([null, 'ashmark']);
		enter(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!, 'saltmarsh');
		await settled();
		expect([last(tab), game(await again(tab))]).toEqual(['saltmarsh', 'saltmarsh']);
		await tab.app.vault.delete(tab.app.vault.getFileByPath(`${COMPENDIUM_FOLDER}/Saltmarsh/system.json`)!);
		await settled();
		expect(game(await again(tab))).toBe('ashmark');
	});

	it('gives way to a tab\'s own game and to a way in that names one, which is then the one used last', async () => {
		const tab = await three();
		await select(tab, 'core-rules.json');
		expect(last(tab)).toBe('emberfall');
		const restored = await again(tab);
		await restored.view.setState({ game: 'saltmarsh', shown: { page: 'none' } }, { history: false });
		await settled();
		// A tab that only comes back is not one that was used.
		expect([game(restored), last(tab)]).toEqual(['saltmarsh', 'emberfall']);
		await restored.press('Spells, 0 entries');
		expect(last(tab)).toBe('saltmarsh');
		await restored.open({ entry: 'my-table/salt-oath' });
		expect([game(restored), last(tab)]).toEqual(['emberfall', 'emberfall']);
	});

	it('is never one that is not saved', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		tab.type('name', 'Lantern court');
		await settled();
		expect(last(tab)).toBe('emberfall');
		await tab.press('Save');
		expect(last(tab)).toBe('lantern-court');
	});
});

describe('going back from an entry', () => {
	it('is to the same row, scroll, sort, search, filters and number of rows', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await tab.press('Creatures, 400 entries');
		enter(search(tab), 'e');
		await tab.press('Filter');
		enter(key(tab, 'menu habitat') as HTMLSelectElement, '');
		key(tab, 'sort level').click();
		key(tab, 'sort level').click();
		key(tab, 'more').click();
		await settled();
		const was = names(tab);
		expect(was).toHaveLength(200);
		const row = entries(tab).querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-entry')[150];
		const tie = row?.dataset.key ?? '';
		entries(tab).scrollTop = 4321;
		row?.click();
		await settled();
		// An element that is not displayed loses where it stood.
		entries(tab).scrollTop = 0;
		await tab.press('Back to creatures');
		expect(names(tab)).toEqual(was);
		expect(entries(tab).scrollTop).toBe(4321);
		expect(search(tab).value).toBe('e');
		expect(entries(tab).querySelector('[aria-sort]')?.getAttribute('aria-sort')).toBe('descending');
		expect(key(tab, 'filter').getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(key(tab, CSS.escape(tie)));
	});

	it('is to the row that took its place where it is gone, and Undo opens it again', async () => {
		const tab = await openEditorTab();
		await tab.press('Knacks, 3 entries');
		tab.row('my-table/salt-oath').click();
		await settled();
		await tab.press('Delete');
		expect(document.activeElement).toBe(tab.row('core-rules/ward-training'));
		await undo();
		expect(tab.page().querySelector('h3')?.textContent).toBe('Salt oath');
	});

	it('is to the row that took its place where a new name took it out of what was searched for', async () => {
		const tab = await openEditorTab();
		await tab.press('Knacks, 3 entries');
		enter(search(tab), 'o');
		const was = names(tab);
		const at = was.indexOf('Salt oath');
		expect(at).toBeGreaterThan(-1);
		tab.row('my-table/salt-oath').click();
		await settled();
		tab.type('name', 'Zzz');
		await tab.press('Save');
		await tab.press('Back to knacks');
		const left = was.filter((one) => one !== 'Salt oath');
		expect(names(tab)).toEqual(left);
		expect(focused()).toBe(left[at] ?? left.at(-1));
	});

	it('is to the row that took its place where it left its file while it was open', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await tab.press('Relics, 4 entries');
		const was = names(tab);
		entries(tab).querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-entry')[1]?.click();
		await settled();
		for (const { path } of tab.plugin.compendiums.filesIn(`${EMBERFALL_PATH}`)) {
			const file = tab.app.vault.getFileByPath(path)!;
			const held = JSON.parse(await tab.app.vault.read(file)) as { entries?: { name: string }[] };
			if (held.entries?.some(({ name }) => name === was[1]) !== true) continue;
			await tab.app.vault.modify(file, JSON.stringify({ ...held, entries: held.entries.filter(({ name }) => name !== was[1]) }));
		}
		await settled();
		expect(tab.page().textContent).toContain('any more.');
		await tab.press('Back to relics');
		expect(focused()).toBe(was[2]);
	});

	it('is to New spell from a new one that is discarded', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Moonrise');
		await tab.press('Discard');
		expect(focused()).toBe('New spell');
		await undo();
		expect(tab.control('name').value).toBe('Moonrise');
	});

	it('is to New vow too, where the first was begun on the kind\'s page', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await tab.press('Vows, 0 entries');
		await tab.press('Edit fields');
		await tab.press('Write the first vow', tab.page());
		tab.type('name', 'Low water');
		await tab.press('Discard');
		expect(focused()).toBe('New vow');
	});

	it('is to the table with what was typed kept, and said on its row', async () => {
		const tab = await openEditorTab();
		tab.row('my-table/long-tide-step').click();
		await settled();
		tab.type('field-range', '45 paces');
		await tab.press('Back to spells');
		expect(focused()).toBe('Tide step, the long way, Not saved');
	});
});

it('keeps the form of a new entry opened again under Unsaved as its name is emptied', async () => {
	const tab = await openEditorTab();
	await tab.press('New spell');
	tab.type('name', 'Fog');
	await tab.press('Knacks, 3 entries');
	unsavedRows(tab)[0]?.click();
	await settled();
	tab.type('name', '');
	await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, note: 'read again' }));
	await settled();
	expect(tab.control('name').value).toBe('');
	expect(tab.page().textContent).not.toContain('This was saved or discarded.');
	tab.type('name', 'Fog again');
	expect(unsavedRows(tab)).toHaveLength(1);
});

describe('going back from the rest', () => {
	it('is to the button or the row that led there', async () => {
		const tab = await openEditorTab();
		await tab.press('Edit fields');
		await tab.press('Back to spells');
		expect(focused()).toBe('Edit fields');
		await tab.press('Add kind');
		await tab.press('Back to spells');
		expect(focused()).toBe('Add kind');
		await tab.press('Books, 3');
		await tab.press('Back to spells');
		expect(focused()).toBe('Books, 3');
		await tab.choose('Game settings');
		await tab.press('Back to spells');
		expect(tab.el.contains(document.activeElement)).toBe(true);
	});

	it('is to the kinds after a kind is deleted', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'system.json': { ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, { id: 'vow', name: 'Vow', fields: [] }] } }, games: ['emberfall'], wide: false });
		await tab.open({ kind: 'vow' });
		await tab.press('Delete');
		expect(shows(tab)).toBe('kinds');
		expect(focused()).toBe('Spells, 4 entries');
	});
});

describe('on a narrow tab', () => {
	it('shows the kinds, then the entries of one, then an entry, and back by the same', async () => {
		const tab = await openEditorTab({ wide: false });
		expect(shows(tab)).toBe('kinds');
		await tab.press('Knacks, 3 entries');
		expect([shows(tab), focused()]).toEqual(['entries', 'Knacks']);
		tab.row('my-table/salt-oath').click();
		await settled();
		expect([shows(tab), focused()]).toEqual(['page', 'Salt oath']);
		await tab.press('Back to knacks');
		expect(shows(tab)).toBe('entries');
		expect(document.activeElement).toBe(tab.row('my-table/salt-oath'));
		await tab.press('Back to kinds');
		expect([shows(tab), focused()]).toEqual(['kinds', 'Knacks, 3 entries']);
	});

	it('keeps where the entries stood over a look at the kinds, and over a file that is not used', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' }, wide: false });
		await tab.press('Knacks, 3 entries');
		entries(tab).scrollTop = 120;
		await tab.press('Back to kinds');
		// An element that is not displayed loses where it stood.
		entries(tab).scrollTop = 0;
		await tab.press('Knacks, 3 entries');
		expect(entries(tab).scrollTop).toBe(120);
		entries(tab).scrollTop = 140;
		await select(tab, 'broken.json');
		entries(tab).scrollTop = 0;
		await tab.press('Back to kinds');
		await tab.press('Knacks, 3 entries');
		expect(entries(tab).scrollTop).toBe(140);
	});

	it('keeps focus on the heading over the entries as the files are read again', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.press('Knacks, 3 entries');
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, note: 'read again' }));
		await settled();
		expect(document.activeElement).toBe(entries(tab).querySelector('h3'));
	});

	it('starts the search row with the way back, for a kind with no entries too, and a wide one has none', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES, wide: false });
		await tab.press('Vows, 0 entries');
		const row = entries(tab).querySelector('.sheetsmith-compendium-editor-search');
		expect(row?.firstElementChild).toBe(tab.button('Back to kinds'));
		await tab.press('Back to kinds');
		expect(focused()).toBe('Vows, 0 entries');
		tab.width(true);
		expect(tab.has('Back to kinds')).toBe(false);
	});

	it('leads back to the kinds from what is of no kind', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.press('Books, 3');
		await tab.press('Back to kinds');
		expect([shows(tab), focused()]).toEqual(['kinds', 'Books, 3']);
		await tab.choose('Game settings');
		await tab.press('Back to kinds');
		expect(shows(tab)).toBe('kinds');
	});

	it('is told by the stylesheet\'s own property, so a tab made wider draws nothing again', async () => {
		const tab = await openEditorTab({ wide: false });
		await tab.open({ entry: 'my-table/salt-oath' });
		const box = tab.control('field-rank');
		tab.width(true);
		expect(tab.control('field-rank')).toBe(box);
		await tab.press('Back to knacks');
		expect(document.activeElement).toBe(tab.row('my-table/salt-oath'));
	});

	it('says in the kinds\' place why there are none', async () => {
		const tab = await openEditorTab({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [] } }, wide: false });
		const side = tab.el.querySelector('.sheetsmith-compendium-editor-side');
		expect([shows(tab), side?.textContent]).toEqual(['kinds', expect.stringContaining('Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.')]);
		await tab.press('Add kind');
		expect(tab.page().querySelector('h3')?.textContent).toBe('New kind');
	});
});

it('says why the files cannot be read at all, and shows no way that needs them', async () => {
	const tab = await openEditorTab();
	tab.plugin.compendiums.list = () => Promise.reject(new Error('EACCES'));
	await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify(CORE_RULES));
	await settled();
	expect(entries(tab).textContent).toBe('The compendium could not be read: EACCES');
});
