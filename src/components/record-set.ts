/*
 * Record set — a list of records the character adds, where a record carries
 * prose too long for a cell (SPEC §4.2). Covers a spellbook, a features and
 * traits list, a feats list, an abilities list.
 *
 * **It is not a Table with more configuration**, and that question was asked
 * before this file existed, because the catalog has refused to grow five times.
 * The test §12 sets is to name in one sentence what this has that a Table does
 * not, and exactly one sentence survives it: **a record has a body, and a
 * markdown table row has nowhere to keep one.** `|` splits a cell and a newline
 * ends the row, so a per-record body cannot be held without changing the file
 * format — and every one of the five folds held storage constant. A fold that
 * has to change the file format is not a fold.
 *
 * Three things it deliberately does *not* claim as the difference, because all
 * three are already Table's and repeating them is how this component gets
 * redesigned by the next reader. A typed ` when ` clause on a modifier already
 * makes a change conditional on the row's own toggle. A wikilink in a row name
 * is already a live link. And per-row scope, typed columns and aggregates are
 * already there.
 *
 * **The unit is a Record**, and its storage is one `###` block per record: the
 * heading is the name, a `sheet` fence under it holds the typed fields, and
 * everything after the fence is the body. That is Rich text's shape one level
 * down, and it is what Constraints 2 and 3 are satisfied by:
 *
 * - **No wikilink inside a fence, and the *inputs* are where that is actually
 *   held.** The claim used to be that no field type this component offers can
 *   hold one — a `text` field was refused as a configuration error unless it was
 *   the field the list is grouped by (`docs/features/free-text-group-key.md`),
 *   and is now a short phrase any record may hold, grouped or not
 *   (`docs/features/record-set-text-fields.md`) — and that was true of the
 *   *type* and false of the *input*. A `number` field is an
 *   `<input type="text">` and `boundedText` leaves text that is not a number
 *   exactly as typed, so a pasted `[[Ring]]` reached the fence; a scan over the
 *   offered types could not see it. Every free-text route into a fence entry now
 *   goes through `refuseLink`. The link-bearing halves of a record, its heading
 *   and its prose, are plain markdown, so backlinks, graph view, hover preview
 *   and rename propagation all work.
 * - **Parse then serialise is byte-identical per record**, because
 *   `parse/records.ts` keeps every byte in a piece and rejoins them, the fence
 *   keeps its own spelling through `parse/fenced.ts`, the prose keeps its
 *   framing through `parse/markdown-body.ts`, and a `number` entry keeps its own
 *   spelling of the slash through `parse/bounded-entry.ts`. `RecordEntry.fields`
 *   holds the note's own bytes whatever an entry carries — the split into a
 *   value and its ceiling happens *above* `read`, wherever this component turns
 *   a stored entry into a value — so `writeFenced`'s "rewrite only the lines
 *   whose value changed" comparison sees an identical string for anything the
 *   reader did not touch.
 *
 * **It publishes no names at all.** `<id>.<name>` is a fixed-row mechanism — a
 * name a formula can write has to be knowable when the formula is written — and
 * every record here is the character's, so there is no `scopeValues` and
 * `spells.Fireball` fails as an unknown name exactly as `inventory.Dagger` does.
 * What it publishes instead is the two members that need no names: `scopeRows`,
 * so `count(spells, Prepared)` is arithmetic the layout writes, and
 * `scopeModifiers`, so a record pushes at names it has never heard of.
 *
 * **Failure is per record rather than per section**, which is the one departure
 * from Table. A section holding forty spells must not be blanked by one
 * hand-typed colon, so a record whose fence will not read draws its name, its
 * body and a problem line, and every other record goes on working. `read` fails
 * for one case only: a configuration this component refuses.
 */

import { setIcon } from 'obsidian';
import {
	bindEditable,
} from '../interaction/editable';
import { armRegister, bindArmToConfirm } from '../interaction/arm-to-confirm';
import { markWriteOnly } from '../interaction/write-only';
import { markViewOnly } from '../interaction/view-only';
import { withCeiling } from '../parse/bounded-entry';
import { fencedKeyProblem } from '../parse/fenced';
import { cellParts } from '../parse/modifier-cell';
import {
	GroupReading,
	groupMatchKey,
	groupRecords,
	OTHER_KEY,
	RecordGroup,
} from '../parse/record-groups';
import { joinRecords, splitRecords } from '../parse/records';
import { pairRecords } from '../parse/record-pairing';
import { mergeAddedParts } from './compare-merge';
import { stampComparePart, stampCompareRow, stampFrame } from './compare-part';
import { conditionReads, heldCondition } from '../formula/field-condition';
import { BODY_PLACEMENT } from './column-types';
import {
	boundedText,
	formatComputed,
	typedValue,
} from './typed-value';
import {
	CompareMark,
	ComponentConfig,
	ComponentDefinition,
	FieldValue,
	ModifierPush,
	ModifierSource,
	OPENS_RECORD_ATTRIBUTE,
	OPENS_TIE_ATTRIBUTE,
	PickGroup,
	PickGrouping,
	ReadResult,
	RESET_CONDITION_FIELD,
	ResetBinding,
	ResetColumn,
	ResetContext,
	ResetResult,
	RowsSource,
	RowValues,
	SheetTrial,
	showsOwnLabel,
	SortKey,
} from '../types';
import { levelCount, levelIndex, levelName, levelOf, parseLevel } from './level-ring';
import {
	AddedRecord,
	editRecords,
	fieldLabel,
	fieldType,
	noMaximum,
	RecordEntry,
	RecordField,
	recordEntries,
	recordLabel,
	RecordList,
	recordsOwnMax,
	recordValues,
	recordViews,
	recordWrites,
	storedFields,
	storedLayer,
	storedValue,
	admittedRecords,
	fieldReset,
	recordCount,
	recordNoun,
	resetColumnsOf,
	resetOutcome,
} from './record-fields';

import {
	drawRecordBody,
	drawRecordModifier,
	drawRecordName,
	drawRecordNumber,
	bindDisclosure,
	CLOSED_ICON,
	OPEN_ICON,
	RecordHost,
	REMOVE_ICON,
	recordRefusalNotice,
	shiftOpenRecords,
	recordRefusals,
} from './record-controls';

export type { RecordEntry, RecordField } from './record-fields';
import { TEXT } from '../en';
import { messageOf } from '../error-message';
import { tieOf } from '../parse/compendium';
import { EntryReading, orderEntries, withHeldLast } from '../parse/entry-order';
import { setupOf } from './picked-setup';
import { convertPlain, PickedField, PickList, PickReaders, pickRecord, pickTogether, pickWord, reservedKeyProblem, sourceLine, takesEntryValue } from './picked-record';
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
import {
	announceAfterRender,
	armMove,
	movedSentence,
	sayCarried,
	sayPlacement,
} from '../interaction/placement-notice';
import { FOCUS_KEY_ATTRIBUTE, stampFocusKey } from '../ui/focus-key';
import { moveKeepingFocus } from '../ui/move-keeping-focus';
import { fitTier, type LineField, stripPricedFields } from './record-line-fit';
import { bindRingControl } from './ring-control';
import {
	sampleFlag,
	sampleNumber,
	samplePart,
	sampleSeed,
	sampleText,
} from './sample-values';
import { flagText, isFlagSet } from './stored-flag';
import { element } from '../ui/element';
import { drawSelectFace } from '../ui/select-face';
import { countOf, nounInSentence, pluralInSentence } from '../ui/noun-in-sentence';
import { showPopover } from '../ui/popover';
import { revealWhenTruncated } from '../ui/truncation';

/**
 * The largest field count the stylesheet tabulates a strip threshold for.
 *
 * A list with more fields than this takes the last entry, which is a residue
 * and not a case: a record with nine fields already wraps at any width today.
 *
 * Exported so `styles.test.ts` can hold the stylesheet's table to it: raising
 * this alone stamps a class no threshold rule answers, and the strip then never
 * draws for that count with nothing red to say so.
 */
export const MAX_TABULATED_FIELDS = 8;

/**
 * Which list's **Add** control was pressed, and how many records it held at the
 * time, so the render that follows can put focus in the new record's name.
 *
 * **Held across the rebuild because nothing else can hold it.** A press on
 * **Add** writes the note, the sheet re-renders, and the button the reader
 * pressed is gone — so the component that wants to land focus somewhere no
 * longer exists by the time the record does. `view/cell-focus.ts` cannot answer
 * it either: it restores by a control's *index* inside the cell, and a new
 * record's controls sit before the add button, so the index the reader was on
 * now names the new record's chevron rather than its name field. The press
 * therefore blurs the button before reporting the change — which makes the
 * view's capture return null, since focus has left the sheet — and this says
 * which list gets the landing.
 *
 * **Keyed and checked before use, and cleared only by the render it belongs
 * to**, which is `ui/anchored-panel.ts`'s actual shape rather than "module-level
 * state" in general: that module keys its one panel and `reanchorAnchoredPanel`
 * hands back null for any other key, and it never clears a key that is not its
 * own. Read as a bare "the id of whoever pressed Add", cleared unconditionally
 * by every render, this was **broken on any sheet with two Record sets on it**:
 * the view draws every component in one pass, so the list that draws first
 * consumed the flag the list that draws second had set, and focus landed
 * nowhere on a control that had blurred itself. Layout-order dependent, silent,
 * and reachable in the harness fixture today.
 *
 * **The count is what makes it a one-shot rather than a standing flag.** A write
 * that never lands produces no re-render at all, so a bare id would sit armed
 * until some later unrelated render of that same list stole focus into its last
 * record. The landing fires only where the list actually grew, which is the
 * observable fact the press was waiting for.
 *
 * `picked` is the ties a pick from a compendium wrote, and none for **Add**. The
 * picker outlives the render that opened it, so a pick's first record is counted
 * back from the list's end rather than on from the count that render took, and
 * the records there have to hold those ties: a pick that failed to save must not
 * be announced by a later **Add**. It arrives with its real name, so the landing
 * scrolls to it and leaves the name unselected.
 */
let awaitingAdd: { id: string; held: number; picked: readonly string[] } | null = null;

/**
 * Which control of which record, in which list, the reader has just edited so
 * that the record regrouped, and the group it is now in.
 *
 * **`awaitingAdd`'s shape and for its reason.** Regrouping moves the record, so
 * the view's restore — which finds a control by its index among the cell's
 * controls — would name another record's control. The edit releases focus before
 * reporting, which makes the view's capture return null, and this says where the
 * landing goes. Armed only where focus was on the control and the record's group
 * actually changed, so a blur that committed while focus went elsewhere never
 * takes it back; and consumed only by a render in which that record is in the
 * group the edit named, so a write that never lands cannot leave it armed to
 * steal focus from some later render.
 */
let awaitingKeyEdit: {
	id: string;
	at: number;
	index: number;
	key: string;
} | null = null;

export interface RecordSetConfig extends ComponentConfig {
	type: 'record-set';
	recordName?: string;
	hideLabel?: boolean;
	/**
	 * Off unless asked for, and drawn only where there is something to name: a
	 * strip over an empty list would label nothing, so the list is exactly the
	 * unheaded one until it holds a record that read.
	 */
	fieldHeadings?: boolean;
	/**
	 * Display only: nothing in the note or in a formula knows it. Matched to a
	 * field's key trimmed and case-insensitively, as `write` matches a delta's
	 * keys, and a key that names nothing usable draws the list ungrouped with a
	 * line saying why rather than failing `read`.
	 */
	groupBy?: string;
	/**
	 * The kind of compendium entry **From compendium** offers here, by id. While
	 * it is set no field may be keyed `Compendium entry`, whether or not the
	 * layout still names a system (`docs/features/compendium.md`, **Q8**).
	 */
	compendiumKind?: string;
	/** A picked record's text, with `{field}` for each of the entry's values. */
	compendiumBody?: string;
	fields?: PickedField[];
}

export interface RecordSetData extends RecordList {
	/**
	 * Records by their position among the `###` blocks, 0 first. Read fills
	 * every position; an edit reports only the positions it touched, so a commit
	 * racing a rebuild cannot write back a stale sibling.
	 *
	 * **Position, not the record's name.** Two records called "Shield" are two
	 * records, and neither is unreachable — which is the defect keying by name
	 * produced on Table and the reason that rule was settled. It is safe here for
	 * the same reason it is safe there: nothing outside this component ever sees
	 * an index, because no formula can name a record.
	 */
	records: Record<number, Partial<RecordEntry>>;
	/** Records to append, in order. */
	added?: readonly AddedRecord[];
	/** Positions to remove, as read. */
	removed?: readonly number[];
}

/*
 * A field's compare key: what `compare` names an added one by and what
 * `render` stamps its cell with, spelled once so the two cannot drift.
 */
function fieldPartKey(field: RecordField): string {
	return field.key.trim().toLowerCase();
}

/** Whether this field draws inside the opened record rather than on its summary line. */
function inBody(field: RecordField): boolean {
	return field.placement === BODY_PLACEMENT;
}

/**
 * The condition this component will evaluate for a field: its text, a
 * hand-written answer, or null where the field is simply always shown.
 *
 * **Null for a condition naming the field's own key**, which is the refusal:
 * a `Uses` shown when `Uses > 0` hits zero, vanishes under the cursor, and is
 * reachable again only through a reset. The editor reports it under the field's
 * **Shown when**; here it is not evaluated at, and it draws no problem line,
 * because it is a layout error rather than a condition that failed. The
 * predicate is `formula/field-condition.ts`'s, which the editor calls too.
 */
function honouredCondition(field: RecordField): string | boolean | null {
	const held = heldCondition(field.visibleWhen);
	if (typeof held === 'string' && conditionReads(held, field.key)) return null;
	return held;
}

/**
 * A summary field as `record-line-fit.ts` sizes it: its kind as drawn, and the
 * words it draws that its width depends on.
 */
function lineFieldOf(field: RecordField): LineField {
	const type = fieldType(field);
	if (type === 'computed') return { kind: 'computed' };
	if (type === 'modifier' || type === 'toggle') return { kind: 'mark' };
	if (type === 'level') {
		if (field.input !== 'select') return { kind: 'mark' };
		const options: string[] = [];
		for (let level = 0; level <= levelCount(field); level++) {
			options.push(levelName(field, level));
		}
		return { kind: 'select', options };
	}
	if (type === 'text') return { kind: 'text', name: fieldLabel(field) };
	return {
		kind: 'number',
		name: fieldLabel(field),
		ceiling: recordsOwnMax(field)
			? 'typed'
			: field.max !== undefined
				? { fixed: String(field.max) }
				: 'none',
	};
}

/**
 * Whether Group by names this field key: trimmed, case-insensitive, and never a
 * blank. **The one rule** `groupingOf` finds its field by, so the field that
 * groups the list and the text field that takes the group key's cap, type-ahead
 * and regroup are always the same field.
 */
function namesKey(groupBy: string | undefined, key: string | undefined): boolean {
	const wanted = (groupBy ?? '').trim().toLowerCase();
	return wanted !== '' && wanted === (key ?? '').trim().toLowerCase();
}

/**
 * Configuration errors, each on this component alone and each naming its fix
 * (SPEC §10).
 *
 * Every one of them is about something the shared columns editor is willing to
 * offer and this component cannot hold, which is the cost the columns field's
 * reuse carries: the field is Table's shape, so it offers settings that mean
 * nothing here. Reported rather than ignored, which is exactly how Table already
 * handles a `total` on a text column.
 *
 * **A text field is not one of them, grouped or not**
 * (`docs/features/record-set-text-fields.md`). The columns field leaves `type`
 * out for its own default, which is `text`, so a field a hand-edited layout
 * left untyped is a text field and draws as one. What a text field cannot do —
 * publish, total, reset, be read by a formula — is held by type where each of
 * those is decided, not refused here.
 */
function configError(config: RecordSetConfig): string | null {
	const noun = nounInSentence(recordNoun(config));
	const seen = new Set<string>();
	for (const field of config.fields ?? []) {
		const key = (field.key ?? '').trim();
		if (key === '') {
			// The only one of these nine that named no fix when it was written, which
			// criterion 20 requires of every one of them. The fix is the file format:
			// a fence entry is `key: value`, so a field with nothing to the left of
			// the colon has nowhere to be stored.
			return `Every field needs a key: a ${noun}'s fields are stored one per line as "key: value", so a field with no key has nowhere to be written. Give it one, or remove it.`;
		}
		// Validated because the file format requires it, not because it is tidy:
		// the rule and its reason are the fence's own (`parse/fenced.ts`).
		const problem = fencedKeyProblem(key);
		if (problem !== null) {
			return `The field "${key}" ${problem}. Rename it under Fields in the layout editor.`;
		}
		// Only while a kind is named: a list that picks nothing may use the key.
		const reserved = kindOf(config) === '' ? null : reservedKeyProblem(key);
		if (reserved !== null) return reserved;
		if (seen.has(key.toLowerCase())) {
			return `Two fields are both called "${key}".`;
		}
		seen.add(key.toLowerCase());
		if (field.total === true) {
			return `The field "${key}" cannot show a total, because a list of ${noun}s draws no totals row for one to sit in. Add it up from elsewhere on the sheet with sum(${config.id}, ${key}), or turn the total off.`;
		}
		if (field.publish === true) {
			return `The field "${key}" cannot be published per ${noun}, because every ${noun} is the character's and a name a formula reads has to be knowable when the formula is written. Read the list with count(${config.id}, <expression>) or sum(${config.id}, <expression>) instead, or turn publishing off.`;
		}
		if (field.levels !== undefined && field.levels.length < 2) {
			// The first name is what "none" is called, so a single name describes
			// a field with no level to reach.
			return `The field "${key}" needs at least two level names, starting with the one for none.`;
		}
		if (field.levels?.some((entry) => parseLevel(entry).name === '')) {
			// A level with only a glyph has nothing to be called: the name is what
			// a screen reader is given and what a dropdown lists.
			return `The field "${key}" has a level with a mark but no name.`;
		}
		// **Only where the ceiling is the field's.** Where it is the record's,
		// `config.max` is not read at all, so reporting a relation between two
		// numbers the component ignores would send an author to fix a number
		// nothing uses. A `max` declared beside `maxSource: 'record'` is not an
		// error either: it is simply unused, and it survives untouched, so
		// switching back restores the previous reading exactly.
		if (
			!recordsOwnMax(field) &&
			field.min !== undefined &&
			field.max !== undefined &&
			field.min > field.max
		) {
			return `The field "${key}" has a minimum of ${field.min} above its maximum of ${field.max}. Lower the minimum, or raise the maximum.`;
		}
	}
	return null;
}

/** The kind of compendium entry this list picks, or `''` where it picks none. */
function kindOf(config: RecordSetConfig): string {
	return typeof config.compendiumKind === 'string' ? config.compendiumKind.trim() : '';
}

/** This list as an entry is converted for it. */
function pickList(config: RecordSetConfig): PickList {
	const grouping = groupingOf(config);
	return {
		label: config.label,
		noun: recordNoun(config),
		fields: config.fields ?? [],
		template: typeof config.compendiumBody === 'string' ? config.compendiumBody : '',
		...(grouping !== null && 'field' in grouping ? { groupedBy: grouping.field.key } : {}),
		...(grouping !== null && 'field' in grouping && fieldType(grouping.field) === 'text'
			? { group: { key: grouping.field.key, limit: GROUP_NAME_LIMIT } }
			: {}),
	};
}

/**
 * What `groupBy` makes of this list: the field it names, a sentence for why it
 * names none that can group, or null where the layout asks for no grouping.
 *
 * **A sentence and not a `configError`**, because a grouping that cannot be drawn
 * leaves a working list: `read` stays whole and the records draw ungrouped under
 * the line. The types it accepts are named here and only here, so a later key
 * type is one clause.
 */
function groupingOf(
	config: RecordSetConfig,
): { field: RecordField; index: number } | { problem: string } | null {
	const wanted = (config.groupBy ?? '').trim();
	if (wanted === '') return null;
	const fields = config.fields ?? [];
	const index = fields.findIndex((field) => namesKey(wanted, field.key));
	if (index === -1) {
		return {
			problem: `Group by is "${wanted}", and this list has no field with that key. The records are shown ungrouped. Name one of its fields in the layout editor, or clear Group by.`,
		};
	}
	const field = fields[index] as RecordField;
	const type = fieldType(field);
	if (type !== 'level' && type !== 'number' && type !== 'text') {
		return {
			problem: `Group by is "${wanted}", which is a ${type} field. Records can be grouped by a level, number or text field only. The records are shown ungrouped. Name one in the layout editor, or clear Group by.`,
		};
	}
	return { field, index };
}

/**
 * Which group a record's stored entry belongs to, or null where it belongs to
 * none and goes under Other.
 *
 * **The stored value, never a modifier-adjusted one, read the way a formula
 * reads it.** A number goes through `typedValue`, so `3`, `03` and ` 3.0 ` are
 * one group and `sum(spells, Level)` agrees with the header about what a record
 * is worth; text that is not a number has no value. A level is read as `levelOf`
 * reads it — blank and non-numeric are 0, the first name — **except that it is
 * not clamped**: an index that rounds outside the list has no name to sit under,
 * and filing it under the nearest one would put a record in a class it was never
 * given. A record whose fence will not read has no value at all.
 */
export function groupReading(
	field: RecordField,
	entry: Readonly<Record<string, string>>,
	error: string | null,
): GroupReading | null {
	if (error !== null) return null;
	const raw = storedValue(field, entry[field.key]);
	if (fieldType(field) === 'text') {
		// The match key groups and the first spelling heads, so retyping a capital
		// moves nothing. A blank value has no group, and `other` is Other's own.
		const key = groupMatchKey(raw);
		return key === '' ? null : { key, order: 0, label: raw.trim() };
	}
	if (fieldType(field) === 'number') {
		const value = typedValue(field, raw);
		return typeof value === 'number'
			? { key: String(value), order: value }
			: null;
	}
	const level = levelIndex(raw);
	if (level < 0 || level > levelCount(field)) return null;
	return { key: String(level), order: level };
}

/** What a group's header calls it. */
function groupName(
	field: RecordField,
	group: RecordGroup<RecordEntry>,
): string {
	const key = group.key;
	if (key === OTHER_KEY) return 'Other';
	// The first-seen spelling, never the match key: a header reads as typed.
	if (fieldType(field) === 'text') return group.label ?? key;
	if (fieldType(field) === 'level' && field.levels !== undefined) {
		return levelName(field, Number(key));
	}
	return `${fieldLabel(field)} ${key}`;
}

/**
 * How this list groups what it picks, or undefined where no compendium field says
 * which group an entry would land in: it is then every entry's group.
 *
 * **The group is `groupReading`'s, on what the value would be stored as**, so a
 * heading in the picker is where the record lands.
 */
function pickGrouping(
	list: PickList,
	/** The groups the sheet draws now, whose spelling a new record's goes under. */
	drawn: readonly RecordGroup<RecordEntry>[],
	start: RecordGroup<RecordEntry> | null,
): PickGrouping | undefined {
	const field = list.fields.find(({ key }) => key === list.groupedBy);
	if (field?.from === undefined || !takesEntryValue(field)) return undefined;
	const named = (group: RecordGroup<RecordEntry>, order: number): PickGroup => ({ key: group.key, name: groupName(field, group), order });
	return {
		field: field.from,
		fills: field.key,
		of: (value) => {
			const { stored } = value === undefined ? { stored: null } : convertPlain(field, value, list.group);
			const reading = groupReading(field, stored === null ? {} : { [field.key]: stored }, null);
			// What a text key would head as Other is Other's, as `groupRecords` has it.
			const [one] = groupRecords([null], () => reading);
			const key = one?.key ?? OTHER_KEY;
			const held = drawn.find((group) => group.key === key);
			return named(held ?? { key, label: reading?.label, members: [] }, key === OTHER_KEY ? Infinity : (reading?.order ?? 0));
		},
		...(start === null ? {} : { start: named(start, 0) }),
	};
}

/** Group names a sample text field cycles through, by record. */
const SAMPLE_GROUPS = ['Fighter', 'Wizard', 'Cleric'] as const;

/** The longest group name a player may type, in code points. */
const GROUP_NAME_LIMIT = 40;

/** The class a group wears while its body is collapsed, which its header's corners read. */
export const GROUP_COLLAPSED_CLASS = 'sheetsmith-record-group-collapsed';

/** What one field holds in a sample, or null where it stores nothing. */
function sampleField(
	field: RecordField,
	record: number,
	at: number,
	/** Whether Group by names this field, which only a text field reads. */
	isKey: boolean,
): string | null {
	switch (fieldType(field)) {
		case 'number': {
			/*
			 * A declared ceiling is what a uses counter has, and a sample sitting at
			 * it would draw a full counter where a partial one says more — so a
			 * bounded field takes `samplePart` and an unbounded one the sequence.
			 *
			 * **A partial of a partial per record, because one partial gave both
			 * records the same number.** A design review found `Feature 1 / Uses 2`
			 * beside `Feature 2 / Uses 2` and `Spell 1 / Level 5` beside
			 * `Spell 2 / Level 5`: `samplePart` reads the *ceiling*, which is the
			 * field's and not the record's, so a bounded number was a column
			 * constant where the flag beside it correctly alternated — and an author
			 * could not see that a number field varies per record. Applied once more
			 * per record, so record 0 is a partial of the ceiling and record 1 a
			 * partial of that. A ceiling of 1 or 2 has one partial value and both
			 * records show it, which is `samplePart`'s own rule rather than this
			 * one's, and is the honest answer for a once-per-rest counter.
			 */
			/*
			 * **Under `maxSource: 'record'` the ceiling varies per record too**,
			 * which is the direct extension of the rule above rather than a new
			 * one: the thing an author has just turned on is precisely that the
			 * ceiling is the record's, and `Uses 2 / 3` beside `Uses 1 / 2` says
			 * that where `Uses 2 / 3` beside `Uses 1 / 3` would say the opposite.
			 * The ceiling is `sampleNumber` of this list's own seed and the value
			 * a partial of it, so two record sets in one layout do not draw the
			 * same two pairs. Composed through `withCeiling`, so the canonical
			 * ` / ` is forced rather than chosen — `contract.test.ts` already
			 * drives every sample through this component's own read and write.
			 */
			if (recordsOwnMax(field)) {
				const ceiling = sampleNumber(at);
				const value = boundedText(String(samplePart(ceiling)), {
					type: 'number',
					min: field.min,
					max: ceiling,
				});
				return withCeiling(value, String(ceiling));
			}
			if (field.max === undefined) {
				return boundedText(String(sampleNumber(at)), field);
			}
			let raw = Math.floor(field.max);
			for (let step = 0; step <= record; step++) raw = samplePart(raw);
			return boundedText(String(raw), field);
		}
		case 'toggle':
			return flagText(sampleFlag(record));
		case 'text':
			// Two groups from the first two sample records, so the canvas draws a
			// grouped list the moment a text field is the key. Any other text field
			// is a phrase per record, named for its field as a record's name is for
			// its noun, so `Duration 1` beside `Duration 2` says it varies.
			return isKey
				? (SAMPLE_GROUPS[record % SAMPLE_GROUPS.length] as string)
				: sampleText(fieldLabel(field), record);
		case 'level':
			// A level is a flag with a ladder in it, so it answers both rules at
			// once: alternate records carry a level at all, and the level they
			// carry is partway up rather than at the top.
			return String(
				sampleFlag(record) ? samplePart(levelCount(field)) : 0,
			);
		// A modifier field is left empty, and that is the one rule here about
		// something other than looking plausible: a name in it enrols the record
		// in one of the *layout's* definitions, and a layout the author is still
		// building may declare none — so a sample that named one would put a
		// problem on screen the author did not cause. A computed field stores
		// nothing at all.
		default:
			return null;
	}
}

/**
 * What a binding naming no field needs before any record is looked at, or why
 * it cannot apply: `formula`'s one amount, resolved in sheet scope, and `full`'s
 * check that every field-owned ceiling exists. What each field is then written as
 * is `fieldWrite`'s, which the binding naming a field calls too.
 */
type ResetWrite =
	| { error: string }
	| {
			/** The amount `formula` writes; absent for `full` and `empty`. */
			amount?: number;
	  };

function resetWrite(
	config: RecordSetConfig,
	reset: ResetBinding,
	context: ResetContext,
): ResetWrite {
	if (reset.action === 'empty') {
		// Emptying needs nothing resolved: zero is zero whatever the ceiling is,
		// and a list whose ceilings are broken can still be spent.
		return {};
	}
	if (reset.action === 'formula') {
		const value = context.resolve('reset.to', {});
		// Two failures, not one, which is Track's own shape: a formula that would
		// not resolve at all, and one that resolved to something that is not a
		// number. Reported apart because the fix differs — define the name, or
		// write an expression that comes to a count — and reporting the second as
		// "its reset formula is empty" sent the author looking at a formula that
		// is right there.
		if (value === null) {
			return {
				error:
					context.explain('reset.to', {}) ??
					'its reset formula is empty.',
			};
		}
		const number = Number(value);
		if (!Number.isFinite(number)) {
			return {
				error: `its reset formula produced "${String(value)}", which is not a number.`,
			};
		}
		return { amount: number };
	}
	/*
	 * `full`, and the whole of the work is here.
	 *
	 * **A field whose ceiling is the field's fails naming the field where it
	 * declares none**, unchanged: the layout stated one ceiling for every
	 * record, so a missing one is a configuration nobody can act on from the
	 * sheet (SPEC §6).
	 *
	 * **A field whose ceiling is the record's is not checked here at all, and a
	 * record that has set none is skipped rather than failed.** The two
	 * situations are not the same failure. A field with no `max` has nothing the
	 * button was for on any record; a *record* with no ceiling is, in the
	 * ordinary case, a record that is not a counter — a passive trait on a
	 * features list whose `Uses` is blank on purpose. Failing the component
	 * would mean one passive trait refusing a Long Rest for thirty spells, which
	 * is §6's "refusing the whole rest because one component is misconfigured is
	 * a worse answer" one level in. Nothing is reported and nothing needs to be:
	 * the record whose counter did not move is the record showing `—` in the
	 * ceiling slot, in the list the reader is already looking at.
	 *
	 * **A record whose ceiling is a formula that will not work out is skipped the
	 * same way, and that one is counted** (`skipsUnreadCeiling`,
	 * `docs/features/record-ceiling-formula.md`): it is a counter the reader meant,
	 * so the confirmation and the report say how many, through the result's
	 * `skipped`. One record's broken `prfo` says nothing about another's `prof`,
	 * so it never fails the list — unlike `where` or a per-record `to`, each one
	 * statement by the author applied to every record.
	 *
	 * **And it must not write 0.** `full` means restore to the ceiling; where
	 * there is none there is nothing to restore to, so nothing is written — a
	 * zero would be a value the reader never asked for in the one action whose
	 * job is to put a number back, which is the defect `formula` was corrected
	 * for above.
	 */
	const missing = storedFields(config.fields).find(
		(field) =>
			fieldType(field) === 'number' &&
			!recordsOwnMax(field) &&
			field.max === undefined,
	);
	if (missing !== undefined) return { error: noMaximum(missing) };
	return {};
}

export const recordSet: ComponentDefinition<RecordSetConfig, RecordSetData> = {
	type: 'record-set',
	description: 'A list of named entries, each with a few typed fields and a paragraph of prose.',
	storage: 'markdown',
	// `*` stands for one path segment: every field's formula, and every field's
	// condition — declared so a paste rewrites an id a condition reads and the
	// resolver reaches it by the field's declared index. `reset.*.to` is the
	// reset expression, at the index of the binding being applied, and
	// `reset.*.where` the condition choosing which records it reaches: declaring
	// it is what says this component can check one, so the sheet hands it a
	// binding carrying one and the editor draws **Only where**.
	formulaFields: [
		'fields.*.formula',
		'fields.*.visibleWhen',
		'reset.*.to',
		RESET_CONDITION_FIELD,
	],
	configFields: [
		{
			key: 'recordName',
			kind: 'text',
			label: 'Record name',
			description:
				'What one record is called, such as "Spell". It names the add button, such as "Add spell", and each new record until the player renames it. Defaults to "Record".',
		},
		{
			key: 'fields',
			kind: 'columns',
			label: 'Fields',
			/*
			 * **What this component can hold, and which type a new field takes.**
			 * The shared columns field is Table's shape: it offers every type and
			 * leaves the *shared* default — `text` — out of the file, so a field
			 * stored with no type is a text field, a short phrase on each record
			 * (`docs/features/record-set-text-fields.md`). `number` is first and
			 * `text` last (appended, never inserted: the order decides the default),
			 * and the editor writes the first offered type out for a new field, so an
			 * author's first field is a number, the commoner case, beside two
			 * checkboxes offering things the component refuses.
			 */
			columnOptions: {
				types: ['number', 'toggle', 'level', 'computed', 'modifier', 'text'],
				total: false,
				publish: false,
				// A uses counter that belongs to a record the character added is
				// the one thing this component has that a Pool or a Track beside
				// the list could never provide, and a homebrew feature's number of
				// uses is the record's rather than the layout's. Table does not ask
				// for it, which is what keeps this feature out of Table.
				holderMax: true,
				// A body to move a field into is the other thing this component has
				// that a Table does not, so the same opt-in holds it out of Table.
				placement: true,
				// And a condition on a field, which only this component draws: a
				// Table draws every column on every row, so the editor reports a
				// condition there instead of offering the input.
				visibleWhen: true,
				// What fills a field when a player picks an entry, and which toggle a
				// picked "while on" modifier reads. Only this component picks.
				compendium: true,
				// The strip is the component's, and a per-field hide would leave a
				// ring unnamed, which is what the strip is for. The *key* is still
				// read and still round-trips.
				hideHeading: false,
				// The editor's own words, so the one panel where an author reads about
				// their Record set does not describe it as cells and rows — which is
				// the vocabulary the model question freed the word "record" to end.
				unit: 'field',
				holder: 'record',
				// Where the value sits, which for a record *is* the field: Table needs
				// both words, since its entry is a column and its value is in a cell.
				cell: 'field',
				// What that column actually sets here: the word shown beside a
				// number when there is no strip, and over the field when there is.
				heading: 'Name',
			},
			// Unlike Table's and Roster's own `columns`, this one addresses a
			// fence entry rather than a markdown-table header — and the fence is
			// each record's own, which is why the shape is declared here and not
			// assumed by the editor (`types.ts`, `EntryAddress`;
			// `docs/features/component-rename-migration.md`).
			addressesEntry: { fence: 'record' },
			keyReferences: ['groupBy'],
			description:
				'The typed values every record holds, each beside a closed record\'s name unless ticked "Inside the opened record". A "Number" with a "Maximum" counts uses, and only a reset set to "Restore to full" refills it. A "Text" field is a short phrase that no formula, condition or reset can read.',
		},
		{
			key: 'groupBy',
			kind: 'text',
			label: 'Group by',
			description:
				'The key of a level, number or text field to group the records by, each group under a heading that collapses. A blank number or level joins the 0 group, and a blank text value goes under "Other". Leave this blank for one ungrouped list.',
		},
		{
			key: 'compendiumKind',
			kind: 'compendium-kind',
			label: 'Pick from compendium',
			description:
				'What this list\'s "From compendium" button offers, such as spells. Leave this blank for a list that is only typed by hand. Choosing one also fills each empty "Filled from" whose name and type match.',
		},
		{
			key: 'compendiumBody',
			kind: 'template',
			label: 'Text of a picked record',
			description:
				"Markdown written under a picked record's fields. A name in braces, such as {text}, is replaced by the entry's value, and a line whose value is missing is left out. Changing this changes no record already picked.",
		},
		{
			key: 'hideLabel',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide the heading',
			description:
				'Draws the list with no name over it, for a list whose surroundings already say what it is. The records keep their own names either way.',
			default: false,
		},
		{
			key: 'fieldHeadings',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Field names over the list',
			description:
				'Names every field above the list, so a ring or toggle is not named only by its tooltip. Left out where the list is too narrow, and a long field name widens its column, so keep names short.',
			default: false,
		},
	],
	/*
	 * Two entries, each argued against §4.2's rule: a job an author would go
	 * looking for, one component's configuration away, that the component's own
	 * name would not lead them to. Nobody building a spellbook or a features list
	 * looks for a component called Record set.
	 *
	 * **Features moves off Table rather than being added beside it.** §13's
	 * Features prefill was a Table with a `Notes` text column, and §13 said in the
	 * same breath that "a features list holding paragraphs is not a table at all,
	 * since a cell is one line". Two entries called Features under two types is a
	 * menu line nobody can choose between.
	 *
	 * No **Feats** entry: a feats list is a features list under another name and
	 * its prefill would be identical, which is the discipline §4.2 asks for.
	 */
	palette: [
		{
			name: 'Spellbook',
			description: 'Spells the character adds, each with a level, a prepared flag and its text.',
			config: {
				recordName: 'Spell',
				fields: [
					{ key: 'Level', type: 'number' },
					{ key: 'Prepared', type: 'toggle' },
				],
			},
		},
		{
			name: 'Features',
			description: 'Features the character adds, each with uses, modifiers and its full text.',
			config: {
				recordName: 'Feature',
				fields: [
					{ key: 'Uses', type: 'number', max: 1 },
					{ key: 'Modifiers', type: 'modifier' },
				],
			},
		},
	],

	/*
	 * Two records, named from `recordName` so an author's own word is what
	 * appears, each with its fields filled by the shared rules.
	 *
	 * **Two rather than one**, because what an author is judging here is whether
	 * a list of records reads as one block — the names lining up, the fields
	 * lining up under them — and one record answers none of that.
	 *
	 * **The body says out loud that it is filler.** Prose is the one sample a
	 * reader could mistake for their own data, which is Rich text's own rule; the
	 * record's name carries the author's word, so what a reader recognises is
	 * still theirs.
	 *
	 * A configuration this component refuses fills nothing: `read` reports the
	 * error from the same call either way, and a record written under a field key
	 * this component refuses would be a second thing wrong on it.
	 */
	sample(config): string {
		if (configError(config) !== null) return '';
		const noun = recordNoun(config);
		const fields = storedFields(config.fields);
		// This list's own place in the sequence, so two record sets in one layout
		// do not fill their number fields identically.
		const seed = sampleSeed(config.id);
		const parts: string[] = ['\n'];
		for (const which of [0, 1]) {
			parts.push(`### ${sampleText(noun, which)}\n`);
			const entries: string[] = [];
			fields.forEach((field, at) => {
				const value = sampleField(
					field,
					which,
					seed + which * fields.length + at,
					namesKey(config.groupBy, field.key),
				);
				if (value !== null) entries.push(`${field.key}: ${value}`);
			});
			if (entries.length > 0) {
				parts.push(`\n\`\`\`sheet\n${entries.join('\n')}\n\`\`\`\n`);
			}
			parts.push(
				which === 0
					? `\nSample text, so an open ${nounInSentence(noun)} shows where its prose starts and where it stops.\n`
					: `\nSample text again, so a second ${nounInSentence(noun)} shows how two of them sit under one another.\n`,
			);
			if (which === 0) parts.push('\n');
		}
		return parts.join('');
	},

	read(body, config): ReadResult<RecordSetData> {
		const error = configError(config);
		if (error !== null) return { ok: false, error };
		const section = splitRecords(body);
		// No records is a list with its add control and nothing else, which is
		// what a new character looks like: SPEC §10's "a section without a data
		// block is empty, not malformed".
		if (section.records.length === 0) return { ok: true, data: null };
		const records = recordEntries(section.records, recordNoun(config));
		return { ok: true, data: { records } };
	},

	/**
	 * The records an aggregate walks, so `count(features, Attuned)` and
	 * `sum(spells, Level)` are arithmetic the layout writes (SPEC §5).
	 *
	 * **The records have no names and never gain any.** What an aggregate names
	 * is the component, which is knowable when the formula is written, and it
	 * reaches the records as a set whose cardinality the layout does not know —
	 * which is the whole of what an aggregate is for, and the whole of why this
	 * component publishes no `scopeValues`.
	 *
	 * An empty list gives an empty set rather than nothing, so `count(spells)`
	 * over a character who has written none is 0 rather than a failure.
	 */
	scopeRows(data, config): RowsSource | undefined {
		// A misconfigured list publishes nothing, on Table's own argument:
		// counting records the component is refusing to show would be a number
		// derived from a configuration nobody has agreed to yet.
		if (configError(config) !== null) return undefined;
		const records = recordViews(data);
		return (resolve) =>
			records.map((record) => recordValues(config.fields, recordNoun(config), record, resolve));
	},

	/**
	 * The enrolments this list's records declare in the layout's modifier
	 * definitions (SPEC §5).
	 *
	 * A push is one part, as raw text, exactly as a cell's is: the record hands
	 * over each part's own bytes and its own scope, and the formula layer decides
	 * whether that text names a definition or spells an effect out. So a record's
	 * modifier field inherits the cell format rather than restating it, and a
	 * ` when ` clause is evaluated in the record's own scope — which is what makes
	 * "only while this feature is switched on" today's spelling rather than a new
	 * mechanism.
	 *
	 * A record whose fence will not read pushes nothing, on the same argument the
	 * configuration guard above makes one level up: a bonus derived from bytes
	 * this component could not parse is a number nobody agreed to.
	 */
	scopeModifiers(data, config): ModifierSource | undefined {
		if (configError(config) !== null) return undefined;
		const enrolling = (config.fields ?? []).filter(
			(field) => fieldType(field) === 'modifier',
		);
		if (enrolling.length === 0) return undefined;
		const records = recordViews(data);

		return (resolve) => {
			const pushes: ModifierPush[] = [];
			for (const record of records) {
				if (record.error !== null) continue;
				/** Built once per record, however many fields on it enrol. */
				let row: RowValues | null = null;
				for (const field of enrolling) {
					for (const part of cellParts(
						record.fields[field.key] ?? '',
					)) {
						row ??= recordValues(config.fields, recordNoun(config), record, resolve);
						pushes.push({
							part,
							// The list's own name, which is the half a record's label
							// cannot carry: two record sets on one sheet can each hold a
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
		return joinRecords(editRecords(splitRecords(body ?? ''), data, config.fields));
	},

	/*
	 * Records pair across time by name heading, duplicates in order
	 * (`parse/record-pairing.ts`), never by position: a record deleted above
	 * another would shift every record under it. A pair whose fields or body
	 * differ is marked changed; a record only now has joins the drawn data,
	 * struck, straight after its nearest drawn predecessor; a record only the
	 * snapshot has stays where it was, faint (`docs/features/snapshot-compare.md`
	 * § Records). **Only the drawn data gains the struck records**: the frozen
	 * sheet is built from the snapshot's alone, so no derived number counts one.
	 *
	 * A field only today's layout declares is merged in at today's place, with
	 * its formula and its condition taken off — a computed one drawn as an
	 * empty text field — so it draws empty on every record rather than working
	 * today's formula out over the frozen sheet.
	 */
	compare(then, now, frozen, today) {
		const thenRecords = recordViews(then);
		const nowRecords = recordViews(now);
		const pairing = pairRecords(
			thenRecords.map((record) => record.name),
			nowRecords.map((record) => record.name),
		);
		const stored = (frozen.fields ?? []).filter((field) => fieldType(field) !== 'computed');
		const differs = (left: RecordEntry, right: RecordEntry): boolean =>
			// What is drawn: render reads a field by its exact key, so compare does too,
			// and a fence key spelled differently draws blank and compares blank.
			stored.some((field) => (left.fields[field.key] ?? '') !== (right.fields[field.key] ?? '')) ||
			left.body.replace(/\s+$/, '') !== right.body.replace(/\s+$/, '');
		const marks: CompareMark[] = [];
		const drawn: Record<number, Partial<RecordEntry>> = {};
		pairing.order.forEach((place, at) => {
			const part = String(at);
			if (place.from === 'now') {
				const record = nowRecords[place.at];
				if (record !== undefined) drawn[at] = record;
				marks.push({ part, kind: 'added', now: null });
				return;
			}
			const record = thenRecords[place.at];
			if (record !== undefined) drawn[at] = record;
			const partner = pairing.thenToNow[place.at];
			const other = partner === null || partner === undefined ? undefined : nowRecords[partner];
			if (other === undefined) marks.push({ part, kind: 'removed', now: null });
			else if (record !== undefined && differs(record, other)) marks.push({ part, kind: 'changed', now: null });
		});
		const { merged, added } = mergeAddedParts(
			frozen.fields ?? [],
			today.fields ?? [],
			fieldPartKey,
			(field): RecordField => {
				const { formula: _formula, visibleWhen: _visibleWhen, ...rest } = field;
				return fieldType(field) === 'computed' ? { ...rest, type: 'text' } : rest;
			},
		);
		for (const key of added) marks.push({ part: `field:${key}`, kind: 'layout-added', now: null });
		// Only an inserted record moves anything: a removed one keeps its place.
		const unchanged = !marks.some((mark) => mark.kind === 'added');
		return {
			drawConfig: added.length === 0 ? frozen : { ...frozen, fields: merged },
			// `then` itself where nothing was inserted, so a compare with nothing
			// new hands back exactly what it was given.
			draw: unchanged ? then : { records: drawn },
			marks,
		};
	},

	resetColumns(config): readonly ResetColumn[] {
		return resetColumnsOf(config);
	},

	// A binding naming no field is every field, which is what every Record set
	// binding meant before one could name a field, so every layout written then
	// means what it meant (`docs/features/record-set-reset-field-targeting.md`,
	// Part 2).
	resetWhole: 'Every field',

	/**
	 * Restore every record's counters (SPEC §6).
	 *
	 * **Where the binding names a field, that field alone**: `fieldReset` above,
	 * with `to` worked out on each record. What follows is the binding naming
	 * none, **Every field**, unchanged — every `number` and `toggle` field of each
	 * record reached, with `to` resolved once in sheet scope.
	 *
	 * **The counter is on the record and the reset reaches it through here**,
	 * which is what a separate Track or Pool beside the list could never do: a
	 * record the character added has no layout-declared component to count with.
	 *
	 * `empty` needs nothing resolved, so a list whose ceilings are misconfigured
	 * can still be cleared. `full` fails naming the field where a *field-owned*
	 * ceiling is missing, which is a Pool's unresolvable `to` reported the way
	 * `ResetResult` already carries it — the trigger applies what it can and names
	 * what it could not — and skips a *record* that has set none of its own,
	 * which `resetWrite` argues.
	 *
	 * **The skip is per (record, field), like the storage.** A ceiling bounds one
	 * number field and not the record, so a `Used` toggle beside a blank `Uses`
	 * still clears on the rest.
	 *
	 * **A `level` field is left alone by every action**, deliberately: SPEC §6
	 * names `full` and `empty` for a number and a two-state flag, and a graded
	 * level's "full" is a ladder position rather than a ceiling the layout stated.
	 * A record whose fence will not read is left alone too, for `write`'s reason.
	 *
	 * **A binding's `where` narrows which records are reached, and nothing else**
	 * (`docs/features/record-set-reset-scope.md`): `admittedRecords` argues how it
	 * is evaluated and how it fails, and the reach it counts rides back on the
	 * result so the confirmation shows the number this evaluation produced.
	 * Here `to` is resolved once, in sheet scope: every `number` field of a
	 * reached record is written, so a per-record `Uses + 1` would land in a DC
	 * beside it — which is why a per-record amount is a binding that names its
	 * field.
	 */
	applyReset(data, config, reset, context): ResetResult<RecordSetData> {
		const next: RecordSetData = { records: {} };
		// A binding about the buffer alone, and this component declares none, so
		// there is nothing to do and nothing went wrong.
		const { action } = reset;
		if (action === undefined) return { ok: true, data: next };
		if (reset.column !== undefined) {
			return fieldReset(config, recordViews(data), { ...reset, action }, context);
		}
		// `to` first, once and in sheet scope, before any record is looked at: it
		// fails exactly as it failed before a binding could carry a condition.
		const write = resetWrite(config, reset, context);
		if ('error' in write) return { ok: false, error: write.error };
		const records = recordViews(data);
		const scope = admittedRecords(config, records, reset, context);
		if (scope !== null && 'error' in scope) {
			return { ok: false, error: scope.error };
		}
		let skipped = 0;
		records.forEach((record, at) => {
			if (record.error !== null) return;
			// A record the condition excludes is not in the delta at all, so its
			// bytes are identical after the press. **Records, and not fields**:
			// within a reached record every `number` field is written, which is
			// what a binding naming no field means.
			if (scope !== null && !scope.admitted.has(at)) return;
			const written = recordWrites(config.fields,
				record,
				storedFields(config.fields),
				action,
				write.amount,
				context,
			);
			if (written.skipped) skipped += 1;
			if (Object.keys(written.fields).length > 0) {
				next.records[at] = { fields: written.fields };
			}
		});
		return resetOutcome(config, next, scope?.reach, skipped);
	},

	render(container, config, data, context): void {
		const doc = container.ownerDocument;
		container.replaceChildren();

		const error = configError(config);
		if (error !== null) {
			// A misconfigured component reports on itself; SPEC §10 keeps the rest
			// of the sheet rendering and editable.
			element('div', 'sheetsmith-error', container, error);
			return;
		}

		const noun = recordNoun(config);
		const fields = config.fields ?? [];
		/**
		 * The fields the summary line draws, and so the only ones the strip names
		 * and the subgrid gives a track: a body field has no column, so counting it
		 * would put a heading over nothing or a hole in every record's line.
		 */
		const summaryFields = fields.filter((field) => !inBody(field));
		const records = recordViews(data);

		/**
		 * Whether this render is the one that follows a press on **Add** here, or a
		 * pick from the compendium.
		 *
		 * Cleared only where it matches, so another list's render cannot consume
		 * it, and only where this list actually gained a record, so a write that
		 * never landed cannot leave it armed.
		 */
		const landing =
			context.unseen !== true &&
			awaitingAdd?.id === config.id &&
			records.length > awaitingAdd.held &&
			awaitingAdd.picked.every(
				(tie, at, { length }) => tieOf(records[records.length - length + at]?.fields ?? {}) === tie,
			);
		/** How many a pick wrote, or 0 where this follows **Add** or nothing. */
		const landedPicks = landing ? (awaitingAdd?.picked.length ?? 0) : 0;
		/** The position the new record was appended at, which is where it still is. */
		const landedAt = !landing
			? -1
			: landedPicks > 0
				? records.length - landedPicks
				: (awaitingAdd?.held ?? -1);
		if (landing) awaitingAdd = null;

		/**
		 * How the list is grouped, if it is: the key field, or why it cannot be.
		 * Read once, so the groups, the problem line and the **Add** landing agree.
		 */
		const grouping = groupingOf(config);
		const groupField =
			grouping !== null && 'field' in grouping ? grouping : null;
		/**
		 * The groups the reader has collapsed. Clamped to nothing: a key the list
		 * no longer has is pruned below rather than filtered here, so the view's
		 * copy and this one agree after the render.
		 */
		const collapsedKeys = new Set(context.collapsedGroups ?? []);

		/**
		 * Whether this list draws the strip, and so whether it is a headed list at
		 * all.
		 *
		 * **The stamps below follow the strip and not the flag**, so a list with
		 * nothing to name is the unheaded list to the byte: no wrapper, no class,
		 * no custom property. The strip appears with the first record that read
		 * and goes with the last, which is what a label over nothing would not do.
		 */
		const headed =
			config.fieldHeadings === true &&
			summaryFields.length > 0 &&
			records.some((record) => record.error === null);

		/**
		 * How many fields the strip's threshold prices the summary line at,
		 * clamped to its table, which a headed list wears as `-fields-N`.
		 *
		 * **A text field counts one and a half**, priced by `stripPricedFields`
		 * beside the text field's width it is held to (`record-line-fit.ts`).
		 * **The true count still sets the tracks** (`--sheetsmith-record-fields`,
		 * below).
		 *
		 * **Past eight the clamp is a residue this widens**: a list priced over
		 * eight takes the 1000px entry however wide its fields are, and the
		 * weighting reaches that with seven real fields, four of them text
		 * (`docs/BACKLOG.md` § UI).
		 */
		const textCount = summaryFields.filter(
			(field) => fieldType(field) === 'text',
		).length;
		const lineCount = Math.min(
			stripPricedFields(summaryFields.length, textCount),
			MAX_TABULATED_FIELDS,
		);
		/**
		 * The width the summary line fits on one row at, in steps of 16px:
		 * `sheet.css` stacks the record (name and delete on a row, the
		 * fields under the name) below it (`docs/features/record-set-stacking-tiers.md`).
		 * Stamped on **every** list, headed or not, from every declared summary
		 * field, a hidden one included, because a record can draw them all.
		 */
		const tier = fitTier(summaryFields.map(lineFieldOf));
		const block = element(
			'div',
			(headed
				? `sheetsmith-placed sheetsmith-record-set sheetsmith-record-set-headed sheetsmith-record-set-fields-${lineCount}`
				: 'sheetsmith-placed sheetsmith-record-set') +
				` sheetsmith-record-set-fit-${tier}`,
			container,
		);
		// The true count, for the shared tracks; the class above is only the
		// clamped one the threshold table is keyed on.
		if (headed) {
			block.style.setProperty(
				'--sheetsmith-record-fields',
				String(summaryFields.length),
			);
		}
		// The placement, handed to CSS as the box's own floor: the box is `height`
		// grid rows tall whatever is in it and the list scrolls inside it, so
		// opening a record moves nothing on the sheet (SPEC §8).
		block.style.setProperty(
			'--sheetsmith-rows',
			String(config.position.height),
		);

		if (showsOwnLabel(config, context)) {
			element(
				'div',
				'sheetsmith-component-label sheetsmith-record-set-label',
				block,
				config.label,
			);
		}

		const box = element(
			'div',
			'sheetsmith-placed-box sheetsmith-record-set-box',
			block,
		);
		// The component's frame, which a whole-placement mark goes on (`compare-part.ts`).
		stampFrame(box);
		// The scroll area and the add control are the box's two children, so the
		// control sits at the box's foot and never scrolls (see where it is drawn,
		// below). The list is out of flow inside its wrapper, so nothing in it
		// contributes intrinsic height and the box cannot be grown past its
		// placement by a long list or a long body.
		const scroll = element('div', 'sheetsmith-placed-scroll sheetsmith-record-set-scroll', box);
		const list = element('div', 'sheetsmith-placed-scroller sheetsmith-record-set-list', scroll);
		if (headed) {
			/*
			 * **Aria-hidden, and no table role anywhere.** Every control already
			 * announces its record and its field, so a strip read aloud would be a
			 * second sighting of names each control says, with no relationship to
			 * say which record it belongs to — and a `columnheader` would hand
			 * assistive tech the tabular reading this component declines.
			 */
			const strip = element('div', 'sheetsmith-record-strip', list);
			strip.setAttribute('aria-hidden', 'true');
			for (const field of summaryFields) {
				element(
					'span',
					fieldType(field) === 'text'
						? 'sheetsmith-card-abbreviation sheetsmith-record-strip-text'
						: 'sheetsmith-card-abbreviation',
					strip,
					fieldLabel(field),
				);
			}
		}
		/**
		 * Where the records and the add control go: the list itself, or on a headed
		 * list a wrapper of their own.
		 *
		 * **The wrapper is the strip's second row.** A sticky item is confined to
		 * its grid area, so the strip can only follow the scroll if its area is the
		 * whole list; that leaves the records needing an area of their own beneath
		 * the strip's reserved height. It draws nothing outside the wide regime.
		 */
		const host = headed
			? element('div', 'sheetsmith-record-set-records', list)
			: list;

		// Announces once per commit. Built before the records so it is in the
		// document by the time any of them speaks; a live region has to be attached
		// before its text changes or the message is never queued.
		const status = element('div', 'sheetsmith-sr-only', block);
		/** What the shared record controls need from this list. */
		const controls: RecordHost = { context, id: config.id, noun, status, source: config.label };
		status.setAttribute('aria-live', 'polite');

		/**
		 * Which records the reader has open.
		 *
		 * Clamped rather than trusted, on `activeTab`'s own rule: the reader's
		 * posture outlives the note, so a set pointing past the end is a set
		 * pointing at nothing.
		 */
		const opened = new Set(
			(context.openRecords ?? []).filter(
				(at) => Number.isInteger(at) && at >= 0 && at < records.length,
			),
		);

		/**
		 * Move the open set up past a record that is going.
		 *
		 * The set is keyed by position, like everything else about a record, so a
		 * delete shifts it. Reported as the difference rather than as a new set,
		 * because the two context members are per index — a second pair rather than
		 * a generalisation of `activeTab`, since an index into alternatives and a
		 * set of open records are two shapes.
		 */
		const shiftOpen = (removedAt: number): void =>
			shiftOpenRecords(opened, removedAt, records.length, (at, open) =>
				context.onToggleRecord?.(at, open),
			);

		// The fence's refusals, shared with Stat block (`record-controls.ts`).
		const { refusal } = recordRefusals(controls);

		/**
		 * Why a text field's phrase cannot be stored, or null: what the fence
		 * itself requires of every text field, the group key's included.
		 *
		 * A link, through the shared builder, and a line break, which an `<input>`
		 * strips on typing and a programmatic or pasted value must still not carry
		 * into a fence holding one entry per line. **One sentence for the line
		 * break, its subject the caller's**: the key's is `A group name` and any
		 * other field's is its own name, because a list may hold several text
		 * fields and the notice sits under the record rather than the field. No
		 * length: a plain field's value heads nothing, and the fence writes a
		 * value of any length on its one line (`docs/features/record-set-text-fields.md`).
		 *
		 * **Deliberately not refused**: a colon (the fence splits at the line's
		 * first, so a value half may hold more), a slash (split only for a number),
		 * a semicolon, and the spaces at either end, which the gesture trims.
		 */
		const refusePhrase = (text: string, subject: string): string | null => {
			const link = refusal(text);
			if (link !== null) return link;
			if (/[\r\n]/.test(text)) {
				return `Not saved. ${subject} is one line, because the sheet block holds one entry per line. Remove the line break.`;
			}
			return null;
		};

		/**
		 * Why a group name cannot be stored, or null.
		 *
		 * What every text field refuses (`refusePhrase`, above), and then a
		 * length, the group key's alone, counted in code points so a name in
		 * another script or with emoji is not penalised per code unit. **Not the input's
		 * `maxlength`**, which silently truncates a paste: a refusal that says so
		 * is this codebase's convention.
		 */
		const refuseGroupName = (text: string): string | null => {
			const plain = refusePhrase(text, 'A group name');
			if (plain !== null) return plain;
			const length = Array.from(text).length;
			if (length > GROUP_NAME_LIMIT) {
				return `Not saved. A group name is at most ${GROUP_NAME_LIMIT} characters, and this is ${length}. Shorten it, or put the detail in the ${nounInSentence(noun)}'s body.`;
			}
			return null;
		};

		/** Draw or clear one standing refusal under a record (`record-controls.ts`). */
		const refusalNotice = (into: HTMLElement): ((message: string | null) => void) =>
			recordRefusalNotice(controls, into);

		/** Which delete control is armed, one register per list. */
		const armedRecord = armRegister();

		/**
		 * The name fields drawn, by the record's position in the file, so a landing
		 * after **Add** finds the record it appended and not whichever was drawn
		 * last: with groups, the last drawn is no longer the last record.
		 */
		const nameFields = new Map<number, HTMLInputElement>();
		/** Every field's cell by record position and declared index, for a key edit's landing. */
		const fieldCells = new Map<string, HTMLElement>();

		/**
		 * Every conditioned field whose condition could not be worked out, by its
		 * declared index: on how many records, and the first reason met, in file
		 * order. Filled while the records draw, reported once per field above them.
		 */
		const failedConditions = new Map<number, { count: number; why: string }>();
		/** Records a condition was evaluated on, which is every one that read. */
		const readable = records.filter((record) => record.error === null).length;

		/**
		 * The groups, computed before any record is drawn so that the names a text
		 * field's type-ahead offers are the ones this render is about to draw: the
		 * pass that produces the headers produces the list, and nothing reads the
		 * records a second time.
		 */
		const groups =
			groupField === null
				? null
				: groupRecords(
						records,
						(record) =>
							groupReading(groupField.field, record.fields, record.error),
						// A text key's order is the spelling's, not a number's.
						{ alphabetical: fieldType(groupField.field) === 'text' },
					);
		/**
		 * Open the picker for this list, on one of its groups where the press was on
		 * that group's heading, or null where this list picks nothing here.
		 */
		const { compendium } = context;
		const picks = pickList(config);
		const pickFrom = kindOf(config) === '' || compendium === undefined ? null : (start: RecordGroup<RecordEntry> | null): void => {
			// Everything the picker asks, it asks of a copy of the sheet as it is now.
			const sheet = compendium.trial(config.id);
			const holding = (added: readonly RecordEntry[]): RecordSetData => ({
				records: { ...[...records, ...added] },
			});
			/** What a record is judged on, where the list holds `made` as well. */
			const readersOf = (trial: SheetTrial, made: readonly RecordEntry[] = []): PickReaders => ({
				modifiers: trial.modifiers,
				worked: (record) => trial.worked(holding([...made, record])),
				drawn: (record) => trial.holding(holding([...made, record])),
				stoppedBy: (record, without) =>
					trial.stoppedBy(holding([...made, record]), holding([...made, without])),
			});
			const readers = readersOf(sheet);
			const group = pickGrouping(picks, groups ?? [], start);
			compendium.pick({
				kind: kindOf(config),
				noun,
				ties: records.map((record) => tieOf(record.fields)).filter((tie) => tie !== null),
				names: records.filter((record) => tieOf(record.fields) === null).map(({ name }) => name),
				convert: (entry, source, covered) => pickRecord(entry, source, picks, readers, covered),
				together: (chosen, source) =>
					pickTogether(chosen, source, picks, (picked) => {
						const made = picked.map(({ name, fields: held, body }) => ({ name, fields: held, body, error: null }));
						return readersOf(sheet.holding(holding(made)), made);
					}),
				word: (field, value) => pickWord(field, value, picks),
				...(group === undefined ? {} : { group }),
				check: (tally, source) => setupOf(tally, source, picks, readers.modifiers),
				add: (picked) => {
					if (picked.length === 0) return;
					awaitingAdd = { id: config.id, held: records.length, picked: picked.map(({ tie }) => tie) };
					if (groupField !== null) {
						// Each group one lands in opens, so nothing added is out of sight.
						const landed = picked.map(({ fields: held }) => groupReading(groupField.field, held, null)?.key ?? OTHER_KEY);
						for (const key of new Set(landed)) context.onToggleGroup?.(key, false);
					}
					context.onChange({
						records: {},
						added: picked.map(({ name, fields: held, body, tie }) => ({ name, fields: held, body, tie })),
					});
				},
			});
		};
		/** Whether the groups' headings have a + of their own, all but Other's: only where picking could fill a group. */
		const startsOnGroup =
			pickFrom !== null &&
			pickGrouping(picks, [], null) !== undefined &&
			(groups ?? []).some(({ key }) => key !== OTHER_KEY);
		/**
		 * What a text field offers as it is typed: each group's first-seen
		 * spelling, in header order, without Other. Names in use on this
		 * character in this list and nothing wider, whether or not a group is
		 * collapsed.
		 */
		const groupSpellings: readonly string[] =
			groups === null || groupField === null || fieldType(groupField.field) !== 'text'
				? []
				: groups
						.filter((group) => group.key !== OTHER_KEY)
						.map((group) => group.label ?? group.key);

		/*
		 * **The reader's sort** (`docs/features/sorted-entries.md`): the record's
		 * name and every sortable field, in declared order, and the keys held, each
		 * naming one. Drawn only where the context carries `onSort`, which the
		 * sheet view passes outside compare and nothing else does (D14).
		 */
		const sorting = context.onSort !== undefined;
		const sortColumns: SortColumn[] = [{ by: '', label: 'Name' }];
		for (const field of fields) {
			if (isSortable(field)) sortColumns.push({ by: field.key, label: fieldLabel(field), field });
		}
		/** The keys drawn now: the stored ones a field still answers to (D13). */
		let sortKeys: SortKey[] = sorting ? validSortKeys(context.sortKeys, sortColumns) : [];
		/** A record's stored identity while the list is sorted (D10). */
		const recordKey = (at: number): string => `record:${at}`;
		/**
		 * What a record is worth at one key (D2): the stored value half, never one
		 * a modifier adjusted, a computed field's resolved number, and nothing at
		 * any field key for a record whose fence will not read (D3), though its
		 * name still reads.
		 */
		const readingOf = (at: number, by: string): EntryReading => {
			const record = records[at];
			if (record === undefined) return null;
			if (by === '') return textReading(record.name);
			if (record.error !== null) return null;
			const index = fields.findIndex((field) => field.key === by);
			const field = fields[index];
			if (field === undefined) return null;
			if (fieldType(field) === 'computed') {
				return field.formula === undefined
					? null
					: computedReading(context.resolveField(`fields.${index}.formula`, storedScope(record)));
			}
			return storedReading(field, storedValue(field, record.fields[field.key]));
		};
		/**
		 * The record the reader has just added and is still in, drawn last in its
		 * list or group until they leave it (D11). Only while sorted. A key no
		 * record answers to any more is let go.
		 */
		let heldKey = heldKeyOf(context, sorting, (key) => records.some((_, at) => recordKey(at) === key));
		/** One list's records in drawn order: sorted, ties in file order, held last. */
		const orderOf = (ats: readonly number[]): number[] => {
			if (sortKeys.length === 0) return [...ats];
			const keys = sortKeys;
			const ordered = orderEntries(
				ats,
				keys.map((key) => key.dir),
				(at, key) => readingOf(at, (keys[key] as SortKey).by),
			);
			return withHeldLast(ordered, (at) => recordKey(at) === heldKey);
		};
		/**
		 * Each list a sort orders on its own — the whole list, or each group's body
		 * on a grouped one, whose groups keep their order (D6) — with its records
		 * in file order and as drawn now.
		 */
		const sortLists: { ats: number[]; drawn: number[]; into: HTMLElement }[] = [];
		/** Every record in drawn order, across the groups. */
		const drawnAll = (): number[] => sortLists.flatMap((list) => list.drawn);
		/** Each record's element, so a reorder moves what is already drawn. */
		const recordElements = new Map<number, HTMLElement>();
		/** Whether this render has reported a write whose rebuild is still to come. */
		let wrote = false;
		/** Note a write from record `at`, for the move it may cause (D10). */
		const noteWrite = (at: number): void => {
			wrote = true;
			if (sortKeys.length > 0) armMove(context, recordKey(at), drawnAll().indexOf(at));
		};
		/** Report an edit to record `at`, noted first. */
		const report = (at: number, edit: RecordSetData): void => {
			noteWrite(at);
			context.onChange(edit);
		};

		if (groups !== null) {
			groups.forEach((group, ordinal) => {
				drawGroup(group, ordinal);
			});
			// A group that is gone is a new group if it returns, and opens: reported
			// as the difference, the way `shiftOpen` is. Only where groups were drawn,
			// so an ungrouped fallback after a bad `groupBy` leaves what the reader
			// collapsed as it was.
			const drawn = new Set(groups.map((group) => group.key));
			for (const key of collapsedKeys) {
				if (!drawn.has(key)) context.onToggleGroup?.(key, false);
			}
		} else {
			const ats = records.map((_, at) => at);
			const drawn = orderOf(ats);
			sortLists.push({ ats, drawn, into: host });
			for (const at of drawn) drawRecord(records[at] as RecordEntry, at, host);
		}

		/*
		 * **One line per failing field, not per record, and above the records**,
		 * inside the scrolling list so it never grows the placed box. The field is
		 * drawn on every record it failed on, so what the line owes is the reason:
		 * a rename that migrated every note while every condition reading the old
		 * key stopped resolving would otherwise be every hidden field reappearing
		 * with nobody told why.
		 *
		 * The first children of whatever holds the records — the list itself, or
		 * on a headed list the records' own wrapper, which is `display: contents`
		 * until the strip draws — so the line sits under the strip rather than in
		 * a grid track meant for it.
		 */
		const lines: HTMLElement[] = [...failedConditions.entries()]
			.sort(([left], [right]) => left - right)
			.map(([index, failed]) => {
				const field = fields[index] as RecordField;
				const where = recordCount(failed.count, readable, noun);
				// Appended, then moved to the front with the rest below.
				return element(
					'div',
					'sheetsmith-error',
					host,
					`"${fieldLabel(field)}" is shown on ${where} because its condition could not be worked out: ${failed.why} Fix the condition under Shown when in the layout editor.`,
				);
			});
		if (grouping !== null && 'problem' in grouping) {
			lines.unshift(
				element('div', 'sheetsmith-error', host, grouping.problem),
			);
		}
		if (lines.length > 0) host.prepend(...lines);

		// The add control is the box's last child, outside the scrolling list, so it
		// sits at the foot of the card whatever the list holds and does not scroll
		// away with it. It wears the clothes Table's add control wears, in one
		// stylesheet rule, so the two read as one treatment. It is still after every
		// record's controls in document order, which is what the landing below and
		// the view's index-based focus restore both rest on.
		const add = element('button', 'sheetsmith-record-add', box);
		markWriteOnly(add, 'remove');
		add.type = 'button';
		element(
			'span',
			'sheetsmith-record-add-label',
			add,
			`Add ${nounInSentence(noun)}`,
		);
		add.addEventListener('click', () => {
			status.textContent = `${noun} added`;
			// Blurred *before* the change is reported, which is what makes the
			// landing below possible: the view captures focus by a control's index
			// inside the cell, and a new record's controls sit before this button,
			// so an index restore would land on the new record's chevron. With focus
			// off the sheet there is nothing for the view to restore, and this
			// component's own next render puts it where the reader needs it.
			add.blur();
			awaitingAdd = { id: config.id, held: records.length, picked: [] };
			// The record starts with no fence, so it lands in the group the key's
			// default value names; one the reader collapsed opens with it.
			if (groupField !== null) {
				// A text or number key has no reading for a blank record, which is
				// Other's: the common case for text, so it opens Other and not nothing.
				const key =
					groupReading(groupField.field, {}, null)?.key ?? OTHER_KEY;
				if (collapsedKeys.has(key)) context.onToggleGroup?.(key, false);
			}
			// **Held last while the reader is in it** (D11): it lands at the end of
			// the section, which is position `records.length`.
			if (sortKeys.length > 0) context.onHoldEntry?.(recordKey(records.length));
			wrote = true;
			// Named rather than blank: a `### ` with nothing after it is not a
			// heading, so a nameless record would not survive its own first read.
			context.onChange({ records: {}, added: [{ name: noun }] });
		});

		/*
		 * **From compendium, beside Add in one row of the foot**, drawn where this
		 * list names a kind and the host has a compendium to offer. A list with
		 * neither draws the foot it always drew.
		 */
		if (pickFrom !== null) {
			const foot = element('div', 'sheetsmith-record-foot', box);
			foot.appendChild(add);
			const pick = element('button', 'sheetsmith-record-add sheetsmith-record-pick', foot);
			markWriteOnly(pick, 'remove');
			pick.type = 'button';
			element('span', 'sheetsmith-record-add-label', pick, 'From compendium');
			pick.addEventListener('click', () => pickFrom(null));
		}

		/*
		 * **The sort button, in the foot at the trailing end of the add control's
		 * row** (D7): every Record set draws that foot and it never scrolls, where
		 * the strip is opt-in and `aria-hidden` and the label may be hidden or drawn
		 * by a tab. After **Add** in the DOM, so the tab order follows the line; the
		 * box's class reserves equal room at the leading end, so **Add** stays
		 * centred on the box.
		 */
		let sortControl: SortControl | null = null;
		/** The sentence while sorted, at the top of the list (D8). */
		let sortLine: HTMLElement | null = null;
		/** Put the line in, take it out, or reword it, and repaint the button. */
		const paintSort = (): void => {
			if (sortKeys.length === 0) {
				sortLine?.remove();
				sortLine = null;
			} else {
				if (sortLine === null) {
					sortLine = element('div', 'sheetsmith-card-abbreviation sheetsmith-record-sort-line', host);
					sortLine.id = sortDescriptionId();
					// After any problem line, before the first record or group: the
					// problem comes first, and the line scrolls with the list like it.
					const last = lines[lines.length - 1];
					if (last === undefined) host.prepend(sortLine);
					else last.after(sortLine);
				}
				sortLine.textContent = sortSentence(sortKeys, sortColumns);
			}
			sortControl?.paint(sortKeys, sortLine);
		};
		/**
		 * Put each list's records in `next` order by moving the elements already
		 * drawn, rebuilding none (D9): an open record stays open. Moving an element
		 * that holds focus drops it, so focus goes back.
		 */
		const reorder = (): void => {
			moveKeepingFocus(doc, () => {
				for (const list of sortLists) {
					list.drawn = orderOf(list.ats);
					for (const at of list.drawn) {
						const row = recordElements.get(at);
						if (row !== undefined) list.into.appendChild(row);
					}
				}
			});
		};
		if (sorting) {
			box.classList.add('sheetsmith-record-set-sortable');
			sortControl = drawSortControl({
				parent: box,
				buttonClass: 'sheetsmith-sort-button sheetsmith-record-sort',
				label: config.label,
				panelKey: `${config.id}:sort`,
				columns: sortColumns,
				keys: sortKeys,
				unseen: context.unseen,
				unsorted: "Not sorted. Records keep the note's order.",
				onChange: (next) => {
					sortKeys = next;
					// A held record is let go by the panel's own press before any
					// change in it can be made, so this order holds none.
					reorder();
					for (const [at, row] of recordElements) {
						if (next.length > 0) stampFocusKey(row, recordKey(at));
						else row.removeAttribute(FOCUS_KEY_ATTRIBUTE);
					}
					paintSort();
					context.onSort?.(next);
					status.textContent =
						next.length === 0
							? "Sort cleared. Records keep the note's order."
							: sortSentence(next, sortColumns);
				},
			});
			paintSort();
		}

		/**
		 * Let the held record go (D11): move it to its sorted place in its own list
		 * or group, in place, and say where once. Where a write from this render
		 * is on its way, its rebuild says it instead.
		 */
		const releaseHeld = (): void => {
			const key = heldKey;
			if (key === null) return;
			heldKey = null;
			context.onHoldEntry?.(null);
			const was = drawnAll().findIndex((at) => recordKey(at) === key);
			const list = sortLists.find((one) => one.drawn.some((at) => recordKey(at) === key));
			if (list === undefined) return;
			const next = orderOf(list.ats);
			const at = list.drawn.find((one) => recordKey(one) === key) as number;
			const place = next.indexOf(at);
			list.drawn = next;
			const index = drawnAll().indexOf(at);
			if (index === was) return;
			const row = recordElements.get(at);
			if (row === undefined) return;
			const after = next[place + 1];
			const before = after === undefined ? null : (recordElements.get(after) ?? null);
			moveKeepingFocus(doc, () => list.into.insertBefore(row, before));
			sayPlacement(context, status, movedSentence('record', index, records.length), wrote);
		};

		if (landing) {
			const field = nameFields.get(landedAt);
			field?.focus();
			// Selected as well as focused, because the name the add control wrote is
			// a placeholder the reader is expected to type over. A picked record's
			// name is a real one, so it is only brought into view.
			if (landedPicks > 0) {
				recordElements.get(landedAt)?.scrollIntoView({ block: 'nearest' });
				announceAfterRender(status, `${countOf(landedPicks, noun)} added`);
			} else field?.select();
		}

		if (context.unseen !== true && awaitingKeyEdit?.id === config.id && groupField !== null) {
			const wanted = awaitingKeyEdit;
			const edited = records[wanted.at];
			if (
				edited !== undefined &&
				(
					groupReading(groupField.field, edited.fields, edited.error) ?? {
						key: OTHER_KEY,
					}
				).key === wanted.key
			) {
				awaitingKeyEdit = null;
				fieldCells
					.get(`${wanted.at}:${wanted.index}`)
					?.querySelector<HTMLElement>('select, button, input')
					?.focus();
			}
		}

		// The held record's watch, after **Add**'s landing has put focus in it.
		const heldRow =
			heldKey === null
				? undefined
				: [...recordElements].find(([at]) => recordKey(at) === heldKey)?.[1];
		if (heldRow !== undefined && context.unseen !== true) holdEntry({ entry: heldRow, release: releaseHeld });
		// What a commit before this render left: where its record went (D10), or
		// a release's sentence (D11). Said once the region is in the tree.
		sayCarried(context, status, sorting, 'record', records.length, (key) =>
			drawnAll().findIndex((at) => recordKey(at) === key),
		);

		/**
		 * One group: its header over a body holding its records, in the file's order.
		 *
		 * **The body is always in the DOM and a collapse only hides it**, so a
		 * collapsed group's records are still laid out and every formula over them is
		 * still evaluated, as an inactive tab's are (SPEC §8). `hidden="until-found"`
		 * is the record body's own spelling for its own reason: it runs on
		 * `content-visibility: hidden`, so the rows leave layout and add no height,
		 * and the box does not move because it never depended on them.
		 */
		function drawGroup(
			group: RecordGroup<RecordEntry>,
			ordinal: number,
		): void {
			if (groupField === null) return;
			const name = groupName(groupField.field, group);
			const section = element('div', 'sheetsmith-record-group', host);
			const heading = element(
				'h3',
				'sheetsmith-record-group-heading',
				section,
			);
			const toggle = element(
				'button',
				'sheetsmith-record-group-toggle',
				heading,
			);
			toggle.type = 'button';
			const mark = element('span', 'sheetsmith-record-group-mark', toggle);
			mark.setAttribute('aria-hidden', 'true');
			// One line, clipped, and revealed on hover only where it is clipped
			// (`ui/truncation.ts`): a typed name can be any length, and a header
			// that wrapped would grow with it and move every record below. The
			// button's accessible name is this text whole, clipped or not.
			revealWhenTruncated(
				element('span', 'sheetsmith-record-group-name', toggle, name),
			);
			// Beside the button and out of its name, so the name is the text on
			// screen and nothing else (WCAG 2.5.3); the sentence is its twin.
			const count = group.members.length;
			element(
				'span',
				'sheetsmith-card-abbreviation sheetsmith-record-group-count',
				heading,
				String(count),
			).setAttribute('aria-hidden', 'true');
			const said = element(
				'span',
				'sheetsmith-sr-only',
				section,
				countOf(count, noun),
			);
			said.id = `sheetsmith-record-group-count-${config.id}-${ordinal}`;
			toggle.setAttribute('aria-describedby', said.id);
			// Other's too, which has none: its count then lines up with the others'.
			if (startsOnGroup) section.classList.add('sheetsmith-record-group-picks');
			if (startsOnGroup && group.key !== OTHER_KEY) {
				// Beside the heading and over its end, not in it: a press on the heading
				// folds the group, a snapshot lets that press through, and all the text in
				// a heading is its name.
				const more = element('button', 'sheetsmith-record-group-pick', section);
				markWriteOnly(more, 'remove');
				more.type = 'button';
				more.setAttribute('aria-label', `Add ${name} ${pluralInSentence(noun)} from compendium`);
				setIcon(more, 'plus');
				more.addEventListener('click', () => pickFrom?.(group));
			}

			const body = element('div', 'sheetsmith-record-group-body', section);
			body.id = `sheetsmith-record-group-${config.id}-${ordinal}`;
			toggle.setAttribute('aria-controls', body.id);

			let collapsed = collapsedKeys.has(group.key);
			const paintGroup = (): void => {
				mark.replaceChildren();
				setIcon(mark, collapsed ? CLOSED_ICON : OPEN_ICON);
				toggle.setAttribute('aria-expanded', String(!collapsed));
				if (collapsed) body.setAttribute('hidden', 'until-found');
				else body.removeAttribute('hidden');
				// **The closed header's corners, read from a class beside the
				// attribute.** This was `:has(> .sheetsmith-record-group-body[hidden])`,
				// and Obsidian's plugin review flags every `:has()` (`docs/PATTERNS.md`
				// §5). The cost: the attribute and the class are two copies of one
				// fact, so they are written here together and nowhere apart. The
				// browser's own find-in-page removal of `hidden` comes back through
				// `beforematch`, below, which repaints.
				section.classList.toggle(GROUP_COLLAPSED_CLASS, collapsed);
			};
			const setCollapsed = (next: boolean): void => {
				if (next === collapsed) return;
				collapsed = next;
				// Kept current for the presses that follow without a rebuild: **Add**
				// and a key edit read it to know whether their group needs opening.
				if (collapsed) collapsedKeys.add(group.key);
				else collapsedKeys.delete(group.key);
				// Painted before reporting, on the record disclosure's own rule: a
				// collapse reaches no file, so no rebuild comes to paint it.
				paintGroup();
				context.onToggleGroup?.(group.key, collapsed);
			};
			// **One route in, on the row, and not one on the button and one on the
			// row.** The button's press bubbles to the row, and a press on the chevron
			// repaints the chevron (`paintGroup` replaces it) before it gets there, so
			// a row handler that asked whether the target sat inside the button found
			// it detached and answered a second time: the group toggled twice and
			// looked unmoved. Enter and Space reach the row as the button's own
			// `click`, the count and the empty row as a press on the row.
			heading.addEventListener('click', () => setCollapsed(!collapsed));
			// On the row, which owns the press: a collapse writes nothing, so a
			// snapshot lets it through (`interaction/view-only.ts`).
			markViewOnly(heading);
			body.addEventListener('beforematch', () => setCollapsed(false));
			// Sorted inside the group, and the groups keep their order (D6).
			const ats = group.members.map((member) => member.at);
			const drawn = orderOf(ats);
			sortLists.push({ ats, drawn, into: body });
			for (const at of drawn) drawRecord(records[at] as RecordEntry, at, body);
			paintGroup();
		}

		/** One record: its summary line, its body, and the controls on both. */
		function drawRecord(
			record: RecordEntry,
			at: number,
			into: HTMLElement,
		): void {
			const named = recordLabel(record.name, noun);
			const row = element('div', 'sheetsmith-record', into);
			recordElements.set(at, row);
			// Its stored identity, which focus follows across a re-sort (D10).
			// Only while sorted, so an unsorted list's markup is today's, or on a
			// copy nobody sees, which finds a record by it.
			if (sortKeys.length > 0 || context.unseen === true) stampFocusKey(row, recordKey(at));
			// The place a compare marks this record by: its position in the data
			// this render was handed (`docs/features/snapshot-compare.md`).
			stampComparePart(row, String(at));
			const summary = element('div', 'sheetsmith-record-summary', row);
			// The line a removed record's tag sits at the end of, inside it.
			stampCompareRow(summary);

			/*
			 * The body, built before the chevron that reads it. A closed body is
			 * `hidden="until-found"`, which is the one place this component can do
			 * what Tab set had to give up: that spelling runs on
			 * `content-visibility: hidden`, so the content leaves layout — and a
			 * record body contributing no height changes nothing, because the box is
			 * fixed and the list scrolls inside it.
			 */
			const bodyEl = element('div', 'sheetsmith-record-body', row);
			bodyEl.id = `sheetsmith-record-${config.id}-${at}`;

			const chevron = element(
				'button',
				'sheetsmith-record-disclosure',
				summary,
			);
			bindDisclosure({
				button: chevron,
				region: bodyEl,
				open: opened.has(at),
				named,
				onToggle: (open) => {
					context.onToggleRecord?.(at, open);
					if (open) showSource();
				},
			});

			drawName(summary, record, at, named);

			const fieldRow = element(
				'div',
				'sheetsmith-record-fields',
				summary,
			);
			/*
			 * **Partitioned once, and each field keeps its declared index.** A
			 * computed field resolves `fields.<index>.formula`, which is its position
			 * in `config.fields` and in neither half — so iterating a filtered array
			 * with its own indices would resolve a computed field declared after a
			 * body field against its neighbour's formula.
			 */
			const inBlock: {
				field: RecordField;
				index: number;
				shown: boolean;
			}[] = [];
			/*
			 * **The record's stored layer, built once and read by both**: every
			 * computed field's formula and every field's condition, on the summary
			 * line and in the body. A condition therefore reaches exactly what a
			 * computed field reaches, and reads no other computed field (SPEC §5).
			 * A record whose fence did not read draws no fields, so it evaluates
			 * nothing.
			 */
			const scope = record.error === null ? storedScope(record) : {};
			if (record.error === null) {
				/** A summary field's own track under the strip, from 1. */
				let track = 0;
				fields.forEach((field, index) => {
					const shown = isShown(field, index, scope);
					if (inBody(field)) {
						inBlock.push({ field, index, shown });
						return;
					}
					track += 1;
					drawField(fieldRow, row, field, index, record, at, named, false, {
						shown,
						track: headed ? track : null,
						scope,
					});
				});
			}

			drawRemove(summary, row, at, named);

			if (record.error !== null) {
				element('div', 'sheetsmith-error', row, record.error);
			}

			/*
			 * **The body's first child, and drawn only where there is something in
			 * it**, so a layout with no body field draws the tree it always drew: no
			 * block, no class, no second grid row. The prose layers after it are
			 * unchanged and stay stacked in one cell, one row down.
			 *
			 * In the DOM whether the record is open or closed, as the prose field
			 * already is: `hidden="until-found"` on the body hides the block with it,
			 * the view's focus restoration counts the same controls either way, and
			 * find-in-page has the names to reach.
			 */
			/*
			 * **Where every body field on this record is hidden, the block is too**,
			 * and the body loses the class that gives it a second row — so the prose
			 * takes the first and no empty step is left above it. The block stays in
			 * the DOM, hidden, for the same reason a hidden field does: the view
			 * restores focus by a control's index in the cell, and removing controls
			 * would renumber every one after them.
			 */
			if (inBlock.length > 0) {
				const anyShown = inBlock.some((one) => one.shown);
				if (anyShown) {
					bodyEl.classList.add('sheetsmith-record-body-has-fields');
				}
				const block = element(
					'div',
					'sheetsmith-record-body-fields',
					bodyEl,
				);
				if (!anyShown) block.setAttribute('hidden', '');
				for (const { field, index, shown } of inBlock) {
					drawField(block, row, field, index, record, at, named, true, {
						shown,
						track: null,
						scope,
					});
				}
			}

			drawBody(bodyEl, row, record, at, named);
			const showSource = drawSource(bodyEl, row, record, at);
			if (opened.has(at)) showSource();
		}

		/**
		 * Where a picked record came from, as the last line of its body: asked for
		 * each time it is opened, so a sheet nobody opens one on reads no compendium
		 * file and a compendium that changed is answered for as it is now. Nothing where the record holds no tie, or where the host
		 * has no compendium to ask.
		 *
		 * **A found entry's line opens it, by a button that is there whatever the
		 * answer is.** The view puts focus back by counting a list's controls, at once
		 * after an edit and so before any answer: one that came with the answer would
		 * renumber every record after this one. Until there are words it is out of sight
		 * and can hold focus; where they lead nowhere it is hidden, and focus goes to
		 * the record's own disclosure.
		 */
		function drawSource(into: HTMLElement, row: HTMLElement, record: RecordEntry, at: number): () => void {
			const tie = record.error === null ? tieOf(record.fields) : null;
			const { compendium: asked } = context;
			if (tie === null || asked === undefined) return () => undefined;
			const line = element('div', 'sheetsmith-record-source', into);
			const words = element('span', 'sheetsmith-record-source-words', line);
			const button = asked.open === undefined ? null : element('button', 'sheetsmith-record-source-open', line);
			if (button !== null) {
				button.type = 'button';
				button.title = TEXT.openInCompendiumEditor;
				button.setAttribute(OPENS_TIE_ATTRIBUTE, tie);
				button.setAttribute(OPENS_RECORD_ATTRIBUTE, String(at));
				button.addEventListener('click', () => asked.open?.(tie, at));
			}
			/** The latest question, so an answer overtaken by another is not drawn. */
			let latest = 0;
			return () => {
				const mine = ++latest;
				const say = (said: string, found = false): void => {
					if (mine !== latest) return;
					const opens = button !== null && found;
					words.textContent = opens ? '' : said;
					line.classList.add('sheetsmith-record-source-said');
					if (button === null) return;
					button.textContent = opens ? said : '';
					const had = button.ownerDocument.activeElement === button;
					button.hidden = !opens;
					if (had && !opens) row.querySelector<HTMLElement>('.sheetsmith-record-disclosure')?.focus();
				};
				asked.source(tie).then(
					(source) => say(sourceLine(tie, source, noun), source.state === 'found'),
					(error: unknown) => say(`The compendium could not be read: ${messageOf(error)}`),
				);
			};
		}

		/**
		 * What an edit to the key field owes before it is reported: the group the
		 * record is about to be in opens, and focus follows the control.
		 *
		 * **Nothing here moves a record.** The commit is the only thing that does,
		 * since a draft is not a render. Focus is released before the report, as
		 * **Add** does, because the view restores it by a control's index and the
		 * index names another control once the record has moved; and it is taken only
		 * where the control holds it, so a commit made by tabbing to another field
		 * does not pull the reader back.
		 */
		function regroup(
			record: RecordEntry,
			at: number,
			index: number,
			cell: HTMLElement,
			next: string,
		): void {
			if (groupField === null) return;
			const before = groupReading(
				groupField.field,
				record.fields,
				record.error,
			);
			const after = groupReading(
				groupField.field,
				{ ...record.fields, [groupField.field.key]: next },
				record.error,
			);
			const key = (after ?? { key: OTHER_KEY }).key;
			if (key === (before ?? { key: OTHER_KEY }).key) return;
			if (collapsedKeys.has(key)) context.onToggleGroup?.(key, false);
			const held = cell.ownerDocument.activeElement;
			if (held !== null && cell.contains(held)) {
				if (held.instanceOf(HTMLElement)) held.blur();
				awaitingKeyEdit = { id: config.id, at, index, key };
			}
		}

		/**
		 * One record's names as a computed field or a condition reads them: every
		 * stored field's value half, never a computed one.
		 */
		function storedScope(record: RecordEntry): Record<string, FieldValue> {
			return storedLayer(config.fields, record);
		}

		/**
		 * Whether this field is drawn on this record, and a failed condition noted
		 * for the list's problem line.
		 *
		 * **Fail-open**, the opposite of the editor's own `conditionMet`: a
		 * condition that does not resolve, or does not come to true or false,
		 * shows the field. A hidden value is a counter the reader cannot see still
		 * counting, which is the worse way to be wrong on a sheet.
		 *
		 * **Resolved by the field's declared index**, never by its place in a
		 * filtered half: the partition into summary and body keeps each field's
		 * index for exactly this, and a renumbered half reads a neighbour's
		 * condition.
		 *
		 * **Evaluated here and nowhere else.** `scopeRows`, `scopeModifiers` and
		 * `applyReset` never ask, which is what keeps visibility a sink: a
		 * condition reads values and no value reads visibility.
		 */
		function isShown(
			field: RecordField,
			index: number,
			scope: Record<string, FieldValue>,
		): boolean {
			const condition = honouredCondition(field);
			if (condition === null) return true;
			if (typeof condition === 'boolean') return condition;
			const path = `fields.${index}.visibleWhen`;
			const value = context.resolveField(path, scope);
			if (typeof value === 'boolean') return value;
			const why =
				value === null
					? (context.explainField?.(path, scope) ??
						'The condition did not resolve.')
					: `It came to "${String(value)}", which is not true or false.`;
			const failed = failedConditions.get(index);
			if (failed === undefined) failedConditions.set(index, { count: 1, why });
			else failed.count += 1;
			return true;
		}

		/**
		 * The record's name, through the shared control (`record-controls.ts`),
		 * kept by position so a landing after **Add** finds it.
		 */
		function drawName(
			into: HTMLElement,
			record: RecordEntry,
			at: number,
			named: string,
		): void {
			const input = drawRecordName(into, controls, record, named, (next) => {
				report(at, { records: { [at]: { name: next } } });
			});
			if (input !== null) nameFields.set(at, input);
		}

		/** One field control, whichever kind the layout declared. */
		function drawField(
			into: HTMLElement,
			row: HTMLElement,
			field: RecordField,
			index: number,
			record: RecordEntry,
			at: number,
			named: string,
			/**
			 * Whether this control is drawn inside the opened record. The one
			 * argument that differs between the two placements, and it does two
			 * things only: the field's name is drawn beside every type, since no
			 * strip ever names a body field, and a ring is told its name is on
			 * screen. Everything else — the commit, the delta, the refusals — is the
			 * same code with the same arguments.
			 */
			body: boolean,
			drawn: {
				/**
				 * Whether its condition holds on this record. A hidden field is the
				 * same control on the same commit path with `hidden` on its cell,
				 * which is `display: none`: out of layout, the accessibility tree,
				 * the tab order and find-in-page, and still in the DOM, so every
				 * control's index in the cell — which is what the view restores
				 * focus by — is the same whatever the conditions say. Plain
				 * `hidden`, never `until-found`: find-in-page revealing a field its
				 * condition hid would be wrong.
				 */
				shown: boolean;
				/**
				 * Its track under the strip, from 1, on a headed list's summary line
				 * only. Explicit rather than auto-placed, so a field after a hidden
				 * one stays under its own heading instead of sliding one track left.
				 */
				track: number | null;
				/** The record's stored layer, which a computed field reads. */
				scope: Record<string, FieldValue>;
			},
		): void {
			const type = fieldType(field);
			const raw = record.fields[field.key] ?? '';
			const name = fieldLabel(field);
			const accessible = `${named} ${name}`;
			const cell = element(
				'div',
				`sheetsmith-record-field sheetsmith-record-field-${type}`,
				into,
			);
			fieldCells.set(`${at}:${index}`, cell);
			stampComparePart(cell, `field:${fieldPartKey(field)}`);
			if (!drawn.shown) cell.setAttribute('hidden', '');
			if (drawn.track !== null) {
				cell.style.setProperty(
					'--sheetsmith-record-track',
					String(drawn.track),
				);
			}
			// A number's name is drawn beside it in the shared secondary clothes,
			// always: the stylesheet hides it only where a strip is over it, so the
			// one query decides both and a number can never have neither. In the
			// body every type draws it, and no rule hides it there — the strip's
			// rules are scoped to the summary line.
			if (body || type === 'number' || type === 'text') {
				element('span', 'sheetsmith-card-abbreviation', cell, name);
			}
			const isKey = groupField?.index === index;
			const commit = (next: string): void => {
				if (isKey) regroup(record, at, index, cell, next);
				report(at, {
					records: { [at]: { fields: { [field.key]: next } } },
				});
			};

			if (type === 'computed') {
				drawComputed(cell, field, index, drawn.scope, accessible);
				return;
			}
			if (type === 'modifier') {
				drawModifier(cell, row, field, record, at, named, commit);
				return;
			}
			if (type === 'level' || type === 'toggle') {
				drawRing(
					cell,
					field,
					raw,
					type === 'level',
					accessible,
					body,
					commit,
				);
				return;
			}

			if (type === 'text') {
				drawText(cell, row, raw, accessible, name, isKey, commit);
				return;
			}

			// A number, whose entry may carry its ceiling beside its value.
			drawRecordNumber(
				cell,
				row,
				controls,
				{ field, raw, name, accessible, body, scope: drawn.scope },
				commit,
			);
		}

		/**
		 * A text field: a short phrase a player types on a record, such as a
		 * duration (`docs/features/record-set-text-fields.md`), and on the one
		 * field Group by names, the word that names the group the record sits
		 * under (`docs/features/free-text-group-key.md`).
		 *
		 * **One control either way, and one fact decides what differs**: whether
		 * this is the key. The key's refusal adds a length cap, it offers the
		 * names already in use, and its commit regroups (`commit`, above); any
		 * other field refuses only what the fence requires and offers nothing.
		 *
		 * **The number field's clothes and its gesture** (`editable.ts`: typing
		 * drafts, Enter or blur commits, Escape restores, a refusal keeps the
		 * draft), with a width of its own. It reads and writes the entry whole: a
		 * text value has no ceiling half, and a colon or a slash in it is inert
		 * because the fence splits at the first colon of the *line*.
		 *
		 * **Refused at the commit, never in `read`**, so a note that already holds
		 * a link, a long value or a line break is rendered and carried (SPEC §10).
		 * `spellcheck` is off: class names are proper nouns and homebrew words, and
		 * red underlines down a column of them are noise.
		 */
		function drawText(
			cell: HTMLElement,
			row: HTMLElement,
			raw: string,
			accessible: string,
			name: string,
			isKey: boolean,
			commit: (next: string) => void,
		): void {
			const input = element(
				'input',
				'sheetsmith-record-input sheetsmith-record-input-text',
				cell,
			);
			input.type = 'text';
			input.value = raw;
			input.spellcheck = false;
			input.setAttribute('aria-label', accessible);
			// The empty state in both placements: a chromeless blank input is
			// otherwise indistinguishable from nothing, and a text field has no
			// value to imply a slot the way a number does.
			input.placeholder = '—';
			revealWhenTruncated(input);
			const showRefusal = refusalNotice(row);
			const handle = bindEditable(input, {
				initial: raw,
				announceCommit: (next) => {
					status.textContent =
						next === '' ? `${accessible} cleared` : `${accessible} ${next}`;
				},
				announceRestore: (restored) => {
					status.textContent =
						restored === ''
							? `${accessible} restored to empty`
							: `${accessible} restored to ${restored}`;
				},
				refuse: isKey ? refuseGroupName : (text) => refusePhrase(text, name),
				onRefusal: showRefusal,
				onCommit: commit,
			});
			// The group names are the key's to offer; a plain field's own values
			// are deferred (`docs/BACKLOG.md` § UI).
			if (!isKey) return;
			// The view decides how the offer is drawn; absent, this is a plain box.
			// A pick is the field's own commit, so it takes the refusals, the
			// announcement and the regroup typing the name would.
			context.suggestText?.(input, groupSpellings, (next) => handle.set(next));
		}

		/**
		 * A computed field: read-only, with its formula one hover or one tap away.
		 *
		 * **No modifier mark**, and that is a consequence rather than an omission:
		 * a mark says something has been pushed at *this* number, and a record
		 * publishes no name for anything to push at. `modifier-breakdown.ts` states
		 * the rule this follows — the mark and the text are the same fact, so a
		 * mark promising an answer that cannot exist is worse than none.
		 */
		function drawComputed(
			cell: HTMLElement,
			field: RecordField,
			index: number,
			/** The record's stored layer, shared with its conditions. */
			scope: Record<string, FieldValue>,
			accessible: string,
		): void {
			const value = element('div', 'sheetsmith-record-value', cell);
			const resolved =
				field.formula === undefined
					? null
					: context.resolveField(`fields.${index}.formula`, scope);
			// Nothing to compute is an empty field, not a value that failed: "?" is
			// reserved for one that is present and did not resolve, and "—" is what
			// empty reads as everywhere else on a sheet.
			value.textContent =
				field.formula === undefined
					? '—'
					: formatComputed(resolved, field.signed === true);
			value.classList.toggle(
				'sheetsmith-record-unresolved',
				field.formula !== undefined && resolved === null,
			);
			if (field.formula !== undefined) {
				// SPEC §4.2: hovering a computed value reveals the formula behind it.
				// Where it failed, which name it could not find is the useful half,
				// because that is the one the reader can go and define.
				const said =
					resolved === null
						? (context.explainField?.(
								`fields.${index}.formula`,
								scope,
							) ?? 'The formula did not resolve.')
						: field.formula;
				value.setAttribute('title', said);
				/*
				 * **And a press, because a `title` is a pointer's route and not a
				 * finger's.** A read-only value has no other use for a tap, so the tap
				 * is free to mean "why this number?" — which is Table's own argument
				 * for the same cell, and without it a record's formula *and its
				 * failure explanation* were unreachable on a phone: §7 of
				 * `docs/UI.md` forbids a hover-only affordance, and this was one.
				 * The shared popover rather than a surface of this component's own.
				 */
				value.classList.add('sheetsmith-record-askable');
				value.addEventListener('click', () => showPopover(value, said));
			}
			// A read-only value is not a tab stop and has no name of its own, so the
			// field's name rides beside it for a reader who cannot see the summary
			// line — the idiom a hidden column heading already uses.
			element('span', 'sheetsmith-sr-only', cell, accessible);
		}

		/** A level or a toggle, through the one control every ring on a sheet is. */
		function drawRing(
			cell: HTMLElement,
			field: RecordField,
			raw: string,
			graded: boolean,
			accessible: string,
			/** Drawn in the body, where its name span sits beside it at every width. */
			body: boolean,
			commit: (next: string) => void,
		): void {
			const count = graded ? levelCount(field) : 1;
			const initial = graded
				? levelOf(field, raw)
				: isFlagSet(raw)
					? 1
					: 0;
			const stateOf = (level: number): string =>
				graded ? String(level) : flagText(level > 0);

			if (graded && field.input === 'select') {
				// The chevron rides on a wrapper, because a select can carry no
				// pseudo-element, and on a wrapper rather than the cell so the mark
				// sits inside the select's own hairline (`docs/UI.md` §9's menu
				// row). Without it the transparent select is a word in a box.
				const menu = element('span', 'sheetsmith-record-menu', cell);
				const select = element(
					'select',
					'sheetsmith-record-select',
					menu,
				);
				for (let level = 0; level <= count; level++) {
					const option = element(
						'option',
						'',
						select,
						levelName(field, level),
					);
					option.value = String(level);
				}
				select.value = String(initial);
				select.setAttribute('aria-label', accessible);
				select.addEventListener('change', () => {
					commit(stateOf(Number(select.value)));
				});
				// The value in a face of its own (`ui/select-face.ts`), so a long
				// level name ends in an ellipsis on every engine rather than
				// clipping unmarked.
				drawSelectFace(select);
				return;
			}

			const button = element('button', 'sheetsmith-level-ring', cell);
			button.type = 'button';
			/*
			 * **What the tooltip carries is not what Table's carries, and the
			 * difference is the heading strip.** Table and Track set a `title` only
			 * for a *named level*, on the argument that a tooltip repeating legible
			 * text is noise — and in a cell that is right, because the field's own
			 * name is already in a `<th>` over the column and only the level's word
			 * is missing. **A record has no `<th>`.** Here the missing word is the
			 * *field's own name*, and it is missing on a `toggle` as much as on a
			 * `level`: a reader sees `Fireball · Level 3 · ●` and nothing on screen
			 * says the dot is "Prepared".
			 *
			 * So this is the one caller that says its name is *not* on screen, and
			 * that is the whole of the divergence: `ring-control.ts` decides what to
			 * do about it, including the touch route to the same words, which UI §7
			 * requires because `title` is a pointer's route and every ring that ships
			 * on the sample sheet is a toggle.
			 *
			 * **A strip does not change the answer, and the reason is that the fact
			 * is not knowable here.** Whether one is showing depends on the list's
			 * width, which only the stylesheet sees, and the same DOM serves both
			 * regimes; answering `true` would take the tooltip and the long press
			 * away in the narrow regime, which is exactly where no name is on screen.
			 * Table derives the fact from `hideHeading` because its heading is there
			 * at every width. What a wide headed list costs is a tooltip restating
			 * the heading — and it reads `Shield Prepared`, so it names the record as
			 * well, which no heading can.
			 *
			 * **In the body the fact is knowable, and it is true.** A body field draws
			 * its own name beside its control at every width and no strip or query
			 * touches it, so a body ring answers `true` — Table's position, where the
			 * heading is there at every width: no tooltip and no long press repeating
			 * a name the reader can see, and a named level still gets its level's
			 * word, which the glyph cannot draw.
			 */
			bindRingControl({
				button,
				column: field,
				count,
				graded,
				level: initial,
				name: accessible,
				nameOnScreen: body,
				onSet: (level) => commit(stateOf(level)),
			});
		}

		/** The modifier field, through the shared control (`record-controls.ts`). */
		function drawModifier(
			cell: HTMLElement,
			recordEl: HTMLElement,
			field: RecordField,
			record: RecordEntry,
			at: number,
			named: string,
			commit: (next: string) => void,
		): void {
			drawRecordModifier(
				cell,
				recordEl,
				controls,
				{
					raw: record.fields[field.key] ?? '',
					named,
					fieldName: fieldLabel(field),
					panelKey: `${config.id}:${at}:${field.key}`,
					values: () =>
						recordValues(config.fields, noun, record, context.resolveField),
					// Every record pushes, as `scopeModifiers` has it.
					pushed: true,
				},
				commit,
			);
		}

		/** The record's prose, through the shared control (`record-controls.ts`). */
		function drawBody(
			into: HTMLElement,
			row: HTMLElement,
			record: RecordEntry,
			at: number,
			named: string,
		): void {
			drawRecordBody(
				into,
				row,
				controls,
				{ text: record.body, error: record.error, named },
				(next) => report(at, { records: { [at]: { body: next } } }),
			);
		}

		/**
		 * The delete control: **it arms, then commits.**
		 *
		 * §12's rule from the Pool's typed-amount reversal — where a control's
		 * input is not its outcome, the outcome has to be on screen before it is
		 * applied — and deletion is the strongest case of it there is. The shared
		 * confirmation is not available to reach for: `ConfirmModal` takes an `App`
		 * and `RenderContext` carries no route to one.
		 *
		 * Drawn on a record whose fence will not read as well, deliberately: it is
		 * the reader's one way out of a block nothing else on the sheet can touch.
		 */
		function drawRemove(
			into: HTMLElement,
			row: HTMLElement,
			at: number,
			named: string,
		): void {
			const button = element('button', 'sheetsmith-record-remove', into);
			markWriteOnly(button, 'keep');
			button.type = 'button';
			// The app's own trash icon rather than a copy of it, which is what keeps
			// this following their icon set: the plugin's three other delete controls
			// are the same mark and the verb is the same verb.
			setIcon(button, REMOVE_ICON);
			// The gesture is `interaction/arm-to-confirm.ts`'s, shared with Table's
			// row delete — every line of it is a rule with a reason and three of
			// those reasons are invisible in review, so a second copy held only by
			// two suites driving their own is the one arrangement §1 refuses. The
			// class names, the live region and the write stay here.
			bindArmToConfirm({
				button,
				row,
				armedClass: 'sheetsmith-record-remove-armed',
				rowClass: 'sheetsmith-record-arming',
				named: `Delete ${named}`,
				announce: (said) => {
					status.textContent = said;
				},
				commit: () => {
					// The reader's posture moves with the list: everything open below
					// the record that is going shifts up by one.
					shiftOpen(at);
					context.onChange({ records: {}, removed: [at] });
				},
				register: armedRecord,
				doc,
			});
		}
	},
};
