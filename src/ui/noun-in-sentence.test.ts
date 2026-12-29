import { describe, expect, it } from 'vitest';
import { countOf, isAcronym, nounInSentence, pluralInSentence, pluralOf } from './noun-in-sentence';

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

	it('makes a plural by the end of the word, in the case it was given in', () => {
		const said: Record<string, string> = {
			Spell: 'Spells',
			NPC: 'NPCs',
			Species: 'Species',
			Feats: 'Feats',
			Class: 'Classes',
			Box: 'Boxes',
			Waltz: 'Waltzes',
			Witch: 'Witches',
			Wish: 'Wishes',
			Ability: 'Abilities',
			Ray: 'Rays',
			'Wild Shape': 'Wild Shapes',
		};
		expect(Object.keys(said).map(pluralOf)).toEqual(Object.values(said));
		expect(Object.keys(said).map(pluralInSentence)).toEqual(
			Object.values(said).map((plural) => (plural === 'NPCs' ? plural : plural.toLowerCase())),
		);
	});

	it('counts them the same way', () => {
		expect([countOf(1, 'NPC'), countOf(2, 'NPC'), countOf(0, 'Feature')]).toEqual(['1 NPC', '2 NPCs', '0 features']);
		expect([countOf(2, 'Ability'), countOf(3, 'Species'), countOf(1, 'Feats'), countOf(1200, 'Spell')]).toEqual(['2 abilities', '3 species', '1 feats', '1,200 spells']);
	});
});
