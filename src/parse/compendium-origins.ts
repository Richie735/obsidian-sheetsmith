/*
 * Which modifier of a file each modifier of a save is
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * A modifier has no id, so what it says cannot tell: one retyped to say what one
 * taken out said looks like that one. What the form read it as can, since each
 * row holds that. **Where that leaves two whose numbers are spelled differently,
 * there is no answer**, and the save is refused.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { spelled } from './json-spelling';
import { sameJson } from './json-splice';

/** What the form changes of a modifier. Every other key is as it was read. */
const SHOWN: readonly string[] = ['change', 'applies'];

/** What of a modifier no field shows. One that is no object is all of it. */
function unshown(modifier: unknown): unknown {
	if (typeof modifier !== 'object' || modifier === null || Array.isArray(modifier)) return modifier;
	return Object.fromEntries(Object.entries(modifier).filter(([key]) => !SHOWN.includes(key)));
}

/** The first place in `held` for each of `read` that keeps their order, or null where one has none. */
function inOrder(held: readonly unknown[], read: readonly unknown[]): number[] | null {
	let next = 0;
	const places = read.map((was) => {
		while (next < held.length && !sameJson(held[next], was)) next++;
		return next++;
	});
	return next > held.length ? null : places;
}

/**
 * For each modifier of a save, by what it was read as, the place of the file's one
 * it is, or -1 where it is new. Null where it could be either of two. `held` is
 * the text of each of the file's.
 *
 * **A form takes rows out and adds them last, and moves none**, so the rest are
 * the file's in its order. Where they are not, since the file or the whole list
 * was changed meanwhile, each is looked for by all of what it was read as, and
 * then by what no field shows.
 */
export function originsOf(held: readonly string[], readAs: readonly unknown[]): readonly number[] | null {
	const values = held.map((text) => JSON.parse(text) as unknown);
	const texts = held.map(spelled);
	const from = readAs.map(() => -1);
	const rows = readAs.flatMap((was, row) => (was === undefined ? [] : [row]));

	const read = rows.map((row) => readAs[row]);
	const first = inOrder(values, read);
	if (first !== null) {
		// The same from the end: whatever reads the same between the two could be it.
		const last = (inOrder([...values].reverse(), [...read].reverse()) as number[]).map((place) => held.length - 1 - place).reverse();
		for (const [nth, row] of rows.entries()) {
			const [low, high] = [first[nth] as number, last[nth] as number];
			for (let at = low; at <= high; at++) if (sameJson(values[at], read[nth]) && !sameJson(texts[at], texts[low])) return null;
			from[row] = low;
		}
		return from;
	}

	for (const part of [(modifier: unknown) => modifier, unshown]) {
		for (const row of rows) {
			if (from[row] !== -1) continue;
			const was = part(readAs[row]);
			const alike = rows.filter((one) => from[one] === -1 && sameJson(part(readAs[one]), was));
			const free = values.flatMap((one, at) => (!from.includes(at) && sameJson(part(one), was) ? [at] : []));
			if (free.some((at) => !sameJson(part(texts[at]), part(texts[free[0] as number])))) return null;
			for (const [nth, one] of alike.entries()) from[one] = free[nth] ?? -1;
		}
	}
	return from;
}
