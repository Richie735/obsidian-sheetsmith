/*
 * Renders the compendium editor outside Obsidian
 * (`docs/features/compendium-entry-editor.md`, **Held by the harness**).
 *
 * The genuine tab over a stub vault holding the invented compendium, after
 * `compendium-pane.ts`. Every state is reached as a reader reaches it: an entry
 * opened, a field typed in, a file changed under the form, Save pressed.
 */

import { EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../src/test/compendium-example';
import { EditorTab, openEditorTab } from '../src/test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, settled } from '../src/test/emberfall-vault';
import { STRAY_TEXT } from '../src/test/entry-text-forms';
import { showFile } from '../src/test/workspace';
import { COMPENDIUM_IMPORT_STATES, importSpells, isImportState, mustShow, showImport, withoutGame } from './compendium-import-states';

/**
 * `entry` (an entry of the user's book, with what the original says), `list` (the
 * list alone, on a narrow tab), `read` (somebody else's), `read-homebrew` (the
 * same, in the folder for the user's own), `read-safe` and `entry-safe` (a text that
 * would run code and load from the web, to read and under **Preview**), `modifiers`, `breaks` (line breaks in a
 * name, a text and a list, and the way back to a sheet), `conflict` and `gone`
 * (the file changed under typed text), `refused` (a save that could not go in),
 * `empty` (no game), `focused` (Save, with the keyboard on it), `game` (the user's
 * own, with its name, its kinds and a book that was imported), `new` (an entry in a book not made yet), `kind`
 * (one of somebody else's game that the user's book adds to, with a field removed),
 * `kind-add` (the same kind with a first field being added, which may still go into
 * another book, or into the game once it is marked), `kind-mine` (one of the user's
 * own game, with a type changed and a field added), `new-game`, three of a file
 * selected in the file explorer, `file-broken`, `file-outside` (in no game's folder)
 * and `book` (the list on the one it holds), two of one that is not used,
 * `file-left-out` (another has its name) and `file-copy`, `copies` (the problems
 * list open on a copied book and a copy of the game), and those of an import
 * (`compendium-import-states.ts`).
 */
export const COMPENDIUM_EDITOR_STATES = [
	'entry',
	'list',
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
	'new',
	'kind',
	'kind-add',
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

const LONG = 'my-table/long-tide-step';

/** The example's own book, with one entry changed. */
function myTable(id: string, change: Loose): Loose {
	return { ...MY_TABLE, entries: MY_TABLE.entries.map((one) => (one.id === id ? { ...one, ...change } : one)) };
}

const CORE = EMBERFALL_FILES['core-rules.json'] as { entries: Loose[] };

function filesOf(state: CompendiumEditorState): Readonly<Record<string, unknown>> {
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

async function change(tab: EditorTab, path: string, edit: (text: string) => string): Promise<void> {
	await tab.app.vault.modify(tab.file(path), edit(await tab.text(path)));
	await settled();
}

export async function renderCompendiumEditorPane(into: HTMLElement, state: CompendiumEditorState): Promise<void> {
	const tab = await openEditorTab({
		into,
		files: state === 'empty' || withoutGame(state) ? null : filesOf(state),
		own: state === 'read-homebrew' ? [] : ['emberfall/my-table'],
		games: state === 'game' || state === 'kind-mine' ? ['emberfall'] : [],
	});
	const { app } = tab;
	if (isImportState(state)) {
		await showImport(tab, state);
		return;
	}
	switch (state) {
		case 'entry':
		case 'list': {
			await tab.open({ entry: 'my-table/salt-oath' });
			tab.type('field-rank', '3');
			await tab.open({ entry: LONG });
			tab.type('field-range', '45 paces');
			tab.type('field-level', '3');
			await settled();
			if (state === 'list') await tab.press('Back to the list');
			break;
		}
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
			await importSpells(tab);
			await tab.open({ entry: 'my-table/salt-oath' });
			await tab.press('Delete');
			await tab.press(`${EMBERFALL_SYSTEM.system.name}: kinds and books`);
			for (const notice of Array.from(document.querySelectorAll('.notice'))) notice.remove();
			mustShow('From emberfall-spells.json');
			break;
		case 'new':
			tab.plugin.settings.ownBooks = [];
			await tab.open({ write: { kind: 'spell', name: 'Moonrise' } });
			break;
		case 'kind':
			await tab.open({ kind: 'spell' });
			await tab.press('Remove Mishap');
			break;
		case 'kind-add':
			await tab.open({ kind: 'spell' });
			await tab.press('Add field');
			tab.type(`${lastField(tab)}-name`, 'Mishap');
			break;
		case 'kind-mine':
			await tab.open({ kind: 'spell' });
			tab.type('kind-level-type', 'text');
			await tab.press('Add field');
			tab.type(`${lastField(tab)}-name`, 'Mishap');
			break;
		case 'new-game':
			await tab.press('New game');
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
