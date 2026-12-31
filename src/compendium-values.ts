/*
 * What an entry says in the fields its kind marks **Show as a column and filter**, for the
 * two that list entries: the picker (`compendium-picker.ts`) and the compendium
 * editor's table (`docs/features/compendium-editor-layout.md`, **The table**).
 *
 * A row, a menu and a sort all read a value here, so an option a menu offers is
 * always a word some row says, in both lists.
 *
 * **What a value is called may be somebody else's to say**: the picker shows the
 * layout's names for the compendium's. The editor has no layout and shows the
 * file's own words.
 */

import type { CompendiumEntry } from './parse/compendium';
import type { EntryReading } from './parse/entry-order';
import { entryValueKey, valueText } from './parse/entry-template';
import type { CompendiumKind, EntryValue, KindField } from './types';

/** What a value is called, and its place among the others where it has one. */
export interface ValueWord {
	text: string;
	order?: number;
}

/** What a field is called, `value` absent, or one of its values. Null for the file's own words. */
export type WordOf = (field: string, value: EntryValue | undefined) => ValueWord | null;

/** One field shown as a column and filter, over every entry of its kind. */
export interface FilterField {
	field: KindField;
	label: string;
	/** Each different value the entries hold, as a menu lists them. */
	options: readonly string[];
	/** Each different value, by what it is called. */
	called: readonly (readonly [value: EntryValue, word: string])[];
}

/** One entry's values, a field at a time in the fields' order. */
export interface FilterValues {
	/** The words a filter compares. None where the entry has no value. */
	words: readonly (readonly string[])[];
	/** The same on a line of its own, with the field's name where the value alone says nothing. */
	said: readonly string[];
}

/** What a row shows of a value that is a number and nothing else. */
const BARE_NUMBER = /^-?\d+(?:\.\d+)?$/;

/** Read every entry of a kind once, as its rows and its menus need it. The values are in the entries' order. */
export function filterValuesOf(
	kind: CompendiumKind,
	entries: readonly CompendiumEntry[],
	wordOf: WordOf = () => null,
	/**
	 * The field the list is grouped by, by its id, which is read whether or not its
	 * kind offers it. A list of several is one value of it, as the group's name is.
	 */
	groupedBy?: string,
): { fields: readonly FilterField[]; values: readonly FilterValues[] } {
	const fields = kind.fields.filter((field) => field.filter || field.id === groupedBy);
	/** Each different value's words, asked for once. */
	const known = fields.map(() => new Map<ReturnType<typeof entryValueKey>, ValueWord & { value: EntryValue }>());
	const word = (at: number, value: EntryValue): string => {
		const [field, its] = [fields[at], known[at]];
		if (field === undefined || its === undefined) return valueText(value);
		const key = entryValueKey(value);
		let found = its.get(key);
		if (found === undefined) {
			found = { value, ...(wordOf(field.id, value) ?? { text: valueText(value), ...(typeof value === 'number' ? { order: value } : {}) }) };
			its.set(key, found);
		}
		return found.text;
	};
	const labels = fields.map((field) => wordOf(field.id, undefined)?.text ?? field.name);
	const values = entries.map((entry): FilterValues => {
		const words = fields.map((field, at) => {
			const value = entry.values.get(field.id);
			if (value === undefined) return [];
			return typeof value === 'object' && field.id !== groupedBy ? value.map((one) => word(at, one)) : [word(at, value)];
		});
		return {
			words,
			// A bare "yes" or number says nothing on a row, where the menu names its field.
			said: words.map((held, at) => {
				const text = held.join(', ');
				if (fields[at]?.type === 'toggle' && text !== '') return `${labels[at] ?? ''}: ${text}`;
				return BARE_NUMBER.test(text) ? `${labels[at] ?? ''} ${text}` : text;
			}),
		};
	});
	return {
		fields: fields.map((field, at) => {
			const different = [...(known[at]?.values() ?? [])];
			const orders = new Map(different.map(({ text, order }) => [text, order]));
			return {
				field,
				label: labels[at] ?? field.name,
				options: optionsOf([...orders.keys()], orders),
				called: different.map(({ value, text }) => [value, text] as const),
			};
		}),
		values,
	};
}

/** Each different word once: those with a place of their own first, in that order, then by name. */
export function optionsOf(words: readonly string[], orders: ReadonlyMap<string, number | undefined> = new Map()): readonly string[] {
	return [...new Set(words)].sort((left, right) => {
		const [a, b] = [orders.get(left) ?? Infinity, orders.get(right) ?? Infinity];
		return a === b ? left.localeCompare(right, undefined, { numeric: true }) : a - b;
	});
}

/** What a value is worth to a sort: a number by its size, no before yes, and null where there is none. */
export function sortReading(value: EntryValue | undefined): EntryReading {
	if (value === undefined) return null;
	if (typeof value === 'number') return { value };
	if (typeof value === 'boolean') return { value: value ? 1 : 0 };
	const text = valueText(value);
	return text === '' ? null : { value: text };
}
