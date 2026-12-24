import { describe, expect, it } from 'vitest';
import { evaluate, FormulaError } from './expression';
import { faultInAnyBranch, SheetNames } from './every-branch';
import { parseFunctions } from './functions';
import { RowSetResult } from './rows';
import { TypedEffect } from '../types';

const { library } = parseFunctions([
	'half(score) = floor(score / 2)',
	'base = 2',
	'viaArmor = armor + 1',
	'viaVia(n) = n + viaArmor',
	'viaLuck = luck',
	'viaSpeed(armor) = armor + speed',
	'viaRows = sum(bag, armor)',
	'viaOwn = Level',
	'loop(n) = if(n > 0, loop(n - 1), 0)',
	'there = back',
	'back = there',
	'badCall = floor()',
]);
const names = new Set(['armor', 'armor.value', 'mod.armor', 'speed', 'speed.value', 'mod.speed', 'blank']);
const lists: Readonly<Record<string, RowSetResult>> = {
	bag: { rows: [{ label: 'Rope', values: { weight: 2, armor: 1 } }] },
	box: { rows: [{ label: 'Lid', values: { size: 1 } }] },
	empty: { rows: [] },
};
const rows: SheetNames['rows'] = (id, caller) => lists[id] ?? { error: `no rows for ${caller}` };
const sheet: SheetNames = { has: (name) => names.has(name), library, rows };

const fault = (amount: string, more: Partial<TypedEffect> = {}, own: string[] = ['Level'], targets = ['armor']) =>
	faultInAnyBranch({ target: 'armor', operator: 'add', amount, ...more }, new Set(own), new Set(targets), sheet);

const READS_ARMOR = 'it reads "armor", the value it changes';

/** Every place a fault can sit where working the change out today never reaches it. */
const BRANCHES: readonly [string, (text: string) => Parameters<typeof fault>][] = [
	['the branch taken', (text) => [text]],
	['the branch not taken', (text) => [`if(speed > 99, ${text}, 1)`]],
	['the far side of &&', (text) => [`if(speed > 99 && ${text} > 1, 1, 2)`]],
	['the far side of ||', (text) => [`if(speed < 99 || ${text} > 1, 1, 2)`]],
	['the condition', (text) => ['1', { when: `speed > 99 && ${text} > 1` }]],
	['a list', (text) => [`if(speed > 99, sum(box, ${text}), 1)`]],
	['a list in a list', (text) => [`if(speed > 99, sum(box, sum(box, ${text})), 1)`]],
];

describe('faultInAnyBranch', () => {
	it('takes the record\'s own name before the sheet\'s, and a row\'s before both', () => {
		expect(fault('armor')).toBe(READS_ARMOR);
		expect(fault('armor', {}, ['armor'])).toBeNull();
		expect(fault('sum(bag, armor)')).toBeNull();
		expect(fault('sum(bag, speed)', {}, [], ['speed'])).toBe('it reads "speed", the value it changes');
	});

	it('asks every list a name sits inside, the nearest first and then those round it', () => {
		// Rope answers `armor`, however many lists are walked between.
		expect(fault('sum(bag, sum(box, armor))')).toBeNull();
		expect(fault('sum(bag, sum(box, sum(box, armor)))')).toBeNull();
		expect(fault('sum(box, sum(bag, armor))')).toBeNull();
		expect(fault('sum(bag, 1) + sum(box, armor)')).toBe(READS_ARMOR);
	});

	it('does not judge a name only a row could answer', () => {
		expect(fault('sum(empty, luck)')).toBeNull();
		expect(fault('sum(empty, armor)')).toBeNull();
		expect(fault('sum(bag, sum(empty, armor.size))')).toBeNull();
		expect(fault('sum(bag, luck)')).toBeNull();
	});

	it('finds any member of a group it changes', () => {
		expect(fault('speed', {}, [], ['armor', 'speed'])).toBe('it reads "speed", the value it changes');
	});

	it('reads no option as a formula, and still reads its condition', () => {
		expect(fault('', { option: 'luck' })).toBeNull();
		expect(fault('', { option: 'luck', when: 'luck > 1' })).toBe('Unknown name "luck".');
	});

	it.each([
		'half(speed)',
		'base',
		'base()',
		'half(half(Level)) + base',
		'viaSpeed(3)',
		'viaRows',
		'speed.value',
		'mod.speed',
		'blank',
		'max(1, 2, 3)',
		'count(bag, weight > 1)',
		'if(true, 1, 2)',
	])('finds nothing wrong with %s, in any branch', (text) => {
		for (const [, put] of BRANCHES) expect(fault(...put(text))).toBeNull();
	});

	/*
	 * The evaluator is asked for the sentence, so this fails where the two drift.
	 * The one thing a branch cannot know is which row it would have stopped at.
	 */
	it.each([
		'floor()',
		'half(1, 2)',
		'sum(bag)',
		'count()',
		'count(bag, true, true)',
		'max()',
		'if(true, 1)',
		'sum(speed.value, 1)',
		'nope(1)',
		'count(self)',
		'count(chest)',
		'viaLuck',
		'mod.self',
		'viaOwn',
		'badCall',
		'there',
		'loop(2)',
	])('says of %s what the evaluator says, in any branch', (text) => {
		let said = '';
		try {
			evaluate(text, (name) => (names.has(name) ? 1 : undefined), {
				library,
				rows,
				base: (name) => (names.has(name) ? 1 : undefined),
			});
		} catch (error) {
			if (error instanceof FormulaError) said = error.message;
		}
		expect(said).not.toBe('');
		for (const [, put] of BRANCHES) expect(fault(...put(text))).toBe(said);
	});

	it.each([
		['half', '"half" is a function the layout defines; call it as half(score).'],
		['luck', 'Unknown name "luck".'],
	])('refuses %s outside a list, whose rows might answer it', (text, said) => {
		for (const [where, put] of BRANCHES) expect(fault(...put(text)), where).toBe(where.includes('list') ? null : said);
	});

	it('reads what a function reads, through another function and past its parameters', () => {
		expect(fault('if(speed > 99, viaVia(1), 1)')).toBe(READS_ARMOR);
		expect(fault('if(speed > 99, viaLuck, 1)')).toBe('Unknown name "luck".');
		// `armor` is this one's own parameter.
		expect(fault('if(speed > 99, viaSpeed(3), 1)')).toBeNull();
	});
});
