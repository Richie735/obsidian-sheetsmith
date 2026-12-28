/*
 * Roster — a set of stats and the rows that hang off them, drawn as one
 * grouped table (SPEC §4.2, `docs/features/stat-with-dependants.md`). Covers
 * D&D's 2024 ability blocks, a Blades playbook's attributes and actions, and
 * any list of rated things read under the values that govern them.
 *
 * **It is not a Card set beside a Table, drawn smaller.** That arrangement —
 * one component per stat, one `##` section per stat, the grouping carried by
 * the layout's own structure — is the settled "stored" reading the model
 * question rejected: it buys nothing, because a component holding one stat
 * still has to be placed once per stat and most of the authoring cost
 * survives, and it cannot satisfy Constraint 4 by construction the way this
 * does — regrouping a row here is a layout edit touching no character note.
 * This component holds **many** stats, one section, one flat ungrouped table
 * in the file, with the grouping computed from the layout every render.
 *
 * **It is not the six-up (a Group of Groups, each a Card beside a Table)
 * either**, and that arrangement is not withdrawn: it is the only one where
 * each pair carries its own configuration, and this is the only one where the
 * relation is declared once — one `columns[]`, one `stat`/`self` pair — rather
 * than written out per stat. Both stand; a sixth stat needing its own column
 * set is the six-up, and eighteen skills sharing one column set is this.
 *
 * **The band head is one line of the table, not a card floating above one.**
 * `docs/UI.md` §9: "a fourth kind of panel beside a row of cards reads as
 * loose chrome" — a card surface inside a component that already has a table's
 * own box would be exactly that. So a band head is a `<tr>` of this table,
 * spanning every column, carrying the stat's name at the region rank
 * (`.sheetsmith-group-heading`), its stored value on the card's own field
 * clothes (`.sheetsmith-card-input`) and its reading at the card's headline
 * weight (`.sheetsmith-card-derived`) — borrowed classes, not a card wrapper.
 *
 * **Both directions are carried by formulas, never by a mode switch.** Inside
 * a row's own scope this publishes `stat`, worth what that row's band head
 * shows; inside a stat's own formula fields it publishes `self`, that stat's
 * own rows for an aggregate's first argument. A roster writing both at once —
 * a row reading `stat` while that same stat's `derived` aggregates `self` over
 * a column that reads `stat` — is a ring, refused at both ends
 * (`formula/expression.ts`'s `self` guard).
 *
 * **No `openRows`, no `modifier`/`target` column, no `total`, no per-row
 * `values`, no reset.** Every stat-keyed list surveyed is layout-declared, a
 * declared skill pushes no modifier of its own, `stat` already does the job a
 * per-row expression existed for, and nothing a roster holds is restored by an
 * event. See the feature spec's "Deliberately not doing" for the full
 * argument against each.
 */

import { stampFrame } from './compare-part';
import { isName, referencesName } from '../formula/expression';
import { entryLabel } from '../formula/name-label';
import { coerceValue } from '../formula/resolve';
import { fencedKeyProblem, readFenced, writeFenced } from '../parse/fenced';
import { claimRows } from '../parse/row-claims';
import { MarkdownTable, readTable, writeTable } from '../parse/table';
import { displayText } from '../parse/wikilink';
import { bindEditable, UNRESOLVED_DELAY } from '../interaction/editable';
import { showPopover } from '../ui/popover';
import { keepFocusClearOfPinned } from '../ui/pinned-column-focus';
import { revealWhenTruncated } from '../ui/truncation';
import { drawSelectFace } from '../ui/select-face';
import { ColumnType, COLUMN_TYPES } from './column-types';
import { effectiveReading, sameNumber } from './effective-value';
import { fencedLinkRefusal } from './fenced-link';
import { levelCount, levelName, levelOf } from './level-ring';
import { paintLinkedText } from './linked-text';
import {
	modifierAccount,
	modifiersOnName,
	stampModifiedHost,
	stampRowTagBox,
} from './modifier-breakdown';
import { notesAt, renderNotesAt, reserveNoteSlots } from './note-mark';
import { bindRingControl } from './ring-control';
import {
	cellStateRing,
	finishRowDoor,
	lastValueCell,
	layoutSetsStateIn,
	RowAccount,
	RowState,
	STATE_DOOR_CLASS,
	STATE_STRIP_CLASS,
	stampRowEnd,
} from './state-ring';
import { columnState, overlayRowStates, refusalFirst, rowStateShapes } from './row-states';
import {
	groupsFault,
	memberGroupsFault,
	memberSlot,
	membership,
	rowGroups,
	unnamedMember,
	withGroups,
} from './member-groups';
import { sampleFlag, sampleNumber, sampleSeed, sampleText } from './sample-values';
import { flagText, isFlagSet } from './stored-flag';
import { boundedText, formatComputed, typedValue, typeOf } from './typed-value';
import { columnUnread, unreadNames } from './unread-names';
import {
	ComponentConfig,
	ComponentDefinition,
	FieldResolver,
	FieldValue,
	ReadResult,
	RowsSource,
	RowValues,
	ScopeEntry,
	ScopeValues,
	showsOwnLabel,
	StateReader,
	UnnamedMember,
} from '../types';

/** Column kinds a roster's rows may take: character data, minus a name's cell. */
const ROSTER_COLUMN_TYPES: readonly ColumnType[] = COLUMN_TYPES.filter(
	(type) => type !== 'text' && type !== 'modifier',
);

export interface RosterColumn {
	key: string;
	type?: ColumnType;
	name?: string;
	hideHeading?: boolean;
	min?: number;
	max?: number;
	levels?: string[];
	input?: 'select';
	/** Read-only columns only: the row's own cells by column key, its stat as
	 * `stat`, and anything else on the sheet by component id. */
	formula?: string;
	signed?: boolean;
	/**
	 * Give every row carrying a `key` a name of its own, answering with this
	 * column's cell on that row (SPEC §5, Table's own mechanism).
	 */
	publish?: boolean;
}

export interface RosterRow {
	label: string;
	/**
	 * The author's tight form of the row's label, as typed (`docs/features/published-name-labels.md`).
	 * Display text only, and never derived: absent, a tight surface draws the name whole.
	 */
	short?: string;

	/** The stat this row hangs off: a key into this component's own `stats`. */
	stat?: string;
	/** The name a formula reads this row's published value by, as
	 * `<component id>.<key>`. Only meaningful with a published column. */
	key?: string;
	/**
	 * More modifier groups this row is in, beside the roster's own `groups`
	 * (`docs/features/table-row-modifier-target.md` D4). Adds to the default.
	 */
	groups?: string[];
	/** `false` takes the row out of the roster's `groups`, leaving its own. */
	inheritGroups?: boolean;
	/**
	 * Draws a rule beneath this row, stronger than the ordinary line between
	 * rows — grouping, inside a band that already shares one stat. Suppressed
	 * where this is also the band's own last row: what follows it is either
	 * the next stat's own band head or the card's own bottom edge, both of
	 * which already close the band on their own, so a rule here would double
	 * a division rather than mark one.
	 */
	dividerAfter?: boolean;
}

export interface RosterStat {
	key: string;
	name?: string;
	/**
	 * The author's tight form of the name, as typed (`docs/features/published-name-labels.md`).
	 * Display text only, and never derived: absent, a tight surface draws the name whole.
	 */
	short?: string;
}

export interface RosterConfig extends ComponentConfig {
	type: 'roster';
	stats?: RosterStat[];
	/** One formula computed per stat, reading its stored value as `value` and
	 * its own rows as `self`. */
	derived?: string;
	/** What a stat's value field reads once modifiers are applied. */
	effective?: string;
	hideValue?: boolean;
	signed?: boolean;
	rows?: RosterRow[];
	columns?: RosterColumn[];
	rowHeader?: string;
	namePosition?: number;
	hideLabel?: boolean;
	/**
	 * Draws each stat as its own card, with its own rows in a small table
	 * beneath it, instead of one shared table for the whole roster. Additive:
	 * `stats`, `rows`, `columns`, `derived`, `effective`, `scopeValues` and
	 * `scopeRows` are unchanged either way — this reads only inside `render`.
	 */
	cardLayout?: boolean;
	hideColumnHeadings?: boolean;
	/** The modifier groups every row is in (D4). A stat is not a member in v1. */
	groups?: string[];
}

export interface RosterRowData {
	/** The first cell's text, with the note's `\|` read back as `|`. */
	name: string;
	cells: Record<string, string>;
}

export interface RosterData {
	/** The fence's own entries by stat key. A write touches only the keys it
	 * is given. */
	stats?: Record<string, string>;
	/** Table rows by their position in the note, 0 first. Present whenever
	 * the note holds a table; a write touches only the positions it names. */
	rows?: Record<number, Partial<RosterRowData>>;
	/** Declared rows to append, in order — a row the note has never held. */
	added?: RosterRowData[];
}

const DEFAULT_ROW_HEADER = 'Name';

/** What a row with no readable name is called, wherever something names one. */
const UNNAMED_ROW = 'Unnamed row';

/**
 * As a reader sees it, never as the file spells it. A cell may hold a
 * wikilink, and an accessible name reading "[[Sunblade|sword]]" is the file's
 * syntax read aloud (`table.ts`'s own `rowLabel`).
 */
function rowLabel(label: string): string {
	const named = displayText(label).trim();
	return named === '' ? UNNAMED_ROW : named;
}

/** What clipping means in a name cell, for the shared linked-text painter. */
const CELL_CLIPPING = {
	soleLinkClass: 'sheetsmith-roster-link-only',
	reveal: revealWhenTruncated,
};

/** Columns whose values live in the note. Computed ones are never stored. */
function storedColumns(config: RosterConfig): RosterColumn[] {
	return (config.columns ?? []).filter((column) => typeOf(column) !== 'computed');
}

/** The note's header row: the row-name column, then every stored column. */
function headers(config: RosterConfig): string[] {
	return [
		(config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER,
		...storedColumns(config).map((column) => column.key),
	];
}

/** This component's own stats, indexed by key, in declared order. */
function statList(config: RosterConfig): RosterStat[] {
	return config.stats ?? [];
}

/** One row as the card draws it: which band it is in, and where it sits. */
interface RowView {
	row: RosterRow;
	/** Its position in `config.rows`, for row-scope purposes. */
	declared: number;
	/** Its position in the note's table, or null where the note has no row. */
	at: number | null;
	/**
	 * Its place in the order the card draws its rows, band by band: what an
	 * unnamed member's slot is keyed by (D5).
	 */
	position: number;
}

/**
 * Every row the card draws, band by band, in declared order within each band.
 *
 * `parse/row-claims.ts`'s shared rule, over this component's own stored
 * names — the same claim a Table makes over its own, so a note read through
 * either agrees about which line a declared row is (`docs/PATTERNS.md` §1).
 *
 * **Claimed in `config.rows`' own order, then reordered by band.** The claim
 * itself does not depend on which order the views come back in — it is a
 * position match against the note, made once — but `scopeValues`, `scopeRows`
 * and `render` all owe the same order to each other (`count(<id>, …)` and the
 * reader looking at the table must count the same rows the same way), and a
 * layout that writes its rows out of band order must not make that three ways
 * of disagreeing. `Array.prototype.sort` is stable since ES2019, so a band's
 * own declared order survives the regrouping.
 */
function rowViews(config: RosterConfig, noteNames: readonly string[]): RowView[] {
	const claims = claimRows(
		(config.rows ?? []).map((row) => row.label ?? ''),
		noteNames,
	);
	const views = (config.rows ?? []).map((row, index) => ({
		row,
		declared: index,
		at: claims.declared[index] ?? null,
		position: 0,
	}));
	const bandOf = new Map(
		statList(config).map((stat, index) => [(stat.key ?? '').trim(), index]),
	);
	const bandIndex = (view: RowView): number =>
		bandOf.get((view.row.stat ?? '').trim()) ?? statList(config).length;
	return views
		.map((view, order) => ({ view, order }))
		.sort((a, b) => bandIndex(a.view) - bandIndex(b.view) || a.order - b.order)
		.map(({ view }, position) => ({ ...view, position }));
}

/** Row names by note position. Read fills every position. */
function rowNames(data: RosterData | null): string[] {
	const rows = data?.rows ?? {};
	const positions = Object.keys(rows).map(Number);
	const count = positions.length === 0 ? 0 : Math.max(...positions) + 1;
	const names: string[] = [];
	for (let index = 0; index < count; index++) names.push(rows[index]?.name ?? '');
	return names;
}

/** This row's text for a column, from the note. */
type CellReader = (column: RosterColumn) => string | undefined;

function storedCells(data: RosterData | null, view: RowView): CellReader {
	return (column) =>
		view.at === null ? undefined : data?.rows?.[view.at]?.cells?.[column.key.toLowerCase()];
}

/**
 * The names a row's computed columns resolve against: every stored cell by
 * column key, then `stat` — what this row's own band head shows.
 *
 * The row-view assembly duplicated from `table.ts`'s `rowScope`, on the
 * second-consumer terms `docs/features/stat-with-dependants.md` argues: the
 * two differ in the one way that matters, this row's `stat`/`stat.value`
 * rather than a row's own named expressions, so a shared module would be a
 * policy shared and its two applications duplicated regardless. A
 * registry-wide guard (`roster.test.ts`, `table.test.ts`) asserts both build
 * a row's names from stored cells layered under computed columns alike.
 */
function rowScope(
	config: RosterConfig,
	view: RowView,
	cell: CellReader,
	statReading: (key: string) => { value: FieldValue | undefined; reading: FieldValue | null },
	/**
	 * Table's own two arguments, for its reason: a row with a published name
	 * reads its levels and flags as modifiers leave them, and a refusal is
	 * recorded and left out where `refusals` is given, thrown where it is not
	 * (`docs/features/non-number-modifiers.md`).
	 */
	states?: { name: string; read: StateReader },
	refusals?: Map<string, string>,
): Record<string, FieldValue> {
	const scope: Record<string, FieldValue> = {};
	for (const column of config.columns ?? []) {
		if (typeOf(column) === 'computed') continue;
		scope[column.key] = typedValue(column, cell(column));
	}
	overlayRowStates(scope, config.columns ?? [], states, refusals);
	const statKey = (view.row.stat ?? '').trim();
	if (statKey !== '') {
		const { value, reading } = statReading(statKey);
		if (value !== undefined) scope['stat.value'] = value;
		if (reading !== null) scope.stat = reading;
	}
	return scope;
}

/** The name a row's levels and flags are addressed by, where it has one. */
function rowName(config: RosterConfig, view: RowView): string | undefined {
	if (!(config.columns ?? []).some((column) => column.publish === true)) return undefined;
	return publishedName(config, view);
}

/** The name this column's cell on this row publishes, where it publishes one. */
function publishedName(
	config: RosterConfig,
	view: RowView,
): string | undefined {
	const key = (view.row.key ?? '').trim();
	if (key === '') return undefined;
	return `${config.id}.${key}`;
}

/**
 * One row as an aggregate reads it, layering computed columns over the stored
 * cells and `stat`.
 */
function rowValues(
	config: RosterConfig,
	view: RowView,
	cell: CellReader,
	statReading: (key: string) => { value: FieldValue | undefined; reading: FieldValue | null },
	resolve: FieldResolver,
	/** The sheet's state reader, where the caller has one (`RowsSource`). */
	state?: StateReader,
): RowValues {
	const name = rowName(config, view);
	const stored = rowScope(
		config,
		view,
		cell,
		statReading,
		name === undefined || state === undefined ? undefined : { name, read: state },
		new Map(),
	);
	const values: Record<string, FieldValue> = { ...stored };
	(config.columns ?? []).forEach((column) => {
		if (typeOf(column) !== 'computed') return;
		const value = resolve(
			`columns.${columnIndex(config, column)}.formula`,
			stored,
			publishedNameFor(config, column, view),
		);
		if (value !== null) values[column.key] = value;
	});
	const declared = [
		...(config.columns ?? []).map((column) => [column.key, columnUnread(column)] as const),
		...['stat', 'stat.value'].map((own) => [own, null] as const),
	];
	return { label: rowLabel(view.row.label), values, ...unreadNames(values, declared) };
}

function columnIndex(config: RosterConfig, column: RosterColumn): number {
	return (config.columns ?? []).indexOf(column);
}

/** The name a computed column publishes on this row, where the column that
 * accepts `publish` is this one and the row carries a key. */
function publishedNameFor(
	config: RosterConfig,
	column: RosterColumn,
	view: RowView,
): string | undefined {
	if (column.publish !== true) return undefined;
	// A row with no key in some group reads its own slot, keyed by position,
	// and publishes no name (`docs/features/table-row-modifier-target.md` D5).
	return (
		publishedName(config, view) ??
		(rowGroups(view.row, config.groups).length === 0
			? undefined
			: memberSlot(config.id, view.position))
	);
}

/**
 * Configuration errors that make the roster unreadable rather than merely
 * empty. Reported on this component alone, per SPEC §10.
 */
function configError(config: RosterConfig): string | null {
	const stats = statList(config);
	const statKeys = new Set<string>();
	for (const stat of stats) {
		const key = (stat.key ?? '').trim();
		if (key === '') return 'Every stat needs a key.';
		const problem = fencedKeyProblem(key);
		if (problem !== null) {
			return `The stat "${key}" ${problem}. Rename it under Stats in the layout editor.`;
		}
		if (statKeys.has(key.toLowerCase())) return `Two stats are both called "${key}".`;
		statKeys.add(key.toLowerCase());
	}

	const columns = config.columns ?? [];
	const seen = new Set<string>();
	let published: string | null = null;
	for (const column of columns) {
		const key = (column.key ?? '').trim();
		if (key === '') return 'Every column needs a key.';
		if (/[|\r\n]/.test(key)) {
			return `The column "${key}" cannot contain a pipe or a line break, because a pipe separates one cell from the next.`;
		}
		if (seen.has(key.toLowerCase())) return `Two columns are both called "${key}".`;
		seen.add(key.toLowerCase());
		if (column.levels !== undefined && column.levels.length < 2) {
			return `The column "${key}" needs at least two level names, starting with the one for none.`;
		}
		if (column.publish === true) {
			if (published !== null) {
				return `The columns "${published}" and "${key}" are both published per row, and only one can be: a row publishes as "${config.id}.<row key>", and one name cannot mean two cells.`;
			}
			published = key;
			if (typeOf(column) === 'text' || typeOf(column) === 'modifier') {
				return `The column "${key}" cannot be published per row.`;
			}
		}
	}
	const rowHeader = ((config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER).toLowerCase();
	if (seen.has(rowHeader)) {
		return `A column is called "${config.rowHeader ?? DEFAULT_ROW_HEADER}", which is already the name column's heading.`;
	}

	// A `groups` that is not a list of names refuses the roster (D6).
	const grouped = groupsFault(config.groups) ?? memberGroupsFault(config.rows);
	if (grouped !== null) return grouped;

	const labels = new Set<string>();
	const keys = new Map<string, string>();
	for (const row of config.rows ?? []) {
		const label = (row.label ?? '').trim();
		if (label === '') return 'Every row needs a name.';
		if (/[|\r\n]/.test(label)) return `The row "${label}" cannot contain a pipe or a line break.`;
		if (labels.has(label)) return `Two rows are both called "${label}".`;
		labels.add(label);

		const stat = (row.stat ?? '').trim();
		if (stat === '' || !statKeys.has(stat.toLowerCase())) {
			return `The row "${label}" names a stat that is not declared above. Choose one of this roster's own stats, or add the stat it should hang off.`;
		}

		const key = (row.key ?? '').trim();
		if (key === '') continue;
		if (!isName(key)) {
			return `The row "${label}" cannot publish as "${key}", because a row key is a name a formula reads — letters, digits and underscores, not starting with a digit. It is refused rather than rewritten, so rename it or clear it.`;
		}
		if (statKeys.has(key.toLowerCase())) {
			return `The row "${label}" publishes as "${key}", which is already a stat's key on this roster, and both live in "${config.id}.<name>". Rename one of them.`;
		}
		if (published === null) {
			return `The row "${label}" publishes as "${key}", but no column is published per row, so the key names no value. Turn on "Publish per row" for the column the name should read, or clear the key.`;
		}
		if (keys.has(key)) {
			return `The rows "${keys.get(key) ?? ''}" and "${label}" both publish as "${key}", and one name cannot mean two rows.`;
		}
		keys.set(key, label);
	}
	return null;
}

/** One stat's own row set, resolvable as `self` inside its `derived`. */
function bandRows(
	config: RosterConfig,
	views: readonly RowView[],
	cellOf: (view: RowView) => CellReader,
	statReading: (key: string) => { value: FieldValue | undefined; reading: FieldValue | null },
	statKey: string,
): RowsSource {
	return (resolve, state) =>
		views
			.filter((view) => (view.row.stat ?? '').trim() === statKey)
			.map((view) => rowValues(config, view, cellOf(view), statReading, resolve, state));
}

export const roster: ComponentDefinition<RosterConfig, RosterData> = {
	type: 'roster',
	description: 'One table of stats, each stat heading a band of its own rows.',
	storage: 'markdown',
	formulaFields: ['derived', 'effective', 'columns.*.formula'],
	configFields: [
		{
			key: 'stats',
			kind: 'entries',
			shortLabel: true,
			label: 'Stats',
			entryColumns: [
				{ key: 'key', heading: 'Key' },
				{ key: 'name', heading: 'Name' },
			],
			addressesEntry: { fence: 'section' },
			// The one key field that names *both* of its halves in one sentence,
			// and only the first half migrates: the entry moves, the published
			// name does not carry formulas with it. Said here rather than on
			// every publishing key field, because this is the only description
			// that would otherwise read as though both were handled.
			description:
				"The values the rows are grouped under, in the order their bands are drawn. A key is the entry's name in the note and the name a formula reads. Renaming one moves it in every note on this layout, but a formula reading the old key needs updating by hand.",
		},
		{
			key: 'derived',
			kind: 'formula',
			label: 'Stat reading',
			description:
				'One formula worked out for each stat, reading the stat\'s stored value as "value" and its own rows as "self". floor((value - 10) / 2) reads a score as a modifier, and count(self, Rating > 0) counts the stat\'s rows with a Rating above 0.',
		},
		{
			key: 'effective',
			kind: 'formula',
			label: 'Stat value after modifiers',
			description:
				"What a stat's value field shows once modifiers apply, such as value + mod.self. Focusing the field shows the stored number again, so typing or an arrow key always changes the stored number.",
		},
		{
			key: 'hideValue',
			kind: 'boolean',
			label: 'Hide each stat\'s stored value',
			description:
				'Draws no value field, for a stat the character does not type, such as one counted from its rows. Without "Stat reading" the stat then shows no number at all, and its entry in the note is kept unchanged.',
			default: false,
		},
		{
			key: 'signed',
			kind: 'boolean',
			label: 'Show a sign on the reading',
			description:
				'Draws "+3" rather than "3", for a reading that is a bonus rather than a quantity.',
			default: false,
		},
		{
			key: 'rows',
			kind: 'rows',
			shortLabel: true,
			label: 'Rows',
			statsField: 'stats',
			// `types.ts`'s `rowFlag`, on `entryFlag`'s own precedent: a per-row
			// checkbox the shared list editor draws without knowing what it means.
			rowFlag: { key: 'dividerAfter', label: 'Divider after' },
			description:
				'The rows the layout declares, each under the stat it belongs to. A row the note does not hold is drawn with blank cells, and a row in the note the layout no longer declares stays in the file, undrawn and unchanged.',
			memberGroups: {
				description: "A row's own groups add to the roster's row groups.",
				inherit: {
					label: 'Same groups as the roster',
					description:
						'Turn off "Same groups as the roster" to keep a row in its own groups only, so a modifier aimed at the roster\'s groups skips it.',
					from: 'the roster',
				},
			},
		},
		{
			key: 'groups',
			kind: 'groups',
			label: 'Row groups',
			description:
				'The groups every row is in. A modifier aimed at one changes each row\'s cell in the column ticked "Publish per row", and reaches nothing without one.',
		},
		{
			key: 'columns',
			kind: 'columns',
			label: 'Columns',
			columnOptions: {
				types: [...ROSTER_COLUMN_TYPES],
				total: false,
			},
			description:
				'The typed columns every row has, shared by every band, so a column is added once rather than once per stat. A "Computed" column\'s formula reads the row\'s cells by key and its own stat as "stat". "Text" and "Modifier" columns are not offered.',
		},
		{
			key: 'rowHeader',
			kind: 'text',
			label: 'Row heading',
			description: 'The heading over the column holding row names. Defaults to "Name".',
		},
		{
			key: 'namePosition',
			kind: 'number',
			label: 'Name column position',
			description:
				'Where the name column is drawn among the others, 0 being first. The note always keeps names in its first column, so changing this moves nothing in any file.',
		},
		{
			key: 'hideLabel',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide the heading',
			description:
				'Draws the roster with no name over it, for one whose surroundings already say what it is.',
			default: false,
		},
		{
			key: 'cardLayout',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Card layout',
			description:
				'Draws each stat as its own card, with its rows in a small table beneath it, instead of one shared table for the whole roster. The same stats, rows and columns either way.',
			default: false,
		},
		{
			key: 'hideColumnHeadings',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide column headings',
			description:
				'Draws no heading row above the rows, for a roster where the columns are already obvious: in "Card layout" each stat\'s own table loses it, otherwise the one shared heading does.',
			default: false,
		},
	],

	/*
	 * What the component picker draws for a bare Roster, whose empty config
	 * draws only its "No stats yet" message. Two stats with unequal bands — two
	 * rows under the first, one under the second — because a band is the thing
	 * this component draws that a Table does not, and two alike would hide it.
	 * Never inserted, which is why the picker labels it.
	 */
	example: {
		stats: [{ key: 'Stat 1' }, { key: 'Stat 2' }],
		rows: [
			{ label: 'Row 1', stat: 'Stat 1' },
			{ label: 'Row 2', stat: 'Stat 1' },
			{ label: 'Row 3', stat: 'Stat 2' },
		],
		columns: [{ key: 'Value', type: 'number' }],
	},

	/*
	 * Two stats with scores from the shared sequence, two rows each, every
	 * key, name and label taken from the config and only the values the
	 * component's own — so the canvas draws a roster with two bands that
	 * differ, and the contract's round trip has one more body to check.
	 */
	sample(config): string {
		if (configError(config) !== null) return '';
		const seed = sampleSeed(config.id);
		const stats = statList(config);
		const statUpdates = new Map<string, string>();
		stats.forEach((stat, index) => {
			const key = (stat.key ?? '').trim();
			if (key === '' || /[:\r\n]/.test(key)) return;
			statUpdates.set(key, String(sampleNumber(seed + index)));
		});
		const fenceBody = statUpdates.size === 0 ? '' : writeFenced(null, statUpdates);

		const nameHeader = headers(config)[0] as string;
		const columns = storedColumns(config);
		const rows = (config.rows ?? []).map((row, index) => {
			const cells = new Map<string, string>([[nameHeader, (row.label ?? '').trim()]]);
			columns.forEach((column, at) => {
				const value = sampleCell(column, index, seed + index * (columns.length || 1) + at);
				if (value !== null) cells.set(column.key, value);
			});
			return cells;
		});
		if (rows.length === 0) return fenceBody;
		return writeTable(fenceBody === '' ? null : fenceBody, headers(config), { added: rows });
	},

	read(body, config): ReadResult<RosterData> {
		const error = configError(config);
		if (error !== null) return { ok: false, error };
		const fenced = readFenced(body);
		if (!fenced.ok) return fenced;
		const parsed = readTable(body);
		if (!parsed.ok) return parsed;
		if (fenced.values === null && parsed.table === null) {
			return { ok: true, data: null };
		}
		const data: RosterData = {};
		if (fenced.values !== null) data.stats = Object.fromEntries(fenced.values);
		if (parsed.table !== null) {
			const { headers: found, rows } = parsed.table;
			const rowsData: RosterData['rows'] = Object.create(null) as RosterData['rows'];
			rows.forEach((cells, index) => {
				const values: Record<string, string> = Object.create(null) as Record<
					string,
					string
				>;
				found.forEach((header, at) => {
					if (at === 0) return;
					values[header.toLowerCase()] = cells[at] ?? '';
				});
				(rowsData as Record<number, Partial<RosterRowData>>)[index] = {
					name: cells[0] ?? '',
					cells: values,
				};
			});
			data.rows = rowsData;
		}
		return { ok: true, data };
	},

	scopeValues(data, config): ScopeValues {
		if (configError(config) !== null) return {};
		const noteNames = rowNames(data);
		const views = rowViews(config, noteNames);

		const named: Record<string, ScopeEntry> = {};

		for (const stat of statList(config)) {
			const key = (stat.key ?? '').trim();
			const raw = data?.stats?.[key];
			named[key] = {
				...entryLabel(stat.name, stat.short),
				value: raw,
				display:
					config.derived === undefined
						? undefined
						: {
								field: 'derived',
								scope: { value: raw ?? '' },
								rows: bandRows(
									config,
									views,
									(view) => storedCells(data, view),
									() => ({ value: undefined, reading: null }),
									key,
								),
							},
			};
		}

		// The levels and flags a change may set on a named row by `column`, on
		// Table's terms (D3): every one but the published column's.
		const withStates = rowStateShapes(config.columns ?? []);
		const unnamed: UnnamedMember[] = [];
		for (const column of config.columns ?? []) {
			if (column.publish !== true) continue;
			for (const view of views) {
				const rowKey = (view.row.key ?? '').trim();
				const groups = rowGroups(view.row, config.groups);
				if (rowKey === '') {
					// A row with no key in some group is listed, not published (D5).
					if (groups.length > 0) {
						unnamed.push(
							unnamedMember(config.id, view.position, rowLabel(view.row.label), groups, view.row.short),
						);
					}
					continue;
				}
				const cell = storedCells(data, view);
				const name = `${config.id}.${rowKey}`;
				if (typeOf(column) !== 'computed') {
					const own = columnState(column);
					named[rowKey] = withGroups(
						{
							...entryLabel(displayText(view.row.label), view.row.short),
							value: typedValue(column, cell(column)),
							...(own === undefined ? {} : { state: { ...own, column: column.key } }),
							...withStates,
						},
						groups,
					);
					continue;
				}
				named[rowKey] = withGroups(
					{
						...entryLabel(displayText(view.row.label), view.row.short),
						compute: (resolve, state) =>
							resolve(
								`columns.${columnIndex(config, column)}.formula`,
								rowScope(
									config,
									view,
									cell,
									statReadingFor(config, data, views, resolve),
									state === undefined ? undefined : { name, read: state },
								),
								publishedNameFor(config, column, view),
							),
						...withStates,
					},
					groups,
				);
			}
		}

		// A Roster's rows are all declared, so no row a character adds joins.
		const members = membership(unnamed, []);
		return Object.keys(named).length === 0 ? members : { named, ...members };
	},

	scopeRows(data, config): RowsSource | undefined {
		if (configError(config) !== null) return undefined;
		const noteNames = rowNames(data);
		const views = rowViews(config, noteNames);
		return (resolve, state) =>
			views.map((view) =>
				rowValues(
					config,
					view,
					storedCells(data, view),
					statReadingFor(config, data, views, resolve),
					resolve,
					state,
				),
			);
	},

	write(data, body, config): string {
		let next = body;
		if (data.stats !== undefined) {
			next = writeFenced(next, new Map(Object.entries(data.stats)));
		}
		if (data.rows !== undefined || data.added !== undefined) {
			const nameHeader = headers(config)[0] as string;
			const cellsFor = (row: Partial<RosterRowData>): Map<string, string> => {
				const known = new Map(
					storedColumns(config).map((column) => [column.key.toLowerCase(), column.key]),
				);
				const update = new Map<string, string>();
				if (row.name !== undefined) update.set(nameHeader, row.name);
				for (const [key, value] of Object.entries(row.cells ?? {})) {
					const header = known.get(key.toLowerCase());
					if (header !== undefined) update.set(header, value);
				}
				return update;
			};

			let table: MarkdownTable | null = null;
			if (next !== null) {
				const parsed = readTable(next);
				if (!parsed.ok) return next;
				table = parsed.table;
			}
			const claims = claimRows(
				(config.rows ?? []).map((row) => row.label ?? ''),
				(table?.rows ?? []).map((cells) => cells[0] ?? ''),
			);
			const claimedAt = new Map<string, number>();
			(config.rows ?? []).forEach((row, index) => {
				const at = claims.declared[index];
				if (at === null || at === undefined) return;
				claimedAt.set((row.label ?? '').trim().toLowerCase(), at);
			});

			const rows = new Map<number, Map<string, string>>();
			const put = (index: number, update: Map<string, string>): void => {
				const already = rows.get(index);
				if (already === undefined) rows.set(index, update);
				else for (const [header, value] of update) already.set(header, value);
			};
			for (const [key, row] of Object.entries(data.rows ?? {})) {
				const update = cellsFor(row);
				if (update.size > 0) put(Number(key), update);
			}

			const added: Map<string, string>[] = [];
			for (const row of data.added ?? []) {
				const label = (row.name ?? '').trim().toLowerCase();
				const at = label === '' ? undefined : claimedAt.get(label);
				if (at !== undefined) {
					const update = cellsFor(row);
					update.delete(nameHeader);
					put(at, update);
					continue;
				}
				added.push(cellsFor(row));
			}

			if (table === null && rows.size === 0 && added.length === 0) {
				return next ?? '';
			}
			if (table === null) {
				const spare = [...added];
				const seeded = (config.rows ?? []).map((row) => {
					const label = (row.label ?? '').trim();
					const found = spare.findIndex(
						(update) =>
							(update.get(nameHeader) ?? '').trim().toLowerCase() ===
							label.toLowerCase(),
					);
					const update =
						found === -1
							? new Map<string, string>()
							: (spare.splice(found, 1)[0] as Map<string, string>);
					update.set(nameHeader, label);
					return update;
				});
				next = writeTable(next, headers(config), { added: [...seeded, ...spare] });
			} else {
				next = writeTable(next, headers(config), { rows, added });
			}
		}
		return next ?? '';
	},

	/*
	 * A stat's band head, its stat card under `cardLayout`, and a published row's
	 * cell draw the note mark (`docs/features/modifier-notes.md`).
	 */
	drawsNotes: true,

	render(container, config, data, context): void {
		container.replaceChildren();

		const error = configError(config);
		if (error !== null) {
			container.createDiv({ cls: 'sheetsmith-error', text: error });
			return;
		}

		if (showsOwnLabel(config, context)) {
			container.createDiv({
				cls: 'sheetsmith-component-label',
				text: config.label,
			});
		}

		if (config.cardLayout === true) {
			renderCards(container, config, data, context);
		} else {
			renderShared(container, config, data, context);
		}
	},
};

/** Every column plus the name column, in the order they are drawn — `null`
 * standing for the name column at its declared position. */
function columnOrder(config: RosterConfig): (number | null)[] {
	const columns = config.columns ?? [];
	const namePosition = Math.max(
		0,
		Math.min(columns.length, Math.floor(config.namePosition ?? 0)),
	);
	const order: (number | null)[] = [];
	for (let i = 0; i <= columns.length; i++) {
		if (i === namePosition) order.push(null);
		if (i < columns.length) order.push(i);
	}
	return order;
}

/**
 * A table drawn with no heading row says so on itself, from the setting that
 * left the row out: its first body row is then at the scroller's top corners,
 * which the form tint rounds to (`styles/sheet.css`). A class rather than
 * `:has(> thead)` (`docs/PATTERNS.md` §5), called as the `else` of each
 * `drawHead` call, so the class and the missing row cannot part; a `:has()`
 * could not part from the row at all, which is what the class costs.
 */
function markHeadless(grid: HTMLTableElement): void {
	grid.classList.add('sheetsmith-table-headless');
}

/** The header row for a roster's table, shared by the one shared table and
 * every per-stat card's own small table alike. */
function drawHead(
	grid: HTMLTableElement,
	config: RosterConfig,
	order: readonly (number | null)[],
): void {
	const columns = config.columns ?? [];
	const nameHeading = (config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER;
	const head = grid.createEl('thead').createEl('tr');
	for (const entry of order) {
		if (entry === null) {
			head.createEl('th', { cls: 'sheetsmith-table-name', text: nameHeading });
			continue;
		}
		const column = columns[entry] as RosterColumn;
		const heading = column.name ?? column.key;
		const cell = head.createEl('th');
		cell.classList.add(`sheetsmith-table-${typeOf(column)}`);
		if (column.hideHeading === true) {
			cell.createSpan({ cls: 'sheetsmith-sr-only', text: heading });
		} else {
			cell.textContent = heading;
		}
	}
	// The end column's heading takes the row end's room, so it stays centred
	// over its values when a lane is set aside (`stampRowEnd`).
	stampRowEnd(lastValueCell(head));
}

/**
 * One shared `<table>`, a band head as a `<tr>` spanning every column, then
 * that band's rows (`docs/UI.md` §9, the class comment above).
 */
function renderShared(
	container: HTMLElement,
	config: RosterConfig,
	data: RosterData | null,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
): void {
	const columns = config.columns ?? [];
	const wrapper = container.createDiv('sheetsmith-table-wrapper');
	// The component's frame, which a whole-placement mark goes on (`compare-part.ts`).
	stampFrame(wrapper);
	// Table's pinned name cell, so Table's answer to a control focused behind it.
	keepFocusClearOfPinned(wrapper, '.sheetsmith-table-name');
	const grid = wrapper.createEl('table', { cls: 'sheetsmith-table sheetsmith-roster' });
	const order = columnOrder(config);
	const width = columns.length + 1;

	if (config.hideColumnHeadings !== true) drawHead(grid, config, order);
	else markHeadless(grid);

	const stats = statList(config);
	const noteNames = rowNames(data);
	const views = rowViews(config, noteNames);

	const status = container.createDiv('sheetsmith-sr-only');
	status.setAttribute('aria-live', 'polite');

	const body = grid.createEl('tbody');

	if (stats.length === 0) {
		const empty = body
			.createEl('tr')
			.createEl('td', { cls: 'sheetsmith-table-empty', text: 'No stats yet. Add one to this component in the layout.' });
		empty.colSpan = width;
		return;
	}

	const signed = config.signed === true;
	const resolveField = context.resolveField;

	/** This roster's own reading of `stat`/`stat.value` inside a row's scope. */
	const statReading = statReadingFor(config, data, views, resolveField);

	for (const stat of stats) {
		const key = (stat.key ?? '').trim();
		const stored = data?.stats?.[key] ?? '';
		const rowsOfStat = views.filter((view) => (view.row.stat ?? '').trim() === key);

		const tr = body.createEl('tr', { cls: 'sheetsmith-roster-band' });
		// A plain table-cell: `display: flex` belongs on the div inside it,
		// never on the `<td>` itself — see `drawBandHead`'s own comment.
		const cell = tr.createEl('td', { cls: 'sheetsmith-roster-band-head' });
		cell.colSpan = width;
		drawBandHead(
			cell,
			config,
			stat,
			stored,
			signed,
			context,
			status,
			() =>
				bandRows(
					config,
					views,
					(view) => storedCells(data, view),
					() => ({ value: undefined, reading: null }),
					key,
				),
			false,
		);

		rowsOfStat.forEach((view, index) => {
			const rowEl = drawRow(body, config, data, view, order, context, status, statReading);
			// Suppressed on the band's own last row: what follows it is the
			// next stat's own band head, which already carries its own
			// hairline — a divider here would double against that rather
			// than mark a division inside this band (`renderCards`'s own
			// comment, the identical rule one layout over).
			const last = index === rowsOfStat.length - 1;
			if (view.row.dividerAfter === true && !last) {
				rowEl.classList.add('sheetsmith-roster-row-divider');
			}
		});
	}
	// Once every band and row is drawn: a noted column, or noted bands, reserve
	// the mark's slot where there is no mark, so readings line up.
	reserveNoteSlots(grid, [STATE_DOOR_CLASS]);
}

/** This roster's own `stat`/`stat.value` reader, shared by every row scope. */
function statReadingFor(
	config: RosterConfig,
	data: RosterData | null,
	views: readonly RowView[],
	resolve: FieldResolver,
): (key: string) => { value: FieldValue | undefined; reading: FieldValue | null } {
	// A `derived` reading `value` needs a stored score to read; one reading
	// only `self` or another component resolves whether or not this stat
	// holds anything — `card.ts`'s own `needsValue`, one component over.
	const needsValue =
		config.derived !== undefined && referencesName(config.derived, 'value');
	return (key) => {
		const raw = data?.stats?.[key];
		const value =
			raw === undefined || raw.trim() === '' ? undefined : coerceValue(raw);
		if (config.derived === undefined) return { value, reading: value ?? null };
		// An empty value is a blank, not a broken formula — the state that
		// matters most, since a fresh character opens one.
		if (needsValue && (raw ?? '').trim() === '') {
			return { value, reading: null };
		}
		const source = bandRows(
			config,
			views,
			(view) => storedCells(data, view),
			() => ({ value: undefined, reading: null }),
			key,
		);
		const reading = resolve(
			'derived',
			{ value: raw ?? '' },
			`${config.id}.${key}`,
			true,
			source,
		);
		return { value, reading };
	};
}

/**
 * One stat's band head: its name, its stored value, and its reading.
 *
 * `cardLayout` switches both the chrome and the order. The shared table's
 * band head is a `<tr>` spanning every column, so the score and the reading
 * sit in their own sub-group beside the name (the comment below stays: it is
 * this branch's own reason, not a fact about band heads in general). Card
 * layout instead draws the stat as an actual `.sheetsmith-card` — the same
 * class Card set's own cards wear — and inside one of those a value slot at
 * `width: 100%` is exactly the pill treatment `.sheetsmith-card-has-derived`
 * already gives it, so this branch reuses that CSS by building the same DOM
 * shape rather than inventing a second copy of the pill: name, then the
 * reading, then the value, `card-face.ts`'s own creation order.
 */
function drawBandHead(
	parent: HTMLElement,
	config: RosterConfig,
	stat: RosterStat,
	stored: string,
	signed: boolean,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
	status: HTMLElement,
	rowsOf: () => RowsSource,
	cardLayout: boolean,
): void {
	const key = (stat.key ?? '').trim();
	const name = (stat.name ?? '').trim() || key;
	const published = `${config.id}.${key}`;

	/*
	 * The score at rest, worked out once for both its field and the reading:
	 * whether the field carries the stat's name decides whether the reading
	 * may (`docs/features/character-forms.md`, "Where a decoration lands",
	 * Roster), and a card draws the reading first, `card-face.ts`'s order, so
	 * the answer has to exist before either is drawn. Null where no field is.
	 */
	const score = config.hideValue === true ? null : scoreAtRest(config, stored, published, context);
	const scoreNamed = score?.differs === true;

	if (cardLayout) {
		parent.classList.add('sheetsmith-card');
		parent.classList.toggle('sheetsmith-card-has-derived', config.derived !== undefined);

		const label = parent.createDiv('sheetsmith-component-label sheetsmith-card-label');
		label.textContent = name;
		revealWhenTruncated(label);

		const reading =
			config.derived === undefined
				? null
				: drawDerivedReading(parent, config, stored, published, signed, context, rowsOf, {
						scoreNamed,
						tagBox: parent,
					});
		if (score !== null) {
			const value = parent.createDiv('sheetsmith-card-value');
			drawValueField(value, parent, config, key, name, stored, published, context, status, score, parent);
		}
		// On the stat card's label line, in the corner a Card's own mark takes:
		// this is the card's own DOM shape, so it takes the card's own placement.
		renderNotesAt(parent, context.modifiers, published, 'sheetsmith-card-has-note', {
			shown: reading,
			inRows: false,
		});
		return;
	}

	const inner = parent.createDiv('sheetsmith-roster-band-inner');

	/*
	 * **What carries the tag for the band** (`TAG_BOX_ATTRIBUTE`,
	 * `docs/features/character-forms.md`, "A Roster's band head"): the band is a
	 * `tr` with no name cell, so a tag needs an element inside it to ride. An
	 * empty first item of the band's flex line, taking no room and stretched to
	 * the line's height (`sheet.css`), so its box is the whole band while the
	 * score and the reading sit beside the name, and the name's line alone once
	 * they wrap under it — which is a fact of the layout, not of any width,
	 * and so the one thing that can say which line the tag rides. Handed to the
	 * score and the reading alike, so it is stamped whichever names the band;
	 * drawn on every band, so nothing moves when a form turns on.
	 */
	const tagLine = inner.createDiv('sheetsmith-roster-band-tag-line');
	inner.createDiv({ cls: 'sheetsmith-group-heading', text: name });

	// The score and the reading share one sub-group, centred on each other
	// rather than on the whole band head: `.sheetsmith-card-input` only
	// visibly centres when it is `width: 100%`, which is true inside an
	// ordinary Card and false here, where the score and the reading are
	// `flex: 0 0 auto` so they can sit beside the name.
	const valueGroup = inner.createDiv('sheetsmith-roster-band-value');
	if (score !== null) {
		drawValueField(valueGroup, inner, config, key, name, stored, published, context, status, score, tagLine);
	}
	const reading =
		config.derived === undefined
			? null
			: drawDerivedReading(valueGroup, config, stored, published, signed, context, rowsOf, {
					scoreNamed,
					tagBox: tagLine,
				});
	// At the band head's inline end, after the reading.
	renderNotesAt(inner, context.modifiers, published, 'sheetsmith-roster-band-has-note', {
		shown: reading,
		inRows: false,
	});
}

/**
 * The score as its field shows it at rest, and whether that is not what the
 * note stores, which is when the field is marked modified.
 *
 * Folds a reading that is only a respelling ("15.0" against "15") onto
 * `stored` itself, exactly as a Card's own value field does
 * (`effective-value.ts`'s `sameNumber`) — so a stat whose modifiers push
 * nothing does not read as modified over its own spelling.
 */
function scoreAtRest(
	config: RosterConfig,
	stored: string,
	published: string,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
): { atRest: string; differs: boolean } {
	const shown = effectiveReading(config.effective, stored, published, context.resolveField);
	const atRest = shown !== undefined && !sameNumber(shown, stored) ? shown : stored;
	return { atRest, differs: atRest !== stored };
}

/** The score's own field, wherever the band head's two layouts put it. */
function drawValueField(
	valueGroup: HTMLElement,
	inner: HTMLElement,
	config: RosterConfig,
	key: string,
	name: string,
	stored: string,
	published: string,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
	status: HTMLElement,
	/** `scoreAtRest`'s answer, which the band head also hands the reading. */
	score: { atRest: string; differs: boolean },
	/** What carries the tag for the score's box: the stat's card, or the band's tag line in the table. */
	tagBox: HTMLElement,
): void {
	const field = valueGroup.createEl('input', { cls: 'sheetsmith-card-input' });
	field.type = 'text';
	// The full keyboard: a stat holds a number of any sign or a word, and iOS's
	// `numeric` keypad has digits alone (`docs/UI.md` §7).
	field.inputMode = 'text';
	const { atRest, differs } = score;
	field.value = atRest;

	/*
	 * Marked on `differs` alone — a Card's own value field's rule — not on
	 * whether anything is currently pushed: `effective` exists to read
	 * modifiers, so a number that moved off the stored one moved because
	 * of them.
	 */
	const bothNumbers = differs ? `${atRest} with modifiers, ${stored} stored` : null;
	if (bothNumbers !== null) {
		/*
		 * **In the card layout the score's box is its pill, never the card**: a
		 * Roster card holds a score, a reading and rows that each move on their
		 * own, so a form tinting the whole card hid a tinted row inside it. The
		 * pill is `.sheetsmith-card-value`, the field's own wrapper; in the
		 * table layout the same lookup finds the band's `tr`, whose tag line
		 * carries the tag (`drawBandHead`). **The card carries
		 * the tag** (`TAG_BOX_ATTRIBUTE`): the pill is about 4em of score with
		 * 2px of bottom padding, narrower than the tag's 12ch and without the
		 * room every card keeps under its last row, so on the pill the tag
		 * would cover the score and, hanging below, the card's first row.
		 */
		stampModifiedHost(field, published, field.closest<HTMLElement>('.sheetsmith-card-value, tr'), tagBox);
		field.setAttribute('title', bothNumbers);
	}
	field.setAttribute(
		'aria-label',
		bothNumbers === null ? `${name} value` : `${name} value, ${bothNumbers}`,
	);

	/*
	 * The breakdown, for a reader with no pointer. Independent of the mark
	 * above: unlike a Card, a stat may declare `effective` with no
	 * `derived` at all, so there is no headline number to share a twin
	 * with — this field owns its own.
	 */
	const atRestNumber = Number(atRest);
	const account = modifierAccount(
		context.modifiers?.breakdown(published),
		atRest.trim() !== '' && Number.isFinite(atRestNumber) ? atRestNumber : null,
	);
	// The whole account, where any of it is arithmetic: a note-only stat's words
	// reach a reader through its note mark's own twin instead.
	const pushed = account.arithmetic ? account.text : null;
	if (pushed !== null) {
		const twin = inner.createDiv('sheetsmith-sr-only');
		twin.id = `sheetsmith-roster-breakdown-${config.id}-${key}`;
		twin.textContent = pushed;
		field.setAttribute('aria-describedby', twin.id);
	}

	/*
	 * Its own notice rather than the row's, on `passport.ts`'s own reasoning:
	 * one host per message, remembering which element to remove.
	 */
	let notice: HTMLElement | null = null;
	const showRefusal = (message: string | null): void => {
		notice?.remove();
		notice = null;
		if (message === null) return;
		notice = createDiv({ cls: 'sheetsmith-error', text: message });
		field.after(notice);
		status.textContent = message;
	};
	bindEditable(field, {
		initial: stored,
		step: true,
		// Constraint 2 on the write side: a stat's value lives in this
		// section's `sheet` fence, and Obsidian indexes no link inside one.
		refuse: (next) =>
			fencedLinkRefusal(next, {
				subject: "A stat's value",
				instead:
					'Type the plain number or word here, and put the link in a Rich text block or a table cell, which store markdown.',
			}),
		onRefusal: showRefusal,
		announceCommit: (next) => {
			status.textContent = next === '' ? `${name} cleared` : `${name} ${next}`;
		},
		announceRestore: (restored) => {
			status.textContent =
				restored === '' ? `${name} restored to empty` : `${name} restored to ${restored}`;
		},
		onCommit: (next) => context.onChange({ stats: { [key]: next } }),
	});
	// Bound after `bindEditable`, so its own blur (which commits) runs
	// first: this is the swap back to the effective reading for the
	// *other* blur, a reader who focused the field and changed nothing.
	if (differs) {
		field.addEventListener('focus', () => {
			field.value = stored;
		});
		field.addEventListener('blur', () => {
			if (field.value === stored) field.value = atRest;
		});
	}
}

/** The stat's computed reading, wherever the band head's two layouts put it. */
function drawDerivedReading(
	parent: HTMLElement,
	config: RosterConfig,
	stored: string,
	published: string,
	signed: boolean,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
	rowsOf: () => RowsSource,
	beside: {
		/** Whether the score's field carries the stat's published name: it moved off the note. */
		scoreNamed: boolean;
		/** What carries the tag where the reading names its box: the stat's card, or the band's tag line. */
		tagBox: HTMLElement;
	},
): number | null {
	const derivedEl = parent.createDiv('sheetsmith-card-derived');
	// An empty value is a blank, not a broken formula (`card.ts`'s own
	// `needsValue`, one component over) — the state that matters most,
	// since a fresh character opens one. A `derived` reading only `self`
	// or another component resolves regardless of what this stat holds.
	const needsValue = config.derived !== undefined && referencesName(config.derived, 'value');
	const blank = needsValue && stored.trim() === '';
	const resolved = blank
		? null
		: context.resolveField('derived', { value: stored }, published, false, rowsOf());
	derivedEl.textContent = blank ? '—' : formatComputed(resolved, signed);
	derivedEl.classList.toggle('sheetsmith-table-unresolved', !blank && resolved === null);
	if (!blank && resolved === null) {
		derivedEl.setAttribute(
			'title',
			context.explainField?.('derived', { value: stored }, published) ??
				'The formula did not resolve.',
		);
	}
	const account = modifierAccount(
		context.modifiers?.breakdown(published),
		typeof resolved === 'number' ? resolved : null,
	);
	// The underline follows the arithmetic alone, and the press opens the whole
	// account, so where the stat also has a note mark the two open one text.
	const pushed = account.arithmetic ? account.text : null;
	if (pushed !== null) {
		/*
		 * **Where the score carries the stat's name the reading is marked and
		 * named nowhere**, so the tint finds the score's pill and never this:
		 * the reading moved through its formula over the score, which is what
		 * a form set ("The tint marks what a form sets"). Where the score
		 * carries no name — a layout with no `effective`, or a hidden score —
		 * the reading is all that moved and names the card, which the tint
		 * then takes whole. Deliberately so: a box for the reading alone would
		 * have to hold it and the pill, and no element does (the smallest
		 * version, `docs/features/character-forms.md`).
		 */
		if (beside.scoreNamed) stampModifiedHost(derivedEl, undefined);
		else
			stampModifiedHost(
				derivedEl,
				published,
				derivedEl.closest<HTMLElement>('.sheetsmith-card, tr'),
				beside.tagBox,
			);
		derivedEl.addEventListener('click', () => showPopover(derivedEl, pushed));
		derivedEl.createDiv({ cls: 'sheetsmith-sr-only', text: pushed });
	}
	return typeof resolved === 'number' ? resolved : null;
}

/** One row under a band, on the same drawing rules as `table.ts`'s cells. */
function drawRow(
	body: HTMLElement,
	config: RosterConfig,
	data: RosterData | null,
	view: RowView,
	order: readonly (number | null)[],
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
	status: HTMLElement,
	statReading: (key: string) => { value: FieldValue | undefined; reading: FieldValue | null },
): HTMLTableRowElement {
	const columns = config.columns ?? [];
	const stored = view.at === null ? {} : (data?.rows?.[view.at]?.cells ?? {});
	const tr = body.createEl('tr');
	const drafts = new Map<string, string>();
	const cellText = (column: RosterColumn): string | undefined =>
		drafts.get(column.key) ?? stored[column.key.toLowerCase()];
	/** This row's addressable name and the sheet's reader, Table's pair. */
	const named = rowName(config, view);
	const readState = context.readState;
	const states =
		named === undefined || readState === undefined ? undefined : { name: named, read: readState };
	/** Why a level or flag on this row was refused, by column key. */
	const refusals = new Map<string, string>();
	const scopeNow = (): Record<string, FieldValue> =>
		rowScope(config, view, cellText, statReading, states, refusals);

	const computed: { column: RosterColumn; el: HTMLElement; index: number }[] = [];
	/*
	 * **One door per row, at the row's end** (`docs/features/non-number-modifiers.md`,
	 * "One door per row"): every ring on the row a modifier set, with the notes at
	 * its own name, is gathered here as it is drawn, and each computed cell's
	 * account beside it, so the door drawn once the row is complete carries them
	 * all. A row with no such ring draws its computed cells' note marks where
	 * they were.
	 */
	const rowStates: RowState[] = [];
	const rowAccounts: RowAccount[] = [];
	const doc = tr.ownerDocument;
	const winView = doc.defaultView;
	let pending: number | undefined;

	const recompute = (settled: boolean) => {
		if (computed.length === 0) return;
		if (pending !== undefined) {
			winView?.clearTimeout(pending);
			pending = undefined;
		}
		const scope = scopeNow();
		const results = computed.map(({ column, index }) => {
			if (column.formula === undefined) return null;
			return context.resolveField(
				`columns.${index}.formula`,
				scope,
				publishedNameFor(config, column, view),
			);
		});
		const paint = () => {
			computed.forEach(({ column, el, index }, i) => {
				if (column.formula === undefined) {
					el.textContent = '—';
					return;
				}
				const value = results[i] ?? null;
				el.textContent = formatComputed(value, column.signed === true);
				el.classList.toggle('sheetsmith-table-unresolved', value === null);
				el.setAttribute(
					'title',
					value === null
						? refusalFirst(
								refusals,
								column.formula,
								() =>
									context.explainField?.(
										`columns.${index}.formula`,
										scope,
										publishedNameFor(config, column, view),
									) ?? 'The formula did not resolve.',
							)
						: (column.formula ?? ''),
				);
			});
		};
		if (settled || results.every((value) => value !== null)) {
			paint();
			return;
		}
		pending = winView?.setTimeout(() => {
			pending = undefined;
			paint();
		}, UNRESOLVED_DELAY);
	};

	const renderCell = (index: number) => {
		const column = columns[index] as RosterColumn;
		const type = typeOf(column);
		const td = tr.createEl('td');
		td.classList.add(`sheetsmith-table-${type}`);
		const raw = stored[column.key.toLowerCase()] ?? '';
		const label = `${rowLabel(view.row.label)} ${column.name ?? column.key}`;

		if (type === 'computed') {
			const cell = td.createDiv('sheetsmith-table-value');
			const name = publishedNameFor(config, column, view);
			const shown = name === undefined || column.formula === undefined
				? null
				: rowValues(config, view, cellText, statReading, context.resolveField, readState).values[
						column.key
					];
			const account =
				name === undefined || column.formula === undefined
					? null
					: modifierAccount(
							context.modifiers?.breakdown(name),
							typeof shown === 'number' ? shown : null,
							true,
						);
			// Table's computed cell exactly: the press opens the whole account,
			// the underline and its twin follow the arithmetic, and the notes have
			// their own mark after the number.
			const pushed = account?.text ?? null;
			if (account?.arithmetic === true && pushed !== null) {
				stampModifiedHost(cell, name, cell.closest('tr'));
				cell.createSpan({ cls: 'sheetsmith-sr-only', text: pushed });
			}
			rowAccounts.push({ td, account, heading: column.name ?? column.key });
			if (column.formula !== undefined) {
				cell.classList.add('sheetsmith-table-askable');
				cell.addEventListener('click', () => {
					const said = cell.getAttribute('title');
					if (said === null) {
						if (pushed !== null) showPopover(cell, pushed);
						return;
					}
					showPopover(cell, pushed === null ? said : `${said}\n\n${pushed}`);
				});
			}
			computed.push({ column, el: cell, index });
			return;
		}

		const commit = (next: string) => {
			if (view.at !== null) {
				context.onChange({
					rows: { [view.at]: { cells: { [column.key]: next } } },
				});
				return;
			}
			context.onChange({
				rows: {},
				added: [{ name: view.row.label, cells: { [column.key]: next } }],
			});
		};

		if (type === 'level' || type === 'toggle') {
			const graded = type === 'level';
			const count = graded ? levelCount(column) : 1;
			const initial = graded ? levelOf(column, raw) : isFlagSet(raw) ? 1 : 0;
			const stateOf = (level: number) => (graded ? String(level) : flagText(level > 0));
			/** The draft the row edits, the band's arithmetic, then the note. */
			const store = (level: number) => {
				drafts.set(column.key, stateOf(level));
				recompute(true);
				commit(stateOf(level));
			};

			if (graded && column.input === 'select') {
				// The chevron rides on a wrapper, since a select carries no
				// pseudo-element, and sits inside the select's own field
				// (`docs/UI.md` §9's one chevron): the app draws its own only on
				// `.dropdown`, so a bare select read as a text box.
				const menu = td.createSpan({ cls: 'sheetsmith-table-menu' });
				const select = menu.createEl('select', { cls: 'sheetsmith-table-select' });
				for (let i = 0; i <= count; i++) {
					const option = select.createEl('option', { text: levelName(column, i) });
					option.value = String(i);
				}
				select.value = String(initial);
				select.setAttribute('aria-label', label);
				renderNotesAt(
					td,
					context.modifiers,
					publishedNameFor(config, column, view),
					'sheetsmith-table-has-note',
				);
				// Table's own dead-but-kept guard, for its reason: the spec fenced
				// this branch off, so it keeps the shape it had.
				let shown = initial;
				select.addEventListener('change', () => {
					const next = Number(select.value);
					if (next === shown) return;
					shown = next;
					store(next);
				});
				// Table's face, for its reason (`ui/select-face.ts`).
				drawSelectFace(select);
				return;
			}

			const button = td.createEl('button', { cls: 'sheetsmith-level-ring' });
			button.type = 'button';
			// A ring a modifier set, as on a Table (`state-ring.ts`).
			const set = cellStateRing({
				modifiers: context.modifiers,
				name: named,
				column,
				stored: typedValue(column, raw),
				button,
				announce: (said) => {
					status.textContent = said;
				},
			});
			// Table's cell verbatim, and now literally so: this component's copy
			// of the ARIA, the tooltip and the presses was the fourth spelling of
			// one control (`ring-control.ts`).
			bindRingControl({
				...set.ring,
				button,
				column,
				count,
				graded,
				level: initial,
				name: label,
				/*
				 * Derived for Table's reason, which is this column's reason:
				 * `hideHeading` exists for a ring column (`SPEC` §4.2), so the
				 * literal `true` would be false on exactly the columns where
				 * the name is the thing a reader is missing. The heading stays
				 * rendered for assistive tech; it is the eye that loses it.
				 */
				nameOnScreen: column.hideHeading !== true,
				onSet: store,
			});
			// The door goes at the row's end, so the ring's notes go into its
			// account there; a ring nothing set keeps its own note mark.
			const noteName = publishedNameFor(config, column, view);
			if (set.set !== null) {
				set.stamp(tr);
				rowStates.push({
					set: set.set,
					notes: notesAt(context.modifiers, noteName),
					heading: column.name ?? column.key,
				});
			} else {
				renderNotesAt(td, context.modifiers, noteName, 'sheetsmith-table-has-note');
			}
			return;
		}

		// A number column: the only type left, since text and modifier are
		// not offered here.
		const input = td.createEl('input', { cls: 'sheetsmith-table-input' });
		input.type = 'text';
		input.value = raw;
		input.setAttribute('aria-label', label);
		// The full keyboard, a Table number cell's own reason: a value of any
		// sign or a fraction, neither of which iOS's `numeric` keypad can type
		// (`docs/UI.md` §7).
		input.inputMode = 'text';
		renderNotesAt(
			td,
			context.modifiers,
			publishedNameFor(config, column, view),
			'sheetsmith-table-has-note',
		);
		bindEditable(input, {
			initial: raw,
			step: true,
			min: column.min,
			max: column.max,
			onDraft: () => {
				drafts.set(column.key, input.value.trim());
				recompute(false);
			},
			announceCommit: (next) => {
				status.textContent = next === '' ? `${label} cleared` : `${label} ${next}`;
			},
			announceRestore: (restored) => {
				status.textContent =
					restored === '' ? `${label} restored to empty` : `${label} restored to ${restored}`;
			},
			onCommit: (next) => {
				const bounded = boundedText(next, column);
				if (bounded !== next) {
					input.value = bounded;
					drafts.set(column.key, bounded);
					recompute(true);
					status.textContent = `${label} held to ${bounded}`;
				}
				commit(bounded);
			},
		});
	};

	const renderName = () => {
		const cell = tr.createEl('th', { cls: 'sheetsmith-table-name' });
		cell.setAttribute('scope', 'row');
		// A row's name is static text from the layout, never a character's own
		// — Roster declares no editable row name at all, unlike a Table's
		// character-owned rows — so it needs the display alone and no field
		// to stack it over (`table.ts`'s own declared-row-name branch).
		paintLinkedText(cell, view.row.label, { link: context.link, clipping: CELL_CLIPPING });
	};

	for (const entry of order) {
		if (entry === null) {
			renderName();
			continue;
		}
		renderCell(entry);
	}

	// The row's one door at its end, or its Totals' note marks where no ring
	// on it was set (`finishRowDoor`).
	finishRowDoor(
		lastValueCell(tr),
		modifiersOnName(rowLabel(view.row.label)),
		rowStates,
		rowAccounts,
		'sheetsmith-table-has-note',
	);

	recompute(true);
	return tr;
}

/**
 * `cardLayout`'s own render path (`drawBandHead`'s own comment for the
 * reasoning): each stat as its own card, in one wrapping `.sheetsmith-card-set`
 * — Card set's own chrome, borrowed rather than invented — holding the band
 * head and then, where the stat has any, a small table of its own rows.
 * Additive over `renderShared`: the same `views`, the same `statReading`, the
 * same `drawRow` per row, just gathered under a card per stat instead of one
 * shared `<table>`.
 */
function renderCards(
	container: HTMLElement,
	config: RosterConfig,
	data: RosterData | null,
	context: Parameters<ComponentDefinition<RosterConfig, RosterData>['render']>[3],
): void {
	const order = columnOrder(config);
	const stats = statList(config);
	const noteNames = rowNames(data);
	const views = rowViews(config, noteNames);

	const status = container.createDiv('sheetsmith-sr-only');
	status.setAttribute('aria-live', 'polite');

	if (stats.length === 0) {
		container.createDiv({
			cls: 'sheetsmith-table-empty',
			text: 'No stats yet. Add one to this component in the layout.',
		});
		return;
	}

	const signed = config.signed === true;
	const statReading = statReadingFor(config, data, views, context.resolveField);

	const strip = container.createDiv('sheetsmith-card-set sheetsmith-roster-cards');
	// A wider card floor where the layout can set a level or flag in these
	// cards, so a state door has room whether or not a form is in play.
	if (layoutSetsStateIn(context.modifiers, (name) => name.startsWith(`${config.id}.`))) {
		strip.classList.add(STATE_STRIP_CLASS);
	}

	for (const stat of stats) {
		const key = (stat.key ?? '').trim();
		const stored = data?.stats?.[key] ?? '';
		const rowsOfStat = views.filter((view) => (view.row.stat ?? '').trim() === key);

		const card = strip.createDiv();
		drawBandHead(
			card,
			config,
			stat,
			stored,
			signed,
			context,
			status,
			() =>
				bandRows(
					config,
					views,
					(view) => storedCells(data, view),
					() => ({ value: undefined, reading: null }),
					key,
				),
			true,
		);

		if (rowsOfStat.length === 0) continue;

		const wrapper = card.createDiv('sheetsmith-table-wrapper sheetsmith-roster-card-table');
		keepFocusClearOfPinned(wrapper, '.sheetsmith-table-name');
		const grid = wrapper.createEl('table', { cls: 'sheetsmith-table sheetsmith-roster' });
		if (config.hideColumnHeadings !== true) drawHead(grid, config, order);
		else markHeadless(grid);
		const body = grid.createEl('tbody');
		rowsOfStat.forEach((view, index) => {
			const tr = drawRow(body, config, data, view, order, context, status, statReading);
			// The card carries a row's tag at its bottom corner, opposite the
			// score: the row's name cell is as narrow as the card, and a tag laid
			// over it covered the label (`docs/features/character-forms.md`,
			// "Row first").
			stampRowTagBox(tr, card);
			// Suppressed on the card's own last row: a rule under nothing is
			// against the card's own bottom edge, not a division between two
			// things — the table's own last-row rule, read one level up.
			const last = index === rowsOfStat.length - 1;
			if (view.row.dividerAfter === true && !last) {
				tr.classList.add('sheetsmith-roster-row-divider');
			}
		});
		reserveNoteSlots(grid, [STATE_DOOR_CLASS]);
	}
}

/**
 * What one cell holds in a sample, for a column type this component offers.
 *
 * The same vocabulary Table's own `sampleCell` reads (§1's policy tier: two
 * copies of "which value looks plausible for which type" is exactly the
 * drift a shared module exists to avoid — held here as a duplicate rather than
 * shared, since the type it switches over is Table's own narrower set with
 * `modifier` refused before either ever sees it, and a third consumer moves
 * both into one).
 */
function sampleCell(column: RosterColumn, row: number, at: number): string | null {
	switch (typeOf(column)) {
		case 'number':
			return String(sampleNumber(at));
		case 'toggle':
			return flagText(sampleFlag(row));
		case 'level':
			return String(sampleFlag(row) ? Math.max(1, Math.round(levelCount(column) * 0.6)) : 0);
		case 'computed':
			return null;
		default:
			return sampleText(column.name ?? column.key, row);
	}
}
