/*
 * What a user typed into a kind's form, and the kind it makes
 * (`docs/features/compendium-entry-editor.md`, **Q2**, **Q8**).
 *
 * The same idea as an entry's (`compendium-typed.ts`): only what was typed is
 * held, so a save writes only that, and what the form shows no box for is never
 * touched. **What is held is of one file's part of the kind**, since one save
 * writes one file and several may declare parts of the same kind.
 *
 * A field being added has no id until it is saved, so it goes by a tag. Once the
 * file has a field that says the same and was not there when typing began, it is
 * that field, whoever wrote it.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { KindField, KindFieldType } from '../types';
import { CompendiumSystem, isCompendiumId, KIND_FIELD_TYPES, kindIn, placesOf, tieKey, typedEntryValue } from './compendium';
import { isJsonObject, JsonObject } from './compendium-edit';
import { freeId, idFromName } from './compendium-id';
import { rawField } from './compendium-typed';
import { sameJson, Spelling, spellingAt, spellingsIn } from './json-splice';

/** What a field's boxes hold. */
export interface FieldParts {
	name: string;
	type: KindFieldType;
	filter: boolean;
}

/** What was typed in a field the file has, by part. An absent part was not touched. */
export interface TypedField extends Partial<FieldParts> {
	removed?: boolean;
}

/** A field being added. */
export interface AddedField extends FieldParts {
	/** What finds it until it has an id. Never written to a file. */
	tag: string;
	/** The id it is to have, where entries hold one already. Otherwise it comes from the name. */
	id?: string;
}

/** What was typed in a kind, by part. */
export interface TypedKind {
	name?: string;
	/** By field id. */
	fields?: Readonly<Record<string, TypedField>>;
	/** In the order they were added. */
	added?: readonly AddedField[];
}

/** A field as a file has it. */
export interface HeldField extends FieldParts {
	id: string;
	raw: JsonObject;
}

function rawFields(kind: JsonObject): readonly unknown[] {
	return Array.isArray(kind.fields) ? (kind.fields as unknown[]) : [];
}

const textOf = (raw: JsonObject, key: string): string => {
	const value = raw[key];
	return typeof value === 'string' ? value.trim() : '';
};

/** The fields of one file's part of a kind that can be read, the first of any two with one id. */
export function heldFields(kind: JsonObject): readonly HeldField[] {
	const fields = new Map<string, HeldField>();
	for (const raw of rawFields(kind)) {
		if (!isJsonObject(raw)) continue;
		const id = textOf(raw, 'id');
		const type = KIND_FIELD_TYPES.find((one) => one === raw.type);
		if (id === '' || type === undefined || fields.has(id)) continue;
		fields.set(id, { id, name: textOf(raw, 'name') || id, type, filter: raw.filter === true, raw });
	}
	return [...fields.values()];
}

/** A field with what was typed in it. What no box shows is kept. */
function withTypedField(raw: JsonObject, { name, type, filter }: TypedField): JsonObject {
	const made: Record<string, unknown> = { ...raw };
	if (name !== undefined && name.trim() !== textOf(raw, 'name') && name.trim() !== '') made.name = name.trim();
	if (type !== undefined) made.type = type;
	if (filter === true) made.filter = true;
	else if (filter === false && raw.filter === true) delete made.filter;
	return made;
}

/** What was typed in the field a raw one is. */
function changeTo(raw: unknown, { fields = {} }: TypedKind): TypedField | undefined {
	const id = isJsonObject(raw) ? textOf(raw, 'id') : '';
	return Object.hasOwn(fields, id) ? fields[id] : undefined;
}

/**
 * The kind with what was typed in it. `ids` has an id for each field being added,
 * by its tag, and one with none is left out.
 */
export function withTypedKind(kind: JsonObject, typed: TypedKind, ids: ReadonlyMap<string, string> = new Map()): JsonObject {
	const made: Record<string, unknown> = { ...kind };
	if (typed.name !== undefined && typed.name.trim() !== '' && typed.name.trim() !== textOf(kind, 'name')) made.name = typed.name.trim();
	const added = (typed.added ?? []).flatMap(({ tag, id: wanted, name, type, filter }) => {
		const id = ids.get(tag) ?? wanted;
		return id === undefined ? [] : [{ id, name: name.trim(), type, ...(filter ? { filter } : {}) }];
	});
	if (added.length === 0 && Object.keys(typed.fields ?? {}).length === 0) return made;
	const held = new Set(heldFields(kind).map(({ raw }) => raw));
	const fields = rawFields(kind).flatMap((raw) => {
		const change = changeTo(raw, typed);
		// Every one with that id, or the second of two would come back.
		if (change?.removed === true) return [];
		return change !== undefined && isJsonObject(raw) && held.has(raw) ? [withTypedField(raw, change)] : [raw];
	});
	if (kind.fields !== undefined || added.length > 0) made.fields = [...fields, ...added];
	return made;
}

/** How the numbers of what `withTypedKind` makes are spelled: each field that stays as its own, and `fields` that are no list as they are. */
export function spellingTypedKind(kind: JsonObject, typed: TypedKind, spelled: Spelling | undefined): Spelling | undefined {
	if (!Array.isArray(kind.fields)) return spelled;
	const own = spellingAt(spelled, 'fields');
	const kept = rawFields(kind).flatMap((raw, at) => (changeTo(raw, typed)?.removed === true ? [] : [spellingAt(own, at)]));
	return { ...spellingsIn(spelled), fields: Object.fromEntries(kept.entries()) };
}

const sameParts = (left: FieldParts, right: FieldParts): boolean =>
	left.name.trim() === right.name.trim() && left.type === right.type && left.filter === right.filter;

/**
 * What was typed, without what `kind` already says. `base` is what the kind said
 * when typing began: a field `kind` has over that, saying what one being added
 * does, is that one.
 */
export function settledKind(typed: TypedKind, kind: JsonObject, base: JsonObject = kind): TypedKind {
	const now = heldFields(kind);
	const before = new Set(heldFields(base).map(({ id }) => id));
	const come = now.filter(({ id }) => !before.has(id));
	const added = (typed.added ?? []).filter((one) => {
		const at = come.findIndex((field) => (one.id === undefined || one.id === field.id) && sameParts(one, field));
		if (at === -1) return true;
		come.splice(at, 1);
		return false;
	});
	const fields: Record<string, TypedField> = {};
	for (const [id, change] of Object.entries(typed.fields ?? {})) {
		const held = now.find((one) => one.id === id);
		if (held === undefined) {
			// Gone, as was asked. A change to one that is gone is still a change.
			if (change.removed !== true) fields[id] = change;
			continue;
		}
		const left: TypedField = {
			...(change.name !== undefined && change.name.trim() !== held.name ? { name: change.name } : {}),
			...(change.type !== undefined && change.type !== held.type ? { type: change.type } : {}),
			...(change.filter !== undefined && change.filter !== held.filter ? { filter: change.filter } : {}),
			...(change.removed === true ? { removed: true } : {}),
		};
		if (Object.keys(left).length > 0) fields[id] = left;
	}
	return {
		...(typed.name !== undefined && typed.name.trim() !== textOf(kind, 'name') ? { name: typed.name } : {}),
		...(Object.keys(fields).length > 0 ? { fields } : {}),
		...(added.length > 0 ? { added } : {}),
	};
}

/**
 * What was typed, to be held over the kind as its file has it now, which may say
 * something else than `base`. A field that was changed here and is gone there is
 * added again as it would have been, under its own id, and one being added under
 * an id the file has now is a change to that one.
 */
export function typedOnto(typed: TypedKind, base: JsonObject, now: JsonObject): TypedKind {
	const [was, is] = [heldFields(base), heldFields(now)];
	const fields: Record<string, TypedField> = {};
	const added: AddedField[] = [];
	for (const [id, change] of Object.entries(typed.fields ?? {})) {
		const before = was.find((one) => one.id === id);
		if (is.some((one) => one.id === id) || before === undefined) {
			fields[id] = change;
			continue;
		}
		if (change.removed === true) continue;
		const { name, type, filter } = { ...before, ...change };
		added.push({ tag: `back:${id}`, id, name, type, filter });
	}
	for (const one of typed.added ?? []) {
		const { id } = one;
		if (id === undefined || !is.some((held) => held.id === id)) added.push(one);
		else fields[id] = { name: one.name, type: one.type, filter: one.filter, ...fields[id] };
	}
	return settledKind({ ...typed, fields, added }, now, base);
}

/**
 * What is still typed once `asked` was written, with an id for each field it
 * added. What was typed in one of those meanwhile is a change to it now, and one
 * taken off the form while it was written is to be removed.
 */
export function typedAfterSave(asked: TypedKind, typed: TypedKind, ids: ReadonlyMap<string, string>, saved: JsonObject): TypedKind {
	const fields: Record<string, TypedField> = { ...typed.fields };
	const added = (typed.added ?? []).filter((one) => {
		const id = ids.get(one.tag);
		if (id === undefined) return true;
		fields[id] = { name: one.name, type: one.type, filter: one.filter };
		return false;
	});
	for (const { tag } of asked.added ?? []) {
		const id = ids.get(tag);
		if (id !== undefined && !(typed.added ?? []).some((one) => one.tag === tag)) fields[id] = { removed: true };
	}
	return settledKind({ ...typed, fields, added }, saved);
}

/** An id for each field being added, by its tag: out of its name, and one that no file has given a field of this kind. */
export function idsForAdded(typed: TypedKind, taken: Iterable<string>): ReadonlyMap<string, string> {
	const held = [...taken];
	const ids = new Map<string, string>();
	for (const { tag, id: wanted, name } of typed.added ?? []) {
		const id = wanted ?? freeId(idFromName(name, 'field'), [...held, ...(typed.added ?? []).flatMap((one) => one.id ?? [])]);
		held.push(id);
		ids.set(tag, id);
	}
	return ids;
}

/** Every id a file gives a field of this kind, those of fields the reader leaves out included. */
export function declaredFieldIds(system: Pick<CompendiumSystem, 'declared'>, kind: string): readonly string[] {
	return placesOf(system, kind)
		.flatMap(({ raw }) => rawFields(raw))
		.flatMap((raw) => (isJsonObject(raw) ? textOf(raw, 'id') || [] : []));
}

/** Whether what was typed changes anything the file already holds: its name, or a field of it. */
export function changesHeld(typed: TypedKind, base: JsonObject): boolean {
	return Object.keys(typed.fields ?? {}).length > 0 || (typed.name !== undefined && textOf(base, 'name') !== '');
}

/** Why a file's part of a kind cannot take what was typed, or null. */
export function unfitForKind(kind: JsonObject, typed: TypedKind): string | null {
	if ((typed.fields === undefined && typed.added === undefined) || kind.fields === undefined || Array.isArray(kind.fields)) return null;
	return 'Its "fields" is not a list, and saving would erase it. Make it a list in a text editor, then try again.';
}

/** What a form shows of a kind that two versions of a file's part of it say differently. */
export interface KindDifference {
	name: boolean;
	/** The ids of fields that changed, came or went. */
	fields: readonly string[];
}

export function kindDifference(was: JsonObject, now: JsonObject): KindDifference | null {
	const [before, after] = [heldFields(was), heldFields(now)];
	const ids = [...new Set([...before, ...after].map(({ id }) => id))];
	const parts = (held: readonly HeldField[], id: string): unknown => {
		const field = held.find((one) => one.id === id);
		return field === undefined ? null : [field.name, field.type, field.filter];
	};
	const found: KindDifference = {
		name: textOf(was, 'name') !== textOf(now, 'name'),
		fields: ids.filter((id) => !sameJson(parts(before, id), parts(after, id))),
	};
	return found.name || found.fields.length > 0 ? found : null;
}

/** Whether a file said anything of the kind when typing began. */
export function declares(base: JsonObject): boolean {
	return Object.keys(base).length > 0;
}

/**
 * What a file's part of a kind says differently from what typing began on, or
 * null where that is nothing to ask about. A part that came to be there meanwhile
 * says nothing against what is added, unless it brought a name and another was typed.
 */
export function partChanged({ base, typed }: { base: JsonObject; typed: TypedKind }, now: JsonObject): KindDifference | null {
	if (declares(base)) return kindDifference(base, now);
	const name = textOf(now, 'name');
	return typed.name !== undefined && name !== '' && typed.name.trim() !== name ? kindDifference({}, now) : null;
}

/* --- What a change costs ------------------------------------------------------ */

/** The raw entries of a kind, those that are replaced included. */
function entriesOf({ places }: Pick<CompendiumSystem, 'places'>, kind: string): readonly JsonObject[] {
	return [...places.values()].map(({ raw }) => raw).filter((raw) => typeof raw.kind === 'string' && tieKey(raw.kind.trim()) === tieKey(kind));
}

/** How many entries are of a kind. */
export function entriesOfKind(system: Pick<CompendiumSystem, 'places'>, kind: string): number {
	return entriesOf(system, kind).length;
}

/** How many entries hold anything in a field, a value that does not fit it included. */
export function entriesHolding(system: Pick<CompendiumSystem, 'places'>, kind: string, { id, type }: Pick<KindField, 'id' | 'type'>): number {
	return entriesOf(system, kind).filter((raw) => {
		const value = rawField(raw, id);
		return value !== undefined && typedEntryValue(value, type) !== null;
	}).length;
}

/** How many entries hold a value in a field that would not fit it as `type`. */
export function entriesUnfit(system: Pick<CompendiumSystem, 'places'>, kind: string, id: string, type: KindFieldType): number {
	return entriesOf(system, kind).filter((raw) => {
		const value = rawField(raw, id);
		return value !== undefined && typedEntryValue(value, type) === undefined;
	}).length;
}

/** A field that entries of a kind hold and no file declares. */
export interface UndeclaredField {
	id: string;
	/** How many entries hold it. */
	count: number;
	/** The type most of their values are of. */
	type: KindFieldType;
}

/** Every such field, the one most entries hold first. */
export function undeclaredFields(system: CompendiumSystem, kind: string): readonly UndeclaredField[] {
	const known = new Set(kindIn(system, kind)?.fields.map(({ id }) => id));
	const found = new Map<string, KindFieldType[]>();
	for (const { fields } of entriesOf(system, kind)) {
		if (!isJsonObject(fields)) continue;
		for (const [id, value] of Object.entries(fields)) {
			if (known.has(id) || !isCompendiumId(id)) continue;
			found.set(id, [...(found.get(id) ?? []), typeOfValue(value)]);
		}
	}
	return [...found]
		.map(([id, types]) => ({ id, count: types.length, type: mostOf(types) }))
		.sort((left, right) => right.count - left.count || (left.id < right.id ? -1 : 1));
}

/** The type a raw value is of, long text only where it could be no other. */
export function typeOfValue(value: unknown): KindFieldType {
	if (typeof value === 'number') return 'number';
	if (typeof value === 'boolean') return 'toggle';
	if (Array.isArray(value)) return 'list';
	return typeof value === 'string' && (value.length > 80 || /[\r\n]/.test(value)) ? 'prose' : 'text';
}

function mostOf(types: readonly KindFieldType[]): KindFieldType {
	const count = (type: KindFieldType): number => types.filter((one) => one === type).length;
	// Long text holds any text, so one long value decides between the two.
	const [first] = [...KIND_FIELD_TYPES].sort((left, right) => count(right) - count(left));
	return first === 'text' && types.includes('prose') ? 'prose' : (first ?? 'text');
}
