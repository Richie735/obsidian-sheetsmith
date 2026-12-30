/*
 * The compendium check's second fixture, for a compendium of hundreds of entries,
 * from the recipe in `docs/features/compendium.md` § The vault fixture (its **B**),
 * and the command that writes it into the throwaway vault:
 *
 *     node vault-check/compendium-scale-fixture.mjs
 *
 * **Made and not typed**, so no real game's text is in it and its counts are what
 * this file says: 320 spells that nothing replaced, 24 of them cantrips, 50 1st and
 * 54 2nd. The same files come out every time.
 *
 * The spells a check names share the word Lantern, so one search brings every mark
 * together. It writes over nothing, by `compendium-fixture.mjs`'s own rule.
 */

import { buildFixture, isCommand, record } from './compendium-fixture.mjs';

export const NOTE = 'Characters/Lamplighter.md';
export const LAYOUT = 'Sheetsmith layouts/Lamplight at scale.sheetsmith';
export const FOLDER = 'Sheetsmith compendiums/Lamplight';
export const SYSTEM = `${FOLDER}/system.json`;
export const GAME = 'Lamplight';

/** The three lists, by the name each has on the sheet. */
export const SPELLS = 'Spells';
export const WRONG = 'Spells set up wrongly';
export const CHARMS = 'Charms';

export const LEVELS = ['Cantrip', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
/** How many spells each level has, those replaced left out. */
export const COUNTS = [24, 50, 54, 28, 28, 28, 28, 27, 27, 26];

const SCHOOLS = ['Tides', 'Bells', 'Thresholds', 'Salt', 'Moss', 'Glass', 'Kindling'];
const TIMES = ['1 beat', '1 breath', '10 breaths', '1 watch'];
const PARTS = [['Voice'], ['Voice', 'Hand'], ['Voice', 'Hand', 'Token'], ['Hand', 'Token'], ['Token']];
const CLASSES = [
	['Lamplighter'],
	['Ferryman', 'Lamplighter'],
	['Bellringer', 'Ferryman', 'Lamplighter', 'Mossreader'],
	['Mossreader', 'Mason'],
	['Bellringer'],
	['Ferryman', 'Mason', 'Bellringer'],
];
const RANGES = ['Self', 'Touch', '30 paces', '60 paces', 'In sight'];

const EARLY = ['Ashen', 'Brindled', 'Cloudy', 'Drowsing', 'Errant', 'Folded', 'Gilded', 'Hollow', 'Inked'];
const LATE = ['Mended', 'Narrow', 'Open', 'Patient', 'Quiet', 'Ringing', 'Sunken', 'Tarnished', 'Unlit', 'Velvet', 'Woven'];
const SECOND = ['bell', 'bridge', 'candle', 'door', 'eaves', 'ferry', 'gate', 'harbor', 'ink', 'keel', 'ladder', 'mirror', 'needle', 'oar', 'pane', 'quay', 'rope', 'stair', 'tile', 'vane'];

/** Each different pair once, spread so that neighbors in a level do not share a word. */
const pairs = (first) =>
	SECOND.flatMap((_, turn) => first.map((word, at) => `${word} ${SECOND[(at + turn) % SECOND.length]}`));

/** Few of them before Lantern in the first levels, so the marks are in view as the list opens. */
const [ONE, TWO, ...REST] = pairs(EARLY);
const NAMES = [ONE, TWO, ...pairs(LATE), ...REST];

const CORE = 'guide';
const HOUSE = 'house';
export const BOOKS = { [CORE]: "Lamplighter's guide", [HOUSE]: 'House rules' };

/** The spells a check names, by what each is here for. Its older version, where it has one, is one a book replaced. */
export const NAMED = {
	once: { name: 'Lantern spark', level: 0 },
	typed: { name: 'Lantern veil', level: 0 },
	twice: { name: 'Lantern ring', level: 1 },
	/** Its cost is no number and its modifier changes a name the sheet lacks: its own two faults. */
	odd: { name: 'Lantern price', level: 1 },
	/** Its modifier in words, and what no field of the list takes. */
	ward: { name: 'Lantern ward', level: 1 },
	upgrade: { name: 'Lantern bridge', level: 2, was: 'Lantern span' },
	both: { name: 'Lantern tower', level: 2, was: 'Lantern post' },
	typedNewer: { name: 'Lantern choir', level: 2, was: 'Lantern song' },
};

const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, '-');
const tie = (book, name) => `${book}/${slug(name)}`;
const text = (name) => `${name} is drawn on glass with a wet finger, and it lasts until the glass is dry.`;

/** One entry, its values turning over at different lengths so that every filter has all of its own. */
function entry(name, level, at, more = {}) {
	const { fields = {}, ...rest } = more;
	return {
		id: slug(name),
		kind: 'spell',
		name,
		...rest,
		fields: {
			level,
			school: SCHOOLS[at % SCHOOLS.length],
			casting: TIMES[at % TIMES.length],
			components: PARTS[at % PARTS.length],
			classes: CLASSES[at % CLASSES.length],
			cost: String(1 + (at % 9)),
			range: RANGES[at % RANGES.length],
			text: text(name),
			...fields,
		},
	};
}

function books() {
	const held = { [CORE]: [], [HOUSE]: [] };
	const named = Object.values(NAMED);
	let next = 0;
	COUNTS.forEach((count, level) => {
		const here = named.filter((one) => one.level === level);
		for (const { name, was } of here) {
			const at = named.findIndex((one) => one.name === name);
			const more =
				name === NAMED.odd.name
					? { fields: { cost: 'varies' }, modifiers: [{ change: 'nowhere += 2', applies: 'always' }] }
					: name === NAMED.ward.name
						? { fields: { school: 'Glass', classes: ['Lamplighter', 'Bellringer'] }, modifiers: [{ change: 'guard += 3 as ward', applies: 'while on' }] }
						: {};
			if (was === undefined) held[CORE].push(entry(name, level, at, more));
			else {
				held[CORE].push(entry(was, level, at));
				held[HOUSE].push(entry(name, level, at, { replaces: tie(CORE, was) }));
			}
		}
		for (let made = here.length; made < count; made++, next++) held[next % 3 === 0 ? HOUSE : CORE].push(entry(NAMES[next], level, next));
	});
	return Object.entries(held).map(([id, entries]) => ({ book: { id, name: BOOKS[id] }, entries }));
}

const GAME_FILE = {
	system: { id: 'lamplight', name: GAME },
	kinds: [
		{
			id: 'spell',
			name: 'Spell',
			fields: [
				{ id: 'level', name: 'Level', type: 'number', filter: true },
				{ id: 'school', name: 'School', type: 'text', filter: true },
				{ id: 'casting', name: 'Casting time', type: 'text', filter: true },
				{ id: 'components', name: 'Components', type: 'list', filter: true },
				{ id: 'classes', name: 'Classes', type: 'list', filter: true },
				{ id: 'cost', name: 'Cost', type: 'text' },
				{ id: 'range', name: 'Range', type: 'text' },
				{ id: 'text', name: 'Text', type: 'prose' },
			],
		},
		{ id: 'charm', name: 'Charm', fields: [{ id: 'text', name: 'Text', type: 'prose' }] },
	],
};

const MODIFIED = [
	{ key: 'Active', type: 'toggle', whileOn: true },
	{ key: 'Modifiers', type: 'modifier' },
];

const LAYOUT_FILE = {
	name: 'Lamplight at scale',
	columns: 12,
	modifierTypes: ['ward'],
	compendium: { system: 'lamplight', names: { guard: 'armor_class' } },
	components: [
		{
			id: 'armor_class',
			type: 'card',
			label: 'Armor class',
			position: { col: 1, row: 1, width: 4, height: 2 },
			derived: '10 + mod.self',
		},
		{
			id: 'spells',
			type: 'record-set',
			label: SPELLS,
			position: { col: 1, row: 3, width: 12, height: 8 },
			recordName: 'Spell',
			groupBy: 'Level',
			compendiumKind: 'spell',
			fields: [
				{ key: 'Level', type: 'level', levels: LEVELS, from: 'level' },
				{ key: 'Casting time', type: 'text', from: 'casting' },
				{ key: 'Range', type: 'text', from: 'range' },
				{ key: 'Components', type: 'text', from: 'components' },
				{ key: 'Cost', type: 'number', from: 'cost' },
				...MODIFIED,
			],
		},
		{
			id: 'wrong_spells',
			type: 'record-set',
			label: WRONG,
			position: { col: 1, row: 11, width: 12, height: 4 },
			recordName: 'Spell',
			compendiumKind: 'spell',
			fields: [{ key: 'Casting time', type: 'text', from: 'casting' }, { key: 'Range', type: 'number', from: 'range' }, ...MODIFIED],
		},
		{
			id: 'charms',
			type: 'record-set',
			label: CHARMS,
			position: { col: 1, row: 15, width: 12, height: 3 },
			recordName: 'Charm',
			compendiumKind: 'charm',
			fields: [{ key: 'Used', type: 'toggle' }],
		},
	],
};

const picked = (name, level, book) => record(name, [`Level: ${level}`, `Compendium entry: ${tie(book, name)}`], text(name));
const typed = (name, level) => record(name, [`Level: ${level}`], 'My own words, typed by hand.');

/** The spells the character starts with: one for each mark, then one no level name stands for. */
const HELD = [
	picked(NAMED.once.name, 0, CORE),
	typed(NAMED.typed.name, 0),
	picked(NAMED.twice.name, 1, CORE),
	picked(NAMED.twice.name, 1, CORE),
	picked(NAMED.upgrade.was, 2, CORE),
	picked(NAMED.both.was, 2, CORE),
	picked(NAMED.both.name, 2, HOUSE),
	picked(NAMED.typedNewer.was, 2, CORE),
	typed(NAMED.typedNewer.name, 2),
	typed('A light nobody named', 12),
];

const CHARACTER = `---
sheet-layout: Lamplight at scale
---

## Spells

${HELD.join('\n')}`;

const json = (value) => `${JSON.stringify(value, null, '\t')}\n`;

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	const [core, house] = books();
	return {
		[SYSTEM]: json(GAME_FILE),
		[`${FOLDER}/guide.json`]: json(core),
		[`${FOLDER}/house.json`]: json(house),
		[LAYOUT]: json(LAYOUT_FILE),
		[NOTE]: CHARACTER,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
