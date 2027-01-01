import { describe, expect, it } from 'vitest';
import { bookWith, gameWith, using } from '../test/compendium-variables';
import { systemOf } from '../test/compendium-example';
import type { CompendiumSystem } from '../parse/compendium';
import { alsoListedSaid, deletingSaid, sharedSaid, unknownSaid, usedBySaid } from './compendium-variable-said';

/* The sentences of a variable's page (`docs/features/compendium-variables.md`, **A variable's page**). */

const WARD = { id: 'ward', name: 'Ward' };
const game = (variables: readonly unknown[], more: Readonly<Record<string, unknown>> = {}): CompendiumSystem =>
	systemOf({ 'system.sheetbook': JSON.parse(gameWith(variables)) as unknown, ...more });
/** Books that each list Ward, by their names. */
const listing = (...names: readonly string[]): Record<string, unknown> =>
	Object.fromEntries(names.map((name, at) => [`b${at}.sheetbook`, bookWith(`b${at}`, name, [], [WARD])]));
const own = (system: CompendiumSystem, at = 0) => {
	const one = system.listed.filter(({ id }) => id === 'ward')[at];
	if (one === undefined) throw new Error('no ward');
	return one;
};

it('counts who uses one', () => {
	expect([usedBySaid(0), usedBySaid(1), usedBySaid(9)]).toEqual(['Not used', '1 entry', '9 entries']);
});

describe('who else lists it', () => {
	it.each([
		[[], null],
		[['Tide'], 'Tide lists it too. This one is used.'],
		[['Tide', 'Salt'], 'Tide and Salt list it too. This one is used.'],
		[['Tide', 'Salt', 'Moss'], 'Tide, Salt and Moss list it too. This one is used.'],
		[['Tide', 'Salt', 'Moss', 'Reed'], 'Tide, Salt and 2 more list it too. This one is used.'],
	])('is %j', (names, said) => {
		const system = game([WARD], listing(...names));
		expect(alsoListedSaid(system, own(system))).toBe(said);
		expect(system.problems).toEqual([]);
	});

	it('is the file where that is of the same book, and which one is used where this is not', () => {
		const system = game([], { 'a.sheetbook': bookWith('tide', 'Tide', [], [WARD]), 'b.sheetbook': bookWith('tide', 'Tide', [], [WARD]) });
		expect(alsoListedSaid(system, own(system))).toBe('b.sheetbook lists it too. This one is used.');
		expect(alsoListedSaid(system, own(system, 1))).toBe('a.sheetbook lists it too. The one in a.sheetbook is used.');
		expect(system.problems).toEqual([]);
	});
});

describe('what deleting it comes to', () => {
	const core = bookWith('core', 'Core', [using('Ox belt', 'ward.max += 1'), using('Reed hat', 'ward += 1')]);
	it('names each name that is listed no more', () => {
		const system = game([WARD], { 'core.sheetbook': core });
		expect(deletingSaid(system, own(system))).toBe('2 entries use it. They keep working, and ward.max and ward are shown as names that are not listed.');
	});

	it('names none that something else lists, and the one that is used instead', () => {
		const under = game([{ id: 'ward.max', name: 'Most ward' }, { id: 'ward', name: 'Ward' }], { 'core.sheetbook': bookWith('core', 'Core', [using('Ox belt', 'ward.max += 1')]) });
		const max = under.listed[0];
		if (max === undefined) throw new Error('none');
		// It counts under ward from then on.
		expect(deletingSaid(under, max)).toBe('1 entry uses it. It keeps working.');
		const twice = game([WARD], listing('Tide'));
		expect(deletingSaid(twice, own(twice))).toBe('The one in Tide is used instead.');
	});
});

it('names three things that could not be read, and counts the rest', () => {
	const torn = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((name) => [`${name}.sheetbook`, '{']));
	const system = game([WARD], {
		...torn,
		'core.sheetbook': bookWith('core', 'Core', [using('Cracked charm', 'ward plus 1'), using('Split charm', 'ward += 1 +'), { id: 'x', kind: 'charm', modifiers: [{ change: 'ward += 1', applies: 'always' }] }]),
	});
	expect(unknownSaid(system, 'ward')[0]).toBe('a.sheetbook, b.sheetbook, c.sheetbook and 2 more could not be read, so entries in them may use ward. They would not change.');
	expect(unknownSaid(system, 'ward').at(-1)).toBe('Modifiers of Cracked charm in core.sheetbook and Split charm in core.sheetbook could not be read, so they may use ward. They would not change.');
	expect(unknownSaid(system, 'ward')).toHaveLength(3);
});

it('says which others go by a name, by either kind of name', () => {
	const system = game([WARD, { id: 'armor', name: 'Armor', also: ['Plate'] }]);
	expect(sharedSaid(system, 'armor', ['WARD'])).toBe('ward is called Ward too. Both are offered.');
	expect(sharedSaid(system, 'ward', ['plate'])).toBe('Armor is also called Plate. Both are offered.');
	expect(sharedSaid(system, 'ward', ['Ward', ''])).toBeNull();
});
