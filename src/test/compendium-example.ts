/*
 * The invented compendium `docs/features/compendium.md` shows, and the layout
 * that uses it: one copy for every test and harness view that needs a system.
 *
 * `parse/compendium.test.ts` fails where this and the document disagree, so the
 * example a reader is shown is the one the tests run.
 */

import {
	assembleSystem,
	CompendiumSystem,
	readBook,
	readSystem,
} from '../parse/compendium';
import { isSystemFile } from '../parse/compendium-file';

/** The `system.json`. */
export const EMBERFALL_SYSTEM = {
	system: { id: 'emberfall', name: 'Emberfall' },
	kinds: [
		{
			id: 'spell',
			name: 'Spell',
			fields: [
				{ id: 'level', name: 'Level', type: 'number', filter: true },
				{ id: 'casting', name: 'Casting time', type: 'text', filter: true },
				{ id: 'range', name: 'Range', type: 'text' },
				{ id: 'paths', name: 'Paths', type: 'list', filter: true },
				{ id: 'text', name: 'Text', type: 'prose' },
				{ id: 'stronger', name: 'Stronger casts', type: 'prose' }
			]
		},
		{
			id: 'knack',
			name: 'Knack',
			fields: [
				{ id: 'rank', name: 'Rank', type: 'number', filter: true },
				{ id: 'text', name: 'Text', type: 'prose' }
			]
		}
	]
};

/** An official book. */
export const CORE_RULES = {
	book: { id: 'core-rules', name: 'Core rules' },
	entries: [
		{
			id: 'ember-lash',
			kind: 'spell',
			name: 'Ember lash',
			fields: {
				level: 0,
				casting: '1 action',
				range: 'Near',
				paths: ['Ash'],
				text: 'A whip of sparks strikes one foe you can see.'
			}
		},
		{
			id: 'lantern-ward',
			kind: 'spell',
			name: 'Lantern ward',
			fields: {
				level: 1,
				casting: '1 action',
				range: 'Self',
				paths: ['Ash', 'Tide'],
				text: 'A pane of warm light hangs between you and harm.',
				stronger: 'The light also covers one ally beside you.'
			},
			modifiers: [{ change: 'armor += 2 as ward', applies: 'while on' }]
		},
		{
			id: 'tide-step',
			kind: 'spell',
			name: 'Tide step',
			fields: {
				level: 2,
				casting: '1 action',
				range: '10 paces',
				paths: ['Tide'],
				text: 'You step into water and out of other water nearby.'
			}
		},
		{
			id: 'ward-training',
			kind: 'knack',
			name: 'Ward training',
			fields: {
				rank: 1,
				text: 'You learn to carry one more weight of ward. Take this up to three times.'
			}
		},
		{
			id: 'rooftop-runner',
			kind: 'knack',
			name: 'Rooftop runner',
			fields: {
				rank: 1,
				text: 'An example, to rewrite as your own: because I grew up on the tiles, I am hard to follow across them.'
			}
		}
	]
};

/** A book that updates it. */
export const CORE_REVISED = {
	book: { id: 'core-revised', name: 'Core rules, revised', updates: 'core-rules' },
	entries: [
		{
			id: 'lantern-ward',
			kind: 'spell',
			name: 'Lantern ward',
			fields: {
				level: 1,
				casting: '1 reaction',
				range: 'Self',
				paths: ['Ash', 'Tide'],
				text: 'Warm light flares as a blow lands.'
			},
			modifiers: [{ change: 'armor += 3 as ward', applies: 'while on' }]
		},
		{
			id: 'cinder-lash',
			kind: 'spell',
			name: 'Cinder lash',
			replaces: 'core-rules/ember-lash',
			fields: {
				level: 0,
				casting: '1 action',
				range: 'Near',
				paths: ['Ash'],
				text: 'A whip of cinders strikes one foe and clings.'
			}
		},
		{
			id: 'tide-step',
			kind: 'spell',
			name: 'Tide step',
			fields: {
				level: 2,
				casting: '1 action',
				range: '15 paces',
				paths: ['Tide'],
				text: 'You step into water and out of other water nearby, dry.'
			}
		}
	]
};

/** A homebrew book. */
export const MY_TABLE = {
	book: { id: 'my-table', name: 'My table' },
	entries: [
		{
			id: 'long-tide-step',
			kind: 'spell',
			name: 'Tide step, the long way',
			replaces: 'core-rules/tide-step',
			fields: {
				level: 2,
				casting: '1 action',
				range: '40 paces',
				paths: ['Tide'],
				text: 'You step into any water you can see and out of any other.'
			}
		},
		{
			id: 'salt-oath',
			kind: 'knack',
			name: 'Salt oath',
			fields: { rank: 2, text: 'You keep a promise made at sea, and it keeps you.' },
			modifiers: [{ change: 'armor += floor(might / 2)', applies: 'always' }]
		}
	]
};

/** The layout that names the system, its two Record sets included. */
export const EMBERFALL_LAYOUT = {
	name: 'Emberfall',
	columns: 12,
	modifierTypes: ['ward'],
	compendium: {
		system: 'emberfall',
		names: { armor: 'armor_class', might: 'abilities.MIG' }
	},
	components: [
		{
			id: 'abilities',
			type: 'card-set',
			label: 'Abilities',
			position: { col: 1, row: 1, width: 6, height: 2 },
			entries: [{ key: 'MIG', name: 'Might' }]
		},
		{
			id: 'armor_class',
			type: 'card',
			label: 'Armor class',
			position: { col: 7, row: 1, width: 6, height: 2 },
			derived: '10 + mod.self'
		},
		{
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: { col: 1, row: 3, width: 12, height: 6 },
			recordName: 'Spell',
			compendiumKind: 'spell',
			compendiumBody: '{text}\n\n**Stronger casts.** {stronger}\n\n*{paths}*',
			fields: [
				{ key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second'], from: 'level' },
				{ key: 'Casting time', type: 'text', from: 'casting' },
				{ key: 'Range', type: 'text', from: 'range' },
				{ key: 'Active', type: 'toggle', whileOn: true },
				{ key: 'Modifiers', type: 'modifier' }
			]
		},
		{
			id: 'knacks',
			type: 'record-set',
			label: 'Knacks',
			position: { col: 1, row: 9, width: 12, height: 4 },
			recordName: 'Knack',
			compendiumKind: 'knack',
			fields: [
				{ key: 'Rank', type: 'number', from: 'rank' },
				{ key: 'Modifiers', type: 'modifier' }
			]
		}
	]
};

/** The game's own file, as the example has it. */
export const GAME_FILE = 'system.json';

/**
 * The four files, by their path inside the system's folder. **In the older ending**,
 * which is still read and saved in place, so everything on this game proves that.
 * `BOTH_ENDINGS` is the same with the new one beside it.
 */
export const EMBERFALL_FILES: Readonly<Record<string, unknown>> = {
	[GAME_FILE]: EMBERFALL_SYSTEM,
	'core-rules.json': CORE_RULES,
	'core-revised.json': CORE_REVISED,
	'homebrew/my-table.json': MY_TABLE,
};

/** The same game with a file of each ending in it, as one that was begun by hand and went on in the editor. */
export const BOTH_ENDINGS: Readonly<Record<string, unknown>> = {
	'system.sheetbook': EMBERFALL_SYSTEM,
	'core-rules.json': CORE_RULES,
	'core-revised.json': CORE_REVISED,
	'homebrew/my-table.sheetbook': MY_TABLE,
};

/**
 * A system read from files given by path, its own file among them. A string is
 * the file's text as it stands, so a test can hand over one that is broken.
 */
export function systemOf(files: Readonly<Record<string, unknown>>): CompendiumSystem {
	const text = (value: unknown): string =>
		typeof value === 'string' ? value : JSON.stringify(value);
	const own = Object.keys(files).find(isSystemFile) ?? '';
	const read = readSystem(text(files[own]), own);
	if (!read.ok) throw new Error(read.problem.said);
	return assembleSystem(
		read.system,
		Object.entries(files)
			.filter(([path]) => path !== own)
			.map(([path, value]) => readBook(text(value), path)),
		read.problems,
	);
}
