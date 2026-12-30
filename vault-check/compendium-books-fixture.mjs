/*
 * A game with twelve books, for the page of a book and that of all of them, from the
 * recipe in `docs/features/compendium-editor-layout.md` § Its vault fixture, and the
 * command that writes it into the throwaway vault:
 *
 *     node vault-check/compendium-books-fixture.mjs
 *
 * On `compendium-fixture.mjs`'s terms: over nothing already there, and into no
 * vault but the one `SHEETSMITH_TEST_VAULT` names.
 *
 * **It holds what Tidewater archive has none of**: more books than are listed, two
 * that an import made, one in two files, and one that another replaces as a whole.
 * `checks/compendium-editor-layout.mjs` counts what is in it, so a change here
 * changes that too.
 */

import { buildFixture, isCommand } from './compendium-fixture.mjs';

export const FOLDER = 'Sheetsmith compendiums/Undertow library';
export const SYSTEM = 'undertow-library';
/** A newer copy of what Gull spells was imported from, in a folder no compendium is in. */
export const SOURCE = 'Undertow sources/gull-spells.json';

/** An id as the editor makes one of a name, for the plain names here. */
const idOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const text = (value) => `${JSON.stringify(value, null, '\t')}\n`;

/* --- The kinds ------------------------------------------------------------------ */

const field = (name, type, filter = true) => ({ id: idOf(name), name, type, ...(filter ? { filter } : {}) });
const kind = (name, ...fields) => ({ id: idOf(name), name, fields: [...fields, field('Text', 'prose', false)] });

const KINDS = [
	kind('Spell', field('Level', 'number'), field('Paths', 'list')),
	kind('Relic', field('Slot', 'text')),
	kind('Feats', field('Tier', 'number')),
	kind('Species', field('Size', 'text')),
	kind('Rumor'),
	kind('Creature', field('Level', 'number')),
	kind('Boat', field('Crew', 'number')),
	kind('Vow', field('Rank', 'number')),
];

/* --- The entries ------------------------------------------------------------------ */

const PATHS = [['Tide'], ['Bell'], ['Tide', 'Bell']];
const SLOTS = ['hand', 'belt', 'pack'];

const entry = (kindId, name, fields, replaces) => ({ id: idOf(name), kind: kindId, name, ...(replaces === undefined ? {} : { replaces }), fields });

/** Every book by its file, made afresh, since what goes round goes round over all of them. */
function booksOf() {
	let spells = 0;
	let relics = 0;
	const spell = (name, level, replaces) => entry('spell', name, { level, paths: PATHS[spells++ % PATHS.length], text: `${name} is sung over open water.` }, replaces);
	const relic = (name, replaces) => entry('relic', name, { slot: SLOTS[relics++ % SLOTS.length], text: `${name} was found below the tide line.` }, replaces);
	const rumor = (name) => entry('rumor', name, { text: `${name}, or so they say on the wharf.` });
	return {
		'almanac.sheetbook': { name: 'Almanac', entries: [spell('Dawn ledger', 0), spell('Moon tally', 1), rumor('Two tides in one day')] },
		'bell-songs.sheetbook': { name: 'Bell songs', entries: [spell('First peal', 1), spell('Last peal', 3)] },
		'core-rules.sheetbook': {
			name: 'Core rules',
			entries: [
				spell('Slow lantern', 1),
				spell('Rope of tide', 2),
				spell('Gull shade', 0),
				spell('Ink veil', 3),
				spell('Low bell', 1),
				spell('Salt door', 2),
				relic('Brass plumb'),
				relic('Reed compass'),
				rumor('The ninth wharf moved'),
			],
		},
		'deep-charts.sheetbook': { id: 'deep-charts', name: 'Deep charts of the outer banks, with soundings', entries: [relic('Long lead'), relic('Wax chart')] },
		'homebrew/empty-shelf.sheetbook': { name: 'Empty shelf', entries: [] },
		'homebrew/house-rules.sheetbook': {
			name: 'House rules',
			entries: [spell('Slow lantern, by hand', 1, 'core-rules/slow-lantern'), spell('Gull call, twice', 2, 'gull-spells/gull-call'), relic('Kitchen sextant')],
		},
		'homebrew/night-notes.sheetbook': { name: 'Night notes', entries: [spell('Candle hush', 0)] },
		'homebrew/night-notes-more.sheetbook': { name: 'Night notes', entries: [rumor('Someone reads the lamp log')] },
		'imported/gull-relics.sheetbook': { name: 'Gull relics', from: 'gull-relics.json', entries: [relic('Feather pin'), relic('Cracked egg'), relic('Wind spoon')] },
		'imported/gull-spells.sheetbook': {
			name: 'Gull spells',
			from: 'gull-spells.json',
			entries: [spell('Gull call', 1), spell('Gull eye', 2), spell('Gull step', 0), spell('Gull wake', 1), spell('Gull wing', 3)],
		},
		'imported/old-spells.sheetbook': { name: 'Old spells', entries: [spell('Eel light', 1), spell('Kelp knot', 2)] },
		'imported/tide-spells.sheetbook': { name: 'Tide spells', updates: 'old-spells', entries: [spell('Eel light', 2), spell('Kelp knot', 3)] },
		'wreck-list.sheetbook': { name: 'Wreck list', entries: [relic('Brass plumb, raised', 'core-rules/brass-plumb')] },
	};
}

/**
 * The sign an import leaves in a book, for a list whose every value is under the id
 * of its field. It leaves out what the book said then, so it counts as changed since.
 */
function importKey(file, entries) {
	const [{ kind: kindId, fields }] = entries;
	const places = Object.keys(fields).map((id) => [id]);
	return { file, list: [], kind: kindId, name: ['name'], id: ['id'], fields: places.map((from) => ({ from, to: from[0] })), keys: [['name'], ['id'], ...places] };
}

/* --- The files --------------------------------------------------------------------- */

const bookText = ({ id, name, updates, from, entries }) =>
	text({
		book: { id: id ?? idOf(name), name, ...(updates === undefined ? {} : { updates }) },
		...(from === undefined ? {} : { import: importKey(from, entries) }),
		entries,
	});

/** The file Gull spells came from, a year on: one more, and one of another level. */
function newer(entries) {
	const records = entries.map(({ id, name, fields }) => ({ id, name, ...fields, ...(name === 'Gull wing' ? { level: 4 } : {}) }));
	return text([...records, { id: 'gull-hour', name: 'Gull hour', level: 2, paths: ['Bell'], text: 'Gull hour is sung over open water.' }]);
}

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	const books = booksOf();
	return {
		[`${FOLDER}/system.sheetbook`]: text({ system: { id: SYSTEM, name: 'Undertow library' }, kinds: KINDS }),
		...Object.fromEntries(Object.entries(books).map(([file, book]) => [`${FOLDER}/${file}`, bookText(book)])),
		[SOURCE]: newer(books['imported/gull-spells.sheetbook'].entries),
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
