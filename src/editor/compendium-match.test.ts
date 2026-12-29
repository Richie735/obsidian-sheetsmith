// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { COLUMN_TYPES, HOLDER_MAX_SOURCE } from '../components/column-types';
import { PickedField, pickRecord, takesEntryValue } from '../components/picked-record';
import { TEXT } from '../en';
import { EMBERFALL_FILES, systemOf } from '../test/compendium-example';
import { character, emberfallLayout, entryOn, sheetOf } from '../test/compendium-sheet';
import { CompendiumKind, EntryValue, KindField, KindFieldType } from '../types';
import { fieldsFilled, unmatchedSaid } from './compendium-match';

/*
 * Which fields a kind fills, and what is said of the rest
 * (`docs/features/compendium-editor-layout.md`, **The layout: choosing a kind
 * fills the fields**). That choosing one writes it, and in one step, is
 * `compendium-field.test.ts`'s.
 */

const one = (id: string, type: KindFieldType, name = id): KindField => ({ id, name, type, filter: false });
const kind = (...fields: KindField[]): CompendiumKind => ({ id: 'spell', name: 'Spell', fields });

/** What is said of a list with no text of its own for a picked record, unless it is given one. */
const unmatched = (of: CompendiumKind, fields: readonly PickedField[], template = ''): readonly string[] =>
	unmatchedSaid(of, fields, template);

/** What fills each field, by the field's key. */
const filled = (of: CompendiumKind, fields: readonly PickedField[]): Record<string, string> =>
	Object.fromEntries([...fieldsFilled(of, fields)].map(([{ key }, from]) => [key, from]));

const FIELDS: Readonly<Record<string, PickedField>> = {
	'an untyped field': { key: 'Range' },
	'a text': { key: 'Range', type: 'text' },
	'a number': { key: 'Range', type: 'number' },
	'a number whose maximum each record sets': { key: 'Range', type: 'number', maxSource: HOLDER_MAX_SOURCE },
	'a level': { key: 'Range', type: 'level', levels: ['Spark', 'First', 'Second'] },
	'a toggle': { key: 'Range', type: 'toggle' },
	'a computed': { key: 'Range', type: 'computed', formula: '1' },
	'a modifier': { key: 'Range', type: 'modifier' },
};

/** The table, a row for each field: which of a kind's types it takes. */
const TAKES: readonly (readonly [string, readonly KindFieldType[]])[] = [
	['an untyped field', ['text', 'number', 'toggle', 'list']],
	['a text', ['text', 'number', 'toggle', 'list']],
	['a number', ['number']],
	['a number whose maximum each record sets', ['number', 'text']],
	['a level', ['number', 'text']],
	['a toggle', ['toggle']],
	['a computed', []],
	['a modifier', []],
];

/** A value of each type, as an entry most often has it. */
const USUAL: Readonly<Record<KindFieldType, EntryValue>> = {
	text: 'Near',
	number: 2,
	toggle: true,
	list: ['Ash', 'Tide'],
	prose: 'A whip of sparks.\n\nIt clings.',
};
const TYPES = Object.keys(USUAL) as KindFieldType[];

const CELLS = TAKES.flatMap(([what, takes]) =>
	TYPES.map((type) => ({ what, type, fits: takes.includes(type), verb: takes.includes(type) ? 'takes' : 'does not take' })),
);

describe('the types that fit', () => {
	it.each(CELLS)('$what $verb $type', ({ what, type, fits }) => {
		const field = FIELDS[what] as PickedField;
		const named = { ...field, key: 'reach', name: 'Range' };
		const expected = (key: string): Record<string, string> => (fits ? { [key]: 'range' } : {});
		// By the name shown on both sides, by a key or an id, and in another spelling.
		expect(filled(kind(one('range', type, 'Range')), [named])).toEqual(expected('reach'));
		expect(filled(kind(one('range', type, 'How far')), [field])).toEqual(expected('Range'));
		expect(filled(kind(one('range', type, 'RANGE: ')), [{ ...named, name: '"range"' }])).toEqual(expected('reach'));
	});

	it('are the ones a pick converts', () => {
		const layout = emberfallLayout();
		const { readers, list } = sheetOf(layout, character('', 3));
		const { entry, source } = entryOn(layout, systemOf(EMBERFALL_FILES), 'core-rules/ember-lash');
		let asked = 0;
		for (const { what, type, fits } of CELLS) {
			const field = { ...(FIELDS[what] as PickedField), from: 'range' };
			if (!takesEntryValue(field)) continue;
			// A level's text is one of its names, and a maximum's a formula in the compendium's own words.
			const value = type !== 'text' ? USUAL[type] : what === 'a level' ? 'Spark' : what.includes('maximum') ? 'might' : USUAL.text;
			const { fields } = pickRecord(
				{ ...entry, values: new Map([['range', value]]), modifiers: [] },
				source,
				{ ...list, fields: [field] },
				readers,
			);
			expect(fields.Range !== undefined, `${what} from ${type}: ${String(fields.Range)}`).toBe(fits);
			asked++;
		}
		expect(asked).toBe(30);
	});

	it('leave out only a type that stores no value of an entry', () => {
		const every = kind(...TYPES.map((type) => one(type, type, 'Range')));
		for (const type of COLUMN_TYPES) {
			const field: PickedField = { key: 'Range', type };
			expect(fieldsFilled(every, [field]).size === 1, type).toBe(takesEntryValue(field));
		}
		const future = { key: 'Range', type: 'from-the-future' } as unknown as PickedField;
		expect(fieldsFilled(every, [future]).size).toBe(0);
		expect(unmatched(kind(one('range', 'text', 'Range')), [future])).toEqual([
			'Spell also has Range, which no field here takes.',
		]);
	});
});

describe('the names that are one', () => {
	it.each(['Casting time', 'casting_time', 'casting-time', ' CASTING  time! '])('reads %j as Casting time', (key) => {
		expect(filled(kind(one('ct', 'text', 'Casting time')), [{ key }])).toEqual({ [key]: 'ct' });
	});

	it('compares the names shown before a key or an id, whatever the order', () => {
		const of = kind(one('reach', 'text', 'Range'), one('range', 'text', 'Reach'));
		expect(filled(of, [{ key: 'range', name: 'Reach' }, { key: 'reach', name: 'Range' }])).toEqual({
			range: 'range',
			reach: 'reach',
		});
		// The first would take Range by its key, and the second shows that name.
		expect(filled(kind(one('r', 'text', 'Range')), [{ key: 'Range', name: 'Reach' }, { key: 'x', name: 'Range' }])).toEqual({
			x: 'r',
		});
	});

	it('takes no two names with no letter or digit for one', () => {
		expect(filled(kind(one('a', 'text', '***')), [{ key: '???' }, { key: 'x', name: '***' }])).toEqual({});
	});

	it('uses each field once, and none that fills something', () => {
		const of = kind(one('range', 'text', 'Range'));
		expect(filled(of, [{ key: 'Range' }, { key: 'range' }])).toEqual({ Range: 'range' });
		expect(filled(of, [{ key: 'Range' }, { key: 'Notes', from: 'range' }])).toEqual({});
		// One that stores nothing fills nothing, whatever a hand-edited file says.
		expect(filled(of, [{ key: 'Range' }, { key: 'Sum', type: 'computed', from: 'range' }])).toEqual({ Range: 'range' });
	});

	it('leaves what is set, and fills one that is set to nothing', () => {
		const of = kind(one('range', 'text', 'Range'), one('level', 'number', 'Level'));
		expect(filled(of, [{ key: 'Range', from: 'gone' }, { key: 'Level', from: '' }])).toEqual({ Level: 'level' });
	});

	it('goes past a namesake of a type that does not fit to one that does', () => {
		const of = kind(one('far', 'text', 'Range'), one('range', 'number', 'Paces'));
		expect(filled(of, [{ key: 'Range', type: 'number' }])).toEqual({ Range: 'range' });
		expect(unmatched(of, [{ key: 'Range', type: 'number' }])).toEqual([
			'Range can be filled from Spell, under "Filled from".',
			'Spell also has Range, which no field here takes.',
		]);
	});
});

describe('what was not matched', () => {
	const SPELL = kind(
		one('level', 'number', 'Level'),
		one('range', 'text', 'Range'),
		one('paths', 'list', 'Paths'),
		one('text', 'prose', 'Text'),
	);
	const LEVEL: PickedField = { key: 'Level', type: 'level', from: 'level' };
	const RANGE: PickedField = { key: 'Range', from: 'range' };

	it('names both sides, and gives a type that does not fit its reason', () => {
		expect(unmatched(SPELL, [LEVEL, { ...RANGE }, { key: 'Prepared', type: 'toggle' }])).toEqual([
			'Not filled: Prepared. Spell also has Paths, which no field here takes.',
		]);
		expect(unmatched(SPELL, [LEVEL, { key: 'Range', type: 'number' }, { key: 'Paths', from: 'paths' }])).toEqual([
			'Range is not filled, since Spell holds text there and this field is a number.',
		]);
	});

	it('is nothing once all is matched, a computed field, a modifier and a long text aside', () => {
		expect(
			unmatched(SPELL, [
				LEVEL,
				RANGE,
				{ key: 'Paths', from: 'paths' },
				{ key: 'Sum', type: 'computed' },
				{ key: 'Modifiers', type: 'modifier' },
			]),
		).toEqual([]);
	});

	it('is one side alone where the other is matched', () => {
		expect(unmatched(SPELL, [LEVEL, RANGE])).toEqual(['Spell also has Paths, which no field here takes.']);
		expect(unmatched(kind(), [{ key: 'Prepared' }, { key: 'Notes' }])).toEqual(['Not filled: Prepared and Notes.']);
	});

	it('calls a field that is on or off what Holds calls it', () => {
		const of = kind(one('prepared', 'text', 'Prepared'));
		expect(unmatched(of, [{ key: 'Prepared', type: 'toggle' }])).toEqual([
			`Prepared is not filled, since Spell holds text there and this field is ${TEXT.yesOrNo.toLowerCase()}.`,
		]);
	});

	it('says a long text is not one line', () => {
		expect(unmatched(kind(one('text', 'prose', 'Text')), [{ key: 'Text' }])).toEqual([
			'Text is not filled, since Spell holds long text there and this field is one line of text.',
		]);
	});

	it('still names a field of the kind the reason knows by another name', () => {
		expect(unmatched(kind(one('range', 'text', 'How far')), [{ key: 'range', name: 'Reach', type: 'number' }])).toEqual([
			'Spell also has How far, which no field here takes.',
			'Reach is not filled, since Spell holds text there and this field is a number.',
		]);
	});

	describe('the switch', () => {
		const ACTIVE: PickedField = { key: 'Active', type: 'toggle', whileOn: true };

		it('is not named as not filled, and any other empty toggle is', () => {
			expect(unmatched(SPELL, [LEVEL, RANGE, { key: 'Paths', from: 'paths' }, ACTIVE])).toEqual([]);
			expect(unmatched(kind(), [ACTIVE, { key: 'Prepared', type: 'toggle' }])).toEqual(['Not filled: Prepared.']);
			// Ticked where it is no toggle, it turns nothing on.
			expect(unmatched(kind(), [{ ...ACTIVE, type: 'number' }])).toEqual(['Not filled: Active.']);
		});

		it('is filled where the kind has it, and explained where the type does not fit', () => {
			expect(filled(kind(one('active', 'toggle', 'Active')), [ACTIVE])).toEqual({ Active: 'active' });
			expect(unmatched(kind(one('active', 'text', 'Active')), [ACTIVE])).toEqual([
				'Active is not filled, since Spell holds text there and this field is yes or no.',
			]);
		});
	});

	describe('what the text of a picked record names', () => {
		it('is not left over, and what it does not name is', () => {
			const of = kind(one('paths', 'list', 'Paths'), one('cost', 'number', 'Cost'));
			expect(unmatched(of, [], '*{paths}* for {cost}')).toEqual([]);
			expect(unmatched(of, [], '*{paths}*')).toEqual(['Spell also has Cost, which no field here takes.']);
			expect(unmatched(of, [], 'Paths')).toEqual(['Spell also has Paths and Cost, which no field here takes.']);
		});

		it('still leaves a type that does not fit explained', () => {
			expect(unmatched(SPELL, [LEVEL, { key: 'Range', type: 'number' }], '{range}, {paths}')).toEqual([
				'Range is not filled, since Spell holds text there and this field is a number.',
			]);
		});
	});

	describe('a field added later', () => {
		it('has one line of its own, and is on neither side of the other', () => {
			expect(unmatched(SPELL, [{ key: 'Level', type: 'level' }, RANGE, { key: 'Prepared', type: 'toggle' }])).toEqual([
				'Level can be filled from Spell, under "Filled from".',
				'Not filled: Prepared. Spell also has Paths, which no field here takes.',
			]);
			expect(unmatched(SPELL, [{ key: 'Level', type: 'level' }, { key: 'Range' }, { key: 'Paths' }])).toEqual([
				'Level, Range and Paths can be filled from Spell, under "Filled from".',
			]);
		});

		it('is each one choosing the kind again would fill, and no other', () => {
			// One field of the kind and two of the list with its name: the first takes it.
			const fields: PickedField[] = [{ key: 'Range' }, { key: 'range' }];
			const of = kind(one('range', 'text', 'Range'));
			expect(filled(of, fields)).toEqual({ Range: 'range' });
			expect(unmatched(of, fields)).toEqual(['Range can be filled from Spell, under "Filled from".', 'Not filled: range.']);
		});

		it('is said even where the text of a picked record names it', () => {
			expect(unmatched(SPELL, [LEVEL, RANGE, { key: 'Paths' }], '{paths}')).toEqual([
				'Paths can be filled from Spell, under "Filled from".',
			]);
		});
	});
});
