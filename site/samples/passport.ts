/*
 * The Passport page's samples.
 *
 * A character's header: the portrait, the name, and three fields, one of them
 * holding several values, so Class draws as two chips. The label is hidden, as a
 * header usually wants, so the face names itself.
 */

import type { ComponentConfig } from '../../src/types';
import type { ComponentPage } from './example';

export const PASSPORT_PAGE: ComponentPage = {
	type: 'passport',
	examples: {
		passport: {
			layoutName: 'Passport example',
			columns: 6,
			documented: 'character',
			samples: [
				{
					config: {
						id: 'character',
						type: 'passport',
						label: 'Character',
						hideLabel: true,
						fields: [
							{ key: 'class', name: 'Class', list: true },
							{ key: 'species', name: 'Species' },
							{ key: 'level', name: 'Level' },
						],
						position: { col: 1, row: 1, width: 6, height: 2 },
					} as ComponentConfig,
					body: [
						'',
						'![[Portrait.png]]',
						'',
						'```sheet',
						'name: Mira Thornwood',
						'class: Fighter 1; Wizard 4',
						'species: Half-elf',
						'level: 5',
						'```',
						'',
					].join('\n'),
				},
			],
			pictures: { 'Portrait.png': '/images/samples/portrait.svg' },
		},
	},
	published: [
		{ name: 'character.name', meaning: "The character's name.", value: 'Mira Thornwood' },
		{ name: 'character.class', meaning: 'The Class field, every value as written.', value: 'Fighter 1; Wizard 4' },
		{ name: 'character.species', meaning: 'The Species field.', value: 'Half-elf' },
		{ name: 'character.level', meaning: 'The Level field, a number.', value: 5 },
	],
	defaults: { nameKey: 'name' },
};
