/*
 * Four games to try a game's variables on by hand, from the recipe in
 * `docs/features/compendium-variables.md` § The vault fixture, and the command that
 * writes them into the throwaway vault:
 *
 *     node vault-check/compendium-variables-fixture.mjs
 *
 * On `compendium-fixture.mjs`'s terms: over nothing already there, and into no
 * vault but the one `SHEETSMITH_TEST_VAULT` names.
 *
 * **Lanternreach holds one of each thing the page of the variables has to show**: names
 * that are used and not listed, a spelling twice in one file and in two files, one that
 * is no name, one in a read-only book, and three things that cannot be read. The other
 * three have no list, no list and no entries, and a list that may not be changed.
 * `checks/compendium-variables.mjs` counts what is in them, so a change here changes
 * that too.
 */

import { buildFixture, isCommand } from './compendium-fixture.mjs';

const HOME = 'Sheetsmith compendiums';
export const NOTE = 'Characters/Wick.md';
export const LAYOUT = 'Sheetsmith layouts/Lantern workshop.sheetsmith';

/** Each game, with which of it the user may edit once a check has marked it. */
export const LANTERN = { id: 'lanternreach', name: 'Lanternreach', folder: `${HOME}/Lanternreach` };
export const HARBOR = { id: 'quiet-harbor', name: 'Quiet Harbor', folder: `${HOME}/Quiet Harbor` };
export const ORCHARD = { id: 'far-orchard', name: 'Far Orchard', folder: `${HOME}/Far Orchard` };
export const SKERRY = { id: 'bare-skerry', name: 'Bare Skerry', folder: `${HOME}/Bare Skerry` };
export const GAMES = [LANTERN, HARBOR, ORCHARD, SKERRY];
export const OWN_GAMES = [LANTERN, HARBOR, SKERRY].map(({ id }) => id);
export const OWN_BOOKS = [`${LANTERN.id}/my-lantern`, `${ORCHARD.id}/my-orchard`];

/** Its one number that a program would write another way is `2.50`. */
const text = (value) => `${JSON.stringify(value, null, '\t').replace(/"weight": 2\.5\b/g, '"weight": 2.50')}\n`;

const CHARM = { id: 'charm', name: 'Charm', fields: [{ id: 'text', name: 'Text', type: 'prose' }] };
const GEAR = { id: 'gear', name: 'Gear', fields: [{ id: 'worn', name: 'Worn', type: 'toggle' }, { id: 'text', name: 'Text', type: 'prose' }] };

const entry = (kind, name, said, changes, more = {}) => ({
	id: name.toLowerCase().replace(/ /g, '-'),
	kind,
	name,
	...more,
	fields: { text: said },
	modifiers: changes.map((change) => ({ change, applies: 'always' })),
});
const game = ({ id, name }, kinds, more = {}) => text({ system: { id, name }, kinds, ...more });
const book = (id, name, entries, more = {}) => text({ book: { id, name }, ...more, entries });

const LANTERN_FILES = {
	'system.sheetbook': game(LANTERN, [CHARM, GEAR], {
		variables: [
			{ id: 'hp', name: 'Health', also: ['Life'] },
			{ id: 'armor', name: 'Armor', also: ['AR'], heading: 'Defense' },
			{ id: 'echo', name: 'Echo', heading: 'Defense', weight: 2.5 },
			{ id: 'might', name: 'Might', heading: 'Abilities' },
			{ id: '@saves', name: 'All saves', heading: 'defense' },
			{ id: 'armor', name: 'Second armor' },
			{ id: 'cold ward', name: 'Cold ward' },
		],
		lamplighters: { count: 3 },
	}),
	'core-rules.sheetbook': book(
		'core-rules',
		'Core rules',
		[
			entry('charm', 'Ember ward', 'A ring of warm light keeps the cold off.', ['armor += 1']),
			entry('gear', 'Hide coat', 'It smells of the river it was cured in.', ['armor += mod.might when worn']),
			entry('gear', 'Ox belt', 'Whoever wears it is asked to help with the cart.', ['might.value += 1']),
			entry('charm', 'Stone draught', 'It tastes of gravel and settles slowly.', ['hp.max += 5']),
			entry('charm', 'Bell of calm', 'One note, and the room remembers its manners.', ['@saves, @skills += 1']),
			entry('charm', 'Tall tale', 'It grows by a foot at every telling.', ['Armor += 1', 'renown += 1']),
			entry('charm', 'Cracked charm', 'Nobody can read what is left of the words.', ['armor plus 2']),
		],
		{ variables: [{ id: 'lull', name: 'Lull' }] },
	),
	'homebrew/my-lantern.sheetbook': book(
		'my-lantern',
		'My lantern',
		[entry('charm', 'Ember ward', 'As Ember ward, and it smells of oranges.', ['armor += 2'], { replaces: 'core-rules/ember-ward' })],
		{ variables: [{ id: 'might', name: 'Brawn' }] },
	),
	'broken.sheetbook': '{\n\t"book": {\n\t\t"id": "torn-pages",\n\t\t"name": "Torn pa',
};

const HARBOR_FILES = {
	'system.sheetbook': game(HARBOR, [CHARM]),
	'harbor-notes.sheetbook': book('harbor-notes', 'Harbor notes', [
		entry('charm', 'Tide glass', 'It fills by itself twice a day.', ['tide += 1']),
		entry('charm', 'Keel song', 'Sung low, so that the boat hears it first.', ['keel += tide']),
		entry('charm', 'Shore leave', 'Everyone aboard sleeps well for one night.', ['@crew += 1']),
	]),
};

const ORCHARD_FILES = {
	'system.sheetbook': game(ORCHARD, [CHARM], { variables: [{ id: 'bloom', name: 'Bloom' }, { id: 'root', name: 'Root' }] }),
	'orchard-almanac.sheetbook': book('orchard-almanac', 'Orchard almanac', [entry('charm', 'Early thaw', 'The trees talk of nothing else.', ['sap += 1'])]),
	'homebrew/my-orchard.sheetbook': book('my-orchard', 'My orchard', []),
};

/** Its two values that a line matches, one that none does, and a list to pick charms into. */
const LAYOUT_HELD = {
	name: 'Lantern workshop',
	columns: 12,
	compendium: { system: LANTERN.id, names: { armor: 'armor_total', might: 'abilities.MIGHT' } },
	components: [
		{ id: 'abilities', type: 'card-set', label: 'Abilities', position: { col: 1, row: 1, width: 4, height: 2 }, entries: [{ key: 'MIGHT', name: 'Might' }] },
		{ id: 'armor_total', type: 'card', label: 'Armor', position: { col: 5, row: 1, width: 4, height: 2 }, derived: '10 + mod.self' },
		{ id: 'health', type: 'card', label: 'Health', position: { col: 9, row: 1, width: 4, height: 2 }, derived: '20 + mod.self' },
		{
			id: 'charms',
			type: 'record-set',
			label: 'Charms',
			position: { col: 1, row: 3, width: 12, height: 6 },
			recordName: 'Charm',
			compendiumKind: 'charm',
			compendiumBody: '{text}',
			fields: [
				{ key: 'Active', type: 'toggle', whileOn: true },
				{ key: 'Modifiers', type: 'modifier' },
			],
		},
	],
};

const CHARACTER = `---
sheet-layout: Lantern workshop
---

## Abilities

\`\`\`sheet
MIGHT: 3
\`\`\`

## Charms
`;

const inFolder = ({ folder }, files) => Object.fromEntries(Object.entries(files).map(([file, held]) => [`${folder}/${file}`, held]));

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	return {
		...inFolder(LANTERN, LANTERN_FILES),
		...inFolder(HARBOR, HARBOR_FILES),
		...inFolder(ORCHARD, ORCHARD_FILES),
		...inFolder(SKERRY, { 'system.sheetbook': game(SKERRY, [CHARM]) }),
		[LAYOUT]: text(LAYOUT_HELD),
		[NOTE]: CHARACTER,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
