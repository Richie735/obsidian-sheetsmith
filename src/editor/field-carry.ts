/*
 * What a renamed Record set or Stat block field carries into the character notes
 * besides its key line, worked out from the layout
 * (`docs/features/field-change-conditions.md`, 4).
 *
 * Here rather than in the migration, which knows no component: which of the list's
 * fields hold modifiers, which other lists have a field of either name, and what
 * else on the sheet answers to them.
 */

import { FieldRename } from '../formula/field-rename';
import { readableName } from '../formula/rename-names';
import { Layout } from '../parse/layout';
import { componentIn, listFieldsOf, othersHolding, sheetAnswers } from './field-list';

/** A field's new key, and the list it is in. */
export interface RenamedField {
	list: string;
	from: string;
	to: string;
}

/**
 * The rename as the notes need it, or null where `list` keeps no records.
 *
 * `before` and `after` are the layout on each side of the edit, which differ by more
 * than this field where one Apply carries several changes.
 *
 * **A text field takes nothing over**: no condition ever reads one, so a name the
 * sheet answers goes on meaning the sheet's value, before the rename and after it,
 * and a modifier reading one by a name it loses was already stopped.
 */
export function fieldRenameOf(
	before: Layout,
	after: Layout,
	{ list, from, to }: RenamedField,
	/** The keys of the list's modifier fields as the notes hold them when this runs. */
	cells: readonly string[] = modifierKeys(after, list).map((key) => (key === to ? from : key)),
): FieldRename | null {
	const config = componentIn(after, list);
	const field = config === undefined ? undefined : listFieldsOf(config).find(({ key }) => key === to);
	if (field === undefined) return null;
	const answered = sheetAnswers(after, to);
	const answeredBefore = sheetAnswers(before, from);
	return {
		list,
		from,
		to,
		cells,
		others: {
			from: othersHolding(before, list, from).map(({ id }) => id),
			to: othersHolding(after, list, to).map(({ id }) => id),
		},
		modifiers:
			field.type === 'text' && (answered || answeredBefore || !readableName(to))
				? 'leave'
				: readableName(to)
					? 'rewrite'
					: 'stuck',
		answered,
		answeredBefore,
	};
}

/** The keys of a list's modifier fields, as `layout` declares them. */
export function modifierKeys(layout: Layout, list: string): string[] {
	const config = componentIn(layout, list);
	if (config === undefined) return [];
	return listFieldsOf(config)
		.filter(({ type }) => type === 'modifier')
		.map(({ key }) => key);
}
