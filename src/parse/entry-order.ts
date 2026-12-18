/*
 * The order a reader's sort draws a list's entries in
 * (`docs/features/sorted-entries.md` D1 to D4).
 *
 * **A display order over the list's own order, never a reorder of it.** An
 * entry's identity is its position in the file, so what this returns is the
 * same entries in another order, each still carrying whatever position the
 * caller built it with: every write goes on addressing an entry by where it
 * sits in the note (D12).
 *
 * **It reads no value itself**, on `record-groups.ts`'s rule: what a cell or a
 * field is worth to a sort is the caller's reading, handed in, because it has to
 * be the reading the formulas already use (`components/sort-reading.ts`). This
 * module knows the collator, the tail rule, the directions and the tiebreak, and
 * nothing about what a level or a number is, which is also why it imports
 * nothing from a component or from `obsidian`.
 */

import type { SortKey } from '../types';

/**
 * What one entry is worth at one key: a number or a text to compare, or null
 * where it has no value there (D3), which sorts after every value whatever the
 * direction.
 */
export type EntryReading = { value: number | string } | null;

/** Which way one key orders its values: a stored key's own direction. */
export type SortDirection = SortKey['dir'];

/**
 * The collator every text comparison in a list goes through: numeric, so
 * `Tier 2` sorts before `Tier 10`, and in the reader's own locale where none is
 * given. Tests pin `en`.
 *
 * **One collator for a group key and a sort key**, which is the policy
 * `record-groups.ts` used to hold alone: two lists on one sheet ordering
 * `Level 2` and `Level 10` two ways would be the drift `docs/PATTERNS.md` §1's
 * one-step tier exists to prevent, so it lives here and that module imports it.
 */
export function entryCollator(locale?: string): Intl.Collator {
	return new Intl.Collator(locale, { numeric: true });
}

/**
 * Two values at one key, ascending: a number before a text where a key somehow
 * holds both, and otherwise by size or by the collator. Never decides a tie, so
 * collator-equal text (`05` and `5`) is equal here and goes on to the next key.
 */
function compareValues(
	left: number | string,
	right: number | string,
	collator: Intl.Collator,
): number {
	if (typeof left === 'number' && typeof right === 'number') {
		return left < right ? -1 : left > right ? 1 : 0;
	}
	if (typeof left === 'number') return -1;
	if (typeof right === 'number') return 1;
	return collator.compare(left, right);
}

/**
 * The entries in the order the keys put them in.
 *
 * - **Keys in precedence**: the first orders the list, the next orders what the
 *   first calls equal, and so on (D1).
 * - **No value goes last at its key, in both directions** (D3): the direction
 *   reverses values and never presence. Two entries with no value there are
 *   equal at that key, so the later keys order them.
 * - **A tie on every key keeps the list's own order** (D4), which makes this a
 *   total order: nothing can swap places between two renders, which
 *   `localeCompare` alone would not promise.
 *
 * An empty key list returns the entries as they came.
 */
export function orderEntries<T>(
	entries: readonly T[],
	directions: readonly SortDirection[],
	read: (entry: T, key: number) => EntryReading,
	locale?: string,
): T[] {
	if (directions.length === 0) return [...entries];
	const collator = entryCollator(locale);
	/** Every reading taken once, since a comparison sort asks for each many times. */
	const readings = entries.map((entry) =>
		directions.map((_, key) => read(entry, key)),
	);
	const order = entries.map((_, index) => index);
	order.sort((left, right) => {
		const a = readings[left] as EntryReading[];
		const b = readings[right] as EntryReading[];
		for (let key = 0; key < directions.length; key++) {
			const x = a[key] ?? null;
			const y = b[key] ?? null;
			if (x === null && y === null) continue;
			if (x === null) return 1;
			if (y === null) return -1;
			const by = compareValues(x.value, y.value, collator);
			if (by !== 0) return directions[key] === 'desc' ? -by : by;
		}
		return left - right;
	});
	return order.map((index) => entries[index] as T);
}

/**
 * `ordered` with the one entry `isHeld` names moved to the end, or as it was
 * where none is: a new entry the reader is still filling in is drawn last
 * whatever the sort (D11). Both lists draw it this way, so both take it here.
 */
export function withHeldLast<T>(ordered: readonly T[], isHeld: (entry: T) => boolean): T[] {
	const held = ordered.findIndex(isHeld);
	if (held < 0) return [...ordered];
	return [...ordered.slice(0, held), ...ordered.slice(held + 1), ordered[held] as T];
}
