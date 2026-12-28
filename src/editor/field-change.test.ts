// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { App as ObsidianApp } from 'obsidian';
import { LayoutNoteReads, ModifierRead } from '../field-readers';
import { Layout, parseLayout, serialiseLayout } from '../parse/layout';
import { App } from '../test/obsidian-stub';
import { FieldChange, fieldChangeNotice, fieldChangeSaid } from './field-change';
import { ListField } from './field-list';

/*
 * The notice after a list's field is removed or made to hold something else
 * (`docs/features/field-change-conditions.md`, **Exact texts** D). Which changes
 * raise one is `switch-change.test.ts`'s, where each is run through the sheet.
 */

const CONDITION: ModifierRead = { condition: true, amount: false, calls: [], compared: false };
const AMOUNT: ModifierRead = { condition: false, amount: true, calls: [], compared: false };
const IN_CALL: ModifierRead = { condition: true, amount: false, calls: ['if'], compared: false };

/** Notes of these names, the first holding every read but one for each of the rest. */
function found(names: string[], reads: ModifierRead[], unreadable = 0): LayoutNoteReads {
	return {
		notes: names.map((name, at) => ({
			name,
			reads: at === 0 ? reads.slice(0, reads.length - names.length + 1) : [reads[reads.length - at] as ModifierRead],
		})),
		unreadable,
	};
}

const THREE = found(['Mira', 'Bran'], [CONDITION, CONDITION, CONDITION]);

function change(key: string, from: string, to: string | null, formula = false): FieldChange {
	const was: ListField = { key, type: from, whileOn: false, ...(from === 'computed' ? { formula: '1' } : {}) };
	return { list: 'spells', was, now: to === null ? null : { type: to, formula } };
}

const STOPS = 'A modifier that reads it in its condition no longer applies, and the value it changes has a mark saying why.';
const UNTIL = 'Until it has a formula, a modifier that reads it in its condition does not apply, and the value it changes has a mark saying why.';
const CHECK = 'They may now give a different result, and the sheet does not always say so. Check them.';

describe('the notice after a change to a field that is not the switch', () => {
	it.each<[string, FieldChange, LayoutNoteReads, string]>([
		[
			'removed, one of each',
			change('Active', 'toggle', null),
			found(['Mira'], [CONDITION]),
			`The field "Active" was removed, and 1 modifier in 1 character note reads it: Mira. ${STOPS} Adding the field again fixes it.`,
		],
		[
			'removed, several',
			change('Active', 'toggle', null),
			THREE,
			`The field "Active" was removed, and 3 modifiers in 2 character notes read it: Mira, Bran. ${STOPS} Adding the field again fixes them.`,
		],
		[
			'removed, more than five notes',
			change('Active', 'toggle', null),
			found(['Mira', 'Bran', 'Corwin', 'Ilse', 'Tamsin', 'Una', 'Vey', 'Wren'], Array<ModifierRead>(9).fill(CONDITION)),
			`The field "Active" was removed, and 9 modifiers in 8 character notes read it, among them Mira, Bran, Corwin, Ilse and Tamsin. ${STOPS} Adding the field again fixes them.`,
		],
		[
			'removed, read in an amount',
			change('Active', 'toggle', null),
			found(['Mira'], [AMOUNT]),
			'The field "Active" was removed, and 1 modifier in 1 character note reads it: Mira. A value changed by an amount that reads it shows ?. Adding the field again fixes it.',
		],
		[
			'to text, read in both',
			change('Active', 'toggle', 'text'),
			found(['Mira', 'Bran'], [CONDITION, AMOUNT, CONDITION]),
			`"Active" was made a text field, and 3 modifiers in 2 character notes read it: Mira, Bran. ${STOPS} A value changed by an amount that reads it shows ?. Making it a toggle field again fixes them.`,
		],
		[
			'to computed with no formula',
			change('Active', 'toggle', 'computed'),
			found(['Mira', 'Bran'], [CONDITION, AMOUNT, CONDITION]),
			`"Active" was made a computed field, and 3 modifiers in 2 character notes read it: Mira, Bran. ${UNTIL} Until it has a formula, a value changed by an amount that reads it shows ?. Making it a toggle field again fixes them.`,
		],
		[
			'to computed with a formula',
			change('Active', 'toggle', 'computed', true),
			THREE,
			'"Active" was made a computed field, and 3 modifiers in 2 character notes read it: Mira, Bran. Its formula now decides for every record, not the player. Making it a toggle field again fixes them.',
		],
		[
			'toggle to level',
			change('Active', 'toggle', 'level'),
			THREE,
			'"Active" was made a level field, and 3 modifiers in 2 character notes read it: Mira, Bran. A record where it was on counts as off until a level is chosen, and nothing on the sheet says so. Making it a toggle field again fixes them.',
		],
		[
			'toggle to number, read in a call',
			change('Active', 'toggle', 'number'),
			found(['Mira', 'Bran'], [IN_CALL, CONDITION, CONDITION]),
			'"Active" was made a number field, and 1 modifier in 1 character note reads it: Mira. It may now give a different result, and the sheet does not always say so. Check it. Making it a toggle field again fixes it.',
		],
		[
			'toggle to number, compared as a yes or no',
			change('Active', 'toggle', 'number'),
			found(['Mira', 'Bran'], [{ ...CONDITION, compared: true }, CONDITION, CONDITION]),
			'"Active" was made a number field, and 1 modifier in 1 character note reads it: Mira. It may now give a different result, and the sheet does not always say so. Check it. Making it a toggle field again fixes it.',
		],
		...([
			['number', 'toggle'],
			['number', 'level'],
			['number', 'modifier'],
			['level', 'toggle'],
			['level', 'number'],
			['level', 'modifier'],
		] as const).map(([from, to]): [string, FieldChange, LayoutNoteReads, string] => [
			`${from} to ${to}`,
			change('Charges', from, to),
			THREE,
			`"Charges" was made a ${to} field, and 3 modifiers in 2 character notes read it: Mira, Bran. ${CHECK} Making it a ${from} field again fixes them.`,
		]),
		...(['toggle', 'number', 'level', 'modifier'] as const).map(
			(to): [string, FieldChange, LayoutNoteReads, string] => [
				`computed to ${to}`,
				change('Charges', 'computed', to),
				THREE,
				`"Charges" was made a ${to} field, and 3 modifiers in 2 character notes read it: Mira, Bran. Its formula no longer decides. A record with nothing stored counts as off until the player fills it in, and nothing on the sheet says so. Making it a computed field again fixes them.`,
			],
		),
		[
			'a note that could not be read beside readers',
			change('Active', 'toggle', null),
			found(['Mira'], [CONDITION], 1),
			`The field "Active" was removed, and 1 modifier in 1 character note reads it: Mira. ${STOPS} Adding the field again fixes it. 1 character note could not be read and was not checked.`,
		],
		[
			'several that could not be read beside readers',
			change('Active', 'toggle', null),
			found(['Mira'], [CONDITION], 2),
			`The field "Active" was removed, and 1 modifier in 1 character note reads it: Mira. ${STOPS} Adding the field again fixes it. 2 character notes could not be read and were not checked.`,
		],
		[
			'only a note that could not be read',
			change('Active', 'toggle', null),
			found([], [], 1),
			'The field "Active" was removed. 1 character note could not be read and was not checked, so a modifier in it may read this field.',
		],
		[
			'only notes that could not be read',
			change('Active', 'toggle', 'text'),
			found([], [], 2),
			'"Active" was made a text field. 2 character notes could not be read and were not checked, so a modifier in them may read this field.',
		],
	])('%s', (_what, edit, notes, text) => {
		expect(fieldChangeNotice(edit, notes)).toBe(text);
	});

	it.each<[string | null, string, string]>([
		[null, 'The field "Active" was removed', 'Adding the field again fixes them.'],
		['text', '"Active" was made a text field', 'Making it a toggle field again fixes them.'],
		['computed', '"Active" was made a computed field', 'Making it a toggle field again fixes them.'],
	])('says what its modifiers follow instead, where the sheet has the name: to %s', (to, done, fix) => {
		expect(fieldChangeNotice(change('Active', 'toggle', to), THREE, true)).toBe(
			`${done}, and 3 modifiers in 2 character notes read it: Mira, Bran. The sheet also has a value called "Active", so those modifiers now follow that value instead. ${fix}`,
		);
	});

	it('says nothing where nothing reads it and every note was read', () => {
		expect(fieldChangeNotice(change('Active', 'toggle', null), found([], []))).toBeNull();
	});
});

const place = (row: number) => ({ col: 1, row, width: 6, height: 3 });

/** Forms, one of them out of play, beside a Table that has a **Charged** column too. */
const LAYOUT = {
	name: 'Forms',
	components: [
		{ id: 'armor', type: 'card', label: 'Armor', position: place(1), derived: '10' },
		{
			id: 'forms',
			type: 'stat-block',
			label: 'Forms',
			position: place(4),
			exclusive: 'Worn',
			fields: [
				{ key: 'Worn', type: 'toggle' },
				{ key: 'Modifiers', type: 'modifier' },
			],
		},
		{
			id: 'gear',
			type: 'table',
			label: 'Gear',
			position: place(7),
			rowHeader: 'Item',
			openRows: true,
			columns: [{ key: 'Charged', type: 'toggle' }, { key: 'Effect', type: 'modifier' }],
		},
	],
} as unknown as Layout;

describe('reading the notes', () => {
	const removed: FieldChange = { ...change('Charged', 'toggle', null), list: 'forms' };
	const body = (bear: string, wolf: string, gear = '') =>
		`---\nsheet-layout: Forms\n---\n\n## Forms\n\n### Bear\n\n\`\`\`sheet\nWorn: yes\nModifiers: ${bear}\n\`\`\`\n\n### Wolf\n\n\`\`\`sheet\nModifiers: ${wolf}\n\`\`\`\n\n## Gear\n\n| Item | Charged | Effect |\n| --- | --- | --- |\n| Ring | yes | ${gear} |\n`;
	const said = async (notes: Record<string, string>, layout = LAYOUT) => {
		const app = new App();
		for (const [name, text] of Object.entries(notes)) await app.vault.create(`${name}.md`, text);
		return fieldChangeSaid(app as unknown as ObsidianApp, 'Forms', layout, removed);
	};

	it('finds a modifier on a form out of play, and writes nothing to the layout it is given', async () => {
		const layout = parseLayout(serialiseLayout(LAYOUT));
		expect(await said({ Mira: body('armor += 1', 'armor += 2 when Charged') }, layout)).toContain(
			'1 modifier in 1 character note reads it: Mira.',
		);
		expect(serialiseLayout(layout)).toBe(serialiseLayout(LAYOUT));
	});

	it('counts each modifier once, and none of another list or another name', async () => {
		expect(
			await said({
				Mira: body(
					'armor += Charged when Charged; armor += 1 when mod.Charged > 0',
					'armor += 1 when count(gear, Charged) > 0',
					'armor += 1 when Charged',
				),
			}),
		).toContain('1 modifier in 1 character note reads it: Mira.');
		expect(await said({ Mira: body('armor += 1', 'armor += 1', 'armor += 1 when Charged') })).toBeNull();
	});

	it('reads only the notes on this layout', async () => {
		const elsewhere = body('armor += 1 when Charged', '').replace('sheet-layout: Forms', 'sheet-layout: Other');
		expect(await said({ Mira: elsewhere })).toBeNull();
	});
});
