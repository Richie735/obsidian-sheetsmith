import { describe, expect, it } from 'vitest';
import { filterValuesOf, optionsOf, sortReading } from './compendium-values';
import type { CompendiumEntry } from './parse/compendium';
import type { CompendiumKind, EntryValue, KindField } from './types';

const field = (id: string, type: KindField['type'], filter = true): KindField => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1), type, filter });

const RELIC: CompendiumKind = {
	id: 'relic',
	name: 'Relic',
	fields: [field('rank', 'number'), field('attuned', 'toggle'), field('tags', 'list'), field('text', 'prose', false)],
};

const entry = (name: string, values: Record<string, EntryValue>): CompendiumEntry =>
	({ tie: `core/${name}`, name, book: 'Core', kind: 'relic', values: new Map(Object.entries(values)), modifiers: [] });

const CLOCK = entry('clock', { rank: 10, attuned: true, tags: ['brass', 'loud'], text: 'Long.' });
const KEY = entry('key', { rank: 2, attuned: false });

describe('filterValuesOf', () => {
	it('reads only the fields shown as a column and filter, in the file\'s own words', () => {
		const { fields, values } = filterValuesOf(RELIC, [CLOCK, KEY]);
		expect(fields.map(({ label }) => label)).toEqual(['Rank', 'Attuned', 'Tags']);
		expect(values.map(({ words }) => words)).toEqual([
			[['10'], ['yes'], ['brass', 'loud']],
			[['2'], ['no'], []],
		]);
	});

	it('names the field on a line where the value alone says nothing', () => {
		const { values } = filterValuesOf(RELIC, [CLOCK, KEY]);
		expect(values.map(({ said }) => said)).toEqual([
			['Rank 10', 'Attuned: yes', 'brass, loud'],
			['Rank 2', 'Attuned: no', ''],
		]);
	});

	it('offers each value once, numbers by their size', () => {
		const { fields } = filterValuesOf(RELIC, [CLOCK, KEY, CLOCK]);
		expect(fields.map(({ options }) => options)).toEqual([['2', '10'], ['no', 'yes'], ['brass', 'loud']]);
	});

	it('takes another\'s words for a field and a value, and their order', () => {
		const { fields, values } = filterValuesOf(RELIC, [CLOCK, KEY], (id, value) => {
			if (id !== 'rank') return null;
			if (value === undefined) return { text: 'Tier' };
			return value === 10 ? { text: 'Master', order: 0 } : { text: 'Apprentice', order: 1 };
		});
		expect(fields[0]).toMatchObject({ label: 'Tier', options: ['Master', 'Apprentice'] });
		expect(values[1]?.said[0]).toBe('Apprentice');
	});
});

describe('filterValuesOf, for a list with groups', () => {
	it('reads the grouped field whether or not it is offered, a list of several as one value', () => {
		const { fields } = filterValuesOf({ ...RELIC, fields: [field('tags', 'list', false), field('rank', 'number')] }, [CLOCK, KEY], undefined, 'tags');
		expect(fields.map(({ label, options }) => [label, options])).toEqual([
			['Tags', ['brass, loud']],
			['Rank', ['2', '10']],
		]);
	});

	it('hands back each value a word was for, two that share one among them', () => {
		const { fields } = filterValuesOf(RELIC, [CLOCK, KEY], (id) => (id === 'rank' ? { text: 'Any' } : null));
		expect(fields[0]).toMatchObject({ options: ['Any'], called: [[10, 'Any'], [2, 'Any']] });
	});
});

describe('optionsOf', () => {
	it('puts words by name, a number in one by its size', () => {
		expect(optionsOf(['Book 10', 'Book 2', 'Book 10'])).toEqual(['Book 2', 'Book 10']);
	});
});

describe('sortReading', () => {
	it('is a number by its size, no before yes, a text or a list by its words, and null for nothing', () => {
		expect([3, false, true, 'marsh', ['a', 'b'], '', [], undefined].map(sortReading)).toEqual([
			{ value: 3 },
			{ value: 0 },
			{ value: 1 },
			{ value: 'marsh' },
			{ value: 'a, b' },
			null,
			null,
			null,
		]);
	});
});
