/*
 * A frozen list of parts merged with the parts only today's layout has, for a
 * snapshot compare (`docs/features/snapshot-compare.md` § Parts added since).
 *
 * Its own file rather than beside the stamps in `compare-part.ts`: those are
 * attributes a render writes, this is a pure list rule a `compare` runs, and
 * the two are tested and changed apart. Shared by Card set, Record set and
 * Table, which is the reason it is in one place.
 */

/**
 * A frozen list of parts with each part only `today` has merged in, at today's
 * place among its siblings: straight after the nearest part before it in
 * today's list that the merged list already holds, or first where none is
 * (`docs/features/snapshot-compare.md` § Parts added since).
 *
 * **What a part is stays the caller's**: `keyOf` says which two entries are
 * the same part, and `empty` says what an added one draws as, which is where a
 * caller takes its formula fields off so it draws as an empty stored part
 * rather than evaluating today's formula over the frozen sheet. Three callers
 * (Card set's cards, Record set's fields, Table's columns and rows) and one
 * rule, so it is here once: a part landing in a different place on each would
 * be the drift §1's one-step tier exists for.
 *
 * Returns the merged list, and the keys of the parts that were added.
 */
export function mergeAddedParts<T>(
	frozen: readonly T[],
	today: readonly T[],
	keyOf: (part: T) => string,
	empty: (part: T) => T,
): { merged: T[]; added: string[] } {
	const merged = [...frozen];
	const added: string[] = [];
	const held = new Set(frozen.map(keyOf));
	today.forEach((part, index) => {
		const key = keyOf(part);
		if (held.has(key)) return;
		let at = 0;
		for (let before = index - 1; before >= 0; before--) {
			const neighbour = today[before];
			if (neighbour === undefined) continue;
			const found = merged.findIndex((one) => keyOf(one) === keyOf(neighbour));
			if (found !== -1) {
				at = found + 1;
				break;
			}
		}
		merged.splice(at, 0, empty(part));
		held.add(key);
		added.push(key);
	});
	return { merged, added };
}
