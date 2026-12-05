/*
 * Every component page's samples, by the page's slug under `components/`.
 *
 * The generator writes one set of fragments per entry, the live example looks
 * an example up here by name, and the tests walk the same list, so a page added
 * here is generated, drawable and checked at once.
 */

import type { ComponentPage, Example } from './example';
import { CARD_PAGE } from './card';
import { CARD_SET_PAGE } from './card-set';
import { POOL_PAGE } from './pool';
import { ROSTER_PAGE } from './roster';
import { TABLE_PAGE } from './table';
import { TRACK_PAGE } from './track';

export const PAGES: Readonly<Record<string, ComponentPage>> = {
	card: CARD_PAGE,
	'card-set': CARD_SET_PAGE,
	pool: POOL_PAGE,
	track: TRACK_PAGE,
	table: TABLE_PAGE,
	roster: ROSTER_PAGE,
};

/** An example by its name, which is unique across the site. */
export function exampleNamed(name: string): Example | undefined {
	for (const page of Object.values(PAGES)) {
		const found = page.examples[name];
		if (found !== undefined) return found;
	}
	return undefined;
}
