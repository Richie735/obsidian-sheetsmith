// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Layout } from '../parse/layout';
import { layoutOf } from '../test/field-change-sample';
import { ComponentConfig } from '../types';
import { fieldRenameOf } from './field-carry';
import { fieldEdits, othersHolding, sheetAnswers } from './field-list';

const place = { col: 1, row: 20, width: 4, height: 2 };
const having = (more: Record<string, unknown>[] = [], whole: Partial<Layout> = {}): Layout =>
	layoutOf((_spells, layout) => {
		layout.components.push(...(more as unknown as ComponentConfig[]));
		Object.assign(layout, whole);
	});

describe('what else on the sheet answers to a name', () => {
	it.each<[string, Layout, boolean]>([
		['nothing', having(), false],
		['a value filled in on no note', having([{ id: 'Raised', type: 'card', label: 'Raised', position: place }]), true],
		['one computed', having([{ id: 'Raised', type: 'card', label: 'Raised', position: place, derived: '1' }]), true],
		['a function read with no brackets', having([], { functions: ['Raised = 3'] }), true],
		[
			'a component of that id whose own settings are wrong, which may hold one',
			having([{ id: 'Raised', type: 'table', label: 'Raised', position: place, columns: [{ key: 'Qty' }, { key: 'Qty' }] }]),
			true,
		],
		['a list of that id, which is no value', having([{ id: 'Raised', type: 'record-set', label: 'Raised', position: place }]), false],
	])('%s', (_what, layout, answers) => {
		expect(sheetAnswers(layout, 'Raised')).toBe(answers);
	});

	it.each([
		['abilities.MIG.value', true],
		['mod.abilities.MIG', true],
		['slots.L1.left', true],
		['slots.L1.lost', false],
	])('%s: %s', (name, answers) => {
		const slots = { id: 'slots', type: 'track', label: 'Slots', position: place, rows: [{ key: 'L1', count: '4' }] };
		expect(sheetAnswers(having([slots]), name)).toBe(answers);
	});

	it('is never the list\'s own field', () => {
		expect(sheetAnswers(having(), 'Active')).toBe(false);
	});
});

describe('which other lists have a field of a name', () => {
	it('finds a column and a field, and not the list itself', () => {
		const layout = having([
			{ id: 'gear', type: 'table', label: 'Gear', position: place, rowHeader: 'Item', columns: [{ key: 'Active', type: 'toggle' }] },
			{ id: 'forms', type: 'stat-block', label: 'Forms', position: place, fields: [{ key: 'Active', type: 'toggle' }] },
		]);
		expect(othersHolding(layout, 'spells', 'Active').map(({ id }) => id)).toEqual(['gear', 'forms']);
	});
});

describe('what an edit did to a list', () => {
	const config = (...fields: Record<string, unknown>[]): ComponentConfig =>
		({ id: 'spells', type: 'record-set', label: 'Spells', position: place, fields }) as unknown as ComponentConfig;
	const said = (before: ComponentConfig, after: ComponentConfig) =>
		fieldEdits(before, after).map((edit) => ({ ...edit, was: edit.was.key }));

	it('tells a rename from a removal, a change of type, and both at once', () => {
		const before = config({ key: 'A', type: 'toggle' }, { key: 'B' }, { key: 'C', type: 'number' });
		expect(said(before, config({ key: 'A2', type: 'toggle' }, { key: 'B' }))).toEqual([
			{ kind: 'rename', was: 'A', to: 'A2' },
			{ kind: 'remove', was: 'C' },
		]);
		expect(said(before, config({ key: 'A2' }, { key: 'C', type: 'number' }, { key: 'B', type: 'computed', formula: '1' }))).toEqual([
			{ kind: 'rename', was: 'A', to: 'A2' },
			{ kind: 'type', was: 'A2', to: 'text', formula: false },
			{ kind: 'type', was: 'B', to: 'computed', formula: true },
		]);
	});

	it('reads an order changed as no change', () => {
		expect(said(config({ key: 'A' }, { key: 'B' }), config({ key: 'B' }, { key: 'A' }))).toEqual([]);
	});
});

describe('what a rename does with the modifiers', () => {
	const rename = (to: string, layout: Layout, from = 'Active') => {
		const after = structuredClone(layout);
		const list = after.components.find(({ id }) => id === 'spells') as unknown as { fields: Record<string, unknown>[] };
		const field = list.fields.find(({ key }) => key === from);
		if (field !== undefined) field.key = to;
		return fieldRenameOf(layout, after, { list: 'spells', from, to });
	};
	const holding = (id: string) => having([{ id, type: 'card', label: 'Other', position: place }]);

	it.each<[string, Parameters<typeof rename>, string, boolean, boolean]>([
		['an ordinary one', ['Raised', having()], 'rewrite', false, false],
		['the sheet has the new name', ['Raised', holding('Raised')], 'rewrite', true, false],
		['the sheet has the old name', ['Raised', holding('Active')], 'rewrite', false, true],
		['no formula reads the new name', ['Is raised', having()], 'stuck', false, false],
		['a word the language keeps', ['true', having()], 'stuck', false, false],
		['a text field', ['Reach', having(), 'Range'], 'rewrite', false, false],
		['a text field whose old name the sheet has', ['Reach', holding('Range'), 'Range'], 'leave', false, true],
		['a text field whose new name the sheet has', ['Reach', holding('Reach'), 'Range'], 'leave', true, false],
	])('%s', (_what, args, modifiers, answered, answeredBefore) => {
		expect(rename(...args)).toMatchObject({ modifiers, answered, answeredBefore, cells: ['Modifiers'] });
	});

	it('has nothing to carry for a component that keeps no records', () => {
		expect(fieldRenameOf(having(), having(), { list: 'armor_class', from: 'a', to: 'b' })).toBeNull();
	});
});
