/*
 * A compendium entry as a record of this list: what each field holds, what the
 * record's text is, and a sentence for everything left out
 * (`docs/features/compendium.md`, **Q3** and **Q7**).
 *
 * **One conversion, and the preview, the filter's words, the editor's worked
 * example and the write all take it**, so what a player is shown is what is
 * stored. A value that does not convert is left out and named, never guessed.
 *
 * **Everything bound for the fence passes one gate** (`refusedText`): a wikilink
 * is lost inside a code block (Constraint 2), and a line break would end the
 * entry. A record's text is ordinary markdown and keeps its links, and it and the
 * name are made safe (`parse/safe-text.ts`).
 *
 * **Shared by Record set and the layout editor**: the list writes what this
 * converts, and the editor reads the same rules for which field may be filled,
 * which toggle is the switch and what a value becomes, so its reports and its
 * worked example cannot disagree with a pick. It sits here because what it knows
 * is a record's fields. In no registry, declaring no `ComponentDefinition`,
 * importing nothing from `obsidian` and touching no file.
 */

import { isTieKey } from '../parse/compendium';
import { entryBody, valueText } from '../parse/entry-template';
import {
	groupTargetOf,
	spellParts,
	spellTypedEffect,
} from '../parse/modifier-cell';
import { safeName } from '../parse/safe-text';
import { changesTogether } from '../parse/safe-text-changes';
import { joinBounded, withCeiling } from '../parse/bounded-entry';
import { series } from '../parse/spelled';
import { expressionProblem, isName } from '../formula/expression';
import { translateNames } from '../formula/translate-names';
import { countOf, nounInSentence } from '../ui/noun-in-sentence';
import {
	ChosenEntry,
	EntryModifier,
	EntryValue,
	FieldValue,
	PickCovered,
	PickedEntry,
	PickedRecord,
	PickSource,
	PickWord,
	ModifierContext,
	RowValues,
	SheetReaders,
	TieSource,
	TypedEffect,
} from '../types';
import { fencedLinkRefusal } from './fenced-link';
import { levelCount, levelName } from './level-ring';
import { changeSentence } from './modifier-breakdown';
import {
	fieldLabel,
	fieldType,
	RecordEntry,
	RecordField,
	recordsOwnMax,
	recordValues,
	storedLayer,
} from './record-fields';
import { flagText, isFlagSet, isFlagSpelling } from './stored-flag';
import { boundedText } from './typed-value';

/** The two keys a field holds about being filled from a compendium. */
export interface PickedField extends RecordField {
	/** The id of the compendium field that fills this one. */
	from?: string;
	/** Whether a picked modifier that says "while on" reads this toggle. */
	whileOn?: boolean;
}

/** The list an entry is converted for. */
export interface PickList {
	/** The list's name on the sheet, which a left-out modifier's sentence opens with. */
	label: string;
	/** What one record is called. */
	noun: string;
	fields: readonly PickedField[];
	/** The body template, blank for every prose field in order. */
	template: string;
	/** The text field the list groups by, and the longest name it takes. */
	group?: { key: string; limit: number };
	/** The key of the field the list groups by, whatever its type. */
	groupedBy?: string;
}

/** The sheet a pick is judged on. */
export interface PickReaders extends Pick<SheetReaders, 'modifiers'> {
	/**
	 * The sheet where the list also holds this record, worked out: a formula may
	 * count or total the list the record goes in. An answer it gives stands, and
	 * a failure is only one once `drawn` gives it too, since which value fails can
	 * turn on the order they are asked in and that is the draw's (**Q7**).
	 */
	worked: (record: RecordEntry) => SheetReaders;
	/** The same sheet, drawn. */
	drawn: (record: RecordEntry) => SheetReaders;
	/** The values drawn as `?` where the list also holds this record, and not where it holds `without`. */
	stoppedBy: (record: RecordEntry, without: RecordEntry) => readonly string[];
}

/** What one value becomes in one field: what is written, and what is said. */
export interface Converted {
	/** Null where nothing is written. */
	stored: string | null;
	said: string | null;
	/** `said` in a row's few words, where it is not that the field is left blank. */
	mark?: string;
}

const NOTHING: Converted = { stored: null, said: null };

/** What a sentence about a modifier comes to, which a row counts by. */
type ModifierFate = 'left out' | 'idle';

/**
 * A sentence for the preview, with what a row says of it: its own words, or a
 * modifier's fate. `once` is whether the line over the whole list has said it.
 */
type Said = { text: string; once?: (covered: PickCovered) => boolean } & ({ mark: string } | { fate: ModifierFate });

/**
 * The first thing said, in a row's few words, and how many more there are. In
 * the preview's own order, so what a row names is the line its preview opens
 * with. Modifiers of one fate are one count, so the number is always the
 * modifiers', and "and 1 more" is always another sentence.
 */
function markOf(said: readonly Said[]): string | null {
	const [first] = said;
	if (first === undefined) return null;
	const alike = 'fate' in first ? said.filter((one) => 'fate' in one && one.fate === first.fate).length : 1;
	const words =
		'mark' in first
			? first.mark
			: `${countOf(alike, 'modifier')} ${first.fate === 'left out' ? 'left out' : alike === 1 ? 'changes nothing' : 'change nothing'}`;
	return said.length === alike ? words : `${words} and ${said.length - alike} more`;
}

/** A value as a sentence quotes it: text and a list in marks, a number bare. */
function quoted(value: EntryValue): string {
	return typeof value === 'number' || typeof value === 'boolean'
		? valueText(value)
		: `"${valueText(value)}"`;
}

/** A sentence without its full stop, to be carried on with a clause. */
function clause(text: string): string {
	return text.trim().replace(/[.!?]+$/, '');
}

/** The field a list maps `id` to: the first one that can hold it. */
export function fieldFrom(
	fields: readonly PickedField[],
	id: string,
): PickedField | undefined {
	return fields.find((field) => field.from === id && takesEntryValue(field));
}

/** Whether a compendium field may fill this one: it stores a value of its own. */
export function takesEntryValue(field: RecordField): boolean {
	const type = fieldType(field);
	return type !== 'computed' && type !== 'modifier';
}

/** Every field ticked as the switch, in order, whatever its type. */
export function switchesOf(fields: readonly PickedField[]): readonly PickedField[] {
	return fields.filter((field) => field.whileOn === true);
}

/** The switch a picked modifier reads: the first ticked toggle. */
export function switchOf(fields: readonly PickedField[]): PickedField | undefined {
	return switchesOf(fields).find((field) => fieldType(field) === 'toggle');
}

/** Why `text` cannot go in the fence at all, or null where it can. */
function refusedText(text: string, what: string, then: string): string | null {
	// Every break the note's reader ends a line at, the two Unicode ones included.
	if (/[\r\n\u2028\u2029]/.test(text)) return `${what} holds one line, and this has more, so ${then}.`;
	// Templater reads the note as it is written, the block included.
	if (text.includes('<%')) return `${what} holds a Templater command, so ${then}.`;
	return fencedLinkRefusal(text, {
		subject: "A record's fields",
		instead: `So ${then}.`,
		embeds: true,
	});
}

/**
 * A number that a value is, or null: a number, or text that is wholly one, as a
 * reader typing it into the field would have it taken.
 */
function numberOf(value: EntryValue): number | null {
	if (typeof value === 'number') return value;
	if (typeof value !== 'string' || value.trim() === '') return null;
	const read = Number(value);
	return Number.isFinite(read) ? read : null;
}

/** A number held to a field's bounds, with the sentence where that moved it. */
function held(value: number, field: RecordField): { text: string; said: string | null; mark?: string } {
	const text = boundedText(String(value), field);
	if (Number(text) === value) return { text, said: null };
	const bound = Number(text) < value ? 'at most' : 'at least';
	return {
		text,
		said: `${fieldLabel(field)} holds ${bound} ${text}, so ${value} was written as ${text}.`,
		mark: `${fieldLabel(field)} moved to its limit of ${text}`,
	};
}

/** The level a value names: by its name first, then by its position. */
function levelFor(field: RecordField, value: EntryValue): number | null {
	const word = valueText(value).toLowerCase();
	const top = levelCount(field);
	if (field.levels !== undefined) {
		for (let level = 0; level <= top; level++) {
			if (levelName(field, level).toLowerCase() === word) return level;
		}
	}
	const position = numberOf(value);
	return position !== null && Number.isInteger(position) && position >= 0 && position <= top
		? position
		: null;
}

/**
 * What a value becomes in a field that needs nothing worked out, which is every
 * one but a count whose maximum the record holds as a formula.
 */
export function convertPlain(
	field: PickedField,
	value: EntryValue,
	group: PickList['group'],
): Converted {
	const name = fieldLabel(field);
	const blank = `${name} is left blank`;
	const refused = refusedText(valueText(value), name, blank);
	if (refused !== null) return { stored: null, said: refused };
	switch (fieldType(field)) {
		case 'level': {
			const level = levelFor(field, value);
			if (level !== null) return { stored: String(level), said: null };
			const among = field.levels === undefined ? `one of ${name}'s levels` : `one of ${name}'s names`;
			return { stored: null, said: `${quoted(value)} is not ${among}, so ${blank}.` };
		}
		case 'number': {
			const number = numberOf(value);
			if (number === null) {
				return { stored: null, said: `${quoted(value)} is not a number, so ${blank}.` };
			}
			if (!recordsOwnMax(field)) {
				const { text, ...limit } = held(number, field);
				return { stored: text, ...limit };
			}
			// The entry's number is the maximum, and the count starts full. The
			// field's own `max` is not read where each record sets its own.
			const { text, ...limit } = held(number, { key: field.key, name: field.name, type: 'number', min: field.min });
			return { stored: withCeiling(text, text), ...limit };
		}
		case 'toggle': {
			const text = valueText(value);
			// Zero reads as cleared wherever a flag is read (`stored-flag.ts`).
			if (isFlagSpelling(text) || text === '0') {
				return { stored: flagText(isFlagSet(text)), said: null };
			}
			return { stored: null, said: `${quoted(value)} is not yes or no, so ${blank}.` };
		}
		case 'text': {
			const text = valueText(value);
			if (text === '') return NOTHING;
			const length = Array.from(text).length;
			if (group !== undefined && group.key === field.key && length > group.limit) {
				return {
					stored: null,
					said: `A group name is at most ${group.limit} characters, and this is ${length}, so ${blank}.`,
				};
			}
			return { stored: text, said: null };
		}
		default:
			return NOTHING;
	}
}

/** Whether a value is a maximum to be read as a formula: text that is no number. */
export function isFormulaMaximum(field: RecordField, value: EntryValue): value is string {
	return recordsOwnMax(field) && typeof value === 'string' && value.trim() !== '' && numberOf(value) === null;
}

/**
 * A count whose maximum is a formula: full where the formula works out here, and
 * the maximum alone where it does not, which the record then says itself.
 */
function convertMaximum(
	field: PickedField,
	value: string,
	source: PickSource,
	scope: Readonly<Record<string, FieldValue>>,
	sheet: SheetReaders,
): Converted {
	const name = fieldLabel(field);
	const blank = `${name} is left blank`;
	const refused = refusedText(value, name, blank);
	if (refused !== null) return { stored: null, said: refused };
	const maximum = translateNames(value.trim(), source.names);
	const problem = expressionProblem(maximum);
	if (problem !== null) {
		return { stored: null, said: `"${value.trim()}" is not a maximum: ${clause(problem)}, so ${blank}.` };
	}
	const alone = joinBounded({ value: '', separator: ' / ', ceiling: maximum });
	if (sheet.resolveExpression === undefined) return { stored: alone, said: null };
	const worth = sheet.resolveExpression(maximum, scope);
	if (typeof worth !== 'number' || !Number.isFinite(worth)) {
		const why =
			worth === null
				? (sheet.explainExpression?.(maximum, scope) ?? 'it did not resolve')
				: `it comes to "${String(worth)}", which is not a number`;
		return {
			stored: alone,
			said: `${name}'s maximum "${maximum}" cannot be worked out here: ${clause(why)}, so its count is left blank.`,
			mark: `${name} count left blank`,
		};
	}
	return { stored: withCeiling(boundedText(String(worth), { type: 'number', min: field.min }), maximum), said: null };
}

/** What a stored value reads as on the sheet, for a preview and a menu. */
export function shownText(field: RecordField, stored: string): string {
	return fieldType(field) === 'level' ? levelName(field, Number(stored)) : stored;
}

/** The name in a change's target that this sheet has no value for, or null where it has each. */
export function missingName(target: string, modifiers: ModifierContext): string | null {
	const grouped = groupTargetOf(target);
	if (grouped !== null) {
		const unknown = grouped.groups.find(
			(name) => !(modifiers.groups ?? []).some((group) => group.name === name),
		);
		return unknown === undefined ? null : `@${unknown}`;
	}
	const { published, targets, states = [], buffers = [], choices = [], noteTargets = [] } = modifiers;
	const known = [published, targets, states, buffers, choices, noteTargets].some((names) => names.some((one) => one.name === target));
	return known ? null : target;
}

/** Why this sheet has nowhere for a change to land, or null where it has. */
function nowhereToLand(effect: TypedEffect, modifiers: ModifierContext): string | null {
	const missing = missingName(effect.target, modifiers);
	if (missing !== null) return `the sheet has no value called "${missing}"`;
	const { target } = effect;
	if (groupTargetOf(target) !== null) return null;
	const takes = [
		modifiers.targets,
		modifiers.states ?? [],
		modifiers.buffers ?? [],
		modifiers.choices ?? [],
		...(effect.amount.trim() === '' && effect.option === undefined ? [modifiers.noteTargets ?? []] : []),
	].some((names) => names.some((one) => one.name === target));
	if (takes) return null;
	return `${modifiers.published.find((one) => one.name === target)?.label ?? target} does not take modifiers`;
}

/**
 * Why a change cannot be worked out on this record, or null where it can.
 *
 * **A change that will not evaluate turns its target into an error, or could
 * never apply because its condition is at fault**, so it is the one kind left out
 * rather than written (**Q7**). The condition and the
 * amount are each tried on their own, on a record whose switch is on: a
 * condition joined to one that is off is never read past it. `sheet` holds the
 * record without the change, whose amount may count the list it joins.
 *
 * **The condition is read by the sheet's own reader** and never as a formula,
 * which would refuse `Active && (…)` on a list whose switch is a number.
 */
function unworkable(
	effect: TypedEffect,
	row: RowValues,
	list: PickList,
	{ resolveExpression: resolve, explainExpression: explain, modifiers }: SheetReaders,
): string | null {
	if (resolve === undefined) return null;
	const asked = conditionOn(effect, row, modifiers);
	if (asked !== null && 'reason' in asked) return asked.reason;
	const amount = effect.option === undefined ? effect.amount : '';
	if (amount.trim() !== '' && resolve(amount, row.values) === null) {
		return explain?.(amount, row.values) ?? 'it did not resolve';
	}
	if (modifiers === undefined || nowhereToLand(effect, modifiers) !== null) return null;
	// The sheet's own verdict, on the change with no condition and then with it:
	// an amount that is no number, a level that is not there, a condition that
	// comes to neither true nor false.
	for (const part of [spellTypedEffect({ ...effect, when: undefined }), spellTypedEffect(effect)]) {
		for (const outcome of modifiers.outcomes(part, row, list.label, false)) {
			// One with an amount works out, and only changes nothing today.
			if (outcome.suppressed !== null && outcome.amount === null) return outcome.suppressed;
		}
	}
	return null;
}

/** What a change's condition comes to on this record, or null where it has none. */
function conditionOn(
	{ when }: TypedEffect,
	row: RowValues,
	modifiers: ModifierContext | undefined,
): { holds: boolean } | { reason: string } | null {
	return (when ?? '').trim() === '' ? null : (modifiers?.condition?.(when ?? '', row) ?? null);
}

/** Whether a change applies on this record today, or has no condition to ask. */
function holdsOn(effect: TypedEffect, row: RowValues, modifiers: ModifierContext | undefined): boolean {
	const asked = conditionOn(effect, row, modifiers);
	return asked === null ? effect.when === undefined : 'holds' in asked && asked.holds;
}

/**
 * Why a change that works out on its own would still take a value down, or null
 * where it would not: an amount may read what it changes through any number of
 * values between, and may leave another value dividing by zero.
 *
 * **Asked of the sheet with the record on it**, since the change's own text
 * cannot say. Where its condition is false today the amount is tried with none
 * as well, so that one is not found out when it turns true.
 */
function stopsAValue(
	effect: TypedEffect,
	/** Whether its condition holds today, or it has none. */
	applies: boolean,
	/** The record with a change in it. */
	holding: (tried: TypedEffect) => RecordEntry,
	without: RecordEntry,
	{ stoppedBy }: PickReaders,
): string | null {
	for (const one of applies ? [effect] : [effect, { ...effect, when: undefined }]) {
		const stopped = stoppedBy(holding(one), without);
		if (stopped.length > 0) return `it would leave ${series(stopped)} with no value`;
	}
	return null;
}

/** An entry's modifiers as parts of a cell, with what each will do, or why it will not. */
function convertModifiers(
	modifiers: readonly EntryModifier[],
	list: PickList,
	/** The record with its switch on, and this in its modifier field. */
	holding: (cell: string) => RecordEntry,
	readers: PickReaders,
): { parts: readonly string[]; does: readonly string[]; said: readonly Said[] } {
	const parts: string[] = [];
	const does: string[] = [];
	const said: Said[] = [];
	const leaveOut = (text: string, once?: Said['once']): void => void said.push({ text, fate: 'left out', ...(once === undefined ? {} : { once }) });
	const holds = list.fields.some((field) => fieldType(field) === 'modifier');
	const toggle = switchOf(list.fields);
	// A computed field that does not work out here is a name all the same.
	const own = new Set([
		...Object.keys(storedLayer(list.fields, holding(''))),
		...list.fields.filter((field) => fieldType(field) === 'computed').map(({ key }) => key),
	]);
	for (const { effect: made, applies } of modifiers) {
		const whileOn = applies === 'while on' ? nounInSentence(toggle === undefined ? 'on' : fieldLabel(toggle)) : null;
		const change = changeSentence(made, readers.modifiers, whileOn);
		if (!holds) {
			leaveOut(`${change}. Left out, since ${list.label} has no modifier field.`, (covered) => covered.modifiers);
			continue;
		}
		const refused = refusedText(spellTypedEffect(made), 'A modifier', 'it was left out');
		if (refused !== null) {
			leaveOut(refused);
			continue;
		}
		let effect = made;
		if (applies === 'while on') {
			if (toggle === undefined) {
				leaveOut(`${change}. Left out, since ${list.label} has no field that turns picked modifiers on.`, (covered) => covered.switched);
				continue;
			}
			if (!isName(toggle.key)) {
				leaveOut(`${change}. Left out, since no formula can read "${toggle.key}".`);
				continue;
			}
			const asked = (effect.when ?? '').trim();
			effect = { ...effect, when: asked === '' ? toggle.key : `${toggle.key} && (${asked})` };
		}
		const without = holding(spellParts(parts));
		const rowOn = ({ resolveField }: SheetReaders): RowValues =>
			recordValues(list.fields, list.noun, without, resolveField);
		const sheet = readers.worked(without);
		const row = rowOn(sheet);
		let why = unworkable(effect, row, list, sheet);
		if (why !== null) {
			const drawn = readers.drawn(without);
			why = unworkable(effect, rowOn(drawn), list, drawn);
		}
		why ??=
			readers.modifiers?.faultIn?.(effect, own) ??
			stopsAValue(
				effect,
				holdsOn(effect, row, sheet.modifiers),
				(tried) => holding(spellParts([...parts, spellTypedEffect(tried)])),
				without,
				readers,
			);
		if (why !== null) {
			leaveOut(`${change}. Left out: ${clause(why)}.`);
			continue;
		}
		parts.push(spellTypedEffect(effect));
		// Written all the same: it does no harm, the record's own popover says so,
		// and it starts working if the layout gains the value.
		const idle = readers.modifiers === undefined ? null : nowhereToLand(effect, readers.modifiers);
		if (idle === null) {
			does.push(change);
			continue;
		}
		const missing = readers.modifiers === undefined ? null : missingName(effect.target, readers.modifiers);
		said.push({
			text: `${change}. This changes nothing, since ${idle}.`,
			fate: 'idle',
			once: (covered) => missing !== null && covered.names.has(missing),
		});
	}
	return { parts, does, said };
}

/**
 * Stored values by key, inheriting nothing: a field may be keyed `constructor`,
 * and one that was not filled must read as absent.
 */
function fieldsOf(entries: Iterable<readonly [string, string]>): Record<string, string> {
	const fields = Object.create(null) as Record<string, string>;
	for (const [key, stored] of entries) fields[key] = stored;
	return fields;
}

/** The record an entry becomes in this list. */
export function pickRecord(
	entry: PickedEntry,
	source: PickSource,
	list: PickList,
	readers: PickReaders,
	covered?: PickCovered,
): PickedRecord {
	const found = new Map<string, string>();
	const said: Said[] = [];
	const keep = (field: RecordField, { stored, said: text, mark }: Converted): void => {
		if (stored !== null) found.set(field.key, stored);
		if (text === null) return;
		said.push({
			text,
			mark: mark ?? `${fieldLabel(field)} left blank`,
			once: (by) => stored === null && by.fields.has(field.key),
		});
	};
	const draft = (): RecordEntry => ({
		name: entry.name,
		fields: fieldsOf(found),
		body: '',
		error: null,
	});
	const maxima: { field: PickedField; value: string }[] = [];
	for (const field of list.fields) {
		if (field.from === undefined || !takesEntryValue(field)) continue;
		const value = entry.values.get(field.from);
		if (value === undefined) continue;
		if (isFormulaMaximum(field, value)) maxima.push({ field, value });
		else keep(field, convertPlain(field, value, list.group));
	}
	// After the rest, since a maximum may read another field of this record.
	for (const { field, value } of maxima) {
		const record = draft();
		const on = (sheet: SheetReaders): Converted =>
			convertMaximum(field, value, source, storedLayer(list.fields, record), sheet);
		const worked = on(readers.worked(record));
		keep(field, worked.said === null ? worked : on(readers.drawn(record)));
	}
	const holder = list.fields.find((field) => fieldType(field) === 'modifier');
	const toggle = switchOf(list.fields);
	const holding = (cell: string): RecordEntry => ({
		...draft(),
		fields: fieldsOf([
			...found,
			...(toggle === undefined ? [] : [[toggle.key, flagText(true)] as const]),
			...(holder === undefined ? [] : [[holder.key, cell] as const]),
		]),
	});
	const modifiers = convertModifiers(entry.modifiers, list, holding, readers);
	said.push(...modifiers.said);
	if (holder !== undefined && modifiers.parts.length > 0) {
		found.set(holder.key, spellParts(modifiers.parts));
	}
	const written: readonly PickedField[] = list.fields.filter((field) => found.has(field.key));
	const name = safeName(entry.name);
	const body = entryBody(list.template, source.kind, entry.values);
	return {
		tie: entry.tie,
		name: name.text,
		fields: fieldsOf(written.map((field) => [field.key, found.get(field.key) ?? ''])),
		body: body.text,
		shown: [
			// The row above still shows the file's own spelling.
			...(name.text === entry.name ? [] : [{ label: 'Name', text: name.text }]),
			...written
				.filter((field) => field !== holder)
				.map((field) => ({ label: fieldLabel(field), text: shownText(field, found.get(field.key) ?? ''), key: field.key })),
		],
		does: modifiers.does,
		said: said.map(({ text }) => text),
		changed: changesTogether(name.changes, body.changes),
		mark: markOf(covered === undefined ? said : said.filter(({ once }) => once?.(covered) !== true)),
	};
}

/**
 * What several entries become when they are added at once: each judged on the
 * sheet as the ones before it leave it, so they come to what picking them one
 * after another comes to. Two changes that each work alone can close a loop, and
 * a record with none still moves what a formula counts and totals.
 *
 * **The first, and an entry that asks the sheet nothing, keep the record they
 * have**, since `after` draws a sheet for each asking.
 */
export function pickTogether(
	picks: readonly ChosenEntry[],
	source: PickSource,
	list: PickList,
	/** The readers of a sheet where the list holds these records too. */
	after: (records: readonly PickedRecord[]) => PickReaders,
): readonly PickedRecord[] {
	const made: PickedRecord[] = [];
	for (const { entry, record } of picks) {
		made.push(made.length > 0 && asksTheSheet(entry, list) ? pickRecord(entry, source, list, after(made)) : record);
	}
	return made;
}

/** Whether what an entry becomes here turns on what the sheet comes to: it has a change to judge, or a maximum to work out. */
function asksTheSheet({ modifiers, values }: PickedEntry, { fields }: PickList): boolean {
	if (modifiers.length > 0 && fields.some((field) => fieldType(field) === 'modifier')) return true;
	return fields.some((field) => {
		const value = field.from === undefined ? undefined : values.get(field.from);
		return value !== undefined && isFormulaMaximum(field, value);
	});
}

/** What this list calls a compendium field, or a value of one. */
export function pickWord(
	id: string,
	value: EntryValue | undefined,
	list: PickList,
): PickWord | null {
	const field = fieldFrom(list.fields, id);
	if (field === undefined) return null;
	if (value === undefined) return { text: fieldLabel(field) };
	const { stored } = convertPlain(field, value, undefined);
	if (stored === null || fieldType(field) !== 'level') return null;
	return { text: shownText(field, stored), order: Number(stored) };
}

/**
 * `Ember lash: 0 becomes Spark.`, or why it does not convert, for the layout
 * editor's worked example; null where the field takes the value as it stands.
 */
export function workedExample(
	field: PickedField,
	name: string,
	value: EntryValue,
): string | null {
	if (!takesEntryValue(field) || isFormulaMaximum(field, value)) return null;
	const { stored, said } = convertPlain(field, value, undefined);
	if (said !== null) return `${name}: ${said}`;
	if (stored === null) return null;
	const shown = shownText(field, stored);
	return shown === valueText(value) ? null : `${name}: ${valueText(value)} becomes ${shown}.`;
}

/** The line at the end of an opened record that was picked (**Q2**). */
export function sourceLine(tie: string, source: TieSource, noun: string): string {
	const keeps = `This ${nounInSentence(noun)} keeps everything it holds.`;
	switch (source.state) {
		case 'found':
			return `From ${source.title}`;
		case 'no system':
			return `From ${tie}. The compendium "${source.system}" was not found. ${keeps}`;
		case 'gone': {
			const replaced =
				source.replacedBy.length === 0 ? '' : ` ${series(source.replacedBy)} replaced it.`;
			return `From ${tie}, which is not in the ${source.system} compendium.${replaced} ${keeps}`;
		}
	}
}

/** Why a field may not take this key while its list names a kind, or null. */
export function reservedKeyProblem(key: string): string | null {
	return isTieKey(key)
		? `The field "${key}" uses the key a picked record keeps its compendium entry under. Give the field another key, or clear "Pick from compendium".`
		: null;
}
