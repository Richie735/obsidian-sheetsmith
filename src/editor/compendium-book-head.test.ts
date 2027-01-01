// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MY_TABLE, EMBERFALL_FILES } from '../test/compendium-example';
import { answer, countWrites, EditorTab, enter, heard, offers, openEditorTab, pick, savesTo } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { bookOf, gameOf } from '../test/many-books';
import { Menu, Notice } from '../test/obsidian-stub';

/*
 * What is over a book's table: its line, its buttons, `[...]` and the tabs
 * (`docs/features/compendium-editor-layout.md`, **A book's page**).
 */

const entries = (tab: EditorTab): HTMLElement => tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
const line = (tab: EditorTab): string => heard(entries(tab).querySelector('.sheetsmith-compendium-editor-book-line')!);
const buttons = (tab: EditorTab): string[] =>
	Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-over-book button')).map((one) => one.getAttribute('aria-label') ?? heard(one));
const tabs = (tab: EditorTab): HTMLElement[] => Array.from(entries(tab).querySelectorAll<HTMLElement>('[role="tab"]'));
const open = (tab: EditorTab): string | null | undefined => tabs(tab).find((one) => one.getAttribute('aria-selected') === 'true')?.getAttribute('aria-label');
/** Open a book by its row on the left, by the start of what that is called. */
async function toBook(tab: EditorTab, id: string): Promise<void> {
	tab.el.querySelector<HTMLElement>(`.sheetsmith-compendium-editor-side [data-key="book ${id}"]`)?.click();
	await settled();
}

const GAME = gameOf(['Spell', 'Relic', 'Vow'], { Core: { spell: 3, vow: 1 }, Songs: { spell: 2 }, Bare: {} });
/** A key an import leaves, for a file of this name. */
const signed = (file: string) => ({ file, list: [], kind: 'spell', name: ['name'], id: ['id'], fields: [], keys: [['name']] });

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => {
	Menu.open?.hide();
	document.body.replaceChildren();
});

describe('the line under the name', () => {
	it('says read-only and the count, and only the count of a book that may be edited', async () => {
		const tab = await openEditorTab();
		await toBook(tab, 'core-rules');
		expect(line(tab)).toBe('Read-only · 5 entries');
		await toBook(tab, 'my-table');
		expect(line(tab)).toBe('2 entries');
	});

	it('names the file an import made it from, and nothing where the file has no name', async () => {
		const tab = await openEditorTab({ files: { ...GAME, 'songs.sheetbook': { ...bookOf('Songs', { spell: 2 }), import: signed('emberfall-spells.json') } }, own: [] });
		await toBook(tab, 'songs');
		expect(line(tab)).toBe('Read-only · from emberfall-spells.json · 2 entries');
		await tab.app.vault.modify(tab.file('songs.sheetbook'), JSON.stringify({ ...bookOf('Songs', { spell: 2 }), import: signed('') }));
		await settled();
		expect(line(tab)).toBe('Read-only · 2 entries');
		expect(buttons(tab)).toContain('Update from a file');
	});

	it('says where every entry is replaced', async () => {
		const tab = await openEditorTab({ files: { ...GAME, 'later.sheetbook': { ...bookOf('Songs', { spell: 2 }), book: { id: 'later', name: 'Later', updates: 'songs' } } }, own: [] });
		await toBook(tab, 'songs');
		expect(line(tab)).toBe('Read-only · 2 entries, all replaced');
	});
});

describe('the buttons', () => {
	it('are New spell for the open tab in a book that may be edited, and [...] alone in one that may not', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/core'] });
		await toBook(tab, 'core');
		expect(buttons(tab)).toEqual(['New spell', 'More options for Core']);
		// The kind's own row on the left is called the same.
		await tab.press('Vows, 1 entry', entries(tab));
		expect(buttons(tab)).toEqual(['New vow', 'More options for Core']);
		await toBook(tab, 'songs');
		expect(buttons(tab)).toEqual(['More options for Songs']);
	});

	it('are both Update from a file and New spell in an imported book that may be edited', async () => {
		const tab = await openEditorTab({ files: { ...GAME, 'songs.sheetbook': { ...bookOf('Songs', { spell: 2 }), import: signed('songs.json') } }, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		expect(buttons(tab)).toEqual(['Update from a file', 'New spell', 'More options for Songs']);
		await tab.press('Update from a file');
		expect(tab.page().querySelector('h3')?.textContent).toContain('Update Songs');
	});
});

describe('[...]', () => {
	it('offers a new entry of each kind the book has no tab for, then Allow editing with a tick', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs', 'emberfall/core'] });
		await toBook(tab, 'songs');
		expect(await offers(tab, 'book-more')).toEqual(['New relic', 'New vow', 'Allow editing ✓']);
		expect(Menu.open?.dom.querySelector('.menu-separator')?.nextElementSibling?.textContent).toContain('Allow editing');
		await toBook(tab, 'core');
		expect(await offers(tab, 'book-more')).toEqual(['New relic', 'Allow editing ✓']);
	});

	it('offers Allow editing alone in a book that may not be edited, and in one with a tab for every kind', async () => {
		const tab = await openEditorTab();
		for (const [id, said] of [['core-rules', 'Allow editing'], ['my-table', 'Allow editing ✓']] as const) {
			await toBook(tab, id);
			expect(await offers(tab, 'book-more')).toEqual([said]);
			expect(Menu.open?.dom.querySelector('.menu-separator')).toBeNull();
		}
	});

	it('asks before it allows editing and not as it takes that back, writes no file, and keeps the tab, the search and the rows', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		const writes = countWrites(tab.app);
		enter(entries(tab).querySelector<HTMLInputElement>('[type="search"]')!, 'spell 2');
		const rows = (): (string | null)[] => Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-entry')).map((one) => one.textContent);
		const was = [open(tab), rows()];
		const more = (): Element | null => entries(tab).querySelector('[data-key="book-more"]');

		await pick(tab, 'book-more', 'Allow editing');
		expect(document.querySelector('.modal')?.textContent).toContain('Allow editing Core? Saving an entry, a kind, a field or a variable then changes its file.');
		await answer('Cancel');
		expect([tab.plugin.settings.ownBooks, document.activeElement === more()]).toEqual([[], true]);
		await pick(tab, 'book-more', 'Allow editing');
		await answer('Allow editing');
		expect([tab.plugin.settings.ownBooks, line(tab), document.activeElement === more()]).toEqual([['emberfall/core'], '4 entries', true]);
		expect([open(tab), rows()]).toEqual(was);
		expect(tab.has('New spell')).toBe(true);

		await pick(tab, 'book-more', 'Allow editing');
		expect(document.querySelector('.modal')).toBeNull();
		expect([tab.plugin.settings.ownBooks, line(tab), document.activeElement === more()]).toEqual([[], 'Read-only · 4 entries', true]);
		expect([open(tab), rows()]).toEqual(was);
		expect(writes).toEqual([]);
	});
});

describe('the tabs', () => {
	it('are one for each kind the book holds, in the game\'s order, with the roles and names of a strip', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		const [strip] = Array.from(entries(tab).querySelectorAll('[role="tablist"]'));
		expect(strip?.getAttribute('aria-label')).toBe('Kinds in Core');
		expect(tabs(tab).map((one) => [one.getAttribute('aria-label'), one.textContent, one.getAttribute('aria-selected'), one.tabIndex])).toEqual([
			['Spells, 3 entries', 'Spells3', 'true', 0],
			['Vows, 1 entry', 'Vows1', 'false', 0],
		]);
		const panels = entries(tab).querySelectorAll('[role="tabpanel"]');
		expect(panels).toHaveLength(1);
		expect(tabs(tab).map((one) => one.getAttribute('aria-controls'))).toEqual([panels[0]?.id, panels[0]?.id]);
		expect(panels[0]?.getAttribute('aria-labelledby')).toBe(tabs(tab)[0]?.id);
		// It holds the search row and the table.
		expect(panels[0]?.querySelector('[type="search"]')).not.toBeNull();
		expect(panels[0]?.querySelector('table')?.getAttribute('aria-label')).toBe('Spells');
	});

	it('are one for a book of one kind, and none for an empty one', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'songs');
		expect(tabs(tab)).toHaveLength(1);
		await toBook(tab, 'bare');
		expect(entries(tab).querySelector('[role="tablist"], [role="tabpanel"], [type="search"], table')).toBeNull();
	});

	it('open with the arrows, going round, with focus on the one that is open', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		tabs(tab)[0]?.focus();
		const press = async (key: string): Promise<void> => {
			document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
			await settled();
		};
		const seen: (string | null | undefined)[] = [];
		for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
			await press(key);
			expect(document.activeElement?.getAttribute('aria-label')).toBe(open(tab));
			seen.push(open(tab));
		}
		expect(seen).toEqual(['Vows, 1 entry', 'Spells, 3 entries', 'Vows, 1 entry']);
		// The table is the open tab's.
		expect(entries(tab).querySelector('table')?.getAttribute('aria-label')).toBe('Vows');
	});
});

describe('a new entry begun on it', () => {
	it('is saved in this book, where another was saved to last', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'homebrew/other.sheetbook': { book: { id: 'other', name: 'Other' }, entries: [{ id: 'one', kind: 'spell', name: 'One' }] } }, own: ['emberfall/my-table', 'emberfall/other'] });
		tab.plugin.compendiumDrafts.savedTo('emberfall', 'other');
		await tab.press('New spell');
		expect(savesTo(tab)).toContain('Saves to Other');
		await toBook(tab, 'my-table');
		await tab.press('New spell');
		expect(savesTo(tab)).toContain('Saves to My table');
		tab.type('name', 'Fog walk');
		await tab.press('Save');
		expect(await tab.text('homebrew/my-table.json')).toContain('"Fog walk"');
	});

	it('takes the name that was searched for where nothing had it, and none from [...]', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/core'] });
		await toBook(tab, 'core');
		enter(entries(tab).querySelector<HTMLInputElement>('[type="search"]')!, 'Moonrise');
		await tab.press('New spell');
		expect(tab.control('name').value).toBe('Moonrise');
		await tab.press('Back to Core');
		await pick(tab, 'book-more', 'New relic');
		expect(tab.control('name').value).toBe('');
	});

	it('is of a kind the book had no tab for, which is then there and open, on its row, with a search that hid it cleared', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		enter(entries(tab).querySelector<HTMLInputElement>('[type="search"]')!, 'spell 1');
		await pick(tab, 'book-more', 'New vow');
		expect(savesTo(tab)).toContain('Saves to Songs');
		tab.type('name', 'Low water');
		await tab.press('Save');
		expect((JSON.parse(await tab.text('songs.sheetbook')) as { entries: unknown[] }).entries.at(-1)).toEqual({ id: 'low-water', kind: 'vow', name: 'Low water' });
		await tab.press('Back to Songs');
		expect(tabs(tab).map((one) => one.getAttribute('aria-label'))).toEqual(['Spells, 2 entries', 'Vows, 1 entry']);
		expect(open(tab)).toBe('Vows, 1 entry');
		expect(document.activeElement).toBe(tab.row('songs/low-water'));
		expect(entries(tab).querySelector<HTMLInputElement>('[type="search"]')?.value).toBe('');
		expect(await offers(tab, 'book-more')).toEqual(['New relic', 'Allow editing ✓']);
	});

	it('keeps a search that does not hide it', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		enter(entries(tab).querySelector<HTMLInputElement>('[type="search"]')!, 'song');
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'Song of low water');
		await tab.press('Save');
		await tab.press('Back to Songs');
		expect(entries(tab).querySelector<HTMLInputElement>('[type="search"]')?.value).toBe('song');
		expect(document.activeElement).toBe(tab.row('songs/song-of-low-water'));
	});

	it('goes back to what began it where it is left, discarded, or saved in another book', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs', 'emberfall/core'] });
		await toBook(tab, 'songs');
		const more = (): boolean => document.activeElement === entries(tab).querySelector('[data-key="book-more"]');
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'Low water');
		await tab.press('Back to Songs');
		expect([open(tab), more(), tabs(tab)]).toEqual(['Spells, 2 entries', true, [expect.anything()]]);
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'High water');
		await tab.press('Discard');
		expect([open(tab), more()]).toEqual(['Spells, 2 entries', true]);
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'High water');
		await tab.press('Change');
		tab.type('book', 'core');
		await settled();
		await tab.press('Save');
		expect(await tab.text('core.sheetbook')).toContain('High water');
		await tab.press('Back to Songs');
		expect([open(tab), more(), tabs(tab)]).toEqual(['Spells, 2 entries', true, [expect.anything()]]);
	});
});

describe('an empty book', () => {
	const none = (tab: EditorTab): string => entries(tab).querySelector('.sheetsmith-compendium-editor-none p')?.textContent ?? '';

	it('offers every kind under New entry, the same as [...] has over Allow editing', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/bare'] });
		await toBook(tab, 'bare');
		expect([none(tab), line(tab)]).toEqual(['Bare has no entries yet.', '0 entries']);
		expect(await offers(tab, 'new-entry')).toEqual(['New spell', 'New relic', 'New vow']);
		expect(await offers(tab, 'book-more')).toEqual(['New spell', 'New relic', 'New vow', 'Allow editing ✓']);
		await pick(tab, 'new-entry', 'New relic');
		tab.type('name', 'Quiet bell');
		await tab.press('Discard');
		expect(document.activeElement).toBe(tab.button('New entry'));
		await pick(tab, 'new-entry', 'New relic');
		tab.type('name', 'Quiet bell');
		await tab.press('Save');
		await tab.press('Back to Bare');
		expect(document.activeElement).toBe(tab.row('bare/quiet-bell'));
		expect(tab.has('New entry')).toBe(false);
		expect(await offers(tab, 'book-more')).toEqual(['New spell', 'New vow', 'Allow editing ✓']);
	});

	it('has the one button of its kind in a game of one', async () => {
		const tab = await openEditorTab({ files: gameOf(['Spell'], { Bare: {} }), own: ['emberfall/bare'] });
		await toBook(tab, 'bare');
		await tab.press('New spell', entries(tab).querySelector<HTMLElement>('.sheetsmith-compendium-editor-none')!);
		expect(savesTo(tab)).toContain('Saves to Bare');
	});

	it('says so and no more where it may not be edited', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'bare');
		expect(none(tab)).toBe('Bare has no entries yet.');
		expect(entries(tab).querySelector('.sheetsmith-compendium-editor-none button')).toBeNull();
		expect(await offers(tab, 'book-more')).toEqual(['Allow editing']);
	});

	it('says what a game with no kinds says', async () => {
		const tab = await openEditorTab({ files: { ...gameOf([], { Bare: {} }) }, own: ['emberfall/bare'] });
		await toBook(tab, 'bare');
		expect(entries(tab).textContent).toContain('Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.');
		expect(tab.has('Add kind', entries(tab))).toBe(true);
	});
});

it('leaves the marks of the book that is the user\'s alone', async () => {
	const tab = await openEditorTab();
	await toBook(tab, 'my-table');
	await pick(tab, 'book-more', 'Allow editing');
	expect(tab.plugin.settings.ownBooks).toEqual([]);
	expect(JSON.parse(await tab.text('homebrew/my-table.json'))).toEqual(MY_TABLE);
});
