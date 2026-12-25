/*
 * What a user typed into an entry's form, and the entry it makes
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q8**).
 *
 * **Only what was typed is held**, so a save writes only that: a field changed
 * elsewhere meanwhile keeps its new value, and one nobody touched is never
 * written, however its control shows it.
 *
 * It holds values and not a control's text, so what is kept on the device can be
 * drawn again by any control. A number is the exception: as typed, since half a
 * number is still the user's.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { expressionProblem, parseExpression } from '../formula/expression';
import { CompendiumKind, EntryModifier, EntryValue, KindField, TypedEffect } from '../types';
import { readModifiers, typedEntryValue } from './compendium';
import { isJsonObject, JsonObject } from './compendium-edit';
import { sameJson } from './json-splice';
import { spellTypedEffect } from './modifier-cell';

/** One field's value as typed. Nothing in it is an emptied field. */
export type TypedValue =
	| { type: 'text' | 'prose'; value: string }
	| { type: 'number'; value: string }
	| { type: 'toggle'; value: boolean | null }
	| { type: 'list'; value: readonly string[] };

/** One modifier of the form. */
export interface TypedModifier {
	/** The modifier as a file has it, which is what is written while nothing is typed. */
	was?: unknown;
	typed?: {
		/** The change by its parts, or as one line where the form has no field for all of it. */
		change: TypedEffect | string;
		/** Nothing where the file says no time it can be read as, until one is chosen. */
		applies: EntryModifier['applies'] | '';
	};
}

/** What was typed, by part. An absent part was not touched. */
export interface TypedEntry {
	name?: string;
	/** The entry is to stop replacing the one it names. */
	stopReplacing?: true;
	fields?: Readonly<Record<string, TypedValue>>;
	/** Every modifier, in order, once any one of them changed. */
	modifiers?: readonly TypedModifier[];
}

/** An entry as a form holds it: what it said, and what was typed over that. */
export interface EntryHeld {
	base: JsonObject;
	typed: TypedEntry;
}

/** One part of an entry that a press can replace, and so can bring back. */
export type EntryPart = 'modifiers' | 'replaces' | Pick<KindField, 'id' | 'type'>;

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/** What a value is in a file: undefined where it is empty, null where it cannot be written. */
function jsonOf(typed: TypedValue): EntryValue | undefined | null {
	switch (typed.type) {
		case 'number': {
			const text = typed.value.trim();
			if (text === '') return undefined;
			return NUMBER.test(text) ? Number(text) : null;
		}
		case 'toggle':
			return typed.value ?? undefined;
		case 'list': {
			const items = typed.value.filter((item) => item.trim() !== '');
			return items.length === 0 ? undefined : items;
		}
		default:
			return typed.value.trim() === '' ? undefined : typed.value;
	}
}

/** Whether a typed value can be written, an empty one included. */
export function canWrite(typed: TypedValue): boolean {
	return jsonOf(typed) !== null;
}

/** A modifier's change as its file would hold it. */
export function changeText({ was, typed }: TypedModifier): string {
	if (typed === undefined) return isJsonObject(was) && typeof was.change === 'string' ? was.change : '';
	return typeof typed.change === 'string' ? typed.change.trim() : spellTypedEffect(typed.change);
}

/** The modifier as a file would hold it, with what no field shows kept. */
export function modifierJson(modifier: TypedModifier): unknown {
	const { was, typed } = modifier;
	if (typed === undefined) return was;
	const now = { ...(isJsonObject(was) ? was : {}), change: changeText(modifier), applies: typed.applies };
	return was !== undefined && modifierSays(was) === modifierSays(now) ? was : now;
}

/** One raw modifier as it is read, or null where the picker leaves it out. */
export function readModifier(raw: unknown): EntryModifier | null {
	return readModifiers([raw], () => undefined)[0] ?? null;
}

const breaksIn = (text: string): number => text.split(/\r\n|[\r\n]/).length - 1;

/**
 * What a raw modifier says, as a line: its change and when it applies. As written
 * where it cannot be read, or where a line break sits between two of its parts,
 * which spelling it again would lose unseen.
 */
export function modifierSays(raw: unknown): string {
	const read = readModifier(raw);
	if (read === null) return JSON.stringify(raw);
	const spelled = spellTypedEffect(read.effect);
	const written = changeText({ was: raw }).trim();
	return `${breaksIn(written) === breaksIn(spelled) ? spelled : written}, ${read.applies}`;
}

/** What tells one modifier from another: what it does, however its formulas are spaced. */
function modifierKey(raw: unknown): string {
	const read = readModifier(raw);
	if (read === null) return modifierSays(raw);
	const { effect, applies } = read;
	const formula = (text: string): unknown => (expressionProblem(text) === null ? parseExpression(text) : text);
	const { when } = effect;
	return JSON.stringify([
		spellTypedEffect({ ...effect, amount: '', when: '' }),
		formula(effect.amount),
		when === undefined ? null : formula(when),
		applies,
	]);
}

/** An entry's modifiers as its file has them. */
export function modifiersIn(entry: JsonObject): readonly unknown[] {
	return Array.isArray(entry.modifiers) ? (entry.modifiers as unknown[]) : [];
}

/** Whether two lists make the same changes, whatever their order, spacing or unknown keys. */
export function sameModifiers(left: readonly unknown[], right: readonly unknown[]): boolean {
	return sameJson(left.map(modifierKey).sort(), right.map(modifierKey).sort());
}

/** A field's raw value in an entry, or undefined where it says nothing. */
export function rawField(entry: JsonObject, id: string): unknown {
	const { fields } = entry;
	return isJsonObject(fields) && Object.hasOwn(fields, id) ? fields[id] : undefined;
}

/** A field's value as it is read: absent where it is empty, and `wrong` where it is not of its type. */
export function valueOf(entry: JsonObject, field: KindField): { value?: EntryValue; wrong?: true } {
	const raw = rawField(entry, field.id);
	if (raw === undefined) return {};
	const value = typedEntryValue(raw, field.type);
	return value === undefined ? { wrong: true } : value === null ? {} : { value };
}

/**
 * What stops an entry taking what was typed, or null: a part of it that is not
 * what the format says, and which writing in would throw away.
 */
export function unfitFor(entry: JsonObject, typed: TypedEntry): string | null {
	if (typed.fields !== undefined && entry.fields !== undefined && !isJsonObject(entry.fields)) {
		return 'Its "fields" is not a set of named values, and saving would erase it. Put them inside { and } in a text editor, then try again.';
	}
	if (typed.modifiers !== undefined && entry.modifiers !== undefined && !Array.isArray(entry.modifiers)) {
		return 'Its "modifiers" is not a list, and saving would erase it. Make it a list in a text editor, then try again.';
	}
	return null;
}

/** The entry with what was typed in it. What cannot be written yet is left as it was. */
export function withTyped(entry: JsonObject, typed: TypedEntry): JsonObject {
	const made: Record<string, unknown> = { ...entry };
	// A name emptied before there was one is still no name.
	if (typed.name !== undefined && (entry.name !== undefined || typed.name.trim() !== '')) made.name = typed.name.trim();
	if (typed.stopReplacing === true) delete made.replaces;
	const typedFields = Object.entries(typed.fields ?? {});
	if (typedFields.length > 0) {
		const fields: Record<string, unknown> = isJsonObject(entry.fields) ? { ...entry.fields } : {};
		for (const [id, value] of typedFields) {
			const json = jsonOf(value);
			if (json === undefined) delete fields[id];
			else if (json !== null) fields[id] = json;
		}
		if (entry.fields !== undefined || Object.keys(fields).length > 0) made.fields = fields;
	}
	if (typed.modifiers !== undefined) {
		if (typed.modifiers.length === 0) delete made.modifiers;
		else made.modifiers = typed.modifiers.map(modifierJson);
	}
	return made;
}

/** The value a control shows for nothing. */
export function emptyValue(type: KindField['type']): TypedValue {
	if (type === 'toggle') return { type, value: null };
	return type === 'list' ? { type, value: [] } : { type, value: '' };
}

/** A read value as if it had been typed. */
export function typedFrom(type: KindField['type'], value: EntryValue): TypedValue {
	if (type === 'toggle') return { type, value: value === true };
	if (type === 'list') return { type, value: typeof value === 'object' ? value : [String(value)] };
	return { type, value: String(value) };
}

/** A field's raw value as if it had been typed, its spelling kept. Null where no control can hold it. */
function typedRaw(raw: unknown, type: KindField['type']): TypedValue | null {
	if (raw === undefined) return emptyValue(type);
	return typedEntryValue(raw, type) === undefined ? null : typedFrom(type, raw as EntryValue);
}

/** What one part shows, typed or not. */
function shownIn({ base, typed }: EntryHeld, part: EntryPart): unknown {
	if (part === 'replaces') return typed.stopReplacing === true ? undefined : base.replaces;
	if (part === 'modifiers') return typed.modifiers?.map(modifierJson) ?? modifiersIn(base);
	return typed.fields?.[part.id] ?? typedRaw(rawField(base, part.id), part.type);
}

/** Whether a part still shows what it did: nobody typed in it since. */
export function showsStill(part: EntryPart, then: EntryHeld, now: EntryHeld): boolean {
	return sameJson(shownIn(then, part) ?? null, shownIn(now, part) ?? null);
}

/**
 * What is typed in `now` with one part as it was `before`, or null where that
 * cannot be typed. A part nobody had typed in goes back to untouched while the
 * file still says it, and is typed out where a save has replaced it since.
 *
 * `moved` is that the file says something else than `now` began from. What `now`
 * began from is a change then too, so it is typed out and nothing is taken as said.
 */
export function withPartBack(part: EntryPart, before: EntryHeld, now: EntryHeld, moved = false): TypedEntry | null {
	const left = (typed: TypedEntry): TypedEntry => (moved ? withoutNone(typed) : settled(typed, now.base));
	if (part === 'replaces') {
		if (!sameJson(before.base.replaces ?? null, now.base.replaces ?? null)) return null;
		const { stopReplacing: _, ...typed } = now.typed;
		return typed;
	}
	if (part === 'modifiers') {
		const { modifiers: _, ...typed } = now.typed;
		const held = before.typed.modifiers;
		if (held === undefined && !moved && sameJson(before.base.modifiers ?? null, now.base.modifiers ?? null)) return typed;
		return left({ ...typed, modifiers: held ?? untouchedModifiers(before.base) });
	}
	const { [part.id]: _, ...fields } = now.typed.fields ?? {};
	const raw = rawField(before.base, part.id);
	const held = before.typed.fields?.[part.id];
	const untouched = held === undefined && sameJson(raw ?? null, rawField(now.base, part.id) ?? null);
	const value = held ?? typedRaw(raw, part.type);
	// One that no field can type out stays untouched, whatever the file says.
	if (untouched && (!moved || value === null)) return left({ ...now.typed, fields });
	return value === null ? null : left({ ...now.typed, fields: { ...fields, [part.id]: value } });
}

/** What was typed, with no `fields` where none was, which would read as something typed. */
function withoutNone({ fields, ...typed }: TypedEntry): TypedEntry {
	return fields === undefined || Object.keys(fields).length === 0 ? typed : { ...typed, fields };
}

/** What was typed, without the parts `entry` already says. */
export function settled(typed: TypedEntry, entry: JsonObject): TypedEntry {
	const adds = (part: TypedEntry): boolean => !sameJson(withTyped(entry, part), entry);
	const fields = Object.entries(typed.fields ?? {}).filter(
		([id, value]) => !canWrite(value) || adds({ fields: { [id]: value } }),
	);
	return {
		...(typed.name !== undefined && adds({ name: typed.name }) ? { name: typed.name } : {}),
		...(typed.stopReplacing === true && adds({ stopReplacing: true }) ? { stopReplacing: true } : {}),
		...(fields.length > 0 ? { fields: Object.fromEntries(fields) } : {}),
		...(typed.modifiers !== undefined && adds({ modifiers: typed.modifiers }) ? { modifiers: typed.modifiers } : {}),
	};
}

export function isUntouched(typed: TypedEntry): boolean {
	return Object.keys(typed).length === 0;
}

/** The form's modifiers as they start: each one of the entry's, untouched. */
export function untouchedModifiers(entry: JsonObject): readonly TypedModifier[] {
	return modifiersIn(entry).map((was) => ({ was }));
}

/**
 * A change as the form's fields, or null where they would not show all of it: a
 * part no field is for, or a line break between two parts, which no field would
 * hold and writing it again would lose unseen.
 */
export function fitsFields(change: string): TypedEffect | null {
	const read = readModifier({ change, applies: 'always' });
	if (read === null) return null;
	const { target, operator, amount, bonusType, when, ...more } = read.effect;
	if (Object.keys(more).length > 0 || target.includes('@')) return null;
	const seen = [target, amount, bonusType ?? '', when ?? ''].reduce((count, part) => count + breaksIn(part), 0);
	if (seen !== breaksIn(change)) return null;
	return { target, operator, amount, ...(bonusType === undefined ? {} : { bonusType }), ...(when === undefined ? {} : { when }) };
}

/** The parts of an entry the form shows that two versions of it say differently. */
export interface EntryDifference {
	name: boolean;
	kind: boolean;
	replaces: boolean;
	/** By field id. */
	fields: readonly string[];
	modifiers: boolean;
}

/**
 * The fields two versions of an entry are compared over: its kind's, and each one
 * typed in that the kind no longer has, since a save writes that one too.
 */
export function comparedFields(kind: Pick<CompendiumKind, 'fields'> | null, typed: TypedEntry): readonly string[] {
	return [...new Set([...(kind?.fields ?? []).map(({ id }) => id), ...Object.keys(typed.fields ?? {})])];
}

/** What differs between two versions of an entry, over `fields`, or null where nothing the form shows does. */
export function differenceOf(
	was: JsonObject,
	now: JsonObject,
	fields: readonly string[],
): EntryDifference | null {
	const differs = (key: string): boolean => !sameJson(was[key], now[key]);
	const found: EntryDifference = {
		name: differs('name'),
		kind: differs('kind'),
		replaces: differs('replaces'),
		fields: fields.filter((id) => !sameJson(rawField(was, id), rawField(now, id))),
		modifiers: differs('modifiers'),
	};
	const { name, kind, replaces, modifiers } = found;
	return name || kind || replaces || modifiers || found.fields.length > 0 ? found : null;
}
