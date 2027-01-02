// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answer, countWrites, EditorTab, enter, restarted, undo } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { bookWith, gameWith, LANTERN, LISTED, mainButtons, pressKey, using, variableRows, variablesTab } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';
import { NONE_YET, VARIABLES_SAID } from './compendium-variables-page';

/*
 * The page of a game's variables (`docs/features/compendium-variables.md`, **The
 * Variables page, with a list** to **The row on the left**).
 */

const SYSTEM = 'system.sheetbook';
const search = (tab: EditorTab): HTMLInputElement => tab.page().querySelector<HTMLInputElement>('[data-key="search"]')!;
const said = (tab: EditorTab): string => tab.page().textContent ?? '';
const count = (tab: EditorTab): string | null | undefined => tab.page().querySelector('[role="status"]')?.textContent;
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset.key;
const names = (tab: EditorTab): string[] => variableRows(tab).map(([name]) => name ?? '');
const back = (tab: EditorTab): string | undefined => tab.page().querySelector('[data-key="back"]')?.textContent ?? undefined;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the page of the variables', () => {
	it('is each that is used under its heading, with its spelling, its other names and who uses it', async () => {
		const tab = await variablesTab();
		expect(tab.page().querySelector('h3')?.textContent).toBe('Variables');
		expect(variableRows(tab)).toEqual([
			['Health', 'hp', 'Life', '1 entry'],
			['Lull', 'lull', '', 'Not used'],
			['Defense'],
			['Armor', 'armor', 'AR', '3 entries'],
			['Echo', 'echo', '', 'Not used'],
			['All saves', '@saves', '', '1 entry'],
			['Abilities'],
			['Might', 'might', '', '2 entries'],
		]);
		expect(count(tab)).toBe('6 variables');
		// Whose it is is said only where the game's own list is not to be changed.
		expect(said(tab)).not.toContain('Core rules');
	});

	it('says what it is for in the words of the document', async () => {
		const tab = await variablesTab();
		expect(VARIABLES_SAID).toBe("The values on a sheet that this game's entries can change or read. Each layout matches them to its own under Compendium, Names, in the layout editor.");
		expect(tab.page().querySelector('p')?.textContent).toBe(VARIABLES_SAID);
	});

	it('writes nothing as it opens, in a game with no list either', async () => {
		for (const variables of [LISTED, undefined]) {
			const tab = await variablesTab({ files: { [SYSTEM]: gameWith(variables) } });
			const writes = countWrites(tab.app);
			await tab.press('Charms, 0 entries');
			await pressKey({ page: () => tab.el }, 'variables');
			expect(writes).toEqual([]);
			expect(await tab.text(SYSTEM)).toBe(gameWith(variables));
			document.body.replaceChildren();
		}
	});

	it('searches the name, the spelling, the other names and the heading, and hides a heading with nothing', async () => {
		const tab = await variablesTab();
		for (const [words, found] of [['HEALTH', ['Health']], ['@sav', ['defense', 'All saves']], ['life', ['Health']], ['abilities', ['Abilities', 'Might']]] as const) {
			enter(search(tab), words);
			expect(names(tab).map((one) => one.toLowerCase())).toEqual(found.map((one) => one.toLowerCase()));
		}
		expect(count(tab)).toBe('1 of 6 variables');
		enter(search(tab), 'xyz');
		expect(said(tab)).toContain('No variable matches "xyz".');
		expect(mainButtons(tab)).toEqual(['Add variable']);
		await tab.press('Clear search');
		expect(count(tab)).toBe('6 variables');
		expect(document.activeElement).toBe(search(tab));
	});

	it('draws a hundred at a time', async () => {
		const many = Array.from({ length: 120 }, (_, at) => ({ id: `v${at}`, name: `Value ${at}` }));
		const tab = await variablesTab({ files: { [SYSTEM]: gameWith(many) } });
		expect(variableRows(tab)).toHaveLength(100);
		await tab.press('Show 20 more');
		expect(variableRows(tab)).toHaveLength(120);
		expect(focused()).toBe('variable v100');
	});

	it('goes between its rows with the arrows, and back to the search from the first', async () => {
		const tab = await variablesTab();
		const press = (key: string): boolean | undefined => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
		search(tab).focus();
		press('ArrowDown');
		expect(focused()).toBe('variable hp');
		press('ArrowDown');
		press('ArrowDown');
		expect(focused()).toBe('variable armor');
		for (let at = 0; at < 3; at++) press('ArrowUp');
		expect(focused()).toBe('search');
	});

	it('says that what is no list lists none, and which file that is', async () => {
		const tab = await variablesTab({ files: { [SYSTEM]: gameWith({ might: 1 }), 'core-rules.sheetbook': LANTERN['core-rules.sheetbook'] } });
		expect(said(tab)).toContain('system.sheetbook: Its "variables" is not a list, so it lists none. Make it a list.');
		expect(names(tab)).toEqual(['Lull']);
		await tab.press('Add variable');
		tab.type('name', 'Ward');
		await tab.press('Save');
		expect(said(tab)).toContain('Not saved. The "variables" of system.sheetbook is not a list. Make it a list, then add this.');
	});
});

describe('the main button', () => {
	const uses = (...changes: string[]): Record<string, unknown> => bookWith('core-rules', 'Core rules', [using('One', ...changes)]);

	it.each([
		['a list', { [SYSTEM]: gameWith(LISTED), 'core-rules.sheetbook': uses('tide += 1', 'keel += 1') }, 'Add variable'],
		['a list that only a book has', { [SYSTEM]: gameWith(), 'core-rules.sheetbook': LANTERN['core-rules.sheetbook'] }, 'Add variable'],
		['no list and two names to add', { [SYSTEM]: gameWith(), 'core-rules.sheetbook': uses('tide += 1', 'keel += 1') }, 'Add all 2'],
		['no list and one name', { [SYSTEM]: gameWith(), 'core-rules.sheetbook': uses('tide += 1') }, 'Add tide as a variable'],
		['no list and nothing to add', { [SYSTEM]: gameWith() }, 'Add the first variable'],
		['no list and only a name that cannot be listed', { [SYSTEM]: gameWith(), 'core-rules.sheetbook': uses('sum += 1') }, 'Add the first variable'],
	])('with %s is one alone', async (_, files, main) => {
		const tab = await variablesTab({ files });
		expect(mainButtons(tab)).toEqual([main]);
		if (main !== 'Add variable') {
			expect(said(tab)).toContain(NONE_YET);
			expect(search(tab)).toBeNull();
			expect(tab.page().querySelector('table')).toBeNull();
		}
	});

	it('is another once the first is added, and once the last is gone, with the focus where it was', async () => {
		const tab = await variablesTab({ files: { [SYSTEM]: gameWith() } });
		tab.button('Add variable').focus();
		await tab.app.vault.process(tab.file(SYSTEM), () => gameWith([{ id: 'ward', name: 'Ward' }]));
		await settled();
		expect(mainButtons(tab)).toEqual(['Add variable']);
		expect(focused()).toBe('add-variable');
		await tab.app.vault.process(tab.file(SYSTEM), () => gameWith([]));
		await settled();
		expect(mainButtons(tab)).toEqual(['Add the first variable']);
		expect(focused()).toBe('add-variable');
		await tab.app.vault.create(`${tab.file(SYSTEM).path.replace(SYSTEM, 'late.sheetbook')}`, JSON.stringify(bookWith('late', 'Late', [using('One', 'tide += 1')])));
		await settled();
		expect(mainButtons(tab)).toEqual(['Add tide as a variable']);
		expect(focused()).toBe('add-variable');
	});

	it('is another as entries stop using the names that are not listed', async () => {
		const tab = await variablesTab({ files: { [SYSTEM]: gameWith(), 'core-rules.sheetbook': uses('tide += 1', 'keel += 1') } });
		tab.button('Add variable').focus();
		for (const [changes, main] of [[['tide += 1', 'keel += 1'], 'Add all 2'], [['tide += 1'], 'Add tide as a variable'], [[], 'Add the first variable']] as const) {
			await tab.app.vault.process(tab.file('core-rules.sheetbook'), () => JSON.stringify(uses(...changes)));
			await settled();
			expect(mainButtons(tab)).toEqual([main]);
			expect(focused()).toBe('add-variable');
		}
	});

	it('is Save on a page of one, and there is none where that is locked', async () => {
		const tab = await variablesTab();
		await pressKey(tab, 'variable echo');
		expect(mainButtons(tab)).toEqual(['Save']);
		await tab.press('Back to variables');
		await pressKey(tab, 'variable lull');
		expect(tab.has('Save', tab.page())).toBe(false);
	});
});

describe('the ways to and from it', () => {
	it('are the row on the left, marked on each of its pages, with its count', async () => {
		const tab = await variablesTab();
		const row = (): HTMLButtonElement => tab.button('Variables, 6');
		expect(row().getAttribute('aria-current')).toBe('true');
		// Not under the heading of the kinds, nor in what scrolls with them.
		expect(row().nextElementSibling?.textContent).toBe('Kinds');
		await pressKey(tab, 'variable echo');
		expect(row().getAttribute('aria-current')).toBe('true');
		await tab.press('Back to variables');
		await tab.press('Add variable');
		expect(row().getAttribute('aria-current')).toBe('true');
		await tab.press('Charms, 7 entries');
		expect(row().getAttribute('aria-current')).toBeNull();
	});

	it('are to the kinds on a narrow tab, and one of them to the page on every tab', async () => {
		const tab = await variablesTab({ wide: false });
		expect(back(tab)).toBe('Back to kinds');
		await pressKey(tab, 'variable echo');
		expect(back(tab)).toBe('Back to variables');
		await pressKey(tab, 'back');
		expect(focused()).toBe('variable echo');
		await pressKey(tab, 'back');
		expect(focused()).toBe('variables');
		tab.width(true);
		await pressKey({ page: () => tab.el }, 'variables');
		// The stylesheet leaves the way back out of such a page while the kinds are beside it.
		const unseen = '.sheetsmith-compendium-editor-books-page [data-key="back"]';
		expect(tab.page().querySelector(unseen)).not.toBeNull();
		await pressKey(tab, 'variable echo');
		expect(tab.page().querySelector(unseen)).toBeNull();
		expect(back(tab)).toBe('Back to variables');
	});

	it('keep the search, and lead back to the row', async () => {
		const tab = await variablesTab();
		enter(search(tab), 'defense');
		await pressKey(tab, 'variable echo');
		await tab.press('Back to variables');
		expect([search(tab).value, focused()]).toEqual(['defense', 'variable echo']);
	});

	it('are kept with the workspace', async () => {
		const tab = await variablesTab();
		expect(tab.view.getState()).toMatchObject({ shown: { page: 'variables' } });
		await pressKey(tab, 'variable @saves');
		const state = tab.view.getState();
		const again = await restarted(tab);
		await again.view.setState(state, { history: false });
		await settled();
		expect(again.page().querySelector('h3')?.textContent).toBe('All saves');
		await again.view.setState({ ...state, shown: { page: 'variables' } }, { history: false });
		await settled();
		expect(again.page().querySelector('h3')?.textContent).toBe('Variables');
	});

	it('lead to the first kind from what has no row, and not to the variables', async () => {
		const tab = await variablesTab({ wide: false });
		await pressKey(tab, 'back');
		await tab.press('Charms, 7 entries');
		await tab.press('Back to kinds');
		expect(focused()).toBe('kind charm');
		await tab.choose('Game settings');
		await pressKey(tab, 'back');
		expect(focused()).toBe('kind charm');
	});
});

describe('in a game that is not to be edited', () => {
	const FAR = {
		[SYSTEM]: gameWith([{ id: 'bloom', name: 'Bloom' }]),
		'homebrew/my-lantern.sheetbook': bookWith('my-lantern', 'My lantern', [using('One', 'sap += 1', 'tide += 1')], [{ id: 'tide', name: 'Tide' }]),
	};

	it('says so once, names the book of each that is in one, and never writes the game', async () => {
		const tab = await variablesTab({ files: FAR, games: [] });
		expect(said(tab)).toContain('Variables from Emberfall cannot be changed here. What you add is saved in a book of yours.');
		expect(variableRows(tab)).toEqual([['Bloom', 'bloom', '', 'Not used'], ['Tide', 'tide', '', '1 entry · My lantern']]);
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-unlisted')?.textContent).toContain('Saves to My lantern (homebrew/my-lantern.sheetbook)');
		const before = await tab.text(SYSTEM);
		const writes = countWrites(tab.app);
		await pressKey(tab, 'add sap');
		await tab.press('Add variable');
		tab.type('name', 'Root');
		expect(said(tab)).toContain('Saves to My lantern (homebrew/my-lantern.sheetbook)');
		await tab.press('Save');
		await tab.press('Back to variables');
		await tab.press('Add several');
		enter(document.querySelector<HTMLTextAreaElement>('.modal textarea')!, 'Moss');
		await answer('Add 1');
		expect(new Set(writes.map((one) => one.split('/').at(-1)))).toEqual(new Set(['my-lantern.sheetbook']));
		expect(await tab.text(SYSTEM)).toBe(before);
		expect((JSON.parse(await tab.text('homebrew/my-lantern.sheetbook')) as { variables: { id: string }[] }).variables.map(({ id }) => id)).toEqual(['tide', 'sap', 'root', 'moss']);
	});

	it('makes a book for the first where there is none of the user\'s, and offers no Undo of that', async () => {
		const files = { [SYSTEM]: gameWith(), 'core-rules.sheetbook': bookWith('core-rules', 'Core rules', [using('One', 'sap += 1')]) };
		const tab = await variablesTab({ files, own: [], games: [] });
		expect(said(tab)).toContain('Saves to a new book, Homebrew (homebrew/homebrew.sheetbook)');
		await pressKey(tab, 'add sap');
		expect(Notice.messages.at(-1)).toBe('Added 1 variable to Homebrew.');
		await expect(undo()).rejects.toThrow();
		expect(names(tab)).toEqual(['Sap']);
		expect(tab.plugin.settings.ownBooks).toContain('emberfall/homebrew');
	});

	it('goes into another book where one is chosen', async () => {
		const tab = await variablesTab({ files: { ...FAR, 'other.sheetbook': bookWith('other', 'Other', []) }, own: ['emberfall/my-lantern', 'emberfall/other'], games: [] });
		await pressKey(tab, 'change-book');
		enter(tab.page().querySelector<HTMLSelectElement>('[data-field="book"] select')!, 'other');
		await pressKey(tab, 'add sap');
		expect(await tab.text('other.sheetbook')).toContain('"id":"sap"');
	});
});
