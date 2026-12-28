// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { SwitchChange, switchChanges, switchNotice, switchQuestion } from './switch-change';
import { fieldEdits } from './field-list';
import { Layout } from '../parse/layout';
import { ComponentConfig } from '../types';
import { character, emberfallLayout, sheetOf } from '../test/compendium-sheet';

/*
 * What changing the field that turns picked modifiers on does, and what is said
 * about it (`docs/features/compendium.md`, **Changing the switch field**).
 *
 * **The table is run through the real sheet**, a computed one over the example
 * layout, so a sentence promising an error or a wrong number is held to what the
 * sheet does with a record already picked. What reads as off is
 * `docs/features/field-change-conditions.md`'s, 1.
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

describe('what is asked', () => {
	it.each<[SwitchChange, string, string]>([
		[
			{ kind: 'rename', key: 'Active', to: 'Raised' },
			'Rename',
			'Rename "Active" to "Raised"? It turns picked modifiers on, and records already picked look for it by this name. Every value they change will show ? instead of its number, even where Active is off. Naming it "Active" again fixes them.',
		],
		[
			{ kind: 'remove', key: 'Active' },
			'Remove',
			'Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. Every value they change will show ? instead of its number, even where Active is off. Adding a toggle keyed "Active" fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'text' },
			'Change type',
			'Make "Active" a text field? It turns picked modifiers on, and no condition can read text. Every value that records already picked change will show ? instead of its number, even where Active is off. Making it a toggle again fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'computed' },
			'Change type',
			'Make "Active" a computed field? It turns picked modifiers on. Until it has a formula, every value that records already picked change will show ? instead of its number. After that the formula decides for every record, not the player.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'number' },
			'Change type',
			'Make "Active" a number field? It turns picked modifiers on. Records where a player turned Active off will count as on, and nothing on the sheet will say so. Making it a toggle again fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'modifier' },
			'Change type',
			'Make "Active" a modifier field? It turns picked modifiers on. Records where a player turned Active off will count as on, and nothing on the sheet will say so. Making it a toggle again fixes them.',
		],
		[
			{ kind: 'type', key: 'Active', to: 'level' },
			'Change type',
			'Make "Active" a level field? It turns picked modifiers on. Records where Active is on will count as off, and nothing on the sheet will say so. Making it a toggle again fixes them.',
		],
	])('%o', (change, cta, message) => {
		expect(switchQuestion(change)).toEqual({ message, cta });
	});

	it('says the same of a change already made, with what was done in place of the question', () => {
		for (const [change, done] of [
			[{ kind: 'rename', key: 'Active', to: 'Raised' }, '"Active" was renamed to "Raised".'],
			[{ kind: 'remove', key: 'Active' }, 'The field "Active" was removed.'],
			[{ kind: 'type', key: 'Active', to: 'number' }, '"Active" was made a number field.'],
		] as [SwitchChange, string][]) {
			const { message } = switchQuestion(change);
			expect(switchNotice(change)).toBe(done + message.slice(message.indexOf('?') + 1));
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
			[{ kind: 'type', key: 'Active', to: 'text' }],
		],
		[
			'a new key and a new type at once',
			[rank, { key: 'Raised', type: 'computed', formula: '1 == 1' }],
			[{ kind: 'type', key: 'Raised', to: 'computed' }],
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
