/*
 * The modifiers in the character notes on a layout that read one field of a list,
 * for the notice after it is removed or made to hold something else
 * (`docs/features/field-change-conditions.md`, 8). Writes nothing.
 *
 * Beside `id-rename-report.ts` and through the same `layout-note-parts.ts`, for that
 * module's reason: it reads `app.vault`, which Constraint 5 keeps out of `parse/`
 * and `formula/`.
 */

import { App } from 'obsidian';
import { comparedAsFlag, FieldOwner, fieldReads } from './formula/field-reads';
import { typedEffectOf } from './formula/modifier-definitions';
import { layoutNoteParts } from './layout-note-parts';
import { Layout } from './parse/layout';

/** Where one modifier reads the field. */
export interface ModifierRead {
	condition: boolean;
	amount: boolean;
	/** Every call its reads sit inside: `if`, `sum`, `half`. */
	calls: readonly string[];
	/** Whether its condition compares the field as a yes or no. */
	compared: boolean;
}

/** Each note holding a modifier that reads the field, in vault-path order. */
export interface LayoutNoteReads {
	notes: readonly { name: string; reads: readonly ModifierRead[] }[];
	/** Notes whose frontmatter named the layout exactly and that would not read. */
	unreadable: number;
}

/**
 * Find them. `layout` is the one the notes are read by, with every record of the
 * list enrolling: a Stat block's forms out of play hold modifiers too.
 */
export async function modifiersReading(
	app: App,
	layout: Layout,
	layoutName: string,
	key: string,
	owner: FieldOwner,
): Promise<LayoutNoteReads> {
	const { notes, unreadable } = await layoutNoteParts(app, layout, layoutName);
	return {
		unreadable,
		notes: notes.flatMap(({ name, groups }) => {
			const reads = groups
				.filter(({ source }) => source.config.id === owner.list)
				.flatMap(({ pushes }) => pushes.flatMap(({ part }) => readOf(part, key, owner) ?? []));
			return reads.length === 0 ? [] : [{ name, reads }];
		}),
	};
}

/** What one modifier reads of the field, or null where it reads nothing of it. */
function readOf(part: string, key: string, owner: FieldOwner): ModifierRead | null {
	const effect = typedEffectOf(part);
	if (effect === null) return null;
	const condition = fieldReads(effect.when ?? '', key, owner) ?? [];
	const amount = fieldReads(effect.amount, key, owner) ?? [];
	if (condition.length === 0 && amount.length === 0) return null;
	return {
		condition: condition.length > 0,
		amount: amount.length > 0,
		calls: [...condition, ...amount].flatMap(({ calls }) => calls),
		compared: comparedAsFlag(effect.when ?? '', key),
	};
}
