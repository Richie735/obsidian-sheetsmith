/*
 * A component's settings, as the tables its page ends with.
 *
 * Generated from `configFields`, the list the layout editor draws its form from,
 * so a field added, renamed or reworded appears on the page at the next build.
 * Four columns, **Setting · Type · Default · Description**, one table per
 * `group`: the fields with no group first, then one `h3` per group, in the order
 * the editor draws them (`docs/features/user-docs-site.md`).
 */

import { COLUMN_TYPES, type ColumnType } from '../../src/components/column-types';
import { TEXT } from '../../src/en';
import { BUILT_IN_ZONES, ZONE_TYPES, type ZoneType } from '../../src/parse/zones';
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
	'compendium-kind': 'Kind of entry',
	template: 'Markdown with values',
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
 * What the columns editor draws on every column, whatever it holds: its grid of
 * key, heading and type, then the detail line's controls every type shares, in
 * the editor's order: the two flags a value can carry, the heading's, where the
 * record draws the field, and the condition it is shown on. A control the
 * field's `columnOptions` withholds is left out, as the editor leaves it out.
 * What one type adds is `typeProperties`. The heading's word and the holder's
 * are the field's own where it names them. Every other literal here is held to
 * `list-fields.ts` by the test.
 */
function columnsProperties(field: ConfigFieldSpec): EntryColumnSpec[] {
	const offers = field.columnOptions;
	return [
		{ key: 'key', heading: 'Key' },
		{ key: 'name', heading: offers?.heading ?? 'Heading' },
		{ key: 'type', heading: 'Holds' },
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
 * The words the columns editor's **Holds** menu shows for each type, restated
 * from the literal `COLUMN_TYPE_LABELS` in `src/editor/list-fields.ts`, which
 * `main.ts` reaches, and held equal to it by the test. A `Record` over the
 * shared union, so a new type fails the type check until it has a word here.
 */
export const COLUMN_TYPE_WORDS: Record<ColumnType, string> = {
	text: 'Text',
	number: 'Number',
	level: 'Level',
	toggle: 'Yes or no',
	computed: 'Computed',
	modifier: 'Modifier',
};

/**
 * What the columns editor adds to a column's detail line for what it holds, in
 * its order, by type: a number's bounds and, where the list offers it, whose
 * maximum it is; a level's names, its count while it has none, and its
 * control; a computed column's formula and sign; a text column's secondary
 * flag. Only the types the field offers, in the order the menu offers them. A
 * level's **Levels** is drawn only while it has no names, which the line says.
 */
export function typeProperties(field: ConfigFieldSpec): ReadonlyMap<ColumnType, readonly EntryColumnSpec[]> {
	const offers = field.columnOptions;
	const offered = COLUMN_TYPES.filter((type) => offers === undefined || offers.types.includes(type));
	const added: Partial<Record<ColumnType, readonly EntryColumnSpec[]>> = {
		number: [
			{ key: 'min', heading: 'Minimum' },
			{ key: 'max', heading: 'Maximum' },
			...(offers?.holderMax === true ? [{ key: 'maxSource', heading: 'Maximum from' }] : []),
		],
		level: [
			{ key: 'levels', heading: 'Level names' },
			{ key: 'max', heading: 'Levels' },
			{ key: 'input', heading: 'Control' },
		],
		computed: [
			{ key: 'formula', heading: 'Formula' },
			{ key: 'signed', heading: 'Signed' },
		],
		text: [{ key: 'secondary', heading: 'Secondary text' }],
	};
	const out = new Map<ColumnType, readonly EntryColumnSpec[]>();
	for (const type of offered) {
		const own = added[type];
		if (own !== undefined) out.set(type, own);
	}
	return out;
}

/**
 * What one entry of a list is called at the head of its properties line: a
 * columns list's own word, through the editor's one spelling of its default
 * (*Each field:* on a Record set); an entries list's own label, made singular
 * (*Each stat:* on a Roster's Stats, *Each option:* on a Card's Options); and a
 * row for the two lists of rows.
 */
function entryWord(field: ConfigFieldSpec): string {
	if (field.kind === 'columns') return entryUnit(field.columnOptions);
	if (field.kind === 'entries' || field.kind === 'zones') return singular(field.label.toLowerCase());
	return 'row';
}

/** A list field's plural label as one of its entries: *entries* to *entry*, *stats* to *stat*. */
export function singular(plural: string): string {
	if (plural.endsWith('ies')) return `${plural.slice(0, -3)}y`;
	return plural.endsWith('s') ? plural.slice(0, -1) : plural;
}

/**
 * Every per-row property a list field's rows carry, whatever a column holds,
 * as the table names them: the field's own columns, what the editor adds for
 * the kind, the field's own checkbox, then the detail line's **Short** label and
 * modifier groups where the field declares them, in the editor's order.
 */
export function rowProperties(field: ConfigFieldSpec): readonly EntryColumnSpec[] {
	// A per-row or per-entry checkbox, named by the field itself, so it cannot
	// drift from the editor, which reads the same spec.
	const flag = field.entryFlag ?? field.rowFlag;
	const inherit = field.memberGroups?.inherit;
	return [
		...(field.entryColumns ?? []),
		...(EXTRA_ROW_PROPERTIES[field.kind] ?? []),
		...(field.kind === 'rows' ? rowsProperties(field) : []),
		...(field.kind === 'columns' ? columnsProperties(field) : []),
		...(field.kind === 'zones' ? ZONE_PROPERTIES : []),
		...(flag === undefined ? [] : [{ key: flag.key, heading: flag.label }]),
		...(field.shortLabel === undefined ? [] : [{ key: 'short', heading: SHORT_HEADING }]),
		...(field.memberGroups === undefined ? [] : [{ key: 'groups', heading: TEXT.modifierGroups }]),
		...(inherit === undefined ? [] : [{ key: 'inheritGroups', heading: inherit.label }]),
	];
}

/**
 * What the zones editor draws on every zone, in its order: the key, the type
 * and the heading. Literals at `labelled` calls in `src/editor/zones-field.ts`,
 * held equal by the test.
 */
export const ZONE_PROPERTIES: readonly EntryColumnSpec[] = [
	{ key: 'key', heading: 'Key' },
	{ key: 'type', heading: 'Type' },
	{ key: 'heading', heading: 'Heading' },
];

/**
 * The words the zones editor's **Type** menu shows, restated from the literal
 * `TYPE_LABELS` in `zones-field.ts` and held equal to it by the test. A
 * `Record` over the shared union, so a new zone type needs a word here.
 */
export const ZONE_TYPE_WORDS: Record<ZoneType, string> = {
	table: 'Table',
	features: 'Features',
	text: 'Text',
};

/** What a table zone's every column carries, in the editor's order, held by the test. */
export const ZONE_COLUMN_PROPERTIES: readonly EntryColumnSpec[] = [
	{ key: 'key', heading: 'Key' },
	{ key: 'type', heading: 'Holds' },
	{ key: 'name', heading: 'Display name' },
];

/** A text zone's one flag, a literal at a `checkField` in `zones-field.ts`, held by the test. */
export const ZONE_COLLAPSED: EntryColumnSpec = { key: 'collapsed', heading: 'Collapsed' };

/**
 * What a zone adds for its type, and what a built-in zone keeps: a text zone's
 * **Collapsed**, a table zone's columns and what each carries, and the built-in
 * zones, whose key and type are fixed and whose heading is optional. In the
 * order `ZONE_TYPES` offers them.
 */
function zoneTypes(): string {
	const clauses = ZONE_TYPES.flatMap((type) => {
		if (type === 'text') return [`a **${ZONE_TYPE_WORDS[type]}** zone adds ${property(ZONE_COLLAPSED)}`];
		if (type === 'table') {
			return [
				`a **${ZONE_TYPE_WORDS[type]}** zone adds **Columns** (${code('columns')}), each with ${listed(ZONE_COLUMN_PROPERTIES.map(property))}`,
			];
		}
		return [];
	});
	const sentence = clauses.join('; ');
	const builtIn = listed(BUILT_IN_ZONES.map((key) => code(key)));
	return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}. The built-in zones, ${builtIn}, keep their key and type, and their heading is optional.`;
}

/** The detail line's label for an item's short name, a literal in `list-fields.ts` held by the test. */
export const SHORT_HEADING = 'Short';

/** The rows editor's button that gives every row a named expression, a literal held by the test. */
export const ROW_VALUE_BUTTON = 'Add row value';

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
		// The stored word, which is what a layout file holds, and beside it the
		// word the editor's menu shows where the field gives one.
		const labels = field.optionLabels ?? {};
		const choice = (option: string): string =>
			labels[option] === undefined ? code(option) : `${code(option)} (${labels[option]})`;
		return `${name} ${field.options.map(choice).join(', ')}`;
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

/** One property as a properties line names it: its heading in bold, its key in code. */
function property(column: EntryColumnSpec): string {
	return `**${column.heading}** (${code(column.key)})`;
}

/** A list of phrases joined as a sentence lists them: *a, b and c*. Shared with `blocks.ts`. */
export function listed(phrases: readonly string[]): string {
	if (phrases.length < 2) return phrases.join('');
	return `${phrases.slice(0, -1).join(', ')} and ${phrases[phrases.length - 1] ?? ''}`;
}

/**
 * What each type adds, as one sentence: *A **Number** column adds …; a
 * **Level** column adds …*. A level's **Levels** is said to be drawn only while
 * it has no names, which is when the editor draws it.
 */
function byType(field: ConfigFieldSpec): string | null {
	const unit = entryUnit(field.columnOptions);
	const clauses = [...typeProperties(field)].map(([type, columns]) => {
		const phrases = columns.map((column) =>
			type === 'level' && column.key === 'max' ? `${property(column)} while it has none` : property(column),
		);
		return `a **${COLUMN_TYPE_WORDS[type]}** ${unit} adds ${listed(phrases)}`;
	});
	if (clauses.length === 0) return null;
	const sentence = clauses.join('; ');
	return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

function descriptionOf(field: ConfigFieldSpec, fields: readonly ConfigFieldSpec[]): string {
	const parts = [field.description];
	const rows = rowProperties(field);
	if (rows.length > 0) {
		parts.push(
			`Each ${entryWord(field)}: ${rows.map(property).join(', ')}.`,
		);
	}
	if (field.kind === 'rows') {
		parts.push(`**${ROW_VALUE_BUTTON}** gives every row a named expression, stored under ${code('values')}.`);
	}
	if (field.kind === 'columns') {
		const added = byType(field);
		if (added !== null) parts.push(added);
	}
	if (field.kind === 'zones') parts.push(zoneTypes());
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
