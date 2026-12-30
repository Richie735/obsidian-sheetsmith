// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage, draftKey } from '../compendium-drafts';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { EditorTab, enter, heard, openEditorTab, unsavedRows } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { bookOf, booksOf, gameOf, TWELVE_BOOKS } from '../test/many-books';
import { App, Notice } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';
import { TWENTY_KINDS } from '../test/wide-compendium';

/*
 * The left side under the game (`docs/features/compendium-editor-layout.md`, **The
 * left side**): the kinds and their counts, **Add kind**, and the lines under it.
 */

/** Every row of it by its accessible name, or its words, in order. */
const side = (tab: EditorTab): string[] =>
	Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-editor-line-row')).map((one) => one.getAttribute('aria-label') ?? heard(one));
const current = (tab: EditorTab): (string | null)[] =>
	Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-editor-side [aria-current]')).map((one) => one.getAttribute('aria-label') ?? one.textContent);

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the kinds', () => {
	it('are all there with their counts, and Add kind after them, with nothing pressed', async () => {
		const tab = await openEditorTab();
		expect(side(tab)).toEqual([
			'Spells, 4 entries', 'Knacks, 3 entries', 'Add kind',
			'Books, see all', 'Core rules, revised, read-only, 3 entries', 'Core rules, read-only, 5 entries', 'My table, 2 entries', 'Import a book',
		]);
		expect(tab.el.querySelector('[data-key="kind spell"]')?.textContent).toBe('Spells4');
		expect(current(tab)).toEqual(['Spells, 4 entries']);
	});

	it('are read in the plural their names have', async () => {
		const names = ['Species', 'Feats', 'Class', 'Ability', 'Spell', 'NPC'];
		const files = { 'system.json': { ...EMBERFALL_SYSTEM, kinds: names.map((name) => ({ id: name.toLowerCase(), name, fields: [] })) } };
		const tab = await openEditorTab({ files });
		expect(side(tab).slice(0, 6)).toEqual(['Species', 'Feats', 'Classes', 'Abilities', 'Spells', 'NPCs'].map((name) => `${name}, 0 entries`));
		await tab.press('Species, 0 entries');
		expect(tab.el.querySelector('.sheetsmith-compendium-editor-none')?.textContent).toContain('Emberfall has no species yet.');
	});

	it('count neither what is replaced nor what is unsaved, whatever the table shows', async () => {
		const tab = await openEditorTab();
		const counts = (): (string | null)[] => side(tab).slice(0, 2);
		const was = counts();
		enter(tab.el.querySelector<HTMLInputElement>('[type="search"]')!, 'tide');
		enter(tab.el.querySelector<HTMLSelectElement>('[data-key="menu book"]')!, 'my-table');
		expect(counts()).toEqual(was);
		await tab.press('Clear filters');
		await tab.press('Show replaced entries');
		expect(counts()).toEqual(was);
		await tab.open({ write: { kind: 'spell', name: 'Moonrise' } });
		expect(counts()).toEqual(was);
		await tab.press('Save');
		expect(counts()).toEqual(['Spells, 5 entries', was[1]]);
	});

	it('stay as they are while another is chosen, with the focus on its row where they are beside the table', async () => {
		const tab = await openEditorTab();
		await tab.press('Knacks, 3 entries');
		expect(current(tab)).toEqual(['Knacks, 3 entries']);
		expect(document.activeElement).toBe(tab.button('Knacks, 3 entries'));
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(current(tab)).toEqual(['Knacks, 3 entries']);
		await tab.press('Add kind');
		expect(current(tab)).toEqual([]);
	});

	it('say how many of them are always to be in sight: three at most beside the rest, and eight on a screen of their own', async () => {
		const held = (tab: EditorTab): string[] => {
			const box = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-kinds-box');
			return ['', '-narrow'].map((where) => box?.style.getPropertyValue(`--sheetsmith-compendium-kinds${where}`) ?? '');
		};
		expect(held(await openEditorTab())).toEqual(['2', '2']);
		const many = await openEditorTab({ files: TWENTY_KINDS });
		expect(held(many)).toEqual(['3', '8']);
		// What stays is no part of what scrolls.
		expect(many.button('Add kind').closest('.sheetsmith-placed-scroller')).toBeNull();
		expect(many.button('Charms, 0 entries').closest('.sheetsmith-placed-scroller')).not.toBeNull();
	});
});

describe('the books', () => {
	it('are under a heading, as the kinds are, that opens the page of them all', async () => {
		const tab = await openEditorTab();
		const headings = Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-editor-side h4'));
		expect(headings.map(heard)).toEqual(['Kinds', 'BooksSee all']);
		expect(headings[1]?.firstElementChild).toBe(tab.button('Books, see all'));
	});

	/** The rows from the heading to **Import a book**. */
	const books = (tab: EditorTab): string[] => side(tab).slice(side(tab).indexOf('Add kind') + 1);

	it('are six where there are more, and the heading says how many there are', async () => {
		const tab = await openEditorTab({ files: TWELVE_BOOKS, own: [] });
		const six = ['01', '02', '03', '04', '05', '06'].map((at) => `Book ${at}, read-only, 1 entry`);
		expect(books(tab)).toEqual(['Books, see all 12', ...six, 'Import a book']);
		expect(heard(tab.button('Books, see all 12'))).toBe('BooksSee all 12');
		expect(books(await openEditorTab({ files: gameOf(['Spell'], booksOf(6)), own: [] }))).toEqual(['Books, see all', ...six, 'Import a book']);
	});

	it('list the open one sixth where it is none of the first', async () => {
		const tab = await openEditorTab({ files: TWELVE_BOOKS, own: [] });
		await tab.press('Books, see all 12');
		await tab.press('Book 12', tab.page());
		expect(books(tab).slice(5)).toEqual(['Book 05, read-only, 1 entry', 'Book 12, read-only, 1 entry', 'Import a book']);
		expect(current(tab)).toEqual(['Book 12, read-only, 1 entry']);
		// Another takes its place back.
		await tab.press('Book 02, read-only, 1 entry');
		expect(books(tab)[6]).toBe('Book 06, read-only, 1 entry');
	});

	it('are the heading and Import a book alone where there are none', async () => {
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM } });
		expect(books(tab)).toEqual(['Books, see all', 'Import a book']);
	});

	it('are one row for a book in two files, with one count, and each with its id where two have one name', async () => {
		const two = { ...gameOf(['Spell'], { Core: { spell: 2 } }), 'core-more.sheetbook': { ...bookOf('Core', {}), entries: [{ id: 'more', kind: 'spell', name: 'More' }] } };
		expect(books(await openEditorTab({ files: two, own: [] }))).toEqual(['Books, see all', 'Core, read-only, 3 entries', 'Import a book']);
		const same = { ...gameOf(['Spell'], { Core: { spell: 2 } }), 'other.sheetbook': { book: { id: 'other', name: 'Core' }, entries: [] } };
		expect(books(await openEditorTab({ files: same, own: [] }))).toEqual(['Books, see all', 'Core (core), read-only, 2 entries', 'Core (other), read-only, 0 entries', 'Import a book']);
	});

	it('open in one press, and only the row of the open one is current, over an entry of it too', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		expect(tab.el.querySelector('.sheetsmith-compendium-editor-entries h3')?.textContent).toBe('Core rules');
		// Beside it on a wide tab, so the books can be walked with the keys.
		expect(document.activeElement).toBe(tab.button('Core rules, read-only, 5 entries'));
		expect(current(tab)).toEqual(['Core rules, read-only, 5 entries']);
		tab.row('core-rules/ember-lash').click();
		await settled();
		expect(current(tab)).toEqual(['Core rules, read-only, 5 entries']);
		await tab.press('Books, see all');
		expect(current(tab)).toEqual(['Books, see all']);
		expect(document.activeElement).toBe(tab.button('Books, see all'));
		await tab.press('Knacks, 3 entries');
		expect(current(tab)).toEqual(['Knacks, 3 entries']);
	});

	it('say what changes in them: a lock, a name and a count', async () => {
		const tab = await openEditorTab({ files: gameOf(['Spell'], { Core: { spell: 2 } }), own: [] });
		await tab.plugin.ownBooks.mark('emberfall', 'core');
		await settled();
		expect(books(tab)[1]).toBe('Core, 2 entries');
		expect(tab.button('Core, 2 entries').querySelector('.sheetsmith-compendium-editor-line-lock')).toBeNull();
		await tab.app.vault.modify(tab.file('core.sheetbook'), JSON.stringify({ ...bookOf('Core', { spell: 3 }), book: { id: 'core', name: 'Core, again' } }));
		await settled();
		expect(books(tab)[1]).toBe('Core, again, 3 entries');
	});

	it('begin an import, and go on with the one that was begun', async () => {
		const tab = await openEditorTab();
		await tab.press('Import a book');
		expect(tab.page().querySelector('h3')?.textContent).toBe('Import from a file');
		await tab.press('Knacks, 3 entries');
		const { importing } = (tab.view as unknown as { editor: { importing: unknown } }).editor;
		await tab.press('Import a book');
		expect((tab.view as unknown as { editor: { importing: unknown } }).editor.importing).toBe(importing);
	});
});

describe('the lines under them', () => {
	it('list by name all that is not saved, whatever the filters say and whichever kind is open', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		await tab.open({ kind: 'spell' });
		tab.type('name', 'Charm');
		await tab.open({ write: { kind: 'knack', name: '' } });
		tab.type('field-rank', '3');
		await tab.choose('Game settings');
		tab.type('name', 'Embers');
		await tab.press('Knacks, 3 entries');
		enter(tab.el.querySelector<HTMLInputElement>('[type="search"]')!, 'nothing like it');
		expect(side(tab)).toContain('Unsaved, 4');
		expect(unsavedRows(tab).map((one) => Array.from(one.children, (part) => part.textContent))).toEqual([
			['Tide step, the long way', 'Spell in My table'],
			['Charm', 'Kind in system.json'],
			['Unnamed knack', 'New knack in My table'],
			['Embers', 'Name of the game'],
		]);
		unsavedRows(tab)[0]?.click();
		await settled();
		expect(tab.control('field-range').value).toBe('45 paces');
	});

	it('leave the unsaved open while something is typed, and go with the last of it', async () => {
		const tab = await openEditorTab();
		expect(side(tab)).not.toContain('Unsaved, 1');
		await tab.open({ entry: 'my-table/salt-oath' });
		tab.type('field-rank', '3');
		const fold = (): HTMLDetailsElement | null => tab.el.querySelector<HTMLDetailsElement>('details:has([data-key="unsaved"])');
		expect(fold()?.open).toBe(false);
		fold()!.open = true;
		fold()?.dispatchEvent(new Event('toggle'));
		tab.type('name', 'Salt vow');
		expect(fold()?.open).toBe(true);
		expect(unsavedRows(tab)[0]?.textContent).toContain('Salt vow');
		await tab.press('Discard');
		expect(fold()).toBeNull();
	});

	it('say what could not be read back, in sight with nothing opened', async () => {
		const app = new App();
		deviceStorage(app).save(draftKey(0), { from: 'a later version' });
		const plugin = fakePlugin(app);
		plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(app));
		const tab = await openEditorTab({ app, plugin });
		const [said] = Array.from(tab.el.querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-lines .sheetsmith-compendium-editor-note'));
		expect(said?.textContent).toBe('1 unsaved text could not be read. What is there is left on this device.');
		expect(said?.closest('details')).toBeNull();
	});

	it('open on what is wrong with the files', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'broken.json': '{' } });
		expect(side(tab).at(-1)).toBe('Problems, 1');
		expect(tab.el.querySelector('.sheetsmith-compendium-editor-wrongs li')?.textContent).toContain('broken.json');
	});
});
