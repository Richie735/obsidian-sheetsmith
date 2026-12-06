/*
 * The Card set page's samples.
 *
 * Six ability scores in one row, each deriving its modifier, beside an Armor
 * class card that reads the Dexterity entry by name. Typing 18 into DEX moves
 * the Armor class from 12 to 14.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const CARD_SET_PAGE: ComponentPage = {
	type: 'card-set',
	examples: {
		'card-set': {
			layoutName: 'Card set example',
			columns: 8,
			documented: 'abilities',
			samples: [
				{
					config: {
						id: 'abilities',
						type: 'card-set',
						label: 'Abilities',
						entries: [
							{ key: 'STR', name: 'Strength' },
							{ key: 'DEX', name: 'Dexterity' },
							{ key: 'CON', name: 'Constitution' },
							{ key: 'INT', name: 'Intelligence' },
							{ key: 'WIS', name: 'Wisdom' },
							{ key: 'CHA', name: 'Charisma' },
						],
						derived: 'floor((value - 10) / 2)',
						position: { col: 1, row: 1, width: 5, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nSTR: 10\nDEX: 14\nCON: 13\nINT: 12\nWIS: 15\nCHA: 8\n```',
				},
				{
					config: {
						id: 'armor_class',
						type: 'card',
						label: 'Armor class',
						derived: '10 + abilities.DEX',
						signed: false,
						hideValue: true,
						hideNote: true,
						position: { col: 6, row: 1, width: 3, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [
		{ name: 'abilities.DEX', meaning: "The Dexterity entry's number in large type, here its derived modifier.", value: 2 },
		{ name: 'abilities.DEX.value', meaning: 'The stored number behind it.', value: 14 },
		{ name: 'abilities.STR', meaning: "The Strength entry's modifier.", value: 0 },
	],
	defaults: {},
};
