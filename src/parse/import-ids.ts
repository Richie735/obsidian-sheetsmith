/*
 * What each entry of an import is recognized by, and the id that gives it
 * (`docs/features/compendium-import.md`, **Q3. What gives an entry its id**).
 *
 * A picked record is tied to `book/entry`, so an id has to come out the same from
 * a later copy of the file, whatever order it is in. That is why whole numbers are
 * passed over: they are often only the place in the list, and one entry added at
 * the top would move every tie to its neighbour.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { isCompendiumId, tieKey } from './compendium';
import { isJsonObject } from './compendium-edit';
import { idFromName } from './compendium-id';
import { ID_KEYS, samePlace } from './import-lists';
import { readAs, SourceValue, Steps, valueAt, wrapperOf } from './import-value';

const WHOLE = /^[+-]?\d+(?:\.0+)?$/;

/** What a record says at a place that may tell it apart, or nothing where that is no text and no number. */
export function idText(record: SourceValue, place: Steps): string {
	const held = valueAt(record, place);
	if (typeof held.value !== 'string' && typeof held.value !== 'number') return '';
	const said = readAs(held, 'text');
	return said.state === 'value' ? String(said.value) : '';
}

/** Whether every record says something here that no other does. */
function tellsApart(records: readonly SourceValue[], place: Steps): boolean {
	const said = new Set<string>();
	for (const record of records) {
		const text = tieKey(idText(record, place));
		if (text === '' || said.has(text)) return false;
		said.add(text);
	}
	return true;
}

/** Whether all that is said here is whole numbers, as numbers or as text. */
export function onlyNumbers(records: readonly SourceValue[], place: Steps): boolean {
	return records.length > 0 && records.every((record) => WHOLE.test(idText(record, place)));
}

/** The place a new book's entries are recognized by. */
export function idPlace(records: readonly SourceValue[], name: Steps): Steps {
	const wrapper = wrapperOf(name);
	const places = ID_KEYS.flatMap((key) => [[key], ...(wrapper === null ? [] : [[wrapper, key]])]);
	return places.find((place) => tellsApart(records, place) && !onlyNumbers(records, place)) ?? name;
}

/** Every place that may be chosen instead: the name, and each that no two records share. */
export function idPlaces(records: readonly SourceValue[], name: Steps): readonly Steps[] {
	const wrapper = wrapperOf(name);
	const keysAt = (under: Steps): Steps[] => {
		const first = records[0] === undefined ? undefined : valueAt(records[0], under).value;
		// What the first one lacks, not every one has.
		return isJsonObject(first) ? Object.keys(first).map((key) => [...under, key]) : [];
	};
	const places = [...keysAt([]), ...(wrapper === null ? [] : keysAt([wrapper]))];
	return [name, ...places.filter((place) => !samePlace(place, name) && tellsApart(records, place))];
}

/** One entry as the file has it, before it has an id. */
export interface Unnumbered {
	/** What it is recognized by, as the file says it. Nothing where that is its name. */
	said: string;
	name: string;
	/** Everything the import writes of it, to tell two of one id apart by. */
	content: string;
	/** As much of that as the last import wrote too, to find it in the book by. All of it unless told. */
	known?: string;
}

/** An entry of the book as it is, by what both this import and the last one write of it. */
export interface Numbered {
	id: string;
	name: string;
	content: string;
}

export interface GivenIds {
	/** An id for each, or null for one that says what another of its id says already. */
	ids: readonly (string | null)[];
	/** How many were told apart by a number. */
	numbered: number;
}

/** The id an entry comes to by itself, before one of another that comes to the same. */
export function idOf({ said, name }: Pick<Unnumbered, 'said' | 'name'>, kind: string): string {
	return isCompendiumId(said) ? said : idFromName(said === '' ? name : said, idFromName(name, kind));
}

/** The number at the end of `id` where the rest of it is `base`, both folded. */
function numberAfter(base: string, id: string): number | null {
	const end = id.startsWith(`${base}-`) ? id.slice(base.length + 1) : '';
	return /^[1-9]\d*$/.test(end) ? Number(end) : null;
}

/**
 * An id for each entry. Two that come to one get `-2`, `-3`, unless they say the
 * same. **Of an entry the book has, such a group is matched by what each says
 * first** and only the rest by their order, so an entry put in front of its
 * namesake takes a number of its own and not the other's.
 *
 * `taken` are ids of the book that are not this import's to match.
 */
export function idsFor(entries: readonly Unnumbered[], kind: string, held: readonly Numbered[] = [], taken: readonly string[] = []): GivenIds {
	const groups = new Map<string, { base: string; members: number[] }>();
	entries.forEach((entry, at) => {
		const base = idOf(entry, kind);
		const group = groups.get(tieKey(base)) ?? { base, members: [] };
		groups.set(tieKey(base), group);
		group.members.push(at);
	});

	/** The book's entries by the group each was numbered in. */
	const were = new Map<string, Numbered[]>();
	const heldKeys = new Set<string>();
	for (const one of held) {
		const id = tieKey(one.id);
		heldKeys.add(id);
		// "Level 2" is no second "Level".
		const whole = groups.has(id) || tieKey(idFromName(one.name, '')) === id;
		const base = whole ? id : id.replace(/-[1-9]\d*$/, '');
		if (groups.has(base)) were.set(base, [...(were.get(base) ?? []), one]);
	}

	const used = new Set([...groups.keys(), ...heldKeys, ...taken.map(tieKey)]);
	const barred = new Set(taken.map(tieKey));
	const ids = entries.map((): string | null => null);
	let numbered = 0;
	for (const [key, { base, members }] of groups) {
		const said = new Set<string>();
		const apart = members.filter((at) => {
			const { content } = entries[at] as Unnumbered;
			return !said.has(content) && said.add(content);
		});
		const free = [...(were.get(key) ?? [])].sort((one, other) => (numberAfter(key, tieKey(one.id)) ?? 1) - (numberAfter(key, tieKey(other.id)) ?? 1));
		const waiting: number[] = [];
		for (const at of apart) {
			const known = entries[at]?.known ?? entries[at]?.content;
			const same = free.findIndex(({ content }) => content === known);
			if (same === -1) waiting.push(at);
			else ids[at] = free.splice(same, 1)[0]?.id ?? null;
		}
		let own = !heldKeys.has(key) && !barred.has(key);
		// What has a number and no namesake may as well be something else that ends in one, unless its name says whose it was.
		const inOrder = heldKeys.has(key) || barred.has(key) || apart.length > 1;
		const byName = members.every((at) => entries[at]?.said === '');
		const left = inOrder ? free : free.filter(({ name }) => byName && tieKey(idFromName(name, '')) === key);
		for (const at of waiting) {
			const before = left.shift();
			if (before !== undefined) ids[at] = before.id;
			else if (own) {
				ids[at] = base;
				own = false;
			} else {
				let number = 2;
				while (used.has(`${key}-${number}`)) number++;
				used.add(`${key}-${number}`);
				ids[at] = `${base}-${number}`;
			}
		}
		numbered += apart.filter((at) => tieKey(ids[at] ?? '') !== key).length;
	}
	return { ids, numbered };
}
