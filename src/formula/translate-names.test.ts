import { describe, expect, it } from 'vitest';
import { parseModifierPart, spellTypedEffect } from '../parse/modifier-cell';
import { TypedEffect } from '../types';
import { namesRead, translateChange, translateName, translateNames } from './translate-names';

const NAMES = new Map([
	['armor', 'armor_class'],
	['might', 'abilities.MIG'],
	['stats.might', 'power'],
	['stats', 'numbers'],
	['saves', 'saving_throws'],
]);

describe('translateName', () => {
	it('matches the longest mapped part, on a dot boundary', () => {
		expect(translateName('might', NAMES)).toBe('abilities.MIG');
		expect(translateName('might.value', NAMES)).toBe('abilities.MIG.value');
		expect(translateName('stats.might', NAMES)).toBe('power');
		expect(translateName('stats.wits.left', NAMES)).toBe('numbers.wits.left');
		expect(translateName('mighty', NAMES)).toBe('mighty');
		expect(translateName('all.might', NAMES)).toBe('all.might');
	});

	it('finds nothing inherited', () => {
		expect(translateName('constructor', NAMES)).toBe('constructor');
	});
});

describe('translateNames', () => {
	it.each([
		['might', 'abilities.MIG'],
		['might.value + might.left', 'abilities.MIG.value + abilities.MIG.left'],
		['mod.might', 'mod.abilities.MIG'],
		['mod.self + self', 'mod.self + self'],
		['mighty + might', 'mighty + abilities.MIG'],
		['floor( might/2 )', 'floor( abilities.MIG/2 )'],
		['stats.might>=3 && armor<2', 'power>=3 && armor_class<2'],
		['if(true, might, 0)', 'if(true, abilities.MIG, 0)'],
	])('reads %s as %s', (source, translated) => {
		expect(translateNames(source, NAMES)).toBe(translated);
	});

	it('leaves the per-row arguments of an aggregate alone, and translates what it walks', () => {
		expect(translateNames('sum(stats, might * 2) + might', NAMES)).toBe(
			'sum(numbers, might * 2) + abilities.MIG',
		);
		expect(translateNames('count(bag, armor)', NAMES)).toBe('count(bag, armor)');
	});

	it('returns text that does not tokenize unchanged', () => {
		expect(translateNames('might @ 2', NAMES)).toBe('might @ 2');
	});
});

/** A change as a compendium's file spells it, read as the file's reader does. */
function effectOf(change: string): TypedEffect {
	const part = parseModifierPart(change);
	if (part.kind !== 'typed') throw new Error(change);
	return part.effect;
}

describe('translateChange', () => {
	it.each([
		['armor += 2 as ward', 'armor_class += 2 as ward'],
		[
			'armor += floor(might / 2) as ward when might >= 3',
			'armor_class += floor(abilities.MIG / 2) as ward when abilities.MIG >= 3',
		],
		['stats.might >= 4', 'power >= 4'],
		['@saves, @skills += 1', '@saving_throws, @skills += 1'],
		['armor += 1 note: armor from might', 'armor_class += 1 note: armor from might'],
		['speed = 10', 'speed = 10'],
	])('reads %s as %s', (change, translated) => {
		expect(spellTypedEffect(translateChange(effectOf(change), NAMES))).toBe(translated);
	});
});

describe('namesRead', () => {
	it('is every name the amount and the condition read, once each', () => {
		expect(namesRead(effectOf('armor += might + mod.speed when might.value >= 3'))).toEqual([
			'might',
			'speed',
			'might.value',
		]);
		expect(namesRead(effectOf('@saves += sum(bag, weight)'))).toEqual(['bag']);
	});
});
