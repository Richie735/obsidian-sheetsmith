/*
 * The `import` key of a book: the sign that an import made it, the match it was
 * made by, and what its file said then (`docs/features/compendium-import.md`,
 * **The import key**).
 *
 * **It is in the file and not in the settings**, which may not reach another
 * device. So a file with no usable key is never written over, whatever its book is
 * called, and a file that was changed since says so on every device.
 *
 * **A changed book stays changed.** An update of one leaves the fingerprint out,
 * or what the user wrote in it would look like part of the import after.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { fingerprint, isJsonObject, JsonObject } from './compendium-edit';
import { isCompendiumId } from './compendium';
import { FoundList, samePlace } from './import-lists';
import type { SourceRow } from './import-rows';
import { isEmptyValue, placeKey, Steps, valueAt, withoutWrapper, wrapperOf } from './import-value';

export interface ImportKey {
	/** The name of the file it came from. */
	file: string;
	/** Where in it the list was. */
	list: Steps;
	/** The kind every entry of it is of, by id. */
	kind: string;
	name: Steps;
	id: Steps;
	fields: readonly { from: Steps; to: string }[];
	/** Every place that held something, placed or not. Null where that is missing or broken. */
	keys: readonly Steps[] | null;
}

/** The key's own name in a book's file. */
export const IMPORT_KEY = 'import';

const isSteps = (value: unknown): value is Steps => Array.isArray(value) && value.every((step) => typeof step === 'string');
const isPlace = (value: unknown): value is Steps => isSteps(value) && value.length > 0;

/** The sign and the match in a book's root, or null where there is none that can be used. */
export function importKeyOf(root: JsonObject): ImportKey | null {
	return Object.hasOwn(root, IMPORT_KEY) ? readImportKey(root[IMPORT_KEY]) : null;
}

/** The same out of the key's own value. */
export function readImportKey(held: unknown): ImportKey | null {
	if (!isJsonObject(held)) return null;
	const { file, list, kind, name, id, fields, keys } = held;
	if (!isSteps(list) || typeof kind !== 'string' || !isCompendiumId(kind) || !isPlace(name) || !isPlace(id) || !Array.isArray(fields)) return null;
	const read = (fields as readonly unknown[]).map((one) =>
		isJsonObject(one) && isPlace(one.from) && typeof one.to === 'string' && isCompendiumId(one.to) ? { from: one.from, to: one.to } : null,
	);
	if (read.includes(null)) return null;
	return {
		file: typeof file === 'string' ? file : '',
		list,
		kind,
		name,
		id,
		fields: read.filter((one) => one !== null),
		keys: Array.isArray(keys) && keys.every(isPlace) ? keys : null,
	};
}

/** What the rest of a book's file says, as a short stand-in. */
function restOf(root: JsonObject): string {
	return fingerprint(JSON.stringify(Object.fromEntries(Object.entries(root).filter(([key]) => key !== IMPORT_KEY))));
}

/** Whether a book was changed after it was imported, in the editor or by hand. */
export function wasChanged(root: JsonObject): boolean {
	const held = root[IMPORT_KEY];
	return !isJsonObject(held) || held.left !== restOf(root);
}

/** A book's root with its key written afresh, after the book's name. `changed` leaves the fingerprint out. */
export function withImportKey(root: JsonObject, key: ImportKey, changed: boolean): JsonObject {
	const { file, list, kind, name, id, fields, keys } = key;
	const rest = Object.entries(root).filter(([one]) => one !== IMPORT_KEY);
	const after = rest.findIndex(([one]) => one === 'book') + 1;
	const held = { file, list, kind, name, id, fields, keys: keys ?? [], ...(changed ? {} : { left: restOf(root) }) };
	return Object.fromEntries([...rest.slice(0, after), [IMPORT_KEY, held] as const, ...rest.slice(after)]);
}

/** Whether a file is laid out as the last one was. */
export type Fit =
	| { fits: true }
	/** `missing` are the keys it lacks. */
	| { fits: false; missing: readonly string[] }
	/** Its list is somewhere else. */
	| { fits: false; missing: null };

/**
 * Whether a list may be updated from without asking: every key the last file had
 * still holds something in some record, and so does every place the match names.
 * One that only came or went further down does not matter.
 */
export function fitOf(key: ImportKey, list: Pick<FoundList, 'at' | 'items'> | null): Fit {
	if (list === null || !samePlace(list.at, key.list)) return { fits: false, missing: null };
	const wrapper = wrapperOf(key.name);
	const first = (place: Steps): Steps => place.slice(0, wrapper !== null && place[0] === wrapper ? 2 : 1);
	const asked = [...(key.keys ?? []).map(first), key.name, key.id, ...key.fields.map(({ from }) => from)];
	const holds = (place: Steps): boolean => list.items.some((one) => !isEmptyValue(valueAt(one, place).value));
	const missing = new Map(asked.filter((place) => !holds(place)).map((place) => [placeKey(place), place]));
	// A place under a key that is gone says no more than the key does.
	const least = [...missing.values()].filter((place) => ![...missing.values()].some((one) => one.length < place.length && one.every((step, at) => step === place[at])));
	if (key.keys !== null && missing.size === 0) return { fits: true };
	return { fits: false, missing: least.map((place) => withoutWrapper(place, key.name).join(': ')) };
}

/** The key an import writes, out of what it did. */
export function importKeyFor(made: Omit<ImportKey, 'keys'>, rows: readonly SourceRow[]): ImportKey {
	const held = rows.filter(({ values }) => values.length > 0).map(({ from }) => from);
	return { ...made, keys: [made.name, ...held] };
}
