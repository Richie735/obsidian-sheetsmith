/*
 * A modifier's condition, read on the row that holds it (SPEC §5,
 * `docs/features/field-change-conditions.md`).
 *
 * One rule lives here and nowhere else, so the sheet, the modifier form and the
 * compendium picker cannot come to different answers.
 *
 * **What reads as off.** False, 0, blank, or the text `no` or `false`. A field
 * that was a toggle keeps those words in the note once the layout makes it a
 * number, and a record switched off has to stay off. `&&`, `||` and `!` at the
 * outside of the expression read each side that way too, since a picked modifier
 * is stored as `Active && (…)`. Inside `if()`, a function's body and an
 * aggregate's condition the language stays strict.
 */

import { messageOf } from '../error-message';
import { CLEAR_SPELLINGS } from '../parse/flag-spelling';
import { RowValues } from '../types';
import {
	evaluateExpression,
	Expression,
	FunctionEnv,
	parseExpression,
	Scope,
	Value,
} from './expression';

/** What a condition came to. */
export type ConditionReading =
	| { kind: 'holds' }
	| { kind: 'off' }
	| { kind: 'unreadable'; reason: string };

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

/** Read one condition. `scope` is the row's, over the sheet. */
export function readCondition(when: string, scope: Scope, calls: FunctionEnv): ConditionReading {
	const holds = (node: Expression): boolean => {
		if (node.kind === 'binary' && node.op === '&&') return holds(node.left) && holds(node.right);
		if (node.kind === 'binary' && node.op === '||') return holds(node.left) || holds(node.right);
		if (node.kind === 'unary' && node.op === '!') return !holds(node.operand);
		return !readsAsOff(evaluateExpression(node, scope, calls));
	};
	try {
		return holds(parseExpression(when)) ? { kind: 'holds' } : { kind: 'off' };
	} catch (error) {
		return { kind: 'unreadable', reason: messageOf(error) };
	}
}
