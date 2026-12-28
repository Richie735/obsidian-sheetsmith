/*
 * A modifier's condition, read on the row that holds it (SPEC §5,
 * `docs/features/field-change-conditions.md`).
 *
 * Two rules live here and nowhere else, so the sheet, the modifier form and the
 * compendium picker cannot come to different answers.
 *
 * **What reads as off.** False, 0, blank, or the text `no` or `false`. A field
 * that was a toggle keeps those words in the note once the layout makes it a
 * number, and a record switched off has to stay off. `&&`, `||` and `!` at the
 * outside of the expression read each side that way too, since a picked modifier
 * is stored as `Active && (…)`. Inside `if()`, a function's body and an
 * aggregate's condition the language stays strict.
 *
 * **When a condition is at fault**, which stops its own modifier and leaves the
 * value alone, rather than refusing the value. Asked only once a condition has
 * failed, and only about the one thing the evaluator stopped at (`Stop`).
 */

import { messageOf } from '../error-message';
import { CLEAR_SPELLINGS } from '../parse/flag-spelling';
import { RowValues } from '../types';
import {
	evaluateExpression,
	Expression,
	FormulaError,
	FunctionEnv,
	LITERAL_NAMES,
	nameSpans,
	parseExpression,
	Scope,
	Stop,
	Value,
} from './expression';

/** What a condition came to. */
export type ConditionReading =
	| { kind: 'holds' }
	| { kind: 'off' }
	/** It asks for something the sheet has not got yet, so the value waits (`?`). */
	| { kind: 'unreadable'; reason: string }
	/** Nothing the character holds could settle it. The reason is a clause. */
	| { kind: 'fault'; reason: string };

/**
 * The scope a modifier's expressions see: the enrolling row's names, layered
 * over the sheet.
 *
 * The row wins, which is what makes `Equipped` mean this row's cell rather than
 * some component that happens to publish the name — the same way a component's
 * own data shadows the sheet in `fieldReaders`. `rowValues` has already layered
 * the row's stored cells, its declared values and its computed columns, so what
 * a modifier is evaluated against is the same account of the row the cells on
 * screen are.
 */
export function rowScope(row: RowValues, base: Scope): Scope {
	return (name) => (Object.hasOwn(row.values, name) ? row.values[name] : base(name));
}

/** Whether what a condition came to reads as off. */
export function readsAsOff(value: Value): boolean {
	if (typeof value !== 'string') return value === false || value === 0;
	const text = value.trim().toLowerCase();
	return text === '' || CLEAR_SPELLINGS.has(text);
}

/** Read one condition on one row. `scope` is that row's, over the sheet. */
export function readCondition(
	when: string,
	row: RowValues,
	scope: Scope,
	calls: FunctionEnv,
): ConditionReading {
	const env: FunctionEnv = { ...calls, condition: true };
	const holds = (node: Expression): boolean => {
		if (node.kind === 'binary' && node.op === '&&') return holds(node.left) && holds(node.right);
		if (node.kind === 'binary' && node.op === '||') return holds(node.left) || holds(node.right);
		if (node.kind === 'unary' && node.op === '!') return !holds(node.operand);
		return !readsAsOff(evaluateExpression(node, scope, env));
	};
	try {
		return holds(parsed(when)) ? { kind: 'holds' } : { kind: 'off' };
	} catch (error) {
		const reason = messageOf(error);
		const fault = error instanceof FormulaError ? faultOf(error, row, calls) : null;
		return fault === null ? { kind: 'unreadable', reason } : { kind: 'fault', reason: fault };
	}
}

/** Parse a condition, saying so where its text is what is wrong. */
function parsed(when: string): Expression {
	try {
		return parseExpression(when);
	} catch (error) {
		throw new FormulaError(messageOf(error), { kind: 'text' });
	}
}

/** Why the condition is at fault, or null where the value should wait instead. */
function faultOf(error: FormulaError, row: RowValues, { declares }: FunctionEnv): string | null {
	const { stop } = error;
	if (stop === undefined) return null;
	switch (stop.kind) {
		case 'text':
			return `its condition cannot be read: ${clause(error.message)}`;
		case 'call':
			if (stop.known) return `its condition cannot be worked out: ${clause(error.message)}`;
			return declares === undefined || declares.call(stop.name)
				? null
				: `its condition uses "${stop.name}()", and this layout has no function called that`;
		case 'rows':
			if (declares === undefined || declares.troubled(stop.id)) return null;
			return stop.why === 'none'
				? `its condition counts the rows of "${stop.id}", which holds none`
				: nothingCalled(stop.id);
		case 'name':
			return nameFault(stop, row, declares);
	}
}

function nameFault(
	{ name, around }: Extract<Stop, { kind: 'name' }>,
	row: RowValues,
	declares: FunctionEnv['declares'],
): string | null {
	let unread: string | null = null;
	for (const rows of [...around, [row]]) {
		for (const one of rows) {
			if (Object.hasOwn(one.values, name)) return null;
			if (one.unread === undefined || !Object.hasOwn(one.unread, name)) continue;
			const why = one.unread[name] ?? null;
			if (why === null) return null;
			unread ??= why;
		}
	}
	// A value of the sheet by that name is what the condition reads once the
	// row's own field gives it nothing, so a blank one is still waiting for data.
	if (declares === undefined || declares.name(name) || declares.call(name)) return null;
	return unread === null ? nothingCalled(name) : `its condition reads "${name}", which is ${unread}`;
}

function nothingCalled(name: string): string {
	return `its condition reads "${name}", and nothing on this sheet is called that`;
}

/** The engine's sentence as the end of another: no capital, no full stop. */
function clause(sentence: string): string {
	return `${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`.replace(/\.$/, '');
}

/**
 * Whether a condition's text could turn out to be at fault on this row, without
 * evaluating anything.
 *
 * **Wide on purpose.** It bounds which values may open the modifier walk to look
 * for a stopped modifier (`sheet.ts`), so a miss would hide a mark and an extra
 * one costs a question. Any call counts, since only the evaluator knows what an
 * aggregate finds.
 */
export function mayBeAtFault(when: string, row: RowValues, { declares }: FunctionEnv): boolean {
	try {
		parseExpression(when);
	} catch {
		return true;
	}
	return (nameSpans(when) ?? []).some(
		({ text, call }) =>
			call ||
			(!Object.hasOwn(row.values, text) &&
				!LITERAL_NAMES.includes(text) &&
				declares !== undefined &&
				!declares.name(text)),
	);
}
