import { describe, expect, it } from 'vitest';
import { KindField } from '../types';
import {
	canWrite,
	changeText,
	converted,
	differenceOf,
	fitsFields,
	isUntouched,
	modifierJson,
	modifierSays,
	sameModifiers,
	sameTyped,
	settled,
	showsStill,
	spellingTyped,
	TypedEntry,
	TypedModifier,
	TypedValue,
	unfitFor,
	untouchedModifiers,
	valueOf,
	withTyped,
	typedAs,
	typedFrom,
} from './compendium-typed';
import { spellingOf } from './json-spelling';

const field = (id: string, type: KindField['type']): KindField => ({ id, name: id, type, filter: false });
const ENTRY = {
	id: 'tide-step',
	kind: 'spell',
	name: 'Tide step',
	page: 12,
	fields: { level: 2, mood: 'grim', text: 'You step.\r\nIt is wet.' },
	modifiers: [{ change: 'armor += 2', applies: 'always', why: 'wet' }],
};
const withField = (id: string, value: TypedValue): TypedEntry => ({ fields: { [id]: value } });

describe('a value of another type than its field has', () => {
	const entry = { fields: { hue: 2.5 } };
	const hue = field('hue', 'text');

	it('is the text its file has for a number, and nothing where that file holds another by now', () => {
		const spelled = spellingOf('{"fields":{"hue":2.50}}');
		expect(converted(entry, hue, { raw: entry, spelled })).toEqual({ type: 'text', value: '2.50' });
		expect(converted(entry, hue, { raw: { fields: { hue: 3 } }, spelled })).toBeNull();
		expect(converted(entry, hue, null)).toBeNull();
	});
});

describe('the characters of a number that came from a file', () => {
	const level = { type: 'number', value: '2.5' } as const;
	const row = { was: { change: 'a += 1', ref: 2.5 } };

	it('are no difference in what was typed', () => {
		expect(sameTyped({ fields: { level }, modifiers: [row] }, { fields: { level: { ...level, spelled: '2.50' } }, modifiers: [{ ...row, spelled: { ref: '2.50' } }] })).toBe(true);
		expect(sameTyped({ fields: { level } }, { fields: { level: { ...level, value: '2.50' } } })).toBe(false);
		expect(sameTyped({ modifiers: [row] }, { modifiers: [] })).toBe(false);
		expect(sameTyped({}, { modifiers: [] })).toBe(false);
		// A kind's fields are held the same way, and none has any.
		expect(sameTyped({ fields: { crew: { name: 'Crew' } } }, { fields: { crew: { name: 'Hands' } } })).toBe(false);
	});

	it('are gone from a field once it is typed in, and stay where what is typed cannot be written', () => {
		const spelled = spellingOf('{ "fields": { "level": 2.50, "n": 1.0 }, "page": 1e3 }');
		expect(spellingTyped(spelled, { fields: { level } })).toEqual({ fields: { n: '1.0' }, page: '1e3' });
		expect(spellingTyped(spelled, { fields: { level: { ...level, value: '2.x' } } })).toEqual(spelled);
		expect(spellingTyped(undefined, { fields: { level: { ...level, spelled: '2.50' } } })).toEqual({ fields: { level: '2.50' } });
	});
});

describe('a number from a file whose field has another type by now', () => {
	it.each([
		['12345678901234567000', '12345678901234567891', '12345678901234567891'],
		['2.5', '2.50', '2.50'],
		['3', '2.50', '3'],
		['2.', undefined, '2.'],
	])('%s is a text with the characters of its file, while it is that number: %s', (value, spelled, wanted) => {
		const typed = { type: 'number', value, ...(spelled === undefined ? {} : { spelled }) } as const;
		expect(typedAs({ type: 'text' }, typed)).toMatchObject({ type: 'text', value: wanted });
		expect(typedAs({ type: 'list' }, typed)).toMatchObject({ type: 'list', value: [wanted] });
		expect(typedAs({ type: 'number' }, typed)).toBe(typed);
	});

	const TYPES = ['number', 'text', 'prose', 'list', 'toggle'] as const;
	const ways = TYPES.flatMap((one) => TYPES.flatMap((two) => TYPES.map((three) => [one, two, three] as const)));
	const through = (types: readonly KindField['type'][], typed: TypedValue): TypedValue => types.reduce((held, type) => typedAs({ type }, held), typed);

	it.each(['2.50', '1.0', '1e3', '12345678901234567891', '1e999', '-0', '7'])('is that number again once the field is one again, by any way: %s', (text) => {
		const base = { fields: { level: Number(text) } };
		const typed = typedFrom('number', Number(text), spellingOf(text));
		const then = { base: {}, typed: withField('level', typed) };
		for (const way of ways) {
			expect(through([...way, 'number'], typed)).toEqual(typed);
			for (const types of [way, [...way, 'number' as const]]) {
				const now = { base: {}, typed: withField('level', through(types, typed)) };
				expect(showsStill({ id: 'level', type: 'number' }, then, now)).toBe(true);
				// Saved as it is by then, which a number too large to be one cannot be.
				if (text !== '1e999') expect(showsStill({ id: 'level', type: 'number' }, then, { base: withTyped(base, now.typed), typed: {} })).toBe(true);
			}
		}
	});

	it('is as it was typed where it was typed, whichever type the field had', () => {
		for (const value of ['3.10', '1e3', '007']) {
			for (const typed of [{ type: 'text', value }, { type: 'number', value }, { type: 'list', value: [value] }] as const) {
				expect(typedAs({ type: 'number' }, typed)).toEqual({ type: 'number', value });
			}
		}
	});
});

describe('what was typed, as an entry', () => {
	it.each<[TypedValue, unknown]>([
		[{ type: 'text', value: '40 paces' }, '40 paces'],
		[{ type: 'text', value: ' ' }, undefined],
		[{ type: 'prose', value: 'One\n\nTwo' }, 'One\n\nTwo'],
		[{ type: 'number', value: ' -1.5 ' }, -1.5],
		[{ type: 'number', value: '.5' }, 0.5],
		[{ type: 'number', value: '' }, undefined],
		[{ type: 'toggle', value: false }, false],
		[{ type: 'toggle', value: null }, undefined],
		[{ type: 'list', value: ['Ash', '', 'Salt\nand sea'] }, ['Ash', 'Salt\nand sea']],
		[{ type: 'list', value: [' '] }, undefined],
	])('writes %j as %j', (typed, held) => {
		expect(canWrite(typed)).toBe(true);
		expect((withTyped(ENTRY, withField('new', typed)).fields as Record<string, unknown>).new).toEqual(held);
	});

	it.each(['two', '1e3', '0x10', '1,5', '-', 'Infinity', '1 2'])('cannot write "%s" as a number', (value) => {
		const typed = withField('level', { type: 'number', value });
		expect(canWrite({ type: 'number', value })).toBe(false);
		expect(withTyped(ENTRY, typed)).toEqual(ENTRY);
		expect(settled(typed, ENTRY)).toEqual(typed);
	});

	it('keeps every part nobody touched, the ones no field shows too', () => {
		expect(withTyped(ENTRY, { name: ' Fog step ', fields: { level: { type: 'number', value: '' } } })).toEqual({
			...ENTRY,
			name: 'Fog step',
			fields: { mood: 'grim', text: ENTRY.fields.text },
		});
	});

	it('writes no fields key for an entry that stays without any', () => {
		const bare = { id: 'a', kind: 'spell', name: 'A' };
		expect(withTyped(bare, withField('text', { type: 'text', value: '' }))).toEqual(bare);
	});

	it('takes replaces out, and an emptied list of modifiers', () => {
		const held = { ...ENTRY, replaces: 'core-rules/tide-step' };
		const now = withTyped(held, { stopReplacing: true, modifiers: [] });
		expect(Object.keys(now)).toEqual(['id', 'kind', 'name', 'page', 'fields']);
	});

	it('is refused where it would erase a part of another shape', () => {
		const typed = withField('level', { type: 'number', value: '3' });
		expect(unfitFor({ ...ENTRY, fields: ['a'] }, typed)).toMatch(/"fields" is not a set/);
		expect(unfitFor({ ...ENTRY, modifiers: 'armor' }, { modifiers: [] })).toMatch(/"modifiers" is not a list/);
		expect(unfitFor({ ...ENTRY, fields: ['a'] }, { name: 'B' })).toBeNull();
		expect(unfitFor(ENTRY, { ...typed, modifiers: [] })).toBeNull();
	});

	it('keeps only what the entry does not say yet', () => {
		const typed: TypedEntry = {
			name: 'Tide step',
			fields: { level: { type: 'number', value: '2.0' }, range: { type: 'text', value: 'Near' } },
			modifiers: untouchedModifiers(ENTRY),
		};
		expect(settled(typed, ENTRY)).toEqual(withField('range', { type: 'text', value: 'Near' }));
		expect(isUntouched(settled(typed, withTyped(ENTRY, typed)))).toBe(true);
	});
});

describe('a field as it is read', () => {
	it('is absent, wrong or a value', () => {
		expect(valueOf(ENTRY, field('range', 'text'))).toEqual({});
		expect(valueOf(ENTRY, field('level', 'number'))).toEqual({ value: 2 });
		expect(valueOf(ENTRY, field('level', 'text'))).toEqual({ wrong: true });
		expect(valueOf({ fields: { paths: [] } }, field('paths', 'list'))).toEqual({});
		// Not what an object answers for a name it was never given.
		expect(valueOf({ fields: {} }, field('constructor', 'text'))).toEqual({});
	});
});

describe('modifiers', () => {
	const typed = (change: string): TypedModifier => ({
		was: ENTRY.modifiers[0],
		typed: { change, applies: 'while on' },
	});

	it('keeps what no field shows, and the whole of one that says the same', () => {
		expect(modifierJson(typed('armor += 3'))).toEqual({ change: 'armor += 3', applies: 'while on', why: 'wet' });
		const same: TypedModifier = {
			was: { change: 'armor+=2', applies: 'always' },
			typed: { change: { target: 'armor', operator: 'add', amount: '2' }, applies: 'always' },
		};
		expect(modifierJson(same)).toBe(same.was);
	});

	it('says one as a line, or as it is written where it cannot be read', () => {
		expect(modifierSays({ change: 'armor+=2 as ward', applies: 'while on' })).toBe('armor += 2 as ward, while on');
		expect(modifierSays({ change: 'armor' })).toBe('{"change":"armor"}');
		expect(changeText({ was: 'armor' })).toBe('');
	});

	it('compares what two lists change, and how often', () => {
		const [ward, might] = [
			{ change: 'armor += 2 as ward', applies: 'always' },
			{ change: 'might = 4', applies: 'while on' },
		];
		expect(sameModifiers([ward, might], [might, { ...ward, change: 'armor+=2 as ward', note: 1 }])).toBe(true);
		expect(sameModifiers([ward], [ward, ward])).toBe(false);
		expect(sameModifiers([ward], [{ ...ward, applies: 'while on' }])).toBe(false);
		expect(sameModifiers([], [{ change: 'armor' }])).toBe(false);
	});

	it.each<[string, object | null]>([
		['armor += 2', { target: 'armor', operator: 'add', amount: '2' }],
		['armor = 2 as ward where: might > 3', null],
		['armor += 2 note: wet', null],
		['armor.worn += 2', { target: 'armor.worn', operator: 'add', amount: '2' }],
		['armor +=\n2', null],
		['armor += 2 +\nmight', { target: 'armor', operator: 'add', amount: '2 +\nmight' }],
		['@saves += 1', { target: '@saves', operator: 'add', amount: '1' }],
		['@saves, @skills += 1', { target: '@saves, @skills', operator: 'add', amount: '1' }],
		['@ += 1', null],
		['@saves, armor += 1', null],
		['armor', null],
		['size = option: Large', null],
	])('%s fits the fields: %j', (change, effect) => {
		expect(fitsFields(change)).toEqual(effect);
	});
});

describe('two versions of one entry', () => {
	const fields = [field('level', 'number'), field('text', 'prose')];
	it('differ only in what the form shows', () => {
		expect(differenceOf(ENTRY, { ...ENTRY, page: 13, fields: { ...ENTRY.fields, mood: 'calm' } }, fields.map(({ id }) => id))).toBeNull();
		expect(differenceOf(ENTRY, { ...ENTRY, fields: { ...ENTRY.fields, level: 3 } }, fields.map(({ id }) => id))).toMatchObject({
			name: false,
			fields: ['level'],
		});
		expect(differenceOf(ENTRY, { ...ENTRY, modifiers: [] }, fields.map(({ id }) => id))).toMatchObject({ modifiers: true, fields: [] });
	});
});
