/*
 * Table — repeatable typed records, whoever owns the rows (SPEC §4.2).
 *
 * The layout declares the rows every character has and the character fills in
 * cells: every character in a system has the same skills, and retyping them per
 * character would be absurd. With `openRows` the character adds rows of their
 * own below them, which is what inventory, attacks, spells and features need,
 * and what a Blades playbook needs on one list at once. Which is which is one
 * rule, `claimRows`, and everything else here follows from it.
 *
 * **It is not two components**, which is what §13's naming question needed
 * settling before the name could be. Openness is a boolean crossed with the rows
 * the layout already declares, so there was only ever one name to choose.
 *
 * **It was called "Skill card" until open rows shipped**, and the rename is worth
 * recording because the old name will be what people search for. The block covers
 * inventory, attacks, spells and features as readily as skills, so a name taken
 * from one of five jobs made the other four unfindable — nobody building an
 * inventory looks for a skill card. "Table" is what every sibling is named for:
 * what the thing is on the page, the way Pool and Track are, rather than a job in
 * some game. Card set made the same move from "Abilities" (§12). What the name
 * does not carry — typed columns, per-row scope, totals — is what `configFields`
 * descriptions are for, exactly as Pool's name says nothing of its buffer.
 *
 * **A row is its position in the note's table, never the text of its first
 * cell.** A markdown table is an ordered list of lines and never promised that
 * cell was unique, so two items called "Dagger" are two rows. Position is safe
 * to use because nothing outside this component ever sees it: no formula can
 * name a row, and a total is what an open list publishes instead.
 *
 * This is the first component on the markdown storage path, because a cell
 * may hold a wikilink and Obsidian does not index links inside a code fence
 * (CLAUDE.md 2). Computed columns are never written to the note: they are
 * derived, and a stored copy of a derived value is a stale copy waiting to
 * happen.
 */

import { setIcon } from 'obsidian';
import { isName, roundSum } from '../formula/expression';
import { entryLabel } from '../formula/name-label';
import { cellParts, spellParts, storedParts } from '../parse/modifier-cell';
import { claimRows as sharedClaimRows, RowClaims } from '../parse/row-claims';
import { MarkdownTable, readTable, writeTable } from '../parse/table';
import { displayText, hasLink } from '../parse/wikilink';
import { ColumnType, PUBLISHABLE_TYPES, TOTALLED_TYPES } from './column-types';
import { boundedText, formatComputed, typedValue, typeOf } from './typed-value';
import { columnUnread, unreadNames } from './unread-names';
import {
	CompareMark,
	ComponentConfig,
	ComponentDefinition,
	FieldResolver,
	FieldValue,
	ModifierPush,
	ModifierSource,
	ReadResult,
	ResetColumn,
	ResetResult,
	RowsSource,
	RowValues,
	ScopeEntry,
	ScopeValues,
	showsOwnLabel,
	SortKey,
	StateReader,
	UnnamedMember,
} from '../types';
import { bindEditable, UNRESOLVED_DELAY } from '../interaction/editable';
import { markWriteOnly } from '../interaction/write-only';
import { armRegister, bindArmToConfirm } from '../interaction/arm-to-confirm';
import { levelCount, levelName, levelOf, parseLevel } from './level-ring';
import { paintLinkedText } from './linked-text';
import { mergeAddedParts } from './compare-merge';
import { stampCompareName, stampComparePart, stampFrame } from './compare-part';
import {
	stampModifiedHost,
	applying,
	modifierAccount,
	modifiersOnName,
	modifierRowName,
	modifierRowText,
	rowModifiers,
} from './modifier-breakdown';
import {
	ModifierFormState,
	modifierFormState,
	renderModifierForm,
} from './modifier-form';
import {
	sampleFlag,
	sampleNumber,
	samplePart,
	sampleSeed,
	sampleText,
} from './sample-values';
import { notesAt, renderNotesAt, reserveNoteSlots } from './note-mark';
import { bindRingControl } from './ring-control';
import {
	cellStateRing,
	finishRowDoor,
	lastValueCell,
	RowAccount,
	RowState,
	STATE_DOOR_CLASS,
	stampRowEnd,
} from './state-ring';
import { columnState, overlayRowStates, refusalFirst, rowStateShapes, stateColumn } from './row-states';
import { flagText } from './stored-flag';
import { orderEntries, EntryReading, withHeldLast } from '../parse/entry-order';
import { computedReading, isSortable, storedReading, textReading } from './sort-reading';
import {
	drawSortControl,
	SortColumn,
	SortControl,
	sortDescriptionId,
	sortSentence,
	validSortKeys,
} from './sort-control';
import { heldKeyOf, holdEntry } from '../interaction/entry-hold';
import { armMove, movedSentence, sayCarried, sayPlacement } from '../interaction/placement-notice';
import { FOCUS_KEY_ATTRIBUTE, stampFocusKey } from '../ui/focus-key';
import { moveKeepingFocus } from '../ui/move-keeping-focus';
import {
	groupsFault,
	memberGroupsFault,
	memberSlot,
	membership,
	ownGroups,
	rowGroups,
	unnamedMember,
	withGroups,
} from './member-groups';
import {
	AnchoredPanel,
	anchoredPanelHolding,
	focusFirstControl,
	openAnchoredPanelKey,
	reanchorAnchoredPanel,
	showAnchoredPanel,
} from '../ui/anchored-panel';
import { TEXT } from '../en';
import { element } from '../ui/element';
import { drawSelectFace } from '../ui/select-face';
import { showPopover } from '../ui/popover';
import { keepFocusClearOfPinned } from '../ui/pinned-column-focus';
import { revealWhenTruncated } from '../ui/truncation';
import { flagWhileFocused } from '../interaction/field-focus-flag';
import { spellcheckWhileFocused } from '../ui/spellcheck';

export interface TableColumn {
	/** Header text in the note, and the name a formula reads the cell by. */
	key: string;
	/** Column heading on the sheet, when it should differ from the key. */
	name?: string;
	/**
	 * Leave the heading off the sheet. For the column whose control names
	 * itself — a proficiency ring, an equipped box — where the word is wider
	 * than the thing it labels. The heading is still there for assistive
	 * tech, so hiding it costs a screen reader nothing.
	 */
	hideHeading?: boolean;
	/** Defaults to text. */
	type?: ColumnType;
	/** For a computed column: the expression, evaluated in the row's scope. */
	formula?: string;
	/**
	 * Bounds for a number column, applied to typing and arrow steps alike.
	 * For a level column, `max` is its highest level; `min` is always 0,
	 * because "none" is a state every level column needs.
	 */
	min?: number;
	max?: number;
	/**
	 * Names for a level column's states, from none upwards: ["Untrained",
	 * "Proficient", "Expertise"]. Naming them sets how many there are, so
	 * `max` is only needed for a column whose levels have no names worth
	 * writing. A named level reads as itself on the sheet and to a screen
	 * reader, rather than as the number it happens to be stored as.
	 *
	 * A name may also say what its ring shows, after a colon: "Proficient:"
	 * for a fill carrying no letter, "Proficient:★" for a mark of the
	 * author's own. See level-ring.ts, which owns the rule.
	 */
	levels?: string[];
	/** How a level column is edited. Defaults to cycling on click. */
	input?: 'cycle' | 'select';
	/**
	 * Render a text column as a gloss on the row rather than as data beside
	 * it: a size down, tracked, and faint, the way an abbreviation sits under
	 * a card's name. For the column that qualifies the row — a skill's
	 * ability, an item's source — where equal weight has the eye reading two
	 * things per row when only one of them is what the row is. Opt-in, because
	 * muted user data otherwise reads as disabled.
	 */
	secondary?: boolean;
	/** Prefix a non-negative computed number with "+". Defaults to false. */
	signed?: boolean;
	/**
	 * Sum this column under the table and publish the sum as
	 * `<component id>.<column key>`, so a formula elsewhere can read it. The one
	 * thing an open list can publish, because an aggregate needs no row name —
	 * and it is what an encumbrance rule is made of.
	 */
	total?: boolean;
	/**
	 * Give every declared row carrying a `key` a name of its own, answering
	 * with this column's cell on that row: `skills.perception` is the Total
	 * column's value on the Perception row.
	 *
	 * The column asks and the row carries the name, which is the way round
	 * `total` already has it: which value on a row is worth publishing is a
	 * property of the column, stated once, not a property repeated on eighteen
	 * rows. At most one column per card, because `<id>.<key>` is two segments
	 * and the row is already the second.
	 */
	publish?: boolean;
}

export interface TableRow {
	/**
	 * The row's name, and what it claims: the first note row spelling this,
	 * case-insensitively. See claimRows.
	 */
	label: string;
	/**
	 * The author's tight form of the row's label, as typed (`docs/features/published-name-labels.md`).
	 * Display text only, and never derived: absent, a tight surface draws the name whole.
	 */
	short?: string;
	/**
	 * The name a formula reads this row's published value by, as
	 * `<component id>.<key>`. Only meaningful with a published column, and
	 * opt-in rather than derived from the label: a skills card must not claim
	 * eighteen sheet-wide names nobody asked for, and slugifying "Sleight of
	 * Hand" is a question with no answer worth guessing at.
	 */
	key?: string;
	/**
	 * Named expressions available to this row's computed columns. This is
	 * what lets one formula serve every row of a skill list: the column says
	 * `ability + Training * prof`, and the row says which ability it means.
	 */
	values?: Record<string, string>;
	/**
	 * More modifier groups this row is in, beside the table's own `groups`
	 * (`docs/features/table-row-modifier-target.md` D4). Adds to the default and
	 * never replaces it.
	 */
	groups?: string[];
	/**
	 * `false` takes the row out of the table's `groups`, leaving only its own.
	 * Absent is `true`, the one way a row leaves the default (ruling 3).
	 */
	inheritGroups?: boolean;
}

export interface TableConfig extends ComponentConfig {
	type: 'table';
	/** Heading of the column holding row names. Defaults to "Name". */
	rowHeader?: string;
	/**
	 * Where the name column is drawn among the others, 0 being first. A skill
	 * list puts its proficiency mark before the skill, the way it sits on
	 * paper. Display only: the name stays the note's first column, because the
	 * file has to say which row it is before it says anything else about it.
	 */
	namePosition?: number;
	rows?: TableRow[];
	columns?: TableColumn[];
	/**
	 * Let the character add rows of their own under the declared ones, and
	 * rename and delete the rows they added. What inventory, attacks, spells and
	 * features need, and what a Blades playbook needs on one list at once: the
	 * printed gear is declared, the invented gear is theirs, and both are the
	 * same list.
	 */
	openRows?: boolean;
	/**
	 * The modifier groups every row is in, a character's own included (D4). A
	 * row's published value is what a group reaches, so without a published
	 * column these reach nothing, which the editor says.
	 */
	groups?: string[];
	hideLabel?: boolean;
}

export interface TableRowData {
	/** The first cell's text, with the note's `\|` read back as `|`. */
	name: string;
	/** Stored cells, keyed by column key; read lowercases them as the note's
	 * headers arrive, and write matches the layout's spelling either way. */
	cells: Record<string, string>;
}

export interface TableData {
	/**
	 * Rows by their position in the note's table, 0 first. Read fills every
	 * position; an edit reports only the positions it touched, so a commit
	 * racing a rebuild cannot write back a stale sibling.
	 *
	 * **Position, not the row's name.** A markdown table is an ordered list of
	 * lines and never promised the first cell was unique: two items called
	 * "Dagger" are two rows, and keyed by name the second was unreachable and
	 * then overwritten by the first's next edit. Position is safe here because
	 * nothing outside this component ever sees it — no formula can name a row
	 * (SPEC §13) — so the renumbering that broke Roll20's macros cannot arise.
	 * An index is valid for the render it came from, and every write changes the
	 * file and is followed by a fresh read.
	 */
	rows: Record<number, Partial<TableRowData>>;
	/** Rows to append to the note, in order. */
	added?: TableRowData[];
	/** Positions to remove, as read. */
	removed?: readonly number[];
}

const DEFAULT_ROW_HEADER = 'Name';

/**
 * How long a corrected field stays tinted. Long enough to be caught by eyes
 * already moving on — the correction happens on blur, which is the moment the
 * user has decided they are done with the cell.
 */
const CORRECTION_FLASH = 1200;

/**
 * The delete control's mark, and the same mark armed or not.
 *
 * **A trash icon rather than a glyph**, which is the one place this card reaches
 * for Obsidian's icon set. The plugin's other three delete controls are trash
 * icons — in the layout editor, for removing a component, a column, a reset — and
 * the verb here is the same verb. An `×` was the first answer and reads as
 * dismiss, clear, or close: the wrong word for the only irreversible control a
 * component offers, and it asked the arming to carry a meaning the mark should
 * have carried at rest.
 *
 * Pool's row of `− ± +` argues the other way for itself and that argument does not
 * reach here: those three are one set read at a glance, where a Lucide icon among
 * them would be a different kind of mark. This control's neighbours are a level
 * ring and its cells, no set at all.
 *
 * **The mark does not change when armed**, and that part of the original argument
 * still holds: the column is as narrow as its content, so a control that
 * relabelled or redrew itself in place would widen the column and move the table
 * under the finger already resting on it — the mistake Pool's amount panel was
 * reversed over. Arming shows as a tint on the control and on its row, and names
 * the row in the accessible name, the tooltip and the announcement.
 */
const REMOVE_ICON = 'trash';

/**
 * What a row with no name is called, wherever something has to name one.
 *
 * Open rows make a nameless row ordinary rather than exceptional: the add
 * control writes one deliberately, for the user to fill in. It needs one name in
 * every place, and had three — a cell announced " Qty", with a leading space and
 * no row in it at all, while the delete control said "this row" and a total said
 * "A row with no name". A reader hearing the cell and the control has to be able
 * to tell they are the same row.
 */
const UNNAMED_ROW = 'Unnamed row';

/**
 * What clipping means in a cell, for the shared linked-text painter.
 *
 * A cell is one line in a row whose height its neighbours already agreed, so it
 * clips — and the class name stays here rather than in the painter, which is
 * PATTERNS §1's rule: a module beside the components must not name a table. A
 * caller whose box wraps, such as a Rich text block, passes none of this.
 */
const CELL_CLIPPING = {
	soleLinkClass: 'sheetsmith-table-link-only',
	reveal: revealWhenTruncated,
};

/**
 * What a row is called, for anything that has to say which row it means.
 *
 * As a reader sees it, never as the file spells it. A cell may hold a wikilink,
 * and the three things that name a row — a cell's accessible name, the delete
 * control's, and the row a total could not read — were saying
 * "[[Sunblade|sword]]" for a row the sheet displays as "sword". For a screen
 * reader that is the file's syntax read aloud, and on the delete control it is
 * the whole of the arm-then-commit argument undone: the accessible name is the
 * only naming there is, and it named nothing a listener could recognise.
 */
function rowLabel(label: string): string {
	const named = displayText(label).trim();
	return named === '' ? UNNAMED_ROW : named;
}

/**
 * Shared with Record set through `typed-value.ts`, so the default cannot drift.
 *
 * A private copy here is the one drift `column-types.ts`'s header calls the
 * worst of the three: "two answers to 'which is first' turn every numeric column
 * in every layout into a text column, silently."
 */
const columnType = typeOf;

/*
 * The compare keys of a column and a declared row: what `compare` names an
 * added one by and what `render` stamps it with, spelled once so the two
 * cannot drift and leave a mark with no box to land on (snapshot-compare.md).
 */
function columnPartKey(column: TableColumn): string {
	return column.key.toLowerCase();
}
function rowPartKey(row: TableRow): string {
	return (row.label ?? '').trim().toLowerCase();
}

/** Columns whose values live in the note. Computed ones are never stored. */
function storedColumns(config: TableConfig): TableColumn[] {
	return (config.columns ?? []).filter(
		(column) => columnType(column) !== 'computed',
	);
}

/** The note's header row: the row-name column, then every stored column. */
function headers(config: TableConfig): string[] {
	return [
		(config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER,
		...storedColumns(config).map((column) => column.key),
	];
}

/**
 * This card's own reading of the shared claim rule: the note's rows against
 * the layout's declared labels, in declared order. `parse/row-claims.ts` owns
 * the rule itself; a second component declaring rows calls the same function
 * over its own stored names, so the two cannot drift about which line a
 * declared row is (`docs/PATTERNS.md` §1).
 */
function claimRows(config: TableConfig, names: readonly string[]): RowClaims {
	return sharedClaimRows(
		(config.rows ?? []).map((row) => row.label ?? ''),
		names,
	);
}

/** One row as the card draws it, whoever owns it. */
interface RowView {
	/** What the name cell reads. */
	label: string;
	/** The declared row this came from, where the layout declared one. */
	row?: TableRow;
	/** Its position in the config's `rows`, for the row's own expressions. */
	declared: number | null;
	/** Its position in the note's table, or null where the note has no row. */
	at: number | null;
	/** Whether the character owns the row: theirs to rename and to delete. */
	owned: boolean;
	/**
	 * Its place in the order the card draws its rows, declared first and then
	 * the character's own: what an unnamed member's slot is keyed by (D5).
	 */
	position: number;
}

/**
 * The row **Add row** drew, which the note does not hold yet. Render-local:
 * one render's DOM is the only place it lives.
 */
interface Draft {
	/** The row the card drew for it, last among the rows, once drawn. */
	tr: HTMLElement | null;
	/**
	 * The note position its write lands at: the table's row count, or, where
	 * the section holds no table yet, the count of declared rows `write` seeds
	 * ahead of it.
	 */
	at: number;
	/** Whether a commit has written it, after which it is a row on its way in. */
	written: boolean;
	/**
	 * Whether it was discarded. Taking a focused field out of the document
	 * blurs it, and a blur commits, so a discard sets this before it removes the
	 * row and the commit that follows writes nothing.
	 */
	discarded: boolean;
	/** Stop listening for focus elsewhere in the document. */
	stopWatching: () => void;
}

/**
 * Row names by note position. Read fills every position, so the gaps this pads
 * out only arise from a delta on its way back in.
 */
function rowNames(data: TableData | null): string[] {
	const rows = data?.rows ?? {};
	const positions = Object.keys(rows).map(Number);
	const count = positions.length === 0 ? 0 : Math.max(...positions) + 1;
	const names: string[] = [];
	for (let index = 0; index < count; index++) {
		names.push(rows[index]?.name ?? '');
	}
	return names;
}

/**
 * Every row the card draws: the declared ones first, in declared order, then
 * the character's own in note order.
 *
 * Declared order is the author's design — a playbook's printed gear is in
 * playbook order — and must not be reshuffled by whatever order a character's
 * file happens to hold. Character rows have no declared order, so the file's
 * order is theirs, and a new row appends at the end: insertion order, which is
 * the one ordering mode nobody has ever filed a bug against.
 *
 * Shared by `render` and by the totals, so the number under a column always
 * counts the rows above it.
 */
function rowViews(config: TableConfig, data: TableData | null): RowView[] {
	const names = rowNames(data);
	const claims = claimRows(config, names);
	const views: RowView[] = (config.rows ?? []).map((row, index) => ({
		label: row.label,
		row,
		declared: index,
		at: claims.declared[index] ?? null,
		owned: false,
		position: index,
	}));
	// A fixed card draws none of the character's own: a row the layout does not
	// declare stays in the note, unrendered and untouched (SPEC §10).
	if (config.openRows === true) {
		for (const at of claims.own) {
			views.push({
				label: names[at] ?? '',
				declared: null,
				at,
				owned: true,
				position: views.length,
			});
		}
	}
	return views;
}

/** A column's total, or the row that stopped it being one. */
type ColumnTotal = { sum: number } | { unreadable: string };

/** This row's text for a column, wherever the caller reads it from. */
type CellReader = (column: TableColumn) => string | undefined;

/**
 * One row as a total sees it: what it is called, and what its cells hold.
 *
 * A reader rather than the cells themselves, because the callers read from
 * different places. Publication has only the note. `render` layers the row's
 * drafts over it, so a total moves while the cell that changed it is still being
 * typed — which is the same reader the row's computed columns already use.
 */
interface TotalRow {
	label: string;
	cell: CellReader;
	/**
	 * How this row reads a level or a flag a modifier may set, where it has a
	 * name a change can address: a total sums what the rest of the sheet reads,
	 * so `total` and `sum()` cannot disagree (D10). Throws a refusal.
	 */
	state?: (column: TableColumn, stored: FieldValue) => FieldValue | undefined;
}

/**
 * The names a row's computed columns resolve against: every stored cell by its
 * column key, then the row's own named expressions layered over them.
 *
 * One helper, because the same names are needed from two places and must not
 * disagree. `render` builds it over the drafts, so a computed cell moves while
 * the value feeding it is still being typed; `scopeValues` builds it over the
 * note, which is what a published name reads. Two copies would be the same
 * class of bug the totals were factored to avoid — a cell and a name computed
 * from different accounts of one row.
 */
function rowScope(
	config: TableConfig,
	declared: number | null,
	cell: CellReader,
	resolve: FieldResolver,
	/**
	 * The row's published name and the sheet's state reader, where the row has a
	 * name a change can address: each `level` and `toggle` cell is then read as
	 * modifiers leave it (`docs/features/non-number-modifiers.md`), so every
	 * reader of the row — its computed cells, its published name, an aggregate
	 * over it, a total — sees one state.
	 */
	states?: { name: string; read: StateReader },
	/**
	 * Where a refused state is recorded and left out of the scope, rather than
	 * thrown: an aggregate's row and a cell on screen take the first, so only an
	 * expression reading that column fails. Absent, the refusal throws, which is
	 * how a published name carries the sentence to the card reading it.
	 */
	refusals?: Map<string, string>,
): Record<string, FieldValue> {
	const scope: Record<string, FieldValue> = {};
	for (const column of config.columns ?? []) {
		if (columnType(column) === 'computed') continue;
		scope[column.key] = typedValue(column, cell(column));
	}
	overlayRowStates(scope, config.columns ?? [], states, refusals);
	const row = declared === null ? undefined : config.rows?.[declared];
	for (const name of Object.keys(row?.values ?? {})) {
		const value = resolve(`rows.${declared}.values.${name}`, scope);
		// A row value that will not resolve publishes nothing, so the column
		// formula reading it fails and says so, rather than computing from a
		// silent zero (SPEC §5).
		if (value !== null) scope[name] = value;
	}
	return scope;
}

/**
 * The sum of a column's own values: a number cell's number, a level cell's
 * level, a toggle's 1 or 0.
 *
 * One rule, and it is the mapping that already feeds a cell to a formula, so
 * "how many are equipped" and "what does this weigh" are the same arithmetic. A
 * blank number cell is 0, which is §4.2's existing rule and the reason an
 * untrained skill still totals.
 *
 * Where a cell holds text in a column that wanted a number there is no sum:
 * reporting the row beats adding up the rest, because a quietly wrong number is
 * worse than a missing one (SPEC §5).
 */
function columnTotal(
	column: TableColumn,
	rows: readonly TotalRow[],
): ColumnTotal {
	let sum = 0;
	for (const view of rows) {
		let value = typedValue(column, view.cell(column));
		if (view.state !== undefined) {
			try {
				value = view.state(column, value) ?? value;
			} catch {
				// A refused state is not a number to add: the row is named, as a
				// row holding prose in a number column is.
				return { unreadable: rowLabel(view.label) };
			}
		}
		if (typeof value === 'boolean') {
			sum += value ? 1 : 0;
		} else if (typeof value === 'number') {
			sum += value;
		} else {
			return { unreadable: rowLabel(view.label) };
		}
	}
	return { sum: roundSum(sum) };
}

/**
 * The name a row publishes, where it publishes one: a declared row carrying a
 * `key` on a table with a published column. The one thing a change can address
 * a row's levels and flags by, so a row with none has no state to set (D3's
 * every-row cut).
 */
function rowName(config: TableConfig, view: RowView): string | undefined {
	if (!(config.columns ?? []).some((column) => column.publish === true)) return undefined;
	const key = (view.row?.key ?? '').trim();
	if (view.declared === null || key === '') return undefined;
	return `${config.id}.${key}`;
}

/**
 * The rows a total sums, each reading its levels and flags through `state`
 * where it has a name a change can address. One helper for publication and
 * for the totals row under the card, so the number under a column and the name
 * a formula reads are one sum.
 */
function stateRows(
	config: TableConfig,
	views: readonly RowView[],
	rows: readonly TotalRow[],
	state: StateReader,
): TotalRow[] {
	return rows.map((row, at) => {
		const view = views[at];
		const name = view === undefined ? undefined : rowName(config, view);
		return name === undefined
			? row
			: { ...row, state: (column, stored) => state(name, stateColumn(column), stored) };
	});
}

/** What the note holds for one row, whatever the card is showing for it. */
function storedCells(data: TableData | null, view: RowView): CellReader {
	return (column) =>
		view.at === null
			? undefined
			: data?.rows[view.at]?.cells?.[column.key.toLowerCase()];
}

/**
 * The name this column's cell on this row publishes, where it publishes one.
 *
 * One reader, because four callers need the same answer and it decides what
 * `mod.self` means: `scopeValues` publishes the cell under it, `scopeRows` and
 * `render` evaluate the same formula, and `scopeModifiers` evaluates a computed
 * amount. A cell and the name it came from disagreeing about which slot they
 * read would put one number under the cursor and a different one into a formula.
 *
 * Undefined where the cell publishes nothing — an unpublished column, a
 * character's own row, a declared row with no key — and `mod.self` is then 0,
 * which is the truth: a row with no name cannot be pushed at.
 */
function publishedName(
	config: TableConfig,
	view: RowView,
	at: number,
): string | undefined {
	if (config.columns?.[at]?.publish !== true) return undefined;
	const key = (view.row?.key ?? '').trim();
	if (view.declared === null || key === '') {
		/*
		 * **A row with no name in some group has a slot of its own**, keyed by its
		 * position (`docs/features/table-row-modifier-target.md` D5): what a group
		 * reaches is this row's published cell, so `mod.self` here reads the slot
		 * and nothing else can. It publishes no name — `scopeValues` lists it as
		 * `unnamed` — so `attacks.Longsword` still fails as an unknown name, and a
		 * row in no group still reads `mod.self` as 0.
		 */
		return viewGroups(config, view).length === 0
			? undefined
			: memberSlot(config.id, view.position);
	}
	return `${config.id}.${key}`;
}

/**
 * The modifier groups one row is in (D4): the table's default and the row's
 * own, and the default alone for a row the character added, which joins
 * through it (ruling 4).
 */
function viewGroups(config: TableConfig, view: RowView): string[] {
	return view.owned ? ownGroups(config.groups) : rowGroups(view.row, config.groups);
}

/**
 * One row as an aggregate reads it: what to call it, and every name on it.
 *
 * Three layers, and the layering is the point. `rowScope` already gives the
 * first two — every stored cell by its column key, then the row's own named
 * expressions — and this adds the computed columns over the top.
 *
 * **Every computed column resolves against the same two layers, never against
 * each other.** That is what the cell on screen does, and the two must not
 * disagree about what a row says: a computed column that could read a second
 * computed column here and not in `render` would put one number under the
 * cursor and a different one into `sum()`.
 *
 * A column that would not resolve is absent rather than zero, exactly as a row
 * value is, so an expression reading it fails and the aggregate names the row.
 */
function rowValues(
	config: TableConfig,
	data: TableData | null,
	view: RowView,
	resolve: FieldResolver,
	/** The sheet's state reader, where the caller has one (`RowsSource`). */
	state?: StateReader,
): RowValues {
	const cell = storedCells(data, view);
	const name = rowName(config, view);
	// A refused state is left out of the row, so an expression reading it fails
	// and the aggregate names the row, where a published name would throw.
	const stored = rowScope(
		config,
		view.declared,
		cell,
		resolve,
		name === undefined || state === undefined ? undefined : { name, read: state },
		new Map(),
	);
	const values: Record<string, FieldValue> = { ...stored };
	(config.columns ?? []).forEach((column, at) => {
		if (columnType(column) !== 'computed') return;
		// The name this cell publishes, so `mod.self` in a computed column means
		// the same slot here as it does in the cell on screen.
		const value = resolve(
			`columns.${at}.formula`,
			stored,
			publishedName(config, view, at),
		);
		if (value !== null) values[column.key] = value;
	});
	const row = view.declared === null ? undefined : config.rows?.[view.declared];
	const declared = [
		...(config.columns ?? []).map((column) => [column.key, columnUnread(column)] as const),
		...Object.keys(row?.values ?? {}).map((own) => [own, null] as const),
	];
	return { label: rowLabel(view.label), values, ...unreadNames(values, declared) };
}

/**
 * Configuration errors that make the table unreadable rather than merely
 * empty. Reported on this component alone, per SPEC §10.
 */
function baseConfigError(config: TableConfig): string | null {
	const columns = config.columns ?? [];
	const seen = new Set<string>();
	/** The column published per row, once one has been met. */
	let published: string | null = null;
	/** Column keys already answering to `<id>.<key>` as a total. */
	const totalled = new Set<string>();
	for (const column of columns) {
		const key = (column.key ?? '').trim();
		if (key === '') return 'Every column needs a key.';
		if (/[|\r\n]/.test(key)) {
			return `The column "${key}" cannot contain a pipe or a line break, because a pipe separates one cell from the next.`;
		}
		if (seen.has(key.toLowerCase())) {
			return `Two columns are both called "${key}".`;
		}
		seen.add(key.toLowerCase());
		/*
		 * **Nothing here refuses a second modifier column, and that is a decision
		 * rather than an omission.** One modifier column is now enough — a cell
		 * holds every modifier its row applies — so a second is redundant, and the
		 * redundancy is *reported in the layout editor* while this component draws
		 * both, pushes from both and refuses neither.
		 *
		 * Refusing would take the whole table down, and `withdrawnNotice` means it
		 * would take every modifier that table's rows apply down with it: a
		 * player's inventory disappearing because a layout has a column too many
		 * is the worst trade available here (§10, Constraint 4). A rule about how a
		 * layout is best written is advice, and advice belongs where the layout is
		 * edited.
		 */
		if (columnType(column) === 'modifier') {
			if (column.total === true) {
				return `The column "${key}" cannot show a total, because a total adds up stored numbers and a modifier cell holds the changes a row applies. Total the column the amounts are in, or turn the total off.`;
			}
			if (column.publish === true) {
				return `The column "${key}" cannot be published per row, because a modifier cell holds the changes a row applies and a formula has nothing to compare those to — the language has no text. Publish a number or computed column instead.`;
			}
		}
		if (column.levels !== undefined && column.levels.length < 2) {
			// The first name is what "none" is called, so a single name
			// describes a column with no level to reach.
			return `The column "${key}" needs at least two level names, starting with the one for none.`;
		}
		if (column.total === true && !isName(key)) {
			// A total is published as `<id>.<key>` (SPEC §5), so a totalled key has
			// to be a name a formula can read. A key is otherwise free to be
			// whatever the note reads well as — "Load cost" is a good column
			// heading and a bad name, and `inventory.Load cost` tokenises as
			// `inventory.Load` followed by a stray `cost`, so the total renders on
			// the card under a name nothing can write.
			//
			// Refused rather than rewritten, where §5 rewrites a hyphenated
			// component id: the id's rewrite is safe because the editor shows the
			// author what their component is called now, and there is nowhere here
			// that could tell them what their column became.
			return `The column "${key}" cannot show a total, because "${config.id}.${key}" is not a name a formula can read. Rename the column using letters, digits and underscores, or turn the total off.`;
		}
		if (column.total === true && !TOTALLED_TYPES.has(columnType(column))) {
			// A total sums what the note stores, over however many rows the
			// character has. A text column has nothing to add up, and a computed
			// column stores nothing to sum — one row's derived value is a value,
			// and a sum of them across a list the character owns is a different
			// question. Stated rather than rendered as a number the sheet then
			// refuses to read: one name meaning "publishable, sometimes" is worse
			// than a refusal that says why.
			return columnType(column) === 'computed'
				? `The column "${key}" cannot show a total, because a total adds up stored cells and a computed column stores none — it works one row out at a time, over as many rows as the character has. Add it up from elsewhere on the sheet with sum(${config.id}, <expression>), total a stored column, or publish a single row's value by giving that row a key.`
				: `The column "${key}" cannot show a total, because a text column has nothing to add up. Make it a number column, or turn the total off.`;
		}
		if (column.publish === true) {
			if (published !== null) {
				// One card, one published column: `<id>.<key>` is two segments
				// and the row is already the second, so a second column would
				// have nowhere to put its own name.
				return `The columns "${published}" and "${key}" are both published per row, and only one can be: a row publishes as "${config.id}.<row key>", and one name cannot mean two cells.`;
			}
			published = key;
			if (!PUBLISHABLE_TYPES.has(columnType(column))) {
				// The one type left out is `text`, and the reason is the link:
				// there is no one value for the name to mean.
				return `The column "${key}" cannot be published per row, because the card shows "sword" where the note holds "[[Sunblade|sword]]", so there is no one value a formula could read. Publish a number, level, toggle or computed column instead.`;
			}
		}
		if (column.total === true) totalled.add(key);
		if (column.levels?.some((entry) => parseLevel(entry).name === '')) {
			// A level with only a glyph has nothing to be called: the name is
			// what a screen reader is given and what a dropdown lists, and a
			// mark on the ring stands for it rather than replacing it.
			return `The column "${key}" has a level with a mark but no name.`;
		}
	}
	// A `groups` that is not a list of names refuses the table (D6).
	const grouped = groupsFault(config.groups) ?? memberGroupsFault(config.rows);
	if (grouped !== null) return grouped;
	const rowHeader = (
		(config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER
	).toLowerCase();
	if (seen.has(rowHeader)) {
		return `A column is called "${config.rowHeader ?? DEFAULT_ROW_HEADER}", which is already the name column's heading.`;
	}
	const labels = new Set<string>();
	/** Row keys already published, against the row that carries each. */
	const keys = new Map<string, string>();
	for (const row of config.rows ?? []) {
		const label = (row.label ?? '').trim();
		if (label === '') return 'Every row needs a name.';
		if (/[|\r\n]/.test(label)) {
			return `The row "${label}" cannot contain a pipe or a line break.`;
		}
		if (labels.has(label)) return `Two rows are both called "${label}".`;
		labels.add(label);

		const key = (row.key ?? '').trim();
		if (key === '') continue;
		if (!isName(key)) {
			// Refused rather than rewritten, on the same argument a totalled
			// column's key is: the editor can tell an author what their
			// component id became, and nothing here could tell them what their
			// row became.
			return `The row "${label}" cannot publish as "${key}", because a row key is a name a formula reads — letters, digits and underscores, not starting with a digit. It is refused rather than rewritten, so rename it or clear it.`;
		}
		if (published === null) {
			return `The row "${label}" publishes as "${key}", but no column is published per row, so the key names no value. Turn on "Publish per row" for the column the name should read, or clear the key.`;
		}
		if (keys.has(key)) {
			return `The rows "${keys.get(key) ?? ''}" and "${label}" both publish as "${key}", and one name cannot mean two rows.`;
		}
		if (totalled.has(key)) {
			return `The row "${label}" publishes as "${key}", which is already the key of a totalled column, so both would answer to "${config.id}.${key}". Rename one of them.`;
		}
		keys.set(key, label);
	}
	return null;
}

/**
 * Configuration errors, with a clause where refusing this card also withdraws
 * modifiers its rows were making elsewhere.
 *
 * **A misconfigured modifier table takes its bonuses down with it, silently.**
 * `scopeModifiers` returns undefined for a card that will not configure — on the
 * same argument `scopeRows` and `scopeValues` do, that filling a slot from a
 * configuration nobody has agreed to yet is a number derived from an error — so
 * every name its rows were changing falls back to `mod.self` of 0, which is a
 * *plausible* number and carries no mark, because nothing was pushed. A reader
 * sees a strength of +2 where it said +5, four cards deriving from it move with
 * it, and no card says why.
 *
 * **This clause is the half that can be said from here, and it is not the whole
 * answer.** What it cannot do is tell those cards. The precise message — "this
 * number is missing its modifiers" — would have to name the values this table's
 * rows were changing, and a card that will not configure has never read a row:
 * `read` refuses on this error before `readTable`, so `data` is null, and an open
 * table declares no rows, so there is no cell to take a definition's name from.
 * The information the message would need is in the data the component refused to
 * read.
 *
 * So the sentence goes where the fix is rather than where the symptom is, which
 * is the honest half: the author is standing in front of this card's error, and
 * the clause tells them that fixing it also brings numbers back elsewhere.
 *
 * Only where this card had something to withdraw: a modifier column, which is
 * `scopeModifiers`' own condition. One column is now the whole condition, where
 * the shipped design needed a target column *and* an amount column.
 */
function configError(config: TableConfig): string | null {
	const error = baseConfigError(config);
	if (error === null) return null;
	const pushing = (config.columns ?? []).some(
		(column) => columnType(column) === 'modifier',
	);
	if (!pushing) return error;
	return `${error} Until this is fixed, the modifiers this table's rows apply are not applied, so the values they change read as though nothing changed them.`;
}

/**
 * What one cell holds in a sample, or null for a column that stores nothing a
 * sample may fill.
 *
 * `row` is which row this is, for everything a reader compares down a column;
 * `at` is which cell it is across the whole table, so two numbers side by side
 * are never the same number — `sampleNumber`'s own sequence does the rest.
 *
 * **A modifier cell is left empty**, which is the one rule here that is about
 * something other than looking plausible: a name in that cell enrols the row in
 * one of the *layout's* definitions, and a layout the author is still building
 * may declare none — so a sample that named one would put a definition problem
 * on screen that the author did not cause (`docs/features/preview-sample-values.md`
 * §2). An empty modifier cell is also an ordinary state: on an inventory, most
 * rows have one.
 */
function sampleCell(
	column: TableColumn,
	row: number,
	at: number,
): string | null {
	switch (columnType(column)) {
		case 'number':
			return String(sampleNumber(at));
		case 'toggle':
			return flagText(sampleFlag(row));
		case 'level':
			// A level column is a flag with a ladder in it, so it answers both
			// rules at once: alternate rows carry a level at all, and the level
			// they carry is partway up rather than at the top.
			return String(sampleFlag(row) ? samplePart(levelCount(column)) : 0);
		// A computed column stores nothing, so it is never offered one — but
		// naming it beside the modifier column says so, rather than letting the
		// default answer for it.
		case 'modifier':
		case 'computed':
			return null;
		default:
			// The heading the reader sees, so a sample says which column it is
			// filling in the author's own word rather than in the note's key.
			return sampleText(column.name ?? column.key, row);
	}
}

/**
 * Column types a reset binding may name (SPEC §6).
 *
 * The two whose cell is a state a trigger has a reading for. Every other type
 * is refused and each for its own reason: a `computed` column stores nothing to
 * write, `text` and `modifier` hold words and neither "full" nor "empty" has a
 * reading over them, and `level` is the one refused on a judgement rather than a
 * shape — a rest restoring proficiency has no reading in any system we can name,
 * and applying `full` to it for uniformity would buy only a case nobody wants.
 * That is `record-set.ts`'s own call for a `level` field.
 *
 * Typed rather than a set of bare strings, which is `column-types.ts`'s own
 * shape and the guard §1 prefers to a test: a typo here would not fail to
 * compile, it would quietly stop offering a column type while every binding
 * already naming one started reporting that the column is not a toggle. The
 * lookup can be typed where `TOTALLED_TYPES` cannot, because `columnType`
 * already answers with a `ColumnType` and there is no layout string to ask with.
 */
const RESET_TYPES: ReadonlySet<ColumnType> = new Set<ColumnType>([
	'number',
	'toggle',
]);

/**
 * Which columns a reset binding may name, and why one refuses an action.
 *
 * **One list, two readers**, which is the whole reason it is a function rather
 * than a filter written out twice: the layout editor draws its picker from this
 * and `applyReset` looks the binding up in it, so the two cannot disagree about
 * which columns are eligible or about why one refuses an action.
 *
 * The refusal is per action rather than per column: a number column with no
 * `max` has nothing for `full` to restore to and takes `empty` and `formula`
 * happily. Reported rather than refusing the layout, because a column's `max` is
 * a static authoring fact the editor can see and name — unlike a Record set's
 * per-record ceiling, which is data-dependent and so is skipped in silence.
 */
function resetColumnsOf(config: TableConfig): ResetColumn[] {
	return (
		storedColumns(config)
			// A column with no key is one `baseConfigError` already refuses, so the
			// card is drawing an error — but the editor does not run `read`, and an
			// option valued `''` here persists `column: ""`, which `parseBinding`
			// refuses outright. That turns a component the author can still fix into
			// a layout file that will not load at all.
			.filter((column) => (column.key ?? '').trim() !== '')
			.filter((column) => RESET_TYPES.has(columnType(column)))
			.map((column) => {
				const shown = column.name ?? column.key;
				const uncapped =
					columnType(column) === 'number' && column.max === undefined;
				return {
					key: column.key,
					...(column.name !== undefined
						? { label: column.name }
						: {}),
					...(uncapped
						? {
								refuses: {
									full: `the column "${shown}" has no maximum to restore to. Give it one, or set this trigger to empty.`,
								},
							}
						: {}),
				};
			})
	);
}

export const table: ComponentDefinition<TableConfig, TableData> = {
	type: 'table',
	description: 'Named rows under typed columns: numbers, text, toggles and computed values.',
	storage: 'markdown',
	// `*` stands for one path segment: every column's formula, and every
	// named expression on every row. See isDeclared in formula/resolve.ts.
	// `reset.*.to` is the same idea for the bindings, which are a list, so each
	// one's expression lives at its own index and the sheet rewrites the logical
	// name to that index before the component asks for it.
	formulaFields: ['columns.*.formula', 'rows.*.values.*', 'reset.*.to'],
	configFields: [
		{
			key: 'rows',
			kind: 'rows',
			shortLabel: true,
			label: 'Rows',
			description:
				'The rows every character on this layout has. "Add row value" gives rows named values their computed columns read, such as ability as abilities.DEX, so one column formula serves every row. With "Publishes as" filled in and a column ticked "Publish per row", a formula elsewhere reads that row\'s cell in that column as the table\'s ID, a dot and the key.',
			memberGroups: {
				description: "A row's own groups add to the table's row groups.",
				inherit: {
					label: 'Same groups as the table',
					description:
						'Turn off "Same groups as the table" to keep a row in its own groups only, so a modifier aimed at the table\'s groups skips it.',
					from: 'the table',
				},
			},
		},
		{
			key: 'groups',
			kind: 'groups',
			label: 'Row groups',
			description:
				'The groups every row is in, rows a character adds included. A modifier aimed at one changes each row\'s cell in the column ticked "Publish per row", and reaches nothing without one.',
		},
		/*
		 * **The description says nothing about a target column, deliberately.**
		 * `config-panel.ts` puts the same sentence in a footnote *inside* the
		 * columns list, where it sits beside the control it is about and only on a
		 * component that has a modifier row to configure — which is the right home
		 * for it. Saying it here too put 141 near-identical characters on screen
		 * twice, about 340px apart in one panel, and cost the always-visible half
		 * two of its seven rendered lines. The concept stays discoverable without
		 * it: the **Holds** select offers **Target** on every column of every
		 * table, which is where an author meets it in the first place.
		 */
		{
			key: 'columns',
			kind: 'columns',
			label: 'Columns',
			description:
				'"Text", "Number", "Level" and "Yes or no" columns hold what the character types, and a "Modifier" column names the modifiers each row applies. A "Computed" column reads the row\'s cells by key and anything on the sheet by ID, and cannot be typed in. Tick "Publish per row" on one column so a formula can read a single row\'s cell.',
		},
		{
			key: 'openRows',
			kind: 'boolean',
			label: 'Characters may add rows',
			description:
				'Adds an "Add row" button under the table. No formula can name a row a character adds, so read those rows with a column total or with sum() and count(). Declared rows cannot be deleted, but their cells can be typed in.',
			default: false,
		},
		{
			key: 'rowHeader',
			kind: 'text',
			label: 'Name column heading',
			description:
				'Heading of the column holding the row names, such as "Skill". Defaults to "Name".',
		},
		{
			key: 'namePosition',
			kind: 'number',
			label: 'Name column position',
			description:
				'Where the name column is drawn among the others, 0 being first. Set it to 1 to put a proficiency mark before the skill, the way it sits on paper. The note always keeps the name as its first column.',
		},
		{
			key: 'hideLabel',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide label',
			description: "Leaves the table's name off the sheet.",
			default: false,
		},
	],
	/*
	 * This component with `openRows` on and its columns filled in, which is what
	 * SPEC §13 found when it checked the five blocks one at a time: an inventory
	 * wanted no capability the table lacks, only a starting point. It earns its
	 * place under §4.2's rule — nobody building an inventory looks for a component
	 * called Table, which is the same miss that made "Skill card" the wrong name
	 * for this block in the first place.
	 *
	 * It declares no rows. A declared row is one every character using the layout
	 * has, and gear is exactly the list where the character owns every line.
	 *
	 * **Conditions is the entry beside it, and its pair of columns is the whole
	 * of it.** A toggle alone is a checklist, which Track already does better on a
	 * card; a modifier column alone has no `when` to read, so every row would
	 * apply always and turning a condition off would mean deleting it. Together
	 * the flag is addressable, a definition's `when` names it, and the row goes
	 * inert without being removed. It declares no rows either, and here that is
	 * a fact about the kind rather than about one system: no character is
	 * permanently Blinded, so a condition is a state entered and left and the
	 * sentence above applies to every one of them. It prefills no binding — the
	 * type excludes `reset`, and the author binds `Active` to a trigger after
	 * placing it (SPEC §6).
	 *
	 * **Features was the second entry here and has moved to Record set.** §13's
	 * prefill was a Table with a `Notes` text column, and §13 said in the same
	 * breath that "a features list holding paragraphs is not a table at all, since
	 * a cell is one line". Once a component exists whose record has a body, two
	 * entries called Features under two types is a menu line nobody can choose
	 * between, and this one is the wrong answer to its own job. A layout that
	 * already holds the Table version is untouched: a layout stores the component
	 * an entry produced and never the entry itself (SPEC §13).
	 */
	palette: [
		{
			name: 'Inventory',
			description: 'Gear the character adds, with quantity and weight, and the weight totalled.',
			config: {
				columns: [
					{ key: 'Qty', type: 'number' },
					{ key: 'Weight', type: 'number', total: true },
				],
				openRows: true,
				rowHeader: 'Item',
			},
		},
		{
			name: 'Conditions',
			description: 'States the character is in, each switched on or off with the modifiers it applies.',
			config: {
				columns: [
					{ key: 'Active', type: 'toggle' },
					// The heading is hidden and the flag's is not, which is
					// `docs/UI.md` §9's own sentence applied twice: a modifier cell
					// "draws as one glyph, because a word above it several times its
					// width sets the column's width against a control that needs none
					// of it" — measured at 90px over a 37px control, which is more
					// than the whole overflow on a four-column placement and pushes
					// the row's delete glyph out of the table. `Active` keeps its
					// heading because that word is load-bearing off the card: a
					// definition's `when` names it and so does a reset binding, so an
					// author has to be able to read it off the table they placed.
					{ key: 'Modifiers', type: 'modifier', hideHeading: true },
				],
				openRows: true,
				rowHeader: 'Condition',
			},
		},
	],

	/*
	 * What the component picker draws for a bare Table, whose empty config draws
	 * only its "No rows yet" message. Declared rows under one number column, and
	 * no open rows, so it reads as the plain table and not as Inventory's open
	 * list with a total. Never inserted, which is why the picker labels it.
	 */
	example: {
		rows: [{ label: 'Row 1' }, { label: 'Row 2' }, { label: 'Row 3' }],
		columns: [{ key: 'Value', type: 'number' }],
	},

	/*
	 * The layout's own rows filled in, and — only where the layout lets a
	 * character add rows — two rows of the character's own under them.
	 *
	 * **The added rows are the half worth arguing.** A declared row is one every
	 * character has, so filling those is not a choice; adding two beside them is,
	 * and it is what makes an open list look like the thing it becomes. An
	 * inventory declares no rows at all (both palette entries do exactly that),
	 * so without them the one component whose whole point is that the character
	 * fills it would preview as a header row and nothing else — a table that
	 * cannot show whether its columns are wide enough for anything. Two rather
	 * than one, so a flag column shows both paints and a total has something to
	 * add up; and none at all where `openRows` is off, because a row the config
	 * refuses is a row no character could type (§2).
	 *
	 * They are named for the name column's own heading, so an inventory's are
	 * `Item 1` and `Item 2` — the author's word, not this component's.
	 *
	 * A table that cannot be drawn fills nothing: `read` reports the configuration
	 * error from the same call either way, and a table written under a column key
	 * this component refuses would be a second thing wrong on it.
	 */
	sample(config): string {
		if (configError(config) !== null) return '';
		const nameHeader = headers(config)[0] as string;
		const columns = storedColumns(config);
		// This table's own place in the sequence, so two tables in one layout do
		// not fill their number columns identically.
		const seed = sampleSeed(config.id);
		const rowAt = (name: string, index: number): Map<string, string> => {
			const cells = new Map<string, string>([[nameHeader, name]]);
			columns.forEach((column, at) => {
				const value = sampleCell(
					column,
					index,
					seed + index * columns.length + at,
				);
				if (value !== null) cells.set(column.key, value);
			});
			return cells;
		};
		// The guard above has already refused a row with no name, so every label
		// here is one `claimRows` can match — written the file's own way, since
		// a hand-edited layout is what both of them are defending against.
		const rows = (config.rows ?? []).map((row, index) =>
			rowAt((row.label ?? '').trim(), index),
		);
		if (config.openRows === true) {
			for (const which of [0, 1]) {
				rows.push(rowAt(sampleText(nameHeader, which), rows.length));
			}
		}
		// A layout that declares no rows and lets the character add none has
		// nothing to fill, so the section stays empty and the table draws its
		// headings exactly as it does today.
		if (rows.length === 0) return '';
		return writeTable(null, headers(config), { added: rows });
	},

	read(body, config): ReadResult<TableData> {
		const error = configError(config);
		if (error !== null) return { ok: false, error };
		const parsed = readTable(body);
		if (!parsed.ok) return parsed;
		// No table yet: editable empty rows, not an error.
		if (parsed.table === null) return { ok: true, data: null };

		const { headers: found, rows } = parsed.table;
		const data: TableData = {
			rows: Object.create(null) as TableData['rows'],
		};
		rows.forEach((cells, index) => {
			// Keyed by text out of the note, so it may not inherit from
			// Object.prototype: on a plain object a column called "constructor"
			// reads back as an inherited function, and the cell lookup in render
			// answers with a method instead of the value. The note keeps the data
			// either way, so the sheet would show a blank over a filled cell and
			// the first edit would overwrite it — the one failure this component
			// exists to prevent.
			const values: Record<string, string> = Object.create(
				null,
			) as Record<string, string>;
			found.forEach((header, at) => {
				if (at === 0) return;
				values[header.toLowerCase()] = cells[at] ?? '';
			});
			// A row with a blank name cell is an ordinary row: the name is no
			// longer identity, and dropping it made a line the file still held
			// invisible on the sheet, with the next edit written over the top.
			data.rows[index] = { name: cells[0] ?? '', cells: values };
		});
		return { ok: true, data };
	},

	/**
	 * What the card publishes to the rest of the sheet, both of them under
	 * `<id>.<name>`: one total per column asking for one, and one name per
	 * declared row carrying a `key`, answering with the published column's
	 * cell on that row.
	 *
	 * **A character-added row publishes nothing**, and that is a finding about
	 * the contract rather than about this component: `<id>.<name>` is a
	 * fixed-row mechanism. A name a formula can write has to be stable and has
	 * to be knowable when the formula is written, and a row the character typed
	 * is neither. The entries below are built from `config.rows`, where a row
	 * the character typed has nowhere to appear, so `inventory.Dagger` fails as
	 * an unknown name without a guard saying so.
	 *
	 * A total is the one thing an open list can publish, because an aggregate
	 * needs no row name, and it is a number derived from stored data alone, so
	 * `ScopeEntry.value` carries it. A published row is the case that needed
	 * `compute`: its value may be a computed column, evaluated in a row scope
	 * that itself holds formulas, and only this component can build that scope.
	 *
	 * **A published name reads the note; a cell reads the draft.** While a
	 * value is being typed, a formula elsewhere on the sheet still sees the
	 * last committed number and catches up on commit, when the sheet rebuilds.
	 * That is "feedback is continuous, persistence is discrete" applied to a
	 * name rather than to a card: publishing per keystroke would mean
	 * rebuilding the sheet-wide name table on every key.
	 */
	scopeValues(data, config): ScopeValues {
		// A misconfigured card renders an error and publishes nothing, so a
		// formula reading it fails and says so rather than reading a total the
		// card is refusing to show.
		if (configError(config) !== null) return {};
		const columns = config.columns ?? [];
		const views = rowViews(config, data);
		const named: Record<string, ScopeEntry> = {};
		const unnamed: UnnamedMember[] = [];

		const rows = views.map((view) => ({
			label: view.label,
			cell: storedCells(data, view),
		}));
		for (const column of columns) {
			if (
				column.total !== true ||
				!TOTALLED_TYPES.has(columnType(column))
			)
				continue;
			const total = columnTotal(column, rows);
			// A total that could not be read publishes nothing rather than the
			// sum of the rows it could read (SPEC §5). The cell says which row
			// stopped it.
			if ('unreadable' in total) continue;
			/*
			 * **A total over a level or a flag sums what the sheet reads**, so a
			 * row a modifier set counts as set (D10): computed through the state
			 * reader, while `.value` keeps the stored sum. Only where some row
			 * has a name a change can address; every other total is the plain
			 * value it always was.
			 */
			const addressable =
				columnState(column) !== undefined &&
				views.some((view) => rowName(config, view) !== undefined);
			named[column.key] = addressable
				? {
						value: total.sum,
						compute: (_resolve, state) => {
							if (state === undefined) return total.sum;
							const read = columnTotal(column, stateRows(config, views, rows, state));
							return 'sum' in read ? read.sum : null;
						},
					}
				: { value: total.sum };
		}

		const at = columns.findIndex((column) => column.publish === true);
		const published = columns[at];
		if (published !== undefined) {
			/*
			 * The levels and flags on a named row a change may set by `column`
			 * (D3): every `level` and `toggle` column but the published one, whose
			 * state is the row's own value and is named by the target alone.
			 */
			const withStates = rowStateShapes(columns);
			for (const view of views) {
				const declared = view.declared;
				const key = (view.row?.key ?? '').trim();
				const groups = viewGroups(config, view);
				if (declared === null || key === '') {
					// A row with no name in some group is listed, not published (D5).
					if (groups.length > 0) {
						unnamed.push(
							unnamedMember(config.id, view.position, rowLabel(view.label), groups, view.row?.short),
						);
					}
					continue;
				}
				const cell = storedCells(data, view);
				const name = `${config.id}.${key}`;
				// The row's own text for a reader, its links drawn as their text.
				const labelled = entryLabel(displayText(view.label), view.row?.short);
				if (columnType(published) !== 'computed') {
					// A stored cell is its own answer, and it is the same answer
					// the card shows, so the bare name and `.value` agree until a
					// modifier sets it: a stored level or flag is then the row's own
					// state, which the sheet folds and `.value` still reads as
					// stored (D4). A declared row the note has no row for reads as
					// blank, which in a number column is zero — the number the card
					// shows.
					const own = columnState(published);
					named[key] = withGroups(
						{
							...labelled,
							value: typedValue(published, cell(published)),
							...(own === undefined ? {} : { state: { ...own, column: published.key } }),
							...withStates,
						},
						groups,
					);
					continue;
				}
				// A computed column stores nothing, so there is no `.value` to
				// publish: a formula reading one fails as an unknown name (§4.2).
				named[key] = withGroups(
					{
						...labelled,
						compute: (resolve, state) =>
							resolve(
								`columns.${at}.formula`,
								rowScope(
									config,
									declared,
									cell,
									resolve,
									state === undefined ? undefined : { name, read: state },
								),
								// The name being published, so a `mod.self` in the
								// column's formula reads this row's own slot.
								publishedName(config, view, at),
							),
						...withStates,
					},
					groups,
				);
			}
		}

		/*
		 * **What a row the character adds will join**, read from the configuration
		 * alone (D7), so the editor can tell a group whose only members are those
		 * rows from one with none. Only where a column is published, since that is
		 * the value a group reaches.
		 */
		const openGroups =
			published !== undefined && config.openRows === true ? ownGroups(config.groups) : [];
		const members = membership(unnamed, openGroups);
		return Object.keys(named).length === 0 ? members : { named, ...members };
	},

	/**
	 * The rows an aggregate walks, so a formula elsewhere can write
	 * `sum(inventory, Qty * Weight)` over the rows a character added (SPEC §5).
	 *
	 * **The rows have no names and never gain any**, which is what makes this a
	 * different member from `scopeValues` rather than more of it. `<id>.<name>`
	 * is a fixed-row mechanism and stays one: `inventory.Dagger` still fails as
	 * an unknown name. What an aggregate names is the component, which is
	 * knowable when the formula is written, and it reaches the rows as a set
	 * whose cardinality the layout does not know — which is the whole of what an
	 * aggregate is for.
	 *
	 * **Every row the card draws, in the order it draws them**: declared rows
	 * first in declared order, then the character's own in note order. Same
	 * helper as `render` and as the totals row, because a number the reader can
	 * see under a column and a number a formula reads about the same table must
	 * be counting the same rows.
	 *
	 * **A computed column is readable here where `total` still refuses one**,
	 * and the refusal was never "a derived value cannot be summed": a `total` is
	 * a declarative flag with no scope to evaluate a formula in and no lazy path
	 * to a finished sheet. This has both — it is handed a resolver bound to the
	 * finished sheet, inside the row table's own guard — which is exactly what
	 * `compute` gave a declared row.
	 *
	 * Like `scopeValues`, this reads the note rather than the draft: a formula
	 * elsewhere on the sheet catches up on commit, when the sheet rebuilds.
	 */
	scopeRows(data, config): RowsSource | undefined {
		// A misconfigured card publishes nothing, on the same argument its names
		// go unpublished: summing rows the card is refusing to show would be a
		// number derived from a configuration nobody has agreed to yet.
		if (configError(config) !== null) return undefined;
		const views = rowViews(config, data);
		return (resolve, state) =>
			views.map((view) => rowValues(config, data, view, resolve, state));
	},

	/**
	 * The enrolments this card's rows declare in the layout's modifier
	 * definitions (SPEC §5).
	 *
	 * **A modifier row publishes nothing**, and that sentence is what the whole
	 * design rests on. `<id>.<name>` is a fixed-row mechanism and stays one, so
	 * `inventory.Dagger` still fails as an unknown name — what reaches the sheet
	 * is a number under the *target's* name, which the target's own component
	 * publishes. That is why this works for rows the layout does not know about:
	 * it never needs a name for the row.
	 *
	 * **A push is one part, as raw text.** The cell hands over each part's own bytes
	 * and the row hands over its own scope; the formula layer decides whether that
	 * text is a definition's name or an effect this row spells out, then resolves it.
	 * So nothing here holds an operator, a bonus type, an amount column or a failure
	 * channel, and **`scopeModifiers` cannot know what a definition is** — which is
	 * why a cell holding two tiers needs no rule here beyond the split.
	 *
	 * That sentence is about *this member*. The form one press away knows a modifier
	 * has five slots, because it writes them; it still resolves none of them.
	 *
	 * Built from the same `rowViews` / `rowValues` helpers `render` and `scopeRows`
	 * use, so a definition's amount is evaluated against the same account of the
	 * row the cells on screen are — including its computed columns.
	 *
	 * Undefined where there is nothing to enrol — no modifier column, or a
	 * configuration this card is refusing to draw — on `scopeRows`' own argument:
	 * filling a slot from a configuration nobody has agreed to yet would be a
	 * number derived from an error.
	 */
	scopeModifiers(data, config): ModifierSource | undefined {
		if (configError(config) !== null) return undefined;
		/** Every modifier column, in column order, which is declaration order. */
		const enrolling = (config.columns ?? []).filter(
			(column) => columnType(column) === 'modifier',
		);
		if (enrolling.length === 0) return undefined;
		const views = rowViews(config, data);

		return (resolve) => {
			const pushes: ModifierPush[] = [];
			for (const view of views) {
				const cell = storedCells(data, view);
				/** Built once per row, however many cells on it enrol. */
				let row: RowValues | null = null;
				for (const column of enrolling) {
					/*
					 * **One cell, as many parts as it holds**, split by `cellParts`:
					 * `;` separates them, each part is trimmed, an empty part is
					 * dropped and a repeated *name* is one enrolment. A blank cell
					 * pushes nothing and is not an error — on an inventory with a
					 * modifier column, most rows are blank.
					 *
					 * The loop below is unchanged in shape, which is the point: three
					 * parts in one cell yield three pushes over one `RowValues`,
					 * typed and named alike, so nothing about `ModifierPush` or
					 * `ModifierSource` moved for the second tier beyond the member's
					 * name.
					 */
					for (const part of cellParts(cell(column) ?? '')) {
						row ??= rowValues(config, data, view, resolve);
						pushes.push({
							part,
							// The card's own name, which is the half a row label cannot
							// carry: two modifier tables on one sheet can each hold a
							// "Ring". `modifierBreakdown` decides when to show it.
							source: config.label,
							row,
						});
					}
				}
			}
			return pushes;
		};
	},

	write(data, body, config): string {
		const nameHeader = headers(config)[0] as string;
		const known = new Map(
			storedColumns(config).map((column) => [
				column.key.toLowerCase(),
				column.key,
			]),
		);
		/** One row's cells as the table writer takes them, under the layout's
		 * own header spelling so the match is exact. */
		const cellsFor = (row: Partial<TableRowData>): Map<string, string> => {
			const update = new Map<string, string>();
			if (row.name !== undefined) update.set(nameHeader, row.name);
			for (const [key, value] of Object.entries(row.cells ?? {})) {
				// Cells arrive keyed the way read hands them out; map them back
				// to the layout's own spelling so the header match is exact.
				const header = known.get(key.toLowerCase());
				if (header !== undefined) update.set(header, value);
			}
			return update;
		};

		/**
		 * **A section this component cannot read is one it must not write.**
		 *
		 * Both halves of the addressing come out of the read: an index means the
		 * row at that position in *this* body, and the claim decides which rows
		 * the character may rename or delete at all. Without a table every guard
		 * below is disarmed and the write lands on whichever table comes first, by
		 * counting — a deletion included, which is the one thing here that cannot
		 * be taken back (CLAUDE.md 4).
		 *
		 * Under the old name addressing this path was defensible, and the comment
		 * that used to sit further down said so: a write touched only a row of the
		 * name it was handed, so an unreadable section cost a missed edit rather
		 * than a wrong one. Position addressing took that away, and the comment
		 * outlived the reasoning it recorded.
		 *
		 * The refusal reports itself rather than passing silently: `read` fails on
		 * this same body, so the card is showing "Section has more than one table."
		 * instead of the controls this data could have come from.
		 */
		let table: MarkdownTable | null = null;
		if (body !== null) {
			const parsed = readTable(body);
			if (!parsed.ok) return body;
			table = parsed.table;
		}
		// The claim is recomputed from the body being written rather than trusted
		// from the render the edit came from: this side is the file boundary, and
		// a rename or a deletion has to be judged against what the note says now.
		const claims = claimRows(
			config,
			(table?.rows ?? []).map((cells) => cells[0] ?? ''),
		);
		const claimedAt = new Map<string, number>();
		const claimedRows = new Set<number>();
		(config.rows ?? []).forEach((row, index) => {
			const at = claims.declared[index];
			if (at === null || at === undefined) return;
			claimedAt.set((row.label ?? '').trim().toLowerCase(), at);
			claimedRows.add(at);
		});

		const rows = new Map<number, Map<string, string>>();
		const put = (index: number, update: Map<string, string>): void => {
			const already = rows.get(index);
			if (already === undefined) rows.set(index, update);
			else
				for (const [header, value] of update)
					already.set(header, value);
		};
		for (const [key, row] of Object.entries(data.rows ?? {})) {
			const index = Number(key);
			const update = cellsFor(row);
			// A claimed row's name comes from the layout, so a rename reported
			// for one is dropped rather than written. That is also what keeps a
			// case-differing row's own spelling: the note said "acrobatics" and
			// goes on saying it (CLAUDE.md 4).
			if (claimedRows.has(index)) update.delete(nameHeader);
			if (update.size > 0) put(index, update);
		}

		const added: Map<string, string>[] = [];
		for (const row of data.added ?? []) {
			const label = (row.name ?? '').trim().toLowerCase();
			const at = label === '' ? undefined : claimedAt.get(label);
			// A declared row the note has never held has no position, so its
			// first edit arrives as an append. Where the note has since gained
			// it — a second commit landing before the sheet re-read the file —
			// the cells fill the row that is there rather than appending a twin.
			if (at !== undefined) {
				const update = cellsFor(row);
				update.delete(nameHeader);
				put(at, update);
				continue;
			}
			added.push(cellsFor(row));
		}

		// A removal landing on a claimed row is dropped, so a stale index cannot
		// delete a row the layout declares through the back door. Enforced here
		// because this is the file boundary; the control is absent on the card
		// for the same reason (CLAUDE.md 4).
		const removed = (data.removed ?? []).filter(
			(index) => !claimedRows.has(index),
		);

		/*
		 * **A delta naming no row and adding none writes nothing**, and the
		 * branch below is why this guard has to exist rather than being implied.
		 *
		 * Seeding is right for an *edit*: the first cell a reader types writes
		 * the whole declared list, so the note reads as the list rather than
		 * growing a row at a time. It is wrong for a reset, which is the one
		 * gesture that can reach a component having nothing to say to it — a
		 * long rest against a fresh character's note would otherwise append the
		 * layout's every declared row as a side effect of restoring a value
		 * (SPEC §6, §10).
		 */
		if (table === null && rows.size === 0 && added.length === 0) {
			return body ?? '';
		}

		// The section has no table yet, so there is nothing to clobber: seed
		// every row the layout declares, and the note reads as the whole list
		// from the first edit rather than growing a row at a time.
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
			return writeTable(body, headers(config), {
				added: [...seeded, ...spare],
			});
		}
		return writeTable(body, headers(config), { rows, added, removed });
	},

	/*
	 * **Marked whole, if any cell differs, and never by row**
	 * (`docs/features/snapshot-compare.md` § The marks): a row is identified by
	 * its position, so a row inserted since would mark every row under it as
	 * changed. Only the stored columns the frozen layout declares are read, so a
	 * column added since is not a difference.
	 *
	 * **A column or a declared row only today's layout has is merged in**,
	 * empty and dimmed at today's place: a column with its formula taken off,
	 * drawn as an empty text column where it was computed, and a row with its
	 * named values taken off, so neither works today's formula out over the
	 * frozen sheet.
	 */
	compare(then, now, frozen, today) {
		const keys = storedColumns(frozen).map((column) => column.key.toLowerCase());
		const rowsOf = (data: TableData | null): string[] => {
			const held = data?.rows ?? {};
			const count = Object.keys(held).length === 0 ? 0 : Math.max(...Object.keys(held).map(Number)) + 1;
			return Array.from({ length: count }, (_none, at) => {
				const row = held[at];
				return JSON.stringify([row?.name ?? '', ...keys.map((key) => row?.cells?.[key] ?? '')]);
			});
		};
		const marks: CompareMark[] =
			JSON.stringify(rowsOf(then)) === JSON.stringify(rowsOf(now))
				? []
				: [{ part: null, kind: 'changed', now: null }];
		const columns = mergeAddedParts(
			frozen.columns ?? [],
			today.columns ?? [],
			columnPartKey,
			(column): TableColumn => {
				const { formula: _formula, ...rest } = column;
				return columnType(column) === 'computed' ? { ...rest, type: 'text' } : rest;
			},
		);
		const rows = mergeAddedParts(
			frozen.rows ?? [],
			today.rows ?? [],
			rowPartKey,
			(row): TableRow => {
				const { values: _values, ...rest } = row;
				return rest;
			},
		);
		for (const key of columns.added) marks.push({ part: `column:${key}`, kind: 'layout-added', now: null });
		for (const key of rows.added) marks.push({ part: `row:${key}`, kind: 'layout-added', now: null });
		return {
			drawConfig:
				columns.added.length === 0 && rows.added.length === 0
					? frozen
					: {
							...frozen,
							...(columns.added.length === 0 ? {} : { columns: columns.merged }),
							...(rows.added.length === 0 ? {} : { rows: rows.merged }),
						},
			draw: then,
			marks,
		};
	},

	/*
	 * A published row's cell and a column total draw the note mark, after the
	 * number or the control (`docs/features/modifier-notes.md`).
	 */
	drawsNotes: true,

	resetColumns(config): readonly ResetColumn[] {
		return resetColumnsOf(config);
	},

	/**
	 * Apply a trigger to the one column the binding names (SPEC §6).
	 *
	 * **The binding names a column and this component holds several**, which is
	 * the whole of what separates this from Pool's and Track's: `full` and
	 * `empty` are answers about one column, and every cell in every other column
	 * comes out byte-identical because none of them is ever in the delta.
	 *
	 * `empty` resolves nothing, which is load-bearing rather than incidental: a
	 * table whose computed column is broken can still be cleared, exactly as
	 * `track.ts`'s "a card whose count is broken can still be cleared". A
	 * column's `min` is a literal on the column, so writing the bottom of its
	 * range keeps that property.
	 *
	 * `formula` resolves **once for the component, not once per row** — one
	 * number written into every cell of the named column, which is Record set's
	 * own shape and not a per-row ceiling by another name. The flag is derived
	 * from the number rather than set true, which is that component's own
	 * correction taken as read: `to: '0'` must not turn every toggle on.
	 *
	 * **A declared row the note has never held is left alone.** A reset is not
	 * the gesture that creates a row: every row in a note arrives from a reader
	 * typing in it or pressing **Add row**, and a rest that appended eighteen
	 * declared rows to a fresh character's note would be writing structure as a
	 * side effect of restoring a value. It also reads correctly — a blank `Uses`
	 * cell on an untouched feature says "nothing spent", which is what a rest
	 * would have left anyway.
	 *
	 * **A reset never removes a row and never renames one**: `removed` and the
	 * name cell are not in the delta at all, so Constraint 4 is not reachable
	 * from this control.
	 */
	applyReset(data, config, reset, context): ResetResult<TableData> {
		const next: TableData = { rows: {} };
		// A binding about the buffer alone, and a table declares none: nothing
		// to do and nothing went wrong.
		if (reset.action === undefined) return { ok: true, data: next };

		/*
		 * The three ways a binding can name nothing this component can act on,
		 * reported rather than passed over in silence. `ResetContext`'s own doc
		 * comment names the failure they share: the user has just pressed a
		 * button and watched nothing happen. The layout editor reports the same
		 * three earlier and better placed, which is where they can be fixed.
		 */
		if (reset.column === undefined) {
			return {
				ok: false,
				/*
				 * **Names the change and not the tool**, which every sibling
				 * reset failure already does — Pool's "it has no max to restore
				 * to", Record set's "give it one, or set this trigger to empty".
				 * This message reaches whoever pressed the button through the
				 * sheet's notice, and on a shared layout that is often not the
				 * person who can open the editor; naming a surface they cannot
				 * reach is worse than naming none. It is the one message here a
				 * *pre-existing, untouched* layout can produce on its own.
				 */
				error: 'this trigger does not say which column to act on. Give the binding a column, or remove it.',
			};
		}
		const named = resetColumnsOf(config).find(
			(entry) => entry.key === reset.column,
		);
		const column = storedColumns(config).find(
			(entry) => entry.key === named?.key,
		);
		if (named === undefined || column === undefined) {
			/*
			 * Two mistakes, and the fix differs: a column that is gone wants the
			 * trigger pointed somewhere else, and one of a type that stores no
			 * state wants a different column or a different type. One sentence
			 * for both sent an author looking at a column's type when there was
			 * no column (PATTERNS §4).
			 *
			 * Asked of `config.columns` rather than `storedColumns`, so a
			 * `computed` column — which is declared and stores nothing — reads as
			 * the second and not as missing.
			 */
			const declared = (config.columns ?? []).some(
				(entry) => entry.key === reset.column,
			);
			return {
				ok: false,
				error: declared
					? `the column "${reset.column}" holds no state a trigger can restore. Point this trigger at a number or toggle column instead.`
					: `this table has no column called "${reset.column}". Point the trigger at one it has, or remove the binding.`,
			};
		}
		const refusal = named.refuses?.[reset.action];
		if (refusal !== undefined) return { ok: false, error: refusal };

		const flag = columnType(column) === 'toggle';
		let text: string;
		if (reset.action === 'formula') {
			const value = context.resolve('reset.to', {});
			// Two failures, not one, which is Track's and Record set's shape: a
			// formula that would not resolve at all, and one that resolved to
			// something that is not a number. The fix differs, so the report
			// does.
			if (value === null) {
				return {
					ok: false,
					error:
						context.explain('reset.to', {}) ??
						'its reset formula is empty.',
				};
			}
			const number = Number(value);
			if (!Number.isFinite(number)) {
				return {
					ok: false,
					error: `its reset formula produced "${String(value)}", which is not a number.`,
				};
			}
			text = flag
				? flagText(number >= 1)
				: boundedText(String(number), column);
		} else if (flag) {
			text = flagText(reset.action === 'full');
		} else if (reset.action === 'full') {
			// The refusal above has already reported a column with no ceiling,
			// so `max` is present by the time this runs.
			text = String(column.max ?? 0);
		} else {
			// **Empty is the bottom of the column's declared range rather than a
			// flat 0.** A column declaring `min: 1` would otherwise be put below
			// its own floor, with nothing downstream to catch it — `min` is only
			// an input attribute today — and it is the same clamp `formula`
			// applies above, so the two cannot disagree about what the column's
			// range means.
			text = String(column.min ?? 0);
		}

		/*
		 * **The comparison is on the reading, not the text**, so the note's own
		 * spelling survives: a cell hand-written as `x` reads as set, so `full`
		 * leaves the `x` alone and only `empty` rewrites it, and a blank cell in
		 * a `number` column reads as 0 so `empty` does not fill a column with
		 * zeros nobody typed. That is PATTERNS §7's rule applied to the one
		 * gesture that writes a whole column at once — and a column declaring a
		 * `min` is this rule working rather than an escape from it: a blank cell
		 * reads as 0, 0 is below the floor, so the cell is written with the
		 * floor.
		 */
		const stored = column.key.toLowerCase();
		const target = typedValue(column, text);
		for (const view of rowViews(config, data)) {
			if (view.at === null) continue;
			const raw = data?.rows[view.at]?.cells?.[stored] ?? '';
			if (typedValue(column, raw) === target) continue;
			next.rows[view.at] = { cells: { [column.key]: text } };
		}
		return { ok: true, data: next };
	},

	render(container, config, data, context): void {
		const doc = container.ownerDocument;
		container.replaceChildren();

		const error = configError(config);
		if (error !== null) {
			// A misconfigured component reports on itself; SPEC §10 keeps the
			// rest of the sheet rendering and editable.
			element('div', 'sheetsmith-error', container, error);
			return;
		}

		if (showsOwnLabel(config, context)) {
			element('div', 'sheetsmith-table-label', container, config.label);
		}

		const columns = config.columns ?? [];
		const open = config.openRows === true;
		const nameHeading =
			(config.rowHeader ?? '').trim() || DEFAULT_ROW_HEADER;
		// The table scrolls inside its own box: a sheet must never scroll
		// sideways because one component grew a column.
		//
		// **An open table gets a box around the scroller, and a closed one does
		// not.** The box is the card — border, radius, fill — and it stretches to
		// the cell the table was placed in, so the add control below can sit at the
		// card's foot rather than under the last row. The scroller inside it carries
		// the sideways scroll alone, which is what keeps the control out of it. A
		// closed table has no control to pin, and stays the scroller it always was
		// so a closed card in a tall cell does not move.
		const box = open
			? element('div', 'sheetsmith-table-box', container)
			: container;
		if (open) container.addClass('sheetsmith-table-open');
		/*
		 * **The room beside the sticky name is set per table, from its own
		 * trailing cells, in two values** (`docs/UI.md` §4). Where every column
		 * but the name is a modifier glyph whose heading is hidden — and the
		 * remove glyph an open table always draws is one too — no cell beside the
		 * name is wider than a glyph, so the band one number cell wide that every
		 * other table keeps would cost the names about 31px for nothing: Worn
		 * items at 520 clipped `Ring of …` and still scrolled 5px of padding.
		 * Stamped from the config rather than measured, because both widths are
		 * CSS lengths here and the headings are sr-only; a toggle or a level is
		 * left out, since its heading may show and a note mark may sit beside it.
		 */
		if (
			open &&
			columns.every(
				(column) =>
					columnType(column) === 'modifier' && column.hideHeading === true,
			)
		) {
			box.addClass('sheetsmith-table-glyph-band');
		}
		const wrapper = element(
			'div',
			open
				? 'sheetsmith-table-wrapper sheetsmith-table-wrapper-boxed'
				: 'sheetsmith-table-wrapper',
			box,
		);
		// The table's frame, which a whole-table mark outlines: never the cell,
		// which also holds the label strip. An open table's border is on its box,
		// around the scroller and the add control; a closed one's on the scroller.
		stampFrame(open ? box : wrapper);
		// The name cell is pinned at the scroller's start, so a control focused
		// behind it is scrolled clear (`ui/pinned-column-focus.ts`).
		keepFocusClearOfPinned(wrapper, '.sheetsmith-table-name');
		const grid = element('table', 'sheetsmith-table', wrapper);
		// Two facts the stylesheet needs about the whole table, stamped here
		// rather than read by `:has()` (`docs/PATTERNS.md` §5). Each is a
		// second derivation from `columns`, beside the one that builds what it
		// describes: the totals test here is spelled again where the foot is
		// drawn. The `:has()` read the drawn cells and foot themselves, so it
		// could not disagree with them; these two can, if one copy changes.
		if (columns.some((column) => columnType(column) === 'text')) {
			grid.addClass('sheetsmith-table-has-text');
		}
		if (columns.some((column) => column.total === true)) {
			grid.addClass('sheetsmith-table-has-totals');
		}

		// Where the name column sits among the others. A skill list wants its
		// proficiency mark before the skill, the way it sits on paper, and that
		// is a display order only: the note keeps the name in its first cell,
		// because a line has to say which row it is before anything else (§10).
		const namePosition = Math.max(
			0,
			Math.min(columns.length, Math.floor(config.namePosition ?? 0)),
		);
		/** Column indices in display order, with null standing for the name. */
		const order: (number | null)[] = [];
		for (let i = 0; i <= columns.length; i++) {
			if (i === namePosition) order.push(null);
			if (i < columns.length) order.push(i);
		}

		/*
		 * **The reader's sort** (`docs/features/sorted-entries.md`): which columns
		 * it may name, in display order, and the keys it holds, each naming one of
		 * them. Drawn only where the context carries `onSort`, which the sheet view
		 * passes outside compare and nothing else does (D14), so a compare, a
		 * snapshot, the canvas and the picker draw today's table with no button.
		 */
		const sorting = context.onSort !== undefined;
		const sortColumns: SortColumn[] = [];
		for (const entry of order) {
			if (entry === null) {
				sortColumns.push({ by: '', label: nameHeading });
				continue;
			}
			const column = columns[entry] as TableColumn;
			if (isSortable(column)) {
				sortColumns.push({ by: column.key, label: column.name ?? column.key, field: column });
			}
		}
		/** The keys drawn now: the stored ones a column still answers to (D13). */
		let sortKeys: SortKey[] = sorting ? validSortKeys(context.sortKeys, sortColumns) : [];
		/** Each sortable column's heading cell, by what a key names it. */
		const sortHeadings = new Map<string, HTMLElement>();
		let sortControl: SortControl | null = null;
		/**
		 * What a change in the panel does. Assigned once the rows are drawn, since
		 * it moves them; until then a change is only reported.
		 */
		let applySort = (next: SortKey[]): void => {
			sortKeys = next;
			sortControl?.paint(next, null);
			context.onSort?.(next);
		};

		const head = element('tr', '', element('thead', '', grid));
		for (const entry of order) {
			if (entry === null) {
				const cell = element('th', 'sheetsmith-table-name', head, nameHeading);
				sortHeadings.set('', cell);
				// **Inside the name heading, after its text**: every Table draws
				// it, it is pinned while the table scrolls sideways, and it sits
				// where the APG puts a sort, in the heading row before the rows
				// in tab order (D7).
				if (sorting) {
					sortControl = drawSortControl({
						parent: cell,
						buttonClass: 'sheetsmith-sort-button sheetsmith-table-sort',
						label: config.label,
						panelKey: `${config.id}:sort`,
						columns: sortColumns,
						keys: sortKeys,
						unseen: context.unseen,
						unsorted: 'Not sorted. Rows keep the order of the layout and the note.',
						onChange: (next) => applySort(next),
					});
				}
				continue;
			}
			const column = columns[entry] as TableColumn;
			const heading = column.name ?? column.key;
			const cell = element('th', '', head);
			if (isSortable(column)) sortHeadings.set(column.key, cell);
			// The place a compare marks this column by, and where its name sits.
			stampComparePart(cell, `column:${columnPartKey(column)}`);
			stampCompareName(cell);
			cell.classList.add(`sheetsmith-table-${columnType(column)}`);
			// The cell itself always stays in flow — the hidden text goes in a
			// span, because sr-only positions absolutely and a th taken out of
			// flow would take its column's structure with it.
			if (column.hideHeading === true) {
				element('span', 'sheetsmith-sr-only', cell, heading);
			} else {
				cell.textContent = heading;
			}
		}
		if (open) {
			// The delete column's heading is for assistive tech only: the table
			// stays rectangular, and the column keeps a name where a name is all
			// there is. Same span `hideHeading` uses, and for the same reason —
			// sr-only positions absolutely, and a th out of flow would take its
			// column's structure with it.
			const cell = element('th', 'sheetsmith-table-remove', head);
			element('span', 'sheetsmith-sr-only', cell, 'Remove');
		}
		// The end column's heading takes the row end's room, so it stays centred
		// over its values when a lane is set aside (`stampRowEnd`).
		stampRowEnd(lastValueCell(head));

		/** The sentence the button's description holds, while a sort is on. */
		let sortSaid: HTMLElement | null = null;
		/**
		 * Paint what shows the sort (D8): each sorted column's arrow and, past one
		 * key, its rank; `aria-sort` on the first key's heading alone, since ARIA
		 * has no form for several; the button's glyph and its description. Again
		 * after every change in the panel, since a change rebuilds nothing.
		 */
		const paintSort = (): void => {
			for (const cell of sortHeadings.values()) {
				for (const old of Array.from(cell.children)) {
					if (old.classList.contains('sheetsmith-sort-mark')) old.remove();
				}
				cell.removeAttribute('aria-sort');
			}
			sortKeys.forEach((key, rank) => {
				const cell = sortHeadings.get(key.by);
				if (cell === undefined) return;
				if (rank === 0) cell.setAttribute('aria-sort', key.dir === 'asc' ? 'ascending' : 'descending');
				// In flow even in a hidden heading's cell, since that cell stays in
				// flow (§4.2's `hideHeading`); hidden from assistive tech, which
				// hears the sentence instead.
				const mark = element('span', 'sheetsmith-sort-mark', cell);
				mark.setAttribute('aria-hidden', 'true');
				const ascending = key.dir === 'asc';
				setIcon(mark, ascending ? 'arrow-up' : 'arrow-down');
				if (sortKeys.length > 1) element('span', 'sheetsmith-sort-rank', mark, String(rank + 1));
				// Before the button in the name heading, so the button stays last.
				if (sortControl !== null && cell.contains(sortControl.button)) {
					cell.insertBefore(mark, sortControl.button);
				}
			});
			if (sortKeys.length === 0) {
				sortSaid?.remove();
				sortSaid = null;
			} else {
				if (sortSaid === null) {
					sortSaid = element('span', 'sheetsmith-sr-only', container);
					sortSaid.id = sortDescriptionId();
				}
				sortSaid.textContent = sortSentence(sortKeys, sortColumns);
			}
			sortControl?.paint(sortKeys, sortSaid);
		};
		if (sorting) paintSort();

		/** Every column the table draws, the name and the delete glyph included. */
		const width = columns.length + 1 + (open ? 1 : 0);

		// Declared rows, then the character's own. The same list the totals
		// count, so the number under a column always counts the rows above it.
		const views = rowViews(config, data);

		/**
		 * A row's stored identity while the table is sorted (D10): a declared row
		 * by its place in the layout, whether or not the note holds its line yet,
		 * and a character's row by its position in the note.
		 */
		const viewKey = (view: RowView): string =>
			view.declared !== null ? `declared:${view.declared}` : `row:${view.at ?? ''}`;

		/**
		 * What a row is worth at one key (D2): the stored value, never one a
		 * modifier adjusted, and for a computed column the number it resolved to,
		 * through the same scope its cell draws from.
		 */
		const readingOf = (view: RowView, by: string): EntryReading => {
			if (by === '') return textReading(view.label);
			const index = columns.findIndex((column) => column.key === by);
			const column = columns[index];
			if (column === undefined) return null;
			const cell = storedCells(data, view);
			if (columnType(column) !== 'computed') return storedReading(column, cell(column));
			if (column.formula === undefined) return null;
			const name = rowName(config, view);
			const states =
				name === undefined || context.readState === undefined
					? undefined
					: { name, read: context.readState };
			const scope = rowScope(config, view.declared, cell, context.resolveField, states, new Map());
			return computedReading(
				context.resolveField(`columns.${index}.formula`, scope, publishedName(config, view, index)),
			);
		};

		/**
		 * The row a reader has just added and is still in, by its stored identity,
		 * which is drawn last whatever the sort until they leave it (D11). Only
		 * while sorted: unsorted, a new row is last anyway. A key no row answers to
		 * any more (the row was deleted) is let go.
		 */
		let heldKey = heldKeyOf(context, sorting, (key) => views.some((view) => viewKey(view) === key));

		/**
		 * The rows in the order they are drawn (D6): the views sorted by the keys,
		 * ties in their unsorted order (D4), and a held row last. Unsorted, the
		 * views as they are, which is today's order exactly.
		 */
		const drawnOrder = (): RowView[] => {
			if (sortKeys.length === 0) return views;
			const keys = sortKeys;
			const ordered = orderEntries(
				views,
				keys.map((key) => key.dir),
				(view, at) => readingOf(view, (keys[at] as SortKey).by),
			);
			return withHeldLast(ordered, (view) => viewKey(view) === heldKey);
		};
		/** The order on screen now, which a panel change and a release update in place. */
		let drawn = drawnOrder();
		/** Each row's element, so a reorder moves the rows it already drew. */
		const rowElements = new Map<RowView, HTMLElement>();
		/**
		 * Whether this render has reported a write, whose rebuild has not come yet
		 * since this render is still on screen: a release then carries its sentence
		 * to that rebuild's status region, which is about to replace this one (D11).
		 */
		let wrote = false;
		/** The draft's element, which a reorder keeps last (D6), and where it writes. */
		let draftRow: HTMLElement | null = null;
		let openDraftAt: number | null = null;

		// Announces once per commit. Built before the rows so it is in the
		// document by the time any of them speaks; a live region has to be
		// attached before its text changes or the message is never queued.
		const status = element('div', 'sheetsmith-sr-only', container);
		status.setAttribute('aria-live', 'polite');

		const body = element('tbody', '', grid);
		/** The "No rows yet." line, which a draft stands in for while it is open. */
		let emptyRow: HTMLElement | null = null;
		if (views.length === 0) {
			emptyRow = element('tr', '', body);
			const empty = element(
				'td',
				'sheetsmith-table-empty',
				emptyRow,
				// On an open card the old message is precisely wrong: rows come
				// from this note, and the control to add one is right below.
				open
					? 'No rows yet.'
					: 'No rows yet. Rows come from the layout, not this note — add them to this component in the layout.',
			);
			empty.colSpan = width;
			if (!open) return;
		}

		/**
		 * Which delete control is armed, one register per card rather than per
		 * row: arming a second control has to stand the first one down.
		 */
		const armedRow = armRegister();

		/**
		 * The row **Add row** drew and nothing has written yet, while one is open
		 * (`docs/features/table-add-row-draft.md`).
		 *
		 * **Kept here, in the DOM of this one render, and nowhere else**: not in
		 * the data, not in the view, not in any state carried across renders. That
		 * is the whole of how a rebuild the draft's own commit did not cause
		 * discards it: every rebuild draws the Table from the note, and only the
		 * draft's own commit put a row there.
		 */
		let draft: Draft | null = null;

		/**
		 * Report one value the draft's reader committed.
		 *
		 * Blank before the first write writes nothing, so a draft is never a row
		 * until it holds something. The first non-blank commit appends the row;
		 * every later one addresses the position that append lands at, as a real
		 * row's commit would, so a second commit arriving before the sheet has
		 * re-read the file fills the row rather than appending a twin.
		 */
		/**
		 * Note a write from the row keyed `key`, drawn at `from`: the render it
		 * causes says where a sorted row moved to (D10), and a release until then
		 * carries its sentence to that render (D11).
		 */
		const noteWrite = (key: string, from: number): void => {
			wrote = true;
			if (sortKeys.length > 0) armMove(context, key, from);
		};

		const commitDraft = (
			open: Draft,
			change: { name?: string; cells?: Record<string, string> },
		): void => {
			if (open.discarded) return;
			if (open.written) {
				noteWrite(`row:${open.at}`, drawn.length);
				context.onChange({ rows: { [open.at]: change } });
				return;
			}
			const value =
				change.name ?? Object.values(change.cells ?? {})[0] ?? '';
			if (value.trim() === '') return;
			open.written = true;
			open.stopWatching();
			// **The written row is held last while the reader is in it** (D11),
			// from this first write: the rebuild draws it where the draft was.
			if (sortKeys.length > 0) context.onHoldEntry?.(`row:${open.at}`);
			noteWrite(`row:${open.at}`, drawn.length);
			context.onChange({
				rows: {},
				added: [{ name: change.name ?? '', cells: change.cells ?? {} }],
			});
		};

		/**
		 * Take the draft off the card, with whatever was typed into it. Silent
		 * where focus left the Table, since the reader is already elsewhere; said,
		 * with focus on **Add row**, where the reader asked for it.
		 */
		let discardDraft = (_said: boolean) => undefined as void;

		/**
		 * The rows the totals count, each reading its own drafts over the note.
		 * Filled as the rows render, in the order they render, so the number
		 * under a column always counts the rows above it.
		 */
		const counted: TotalRow[] = [];

		/**
		 * Repaint the totals row from the drafts.
		 *
		 * A card-level closure, and assigned rather than declared, because a
		 * total crosses rows: one cell changing moves a number that belongs to
		 * every row, and the row that changed cannot own it. The same shape as a
		 * level ring's `repaint` — the tfoot is built after the rows, so the
		 * rows close over this and the real one lands later.
		 */
		let paintTotals = (_settled: boolean) => undefined as void;

		/**
		 * A cell's field, over a display layer where its text holds a wikilink.
		 *
		 * **Two elements in one grid area, not a swap.** The field stays in the DOM
		 * and in the tab order in both states, which is what keeps the view's focus
		 * restoration counting the same controls before and after a rebuild — a
		 * field that came and went would renumber every control after it. Neither
		 * child changes size on focus either, so focusing a cell reflows nothing
		 * under a pointer already resting on it.
		 *
		 * Unfocused, the layer is opaque over a field whose own text is
		 * transparent; focused, the layer fades out and the raw
		 * `[[Sunblade|sword]]` is what is being edited. That is a note reading one
		 * way in reading mode and another in source mode, in one cell.
		 *
		 * **A cell with no link gets none of this** — no wrapper, no layer, the
		 * same DOM an eighteen-row skills card has always had. `prose` is what says
		 * a cell may hold one at all: a number, a level or a toggle is the row's
		 * arithmetic rather than text somebody wrote.
		 *
		 * **The layer is painted once and never repainted from a commit**, and that
		 * is a reversal worth recording. Repainting looked like PATTERNS §5's
		 * optimistic paint and is not: §5's reason is that a write producing an
		 * identical file does not rebuild the view, and a commit here only fires
		 * when the value changed, so the rebuild always comes. What repainting did
		 * buy was a few milliseconds of fresher text; what it cost was the row.
		 * Tab out of a link cell and the browser moves focus to the anchor — the
		 * next stop inside the same cell — which blurs the field, which commits,
		 * which replaced the layer's children and destroyed the anchor the browser
		 * had just focused. `activeElement` fell to the body, so the view captured
		 * no focus and restored none, and the user was dropped out of the row
		 * mid-edit. The rebuild repaints it, and `a[href]` is in the view's
		 * focusable list so the anchor is captured and restored.
		 */
		const textField = (
			cell: HTMLElement,
			raw: string,
			prose: boolean,
		): HTMLInputElement => {
			if (!prose || !hasLink(raw)) {
				return element('input', 'sheetsmith-table-input', cell);
			}
			const stack = element('div', 'sheetsmith-table-linked', cell);
			const input = element('input', 'sheetsmith-table-input', stack);
			// This branch is the stacked one: unfocused, the input's text is
			// transparent under the link layer, and its spelling marks would not be.
			spellcheckWhileFocused(input);
			// And the layer above it goes inert while the field is focused. A class
			// rather than `:has(.sheetsmith-table-input:focus)`; the module says why
			// `:focus-within` is not the answer here.
			flagWhileFocused(stack, input, 'sheetsmith-table-field-focused');
			const layer = element('div', 'sheetsmith-table-link-layer', stack);
			paintLinkedText(layer, raw, {
				link: context.link,
				clipping: CELL_CLIPPING,
			});
			// A name column is as narrow as the table lets it be, so a link is the
			// text on this card most likely to clip — and a clipped one had no route
			// to the rest of itself, since the layer is what is on screen and the
			// field under it is only reachable by focusing the cell. Bound once: the
			// helper reads the layer's own text, so a repaint needs no rebinding.
			revealWhenTruncated(layer);
			return input;
		};

		/**
		 * The trailing cell holding a character row's delete control.
		 *
		 * **Deleting takes two presses.** The first arms the control and names
		 * the row it would take; the second commits.
		 *
		 * The rule it follows is §12's, from the Pool's typed-amount reversal:
		 * where a control's input is not its outcome, the outcome has to be on
		 * screen before it is applied. Deletion is the only irreversible thing a
		 * component offers, so it is the strongest case of that rule there is.
		 *
		 * And the shared confirmation is not available to reach for. `ConfirmModal`
		 * takes an `App` and `RenderContext` carries no route to one — a component
		 * is handed its data, a resolver, a change callback and, now, the vault
		 * side of a link, and nothing that can open a modal. This comment used to
		 * say a component "may not import `obsidian`", which stopped being true the
		 * moment this file took `setIcon`: the conclusion held and the reason had
		 * rotted, which is the worse way for a recorded decision to age — a reader
		 * who spots it concludes the two-step was never justified.
		 *
		 * It also makes the focus behaviour safe. After a delete, focus restores
		 * by control index, which may land on another row's delete glyph, and an
		 * armed-then-commit control cannot fire on that landing.
		 */
		const renderRemove = (
			tr: HTMLElement,
			rowView: RowView,
			isDraft: boolean,
		): void => {
			const cell = element('td', 'sheetsmith-table-remove', tr);
			/*
			 * **A draft draws the same control in the same slot**, so Tab out of
			 * its last value lands on a control the written row also has, and the
			 * view's restore by index puts focus on that row's delete rather than
			 * on **Add row** one place later. Labeled for what it does, though,
			 * and with no arming: discarding a draft loses nothing stored, and a
			 * focus restore can never land on one, since a draft never survives a
			 * rebuild — which is the reason the real control arms.
			 */
			if (isDraft) {
				const discard = element(
					'button',
					'sheetsmith-table-remove-button',
					cell,
				);
				discard.type = 'button';
				markWriteOnly(discard, 'keep');
				setIcon(discard, REMOVE_ICON);
				discard.setAttribute('aria-label', TEXT.discardNewRow);
				discard.setAttribute('title', TEXT.discardNewRow);
				// A press on it takes no focus, so the field holding typed text is
				// not blurred, and so not committed, before the click discards it.
				// Pointer events cover mouse and touch alike.
				discard.addEventListener('pointerdown', (event) =>
					event.preventDefault(),
				);
				discard.addEventListener('click', () => discardDraft(true));
				return;
			}
			// A claimed row carries no control at all rather than a disabled one.
			// Its absence is what says the layout owns the row, and eighteen
			// disabled buttons down a skills card is noise. `write` refuses a
			// removal that lands on a claimed row for the same reason, so a stale
			// index cannot reach one through the back door (CLAUDE.md 4).
			if (!rowView.owned || rowView.at === null) return;
			const at = rowView.at;
			const named = rowLabel(rowView.label);
			const button = element(
				'button',
				'sheetsmith-table-remove-button',
				cell,
			);
			button.type = 'button';
			// Its column's width is counted on, so a snapshot keeps the space.
			markWriteOnly(button, 'keep');
			// The one import from `obsidian` in this folder. The convention it
			// brushes against is about vault access (PATTERNS §5) and about staying
			// testable under happy-dom, and this is neither: it draws an SVG, and
			// the stub every test and the harness run on draws the real icon paths.
			// Taking the app's icon rather than a copy of it is also what keeps this
			// following their icon set instead of drifting from it.
			setIcon(button, REMOVE_ICON);
			// The gesture is `interaction/arm-to-confirm.ts`'s, with the class
			// names, the live region and the write staying here: a module beside
			// the components must not know a table exists (PATTERNS §1).
			bindArmToConfirm({
				button,
				row: tr,
				armedClass: 'sheetsmith-table-remove-armed',
				rowClass: 'sheetsmith-table-row-arming',
				named: `Delete ${named}`,
				announce: (said) => {
					status.textContent = said;
				},
				commit: () => context.onChange({ rows: {}, removed: [at] }),
				register: armedRow,
				doc,
			});
		};

		/**
		 * Draw one row, the draft included: one code path, so a draft cannot grow
		 * a control its written row lacks. That parity is what carries focus
		 * through the draft's first commit, since the view restores focus by
		 * index and the written row is drawn where the draft was.
		 */
		const drawRow = (rowView: RowView, rowDraft: Draft | null): HTMLElement => {
			const rowIndex = rowView.declared;
			const stored =
				rowView.at === null
					? {}
					: (data?.rows[rowView.at]?.cells ?? {});
			const tr = element('tr', '', body);
			if (rowDraft === null) rowElements.set(rowView, tr);
			// Its stored identity, which focus follows across a re-sort (D10), and
			// for a draft the row its first write becomes. Only while sorted, so an
			// unsorted table's markup is today's, or on a copy nobody sees, which
			// finds a row by it.
			if (sortKeys.length > 0 || context.unseen === true) {
				stampFocusKey(tr, rowDraft === null ? viewKey(rowView) : `row:${rowDraft.at}`);
			}
			/** Report an edit to this row, noting it for the move it may cause. */
			const report = (edit: TableData): void => {
				noteWrite(viewKey(rowView), drawn.indexOf(rowView));
				context.onChange(edit);
			};
			// A declared row is a part a compare can find: one only today's
			// layout declares is drawn dimmed (`docs/features/snapshot-compare.md`).
			const declaredRow = rowIndex === null ? undefined : config.rows?.[rowIndex];
			if (declaredRow !== undefined) {
				stampComparePart(tr, `row:${rowPartKey(declaredRow)}`);
			}

			/** What is being typed in this row's cells, by column key. */
			const drafts = new Map<string, string>();
			/**
			 * This row's text for a column: what is being typed if anything is,
			 * and what the note holds otherwise. One reader, because a computed
			 * cell and a column total must not disagree about what a row says.
			 */
			const cellText = (column: TableColumn): string | undefined =>
				drafts.get(column.key) ?? stored[column.key.toLowerCase()];
			/**
			 * The name this row's levels and flags are addressed by, and the
			 * sheet's reader for them, where the row has one: so the cells on
			 * screen, the totals under them and the name a formula reads see one
			 * state (`docs/features/non-number-modifiers.md`).
			 */
			const named = rowName(config, rowView);
			const readState = context.readState;
			const states =
				named === undefined || readState === undefined
					? undefined
					: { name: named, read: readState };
			// A draft is not a row, so no total counts it: a total that moved
			// while one was typed and fell back when it was walked away from
			// would be a number that lied. It moves on the commit, from the note.
			if (rowDraft === null) counted.push({
				label: rowView.label,
				cell: cellText,
				...(states === undefined
					? {}
					: {
							state: (column: TableColumn, value: FieldValue) =>
								states.read(states.name, stateColumn(column), value),
						}),
			});
			/** Why a level or flag on this row was refused, by column key. */
			const refusals = new Map<string, string>();
			/**
			 * The row's names as a computed cell sees them, rebuilt per
			 * keystroke from the drafts so a value moves while the user is
			 * still typing the bonus that changed it. The same construction a
			 * published row reads from the note.
			 */
			const scopeNow = (): Record<string, FieldValue> =>
				rowScope(config, rowIndex, cellText, context.resolveField, states, refusals);
			/**
			 * This row as the *note* gives it: its stored cells, its declared
			 * values, and its computed columns over the top.
			 *
			 * The same helper `scopeRows` and `scopeModifiers` use, so a definition
			 * resolved here and a number published elsewhere cannot disagree about
			 * what the row says. Built at most once per row and shared by every cell
			 * that needs it — a row with two filled modifier cells used to build it
			 * twice — and from the note rather than the drafts, which is the rule the
			 * breakdown already follows: a published name reads the note.
			 */
			let noteValues: RowValues | null = null;
			const noteRow = (): RowValues =>
				(noteValues ??= rowValues(
					config,
					data,
					rowView,
					context.resolveField,
				));

			const computed: {
				column: TableColumn;
				el: HTMLElement;
				index: number;
			}[] = [];
			/*
			 * **One door per row, at the row's end**, as a Roster row has
			 * (`docs/features/non-number-modifiers.md`, "One door per row"): every
			 * ring on the row a modifier set, with the notes at its own name, and
			 * each computed cell's account beside it, gathered as the cells are
			 * drawn so the door drawn once the row is complete carries them all.
			 */
			const rowStates: RowState[] = [];
			const rowAccounts: RowAccount[] = [];
			const view = doc.defaultView;
			let pending: number | undefined;
			/**
			 * Repaint this row's computed cells from the current drafts. An
			 * unresolved result waits out UNRESOLVED_DELAY before it is
			 * allowed to show, so a half-typed value keeps the last good
			 * display instead of flashing a warning; a commit shows the truth
			 * at once.
			 */
			const recompute = (settled: boolean) => {
				// The totals first, and outside the computed-cell guard: a card
				// may total a column and compute nothing at all.
				paintTotals(settled);
				if (computed.length === 0) return;
				if (pending !== undefined) {
					view?.clearTimeout(pending);
					pending = undefined;
				}
				const scope = scopeNow();
				const results = computed.map(({ column, index }) => {
					if (column.formula === undefined) return null;
					// A formula reading a cell that is still blank in a text
					// column has nothing to work with; one computed entirely
					// from elsewhere resolves regardless. The name this cell
					// publishes goes with it, so `mod.self` here means the same
					// slot the published name reads — and 0 on a row with no key,
					// which is what keeps a column showing numbers down every row
					// rather than "?" on half of them.
					return context.resolveField(
						`columns.${index}.formula`,
						scope,
						publishedName(config, rowView, index),
					);
				});
				const paint = () => {
					computed.forEach(({ column, el, index }, i) => {
						if (column.formula === undefined) {
							// Nothing to compute is an empty cell, not a value that
							// failed: "?" is reserved for one that is present and
							// did not resolve, and "—" is what empty reads as
							// everywhere else on a sheet (SPEC §4.2).
							el.textContent = '—';
							return;
						}
						const value = results[i] ?? null;
						el.textContent = formatComputed(
							value,
							column.signed === true,
						);
						el.classList.toggle(
							'sheetsmith-table-unresolved',
							value === null,
						);
						el.setAttribute(
							'title',
							// SPEC §4.2: hovering a computed value reveals the
							// formula behind it. Where it failed, the formula is
							// not the useful half — which name it could not find
							// is, because that is the one the user can go and
							// define. "Did not resolve" makes no next action
							// obvious at all.
							value === null
								? refusalFirst(
										refusals,
										column.formula,
										() =>
											context.explainField?.(
												`columns.${index}.formula`,
												scope,
												publishedName(config, rowView, index),
											) ?? 'The formula did not resolve.',
									)
								: column.formula,
						);
					});
				};
				if (settled || results.every((value) => value !== null)) {
					paint();
					return;
				}
				pending = view?.setTimeout(() => {
					pending = undefined;
					paint();
				}, UNRESOLVED_DELAY);
			};

			const renderCell = (index: number) => {
				const column = columns[index] as TableColumn;
				const type = columnType(column);
				const td = element('td', `sheetsmith-table-${type}`, tr);
				stampComparePart(td, `column:${columnPartKey(column)}`);
				const raw = stored[column.key.toLowerCase()] ?? '';
				const label = `${rowLabel(rowView.label)} ${column.name ?? column.key}`;

				if (type === 'computed') {
					// The cell's own class, distinct from the column class on
					// the td and the th: those align a column, this one is the
					// value, and one selector must not mean both.
					// No aria-label: ARIA does not expose a name on a generic
					// element, so it would be an attribute doing nothing. The
					// cell already sits under its own th and beside the row's
					// th[scope="row"], which is where a table gets "Athletics,
					// Total, +7" from without being told.
					const cell = element('div', 'sheetsmith-table-value', td);
					/*
					 * What has been pushed at the name this cell publishes, where
					 * it publishes one. **It joins the popover the cell already
					 * opens** rather than adding a control beside it: this cell has
					 * carried a second door onto its own formula since computed
					 * columns shipped, and a breakdown is another answer to the
					 * same question the tap already asks (UI §9).
					 */
					const name = publishedName(config, rowView, index);
					/*
					 * **A column with no formula has no number to have been
					 * modified**, and asking for the breakdown at all is what keeps
					 * that one fact rather than two coordinated guards.
					 * `modifier-breakdown.ts` states the rule: the mark and the
					 * text are the same fact, so asking for one is asking whether
					 * there is the other. Without this the cell drew "—" under a
					 * dotted underline with `cursor: help`, no title and no press —
					 * a mark promising an answer that did not exist, on a column
					 * `configError` accepts and `scopeValues` still publishes a
					 * name for.
					 *
					 * The push itself is inert either way, since the name resolves
					 * to nothing. That it is *offered* as a target at all is Risk 2
					 * in the feature spec — the accepting set is coarse at the
					 * component, so the row's stray line cannot fire for it.
					 */
					/*
					 * The number this cell publishes, from the note, so the total
					 * line under an override *is* the cell's own value rather than a
					 * second answer to what the override came to
					 * (`modifier-breakdown.ts`). Through `noteRow` and not through a
					 * fresh evaluation, so the cell, the published name and the
					 * breakdown are one account of the row.
					 */
					const shown =
						name === undefined || column.formula === undefined
							? null
							: noteRow().values[column.key];
					const account =
						name === undefined || column.formula === undefined
							? null
							: modifierAccount(
									context.modifiers?.breakdown(name),
									typeof shown === 'number' ? shown : null,
									// This breakdown is read inside a table, so every
									// line names its component however few there are:
									// an unqualified row name here reads as one of the
									// rows the reader is looking at.
									true,
								);
					/*
					 * **The whole account opens on the cell's press; the underline
					 * and the in-cell twin follow the arithmetic alone**, so a
					 * note-only cell underlines no number nothing moved. Its notes
					 * go into the row's door where a ring on the row was set, and
					 * have their own mark and twin after the number where none was
					 * (`finishRowDoor`, below).
					 */
					const pushed = account?.text ?? null;
					if (account?.arithmetic === true && pushed !== null) {
						stampModifiedHost(cell, name, cell.closest('tr'));
						/*
						 * The same text where there is no pointer, in a span inside
						 * the cell — which is this component's own idiom for it, the
						 * one a hidden column heading and the delete column's name
						 * already use, and it needs no ARIA wiring at all: a screen
						 * reader reading the cell reads its contents, and the table
						 * structure has already named it from its own `th` and the
						 * row's.
						 *
						 * **The card could not do it this way and this cannot do it
						 * the card's way**, which is why there are two spellings of
						 * one rule rather than a shared painter. A card has a field
						 * to hang `aria-describedby` on and no cell to be read as
						 * part of; this cell has no field of its own — pointing the
						 * row's Training input at a breakdown would describe the
						 * wrong number — and is read as part of its `td`. What is
						 * shared is the text, which is the thing that must not
						 * differ, and one builder already owns it.
						 *
						 * Built once with the cell rather than repainted: a
						 * published name reads the note, not the draft, so the
						 * breakdown is fixed for the life of a render where the
						 * value above it moves per keystroke.
						 *
						 * **Still not a tab stop**, and that half stays the computed
						 * cell's inherited gap: making a read-only value focusable
						 * would add a tab stop per modified cell — eighteen of them
						 * on a skills card — which is a change to this component's
						 * keyboard model rather than to this feature.
						 */
						element('span', 'sheetsmith-sr-only', td, pushed);
					}
					// Its notes go into the row's door where a ring on the row
					// was set, and take their own mark after the number where
					// none was (`finishRowDoor`).
					rowAccounts.push({ td, account, heading: column.name ?? column.key });
					if (column.formula !== undefined) {
						// The title says this on a desktop and says nothing on a
						// phone. A read-only cell has no other use for a tap, so
						// the tap is free to mean "why this number?" — which is
						// the question, and the one the failure message answers.
						//
						/*
						 * **`mod.self` reaches a player here, and it stays.** This
						 * feature is why a computed column's formula carries the token
						 * at all, so a reader now meets it one line above a breakdown
						 * that was deliberately rewritten to avoid it — which looks
						 * like the same defect and is not.
						 *
						 * A breakdown line is a sentence *this plugin composes*, so it
						 * owes the reader's vocabulary. A formula line is a
						 * **quotation of the author's own text**, and rewriting a
						 * quotation is the worse failure: the string here would stop
						 * matching the string in the layout editor, and a reader
						 * comparing the two to work out why a number is wrong could no
						 * longer match them. It is the rule
						 * `.sheetsmith-field-problem code` already follows — the
						 * offending text in the field's own font, so the eye can match
						 * the two rather than translate between them.
						 *
						 * The residue is real and is recorded rather than chased:
						 * `docs/UI.md` §12. `ability` and `Training` at least name
						 * things visible on the sheet; `mod.self` names nothing a
						 * player can see.
						 */
						cell.classList.add('sheetsmith-table-askable');
						cell.addEventListener('click', () => {
							const said = cell.getAttribute('title');
							if (said === null) {
								if (pushed !== null) showPopover(cell, pushed);
								return;
							}
							showPopover(
								cell,
								pushed === null ? said : `${said}\n\n${pushed}`,
							);
						});
					}
					computed.push({ column, el: cell, index });
					return;
				}

				const commit = (next: string) => {
					// A draft's cell writes the row it is about to be.
					if (rowDraft !== null) {
						commitDraft(rowDraft, { cells: { [column.key]: next } });
						return;
					}
					// Delta, not snapshot: writing one cell cannot revert a
					// sibling's fresher edit, even if two commits race one
					// rebuild of the sheet.
					if (rowView.at !== null) {
						report({
							rows: {
								[rowView.at]: { cells: { [column.key]: next } },
							},
						});
						return;
					}
					// A declared row the note has never held has no position to
					// address, so its first edit appends the row. `write` claims
					// it back by name, which is what keeps a second commit
					// arriving before the re-read from appending a twin.
					report({
						rows: {},
						added: [
							{
								name: rowView.label,
								cells: { [column.key]: next },
							},
						],
					});
				};

				/*
				 * A modifier cell: **one glyph and nothing else, however many parts
				 * the cell holds** (SPEC §2, §4.2).
				 *
				 * `hideHeading` is what makes the column draw as the glyph alone,
				 * and this is the second good case for it after the level ring — the
				 * glyph names itself, and a word above it several times its width
				 * sets the column's width against a control that needs none of it.
				 *
				 * **One glyph per row, because one row is one item and an item should
				 * read as one mark.** The cell holds a list, so a row applying two
				 * changes draws one bolt rather than two: two bolts say "two things"
				 * about a row whose reader is asking one question, which is
				 * `docs/UI.md` §9's two-answers-to-one-question in the smallest space
				 * available. What carries the rest is words, at three depths from one
				 * builder so they cannot disagree — the accessible name's count, the
				 * `title`'s one line each, and the form's own lines.
				 *
				 * **The control is a `<button>` and the glyph is the whole of it**,
				 * with one gesture: a press opens the form, on a pointer and under a
				 * finger alike, and Enter or Space opens it from the keyboard. The
				 * `title` is the zero-press shortcut a pointer happens to have, which
				 * is not a duplicate — hover to read, press to change.
				 * `aria-haspopup` is `"dialog"` rather than `"menu"`, because what
				 * opens is a form and a screen reader should say so.
				 *
				 * **Three shapes for four states**, because `docs/UI.md` §6 refuses a
				 * mark whose only channel is fill strength:
				 *
				 * - no part: `plus`, faint. The empty cell is the entry point for
				 *   adding one and an unmarked entry point is a dead end (§7 refuses
				 *   a hover-only affordance and a phone has no hover) — the delete
				 *   glyph one column over carries the same argument. `plus` and not a
				 *   fainter `zap`, or "none" against "applying" would be a difference
				 *   of fill strength alone.
				 * - any applying: `zap`. **Including a row where one applies and one
				 *   does not**, because the glyph is about the row: a row changing
				 *   something is changing something. Deliberately not a fourth shape
				 *   for "some" — a partial-state glyph is a mark most readers meet
				 *   once and could not name, and a count is words the moment anyone
				 *   asks for it.
				 * - filled, none applying: `zap-off`, which now has **six** reasons —
				 *   a false condition; the layout declares no modifier of that name;
				 *   an override lost or a larger bonus of its type took the slot; an
				 *   amount will not resolve; a target's own formula reads no
				 *   modifier; and a typed effect with no amount yet.
				 *
				 * **A stray part is rendered, not corrected** — carried as a line of
				 * its own in the form, with the row reading `zap-off` where nothing
				 * else on it applies. §4.2's rule for a Card's stray option, read per
				 * part rather than per cell: rewriting it would be a layout edit
				 * deleting character data, which Constraint 4 and §10 both refuse.
				 */
				if (type === 'modifier') {
					const cell = element(
						'span',
						'sheetsmith-table-modifier-cell',
						td,
					);
					const button = element(
						'button',
						'sheetsmith-table-modifier-button',
						cell,
					);
					button.type = 'button';
					const glyph = element(
						'span',
						'sheetsmith-table-modifier-glyph',
						button,
					);
					glyph.setAttribute('aria-hidden', 'true');

					/*
					 * **Two lists, and the difference between them is §6's "the collapse
					 * is a read and never a write".**
					 *
					 * `stored` is every part the cell holds, so every index the form
					 * addresses is an index into the note and a commit re-joins the
					 * parts the reader did not touch *as their own stored text*.
					 * Building the write list from the collapsed read instead deleted a
					 * repeated name on any unrelated edit — silently, because a repeat
					 * was one enrolment either way and no number moved.
					 *
					 * `enrolled` is what the row is *doing*: a repeated name is one
					 * enrolment, exactly as `scopeModifiers` pushes it, so the glyph,
					 * the `title` and the accessible name's count all read this one and
					 * agree with the arithmetic.
					 *
					 * The residue is that a cell holding one name twice draws three
					 * lines in the form and says "2 applying" — two true answers to two
					 * different questions, which is the same shape §3's tie already
					 * settles. It is reachable only by a hand-edited typo, and the
					 * alternative is deleting bytes.
					 */
					const stored = storedParts(raw);
					const enrolled = cellParts(raw);
					/*
					 * What each part comes to on this row, from the note rather than
					 * from the drafts: a part is resolved against the row a formula
					 * elsewhere reads, so the glyph and the number over the card it
					 * changes cannot say different things. Built once with the cell for
					 * the same reason the breakdown is.
					 */
					const ask = (part: string) =>
						context.modifiers?.outcomes(part, noteRow(), config.label, true) ?? [];
					const applied = rowModifiers(enrolled, ask);
					// Through the shared predicate, which is where "a part applies if
					// any of its changes does" lives: the glyph here, the glyph on a
					// record, the mark on a panel line and the row's own name are one
					// rule, and four copies of it could only be tested for agreeing.
					const applyingParts = applied.filter((one) =>
						applying(one.outcomes),
					).length;
					if (enrolled.length === 0) {
						cell.classList.add('sheetsmith-table-modifier-empty');
					}
					setIcon(
						glyph,
						enrolled.length === 0
							? 'plus'
							: applyingParts > 0
								? 'zap'
								: 'zap-off',
					);

					/*
					 * **The state is in the accessible name, not only in the paint**
					 * (`docs/UI.md` §6), in the level ring's own `${label}: ${state}`
					 * shape rather than a fifth way of saying a control's state. The
					 * parts are not on screen as words, so `aria-label` is the right
					 * carrier here rather than a `title` addition: the visible mark is
					 * a glyph.
					 */
					button.setAttribute(
						'aria-label',
						modifierRowName(label, applied),
					);
					const said = modifierRowText(applied);
					if (said !== null) button.setAttribute('title', said);
					button.setAttribute('aria-haspopup', 'dialog');
					button.setAttribute('aria-expanded', 'false');

					/**
					 * Which cell this panel belongs to, so a rebuild can hand it back.
					 *
					 * The component's id, the row's own position in the note and the
					 * column's key: the three things that identify a cell across a
					 * re-render where the layout has not changed, which is
					 * `view/cell-focus.ts`' own bargain read on a floating surface.
					 * A draft keys by the position its write lands at, so a panel
					 * open across the save's rebuild is handed to the written row.
					 */
					const panelKey = `${config.id}:${rowDraft?.at ?? rowView.at ?? rowView.label}:${column.key}`;

					/**
					 * Rewrite the cell with exactly one part replaced, added or
					 * dropped.
					 *
					 * **Every other part is re-joined as its own stored text, byte for
					 * byte** — Constraint 3's one new rule. The form hands back the
					 * list it was given with one entry changed, so nothing here
					 * re-spells a part the reader did not touch: a canonical join over
					 * the whole cell would quietly canonicalise the others as a side
					 * effect of an unrelated edit, which §10 forbids.
					 */
					const put = (next: readonly string[]) => {
						const text = spellParts(next);
						drafts.set(column.key, text);
						recompute(true);
						commit(text);
					};

					/** Fill an open panel's body with the form, and place it. */
					const fill = (panel: AnchoredPanel<ModifierFormState>) => {
						renderModifierForm(panel.body, panel.state, {
							label: rowLabel(rowView.label),
							// The stored list, never the collapsed one: the form's
							// indices are indices into the note.
							parts: stored,
							outcomes: ask,
							definitions: context.modifiers?.definitions ?? [],
							targets: context.modifiers?.targets ?? [],
							published: context.modifiers?.published ?? [],
							noteTargets: context.modifiers?.noteTargets ?? [],
							states: context.modifiers?.states ?? [],
							buffers: context.modifiers?.buffers ?? [],
							choices: context.modifiers?.choices ?? [],
							groups: context.modifiers?.groups ?? [],
							bonusTypes: context.modifiers?.bonusTypes ?? [],
							// The one import from `obsidian` in this folder, passed on
							// rather than taken again: the allowlist stays one name long.
							icon: (into, name) => setIcon(into, name),
							onCommit: put,
							onPromote: (name, effect) =>
								context.modifiers?.promote(name, effect) ??
								Promise.resolve({
									error: 'This sheet cannot save a modifier to its layout.',
								}),
							announce: (text) => {
								status.textContent = text;
							},
							onResize: () => panel.place(),
						});
						panel.place();
					};

					/*
					 * **The panel stays open across every commit**, which is the best
					 * thing this surface buys over the menu it replaced. A commit
					 * re-renders the sheet, so this button is a *new* button and the
					 * panel — which lives on `document.body` — is handed to it with the
					 * reader's own posture intact.
					 */
					/*
					 * **A `let`, and that is a fix rather than a style.** The panel
					 * this render is *handed* and the panel this press *opens* are
					 * the same object to the reader and two different values here:
					 * read once into a `const`, a second press on a glyph opened in
					 * this render found a null handle and closed nothing, while the
					 * control went on reading `aria-expanded="true"`. So the
					 * disclosure only answered its own attribute after some
					 * unrelated commit had rebuilt the row.
					 */
					let held =
						context.unseen === true
							? null
							: reanchorAnchoredPanel<ModifierFormState>(panelKey, button);
					if (held !== null) {
						button.setAttribute('aria-expanded', 'true');
						fill(held);
					}

					button.addEventListener('click', () => {
						if (openAnchoredPanelKey() === panelKey) {
							// A second press on the same glyph closes it, which is what
							// a control carrying `aria-expanded` owes.
							held?.close();
							return;
						}
						const panel = showAnchoredPanel<ModifierFormState>(
							button,
							`Modifiers on "${rowLabel(rowView.label)}"`,
							panelKey,
							modifierFormState(stored),
							() => {
								button.setAttribute('aria-expanded', 'false');
							},
						);
						held = panel;
						button.setAttribute('aria-expanded', 'true');
						fill(panel);
						/*
						 * Focus moves to the first control on open, which is the
						 * platform's own contract for a `dialog` and is what makes
						 * `aria-haspopup="dialog"` true rather than decorative.
						 *
						 * Unless the form has already placed it, which it does on a row
						 * with no parts: that opens straight into a new effect with
						 * **Value** focused, and the first control is the `Modifier`
						 * select one line above it. Two answers to "where does focus
						 * go" would make the common case land on the wrong field.
						 */
						if (!panel.body.contains(doc.activeElement)) {
							focusFirstControl(panel);
						}
					});
					return;
				}

				// A level column and a toggle are the same control with a
				// different number of states, so they render as one. SPEC §4.2
				// already calls a one-level column "an ordinary toggle"; two
				// adjacent columns doing the same job must not measure
				// differently under the same finger, and a bare checkbox got
				// none of the ring's hit target, coarse sizing, or press.
				if (type === 'level' || type === 'toggle') {
					const graded = type === 'level';
					const count = graded ? levelCount(column) : 1;
					const initial = graded
						? levelOf(column, raw)
						: typedValue(column, raw) === true
							? 1
							: 0;

					/** What the note stores for a level: a count, or yes/no. */
					const stateOf = (level: number) =>
						graded ? String(level) : flagText(level > 0);

					/**
					 * Report a level the reader moved to: the draft it edits, the
					 * row's arithmetic, then the note.
					 */
					const store = (level: number) => {
						drafts.set(column.key, stateOf(level));
						recompute(true);
						commit(stateOf(level));
					};

					if (graded && column.input === 'select') {
						// The chevron rides on a wrapper, since a select carries no
						// pseudo-element, and the mark sits inside the select's own
						// field (`docs/UI.md` §9's menu row): the app draws its own
						// only on `.dropdown`, so a bare select read as a text box.
						const menu = element('span', 'sheetsmith-table-menu', td);
						const select = element(
							'select',
							'sheetsmith-table-select',
							menu,
						);
						for (let i = 0; i <= count; i++) {
							const option = element(
								'option',
								'',
								select,
								levelName(column, i),
							);
							option.value = String(i);
						}
						select.value = String(initial);
						select.setAttribute('aria-label', label);
						renderNotesAt(
							td,
							context.modifiers,
							publishedName(config, rowView, index),
							'sheetsmith-table-has-note',
						);
						let shown = initial;
						// **The guard is kept, and it is dead.** A native `change`
						// does not fire on re-picking the option already chosen, so
						// nothing a reader can do reaches the early return — but the
						// spec fenced this branch off from the extraction, and its
						// own "one behaviour change, named" section exists so that a
						// diff reader can count them. Removing a dead line is not
						// worth being the second. It compares a *running* value, as
						// the `setLevel` it came out of did, rather than the level
						// the cell was rendered at.
						select.addEventListener('change', () => {
							const next = Number(select.value);
							if (next === shown) return;
							shown = next;
							store(next);
						});
						// The value in a face of its own (`ui/select-face.ts`), so a
						// long level name ends in an ellipsis on every engine rather
						// than clipping unmarked.
						drawSelectFace(select);
						return;
					}

					const button = element(
						'button',
						'sheetsmith-level-ring',
						td,
					);
					button.type = 'button';
					/*
					 * **A ring a modifier set draws the modified state**, and a
					 * press still edits the note's (`state-ring.ts`). Asked only on
					 * a row with a name a change can address, so a table with no
					 * such push is the DOM it always was.
					 */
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
					// The ARIA, the tooltip, the touch route and the presses are
					// `ring-control.ts`'s, so a cell and the same control on a card
					// cannot come to disagree about what either of them says.
					bindRingControl({
						...set.ring,
						button,
						column,
						count,
						graded,
						level: initial,
						name: label,
						/*
						 * The column's own `<th>` stands over every cell in it —
						 * **unless the column took it off the sheet**, and this is
						 * derived rather than written `true` because `hideHeading`
						 * was built for exactly this column. `SPEC` §4.2: it is
						 * "for the one whose control names itself", since a word
						 * several times wider than a ring was setting the column's
						 * width against a control that needed none of it — and the
						 * heading stays rendered for assistive tech. So the name is
						 * still in the accessible name and is gone from the *eye*,
						 * which is the fact this parameter is named for, and the
						 * tooltip is then the only route a pointer has to it
						 * (`docs/UI.md` §7's no-hover-only-affordance rule, read
						 * from the other side).
						 */
						nameOnScreen: column.hideHeading !== true,
						onSet: store,
					});
					// The row as the box a form in play tints (D11), and the ring's
					// part of the row's door at its end, so the notes at this
					// cell's name go into that account rather than a mark of their
					// own; a ring nothing set keeps its own note mark, since the
					// ring's press is the ring's.
					const noteName = publishedName(config, rowView, index);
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

				const input = textField(td, raw, type === 'text');
				input.type = 'text';
				// A gloss is a text column's business: a number column is the
				// row's arithmetic and never the note beside it.
				if (type === 'text' && column.secondary === true) {
					input.classList.add('sheetsmith-table-input-secondary');
				}
				input.value = raw;
				input.setAttribute('aria-label', label);
				// A number cell takes the full keyboard, not the numeric keypad:
				// `-1` is an ordinary Bonus and `0.5` an ordinary Weight, and iOS's
				// `numeric` keypad has neither a minus nor a decimal point
				// (`docs/UI.md` §7). A text cell needs no say here.
				if (type === 'number') input.inputMode = 'text';
				renderNotesAt(
					td,
					context.modifiers,
					publishedName(config, rowView, index),
					'sheetsmith-table-has-note',
				);
				bindEditable(input, {
					initial: raw,
					step: type === 'number',
					min: column.min,
					max: column.max,
					onDraft: () => {
						drafts.set(column.key, input.value.trim());
						recompute(false);
					},
					announceCommit: (next) => {
						status.textContent =
							next === ''
								? `${label} cleared`
								: `${label} ${next}`;
					},
					announceRestore: (restored) => {
						// The same undo the card has, and it was silent
						// here: an undo nobody can perceive is not obviously one.
						status.textContent =
							restored === ''
								? `${label} restored to empty`
								: `${label} restored to ${restored}`;
					},
					onCommit: (next) => {
						// Bounds hold however the value arrived: a training
						// level typed as 5 in a two-level system is the same
						// mistake as one stepped there.
						const bounded =
							type === 'number'
								? boundedText(next, column)
								: next;
						if (bounded !== next) {
							// A correction lands on blur, at the moment the cell
							// gives up its hover chrome and goes transparent, so
							// left to itself it is a silent rewrite of what the
							// user typed. Say it, and tint the field long enough
							// that eyes already leaving still catch it.
							input.value = bounded;
							drafts.set(column.key, bounded);
							recompute(true);
							status.textContent = `${label} held to ${bounded}`;
							input.classList.add(
								'sheetsmith-table-input-corrected',
							);
							view?.setTimeout(
								() =>
									input.classList.remove(
										'sheetsmith-table-input-corrected',
									),
								CORRECTION_FLASH,
							);
						}
						commit(bounded);
					},
				});
			};

			/**
			 * The row's name. A declared row's is plain text, because it comes
			 * from the layout; a character's is a field on the shared editing
			 * gesture like every other cell, because it is the row's own data
			 * and the one cell a fixed card never had.
			 *
			 * A wikilink typed here stays plain markdown in the note, so
			 * backlinks, graph view, hover preview and rename all work
			 * (CLAUDE.md 2) — and the sheet draws it as a link, which is
			 * `linked-text.ts`. What stays parked is the `link` column *type*
			 * (§12): a column whose value is always a note, with a picker and a
			 * resolved state as data, which is a different feature.
			 */
			const renderName = () => {
				const cell = element('th', 'sheetsmith-table-name', tr);
				cell.setAttribute('scope', 'row');
				stampCompareName(cell);
				if (!rowView.owned || (rowView.at === null && rowDraft === null)) {
					// A declared row's name is static text from the layout, so it
					// needs the display alone and no field to stack it over.
					paintLinkedText(cell, rowView.label, {
						link: context.link,
						clipping: CELL_CLIPPING,
					});
					return;
				}
				const at = rowView.at;
				const input = textField(cell, rowView.label, true);
				input.classList.add('sheetsmith-table-name-input');
				input.type = 'text';
				input.value = rowView.label;
				// The column's heading alone, where every other cell is named for its
				// row as well: this field's *value* is the row's name, and a reader
				// is given the value with the name, so qualifying it would announce
				// the same word twice.
				input.setAttribute('aria-label', nameHeading);
				/*
				 * **The column's floor** (`docs/UI.md` §4): a hidden copy of what the
				 * cell shows at rest, laid out as text. A field with a percentage
				 * width contributes only its `min-width` to the table's layout, so
				 * with a prose column beside it the name was cut to `6em`; a cell's
				 * min-content is its widest in-flow child, so this floors each cell
				 * at its own name and the column at the longest, with no length
				 * computed here. Not `input.size`, Passport's spelling, which
				 * measures average advances rather than these glyphs, and not
				 * `field-sizing: content`, which moves the row's other cells while
				 * the reader types: this is painted per render, so it moves only
				 * on the rebuild a commit produces.
				 *
				 * `displayText`, the one spelling of what a link shows, so an alias
				 * floors at what is drawn rather than at its source — and plain text
				 * passes through it unchanged, so there is no second decision here
				 * about whether the name is linked. Not `rowLabel`, which names an
				 * empty row for a listener: an empty name floors at nothing and the
				 * field's `min-width` holds. **One text node**, never anchors: the
				 * view restores focus by counting a cell's controls, `a[href]`
				 * among them. `aria-hidden` because the field already gives the name
				 * to assistive tech.
				 */
				const sizer = element(
					'span',
					'sheetsmith-table-name-sizer',
					cell,
					displayText(rowView.label),
				);
				sizer.setAttribute('aria-hidden', 'true');
				bindEditable(input, {
					initial: rowView.label,
					announceCommit: (next) => {
						status.textContent =
							next === ''
								? `${nameHeading} cleared`
								: `${nameHeading} ${next}`;
					},
					announceRestore: (restored) => {
						status.textContent =
							restored === ''
								? `${nameHeading} restored to empty`
								: `${nameHeading} restored to ${restored}`;
					},
					onCommit: (next) => {
						if (rowDraft !== null) {
							commitDraft(rowDraft, { name: next });
							return;
						}
						if (at !== null) {
							report({ rows: { [at]: { name: next } } });
						}
					},
				});
			};

			for (const entry of order) {
				if (entry === null) {
					renderName();
					continue;
				}
				renderCell(entry);
			}
			// The last value's cell, before the delete control's: the door is
			// onto the row's values, and the trailing cell is the row's removal.
			// Never the name cell, which a name-last table draws at the end.
			finishRowDoor(
				lastValueCell(tr),
				modifiersOnName(rowLabel(rowView.label)),
				rowStates,
				rowAccounts,
				'sheetsmith-table-has-note',
			);
			if (open) renderRemove(tr, rowView, rowDraft !== null);

			recompute(true);
			return tr;
		};
		drawn.forEach((rowView) => drawRow(rowView, null));

		/**
		 * Put the drawn rows in `next`'s order by moving the elements already
		 * drawn, rebuilding none (D9): a draft keeps its text, and the draft stays
		 * last. Moving an element that holds focus drops it, so focus goes back.
		 */
		const reorder = (next: RowView[]): void => {
			drawn = next;
			moveKeepingFocus(doc, () => {
				for (const view of next) {
					const tr = rowElements.get(view);
					if (tr !== undefined) body.appendChild(tr);
				}
				if (draftRow !== null) body.appendChild(draftRow);
			});
		};
		/** Stamp each drawn row's stored identity, or take it off when unsorted. */
		const stampKeys = (): void => {
			for (const [view, tr] of rowElements) {
				if (sortKeys.length > 0) stampFocusKey(tr, viewKey(view));
				else tr.removeAttribute(FOCUS_KEY_ATTRIBUTE);
			}
			if (draftRow !== null && openDraftAt !== null) {
				if (sortKeys.length > 0) stampFocusKey(draftRow, `row:${openDraftAt}`);
				else draftRow.removeAttribute(FOCUS_KEY_ATTRIBUTE);
			}
		};
		if (sorting) {
			applySort = (next) => {
				sortKeys = next;
				// A held row is let go by the panel's own press before any change
				// in it can be made, so this order has no row held.
				reorder(drawnOrder());
				stampKeys();
				paintSort();
				context.onSort?.(next);
				// Not every screen reader announces a re-sort, and the panel's
				// controls do not say the list moved (D9).
				status.textContent =
					next.length === 0
						? 'Sort cleared. Rows keep the order of the layout and the note.'
						: sortSentence(next, sortColumns);
			};
		}

		/**
		 * Let the held row go (D11): move it to its sorted place in place, and say
		 * where once. Nothing is rebuilt and nothing reaches the view's sort,
		 * which did not change. Where a write from this render is on its way, the
		 * rebuild it causes replaces this status region, so the sentence goes to
		 * that one instead.
		 */
		const releaseHeld = (): void => {
			const key = heldKey;
			if (key === null) return;
			heldKey = null;
			context.onHoldEntry?.(null);
			const next = drawnOrder();
			const index = next.findIndex((view) => viewKey(view) === key);
			const was = drawn.findIndex((view) => viewKey(view) === key);
			if (index < 0 || index === was) {
				drawn = next;
				return;
			}
			const view = next[index] as RowView;
			const tr = rowElements.get(view);
			const after = next[index + 1];
			const before = after === undefined ? draftRow : (rowElements.get(after) ?? null);
			drawn = next;
			if (tr === undefined) return;
			// The held row alone moves, and it no longer holds focus, so the
			// control the reader moved to keeps it; put back if a move dropped it.
			moveKeepingFocus(doc, () => body.insertBefore(tr, before));
			sayPlacement(context, status, movedSentence('row', index, next.length), wrote);
		};
		const heldRow =
			heldKey === null
				? undefined
				: [...rowElements].find(([view]) => viewKey(view) === heldKey)?.[1];
		if (heldRow !== undefined && context.unseen !== true) holdEntry({ entry: heldRow, release: releaseHeld });
		// What a commit before this render left: where its row went (D10), or a
		// release's sentence (D11). Said once the region is in the tree.
		sayCarried(context, status, sorting, 'row', drawn.length, (key) =>
			drawn.findIndex((view) => viewKey(view) === key),
		);

		if (open) {
			// The control is the last thing in the card, below the rows and below
			// any totals row, and it is a sibling of the scroller rather than a row
			// of the table. That is what pins it: in a cell taller than the rows the
			// box fills the cell and `margin-top: auto` puts the control at its foot,
			// and because it is outside the scroller a sideways scroll never moves
			// it, so its label needs no `position: sticky`. It reverses
			// `open-rows-for-table.md`'s "a row in the row position", for the reason
			// recorded in `table-add-row-pinned-bottom.md`: the control marks the
			// card's foot, and a row stops being one the moment the cell is taller.
			const add = element('button', 'sheetsmith-table-add-button', box);
			markWriteOnly(add, 'remove');
			add.type = 'button';
			// A span rather than the button's own text, so the hover and focus
			// treatments reach the label without reaching the rule above it.
			element('span', 'sheetsmith-table-add-label', add, 'Add row');
			/** The draft's name field, wherever the name column sits. */
			const focusDraftName = (open: Draft) => {
				open.tr
					?.querySelector<HTMLElement>('.sheetsmith-table-name-input')
					?.focus();
			};

			/**
			 * Whether focus arriving at `target` is still the Table's: inside the
			 * component, or inside the panel it anchored, which hangs off
			 * `document.body` and so is outside it in the tree. Another
			 * component's panel is elsewhere.
			 */
			const stillHere = (target: Node): boolean =>
				box.contains(target) ||
				(anchoredPanelHolding(target) ?? '').startsWith(`${config.id}:`);

			discardDraft = (said) => {
				const open = draft;
				if (open === null || open.written) return;
				draft = null;
				open.discarded = true;
				open.stopWatching();
				open.tr?.remove();
				draftRow = null;
				openDraftAt = null;
				if (emptyRow !== null) emptyRow.hidden = false;
				if (!said) return;
				status.textContent = 'New row discarded';
				add.focus();
			};

			add.addEventListener('click', () => {
				// **The press draws, it never writes** (`docs/features/
				// table-add-row-draft.md`). It wrote an empty row here once, on
				// the argument that a new row's identity is its position in the
				// file; that is true of a row holding something to address, and an
				// empty one holds nothing, so a press walked away from left an
				// empty line in the note for good. The draft's first non-blank
				// commit writes the row instead, and nothing is painted
				// optimistically then either: that write always changes the file,
				// so the rebuild always comes (PATTERNS §5), and it draws the real
				// row where the draft was. Focus survives it by parity — the draft
				// is drawn last among the rows with the controls its row will have
				// — and not by accident.
				// One draft at a time, written or not: a draft that has committed
				// is a row on its way in, and a second drawn before the rebuild
				// would land at the same position and write over its cells.
				if (draft !== null) {
					focusDraftName(draft);
					return;
				}
				/*
				 * **Focus leaving the Table discards the draft, judged by where
				 * focus went.** On `focusout` from the Table, one task later, once
				 * the browser has settled where focus lands: inside the Table or
				 * the panel it anchored keeps the draft, and anywhere else in the
				 * document discards it, the body included — unless the window lost
				 * focus, since a reader switching to a browser to look up a weapon
				 * has not walked away (`document.hasFocus()`). A press inside the
				 * Table that lands on nothing focusable sends focus to the body
				 * too, and that is not leaving either, so such a press is
				 * remembered for the one check that follows it. Every listener is
				 * on the Table's own elements but the one-shot release below, so
				 * a rebuild that throws the Table away takes them with it; a
				 * check still pending then finds the Table gone and does nothing.
				 */
				const view = doc.defaultView;
				let pressedInside = false;
				let pending: number | undefined;
				const judge = () => {
					pending = undefined;
					if (!box.isConnected) return;
					const pressed = pressedInside;
					pressedInside = false;
					if (!doc.hasFocus()) return;
					const active = doc.activeElement;
					if (active === null || active === doc.body) {
						if (!pressed) discardDraft(false);
						return;
					}
					if (!stillHere(active)) discardDraft(false);
				};
				const onFocusOut = () => {
					if (view === null || pending !== undefined) return;
					pending = view.setTimeout(judge, 0);
				};
				/*
				 * Remembered until the press settles and no longer: a press that
				 * moves no focus (a caret moved inside a field) has no check to
				 * answer, and left set it would excuse a later fall to the body
				 * from a press outside. Cleared one task after the release, so
				 * the check a focus change during the press scheduled runs first.
				 */
				const unsettle = () => {
					doc.removeEventListener('pointerup', settle, true);
					doc.removeEventListener('pointercancel', settle, true);
				};
				const settle = () => {
					unsettle();
					view?.setTimeout(() => {
						pressedInside = false;
					}, 0);
				};
				const onPress = () => {
					pressedInside = true;
					doc.addEventListener('pointerup', settle, true);
					doc.addEventListener('pointercancel', settle, true);
				};
				box.addEventListener('focusout', onFocusOut);
				box.addEventListener('pointerdown', onPress, true);
				const stopWatching = () => {
					box.removeEventListener('focusout', onFocusOut);
					box.removeEventListener('pointerdown', onPress, true);
					unsettle();
					if (pending !== undefined) view?.clearTimeout(pending);
					pending = undefined;
				};
				const at =
					data === null
						? (config.rows ?? []).length
						: rowNames(data).length;
				const open: Draft = {
					tr: null,
					at,
					written: false,
					discarded: false,
					stopWatching,
				};
				draft = open;
				const tr = drawRow(
					{
						label: '',
						declared: null,
						at: null,
						owned: true,
						position: views.length,
					},
					open,
				);
				open.tr = tr;
				draftRow = tr;
				openDraftAt = at;
				if (emptyRow !== null) emptyRow.hidden = true;
				// Escape anywhere in the draft takes it away; `editable.ts` has
				// already put the field back and blurred it on the same keystroke.
				tr.addEventListener('keydown', (event) => {
					if (event.key === 'Escape') discardDraft(true);
				});
				status.textContent = 'New row';
				focusDraftName(open);
			});
		}

		// The totals row, under the last row rather than off in a component of
		// its own: for a load list the number the mechanic exists for *is* the
		// total, and it belongs next to the rows it counts.
		if (columns.some((column) => column.total === true)) {
			const foot = element('tr', '', element('tfoot', '', grid));
			const totals: { column: TableColumn; el: HTMLElement }[] = [];
			for (const entry of order) {
				if (entry === null) {
					// The name column is sticky, so this cell carries that class
					// too — otherwise "Total" slides out from under its own column
					// on a phone-width sheet while the numbers stay put.
					const cell = element(
						'th',
						'sheetsmith-table-name',
						foot,
						'Total',
					);
					cell.setAttribute('scope', 'row');
					continue;
				}
				const column = columns[entry] as TableColumn;
				const cell = element(
					'td',
					`sheetsmith-table-${columnType(column)}`,
					foot,
				);
				if (column.total !== true) continue;
				// The same class the computed cells use, for its tabular figures:
				// a total must not twitch while a cell above it is being typed.
				totals.push({
					column,
					el: element('div', 'sheetsmith-table-value', cell),
				});
				// After the sum, where a note was pushed at the total's own name.
				renderNotesAt(
					cell,
					context.modifiers,
					`${config.id}.${column.key}`,
					'sheetsmith-table-has-note',
				);
			}
			if (open) element('td', 'sheetsmith-table-remove', foot);
			// The end column's total takes the row end's room, as its heading does.
			stampRowEnd(lastValueCell(foot));

			const view = doc.defaultView;
			let pending: number | undefined;
			paintTotals = (settled) => {
				if (pending !== undefined) {
					view?.clearTimeout(pending);
					pending = undefined;
				}
				const sums = totals.map(({ column }) =>
					columnTotal(column, counted),
				);
				const paint = () => {
					totals.forEach(({ el }, i) => {
						const total = sums[i] as ColumnTotal;
						const missing = 'unreadable' in total;
						el.textContent = missing ? '?' : String(total.sum);
						el.classList.toggle(
							'sheetsmith-table-unresolved',
							missing,
						);
						if (missing) {
							el.setAttribute(
								'title',
								`${total.unreadable} is not a number, so this column has no total.`,
							);
						} else {
							el.removeAttribute('title');
						}
					});
				};
				// A draft on its way to a number passes through states that are
				// not wrong yet — "-" before "-1" — so an unreadable total waits
				// out UNRESOLVED_DELAY and keeps the last good number until then.
				// A commit, a bounds correction, or a level change is settled and
				// shows the truth at once. The same rule the computed cells above
				// follow, because they are the same kind of number.
				if (
					settled ||
					sums.every((total) => !('unreadable' in total))
				) {
					paint();
					return;
				}
				pending = view?.setTimeout(() => {
					pending = undefined;
					paint();
				}, UNRESOLVED_DELAY);
			};
			paintTotals(true);
		}
		// Last, once every cell that will hold a mark holds it: a noted column
		// reserves the mark's slot in its other cells, so its values line up,
		// and the row-end column holding a ring's door keeps the door's slot
		// the same way, the door being the note mark's box.
		reserveNoteSlots(grid, [STATE_DOOR_CLASS]);
	},
};
