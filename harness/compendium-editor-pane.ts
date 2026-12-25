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
import { settled } from '../src/test/emberfall-vault';

/**
 * `entry` (an entry of the user's book, with what the original says), `list` (the
 * list alone, on a narrow tab), `read` (somebody else's), `read-homebrew` (the
 * same, in the folder for the user's own), `modifiers`, `breaks` (line breaks in a
 * name, a text and a list, and the way back to a sheet), `conflict` and `gone`
 * (the file changed under typed text), `refused` (a save that could not go in),
 * `empty` (no game), `focused` (Save, with the keyboard on it), `game`, and `new`
 * (an entry in a book not made yet).
 */
export const COMPENDIUM_EDITOR_STATES = [
	'entry',
	'list',
	'read',
	'read-homebrew',
	'modifiers',
	'breaks',
	'conflict',
	'gone',
	'refused',
	'empty',
	'focused',
	'game',
	'new',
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
	return EMBERFALL_FILES;
}

async function change(tab: EditorTab, path: string, edit: (text: string) => string): Promise<void> {
	await tab.app.vault.modify(tab.file(path), edit(await tab.text(path)));
	await settled();
}

export async function renderCompendiumEditorPane(into: HTMLElement, state: CompendiumEditorState): Promise<void> {
	const tab = await openEditorTab({
		into,
		files: state === 'empty' ? null : filesOf(state),
		own: state === 'read-homebrew' ? [] : ['emberfall/my-table'],
	});
	const { app } = tab;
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
			await tab.open({ entry: 'core-rules/ember-lash' });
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
			await tab.press(`${EMBERFALL_SYSTEM.system.name}: books and deleted entries`);
			for (const notice of Array.from(document.querySelectorAll('.notice'))) notice.remove();
			break;
		case 'new':
			tab.plugin.settings.ownBooks = [];
			await tab.open({ write: { kind: 'spell', name: 'Moonrise' } });
	}
	await settled();
}
