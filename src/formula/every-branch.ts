/*
 * What a change could never be worked out from, in any branch of it
 * (`docs/features/compendium.md`, **Q7**).
 *
 * Evaluating a change settles the branch it takes today and says nothing of the
 * rest, since `if()`, `&&` and `||` stop early: an unknown name in the other
 * branch breaks the target on the day a value moves. So this reads the parsed
 * change whole, and the body of every layout function it calls, in the scope the
 * evaluator would give each.
 *
 * **Every sentence is the evaluator's own** (`callProblem` and its neighbours),
 * so a mistake reads the same whichever branch it sits in, and what counts as a
 * wrong call is written once.
 *
 * **Asked of the sheet's own tables, never of a list of ids**: `.value`, `.left`
 * and a `mod.` slot are names there and in no layout. Whether a name *exists* is
 * the question, not whether it works out, so a blank card is no fault.
 *
 * **What it cannot see**, in a branch not taken today:
 * - a loop through another value, or a `mod.` total still being worked out: it
 *   takes working the sheet out to find one;
 * - what a value comes to, so a division by zero or a yes where a number goes;
 * - a name inside `sum()` or `count()` that no row holds, which may be a column
 *   of rows that are not there yet, and the target itself inside one over a list
 *   that is empty today.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import {
	AGGREGATE_NAMES,
	callProblem,
	Expression,
	FunctionLibrary,
	noSelfProblem,
	ownResultProblem,
	parseExpression,
	SELF_KEYWORD,
	valueProblem,
} from './expression';
import { MODIFIER_NAMESPACE } from './modifiers';
import { RowLookup } from './rows';
import { TypedEffect } from '../types';

/** The sheet, as far as this has to ask it. */
export interface SheetNames {
	/** Whether the sheet's name table holds this name, dotted and `mod.` ones included. */
	has: (name: string) => boolean;
	library: FunctionLibrary;
	rows: RowLookup;
}

/** What answers a name before the sheet does, where it sits. */
interface Around {
	/** The lists being walked, nearest first: each one's rows answer before what is outside it. */
	lists: readonly string[];
	/** The record's own names, or a layout function's parameters inside its body. */
	near: ReadonlySet<string>;
}

/**
 * The first fault in a change's amount or condition, as the evaluator would say
 * it, or null. `own` is the names its own record answers first, and `targets`
 * every value it changes, a group's members each by name.
 */
export function faultInAnyBranch(
	{ amount, option, when }: TypedEffect,
	own: ReadonlySet<string>,
	targets: ReadonlySet<string>,
	{ has, library, rows }: SheetNames,
): string | null {
	/** Functions whose bodies are read already, since what a body reads never turns on its caller. */
	const read = new Set<string>();
	/** Functions being read, outermost first. */
	const reading = new Set<string>();

	/** The rows a list holds now, or none where it cannot say. */
	const held = (list: string) => {
		const found = rows(list, 'sum');
		return 'rows' in found ? found.rows : [];
	};

	const inName = (name: string, { lists, near }: Around): string | null => {
		const walked = lists.map(held);
		if (walked.some((list) => list.some((row) => Object.hasOwn(row.values, name)))) return null;
		if (near.has(name)) return null;
		// Its own total is part of the value too.
		const value = name.startsWith(`${MODIFIER_NAMESPACE}.`) ? name.slice(MODIFIER_NAMESPACE.length + 1) : name;
		if (targets.has(value) && walked.every((list) => list.length > 0)) {
			return `it reads "${name}", the value it changes`;
		}
		if (has(name)) return null;
		const problem = valueProblem(name, library);
		if (problem === null) return inBody(name);
		// A row may come to hold any name but a `mod.` one, which is the sheet's alone.
		return lists.length > 0 && value === name ? null : problem;
	};

	const inBody = (name: string): string | null => {
		const defined = library.get(name);
		if (defined === undefined || read.has(name)) return null;
		if (reading.has(name)) return ownResultProblem(name);
		reading.add(name);
		// Parameters and then the sheet: nothing of the caller's reaches a body.
		const fault = first([defined.body], { lists: [], near: new Set(defined.params) });
		reading.delete(name);
		read.add(name);
		return fault;
	};

	const first = (nodes: readonly Expression[], around: Around): string | null => {
		for (const node of nodes) {
			const fault = inNode(node, around);
			if (fault !== null) return fault;
		}
		return null;
	};

	const inNode = (node: Expression, around: Around): string | null => {
		switch (node.kind) {
			case 'num':
			case 'bool':
				return null;
			case 'name':
				return inName(node.name, around);
			case 'unary':
				return inNode(node.operand, around);
			case 'binary':
				return first([node.left, node.right], around);
			case 'call': {
				const { name, args } = node;
				const problem = callProblem(name, args, library);
				const [table, ...each] = args;
				if (AGGREGATE_NAMES.includes(name)) {
					if (problem !== null || table?.kind !== 'name') return problem;
					if (table.name === SELF_KEYWORD) return noSelfProblem(name);
					const found = rows(table.name, name);
					if ('error' in found) return found.error;
					return first(each, { ...around, lists: [table.name, ...around.lists] });
				}
				// The evaluator counts `if()`'s arguments before it reads one, and any
				// other call's after.
				if (name === 'if') return problem ?? first(args, around);
				return first(args, around) ?? problem ?? inBody(name);
			}
		}
	};

	// A dropdown's option is a word and not a formula.
	for (const text of [option === undefined ? amount : '', when ?? '']) {
		let parsed: Expression;
		try {
			parsed = parseExpression(text);
		} catch {
			// The evaluator says why text does not parse, in any branch of it.
			continue;
		}
		const fault = inNode(parsed, { lists: [], near: own });
		if (fault !== null) return fault;
	}
	return null;
}
