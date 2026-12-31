// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMBERFALL_FILES } from '../test/compendium-example';
import { EditorTab, heard, openEditorTab, restarted } from '../test/compendium-editor-tab';
import { rules, selectorList } from '../test/css-rules';
import { settled } from '../test/emberfall-vault';
import { bookOf, gameOf, TWELVE_BOOKS } from '../test/many-books';
import { Notice } from '../test/obsidian-stub';

/*
 * The page of all books (`docs/features/compendium-editor-layout.md`, **The page of
 * all books**), which took over the list that Game settings had.
 */

const rows = (tab: EditorTab): HTMLElement[] => Array.from(tab.page().querySelectorAll<HTMLElement>('tbody tr'));
const row = (tab: EditorTab, name: string): HTMLElement => {
	const found = rows(tab).find((one) => one.querySelector('.sheetsmith-compendium-editor-entry')?.textContent === name);
	if (found === undefined) throw new Error(`no row "${name}"`);
	return found;
};
/** A row's name, and what its three cells say. */
const cells = (tab: EditorTab, name: string): string[] => Array.from(row(tab, name).querySelectorAll('td'), heard);
/** What is under a book's name: its files. */
const under = (tab: EditorTab, name: string): (string | null)[] => Array.from(row(tab, name).querySelectorAll('.sheetsmith-compendium-editor-row-detail')).map((one) => one.textContent);
const heading = (tab: EditorTab): string | null | undefined => tab.el.querySelector('.sheetsmith-compendium-editor-entries h3')?.textContent;
const signed = (file: string) => ({ file, list: [], kind: 'spell', name: ['name'], id: ['id'], fields: [], keys: [['name']] });

async function books(more: Parameters<typeof openEditorTab>[0] = {}): Promise<EditorTab> {
	const tab = await openEditorTab(more);
	tab.el.querySelector<HTMLElement>('[data-key="books"]')?.click();
	await settled();
	return tab;
}

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the page of all books', () => {
	it('is every book in the order of the left side, under how many there are', async () => {
		const tab = await books({ files: TWELVE_BOOKS });
		expect(tab.page().querySelector('h3')?.textContent).toBe('Books');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-note')?.textContent).toBe('12 books in Emberfall');
		expect(rows(tab).map((one) => one.querySelector('button')?.textContent)).toEqual(Array.from({ length: 12 }, (_, at) => `Book ${String(at + 1).padStart(2, '0')}`));
		expect(tab.button('Import a book', tab.page()).classList.contains('mod-cta')).toBe(true);
		expect(tab.has('New book', tab.page())).toBe(true);
	});

	it('says of each its files, what it holds, what it replaces and where, and whether it may be edited', async () => {
		const tab = await books();
		expect([under(tab, 'Core rules'), ...cells(tab, 'Core rules')]).toEqual([['core-rules.json'], '3 spells · 2 knacks', 'Nothing', 'Read-only']);
		expect([under(tab, 'My table'), ...cells(tab, 'My table')]).toEqual([['homebrew/my-table.json'], '1 spell · 1 knack', 'Replaces 1 in Core rules', 'AllowedEditing allowed']);
		expect(cells(tab, 'Core rules, revised').slice(0, 2)).toEqual(['3 spells', 'Replaces 3 in Core rules']);
		// Some words are for the widths with no heading, and some for those with one.
		const said = (which: string): (string | null)[] => Array.from(row(tab, 'My table').querySelectorAll(`.sheetsmith-compendium-editor-in-${which}`), (one) => one.textContent);
		expect([said('one'), said('columns')]).toEqual([['Replaces ', 'Editing allowed'], ['Allowed']]);
		expect(row(tab, 'Core rules').querySelectorAll('.sheetsmith-compendium-editor-locked svg, .sheetsmith-compendium-editor-locked [data-icon]').length).toBeGreaterThan(0);
		expect(row(tab, 'Core rules').querySelectorAll('td')[1]?.className).toBe('sheetsmith-compendium-editor-in-columns');
	});

	it('names every file of a book, and not the one an import read, which its own page names', async () => {
		const files = {
			...gameOf(['Spell'], { Core: { spell: 1 }, Bare: {} }),
			'core-more.sheetbook': { ...bookOf('Core', {}), entries: [] },
			'songs.sheetbook': { ...bookOf('Songs', { spell: 1 }), import: signed('emberfall-spells.json') },
		};
		const tab = await books({ files, own: [] });
		expect(under(tab, 'Core')).toHaveLength(2);
		expect(under(tab, 'Songs')).toEqual(['songs.sheetbook']);
		expect(tab.page().textContent).not.toContain('emberfall-spells.json');
		expect(cells(tab, 'Bare')[0]).toBe('No entries yet');
	});

	it('has one control in a row, its name: what changes a book is on the book\'s own page', async () => {
		const files = { ...gameOf(['Spell'], { Core: { spell: 1 } }), 'songs.sheetbook': { ...bookOf('Songs', { spell: 1 }), import: signed('emberfall-spells.json') } };
		const tab = await books({ files, own: ['emberfall/songs'] });
		for (const one of rows(tab)) expect(one.querySelectorAll('button, input, select, a, [tabindex]')).toHaveLength(1);
		await tab.press('Songs', tab.page());
		expect([tab.has('Update from a file'), tab.has('More options for Songs')]).toEqual([true, true]);
	});

	it('is a real table that says its own roles, whose headings do nothing', async () => {
		const tab = await books();
		const table = tab.page().querySelector('table');
		expect([table?.getAttribute('role'), table?.getAttribute('aria-label')]).toEqual(['table', 'Books']);
		expect(Array.from(tab.page().querySelectorAll('thead th'), (one) => one.textContent)).toEqual(['Name', 'Holds', 'Replaces', 'Editing']);
		expect(tab.page().querySelector('thead button')).toBeNull();
		const missing = Array.from(table?.querySelectorAll('thead, tbody, tr, th, td') ?? []).filter((one) => one.getAttribute('role') === null);
		expect(missing).toEqual([]);
	});

	it('opens a book by a press anywhere on its row, with focus on its name', async () => {
		const tab = await books();
		row(tab, 'Core rules').querySelectorAll('td')[0]?.click();
		await settled();
		expect(heading(tab)).toBe('Core rules');
		expect((document.activeElement as HTMLElement).dataset.key).toBe('title');
	});

	it('moves between the names with the arrows', async () => {
		const tab = await books();
		const names = Array.from(tab.page().querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-entry'));
		const press = (key: string): boolean | undefined => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
		names[0]?.focus();
		press('ArrowDown');
		expect(document.activeElement).toBe(names[1]);
		press('ArrowUp');
		press('ArrowUp');
		expect(document.activeElement).toBe(names[0]);
	});

	it('says so as editing a book is allowed or taken back', async () => {
		const tab = await books();
		await tab.plugin.ownBooks.mark('emberfall', 'core-rules');
		await settled();
		expect(cells(tab, 'Core rules')[2]).toBe('AllowedEditing allowed');
		await tab.plugin.ownBooks.takeBack('emberfall', 'core-rules');
		await settled();
		expect(cells(tab, 'Core rules')[2]).toBe('Read-only');
	});

	it('is drawn again as the files change', async () => {
		const tab = await books();
		await tab.app.vault.delete(tab.file('core-revised.json'));
		await settled();
		expect(rows(tab)).toHaveLength(2);
	});

	it('says there are none, and offers both ways to have one', async () => {
		const tab = await books({ files: { 'system.json': EMBERFALL_FILES['system.json'] } });
		expect(tab.page().textContent).toContain('No books yet. Saving an entry makes one too.');
		expect([tab.has('New book', tab.page()), tab.has('Import a book', tab.page()), tab.page().querySelector('table')]).toEqual([true, true, null]);
	});

	it('is there again after a restart, and where a tab last showed Game settings at its books', async () => {
		const tab = await books();
		const state = JSON.parse(JSON.stringify(tab.view.getState())) as Record<string, unknown>;
		expect(state).toMatchObject({ shown: { page: 'books' } });
		for (const shown of [state.shown, { page: 'game', at: 'books' }]) {
			const again = await restarted(tab);
			await again.view.setState({ ...state, shown }, { history: false });
			await settled();
			expect([again.page().querySelector('h3')?.textContent, rows(again).length]).toEqual(['Books', 3]);
		}
	});

	it('keeps each kind and each book it names whole, with the dot after it', async () => {
		const tab = await books();
		const items = (name: string, at: number): (string | null)[] => Array.from(row(tab, name).querySelectorAll(`td:nth-of-type(${at}) .sheetsmith-compendium-editor-item`), (one) => one.textContent);
		expect(items('Core rules', 1)).toEqual(['3 spells ·', '2 knacks']);
		expect(row(tab, 'Core rules').querySelector('td')?.textContent).toBe('3 spells · 2 knacks');
		expect(items('My table', 2)).toEqual(['1 in Core rules']);
	});

	it('has both buttons after the head that stays, which holds the way back and the title alone', async () => {
		const tab = await books();
		const keys = (within: Element): (string | undefined)[] => Array.from(within.querySelectorAll<HTMLElement>('[data-key]'), (one) => one.dataset.key);
		const head = tab.page().querySelector('.sheetsmith-compendium-editor-head')!;
		expect(keys(head)).toEqual(['back', 'title']);
		expect(keys(head.parentElement!).slice(0, 4)).toEqual(['back', 'title', 'new-book', 'import-book']);
		expect(tab.page().querySelectorAll('[data-key="new-book"]')).toHaveLength(1);
	});

	it('is wider than a form, and the page after it is not', async () => {
		const tab = await books();
		expect(tab.page().classList.contains('sheetsmith-compendium-editor-whole')).toBe(true);
		await tab.choose('Game settings');
		expect(tab.page().classList.contains('sheetsmith-compendium-editor-whole')).toBe(false);
	});
});

describe('what is made for the table of entries', () => {
	const CSS = readFileSync('styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ');
	/** The selectors that set one of these on any of the elements, at any width, by what they match and not by what they say. */
	const setting = (properties: RegExp, on: readonly Element[]): string[] =>
		rules(CSS)
			.filter(({ body }) => properties.test(body))
			.flatMap(({ selector }) => selectorList(selector))
			.filter((one) => on.some((el) => el.matches(one)));
	const ONE_LINE = /(?:^|[;\s])(?:white-space:\s*nowrap|text-overflow:)/;
	const WIDTH = /(?:^|[;\s])(?:min-|max-)?width:/;
	const within = (el: HTMLElement, selector: string): Element[] => Array.from(el.querySelectorAll(selector));

	it('is not on the page of all books: no line of it is held to one, and only its own rules say how wide its columns are', async () => {
		const tab = await openEditorTab();
		const entries = within(tab.el, '.sheetsmith-compendium-editor-entries tbody td');
		// Found where they are meant to be, so that finding none below says something.
		expect(setting(ONE_LINE, entries)).toHaveLength(1);
		expect(setting(WIDTH, within(tab.el, '.sheetsmith-compendium-editor-entries thead th')).length).toBeGreaterThan(0);

		tab.el.querySelector<HTMLElement>('[data-key="books"]')?.click();
		await settled();
		const table = '.sheetsmith-compendium-editor-all-books table';
		expect(within(tab.page(), `${table} td`).length).toBeGreaterThan(0);
		expect(setting(ONE_LINE, within(tab.page(), `${table}, ${table} *`))).toEqual([]);
		expect(setting(WIDTH, within(tab.page(), `${table} :is(th, td)`)).filter((one) => !one.includes('sheetsmith-compendium-editor-all-books'))).toEqual([]);
	});
});
