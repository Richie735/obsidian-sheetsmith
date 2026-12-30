/*
 * A compendium entry's values as the markdown a picked record holds under its
 * fields (`docs/features/compendium.md`, **The body template**).
 *
 * **Filled and then made safe, in that order** (`safe-text.ts`). An entry's prose
 * is written by somebody who is not the player, and it lands inside a note. Typed
 * prose is stored as typed, since its author is there to fix it; a player cannot
 * fix a book, so here the text changes instead.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { isCompendiumId } from './compendium';
import { SafeText, safeText } from './safe-text';
import { CompendiumKind, EntryValue } from '../types';

/** Braces around anything that is not a legal field id are ordinary text. */
const PLACEHOLDER = /\{([^{}\s]+)\}/g;

/** Every field a template names, each once, in order. */
export function templateFields(template: string): readonly string[] {
	const found = [...template.matchAll(PLACEHOLDER)]
		.map((match) => match[1] ?? '')
		.filter(isCompendiumId);
	return [...new Set(found)];
}

/** An entry's value as words: a list joined with commas, a flag as yes or no. */
export function valueText(value: EntryValue): string {
	if (typeof value === 'boolean') return value ? 'yes' : 'no';
	return typeof value === 'object' ? value.join(', ') : String(value).trim();
}

/**
 * What two equal values share, for a map of the different ones. A list is keyed by
 * its words, and marked so that a text of the same words is not it.
 */
export function entryValueKey(value: EntryValue): string | number | boolean {
	return typeof value === 'object' ? `\u0000${valueText(value)}` : value;
}

/**
 * The template with each named field's value in place.
 *
 * A line naming a field with no value goes, and the blank lines it leaves
 * become one; blank lines the author wrote elsewhere stay as they are.
 */
export function fillTemplate(
	template: string,
	values: ReadonlyMap<string, EntryValue>,
): string {
	const out: string[] = [];
	let dropped = false;
	for (const line of template.split(/\r?\n/)) {
		const missing = templateFields(line).some((id) => !values.has(id));
		if (missing) {
			dropped = true;
			continue;
		}
		const blank = line.trim() === '';
		if (dropped && blank && (out[out.length - 1] ?? '').trim() === '') continue;
		dropped = dropped && blank;
		out.push(
			line.replace(PLACEHOLDER, (whole, id: string) => {
				const value = values.get(id);
				return value === undefined ? whole : valueText(value);
			}),
		);
	}
	return out.join('\n').trim();
}

/** The body with no template: each prose field of the kind, in order. */
function everyProse(
	kind: Pick<CompendiumKind, 'fields'>,
	values: ReadonlyMap<string, EntryValue>,
): string {
	return kind.fields
		.filter((field) => field.type === 'prose' && values.has(field.id))
		.map((field) => valueText(values.get(field.id) ?? ''))
		.join('\n\n');
}

/**
 * What a picked record's body holds: the template filled, or every prose field,
 * made safe as a whole. So the layout's own text goes through the rule too, and
 * whatever two fields make only once they are joined.
 */
export function entryBody(
	template: string,
	kind: Pick<CompendiumKind, 'fields'>,
	values: ReadonlyMap<string, EntryValue>,
): SafeText {
	return safeText(
		template.trim() === '' ? everyProse(kind, values) : fillTemplate(template, values),
	);
}
