// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_LAYOUT, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { answer, countWrites, EditorTab, enter, heldReads, openEditorTab, undo } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { lastNotice } from '../test/notice';
import { Notice } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';
import { WIDE_FILES } from '../test/wide-compendium';

const box = (tab: EditorTab, name: string): HTMLInputElement =>
	tab.page().querySelector<HTMLInputElement>(`[aria-label="Allow editing, ${name}"]`)!;
/** The games there are to choose, new ones that are not saved among them. */
const games = (tab: EditorTab): string[] => Array.from(tab.el.querySelectorAll('[data-key="games"] option'), (one) => one.textContent ?? '');

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

it('lists each book with its files', async () => {
	const more = { ...CORE_RULES, entries: [{ id: 'more', kind: 'spell', name: 'More' }] };
	const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules-more.json': more } });
	await tab.choose('Game settings');
	const books = Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-books > li')).map((one) =>
		Array.from(one.querySelectorAll('.sheetsmith-compendium-editor-row-text > *')).map((part) => part.textContent),
	);
	expect(books).toContainEqual(['Core rules', 'Read-only · 4 spells, 3 replaced · 2 knacks', 'core-rules.json', 'core-rules-more.json']);
	expect(books).toContainEqual(['My table', '1 spell · 1 knack', 'homebrew/my-table.json']);
	expect(box(tab, 'My table').checked).toBe(true);
	expect(box(tab, 'Core rules').checked).toBe(false);
});

it('says of each book what it holds, and whether any of it is still used', async () => {
	const holds = async (files: typeof EMBERFALL_FILES, book: string): Promise<string | null | undefined> => {
		const tab = await openEditorTab({ files });
		await tab.choose('Game settings');
		return Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-books > li')).find((one) => one.textContent?.startsWith(book) === true)?.textContent;
	};
	expect(await holds(EMBERFALL_FILES, 'Core rulesRead')).toContain('Read-only · 3 spells, all replaced · 2 knacks');
	expect(await holds(WIDE_FILES, 'Blank pages')).toContain('No entries yet');
});

it('allows a book once the question is answered, takes it back at once, and writes no file', async () => {
	const tab = await openEditorTab();
	const writes = countWrites(tab.app);
	await tab.choose('Game settings');
	box(tab, 'Core rules').click();
	await settled();
	expect(document.querySelector('.modal')?.textContent).toContain(
		'Allow editing Core rules? Saving an entry then changes its file. If someone else sends you a newer copy of that file, replacing it loses what you changed.',
	);
	await answer('Cancel');
	expect(box(tab, 'Core rules').checked).toBe(false);
	box(tab, 'Core rules').click();
	await settled();
	await answer('Allow editing');
	expect(box(tab, 'Core rules').checked).toBe(true);
	expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table', 'emberfall/core-rules']);
	box(tab, 'Core rules').click();
	await settled();
	expect(box(tab, 'Core rules').checked).toBe(false);
	expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
	expect(writes).toEqual([]);
});

it('keeps what was deleted lately over a restart', async () => {
	const tab = await openEditorTab();
	const before = await tab.text('homebrew/my-table.json');
	await tab.open({ entry: 'my-table/salt-oath' });
	await tab.press('Delete');
	tab.plugin.compendiumDrafts.flush();

	const plugin = fakePlugin(tab.app);
	plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(tab.app));
	const again = await openEditorTab({ app: tab.app, files: null, plugin });
	await again.choose('Game settings');
	expect(again.page().textContent).toContain('My table, homebrew/my-table.json');
	await again.press('Put back Salt oath');
	expect(await again.text('homebrew/my-table.json')).toBe(before);
});

const FOLDER = 'Sheetsmith compendiums';
const text = (tab: EditorTab): string => tab.page().textContent ?? '';
/** Every file under the compendium folder. */
const inside = (tab: EditorTab): string[] =>
	tab.app.vault.getFiles().map(({ path }) => path).filter((path) => path.startsWith(FOLDER)).sort();

describe('the game itself', () => {
	it('may be edited once the question is answered, taken back at once, and no file is written', async () => {
		const tab = await openEditorTab();
		const writes = countWrites(tab.app);
		await tab.choose('Game settings');
		expect(tab.page().querySelector('[data-field="name"]')).toBeNull();
		expect(tab.has('Save', tab.page())).toBe(false);
		await tab.press('Allow editing');
		expect(document.querySelector('.modal')?.textContent).toContain('Allow editing Emberfall? Saving its name, a kind or a field then changes its system.json.');
		await answer('Cancel');
		expect(tab.plugin.settings.ownGames).toEqual([]);
		await tab.press('Allow editing');
		await answer('Allow editing');
		expect(box(tab, 'Emberfall').checked).toBe(true);
		expect(tab.plugin.settings.ownGames).toEqual(['emberfall']);
		expect(tab.control('name').value).toBe('Emberfall');
		box(tab, 'Emberfall').click();
		await settled();
		expect(text(tab)).toContain('Read-onlyThe name, kinds and fields of Emberfall cannot be changed here. What you add is saved in a book of yours.');
		expect(tab.plugin.settings.ownGames).toEqual([]);
		expect(tab.page().querySelector('[data-field="name"]')).toBeNull();
		expect(writes).toEqual([]);
	});

	it('has its name changed, and no other byte', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		const others = [['Emberfall.sheetsmith', JSON.stringify(EMBERFALL_LAYOUT)], ['Mira.md', '---\nsheet-layout: Emberfall\n---\n']] as const;
		for (const [path, held] of others) await tab.app.vault.create(path, held);
		await tab.choose('Game settings');
		const before = await tab.text('system.json');
		const writes = countWrites(tab.app);
		tab.type('name', 'Cinderfall');
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.el.textContent).toContain('CinderfallName of the game');
		await tab.press('CinderfallName of the game');
		expect(tab.control('name').value).toBe('Cinderfall');
		await tab.press('Save');
		expect(await tab.text('system.json')).toBe(before.replace('"Emberfall"', '"Cinderfall"'));
		expect(games(tab)).toEqual(['Cinderfall']);
		// Layouts and notes name the game by its id (Q2).
		expect(new Set(writes.map((one) => one.split('/').at(-1)))).toEqual(new Set(['system.json']));
		for (const [path, held] of others) expect(tab.app.vault.rawContent(path)).toBe(held);
		expect((await tab.plugin.compendiums.openAt('emberfall'))?.system.problems).toEqual([]);
	});

	it('says an emptied name is not saved, and refuses it, where its file has none', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'system.json': { ...EMBERFALL_SYSTEM, system: { id: 'emberfall' } } }, games: ['emberfall'] });
		await tab.choose('Game settings');
		expect(tab.control('name').value).toBe('emberfall');
		tab.type('name', '');
		expect(text(tab)).toContain('Not saved, kept on this device');
		await tab.press('Save');
		expect(tab.field('name').textContent).toContain('Give the game a name.');
	});

	it('is told of a line break in its name when the page is drawn again too', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Game settings');
		tab.type('name', 'Cinder\nfall');
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Cinder fallName of the game');
		expect(tab.field('name').textContent).toContain('A name is one line. It is read as "Cinder fall".');
		await tab.press('Put it on one line');
		expect(tab.control('name').value).toBe('Cinder fall');
		expect(tab.field('name').textContent).not.toContain('A name is one line.');
	});

	it('keeps the name typed while the file is read for the Undo of a Discard', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Game settings');
		tab.type('name', 'Cinderfall');
		await tab.press('Discard');
		const go = heldReads(tab);
		await undo();
		tab.type('name', 'Ashfall');
		await go();
		expect(tab.control('name').value).toBe('Ashfall');
		expect(tab.plugin.compendiumDrafts.every('emberfall').map(({ typed }) => typed)).toEqual([{ name: 'Ashfall' }]);
		expect(lastNotice()).toContain('Not undone. You have typed in Emberfall since. Save or discard that first.');
	});

	it('asks where its name changed, and not where a kind did', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Game settings');
		tab.type('name', 'Cinderfall');
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [] }));
		await settled();
		expect(text(tab)).not.toContain('since you opened it');
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, system: { id: 'emberfall', name: 'Ashfall' } }));
		await settled();
		expect(text(tab)).toContain('changed in system.json since you opened it.');
		expect(text(tab)).toContain('The file now says Ashfall');
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, system: { id: 'emberfall', name: 'What now?' } }));
		await settled();
		expect(tab.field('name').textContent).toMatch(/The file now says What now\?$/);
		await tab.press('Save my changes');
		expect(JSON.parse(await tab.text('system.json'))).toEqual({ ...EMBERFALL_SYSTEM, system: { id: 'emberfall', name: 'Cinderfall' } });
	});

	it('keeps the name typed where editing is no longer allowed, and refuses it with the way on', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Game settings');
		const before = await tab.text('system.json');
		tab.type('name', 'Cinderfall');
		box(tab, 'Emberfall').click();
		await settled();
		expect(tab.control('name').value).toBe('Cinderfall');
		expect(text(tab)).toContain('Not saved. Emberfall is read-only, so it is not changed.');
		await tab.press('Save');
		expect(await tab.text('system.json')).toBe(before);
		await tab.press('Allow editing');
		await answer('Allow editing');
		await tab.press('Save');
		expect(await tab.text('system.json')).toBe(before.replace('"Emberfall"', '"Cinderfall"'));
	});
});

describe('a new game', () => {
	const title = (tab: EditorTab): string | null | undefined => tab.page().querySelector('h3')?.textContent;

	it('makes the compendium folder, its own and its system.sheetbook at Save, and nothing before', async () => {
		const tab = await openEditorTab({ files: null });
		const writes = countWrites(tab.app);
		await tab.choose('New game');
		expect(title(tab)).toBe('New game');
		await tab.press('Save');
		expect(text(tab)).toContain('Give the game a name.');
		tab.type('name', 'Cinderfall');
		await settled();
		expect(text(tab)).toContain('Will be saved in Cinderfall/system.sheetbook');
		expect(writes).toEqual([]);
		expect(tab.plugin.settings.ownGames).toEqual([]);
		await tab.press('Save');
		expect(writes).toEqual([`createFolder ${FOLDER}`, `createFolder ${FOLDER}/Cinderfall`, `create ${FOLDER}/Cinderfall/system.sheetbook`]);
		expect(tab.plugin.settings.ownGames).toEqual(['cinderfall']);
		// It is open with nothing in it, on what comes next.
		expect(games(tab)).toEqual(['Cinderfall']);
		expect(tab.el.textContent).toContain('Cinderfall has no kinds yet. Add one, such as a spell or an item, to write entries.');
		expect((document.activeElement as HTMLElement).dataset.key).toBe('add-kind');
		// From nothing to an entry, with no file opened by hand.
		await tab.press('Add kind');
		tab.type('name', 'Spell');
		await tab.press('Save');
		await tab.press('Back to spells');
		await tab.press('Write the first spell');
		tab.type('name', 'Fog walk');
		await tab.press('Save');
		expect(JSON.parse(tab.app.vault.rawContent(`${FOLDER}/Cinderfall/system.sheetbook`) ?? '')).toEqual({
			system: { id: 'cinderfall', name: 'Cinderfall' }, kinds: [{ id: 'spell', name: 'Spell' }],
		});
		expect(JSON.parse(tab.app.vault.rawContent(`${FOLDER}/Cinderfall/homebrew/homebrew.sheetbook`) ?? '')).toEqual({
			book: { id: 'homebrew', name: 'Homebrew' }, entries: [{ id: 'fog-walk', kind: 'spell', name: 'Fog walk' }],
		});
	});

	it('takes a folder that is there with no game in it, and refuses one that has one', async () => {
		const tab = await openEditorTab();
		await tab.app.vault.createFolder(`${FOLDER}/Cinderfall`);
		await tab.app.vault.create(`${FOLDER}/Cinderfall/notes.md`, 'mine');
		await tab.choose('New game');
		tab.type('name', 'cinderfall');
		await settled();
		expect(text(tab)).toContain('The folder "Cinderfall" is already there. Its files become this game\'s.');
		tab.type('name', 'EmberFall');
		await settled();
		expect(text(tab)).toContain('The folder "Emberfall" has a game already. Give this one another name.');
		const before = inside(tab);
		await tab.press('Save');
		expect(document.activeElement).toBe(tab.control('name'));
		expect(inside(tab)).toEqual(before);
		tab.type('name', 'cinderfall');
		await tab.press('Save');
		expect(inside(tab)).toEqual([...before, `${FOLDER}/Cinderfall/system.sheetbook`].sort());
		expect(tab.app.vault.rawContent(`${FOLDER}/Cinderfall/notes.md`)).toBe('mine');
		expect(games(tab)).toContain('cinderfall');
	});

	it('leaves no mark where it could not be made, and keeps the name', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		tab.type('name', 'Cinderfall');
		const real = tab.app.vault.create.bind(tab.app.vault);
		tab.app.vault.create = () => Promise.reject(new Error('EACCES: permission denied'));
		await tab.press('Save');
		expect(text(tab)).toContain('Not saved. Cinderfall/system.sheetbook could not be written: EACCES: permission denied');
		expect(tab.plugin.settings.ownGames).toEqual([]);
		tab.app.vault.create = real;
		await tab.press('Try again');
		expect(tab.plugin.settings.ownGames).toEqual(['cinderfall']);
		expect(games(tab)).toEqual(['Cinderfall', 'Emberfall']);
	});

	it('leaves nothing where no name is typed, and waits among the games where one is', async () => {
		const tab = await openEditorTab();
		await tab.choose('New game');
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.plugin.compendiumDrafts.every('')).toEqual([]);
		await tab.choose('New game');
		tab.type('name', 'Cinderfall');
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(games(tab)).toEqual(['Emberfall', 'Cinderfall (not saved)']);
		expect(tab.el.querySelector('[data-key="unsaved"]')).toBeNull();
		const menu = tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!;
		enter(menu, menu.options[1]!.value);
		await settled();
		expect(tab.control('name').value).toBe('Cinderfall');
		// Nothing is under it until it is saved.
		expect(tab.has('Add kind')).toBe(false);
		await tab.press('Discard');
		expect(tab.plugin.compendiumDrafts.every('')).toEqual([]);
		expect(games(tab)).toEqual(['Emberfall']);
		expect(tab.has('Spells, 4 entries')).toBe(true);
		await undo();
		expect(tab.control('name').value).toBe('Cinderfall');
	});
});
