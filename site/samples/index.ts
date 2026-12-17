/*
 * Every component page's samples, by the page's slug under `components/`, and
 * every example on the site by its name.
 *
 * The generator writes one set of fragments per entry, the live example looks
 * an example up here by name, and the tests walk the same list, so a page added
 * here is generated, drawable and checked at once. The guide pages' examples
 * live beside the component pages' (`getting-started.ts`, `formulas.ts`,
 * `recipes.ts`) and are found by
 * the same name lookup.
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
import { FORMULA_SHEET, RING } from './formulas';
import { GETTING_STARTED_EXAMPLES } from './getting-started';
import { RECIPE_EXAMPLES } from './recipes';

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

/** The formula reference's two examples, by name: the sheet it draws, and the ring it does not. */
export const FORMULA_EXAMPLES: Readonly<Record<string, Example>> = {
	formulas: FORMULA_SHEET,
	'formula-ring': RING,
};

/**
 * Every example on the site with its name: the component pages', then the
 * guide's, then the formula reference's, the order `exampleNamed` searches in.
 * A name appearing twice is a test failure, so the search order never decides
 * which example a page draws.
 */
export function namedExamples(): [string, Example][] {
	return [
		...Object.values(PAGES).flatMap((page) => Object.entries(page.examples)),
		...Object.entries(GETTING_STARTED_EXAMPLES),
		...Object.entries(RECIPE_EXAMPLES),
		...Object.entries(FORMULA_EXAMPLES),
	];
}

/** An example by its name, which is unique across the site. */
export function exampleNamed(name: string): Example | undefined {
	return namedExamples().find(([named]) => named === name)?.[1];
}
