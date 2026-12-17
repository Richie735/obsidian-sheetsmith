/*
 * The Track page's samples.
 *
 * The primary example is one row of six segments pointed at harm, a stress
 * track. The two variations are the two shapes a reader asks about: the
 * Checkbox palette entry, one ring stored as yes or no, and several rows under
 * one heading, with a Computed card reading `spell_slots.L1.left` so pressing a
 * first-level slot moves the number beside it.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const TRACK_PAGE: ComponentPage = {
	type: 'track',
	examples: {
		track: {
			layoutName: 'Track example',
			columns: 6,
			documented: 'stress',
			samples: [
				{
					config: {
						id: 'stress',
						type: 'track',
						label: 'Stress',
						count: 6,
						sense: 'harm',
						position: { col: 1, row: 1, width: 3, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nvalue: 2\n```',
				},
			],
		},
		'track-checkbox': {
			layoutName: 'Checkbox example',
			columns: 6,
			documented: 'inspiration',
			samples: [
				{
					config: {
						id: 'inspiration',
						type: 'track',
						label: 'Inspiration',
						count: 1,
						position: { col: 1, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nvalue: yes\n```',
				},
			],
		},
		'track-rows': {
			layoutName: 'Spell slots example',
			columns: 6,
			documented: 'spell_slots',
			samples: [
				{
					config: {
						id: 'spell_slots',
						type: 'track',
						label: 'Spell slots',
						rows: [
							{ key: 'L1', name: '1st', count: 4 },
							{ key: 'L2', name: '2nd', count: 3 },
							{ key: 'L3', name: '3rd', count: 2 },
						],
						position: { col: 1, row: 1, width: 3, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\nL1: 1\nL2: 1\nL3: 0\n```',
				},
				{
					config: {
						id: 'first_level_left',
						type: 'card',
						label: '1st-level slots left',
						derived: 'spell_slots.L1.left',
						hideValue: true,
						hideNote: true,
						signed: false,
						position: { col: 4, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [
		{ name: 'stress', meaning: 'The segments filled.', value: 2 },
		{ name: 'stress.count', meaning: 'How many segments the row holds.', value: 6 },
	],
	defaults: { marks: '1' },
};
