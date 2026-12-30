/*
 * The order the compendium picker lists entries in, and the group each is under
 * (`docs/features/compendium.md`, **The groups**).
 *
 * **Which group is the list's to say, and it is asked once for each different
 * value**, so a compendium of thousands costs a dozen questions. What an entry's
 * value lands in here is where its record lands on the sheet.
 */

import type { CompendiumEntry } from './parse/compendium';
import { entryCollator } from './parse/entry-order';
import { entryValueKey } from './parse/entry-template';
import type { PickGroup, PickGrouping, PickSource } from './types';

/** An entry and the group it is listed under. */
export interface Placed {
	entry: CompendiumEntry;
	group: PickGroup;
}

/**
 * Entries under their groups, in the groups' order. Within one they keep the order
 * given, and the first to land in a group is the one whose spelling heads it.
 */
export function inGroups(entries: readonly CompendiumEntry[], grouping: PickGrouping, source: PickSource): readonly Placed[] {
	const known = new Map<ReturnType<typeof entryValueKey> | undefined, PickGroup>();
	const groups = new Map<string, { group: PickGroup; placed: Placed[] }>();
	for (const entry of entries) {
		const value = entry.values.get(grouping.field);
		const key = value === undefined ? undefined : entryValueKey(value);
		let group = known.get(key);
		if (group === undefined) known.set(key, (group = grouping.of(value, source)));
		let held = groups.get(group.key);
		if (held === undefined) groups.set(group.key, (held = { group, placed: [] }));
		held.placed.push({ entry, group: held.group });
	}
	const collator = entryCollator();
	return [...groups.values()]
		.sort(({ group: a }, { group: b }) => {
			if (a.order !== b.order) return a.order < b.order ? -1 : 1;
			// Two keys a collator calls equal must not swap places between two openings.
			return collator.compare(a.key, b.key) || (a.key < b.key ? -1 : 1);
		})
		.flatMap(({ placed }) => placed);
}
