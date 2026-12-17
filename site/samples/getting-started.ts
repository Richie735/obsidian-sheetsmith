/*
 * The getting-started page's example: what its steps build, and nothing more.
 *
 * Page-owned as a component page's are (`docs/features/user-docs-site.md`, the
 * fourth addendum), in the same `Example` shape, so the generator prints it,
 * the live example draws it and the tests walk it by the same routes.
 */

import type { ComponentConfig } from '../../src/types';
import type { Example } from './example';
import { sheetFence } from './files';

export const GETTING_STARTED_EXAMPLES: Readonly<Record<string, Example>> = {
	/*
	 * What the getting-started steps build, and nothing more: a Level card and a
	 * Pool whose max reads it. No temporary points, since the steps set none.
	 */
	'getting-started': {
		layoutName: 'My first sheet',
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
				body: sheetFence('value: 3'),
			},
			{
				config: {
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					max: '10 + 6 * (level - 1)',
					position: { col: 2, row: 1, width: 3, height: 1 },
				} as ComponentConfig,
				body: sheetFence('current: 18'),
			},
		],
	},

};
