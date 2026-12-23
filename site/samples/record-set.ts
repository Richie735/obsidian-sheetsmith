/*
 * The Record set page's samples.
 *
 * A character's features, grouped by where each came from. Three records show
 * what a record can carry: a per-record ceiling typed (`/ 1`) and one that is a
 * formula (`/ prof`), a field hidden by a condition (Night Eyes recharges never,
 * so it draws no Uses), two fields that appear only inside the opened record,
 * and a Computed card counting the records with a use left. The layout binds two
 * resets, which the layout block prints; the example draws no rest buttons, since
 * the sheet view draws those, not `src/standalone/`.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';
import { fenceBlock, sheetFence } from './files';

export const RECORD_SET_PAGE: ComponentPage = {
	type: 'record-set',
	examples: {
		'record-set': {
			layoutName: 'Record set example',
			columns: 8,
			triggers: ['Short rest', 'Long rest'],
			documented: 'features',
			// Sortable, and opened in the note's order: the reader presses the
			// button to see the order change (`Example['sort']`).
			sort: {},
			samples: [
				{
					config: {
						id: 'features',
						type: 'record-set',
						label: 'Features',
						recordName: 'Feature',
						groupBy: 'Origin',
						fields: [
							{ key: 'Timing' },
							{ key: 'Uses', type: 'number', maxSource: 'record', visibleWhen: 'Recharge != 0' },
							{
								key: 'Recharge',
								type: 'level',
								input: 'select',
								levels: ['None', 'Short rest', 'Long rest'],
								placement: 'body',
							},
							{ key: 'Origin', placement: 'body' },
						],
						reset: [
							{ trigger: 'Short rest', column: 'Uses', where: 'Recharge == 1', action: 'full' },
							{ trigger: 'Long rest', column: 'Uses', where: 'Recharge != 0', action: 'full' },
						],
						position: { col: 1, row: 1, width: 5, height: 5 },
					} as ComponentConfig,
					body: [
						'',
						'### Steady Breath',
						fenceBlock('Timing: Bonus action', 'Uses: 0 / 1', 'Recharge: 1', 'Origin: Training'),
						'Catch your breath and recover a little of your strength.',
						'',
						'### Rallying Call',
						fenceBlock('Timing: Action', 'Uses: 2 / prof', 'Recharge: 2', 'Origin: Training'),
						'Call out to your allies. Each one who hears you steadies their nerve.',
						'',
						'### Night Eyes',
						fenceBlock('Timing: Always', 'Recharge: 0', 'Origin: Heritage'),
						'You see in dim light as well as in daylight.',
						'',
					].join('\n'),
				},
				{
					config: {
						id: 'prof',
						type: 'card',
						label: 'Proficiency bonus',
						hideNote: true,
						position: { col: 6, row: 1, width: 3, height: 1 },
					} as ComponentConfig,
					body: sheetFence('value: 3'),
				},
				{
					config: {
						id: 'ready',
						type: 'card',
						label: 'Ready to use',
						derived: 'count(features, Uses > 0)',
						signed: false,
						hideValue: true,
						hideNote: true,
						position: { col: 6, row: 2, width: 3, height: 1 },
					} as ComponentConfig,
					body: null,
				},
			],
		},
	},
	published: [],
	defaults: { recordName: 'Record' },
};
