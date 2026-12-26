/*
 * Counting what making a compendium entry's text safe changes, for the preview's
 * notes (`docs/features/safe-entry-text.md`, **The notes**).
 */

import { TextChanges } from '../types';

export const NO_CHANGES: TextChanges = { blocks: 0, scripts: 0, queries: 0, web: 0, pictures: 0, tags: 0, math: 0, commands: 0 };

/** Told of each change as it is made. */
export type Count = (what: keyof TextChanges, many?: number) => void;

/** Two texts' changes as one, where a reader is shown both together. */
export function changesTogether(one: TextChanges, other: TextChanges): TextChanges {
	const both = { ...one };
	for (const key of Object.keys(one) as (keyof TextChanges)[]) both[key] += other[key];
	return both;
}
