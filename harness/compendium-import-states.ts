/*
 * The page of an import in each state the harness shows
 * (`docs/features/compendium-import.md`, **Held by the harness**).
 *
 * A file is handed to the page's own input as the device's picker would hand one
 * over, which no page can be made to open. Everything after it is pressed and typed
 * as a reader does.
 */

import { chooseFile, EditorTab, enter } from '../src/test/compendium-editor-tab';
import { settled } from '../src/test/emberfall-vault';
import { SEVERAL, SPELLS, SPELLS_EDITION, SPELLS_NEXT, textOf, TREE } from '../src/test/import-example';

/**
 * What each must be showing once it is staged, or the shot fails: a picture of the
 * page before it looks like any other.
 *
 * `start` (before a file), `new` (a first import in a new game, with no menu for
 * **Book**, **Game** or **Kind**, as in `missing`), `lists` (several,
 * none chosen), `refused` (no list), `update` (a book changed by hand, with entries
 * the file lacks), `name` (whose name is to be chosen), `differs` (laid out
 * differently from the last one), `unfit` (values that do not fit, and a row that
 * says why it is left out), `edition` (**Newer version of**, and
 * all three menus), `new-fields` (an
 * update with a field the file gained), `done` (after one that made a game) and `end` (the same, scrolled to its end), `ask` (what
 * is asked before a changed book is updated), `missing` (pressed with no name for the
 * game and none chosen in the file) and `updated` (after an update, with **Undo**).
 */
const SHOWS = {
	'import-start': 'Choose a JSON file on this device.',
	'import-new': 'fields go into system.sheetbook.',
	'import-lists': '3 lists. Nothing is written yet.',
	'import-refused': 'emberfall-tree.json is not a list of entries',
	'import-update': '1 new, 1 changed, 7 not in this file.',
	'import-name': '12 entries. Choose which field is the name.',
	'import-differs': 'This file is laid out differently',
	'import-unfit': '12 entries. 4 values do not fit.',
	'import-edition': 'Newer version of',
	'import-new-fields': 'New in this file, and left out: Mishap.',
	'import-done': 'Imported 12 entries',
	'import-end': 'Imported 12 entries',
	'import-ask': 'Update Emberfall spells? It was changed after it was imported.',
	'import-missing': '12 entries. Give the game a name.',
	'import-updated': 'Undo works only until you leave this page.',
} as const;
export type CompendiumImportState = keyof typeof SHOWS;
export const COMPENDIUM_IMPORT_STATES = Object.keys(SHOWS) as readonly CompendiumImportState[];

type Loose = Record<string, unknown>;

export const isImportState = (state: string): state is CompendiumImportState => (COMPENDIUM_IMPORT_STATES as readonly string[]).includes(state);

/** The states that show an editor with no game in it yet. */
export const withoutGame = (state: string): boolean => state === 'import-new' || state === 'import-done' || state === 'import-end' || state === 'import-missing';

const choose = (tab: EditorTab, value: unknown, name = 'emberfall-spells.json'): Promise<void> => chooseFile(tab, textOf(value), name);

async function type(tab: EditorTab, key: string, value: string): Promise<void> {
	enter(tab.control(key), value);
	await settled();
}

/** Import the twelve spells into the open game, so that there is a book to update. */
async function importSpells(tab: EditorTab): Promise<void> {
	await tab.choose('Import');
	await choose(tab, SPELLS);
	await tab.press('Import 12 entries');
}

/** Show the rows that are left out. */
async function unfold(tab: EditorTab): Promise<void> {
	const details = tab.el.querySelector('details');
	if (details === null) throw new Error('nothing is folded');
	details.open = true;
	// The browser says so in a task of its own, which nothing here waits for.
	details.dispatchEvent(new Event('toggle'));
	await settled();
}

/** Say where a row goes, by what it is called. */
async function move(tab: EditorTab, label: string, value: string): Promise<void> {
	const row = Array.from(tab.el.querySelectorAll('.sheetsmith-compendium-import-row')).find((one) => one.firstElementChild?.textContent === label);
	const select = row?.querySelector('select');
	if (select == null) throw new Error(`no row "${label}"`);
	enter(select, value);
	await settled();
}

async function update(tab: EditorTab, value: unknown, name: string): Promise<void> {
	tab.el.querySelector<HTMLElement>('[data-key="book emberfall-spells"]')?.click();
	await settled();
	await tab.press('Update from a file');
	await choose(tab, value, name);
}

const with12 = (change: (one: Loose, at: number) => Loose): Loose[] => SPELLS.map(change);

/** Stage one, and throw where it is not the page it should be. */
export async function showImport(tab: EditorTab, state: CompendiumImportState): Promise<void> {
	await stage(tab, state);
	await settled();
	mustShow(SHOWS[state]);
}

/** Throw unless this is somewhere on the page, or in what is open over it. */
export function mustShow(text: string): void {
	if (document.body.textContent?.includes(text) !== true) throw new Error(`the page does not say "${text}"`);
}

async function stage(tab: EditorTab, state: CompendiumImportState): Promise<void> {
	switch (state) {
		case 'import-start':
			await tab.choose('Import');
			break;
		case 'import-new':
		case 'import-done':
		case 'import-end':
			await tab.choose('Import');
			await choose(tab, SPELLS_NEXT);
			await type(tab, 'gameName', 'Lantern court');
			if (state !== 'import-new') await tab.press('Import 12 entries');
			break;
		case 'import-lists':
			await tab.choose('Import');
			await choose(tab, SEVERAL, 'emberfall-all.json');
			break;
		case 'import-refused':
			await tab.choose('Import');
			await choose(tab, TREE, 'emberfall-tree.json');
			break;
		case 'import-ask':
		case 'import-update': {
			await importSpells(tab);
			const file = tab.file('imported/emberfall-spells.sheetbook');
			await tab.app.vault.modify(file, (await tab.app.vault.read(file)).replace('"name": "Kindle"', '"name": "Kindle, at my table"'));
			await update(tab, SPELLS_NEXT.slice(0, 1).concat(SPELLS_NEXT.slice(7)), 'emberfall-spells-2.json');
			if (state === 'import-ask') await tab.press('Update');
			break;
		}
		case 'import-name':
			await tab.choose('Import');
			await choose(tab, with12(({ name, ...one }) => ({ ...one, nome: name })));
			break;
		case 'import-differs':
			await importSpells(tab);
			await update(tab, SPELLS_EDITION, 'emberfall-second-edition.json');
			break;
		case 'import-unfit':
			await tab.choose('Import');
			await choose(tab, with12((one, at) => ({ ...one, level: at === 1 ? one.level : `Circle ${at + 1}`, price: at % 3 === 0 ? 'a handful of ash' : one.price })));
			await unfold(tab);
			// Level is free, since its own row did not fit it.
			await move(tab, 'Price', 'field level');
			break;
		case 'import-edition':
			await importSpells(tab);
			await tab.choose('Import');
			await choose(tab, SPELLS_EDITION, 'emberfall-second-edition.json');
			break;
		case 'import-missing':
			await tab.choose('Import');
			await choose(tab, with12(({ name, ...one }) => ({ ...one, nome: name })));
			await tab.press('Import', tab.page());
			break;
		case 'import-new-fields':
		case 'import-updated':
			await importSpells(tab);
			await update(tab, SPELLS_NEXT, 'emberfall-spells-2.json');
			if (state === 'import-updated') await tab.press('Update');
	}
}
