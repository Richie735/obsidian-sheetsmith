/*
 * The Table page's samples.
 *
 * An inventory whose rows are all the character's own: the layout declares none
 * and lets characters add rows. A computed Load column, a total under Qty, and
 * two Computed cards aggregating the rows with `sum()` and `count()`. Adding a
 * row with a Qty and a Weight and marking it carried moves all three; a blank
 * Weight counts as 0, so a row with a Qty alone moves only the total.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const TABLE_PAGE: ComponentPage = {
	type: 'table',
	examples: {
		table: {
			layoutName: 'Inventory example',
			columns: 8,
			documented: 'inventory',
			// Sortable, and opened in the note's order: the reader presses the
			// button to see the order change (`Example['sort']`).
			sort: {},
			samples: [
				{
					config: {
						id: 'inventory',
						type: 'table',
						label: 'Inventory',
						rowHeader: 'Item',
						openRows: true,
						columns: [
							{ key: 'Qty', type: 'number', total: true },
							{ key: 'Weight', type: 'number' },
							{ key: 'Load', type: 'computed', formula: 'Qty * Weight' },
							{ key: 'Carried', type: 'toggle' },
						],
						position: { col: 1, row: 1, width: 6, height: 2 },
					} as ComponentConfig,
					body: [
						'',
						'| Item | Qty | Weight | Carried |',
						'|---|---|---|---|',
						'| Rope | 1 | 10 | yes |',
						'| Torch | 5 | 1 | yes |',
						'| Tent | 1 | 20 | no |',
					].join('\n'),
				},
				{
					config: {
						id: 'carried_load',
						type: 'card',
						label: 'Carried load',
						derived: 'sum(inventory, Load, Carried)',
						signed: false,
						hideValue: true,
						hideNote: true,
						position: { col: 7, row: 1, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
				{
					config: {
						id: 'things_carried',
						type: 'card',
						label: 'Things carried',
						derived: 'count(inventory, Carried)',
						signed: false,
						hideValue: true,
						hideNote: true,
						position: { col: 7, row: 2, width: 2, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [{ name: 'inventory.Qty', meaning: "The Qty column's total.", value: 7 }],
	defaults: { rowHeader: 'Name' },
};
