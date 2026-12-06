/*
 * The Tab set page's samples.
 *
 * Two tabs of two shapes: **Combat**, a Group holding three cards, and
 * **Notes**, a single Rich text block. Switching tabs changes what is shown and
 * nothing else: the set keeps its height, the notes keep their text, and every
 * card on the closed tab still resolves. Notes is written in what the site's
 * markdown fallback draws, plain sentences and one wikilink.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';
import { sheetFence } from './files';

export const TAB_SET_PAGE: ComponentPage = {
	type: 'tab-set',
	examples: {
		'tab-set': {
			layoutName: 'Tab set example',
			columns: 8,
			documented: 'pages',
			samples: [
				{
					config: {
						id: 'pages',
						type: 'tab-set',
						label: 'Pages',
						position: { col: 1, row: 1, width: 8, height: 2 },
						children: [
							{
								id: 'combat',
								type: 'group',
								label: 'Combat',
								position: { col: 1, row: 1, width: 8, height: 2 },
								children: [
									{
										id: 'armor_class',
										type: 'card',
										label: 'Armor class',
										position: { col: 1, row: 1, width: 2, height: 1 },
									},
									{
										id: 'hit_points',
										type: 'pool',
										label: 'Hit points',
										max: '22',
										position: { col: 3, row: 1, width: 4, height: 1 },
									},
									{
										id: 'speed',
										type: 'card',
										label: 'Speed',
										position: { col: 7, row: 1, width: 2, height: 1 },
									},
								],
							},
							{
								id: 'notes',
								type: 'rich-text',
								label: 'Notes',
								position: { col: 1, row: 1, width: 8, height: 2 },
							},
						],
					} as unknown as ComponentConfig,
					body: null,
					children: {
						armor_class: sheetFence('value: 15'),
						hit_points: sheetFence('current: 18'),
						speed: sheetFence('value: 30'),
						notes: '\nOwes the ferryman two silver.\n\nMeet [[Old Tomas]] at the mill before the new moon.',
					},
				},
			],
		},
	},
	published: [],
	defaults: {},
};
