/*
 * What a compendium's entries hold between them, counted for the two that say how a
 * list is set up: the picker, over its rows, and the layout editor's report
 * (`docs/features/compendium.md`, **What is set up wrongly for the whole list**).
 *
 * It counts and says nothing. What a count means for a list is that list's to say
 * (`components/picked-setup.ts`).
 */

import { translateChange } from './formula/translate-names';
import type { CompendiumEntry } from './parse/compendium';
import { entryValueKey } from './parse/entry-template';
import type { EntryModifier, EntryTally, EntryValue, ValueTally } from './types';

/** How many entries carry a modifier, and how many one that says "while on". */
export function carriersOf(entries: readonly { modifiers: readonly EntryModifier[] }[]): Pick<EntryTally, 'carrying' | 'switched'> {
	let [carrying, switched] = [0, 0];
	for (const { modifiers } of entries) {
		if (modifiers.length === 0) continue;
		carrying += 1;
		if (modifiers.some(({ applies }) => applies === 'while on')) switched += 1;
	}
	return { carrying, switched };
}

/**
 * What a list's entries hold between them, for the one that checks how the list is
 * set up. Every entry is read and none is converted, so it costs one pass
 * however many different values there are.
 */
export function countEntries(
	entries: readonly CompendiumEntry[],
	/** The fields to count the values of, by id. */
	fields: readonly string[],
	/** The layout's own names for the compendium's. */
	names: ReadonlyMap<string, string>,
): EntryTally {
	const values = new Map<string, readonly ValueTally[]>();
	for (const id of fields) {
		const found = new Map<ReturnType<typeof entryValueKey>, { value: EntryValue; entries: number }>();
		for (const entry of entries) {
			const value = entry.values.get(id);
			if (value === undefined) continue;
			const key = entryValueKey(value);
			const held = found.get(key);
			if (held === undefined) found.set(key, { value, entries: 1 });
			else held.entries += 1;
		}
		values.set(id, [...found.values()]);
	}
	const here = new Map<string, string>();
	const changed = new Map<string, { entries: number; always: number }>();
	for (const { modifiers } of entries) {
		/** What this entry changes, and whether it always does. */
		const each = new Map<string, boolean>();
		for (const { effect, applies } of modifiers) {
			let name = here.get(effect.target);
			if (name === undefined) here.set(effect.target, (name = translateChange({ ...effect, amount: '', when: undefined }, names).target));
			each.set(name, each.get(name) === true || applies === 'always');
		}
		for (const [name, always] of each) {
			const held = changed.get(name) ?? { entries: 0, always: 0 };
			changed.set(name, { entries: held.entries + 1, always: held.always + (always ? 1 : 0) });
		}
	}
	return { entries: entries.length, values, ...carriersOf(entries), changed };
}
