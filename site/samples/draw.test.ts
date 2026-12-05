// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import { drawSheet, sheetEnv } from '../../src/standalone/draw';
import { applyEdit, readSections } from '../../src/standalone/sections';
import { createHeadlineFit } from '../../src/view/headline-fit';
import { PAGES } from '.';
import type { ScopeEntry } from '../../src/types';
import type { Example } from './example';
import { bodiesOf, layoutOf, noteText } from './files';
import { primaryExample } from './example';

/*
 * Every page sample drawn the way the live example draws it, through
 * `src/standalone/` (`docs/features/user-docs-site.md`): with no configuration
 * error, and with the names its page lists resolving to the values it states.
 */

const examples = Object.values(PAGES).flatMap((page) => Object.entries(page.examples));

function draw(
	example: Example,
	resource?: (target: string) => string | null,
): { root: HTMLElement; redraws: () => number } {
	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	const live = readSections(layout.components, bodies);
	const host = document.body.createDiv();
	let count = 0;
	const root = drawSheet(host, {
		layout,
		live,
		bodies,
		headlineFit: createHeadlineFit(undefined),
		redraw: () => {
			count += 1;
		},
		...(resource === undefined ? {} : { extras: () => ({ resource }) }),
	});
	return { root, redraws: () => count };
}

/** An example's sheet, read and ready to edit, by page and example name. */
function opened(slug: string, name: string) {
	const example = PAGES[slug]?.examples[name];
	if (example === undefined) throw new Error(`No ${name} example.`);
	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	const live = readSections(layout.components, bodies);
	const read = (path: string): unknown => sheetEnv(layout, live).env.sheet(path);
	const entry = (id: string) => {
		const found = live.find((one) => one.config.id === id);
		if (found === undefined) throw new Error(`No ${id}.`);
		return found;
	};
	return { example, bodies, read, entry };
}

/**
 * Every name the documented component publishes on its page's primary example,
 * read off the component's own `scopeValues` the way the sheet builds its scope:
 * the bare name for `self` and for each named entry, and its `.value` and
 * `.left` where the entry carries them.
 */
function publishedNames(example: Example): string[] {
	const layout = layoutOf(example);
	const live = readSections(layout.components, bodiesOf(example));
	const entry = live.find((one) => one.config.id === example.documented);
	if (entry?.component === undefined) throw new Error(`No ${example.documented}.`);
	const values = entry.component.scopeValues?.(entry.data, entry.config);
	const names: string[] = [];
	const add = (name: string, published: ScopeEntry) => {
		names.push(name);
		if (published.value !== undefined) names.push(`${name}.value`);
		if (published.left !== undefined) names.push(`${name}.left`);
	};
	if (values?.self !== undefined) add(entry.config.id, values.self);
	for (const [key, published] of Object.entries(values?.named ?? {})) add(`${entry.config.id}.${key}`, published);
	return names;
}

/**
 * Names a page's table leaves out on purpose, by page. Anything the component
 * publishes that is neither listed on its page nor here fails the coverage test,
 * so a name is left out by a decision written down, never by forgetting it.
 */
const UNLISTED: Readonly<Record<string, readonly string[]>> = {
	// One entry's pair stands for six: DEX and its `.value` are listed, STR's
	// bare name shows a second reading, and the page's prose says every entry
	// is read by its key.
	'card-set': [
		'abilities.STR.value',
		'abilities.CON',
		'abilities.CON.value',
		'abilities.INT',
		'abilities.INT.value',
		'abilities.WIS',
		'abilities.WIS.value',
		'abilities.CHA',
		'abilities.CHA.value',
	],
	// `.value` is the same number as the bare name here, so it would be a row
	// telling the reader nothing.
	pool: ['hit_points.value', 'hit_points.temp.value'],
	track: ['stress.value'],
	table: ['inventory.Qty.value'],
	passport: ['character.name.value', 'character.class.value', 'character.species.value', 'character.level.value'],
	// One stat and one row stand for the rest: STR and Athletics are listed,
	// and the page's prose says how a stat and a keyed row are read.
	roster: [
		'abilities.DEX',
		'abilities.DEX.value',
		'abilities.WIS',
		'abilities.WIS.value',
		'abilities.acrobatics',
		'abilities.stealth',
		'abilities.insight',
		'abilities.perception',
	],
};

describe('a page sample drawn standalone', () => {
	it.each(examples)('%s draws every component with no error mark', (_name, example) => {
		const { root } = draw(example);
		expect(root.classList.contains('sheetsmith-view')).toBe(true);
		expect(root.querySelectorAll('.sheetsmith-error')).toHaveLength(0);
		for (const sample of example.samples) {
			// A hidden label draws no text. Whether it still names the component to
			// assistive tech is each component's own rule, and its own test's.
			if ((sample.config as { hideLabel?: boolean }).hideLabel === true) continue;
			expect(root.textContent, sample.config.label).toContain(sample.config.label);
		}
	});

	it.each(examples)('%s asks for exactly the pictures it maps', (_name, example) => {
		/*
		 * The targets the drawn components hand `resource`, read by the plugin's
		 * own embed parsing rather than a second copy of it here, so the map and
		 * what the live example asks of it cannot disagree.
		 */
		const asked = new Set<string>();
		draw(example, (target) => {
			asked.add(target);
			return null;
		});
		expect([...asked].sort()).toEqual(Object.keys(example.pictures ?? {}).sort());
	});

	it("draws the Passport's own name where its label is hidden", () => {
		const example = PAGES.passport?.examples.passport;
		if (example === undefined) throw new Error('No Passport example.');
		// Every value on a Passport's face is a field, so the name is a value, not text.
		const fields = Array.from(draw(example).root.querySelectorAll<HTMLInputElement>('input'), (input) => input.value);
		expect(fields).toContain('Mira Thornwood');
	});

	it.each(Object.entries(PAGES))('%s lists names exactly when its component publishes any', (_slug, page) => {
		const component = getComponent(page.type);
		expect(component, page.type).toBeDefined();
		expect(page.published.length === 0).toBe(component?.scopeValues === undefined);
	});

	it.each(Object.entries(PAGES).filter(([, page]) => page.published.length > 0))('%s lists names that resolve to what it states', (_slug, page) => {
		const example = primaryExample(page);
		const layout = layoutOf(example);
		const { env } = sheetEnv(layout, readSections(layout.components, bodiesOf(example)));
		for (const entry of page.published) expect(env.sheet(entry.name), entry.name).toBe(entry.value);
	});

	it("moves the Pool's max from 22 to 34 when Level becomes 5, and writes only the copy in memory", () => {
		const { example, bodies, read, entry } = opened('pool', 'pool');
		const before = noteText(example, bodies);
		expect(read('hit_points.max')).toBe(22);
		applyEdit(entry('level'), { value: '5' }, bodies);
		expect(read('hit_points.max')).toBe(34);
		expect(bodies.get('level')).toBe('```sheet\nvalue: 5\n```');
		expect(noteText(example, bodies)).not.toBe(before);
		expect(noteText(example, bodiesOf(example))).toBe(before);
	});

	it("moves the Computed card's reading when a first-level slot is filled", () => {
		const { bodies, read, entry } = opened('track', 'track-rows');
		expect(read('spell_slots.L1.left')).toBe(3);
		applyEdit(entry('spell_slots'), { values: { L1: '2' } }, bodies);
		expect(read('spell_slots.L1.left')).toBe(2);
	});

	it.each(Object.entries(PAGES))('%s lists every name its component publishes, or says why not', (slug, page) => {
		const published = publishedNames(primaryExample(page));
		const listed = new Set(page.published.map((entry) => entry.name));
		const unlisted = new Set(UNLISTED[slug] ?? []);
		// Neither list names something the component does not publish.
		for (const name of [...listed, ...unlisted]) expect(published, name).toContain(name);
		expect(published.filter((name) => !listed.has(name) && !unlisted.has(name))).toEqual([]);
	});

	it('moves Stealth from 5 to 7 when Training is set to Expertise', () => {
		const { bodies, read, entry } = opened('card', 'card-dropdown');
		expect(read('stealth')).toBe(5);
		applyEdit(entry('training'), { value: '2' }, bodies);
		expect(read('stealth')).toBe(7);
	});

	it('moves Armor class from 12 to 14 when DEX becomes 18', () => {
		const { bodies, read, entry } = opened('card-set', 'card-set');
		expect(read('armor_class')).toBe(12);
		applyEdit(entry('abilities'), { values: { DEX: '18' } }, bodies);
		expect(read('armor_class')).toBe(14);
	});

	it('moves all three when a carried row is added with a Qty of 2 and a Weight of 3', () => {
		const { bodies, read, entry } = opened('table', 'table');
		expect([read('inventory.Qty'), read('carried_load'), read('things_carried')]).toEqual([7, 15, 2]);
		applyEdit(
			entry('inventory'),
			{ rows: {}, added: [{ name: 'Rations', cells: { Qty: '2', Weight: '3', Carried: 'yes' } }] },
			bodies,
		);
		expect([read('inventory.Qty'), read('carried_load'), read('things_carried')]).toEqual([9, 21, 3]);
	});

	it('leaves Carried load alone for a carried row with a Qty and no Weight', () => {
		const { bodies, read, entry } = opened('table', 'table');
		applyEdit(entry('inventory'), { rows: {}, added: [{ name: 'Rations', cells: { Qty: '2', Carried: 'yes' } }] }, bodies);
		expect([read('inventory.Qty'), read('carried_load'), read('things_carried')]).toEqual([9, 15, 3]);
	});

	it('moves Athletics from 5 to 6 when STR becomes 18', () => {
		const { bodies, read, entry } = opened('roster', 'roster');
		expect(read('abilities.athletics')).toBe(5);
		applyEdit(entry('abilities'), { stats: { STR: '18' } }, bodies);
		expect(read('abilities.STR')).toBe(4);
		expect(read('abilities.athletics')).toBe(6);
	});
});
