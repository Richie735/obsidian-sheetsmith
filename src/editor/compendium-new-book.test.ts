// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMBERFALL_SYSTEM } from '../test/compendium-example';
import { answer, countWrites, EditorTab, enter, openEditorTab, savesTo, unsavedRows } from '../test/compendium-editor-tab';
import { EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { modalButton, modalIsOpen, openModal } from '../test/modal';
import { gameOf } from '../test/many-books';
import { Modal, Notice } from '../test/obsidian-stub';

/*
 * The window of a new book (`docs/features/compendium-editor-layout.md`, **A new
 * book**), from the page of all books.
 */

const box = (): HTMLInputElement => openModal().querySelector<HTMLInputElement>('input')!;
const said = (): (string | null)[] => Array.from(openModal().querySelectorAll('.sheetsmith-compendium-new-book-says div div, [role="alert"]')).map((one) => one.textContent).filter((one) => one !== '');
const heading = (tab: EditorTab): string | null | undefined => tab.el.querySelector('.sheetsmith-compendium-editor-entries h3')?.textContent;
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset.key;

async function asked(more: Parameters<typeof openEditorTab>[0] = {}): Promise<EditorTab> {
	const tab = await openEditorTab(more);
	tab.el.querySelector<HTMLElement>('[data-key="books"]')?.click();
	await settled();
	await tab.press('New book', tab.page());
	return tab;
}

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

describe('a new book', () => {
	it('is nothing before Save, whatever is typed, and nothing after Cancel', async () => {
		const tab = await asked();
		const writes = countWrites(tab.app);
		expect(document.activeElement).toBe(box());
		enter(box(), 'House rules');
		expect(said()).toEqual(['Saves to homebrew/house-rules.sheetbook']);
		await answer('Cancel');
		expect([writes, tab.plugin.settings.ownBooks, modalIsOpen(), focused()]).toEqual([[], ['emberfall/my-table'], false, 'new-book']);
		// Nothing of it waits anywhere.
		expect(unsavedRows(tab)).toEqual([]);
	});

	it('is written empty, is the user\'s, and opens on New entry', async () => {
		const tab = await asked();
		const writes = countWrites(tab.app);
		enter(box(), '  House rules ');
		await answer('Save');
		expect(writes).toEqual([`create ${EMBERFALL_PATH}/homebrew/house-rules.sheetbook`]);
		expect(await tab.text('homebrew/house-rules.sheetbook')).toBe('{\n  "book": {\n    "id": "house-rules",\n    "name": "House rules"\n  },\n  "entries": []\n}\n');
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table', 'emberfall/house-rules']);
		expect([heading(tab), focused(), modalIsOpen()]).toEqual(['House rules', 'new-entry', false]);
		expect(tab.has('House rules, 0 entries')).toBe(true);
		// It is the book saved to last, so an entry begun from a kind starts in it.
		await tab.press('Spells, 4 entries');
		await tab.press('New spell');
		expect(savesTo(tab)).toContain('Saves to House rules');
	});

	it('is saved by Enter too, and once by two presses', async () => {
		const tab = await asked();
		const writes = countWrites(tab.app);
		enter(box(), 'House rules');
		const press = (): boolean => box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		press();
		press();
		await settled();
		expect(writes).toHaveLength(1);
		expect(heading(tab)).toBe('House rules');
	});

	it('asks for a name where there is none, with focus on the box', async () => {
		const tab = await asked();
		const writes = countWrites(tab.app);
		enter(box(), '   ');
		await answer('Save');
		expect([said(), document.activeElement === box(), box().getAttribute('aria-invalid'), writes]).toEqual([['Give the book a name.'], true, 'true', []]);
		// What the stylesheet gives its red edge by.
		expect(box().matches(".modal-content input[aria-describedby^='sheetsmith-compendium-new-book-'][aria-invalid='true']")).toBe(true);
		enter(box(), 'H');
		expect([said(), box().getAttribute('aria-invalid')]).toEqual([['Saves to homebrew/h.sheetbook'], 'false']);
	});

	it('says which id it is saved under where another book has the name, and saves it so', async () => {
		const tab = await asked();
		enter(box(), 'my table');
		expect(said()).toEqual(['Saves to homebrew/my-table-2.sheetbook', 'Emberfall already has a book called My table. This one is saved as my-table-2.']);
		const before = await tab.text('homebrew/my-table.json');
		await answer('Save');
		expect(JSON.parse(await tab.text('homebrew/my-table-2.sheetbook'))).toEqual({ book: { id: 'my-table-2', name: 'my table' }, entries: [] });
		expect(await tab.text('homebrew/my-table.json')).toBe(before);
	});

	it('says why it could not be written, keeps the name, and takes the mark back', async () => {
		const tab = await asked();
		const real = tab.app.vault.create.bind(tab.app.vault);
		tab.app.vault.create = () => Promise.reject(new Error('EACCES: permission denied'));
		enter(box(), 'House rules');
		await answer('Save');
		expect(said().at(-1)).toBe('Not saved. homebrew/house-rules.sheetbook could not be written: EACCES: permission denied');
		expect([box().value, document.activeElement === box(), tab.plugin.settings.ownBooks]).toEqual(['House rules', true, ['emberfall/my-table']]);
		tab.app.vault.create = real;
		await answer('Save');
		expect(heading(tab)).toBe('House rules');
	});

	it('takes in every unsaved entry that waits for a new book of its name', async () => {
		const tab = await openEditorTab({ files: gameOf(['Spell'], { Core: { spell: 1 } }), own: [] });
		await tab.press('New spell');
		tab.type('name', 'Fog walk');
		expect(savesTo(tab)).toContain('Saves to a new book, Homebrew');
		await tab.press('Books, see all');
		await tab.press('New book', tab.page());
		enter(box(), 'Homebrew');
		await answer('Save');
		unsavedRows(tab)[0]?.click();
		await settled();
		expect(savesTo(tab)).toContain('Saves to Homebrew (homebrew/homebrew.sheetbook)');
		await tab.press('Save');
		expect(JSON.parse(await tab.text('homebrew/homebrew.sheetbook'))).toEqual({ book: { id: 'homebrew', name: 'Homebrew' }, entries: [{ id: 'fog-walk', kind: 'spell', name: 'Fog walk' }] });
		expect(tab.app.vault.getFiles().filter(({ path }) => path.includes('homebrew-2'))).toEqual([]);
	});

	it('cannot be left while it is written, by Cancel, Escape or a press outside', async () => {
		const windows = vi.spyOn(Modal.prototype, 'open');
		const tab = await asked();
		const real = tab.app.vault.create.bind(tab.app.vault);
		let go = (): void => undefined;
		const gate = new Promise<void>((resolve) => (go = resolve));
		tab.app.vault.create = async (path, text) => {
			await gate;
			return real(path, text);
		};
		enter(box(), 'House rules');
		await answer('Save');
		expect(modalButton('Cancel').disabled).toBe(true);
		// What the app calls for Escape and for a press outside.
		(windows.mock.contexts[0] as Modal).close();
		expect([modalIsOpen(), box().value]).toEqual([true, 'House rules']);
		go();
		await settled();
		expect([modalIsOpen(), heading(tab), focused()]).toEqual([false, 'House rules', 'new-entry']);
	});

	it('has an id free of a book that came while the window was open', async () => {
		const tab = await asked();
		enter(box(), 'House rules');
		expect(said()).toEqual(['Saves to homebrew/house-rules.sheetbook']);
		await tab.app.vault.create(`${EMBERFALL_PATH}/theirs.sheetbook`, JSON.stringify({ book: { id: 'house-rules', name: 'Theirs' }, entries: [] }));
		await answer('Save');
		expect(JSON.parse(await tab.text('homebrew/house-rules-2.sheetbook'))).toEqual({ book: { id: 'house-rules-2', name: 'House rules' }, entries: [] });
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table', 'emberfall/house-rules-2']);
	});

	it('is open on Add kind in a game with none', async () => {
		const tab = await asked({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [] } } });
		enter(box(), 'House rules');
		await answer('Save');
		expect([heading(tab), focused()]).toEqual(['House rules', 'add-kind']);
	});
});
