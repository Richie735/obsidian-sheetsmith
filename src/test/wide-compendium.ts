/*
 * A game with what the invented one of the documents has too little of: a kind with
 * more filter fields than a table has columns, one with none, one with no entries,
 * and one with 400. It is in Emberfall's place and under its name, so a tab opens it
 * as it opens that one.
 */

type Loose = Record<string, unknown>;

const text = { id: 'text', name: 'Text', type: 'prose' };
const filter = (id: string, name: string, type: string): Loose => ({ id, name, type, filter: true });

const KINDS: readonly Loose[] = [
	{
		id: 'relic',
		name: 'Relic',
		fields: [
			filter('rank', 'Rank', 'number'),
			filter('slot', 'Slot', 'text'),
			filter('weight', 'Weight', 'number'),
			filter('attuned', 'Attuned', 'toggle'),
			filter('origin', 'Origin', 'text'),
			filter('charges', 'Charges', 'number'),
			filter('tags', 'Tags', 'list'),
			text,
		],
	},
	{ id: 'creature', name: 'Creature', fields: [filter('level', 'Level', 'number'), filter('habitat', 'Habitat', 'text'), text] },
	{ id: 'rumor', name: 'Rumor', fields: [{ id: 'source', name: 'Source', type: 'text' }, text] },
	{ id: 'vow', name: 'Vow', fields: [filter('rank', 'Rank', 'number'), text] },
];

const relic = (id: string, name: string, fields: Loose): Loose => ({ id, kind: 'relic', name, fields });

const RELICS: readonly Loose[] = [
	relic('brass-tide-clock', 'Brass tide clock', { rank: 2, slot: 'Pocket', weight: 1.5, attuned: true, origin: 'The harbor guild', charges: 3, tags: ['Brass', 'Tide'] }),
	relic('moth-lantern', 'Moth lantern', { rank: 1, slot: 'Hand', weight: 2, attuned: false, origin: 'Lantern court', tags: ['Light'] }),
	relic('salt-compass', 'Salt compass', { rank: 3, slot: 'Pocket', weight: 0.5, attuned: true, origin: 'A drowned town', charges: 1, tags: ['Salt', 'Tide'] }),
	relic('quiet-bell', 'Quiet bell', { rank: 10, slot: 'Belt', weight: 4, attuned: false, origin: 'Nobody knows', charges: 7, tags: ['Brass'] }),
];

const FIRST = ['Ashen', 'Brackish', 'Candlelit', 'Drifting', 'Ebbing', 'Fogbound', 'Gilded', 'Hollow', 'Inkstained', 'Kelpwound'];
const SECOND = ['adder', 'badger', 'crab', 'dormouse', 'egret', 'ferret', 'grebe', 'heron', 'ibis', 'jackdaw'];
const HABITATS = ['marsh', 'reef', 'loft', 'quarry', 'orchard', 'cellar', 'dune'];

/** 400 creatures, every tenth with no level, each in one of the seven habitats. */
const CREATURES: readonly Loose[] = Array.from({ length: 400 }, (_, at) => {
	const name = `${FIRST[Math.floor(at / 10) % 10] ?? ''} ${SECOND[at % 10] ?? ''}${at < 100 ? '' : ` ${Math.floor(at / 100) + 1}`}`;
	return {
		id: name.toLowerCase().replaceAll(' ', '-'),
		kind: 'creature',
		name,
		fields: { ...(at % 10 === 9 ? {} : { level: at % 10 }), habitat: HABITATS[at % 7] ?? '', text: 'It keeps to itself.' },
	};
});

const RUMORS: readonly Loose[] = ['The bell rings twice', 'A door under the pier'].map((name) => ({
	id: name.toLowerCase().replaceAll(' ', '-'),
	kind: 'rumor',
	name,
	fields: { source: 'A sailor' },
}));

export const WIDE_FILES: Readonly<Record<string, unknown>> = {
	'system.sheetbook': { system: { id: 'emberfall', name: 'Emberfall' }, kinds: KINDS },
	'core-rules.sheetbook': { book: { id: 'core-rules', name: 'Core rules' }, entries: [...RELICS, ...RUMORS] },
	'bestiary.sheetbook': { book: { id: 'bestiary', name: 'Bestiary' }, entries: CREATURES },
	'homebrew/blank-pages.sheetbook': { book: { id: 'blank-pages', name: 'Blank pages' }, entries: [] },
};

const NAMES = 'Spell Knack Species Feat Class Ability Relic Rumor Vow Creature Boat Harbor Tide Song Recipe Omen Trade Mask Knot Charm'.split(' ');

/** The same with twenty kinds, more than a column has room for. */
export const TWENTY_KINDS: Readonly<Record<string, unknown>> = {
	'system.sheetbook': {
		system: { id: 'emberfall', name: 'Emberfall' },
		kinds: NAMES.map((name) => ({ id: name.toLowerCase(), name, fields: [filter('rank', 'Rank', 'number'), text] })),
	},
	'core-rules.sheetbook': {
		book: { id: 'core-rules', name: 'Core rules' },
		entries: NAMES.slice(0, 6).map((name, at) => ({ id: `first-${name.toLowerCase()}`, kind: name.toLowerCase(), name: `The first ${name.toLowerCase()}`, fields: { rank: at } })),
	},
};
