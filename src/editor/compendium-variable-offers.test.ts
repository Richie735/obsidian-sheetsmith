import { expect, it } from 'vitest';
import { searchVariables, spotAt } from './compendium-variable-offers';

const one = (id: string, name: string, ...also: string[]) => ({ id, name, also });
const ALL = [one('pace', 'Pace', 'Acceleration'), one('armor_class', 'Armor class', 'AC'), one('armor', 'Armor'), one('@saves', 'All saves')];
const ids = (found: readonly { id: string }[] | undefined): string[] => (found ?? []).map(({ id }) => id);

it('finds a variable by any of its names, and the closest first', () => {
	expect(ids(searchVariables(ALL, 'ac'))).toEqual(['armor_class', 'pace']);
	expect(ids(searchVariables(ALL, 'Armor'))).toEqual(['armor', 'armor_class']);
	expect(ids(searchVariables(ALL, 'class armor'))).toEqual(['armor_class']);
	expect(ids(searchVariables(ALL, '@sav'))).toEqual(['@saves']);
	expect(ids(searchVariables(ALL, ' '))).toEqual(ids(ALL));
	expect(searchVariables(ALL, 'tide')).toEqual([]);
});

it('takes the longest text before the caret that a name answers to', () => {
	expect(spotAt('2 + armor cl', 12, ALL)).toMatchObject({ start: 4, end: 12, before: '', word: null, fresh: null });
	expect(ids(spotAt('2 + armor cl', 12, ALL)?.variables)).toEqual(['armor_class']);
	// The words before it are no part of a name, so it is the one word.
	expect(spotAt('pace armo', 9, ALL)).toMatchObject({ start: 5, end: 9, word: 'armo' });
	// Not from the middle of one.
	expect(spotAt('mor cl', 6, ALL)).toMatchObject({ start: 4, word: 'cl' });
});

it('has nothing at a number, a function or no text', () => {
	for (const [text, caret] of [['10', 2], ['2 + ', 4], ['floor(armor)', 5], ['', 0]] as const) expect(spotAt(text, caret, ALL)).toBeNull();
});

it('takes the whole name the caret is in, and keeps mod. before it', () => {
	expect(spotAt('mod.arm + 1', 6, ALL)).toMatchObject({ start: 0, end: 7, before: 'mod.', fresh: { start: 0, before: 'mod.', id: 'arm' } });
});
