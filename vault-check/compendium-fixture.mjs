/*
 * The compendium check's vault fixture, from the recipe in
 * `docs/features/compendium.md` § The vault fixture, and the command that
 * writes it into the throwaway vault:
 *
 *     node vault-check/compendium-fixture.mjs
 *
 * **The compendium's files are the feature doc's own code blocks**, read out of
 * it, so what a reader is shown and what the app is checked with are one text.
 *
 * **It writes nothing over anything.** Where one path is already taken it says
 * which and writes none, and it refuses any vault but the one
 * `SHEETSMITH_TEST_VAULT` names, by the runner's own test of a dev vault.
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { identityProblem } from './vault-guard.mjs';

const REPOSITORY = join(dirname(fileURLToPath(import.meta.url)), '..');

export const NOTE = 'Characters/Compendium.md';
export const LAYOUT = 'Sheetsmith layouts/Compendium variations.sheetsmith';
export const FOLDER = 'Sheetsmith compendiums/Emberfall';
export const CORE_RULES = `${FOLDER}/core-rules.json`;

/** A record's block and text, as the note holds one. */
export const record = (name, lines, body) => `### ${name}\n\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n\n${body}\n`;

const EMBER = ['Level: 0', 'Casting time: 1 action', 'Range: Near'];

/** The spells the character starts with, in the note's order. */
const HELD = [
	// Typed by hand, so it is tied to nothing and the picker never marks it.
	record('Ember lash', EMBER, 'My own words, typed by hand.'),
	record(
		'Ember lash',
		[...EMBER, 'Compendium entry: core-rules/ember-lash'],
		'A whip of sparks strikes one foe you can see.\n\n*Ash*',
	),
	record('Lost charm', ['Level: 1', 'Compendium entry: core-rules/gone'], 'Nobody remembers where this came from.'),
	record(
		'Tide step',
		['Level: 2', 'Casting time: 1 action', 'Range: 10 paces', 'Compendium entry: core-rules/tide-step'],
		'You step into water and out of other water nearby.',
	),
	// Its tie above its last field, which the file format allows anywhere.
	record(
		'Long shadow',
		['Level: 2', 'Compendium entry: my-table/long-tide-step', 'Range: 40 paces'],
		'You step into any water you can see and out of any other.',
	),
];

const CHARACTER = `---
sheet-layout: Compendium variations
---

## Abilities

\`\`\`sheet
MIG: 6
\`\`\`

## Spells

${HELD.join('\n')}`;

/** What picking Cinder lash and Lantern ward together adds to the end of the note. */
export const TWO_PICKS = `
${record(
	'Cinder lash',
	[...EMBER, 'Compendium entry: core-revised/cinder-lash'],
	'A whip of cinders strikes one foe and clings.\n\n*Ash*',
)}
${record(
	'Lantern ward',
	[
		'Level: 1',
		'Casting time: 1 reaction',
		'Range: Self',
		'Modifiers: armor_class += 3 as ward when Active',
		'Compendium entry: core-revised/lantern-ward',
	],
	'Warm light flares as a blow lands.\n\n*Ash, Tide*',
)}`;

/** The feature doc's own examples: the compendium's files as text, and the layout as data. */
export function documented() {
	const doc = readFileSync(join(REPOSITORY, 'docs', 'features', 'compendium.md'), 'utf8');
	const blocks = [...doc.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(([, text]) => text);
	const files = blocks.filter((text) => /^\{\s*"(system|book)": \{/.test(text));
	const example = blocks.find((text) => 'components' in JSON.parse(text));
	if (files.length !== 4 || example === undefined) {
		throw new Error('docs/features/compendium.md does not hold the four files and the layout the fixture is built from.');
	}
	const [system, core, revised, table] = files;
	return { system, core, revised, table, layout: JSON.parse(example) };
}

/** Every fixture file by its vault path: the recipe's, in the order it lists them. */
export function fixtureFiles() {
	const { system, core, revised, table, layout } = documented();
	layout.name = 'Compendium variations';
	layout.components.push({
		id: 'loose_spells',
		type: 'record-set',
		label: 'Loose spells',
		position: { col: 1, row: 13, width: 12, height: 4 },
		recordName: 'Spell',
		compendiumKind: 'spell',
		fields: [{ key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second'], from: 'level' }],
	});
	return {
		[`${FOLDER}/system.json`]: system,
		[CORE_RULES]: core,
		[`${FOLDER}/core-revised.json`]: revised,
		[`${FOLDER}/homebrew/my-table.json`]: table,
		[`${FOLDER}/broken.json`]: '{ "book":\n',
		[LAYOUT]: `${JSON.stringify(layout, null, '\t')}\n`,
		[NOTE]: CHARACTER,
	};
}

/**
 * A fixture's path as the vault has it. Every recipe's compendium files end in
 * `.json`, and **Convert JSON compendium files**, run by the vault's owner, gives
 * them the plugin's own ending: they are then the same files at another name.
 */
export function inVault(path, vault = process.env.SHEETSMITH_TEST_VAULT) {
	const converted = path.replace(/\.json$/, '.sheetbook');
	return vault && !existsSync(join(vault, path)) && existsSync(join(vault, converted)) ? converted : path;
}

/** The fixture's paths already taken in the vault. */
export const taken = (vault, files) => Object.keys(files).filter((path) => existsSync(join(vault, path)));

/** Write every file, or throw having written none. */
export function writeFixture(vault, files) {
	const found = taken(vault, files);
	if (found.length > 0) throw new Error(`Nothing was written, since these are already in the vault:\n  ${found.join('\n  ')}`);
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(vault, path)), { recursive: true });
		writeFileSync(join(vault, path), text, { flag: 'wx' });
	}
	return Object.keys(files);
}

/** Write a fixture into the vault `SHEETSMITH_TEST_VAULT` names, or say why not. Its exit code. */
export function buildFixture(files) {
	const vault = process.env.SHEETSMITH_TEST_VAULT;
	const problem =
		vault === undefined || vault === ''
			? 'SHEETSMITH_TEST_VAULT is unset. Set it to the absolute path of the throwaway test vault.'
			: identityProblem({ vault, appBasePath: vault, repository: REPOSITORY });
	if (problem !== null) {
		process.stdout.write(`REFUSED ${problem}\n`);
		return 2;
	}
	try {
		for (const path of writeFixture(vault, files)) process.stdout.write(`wrote ${path}\n`);
		return 0;
	} catch (error) {
		process.stdout.write(`REFUSED ${error.message}\n`);
		return 2;
	}
}

/** Whether a module is the command being run. */
export const isCommand = (url) => process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(url);

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
