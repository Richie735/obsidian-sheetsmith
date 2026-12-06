/*
 * The Stat block page's samples.
 *
 * Wild shape rather than a familiar, because only a block with **One at a time
 * by** has a picker, a form in play, a tint and `<id>.active`. Two forms, the
 * Wolf in play, each changing Armor class and Speed. Both cards read
 * `value + mod.self`, which is what lets a form change them at all: without it
 * a card says it does not take modifiers, and the page says so plainly.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';
import { fenceBlock, sheetFence } from './files';

/** One form's attacks and traits, as its zones store them. */
function zones(attack: string, bonus: number, traits: string): string[] {
	return [
		'',
		'#### Attacks',
		'',
		'| Attack | Bonus |',
		'| --- | --- |',
		`| ${attack} | ${bonus} |`,
		'',
		'#### Traits',
		'',
		traits,
		'',
	];
}

export const STAT_BLOCK_PAGE: ComponentPage = {
	type: 'stat-block',
	examples: {
		'stat-block': {
			layoutName: 'Stat block example',
			columns: 8,
			documented: 'wild_shape',
			samples: [
				{
					config: {
						id: 'wild_shape',
						type: 'stat-block',
						label: 'Wild shape',
						recordName: 'Form',
						fields: [
							{ key: 'Active', type: 'toggle' },
							{ key: 'HP', type: 'number', maxSource: 'record' },
							{ key: 'Modifiers', type: 'modifier' },
						],
						exclusive: 'Active',
						uses: 2,
						spendOnPick: true,
						tint: 'green',
						zones: [
							{ key: 'vitals' },
							{ key: 'changes' },
							{
								key: 'attacks',
								type: 'table',
								heading: 'Attacks',
								columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }],
							},
							{ key: 'traits', type: 'text', heading: 'Traits' },
						],
						position: { col: 1, row: 1, width: 6, height: 6 },
					} as ComponentConfig,
					body: [
						'',
						fenceBlock('uses: 1'),
						'',
						'### Wolf',
						fenceBlock('Active: yes', 'HP: 11 / 11', 'Modifiers: armor_class = 13; speed = 40'),
						...zones('Bite', 4, 'Keen nose. Runs with the pack.'),
						'### Hawk',
						fenceBlock('Active: no', 'HP: 4 / 4', 'Modifiers: armor_class = 12; speed = 10'),
						...zones('Talons', 5, 'Sharp eyes. Flies high above the trees.'),
					].join('\n'),
				},
				{
					config: {
						id: 'armor_class',
						type: 'card',
						label: 'Armor class',
						derived: 'value + mod.self',
						signed: false,
						position: { col: 7, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: sheetFence('value: 11'),
				},
				{
					config: {
						id: 'speed',
						type: 'card',
						label: 'Speed',
						derived: 'value + mod.self',
						signed: false,
						position: { col: 7, row: 2, width: 2, height: 1 },
					} as ComponentConfig,
					body: sheetFence('value: 30'),
				},
			],
		},
	},
	published: [
		{ name: 'wild_shape.active', meaning: 'Whether a form is in play.', value: true },
		{ name: 'wild_shape.uses', meaning: 'The uses left.', value: 1 },
	],
	defaults: { recordName: 'Record' },
};
