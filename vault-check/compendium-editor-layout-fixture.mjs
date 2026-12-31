/*
 * A game to try the compendium editor's layout on by hand, from the recipe in
 * `docs/features/compendium-editor-layout.md` § The vault fixture, and the command
 * that writes it into the throwaway vault:
 *
 *     node vault-check/compendium-editor-layout-fixture.mjs
 *
 * On `compendium-fixture.mjs`'s terms: over nothing already there, and into no
 * vault but the one `SHEETSMITH_TEST_VAULT` names.
 *
 * **It holds one of each thing the table and an entry's page have to show**: a kind
 * whose plural is its name, one with no columns and one with too many, one of four
 * hundred entries and one of none, one with long fields among its short ones, one whose
 * values are longer than their columns, a book replaced in part and one with nothing in it.
 * `checks/compendium-editor-layout.mjs` counts what is in it, so a change here
 * changes that too.
 */

import { buildFixture, isCommand } from './compendium-fixture.mjs';

export const FOLDER = 'Sheetsmith compendiums/Tidewater archive';
export const SYSTEM = 'tidewater-archive';

/** An id as the editor makes one of a name, for the plain names here. */
const idOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const text = (value) => `${JSON.stringify(value, null, '\t')}\n`;

/* --- The kinds ------------------------------------------------------------------ */

const field = (name, type, filter = true) => ({ id: idOf(name), name, type, ...(filter ? { filter } : {}) });
const kind = (name, ...fields) => ({ id: idOf(name), name, fields: [...fields, field('Text', 'prose', false)] });

const KINDS = [
	kind('Spell', field('Level', 'number'), field('Casting time', 'text'), field('Paths', 'list')),
	kind('Species', field('Size', 'text'), field('Speed', 'number'), field('Traits', 'list')),
	kind('Feats', field('Tier', 'number'), field('Needs', 'text')),
	kind('Rumor', field('Source', 'text', false)),
	kind('Relic', field('Rank', 'number'), field('Slot', 'text'), field('Weight', 'number'), field('Attuned', 'toggle'), field('Origin', 'text'), field('Charges', 'number'), field('Tags', 'list')),
	kind('Creature', field('Level', 'number'), field('Habitat', 'text')),
	kind('Vow', field('Rank', 'number')),
	// Ten short fields and two long ones among them, so that a page which groups them shows it.
	{
		id: 'voyage',
		name: 'Voyage',
		fields: [
			field('Season', 'text'),
			field('Log', 'prose', false),
			field('Crew', 'number'),
			field('Ports', 'list'),
			field('Escorted', 'toggle'),
			field('Captain', 'text', false),
			field('Cargo', 'text', false),
			field('Days', 'number', false),
			field('Hull', 'text', false),
			field('Terms', 'text', false),
			field('Flag', 'text', false),
			field('Aftermath', 'prose', false),
		],
	},
	// Six filters with **Book**, and routes and a book whose names are longer than their columns.
	kind('Charter', field('Route', 'text'), field('Season', 'text'), field('Tonnage', 'number'), field('Cargo', 'list'), field('Sealed', 'toggle')),
];

/* --- The entries ------------------------------------------------------------------ */

/** Each entry's values in the order of its kind's fields, with nothing where it has none. */
function entry(kindId, name, values, replaces) {
	const { fields } = KINDS.find(({ id }) => id === kindId);
	return {
		id: idOf(name),
		kind: kindId,
		name,
		...(replaces === undefined ? {} : { replaces }),
		fields: Object.fromEntries(fields.flatMap(({ id }, at) => (values[at] === undefined ? [] : [[id, values[at]]]))),
	};
}

const CORE = [
	entry('spell', 'Foam step', [2, '1 action', ['Tide'], 'You cross open water on the crest of one wave.']),
	entry('spell', 'Gull cry', [0, '1 action', ['Tide', 'Wind'], 'Every gull in earshot repeats one word of yours.']),
	entry('spell', 'Storm glass', [1, '1 minute', ['Wind'], 'A pane of still air shows the weather one hour from now.']),
	entry('species', 'Tidefolk', ['Medium', 30, ['Swims', 'Holds breath'], 'They count the hours by the water and not by the sun.']),
	entry('species', 'Mossback', ['Large', 20, ['Patient'], 'They carry a small garden wherever they go.']),
	entry('species', 'Lanternkin', ['Small', 25, ['Glows', 'Sees in the dark'], 'They dim when they are lying.']),
	entry('feats', 'Steady hands', [1, 'Any craft', 'You spill nothing, whatever the deck does.']),
	entry('feats', 'Loud whisper', [1, 'A good voice', 'One person across a crowded room hears you.']),
	entry('feats', 'Rope sense', [2, 'A year at sea', 'You know by touch how much longer a rope will hold.']),
	entry('feats', 'Salt tongue', [3, 'Loud whisper', 'Sailors take you for one of their own.']),
	entry('rumor', 'The bell rings twice', ['The harbor master', 'On foggy nights the drowned bell answers the one in the tower.']),
	entry('rumor', 'A door under the pier', ['Two mudlarks', 'It is dry inside at low tide and locked at high.']),
	entry('rumor', 'Nobody saw the lamplighter', ['The baker', 'The lamps were lit all the same.']),
	entry('relic', 'Brass tide clock', [2, 'Hand', 4, false, 'The old harbor', 3, ['Brass', 'Clockwork'], 'It is right only by the sea.']),
	entry('relic', 'Moth lantern', [1, 'Hand', 2, true, 'A traveling fair', undefined, ['Light'], 'Moths leave it by day and come home at dusk.']),
	entry('relic', 'Salt compass', [3, 'Neck', 1, true, 'A wreck', 5, ['Travel', 'Salt'], 'It points at the nearest shore.']),
	entry('relic', 'Quiet bell', [4, 'Belt', 3, true, 'The drowned tower', 1, ['Sound'], 'While it rings, nothing else is heard.']),
	entry('relic', 'Drowned key', [2, 'Neck', 1, false, 'Under the pier', 2, ['Salt', 'Iron'], 'It opens any lock that is under water.']),
];

const REVISED = [
	entry('spell', 'Foam step', [2, '1 reaction', ['Tide'], 'You cross open water on one wave, and stay dry.'], 'core-rules/foam-step'),
	entry('spell', 'Gull cry', [0, '1 action', ['Wind'], 'Every gull in earshot repeats one sentence of yours.'], 'core-rules/gull-cry'),
	entry('spell', 'Storm glass', [1, '1 action', ['Wind'], 'A pane of still air shows the weather one day from now.'], 'core-rules/storm-glass'),
	entry('spell', 'Undertow', [3, '1 action', ['Tide'], 'The ground pulls at the feet of everyone near you.']),
	entry('charter', 'Herring run', ['Reedmouth to Gull point', 'Autumn', 40, ['Herring', 'Salt'], true, 'The herring go one way and the salt goes the other.']),
	entry('charter', 'Bell haul', ['Bellwick to Reedmouth', 'Spring', 12, ['Bells'], false, 'Nobody aboard sleeps.']),
	entry('charter', 'Lamp round', ['Gull point, round the outer bank, to Bellwick', 'Winter', 8, ['Oil', 'Wicks', 'Salt'], true, 'Every light on the bank is filled once before the ice.']),
	entry('charter', 'Salt loop', ['Reedmouth', 'Summer', 40, ['Salt'], false, 'It ends at the quay it began at.']),
	entry('charter', 'Fog passage', ['Bellwick to Gull point', 'Autumn', 12, ['Oil'], true, 'The pilot is paid by the hour and is in no hurry.']),
];

const MY_TABLE = [
	entry('spell', 'Foam step, with boots', [2, '1 action', ['Tide'], 'As Foam step, and your boots come too.'], 'core-revised/foam-step'),
	entry('rumor', 'The mayor owns two hats', ['Overheard at my table', 'One of them talks.']),
];

const LOG = `We left on the evening tide with one lamp and no wind. By the second bell we had:

- lost the cook's hat
- found it again
- lost the cook

Gull point came up on the third morning, with a fire on the pier. It is told in [[The night at Gull point]].

At Reedmouth nobody would take our rope until the bell had rung.`;

const AFTERMATH = `The bells of Reedmouth were paid for twice, and nobody has asked for the change.

Two of the crew stayed there. One of them sells lamps.

The boat is still slow.`;

const VOYAGES = [
	entry('voyage', 'Slow boat to Reedmouth', [
		'Autumn', LOG, 4, ['Reedmouth', 'Gull point'], true, 'Ines Marrow', 'Lamp oil', 9, 'Pitch and oak',
		'The crew is paid in salt and lamp oil on the first dry morning after landing, unless the captain has sung on deck, in which case nobody is paid and nobody complains.',
		'A gray heron', AFTERMATH,
	]),
	entry('voyage', 'The lantern run', ['Winter', 'Every lamp was lit, and every one was seen.', 2, ['Gull point'], false, 'Old Tamsin', 'Lanterns', 3, 'Willow', 'Half before, half after.', undefined, 'The pier has been bright since.']),
	entry('voyage', 'Nine days of fog', ['Autumn', 'We steered by the smell of the reeds.', 4, ['Reedmouth'], undefined, 'Bram Sedge', 'Turnips', 9, 'Tarred pine', 'By the day.', 'A white sheet', 'Nobody has eaten a turnip since.']),
	entry('voyage', 'A load of bells', ['Spring', 'They rang at every wave.', 7, ['Bellwick', 'Reedmouth'], true, 'Ines Marrow', 'Eleven bells', 5, 'Pitch and oak', 'By the bell.', 'A gray heron', 'One of the eleven does not ring.']),
	entry('voyage', 'The long way home', ['Summer', 'We turned left where the chart says right.', 11, ['Bellwick', 'Gull point', 'Reedmouth'], false, 'Pell Corran', 'Nothing at all', 40, 'Larch', 'A share each.', 'Two stripes', 'The chart was right.']),
	entry('voyage', 'Back before supper', ['Spring', 'Out with the tide and in with it.', 2, ['Gull point'], false, 'Old Tamsin', 'Letters', 1, 'Willow', 'Supper.', 'A spoon', 'Supper was late.']),
];

const FIRST = ['Ashen', 'Brackish', 'Candlelit', 'Drifting', 'Ebbing', 'Fogbound', 'Gilded', 'Hollow', 'Inkstained', 'Kelpwound', 'Lantern', 'Mossy', 'Ninefold', 'Oaken', 'Pale', 'Quiet', 'Rustling', 'Saltworn', 'Tidal', 'Umber'];
const SECOND = ['adder', 'badger', 'crab', 'dormouse', 'egret', 'ferret', 'grebe', 'heron', 'ibis', 'jackdaw', 'kestrel', 'lamprey', 'marten', 'newt', 'otter', 'pike', 'quail', 'raven', 'stoat', 'toad'];
const HABITATS = ['marsh', 'reef', 'loft', 'quarry', 'orchard', 'cellar', 'dune'];

/** Four hundred, the same each time. A level that would be 9 is left out, so some have none. */
const CREATURES = Array.from({ length: FIRST.length * SECOND.length }, (_, at) => {
	const habitat = HABITATS[at % HABITATS.length];
	const level = at % 10;
	return entry('creature', `${FIRST[Math.floor(at / SECOND.length)]} ${SECOND[at % SECOND.length]}`, [level === 9 ? undefined : level, habitat, `It is seen near the ${habitat} and nowhere else.`]);
});

/* --- The files --------------------------------------------------------------------- */

const book = (name, entries) => text({ book: { id: idOf(name), name }, entries });

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	return {
		[`${FOLDER}/system.sheetbook`]: text({ system: { id: SYSTEM, name: 'Tidewater archive' }, kinds: KINDS }),
		[`${FOLDER}/core-rules.sheetbook`]: book('Core rules', CORE),
		[`${FOLDER}/core-revised.sheetbook`]: text({ book: { id: 'core-revised', name: 'Core rules, revised' }, entries: REVISED }),
		[`${FOLDER}/bestiary.sheetbook`]: book('Bestiary', CREATURES),
		[`${FOLDER}/homebrew/my-table.sheetbook`]: book('My table', MY_TABLE),
		[`${FOLDER}/homebrew/blank-pages.sheetbook`]: book('Blank pages', []),
		[`${FOLDER}/voyages.sheetbook`]: book('Voyages', VOYAGES),
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
