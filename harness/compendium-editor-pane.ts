/*
 * Renders the compendium editor outside Obsidian
 * (`docs/features/compendium-entry-editor.md` and
 * `docs/features/compendium-editor-layout.md`, **Held by the harness**).
 *
 * The genuine tab over a stub vault holding the invented compendium, after
 * `compendium-pane.ts`. Every state is reached as a reader reaches it: an entry
 * opened, a field typed in, a file changed under the form, Save pressed.
 */

import { EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../src/test/compendium-example';
import { EditorTab, enter, openEditorTab } from '../src/test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, settled } from '../src/test/emberfall-vault';
import { STRAY_TEXT } from '../src/test/entry-text-forms';
import { TWENTY_KINDS, WIDE_FILES } from '../src/test/wide-compendium';
import { showFile } from '../src/test/workspace';
import { COMPENDIUM_IMPORT_STATES, isImportState, mustShow, showImport, withoutGame } from './compendium-import-states';

/**
 * The left side and the table: `kinds` (a narrow tab's first screen), `table` (one
 * entry not saved), `only-replaced` (a kind held to a book whose spells are all
 * replaced), `no-entries` and `no-kinds`, `filters` (the menus open, two set, and the
 * replaced ones shown), `unsaved` (its line open), `none-match`, `columns` (seven
 * filter fields), `twenty` (that many kinds, and one text not saved), `sorted` (400
 * by their level, highest first, which a table with no such heading says over the rows)
 * and `many` (100 of those rows, sorted the other way, scrolled to the end).
 *
 * A page: `entry` (one of the user's book, with what the original says), `entry-end`
 * and `read-end` (long ones scrolled to their ends), `read` (somebody
 * else's), `read-homebrew` (the
 * same, in the folder for the user's own), `read-safe` and `entry-safe` (a text that
 * would run code and load from the web, to read and under **Preview**), `modifiers`, `breaks` (line breaks in a
 * name, a text and a list, and the way back to a sheet), `conflict` and `gone`
 * (the file changed under typed text), `refused` (a save that could not go in),
 * `empty` (no game), `focused` (Save, with the keyboard on it), `game` (the settings of the user's
 * own, with an entry deleted lately) and `game-read` (of one that is read-only), `new` (an entry in a book not made yet), `kind`
 * (one of somebody else's game that the user's book adds to, with a field removed), `kind-read` (the same with nothing of theirs),
 * `kind-add` (the same kind with a first field being added, which may still go into
 * another book, or into the game once it may be changed), `kind-new` (a new one, there too), `kind-saved` (that one, just saved), `kind-mine` (one of the user's
 * own game, with a type changed and a field added), `kind-next` (one with no entries, and what comes next), `new-game`, three of a file
 * selected in the file explorer, `file-broken`, `file-outside` (in no game's folder)
 * and `book` (the page of the one it holds), two of one that is not used,
 * `file-left-out` (another has its name) and `file-copy`, `copies` (the problems
 * open on a copied book and a copy of the game), and those of an import
 * (`compendium-import-states.ts`).
 */
export const COMPENDIUM_EDITOR_STATES = [
	'kinds',
	'table',
	'only-replaced',
	'no-entries',
	'no-kinds',
	'filters',
	'unsaved',
	'none-match',
	'columns',
	'twenty',
	'sorted',
	'many',
	'entry',
	'entry-end',
	'read-end',
	'read',
	'read-homebrew',
	'read-safe',
	'entry-safe',
	'modifiers',
	'breaks',
	'conflict',
	'gone',
	'refused',
	'empty',
	'focused',
	'game',
	'game-read',
	'new',
	'kind',
	'kind-read',
	'kind-next',
	'kind-add',
	'kind-new',
	'kind-saved',
	'kind-mine',
	'new-game',
	'file-broken',
	'file-outside',
	'book',
	'file-left-out',
	'file-copy',
	'copies',
	...COMPENDIUM_IMPORT_STATES,
] as const;
export type CompendiumEditorState = (typeof COMPENDIUM_EDITOR_STATES)[number];

type Loose = Record<string, unknown>;

/** The states that are of what stays in sight over a scroll. */
const SHORT: ReadonlySet<CompendiumEditorState> = new Set(['twenty', 'many', 'entry-end', 'read-end', 'import-end'] as const);

const LONG = 'my-table/long-tide-step';

/** The example's own book, with one entry changed. */
function myTable(id: string, change: Loose): Loose {
	return { ...MY_TABLE, entries: MY_TABLE.entries.map((one) => (one.id === id ? { ...one, ...change } : one)) };
}

const CORE = EMBERFALL_FILES['core-rules.json'] as { entries: Loose[] };

function filesOf(state: CompendiumEditorState): Readonly<Record<string, unknown>> {
	if (state === 'columns' || state === 'sorted' || state === 'many' || state === 'no-entries' || state === 'kind-next') return WIDE_FILES;
	if (state === 'twenty') return TWENTY_KINDS;
	if (state === 'no-kinds') return { 'system.sheetbook': { system: EMBERFALL_SYSTEM.system, kinds: [] } };
	if (state === 'entry-end' || state === 'read-end') {
		const long = Array.from({ length: 24 }, () => 'You step into any water you can see and out of any other.').join('\n\n');
		return { ...EMBERFALL_FILES, 'homebrew/my-table.json': myTable('long-tide-step', { fields: { ...MY_TABLE.entries[0]?.fields, text: long } }) };
	}
	if (state === 'read-safe') {
		const entries = CORE.entries.map((one) => (one.id === 'ember-lash' ? { ...one, fields: { ...(one.fields as Loose), text: STRAY_TEXT } } : one));
		return { ...EMBERFALL_FILES, 'core-rules.json': { ...CORE, entries } };
	}
	if (state === 'entry-safe') {
		return { ...EMBERFALL_FILES, 'homebrew/my-table.json': myTable('long-tide-step', { fields: { ...MY_TABLE.entries[0]?.fields, text: STRAY_TEXT } }) };
	}
	if (state === 'modifiers') {
		return {
			...EMBERFALL_FILES,
			'core-rules.json': {
				...CORE,
				entries: CORE.entries.map((one) =>
					one.id === 'tide-step'
						? { ...one, modifiers: [{ change: 'speed += 2', applies: 'while on' }, { change: 'armor += 1 as ward', applies: 'always' }] }
						: one,
				),
			},
			'homebrew/my-table.json': myTable('long-tide-step', {
				modifiers: [
					{ change: 'speed += 2', applies: 'always' },
					{ change: 'armor += might', applies: 'while on' },
					{ change: 'armor plus one', applies: 'always' },
				],
			}),
		};
	}
	if (state === 'breaks') {
		const [step] = MY_TABLE.entries;
		return {
			...EMBERFALL_FILES,
			'homebrew/my-table.json': myTable('long-tide-step', {
				name: 'Tide step,\nthe long way',
				replaces: undefined,
				fields: { ...step?.fields, range: '40 paces\nor one river', paths: ['Tide', 'Ash,\nbut only at dusk'] },
			}),
		};
	}
	if (state === 'kind') {
		const book = myTable('long-tide-step', { fields: { ...MY_TABLE.entries[0]?.fields, mishap: 'You come up somewhere else.' } });
		const field = (id: string, name: string, type: string): Loose => ({ id, name, type });
		return {
			...EMBERFALL_FILES,
			'homebrew/my-table.json': { ...book, kinds: [{ id: 'spell', fields: [field('mishap', 'Mishap', 'prose'), field('mood', 'Mood', 'text')] }] },
		};
	}
	if (state === 'file-broken') {
		return { ...EMBERFALL_FILES, 'homebrew/night-book.sheetbook': '{\n\t"book": { "id": "night-book", "name": "Night book" },\n\t"entries": [\n\t\t{ "id": "fog-walk", "kind": "spell" "name": "Fog walk" }\n\t]\n}\n' };
	}
	if (state === 'file-left-out') return { ...EMBERFALL_FILES, 'homebrew/my-table.sheetbook': MY_TABLE };
	if (state === 'file-copy') return { ...EMBERFALL_FILES, 'homebrew 1/my-table.json': MY_TABLE };
	if (state === 'copies') return { ...EMBERFALL_FILES, 'homebrew/my-table 1.json': MY_TABLE };
	return EMBERFALL_FILES;
}

/** The last field of a kind's form, by its box's key less what the box is of. */
function lastField(tab: EditorTab): string {
	const boxes = tab.page().querySelectorAll<HTMLElement>('[data-field^="kind-"][data-field$="-name"]');
	return (boxes[boxes.length - 1]?.dataset.field ?? '').replace(/-name$/, '');
}

/** Go back from a page, whatever this width calls that. */
async function back(tab: EditorTab): Promise<void> {
	tab.page().querySelector<HTMLElement>('[data-key="back"]')?.click();
	await settled();
}

/** Press the arrow over the entries, which is in sight on a narrow tab. */
function toKinds(tab: EditorTab): void {
	tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries [data-key="back"]')?.click();
}

/** Press the row of a kind on the left. */
async function toKind(tab: EditorTab, id: string): Promise<void> {
	tab.el.querySelector<HTMLElement>(`[data-key="kind ${id}"]`)?.click();
	await settled();
}

function search(tab: EditorTab, words: string): void {
	const box = tab.el.querySelector<HTMLInputElement>('[data-key="search"]');
	if (box !== null) enter(box, words);
}

/** Scroll the entries or the page to the end, once it has been laid out. */
function scrollToEnd(tab: EditorTab, which: 'entries' | 'page'): void {
	const scroller = tab.el.querySelector<HTMLElement>(`.sheetsmith-compendium-editor-${which}`);
	window.setTimeout(() => {
		if (scroller !== null) scroller.scrollTop = scroller.scrollHeight;
	}, 200);
}

async function change(tab: EditorTab, path: string, edit: (text: string) => string): Promise<void> {
	await tab.app.vault.modify(tab.file(path), edit(await tab.text(path)));
	await settled();
}

export async function renderCompendiumEditorPane(into: HTMLElement, state: CompendiumEditorState): Promise<void> {
	const tab = await openEditorTab({
		into,
		files: state === 'empty' || withoutGame(state) ? null : filesOf(state),
		own: state === 'read-homebrew' || state === 'read-end' || state === 'kind-read' ? [] : ['emberfall/my-table'],
		games: state === 'game' || state === 'kind-mine' || state === 'kind-next' ? ['emberfall'] : [],
		wide: null,
	});
	const { app } = tab;
	// As tall as the frame, which is what leaves anything to scroll.
	if (SHORT.has(state)) tab.el.setCssStyles({ height: 'calc(100vh - 42px)' });
	if (isImportState(state)) {
		await showImport(tab, state);
		if (state === 'import-end') scrollToEnd(tab, 'page');
		return;
	}
	switch (state) {
		case 'kinds':
			await toKind(tab, 'spell');
			toKinds(tab);
			break;
		case 'entry':
		case 'table':
		case 'unsaved': {
			await tab.open({ entry: 'my-table/salt-oath' });
			tab.type('field-rank', '3');
			await tab.open({ entry: LONG });
			tab.type('field-range', '45 paces');
			tab.type('field-level', '3');
			await settled();
			if (state !== 'entry') await back(tab);
			if (state === 'unsaved') {
				const details = tab.el.querySelector('details');
				if (details !== null) details.open = true;
				toKinds(tab);
				mustShow('Salt oath');
			}
			break;
		}
		case 'only-replaced':
			await toKind(tab, 'spell');
			tab.el.querySelectorAll<HTMLSelectElement>('[data-key="menu book"]').forEach((one) => enter(one, 'core-rules'));
			mustShow('are replaced by other entries.');
			break;
		case 'no-entries':
			await toKind(tab, 'vow');
			mustShow('has no vows yet.');
			break;
		case 'no-kinds':
			mustShow('has no kinds yet.');
			break;
		case 'filters':
			await toKind(tab, 'spell');
			await tab.press('Show');
			await tab.press('Filter');
			tab.el.querySelectorAll<HTMLSelectElement>('[data-key="menu book"], [data-key="menu casting"]').forEach((one, at) => enter(one, at === 0 ? 'core-rules' : '1 action'));
			await settled();
			mustShow('match, 3 of them replaced');
			break;
		case 'none-match':
			await toKind(tab, 'spell');
			search(tab, 'moon');
			mustShow('No spells match.');
			break;
		case 'columns':
			await toKind(tab, 'relic');
			break;
		case 'twenty':
			await tab.open({ write: { kind: 'class', name: '' } });
			tab.type('name', 'The second class');
			await settled();
			await back(tab);
			toKinds(tab);
			mustShow('Unsaved');
			break;
		case 'sorted':
			await toKind(tab, 'creature');
			for (let press = 0; press < 2; press++) tab.el.querySelector<HTMLElement>('[data-key="sort level"]')?.click();
			mustShow(', by Level, highest first');
			break;
		case 'many': {
			await toKind(tab, 'creature');
			tab.el.querySelector<HTMLElement>('[data-key="sort level"]')?.click();
			await settled();
			scrollToEnd(tab, 'entries');
			break;
		}
		case 'entry-end':
		case 'read-end':
			await tab.open({ entry: LONG });
			scrollToEnd(tab, 'page');
			break;
		case 'read':
		case 'read-safe':
			await tab.open({ entry: 'core-rules/ember-lash' });
			break;
		case 'entry-safe':
			await tab.open({ entry: LONG });
			await tab.press('Preview Text');
			break;
		case 'read-homebrew':
			await tab.open({ entry: LONG });
			break;
		case 'modifiers':
			await tab.open({ entry: LONG });
			tab.type('modifier-0-target', 'speeed');
			tab.type('modifier-1-amount', 'might +');
			tab.control('modifier-1-amount').blur();
			break;
		case 'breaks':
			await app.vault.create('Aramil.md', '---\nsheet-layout: Emberfall\n---\n');
			await tab.open({ entry: LONG }, { note: 'Aramil.md', component: 'spells' });
			break;
		case 'conflict':
			await tab.open({ entry: LONG });
			tab.type('field-text', 'You step into any water you know the name of.');
			await change(tab, 'homebrew/my-table.json', (text) =>
				text.replace('40 paces', '60 paces').replace('any water you can see', 'any still water'),
			);
			break;
		case 'gone':
			await tab.open({ entry: LONG });
			tab.type('field-range', '45 paces');
			await change(tab, 'homebrew/my-table.json', (text) => {
				const book = JSON.parse(text) as { entries: Loose[] };
				return JSON.stringify({ ...book, entries: book.entries.filter(({ id }) => id !== 'long-tide-step') });
			});
			break;
		case 'refused':
			await tab.open({ entry: LONG });
			tab.type('field-range', '45 paces');
			await change(tab, 'homebrew/my-table.json', () =>
				JSON.stringify(MY_TABLE, null, '\t').replace('"replaces": "core-rules/tide-step",', '"replaces": "core-rules/tide-step"'),
			);
			await tab.press('Save');
			break;
		case 'focused':
			await tab.open({ entry: LONG });
			tab.type('field-range', '45 paces');
			await settled();
			tab.button('Save').focus();
			break;
		case 'game':
			await tab.open({ entry: 'my-table/salt-oath' });
			await tab.press('Delete');
			await tab.choose('Game settings');
			for (const notice of Array.from(document.querySelectorAll('.notice'))) notice.remove();
			mustShow('Deleted lately');
			break;
		case 'game-read':
			await tab.choose('Game settings');
			break;
		case 'new':
			tab.plugin.settings.ownBooks = [];
			await tab.open({ write: { kind: 'spell', name: 'Moonrise' } });
			break;
		case 'kind':
			await tab.open({ kind: 'spell' });
			await tab.press('Remove Mishap');
			break;
		case 'kind-read':
			await tab.open({ kind: 'spell' });
			break;
		case 'kind-next':
			await tab.open({ kind: 'vow' });
			mustShow('Use it in a layout');
			break;
		case 'kind-add':
			await tab.open({ kind: 'spell' });
			await tab.press('Add field');
			tab.type(`${lastField(tab)}-name`, 'Mishap');
			break;
		case 'kind-new':
		case 'kind-saved':
			await tab.press('Add kind');
			tab.type('name', 'Species');
			if (state === 'kind-saved') await tab.press('Save');
			mustShow('Allow editing');
			break;
		case 'kind-mine':
			await tab.open({ kind: 'spell' });
			tab.type('kind-level-type', 'text');
			await tab.press('Add field');
			tab.type(`${lastField(tab)}-name`, 'Mishap');
			break;
		case 'new-game':
			await tab.choose('New game');
			tab.type('name', 'Lantern court');
			break;
		case 'file-broken':
			await showFile(tab.view, `${EMBERFALL_PATH}/homebrew/night-book.sheetbook`);
			break;
		case 'file-outside':
			await app.vault.create(`${COMPENDIUM_FOLDER}/night-book.sheetbook`, JSON.stringify(MY_TABLE));
			await showFile(tab.view, `${COMPENDIUM_FOLDER}/night-book.sheetbook`);
			break;
		case 'book':
			await showFile(tab.view, `${EMBERFALL_PATH}/homebrew/my-table.json`);
			break;
		case 'file-left-out':
			await showFile(tab.view, `${EMBERFALL_PATH}/homebrew/my-table.json`);
			mustShow('has the same name and is used instead');
			break;
		case 'file-copy':
			await showFile(tab.view, `${EMBERFALL_PATH}/homebrew 1/my-table.json`);
			mustShow('It looks like a copy of homebrew/my-table.json');
			break;
		case 'copies': {
			await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Emberfall 1`);
			await app.vault.create(`${COMPENDIUM_FOLDER}/Emberfall 1/system.json`, JSON.stringify(EMBERFALL_SYSTEM));
			await settled();
			mustShow('so the folder Emberfall 1 is left out');
			tab.el.querySelector<HTMLElement>('[data-key="problems"]')?.click();
		}
	}
	await settled();
}
