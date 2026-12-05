/*
 * The Group page's samples.
 *
 * A row of defenses held together under one heading: a Card and a Pool inside a
 * Group, and a Computed card outside it reading the Card by its own id, which is
 * the point the page makes. A group has no section in the note and no name of
 * its own; what it holds is stored and read exactly as at the top level.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';
import { sheetFence } from './files';

export const GROUP_PAGE: ComponentPage = {
	type: 'group',
	examples: {
		group: {
			layoutName: 'Group example',
			columns: 8,
			documented: 'defenses',
			samples: [
				{
					config: {
						id: 'defenses',
						type: 'group',
						label: 'Defenses',
						position: { col: 1, row: 1, width: 6, height: 1 },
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
						],
					} as unknown as ComponentConfig,
					body: null,
					children: { armor_class: sheetFence('value: 15'), hit_points: sheetFence('current: 18') },
				},
				{
					config: {
						id: 'touch',
						type: 'card',
						label: 'Touch defense',
						derived: 'armor_class - 4',
						signed: false,
						hideValue: true,
						hideNote: true,
						position: { col: 7, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [],
	defaults: {},
};
