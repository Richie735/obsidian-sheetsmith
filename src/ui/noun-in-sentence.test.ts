import { describe, expect, it } from 'vitest';
import { countOf, isAcronym, nounInSentence, pluralInSentence } from './noun-in-sentence';

describe('nounInSentence', () => {
	it('takes a noun in capitals throughout as an acronym, and nothing else', () => {
		expect([isAcronym('NPC'), isAcronym('Familiar'), isAcronym('A'), isAcronym('NPC 2')]).toEqual([
			true,
			false,
			false,
			true,
		]);
	});

	it('keeps an acronym and lowercases any other noun, and is idempotent', () => {
		expect(['NPC', 'Feature', 'Wild Shape'].map(nounInSentence)).toEqual(['NPC', 'feature', 'wild shape']);
		expect(nounInSentence(nounInSentence('Feature'))).toBe('feature');
	});

	it('says more than one of them the same way', () => {
		expect(['NPC', 'Spell'].map(pluralInSentence)).toEqual(['NPCs', 'spells']);
	});

	it('counts them the same way', () => {
		expect([countOf(1, 'NPC'), countOf(2, 'NPC'), countOf(0, 'Feature')]).toEqual(['1 NPC', '2 NPCs', '0 features']);
	});
});
