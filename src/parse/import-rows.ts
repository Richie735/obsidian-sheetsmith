/*
 * What a list's records hold, a row for each thing the user may give a place
 * (`docs/features/compendium-import.md`, **Q2. How nested values are offered**).
 *
 * **The rows come from every record**, never the first alone, so a key only the
 * last one has gets one. An object with no name and no text of its own becomes a
 * row for each of its keys, three steps down at most.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { KindFieldType } from '../types';
import { isJsonObject } from './compendium-edit';
import {
	capital,
	isEmptyValue,
	keysIn,
	nameKeyOf,
	PROSE_KEYS,
	readAs,
	SourceValue,
	Steps,
	textKeyOf,
	typeFor,
	Unsaid,
	unsaidIn,
	valueAt,
	withoutWrapper,
	wordsOf,
	wrapperOf,
} from './import-value';
import { ID_KEYS, samePlace } from './import-lists';

/** One value of the records, at the place it is in each. */
export interface SourceRow {
	from: Steps;
	/** The key as words: "Casting time", and "Range: distance" for one further down. */
	label: string;
	/** What the records that have it hold. */
	values: readonly SourceValue[];
	/** What it is best held as. */
	type: KindFieldType;
	/** Every record of a long list says the same. */
	same: boolean;
	/** It holds only web addresses or paths. */
	addresses: boolean;
	/** Its key is one that tells records apart, and says nothing to a reader. */
	machine: boolean;
}

/** How a row's values come out as one type. */
export interface Tally {
	fit: number;
	unfit: number;
	/** How many different things they say, each item of a list one of them. */
	different: number;
	unsaid: Unsaid;
}

/** How many steps down an object is taken apart. */
const STEPS = 3;
/** One with more keys stays whole: it is a table, and not a few values. */
const KEYS = 12;
/** A list has to be this long for saying the same throughout to mean anything. */
const LONG_LIST = 10;
/** A last step that says no more than the one before it. */
const NEEDLESS = ['name', 'value', 'label'];
const ADDRESS = /^(?:https?:\/\/|\/\S+\/)\S*$/i;

/** A place as a reader finds it, without the wrapper every record has. */
function labelOf(place: Steps, whole = false): string {
	const last = place.at(-1)?.toLowerCase() ?? '';
	const steps = !whole && place.length > 1 && NEEDLESS.includes(last) ? place.slice(0, -1) : place;
	return capital(steps.map(wordsOf).join(': '));
}

/** The place as its label says it, for one that has no row. */
export function placeLabel(place: Steps, name: Steps): string {
	return labelOf(withoutWrapper(place, name));
}

/** Whether every record's value here is an object to take apart. */
function comesApart(values: readonly SourceValue[], keys: readonly string[]): boolean {
	return (
		values.every(({ value }) => isJsonObject(value) && nameKeyOf(value) === undefined && textKeyOf(value) === undefined) &&
		keys.length <= KEYS &&
		!keys.every((key) => /^\d+$/.test(key))
	);
}

function saySame([first, ...rest]: readonly SourceValue[], type: KindFieldType): boolean {
	const said = first === undefined ? '' : JSON.stringify(readAs(first, type));
	return rest.every((one) => JSON.stringify(readAs(one, type)) === said);
}

/** A row for everything the records hold but `name`, in the order it is first met. */
export function rowsOf(records: readonly SourceValue[], name: Steps | null): readonly SourceRow[] {
	const wrapper = wrapperOf(name);
	const rows: SourceRow[] = [];
	const labels = new Set<string>();
	const add = (from: Steps, own: Steps, values: readonly SourceValue[]): void => {
		const short = labelOf(own);
		const label = labels.has(short) ? labelOf(own, true) : short;
		labels.add(label);
		const best = values.length === 0 ? 'text' : typeFor(values);
		// Short paragraphs are paragraphs still.
		const type = best === 'list' && PROSE_KEYS.includes(own.at(-1)?.toLowerCase() ?? '') ? 'prose' : best;
		rows.push({
			from,
			label,
			values,
			type,
			same: records.length >= LONG_LIST && values.length === records.length && saySame(values, type),
			addresses: values.length > 0 && values.every(({ value }) => typeof value === 'string' && ADDRESS.test(value.trim())),
			machine: own.length === 1 && ID_KEYS.includes(own[0] ?? ''),
		});
	};
	const visit = (held: readonly SourceValue[], keys: readonly string[], under: Steps, own: Steps): void => {
		for (const key of keys) {
			const from = [...under, key];
			if (name !== null && samePlace(from, name)) continue;
			const values = held.map((one) => valueAt(one, [key]));
			const said = values.filter(({ value }) => !isEmptyValue(value));
			const inside = keysIn(said);
			if (under.length === 0 && key === wrapper) visit(values, inside, from, []);
			else if (said.length > 0 && own.length + 1 < STEPS && comesApart(said, inside)) visit(values, inside, from, [...own, key]);
			else add(from, [...own, key], said);
		}
	};
	visit(records, keysIn(records), [], []);
	return rows;
}

/**
 * Whether so few of a field's values fit it that the field is the wrong one, and not
 * the values: more than half do not. An import's match and a list filled from a
 * compendium both ask.
 */
export const isWrongField = (fit: number, held: number): boolean => fit * 2 < held;

/** What was worked out of each row already: a page asks for the same at every change. */
const tallies = new WeakMap<readonly SourceValue[], Map<KindFieldType, Tally>>();

/** How a row's values come out as this type. */
export function tallyOf(values: readonly SourceValue[], type: KindFieldType): Tally {
	const known = tallies.get(values) ?? new Map<KindFieldType, Tally>();
	tallies.set(values, known);
	const held = known.get(type);
	if (held !== undefined) return held;
	const different = new Set<string>();
	let unfit = 0;
	let unsaid: Unsaid = null;
	for (const one of values) {
		const reading = readAs(one, type);
		if (reading.state !== 'value') {
			unfit++;
			continue;
		}
		for (const said of Array.isArray(reading.value) ? (reading.value as readonly string[]) : [reading.value]) different.add(JSON.stringify(said));
		if (unsaid !== 'texts') unsaid = unsaidIn(one.value, type) ?? unsaid;
	}
	const tally = { fit: values.length - unfit, unfit, different: different.size, unsaid };
	known.set(type, tally);
	return tally;
}
