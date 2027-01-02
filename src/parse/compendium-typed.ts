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
import { CompendiumSystem, EntryPlace, parseTie, readModifiers, tieKey, typedEntryValue } from './compendium';
import { isJsonObject, JsonObject } from './compendium-edit';
import { isNumberText, sameJson, Spelling, spellingAt, spellingsIn } from './json-splice';
import { groupTargetOf, isGroupsAlone, spellTypedEffect } from './modifier-cell';

/**
 * One field's value as typed. Nothing in it is an emptied field. `items` is the
 * list a text was made of when its field changed type, where its lines alone would
 * not give that list back. `spelled` is the characters of a number that came from a
 * file by a press, and not by a key. A text or a list made of it holds them too, for
 * where its field is a number again.
 */
export type TypedValue =
	| { type: 'text' | 'prose' | 'number'; value: string; items?: readonly string[]; spelled?: string }
	| { type: 'toggle'; value: boolean | null }
	| { type: 'list'; value: readonly string[]; spelled?: string };

/** One modifier of the form. */
export interface TypedModifier {
	/** The modifier as a file has it, which is what is written while nothing is typed. */
	was?: unknown;
	/** How that file spells its numbers, for where it has to be written again. */
	spelled?: Spelling;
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
	/** How the file it was read from spells its numbers. */
	spelled?: Spelling;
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

/** When a raw modifier applies, or nothing where it does not say so. */
export function appliesIn(was: unknown): EntryModifier['applies'] | '' {
	const raw = isJsonObject(was) ? was.applies : undefined;
	return raw === 'always' || raw === 'while on' ? raw : '';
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

/** How a field's value in an entry is spelled, where that is not how it prints. */
export function fieldSpelling(spelled: Spelling | undefined, id: string): Spelling | undefined {
	return spellingAt(spellingAt(spelled, 'fields'), id);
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

/**
 * How the numbers of what `withTyped` makes are spelled: as the entry's own, but
 * for the parts that were typed, each of which brought its own or is new.
 */
export function spellingTyped(spelled: Spelling | undefined, { fields, modifiers }: TypedEntry): Spelling {
	const made = { ...spellingsIn(spelled) };
	if (fields !== undefined) {
		const typed = Object.entries(fields).filter(([, value]) => canWrite(value));
		made.fields = { ...spellingsIn(made.fields), ...Object.fromEntries(typed.map(([id, value]) => [id, 'spelled' in value ? value.spelled : undefined])) };
	}
	if (modifiers !== undefined) made.modifiers = Object.fromEntries(modifiers.map((one, at) => [at, one.spelled]));
	return made;
}

/** The value a control shows for nothing. */
export function emptyValue(type: KindField['type']): TypedValue {
	if (type === 'toggle') return { type, value: null };
	return type === 'list' ? { type, value: [] } : { type, value: '' };
}

/** A read value as if it had been typed, a number with the characters its file has for it. */
export function typedFrom(type: KindField['type'], value: EntryValue, spelled?: Spelling): TypedValue {
	if (type === 'toggle') return { type, value: value === true };
	if (type === 'list') return { type, value: typeof value === 'object' ? value : [String(value)] };
	return { type, value: String(value), ...(type === 'number' && typeof spelled === 'string' ? { spelled } : {}) };
}

/** Where an entry's values are written, as far as their spelling goes. */
export type Source = Pick<EntryPlace, 'raw' | 'spelled'>;

/** The entry a copy that has no place yet was made of, by what it replaces, or null. */
export function copiedFrom({ replaces }: JsonObject, { places }: Pick<CompendiumSystem, 'places'>): EntryPlace | null {
	const tie = typeof replaces === 'string' ? parseTie(replaces) : null;
	return tie === null ? null : (places.get(tieKey(tie)) ?? null);
}

/**
 * A value of another type than its field now has, as if it had been typed as the
 * new one, or null where that would lose anything: a number is text, a text that
 * is a number's own spelling is that number, and a text is a list of one.
 *
 * A number is the text its file has for it, since `2.50` and one of twenty digits
 * print as something else. So where `source` does not hold it any more it is not
 * converted.
 */
export function converted(entry: JsonObject, { id, type }: Pick<KindField, 'id' | 'type'>, source: Source | null): TypedValue | null {
	const raw = rawField(entry, id);
	if (raw === undefined || typedEntryValue(raw, type) !== undefined) return null;
	const only: unknown = Array.isArray(raw) && raw.length === 1 ? (raw as unknown[])[0] : undefined;
	switch (type) {
		case 'number':
			return typeof raw === 'string' && canWrite({ type, value: raw }) && String(Number(raw)) === raw.trim() ? { type, value: raw.trim() } : null;
		case 'list':
			return typeof raw === 'string' && raw.trim() !== '' ? { type, value: [raw] } : null;
		case 'toggle':
			return null;
		default:
			if (typeof raw === 'number') {
				if (source === null || rawField(source.raw, id) !== raw) return null;
				const own = fieldSpelling(source.spelled, id);
				return { type, value: typeof own === 'string' ? own : String(raw) };
			}
			return typeof only === 'string' ? { type, value: only } : null;
	}
}

/** Every value of an entry that opening it converts, by field id, but for those typed in. */
export function conversionsOf(
	{ base, typed }: EntryHeld,
	fields: readonly Pick<KindField, 'id' | 'type'>[],
	source: Source | null,
): Readonly<Record<string, TypedValue>> {
	return Object.fromEntries(
		fields.flatMap((field) => {
			const value = typed.fields?.[field.id] === undefined ? converted(base, field, source) : null;
			return value === null ? [] : [[field.id, value] as const];
		}),
	);
}

/** The characters a typed number came from its file with, while it is that number still, or those in its box. */
function numberText({ value, spelled }: { value: string; spelled?: unknown }): string {
	return isNumberText(spelled) && Number(spelled) === Number(value) ? spelled : value;
}

/**
 * What was typed in a field that has another type by now, as typed in the one it
 * has. A box holds any text, so half a number and all of a sentence go along, to be
 * corrected there, and a list is a line for each item both ways.
 *
 * Yes or no has no place for a text, so it stays as it was typed, and half a number
 * becomes text, which a file can hold. A number that came from a file is the text
 * that file has for it, as in `converted`, and is that number again if its field is
 * one again, while nobody typed in between.
 */
export function typedAs({ type }: Pick<KindField, 'type'>, typed: TypedValue): TypedValue {
	if (typed.type === type) return typed;
	const value = typed.type === 'number' ? numberText(typed) : typed.value;
	const text = value === null ? '' : typeof value === 'boolean' ? (value ? 'yes' : 'no') : typeof value === 'object' ? value.join('\n') : value;
	const items = typed.type === 'list' ? (typed.value.some((item) => breaksIn(item) > 0) ? typed.value : undefined) : typed.type === 'toggle' ? undefined : typed.items;
	// Only what a number from a file became holds these, and typing in it drops them.
	const own = 'spelled' in typed && typed.spelled === text && isNumberText(text) ? { spelled: text } : {};
	switch (type) {
		case 'toggle':
			if (text === '') return { type, value: null };
			if (text === 'yes' || text === 'no') return { type, value: text === 'yes' };
			return canWrite(typed) ? typed : { type: 'text', value: text, ...own };
		case 'list':
			return { type, value: items ?? (text === '' ? [] : text.split(/\r\n|[\r\n]/)), ...own };
		default:
			return { type, value: type === 'number' && 'spelled' in own ? String(Number(text)) : text, ...(items === undefined ? {} : { items }), ...own };
	}
}

/** A raw value as if it had been typed in a field it fits, whatever type the field has. */
function typedAny(raw: unknown): TypedValue | null {
	if (typeof raw === 'number') return { type: 'number', value: String(raw) };
	if (typeof raw === 'boolean') return { type: 'toggle', value: raw };
	if (Array.isArray(raw) && raw.every((one) => typeof one === 'string')) return { type: 'list', value: raw };
	return typeof raw === 'string' ? { type: 'text', value: raw } : null;
}

/** A field's raw value as if it had been typed, its spelling kept. Null where no control can hold it. */
function typedRaw(raw: unknown, type: KindField['type'], spelled?: Spelling): TypedValue | null {
	if (raw === undefined) return emptyValue(type);
	return typedEntryValue(raw, type) === undefined ? null : typedFrom(type, raw as EntryValue, spelled);
}

/** A part without how its numbers are spelled, which is no difference between two of them. */
function unspelled<T extends object>(part: T): T {
	const { spelled: _, ...more } = part as T & { spelled?: Spelling };
	return more as T;
}

/** Whether the same was typed in an entry, wherever each number in it came from, or in anything else held the same way. */
export function sameTyped(left: object, right: object): boolean {
	const bare = (typed: object): unknown => {
		const { fields = {}, modifiers, ...more } = typed as TypedEntry;
		return [more, Object.fromEntries(Object.entries(fields).map(([id, value]) => [id, unspelled(value)])), modifiers?.map(unspelled)];
	};
	return sameJson(bare(left), bare(right));
}

/** What is typed in a field, or null where nothing is. */
function typedIn({ typed }: EntryHeld, id: string): TypedValue | null {
	const value = typed.fields?.[id];
	return value === undefined ? null : unspelled(value);
}

/** What one part shows, typed or not. */
function shownIn(held: EntryHeld, part: EntryPart): unknown {
	const { base, typed } = held;
	if (part === 'replaces') return typed.stopReplacing === true ? undefined : base.replaces;
	if (part === 'modifiers') return typed.modifiers?.map(modifierJson) ?? modifiersIn(base);
	return typedIn(held, part.id) ?? typedRaw(rawField(base, part.id), part.type);
}

/**
 * Whether a part still shows what it did: nobody typed in it since. A field that
 * changed type meanwhile shows the same in another box, which nobody typed.
 */
export function showsStill(part: EntryPart, then: EntryHeld, now: EntryHeld): boolean {
	const same = sameJson(shownIn(then, part) ?? null, shownIn(now, part) ?? null);
	if (same || typeof part === 'string') return same;
	// A number with its characters, which are what it became as a text.
	const valueIn = (held: EntryHeld): TypedValue | null => held.typed.fields?.[part.id] ?? typedAny(rawField(held.base, part.id));
	const [was, is] = [valueIn(then), valueIn(now)];
	return was !== null && is !== null && was.type !== is.type && sameJson(unspelled(typedAs(is, was)), unspelled(is));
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
		return left({ ...typed, modifiers: held ?? untouchedModifiers(before.base, before.spelled) });
	}
	const { [part.id]: _, ...fields } = now.typed.fields ?? {};
	const raw = rawField(before.base, part.id);
	const held = before.typed.fields?.[part.id];
	const untouched = held === undefined && sameJson(raw ?? null, rawField(now.base, part.id) ?? null);
	const value = held ?? typedRaw(raw, part.type, fieldSpelling(before.spelled, part.id));
	// One that no field can type out stays untouched, whatever the file says.
	if (untouched && (!moved || value === null)) return left({ ...now.typed, fields });
	return value === null ? null : left({ ...now.typed, fields: { ...fields, [part.id]: value } });
}

/** What was typed, with no `fields` where none was, which would read as something typed. */
export function withoutNone({ fields, ...typed }: TypedEntry): TypedEntry {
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

/** Whether nothing was typed, in an entry or in anything else held the same way. */
export function isUntouched(typed: object): boolean {
	return Object.keys(typed).length === 0;
}

/** The form's modifiers as they start: each one of the entry's, untouched. */
export function untouchedModifiers(entry: JsonObject, spelled?: Spelling): readonly TypedModifier[] {
	const all = spellingAt(spelled, 'modifiers');
	return modifiersIn(entry).map((was, at) => {
		const own = spellingAt(all, at);
		return { was, ...(own === undefined ? {} : { spelled: own }) };
	});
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
	const grouped = groupTargetOf(target);
	// `@` alone names nothing yet, and a name among groups changes nothing.
	if (Object.keys(more).length > 0 || (grouped !== null && !isGroupsAlone(grouped))) return null;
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
