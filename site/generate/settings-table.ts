/*
 * A component's settings, as the tables its page ends with.
 *
 * Generated from `configFields`, the list the layout editor draws its form from,
 * so a field added, renamed or reworded appears on the page at the next build.
 * Four columns, **Setting · Type · Default · Description**, one table per
 * `group`: the fields with no group first, then one `h3` per group, in the order
 * the editor draws them (`docs/features/user-docs-site.md`).
 */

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

/** Every per-row property a list field's rows carry, as the table names them. */
export function rowProperties(field: ConfigFieldSpec): readonly EntryColumnSpec[] {
	return [...(field.entryColumns ?? []), ...(EXTRA_ROW_PROPERTIES[field.kind] ?? [])];
}

/** A cell's text, safe inside a markdown table row. */
function cell(text: string): string {
	return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function code(text: string): string {
	return `\`${text}\``;
}

function typeOf(field: ConfigFieldSpec): string {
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
			`Each row: ${rows.map((column) => `**${column.heading}** (${code(column.key)})`).join(', ')}.`,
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
