/*
 * The Roster page's samples.
 *
 * The case a Roster was built for, drawn as cards: three ability scores, each
 * with the skills that hang off it, and a computed Bonus column reading the
 * row's own stat. Typing 18 into STR moves STR from +3 to +4 and Athletics from
 * 5 to 6.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const ROSTER_PAGE: ComponentPage = {
	type: 'roster',
	examples: {
		roster: {
			layoutName: 'Roster example',
			columns: 6,
			documented: 'abilities',
			samples: [
				{
					config: {
						id: 'abilities',
						type: 'roster',
						label: 'Abilities',
						cardLayout: true,
						stats: [
							{ key: 'STR', name: 'Strength' },
							{ key: 'DEX', name: 'Dexterity' },
							{ key: 'WIS', name: 'Wisdom' },
						],
						derived: 'floor((value - 10) / 2)',
						signed: true,
						rows: [
							{ label: 'Athletics', stat: 'STR', key: 'athletics' },
							{ label: 'Acrobatics', stat: 'DEX', key: 'acrobatics' },
							{ label: 'Stealth', stat: 'DEX', key: 'stealth' },
							{ label: 'Insight', stat: 'WIS', key: 'insight' },
							{ label: 'Perception', stat: 'WIS', key: 'perception' },
						],
						columns: [
							{ key: 'Prof', type: 'number' },
							{ key: 'Bonus', type: 'computed', formula: 'stat + Prof * 2', publish: true },
						],
						position: { col: 1, row: 1, width: 6, height: 3 },
					} as ComponentConfig,
					body: [
						'```sheet',
						'STR: 16',
						'DEX: 14',
						'WIS: 12',
						'```',
						'',
						'| Name | Prof | Bonus |',
						'| --- | --- | --- |',
						'| Athletics | 1 | |',
						'| Acrobatics | 0 | |',
						'| Stealth | 1 | |',
						'| Insight | 0 | |',
						'| Perception | 1 | |',
					].join('\n'),
				},
			],
		},
	},
	published: [
		{ name: 'abilities.STR', meaning: "The Strength stat's reading, its derived modifier.", value: 3 },
		{ name: 'abilities.STR.value', meaning: 'The stored score behind it.', value: 16 },
		{ name: 'abilities.athletics', meaning: "The Athletics row's Bonus, the column that publishes.", value: 5 },
	],
	defaults: { rowHeader: 'Name' },
};
