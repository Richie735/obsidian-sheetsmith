/*
 * A compendium's own names for a sheet's values, replaced by this layout's
 * (`docs/features/compendium.md`, **Names**).
 *
 * **The sibling of `rename-names.ts`, not a use of it.** That one renames a
 * component id, which is one segment; a compendium may call a value
 * `stats.might` and a layout `abilities.MIG`, so a name here is matched whole,
 * on a dot boundary, the longest match first. Where a name can sit is still
 * `componentReferences`' answer, so the two read one grammar: a function's name,
 * `self` and `true` are never names of a value, `mod.` stays in front, and the
 * per-row arguments of `sum()` and `count()` are row names and are left alone.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { groupTargetOf, spellGroups } from '../parse/modifier-cell';
import { TypedEffect } from '../types';
import { nameSpans } from './expression';
import { componentReferences } from './rename-names';

const NOTHING_LOCAL: ReadonlySet<string> = new Set();

/** One name translated by its longest mapped part, or as it was. */
export function translateName(name: string, names: ReadonlyMap<string, string>): string {
	for (let end = name.length; end > 0; end = name.lastIndexOf('.', end - 1)) {
		const mapped = names.get(name.slice(0, end));
		if (mapped !== undefined) return mapped + name.slice(end);
	}
	return name;
}

/**
 * Where each value's name sits in `source`, dotted whole and with any `mod.`
 * left out, or null where the text does not tokenize.
 */
function valueNames(source: string): { start: number; end: number }[] | null {
	const references = componentReferences(source, NOTHING_LOCAL);
	const spans = nameSpans(source);
	if (references === null || spans === null) return null;
	return references
		.filter((reference) => reference.rows === undefined)
		.map(({ start, end }) => ({
			start,
			end: spans.find((span) => span.start <= start && end <= span.end)?.end ?? end,
		}));
}

/**
 * `source` with every mapped name replaced, and every other byte untouched. Text
 * that does not tokenize comes back unchanged: it names nothing, and whoever
 * evaluates it says what is wrong.
 */
export function translateNames(source: string, names: ReadonlyMap<string, string>): string {
	let out = '';
	let from = 0;
	for (const { start, end } of valueNames(source) ?? []) {
		out += source.slice(from, start) + translateName(source.slice(start, end), names);
		from = end;
	}
	return out + source.slice(from);
}

/**
 * A modifier's change with its target, its amount and its condition in this
 * layout's names. A group is translated by its own name, `@saves` by `saves`.
 */
export function translateChange(
	effect: TypedEffect,
	names: ReadonlyMap<string, string>,
): TypedEffect {
	const grouped = groupTargetOf(effect.target);
	const target =
		grouped !== null && grouped.names.length === 0
			? spellGroups(grouped.groups.map((group) => translateName(group, names)))
			: translateName(effect.target, names);
	return {
		...effect,
		target,
		amount: translateNames(effect.amount, names),
		...(effect.when === undefined ? {} : { when: translateNames(effect.when, names) }),
	};
}

/** The sheet's values a change's amount and condition read, as spelled. */
export function namesRead(effect: TypedEffect): readonly string[] {
	const read = (source: string): string[] =>
		(valueNames(source) ?? []).map(({ start, end }) => source.slice(start, end));
	return [...new Set([...read(effect.amount), ...read(effect.when ?? '')])];
}
