/*
 * What is wrong with a modifier typed in the compendium editor, and what is only
 * worth saying (`docs/features/compendium-entry-editor.md`, **Q6**).
 *
 * **A fault is what is wrong on every layout**, since the picker would leave such
 * a modifier out. A name or a function no layout may know is a hint and stops
 * nothing: with no layout in sight, it may be new.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { expressionProblem, nameSpans, RESERVED_NAMES } from '../formula/expression';
import { namesRead } from '../formula/translate-names';
import { EntryModifier, TypedEffect } from '../types';
import { CompendiumSystem, readModifiers, tieKey } from './compendium';
import { countsUnder, namesUsed, sameButCapitals } from './compendium-variable-uses';
import { bareName, isValueName, spellingProblem, VariablePlace } from './compendium-variables';
import { appliesIn, changeText, fitsFields, modifierJson, readModifier, TypedModifier } from './compendium-typed';
import { groupTargetOf, holdsSeparator, isGroupsAlone, isNoteOnly, isOptionChange, mixedGroupList } from './modifier-cell';
import { series } from './spelled';

/** Where a fault or a hint is shown. `change` is the one line of a change with no fields. */
export type ModifierPart = 'target' | 'amount' | 'bonusType' | 'when' | 'applies' | 'change';

export interface Said {
	part: ModifierPart;
	said: string;
}

const ONE_CHANGE = 'A change cannot hold a semicolon. Write each change as a modifier of its own.';

/** What is wrong with a part that is worked out: a condition or an amount. */
function formulaFault(source: string, target: string): string | null {
	const problem = expressionProblem(source);
	if (problem !== null) return problem;
	if ((nameSpans(source) ?? []).some(({ text }) => text === 'mod.self')) {
		return 'mod.self means nothing in a modifier, which changes a value and is not one. Remove it.';
	}
	return namesRead({ target, operator: 'add', amount: source }).includes(target)
		? `This reads ${target}, the value it changes, so it can never be worked out. Write it without ${target}.`
		: null;
}

function effectFaults(effect: TypedEffect): Said[] {
	const { target, amount, bonusType = '', when = '' } = effect;
	const faults: Said[] = [];
	const add = (part: ModifierPart, said: string | null): void => {
		if (said !== null && !faults.some((one) => one.part === part)) faults.push({ part, said });
	};
	for (const [part, text] of [['target', target], ['amount', amount], ['bonusType', bonusType], ['when', when]] as const) {
		if (holdsSeparator(text)) add(part, ONE_CHANGE);
	}
	if (target.trim() === '') add('target', 'Name the value this changes, such as armor.');
	else if (groupTargetOf(target.trim()) === null && !isValueName(target.trim())) {
		add('target', `"${target.trim()}" is not a value's name. Use letters, digits and _, with a dot between parts, such as armor or stats.might.`);
	}
	if (amount.trim() === '') {
		if (!isNoteOnly(effect) && !isOptionChange(effect)) add('amount', 'Give an amount, such as 2.');
	} else add('amount', formulaFault(amount, target.trim()));
	if (when.trim() !== '') add('when', formulaFault(when, target.trim()));
	return faults;
}

/** Whether a change's fields are read back as they were typed once they are written. */
function readsBack(effect: TypedEffect): boolean {
	const read = readModifier({ change: changeText({ typed: { change: effect, applies: 'always' } }), applies: 'always' });
	return (
		read !== null &&
		(['target', 'amount', 'bonusType', 'when'] as const).every(
			(part) => (read.effect[part] ?? '') === (effect[part] ?? '').trim(),
		)
	);
}

/** What stops a modifier being saved, each part once. One nobody touched is never stopped. */
export function modifierFaults({ typed }: TypedModifier): readonly Said[] {
	if (typed === undefined) return [];
	const faults: Said[] = [];
	if (typeof typed.change === 'string') {
		const change = typed.change.trim();
		const said: string[] = [];
		const [read] = change === '' ? [] : readModifiers([{ change, applies: 'always' }], (one) => said.push(one));
		if (change === '') faults.push({ part: 'change', said: 'Write a change, such as armor += 2.' });
		else if (read === undefined) faults.push({ part: 'change', said: said[0] ?? ONE_CHANGE });
		else {
			const [first] = effectFaults(read.effect);
			if (first !== undefined) faults.push({ part: 'change', said: first.said });
		}
	} else {
		faults.push(...effectFaults(typed.change));
		if (faults.length === 0 && !readsBack(typed.change)) {
			const type = (typed.change.bonusType ?? '').trim();
			faults.push({
				part: 'bonusType',
				said: `"${type}" cannot be a bonus type, because part of it reads as a rule. Use a plain word, such as ward.`,
			});
		}
	}
	if (typed.applies === '') faults.push({ part: 'applies', said: 'Say when it applies.' });
	return faults;
}

/** Whether a target names one value, or groups alone. Anything else is a line of text. */
export function isTarget(target: string): boolean {
	const grouped = groupTargetOf(target);
	return grouped === null ? isValueName(target.trim()) : isGroupsAlone(grouped);
}

/**
 * What is wrong with a modifier, or keeps it from being finished, whether or not
 * somebody touched it. Only what `modifierFaults` says of it stops a save.
 */
export function unfinishedIn(modifier: TypedModifier): readonly Said[] {
	const { was, typed } = modifier;
	const change = changeText(modifier);
	const faults = modifierFaults({ typed: typed ?? { change: fitsFields(change) ?? change, applies: appliesIn(was) } });
	const effect = readModifier(modifierJson(modifier))?.effect;
	const grouped = effect === undefined ? null : groupTargetOf(effect.target);
	if (faults.length > 0 || grouped === null) return faults;
	const [name] = grouped.names;
	if (name !== undefined) return [{ part: 'change', said: mixedGroupList(name) }];
	return grouped.groups.length === 0 ? [{ part: 'change', said: 'This names no group yet, so it changes nothing.' }] : [];
}

/** A modifier as it is read, where nothing is wrong with it and nothing is missing. Null otherwise. */
export function finishedModifier(modifier: TypedModifier): EntryModifier | null {
	return unfinishedIn(modifier).length > 0 ? null : readModifier(modifierJson(modifier));
}

/** A variable as far as a modifier's form shows it. */
export type ListedVariable = Pick<VariablePlace, 'id' | 'name' | 'also'>;

/** The names a game's modifiers use, for the offers and the hints. */
export interface GameNames {
	/** The values they change or read, and those the game lists. */
	values: readonly string[];
	/** Every variable the game lists, groups included and in its own order. Empty where it has no list. */
	variables: readonly ListedVariable[];
	/** What they use that no file lists and that could be listed, groups included: without `mod.` and `.value`. */
	unlisted: readonly string[];
	bonusTypes: readonly string[];
}

/** Every name the modifiers of a game use, but for those of `besides`, and every variable it lists. */
export function gameNames(system: CompendiumSystem, besides: string | null): GameNames {
	const variables = system.variables.map(({ id, name, also }): ListedVariable => ({ id, name, also }));
	const listed = new Set(variables.map(({ id }) => id));
	const values = new Set([...listed].filter(isValueName));
	const unlisted = new Set<string>();
	const types = new Map<string, string>();
	for (const { tie, modifiers } of system.entries) {
		if (besides !== null && tieKey(tie) === tieKey(besides)) continue;
		for (const { effect } of modifiers) {
			const target = effect.target.trim();
			if (isValueName(target)) values.add(target);
			for (const name of namesRead(effect)) values.add(name);
			const used = namesUsed(effect);
			for (const name of [...used.values, ...used.conditions]) {
				const bare = bareName(name);
				if (countsUnder(name, listed) === null && spellingProblem(bare) === null) unlisted.add(bare);
			}
			const { bonusType } = effect;
			if (bonusType !== undefined && !types.has(bonusType.toLowerCase())) types.set(bonusType.toLowerCase(), bonusType);
		}
	}
	const sorted = (names: Iterable<string>): string[] => [...names].sort((a, b) => a.localeCompare(b));
	return { values: sorted(values), variables, unlisted: sorted(unlisted), bonusTypes: sorted(types.values()) };
}

/** How many names a hint lists before it says there are more. */
const LISTED = 5;

/** What is said of a name that no other modifier uses, in a game that lists no variables. */
function unusedSaid(name: string, game: string, { values }: GameNames): string | null {
	if (values.includes(name)) return null;
	const known = values.slice(0, LISTED);
	const listed = series(values.length > known.length ? [...known, 'others'] : known);
	return `No other ${game} modifier uses "${name}".${known.length === 0 ? '' : ` They use ${listed}.`}`;
}

/** What is said of a name that is none of the game's variables. A name is judged as its use is counted. */
function unlistedSaid(name: string, game: string, variables: ReadonlySet<string>, condition: boolean): string | null {
	if (countsUnder(name, variables) !== null) return null;
	const bare = bareName(name);
	const strange = `"${bare}" is not one of ${game}'s variables`;
	const like = sameButCapitals(bare, variables);
	if (like !== null) return `${strange}, but ${like} is. Formulas tell capitals apart.`;
	// One that cannot be listed is not told to be added.
	const fix = spellingProblem(bare) === null ? 'Check the spelling, or add it under Variables.' : 'Check the spelling.';
	return `${strange}. ${fix}${condition ? ' It may also be a field of the record.' : ''}`;
}

/** What is worth saying of a modifier that can be saved. */
export function modifierHints({ typed }: TypedModifier, game: string, names: GameNames): readonly Said[] {
	if (typed === undefined) return [];
	const whole = typeof typed.change === 'string';
	const effect =
		typeof typed.change === 'string'
			? readModifier({ change: typed.change, applies: 'always' })?.effect
			: typed.change;
	if (effect === undefined) return [];
	const hints: Said[] = [];
	const add = (at: ModifierPart, said: string | null): void => {
		const part = whole ? 'change' : at;
		if (said !== null && !hints.some((one) => one.part === part && one.said === said)) hints.push({ part, said });
	};
	const variables = new Set(names.variables.map(({ id }) => id));
	const strange = (part: ModifierPart, used: readonly string[]): void => {
		for (const name of used) {
			add(part, variables.size === 0 ? unusedSaid(name, game, names) : unlistedSaid(name, game, variables, part === 'when'));
		}
	};
	const target = effect.target.trim();
	if (isValueName(target)) strange('target', [target]);
	// A group is judged only against a list, since today's words are of the names that are read.
	else if (variables.size > 0 && groupTargetOf(target) !== null) strange('target', namesUsed({ target, operator: 'add', amount: '' }).values);
	for (const [part, source] of [['amount', effect.amount], ['when', effect.when ?? '']] as const) {
		strange(part, namesRead({ target: '', operator: 'add', amount: source }).filter((name) => name !== target));
		const calls = (nameSpans(source) ?? []).filter(({ text, call }) => call && !RESERVED_NAMES.includes(text));
		for (const name of new Set(calls.map(({ text }) => text))) {
			add(part, `"${name}" is not one of Sheetsmith's own functions. It works only on a layout that defines it.`);
		}
	}
	return hints;
}
