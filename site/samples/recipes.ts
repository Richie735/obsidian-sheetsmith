/*
 * The recipes page's examples, by name.
 *
 * Page-owned as a component page's are (`docs/features/user-docs-site.md`, the
 * fourth addendum). The Wild Shape recipe has no entry here: it draws the Stat
 * block page's own example rather than a copy of it.
 */

import type { ComponentConfig } from '../../src/types';
import type { Example } from './example';
import { computed, fenceBlock, sheetFence } from './files';

export const RECIPE_EXAMPLES: Readonly<Record<string, Example>> = {
	/*
	 * Death saves as a Track with two rows, drawn round: `shape: 'round'`, so the
	 * recipe's example draws circles and its printed layout shows the key
	 * (`docs/features/track-segment-shape.md`).
	 */
	'death-saves': {
		layoutName: 'Death saves recipe',
		columns: 6,
		samples: [
			{
				config: {
					id: 'death_saves',
					type: 'track',
					label: 'Death saves',
					shape: 'round',
					rows: [
						{ key: 'successes', name: 'Successes', count: 3 },
						{ key: 'failures', name: 'Failures', count: 3, sense: 'harm' },
					],
					position: { col: 1, row: 1, width: 3, height: 1 },
				} as ComponentConfig,
				body: sheetFence('successes: 1', 'failures: 2'),
			},
		],
	},

	/*
	 * A spell the character turns on. Mage Armor sets Armor class, Barkskin puts
	 * a floor under it, and Shield of Faith adds to it, so the one example shows
	 * all three operators and how they meet.
	 */
	'mage-armor': {
		layoutName: 'Mage Armor recipe',
		columns: 8,
		modifiers: [
			{ name: 'Mage Armor', target: 'armor_class', operator: 'override', amount: '13 + dexterity', when: 'Active' },
			{ name: 'Barkskin', target: 'armor_class', operator: 'upgrade', amount: '16', when: 'Active' },
			{ name: 'Shield of Faith', target: 'armor_class', amount: '2', when: 'Active' },
		],
		samples: [
			{
				config: {
					id: 'dexterity',
					type: 'card',
					label: 'Dexterity',
					derived: 'floor((value - 10) / 2)',
					hideNote: true,
					position: { col: 1, row: 1, width: 2, height: 1 },
				} as ComponentConfig,
				body: sheetFence('value: 16'),
			},
			computed('armor_class', 'Armor class', '10 + dexterity + mod.self', { col: 3, row: 1, width: 2, height: 1 }),
			{
				config: {
					id: 'effects',
					type: 'table',
					label: 'Effects',
					rowHeader: 'Effect',
					rows: [{ label: 'Mage Armor' }, { label: 'Barkskin' }, { label: 'Shield of Faith' }],
					columns: [
						{ key: 'Active', type: 'toggle' },
						{ key: 'Modifiers', type: 'modifier' },
					],
					position: { col: 5, row: 1, width: 4, height: 2 },
				} as ComponentConfig,
				body: [
					'',
					'| Effect | Active | Modifiers |',
					'|---|---|---|',
					'| Mage Armor | no | Mage Armor |',
					'| Barkskin | no | Barkskin |',
					'| Shield of Faith | yes | Shield of Faith |',
				].join('\n'),
			},
		],
	},

	/*
	 * Two rests and what each one reaches. Not drawn live: the rest buttons are
	 * the sheet view's, not `src/standalone/`'s, so the page prints the note
	 * after each rest instead, generated through the view's own plan.
	 */
	rests: {
		layoutName: 'Rest recipe',
		columns: 8,
		triggers: ['Short rest', 'Long rest'],
		samples: [
			{
				config: {
					id: 'level',
					type: 'card',
					label: 'Level',
					position: { col: 1, row: 1, width: 1, height: 1 },
				},
				body: sheetFence('value: 4'),
			},
			{
				config: {
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					max: '8 * level',
					hasTemp: true,
					reset: [{ trigger: 'Long rest', action: 'full', buffer: 'clear' }],
					position: { col: 2, row: 1, width: 3, height: 1 },
				} as ComponentConfig,
				body: sheetFence('current: 9', 'temp: 3'),
			},
			{
				config: {
					id: 'hit_dice',
					type: 'pool',
					label: 'Hit dice',
					max: 'level',
					reset: [
						{
							trigger: 'Long rest',
							action: 'formula',
							to: 'min(hit_dice.max, hit_dice + max(1, floor(level / 2)))',
						},
					],
					position: { col: 5, row: 1, width: 2, height: 1 },
				} as ComponentConfig,
				body: sheetFence('current: 1'),
			},
			{
				config: {
					id: 'spell_slots',
					type: 'track',
					label: 'Spell slots',
					rows: [
						{ key: 'L1', name: '1st', count: 4 },
						{ key: 'L2', name: '2nd', count: 2 },
					],
					reset: [{ trigger: 'Long rest', action: 'empty' }],
					position: { col: 7, row: 1, width: 2, height: 1 },
				} as ComponentConfig,
				body: sheetFence('L1: 3', 'L2: 2'),
			},
			{
				config: {
					id: 'features',
					type: 'record-set',
					label: 'Features',
					recordName: 'Feature',
					fields: [
						{ key: 'Uses', type: 'number', maxSource: 'record' },
						{ key: 'Recharge', type: 'level', input: 'select', levels: ['None', 'Short rest', 'Long rest'] },
					],
					reset: [
						{ trigger: 'Short rest', column: 'Uses', where: 'Recharge == 1', action: 'full' },
						{ trigger: 'Long rest', column: 'Uses', where: 'Recharge != 0', action: 'full' },
					],
					position: { col: 1, row: 2, width: 8, height: 2 },
				} as ComponentConfig,
				body: [
					'',
					'### Second Wind',
					fenceBlock('Uses: 0 / 1', 'Recharge: 1'),
					'',
					'### Action Surge',
					fenceBlock('Uses: 0 / 1', 'Recharge: 2'),
					'',
				].join('\n'),
			},
		],
	},

	/*
	 * One row per level gained, every row the character's own, and two cards
	 * reading them: Level counts the rows, and Hit points' max adds up their HP.
	 */
	'level-history': {
		layoutName: 'Level history recipe',
		columns: 8,
		functions: ['mod(score) = floor((score - 10) / 2)'],
		samples: [
			{
				config: {
					id: 'con',
					type: 'card',
					label: 'Constitution',
					derived: 'mod(value)',
					hideNote: true,
					position: { col: 1, row: 1, width: 2, height: 1 },
				} as ComponentConfig,
				body: sheetFence('value: 14'),
			},
			computed('level', 'Level', 'count(level_history)', { col: 1, row: 2, width: 2, height: 1 }),
			{
				config: {
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					max: 'sum(level_history, HP) + level * con',
					position: { col: 1, row: 3, width: 2, height: 1 },
				} as ComponentConfig,
				body: sheetFence('current: 20'),
			},
			{
				config: {
					id: 'level_history',
					type: 'table',
					label: 'Level history',
					rowHeader: 'Level',
					openRows: true,
					columns: [
						{ key: 'Class', type: 'text' },
						{ key: 'HP', type: 'number', total: true },
					],
					position: { col: 3, row: 1, width: 6, height: 3 },
				} as ComponentConfig,
				body: [
					'',
					'| Level | Class | HP |',
					'|---|---|---|',
					'| 1 | Fighter | 10 |',
					'| 2 | Fighter | 6 |',
					'| 3 | Wizard | 4 |',
				].join('\n'),
			},
		],
	},

	/*
	 * PF2e's Bulk ladder as a `level` column: its names sort in the order they
	 * are written, `—` before `L` before the digits, where a text column would put
	 * `L` after every digit. A computed column turns each step back into
	 * arithmetic, and a card adds them up. The items are out of order in the
	 * note, and the example starts sorted by Bulk, so the page shows the ladder.
	 */
	'pf2e-bulk': {
		layoutName: 'PF2e Bulk recipe',
		columns: 8,
		sort: { inventory: [{ by: 'Bulk', dir: 'asc' }] },
		samples: [
			{
				config: {
					id: 'inventory',
					type: 'table',
					label: 'Inventory',
					rowHeader: 'Item',
					openRows: true,
					columns: [
						{ key: 'Bulk', type: 'level', input: 'select', levels: ['—', 'L', '1', '2', '3'] },
						{ key: 'Load', type: 'computed', formula: 'if(Bulk <= 1, Bulk * 0.1, Bulk - 1)' },
					],
					position: { col: 1, row: 1, width: 6, height: 3 },
				} as ComponentConfig,
				body: [
					'',
					'| Item | Bulk |',
					'|---|---|',
					'| Chain mail | 3 |',
					'| Signet ring | 0 |',
					'| Longsword | 2 |',
					'| Rope | 1 |',
					'| Torch | 1 |',
				].join('\n'),
			},
			computed('total_bulk', 'Total Bulk', 'sum(inventory, Load)', { col: 7, row: 1, width: 2, height: 1 }),
		],
	},
};
