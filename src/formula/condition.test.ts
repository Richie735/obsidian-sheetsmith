// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { ComponentConfig } from '../types';
import type { Layout } from '../parse/layout';
import { character, emberfallLayout, sheetOf } from '../test/compendium-sheet';
import { mayBeAtFault, readCondition } from './condition';
import { EMPTY_SCOPE } from './expression';

/*
 * What a modifier's condition comes to, and when it is at fault
 * (`docs/features/field-change-conditions.md`, 1 and 2). The table is run through
 * the real sheet, so each row is what a card shows and what its account says.
 */

type Field = Record<string, unknown>;

const FIELDS: Field[] = [
	{ key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second'] },
	{ key: 'Range', type: 'text' },
	{ key: 'Active', type: 'toggle', whileOn: true },
	{ key: 'Charges', type: 'number' },
	{ key: 'Empty', type: 'computed' },
	{ key: 'Waiting', type: 'computed', formula: 'abilities.MIG + 1' },
	{ key: 'Mistyped', type: 'computed', formula: 'Actve + 1' },
	{ key: 'Broken', type: 'computed', formula: 'Level +' },
	{ key: 'Modifiers', type: 'modifier' },
];

const FUNCTIONS = [
	'half(a) = a /',
	'lost(a) = a + nowhere',
	'again(a) = again(a)',
	'ready = Level >',
	'third(a) = floor(a / 3)',
];

/** The example layout with every kind of field a condition can meet, and one definition. */
function layoutOf(when: string | null, reversed = false): Layout {
	return emberfallLayout((layout) => {
		const spells = layout.components.find(({ id }) => id === 'spells') as unknown as { fields: Field[] };
		spells.fields = FIELDS.map((field) => ({ ...field }));
		Object.assign(layout, { functions: FUNCTIONS });
		if (when !== null) {
			Object.assign(layout, {
				modifiers: [{ name: 'Bless', changes: [{ target: 'armor_class', amount: '2', bonusType: 'ward' }], when }],
			});
		}
		const copy = (id: string, label: string): ComponentConfig =>
			({ ...layout.components.find((one) => one.id === 'armor_class'), id, label }) as ComponentConfig;
		layout.components.push({ ...copy('after', 'After'), derived: 'armor_class + 1' } as ComponentConfig);
		if (reversed) layout.components.reverse();
	});
}

function noteWith(modifiers: string, might: string): string {
	return character(
		`\n## Spells\n\n### Lantern ward\n\n\`\`\`sheet\nLevel: 1\nRange: Near\nActive: yes\nCharges: 3\nModifiers: ${modifiers}\n\`\`\`\n`,
	).replace('MIG: 3', might);
}

/** The number shown, `?` where it is an error, and the reason a stopped modifier is listed with. */
function result(
	when: string,
	{ named = false, reversed = false, blank = 'MIG:', amount = '2' } = {},
): [unknown, string | null] {
	const part = named ? 'Bless' : `armor_class += ${amount} as ward when ${when}`;
	const sheet = sheetOf(layoutOf(named ? when : null, reversed), noteWith(part, blank));
	const shown = sheet.why('armor_class') === null ? sheet.value('armor_class') : '?';
	return [shown, sheet.context.modifiers.breakdown('armor_class').stopped?.[0]?.reason ?? null];
}

const nothing = (name: string): string => `its condition reads "${name}", and nothing on this sheet is called that`;

const TABLE: [what: string, when: string, shown: unknown, reason: string | null][] = [
	['blank', 'abilities.MIG >= 2', '?', null],
	['circular', 'armor_class > 5', '?', null],
	['circular through the slot', 'mod.armor_class > 0', '?', null],
	['the stored value of a declared name', 'abilities.MIG.value > 0', '?', null],
	['a computed field waiting on a blank value', 'Waiting > 1', '?', null],
	['a computed field with a typo of its own', 'Mistyped > 1', '?', null],
	['a computed field that does not parse', 'Broken > 1', '?', null],
	['a function whose line does not parse', 'half(4) > 1', '?', null],
	['a function with a typo of its own', 'lost(4) > 1', '?', null],
	['a function that calls itself', 'again(4) > 1', '?', null],
	['a value whose line does not parse', 'ready', '?', null],
	['a value of the wrong kind', 'if(Charges, true, false)', '?', null],
	['a typo', 'Actve', 10, nothing('Actve')],
	['a field that is not there', 'Raised', 10, nothing('Raised')],
	['a typo inside a call', 'third(Levle) > 0', 10, nothing('Levle')],
	['a typo inside an aggregate', 'count(spells, Levle > 0) > 0', 10, nothing('Levle')],
	['a slot of a name that is not there', 'mod.nowhere > 0', 10, nothing('mod.nowhere')],
	['a text field', 'Range', 10, 'its condition reads "Range", which is a text field, and no condition can read text'],
	['a computed field with no formula', 'Empty', 10, 'its condition reads "Empty", which is a computed field with no formula'],
	['malformed', 'Level >', 10, 'its condition cannot be read: expected a value in formula'],
	['an unknown function', 'hlaf(4) > 1', 10, 'its condition uses "hlaf()", and this layout has no function called that'],
	['an aggregate over nothing', 'sum(gearr, Qty) > 0', 10, nothing('gearr')],
	['the wrong number of arguments', 'floor(1, 2) > 0', 10, 'its condition cannot be worked out: floor() takes 1 argument'],
	['the wrong number for the layout\'s own', 'third(1, 2) > 0', 10, 'its condition cannot be worked out: third() takes 1 argument, got 2'],
	['an aggregate over a component with no rows', 'count(armor_class, x) > 0', 10, 'its condition counts the rows of "armor_class", which holds none'],
];

describe('a condition that fails', () => {
	it.each(TABLE)('%s: %s', (_what, when, shown, reason) => {
		expect(result(when)).toEqual([shown, reason]);
	});

	it.each(TABLE)('does the same from a definition. %s: %s', (_what, when, shown, reason) => {
		expect(result(when, { named: true })).toEqual([shown, reason]);
	});

	it.each(TABLE)('does the same with the cards drawn in the opposite order. %s: %s', (_what, when, shown, reason) => {
		expect(result(when, { reversed: true })).toEqual([shown, reason]);
	});

	it('waits where the section that holds the value is not in the note', () => {
		const note = noteWith('armor_class += 2 when abilities.MIG >= 2', '').replace(/## Abilities[\s\S]*?(?=## Spells)/, '');
		const sheet = sheetOf(layoutOf(null), note);
		expect(sheet.why('armor_class')).toContain('unknown name "abilities.MIG"');
		expect(sheet.context.modifiers.breakdown('armor_class').stopped).toBeUndefined();
	});

	it('waits on a name under a component this version does not have, or cannot read', () => {
		const layout = layoutOf(null);
		layout.components.push({ id: 'later', type: 'from-the-future', label: 'Later', position: { col: 1, row: 20, width: 4, height: 2 } });
		for (const when of ['later', 'later.anything > 1', 'count(later) > 0']) {
			const sheet = sheetOf(layout, noteWith(`armor_class += 2 when ${when}`, 'MIG: 3'));
			expect(sheet.why('armor_class'), when).not.toBeNull();
			expect(sheet.context.modifiers.breakdown('armor_class').stopped, when).toBeUndefined();
		}
	});

	it('waits on a component whose section in the note cannot be read', () => {
		const layout = layoutOf(null);
		layout.components.push({
			id: 'kit',
			type: 'table',
			label: 'Kit',
			position: { col: 1, row: 20, width: 4, height: 2 },
			openRows: true,
			columns: [{ key: 'Qty', type: 'number' }],
		} as unknown as ComponentConfig);
		const table = '\n| Name | Qty |\n| --- | --- |\n| Ring | 1 |\n';
		const under = (tables: string) => sheetOf(layout, `${noteWith('armor_class += 2 when count(kit) > 0', 'MIG: 3')}\n## Kit\n${tables}`);
		expect(under(table).value('armor_class')).toBe(12);
		const sheet = under(table + table);
		expect(sheet.why('armor_class')).not.toBeNull();
		expect(sheet.context.modifiers.breakdown('armor_class').stopped).toBeUndefined();
	});

	it('waits on what is left of a run the note has no entry for', () => {
		const layout = layoutOf(null);
		layout.components.push({
			id: 'slots',
			type: 'track',
			label: 'Slots',
			position: { col: 1, row: 20, width: 4, height: 2 },
			rows: [{ key: 'L1', name: 'First', count: '4' }],
		} as unknown as ComponentConfig);
		const sheet = sheetOf(layout, noteWith('armor_class += 2 when slots.L1.left > 0', 'MIG: 3'));
		expect(sheet.why('armor_class')).toContain('unknown name "slots.L1.left"');
		expect(sheet.context.modifiers.breakdown('armor_class').stopped).toBeUndefined();
	});

	it('waits on a component whose own settings are wrong, its section in the note or not', () => {
		const layout = layoutOf(null);
		// A row's key names no value while no column is published.
		layout.components.push({
			id: 'kit',
			type: 'table',
			label: 'Kit',
			position: { col: 1, row: 20, width: 4, height: 2 },
			rows: [{ label: 'Ring', key: 'ring' }],
			columns: [{ key: 'Qty', type: 'number' }],
		} as unknown as ComponentConfig);
		for (const when of ['count(kit) > 0', 'kit.ring > 0', 'mod.kit.ring > 0']) {
			for (const section of ['', '\n## Kit\n\n| Name | Qty |\n| --- | --- |\n| Ring | 1 |\n']) {
				const sheet = sheetOf(layout, `${noteWith(`armor_class += 2 when ${when}`, 'MIG: 3')}${section}`);
				expect(sheet.why('armor_class'), when).not.toBeNull();
				expect(sheet.context.modifiers.breakdown('armor_class').stopped, when).toBeUndefined();
			}
		}
	});

	it('keeps ? for an amount nobody can work out, whatever the reason', () => {
		expect(result('Active', { amount: 'nowhere' })).toEqual(['?', null]);
		expect(result('Active', { amount: 'Range' })).toEqual(['?', null]);
	});

	it('still says what a stopped one would do, where that can be worked out', () => {
		const amounts = ['2', 'nowhere'].map((amount) => {
			const sheet = sheetOf(layoutOf(null), noteWith(`armor_class += ${amount} when Actve`, 'MIG: 3'));
			expect(sheet.why('armor_class')).toBeNull();
			return sheet.context.modifiers.breakdown('armor_class').stopped?.[0]?.amount;
		});
		expect(amounts).toEqual([2, null]);
	});

	it('does not judge a part that is never reached', () => {
		expect(result('Charges == 1 && Actve')).toEqual([10, null]);
		expect(result('Charges == 3 && Actve')).toEqual([10, nothing('Actve')]);
	});

	it('puts no mark on a value worked out from a marked one', () => {
		const sheet = sheetOf(layoutOf(null), noteWith('armor_class += 2 when Actve', 'MIG: 3'));
		expect(sheet.value('after')).toBe(11);
		expect(sheet.context.modifiers.breakdown('after')).toEqual({ lines: [], override: null, total: 0, resultTotal: 0 });
	});

	it('reads the sheet where a removed or text field shares its name with a value there', () => {
		const layout = layoutOf(null);
		const card = layout.components.find(({ id }) => id === 'armor_class');
		layout.components.push({ ...card, id: 'Range', label: 'Range', derived: '1 == 1' } as ComponentConfig);
		const sheet = sheetOf(layout, noteWith('armor_class += 2 when Range', 'MIG: 3'));
		expect(sheet.value('armor_class')).toBe(12);
	});
});

describe('a condition that reads a row of a Table or a Roster', () => {
	const at = (row: number) => ({ col: 1, row, width: 6, height: 2 });
	const COLUMNS = [
		{ key: 'Empty', type: 'computed' },
		{ key: 'Waiting', type: 'computed', formula: 'abilities.MIG + 1' },
	];

	/** What a modifier on the Kit's own row, or on a record, comes to while **MIG** is blank. */
	function rowResult(when: string, on: 'Kit' | 'Spells'): [unknown, string | null] {
		const layout = layoutOf(null);
		layout.components.push(
			{
				id: 'kit',
				type: 'table',
				label: 'Kit',
				position: at(20),
				rowHeader: 'Item',
				// Only the first has a value of its own, so the second row cannot answer for it.
				rows: [{ label: 'Ring', values: { Bonus: 'abilities.MIG + 1', Weight: '4' } }, { label: 'Belt' }],
				columns: [...COLUMNS, { key: 'Effect', type: 'modifier' }],
			} as unknown as ComponentConfig,
			{
				id: 'saves',
				type: 'roster',
				label: 'Saves',
				position: at(22),
				rowHeader: 'Save',
				stats: [{ key: 'WIS' }],
				rows: [{ label: 'Resolve', stat: 'WIS' }],
				columns: COLUMNS,
			} as unknown as ComponentConfig,
		);
		const cell = `armor_class += 2 when ${when}`;
		const kit = `\n## Kit\n\n| Item | Effect |\n| --- | --- |\n| Ring | ${on === 'Kit' ? cell : ''} |\n`;
		const sheet = sheetOf(layout, `${noteWith(on === 'Spells' ? cell : '', 'MIG:')}${kit}`);
		return [
			sheet.why('armor_class') === null ? sheet.value('armor_class') : '?',
			sheet.context.modifiers.breakdown('armor_class').stopped?.[0]?.reason ?? null,
		];
	}
	const noFormula = 'its condition reads "Empty", which is a computed column with no formula';

	it.each<[what: string, on: 'Kit' | 'Spells', when: string, shown: unknown, reason: string | null]>([
		['a computed column with no formula', 'Kit', 'Empty > 0', 10, noFormula],
		['a computed column waiting on a blank value', 'Kit', 'Waiting > 0', '?', null],
		['a row\'s own value waiting on one', 'Kit', 'Bonus > 0', '?', null],
		['a row\'s own value', 'Kit', 'Weight > 3', 12, null],
		['a typo', 'Kit', 'Wieght > 3', 10, nothing('Wieght')],
		['a Table\'s empty column, counted', 'Spells', 'count(kit, Empty > 0) > 0', 10, noFormula],
		['a value one row has and another has not, counted', 'Spells', 'count(kit, Weight > 3) > 0', '?', null],
		['a Roster\'s empty column, counted', 'Spells', 'count(saves, Empty > 0) > 0', 10, noFormula],
		['a Roster\'s waiting column, counted', 'Spells', 'count(saves, Waiting > 0) > 0', '?', null],
		['a Roster\'s blank stat, counted', 'Spells', 'count(saves, stat > 0) > 0', '?', null],
		['a Roster\'s blank stored stat, counted', 'Spells', 'count(saves, stat.value > 0) > 0', '?', null],
		['a typo in a Roster, counted', 'Spells', 'count(saves, Rnak > 0) > 0', 10, nothing('Rnak')],
	])('%s, on %s: %s', (_what, on, when, shown, reason) => {
		expect(rowResult(when, on)).toEqual([shown, reason]);
	});
});

describe('which words read as off', () => {
	/** What a condition on one name comes to, with that name holding each value. */
	const reads = (value: number | string | boolean, when = 'x'): string =>
		readCondition(when, { label: 'A row', values: { x: value } }, (name) => (name === 'x' ? value : undefined), {}).kind;

	it.each([false, 0, '', '  ', 'no', 'No', ' NO ', 'false', 'FALSE', 'False'])('%j is off', (value) => {
		expect(reads(value)).toBe('off');
	});

	// The text 0 is a word in a text column. A number column's 0 is a number.
	it.each([true, 1, -1, 'yes', 'off', '0', 'none'])('%j is on', (value) => {
		expect(reads(value)).toBe('holds');
	});

	it.each([
		['x && 1', 'no', 'off'],
		['1 && x', 'no', 'off'],
		['x || 1', 'no', 'holds'],
		['!x', 'no', 'holds'],
		['!(x)', 3, 'off'],
		['(x && (2))', 3, 'holds'],
		['!!x', 0, 'off'],
	])('%s at the outside, with x %j, is %s', (when, value, kind) => {
		expect(reads(value, when)).toBe(kind);
	});

	it('stays strict inside if(), so a number there is not a yes', () => {
		expect(reads(3, 'if(x, 1, 0)')).toBe('unreadable');
	});

	it('stops at the first side of && that is off', () => {
		expect(reads('no', 'x && nowhere')).toBe('off');
	});
});

describe('what could be at fault, read from the text', () => {
	const row = { label: 'A row', values: { Active: true } };
	const declares = { name: (name: string) => name === 'level', call: () => false, troubled: () => false };

	it.each([
		['Active', false],
		['Active && level > 1 || true', false],
		['Actve', true],
		['Active >', true],
		['floor(level) > 1', true],
	])('%s: %s', (when, may) => {
		expect(mayBeAtFault(when, row, { base: EMPTY_SCOPE, declares })).toBe(may);
	});
});
