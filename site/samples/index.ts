/*
 * Every component page's samples, by the page's slug under `components/`.
 *
 * The generator writes one set of fragments per entry, the live example looks
 * an example up here by name, and the tests walk the same list, so a page added
 * here is generated, drawable and checked at once.
 */

import type { ComponentPage, Example } from './example';
import { POOL_PAGE } from './pool';
import { TRACK_PAGE } from './track';

export const PAGES: Readonly<Record<string, ComponentPage>> = {
	pool: POOL_PAGE,
	track: TRACK_PAGE,
};

/** An example by its name, which is unique across the site. */
export function exampleNamed(name: string): Example | undefined {
	for (const page of Object.values(PAGES)) {
		const found = page.examples[name];
		if (found !== undefined) return found;
	}
	return undefined;
}
