/*
 * What removing a list's field, or changing what it holds, does to the modifiers
 * that read it, said once it is done (`docs/features/field-change-conditions.md`,
 * 8 and **Exact texts** D).
 *
 * For any field of these lists but the ticked switch, which asks first
 * (`switch-change.ts`). Nothing can rewrite a modifier here: no name or number put
 * in its place would mean what the author meant.
 *
 * **Which changes say anything is a table of what was measured**, and
 * `switch-change.test.ts` runs it through the real sheet: a notice appears where a
 * result moved and nowhere else.
 */

import { AGGREGATE_NAMES, RESERVED_NAMES } from '../formula/expression';
import { App } from 'obsidian';
import { LayoutNoteReads, ModifierRead, modifiersReading } from '../field-readers';
import { Layout } from '../parse/layout';
import { namedOrCounted } from '../parse/spelled';
import { walkLayout } from '../view/grid-cells';
import { ListField, othersHolding, recordFieldsSpec, sheetAnswers } from './field-list';

/** A field removed, or made to hold something else. */
export interface FieldChange {
	/** The id of the list it is in. */
	list: string;
	/** The field as it was. */
	was: ListField;
	/** What it holds now, or null where it was removed. */
	now: { type: string; formula: boolean } | null;
}

/** What a change does to a modifier that reads the field. */
type Effect =
	| 'none'
	/** Nothing can read it any more, for good or until it has a formula. */
	| 'unread'
	| 'no formula'
	/** Its formula decides from now on, or no longer does. */
	| 'worked out'
	| 'stored again'
	/** A record where it was on counts as off. */
	| 'level'
	/** The same stored value reads differently in some comparisons and amounts. */
	| 'differs'
	/** The same, but only where it is read as nothing but a yes or no: in a call, or compared with one. */
	| 'differs as a flag';

const COUNTED: ReadonlySet<string> = new Set(['number', 'level']);

function effectOf({ was, now }: FieldChange): Effect {
	// Nothing could read these before, so what they changed was marked already.
	if (was.type === 'text' || (was.type === 'computed' && was.formula === undefined)) return 'none';
	if (now === null || now.type === 'text') return 'unread';
	if (now.type === was.type) return 'none';
	if (now.type === 'computed') return now.formula ? 'worked out' : 'no formula';
	// A condition reading a cell of modifiers has no use to protect.
	if (was.type === 'modifier') return 'none';
	if (was.type === 'computed') return 'stored again';
	if (COUNTED.has(was.type)) return 'differs';
	return now.type === 'level' ? 'level' : 'differs as a flag';
}

/** Whether a change can move anything at all, which is whether the notes are worth reading. */
function mayMatter(change: FieldChange): boolean {
	return effectOf(change) !== 'none';
}

/**
 * Whether a call hands a value on to something that takes only a yes or no: `if()`,
 * the aggregates, or a function of the layout's own, whose body may.
 */
function strict(call: string): boolean {
	return call === 'if' || AGGREGATE_NAMES.includes(call) || !RESERVED_NAMES.includes(call);
}

/** Whether the change moves what this modifier does. */
function moves(change: FieldChange, read: ModifierRead): boolean {
	const effect = effectOf(change);
	return effect === 'differs as a flag' ? read.compared || read.calls.some(strict) : effect !== 'none';
}

/** What was done, as the notice's first words. */
function done({ was: { key }, now }: FieldChange): string {
	return now === null ? `The field "${key}" was removed` : `"${key}" was made a ${now.type} field`;
}

/** What it does to the modifiers found, sentence by sentence. */
function costs(
	change: FieldChange,
	reads: readonly ModifierRead[],
	answered: boolean,
): string[] {
	const { key } = change.was;
	const effect = effectOf(change);
	const one = reads.length === 1;
	switch (effect) {
		case 'none':
			return [];
		case 'unread':
		case 'no formula': {
			if (answered) {
				return [`The sheet also has a value called "${key}", so those modifiers now follow that value instead.`];
			}
			const until = effect === 'no formula';
			return [
				...(reads.some(({ condition }) => condition)
					? [
							until
								? 'Until it has a formula, a modifier that reads it in its condition does not apply, and the value it changes has a mark saying why.'
								: 'A modifier that reads it in its condition no longer applies, and the value it changes has a mark saying why.',
						]
					: []),
				...(reads.some(({ amount }) => amount)
					? [
							until
								? 'Until it has a formula, a value changed by an amount that reads it shows ?.'
								: 'A value changed by an amount that reads it shows ?.',
						]
					: []),
			];
		}
		case 'worked out':
			return ['Its formula now decides for every record, not the player.'];
		case 'stored again':
			return [
				'Its formula no longer decides. A record with nothing stored counts as off until the player fills it in, and nothing on the sheet says so.',
			];
		case 'level':
			return [
				'A record where it was on counts as off until a level is chosen, and nothing on the sheet says so.',
			];
		default:
			return [
				one
					? 'It may now give a different result, and the sheet does not always say so. Check it.'
					: 'They may now give a different result, and the sheet does not always say so. Check them.',
			];
	}
}

/**
 * D, or null where nothing it moves was found and every note was read. **A note that
 * would not read is always counted**, so silence never stands for one nobody checked.
 */
export function fieldChangeNotice(
	change: FieldChange,
	found: LayoutNoteReads,
	/** Whether something else on the sheet answers to the field's key. */
	answered = false,
): string | null {
	if (!mayMatter(change)) return null;
	const { unreadable } = found;
	const notes = found.notes
		.map(({ name, reads }) => ({ name, reads: reads.filter((read) => moves(change, read)) }))
		.filter(({ reads }) => reads.length > 0);
	const reads = notes.flatMap((note) => note.reads);
	const unread = `${unreadable} character ${unreadable === 1 ? 'note' : 'notes'} could not be read and ${
		unreadable === 1 ? 'was' : 'were'
	} not checked`;
	if (reads.length === 0) {
		return unreadable === 0
			? null
			: `${done(change)}. ${unread}, so a modifier in ${unreadable === 1 ? 'it' : 'them'} may read this field.`;
	}
	const one = reads.length === 1;
	const counted = `${done(change)}, and ${reads.length} ${one ? 'modifier' : 'modifiers'} in ${notes.length} character ${
		notes.length === 1 ? 'note' : 'notes'
	} ${one ? 'reads' : 'read'} it`;
	const fixes = one ? 'fixes it' : 'fixes them';
	return [
		`${namedOrCounted(
			counted,
			notes.map(({ name }) => name),
		)}.`,
		...costs(change, reads, answered),
		change.now === null
			? `Adding the field again ${fixes}.`
			: `Making it a ${change.was.type} field again ${fixes}.`,
		...(unreadable > 0 ? [`${unread}.`] : []),
	].join(' ');
}

/**
 * Read the notes and say D, or null. `layout` is the one just written, whose notes the
 * open sheets have been flushed to. It is copied, since the author may go on editing it.
 */
export async function fieldChangeSaid(
	app: App,
	layoutName: string,
	layout: Layout,
	change: FieldChange,
): Promise<string | null> {
	if (!mayMatter(change)) return null;
	const { list, was } = change;
	const answered = sheetAnswers(layout, was.key);
	const others = othersHolding(layout, list, was.key).map(({ id }) => id);
	const found = await modifiersReading(app, everyRecordIn(layout, list), layoutName, was.key, {
		list,
		others,
	});
	return fieldChangeNotice(change, found, answered);
}

/**
 * The layout with nothing choosing between `list`'s records, so a Stat block's forms
 * out of play are read too: their modifiers apply once the reader changes form.
 */
function everyRecordIn(layout: Layout, list: string): Layout {
	const copy = structuredClone(layout);
	const config = walkLayout(copy.components).find((entry) => entry.config.id === list)?.config;
	if (config === undefined) return copy;
	for (const key of recordFieldsSpec(config.type)?.keyReferences ?? []) {
		delete (config as unknown as Record<string, unknown>)[key];
	}
	return copy;
}
