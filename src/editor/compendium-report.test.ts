import { describe, expect, it } from 'vitest';
import { PickedField } from '../components/picked-record';
import { kindIn } from '../parse/compendium';
import { compendiumNames, Layout } from '../parse/layout';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { emberfallLayout } from '../test/compendium-sheet';
import {
	exampleOf,
	modifierCount,
	offeredEntries,
	pickedKind,
	switchProblems,
	unansweredNames,
} from './compendium-report';

/*
 * The sentences the layout editor has for its compendium settings
 * (`docs/features/compendium.md`, **Q7** and **Q8**), over the example system.
 * `compendium-field.test.ts` holds each to being drawn; here are the cases that
 * only their logic has.
 */

const system = systemOf(EMBERFALL_FILES);
const spell = kindIn(system, 'spell');
if (spell === null) throw new Error('no kind');
const spells = offeredEntries(system, 'spell');

const toggle = (key: string): PickedField => ({ key, type: 'toggle', whileOn: true });

describe('which entries are read', () => {
	it('finds a kind and its entries whatever the case, and leaves out what was replaced', () => {
		expect(kindIn(system, 'SPELL')).toBe(spell);
		expect(kindIn(system, 'charm')).toBeNull();
		expect(offeredEntries(system, 'Spell').map((entry) => entry.tie).sort()).toEqual([
			'core-revised/cinder-lash',
			'core-revised/lantern-ward',
			'core-revised/tide-step',
			'my-table/long-tide-step',
		]);
	});

	it('reads the kind off the component that declares one', () => {
		const { components } = emberfallLayout();
		expect(components.map(pickedKind)).toEqual(['', '', 'spell', 'knack']);
	});
});

describe('the switch', () => {
	it('names every toggle ticked, and the one used', () => {
		expect(switchProblems([toggle('Active'), toggle('Raised'), toggle('Lit')])).toEqual([
			'Active, Raised and Lit all turn picked modifiers on. Only Active is used, so untick Raised and Lit.',
		]);
	});

	it('uses the first toggle, past a ticked field that is not one', () => {
		expect(switchProblems([{ ...toggle('Active'), type: 'number' }, toggle('Raised')])).toEqual([
			'Active turns picked modifiers on, but it is not a toggle. Make it one again, or tick another field.',
		]);
	});

	it('says nothing where one readable toggle is ticked, or none is', () => {
		expect(switchProblems([toggle('Active')])).toEqual([]);
		expect(switchProblems([{ key: 'Active', type: 'toggle' }])).toEqual([]);
	});
});

describe('the count of modifiers a list cannot take', () => {
	it('counts one entry once, however many it carries', () => {
		const twice = spells.map((entry) => ({ ...entry, modifiers: [...entry.modifiers, ...entry.modifiers] }));
		expect(modifierCount(spell, twice, [])).toBe(
			'1 spell carries modifiers, and this list has no modifier field. Add a modifier field to keep them.',
		);
		expect(modifierCount(spell, [...twice, ...twice], [])).toBe(
			'2 spells carry modifiers, and this list has no modifier field. Add a modifier field to keep them.',
		);
	});

	it('says nothing of a switch where every modifier always applies', () => {
		const knack = kindIn(system, 'knack');
		if (knack === null) throw new Error('no kind');
		expect(modifierCount(knack, offeredEntries(system, 'knack'), [{ key: 'Modifiers', type: 'modifier' }])).toBeNull();
	});
});

describe('the worked example', () => {
	it('takes the lowest number, where a level list one name short shows', () => {
		const level = (levels: string[]): PickedField => ({ key: 'Level', type: 'level', from: 'level', levels });
		expect(exampleOf(spells, level(['Spark', 'First', 'Second']))).toBe('Cinder lash: 0 becomes Spark.');
		expect(exampleOf(spells, level(['First', 'Second', 'Third']))).toBe('Cinder lash: 0 becomes First.');
	});

	it('is nothing where the value is stored as it stands, or fills nothing', () => {
		expect(exampleOf(spells, { key: 'Range', type: 'text', from: 'range' })).toBeNull();
		expect(exampleOf(spells, { key: 'Range', type: 'text' })).toBeNull();
		expect(exampleOf(spells, { key: 'Range', type: 'text', from: 'gone' })).toBeNull();
	});
});

describe('a name this layout has no value for', () => {
	const withChange = (change: string) =>
		systemOf({
			'system.json': EMBERFALL_SYSTEM,
			'one.json': {
				book: CORE_RULES.book,
				entries: [
					{ id: 'one', kind: 'spell', name: 'One', modifiers: [{ change, applies: 'always' }] },
				],
			},
		});
	const named = (change: string, edit?: (layout: Layout) => void): readonly string[] =>
		unansweredNames(emberfallLayout(edit), withChange(change)).map(
			(said) => /use "([^"]+)"/.exec(said)?.[1] ?? said,
		);

	it('is said in the compendium\'s own spelling, wherever the name sits', () => {
		expect(named('ward_bonus += luck when grace >= 2')).toEqual(['ward_bonus', 'luck', 'grace']);
	});

	it('is none that is matched, published, or a field of the record itself', () => {
		expect(named('armor += might')).toEqual([]);
		expect(named('armor_class += abilities.MIG.value')).toEqual([]);
		expect(named('armor += 1 when Active')).toEqual([]);
	});

	it('is a field of the record where the modifier would change it, which none can', () => {
		expect(named('Level += 1')).toEqual(['Level']);
		expect(named('armor += Level')).toEqual([]);
	});

	it('is one that is matched to a name this layout does not have', () => {
		expect(
			named('armor += 1', (layout) => (layout.compendium = { system: 'emberfall', names: { armor: 'ac' } })),
		).toEqual(['armor']);
	});

	it('reads a group by the groups the layout declares', () => {
		expect(named('@saves += 1')).toEqual(['@saves']);
		expect(
			named('@saves += 1', (layout) => Object.assign(layout, { modifierGroups: [{ name: 'saves', label: 'Saves' }] })),
		).toEqual([]);
	});

	it('is not said of a component this version cannot read', () => {
		expect(
			named('armor += 1', (layout) => {
				const card = layout.components.find(({ id }) => id === 'armor_class');
				if (card !== undefined) card.type = 'from-the-future';
			}),
		).toEqual([]);
	});

	it('is read of every kind while the layout picks none', () => {
		const layout = emberfallLayout((one) => {
			one.compendium = { system: 'emberfall' };
			one.components = one.components.filter(({ type }) => type !== 'record-set');
		});
		expect([...compendiumNames(layout)]).toEqual([]);
		expect(unansweredNames(layout, system)).toHaveLength(2);
	});
});
