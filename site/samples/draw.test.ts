// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import { drawSheet, sheetEnv } from '../../src/standalone/draw';
import { applyEdit, readSections } from '../../src/standalone/sections';
import { createHeadlineFit } from '../../src/view/headline-fit';
import { boundTo, planTrigger } from '../../src/view/reset-plan';
import { exampleNamed, namedExamples, PAGES } from '.';
import type { ScopeEntry } from '../../src/types';
import type { Example } from './example';
import { bodiesOf, layoutOf, noteText } from './files';
import { primaryExample } from './example';
import { exampleSort } from '../.vitepress/theme/demo/mount';

/*
 * Every page sample drawn the way the live example draws it, through
 * `src/standalone/` (`docs/features/user-docs-site.md`): with no configuration
 * error, and with the names its page lists resolving to the values it states.
 */

/*
 * Every example on the site, the guide's included, but the formula ring: its two
 * cards show `?` by design, which is what the formula reference says of it.
 */
const examples = namedExamples().filter(([name]) => name !== 'formula-ring');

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
	return openedNamed(PAGES[slug]?.examples[name] === undefined ? `${slug}/${name}` : name);
}

/** An example's sheet, read and ready to edit, by the example's name alone. */
function openedNamed(name: string) {
	const example = exampleNamed(name);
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
	return { example, layout, live, bodies, read, entry };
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
	// The same reading as the bare name, which the page lists.
	'stat-block': ['wild_shape.active.value'],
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
		expect(bodies.get('level')).toBe('\n```sheet\nvalue: 5\n```');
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

	it('counts one feature ready to use, and two once Steady Breath has a use back', () => {
		const { bodies, read, entry } = opened('record-set', 'record-set');
		expect(read('ready')).toBe(1);
		applyEdit(entry('features'), { records: { 0: { fields: { Uses: '1 / 1' } } } }, bodies);
		expect(read('ready')).toBe(2);
	});

	it('publishes no name for the Record set or its fields', () => {
		const { read } = opened('record-set', 'record-set');
		expect(read('features')).toBeUndefined();
		expect(read('features.Uses')).toBeUndefined();
	});

	it.each([
		['Short rest', 1, { 0: { fields: { Uses: '1 / 1' } } }],
		['Long rest', 2, { 0: { fields: { Uses: '1 / 1' } }, 1: { fields: { Uses: '3 / prof' } } }],
	])('a %s reaches %i of 3 features and refills what it reaches', (trigger, reached, records) => {
		// The view's own plan, as the rest button would run it; the example draws no button.
		const { layout, live } = opened('record-set', 'record-set');
		const plan = planTrigger(trigger, boundTo(trigger, live), sheetEnv(layout, live).env);
		expect(plan.failed).toEqual([]);
		const results = plan.components.flatMap((component) => component.bindings.map((binding) => binding.result));
		expect(results).toHaveLength(1);
		const [result] = results;
		expect(result?.ok && result.reach).toEqual({ reached, of: 3 });
		expect(plan.edits.map((edit) => edit.data)).toEqual([{ records }]);
	});

	it('changes Armor class and Speed with the form in play, and spends a use on a switch', () => {
		const { bodies, read, entry } = opened('stat-block', 'stat-block');
		expect([read('armor_class'), read('speed'), read('wild_shape.active'), read('wild_shape.uses')]).toEqual([13, 40, true, 1]);
		// What choosing Hawk in the picker reports: the Wolf out, the Hawk in, a use spent.
		applyEdit(
			entry('wild_shape'),
			{ records: { 0: { fields: { Active: 'no' } }, 1: { fields: { Active: 'yes' } } }, uses: '0' },
			bodies,
		);
		expect([read('armor_class'), read('speed'), read('wild_shape.uses')]).toEqual([12, 10, 0]);
		// The note keeps the cards' own values: a form changes what is drawn, never what is stored.
		expect([bodies.get('armor_class'), bodies.get('speed')]).toEqual(['\n```sheet\nvalue: 11\n```', '\n```sheet\nvalue: 30\n```']);
		// And None: no form in play.
		applyEdit(entry('wild_shape'), { records: { 1: { fields: { Active: 'no' } } } }, bodies);
		expect([read('armor_class'), read('speed'), read('wild_shape.active')]).toEqual([11, 30, false]);
	});

	it('reads a card inside a group by its own id, never through the group', () => {
		const { read } = opened('group', 'group');
		expect(read('armor_class')).toBe(15);
		expect(read('touch')).toBe(11);
		expect(read('defenses')).toBeUndefined();
		expect(read('defenses.armor_class')).toBeUndefined();
	});

	it('resolves a card on a tab whichever tab is open', () => {
		const { read } = opened('tab-set', 'tab-set');
		expect(read('hit_points')).toBe(18);
		expect(read('armor_class')).toBe(15);
		expect(read('pages')).toBeUndefined();
	});

	/*
	 * The guide pages' results (`docs/features/user-docs-site.md`, the fourth
	 * addendum): each number a guide page states, held on its own example.
	 */

	it('moves the getting-started max from 22 to 34 when Level becomes 5', () => {
		const { bodies, read, entry } = openedNamed('getting-started');
		expect(read('hit_points.max')).toBe(22);
		applyEdit(entry('level'), { value: '5' }, bodies);
		expect(read('hit_points.max')).toBe(34);
	});

	it('reads the death saves by row', () => {
		const { read } = openedNamed('death-saves');
		expect(read('death_saves.successes')).toBe(1);
		expect(read('death_saves.failures.left')).toBe(1);
	});

	it.each([
		['at rest', {}, 15],
		['with Mage Armor on', { 0: { cells: { Active: 'yes' } } }, 18],
		['with Barkskin on instead', { 1: { cells: { Active: 'yes' } } }, 16],
		['with both on', { 0: { cells: { Active: 'yes' } }, 1: { cells: { Active: 'yes' } } }, 18],
	])('gives Armor class its Mage Armor recipe reading %s', (_when, rows, armor) => {
		const { bodies, read, entry } = openedNamed('mage-armor');
		if (Object.keys(rows).length > 0) applyEdit(entry('effects'), { rows }, bodies);
		expect(read('armor_class')).toBe(armor);
	});

	it('moves Level from 3 to 4 and the max from 26 to 31 when a level row is added', () => {
		const { bodies, read, entry } = openedNamed('level-history');
		expect([read('level'), read('hit_points.max')]).toEqual([3, 26]);
		applyEdit(entry('level_history'), { rows: {}, added: [{ name: '4', cells: { Class: 'Wizard', HP: '3' } }] }, bodies);
		expect([read('level'), read('hit_points.max')]).toEqual([4, 31]);
	});
});

/*
 * Which examples a reader can sort (`docs/features/sorted-entries.md`
 * § Documentation site): the Table and Record set pages' and the PF2e Bulk
 * recipe's, through the live example's own in-memory pair. Every other example
 * draws no button. The recipe's order is held in `recipes.test.ts`.
 */
describe('a sortable example', () => {
	/** The example drawn with the live example's sort pair. */
	function drawSorted(example: Example): HTMLElement {
		const layout = layoutOf(example);
		const bodies = bodiesOf(example);
		const live = readSections(layout.components, bodies);
		const sorting = exampleSort(example);
		return drawSheet(document.body.createDiv(), {
			layout,
			live,
			bodies,
			headlineFit: createHeadlineFit(undefined),
			redraw: () => undefined,
			extras: ({ config }) => sorting(config.id),
		});
	}

	const pageExamples = ['table', 'record-set'].flatMap((slug) => Object.entries(PAGES[slug]?.examples ?? {}));

	it('is every example on the Table and Record set pages', () => {
		expect(pageExamples.length).toBeGreaterThanOrEqual(2);
	});

	it.each(pageExamples)('%s draws the button and opens in the note order', (_name, example) => {
		const root = drawSorted(example);
		const documented = root.querySelector(`[data-sheetsmith-component="${example.documented}"]`);
		expect(documented?.querySelectorAll('.sheetsmith-sort-button')).toHaveLength(1);
		expect(root.querySelectorAll('.sheetsmith-sort-on, [aria-sort], .sheetsmith-sort-mark, .sheetsmith-record-sort-line')).toHaveLength(0);
	});

	it.each(examples.filter(([, example]) => example.sort === undefined))(
		'%s offers no sort, so draws no button',
		(_name, example) => {
			expect(drawSorted(example).querySelectorAll('.sheetsmith-sort-button')).toHaveLength(0);
		},
	);

});
