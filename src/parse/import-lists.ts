/*
 * Which lists of a JSON file may be lists of entries
 * (`docs/features/compendium-import.md`, **Q1. How the list is found**).
 *
 * Looked for at the root and up to three keys down, through objects only and
 * never inside a list. A list with a name in its records counts before one
 * without, and **the lists found have to hold at least half of the file**: a tree
 * of entries under their ids can still hold one list of authors, and without that
 * rule it would import as a book of one author.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { isJsonObject, JsonObject } from './compendium-edit';
import { isEmptyValue, isSaid, keyLike, keysIn, NAME_KEYS, placeKey, SourceValue, Steps, valueAt, wrapperOf } from './import-value';
import { spellingAt, Spelling } from './json-splice';

/** A list whose items are objects, nine in ten of them at least. */
export interface FoundList {
	/** Where it is in the file. None for the root itself. */
	at: Steps;
	/** Every item, those that are no object included. */
	items: readonly SourceValue[];
	/** Where each record's name is, or null where none was found. */
	name: Steps | null;
}

export type Lists =
	| {
			state: 'found';
			lists: readonly FoundList[];
			/** The file has a name and an id of its own, so its one list may be a part of one entry. */
			likeOne: boolean;
			/** Lists with no names, in a file that has some with them. */
			nameless: readonly FoundList[];
	  }
	/** The file is one entry. */
	| { state: 'one' }
	| { state: 'none' };

/** The keys that may hold an entry's id, the first that serves being the one used (`import-ids.ts`). */
export const ID_KEYS: readonly string[] = ['id', '_id', 'index', 'slug', 'key', 'pk', 'uuid'];

/** How many keys down a list is looked for. */
const DOWN = 3;
/** The share of records that have to hold a thing for all of them to be said to. */
const MOST = 0.9;
/** How many keys a record may have for its one object to be looked in for a name. */
const FEW_KEYS = 4;

const most = (all: readonly unknown[], holds: number): boolean => holds >= all.length * MOST;

/** The one key that holds an object in every record, where a record has so few keys that the name may be in there. */
function oneObject(records: readonly SourceValue[]): string | null {
	const keys = keysIn(records);
	if (keys.length > FEW_KEYS) return null;
	const [only, ...more] = keys.filter((key) => records.every((one) => isJsonObject(valueAt(one, [key]).value)));
	return only === undefined || more.length > 0 ? null : only;
}

/** The places in a list's records that hold a text in most of them, beside `name` too where that is inside one: what may be the name. */
export function namePlaces(items: readonly SourceValue[], name: Steps | null = null): readonly Steps[] {
	const records = items.filter(({ value }) => isJsonObject(value));
	const inside = wrapperOf(name) ?? oneObject(records);
	return [[], ...(inside === null ? [] : [[inside]])].flatMap((under) => {
		const held = records.map((one) => valueAt(one, under));
		return keysIn(held)
			.filter((key) => most(records, held.filter((one) => isSaid(valueAt(one, [key]).value)).length))
			.map((key) => [...under, key]);
	});
}

/** The place among these that is a name by its key, the ones of the record before those in its one object. */
function nameAmong(places: readonly Steps[]): Steps | null {
	for (const depth of [1, 2]) {
		const here = places.filter((place) => place.length === depth);
		for (const name of NAME_KEYS) {
			const found = here.find((place) => place.at(-1) === name) ?? here.find((place) => place.at(-1)?.toLowerCase() === name);
			if (found !== undefined) return found;
		}
	}
	return null;
}

/** About how many characters a value takes, without printing it. */
function sizeOf(value: unknown): number {
	let size = 0;
	const waiting = [value];
	while (waiting.length > 0) {
		const one = waiting.pop();
		if (typeof one === 'string') size += one.length + 2;
		else if (typeof one !== 'object' || one === null) size += 4;
		else {
			for (const [key, inside] of Object.entries(one)) {
				size += Array.isArray(one) ? 1 : key.length + 4;
				waiting.push(inside);
			}
		}
	}
	return size;
}

/** The list at a place of the file, whatever it is called, or null where there is none. */
export function listAt(root: unknown, spelled: Spelling | undefined, at: Steps): FoundList | null {
	const { value, spelled: own } = valueAt({ value: root, spelled }, at);
	if (!Array.isArray(value)) return null;
	const items = (value as readonly unknown[]).map((one, index) => ({ value: one, spelled: spellingAt(own, index) }));
	const records = items.filter((one) => isJsonObject(one.value));
	if (records.length === 0 || !most(items, records.length)) return null;
	return { at, items, name: nameAmong(namePlaces(items)) };
}

/** Every list the file may hold entries in, or why there is none. */
export function findLists(root: unknown, spelled?: Spelling): Lists {
	const all: FoundList[] = [];
	const look = (value: unknown, at: Steps): void => {
		if (Array.isArray(value)) {
			const list = listAt(root, spelled, at);
			if (list !== null) all.push(list);
		} else if (isJsonObject(value) && at.length < DOWN) for (const key of Object.keys(value)) look(value[key], [...at, key]);
	};
	look(root, []);

	const whole = sizeOf(root);
	const holdMost = (lists: readonly FoundList[]): boolean =>
		lists.length > 0 && lists.reduce((sum, { at }) => sum + sizeOf(valueAt({ value: root, spelled: undefined }, at).value), 0) >= whole / 2;
	const named = all.filter(({ name }) => name !== null);
	const lists = holdMost(named) ? named : holdMost(all) ? all : null;
	const own = isJsonObject(root) ? root : {};
	const isNamed = holdsUnder(own, ['name'], isSaid);
	if (lists === null) return { state: isNamed ? 'one' : 'none' };
	return {
		state: 'found',
		lists,
		likeOne: lists.length === 1 && isNamed && holdsUnder(own, ID_KEYS, (value) => !isEmptyValue(value)),
		nameless: all.filter((list) => !lists.includes(list)),
	};
}

function holdsUnder(value: JsonObject, names: readonly string[], holds: (value: unknown) => boolean): boolean {
	return names.some((name) => {
		const key = keyLike(value, name);
		return key !== undefined && holds(value[key]);
	});
}

/** Whether two places are the same. */
export const samePlace = (one: Steps, other: Steps): boolean => placeKey(one) === placeKey(other);
