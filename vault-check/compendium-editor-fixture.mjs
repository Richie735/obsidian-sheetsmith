/*
 * The compendium editor check's vault fixture, from the recipe in
 * `docs/features/compendium-entry-editor.md` § The vault fixture, and the
 * command that writes it into the throwaway vault:
 *
 *     node vault-check/compendium-editor-fixture.mjs
 *
 * A folder of its own beside `compendium-fixture.mjs`'s, whose documented files
 * and whose rules it takes: it writes over nothing, and into no vault but the one
 * `SHEETSMITH_TEST_VAULT` names.
 *
 * **Two of its files are their bytes**, since what is checked is what the editor
 * does with them: one saved as Latin-1, and one that starts with a byte order
 * mark.
 */

import { buildFixture, documented, isCommand, record } from './compendium-fixture.mjs';

export const NOTE = 'Characters/Compendium workshop.md';
export const LAYOUT = 'Sheetsmith layouts/Compendium workshop.sheetsmith';
export const SYSTEM = 'emberfall-workshop';
export const FOLDER = 'Sheetsmith compendiums/Emberfall workshop';
export const SYSTEM_JSON = `${FOLDER}/system.json`;
export const CORE_RULES = `${FOLDER}/core-rules.json`;
export const MY_TABLE = `${FOLDER}/homebrew/my-table.json`;
export const MORE = `${FOLDER}/homebrew/my-table-more.json`;
export const LATIN = `${FOLDER}/homebrew/latin.json`;
export const MARKED = `${FOLDER}/homebrew/marked.json`;
export const NO_LIST = `${FOLDER}/homebrew/no-list.json`;
export const BROKEN = `${FOLDER}/homebrew/broken.json`;

/** The game one check makes, which no fixture holds. */
const MADE_FOLDER = 'Sheetsmith compendiums/Lantern court';
export const MADE = {
	id: 'lantern-court',
	name: 'Lantern court',
	folder: MADE_FOLDER,
	system: `${MADE_FOLDER}/system.sheetbook`,
	book: `${MADE_FOLDER}/homebrew/homebrew.sheetbook`,
};

/** The books the checks say are the user's. */
export const OWN = ['my-table', 'latin', 'marked', 'no-list'];

const CHARACTER = `---
sheet-layout: Compendium workshop
---

## Abilities

\`\`\`sheet
MIG: 6
\`\`\`

## Spells

${record(
	'Tide step, the long way',
	['Level: 2', 'Casting time: 1 action', 'Range: 40 paces', 'Compendium entry: my-table/long-tide-step'],
	'You step into any water you can see and out of any other.',
)}
## Knacks

${record('Salt oath', ['Rank: 2', 'Compendium entry: my-table/salt-oath'], 'You keep a promise made at sea, and it keeps you.')}`;

/** One text for another that is there once, or it is not the recipe's file. */
function swap(text, from, to) {
	if (text.split(from).length !== 2) throw new Error(`docs/features/compendium.md no longer holds ${from} once.`);
	return text.replace(from, to);
}

/** A book holding one entry. */
const book = (id, name, entry) => `${JSON.stringify({ book: { id, name }, entries: [entry] }, null, '\t')}\n`;

const knack = (id, name) => ({ id, kind: 'knack', name, fields: { rank: 1, text: 'You keep your word.' } });

/** Every fixture file by its vault path, as text or as bytes. */
export function fixtureFiles() {
	const { system, core, revised, table, layout } = documented();
	layout.name = 'Compendium workshop';
	layout.compendium.system = SYSTEM;
	const long = [
		['"level": 2,', '"level": 2.0,'],
		['"range": "40 paces",', '"range": "40 paces",\n        "mood": "grim",'],
		['"replaces": "core-rules/tide-step",', '"replaces": "core-rules/tide-step",\n      "page": 12,'],
	].reduce((text, [from, to]) => swap(text, from, to), table);
	const more = book('my-table', 'My table', knack('glass-oath', 'Glass oath'));
	const latin = book('latin', 'Latin', { id: 'eclat', kind: 'spell', name: 'Éclat', fields: { level: 1 } });
	return {
		[SYSTEM_JSON]: swap(system, '{ "id": "emberfall", "name": "Emberfall" }', `{ "id": "${SYSTEM}", "name": "Emberfall workshop" }`),
		[CORE_RULES]: core,
		[`${FOLDER}/core-revised.json`]: revised,
		[MY_TABLE]: long,
		[MORE]: more.trimEnd().replaceAll('\n', '\r\n'),
		[LATIN]: Buffer.from(latin, 'latin1'),
		[MARKED]: `\uFEFF${book('marked', 'Marked', knack('chalk-oath', 'Chalk oath'))}`,
		[NO_LIST]: '{\n\t"book": { "id": "no-list", "name": "No list" },\n\t"entries": {}\n}\n',
		[BROKEN]: '{ "book":\n',
		[LAYOUT]: `${JSON.stringify(layout, null, '\t')}\n`,
		[NOTE]: CHARACTER,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
