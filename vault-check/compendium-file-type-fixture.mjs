/*
 * The file type check's vault fixture, from the recipe in
 * `docs/features/compendium-file-type.md` § The vault fixture, and the command that
 * writes it into the throwaway vault:
 *
 *     node vault-check/compendium-file-type-fixture.mjs
 *
 * **It is a character and its layout, and no compendium**: the check makes its game
 * in the editor, which is part of what is checked, and takes it away again. So what
 * the check copies, renames, converts and deletes is never a file the vault had.
 *
 * It writes over nothing, by `compendium-fixture.mjs`'s own rule.
 */

import { buildFixture, documented, isCommand, record } from './compendium-fixture.mjs';

export const NOTE = 'Characters/File type workshop.md';
export const LAYOUT = 'Sheetsmith layouts/File type workshop.sheetsmith';

const ROOT = 'Sheetsmith compendiums';
const FOLDER = `${ROOT}/File type workshop`;
const COPY = `${FOLDER} 1`;
/** A copy that was given a name of its own, which comes before the original's by path. */
const BACKUP = `${ROOT}/Backup`;
/** What the game's folder holds when it is copied. */
const HOLDS = ['system.sheetbook', 'homebrew/homebrew.sheetbook', 'homebrew/homebrew 1.sheetbook', 'homebrew/by-hand.json'];

/** The game the checks make, which no fixture holds, and every place a file of it is moved or copied to. */
export const MADE = {
	id: 'file-type-workshop',
	name: 'File type workshop',
	folder: FOLDER,
	system: `${FOLDER}/system.sheetbook`,
	/** The game's own file under a name nothing looks for. */
	systemAway: `${FOLDER}/system-old.sheetbook`,
	book: `${FOLDER}/homebrew/homebrew.sheetbook`,
	bookCopy: `${FOLDER}/homebrew/homebrew 1.sheetbook`,
	bookRenamed: `${FOLDER}/homebrew/table.sheetbook`,
	bookMoved: `${FOLDER}/table.sheetbook`,
	/** A book written by hand, whose ending Obsidian does not list. */
	hand: `${FOLDER}/homebrew/by-hand.json`,
	imported: `${FOLDER}/imported/sparks.sheetbook`,
	importedRenamed: `${FOLDER}/imported/embers.sheetbook`,
	copy: COPY,
	copied: HOLDS.map((file) => `${COPY}/${file}`),
	backup: BACKUP,
	backedUp: HOLDS.map((file) => `${BACKUP}/${file}`),
};

/** A note that links to the book, which is there only while its link is pressed. */
export const LINKS = 'Characters/File type links.md';
export const LINKS_TEXT = `[[${MADE.book}|The homebrew book]]\n`;

/** Four more spells for the book, so a copy of it shares enough to be told by what it holds. */
export const MORE_SPELLS = ['Moth lamp', 'Tin bell', 'Salt ring', 'Cork boat'].map((name) => ({
	id: name.toLowerCase().replace(' ', '-'),
	kind: 'spell',
	name,
	fields: { range: '5 paces' },
}));

/** What the check writes at `MADE.hand`. */
export const BY_HAND = `${JSON.stringify(
	{ book: { id: 'by-hand', name: 'By hand' }, entries: [{ id: 'reed-whistle', kind: 'spell', name: 'Reed whistle', fields: { range: '10 paces' } }] },
	null,
	2,
)}\n`;

/* --- The convert command -------------------------------------------------------- */

/** The folder the convert command is run in: outside the vault's own compendiums, and there only while it runs. */
const APART = 'File type convert';
const inGame = (file) => `File type workshop/${file}`;
const held = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const lantern = { id: 'paper-lantern', kind: 'spell', name: 'Paper lantern', fields: { range: '30 paces' } };

/** What is in it, by path inside it: each file's bytes, and the name it then has. */
const TO_CONVERT = {
	[inGame('system.json')]: {
		bytes: held({ system: { id: MADE.id, name: MADE.name }, kinds: [{ id: 'spell', name: 'Spell', fields: [{ id: 'range', name: 'Range', type: 'text' }] }] }),
		then: inGame('system.sheetbook'),
	},
	[inGame('homebrew/homebrew.json')]: { bytes: held({ book: { id: 'homebrew', name: 'Homebrew' }, entries: [lantern] }), then: inGame('homebrew/homebrew.sheetbook') },
	// A name both endings have.
	[inGame('homebrew/table.json')]: { bytes: held({ book: { id: 'table', name: 'Old table' }, entries: [] }) },
	[inGame('homebrew/table.sheetbook')]: { bytes: held({ book: { id: 'table', name: 'Table' }, entries: [] }) },
	// Another tool's.
	[inGame('homebrew/shopping.json')]: { bytes: held({ lamp_oil: 2, rope: 1 }) },
};
const apart = (file) => `${APART}/${file}`;

export const CONVERT = {
	folder: APART,
	/** Its folders, the innermost first. */
	folders: [inGame('homebrew'), 'File type workshop'].map(apart).concat(APART),
	before: Object.entries(TO_CONVERT).map(([file, { bytes }]) => [apart(file), bytes]),
	after: Object.entries(TO_CONVERT).map(([file, { bytes, then = file }]) => [apart(then), bytes]),
	said:
		'Converted 2 compendium files to .sheetbook. ' +
		`Skipped 1, because a .sheetbook file already has its name: ${inGame('homebrew/table.json')}. ` +
		`Left 1 that Sheetsmith cannot read as a compendium file: ${inGame('homebrew/shopping.json')}.`,
};
/** The vault's own compendium folder, which the command is kept out of. */
export const OWN_FOLDER = ROOT;

/** A file to import, and a newer copy of it with one range changed. */
export const IMPORTED = 'sparks.json';
const sparks = (range) =>
	Buffer.from(
		JSON.stringify(
			[
				{ index: 'ember-kite', name: 'Ember kite', range },
				{ index: 'tin-comet', name: 'Tin comet', range: '15 paces' },
				{ index: 'wick-dance', name: 'Wick dance', range: '5 paces' },
			],
			null,
			2,
		),
	);
export const FIRST = sparks('20 paces');
export const NEXT = sparks('25 paces');

const CHARACTER = `---
sheet-layout: File type workshop
---

## Abilities

\`\`\`sheet
MIG: 6
\`\`\`

## Spells

${record('Paper lantern', ['Range: 30 paces', 'Compendium entry: homebrew/paper-lantern'], 'It floats where you set it down.')}`;

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	const { layout } = documented();
	layout.name = 'File type workshop';
	layout.compendium.system = MADE.id;
	layout.components = layout.components
		.filter(({ compendiumKind }) => compendiumKind !== 'knack')
		.map((one) => (one.compendiumKind !== 'spell' ? one : { ...one, compendiumBody: undefined, fields: [{ key: 'Range', type: 'text', from: 'range' }] }));
	return {
		[LAYOUT]: `${JSON.stringify(layout, null, '\t')}\n`,
		[NOTE]: CHARACTER,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
