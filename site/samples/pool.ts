/*
 * The Pool page's samples.
 *
 * One example: a Level card and a Pool whose max is a formula reading it, so the
 * page shows a formula working on the same sheet. Typing 5 into Level moves the
 * max from 22 to 34. No function library: one formula reading one card says
 * what it needs to, and functions belong to the formula reference.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const POOL_PAGE: ComponentPage = {
	type: 'pool',
	examples: {
		pool: {
			layoutName: 'Pool example',
			columns: 6,
			documented: 'hit_points',
			samples: [
				{
					config: {
						id: 'level',
						type: 'card',
						label: 'Level',
						position: { col: 1, row: 1, width: 1, height: 1 },
					},
					body: '\n```sheet\nvalue: 3\n```',
				},
				{
					config: {
						id: 'hit_points',
						type: 'pool',
						label: 'Hit points',
						max: '10 + 6 * (level - 1)',
						hasTemp: true,
						position: { col: 2, row: 1, width: 3, height: 1 },
					} as ComponentConfig,
					body: '\n```sheet\ncurrent: 18\ntemp: 4\n```',
				},
			],
		},
	},
	published: [
		{ name: 'hit_points', meaning: 'The current points.', value: 18 },
		{ name: 'hit_points.max', meaning: 'The max, worked out from its formula.', value: 22 },
		{ name: 'hit_points.temp', meaning: 'The temporary points.', value: 4 },
	],
	defaults: {},
};
