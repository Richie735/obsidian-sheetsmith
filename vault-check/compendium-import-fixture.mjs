/*
 * The import check's vault fixture, from the recipe in
 * `docs/features/compendium-import.md` § The vault fixture, and the command that
 * writes it into the throwaway vault:
 *
 *     node vault-check/compendium-import-fixture.mjs
 *
 * **The source files are the tests' own invented lists**
 * (`src/test/fixtures/emberfall-import.json`), so what the tests hold and what the
 * app is checked with are one text. The game they go into is not here: the check
 * makes it, which is what is checked, and takes it away again.
 *
 * It writes over nothing, by `compendium-fixture.mjs`'s own rule.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { buildFixture, documented, isCommand } from './compendium-fixture.mjs';

export const NOTE = 'Characters/Import workshop.md';
export const LAYOUT = 'Sheetsmith layouts/Import workshop.sheetsmith';

/** The files to import, in a folder no compendium is in. */
const SOURCES = 'Import sources';
export const FIRST = `${SOURCES}/emberfall-spells.json`;
export const NEXT = `${SOURCES}/emberfall-spells-2.json`;
export const EDITION = `${SOURCES}/emberfall-second-edition.json`;
export const ALL = `${SOURCES}/emberfall-all.json`;
export const TREE = `${SOURCES}/emberfall-tree.json`;

/** The game the checks make by importing, which no fixture holds. */
const MADE_FOLDER = 'Sheetsmith compendiums/Import workshop';
export const MADE = {
	id: 'import-workshop',
	name: 'Import workshop',
	folder: MADE_FOLDER,
	system: `${MADE_FOLDER}/system.sheetbook`,
	book: `${MADE_FOLDER}/imported/emberfall-spells.sheetbook`,
	edition: `${MADE_FOLDER}/imported/emberfall-second-edition.sheetbook`,
};

const CHARACTER = `---
sheet-layout: Import workshop
---

## Abilities

\`\`\`sheet
MIG: 6
\`\`\`

## Spells
`;

/** A list as most files lay one out, with a price spelled `2.50`. */
const text = (value) => `${JSON.stringify(value, null, 2).replace(/"price": 2\.5(?=,)/g, '"price": 2.50')}\n`;

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	const lists = JSON.parse(readFileSync(fileURLToPath(new URL('../src/test/fixtures/emberfall-import.json', import.meta.url)), 'utf8'));
	const { layout } = documented();
	layout.name = 'Import workshop';
	layout.compendium.system = MADE.id;
	layout.components = layout.components
		.filter(({ compendiumKind }) => compendiumKind !== 'knack')
		.map((one) =>
			one.compendiumKind !== 'spell'
				? one
				: {
						...one,
						compendiumBody: '*{school}*',
						fields: [
							{ key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second', 'Third'], from: 'level' },
							{ key: 'Casting time', type: 'text', from: 'casting-time' },
							{ key: 'Modifiers', type: 'modifier' },
						],
					},
		);
	return {
		[FIRST]: `\uFEFF${text(lists.first)}`,
		[NEXT]: text(lists.next),
		[EDITION]: text(lists.edition),
		[ALL]: text(lists.all),
		[TREE]: text(lists.tree),
		[LAYOUT]: `${JSON.stringify(layout, null, '\t')}\n`,
		[NOTE]: CHARACTER,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
