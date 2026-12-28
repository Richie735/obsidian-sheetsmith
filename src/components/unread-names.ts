/*
 * The names a row declares and gives no value, for `RowValues.unread`
 * (`docs/features/field-change-conditions.md`, 2).
 *
 * One file because the four components with rows owe the engine the same two
 * answers, in the same words: a field no condition can ever read, and one whose
 * formula came to nothing here. A reader told "nothing is called that" of a field
 * on the screen in front of them would go looking for a typo.
 */

import { FieldValue, RowValues } from '../types';

/** Why no condition can read a text field, as the end of a sentence. */
export const TEXT_UNREAD = 'a text field, and no condition can read text';

/** Why one cannot read a computed field or column yet: null where it has a formula to answer for it. */
export function computedUnread(formula: unknown, noun: 'field' | 'column'): string | null {
	const written = typeof formula === 'string' ? formula.trim() !== '' : formula !== undefined;
	return written ? null : `a computed ${noun} with no formula`;
}

/** The declared names `values` holds nothing for, or no member at all where it holds them all. */
export function unreadNames(
	values: Readonly<Record<string, FieldValue>>,
	declared: Iterable<readonly [name: string, why: string | null]>,
): Pick<RowValues, 'unread'> {
	const missing = [...declared].filter(([name]) => !Object.hasOwn(values, name));
	return missing.length === 0 ? {} : { unread: Object.fromEntries(missing) };
}

/**
 * Why a column holds nothing for a row. A stored one always answers, unless a
 * modifier set its level and that was refused, which is not the column's fault.
 */
export function columnUnread(column: { type?: string; formula?: unknown }): string | null {
	return column.type === 'computed' ? computedUnread(column.formula, 'column') : null;
}
