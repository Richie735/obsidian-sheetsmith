/*
 * A sheet whose modifiers' conditions are at fault
 * (`docs/features/field-change-conditions.md`, 3): the mark on every surface
 * that draws one, for the harness to photograph and for `view/stopped-mark.test.ts`
 * to read. One copy, so the texts the test asserts are on the sheet the owner
 * was shown.
 *
 * **What was done to it**: the Spells list once had a toggle keyed `Active`, and
 * the layout removed it. Initiative keeps a ring that applies and a note, so its
 * mark carries all three.
 */

import { ComponentConfig } from '../types';

export interface StoppedSample {
	config: ComponentConfig;
	body: string;
}

const fence = (...lines: string[]): string => ['```sheet', ...lines, '```'].join('\n');

/** The one definition, so an account names the layout as the place to put it right. */
export const STOPPED_DEFINITIONS = [
	{ name: 'Bless', changes: [{ target: 'saves.WIS', amount: '1', bonusType: 'ward' }], when: 'Active' },
];

export function stoppedSamples(): StoppedSample[] {
	const at = (col: number, row: number, width: number, height: number) => ({ col, row, width, height });
	return [
		{
			config: {
				id: 'armor_class',
				type: 'card',
				label: 'Armor class',
				position: at(1, 1, 3, 1),
				derived: '10 + mod.self',
				signed: false,
				hideValue: true,
				hideNote: true,
			} as ComponentConfig,
			body: '',
		},
		{
			config: {
				id: 'initiative',
				type: 'card',
				label: 'Initiative',
				position: at(4, 1, 3, 1),
				derived: '2 + mod.self',
				hideValue: true,
				hideNote: true,
			} as ComponentConfig,
			body: '',
		},
		{
			config: {
				id: 'size',
				type: 'card',
				label: 'Size',
				position: at(7, 1, 3, 1),
				options: [
					{ value: 'Medium' },
					{ value: 'Large' },
				],
				hideNote: true,
			} as ComponentConfig,
			body: fence('value: Medium'),
		},
		{
			config: {
				id: 'hp',
				type: 'pool',
				label: 'HP',
				position: at(10, 1, 3, 2),
				max: '30 + mod.self',
			} as ComponentConfig,
			body: fence('current: 22'),
		},
		{
			config: {
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				position: at(1, 2, 9, 2),
				entries: [
					// Beside the mark on a phone's three across, one name just fits and one breaks.
					{ key: 'DEX', name: 'Dexterity' },
					{ key: 'CON', name: 'Constitution' },
					{ key: 'WIS', name: 'Wisdom' },
				],
				derived: 'floor((value - 10) / 2) + mod.self',
				signed: true,
			} as ComponentConfig,
			body: fence('DEX: 14', 'CON: 16', 'WIS: 12'),
		},
		{
			config: {
				id: 'mana',
				type: 'pool',
				label: 'Mana',
				position: at(10, 3, 3, 2),
				max: '12',
				hasTemp: true,
			} as ComponentConfig,
			body: fence('current: 9', 'temp: 2'),
		},
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: at(1, 4, 5, 2),
				rowHeader: 'Skill',
				rows: [
					{ label: 'Perception', key: 'perception' },
					{ label: 'Stealth', key: 'stealth' },
				],
				columns: [
					{
						key: 'Total',
						type: 'computed',
						formula: 'Rank + mod.self',
						signed: true,
						publish: true,
					},
					{ key: 'Training', type: 'level', levels: ['Untrained', 'Proficient'] },
					{ key: 'Rank', type: 'number', total: true },
				],
			} as ComponentConfig,
			body: '| Skill | Training | Rank |\n| --- | --- | --- |\n| Perception | 1 | 3 |\n| Stealth | 0 | 1 |\n',
		},
		{
			config: {
				id: 'saves',
				type: 'roster',
				label: 'Saves',
				position: at(6, 4, 4, 3),
				rowHeader: 'Save',
				stats: [{ key: 'WIS', name: 'Wisdom' }],
				derived: 'floor((value - 10) / 2) + mod.self',
				signed: true,
				columns: [
					{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'] },
					{
						key: 'Total',
						type: 'computed',
						formula: 'stat + Prof * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
				rows: [{ label: 'Resolve', stat: 'WIS', key: 'resolve' }],
			} as ComponentConfig,
			body: `${fence('WIS: 12')}\n\n| Save | Prof |\n| --- | --- |\n| Resolve | 1 |\n`,
		},
		{
			config: {
				id: 'fatigue',
				type: 'track',
				label: 'Fatigue',
				position: at(10, 5, 3, 1),
				count: '4 + mod.self',
			} as ComponentConfig,
			body: fence('value: 1'),
		},
		{
			config: {
				id: 'spells',
				type: 'record-set',
				label: 'Spells',
				position: at(1, 7, 12, 4),
				recordName: 'Spell',
				fields: [
					{ key: 'Range', type: 'text' },
					{ key: 'Modifiers', type: 'modifier' },
				],
			} as ComponentConfig,
			body: [
				'### Lantern ward',
				fence(
					`Modifiers: ${[
						'armor_class += 2 as ward when Active',
						'initiative += 2 as ward when Active',
						'abilities.DEX += 2 as ward when Active',
						'abilities.CON += 2 as ward when Active',
						'hp.max += 5 when Active',
						'mana.temp >= 5 when Active',
						'skills.perception += 2 when Active',
						'skills.stealth >= 1 in Training when Active',
						'skills.Rank += when Active note: Doubled in the dark',
					].join('; ')}`,
				),
				'### Giant shape',
				fence(
					`Modifiers: ${[
						'size = option: Large when Active',
						'fatigue.count += 2 when Active',
						'saves.resolve = 1 in Prof when Active',
						'Bless',
					].join('; ')}`,
				),
				'### Ring of readiness',
				fence('Modifiers: initiative += 3 as item; initiative += note: Roll twice, take the higher'),
			].join('\n\n'),
		},
	];
}
