/*
 * A component's settings, as the tables its page ends with.
 *
 * Generated from `configFields`, the list the layout editor draws its form from,
 * so a field added, renamed or reworded appears on the page at the next build.
 * Four columns, **Setting · Type · Default · Description**, one table per
 * `group`: the fields with no group first, then one `h3` per group, in the order
 * the editor draws them (`docs/features/user-docs-site.md`).
 */

import { entryUnit } from '../../src/types';
import type { ConfigFieldSpec, EntryColumnSpec } from '../../src/types';

type Kind = ConfigFieldSpec['kind'];

/**
 * A reader's name for each kind of field. A `Record` over the whole union, so a
 * new kind fails the type check until it has a name here.
 */
export const KIND_NAMES: Record<Kind, string> = {
	text: 'Text',
	number: 'Number',
	boolean: 'On or off',
	formula: 'Number or formula',
	select: 'One of',
	'text-list': 'Comma-separated names',
	entries: 'List of entries',
	'track-rows': 'List of rows',
	rows: 'List of rows',
	columns: 'List of columns',
	zones: 'List of zones',
	groups: 'List of groups',
};

/**
 * What the editor draws on each row of a list field beyond the two columns the
 * field's own `entryColumns` names. No spec carries these: the editor adds them
 * for the kind, as literals in `src/editor/list-fields.ts`, which `main.ts`
 * reaches, so they are restated here. `settings-table.test.ts` reads that file to hold these
 * headings to the editor's, in its order, and holds every property a page's
 * samples write on a row to appearing in this list or in `entryColumns`.
 */
export const EXTRA_ROW_PROPERTIES: Partial<Record<Kind, readonly EntryColumnSpec[]>> = {
	'track-rows': [
		{ key: 'maxSource', heading: 'Length' },
		{ key: 'count', heading: 'Segments' },
		{ key: 'sense', heading: 'Sense' },
	],
};

/**
 * The settings table's four column headings. Below 640px the site stacks each
 * row and hides the heading row, so `page.css` labels the Type and Default
 * cells itself; `settings-table.test.ts` holds those two labels to these.
 */
export const SETTINGS_HEADINGS = ['Setting', 'Type', 'Default', 'Description'] as const;

/**
 * What the rows editor draws on each declared row, in its order: the name, the
 * stat it hangs off where the field offers one, and the name it publishes as.
 * Literals in `src/editor/list-fields.ts`, held equal by the test.
 */
function rowsProperties(field: ConfigFieldSpec): EntryColumnSpec[] {
	return [
		{ key: 'label', heading: 'Row name' },
		...(field.statsField === undefined ? [] : [{ key: 'stat', heading: 'Stat' }]),
		{ key: 'key', heading: 'Publishes as' },
	];
}

/**
 * What the columns editor draws on each column: its grid of key, heading and
 * type, then the detail line, in the editor's order: the formula, where the
 * list offers a computed type; a record's own maximum; the three flags; where
 * the record draws the field; and the condition it is shown on. A control the
 * field's `columnOptions` withholds is left out, as the editor leaves it out.
 * The heading's word and the holder's are the field's own where it names them.
 * Every other literal here is held to `list-fields.ts` by the test.
 */
function columnsProperties(field: ConfigFieldSpec): EntryColumnSpec[] {
	const offers = field.columnOptions;
	// No `columnOptions` is Table's default, which offers every type.
	const offersComputed = offers === undefined || offers.types.includes('computed');
	return [
		{ key: 'key', heading: 'Key' },
		{ key: 'name', heading: offers?.heading ?? 'Heading' },
		{ key: 'type', heading: 'Holds' },
		...(offersComputed ? [{ key: 'formula', heading: 'Formula' }] : []),
		...(offers?.holderMax === true ? [{ key: 'maxSource', heading: 'Maximum from' }] : []),
		...(offers?.total === false ? [] : [{ key: 'total', heading: 'Show a total' }]),
		...(offers?.publish === false ? [] : [{ key: 'publish', heading: 'Publish per row' }]),
		...(offers?.hideHeading === false ? [] : [{ key: 'hideHeading', heading: 'Hide heading' }]),
		...(offers?.placement === true
			? [{ key: 'placement', heading: `Inside the opened ${offers.holder ?? 'row'}` }]
			: []),
		...(offers?.visibleWhen === true ? [{ key: 'visibleWhen', heading: 'Shown when' }] : []),
	];
}

/**
 * What one entry of a list is called at the head of its properties line: a
 * columns list's own word, through the editor's one spelling of its default
 * (*Each field:* on a Record set), and a row for every other list.
 */
function entryWord(field: ConfigFieldSpec): string {
	return field.kind === 'columns' ? entryUnit(field.columnOptions) : 'row';
}

/** Every per-row property a list field's rows carry, as the table names them. */
export function rowProperties(field: ConfigFieldSpec): readonly EntryColumnSpec[] {
	// A per-row or per-entry checkbox, named by the field itself, so it cannot
	// drift from the editor, which reads the same spec.
	const flag = field.entryFlag ?? field.rowFlag;
	return [
		...(field.entryColumns ?? []),
		...(EXTRA_ROW_PROPERTIES[field.kind] ?? []),
		...(field.kind === 'rows' ? rowsProperties(field) : []),
		...(field.kind === 'columns' ? columnsProperties(field) : []),
		...(flag === undefined ? [] : [{ key: flag.key, heading: flag.label }]),
	];
}

/** A cell's text, safe inside a markdown table row. */
function cell(text: string): string {
	return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function code(text: string): string {
	return `\`${text}\``;
}

function typeOf(field: ConfigFieldSpec): string {
	// A columns list says what the editor calls its entries, so a Record set's
	// is a list of fields, as its properties line and its editor both say.
	if (field.kind === 'columns') return `List of ${entryUnit(field.columnOptions)}s`;
	const name = KIND_NAMES[field.kind];
	if (field.kind === 'select' && field.options !== undefined) {
		return `${name} ${field.options.map(code).join(', ')}`;
	}
	return name;
}

/**
 * The default, where the spec carries one: a boolean's, and a select's first
 * option, which the spec defines as its default. Elsewhere the page's own map,
 * and "None" where neither says anything.
 */
function defaultOf(field: ConfigFieldSpec, defaults: Readonly<Record<string, string>>): string {
	if (field.kind === 'boolean') return field.default === true ? 'On' : 'Off';
	const first = field.kind === 'select' ? field.options?.[0] : undefined;
	if (first !== undefined) return code(first);
	const supplied = defaults[field.key];
	return supplied === undefined ? 'None' : code(supplied);
}

/** Whether the spec itself carries a default for this field. */
export function specCarriesDefault(field: ConfigFieldSpec): boolean {
	return field.kind === 'boolean' || (field.kind === 'select' && (field.options?.length ?? 0) > 0);
}

function descriptionOf(field: ConfigFieldSpec, fields: readonly ConfigFieldSpec[]): string {
	const parts = [field.description];
	const rows = rowProperties(field);
	if (rows.length > 0) {
		parts.push(
			`Each ${entryWord(field)}: ${rows.map((column) => `**${column.heading}** (${code(column.key)})`).join(', ')}.`,
		);
	}
	const when = field.visibleWhen;
	if (when !== undefined) {
		const controller = fields.find((other) => other.key === when.key);
		const label = controller?.label ?? when.key;
		const state =
			controller?.kind === 'boolean'
				? when.equals === true
					? 'is on'
					: 'is off'
				: `is ${code(String(when.equals))}`;
		parts.push(`Shown when **${label}** ${state}.`);
	}
	return parts.join(' ');
}

function table(
	fields: readonly ConfigFieldSpec[],
	all: readonly ConfigFieldSpec[],
	defaults: Readonly<Record<string, string>>,
): string {
	const rows = fields.map((field) =>
		[
			`**${cell(field.label)}**<br>${code(field.key)}`,
			cell(typeOf(field)),
			cell(defaultOf(field, defaults)),
			cell(descriptionOf(field, all)),
		].join(' | '),
	);
	return [`| ${SETTINGS_HEADINGS.join(' | ')} |`, '| --- | --- | --- | --- |', ...rows.map((row) => `| ${row} |`)].join('\n');
}

/** The settings fragment: the ungrouped table, then one `h3` and table per group. */
export function settingsTable(
	fields: readonly ConfigFieldSpec[],
	defaults: Readonly<Record<string, string>>,
): string {
	const ungrouped = fields.filter((field) => field.group === undefined);
	const groups = [...new Set(fields.flatMap((field) => (field.group === undefined ? [] : [field.group])))];
	const parts: string[] = [];
	if (ungrouped.length > 0) parts.push(table(ungrouped, fields, defaults));
	for (const group of groups) {
		parts.push(`### ${group}`, table(fields.filter((field) => field.group === group), fields, defaults));
	}
	return `${parts.join('\n\n')}\n`;
}
