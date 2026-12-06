/*
 * The Card page's samples.
 *
 * The primary example is a Dexterity card holding a typed score, a note and the
 * modifier derived from it, beside a Computed card reading that modifier, so
 * typing 18 into Dexterity moves both to +4. The variation is a dropdown: a
 * Training card whose options store a number and show a word, and a Stealth card
 * reading it, so choosing Expertise moves Stealth from +5 to +7. The formula
 * reads the option's value, never its label (SPEC §5).
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const CARD_PAGE: ComponentPage = {
	type: 'card',
	examples: {
		card: {
			layoutName: 'Card example',
			columns: 6,
			documented: 'dexterity',
			samples: [
				{
					config: {
						id: 'dexterity',
						type: 'card',
						label: 'Dexterity',
						derived: 'floor((value - 10) / 2)',
						position: { col: 1, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nvalue: 14\nnote: Light armor\n```',
				},
				{
					config: {
						id: 'initiative',
						type: 'card',
						label: 'Initiative',
						derived: 'dexterity',
						hideValue: true,
						hideNote: true,
						position: { col: 3, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
		'card-dropdown': {
			layoutName: 'Dropdown example',
			columns: 6,
			documented: 'training',
			samples: [
				{
					config: {
						id: 'training',
						type: 'card',
						label: 'Training',
						options: [
							{ value: '0', label: 'Untrained' },
							{ value: '1', label: 'Proficient' },
							{ value: '2', label: 'Expertise' },
						],
						position: { col: 1, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nvalue: 1\n```',
				},
				{
					config: {
						id: 'stealth',
						type: 'card',
						label: 'Stealth',
						derived: '3 + 2 * training',
						hideValue: true,
						hideNote: true,
						position: { col: 3, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [
		{ name: 'dexterity', meaning: 'The number in large type: the derived modifier, or the typed value where there is no formula.', value: 2 },
		{ name: 'dexterity.value', meaning: 'The typed value behind it.', value: 14 },
	],
	defaults: { key: 'value' },
};
