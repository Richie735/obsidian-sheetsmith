import { describe, expect, it } from 'vitest';
import { countEntries } from '../compendium-tally';
import type { CompendiumEntry } from '../parse/compendium';
import { parseModifierPart } from '../parse/modifier-cell';
import { EntryValue, ModifierContext, PickSetup } from '../types';
import { HOLDER_MAX_SOURCE } from './column-types';
import type { PickedField, PickList } from './picked-record';
import { missingField, modifiersUnheld, setupOf } from './picked-setup';

/*
 * What is set up wrongly for a whole list (`docs/features/compendium.md`, **What is
 * set up wrongly for the whole list**), from counts and with no entry converted.
 */

const KIND = {
	id: 'spell',
	name: 'Spell',
	fields: [
		{ id: 'range', name: 'Range', type: 'text' as const, filter: false },
		{ id: 'level', name: 'Level', type: 'number' as const, filter: true },
	],
};
const SOURCE = { kind: KIND, names: new Map<string, string>() };
const RANGE: PickedField = { key: 'Range', type: 'number', from: 'range' };
const HOLDER: PickedField = { key: 'Modifiers', type: 'modifier' };
const SWITCH: PickedField = { key: 'Active', type: 'toggle', whileOn: true };
const MODIFIERS = {
	published: [{ name: 'armor_class', label: 'Armor class' }],
	targets: [],
	groups: [{ name: 'saves', label: 'Saves' }],
} as unknown as ModifierContext;

const list = (fields: readonly PickedField[], more: Partial<PickList> = {}): PickList => ({ label: 'Spells', noun: 'Spell', fields, template: '', ...more });
const change = (text: string, applies: 'always' | 'while on' = 'always') => {
	const part = parseModifierPart(text);
	if (part.kind !== 'typed') throw new Error(text);
	return { effect: part.effect, applies };
};
/** This many entries, each as `of` makes it. */
const entries = (length: number, of: (at: number) => { values?: Record<string, EntryValue>; modifiers?: ReturnType<typeof change>[] }): CompendiumEntry[] =>
	Array.from({ length }, (_, at) => {
		const { values = {}, modifiers = [] } = of(at);
		return { tie: `b/${at}`, name: `E${at}`, book: 'B', kind: 'spell', values: new Map(Object.entries(values)), modifiers };
	});
const check = (made: readonly CompendiumEntry[], picks: PickList, modifiers: ModifierContext | undefined = MODIFIERS): PickSetup =>
	setupOf(countEntries(made, KIND.fields.map(({ id }) => id), SOURCE.names), SOURCE, picks, modifiers);

describe('one line for each fault, with its counts', () => {
	const WARD = change('armor_class += 1');
	const LUCK = change('luck += 1');

	it.each([2, 7, 320])('in %i entries', (count) => {
		const lines = (of: Parameters<typeof entries>[1], picks: PickList): readonly string[] => check(entries(count, of), picks).lines;
		expect(lines(() => ({ values: { range: 'Near' } }), list([RANGE]))).toEqual([
			`Range takes a number, and all ${count} spells that have one hold something else. It is left blank on those.`,
		]);
		expect(lines(() => ({}), list([{ key: 'Casting time', type: 'text', from: 'casting' }]))).toEqual([
			'Spell has no field called "casting", so Casting time stays blank. Choose another, or clear it.',
		]);
		expect(lines(() => ({ modifiers: [WARD] }), list([]))).toEqual([
			`${count} spells carry modifiers, and this list has no modifier field. Add a modifier field to keep them.`,
		]);
		expect(lines(() => ({ modifiers: [change('armor_class += 1', 'while on')] }), list([HOLDER]))).toEqual([
			`${count} spells carry modifiers that apply while on, and this list has no field that turns them on. Add a toggle and tick "Turns picked modifiers on" to keep them.`,
		]);
		expect(lines(() => ({ modifiers: [LUCK] }), list([HOLDER, SWITCH]))).toEqual([
			`${count} spells change "luck", which this sheet has no value for, so those modifiers change nothing.`,
		]);
	});

	it('is none for one entry, which is that entry\'s own', () => {
		const one = (of: Parameters<typeof entries>[1], picks: PickList): void => expect(check(entries(1, of), picks).lines).toEqual([]);
		one(() => ({ values: { range: 'Near' } }), list([RANGE]));
		one(() => ({}), list([{ key: 'Casting time', type: 'text', from: 'casting' }]));
		one(() => ({ modifiers: [WARD] }), list([]));
		one(() => ({ modifiers: [change('armor_class += 1', 'while on')] }), list([HOLDER]));
		one(() => ({ modifiers: [LUCK] }), list([HOLDER, SWITCH]));
		// One of many is one entry all the same.
		expect(check(entries(9, (at) => (at === 0 ? { modifiers: [LUCK] } : {})), list([HOLDER, SWITCH])).lines).toEqual([]);
	});

	it('is none where nothing is wrong', () => {
		const right = check(
			entries(4, (at) => ({ values: { range: at }, modifiers: [WARD, change('@saves += 1', 'while on')] })),
			list([RANGE, HOLDER, SWITCH]),
		);
		expect(right).toEqual({ lines: [], ungrouped: false, covered: { fields: new Set(), modifiers: false, switched: false, names: new Set() } });
	});
});

describe('a field its values do not fit', () => {
	const mixed = (wrong: number, right: number, bare = 0): PickSetup => {
		const range = (at: number): EntryValue => (at < wrong ? `Far ${at % 3}` : at);
		return check(entries(wrong + right + bare, (at) => (at < wrong + right ? { values: { range: range(at) } } : {})), list([RANGE]));
	};

	it('is one more than half of them are left blank in, and exactly half is not', () => {
		expect(mixed(5, 5).lines).toEqual([]);
		expect(mixed(6, 5).lines).toEqual(['Range takes a number, and 6 of the 11 spells that have one hold something else. It is left blank on those.']);
	});

	it('is said of all of them only where none of them fits', () => {
		const line = (said: string) => [`Range takes a number, and ${said} spells that have one hold something else. It is left blank on those.`];
		expect(mixed(320, 0).lines).toEqual(line('all 320'));
		expect(mixed(319, 1).lines).toEqual(line('319 of the 320'));
		expect(mixed(2, 0).lines).toEqual(line('all 2'));
		expect(mixed(2, 1).lines).toEqual(line('2 of the 3'));
	});

	it('counts only the entries that have a value for it', () => {
		expect(mixed(3, 0, 40).lines).toEqual(['Range takes a number, and all 3 spells that have one hold something else. It is left blank on those.']);
	});

	it.each<[string, PickedField, EntryValue, Partial<PickList>, string]>([
		['a number', RANGE, 'Near', {}, 'a number'],
		['named levels', { key: 'Range', type: 'level', levels: ['Low', 'High'], from: 'range' }, 'Middling', {}, 'one of its names'],
		['yes or no', { key: 'Range', type: 'toggle', from: 'range' }, 'often', {}, 'yes or no'],
		['a line of text', { key: 'Range', type: 'text', from: 'range' }, 'near\nfar', {}, 'one line of text'],
		['a group\'s name', { key: 'Range', type: 'text', from: 'range' }, 'x'.repeat(41), { group: { key: 'Range', limit: 40 } }, 'a name of at most 40 characters'],
	])('says that it takes %s', (_what, field, value, more, words) => {
		expect(check(entries(3, () => ({ values: { range: value } })), list([field], more)).lines[0]).toMatch(new RegExp(`^Range takes ${words}, and all 3 spells`));
	});

	it('says nothing of a number moved to its limit, or of a maximum written as a formula', () => {
		expect(check(entries(3, () => ({ values: { range: 9 } })), list([{ ...RANGE, max: 5 }])).lines).toEqual([]);
		expect(check(entries(3, () => ({ values: { range: 'luck' } })), list([{ ...RANGE, maxSource: HOLDER_MAX_SOURCE }])).lines).toEqual([]);
	});

	it('takes the headings away where it is the grouped one', () => {
		const made = entries(3, () => ({ values: { range: 'Near', level: 1 } }));
		expect(check(made, list([RANGE], { groupedBy: 'Range' })).ungrouped).toBe(true);
		expect(check(made, list([RANGE, { key: 'Level', type: 'number', from: 'level' }], { groupedBy: 'Level' })).ungrouped).toBe(false);
	});
});

describe('what the lines covered', () => {
	it('is each field, fault and name they said, for the rows to leave out', () => {
		const made = entries(3, () => ({ values: { range: 'Near' }, modifiers: [change('luck += 1'), change('@gone += 1')] }));
		expect(check(made, list([RANGE, HOLDER])).covered).toEqual({ fields: new Set(['Range']), modifiers: false, switched: false, names: new Set(['luck', '@gone']) });
		expect(check(made, list([RANGE])).covered).toMatchObject({ modifiers: true, names: new Set() });
	});

	it('counts a name only where its modifier is written', () => {
		const made = entries(4, (at) => ({ modifiers: [change('luck += 1', at < 3 ? 'while on' : 'always')] }));
		// With no switch the three are left out, which their own line says.
		expect(check(made, list([HOLDER])).lines).toHaveLength(1);
		expect(check(made, list([HOLDER, SWITCH])).lines).toEqual(['4 spells change "luck", which this sheet has no value for, so those modifiers change nothing.']);
	});
});

describe('the sentences the layout editor says too', () => {
	it('name a field the kind lost, and nothing where it has it or none is mapped', () => {
		expect(missingField(KIND, RANGE)).toBeNull();
		expect(missingField(KIND, { key: 'Range', type: 'number' })).toBeNull();
		expect(missingField(KIND, { ...RANGE, from: 'gone' })).toContain('no field called "gone"');
	});

	it('count one entry as one', () => {
		expect(modifiersUnheld(KIND, { carrying: 1, switched: 0 }, [])).toBe(
			'1 spell carries modifiers, and this list has no modifier field. Add a modifier field to keep them.',
		);
		expect(modifiersUnheld(KIND, { carrying: 4, switched: 0 }, [HOLDER])).toBeNull();
	});
});
