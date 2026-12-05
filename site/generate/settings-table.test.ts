import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import type { ConfigFieldSpec } from '../../src/types';
import { PAGES } from '../samples';
import { walkLayout } from '../../src/view/grid-cells';
import { EXTRA_ROW_PROPERTIES, KIND_NAMES, SETTINGS_HEADINGS, rowProperties, settingsTable, specCarriesDefault } from './settings-table';

/*
 * The settings tables a component page ends with, generated from the field list
 * the layout editor draws (`docs/features/user-docs-site.md`, generation).
 */

function fieldsOf(type: string): readonly ConfigFieldSpec[] {
	const component = getComponent(type);
	if (component === undefined) throw new Error(`No component "${type}".`);
	return component.configFields;
}

function tableOf(slug: string): string {
	const page = PAGES[slug];
	if (page === undefined) throw new Error(`No page "${slug}".`);
	return settingsTable(fieldsOf(page.type), page.defaults);
}

/** The table row whose Setting cell names this key. */
function rowFor(table: string, key: string): string {
	const row = table.split('\n').find((line) => line.includes(`<br>\`${key}\` |`));
	if (row === undefined) throw new Error(`No row for "${key}".`);
	return row;
}

describe('a page settings table', () => {
	it.each(Object.keys(PAGES))('lists every field of %s by label and by key', (slug) => {
		const fields = fieldsOf(PAGES[slug]?.type ?? '');
		// Rich text has one setting, so the guard is only that there is one.
		expect(fields.length).toBeGreaterThan(0);
		const table = tableOf(slug);
		for (const field of fields) {
			expect(table).toContain(`**${field.label}**<br>\`${field.key}\``);
		}
	});

	it('names every kind of field', () => {
		// The type check is the real guard: `KIND_NAMES` is a Record over the
		// whole union. This holds the names to being words.
		for (const name of Object.values(KIND_NAMES)) expect(name.trim()).not.toBe('');
	});

	it("says when a Pool's Max formula is shown, and Max's default", () => {
		const table = tableOf('pool');
		expect(rowFor(table, 'max')).toContain('Shown when **Max** is `calculated`.');
		expect(rowFor(table, 'maxSource')).toContain('| `calculated` |');
		expect(rowFor(table, 'max')).toContain('| None |');
	});

	it('reads a boolean controller as on or off', () => {
		const fields: ConfigFieldSpec[] = [
			{ key: 'flag', kind: 'boolean', label: 'Flag', description: 'A flag.' },
			{
				key: 'other',
				kind: 'text',
				label: 'Other',
				description: 'Another.',
				visibleWhen: { key: 'flag', equals: true },
			},
			{
				key: 'third',
				kind: 'text',
				label: 'Third',
				description: 'A third.',
				visibleWhen: { key: 'flag', equals: false },
			},
		];
		const table = settingsTable(fields, {});
		expect(rowFor(table, 'other')).toContain('Shown when **Flag** is on.');
		expect(rowFor(table, 'third')).toContain('Shown when **Flag** is off.');
	});

	it('puts a grouped field under its group heading, after the ungrouped ones', () => {
		const table = tableOf('pool');
		const heading = table.indexOf('### Appearance');
		expect(heading).toBeGreaterThan(table.indexOf('`hasTemp`'));
		expect(table.indexOf('`hideFill`')).toBeGreaterThan(heading);
	});

	it("lists a Track row's properties: Key, Name, Length, Segments and Sense", () => {
		expect(rowFor(tableOf('track'), 'rows')).toContain(
			'Each row: **Key** (`key`), **Name** (`name`), **Length** (`maxSource`), **Segments** (`count`), **Sense** (`sense`).',
		);
	});

	it("heads a Track row's extra properties in the editor's own words and order", () => {
		/*
		 * The editor writes these three headings as literals at `createSpan`, so
		 * the page restates them and this holds the two equal. Exporting one list for both would move
		 * `main.js` for a documentation page.
		 */
		const source = readFileSync(new URL('../../src/editor/list-fields.ts', import.meta.url), 'utf8');
		// The block the editor draws only for a row with a count, Track's.
		const from = source.indexOf('if (withCount) {');
		expect(from).toBeGreaterThan(-1);
		const block = source.slice(from, source.indexOf('\n\t\t}', from));
		const drawn = [...block.matchAll(/columns\.createSpan\(\{ text: '([^']+)' \}\)/g)].map((m) => m[1]);
		const headings = (EXTRA_ROW_PROPERTIES['track-rows'] ?? []).map((column) => column.heading);
		expect(headings).toEqual(['Length', 'Segments', 'Sense']);
		expect(drawn).toEqual(headings);
	});

	it("lists a Table column's properties, Key to Publish per row", () => {
		expect(rowFor(tableOf('table'), 'columns')).toContain(
			'Each column: **Key** (`key`), **Heading** (`name`), **Holds** (`type`), **Formula** (`formula`), **Show a total** (`total`), **Publish per row** (`publish`), **Hide heading** (`hideHeading`).',
		);
		expect(rowFor(tableOf('table'), 'rows')).toContain('Each row: **Row name** (`label`), **Publishes as** (`key`).');
		expect(rowFor(tableOf('table'), 'columns')).not.toContain('Maximum from');
	});

	it("lists a Roster's rows with their stat and divider, and its columns with no total", () => {
		const table = tableOf('roster');
		expect(rowFor(table, 'rows')).toContain(
			'Each row: **Row name** (`label`), **Stat** (`stat`), **Publishes as** (`key`), **Divider after** (`dividerAfter`).',
		);
		expect(rowFor(table, 'columns')).toContain('Each column:');
		expect(rowFor(table, 'columns')).not.toContain('Show a total');
		expect(rowFor(table, 'columns')).toContain(
			'Each column: **Key** (`key`), **Heading** (`name`), **Holds** (`type`), **Formula** (`formula`), **Publish per row** (`publish`), **Hide heading** (`hideHeading`).',
		);
	});

	it("ends a Passport field's properties with its several-values flag", () => {
		expect(rowFor(tableOf('passport'), 'fields')).toMatch(/\*\*Several values\*\* \(`list`\)\.( |\|)/);
	});

	it("lists a Record set's fields as fields, with a record's own maximum, placement and condition", () => {
		expect(rowFor(tableOf('record-set'), 'fields')).toContain(
			'Each field: **Key** (`key`), **Name** (`name`), **Holds** (`type`), **Formula** (`formula`), **Maximum from** (`maxSource`), **Inside the opened record** (`placement`), **Shown when** (`visibleWhen`).',
		);
	});

	it("names a columns list's type by what the editor calls its entries", () => {
		for (const slug of ['record-set', 'stat-block']) expect(rowFor(tableOf(slug), 'fields'), slug).toContain('| List of fields |');
		expect(rowFor(tableOf('table'), 'columns')).toContain('| List of columns |');
		expect(rowFor(tableOf('roster'), 'columns')).toContain('| List of columns |');
	});

	it("lists a Stat block's fields with a record's own maximum and no formula", () => {
		const row = rowFor(tableOf('stat-block'), 'fields');
		expect(row).toContain('Each field: **Key** (`key`), **Name** (`name`), **Holds** (`type`), **Maximum from** (`maxSource`).');
		expect(row).not.toContain('**Formula**');
	});

	it('heads the record properties the editor hard-codes in its own words and order', () => {
		/*
		 * **Maximum from** and **Shown when** are literals at a `labelled` call.
		 * **Inside the opened record** is composed there from the field's own
		 * `holder`, so it is the spec's word, exempt as `columnOptions.heading` is,
		 * and held here only to sit between the flags and the condition.
		 */
		const source = readFileSync(new URL('../../src/editor/list-fields.ts', import.meta.url), 'utf8');
		const calls = [
			"labelled(detail, 'Formula')",
			"labelled(detail, 'Maximum from')",
			"checkField(detail, 'Show a total'",
			"checkField(detail, 'Hide heading'",
			'`Inside the opened ${holder}`',
			"labelled(detail, 'Shown when')",
		];
		const at = calls.map((call) => source.indexOf(call));
		for (const [i, call] of calls.entries()) expect(at[i], call).toBeGreaterThan(-1);
		expect(at, calls.join(' < ')).toEqual([...at].sort((a, b) => a - b));
		const all = rowProperties({
			key: 'fields',
			kind: 'columns',
			label: 'Fields',
			description: '',
			columnOptions: { types: ['number', 'computed'], holderMax: true, placement: true, visibleWhen: true, holder: 'record' },
		}).map((column) => column.heading);
		expect(all).toEqual([
			'Key',
			'Heading',
			'Holds',
			'Formula',
			'Maximum from',
			'Show a total',
			'Publish per row',
			'Hide heading',
			'Inside the opened record',
			'Shown when',
		]);
	});

	it("falls back to the editor's own holder word where a list names none", () => {
		/*
		 * The word in **Inside the opened …** is the field's `holder`, and where a
		 * field names none the editor falls back to a literal of its own. The page
		 * restates that fallback, since sharing it would move `main.js`, so this
		 * holds the two equal. No shipped list reaches it today: Record set names
		 * its holder.
		 */
		const source = readFileSync(new URL('../../src/editor/list-fields.ts', import.meta.url), 'utf8');
		const fallback = /const holder = offers\?\.holder \?\? '([^']+)';/.exec(source)?.[1];
		expect(fallback).toBeDefined();
		const headings = rowProperties({
			key: 'fields',
			kind: 'columns',
			label: 'Fields',
			description: '',
			columnOptions: { types: ['number'], placement: true },
		}).map((column) => column.heading);
		expect(headings).toContain(`Inside the opened ${fallback ?? ''}`);
	});

	it('heads every row and column property the editor hard-codes in its own words', () => {
		/*
		 * The headings the generator writes itself rather than reading off a field
		 * spec. Each has to be a literal in the editor, at a `createSpan`, a
		 * `labelled`, a `checkField` or a `listField`, or as the `?? 'Heading'`
		 * fallback. A flag's label and a `columnOptions.heading` are the spec's,
		 * read by both sides, so they cannot drift and are not listed.
		 */
		const source = readFileSync(new URL('../../src/editor/list-fields.ts', import.meta.url), 'utf8');
		const literal = (heading: string) =>
			new RegExp(
				`(createSpan\\(\\{ text: |labelled\\([^,]+, |checkField\\([^,]+, |listField\\([^,]+, |\\?\\? )'${heading}'`,
			).test(source);
		const spec = (key: string): ConfigFieldSpec => ({ key, kind: 'rows', label: key, description: '' });
		const hardCoded = [
			...rowProperties({ ...spec('rows'), statsField: 'stats' }),
			...rowProperties({ ...spec('columns'), kind: 'columns' }),
		].map((column) => column.heading);
		expect(hardCoded).toEqual([
			'Row name',
			'Stat',
			'Publishes as',
			'Key',
			'Heading',
			'Holds',
			'Formula',
			'Show a total',
			'Publish per row',
			'Hide heading',
		]);
		for (const heading of hardCoded) expect(literal(heading), heading).toBe(true);
	});

	it('orders those headings as the editor draws them', () => {
		/*
		 * Each heading's own call, in the order the generator lists them. A
		 * heading's first literal is not enough: **Stat** names a select earlier
		 * in the file and **Heading** is a fallback above the grid, so each is
		 * found at the call that draws it in its row, and those calls have to
		 * come in this order in the source, which is the order they are drawn.
		 */
		const source = readFileSync(new URL('../../src/editor/list-fields.ts', import.meta.url), 'utf8');
		const inOrder = (calls: readonly string[]) => {
			const at = calls.map((call) => source.indexOf(call));
			for (const [i, call] of calls.entries()) expect(at[i], call).toBeGreaterThan(-1);
			expect(at, calls.join(' < ')).toEqual([...at].sort((a, b) => a - b));
		};
		inOrder([
			"columns.createSpan({ text: 'Row name' })",
			"columns.createSpan({ text: 'Stat' })",
			"columns.createSpan({ text: 'Publishes as' })",
		]);
		inOrder([
			"headings.createSpan({ text: 'Key' })",
			'headings.createSpan({ text: heading })',
			"headings.createSpan({ text: 'Holds' })",
			"labelled(detail, 'Formula')",
			"checkField(detail, 'Show a total'",
			"checkField(detail, 'Publish per row'",
			"checkField(detail, 'Hide heading'",
		]);
		const generated = rowProperties({ key: 'columns', kind: 'columns', label: 'Columns', description: '' }).map(
			(column) => column.heading,
		);
		expect(generated).toEqual(['Key', 'Heading', 'Holds', 'Formula', 'Show a total', 'Publish per row', 'Hide heading']);
	});

	it("labels a stacked row's Type and Default cells with the table's own headings", () => {
		const css = readFileSync(new URL('../.vitepress/theme/page.css', import.meta.url), 'utf8');
		const label = (n: number) =>
			new RegExp(`td:nth-child\\(${n}\\)::before \\{\\s*content: '([^']+): '`).exec(css)?.[1];
		expect(label(2)).toBe(SETTINGS_HEADINGS[1]);
		expect(label(3)).toBe(SETTINGS_HEADINGS[2]);
		expect(settingsTable(getComponent('pool')?.configFields ?? [], {}).split('\n')[0]).toBe('| Setting | Type | Default | Description |');
	});

	/**
	 * Settings a column's type adds on its detail line, which the properties line
	 * leaves unlisted on purpose: the field's description says a type adds its
	 * own (`docs/features/user-docs-site.md`, both addenda). By the type that
	 * adds them, so a key is exempt only on an entry of that type and the same
	 * key on any other entry still has to be named. A level's are its names and
	 * its control, the two a Record set's Recharge field writes.
	 */
	const TYPE_SETTINGS: Readonly<Record<string, readonly string[]>> = { level: ['levels', 'input'] };
	const isTypeSetting = (row: Record<string, unknown>, key: string): boolean =>
		typeof row.type === 'string' && (TYPE_SETTINGS[row.type] ?? []).includes(key);

	it('names every property the samples write on a row', () => {
		let seen = 0;
		for (const page of Object.values(PAGES)) {
			const fields = fieldsOf(page.type);
			for (const example of Object.values(page.examples)) {
				for (const { config } of walkLayout(example.samples.map((sample) => sample.config))) {
					if (config.type !== page.type) continue;
					for (const field of fields.filter((one) => rowProperties(one).length > 0)) {
						const rows = (config as unknown as Record<string, unknown>)[field.key];
						if (!Array.isArray(rows)) continue;
						const named = new Set(rowProperties(field).map((column) => column.key));
						for (const row of rows as Record<string, unknown>[]) {
							for (const key of Object.keys(row)) {
								if (isTypeSetting(row, key)) continue;
								seen += 1;
								expect(named.has(key), `${page.type} ${field.key}: ${key}`).toBe(true);
							}
						}
					}
				}
			}
		}
		expect(seen).toBeGreaterThan(0);
	});

	it("writes a record's name as Record by default on a Record set and a Stat block", () => {
		for (const slug of ['record-set', 'stat-block']) expect(rowFor(tableOf(slug), 'recordName'), slug).toContain('| `Record` |');
	});

	it("writes Track's marks default as 1, from the page's own map", () => {
		expect(rowFor(tableOf('track'), 'marks')).toContain('| `1` |');
	});

	it.each(Object.keys(PAGES))(
		"holds %s's own defaults to keys the spec has none for, and to what absence means",
		(slug) => {
			const page = PAGES[slug];
			if (page === undefined) throw new Error(slug);
			// Nothing to hold where the page supplies no default; Image, which has
			// none, also declares no `sample` on purpose (`image.ts` header).
			if (Object.keys(page.defaults).length === 0) return;
			const component = getComponent(page.type);
			if (component?.sample === undefined) throw new Error(`${page.type} has no sample.`);
			for (const [key, value] of Object.entries(page.defaults)) {
				const field = fieldsOf(page.type).find((one) => one.key === key);
				expect(field, key).toBeDefined();
				expect(specCarriesDefault(field as ConfigFieldSpec), key).toBe(false);
				for (const example of Object.values(page.examples)) {
					for (const { config } of example.samples) {
						if (config.type !== page.type) continue;
						const absent = { ...config } as Record<string, unknown>;
						delete absent[key];
						const stated = { ...absent, [key]: Number.isNaN(Number(value)) ? value : Number(value) };
						expect(component.sample(stated as unknown as typeof config), `${example.layoutName}: ${key}`).toBe(
							component.sample(absent as unknown as typeof config),
						);
					}
				}
			}
		},
	);

	it('would refuse a default for a key whose spec carries one', () => {
		const pool = fieldsOf('pool');
		const maxSource = pool.find((field) => field.key === 'maxSource');
		const hasTemp = pool.find((field) => field.key === 'hasTemp');
		expect(specCarriesDefault(maxSource as ConfigFieldSpec)).toBe(true);
		expect(specCarriesDefault(hasTemp as ConfigFieldSpec)).toBe(true);
	});
});
