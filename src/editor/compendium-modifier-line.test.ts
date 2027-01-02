import { expect, it } from 'vitest';
import { after, modifierSentence, readModifierLines } from './compendium-modifier-line';

const NAMES = {
	variables: [
		{ id: 'armor_class', name: 'Armor class', also: [] },
		{ id: 'might', name: 'Might', also: [] },
		{ id: 'hp', name: 'Health', also: [] },
		{ id: '@saves', name: 'All saves', also: [] },
	],
};
const was = (change: string, applies = 'always') => ({ was: { change, applies } });

it.each([
	['@saves += 1', 'always', 'Adds 1 to All saves'],
	['armor_class += 2 as ward', 'while on', 'While on: adds 2 to Armor class (ward)'],
	['armor_class += dex_mod when might >= 3', 'always', 'When might >= 3: adds dex_mod to Armor class'],
	['armour += 2', 'always', 'Adds 2 to "armour"'],
	['@saves, @skills += 1', 'always', 'Adds 1 to All saves and "@skills"'],
	['might.value += 1', 'always', 'Adds 1 to Might'],
	// What counts under a variable and is not it.
	['hp.max += 5', 'always', 'Adds 5 to "hp.max"'],
	['armor_class += 1 note: wet', 'always', 'Adds 1 to Armor class and notes "wet"'],
])('says %s, %s', (change, applies, said) => {
	expect(modifierSentence(was(change, applies), NAMES)).toBe(said);
});

it.each(['armor plus 2', '@ += 1', '@saves, might += 1', 'might += hp +', ''])('has no sentence for %j', (change) => {
	expect(modifierSentence(was(change), NAMES)).toBeNull();
});

it('has none for one that does not say when it applies', () => {
	expect(modifierSentence({ was: { change: 'might += 1' } }, NAMES)).toBeNull();
	expect(modifierSentence({ typed: { change: { target: 'might', operator: 'add', amount: '' }, applies: 'always' } }, NAMES)).toBeNull();
});

it('says one that has none as its file has it, among the others', () => {
	expect(readModifierLines([{ change: 'might += 1', applies: 'always' }, { change: 'armor plus 2', applies: 'always' }], NAMES)).toBe('Adds 1 to Might\n{"change":"armor plus 2","applies":"always"}');
	expect(readModifierLines([], NAMES)).toBeNull();
});

it('goes on from the word of a button', () => {
	expect(after('Edit', 'Adds 1 to All saves')).toBe('Edit, adds 1 to All saves');
});
