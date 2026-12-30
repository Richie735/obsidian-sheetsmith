// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, systemOf } from '../test/compendium-example';
import { STRAY_TEXT, STRAY_TEXT_SAFE } from '../test/entry-text-forms';
import { liveIn } from '../test/markdown-reader';
import { character, emberfallLayout, entryOn, sheetOf } from '../test/compendium-sheet';
import { applySectionWrites, parseCharacter } from '../parse/character';
import { CompendiumSystem } from '../parse/compendium';
import { parseModifierPart } from '../parse/modifier-cell';
import { splitRecords } from '../parse/records';
import { NO_CHANGES } from '../parse/safe-text-changes';
import { Layout } from '../parse/layout';
import { EntryModifier, EntryValue, PickedRecord } from '../types';
import { HOLDER_MAX_SOURCE } from './column-types';
import {
	PickedField,
	pickRecord,
	pickWord,
	reservedKeyProblem,
	sourceLine,
	workedExample,
} from './picked-record';
import { recordSet, RecordSetConfig } from './record-set';

const SYSTEM = systemOf(EMBERFALL_FILES);

const recordSetOf = (layout: Layout, id = 'spells'): RecordSetConfig =>
	layout.components.find((one) => one.id === id) as RecordSetConfig;

/** The example layout with **Spells** given these fields. */
const withFields = (fields: PickedField[], more: Partial<RecordSetConfig> = {}): Layout =>
	emberfallLayout((layout) => Object.assign(recordSetOf(layout), { fields, ...more }));

/** One value, turned into a record of a list holding one field filled from it. */
function converted(
	field: Omit<PickedField, 'from'>,
	value: EntryValue,
	{ group, might = 3 }: { group?: { key: string; limit: number }; might?: number } = {},
): { stored: string | undefined; said: readonly string[] } {
	const layout = withFields([{ ...field, from: 'level' }]);
	const { readers, list } = sheetOf(layout, character('', might));
	const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
	const record = pickRecord(
		{ ...entry, values: new Map([['level', value]]), modifiers: [] },
		source,
		{ ...list, ...(group === undefined ? {} : { group }) },
		readers,
	);
	return { stored: record.fields[field.key], said: record.said };
}

/** A change as its file spells it. */
function change(text: string, applies: EntryModifier['applies'] = 'always'): EntryModifier {
	const part = parseModifierPart(text);
	if (part.kind !== 'typed') throw new Error(text);
	return { effect: part.effect, applies };
}

/** An entry with no values and these modifiers, in the layout's names already. */
function modified(
	layout: Layout,
	modifiers: EntryModifier[],
	id = 'spells',
	might = 3,
): PickedRecord {
	const { readers, list } = sheetOf(layout, character('', might), id);
	const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
	return pickRecord({ ...entry, values: new Map(), modifiers }, source, list, readers);
}

const LEVEL: PickedField = { key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second'] };

describe('a value in the field it lands in', () => {
	it.each<[string, Omit<PickedField, 'from'>, EntryValue, string]>([
		['a level by its name, whatever its case', LEVEL, 'second', '2'],
		['a level by its position', LEVEL, 1, '1'],
		['level 0 as the first name', LEVEL, 0, '0'],
		['a level written as digits in text', LEVEL, '2', '2'],
		['a number', { key: 'Uses', type: 'number' }, 4, '4'],
		['a number written as text', { key: 'Uses', type: 'number' }, '4', '4'],
		['a maximum, starting full', { key: 'Uses', type: 'number', maxSource: HOLDER_MAX_SOURCE }, 3, '3 / 3'],
		[
			'a maximum as a formula, its names translated',
			{ key: 'Uses', type: 'number', maxSource: HOLDER_MAX_SOURCE },
			'might',
			'3 / abilities.MIG',
		],
		['a toggle', { key: 'Slow', type: 'toggle' }, true, 'yes'],
		['a toggle that is off', { key: 'Slow', type: 'toggle' }, false, 'no'],
		['a toggle spelled in text', { key: 'Slow', type: 'toggle' }, 'Yes', 'yes'],
		['text, trimmed', { key: 'Range', type: 'text' }, '  Near ', 'Near'],
		['a number as digits', { key: 'Range', type: 'text' }, 30, '30'],
		['a list joined with commas', { key: 'Range', type: 'text' }, ['Ash', 'Tide'], 'Ash, Tide'],
	])('writes %s', (_what, field, value, stored) => {
		expect(converted(field, value)).toEqual({ stored, said: [] });
	});

	it.each<[string, Omit<PickedField, 'from'>, EntryValue, string]>([
		['a level it does not name', LEVEL, 'Ninth', `"Ninth" is not one of Level's names, so Level is left blank.`],
		['a level past the last', LEVEL, 9, `9 is not one of Level's names, so Level is left blank.`],
		['text in a number', { key: 'Uses', type: 'number' }, 'many', '"many" is not a number, so Uses is left blank.'],
		['text in a toggle', { key: 'Slow', type: 'toggle' }, 'often', '"often" is not yes or no, so Slow is left blank.'],
	])('leaves out %s, and says so', (_what, field, value, sentence) => {
		expect(converted(field, value)).toEqual({ stored: undefined, said: [sentence] });
	});

	it('holds a number to its bounds and says so', () => {
		expect(converted({ key: 'Uses', type: 'number', max: 5 }, 8)).toEqual({
			stored: '5',
			said: ['Uses holds at most 5, so 8 was written as 5.'],
		});
		expect(converted({ key: 'Uses', type: 'number', min: 1 }, 0)).toEqual({
			stored: '1',
			said: ['Uses holds at least 1, so 0 was written as 1.'],
		});
	});

	it('writes only the maximum where its formula cannot be worked out', () => {
		const { stored, said } = converted(
			{ key: 'Uses', type: 'number', maxSource: HOLDER_MAX_SOURCE },
			'nowhere + 1',
		);
		expect(stored).toBe(' / nowhere + 1');
		expect(said).toHaveLength(1);
		expect(said[0]).toContain('Uses\'s maximum "nowhere + 1" cannot be worked out here');
	});

	it.each<PickedField>([
		{ key: 'constructor', type: 'number' },
		{ key: 'constructor', type: 'text' },
		{ key: 'constructor', type: 'toggle' },
		LEVEL,
	])('reads a field nothing filled as blank, one keyed $key of type $type included', (field) => {
		const layout = withFields([field, { key: 'Range', type: 'text', from: 'level' }]);
		const { readers, list } = sheetOf(layout, character());
		const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
		const { fields, said } = pickRecord({ ...entry, modifiers: [] }, source, list, readers);
		expect([Object.entries(fields), fields[field.key], said]).toEqual([[['Range', '0']], undefined, []]);
	});

	it('refuses a group name longer than the list takes', () => {
		const long = 'x'.repeat(41);
		expect(converted({ key: 'Range', type: 'text' }, long, { group: { key: 'Range', limit: 40 } })).toEqual({
			stored: undefined,
			said: ['A group name is at most 40 characters, and this is 41, so Range is left blank.'],
		});
	});

	it('refuses a Templater command, which would be read in the block too', () => {
		expect(converted({ key: 'Range', type: 'text' }, 'near <% tp.x %>')).toEqual({
			stored: undefined,
			said: ['Range holds a Templater command, so Range is left blank.'],
		});
	});

	it('fills no computed and no modifier field, whatever the layout says', () => {
		expect(converted({ key: 'Sum', type: 'computed', formula: '1' }, 4)).toEqual({ stored: undefined, said: [] });
		expect(converted({ key: 'Sum', type: 'modifier' }, 4)).toEqual({ stored: undefined, said: [] });
	});

	it('refuses a wikilink and a line break in every field, and keeps a link in prose', () => {
		const fields: Omit<PickedField, 'from'>[] = [
			LEVEL,
			{ key: 'Uses', type: 'number' },
			{ key: 'Uses', type: 'number', maxSource: HOLDER_MAX_SOURCE },
			{ key: 'Slow', type: 'toggle' },
			{ key: 'Range', type: 'text' },
		];
		for (const field of fields) {
			for (const value of [
				'see [[Harbor]]',
				'![[Harbor]]',
				'near\nfar',
				'near\r\nfar',
				'near\u2028far',
				'near\u2029far',
			]) {
				const { stored, said } = converted(field, value);
				expect(stored, `${field.type} takes ${JSON.stringify(value)}`).toBeUndefined();
				expect(said, `${field.type} says why`).toHaveLength(1);
			}
		}
		const layout = emberfallLayout();
		const { readers, list } = sheetOf(layout, character());
		const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
		const { body, said } = pickRecord(
			{ ...entry, values: new Map([['text', 'Taught in [[Harbor]].']]) },
			source,
			list,
			readers,
		);
		expect([body, said]).toEqual(['Taught in [[Harbor]].', []]);
	});
});

describe('the entry picked whole', () => {
	it('fills the mapped fields in the layout\'s order and the body from its template', () => {
		const layout = emberfallLayout();
		const { readers, list } = sheetOf(layout, character());
		const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/lantern-ward');
		const record = pickRecord(entry, source, list, readers);
		expect(Object.entries(record.fields)).toEqual([
			['Level', '1'],
			['Casting time', '1 action'],
			['Range', 'Self'],
			['Modifiers', 'armor_class += 2 as ward when Active'],
		]);
		expect(record.shown.map(({ label, text }) => `${label}: ${text}`)).toEqual([
			'Level: First',
			'Casting time: 1 action',
			'Range: Self',
		]);
		// The modifier is said apart, in words, though the note holds it as it always did.
		expect(record.does).toEqual(['While active: adds 2 to Armor class (ward)']);
		expect(record.body).toBe(
			'A pane of warm light hangs between you and harm.\n\n**Stronger casts.** The light also covers one ally beside you.\n\n*Ash, Tide*',
		);
		expect(record.said).toEqual([]);
		expect(record.changed).toEqual(NO_CHANGES);
	});

	it('has a safe name, which the preview lists first where it is another', () => {
		const layout = emberfallLayout();
		const { readers, list } = sheetOf(layout, character());
		const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/lantern-ward');
		const named = (name: string): PickedRecord => pickRecord({ ...entry, name }, source, list, readers);
		const odd = named('![Ward](https://h.example/w.png) `$= x` `= 1` <% tp.x %>');
		expect(odd.name).toBe('[Ward](https://h.example/w.png) `\\$= x` `\\= 1` <\\% tp.x %>');
		expect(liveIn(`### ${odd.name}`)).toEqual([]);
		expect(odd.shown[0]).toEqual({ label: 'Name', text: odd.name });
		expect(odd.changed).toEqual({ ...NO_CHANGES, web: 1, scripts: 1, queries: 1, commands: 1 });
		// Nothing is left out, so a row has nothing to warn of.
		expect(odd).toMatchObject({ said: [], mark: null });
		const plain = named('Lantern ward!');
		expect(plain.name).toBe('Lantern ward!');
		expect(plain.shown.map(({ label }) => label)).not.toContain('Name');
	});
});

describe('a modifier the list cannot take whole', () => {
	const WARD = [change('armor_class += 2 as ward', 'while on')];

	it('leaves them all out where there is no modifier field', () => {
		const layout = withFields([{ key: 'Active', type: 'toggle', whileOn: true }]);
		expect(modified(layout, WARD)).toMatchObject({
			fields: {},
			said: ['While active: adds 2 to Armor class (ward). Left out, since Spells has no modifier field.'],
		});
	});

	it('leaves out "while on" with no switch, and never writes it with no condition', () => {
		for (const fields of [
			[{ key: 'Modifiers', type: 'modifier' }],
			// Ticked, but nothing a player can turn on.
			[{ key: 'Active', type: 'text', whileOn: true }, { key: 'Modifiers', type: 'modifier' }],
		] satisfies PickedField[][]) {
			const { fields: held, said } = modified(withFields(fields), [...WARD, change('armor_class += 1')]);
			expect(held).toEqual({ Modifiers: 'armor_class += 1' });
			expect(said).toEqual([
				'While on: adds 2 to Armor class (ward). Left out, since Spells has no field that turns picked modifiers on.',
			]);
		}
	});

	it('leaves it out where no formula can read the switch', () => {
		const layout = withFields([
			{ key: 'In use', type: 'toggle', whileOn: true },
			{ key: 'Modifiers', type: 'modifier' },
		]);
		expect(modified(layout, WARD)).toMatchObject({
			fields: {},
			said: ['While in use: adds 2 to Armor class (ward). Left out, since no formula can read "In use".'],
		});
	});

	it('writes one for a value the sheet does not have, and says it changes nothing', () => {
		expect(modified(emberfallLayout(), [change('armor += 2 as ward')])).toMatchObject({
			fields: { Modifiers: 'armor += 2 as ward' },
			said: ['Adds 2 to "armor" (ward). This changes nothing, since the sheet has no value called "armor".'],
		});
	});

	it('writes one for a value that takes no modifiers, and says it changes nothing', () => {
		const layout = emberfallLayout((held) => {
			const card = held.components.find((one) => one.id === 'armor_class') as unknown as Record<string, unknown>;
			card.derived = '10';
		});
		expect(modified(layout, [change('armor_class += 2 as ward')])).toMatchObject({
			fields: { Modifiers: 'armor_class += 2 as ward' },
			said: ['Adds 2 to Armor class (ward). This changes nothing, since Armor class does not take modifiers.'],
		});
	});

	it.each([
		['an amount', 'armor_class += nowhere'],
		['a condition', 'armor_class += 2 when nowhere >= 3'],
		['an amount that reads what it changes', 'armor_class += armor_class'],
	])('leaves out %s that cannot be worked out, and leaves the number alone', (_what, text) => {
		const layout = emberfallLayout();
		const { fields, said } = modified(layout, [change(text)]);
		expect(fields).toEqual({});
		expect(said).toHaveLength(1);
		expect(said[0]).toMatch(/dds .+ to Armor class\. Left out: .+[^.]\.$/);
	});

	it('is left out where it holds a Templater command', () => {
		const { effect } = change('armor_class += 1');
		const { fields, said } = modified(emberfallLayout(), [change('armor_class += 2 as ward'), { effect: { ...effect, note: '<% x %>' }, applies: 'always' }]);
		expect(said).toEqual(['A modifier holds a Templater command, so it was left out.']);
		expect(fields.Modifiers).toBe('armor_class += 2 as ward');
	});

	it.each(['see [[Harbor]]', 'see ![[Harbor]]', 'near\u2028far', 'near\u2029far'])(
		'refuses %j in a modifier',
		(note) => {
			const { effect } = change('armor_class += 1');
			const { fields, said } = modified(emberfallLayout(), [{ effect: { ...effect, note }, applies: 'always' }]);
			expect(fields).toEqual({});
			expect(said).toHaveLength(1);
		},
	);

	it('leaves out one while on whose condition is at fault, saying which name', () => {
		const text = 'armor_class += 2 when nowhere >= 3';
		expect(modified(emberfallLayout(), [change(text, 'while on')])).toMatchObject({
			fields: {},
			said: [
				'While active, when nowhere >= 3: adds 2 to Armor class. Left out: its condition reads "nowhere", and nothing on this sheet is called that.',
			],
		});
	});

	it('writes one while on whose condition is a number, which the switch reads as on', () => {
		expect(modified(emberfallLayout(), [change('armor_class += 2 when abilities.MIG', 'while on')])).toMatchObject({
			fields: { Modifiers: 'armor_class += 2 when Active && (abilities.MIG)' },
			said: [],
		});
	});

	it('writes one while on whose condition is a number field of the record', () => {
		const layout = emberfallLayout((held) => {
			recordSetOf(held).fields?.push({ key: 'Charges', type: 'number' });
		});
		expect(modified(layout, [change('armor_class += 2 when Charges', 'while on')])).toMatchObject({
			fields: { Modifiers: 'armor_class += 2 when Active && (Charges)' },
			said: [],
		});
	});

	it('writes one that comes to nothing today, which harms no number', () => {
		expect(modified(emberfallLayout(), [change('armor_class += floor(abilities.MIG / 9)')])).toMatchObject({
			fields: { Modifiers: 'armor_class += floor(abilities.MIG / 9)' },
			said: [],
		});
	});

	describe('an amount that comes round to the value it changes', () => {
		/** Speed reads the armor class, and either takes a modifier. */
		const withSpeed = (): Layout =>
			emberfallLayout((held) => {
				held.components.push({
					id: 'speed',
					type: 'card',
					label: 'Speed',
					position: { col: 1, row: 13, width: 6, height: 2 },
					derived: 'armor_class + mod.self',
				} as Layout['components'][number]);
			});

		it.each(['always', 'while on'] as const)('is left out through another value, %s', (applies) => {
			for (const [text, words, when] of [
				['armor_class += speed', 'adds speed to Armor class', ''],
				['armor_class += 1 when speed >= 99', 'adds 1 to Armor class', 'when speed >= 99'],
				['armor_class += speed when abilities.MIG >= 99', 'adds speed to Armor class', 'when abilities.MIG >= 99'],
			] as const) {
				const { fields, said } = modified(withSpeed(), [change(text, applies)]);
				expect(fields, text).toEqual({});
				const held = [applies === 'while on' ? 'while active' : '', when].filter((one) => one !== '').join(', ');
				expect(said[0]?.toLowerCase()).toBe(
					`${held === '' ? '' : `${held}: `}${words}. Left out: it would leave Armor class and Speed with no value.`.toLowerCase(),
				);
				expect(said).toHaveLength(1);
			}
		});

		it('names the value where it reads it itself', () => {
			expect(modified(emberfallLayout(), [change('armor_class += armor_class', 'while on')]).said).toEqual([
				'While active: adds armor_class to Armor class. Left out: it reads "armor_class", the value it changes.',
			]);
		});

		it('is found between two changes of one entry', () => {
			const layout = withSpeed();
			(layout.components.find((one) => one.id === 'speed') as unknown as { derived: string }).derived = '6 + mod.self';
			const { fields } = modified(layout, [change('speed += armor_class'), change('armor_class += speed')]);
			expect(fields).toEqual({ Modifiers: 'speed += armor_class' });
		});

		it('is none of these: another value, the record\'s own field, and a field of each record', () => {
			const own = (): Layout =>
				withFields([
					{ key: 'armor_class', type: 'number' },
					{ key: 'Active', type: 'toggle', whileOn: true },
					{ key: 'Modifiers', type: 'modifier' },
				]);
			for (const [layout, text] of [
				[withSpeed(), 'speed += armor_class'],
				[own(), 'armor_class += armor_class'],
				[own(), 'armor_class += sum(spells, armor_class)'],
			] as const) {
				expect(modified(layout, [change(text)])).toMatchObject({ fields: { Modifiers: text }, said: [] });
				expect(modified(layout, [change(text, 'while on')])).toMatchObject({
					fields: { Modifiers: `${text} when Active` },
					said: [],
				});
			}
		});
	});

	describe('a name in a branch not taken today', () => {
		/** A blank card, a function, a group, and a list with a field and a formula of its own. */
		const wide = (): Layout =>
			emberfallLayout((held) => {
				const card = held.components.find((one) => one.id === 'armor_class');
				held.components.push(
					{ ...card, id: 'speed', label: 'Speed', derived: '6 + mod.self', groups: ['moves'] } as Layout['components'][number],
					{ ...card, id: 'blank', label: 'Blank', derived: undefined } as Layout['components'][number],
				);
				Object.assign(held, {
					functions: ['half(score) = floor(score / 2)', 'base = 2'],
					modifierGroups: [{ name: 'moves', label: 'Moves' }],
				});
				Object.assign(recordSetOf(held), {
					fields: [
						{ key: 'Rank', type: 'number' },
						{ key: 'Twice', type: 'computed', formula: 'nowhere * 2' },
						{ key: 'Active', type: 'toggle', whileOn: true },
						{ key: 'Modifiers', type: 'modifier' },
					],
				});
			});

		it.each([
			['the taken branch', 'if(true, luck, 1)', 'Unknown name "luck"'],
			['the first branch', 'if(abilities.MIG >= 99, luck, 1)', 'Unknown name "luck"'],
			['the second branch', 'if(abilities.MIG < 99, 1, luck)', 'Unknown name "luck"'],
			['a branch in a branch', 'if(abilities.MIG < 99, 1, if(true, 1, -luck))', 'Unknown name "luck"'],
			['a value of a card there is', 'if(abilities.MIG < 99, 1, abilities.WIT)', 'Unknown name "abilities.WIT"'],
			['a slot of a value there is not', 'if(abilities.MIG < 99, 1, mod.luck)', 'Unknown name "mod.luck"'],
			['a function', 'if(abilities.MIG < 99, 1, twice(2))', 'Unknown function "twice"'],
			['a list', 'if(abilities.MIG < 99, 1, count(bag))', 'There is no table called "bag" on this sheet'],
			['the value it changes', 'if(abilities.MIG >= 99, armor_class, 1)', 'it reads "armor_class", the value it changes'],
			['its own total', 'if(abilities.MIG >= 99, mod.armor_class, 1)', 'it reads "mod.armor_class", the value it changes'],
		])('refuses %s in the amount', (_what, amount, why) => {
			const { fields, said } = modified(wide(), [change(`armor_class += ${amount}`)]);
			expect(fields).toEqual({});
			expect(said).toHaveLength(1);
			expect(said[0]).toContain(`Adds ${amount} to Armor class. Left out: ${why}`);
		});

		it.each([
			['behind &&', 'abilities.MIG >= 99 && luck >= 1', 'Unknown name "luck"'],
			['behind ||', 'abilities.MIG < 99 || luck >= 1', 'Unknown name "luck"'],
			['in an if()', 'if(abilities.MIG < 99, true, luck >= 1)', 'Unknown name "luck"'],
			['as the value it changes', 'abilities.MIG < 99 || armor_class >= 1', 'it reads "armor_class", the value it changes'],
		])('refuses one %s in the condition, always or while on', (_what, when, why) => {
			for (const applies of ['always', 'while on'] as const) {
				const { fields, said } = modified(wide(), [change(`armor_class += 1 when ${when}`, applies)]);
				expect(fields).toEqual({});
				expect(said).toEqual([`${applies === 'always' ? 'When' : 'While active, when'} ${when}: adds 1 to Armor class. Left out: ${why}.`]);
			}
		});

		it('refuses a member of the group it changes', () => {
			const text = '@moves += if(abilities.MIG >= 99, speed, 1)';
			expect(modified(wide(), [change(text)])).toMatchObject({
				fields: {},
				said: ['Adds if(abilities.MIG >= 99, speed, 1) to Moves. Left out: it reads "speed", the value it changes.'],
			});
			expect(modified(wide(), [change('@moves += if(abilities.MIG >= 99, armor_class, 1)')]).said).toEqual([]);
		});

		it.each([
			['a stored value', 'abilities.MIG.value'],
			['the stored value of what it changes', 'armor_class.value'],
			['a mod. name', 'mod.speed'],
			['another value', 'speed'],
			['a blank card', 'blank'],
			['a field of the record', 'Rank'],
			['a computed field that does not work out', 'Twice'],
			['the switch', 'if(Active, 1, 2)'],
			['a function and a named value', 'half(base)'],
			['a count over a list', 'count(spells)'],
			['a count by the list\'s own field', 'count(spells, Rank >= 2)'],
			['a sum with the list\'s own field', 'sum(spells, Rank * abilities.MIG)'],
		])('accepts %s, in every place', (_what, amount) => {
			for (const text of [
				`armor_class += if(abilities.MIG >= 99, ${amount}, 1)`,
				`armor_class += if(abilities.MIG < 99, 1, ${amount})`,
				`armor_class += 1 when abilities.MIG < 99 || ${amount} >= 1`,
				`armor_class += 1 when abilities.MIG >= 99 && ${amount} >= 1`,
			]) {
				expect(modified(wide(), [change(text)]), text).toMatchObject({ fields: { Modifiers: text }, said: [], mark: null });
			}
		});

		it.each([
			['a function read as a value', 'half', '"half" is a function the layout defines; call it as half(score)'],
			['a function called with too many', 'half(1, 2)', 'half() takes 1 argument, got 2'],
			['a rounding of nothing', 'floor()', 'floor() takes 1 argument'],
			['a total with nothing to add up', 'sum(spells)', 'sum() takes a table, what to add up, and optionally a condition'],
			['an if() with one result', 'if(true, 1)', 'if() takes a condition and two results'],
			['its own modifiers', 'mod.self', 'Unknown name "mod.self"'],
			['the list\'s own rows, asked from a change', 'count(self)', '"self" names the rows of the component'],
			['a function that reads the value it changes', 'viaArmor', 'it reads "armor_class", the value it changes'],
			['a function that reads a name there is not, through another', 'viaLuck(2)', 'Unknown name "luck"'],
		])('refuses %s with one sentence, taken today or not', (_what, amount, why) => {
			const layout = wide();
			layout.functions?.push('viaArmor = armor_class + 1', 'lucky = luck', 'viaLuck(score) = score + lucky');
			const given = [`if(abilities.MIG < 99, ${amount}, 1)`, `if(abilities.MIG >= 99, ${amount}, 1)`].map((whole) => {
				const { fields, said } = modified(layout, [change(`armor_class += ${whole}`)]);
				expect(fields).toEqual({});
				expect(said).toHaveLength(1);
				return said[0]?.replace(`Adds ${whole} to Armor class. Left out: `, '');
			});
			expect(given[0]).toContain(why);
			expect(given[1]).toBe(given[0]);
		});

		it('reads a name in a total inside a total from either list', () => {
			const layout = wide();
			recordSetOf(layout, 'knacks').fields?.push({ key: 'armor_class', type: 'number' });
			const text = 'armor_class += sum(knacks, sum(spells, armor_class))';
			const knack = '\n## Knacks\n\n### Tough\n\n```sheet\narmor_class: 2\n```\n\n## Spells\n\n### Ward\n\nText.\n';
			const { readers, list, value } = sheetOf(layout, character(knack));
			const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
			const picked = pickRecord({ ...entry, values: new Map(), modifiers: [change(text)] }, source, list, readers);
			expect(value('armor_class')).toBe(10);
			expect(picked).toMatchObject({ fields: { Modifiers: text }, said: [] });
		});

		it('lets a loop through another value in that branch by, which is the limit left', () => {
			const layout = wide();
			(layout.components.find((one) => one.id === 'speed') as unknown as { derived: string }).derived = 'armor_class';
			const text = 'armor_class += if(abilities.MIG >= 99, speed, 1)';
			expect(modified(layout, [change(text)])).toMatchObject({ fields: { Modifiers: text }, said: [] });
			expect(modified(layout, [change(text)], 'spells', 99).fields).toEqual({});
		});
	});

	it('joins the switch to the entry\'s own condition, so both hold', () => {
		expect(
			modified(emberfallLayout(), [change('armor_class += 2 when abilities.MIG >= 3', 'while on')]).fields,
		).toEqual({ Modifiers: 'armor_class += 2 when Active && (abilities.MIG >= 3)' });
	});

	it('puts every part in the first modifier field', () => {
		const layout = withFields([
			{ key: 'Active', type: 'toggle', whileOn: true },
			{ key: 'First', type: 'modifier' },
			{ key: 'Second', type: 'modifier' },
		]);
		expect(modified(layout, [change('armor_class += 1'), change('armor_class += 2', 'while on')]).fields).toEqual({
			First: 'armor_class += 1; armor_class += 2 when Active',
		});
	});
});

describe('what a row says is wrong', () => {
	const UP_TO_FIVE: PickedField = { key: 'Uses', type: 'number', max: 5, from: 'level' };
	const HOLDER: PickedField = { key: 'Modifiers', type: 'modifier' };
	/** An entry with this level and these modifiers, on a list of these fields. */
	const picked = (fields: PickedField[], value: EntryValue, ...modifiers: EntryModifier[]): PickedRecord => {
		const layout = withFields(fields);
		const { readers, list } = sheetOf(layout, character());
		const { entry, source } = entryOn(layout, SYSTEM, 'core-rules/ember-lash');
		return pickRecord({ ...entry, values: new Map([['level', value]]), modifiers }, source, list, readers);
	};
	const OUT = change('armor_class += luck');
	const IDLE = change('luck += 1');

	it.each<[string, PickedField[], EntryValue, EntryModifier[]]>([
		['Uses left blank', [UP_TO_FIVE], 'many', []],
		['Uses moved to its limit of 5', [UP_TO_FIVE], 8, []],
		['Uses moved to its limit of 1', [{ key: 'Uses', type: 'number', min: 1, from: 'level' }], 0, []],
		['Uses count left blank', [{ key: 'Uses', type: 'number', maxSource: HOLDER_MAX_SOURCE, from: 'level' }], 'luck', []],
		['1 modifier left out', [HOLDER], 1, [OUT]],
		['2 modifiers left out', [HOLDER], 1, [OUT, OUT]],
		['1 modifier changes nothing', [HOLDER], 1, [IDLE]],
		['2 modifiers change nothing', [HOLDER], 1, [IDLE, IDLE]],
		['Uses left blank and 1 more', [UP_TO_FIVE, HOLDER], 'many', [OUT]],
		['Uses left blank and 2 more', [UP_TO_FIVE, HOLDER], 'many', [OUT, OUT]],
		['1 modifier changes nothing and 2 more', [HOLDER], 1, [IDLE, OUT, OUT]],
		['2 modifiers left out and 1 more', [HOLDER], 1, [OUT, IDLE, OUT]],
	])('is "%s"', (mark, fields, value, modifiers) => {
		expect(picked(fields, value, ...modifiers).mark).toBe(mark);
	});

	it('names what the preview opens with, and nothing where it says nothing', () => {
		const { said, mark } = picked([HOLDER, UP_TO_FIVE], 8, OUT);
		expect(said[0]).toBe('Uses holds at most 5, so 8 was written as 5.');
		expect(mark).toBe('Uses moved to its limit of 5 and 1 more');
		expect(picked([UP_TO_FIVE], 3)).toMatchObject({ said: [], mark: null });
	});
});

describe('a body that would break the note', () => {
	/** The note after an entry with this text is picked onto two records. */
	function added(text: string): { note: string; names: string[]; sections: string[]; body: string } {
		const files = {
			...EMBERFALL_FILES,
			'odd.json': {
				book: { id: 'odd', name: 'Odd' },
				entries: [{ id: 'one', kind: 'spell', name: 'Odd one', fields: { text } }],
			},
		};
		const system: CompendiumSystem = systemOf(files);
		const layout = withFields([], { compendiumBody: '{text}' });
		const before = character('\n## Spells\n\n### Typed\n\nMine.\n\n## Notes\n\nLast.\n');
		const { readers, list } = sheetOf(layout, before);
		const { entry, source } = entryOn(layout, system, 'odd/one');
		const { name, fields, body, tie } = pickRecord(entry, source, list, readers);
		const config = recordSetOf(layout);
		const { text: note } = applySectionWrites(before, [
			{
				label: 'Spells',
				write: (held) => recordSet.write({ records: {}, added: [{ name, fields, body, tie }] }, held, config),
			},
		]);
		const after = parseCharacter(note);
		const spells = after.sections.find((one) => one.label === 'Spells');
		const { records } = splitRecords(spells?.body ?? '');
		return {
			note,
			body: records.at(-1)?.rest.trim() ?? '',
			names: records.map((one) => one.name),
			sections: after.sections.map((one) => one.label),
		};
	}

	it.each([
		['a section', 'One.\n## Notes\nTwo.', 'One.\n\\## Notes\nTwo.'],
		['a record', 'One.\n### Another\nTwo.', 'One.\n\\### Another\nTwo.'],
		['a section inside a code block', '```\n## Notes\n```', '```\n\\## Notes\n```'],
		['a record inside a code block', '~~~\n### Another\n~~~', '~~~\n\\### Another\n~~~'],
		['a sheet block', '```sheet\nLevel: 9\n```', '```\nLevel: 9\n```'],
		['a code block of backticks left open', 'One.\n```\nTwo.', 'One.\n```\nTwo.\n```'],
		['every form that would run or load', STRAY_TEXT, STRAY_TEXT_SAFE],
		['a code block of tildes left open', 'One.\n~~~~\nTwo.', 'One.\n~~~~\nTwo.\n~~~~'],
	])('writes one record where the text holds %s', (_what, text, written) => {
		const { names, sections, body } = added(text);
		expect(body).toBe(written);
		expect(names).toEqual(['Typed', 'Odd one']);
		expect(sections).toEqual(['Abilities', 'Spells', 'Notes']);
	});

	it('leaves closed prose as it is', () => {
		const text = 'One.\n\n```\nlet two;\n```\n\nThree.';
		expect(added(text).note).toContain(`\n\n${text}\n## Notes`);
	});
});

describe('the sheet\'s words', () => {
	const list = {
		label: 'Spells',
		noun: 'Spell',
		template: '',
		fields: [
			{ ...LEVEL, name: 'Circle', from: 'level' },
			{ key: 'Range', type: 'text', from: 'range' },
		] satisfies PickedField[],
	};

	it('names a field that fills one of this list, and a level by its name and place', () => {
		expect(pickWord('level', undefined, list)).toEqual({ text: 'Circle' });
		expect(pickWord('level', 2, list)).toEqual({ text: 'Second', order: 2 });
	});

	it('leaves the compendium its own word for anything else', () => {
		expect(pickWord('level', 9, list)).toBeNull();
		expect(pickWord('range', 'Near', list)).toBeNull();
		expect(pickWord('casting', undefined, list)).toBeNull();
	});

	it('works an example only where the value reads differently or does not fit', () => {
		expect(workedExample(LEVEL, 'Ember lash', 0)).toBe('Ember lash: 0 becomes Spark.');
		expect(workedExample(LEVEL, 'Ember lash', 'Ninth')).toBe(
			`Ember lash: "Ninth" is not one of Level's names, so Level is left blank.`,
		);
		expect(workedExample({ key: 'Range', type: 'text' }, 'Ember lash', 'Near')).toBeNull();
	});
});

describe('the source line', () => {
	it.each([
		[{ state: 'found', title: 'Lantern ward (Core rules)' }, 'From Lantern ward (Core rules)'],
		[
			{ state: 'gone', system: 'Emberfall', replacedBy: ['Cinder lash (Core rules, revised)'] },
			'From core-rules/x, which is not in the Emberfall compendium. Cinder lash (Core rules, revised) replaced it. This spell keeps everything it holds.',
		],
		[
			{ state: 'gone', system: 'Emberfall', replacedBy: ['Tide step (Core rules, revised)', 'Tide step, the long way (My table)'] },
			'From core-rules/x, which is not in the Emberfall compendium. Tide step (Core rules, revised) and Tide step, the long way (My table) replaced it. This spell keeps everything it holds.',
		],
		[
			{ state: 'gone', system: 'Emberfall', replacedBy: [] },
			'From core-rules/x, which is not in the Emberfall compendium. This spell keeps everything it holds.',
		],
		[
			{ state: 'no system', system: 'emberfall' },
			'From core-rules/x. The compendium "emberfall" was not found. This spell keeps everything it holds.',
		],
	] as const)('reads %o as its own sentence', (source, line) => {
		expect(sourceLine('core-rules/x', source, 'Spell')).toBe(line);
	});
});

describe('the reserved key', () => {
	it('is refused in any case, and no other key is', () => {
		expect(reservedKeyProblem('compendium entry')).toContain('Give the field another key');
		expect(reservedKeyProblem('Compendium')).toBeNull();
	});
});
