/*
 * Which entries use which variable, which names they use that no file lists, and
 * what could not be read, so that nothing tells what it uses
 * (`docs/features/compendium-variables.md`, **How a use is counted**).
 *
 * Every name in a modifier's target, amount and condition counts, once an entry,
 * over every entry that is read, those that are replaced included: a change of a
 * spelling would miss each of them.
 *
 * **A name used only in conditions is told apart.** A condition may read a field of
 * the record, such as Worn, and nothing here tells that from a variable.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { expressionProblem } from '../formula/expression';
import { namesRead } from '../formula/translate-names';
import { TypedEffect } from '../types';
import { CompendiumEntry, CompendiumSystem, tieKey } from './compendium';
import { bareName, spellingProblem, withoutTotal } from './compendium-variables';
import { GROUP_SIGIL, groupTargetOf } from './modifier-cell';

/** A name that entries use and no file lists. */
export interface UnlistedName {
	/** As it is counted: without `mod.` and `.value`, or a group with its `@`. */
	id: string;
	/** Only conditions read it, so it may be a field of the record. */
	condition: boolean;
	/** The listed one it differs from only by capitals, or null. */
	like: string | null;
	/** Why it cannot be listed, or null where it can. */
	refused: string | null;
}

/** Something that may use any name, since it could not be read. */
export interface Unknown {
	file: string;
	/** Null where the file itself could not be read. */
	entry: string | null;
	what: 'file' | 'entry' | 'modifier';
}

export interface VariableUses {
	/** The entries that use each listed variable, by its spelling, each once and in the order they are read. */
	by: ReadonlyMap<string, readonly CompendiumEntry[]>;
	/** In the order they are first used. */
	unlisted: readonly UnlistedName[];
	unknown: readonly Unknown[];
}

/** The names one modifier uses, as written but for a group's, which has its `@`. */
export interface NamesUsed {
	/** Those it changes, and those its amount reads. */
	values: readonly string[];
	/** Those its condition reads. */
	conditions: readonly string[];
}

export function namesUsed(effect: TypedEffect): NamesUsed {
	const target = effect.target.trim();
	const grouped = groupTargetOf(target);
	const targets = grouped === null ? [target] : [...grouped.groups.map((group) => `${GROUP_SIGIL}${group}`), ...grouped.names];
	const read = (source: string): readonly string[] => namesRead({ target: '', operator: 'add', amount: source });
	return { values: [...targets.filter((name) => name !== ''), ...read(effect.amount)], conditions: read(effect.when ?? '') };
}

/** The listed variable a name counts under, or null where none is: itself, or the longest part of it that ends at a dot. */
export function countsUnder(name: string, listed: { has: (id: string) => boolean }): string | null {
	const own = withoutTotal(name);
	for (let end = own.length; end > 0; end = own.lastIndexOf('.', end - 1)) {
		const part = own.slice(0, end);
		if (listed.has(part)) return part;
	}
	return null;
}

/** The listed one that a name is but for its capitals, or null. */
export function sameButCapitals(name: string, listed: Iterable<string>): string | null {
	return [...listed].find((id) => id !== name && id.toLowerCase() === name.toLowerCase()) ?? null;
}

const worked = new WeakMap<CompendiumSystem, VariableUses>();

/** Who uses what in a game, worked out once for each reading of it. */
export function usesIn(system: CompendiumSystem): VariableUses {
	const uses = worked.get(system) ?? workOut(system);
	worked.set(system, uses);
	return uses;
}

const isNoFormula = (source: string | undefined): boolean => source !== undefined && source.trim() !== '' && expressionProblem(source) !== null;

const without = new WeakMap<CompendiumSystem, Map<string, readonly string[]>>();

/** The names that would be listed no more were this spelling in no file: itself, or what counts under it. Once for each reading, since a form asks it on every key. */
export function unlistedWithout(system: CompendiumSystem, id: string): readonly string[] {
	const held = without.get(system) ?? new Map<string, readonly string[]>();
	without.set(system, held);
	const names = held.get(id) ?? workOutWithout(system, id);
	held.set(id, names);
	return names;
}

function workOutWithout(system: CompendiumSystem, id: string): readonly string[] {
	const already = new Set(usesIn(system).unlisted.map((one) => one.id));
	const listed = system.variables.map((one) => one.id).filter((one) => one !== id);
	return workOut(system, new Set(listed)).unlisted.map((one) => one.id).filter((one) => !already.has(one));
}

function workOut(system: CompendiumSystem, listed: ReadonlySet<string> = new Set(system.variables.map(({ id }) => id))): VariableUses {
	const by = new Map<string, Set<CompendiumEntry>>();
	/** Whether only conditions read it. */
	const unlisted = new Map<string, boolean>();
	const unknown: Unknown[] = [
		...system.unread.map(({ file }): Unknown => ({ file, entry: null, what: 'file' })),
		...system.unreadParts,
	];
	for (const entry of system.entries) {
		const count = (name: string, condition: boolean): void => {
			const id = countsUnder(name, listed);
			if (id === null) {
				const bare = bareName(name);
				unlisted.set(bare, (unlisted.get(bare) ?? true) && condition);
			} else by.set(id, (by.get(id) ?? new Set()).add(entry));
		};
		for (const { effect } of entry.modifiers) {
			const { values, conditions } = namesUsed(effect);
			for (const name of values) count(name, false);
			for (const name of conditions) count(name, true);
			if (isNoFormula(effect.amount) || isNoFormula(effect.when)) {
				unknown.push({ file: system.places.get(tieKey(entry.tie))?.file ?? '', entry: entry.name, what: 'modifier' });
			}
		}
	}
	return {
		by: new Map([...by].map(([id, entries]) => [id, [...entries]])),
		unlisted: [...unlisted].map(([id, condition]) => ({ id, condition, like: sameButCapitals(id, listed), refused: spellingProblem(id) })),
		unknown: distinct(unknown),
	};
}

/** Each place once, however many of its modifiers could not be read. */
function distinct(unknown: readonly Unknown[]): readonly Unknown[] {
	return [...new Map(unknown.map((one) => [JSON.stringify([one.file, one.entry, one.what]), one])).values()];
}
