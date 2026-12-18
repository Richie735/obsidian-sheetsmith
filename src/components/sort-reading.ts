/*
 * What a cell or a field is worth to a reader's sort, by its type
 * (`docs/features/sorted-entries.md` D2, D3).
 *
 * **The readings the formulas already use**, so a sort and a `sum()` never
 * disagree about what an entry is worth: a number is `typedValue`'s number, a
 * blank one included as 0; a level is its index held to the list, as a formula
 * reads it; a toggle is on or off; a computed value is the number it resolved
 * to. The name and a `text` cell read as the text a reader sees, a wikilink by
 * what it displays, which is what the collator then compares.
 *
 * **What has no value** (D3) is decided here and nowhere else: an empty name or
 * text cell, a `number` cell holding text that is not a number (`L`, `—`), and a
 * computed value that did not resolve. A blank `number`, `level` or `toggle` is
 * not one, because the layout declared the type and a blank already reads as 0,
 * the first level or off. `parse/entry-order.ts` puts what has no value last.
 *
 * **A policy shared by Table and Record set**, on `typed-value.ts`'s precedent
 * and `docs/PATTERNS.md` §1's one-step tier: two copies of what a blank number
 * is worth to a sort could only be tested for still agreeing. On the sibling
 * allowlist in `eslint.config.mts`, which is the decision: in no registry,
 * declaring no `ComponentDefinition`, importing nothing from `obsidian` and
 * touching no file. Not in `column-types.ts`, which holds a vocabulary
 * (`SORTABLE_TYPES`) and no behaviour.
 */

import type { EntryReading } from '../parse/entry-order';
import { displayText } from '../parse/wikilink';
import type { FieldValue } from '../types';
import { SORTABLE_TYPES } from './column-types';
import { TypedField, typedValue, typeOf } from './typed-value';

/** Whether a reader may sort by a column or field of this kind (D1). */
export function isSortable(field: TypedField): boolean {
	return SORTABLE_TYPES.has(typeOf(field));
}

/**
 * A name or a text cell: its displayed text, trimmed, or no value where it is
 * empty. `[[Rope|Hempen rope]]` reads `Hempen rope`.
 */
export function textReading(raw: string | undefined): EntryReading {
	const shown = displayText(raw ?? '').trim();
	return shown === '' ? null : { value: shown };
}

/**
 * A computed value: the number it resolved to, a boolean as 1 or 0, and no
 * value where it did not resolve (`?`) or is not a number.
 */
export function computedReading(value: FieldValue | null | undefined): EntryReading {
	if (typeof value === 'boolean') return { value: value ? 1 : 0 };
	if (typeof value === 'number' && !Number.isNaN(value)) return { value };
	return null;
}

/**
 * A stored cell or field, read through its declared type. A computed or a
 * modifier field stores nothing a sort reads, so it has no value here: the
 * caller reads a computed one through `computedReading`.
 */
export function storedReading(field: TypedField, raw: string | undefined): EntryReading {
	const type = typeOf(field);
	if (type === 'text') return textReading(raw);
	if (type === 'computed' || type === 'modifier') return null;
	const value = typedValue(field, raw);
	if (typeof value === 'boolean') return { value: value ? 1 : 0 };
	// A number column holding text that is not a number has no value (D3).
	if (typeof value === 'number' && !Number.isNaN(value)) return { value };
	return null;
}
