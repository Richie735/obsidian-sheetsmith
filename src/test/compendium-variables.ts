/*
 * An invented game that lists variables, and the few presses the tests of their pages
 * share (`docs/features/compendium-variables.md`). It is the vault fixture's own
 * Lanternreach in the folder the tab's helpers open.
 */

import { EditorTab, openEditorTab } from './compendium-editor-tab';
import { settled } from './emberfall-vault';

const KINDS = [{ id: 'charm', name: 'Charm', fields: [] }, { id: 'gear', name: 'Gear', fields: [{ id: 'worn', name: 'Worn', type: 'toggle' }] }];

/** A game's own file with these variables, or with no list at all. Its last key is one nothing knows. */
export function gameWith(variables?: unknown): string {
	const system = { system: { id: 'emberfall', name: 'Emberfall' }, kinds: KINDS, ...(variables === undefined ? {} : { variables }), note: 2.5 };
	return `${JSON.stringify(system, null, '\t').replace(/\b2\.5\b/g, '2.50')}\n`;
}

export const using = (name: string, ...changes: readonly string[]): Record<string, unknown> => ({
	id: name.toLowerCase().replace(/ /g, '-'),
	kind: 'charm',
	name,
	...(changes.length === 0 ? {} : { modifiers: changes.map((change) => ({ change, applies: 'always' })) }),
});

export const bookWith = (id: string, name: string, entries: readonly unknown[], variables?: readonly unknown[]): Record<string, unknown> => ({
	book: { id, name },
	...(variables === undefined ? {} : { variables }),
	entries,
});

export const LISTED = [
	{ id: 'hp', name: 'Health', also: ['Life'] },
	{ id: 'armor', name: 'Armor', also: ['AR'], heading: 'Defense' },
	{ id: 'echo', name: 'Echo', heading: 'Defense', weight: 2.5 },
	{ id: 'might', name: 'Might', heading: 'Abilities' },
	{ id: '@saves', name: 'All saves', heading: 'defense' },
];

/** Six variables used, four names that are not listed, a file and a modifier that cannot be read. */
export const LANTERN = {
	'system.sheetbook': gameWith([...LISTED, { id: 'armor', name: 'Second armor' }, { id: 'cold ward', name: 'Cold ward' }]),
	'core-rules.sheetbook': bookWith('core-rules', 'Core rules', [
		using('Ember ward', 'armor += 1'),
		using('Hide coat', 'armor += mod.might when worn'),
		using('Ox belt', 'might.value += 1'),
		using('Stone draught', 'hp.max += 5'),
		using('Bell of calm', '@saves, @skills += 1'),
		using('Tall tale', 'Armor += 1', 'renown += 1'),
		using('Cracked charm', 'armor plus 2'),
	], [{ id: 'lull', name: 'Lull' }]),
	'homebrew/my-lantern.sheetbook': bookWith('my-lantern', 'My lantern', [{ ...using('Ember ward', 'armor += 2'), replaces: 'core-rules/ember-ward' }], [{ id: 'might', name: 'Brawn' }]),
	'broken.sheetbook': '{ "book": { "id": "torn"',
};

/** The tab on the page of the variables, of a game that is the user's unless told. */
export async function variablesTab(more: Parameters<typeof openEditorTab>[0] = {}): Promise<EditorTab> {
	const tab = await openEditorTab({ files: LANTERN, own: ['emberfall/my-lantern'], games: ['emberfall'], ...more });
	tab.el.querySelector<HTMLElement>('[data-key="variables"]')?.click();
	await settled();
	return tab;
}

/** Press what has a key on the page. */
export async function pressKey({ page }: Pick<EditorTab, 'page'>, key: string): Promise<void> {
	const found = page().querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
	if (found === null) throw new Error(`nothing is "${key}"`);
	found.focus();
	found.click();
	await settled();
}

/** Each row of the table with what its cells say, and each heading by itself. */
export const variableRows = ({ page }: Pick<EditorTab, 'page'>): string[][] =>
	Array.from(page().querySelectorAll('tbody tr'), (row) => Array.from(row.children, (cell) => (cell.querySelector('button') ?? cell).textContent ?? ''));

/** The words of every button of the page in the accent. */
export const mainButtons = ({ page }: Pick<EditorTab, 'page'>): string[] => Array.from(page().querySelectorAll('.mod-cta'), (one) => one.getAttribute('aria-label') ?? one.textContent ?? '');
