/*
 * Formula expressions (SPEC §5).
 *
 * A real tokenizer and recursive descent parser, never eval(): layouts are
 * shareable files, so evaluating them as code would be an injection vector.
 *
 * This is the expression core: it evaluates one expression against a
 * name-lookup scope, and calls the layout's own functions. The syntax those
 * functions are written in lives in functions.ts, which parses definitions
 * into the FunctionLibrary this module evaluates against.
 */

import { RowValues } from '../types';
import type { Declarations } from './declared';
import { NO_ROWS, RowLookup, RowSetResult } from './rows';

export type Value = number | boolean | string;

/** Resolves a referenced name, or undefined when nothing has that name. */
export type Scope = (name: string) => Value | undefined;

/** A scope holding nothing, for the paths that have no sheet around them. */
export const EMPTY_SCOPE: Scope = () => undefined;

/**
 * A parsed expression. Opaque: hold one, hand it back to evaluateExpression.
 * Function bodies are parsed once when the library is built rather than on
 * every call, which is also what catches a syntax error while the user is
 * looking at the definition instead of at a card reading "?".
 */
export type Expression = Node;

/** One function the layout defines (SPEC §5). */
export interface FunctionDefinition {
	name: string;
	params: readonly string[];
	body: Expression;
}

/** The layout's function library, by function name. */
export type FunctionLibrary = ReadonlyMap<string, FunctionDefinition>;

/** For every path that has no layout around it. */
export const NO_FUNCTIONS: FunctionLibrary = new Map();

/**
 * Where a sum stops being exact.
 *
 * Sums are floating point, so a column of tenths would otherwise read
 * 0.30000000000000004; past six decimals is not a weight anyone typed.
 *
 * A function rather than the bare number, because the number was never the
 * duplication worth removing: two callers round — a Table's own total under the
 * column, and `sum()` over the same rows — and sharing only the constant left
 * `Math.round(x * P) / P` written out at both, which drifts by a `floor` or a
 * missing divide. The feature spec expected both call sites to be inside
 * table.ts, and one of them cannot be: the aggregate's loop evaluates an
 * expression per row in the row's own scope, so it lives in the evaluator. That
 * makes this the one thing crossing the boundary, which is the smallest thing
 * that can (PATTERNS §1's policy tier, applied to the policy rather than to its
 * constant).
 */
export function roundSum(total: number): number {
	return Math.round(total * TOTAL_PRECISION) / TOTAL_PRECISION;
}

/** The precision `roundSum` holds to. Read it there rather than applying it. */
const TOTAL_PRECISION = 1e6;

interface Builtin {
	/** Fixed argument count, or null for "one or more". */
	arity: number | null;
	apply: (args: number[]) => number;
}

/**
 * The standard helpers (SPEC §5), as a table rather than a switch so that the
 * reserved list below can be derived from it.
 *
 * A Map, not an object, and for the same reason the field resolver spells out
 * its own-property check: a formula naming `constructor` or `toString` must
 * fall through to "unknown function", not find something inherited from
 * Object.prototype and be told its arity is wrong. Keyed the way
 * `FunctionLibrary` already is, so a lookup here and a lookup there behave
 * alike.
 *
 * Every entry takes numbers and returns one; a helper needing anything else
 * would be a different shape and should say so rather than widen this.
 */
const BUILTINS: ReadonlyMap<string, Builtin> = new Map<string, Builtin>([
	['floor', { arity: 1, apply: (args) => Math.floor(args[0] as number) }],
	['ceil', { arity: 1, apply: (args) => Math.ceil(args[0] as number) }],
	['round', { arity: 1, apply: (args) => Math.round(args[0] as number) }],
	['abs', { arity: 1, apply: (args) => Math.abs(args[0] as number) }],
	['min', { arity: null, apply: (args) => Math.min(...args) }],
	['max', { arity: null, apply: (args) => Math.max(...args) }],
]);

/**
 * How many arguments each aggregate takes, and what to say when it was given
 * some other number.
 *
 * `sum(<table>, <expression>, [<condition>])` and `count(<table>,
 * [<condition>])`. Written out per aggregate rather than derived from a shape,
 * because the message is the whole value of the entry: "takes 2 or 3
 * arguments" names the fault, and PATTERNS §4 wants the fix.
 */
interface Aggregate {
	/** Arguments before the optional condition, the component reference included. */
	least: number;
	wrongCount: string;
}

const AGGREGATES: ReadonlyMap<string, Aggregate> = new Map<string, Aggregate>([
	[
		'sum',
		{
			least: 2,
			wrongCount:
				'sum() takes a table, what to add up, and optionally a condition.',
		},
	],
	[
		'count',
		{ least: 1, wrongCount: 'count() takes a table, and optionally a condition.' },
	],
]);

/**
 * The calls that walk a component's rows, in declaration order.
 *
 * Derived from the table above rather than listed beside it, which is
 * `RESERVED_NAMES`' own rule one entry over and for the same reason: two lists
 * that must agree eventually will not, and the failure is silent. Measured
 * direction of drift for *this* set — a third aggregate would parse and evaluate
 * perfectly while `formula/completion.ts` never recognised its argument
 * positions and the configuration panel's inventory never offered it, so an
 * author would get a working call the editor behaved as though did not exist.
 */
export const AGGREGATE_NAMES: readonly string[] = [...AGGREGATES.keys()];

/**
 * The two literals, which tokenize as names and name nothing: the parser reads
 * them before it looks any name up. One list for the three readers — the
 * reserved names below, the parser, and a paste's reading of which names are
 * component ids (`rename-names.ts`).
 */
export const LITERAL_NAMES: readonly string[] = ['true', 'false'];

/**
 * Names a layout function may not take, since a formula reading `floor` must
 * mean the one thing everywhere (SPEC §5).
 *
 * Derived from the table above rather than listed beside it: two lists that
 * must agree eventually will not, and the failure is silent — a helper added
 * to one but not the other becomes a name a layout can shadow, which is the
 * rule this constant exists to enforce. Only the names that are not table
 * entries are written out, and each says why it is not one.
 */
export const RESERVED_NAMES: readonly string[] = [
	...BUILTINS.keys(),
	// Lazy in its branches, so evalNode handles it rather than callBuiltin.
	'if',
	// Lazy in every argument but the first, which is not a value at all: the
	// aggregates evaluate their arguments once per row, in the row's own scope.
	// evalNode handles them for the same reason it handles `if`. Spread rather
	// than written out, so this list and the aggregate table cannot disagree
	// about which calls exist — the same derivation `BUILTINS` gets above.
	...AGGREGATE_NAMES,
	// Literals the parser reads before it looks any name up.
	...LITERAL_NAMES,
];

/**
 * Whether a formula could reference this text as a name.
 *
 * One segment, not a dotted path: the callers are naming *part* of a reference —
 * a component's id, or a value it publishes as `<id>.<name>` — and a dot inside
 * one of those would publish a name with more segments than the contract has,
 * able to collide with the `.value` every entry already answers to.
 *
 * Asked here rather than restated by each caller. A hyphen is the trap this
 * exists for: `armour-class` tokenises as `armour` minus `class`, so the name
 * reads as arithmetic over two names that do not exist and the formula fails a
 * long way from the actual mistake.
 */
export function isName(text: string): boolean {
	return ONE_NAME.test(text);
}

/**
 * What an expression may reach beyond the scope it is evaluated in. Every
 * member is optional and every one has an empty answer, because the paths with
 * no layout and no sheet around them are real: a component rendered on its own,
 * a formula in a test.
 */
export interface FunctionEnv {
	/** The layout's own functions (SPEC §5). */
	library?: FunctionLibrary;
	/**
	 * What a function body sees besides its own parameters: the sheet, and
	 * never the scope of whoever called it. A function is not a macro —
	 * `mod(score)` must mean the same arithmetic on every card, not quietly
	 * read the `value` of the one that happened to call it.
	 */
	base?: Scope;
	/**
	 * The rows an aggregate may walk, by component id. Absent where there is no
	 * sheet around the expression, and then every aggregate fails saying the
	 * table it named is not on the sheet — which is the truth there.
	 */
	rows?: RowLookup;
	/**
	 * This expression's own rows, for `sum(self, …)` and `count(self, …)`
	 * (SPEC §5), where `id` is the component the guard below is keyed on and
	 * `build` returns them. Absent everywhere the expression is not one of a
	 * component's own rows — most fields, on every component but a Roster.
	 */
	self?: { id: string; build: () => readonly RowValues[] };
	/**
	 * The guard against a `self` walk re-entering itself, shared for the life
	 * of one sheet build (`resolve.ts`'s `FormulaEnv.selfGuard`) rather than
	 * per evaluation: the ring this catches crosses several separate
	 * evaluations — a row's computed column reads `stat`, which resolves the
	 * stat's own `derived`, which aggregates `self` back over that same
	 * column — so a guard reset per `evaluate()` call would never see it.
	 * Defaults to a fresh, empty one, which guards nothing and is the correct
	 * answer for a `self` that is never read.
	 */
	selfGuard?: Set<string>;
	/**
	 * True where this expression is a modifier's own condition, so an error says
	 * what in its text it stopped at (`Stop`). Only `condition.ts` sets it.
	 */
	condition?: true;
	/**
	 * What the sheet and its layout declare, for `condition.ts` to tell a name
	 * nothing has from one the character has not filled in (`declared.ts`).
	 * Absent where there is no sheet, and then nothing is known to be missing.
	 */
	declares?: Declarations;
	/**
	 * Never set, and here only so the compiler refuses a `FormulaEnv` passed
	 * where this is wanted.
	 *
	 * The two share `library` and `rows`, and `base` is optional, so without
	 * this the sheet-wide environment satisfies this one structurally with its
	 * `sheet` ignored as an excess property and `base` silently absent — and a
	 * function body would then see nothing where production hands it the whole
	 * sheet. Nothing would fail until a body read a name off the sheet, and then
	 * it would fail in a way it cannot fail in the app. `callsFrom` in resolve.ts
	 * is the conversion; this is what makes reaching for it obligatory rather
	 * than remembered.
	 */
	sheet?: never;
}

/** Library, body scope, and the guard against a function that calls itself. */
interface Runtime {
	library: FunctionLibrary;
	base: Scope;
	rows: RowLookup;
	active: Set<string>;
	self?: { id: string; build: () => readonly RowValues[] };
	selfGuard: Set<string>;
	/** Whether the text being evaluated is a condition's own (`Stop`). */
	own: boolean;
}

/**
 * What an expression stopped at, where that is written in a condition's own
 * text (`docs/features/field-change-conditions.md`, 2).
 *
 * The message cannot say it: a value nobody filled in and a misspelled name both
 * read "Unknown name". **Absent for a failure inside a function's body or inside
 * another value**, because the condition is right there and something it reads is
 * not. Whether what it names is at fault is `condition.ts`'s to judge.
 */
export type Stop =
	/** The text does not parse. */
	| { kind: 'text' }
	/** A name with no value, and the rows of each aggregate around it, nearest first. */
	| { kind: 'name'; name: string; around: readonly (readonly RowValues[])[] }
	/** A call that cannot run: a function nothing defines, or the wrong arguments. */
	| { kind: 'call'; name: string; known: boolean }
	/** An aggregate over something with no rows, or over nothing at all. */
	| { kind: 'rows'; id: string; why: 'missing' | 'none' };

export class FormulaError extends Error {
	readonly stop: Stop | undefined;

	constructor(message: string, stop?: Stop) {
		super(message);
		this.name = 'FormulaError';
		this.stop = stop;
	}
}

type Token =
	| { kind: 'number'; value: number }
	| {
			kind: 'name';
			value: string;
			/** Where the name sits in the source, for `nameSpans`; the parser reads neither. */
			start: number;
			end: number;
	  }
	| { kind: 'op'; value: string }
	| { kind: 'end' };

type Node =
	| { kind: 'num'; value: number }
	| { kind: 'bool'; value: boolean }
	| { kind: 'name'; name: string }
	| { kind: 'call'; name: string; args: Node[] }
	| { kind: 'unary'; op: string; operand: Node }
	| { kind: 'binary'; op: string; left: Node; right: Node };

const TWO_CHAR_OPS = ['<=', '>=', '==', '!=', '&&', '||'];
const ONE_CHAR_OPS = '+-*/%(),<>!';

/**
 * The operators that compare two numbers rather than work one out: handed a
 * yes or no they keep asNumber's plain sentence (see `asArithmetic`).
 */
const COMPARISON_OPS: ReadonlySet<string> = new Set(['<', '<=', '>', '>=']);
const NUMBER = /^\d+(\.\d+)?/;

/**
 * One segment of a name: a letter or an underscore, then letters, digits and
 * underscores (SPEC §5). Built once and shared, rather than written out in each
 * of the three forms below, because this is the grammar every referencable name
 * in the plugin is measured against — a component id, a published value, a
 * column total — and three copies of it drift into three different answers to
 * "what can a formula read?".
 */
const SEGMENT = '[A-Za-z_][A-Za-z0-9_]*';

/** A name, or a dotted path of them: `prof`, `abilities.DEX.value`. */
const NAME = new RegExp(`^${SEGMENT}(?:\\.${SEGMENT})*`);

const ONE_NAME = new RegExp(`^${SEGMENT}$`);

function tokenize(source: string): Token[] {
	const tokens: Token[] = [];
	let rest = source;
	while (rest.length > 0) {
		const trimmed = rest.replace(/^\s+/, '');
		if (trimmed === '') break;
		rest = trimmed;

		const number = NUMBER.exec(rest);
		if (number) {
			tokens.push({ kind: 'number', value: Number(number[0]) });
			rest = rest.slice(number[0].length);
			continue;
		}
		const name = NAME.exec(rest);
		if (name) {
			const start = source.length - rest.length;
			tokens.push({
				kind: 'name',
				value: name[0],
				start,
				end: start + name[0].length,
			});
			rest = rest.slice(name[0].length);
			continue;
		}
		const two = rest.slice(0, 2);
		if (TWO_CHAR_OPS.includes(two)) {
			tokens.push({ kind: 'op', value: two });
			rest = rest.slice(2);
			continue;
		}
		const one = rest[0] as string;
		if (ONE_CHAR_OPS.includes(one)) {
			tokens.push({ kind: 'op', value: one });
			rest = rest.slice(1);
			continue;
		}
		// A reader who knows a spreadsheet or a programming language reaches
		// for `x ? 1 : 0`, and "unexpected character" tells them only that
		// they guessed wrong, not what to write. The language has no ternary
		// on purpose (SPEC §5): if() is the one way to choose, so the sentence
		// names it. A `:` gets the sentence only as the second half of that
		// guess, after a `?`, and the tokens are read left to right, so the
		// `?` is always the character that throws: a `:` reaching here has no
		// `?` before it, and a lone colon such as `level: 3` is some other
		// mistake, which the plain sentence fits better than a ternary would.
		if (one === '?') {
			throw new FormulaError(
				'A formula has no "? :". Write if(<condition>, <then>, <otherwise>) instead.',
			);
		}
		throw new FormulaError(`Unexpected character "${one}" in formula.`);
	}
	tokens.push({ kind: 'end' });
	return tokens;
}

class Parser {
	private tokens: Token[];
	private pos = 0;

	constructor(tokens: Token[]) {
		this.tokens = tokens;
	}

	private peek(): Token {
		return this.tokens[this.pos] as Token;
	}

	private takeOp(...ops: string[]): string | null {
		const token = this.peek();
		if (token.kind === 'op' && ops.includes(token.value)) {
			this.pos++;
			return token.value;
		}
		return null;
	}

	private expectOp(op: string): void {
		if (this.takeOp(op) === null) {
			throw new FormulaError(`Expected "${op}" in formula.`);
		}
	}

	parse(): Node {
		const node = this.parseOr();
		if (this.peek().kind !== 'end') {
			throw new FormulaError('Unexpected trailing input in formula.');
		}
		return node;
	}

	private parseOr(): Node {
		let left = this.parseAnd();
		let op;
		while ((op = this.takeOp('||')) !== null) {
			left = { kind: 'binary', op, left, right: this.parseAnd() };
		}
		return left;
	}

	private parseAnd(): Node {
		let left = this.parseComparison();
		let op;
		while ((op = this.takeOp('&&')) !== null) {
			left = { kind: 'binary', op, left, right: this.parseComparison() };
		}
		return left;
	}

	private parseComparison(): Node {
		let left = this.parseAdditive();
		let op;
		while ((op = this.takeOp('==', '!=', '<=', '>=', '<', '>')) !== null) {
			left = { kind: 'binary', op, left, right: this.parseAdditive() };
		}
		return left;
	}

	private parseAdditive(): Node {
		let left = this.parseMultiplicative();
		let op;
		while ((op = this.takeOp('+', '-')) !== null) {
			left = { kind: 'binary', op, left, right: this.parseMultiplicative() };
		}
		return left;
	}

	private parseMultiplicative(): Node {
		let left = this.parseUnary();
		let op;
		while ((op = this.takeOp('*', '/', '%')) !== null) {
			left = { kind: 'binary', op, left, right: this.parseUnary() };
		}
		return left;
	}

	private parseUnary(): Node {
		const op = this.takeOp('-', '!');
		if (op !== null) {
			return { kind: 'unary', op, operand: this.parseUnary() };
		}
		return this.parsePrimary();
	}

	private parsePrimary(): Node {
		const token = this.peek();
		if (token.kind === 'number') {
			this.pos++;
			return { kind: 'num', value: token.value };
		}
		if (token.kind === 'name') {
			this.pos++;
			if (token.value === 'true') return { kind: 'bool', value: true };
			if (token.value === 'false') return { kind: 'bool', value: false };
			if (this.takeOp('(') !== null) {
				const args: Node[] = [];
				if (this.takeOp(')') === null) {
					do {
						args.push(this.parseOr());
					} while (this.takeOp(',') !== null);
					this.expectOp(')');
				}
				return { kind: 'call', name: token.value, args };
			}
			return { kind: 'name', name: token.value };
		}
		if (token.kind === 'op' && token.value === '(') {
			this.pos++;
			const inner = this.parseOr();
			this.expectOp(')');
			return inner;
		}
		throw new FormulaError('Expected a value in formula.');
	}
}

function asNumber(value: Value, context: string): number {
	if (typeof value !== 'number') {
		throw new FormulaError(`${context} needs a number, got "${String(value)}".`);
	}
	return value;
}

/**
 * An arithmetic operand, which is asNumber with one mistake given its own
 * sentence rather than "needs a number, got true". A checkbox, a toggle cell
 * and a flag are yes or no to a formula, and an author adding them up writes
 * `inspired * 1` expecting the 1 a spreadsheet would give. The language has no
 * numeric meaning for yes and no (SPEC §5), so the answer is to name the
 * if() that makes one rather than to coerce here — the same shape sum()'s
 * refusal of a yes/no column takes.
 *
 * Arithmetic only, deliberately: a comparison handed yes or no is nearly
 * always a chained `1 < x < 3`, where if() is the wrong fix, and a helper such
 * as max() over flags wants `||`, so both keep asNumber's plain sentence.
 * Where the operand is a bare name, the sentence spells the if() with it, so
 * the fix can be copied as it stands.
 */
function asArithmetic(value: Value, operand: Node, context: string): number {
	if (typeof value === 'boolean') {
		const condition = operand.kind === 'name' ? operand.name : '<condition>';
		throw new FormulaError(
			`${context} needs a number, and a yes or no is not one. Write if(${condition}, 1, 0) to make it 1 or 0.`,
		);
	}
	return asNumber(value, context);
}

function asBoolean(value: Value, context: string): boolean {
	if (typeof value !== 'boolean') {
		throw new FormulaError(`${context} needs true or false, got "${String(value)}".`);
	}
	return value;
}

/*
 * **What the text of a call or a name can be wrong about, said once.** The
 * evaluator throws these for the branch it takes, and `every-branch.ts` asks
 * them of every branch, so one mistake has one sentence and one rule wherever it
 * sits.
 */

/** Why this call cannot run whatever its arguments come to, or null where it can. */
export function callProblem(
	name: string,
	args: readonly Expression[],
	library: FunctionLibrary,
): string | null {
	const count = args.length;
	if (name === 'if') return count === 3 ? null : 'if() takes a condition and two results.';
	const aggregate = AGGREGATES.get(name);
	if (aggregate !== undefined) {
		if (count < aggregate.least || count > aggregate.least + 1) return aggregate.wrongCount;
		const table = args[0];
		if (table?.kind === 'name' && !table.name.includes('.')) return null;
		return name === 'sum'
			? 'sum() names a table first, then what to add up: sum(inventory, Weight).'
			: 'count() names a table first: count(inventory).';
	}
	const defined = library.get(name);
	if (defined !== undefined) {
		const { length } = defined.params;
		return count === length
			? null
			: `${name}() takes ${length} argument${length === 1 ? '' : 's'}, got ${count}.`;
	}
	const builtin = BUILTINS.get(name);
	if (builtin === undefined) return `Unknown function "${name}".`;
	if (builtin.arity === null) return count === 0 ? `${name}() needs at least one argument.` : null;
	return count === builtin.arity
		? null
		: `${name}() takes ${builtin.arity} argument${builtin.arity === 1 ? '' : 's'}.`;
}

/** Why a name no scope answers is not a value, or null where the layout defines it as one. */
export function valueProblem(name: string, library: FunctionLibrary): string | null {
	const defined = library.get(name);
	if (defined === undefined) return `Unknown name "${name}".`;
	// The name is defined, just not as a value. Saying it is unknown would send
	// the reader looking for a typo that is not there.
	return defined.params.length === 0
		? null
		: `"${name}" is a function the layout defines; call it as ${name}(${defined.params.join(', ')}).`;
}

/** What `self` says in a formula with no rows of its own. */
export function noSelfProblem(caller: string): string {
	return `"self" names the rows of the component whose own formula this is, and this formula is not one of a component's rows or its own reading — so ${caller}(self, …) names nothing here.`;
}

/** What a function that needs its own result says. */
export function ownResultProblem(name: string): string {
	return `Function "${name}" is defined in terms of itself.`;
}

/** Refuse a call for what `callProblem` says, naming the call where the text is a condition's. */
function refuseCall(name: string, args: readonly Node[], rt: Runtime): void {
	const problem = callProblem(name, args, rt.library);
	if (problem === null) return;
	const known =
		name === 'if' || AGGREGATES.has(name) || BUILTINS.has(name) || rt.library.has(name);
	throw new FormulaError(problem, rt.own ? { kind: 'call', name, known } : undefined);
}

function callBuiltin(name: string, args: Value[]): Value {
	const builtin = BUILTINS.get(name);
	if (!builtin) throw new FormulaError(`Unknown function "${name}".`);
	return builtin.apply(args.map((arg) => asNumber(arg, `${name}()`)));
}

/**
 * Call a layout-defined function.
 *
 * The body runs in a scope of its own: parameters first, then the sheet.
 * Nothing of the caller's leaks in, which is what makes a function library
 * a library rather than a set of text substitutions.
 */
function callDefined(
	definition: FunctionDefinition,
	args: Value[],
	rt: Runtime,
): Value {
	const { name, params } = definition;
	if (rt.active.has(name)) {
		// SPEC §5 wants cycles caught when the layout is saved. This is the
		// runtime floor under that: a function needing its own result reports
		// it, rather than recursing until the stack goes and takes the app
		// with it. Mutual recursion is caught by the same set.
		throw new FormulaError(ownResultProblem(name));
	}
	const frame = new Map<string, Value>();
	params.forEach((param, index) => frame.set(param, args[index] as Value));
	const scope: Scope = (lookup) =>
		frame.has(lookup) ? frame.get(lookup) : rt.base(lookup);

	rt.active.add(name);
	try {
		// The body is not the condition's text, so nothing in it is its fault.
		return evalNode(definition.body, scope, rt.own ? { ...rt, own: false } : rt);
	} finally {
		rt.active.delete(name);
	}
}

/**
 * Restate a row's failure as the row a reader sees, plus what went wrong.
 *
 * One row out of nine with an unreadable cell fails the whole aggregate, which
 * is `columnTotal`'s existing rule — reporting the row beats adding up the
 * rest, because a quietly wrong number is worse than a missing one — and the
 * only thing that rule needs from here is which row.
 *
 * The inner message loses its capital, because it is a clause now rather than a
 * sentence: `Row "Dagger": Unknown name "Wieght".` reads as two sentences run
 * into one.
 */
function inRow(label: string, error: unknown, rows: readonly RowValues[]): FormulaError {
	const said = error instanceof FormulaError ? error.message : String(error);
	const stop = error instanceof FormulaError ? error.stop : undefined;
	return new FormulaError(
		inRowMessage(label, said),
		// A name read here may be one that only another row holds.
		stop?.kind === 'name' ? { ...stop, around: [...stop.around, rows] } : stop,
	);
}

/**
 * The naming itself, without an error to wrap.
 *
 * Exported because a second thing now has to say which row stopped it: a
 * modifier slot refuses when one row's amount will not resolve, and it holds a
 * reason rather than a thrown error (`formula/modifiers.ts`). Two spellings of
 * one sentence is PATTERNS §1's policy tier — the only thing a guard test over
 * them could assert is that they still read alike — so `inRow` is now this plus
 * a `FormulaError`.
 */
export function inRowMessage(label: string, said: string): string {
	return `Row "${label}": ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
}

/**
 * The reserved word beside a component id, in an aggregate's first argument
 * (SPEC §5): `self` is a Roster's own rows, never a lookup by id.
 *
 * Exported so `parse/layout.ts` can hold a component to the same rule
 * `MODIFIER_NAMESPACE` already does for `mod`: `sum(self, …)` inside that
 * component's own formula would otherwise mean two things depending on which
 * component happened to be reading it, exactly the collision the modifier
 * namespace is reserved against. One constant rather than the string spelled
 * twice, since a reader of either file has to trust the other still means it.
 */
export const SELF_KEYWORD = 'self';

/**
 * `self`'s rows for this evaluation, or why there are none (SPEC §5).
 *
 * A reserved word beside a component id, read from the same argument position
 * `evalAggregate` already parses as identifier text — never resolved through
 * `rt.rows`, because `self` names no id on the sheet: `parse/layout.ts`
 * refuses it as a component id for exactly that reason, on `mod`'s own
 * precedent.
 *
 * **The guard is keyed on the component's own id and shared for the life of
 * one sheet build**, not reset per evaluation: the ring this catches — a
 * row's computed column reading `stat`, which resolves the stat's own
 * `derived`, which aggregates `self` back over that same column — crosses
 * several separate `resolveField` calls, each with its own fresh `Runtime`.
 * `rt.selfGuard` is threaded through from `FormulaEnv` for exactly that
 * reason: it is the one thing here that must not be per-call.
 */
function readSelf(
	rt: Runtime,
	caller: string,
): RowSetResult {
	if (rt.self === undefined) {
		return { error: noSelfProblem(caller), why: 'missing' };
	}
	const { id, build } = rt.self;
	if (rt.selfGuard.has(id)) {
		return {
			error: `"${id}" is already being read, so "self" cannot resolve here. A formula on its own rows reaches back to itself — break that loop.`,
		};
	}
	rt.selfGuard.add(id);
	try {
		return { rows: build() };
	} finally {
		rt.selfGuard.delete(id);
	}
}

/**
 * sum() and count() over the rows a component holds (SPEC §5).
 *
 * Handled here rather than in the BUILTINS table for the reason `if` is: every
 * argument but the first is evaluated once per row, in a scope the row provides,
 * so the caller must not evaluate any of them.
 *
 * **Argument 1 is a component reference, not a value.** It is read out of the
 * parse tree as identifier text and never resolved through the name table, so
 * this is the one position in the language where one text has two meanings. The
 * alternative is a string literal, which is what the closest prior art uses
 * precisely to avoid the exception — and the tokenizer has no quote handling at
 * all, so adding string literals to the grammar for one argument is a larger and
 * more permanent tax, on top of making that argument look like the one thing
 * the prior art is unanimous against: a language inside a string.
 *
 * **Nothing here is collection-valued.** A row set lives for the duration of
 * this frame, is never a `Value`, and so has no way to reach a card, a
 * published name, or a note. That is the whole guard, and it is why `Value`
 * stays `number | boolean | string`: a `Value` in this codebase is one typo
 * from `applyReset` writing it into a file, and a Pool whose max is a list
 * clamps its bar against a list and restores to one.
 */
function evalAggregate(
	name: string,
	shape: Aggregate,
	args: readonly Node[],
	scope: Scope,
	rt: Runtime,
): Value {
	refuseCall(name, args, rt);
	const table = args[0] as Extract<Node, { kind: 'name' }>;
	const found =
		table.name === SELF_KEYWORD ? readSelf(rt, name) : rt.rows(table.name, name);
	if ('error' in found) {
		throw new FormulaError(
			found.error,
			rt.own && found.why !== undefined
				? { kind: 'rows', id: table.name, why: found.why }
				: undefined,
		);
	}

	// count() has no expression to add up: each row it keeps is worth one.
	const each = name === 'sum' ? (args[1] as Node) : null;
	const condition = args[shape.least];

	let total = 0;
	for (const row of found.rows) {
		// The row is the nearest scope there is, nearer than a function's own
		// parameters: `load(Weight) = sum(inventory, Weight)` sums the column
		// rather than the parameter. A row expression that could not see a column
		// because a parameter happened to share its name is the harder surprise,
		// and SPEC §5's "means the same arithmetic wherever it is called" is not
		// threatened, because the table is named in the same expression as the
		// shadowing.
		const inner: Scope = (lookup) =>
			Object.hasOwn(row.values, lookup)
				? row.values[lookup]
				: scope(lookup);
		try {
			if (
				condition !== undefined &&
				!asBoolean(evalNode(condition, inner, rt), `${name}()'s condition`)
			) {
				continue;
			}
			if (each === null) {
				total += 1;
				continue;
			}
			const value = evalNode(each, inner, rt);
			// The one mistake this feature invites, and worth its own sentence
			// rather than "needs a number, got true". A `toggle` column is a type
			// `total` accepts, and it totals to a count — so an author who has
			// seen the number under the column writes `sum` for it. The language
			// has no numeric meaning for yes and no anywhere else, so the answer
			// is the other aggregate rather than a coercion here.
			if (typeof value === 'boolean') {
				throw new FormulaError(
					`sum() adds numbers up and this is yes or no. Count the rows it holds for instead, with count(${table.name}, <condition>).`,
				);
			}
			total += asNumber(value, `${name}()`);
		} catch (error) {
			throw inRow(row.label, error, found.rows);
		}
	}
	// An empty row set is 0, not a failure: an empty inventory weighs nothing,
	// and a new character's sheet must not be full of "?". Rounded through the
	// same helper the totals row under the column uses, so one expression cannot
	// read 0.30000000000000004 where the number under the column reads 0.3.
	// A count is whole and has nothing to round.
	return name === 'sum' ? roundSum(total) : total;
}

function evalNode(node: Node, scope: Scope, rt: Runtime): Value {
	switch (node.kind) {
		case 'num':
			return node.value;
		case 'bool':
			return node.value;
		case 'name': {
			const value = scope(node.name);
			if (value !== undefined) return value;
			// A function taking no arguments is a named value, and reads as
			// one: `prof`, not `prof()`. It answers last, so a component whose
			// id collides with a function name keeps its own meaning.
			const problem = valueProblem(node.name, rt.library);
			if (problem !== null) {
				throw new FormulaError(
					problem,
					rt.own ? { kind: 'name', name: node.name, around: [] } : undefined,
				);
			}
			return callDefined(rt.library.get(node.name) as FunctionDefinition, [], rt);
		}
		case 'call': {
			// if() is lazy: only the taken branch is evaluated, so a guard
			// like if(prof > 0, 10 / prof, 0) never divides by zero.
			if (node.name === 'if') {
				refuseCall('if', node.args, rt);
				const condition = asBoolean(
					evalNode(node.args[0] as Node, scope, rt),
					'if() condition',
				);
				return evalNode(node.args[condition ? 1 : 2] as Node, scope, rt);
			}
			// The aggregates are lazy in the same way and for the same reason,
			// and their first argument is not a value at all.
			const aggregate = AGGREGATES.get(node.name);
			if (aggregate) {
				return evalAggregate(node.name, aggregate, node.args, scope, rt);
			}
			const args = node.args.map((arg) => evalNode(arg, scope, rt));
			// The count before coercion, so calling floor() with nothing says so
			// rather than complaining about a missing argument's type.
			refuseCall(node.name, node.args, rt);
			// The layout's own functions cannot be named after a builtin, so
			// which is consulted first decides nothing but the error message.
			const definition = rt.library.get(node.name);
			if (definition) return callDefined(definition, args, rt);
			return callBuiltin(node.name, args);
		}
		case 'unary': {
			const operand = evalNode(node.operand, scope, rt);
			return node.op === '-'
				? -asArithmetic(operand, node.operand, 'Negation')
				: !asBoolean(operand, '"!"');
		}
		case 'binary': {
			const left = evalNode(node.left, scope, rt);
			if (node.op === '&&') {
				return (
					asBoolean(left, '"&&"') &&
					asBoolean(evalNode(node.right, scope, rt), '"&&"')
				);
			}
			if (node.op === '||') {
				return (
					asBoolean(left, '"||"') ||
					asBoolean(evalNode(node.right, scope, rt), '"||"')
				);
			}
			const right = evalNode(node.right, scope, rt);
			if (node.op === '==') return left === right;
			if (node.op === '!=') return left !== right;
			const comparison = COMPARISON_OPS.has(node.op);
			const a = comparison
				? asNumber(left, `"${node.op}"`)
				: asArithmetic(left, node.left, `"${node.op}"`);
			const b = comparison
				? asNumber(right, `"${node.op}"`)
				: asArithmetic(right, node.right, `"${node.op}"`);
			switch (node.op) {
				case '+':
					return a + b;
				case '-':
					return a - b;
				case '*':
					return a * b;
				case '%':
					if (b === 0) throw new FormulaError('Modulo by zero.');
					return a % b;
				case '/':
					if (b === 0) throw new FormulaError('Division by zero.');
					return a / b;
				case '<':
					return a < b;
				case '<=':
					return a <= b;
				case '>':
					return a > b;
				case '>=':
					return a >= b;
				default:
					throw new FormulaError(`Unknown operator "${node.op}".`);
			}
		}
	}
}

/**
 * Whether an expression reads the given name. Lets a component tell "there
 * is nothing to compute from yet" apart from "this formula is broken": a
 * card whose formula reads its own empty `value` is blank, while one that
 * reads only other components resolves regardless of what it holds.
 */
export function referencesName(source: string, name: string): boolean {
	try {
		return tokenize(source).some(
			(token) => token.kind === 'name' && token.value === name,
		);
	} catch {
		// Unparseable input references nothing; the evaluator reports it.
		return false;
	}
}

/** One name token in an expression's text, and where it sits. */
export interface NameSpan {
	/** The whole token, dotted path included: `abilities.DEX.value`. */
	text: string;
	/** Offset of its first character in the source. */
	start: number;
	/** Offset one past its last character. */
	end: number;
	/** Whether a `(` follows it, which makes it a call rather than a read. */
	call: boolean;
}

/**
 * Every name token in `source`, in order, or `null` where the text does not
 * tokenize (`docs/features/component-copy-paste.md`, decision 2).
 *
 * The one reader that hands back positions, so a caller rewriting a name can
 * keep every other byte of the expression as the author wrote it — which a
 * text replace cannot, since `hp` is also the start of `hp_max`. The tokenizer
 * already knows each offset when it pushes a name; this only returns it.
 *
 * Tokenizes and does not parse, like `referencesName`: a formula with a
 * misplaced bracket still names what it names, and refusing it would leave a
 * pasted copy reading the original's components for no reason the author
 * could see.
 */
export function nameSpans(source: string): NameSpan[] | null {
	let tokens: Token[];
	try {
		tokens = tokenize(source);
	} catch {
		return null;
	}
	const spans: NameSpan[] = [];
	tokens.forEach((token, index) => {
		if (token.kind !== 'name') return;
		const next = tokens[index + 1];
		spans.push({
			text: token.value,
			start: token.start,
			end: token.end,
			call: next?.kind === 'op' && next.value === '(',
		});
	});
	return spans;
}

/** Parse an expression without evaluating it. Throws FormulaError. */
export function parseExpression(source: string): Expression {
	return new Parser(tokenize(source)).parse();
}

/**
 * What is wrong with an expression's text, or `null` where it parses.
 *
 * The parser's own verdict, and today the one place in the plugin that catches
 * around `parseExpression` to ask the question. `docs/PATTERNS.md` §1's policy
 * tier is why it is a function rather than a `try`/`catch` at each caller: what
 * counts as an unparseable expression is a predicate, and the `try`/`catch` is
 * its application, so sharing the predicate while leaving the application
 * written out at every site is the `roundSum` mistake — a copy that can still
 * drift and nothing watching it.
 *
 * **"Today" rather than a rule, deliberately: nothing enforces it, and §10 is
 * why nothing should.** A guard test there earns its place *"when a failure is
 * invisible in review"*, and a fourth `try { parseExpression(x) } catch` is not:
 * one grep over `src/` for `parseExpression` names every call site, which is how
 * this claim was checked twice. The weaker objection — that such a scan would
 * pass on an empty match set, the ground the same refusal is recorded on for
 * `editor/field-lines.ts` — is answerable in principle, since
 * `class-tokens.test.ts` runs a repo-wide absence scan and earns its floor from
 * synthetic cases driving the detector. So this rests on visibility, not on
 * vacuity: the day a second spelling appears in a diff nobody greps, the scan is
 * worth writing.
 *
 * Parse only. A name that resolves to nothing is not a problem here: it is a
 * claim about data a layout does not hold yet, and `sum(inventory, Weight)`
 * over an empty table is correct and unevaluatable at once
 * (`docs/features/formula-field-errors.md`, question 2).
 *
 * **The message is the `FormulaError`'s own, unedited, and that is a deliberate
 * departure from §4's "error text names the fix, not the fault"** `[judgement]`.
 * Three reasons, and the whole argument is in
 * `docs/features/formula-field-errors.md`, question 4: §4's rule is about a
 * component explaining a value it could not resolve, where `explain` exists to
 * name the fix, and a parse error is neither; three of the parser's four
 * sentences do name the fix or the cause; and a hand-written fix-shaped sentence
 * in the editor beside this one on a card is one failure reported two ways with
 * nothing keeping them in step.
 *
 * **The named cost is one message.** `Unexpected trailing input in formula.`
 * names neither a fix nor a cause, and it is the one whose fault can sit
 * furthest from the report. Improving it means editing the parser's own throw,
 * which changes what a sheet's cards say too, so it is recorded rather than
 * done.
 */
export function expressionProblem(source: string): string | null {
	try {
		parseExpression(source);
		return null;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
}

/**
 * Evaluate a parsed expression against a scope, and optionally a library of
 * layout-defined functions. Throws FormulaError on any problem.
 */
export function evaluateExpression(
	expression: Expression,
	scope: Scope,
	env?: FunctionEnv,
): Value {
	const result = evalNode(expression, scope, {
		library: env?.library ?? NO_FUNCTIONS,
		base: env?.base ?? EMPTY_SCOPE,
		rows: env?.rows ?? NO_ROWS,
		// Per evaluation, not per library: the guard is about one call chain,
		// and a library outlives every expression that uses it.
		active: new Set(),
		self: env?.self,
		// A fresh, empty guard where nothing carried one through: it guards
		// nothing, which is the truth for every expression that never reads
		// `self` at all.
		selfGuard: env?.selfGuard ?? new Set(),
		own: env?.condition === true,
	});
	// Nothing downstream may ever render "NaN" or "Infinity" on a card.
	if (typeof result === 'number' && !Number.isFinite(result)) {
		throw new FormulaError('The formula did not produce a finite number.');
	}
	return result;
}

/** Parse and evaluate in one step. Throws FormulaError on any problem. */
export function evaluate(
	source: string,
	scope: Scope,
	env?: FunctionEnv,
): Value {
	return evaluateExpression(parseExpression(source), scope, env);
}
