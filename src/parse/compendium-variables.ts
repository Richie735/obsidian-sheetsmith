/*
 * The variables a game lists: the values on a sheet that its modifiers change or
 * read, each with a name, its spelling in formulas and other names for it
 * (`docs/features/compendium-variables.md`).
 *
 * **The spelling is the `id`, and it is compared exactly.** Every other id of the
 * format is folded; this one is a name in a formula, and a formula tells capitals
 * apart, so `Might` and `might` are two.
 *
 * **What a spelling may be is one rule** (`spellingProblem`), for the file, the form
 * and the names that entries use. It allows what a modifier could name and no more.
 *
 * Nothing that picks an entry reads this list, so a broken one costs only itself.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { nameSpans, RESERVED_NAMES, SELF_KEYWORD } from '../formula/expression';
import { Spelling, spellingAt } from './json-splice';
import { GROUP_SIGIL, groupTargetOf } from './modifier-cell';
import { nameOnOneLine } from './name-line';

/** One variable as a file lists it. */
export interface VariablePlace {
	/** The file, by its path inside the game's folder. */
	file: string;
	/** Its book's id, or null for the game's own file. */
	book: string | null;
	/** Its spelling in formulas, or a group with its `@`. */
	id: string;
	/** Its spelling where the file gives it none. */
	name: string;
	also: readonly string[];
	/** Nothing where it is under none. */
	heading: string;
	/** The variable as parsed, with everything in it that no form shows. */
	raw: Readonly<Record<string, unknown>>;
	/** How its file spells its numbers. Absent where that is how their values print. */
	spelled?: Spelling;
}

/** How many entries, books or files a sentence about a variable names before it counts the rest. */
export const NAMED = 3;

/** What a modifier's total of a value is read under. */
export const TOTAL = 'mod.';
/** What a value may be read under, which is the value itself. */
const ITSELF = '.value';
/** The words that part a modifier's clauses, so a value of that name would end one. */
const CLAUSES: readonly string[] = ['as', 'in', 'to', 'when'];

/** Whether the text is one name a sheet could publish, dotted or not. */
export function isValueName(text: string): boolean {
	const [span, ...more] = nameSpans(text) ?? [];
	return span !== undefined && more.length === 0 && span.text === text && !span.call;
}

/** Whether a formula reads something else under this name: a function, a literal, `self` or `mod`. */
const isTaken = (name: string): boolean => RESERVED_NAMES.includes(name) || name.split('.')[0] === SELF_KEYWORD || name === 'mod';

/** A name without what only says how it is read. */
export function bareName(name: string): string {
	const own = name.startsWith(TOTAL) ? name.slice(TOTAL.length) : name;
	const bare = own.endsWith(ITSELF) ? own.slice(0, -ITSELF.length) : own;
	// Either may be said twice, and a name is told to be listed only as one that can be.
	return bare === name ? name : bareName(bare);
}

/** A name without `mod.` in front. */
export const withoutTotal = (name: string): string => (name.startsWith(TOTAL) ? name.slice(TOTAL.length) : name);

/** Why a spelling cannot be a variable's, or null where it can. */
export function spellingProblem(text: string): string | null {
	const id = text.trim();
	if (id === '') return 'Give it a spelling.';
	const notName = `"${nameOnOneLine(id)}" is not a name a formula can read. Use letters, digits and _, with a dot between parts, such as armor_class or hp.max.`;
	const grouped = /[;\r\n]/.test(id) ? null : groupTargetOf(id);
	if (grouped !== null) {
		const [group, ...more] = grouped.groups;
		if (group === undefined || more.length > 0 || grouped.names.length > 0) return `Write one group after @, such as @saves.`;
		return id === `${GROUP_SIGIL}${group}` && /^[A-Za-z0-9_]+$/.test(group) ? null : notName;
	}
	if (!isValueName(id)) return notName;
	const bare = bareName(id);
	if (isTaken(id) || isTaken(bare)) return `"${id}" already means something in a formula. Choose another, such as ${bare.replace(/\./g, '_')}_value.`;
	if (CLAUSES.includes(bare)) return `"${bare}" is a word of the modifier itself. Choose another, such as ${bare}_value.`;
	if (id.startsWith(TOTAL)) return `List ${bare} instead. ${id} is what modifiers add to it.`;
	if (bare !== id) return `List ${bare} instead. ${id} counts as ${bare}.`;
	return null;
}

/** A spelling for a variable of this name, or nothing where the name leaves none. */
export function spellingFrom(name: string): string {
	const plain = name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '');
	if (plain === '') return '';
	const spelled = /^\d/.test(plain) ? `_${plain}` : plain;
	return isTaken(spelled) || CLAUSES.includes(spelled) ? `${spelled}_value` : spelled;
}

/** A name for a variable of this spelling: `armor_class` as *Armor class*, `@saves` as *All saves*. */
export function nameFrom(spelling: string): string {
	const words = spelling.replace(new RegExp(`^${GROUP_SIGIL}`), 'all ').replace(/[._]+/g, ' ').trim();
	return words === '' ? spelling : `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The texts of a list, each trimmed, without the empty ones and those said before. Null where it is no list of texts. */
export function alsoOf(raw: unknown): readonly string[] | null {
	if (!Array.isArray(raw) || !raw.every((one): one is string => typeof one === 'string')) return null;
	return [...new Set(raw.map(nameOnOneLine).filter((one) => one !== ''))];
}

/** Why a `variables` that is no list lists none. */
export const NO_LIST = 'Its "variables" is not a list, so it lists none. Make it a list.';

/**
 * One file's `variables`, two of one spelling both among them, since the second is
 * used once the first is taken out. A broken variable loses only itself.
 */
export function readVariables(
	raw: readonly unknown[],
	spelled: Spelling | undefined,
	file: string,
	book: string | null,
	report: (said: string) => void,
): readonly VariablePlace[] {
	const variables: VariablePlace[] = [];
	const twice = new Set<string>();
	raw.forEach((one, at) => {
		const held = typeof one === 'object' && one !== null && !Array.isArray(one) ? (one as Record<string, unknown>) : null;
		const named = typeof held?.name === 'string' ? nameOnOneLine(held.name) : '';
		const place = named === '' ? `Variable ${at + 1}` : `Variable ${at + 1}, ${named},`;
		if (held === null || typeof held.id !== 'string' || held.id.trim() === '') {
			report(`${place} has no "id", so it is left out. Give it its spelling in formulas, such as "id": "armor_class".`);
			return;
		}
		const id = held.id.trim();
		const problem = spellingProblem(id);
		if (problem !== null) {
			report(`${place} is left out. ${problem}`);
			return;
		}
		if (held.name !== undefined && typeof held.name !== 'string') report(`The "name" of ${id} is not text, so its spelling is shown. Put it in quotation marks.`);
		const also = held.also === undefined ? [] : alsoOf(held.also);
		if (also === null) report(`The "also" of ${id} is not a list of texts, so it is left out. Write it as one, such as ["AC"].`);
		if (held.heading !== undefined && typeof held.heading !== 'string') report(`The "heading" of ${id} is not text, so it is left out. Put it in quotation marks.`);
		if (variables.some((other) => other.id === id) && !twice.has(id)) {
			twice.add(id);
			report(`${id} is listed twice in ${file}. The first is used. Take the other out.`);
		}
		const own = spellingAt(spelled, at);
		variables.push({
			file,
			book,
			id,
			name: named === '' ? id : named,
			also: also ?? [],
			heading: typeof held.heading === 'string' ? nameOnOneLine(held.heading) : '',
			raw: held,
			...(own === undefined ? {} : { spelled: own }),
		});
	});
	return variables;
}

/** The ones that are used out of all that are listed, in the order they are read: the first of each spelling, whole. */
export function usedVariables(listed: readonly VariablePlace[]): readonly VariablePlace[] {
	const used = new Map<string, VariablePlace>();
	for (const one of listed) if (!used.has(one.id)) used.set(one.id, one);
	return [...used.values()];
}
