import { describe, expect, it } from 'vitest';
import { partsOf, settledVariable, unfitForVariable, variableDifference, withTypedVariable } from './compendium-typed-variable';

const ARMOR = { id: 'armor', name: 'Armor', also: ['AR'], heading: 'Defense', weight: 2.5 };

describe('a new variable', () => {
	it('is spelled as its name is until a spelling is typed', () => {
		expect(partsOf({}, { name: 'Armor class' }).id).toBe('armor_class');
		expect(partsOf({}, { name: 'Armor class', id: 'ac' }).id).toBe('ac');
		expect(partsOf({}, { name: 'Armor class', id: '' }).id).toBe('');
	});

	it('has the keys that were given something, in the order of the format', () => {
		expect(JSON.stringify(withTypedVariable({}, { heading: ' Defense ', also: ['AC', ' ', 'AC'], name: ' Armor class ' }))).toBe(
			'{"id":"armor_class","name":"Armor class","also":["AC"],"heading":"Defense"}',
		);
		expect(withTypedVariable({}, { name: 'Ward', also: [''], heading: '' })).toEqual({ id: 'ward', name: 'Ward' });
	});

	it('is nothing typed once its boxes are empty again, but for a spelling emptied beside a name', () => {
		expect(settledVariable({ name: ' ', id: '', also: [''], heading: '' }, {})).toEqual({});
		expect(settledVariable({ name: 'Ward', id: '' }, {})).toEqual({ name: 'Ward', id: '' });
	});
});

describe('a change to one', () => {
	it('is only what was typed, with what no box shows kept', () => {
		expect(withTypedVariable(ARMOR, { name: 'Armour' })).toEqual({ ...ARMOR, name: 'Armour' });
		expect(withTypedVariable(ARMOR, {})).toEqual(ARMOR);
	});

	it('takes the key of a part that was emptied', () => {
		expect(withTypedVariable(ARMOR, { also: [], heading: ' ' })).toEqual({ id: 'armor', name: 'Armor', weight: 2.5 });
	});

	it('is none where the file says it already', () => {
		expect(settledVariable({ name: 'Armor ', id: 'armor', also: ['AR', ''], heading: 'Defense' }, ARMOR)).toEqual({});
		expect(settledVariable({ name: 'hp' }, { id: 'hp' })).toEqual({});
		expect(settledVariable({ id: 'Armor' }, ARMOR)).toEqual({ id: 'Armor' });
		expect(settledVariable({ id: '' }, ARMOR)).toEqual({ id: '' });
	});

	it('is refused where it would erase a part of the wrong type', () => {
		expect(unfitForVariable({ id: 'hp', also: 'HP' }, { also: ['Life'] })).toContain('"also"');
		expect(unfitForVariable({ id: 'hp', heading: 3 }, { heading: 'Life' })).toContain('"heading"');
		expect(unfitForVariable({ id: 'hp', also: 'HP', heading: 3 }, { name: 'Life' })).toBeNull();
	});
});

describe('two versions of one', () => {
	it('differ in the parts a form shows, and in no other', () => {
		expect(variableDifference(ARMOR, { ...ARMOR, name: 'A', also: ['AR', 'B'] })).toEqual(['name', 'also']);
		expect(variableDifference(ARMOR, { ...ARMOR, weight: 3 })).toBeNull();
	});
});
