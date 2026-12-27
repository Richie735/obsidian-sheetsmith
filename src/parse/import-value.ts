/*
 * One value of a file somebody else made, and what it becomes in a compendium
 * entry (`docs/features/compendium-import.md`, **Q2. How nested values are offered**).
 *
 * A **place** is where a value sits in a record, a list of steps, since a key may
 * hold a dot or a slash. Every key is read by own property: the file's author
 * chose it, and `constructor` finds nothing inherited.
 *
 * Every reading has two ways to come out empty-handed that are not the same. An
 * empty value says nothing, and is no loss. One that does not fit its field, or
 * is nested past `DEEPEST`, is a loss, which whoever shows it counts.
 *
 * A number keeps the characters its file has, as a number and as text
 * (`Spelling`).
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { EntryValue, KindFieldType } from '../types';
import { isJsonObject, JsonObject } from './compendium-edit';
import { isNumberText, Spelling, spellingAt } from './json-splice';

/** The keys that lead from a record to one of its values. */
export type Steps = readonly string[];

/** A value, and how its file spells the numbers in it. */
export interface SourceValue {
	value: unknown;
	spelled: Spelling | undefined;
}

/** What a value comes to in a field: what is written, nothing, or no fit. */
export type FieldReading = { state: 'value'; value: EntryValue; spelled?: Spelling } | { state: 'empty' } | { state: 'unfit' };

/** The keys a record's own name is looked for under, in any capitals. */
export const NAME_KEYS: readonly string[] = ['name', 'title', 'label'];

/** The keys that mean an entry's text to whoever wrote the file, so a list under one is its paragraphs. */
export const PROSE_KEYS: readonly string[] = ['text', 'desc', 'description'];

/** The keys its text is. */
export const TEXT_KEYS: readonly string[] = [...PROSE_KEYS, 'entries'];

/** How deep a value is read. One nested further does not fit. */
const DEEPEST = 8;

class TooDeep extends Error {}

/** The same place written once, to hold it in a set or a map. */
export function placeKey(place: Steps): string {
	return JSON.stringify(place);
}

/**
 * The key each record is wrapped by, or null: **the one its name is inside**. So it
 * follows from where the name is, and nothing else says what is a wrapper.
 */
export function wrapperOf(name: Steps | null): string | null {
	return name?.length === 2 ? (name[0] ?? null) : null;
}

/** A place as a reader finds it: without the wrapper every record has. */
export function withoutWrapper(place: Steps, name: Steps | null): Steps {
	const wrapper = wrapperOf(name);
	return wrapper !== null && place[0] === wrapper && place.length > 1 ? place.slice(1) : place;
}

/** Every key these hold, in the order it is first met. */
export function keysIn(values: readonly SourceValue[]): readonly string[] {
	const keys = new Set<string>();
	for (const { value } of values) if (isJsonObject(value)) for (const key of Object.keys(value)) keys.add(key);
	return [...keys];
}

/** The value at a place of a record. */
export function valueAt(record: SourceValue, place: Steps): SourceValue {
	let { value, spelled } = record;
	for (const step of place) {
		if (!isJsonObject(value) || !Object.hasOwn(value, step)) return { value: undefined, spelled: undefined };
		value = value[step];
		spelled = spellingAt(spelled, step);
	}
	return { value, spelled };
}

/** The key of an object that is `name`, as it is written there: exactly, or else in other capitals. */
export function keyLike(value: JsonObject, name: string): string | undefined {
	return Object.hasOwn(value, name) ? name : Object.keys(value).find((key) => key.toLowerCase() === name);
}

/** Whether a value is a text that says something. */
export function isSaid(value: unknown): value is string {
	return typeof value === 'string' && value.trim() !== '';
}

/** Whether a value says nothing: no value, no letters, or only such things. One nested past reading may say something. */
export function isEmptyValue(value: unknown, depth = 0): boolean {
	if (value === null || value === undefined) return true;
	if (typeof value === 'string') return value.trim() === '';
	if (typeof value !== 'object' || depth > DEEPEST) return false;
	return Object.values(value).every((one) => isEmptyValue(one, depth + 1));
}

/** The key an object's own name is under, or its text. */
function saidUnder(value: JsonObject, names: readonly string[], holds: (value: unknown) => boolean): string | undefined {
	return names.map((name) => keyLike(value, name)).find((key) => key !== undefined && holds(value[key]));
}

export const nameKeyOf = (value: JsonObject): string | undefined => saidUnder(value, NAME_KEYS, isSaid);
export const textKeyOf = (value: JsonObject): string | undefined => saidUnder(value, TEXT_KEYS, (one) => !isEmptyValue(one));

/** A key as words: `casting_time` and `castingTime` are both "casting time". */
export function wordsOf(key: string): string {
	const words = key
		.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
		.replace(/[_\-\s]+/g, ' ')
		.trim()
		.toLowerCase();
	return words === '' ? key : words;
}

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A number as its file writes it. */
function numberText(value: number, spelled: Spelling | undefined): string {
	return isNumberText(spelled) && Number(spelled) === value ? spelled : String(value);
}

/** What a list holds that says something, each with its own spelling. */
function itemsOf({ value, spelled }: SourceValue): SourceValue[] {
	return (value as readonly unknown[]).flatMap((one, at) =>
		isEmptyValue(one) ? [] : [{ value: one, spelled: spellingAt(spelled, at) }],
	);
}

const isPlain = (value: unknown): boolean => isJsonObject(value) && nameKeyOf(value) === undefined;

/** A value as a short one, on one line. */
function shortText(source: SourceValue, depth = 0): string {
	if (depth > DEEPEST) throw new TooDeep();
	const { value, spelled } = source;
	if (typeof value === 'boolean') return value ? 'yes' : 'no';
	if (typeof value === 'number') return numberText(value, spelled);
	if (typeof value === 'string') return value.trim().replace(/\s*[\r\n]+\s*/g, ' ');
	if (Array.isArray(value)) {
		const items = itemsOf(source);
		return items.map((one) => shortText(one, depth + 1)).join(items.some((one) => isPlain(one.value)) ? '; ' : ', ');
	}
	if (!isJsonObject(value)) return '';
	const name = nameKeyOf(value);
	if (name !== undefined) return shortText({ value: value[name], spelled: undefined }, depth + 1);
	return Object.keys(value)
		.filter((key) => !isEmptyValue(value[key]))
		.map((key) => `${wordsOf(key)}: ${shortText({ value: value[key], spelled: spellingAt(spelled, key) }, depth + 1)}`)
		.join(', ');
}

/** Whether an object holds anything besides these keys. */
const holdsMore = (value: JsonObject, but: readonly (string | undefined)[]): boolean =>
	Object.keys(value).some((key) => !but.includes(key) && !isEmptyValue(value[key]));

/**
 * The key of the text long text shows of an object. None where there is no name to
 * put before it and something else beside it, which would be lost without a word.
 */
function shownTextKey(value: JsonObject): string | undefined {
	const text = textKeyOf(value);
	return nameKeyOf(value) === undefined && holdsMore(value, [text]) ? undefined : text;
}

/** A value as long text, a paragraph for each thing in a list. */
function longText(source: SourceValue, depth = 0): string {
	if (depth > DEEPEST) throw new TooDeep();
	const { value, spelled } = source;
	if (typeof value === 'string') return value;
	if (Array.isArray(value)) return itemsOf(source).map((one) => longText(one, depth + 1)).join('\n\n');
	const text = isJsonObject(value) ? shownTextKey(value) : undefined;
	if (!isJsonObject(value) || text === undefined) return shortText(source, depth);
	const said = longText({ value: value[text], spelled: spellingAt(spelled, text) }, depth + 1);
	const name = nameKeyOf(value);
	return name === undefined ? said : `**${(value[name] as string).trim().replace(/[.:]$/, '')}.** ${said}`;
}

function typed(source: SourceValue, type: KindFieldType): FieldReading {
	const { value, spelled } = source;
	switch (type) {
		case 'toggle':
			return typeof value === 'boolean' ? { state: 'value', value } : { state: 'unfit' };
		case 'number': {
			const said = typeof value === 'string' ? value.trim() : spelled;
			const number = typeof value === 'number' ? value : isNumberText(said) ? Number(said) : NaN;
			if (!Number.isFinite(number)) return { state: 'unfit' };
			return { state: 'value', value: number, ...(isNumberText(said) && String(number) !== said ? { spelled: said } : {}) };
		}
		case 'list':
			return { state: 'value', value: Array.isArray(value) ? itemsOf(source).map((one) => shortText(one, 1)) : [shortText(source)] };
		case 'prose':
			return { state: 'value', value: longText(source) };
		default:
			return { state: 'value', value: shortText(source) };
	}
}

/** What a value of the file is in a field of this type. */
export function readAs(source: SourceValue, type: KindFieldType): FieldReading {
	if (isEmptyValue(source.value)) return { state: 'empty' };
	try {
		return typed(source, type);
	} catch (error) {
		if (error instanceof TooDeep) return { state: 'unfit' };
		throw error;
	}
}

/** What a reading leaves unsaid: all but the names, or all but the names and the texts. */
export type Unsaid = 'names' | 'texts' | null;

/** What is not shown of a value read this way, so that a row can say so. */
export function unsaidIn(value: unknown, type: KindFieldType, depth = 0): Unsaid {
	if (typeof value !== 'object' || value === null || depth > DEEPEST) return null;
	const inside = (all: readonly unknown[], as = type): Unsaid => {
		const each = all.map((one) => unsaidIn(one, as, depth + 1));
		return each.find((one) => one === 'texts') ?? each.find((one) => one !== null) ?? null;
	};
	if (Array.isArray(value)) return inside(value);
	const object = value as JsonObject;
	const name = nameKeyOf(object);
	const text = type === 'prose' ? shownTextKey(object) : undefined;
	if (text !== undefined) return holdsMore(object, [name, text]) ? 'texts' : inside([object[text]]);
	if (name !== undefined) return holdsMore(object, [name]) ? 'names' : null;
	// Such an object is written as a short one in any field, and all that is in it with it.
	return inside(Object.values(object), 'text');
}

/** Whether a value is a list, or an object, that long text says more of. */
function hasBody(value: unknown): boolean {
	if (!Array.isArray(value)) return isJsonObject(value) && nameKeyOf(value) === undefined && shownTextKey(value) !== undefined;
	const objects = value.filter(isJsonObject);
	return objects.some((one) => shownTextKey(one) !== undefined) || (objects.length > 0 && value.some((one) => typeof one === 'string'));
}

/** How many letters make a text long. */
const LONG = 120;

/** The type a new field starts as, decided over every value it is to hold. None of them is empty. */
export function typeFor(values: readonly SourceValue[]): KindFieldType {
	if (values.every(({ value }) => typeof value === 'boolean')) return 'toggle';
	if (values.every((one) => typed(one, 'number').state === 'value')) return 'number';
	if (values.some(({ value }) => hasBody(value))) return 'prose';
	const texts = values.flatMap(({ value }) => (Array.isArray(value) ? (value as unknown[]) : [value])).filter((one) => typeof one === 'string');
	if (texts.some((one) => /[\r\n]/.test(one.trim())) || texts.filter((one) => one.length > LONG).length > texts.length / 10) return 'prose';
	return values.every(({ value }) => Array.isArray(value) && !value.some(isPlain)) ? 'list' : 'text';
}
