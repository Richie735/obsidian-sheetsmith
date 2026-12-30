import { describe, expect, it } from 'vitest';
import { carriersOf, countEntries } from './compendium-tally';
import type { CompendiumEntry } from './parse/compendium';
import { parseModifierPart } from './parse/modifier-cell';
import type { EntryModifier, EntryValue } from './types';

const entry = (name: string, values: Record<string, EntryValue>): CompendiumEntry =>
	({ tie: `core/${name}`, name, book: 'Core', kind: 'relic', values: new Map(Object.entries(values)), modifiers: [] });

describe('countEntries', () => {
	const change = (text: string, applies: EntryModifier['applies'] = 'always'): EntryModifier => {
		const part = parseModifierPart(text);
		if (part.kind !== 'typed') throw new Error(text);
		return { effect: part.effect, applies };
	};
	const made = [
		{ ...entry('clock', { rank: 10, tags: ['brass', 'loud'] }), modifiers: [change('ward += 1', 'while on'), change('ward += 2')] },
		{ ...entry('key', { rank: 2 }), modifiers: [change('ward += 1', 'while on')] },
		entry('coin', { rank: 2, tags: ['brass', 'loud'] }),
	];

	it('counts the entries that hold each value of the fields asked for', () => {
		const { entries, values } = countEntries(made, ['rank', 'tags'], new Map());
		expect(entries).toBe(3);
		expect(Object.fromEntries(values)).toEqual({
			rank: [
				{ value: 10, entries: 1 },
				{ value: 2, entries: 2 },
			],
			tags: [{ value: ['brass', 'loud'], entries: 2 }],
		});
	});

	it('counts each entry once for a name it changes, in the layout\'s own names', () => {
		const { carrying, switched, changed } = countEntries(made, [], new Map([['ward', 'armor_class']]));
		expect([carrying, switched, Object.fromEntries(changed)]).toEqual([2, 2, { armor_class: { entries: 2, always: 1 } }]);
	});

	it('counts carriers alone for the layout editor\'s report', () => {
		expect(carriersOf(made)).toEqual({ carrying: 2, switched: 2 });
	});
});
