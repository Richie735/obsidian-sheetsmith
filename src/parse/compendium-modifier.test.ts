import { describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { finishedModifier, gameNames, isTarget, modifierFaults, modifierHints, unfinishedIn } from './compendium-modifier';

const always = (change: string) => ({ typed: { change, applies: 'always' as const } });
const NAMES = { values: ['armor', 'might'], variables: [], unlisted: [], bonusTypes: ['ward'] };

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
		expect(gameNames(system, null)).toEqual({ values: ['armor', 'might', 'speed'], variables: [], unlisted: ['armor', 'might', 'speed'], bonusTypes: ['Ward'] });
	});

	it('leave out those of the entry being written', () => {
		expect(gameNames(system, 'CORE-RULES/b').values).toEqual(['armor', 'might']);
	});
});

const WARD = { id: 'ward', name: 'Ward', also: ['Glow'] };

it('offers what a game lists beside what its modifiers use, but no group', () => {
	const system = systemOf({
		'system.json': { ...EMBERFALL_SYSTEM, variables: [WARD, { id: 'armor' }, { id: '@saves' }] },
		'core.json': { book: CORE_RULES.book, entries: [{ id: 'a', kind: 'spell', name: 'A', modifiers: [{ change: 'armor += might', applies: 'always' }] }] },
	});
	expect(gameNames(system, null)).toEqual({ values: ['armor', 'might', 'ward'], variables: [WARD, { id: 'armor', name: 'armor', also: [] }, { id: '@saves', name: '@saves', also: [] }], unlisted: ['might'], bonusTypes: [] });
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

describe('a modifier that is not finished', () => {
	it('says so where nobody touched it, which stops no save', () => {
		const was = { change: 'armor += might +', applies: 'always' };
		expect(unfinishedIn({ was }).map(({ part }) => part)).toEqual(['amount']);
		expect(modifierFaults({ was })).toEqual([]);
		expect(finishedModifier({ was })).toBeNull();
	});

	it('is a list of groups that changes nothing, which can still be saved', () => {
		for (const change of ['@ += 1', '@saves, armor += 1']) {
			expect(modifierFaults(always(change))).toEqual([]);
			expect(unfinishedIn(always(change)).map(({ part }) => part)).toEqual(['change']);
		}
		expect(unfinishedIn(always('@saves, @skills += 1'))).toEqual([]);
	});

	it('reads as it will be written once it is', () => {
		expect(finishedModifier({ typed: { change: { target: 'armor', operator: 'add', amount: ' 2 ' }, applies: 'while on' } })).toEqual({
			effect: { target: 'armor', operator: 'add', amount: '2' },
			applies: 'while on',
		});
	});
});

it('can change one value, or groups alone', () => {
	expect(['armor', 'hp.max', '@saves', '@saves, @skills'].map(isTarget)).toEqual([true, true, true, true]);
	expect(['', 'armor class', '@', '@saves, armor'].map(isTarget)).toEqual([false, false, false, false]);
});

describe('a hint', () => {
	it('names what the game uses, a few of them', () => {
		expect(modifierHints(always('armour += 2'), 'Emberfall', NAMES)).toEqual([
			{ part: 'change', said: 'No other Emberfall modifier uses "armour". They use armor and might.' },
		]);
		const many = { values: ['a', 'b', 'c', 'd', 'e', 'f'], variables: [], unlisted: [], bonusTypes: [] };
		expect(modifierHints(always('z += 2'), 'Emberfall', many)[0]?.said).toContain('They use a, b, c, d, e and others.');
	});

	it('has nothing to say of a name the game uses, or where nothing else uses any but to say so', () => {
		expect(modifierHints(always('armor += floor(might / 2)'), 'Emberfall', NAMES)).toEqual([]);
		expect(modifierHints(always('armor += 1'), 'Emberfall', { values: [], variables: [], unlisted: [], bonusTypes: [] })[0]?.said).toBe(
			'No other Emberfall modifier uses "armor".',
		);
	});
});

describe('a hint in a game that lists variables', () => {
	const LISTED = { values: ['armor', 'might', 'renown'], variables: ['armor', 'might', '@saves'].map((id) => ({ id, name: id, also: [] })), unlisted: [], bonusTypes: [] };
	const fields = (target: string, amount: string, when?: string) =>
		modifierHints({ typed: { change: { target, operator: 'add', amount, ...(when === undefined ? {} : { when }) }, applies: 'always' } }, 'Emberfall', LISTED);

	it('says a name is not one of them, though another modifier uses it', () => {
		expect(fields('armour', '2')).toEqual([
			{ part: 'target', said: '"armour" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables.' },
		]);
		expect(fields('armor', 'renown')).toEqual([
			{ part: 'amount', said: '"renown" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables.' },
		]);
	});

	it('names the one that differs only in capitals', () => {
		expect(fields('Armor', '1')).toEqual([
			{ part: 'target', said: '"Armor" is not one of Emberfall\'s variables, but armor is. Formulas tell capitals apart.' },
		]);
	});

	it('says that a name in a condition may be a field of the record', () => {
		expect(fields('armor', '1', 'worn')).toEqual([
			{
				part: 'when',
				said: '"worn" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables. It may also be a field of the record.',
			},
		]);
	});

	it('judges a name as its use is counted', () => {
		expect(fields('might.value', 'mod.might + armor.base')).toEqual([]);
		expect(fields('armour.value', '1')[0]?.said).toContain('"armour" is not one of');
	});

	it('judges each group, which it never does without a list', () => {
		expect(fields('@saves', '1')).toEqual([]);
		expect(fields('@saves, @skills', '1')).toEqual([
			{ part: 'target', said: '"@skills" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables.' },
		]);
		expect(modifierHints(always('@skills += 1'), 'Emberfall', NAMES)).toEqual([]);
	});

	it('does not send a word of formulas to the list, which refuses it', () => {
		expect(fields('sum', '1')).toEqual([{ part: 'target', said: '"sum" is not one of Emberfall\'s variables. Check the spelling.' }]);
	});

	it('says one thing once of a change that is one line, and nothing of one nobody touched', () => {
		expect(modifierHints(always('armor += tide + tide.value'), 'Emberfall', LISTED)).toEqual([
			{ part: 'change', said: '"tide" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables.' },
		]);
		expect(modifierHints({ was: { change: 'armour += 2', applies: 'always' } }, 'Emberfall', LISTED)).toEqual([]);
	});
});
