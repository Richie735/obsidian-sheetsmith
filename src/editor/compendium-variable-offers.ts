/*
 * Which of a game's variables what somebody typed could mean
 * (`docs/features/compendium-variables.md`, **The modifier form**): in the window of
 * **Changes**, and at the caret in a formula.
 *
 * **Any of a variable's names finds it, and its spelling is what goes in the file.**
 * A name may be several words, which no name of a formula is, so at a caret the
 * longest text before it that a variable answers to is the one that is replaced.
 *
 * It draws one as well, so both places show a variable alike.
 */

import { TEXT } from '../en';
import { answersSearch, folded, searchWords } from '../compendium-list';
import type { ListedVariable } from '../parse/compendium-modifier';
import { spellingProblem, TOTAL, withoutTotal } from '../parse/compendium-variables';
import { GROUP_SIGIL } from '../parse/modifier-cell';

/** How many a list offers, so that what it says last is never cut off by the app's own limit of 100. */
export const OFFERED = 95;

const WORD = /[\p{L}\p{M}\p{N}_.]/u;
const isWord = (char: string | undefined): boolean => char !== undefined && WORD.test(char);

const namesOf = ({ id, name, also }: ListedVariable): readonly string[] => [name, id, ...also].map(folded);

/** How well a name answers to a folded text: it is it, it begins with it, or it holds it. Null where it does not. */
function fit(name: string, text: string): number | null {
	if (name === text) return 0;
	if (name.startsWith(text)) return 1;
	return name.includes(text) ? 2 : null;
}

/** The best any of its names does. */
function bestFit(one: ListedVariable, text: string): number | null {
	const fits = namesOf(one).flatMap((name) => fit(name, text) ?? []);
	return fits.length === 0 ? null : Math.min(...fits);
}

/** Those that answer, the best first and otherwise in the order they are listed. */
function inOrder(variables: readonly ListedVariable[], rank: (one: ListedVariable) => number | null): readonly ListedVariable[] {
	return variables
		.flatMap((one) => {
			const at = rank(one);
			return at === null ? [] : [{ one, at }];
		})
		.sort((a, b) => a.at - b.at)
		.map(({ one }) => one);
}

/** Those a search finds, every word of it in any of their names. All of them where nothing is asked. */
export function searchVariables(variables: readonly ListedVariable[], search: string): readonly ListedVariable[] {
	const words = searchWords(search);
	if (words.length === 0) return variables;
	const text = words.join(' ');
	return inOrder(variables, (one) => bestFit(one, text) ?? (answersSearch(namesOf(one).join(' '), words) ? 3 : null));
}

/** What a caret in a formula is on. */
export interface FormulaSpot {
	/** What a choice replaces, and what goes before the spelling: `mod.` or nothing. */
	start: number;
	end: number;
	before: string;
	variables: readonly ListedVariable[];
	/** The one name the caret is on, where a variable could be listed under it, and where that is. */
	fresh: { start: number; before: string; id: string } | null;
	/** That name as typed, or null where what is replaced is several words. */
	word: string | null;
}

/** What could be meant at the caret, or null where nothing is typed there. */
export function spotAt(value: string, caret: number, variables: readonly ListedVariable[]): FormulaSpot | null {
	let start = caret;
	while (isWord(value[start - 1])) start -= 1;
	let end = caret;
	while (isWord(value[end])) end += 1;
	if (start === end) return null;
	// A group is no value, so no formula reads one.
	const values = variables.filter(({ id }) => !id.startsWith(GROUP_SIGIL));
	const longest = Math.max(0, ...values.flatMap((one) => namesOf(one).map(({ length }) => length))) + TOTAL.length;
	for (let at = Math.max(0, end - longest * 2); at < start; at += 1) {
		if (!isWord(value[at]) || isWord(value[at - 1])) continue;
		const { before, text } = apart(value.slice(at, end));
		const found = inOrder(values, (one) => (namesOf(one).some((name) => beginsIn(name, text)) ? bestFit(one, text) : null));
		if (found.length > 0) return { start: at, end, before, variables: found, fresh: null, word: null };
	}
	const word = value.slice(start, end);
	// A number, or the name of a function.
	if (/^\d/.test(word) || value.slice(end).trimStart().startsWith('(')) return null;
	const { before, text } = apart(word);
	const id = withoutTotal(word);
	return {
		start,
		end,
		before,
		variables: text === '' ? [] : inOrder(values, (one) => (one.id === id ? null : bestFit(one, text))),
		fresh: spellingProblem(id) === null && !variables.some((one) => one.id === id) ? { start, before, id } : null,
		word,
	};
}

/** What is typed without the `mod.` in front of it, folded and with single spaces. */
function apart(typed: string): { before: string; text: string } {
	const own = withoutTotal(typed);
	return { before: own === typed ? '' : TOTAL, text: folded(own).replace(/\s+/g, ' ') };
}

/** Whether a name holds several words from the start of one of its own. */
function beginsIn(name: string, text: string): boolean {
	for (let at = name.indexOf(text); at !== -1; at = name.indexOf(text, at + 1)) if (!isWord(name[at - 1])) return true;
	return false;
}

/** A name other modifiers use, in a list, and that no file lists it where none does. */
export function drawName(into: HTMLElement, name: string, listed: boolean): void {
	into.addClass('sheetsmith-compendium-offer');
	into.createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text: name });
	if (!listed) into.createSpan({ cls: 'sheetsmith-compendium-offer-more', text: TEXT.notListed });
}

/** What lists a name that no file does. */
export const addSaid = (id: string): string => `Add "${id}" as a variable`;

/** What to do with the text that was typed, in a list after what it found. */
export function drawTyped(into: HTMLElement, text: string): void {
	into.addClass('sheetsmith-compendium-offer', 'sheetsmith-compendium-offer-typed');
	into.setText(text);
}

/** A variable in a list, by its name and its spelling, and by its other names where those are asked for. */
export function drawVariable(into: HTMLElement, { id, name, also }: ListedVariable, others = false): void {
	into.addClass('sheetsmith-compendium-offer');
	into.createSpan({ cls: 'sheetsmith-compendium-offer-name', text: name });
	into.createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text: id });
	if (others && also.length > 0) into.createSpan({ cls: 'sheetsmith-compendium-offer-more', text: also.join(', ') });
}
