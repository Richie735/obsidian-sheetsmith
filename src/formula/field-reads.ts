/*
 * What a modifier typed on a record reads of one field of its list, by name
 * (`docs/features/field-change-conditions.md`, 4).
 *
 * One reader for a rename, which rewrites those reads, its Undo, the layout's own
 * places that name the field, and the notice after a removal or a change of type:
 * each has to mean the same thing by "reads it".
 *
 * **The record's field wins over the sheet**, and inside `sum()` and `count()` the
 * walked row's field wins over the record's. So a read there belongs to this list
 * where the call walks this list, to the other list where that one has a field of
 * the name, and to the record otherwise.
 */

import { partExpressions } from '../parse/modifier-cell';
import { Expression, parseExpression } from './expression';
import { typedEffectOf } from './modifier-definitions';
import { bareReads, BareRead } from './rename-names';

/** Which lists have a field of a name, for a read inside an aggregate. */
export interface FieldOwner {
	/** The id of the list whose field this is. */
	list: string;
	/** Ids of the other components whose rows hold the name too. */
	others: readonly string[];
}

/** The reads of `name` in `source` that mean this list's field, or null where it does not tokenize. */
export function fieldReads(source: string, name: string, owner: FieldOwner): BareRead[] | null {
	return bareReads(source, name)?.filter(({ walked }) => reaches(walked, owner)) ?? null;
}

/** Whether a name read over these rows gets past every other list's own field of it. */
function reaches(walked: readonly string[], { list, others }: FieldOwner): boolean {
	const nearest = walked.find((id) => id === list || others.includes(id));
	return nearest === undefined || nearest === list;
}

/**
 * Whether a condition compares the field by `==` or `!=` with something that may be a
 * yes or no, or hands it to `&&`, `||` or `!` inside such a comparison.
 *
 * Those are the places outside a call where a stored `yes` is one thing in a toggle and
 * another in a field that keeps it as text: the outside of a condition reads both as on,
 * and arithmetic takes neither (`condition.ts`). A comparison with a number is false of
 * both, so it is not one of them.
 */
export function comparedAsFlag(when: string, name: string): boolean {
	let root: Expression;
	try {
		root = parseExpression(when);
	} catch {
		return false;
	}
	const isField = (node: Expression): boolean => node.kind === 'name' && node.name === name;
	/** What sits under a sign that takes only a yes or no, or null where the node is not one. */
	const flags = (node: Expression): Expression[] | null =>
		node.kind === 'unary' && node.op === '!'
			? [node.operand]
			: node.kind === 'binary' && (node.op === '&&' || node.op === '||')
				? [node.left, node.right]
				: null;
	const numeric = (node: Expression): boolean =>
		node.kind === 'num' ||
		(node.kind === 'unary' && node.op === '-') ||
		(node.kind === 'binary' && ['+', '-', '*', '/', '%'].includes(node.op));
	/** `inside`: within a comparison, where those signs refuse text. */
	const found = (node: Expression, inside: boolean): boolean => {
		const under = flags(node);
		if (under !== null) return under.some((one) => (inside && isField(one)) || found(one, inside));
		if (node.kind !== 'binary' || (node.op !== '==' && node.op !== '!=')) return false;
		const { left, right } = node;
		if ((isField(left) && !numeric(right)) || (isField(right) && !numeric(left))) return true;
		return found(left, true) || found(right, true);
	};
	return found(root, false);
}

/** Two names of one field, before and after, as each list's rows hold them. */
export interface FieldNames {
	from: string;
	to: string;
	list: string;
	/** Ids of the other components whose rows hold each name. */
	others: { from: readonly string[]; to: readonly string[] };
}

/** What one expression reads of a field that is changing its name. */
export type ExpressionVerdict =
	| { kind: 'none' }
	/** It does not tokenize, so nothing can be said of what it reads. */
	| { kind: 'unread' }
	/** It reads the new name already and not the old one. */
	| { kind: 'new' }
	/** It reads both, or the new name would be another list's where the old one sits. */
	| { kind: 'both' }
	| { kind: 'old'; text: string };

/** Judge one expression, and rewrite it where it reads the old name alone. */
export function renameInExpression(source: string, names: FieldNames): ExpressionVerdict {
	const { from, to, list, others } = names;
	const old = fieldReads(source, from, { list, others: others.from });
	const held = fieldReads(source, to, { list, others: others.to });
	if (old === null || held === null) return { kind: 'unread' };
	if (old.length === 0) return { kind: held.length === 0 ? 'none' : 'new' };
	if (held.length > 0 || old.some(({ walked }) => !reaches(walked, { list, others: others.to }))) {
		return { kind: 'both' };
	}
	let text = '';
	let at = 0;
	for (const read of old) {
		text += source.slice(at, read.start) + to;
		at = read.end;
	}
	return { kind: 'old', text: text + source.slice(at) };
}

/** What one modifier reads of the field, over its amount and its condition together. */
export type ModifierVerdict =
	| { kind: 'none' }
	/** An expression of it cannot be read: whether its text holds each name. */
	| { kind: 'unread'; mentions: { from: boolean; to: boolean } }
	| { kind: 'new' }
	| { kind: 'both' }
	| {
			kind: 'old';
			/** The modifier with the name changed, or null where that would not read back. */
			text: string | null;
			/** Whether its condition is one of the places that read it. */
			condition: boolean;
	  };

/** Judge one part of a modifier cell. A part naming a layout definition reads nothing here. */
export function renameInModifier(part: string, names: FieldNames): ModifierVerdict {
	const at = partExpressions(part);
	if (at === null) return { kind: 'none' };
	const spans = [at.amount, at.when].filter((span) => span !== undefined);
	const verdicts = spans.map((span) => ({ span, verdict: renameInExpression(span.text, names) }));
	const has = (kind: ExpressionVerdict['kind']): boolean =>
		verdicts.some(({ verdict }) => verdict.kind === kind);
	if (has('unread')) {
		const mentions = (name: string): boolean => spans.some(({ text }) => mentionsName(text, name));
		return { kind: 'unread', mentions: { from: mentions(names.from), to: mentions(names.to) } };
	}
	if (has('both') || (has('old') && has('new'))) return { kind: 'both' };
	if (has('new')) return { kind: 'new' };
	if (!has('old')) return { kind: 'none' };
	let text = part;
	// From the end, so an earlier offset still holds.
	for (const { span, verdict } of [...verdicts].sort((a, b) => b.span.start - a.span.start)) {
		if (verdict.kind !== 'old') continue;
		text = text.slice(0, span.start) + verdict.text + text.slice(span.start + span.text.length);
	}
	return {
		kind: 'old',
		text: readsBack(part, text, names) ? text : null,
		condition: verdicts.some(({ span, verdict }) => span === at.when && verdict.kind === 'old'),
	};
}

/** Whether `next` is `part` with its two expressions renamed and nothing else read differently. */
function readsBack(part: string, next: string, names: FieldNames): boolean {
	const before = typedEffectOf(part);
	const after = typedEffectOf(next);
	if (before === null || after === null) return false;
	const renamed = (source: string): string => {
		const verdict = renameInExpression(source, names);
		return verdict.kind === 'old' ? verdict.text : source;
	};
	const { amount, when } = before;
	const wanted = {
		...before,
		amount: renamed(amount),
		...(when === undefined ? {} : { when: renamed(when) }),
	};
	return JSON.stringify(wanted) === JSON.stringify(after);
}

/** Whether text that cannot be read holds a name, as a whole word. */
function mentionsName(text: string, name: string): boolean {
	const word = /[A-Za-z0-9_]/;
	for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
		const before = text[at - 1] ?? '';
		const after = text[at + name.length] ?? '';
		if (!word.test(before) && !word.test(after)) return true;
	}
	return false;
}
