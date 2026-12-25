import { describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { gameNames, modifierFaults, modifierHints } from './compendium-modifier';

const always = (change: string) => ({ typed: { change, applies: 'always' as const } });
const NAMES = { values: ['armor', 'might'], bonusTypes: ['ward'] };

describe('the names a game uses', () => {
	const system = systemOf({
		'system.json': EMBERFALL_SYSTEM,
		'core.json': {
			book: CORE_RULES.book,
			entries: [
				{ id: 'a', kind: 'spell', name: 'A', modifiers: [{ change: 'armor += might as Ward', applies: 'always' }] },
				{ id: 'b', kind: 'spell', name: 'B', modifiers: [{ change: 'speed += 1 as ward', applies: 'always' }] },
			],
		},
	});

	it('are what its modifiers change and read, once each', () => {
		expect(gameNames(system, null)).toEqual({ values: ['armor', 'might', 'speed'], bonusTypes: ['Ward'] });
	});

	it('leave out those of the entry being written', () => {
		expect(gameNames(system, 'CORE-RULES/b').values).toEqual(['armor', 'might']);
	});
});

describe('a fault', () => {
	it('is never found in a modifier nobody touched', () => {
		expect(modifierFaults({ was: { change: 'armor plus two' } })).toEqual([]);
	});

	it('is a bonus type that would read as a rule', () => {
		const typed = { change: { target: 'armor', operator: 'add' as const, amount: '2', bonusType: 'ward when wet' }, applies: 'always' as const };
		expect(modifierFaults({ typed }).map(({ part }) => part)).toEqual(['bonusType']);
	});

	it('is when it applies, left unsaid', () => {
		expect(modifierFaults({ typed: { change: 'armor += 2', applies: '' } })).toEqual([{ part: 'applies', said: 'Say when it applies.' }]);
	});
});

describe('a hint', () => {
	it('names what the game uses, a few of them', () => {
		expect(modifierHints(always('armour += 2'), 'Emberfall', NAMES)).toEqual([
			{ part: 'change', said: 'No other Emberfall modifier uses "armour". They use armor and might.' },
		]);
		const many = { values: ['a', 'b', 'c', 'd', 'e', 'f'], bonusTypes: [] };
		expect(modifierHints(always('z += 2'), 'Emberfall', many)[0]?.said).toContain('They use a, b, c, d, e and others.');
	});

	it('has nothing to say of a name the game uses, or where nothing else uses any but to say so', () => {
		expect(modifierHints(always('armor += floor(might / 2)'), 'Emberfall', NAMES)).toEqual([]);
		expect(modifierHints(always('armor += 1'), 'Emberfall', { values: [], bonusTypes: [] })[0]?.said).toBe(
			'No other Emberfall modifier uses "armor".',
		);
	});
});
