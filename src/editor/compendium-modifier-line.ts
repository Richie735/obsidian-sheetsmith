/*
 * A finished modifier as a sentence (`docs/features/compendium-variables.md`, **The
 * modifier form**), for the form and for an entry that is only read.
 *
 * **The words are the picker's own** (`changeSentence`), so the editor and the sheet
 * say the same of one modifier. What a target is called is the game's own list's here,
 * there being no sheet to ask.
 */

import { ChangeNames, changeSentence } from '../components/modifier-breakdown';
import { finishedModifier, GameNames, ListedVariable } from '../parse/compendium-modifier';
import { modifierSays, TypedModifier } from '../parse/compendium-typed';
import { bareName } from '../parse/compendium-variables';
import { GROUP_SIGIL } from '../parse/modifier-cell';

/** What the game calls a target that is one of its variables, `might.value` being `might`. Null where it is none. */
export function calledIn(variables: readonly ListedVariable[], target: string): string | null {
	return (variables.find(({ id }) => id === target) ?? variables.find(({ id }) => id === bareName(target)))?.name ?? null;
}

function namesFor(variables: readonly ListedVariable[], target: string): ChangeNames {
	const label = calledIn(variables, target);
	return {
		published: label === null ? [] : [{ name: target, label }],
		groups: variables.flatMap(({ id, name }) => (id.startsWith(GROUP_SIGIL) ? [{ name: id.slice(GROUP_SIGIL.length), label: name }] : [])),
	};
}

/** What a modifier will do, or null where it is not finished, is wrong or cannot be read. */
export function modifierSentence(modifier: TypedModifier, { variables }: Pick<GameNames, 'variables'>): string | null {
	const read = finishedModifier(modifier);
	if (read === null) return null;
	const { effect, applies } = read;
	return changeSentence(effect, namesFor(variables, effect.target.trim()), applies === 'while on' ? 'on' : null);
}

/** An entry's modifiers as sentences, one a line, each that has none as its file has it. Null where there is no modifier. */
export function readModifierLines(modifiers: readonly unknown[], names: Pick<GameNames, 'variables'>): string | null {
	return modifiers.length === 0 ? null : modifiers.map((was) => modifierSentence({ was }, names) ?? modifierSays(was)).join('\n');
}

/** A sentence as it goes on from a word: `Edit, adds 1 to All saves`. */
export const after = (word: string, sentence: string): string => `${word}, ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`;
