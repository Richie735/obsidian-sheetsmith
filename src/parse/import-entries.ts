/*
 * The entries of an import: made out of the file's records, and put in place of
 * the ones an earlier import wrote (`docs/features/compendium-import.md`, **Q4**,
 * **Q6**, **Q7**).
 *
 * **An import owns an entry's name and the fields it fills, and nothing else.**
 * `modifiers`, `replaces`, a field it does not fill and a key nobody knows stay as
 * they were. A value the file dropped goes. An entry the file lacks stays too,
 * unless the user asked for it to go: it may be one they wrote.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { EntryValue } from '../types';
import { isCompendiumId, nameOnOneLine, tieKey } from './compendium';
import { isJsonObject, JsonObject } from './compendium-edit';
import { idsFor, idText, Numbered } from './import-ids';
import { samePlace } from './import-lists';
import type { FilledField } from './import-match';
import { isSaid, placeKey, readAs, SourceValue, Steps, valueAt } from './import-value';
import { sameJson, Spelling, spellingsIn } from './json-splice';

/** One entry the file comes to. */
export interface MadeEntry {
	id: string;
	name: string;
	fields: Readonly<Record<string, EntryValue>>;
	/** How the numbers of its fields are spelled. */
	spelled: Readonly<Record<string, Spelling>>;
}

/** Values that did not fit the field their row went to. */
export interface Unfit {
	count: number;
	/** How many the row has. */
	of: number;
	/** The first few entries it was. */
	names: readonly string[];
}

export interface MadeEntries {
	entries: readonly MadeEntry[];
	/** Items with nothing under the chosen name. */
	nameless: number;
	/** Entries that say what another of the same id says. */
	repeats: number;
	/** Entries told apart by a number. */
	numbered: number;
	/** By the place of the row, those with any. */
	unfit: ReadonlyMap<string, Unfit>;
}

/** How each entry of a file is read. */
export interface EntryMatch {
	kind: string;
	name: Steps;
	id: Steps;
	filled: readonly Pick<FilledField, 'from' | 'field'>[];
	/** The fields the last import into the book filled, by id. What is only now filled finds no entry of it again. */
	last?: readonly string[];
}

/** An entry of a book as its file has it. */
interface HeldEntry {
	at: number;
	id: string;
	raw: JsonObject;
	fields: JsonObject;
}

const NAMES = 3;

/** The records that become entries: those with a name. */
export function namedRecords(items: readonly SourceValue[], name: Steps): readonly SourceValue[] {
	return items.filter((one) => isSaid(valueAt(one, name).value));
}

/** The name an entry gets from its record. */
export function recordName(record: SourceValue, name: Steps): string {
	const { value } = valueAt(record, name);
	return typeof value === 'string' ? nameOnOneLine(value) : '';
}

/** A book's entries of one kind that can be found by an id, the first of two that share one. */
function heldOf(entries: readonly unknown[], kind: string): { held: readonly HeldEntry[]; others: readonly string[] } {
	const held: HeldEntry[] = [];
	const others: string[] = [];
	const seen = new Set<string>();
	entries.forEach((raw, at) => {
		const id = isJsonObject(raw) && typeof raw.id === 'string' ? raw.id.trim() : '';
		if (!isJsonObject(raw) || !isCompendiumId(id)) return;
		const its = typeof raw.kind === 'string' && tieKey(raw.kind.trim()) === tieKey(kind);
		if (!its || seen.has(tieKey(id))) others.push(id);
		else held.push({ at, id, raw, fields: isJsonObject(raw.fields) ? raw.fields : {} });
		seen.add(tieKey(id));
	});
	return { held, others };
}

/** What two entries say of what an import fills, as one text to compare. */
function contentOf(name: string, fields: Readonly<Record<string, unknown>>, filled: EntryMatch['filled']): string {
	return JSON.stringify([name, filled.map(({ field: { id } }) => (Object.hasOwn(fields, id) ? fields[id] : null))]);
}

/** What the records come to. `book` is the entries of the book they are to update. */
export function makeEntries(items: readonly SourceValue[], match: EntryMatch, book: readonly unknown[] = []): MadeEntries {
	const { kind, name, id, filled, last } = match;
	const records = namedRecords(items, name);
	const unfit = new Map<string, { count: number; of: number; names: string[] }>();
	const made = records.map((record) => {
		const own = recordName(record, name);
		const fields: [string, EntryValue][] = [];
		const spelled: [string, Spelling][] = [];
		for (const { from, field } of filled) {
			const read = readAs(valueAt(record, from), field.type);
			if (read.state === 'empty') continue;
			const lost = unfit.get(placeKey(from)) ?? { count: 0, of: 0, names: [] };
			unfit.set(placeKey(from), lost);
			lost.of++;
			if (read.state === 'unfit') {
				lost.count++;
				if (lost.names.length < NAMES) lost.names.push(own);
				continue;
			}
			fields.push([field.id, read.value]);
			if (read.spelled !== undefined) spelled.push([field.id, read.spelled]);
		}
		return { name: own, fields: Object.fromEntries(fields), spelled: Object.fromEntries(spelled) };
	});

	const { held, others } = heldOf(book, kind);
	const both = filled.filter(({ field }) => last === undefined || last.includes(field.id));
	const numbered: Numbered[] = held.map((one) => {
		const own = typeof one.raw.name === 'string' ? one.raw.name : '';
		return { id: one.id, name: own, content: contentOf(own, one.fields, both) };
	});
	const given = idsFor(
		made.map((one, at) => ({
			said: samePlace(id, name) ? '' : idText(records[at] as SourceValue, id),
			name: one.name,
			content: contentOf(one.name, one.fields, filled),
			known: contentOf(one.name, one.fields, both),
		})),
		kind,
		numbered,
		others,
	);
	const entries = made.flatMap((one, at) => {
		const own = given.ids[at];
		return own === null || own === undefined ? [] : [{ id: own, ...one }];
	});
	return {
		entries,
		nameless: items.length - records.length,
		repeats: made.length - entries.length,
		numbered: given.numbered,
		unfit: new Map([...unfit].filter(([, { count }]) => count > 0)),
	};
}

/** An entry as a new book holds it. */
function newEntry({ id, name, fields }: MadeEntry, kind: string): JsonObject {
	return { id, kind, name, ...(Object.keys(fields).length === 0 ? {} : { fields }) };
}

/** What putting an import's entries into a book comes to. */
export interface MergedEntries {
	entries: readonly unknown[];
	/** By the place of each entry. */
	spelled: Readonly<Record<string, Spelling>>;
	added: number;
	changed: number;
	/** The names of those of this kind the file does not have, in the book's order. */
	gone: readonly string[];
	/** How many of the book's entries of this kind the file has. */
	found: number;
	/** How many it has of this kind. */
	held: number;
}

/**
 * The book's entries with the file's in them: each where it was, the new ones
 * after them in the file's order. `remove` takes out those the file does not have.
 * An entry of another kind is none of this import's, so it is not counted and stays.
 */
export function mergeEntries(
	book: { entries: readonly unknown[]; spelled: Spelling | undefined },
	made: readonly MadeEntry[],
	{ kind, filled }: Pick<EntryMatch, 'kind' | 'filled'>,
	remove: boolean,
): MergedEntries {
	const { held } = heldOf(book.entries, kind);
	const byId = new Map(held.map((one) => [tieKey(one.id), one]));
	const fills = new Set(filled.map(({ field }) => field.id));
	const next = new Map<number, { entry: JsonObject; spelled: Spelling | undefined }>();
	const more: { entry: JsonObject; spelled: Spelling | undefined }[] = [];
	let changed = 0;
	for (const one of made) {
		const was = byId.get(tieKey(one.id));
		if (was === undefined) {
			more.push({ entry: newEntry(one, kind), spelled: { fields: one.spelled } });
			continue;
		}
		const kept = Object.entries(was.fields).filter(([key]) => !fills.has(key) || Object.hasOwn(one.fields, key));
		const fields = Object.fromEntries([...kept, ...Object.entries(one.fields)]);
		const has = Object.keys(fields).length > 0 || Object.hasOwn(was.raw, 'fields');
		const entry = { ...was.raw, name: one.name, ...(has ? { fields } : {}) };
		const own = spellingsIn(spellingsIn(book.spelled)[was.at]);
		const spelledFields = Object.entries(spellingsIn(own.fields)).filter(([key]) => !fills.has(key));
		next.set(was.at, { entry, spelled: { ...own, fields: Object.fromEntries([...spelledFields, ...Object.entries(one.spelled)]) } });
		if (!sameJson(entry, was.raw)) changed++;
	}
	const gone = held.filter(({ at }) => !next.has(at));
	const drop = new Set(remove ? gone.map(({ at }) => at) : []);
	const all = [
		...book.entries.flatMap((raw, at) => (drop.has(at) ? [] : [next.get(at) ?? { entry: raw, spelled: spellingsIn(book.spelled)[at] }])),
		...more,
	];
	return {
		entries: all.map(({ entry }) => entry),
		spelled: Object.fromEntries(all.flatMap(({ spelled }, at) => (spelled === undefined ? [] : [[String(at), spelled]]))),
		added: more.length,
		changed,
		gone: gone.map(({ id, raw }) => (typeof raw.name === 'string' && raw.name.trim() !== '' ? nameOnOneLine(raw.name) : id)),
		found: next.size,
		held: held.length,
	};
}
