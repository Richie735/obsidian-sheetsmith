import { describe, expect, it, vi } from 'vitest';
import { inGroups } from './compendium-picker-groups';
import type { CompendiumEntry } from './parse/compendium';
import { valueText } from './parse/entry-template';
import type { EntryValue, PickGroup, PickGrouping, PickSource } from './types';

const SOURCE = { kind: { id: 'relic', name: 'Relic', fields: [] }, names: new Map() } as PickSource;
const entry = (name: string, value?: EntryValue): CompendiumEntry =>
	({ tie: `core/${name}`, name, values: new Map(value === undefined ? [] : [['by', value]]) }) as unknown as CompendiumEntry;
/** By a text, whatever its case, with nothing under a last group. */
const place = (value: EntryValue | undefined): PickGroup => {
	const name = value === undefined ? 'Other' : valueText(value);
	return { key: name.toLowerCase(), name, order: value === undefined ? Infinity : 0 };
};
const byText = (of = place): PickGrouping => ({ field: 'by', fills: 'By', of });
const said = (entries: readonly CompendiumEntry[], grouping: PickGrouping): string[] =>
	inGroups(entries, grouping, SOURCE).map(({ entry: { name }, group }) => `${group.name}: ${name}`);

describe('inGroups', () => {
	it('puts groups by their place and then their words, and keeps the order given within one', () => {
		expect(said([entry('a', 'Two'), entry('b'), entry('c', 'one'), entry('d', 'Two')], byText())).toEqual(['one: c', 'Two: a', 'Two: d', 'Other: b']);
	});

	it('heads a group by the first spelling that lands in it', () => {
		expect(said([entry('a', 'Ash'), entry('b', 'ASH')], byText())).toEqual(['Ash: a', 'Ash: b']);
	});

	it('asks once for each different value, however many entries hold it', () => {
		const asked = vi.fn(place);
		inGroups(Array.from({ length: 500 }, (_, at) => entry(`e${at}`, at % 4 === 0 ? undefined : `v${at % 4}`)), byText(asked), SOURCE);
		expect(asked).toHaveBeenCalledTimes(4);
		// A list, and a text of the same words, are two values.
		const lists = vi.fn(place);
		inGroups([entry('a', ['x', 'y']), entry('b', ['x', 'y']), entry('c', 'x, y')], byText(lists), SOURCE);
		expect(lists).toHaveBeenCalledTimes(2);
	});

	it('is nothing for no entries', () => {
		expect(said([], byText())).toEqual([]);
	});
});
