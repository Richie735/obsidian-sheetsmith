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
import { GROUP_PAGE } from './group';
import { IMAGE_PAGE } from './image';
import { PASSPORT_PAGE } from './passport';
import { POOL_PAGE } from './pool';
import { RECORD_SET_PAGE } from './record-set';
import { RICH_TEXT_PAGE } from './rich-text';
import { ROSTER_PAGE } from './roster';
import { STAT_BLOCK_PAGE } from './stat-block';
import { TAB_SET_PAGE } from './tab-set';
import { TABLE_PAGE } from './table';
import { TRACK_PAGE } from './track';

export const PAGES: Readonly<Record<string, ComponentPage>> = {
	card: CARD_PAGE,
	'card-set': CARD_SET_PAGE,
	pool: POOL_PAGE,
	track: TRACK_PAGE,
	table: TABLE_PAGE,
	roster: ROSTER_PAGE,
	'rich-text': RICH_TEXT_PAGE,
	image: IMAGE_PAGE,
	passport: PASSPORT_PAGE,
	'record-set': RECORD_SET_PAGE,
	'stat-block': STAT_BLOCK_PAGE,
	group: GROUP_PAGE,
	'tab-set': TAB_SET_PAGE,
};

/** An example by its name, which is unique across the site. */
export function exampleNamed(name: string): Example | undefined {
	for (const page of Object.values(PAGES)) {
		const found = page.examples[name];
		if (found !== undefined) return found;
	}
	return undefined;
}
