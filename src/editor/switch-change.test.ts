// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { SwitchChange, switchChanges, switchNotice, switchQuestion } from './switch-change';
import type { App as ObsidianApp } from 'obsidian';
import { fieldChangeSaid } from './field-change';
import { fieldEdits } from './field-list';
import { Layout } from '../parse/layout';
import { App } from '../test/obsidian-stub';
import { ComponentConfig } from '../types';
import { character, emberfallLayout, sheetOf } from '../test/compendium-sheet';

/*
 * What changing the field that turns picked modifiers on does, and what is said
 * about it (`docs/features/field-change-conditions.md`, 1 and **Exact texts** C).
 *
 * **The table is run through the real sheet**, a computed one over the example
 * layout, so a sentence promising a mark or a changed number is held to what the
 * sheet does with a record already picked.
 */

type Field = Record<string, unknown>;

/** Lantern ward as the note holds it, its switch on, off or never set. */
function picked(active: 'yes' | 'no' | null, when: string): string {
	const line = active === null ? '' : `Active: ${active}\n`;
	return character(
		`\n## Spells\n\n### Lantern ward\n\n\`\`\`sheet\nLevel: 1\n${line}Modifiers: armor_class += 2 as ward when ${when}\nCompendium entry: core-rules/lantern-ward\n\`\`\`\n`,
	);
}

/** The example layout with its **Active** field changed. */
function changed(edit: (fields: Field[], active: Field) => void): Layout {
	return emberfallLayout((layout) => {
		const spells = layout.components.find(({ id }) => id === 'spells') as unknown as { fields: Field[] };
		const active = spells.fields.find(({ key }) => key === 'Active');
		if (active === undefined) throw new Error('no switch');
		edit(spells.fields, active);
	});
}

/** Armor class with the switch on, off and never set, and whether each is marked. */
function armor(layout: Layout, when: string): { shown: unknown[]; marked: boolean[] } {
	const sheets = (['yes', 'no', null] as const).map((active) => sheetOf(layout, picked(active, when)));
	return {
		shown: sheets.map((sheet) => sheet.why('armor_class') ?? sheet.value('armor_class')),
		marked: sheets.map(
			(sheet) => (sheet.context.modifiers.breakdown('armor_class').stopped ?? []).length > 0,
		),
	};
}

describe('what each change does to a record already picked', () => {
	const CHANGES: [string, (fields: Field[], active: Field) => void, unknown[], boolean][] = [
		['none', () => undefined, [12, 10, 10], false],
		['unticking', (_fields, active) => delete active.whileOn, [12, 10, 10], false],
		[
			'ticking another field',
			(fields, active) => {
				delete active.whileOn;
				fields.push({ key: 'Raised', type: 'toggle', whileOn: true });
			},
			[12, 10, 10],
			false,
		],
		['a rename that leaves the condition behind', (_fields, active) => (active.key = 'Raised'), [10, 10, 10], true],
		['removing it', (fields, active) => fields.splice(fields.indexOf(active), 1), [10, 10, 10], true],
		['making it text', (_fields, active) => delete active.type, [10, 10, 10], true],
		['making it computed, with no formula yet', (_fields, active) => (active.type = 'computed'), [10, 10, 10], true],
		[
			'making it computed, with a formula that is true',
			(_fields, active) => Object.assign(active, { type: 'computed', formula: '1 == 1' }),
			[12, 12, 12],
			false,
		],
		[
			'making it computed, with a formula that is false',
			(_fields, active) => Object.assign(active, { type: 'computed', formula: '1 == 2' }),
			[10, 10, 10],
			false,
		],
		['making it a number', (_fields, active) => (active.type = 'number'), [12, 10, 10], false],
		['making it a modifier', (_fields, active) => (active.type = 'modifier'), [12, 10, 10], false],
		['making it a level', (_fields, active) => (active.type = 'level'), [10, 10, 10], false],
	];

	it.each(CHANGES)('%s', (_name, edit, shown, marked) => {
		for (const when of ['Active', 'Active && (Level > 0)']) {
			expect(armor(changed(edit), when), when).toEqual({ shown, marked: [marked, marked, marked] });
		}
	});
});

const STOPS = 'Modifiers already picked stop applying, even where Active is on. Each value they change shows its own number and a mark saying why.';
const FOLLOWS =
	'The sheet also has a value called "Active", so modifiers already picked will follow that value instead, and nothing on the sheet will say so.';

describe('what is asked', () => {
	it.each<[SwitchChange, boolean, string, string]>([
		[
			{ kind: 'rename', key: 'Active', to: 'Is raised' },
			false,
			'Rename',
			'Rename "Active" to "Is raised"? It turns picked modifiers on, and no modifier can read a name like that. Modifiers already picked stop applying, even where it is on. Each value they change shows its own number and a mark saying why. Naming it "Active" again fixes them.',
		],
		[
			{ kind: 'rename', key: 'Active', to: 'Is raised' },
			true,
			'Rename',
			`Rename "Active" to "Is raised"? It turns picked modifiers on, and no modifier can read a name like that. ${FOLLOWS} Naming it "Active" again fixes them.`,
		],
		[
			{ kind: 'remove', key: 'Active' },
			false,
			'Remove',
			'Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. Those modifiers stop applying, even where Active is on. Each value they change shows its own number and a mark saying why. Adding a toggle keyed "Active" fixes them.',
		],
		[
			{ kind: 'remove', key: 'Active' },
			true,
			'Remove',
			'Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. The sheet also has a value called "Active", so those modifiers will follow that value instead, and nothing on the sheet will say so. Adding a toggle keyed "Active" fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'text' },
			false,
			'Change type',
			`Make "Active" a text field? It turns picked modifiers on, and no condition can read text. ${STOPS} Making it a toggle again fixes them.`,
		],
		[
			{ kind: 'type', key: 'Active', to: 'text' },
			true,
			'Change type',
			`Make "Active" a text field? It turns picked modifiers on, and no condition can read text. ${FOLLOWS} Making it a toggle again fixes them.`,
		],
		[
			{ kind: 'type', key: 'Active', to: 'computed', formula: false },
			false,
			'Change type',
			'Make "Active" a computed field? It turns picked modifiers on. Until it has a formula, modifiers already picked stop applying, and each value they change shows its own number and a mark saying why. After that the formula decides for every record, not the player.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'computed', formula: false },
			true,
			'Change type',
			'Make "Active" a computed field? It turns picked modifiers on. The sheet also has a value called "Active", so until this field has a formula, modifiers already picked will follow that value instead, and nothing on the sheet will say so. After that the formula decides for every record, not the player.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'computed', formula: true },
			true,
			'Change type',
			'Make "Active" a computed field? It turns picked modifiers on. Its formula will decide for every record, not the player. Making it a toggle again fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'number' },
			true,
			'Change type',
			'Make "Active" a number field? It turns picked modifiers on. Records already picked keep working: no, 0 and blank count as off, and anything else counts as on.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'modifier' },
			true,
			'Change type',
			'Make "Active" a modifier field? It turns picked modifiers on. Records already picked keep working: no and blank count as off, and anything else counts as on.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'level' },
			true,
			'Change type',
			'Make "Active" a level field? It turns picked modifiers on. Records where Active is on count as off until a level is chosen, and nothing on the sheet will say so. Making it a toggle again fixes them.',
		],
	])('%o, where the sheet has the name: %s', (change, answered, cta, message) => {
		expect(switchQuestion(change, answered)).toEqual({ message, cta });
	});

	it('says the same of a change already made, with what was done in place of the question', () => {
		for (const [change, done] of [
			[{ kind: 'rename', key: 'Active', to: 'Is raised' }, '"Active" was renamed to "Is raised".'],
			[{ kind: 'remove', key: 'Active' }, 'The field "Active" was removed.'],
			[{ kind: 'type', key: 'Active', to: 'number' }, '"Active" was made a number field.'],
		] as [SwitchChange, string][]) {
			for (const answered of [false, true]) {
				const { message } = switchQuestion(change, answered);
				expect(switchNotice(change, answered)).toBe(done + message.slice(message.indexOf('?') + 1));
			}
		}
	});
});

/*
 * Every other field, and the spec's section 8: which changes of type move a result,
 * measured on the sheet, against where the notice appears.
 */
const HOLDS: Record<string, Field | null> = {
	number: { type: 'number' },
	level: { type: 'level', levels: ['One', 'Two', 'Three', 'Four', 'Five'] },
	toggle: { type: 'toggle' },
	modifier: { type: 'modifier' },
	text: {},
	'computed, no formula': { type: 'computed' },
	'computed, true': { type: 'computed', formula: '1 == 1' },
	gone: null,
};

/** The example layout with one more field, `Charges`, holding what `held` says. */
function charged(held: string): Layout {
	return changed((fields) => {
		const field = HOLDS[held];
		if (field !== null) fields.push({ key: 'Charges', ...field });
	});
}

function chargedNote(stored: string | null, part: string): string {
	const line = stored === null ? '' : `Charges: ${stored}\n`;
	return character(`\n## Spells\n\n### Haste\n\n\`\`\`sheet\nLevel: 1\n${line}Modifiers: armor_class ${part}\n\`\`\`\n`);
}

/** Armor class under that field, `?` where it is an error. */
function shownWith(held: string, stored: string | null, part: string): unknown {
	const sheet = sheetOf(charged(held), chargedNote(stored, part));
	return sheet.why('armor_class') === null ? sheet.value('armor_class') : '?';
}

/** What is said once the field held as `from` is made to hold `to`. */
async function saidOf(from: string, to: string, part: string): Promise<string | null> {
	const app = new App();
	await app.vault.create('Mira.md', chargedNote(null, part));
	const now = HOLDS[to] ?? null;
	const of = (held: Field | null) => ({
		type: typeof held?.type === 'string' ? held.type : 'text',
		...(typeof held?.formula === 'string' ? { formula: held.formula } : {}),
	});
	return fieldChangeSaid(app as unknown as ObsidianApp, 'Emberfall', charged(to), {
		list: 'spells',
		was: { key: 'Charges', whileOn: false, ...of(HOLDS[from] ?? null) },
		now: now === null ? null : { type: of(now).type, formula: 'formula' in of(now) },
	});
}

describe('what a change to any other field moves, and whether it is said', () => {
	it.each<[from: string, to: string, part: string, stored: string | null, before: unknown, after: unknown, said: boolean]>([
		['number', 'gone', '+= 2 when Charges', '3', 12, 10, true],
		['number', 'text', '+= 2 when Charges', '3', 12, 10, true],
		['number', 'text', '+= Charges', '3', 13, '?', true],
		['number', 'computed, no formula', '+= 2 when Charges', '3', 12, 10, true],
		['number', 'computed, true', '+= 2 when Charges', '0', 10, 12, true],
		['number', 'toggle', '+= 2 when Charges', '3', 12, 10, true],
		['level', 'toggle', '+= 2 when Charges', '3', 12, 10, true],
		['number', 'toggle', '+= 2 when Charges == 1', '1', 12, 10, true],
		['number', 'toggle', '+= 2 when Charges != 1', '1', 10, 12, true],
		['number', 'toggle', '+= 2 when Charges >= 2', '3', 12, '?', true],
		['number', 'toggle', '+= Charges', '3', 13, '?', true],
		['number', 'modifier', '+= 2 when Charges', '0', 10, 12, true],
		['level', 'modifier', '+= 2 when Charges', '0', 10, 12, true],
		['number', 'modifier', '+= 2 when Charges == 1', '1', 12, 10, true],
		['number', 'modifier', '+= 2 when Charges != 1', '1', 10, 12, true],
		['number', 'modifier', '+= 2 when Charges >= 2', '3', 12, '?', true],
		['number', 'modifier', '+= Charges', '3', 13, '?', true],
		['number', 'level', '+= Charges', '5', 15, 14, true],
		['number', 'level', '+= Charges', '1.5', 11.5, 12, true],
		['number', 'level', '+= Charges', '-1', 9, 10, true],
		['number', 'level', '+= 2 when Charges', '-1', 12, 10, true],
		['level', 'number', '+= Charges', '5', 14, 15, true],
		['level', 'number', '+= 2 when Charges', '-1', 10, 12, true],
		['toggle', 'level', '+= 2 when Charges', 'yes', 12, 10, true],
		['toggle', 'level', '+= if(Charges, 1, 2)', 'yes', 11, '?', true],
		['toggle', 'number', '+= 2 when Charges', 'yes', 12, 12, false],
		['toggle', 'number', '+= 2 when Charges', 'no', 10, 10, false],
		['toggle', 'modifier', '+= 2 when Charges', 'no', 10, 10, false],
		['toggle', 'number', '+= 2 when Charges == 1', 'yes', 10, 10, false],
		['toggle', 'number', '+= 2 when Charges == true', 'yes', 12, 10, true],
		['toggle', 'number', '+= 2 when Charges != true', 'yes', 10, 12, true],
		['toggle', 'modifier', '+= 2 when Charges == false', 'no', 12, 10, true],
		['toggle', 'modifier', '+= 2 when Charges != false', null, 10, 12, true],
		['toggle', 'number', '+= if(Charges, 1, 2)', 'yes', 11, '?', true],
		['toggle', 'number', '+= 2 when count(spells, Charges) > 0', 'yes', 12, '?', true],
		['toggle', 'modifier', '+= if(Charges, 1, 2)', 'yes', 11, '?', true],
		['computed, true', 'toggle', '+= 2 when Charges', null, 12, 10, true],
		['computed, true', 'number', '+= 2 when Charges', null, 12, 10, true],
		['computed, true', 'level', '+= 2 when Charges', null, 12, 10, true],
		['computed, true', 'modifier', '+= 2 when Charges', null, 12, 10, true],
	])('%s to %s, armor_class %s with %s stored', async (from, to, part, stored, before, after, said) => {
		expect([shownWith(from, stored, part), shownWith(to, stored, part)]).toEqual([before, after]);
		expect((await saidOf(from, to, part)) !== null).toBe(said);
	});

	const STORED: Record<string, (string | null)[]> = {
		number: [null, '0', '1', '1.5', '3', '5', '-1'],
		level: [null, '0', '1', '1.5', '3', '5', '-1'],
		toggle: [null, 'yes', 'no'],
		'computed, true': [null],
	};
	const PARTS = [
		'+= 2 when Charges',
		'+= 2 when Charges && (Level > 0)',
		'+= 2 when !Charges',
		'+= 2 when Charges == 1',
		'+= 2 when Charges != 1',
		'+= 2 when Charges >= 2',
		'+= 2 when Charges == true',
		'+= 2 when Charges != true',
		'+= 2 when Charges == false',
		'+= 2 when Charges != false',
		'+= 2 when Charges == (Level > 0)',
		'+= 2 when (Charges && (Level > 0)) == true',
		'+= 2 when true == !Charges',
		'+= 2 when !(Charges == true)',
		'+= 2 when Charges == Level + 1',
		'+= 2 when Charges == -1',
		'+= 2 when Charges && (Level == 1)',
		'+= 2 when if(Charges, true, false)',
		'+= 2 when count(spells, Charges) > 0',
		'+= 2 when floor(Charges) > 0',
		'+= Charges',
		'+= sum(spells, Charges)',
		'+= sum(spells, if(Charges, 1, 2))',
		'+= max(Charges, 0)',
	];

	// A formula taken off a computed field is not a change of type.
	const kind = (held: string): unknown => HOLDS[held]?.type ?? held;
	it.each(
		Object.keys(STORED).flatMap((from) =>
			Object.keys(HOLDS).filter((to) => kind(to) !== kind(from)).map((to) => [from, to]),
		),
	)(
		'%s to %s moves nothing it does not say',
		async (from = '', to = '') => {
			let moved = false;
			let said = false;
			for (const part of PARTS) {
				const results = (STORED[from] ?? []).map((stored) => [shownWith(from, stored, part), shownWith(to, stored, part)]);
				// A value that was already an error had no result to lose.
				const moves = results.some(([before, after]) => before !== '?' && before !== after);
				const says = (await saidOf(from, to, part)) !== null;
				if (moves) expect(says, part).toBe(true);
				// A toggle's stored word reads the same in most places, so this one is held to the part.
				const worked = results.some(([before]) => before !== '?');
				if (worked && from === 'toggle' && (to === 'number' || to === 'modifier')) expect(says, part).toBe(moves);
				moved ||= moves;
				said ||= says;
			}
			expect(said).toBe(moved);
		},
	);

	it('says nothing of a field no condition could read before', async () => {
		for (const from of ['text', 'computed, no formula']) {
			for (const to of ['number', 'toggle', 'level', 'computed, true', 'gone']) {
				expect(await saidOf(from, to, '+= 2 when Charges'), `${from} to ${to}`).toBeNull();
			}
		}
	});
});

describe('what an edit to a whole component did', () => {
	const config = (fields: Field[], type = 'record-set', key = 'fields') =>
		({ id: 'spells', type, label: 'Spells', position: { col: 1, row: 1, width: 4, height: 2 }, [key]: fields }) as unknown as ComponentConfig;
	const read = (before: ComponentConfig, after: ComponentConfig) => switchChanges(fieldEdits(before, after));
	const ticked = { key: 'Active', type: 'toggle', whileOn: true };
	const rank = { key: 'Rank', type: 'number' };
	const after = (fields: Field[]) => read(config([rank, ticked]), config(fields));

	it.each<[string, Field[], SwitchChange[]]>([
		['nothing', [ticked], []],
		['a new place', [{ key: 'Active', type: 'toggle' }, rank], []],
		['a new key in its place that a modifier can read', [rank, { ...ticked, key: 'Raised' }], []],
		[
			'a new key in its place that no modifier can read',
			[rank, { ...ticked, key: 'Is raised' }],
			[{ kind: 'rename', key: 'Active', to: 'Is raised' }],
		],
		['its removal', [rank], [{ kind: 'remove', key: 'Active' }]],
		[
			'no type, which this list reads as text',
			[rank, { key: 'Active' }],
			[{ kind: 'type', key: 'Active', to: 'text', formula: false }],
		],
		[
			'a new key and a new type at once',
			[rank, { key: 'Raised', type: 'computed', formula: '1 == 1' }],
			[{ kind: 'type', key: 'Raised', to: 'computed', formula: true }],
		],
	])('reads %s', (_name, fields, expected) => {
		expect(after(fields)).toEqual(expected);
	});

	it('reads nothing off a field that was not ticked, or one made a toggle again', () => {
		const number = config([{ ...ticked, type: 'number' }]);
		expect(read(number, config([ticked]))).toEqual([]);
		expect(read(config([{ key: 'Active', type: 'toggle' }]), number)).toEqual([]);
	});

	it('reads nothing off a component whose fields no compendium fills', () => {
		expect(read(config([ticked], 'table', 'columns'), config([], 'table', 'columns'))).toEqual([]);
		expect(read(config([ticked], 'stat-block'), config([], 'stat-block'))).toEqual([]);
	});
});
