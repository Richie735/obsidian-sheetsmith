/*
 * What a user typed into a variable's form, and the variable it makes
 * (`docs/features/compendium-variables.md`, **A variable's page**).
 *
 * The same idea as a kind's (`compendium-typed-kind.ts`): only what was typed is
 * held, so a save writes only that, and what no box shows is never touched.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { JsonObject } from './compendium-edit';
import { alsoOf, spellingFrom } from './compendium-variables';
import { sameJson } from './json-splice';
import { nameOnOneLine } from './name-line';

/** What was typed in a variable, by part. An absent part was not touched. */
export interface TypedVariable {
	name?: string;
	/** Its spelling in formulas. A new one follows its name until this is typed. */
	id?: string;
	also?: readonly string[];
	heading?: string;
}

/** A variable's own parts, as its boxes hold them. */
export interface VariableParts {
	name: string;
	id: string;
	also: readonly string[];
	heading: string;
}

const textOf = (raw: JsonObject, key: string): string => {
	const value = raw[key];
	return typeof value === 'string' ? value.trim() : '';
};

/** What a file says of a variable. Its name is its spelling where the file gives none, and is nothing for a new one. */
export function heldVariable(raw: JsonObject): VariableParts {
	const id = textOf(raw, 'id');
	return { id, name: textOf(raw, 'name') || id, also: alsoOf(raw.also) ?? [], heading: textOf(raw, 'heading') };
}

/** The same with what was typed over it. */
export function partsOf(base: JsonObject, typed: TypedVariable): VariableParts {
	const held = heldVariable(base);
	const name = typed.name ?? held.name;
	return {
		name,
		id: typed.id ?? (held.id === '' ? spellingFrom(name) : held.id),
		also: typed.also ?? held.also,
		heading: typed.heading ?? held.heading,
	};
}

const alsoTyped = (also: readonly string[]): readonly string[] => alsoOf(also) ?? [];

/** The variable with what was typed in it. A part that was emptied loses its key, and what no box shows is kept. */
export function withTypedVariable(raw: JsonObject, typed: TypedVariable): JsonObject {
	const settled = settledVariable(typed, raw);
	const fresh = textOf(raw, 'id') === '';
	const made: Record<string, unknown> = fresh ? { id: partsOf(raw, typed).id.trim(), ...raw } : { ...raw };
	if (settled.id !== undefined) made.id = settled.id.trim();
	if (settled.name !== undefined && settled.name.trim() !== '') made.name = settled.name.trim();
	if (settled.also !== undefined) {
		const also = alsoTyped(settled.also);
		if (also.length > 0) made.also = also;
		else delete made.also;
	}
	if (settled.heading !== undefined) {
		const heading = nameOnOneLine(settled.heading);
		if (heading !== '') made.heading = heading;
		else delete made.heading;
	}
	return made;
}

/** What was typed, without what `raw` already says. */
export function settledVariable(typed: TypedVariable, raw: JsonObject): TypedVariable {
	const held = heldVariable(raw);
	const { name, id, also, heading } = typed;
	// Of a new one, an emptied name is nothing typed. A spelling emptied beside a name is, since the name would give another.
	const named = name !== undefined && name.trim() !== held.name;
	return {
		...(named ? { name } : {}),
		...(id !== undefined && (id.trim() !== held.id || (named && held.id === '')) ? { id } : {}),
		...(also !== undefined && !sameJson(alsoTyped(also), held.also) ? { also } : {}),
		...(heading !== undefined && nameOnOneLine(heading) !== held.heading ? { heading } : {}),
	};
}

/** Why a file's variable cannot take what was typed, or null. */
export function unfitForVariable(raw: JsonObject, typed: TypedVariable): string | null {
	if (typed.also !== undefined && raw.also !== undefined && alsoOf(raw.also) === null) {
		return 'The "also" of this variable is not a list of texts, and saving would erase it. Correct it in a text editor, then try again.';
	}
	if (typed.heading !== undefined && raw.heading !== undefined && typeof raw.heading !== 'string') {
		return 'The "heading" of this variable is not text, and saving would erase it. Correct it in a text editor, then try again.';
	}
	return null;
}

/** The parts a form shows that two versions of a variable say differently. Its spelling is what finds it, so that is never one. */
export type VariablePart = 'name' | 'also' | 'heading';

export function variableDifference(was: JsonObject, now: JsonObject): readonly VariablePart[] | null {
	const [before, after] = [heldVariable(was), heldVariable(now)];
	const parts = (['name', 'also', 'heading'] as const).filter((part) => !sameJson(before[part], after[part]));
	return parts.length === 0 ? null : parts;
}
