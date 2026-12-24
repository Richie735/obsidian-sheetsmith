/*
 * A compendium entry's values as the markdown a picked record holds under its
 * fields (`docs/features/compendium.md`, **The body template**).
 *
 * **Filled and then made safe, in that order.** An entry's prose is written by
 * somebody who is not the player, and it lands inside a note whose format has
 * three things to break: a second `sheet` block, a line that starts a section or
 * a record, and a code block left open over everything after it. Typed prose is
 * refused for the second and stored as typed for the third, since its author is
 * there to fix it; a player cannot fix a book, so here the line changes instead.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { startsSection } from './character';
import { isCompendiumId } from './compendium';
import { opensSheetBlock } from './fenced';
import { afterLine, openFenceAtEnd, OUTSIDE } from './open-fence';
import { startsRecord } from './records';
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
 * Text that breaks nothing around it once it is in a note.
 *
 * A `sheet` block opens as a plain code block, since a second one stops the
 * record being read. A line that would start a section or a record gets a
 * backslash, inside a code block too, because neither split tracks one. Last, a
 * code block still open is closed.
 */
export function safeBody(text: string): string {
	let state = OUTSIDE;
	const lines = text.replace(/\r\n/g, '\n').split('\n').map((line) => {
		let safe = line;
		if (opensSheetBlock(line) !== null) {
			// Inside another block a bare run would close it, so it is escaped there.
			safe = state.open === null ? '```' : `\\${line}`;
		} else if (startsSection(line) !== null || startsRecord(line) !== null) {
			safe = `\\${line}`;
		}
		state = afterLine(state, safe);
		return safe;
	});
	const body = lines.join('\n').trim();
	const left = openFenceAtEnd(body);
	return left === null ? body : `${body}\n${left}`;
}

/** What a picked record's body holds: the template filled, or every prose field. */
export function entryBody(
	template: string,
	kind: Pick<CompendiumKind, 'fields'>,
	values: ReadonlyMap<string, EntryValue>,
): string {
	return safeBody(
		template.trim() === '' ? everyProse(kind, values) : fillTemplate(template, values),
	);
}
