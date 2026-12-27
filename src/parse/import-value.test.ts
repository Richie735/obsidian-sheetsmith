import { describe, expect, it } from 'vitest';
import { KIND_FIELD_TYPES } from './compendium';
import { isEmptyValue, keyLike, nameKeyOf, readAs, SourceValue, typeFor, unsaidIn, valueAt, wordsOf } from './import-value';
import { spellingOf } from './json-spelling';

/** A value as a file with this text holds it. */
const said = (text: string): SourceValue => ({ value: JSON.parse(text) as unknown, spelled: spellingOf(text) });
const from = (value: unknown): SourceValue => said(JSON.stringify(value));
const short = (value: unknown): unknown => readAs(from(value), 'text');
const long = (value: unknown): unknown => readAs(from(value), 'prose');
const list = (value: unknown): unknown => readAs(from(value), 'list');
const is = (value: unknown): object => ({ state: 'value', value });

const DAMAGE = [{ type: 'Kinetic', val: '3d6+3' }, { type: 'Heat', val: 2 }];
const AURAS = [
	{ name: 'Ember aura', desc: 'Foes near it burn.' },
	{ name: 'Tide aura.', desc: ['Foes near it slip.', 'They may swim.'] },
];

describe('readAs', () => {
	it('reads text, a number, true and false as themselves', () => {
		expect(short(' 1 action ')).toEqual(is('1 action'));
		expect(short(3)).toEqual(is('3'));
		expect(short(true)).toEqual(is('yes'));
		expect(short(false)).toEqual(is('no'));
		expect(long('  Kept as it is. ')).toEqual(is('  Kept as it is. '));
	});

	it('reads an object with a name as its name', () => {
		const school = { index: 'ash', name: 'Ash', url: '/schools/ash' };
		expect(short(school)).toEqual(is('Ash'));
		expect(long(school)).toEqual(is('Ash'));
		expect(list(school)).toEqual(is(['Ash']));
	});

	it('reads a list of texts, or of things with a name, as each of them', () => {
		expect(short(['Ash', { Title: 'Tide' }, ''])).toEqual(is('Ash, Tide'));
		expect(list(['Ash', { Title: 'Tide' }, ''])).toEqual(is(['Ash', 'Tide']));
		expect(long(['One.', 'Two.'])).toEqual(is('One.\n\nTwo.'));
	});

	it('reads a list of things with a name and a text', () => {
		expect(short(AURAS)).toEqual(is('Ember aura, Tide aura.'));
		expect(long(AURAS)).toEqual(is('**Ember aura.** Foes near it burn.\n\n**Tide aura.** Foes near it slip.\n\nThey may swim.'));
	});

	it('reads a list of plain things with every value in it', () => {
		expect(short(DAMAGE)).toEqual(is('type: Kinetic, val: 3d6+3; type: Heat, val: 2'));
		expect(list(DAMAGE)).toEqual(is(['type: Kinetic, val: 3d6+3', 'type: Heat, val: 2']));
		expect(long(DAMAGE)).toEqual(is('type: Kinetic, val: 3d6+3\n\ntype: Heat, val: 2'));
	});

	it('reads any other object as its keys and values', () => {
		expect(short({ quantity: 1, unit: 'sp', damage_type: null })).toEqual(is('quantity: 1, unit: sp'));
		expect(long({ quantity: 1, minUnit: 'sp' })).toEqual(is('quantity: 1, min unit: sp'));
	});

	it('loses nothing of an object with a text and no name', () => {
		expect(long({ desc: ['One.', 'Two.'] })).toEqual(is('One.\n\nTwo.'));
		expect(long({ desc: 'Half.', dc_type: { name: 'Will' } })).toEqual(is('desc: Half., dc type: Will'));
	});

	it('puts a short value on one line', () => {
		expect(short('One\n  two')).toEqual(is('One two'));
		expect(list(['One\r\ntwo'])).toEqual(is(['One two']));
	});

	it('takes a number written as text, and nothing else that is no number', () => {
		expect(readAs(from('4'), 'number')).toEqual(is(4));
		for (const wrong of ['4th-level', '1e999', true, [4], { name: '4' }]) expect(readAs(from(wrong), 'number')).toEqual({ state: 'unfit' });
		expect(readAs(from('yes'), 'toggle')).toEqual({ state: 'unfit' });
		expect(readAs(from(false), 'toggle')).toEqual(is(false));
	});

	it('keeps the characters of a number', () => {
		expect(readAs(said('2.50'), 'number')).toEqual({ state: 'value', value: 2.5, spelled: '2.50' });
		expect(readAs(from('2.50'), 'number')).toEqual({ state: 'value', value: 2.5, spelled: '2.50' });
		expect(readAs(said('12345678901234567890'), 'text')).toEqual(is('12345678901234567890'));
		expect(readAs(said('{"cost": 1.0, "each": [{"of": 2.50}]}'), 'text')).toEqual(is('cost: 1.0, each: of: 2.50'));
	});

	it.each([null, '', '  ', [], {}, [{}, ''], { a: { b: null } }])('says nothing for %j, which is no loss', (value) => {
		for (const type of KIND_FIELD_TYPES) expect(readAs(from(value), type)).toEqual({ state: 'empty' });
	});

	it('does not fit a value nested more than eight deep, however deep', () => {
		const nested = (depth: number): SourceValue => said('['.repeat(depth) + '"in"' + ']'.repeat(depth));
		expect(readAs(nested(8), 'text')).toEqual(is('in'));
		for (const depth of [9, 10, 5000]) {
			for (const type of ['text', 'prose', 'list'] as const) expect(readAs(nested(depth), type)).toEqual({ state: 'unfit' });
		}
	});

	it('reads [object Object] nowhere', () => {
		const values = [DAMAGE, AURAS, { a: { b: [{ c: 1 }] } }, [{ name: { deep: 'x' } }], { name: 4, title: ['x'] }, [[{ a: 1 }], 'x']];
		for (const value of values) {
			for (const type of KIND_FIELD_TYPES) expect(JSON.stringify(readAs(from(value), type))).not.toContain('object Object');
		}
	});
});

describe('unsaidIn', () => {
	it('says what a reading leaves out', () => {
		expect(unsaidIn([{ name: 'Ash', url: '/a' }], 'list')).toBe('names');
		expect(unsaidIn([{ name: 'Ash', url: '' }], 'list')).toBeNull();
		expect(unsaidIn(AURAS, 'text')).toBe('names');
		expect(unsaidIn(AURAS, 'prose')).toBeNull();
		expect(unsaidIn([{ name: 'Bite', desc: 'It bites.', damage: DAMAGE }], 'prose')).toBe('texts');
		expect(unsaidIn(DAMAGE, 'text')).toBeNull();
		expect(unsaidIn({ of: [{ name: 'Ash', url: '/a' }] }, 'text')).toBe('names');
	});

	it('is what long text leaves out of an object it writes as a short one', () => {
		const effect = [{ type: 'fire', result: { name: 'Burn', text: 'Takes 1 damage' } }, { text: 'Long words' }];
		expect(readAs({ value: effect, spelled: undefined }, 'prose')).toEqual({ state: 'value', value: 'type: fire, result: Burn\n\nLong words' });
		expect(unsaidIn(effect, 'prose')).toBe('names');
		expect(unsaidIn([{ type: 'fire', result: { name: 'Burn' } }, { text: 'Long words' }], 'prose')).toBeNull();
	});
});

describe('typeFor', () => {
	it.each([
		['toggle', [true, false]],
		['number', [1, '2.00', -3]],
		['text', [true, 'If you wish']],
		['text', [1, 'Varies']],
		['text', ['1 action', '1 reaction']],
		['list', [['Ash'], ['Ash', 'Tide']]],
		['list', [[{ name: 'Ash', url: '/a' }]]],
		['text', [['Ash'], 'Tide']],
		['text', [DAMAGE]],
		['prose', [AURAS]],
		['prose', [['A paragraph.', { type: 'list', items: ['One'] }]]],
		['prose', ['One\ntwo']],
		['prose', [['x'.repeat(121)], ['short']]],
		['text', [...Array.from({ length: 10 }, () => 'short'), 'x'.repeat(121)]],
	])('makes %s of %j', (type, values) => {
		expect(typeFor((values as unknown[]).map(from))).toBe(type);
	});
});

describe('keys', () => {
	it('reads own keys only', () => {
		expect(valueAt(from({ a: 1 }), ['constructor']).value).toBeUndefined();
		expect(valueAt(from({ a: [1] }), ['a', '0']).value).toBeUndefined();
		expect(valueAt(said('{"__proto__": {"name": "In"}}'), ['__proto__', 'name']).value).toBe('In');
		expect(keyLike({ a: 1 }, 'constructor')).toBeUndefined();
		expect(nameKeyOf({ name: '', Label: 'x' })).toBe('Label');
	});

	it('reads a key as words', () => {
		expect(['casting_time', 'castingTime', 'casting-time', 'HP', '__'].map(wordsOf)).toEqual(['casting time', 'casting time', 'casting time', 'hp', '__']);
	});

	it('takes false and zero for something said', () => {
		expect([false, 0].map((one) => isEmptyValue(one))).toEqual([false, false]);
	});
});
