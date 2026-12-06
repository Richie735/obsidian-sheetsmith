/*
 * The formula reference's sample sheet, its ring, and every example formula the
 * page shows, with what each one gives.
 *
 * **The page holds no example by hand** (`docs/features/user-docs-site.md`, the
 * fourth addendum). Each section's examples reach it as a generated table, and
 * `formulas.test.ts` runs every one through the plugin's own evaluator, with the
 * function environment a card uses, so a result printed on the page is a
 * result the plugin gives. A sentence quoted as an error is the evaluator's
 * own, compared character for character.
 */

import type { ComponentConfig } from '../../src/types';
import type { Example } from './example';
import { computed, sheetFence } from './files';

/** What an example comes to: a number, true or false, or a failure. */
export type Gives =
	| number
	| boolean
	/** The evaluator throws, with exactly this sentence. */
	| { error: string }
	/** A function library line the layout editor reports, with exactly this sentence. */
	| { reported: string };

/** One example formula, and where it runs. */
export interface FormulaExample {
	formula: string;
	gives: Gives;
	/**
	 * A component id: the example is that component's own formula, so the test
	 * holds the component's formula field to `formula` and reads the component's
	 * published name off the sheet, which is where `mod.self` means something.
	 */
	on?: string;
	/** Names layered over the sheet, the way a component's own data is, for "on a card holding 3". */
	scope?: Readonly<Record<string, number | boolean>>;
	/** Function lines used instead of the sheet's, for the library's own failures. */
	library?: readonly string[];
	/** `'new'`: the same layout with every body empty, a character just made. */
	sheet?: 'new';
	/** A few words after the result, in the table's last column. */
	note?: string;
}

/** One `##` section of the page, by the fragment name its table is written to. */
export interface FormulaSection {
	/** The fragment's name under `guide/formulas/`, which the page includes once. */
	name: string;
	examples: readonly FormulaExample[];
}

/** The sheet every example on the page reads, drawn live at the top of the page. */
export const FORMULA_SHEET: Example = {
	layoutName: 'Formula examples',
	columns: 8,
	functions: [
		'# Lines starting with # are notes',
		'mod(score) = floor((score - 10) / 2)',
		'prof = ceil(level / 4) + 1',
	],
	samples: [
		{
			config: {
				id: 'level',
				type: 'card',
				label: 'Level',
				hideNote: true,
				position: { col: 1, row: 1, width: 1, height: 1 },
			} as ComponentConfig,
			body: sheetFence('value: 5'),
		},
		{
			config: {
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				entries: [
					{ key: 'STR', name: 'Strength' },
					{ key: 'DEX', name: 'Dexterity' },
					{ key: 'CON', name: 'Constitution' },
				],
				derived: 'floor((value - 10) / 2)',
				position: { col: 2, row: 1, width: 5, height: 1 },
			} as ComponentConfig,
			body: sheetFence('STR: 8', 'DEX: 16', 'CON: 14'),
		},
		computed('armor_class', 'Armor class', '10 + abilities.DEX + mod.self', { col: 7, row: 1, width: 2, height: 1 }),
		{
			config: {
				id: 'inventory',
				type: 'table',
				label: 'Inventory',
				rowHeader: 'Item',
				openRows: true,
				columns: [
					{ key: 'Qty', type: 'number', total: true },
					{ key: 'Weight', type: 'number' },
					{ key: 'Load', type: 'computed', formula: 'Qty * Weight' },
					{ key: 'Carried', type: 'toggle' },
				],
				position: { col: 1, row: 2, width: 6, height: 2 },
			} as ComponentConfig,
			body: [
				'',
				'| Item | Qty | Weight | Carried |',
				'| --- | --- | --- | --- |',
				'| Rope | 1 | 10 | yes |',
				'| Torch | 5 | 1 | yes |',
				'| Tent | 1 | 20 | no |',
			].join('\n'),
		},
		{
			config: {
				id: 'effects',
				type: 'table',
				label: 'Effects',
				rowHeader: 'Effect',
				openRows: true,
				columns: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				position: { col: 1, row: 4, width: 6, height: 1 },
			} as ComponentConfig,
			body: [
				'',
				'| Effect | Active | Modifiers |',
				'| --- | --- | --- |',
				'| Shield of Faith | yes | armor_class += 2 when Active |',
			].join('\n'),
		},
		{
			config: {
				id: 'spell_slots',
				type: 'track',
				label: 'Spell slots',
				rows: [
					{ key: 'L1', name: '1st', count: 4 },
					{ key: 'L2', name: '2nd', count: 3 },
				],
				position: { col: 7, row: 2, width: 2, height: 1 },
			} as ComponentConfig,
			body: sheetFence('L1: 1', 'L2: 0'),
		},
	],
};

/**
 * Two cards each reading the other. The page describes it and does not draw it:
 * `formulas.test.ts` reads each card's own explanation, the sentence a reader
 * sees under the pointer, and the page's table prints these two.
 */
export const RING: Example = {
	layoutName: 'Formula ring',
	columns: 4,
	samples: [
		computed('ring_a', 'Ring A', 'ring_b + 1', { col: 1, row: 1, width: 2, height: 1 }),
		computed('ring_b', 'Ring B', 'ring_a + 1', { col: 3, row: 1, width: 2, height: 1 }),
	],
};

/** What each card of the ring explains its `?` with, by id. */
export const RING_EXPLAINS: Readonly<Record<string, string>> = {
	ring_a: 'Unknown name "ring_b".',
	ring_b: 'Unknown name "ring_a".',
};

export const FORMULA_SECTIONS: readonly FormulaSection[] = [
	{
		name: 'numbers',
		examples: [
			{ formula: '2 + 3 * 4', gives: 14 },
			{ formula: '(2 + 3) * 4', gives: 20 },
			{ formula: '7 / 2', gives: 3.5 },
			{ formula: '7 % 2', gives: 1, note: 'the remainder' },
			{ formula: '-7 % 2', gives: -1, note: 'the sign of the left side' },
			{ formula: '-level', gives: -5 },
			{ formula: '0.5 * 3', gives: 1.5 },
			{ formula: '.5 + 1', gives: { error: 'Unexpected character "." in formula.' }, note: 'write the leading 0' },
			{ formula: '2 ^ 3', gives: { error: 'Unexpected character "^" in formula.' }, note: 'there is no power operator' },
			{ formula: 'level / 0', gives: { error: 'Division by zero.' } },
			{ formula: '7 % 0', gives: { error: 'Modulo by zero.' } },
			{ formula: '0.1 + 0.2', gives: 0.30000000000000004, note: 'not rounded for you' },
			{ formula: 'round((0.1 + 0.2) * 10) / 10', gives: 0.3, note: 'one decimal place' },
		],
	},
	{
		name: 'comparisons',
		examples: [
			{ formula: 'level >= 5', gives: true },
			{ formula: 'level == 5', gives: true },
			{ formula: 'level != 5', gives: false },
			{ formula: 'level > 3 && level < 10', gives: true },
			{ formula: '!(level > 3)', gives: false },
			{ formula: '!level > 3', gives: { error: '"!" needs true or false, got "5".' }, note: '! applies to level alone' },
			{ formula: 'level - 1 > 3', gives: true, note: 'arithmetic first, then the comparison' },
			{ formula: 'level > 3 || level > 9 && false', gives: true, note: '&& before ||' },
			{ formula: 'true == 1', gives: false, note: 'true never equals a number' },
			{ formula: 'if(level >= 5, 3, 2)', gives: 3 },
			{ formula: 'if(abilities.DEX >= 3, prof * 2, prof)', gives: 6 },
			{ formula: 'if(level > 0, 10 / level, 1 / 0)', gives: 2, note: 'only the branch taken is worked out' },
			{ formula: 'if(level >= 5, 3)', gives: { error: 'if() takes a condition and two results.' } },
			{ formula: 'if(level, 1, 0)', gives: { error: 'if() condition needs true or false, got "5".' } },
			{ formula: '1 < 2 < 3', gives: { error: '"<" needs a number, got "true".' }, note: 'join two comparisons with &&' },
		],
	},
	{
		name: 'checkboxes',
		examples: [
			{ formula: 'if(inspired, 1, 0)', gives: 1, scope: { inspired: true }, note: 'where inspired is a ticked checkbox' },
			{
				formula: 'inspired * 1',
				gives: { error: '"*" needs a number, and a yes or no is not one. Write if(inspired, 1, 0) to make it 1 or 0.' },
				scope: { inspired: true },
			},
			{ formula: 'true + 1', gives: { error: '"+" needs a number, and a yes or no is not one. Write if(<condition>, 1, 0) to make it 1 or 0.' } },
			{
				formula: 'inspired ? 1 : 0',
				gives: { error: 'A formula has no "? :". Write if(<condition>, <then>, <otherwise>) instead.' },
				scope: { inspired: true },
			},
		],
	},
	{
		name: 'helpers',
		examples: [
			{ formula: 'floor(7 / 2)', gives: 3 },
			{ formula: 'ceil(7 / 2)', gives: 4 },
			{ formula: 'round(2.5)', gives: 3 },
			{ formula: 'round(-2.5)', gives: -2, note: 'a half rounds up' },
			{ formula: 'min(level, 3)', gives: 3 },
			{ formula: 'max(1, level, 3)', gives: 5 },
			{ formula: 'abs(-4)', gives: 4 },
			{ formula: 'floor(1, 2)', gives: { error: 'floor() takes 1 argument.' } },
			{ formula: 'max()', gives: { error: 'max() needs at least one argument.' } },
		],
	},
	{
		name: 'names',
		examples: [
			{ formula: 'level', gives: 5 },
			{ formula: 'abilities.DEX', gives: 3, note: 'what the card shows: the modifier in large type' },
			{ formula: 'abilities.DEX.value', gives: 16, note: 'what the note stores: the score' },
			{ formula: 'abilities', gives: { error: 'Unknown name "abilities".' } },
			{ formula: 'spell_slots.L1', gives: 1, note: 'segments filled' },
			{ formula: 'spell_slots.L1.left', gives: 3, note: 'segments still empty' },
			{ formula: 'armour_class', gives: { error: 'Unknown name "armour_class".' } },
			{ formula: 'level', gives: { error: 'Unknown name "level".' }, sheet: 'new', note: 'on a new character, where Level is still blank' },
		],
	},
	{
		name: 'rows',
		examples: [
			{ formula: 'sum(inventory, Weight)', gives: 31 },
			{ formula: 'sum(inventory, Qty * Weight)', gives: 35 },
			{ formula: 'sum(inventory, Load, Carried)', gives: 15 },
			{ formula: 'count(inventory)', gives: 3 },
			{ formula: 'count(inventory, Carried)', gives: 2 },
			{ formula: 'count(inventory, Qty > 1)', gives: 1 },
			{ formula: 'count(inventory)', gives: 0, sheet: 'new', note: 'on a new character' },
			{ formula: 'inventory.Qty', gives: 7, note: "the Qty column's total" },
			{
				formula: 'sum(inventory, Carried)',
				gives: {
					error: 'Row "Rope": sum() adds numbers up and this is yes or no. Count the rows it holds for instead, with count(inventory, <condition>).',
				},
			},
			{ formula: 'sum(inventory, Wieght)', gives: { error: 'Row "Rope": unknown name "Wieght".' } },
			{
				formula: 'count(spell_slots)',
				gives: {
					error: '"spell_slots" holds no rows for count() to read. Only a Table, Record set, Roster or Stat block does, and one showing an error of its own holds none until that is fixed.',
				},
				note: 'a Track has no rows to walk',
			},
		],
	},
	{
		name: 'modifiers',
		examples: [
			{ formula: '10 + abilities.DEX + mod.self', gives: 15, on: 'armor_class', note: "Armor class's own formula" },
			{ formula: 'mod.armor_class', gives: 2 },
			{ formula: 'mod.level', gives: 0, note: 'nothing pushes at Level' },
			{ formula: 'mod.armour_class', gives: { error: 'Unknown name "mod.armour_class".' } },
		],
	},
	{
		name: 'library',
		examples: [
			{ formula: 'mod(abilities.DEX.value)', gives: 3 },
			{ formula: 'prof', gives: 3 },
			{ formula: 'prof()', gives: 3 },
			{ formula: 'value + 1', gives: 4, scope: { value: 3 }, note: 'on a card holding 3' },
			{
				formula: 'bonus',
				gives: { error: 'Unknown name "value".' },
				scope: { value: 3 },
				library: ['bonus = value + 1'],
				note: 'on a card holding 3, with bonus = value + 1',
			},
			{ formula: 'mod(1, 2)', gives: { error: 'mod() takes 1 argument, got 2.' } },
			{ formula: 'mod', gives: { error: '"mod" is a function the layout defines; call it as mod(score).' } },
			{ formula: 'half(x) = x /', gives: { reported: 'Expected a value in formula.' }, note: 'a library line' },
			{
				formula: 'half(4)',
				gives: { error: 'Unknown function "half".' },
				library: ['half(x) = x /'],
				note: 'with that line in the library',
			},
			{
				formula: 'floor(x) = x',
				gives: { reported: '"floor" is built in and cannot be redefined by a layout.' },
				note: 'a library line',
			},
			{
				formula: 'loop',
				gives: { error: 'Function "loop" is defined in terms of itself.' },
				library: ['loop = loop + 1'],
				note: 'with loop = loop + 1',
			},
		],
	},
];
