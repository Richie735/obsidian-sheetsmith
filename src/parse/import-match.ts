/*
 * Where each row of a file goes in a kind of entry
 * (`docs/features/compendium-import.md`, **Q2**, **Q5**).
 *
 * Three ways to begin: a new kind takes all that says something to a reader, a
 * kind the game has takes what its fields are called, and a book imported before
 * takes what it took then. **A match by name is a guess**, so it is made only where
 * at least half of the values fit, and says why where it was not. **What was left
 * out on purpose stays out**, and what the file has gained since is said and never
 * guessed at.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { CompendiumKind, KindField, KindFieldType } from '../types';
import { freeId, idFromName } from './compendium-id';
import type { ImportKey } from './import-key';
import { samePlace } from './import-lists';
import { placeLabel, SourceRow, tallyOf } from './import-rows';
import { placeKey, PROSE_KEYS, Steps } from './import-value';

/**
 * Why a row is left out that nobody left out: it is empty in every entry, tells
 * them apart, holds only addresses, says the same in all of them, has no field of
 * its name in the kind, or was left out by the last import.
 */
export type WhyOut = 'empty' | 'id' | 'addresses' | 'same' | 'unnamed' | 'last-time';

/** Where a row goes. */
export type Placement =
	| {
			to: 'out';
			why?: WhyOut;
			/** The field it is called like, where too few of its values fit that. */
			tooFew?: { field: string; fit: number };
			/** The field it went to last time, which its kind has no more. */
			gone?: string;
	  }
	| { to: 'field'; id: string }
	| { to: 'new'; type: KindFieldType };

/** By `placeKey`. */
export type Match = ReadonlyMap<string, Placement>;

/** What a book imported before says of this file. */
export interface SavedMatch {
	match: Match;
	/** The rows the last file had nothing at, which nothing was guessed for. */
	fresh: readonly SourceRow[];
	/** The fields the last import filled and this file has nothing for. */
	unfilled: readonly KindField[];
}

/** A field an import fills, and the row it is filled from. */
export interface FilledField {
	from: Steps;
	field: KindField;
	/** The kind does not have it yet. */
	isNew: boolean;
	row: SourceRow;
}

const OUT: Placement = { to: 'out' };

/** Up to this many fields of a new kind filter the picker. */
const FILTERS = 5;

/** A name to compare by. Those that all mean the entry's text are one. */
function fold(name: string): string {
	const id = idFromName(name, '');
	return PROSE_KEYS.includes(id) ? 'text' : id;
}

/** Every row of a new kind goes in, but for what says nothing to a reader. */
export function matchNew(rows: readonly SourceRow[], id: Steps): Match {
	return new Map(
		rows.map((row) => {
			const why: WhyOut | null =
				row.values.length === 0 ? 'empty' : row.machine || samePlace(row.from, id) ? 'id' : row.addresses ? 'addresses' : row.same ? 'same' : null;
			return [placeKey(row.from), why === null ? { to: 'new', type: row.type } : { to: 'out', why }];
		}),
	);
}

/** Whether a row and a field are called the same, and whether to the letter. */
function calledLike(label: string, field: KindField): 'same' | 'alike' | null {
	const own = idFromName(label, '');
	if (own === '') return null;
	if (own === idFromName(field.name, '') || own === idFromName(field.id, '')) return 'same';
	return fold(label) === fold(field.name) || fold(label) === fold(field.id) ? 'alike' : null;
}

/** Match rows to fields by what both are called: to the letter first, each field once. */
function byName(rows: readonly SourceRow[], fields: readonly KindField[], says: (row: SourceRow, field: KindField) => 'same' | 'alike' | null): Map<string, Placement> {
	const match = new Map<string, Placement>();
	const filled = new Set<string>();
	for (const how of ['same', 'alike'] as const) {
		for (const row of rows) {
			const key = placeKey(row.from);
			if (match.get(key)?.to === 'field' || row.values.length === 0) continue;
			const field = fields.find((one) => !filled.has(one.id) && says(row, one) === how);
			if (field === undefined) continue;
			const { fit } = tallyOf(row.values, field.type);
			if (fit * 2 < row.values.length) match.set(key, { to: 'out', tooFew: { field: field.name, fit } });
			else {
				match.set(key, { to: 'field', id: field.id });
				filled.add(field.id);
			}
		}
	}
	return match;
}

/** In a kind the game has, a row goes where its name says. Nothing becomes a new field by itself. */
export function matchKind(rows: readonly SourceRow[], kind: CompendiumKind, id: Steps): Match {
	const named = byName(rows.filter((row) => !samePlace(row.from, id)), kind.fields, (row, field) => calledLike(row.label, field));
	return new Map(
		rows.map(({ from, values }) => {
			const why = values.length === 0 ? 'empty' : samePlace(from, id) ? 'id' : 'unnamed';
			return [placeKey(from), named.get(placeKey(from)) ?? { to: 'out', why }];
		}),
	);
}

/**
 * What an earlier import did, on this file. A field whose place is gone may be
 * taken over by a new row called like it, and by nothing else.
 */
export function matchSaved(rows: readonly SourceRow[], kind: CompendiumKind, key: ImportKey): SavedMatch {
	const held = new Map(rows.filter(({ values }) => values.length > 0).map((row) => [placeKey(row.from), row]));
	const known = new Set((key.keys ?? []).map(placeKey));
	const match = new Map<string, Placement>(
		rows.map(({ from, values }) => {
			const place = placeKey(from);
			return [place, values.length === 0 ? { to: 'out', why: 'empty' } : known.has(place) ? { to: 'out', why: 'last-time' } : OUT];
		}),
	);
	const lost: { field: KindField; was: Steps }[] = [];
	const filled = new Set<string>();
	for (const { from, to } of key.fields) {
		const field = kind.fields.find(({ id }) => id === to);
		if (!held.has(placeKey(from))) {
			if (field !== undefined) lost.push({ field, was: from });
		} else if (field === undefined) match.set(placeKey(from), { to: 'out', gone: to });
		else if (!filled.has(field.id)) {
			match.set(placeKey(from), { to: 'field', id: field.id });
			filled.add(field.id);
		}
	}
	const unknown = rows.filter(({ from, values }) => {
		const place = placeKey(from);
		return values.length > 0 && !known.has(place) && !key.fields.some((one) => placeKey(one.from) === place) && !samePlace(from, key.id) && !samePlace(from, key.name);
	});
	const taken = byName(unknown, lost.map(({ field }) => field), (row, field) => {
		const was = lost.find((one) => one.field.id === field.id)?.was ?? [];
		return calledLike(row.label, field) ?? calledLike(row.label, { ...field, name: placeLabel(was, key.name) });
	});
	for (const [place, placement] of taken) match.set(place, placement);
	const took = new Set([...taken.values()].flatMap((one) => (one.to === 'field' ? [one.id] : [])));
	return {
		match,
		fresh: unknown.filter(({ from }) => match.get(placeKey(from)) === OUT),
		unfilled: lost.flatMap(({ field }) => (took.has(field.id) ? [] : [field])),
	};
}

/**
 * The fields a match fills, the new ones with an id and a name of their own.
 * `kind` is null for a new one, whose filters are chosen here: up to five fields
 * that most entries have and that say few different things.
 */
export function filledFields(rows: readonly SourceRow[], match: Match, kind: CompendiumKind | null, entries: number): readonly FilledField[] {
	const held = kind?.fields ?? [];
	const ids = held.map(({ id }) => id);
	const names = new Set(held.map(({ name }) => idFromName(name, name)));
	const filled = rows.flatMap((row): FilledField[] => {
		const to = match.get(placeKey(row.from)) ?? OUT;
		if (to.to === 'out') return [];
		if (to.to === 'field') {
			const field = held.find(({ id }) => id === to.id);
			return field === undefined ? [] : [{ from: row.from, field, isNew: false, row }];
		}
		let name = row.label;
		for (let n = 2; names.has(idFromName(name, name)); n++) name = `${row.label} ${n}`;
		names.add(idFromName(name, name));
		const id = freeId(idFromName(name, 'field'), ids);
		ids.push(id);
		return [{ from: row.from, field: { id, name, type: to.type, filter: false }, isNew: true, row }];
	});
	if (kind !== null) return filled;
	const filters = filled
		.filter(({ row, field: { type } }) => {
			const { different } = tallyOf(row.values, type);
			return type !== 'toggle' && type !== 'prose' && row.values.length * 3 >= entries * 2 && different >= 2 && different <= 25;
		})
		.sort((one, other) => tallyOf(one.row.values, one.field.type).different - tallyOf(other.row.values, other.field.type).different)
		.slice(0, FILTERS);
	return filled.map((one) => (filters.includes(one) ? { ...one, field: { ...one.field, filter: true } } : one));
}
