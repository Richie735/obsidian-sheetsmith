/*
 * Resolves a component's formula fields, and the expressions a component holds
 * in its data rather than in its layout — a record's ceiling, `Uses: 1 / prof`
 * (`docs/features/record-ceiling-formula.md`). Both go through one evaluation:
 * the second is handed its text where the first reads it from a config path.
 *
 * Names resolve in three layers, nearest first: the scope the component
 * passes in (one ability's `value`, later a table row's cells), then the
 * component's own data, then the sheet-wide table every other component
 * publishes to. Nearest-first is what lets a Card set's `derived` say
 * `value` and mean this entry, while an armour class says
 * `abilities.DEX` and means another component entirely.
 *
 * The layout's functions are a fourth thing rather than a fourth layer. They
 * are called, not looked up, and their bodies see only their parameters and
 * the sheet — never the two nearer layers, which belong to whichever
 * component happened to make the call.
 */

import {
	ComponentConfig,
	ComponentDefinition,
	ExpressionExplainer,
	ExpressionResolver,
	FieldExplainer,
	FieldResolver,
	ResolvedValues,
	RowsSource,
	ScopeEntry,
	StateReader,
	ChoiceReader,
} from '../types';
import type { BufferLookup } from './modifier-buffers';
import { ChoiceLookup, choiceReaderOf, READ_CHOICE_AS_STORED } from './modifier-choices';
import {
	EMPTY_SCOPE,
	evaluate,
	FormulaError,
	FunctionEnv,
	FunctionLibrary,
	NO_FUNCTIONS,
	roundSum,
	Scope,
	Value,
} from './expression';
import { ALREADY_HIGHER } from './suppression-wording';
import {
	ModifierLookup,
	modifierSlot,
	NO_MODIFIERS,
	SELF_SLOT,
} from './modifiers';
import { NO_ROWS, RowLookup } from './rows';
import type { Declarations } from './declared';
import { READ_AS_STORED, StateLookup, stateReaderOf } from './modifier-states';

/**
 * Everything on the sheet a formula resolves against.
 *
 * One object rather than trailing parameters. The three factories below took
 * `(component, config, data, sheet, functions)` and this feature made it six
 * positionals, all of which have to reach every formula on the sheet: a name
 * table, a function library, and a row table. An environment is also what the
 * aggregate needs in order to exist at all, since the row table and the name
 * table are mutually lazy and neither can be passed before the other is built.
 */
export interface FormulaEnv {
	/** The names every other component publishes (SPEC §5). */
	sheet: Scope;
	/**
	 * Whether the sheet has this name at all, whatever it comes to: `sheet`
	 * answers a blank value and a name nothing publishes alike. Absent on an
	 * environment with no sheet around it.
	 */
	has?: (name: string) => boolean;
	/** What the sheet and its layout declare, for a modifier's condition (`declared.ts`). */
	declares?: Declarations;
	/** The layout's own arithmetic. */
	library: FunctionLibrary;
	/** The rows an aggregate may walk, by component id. */
	rows: RowLookup;
	/**
	 * What has been pushed at each published name (SPEC §5), on `rows`' exact
	 * terms: a lookup rather than a table, because the pushes are built from
	 * formulas that read the sheet, and the sheet is the thing being built.
	 */
	modifiers: ModifierLookup;
	/**
	 * The guard against a `self` walk re-entering itself (SPEC §5), shared for
	 * the life of one sheet build. See `formula/expression.ts`'s own comment on
	 * `FunctionEnv.selfGuard` for why it has to be this and not a fresh Set per
	 * evaluation.
	 */
	selfGuard: Set<string>;
	/**
	 * Why each published name's winning at least did not raise it, or null where
	 * it did (`docs/features/character-forms.md`), keyed by the name.
	 *
	 * Written by the evaluation that becomes the published name, which is the one
	 * place the floor and what the formula came to are both in hand, and read
	 * through `withFloorVerdict` by the breakdown and the tint so the two cannot
	 * disagree. Absent on an environment with no sheet around it, where nothing is
	 * pushed and so nothing floors.
	 */
	floors?: Map<string, string | null>;
	/**
	 * What has been pushed at each level and flag a modifier may set
	 * (`docs/features/non-number-modifiers.md`), from the same walk as
	 * `modifiers`. Absent on an environment with no sheet, where every state
	 * reads as stored.
	 */
	states?: StateLookup;
	/**
	 * What has been granted at each buffer (`docs/features/granted-temporary-points.md`),
	 * from the same walk as `modifiers`. Absent on an environment with no sheet,
	 * where every buffer reads as stored.
	 */
	buffers?: BufferLookup;
	/**
	 * What has been chosen at each dropdown (`docs/features/text-value-modifiers.md`),
	 * from the same walk as `modifiers`. Absent on an environment with no sheet,
	 * where every choice reads as stored.
	 */
	choices?: ChoiceLookup;
}

/** The reader a component folds a level or a flag through, on this sheet. */
export function stateReaderFor(env: FormulaEnv): StateReader {
	return env.states === undefined ? READ_AS_STORED : stateReaderOf(env.states);
}

/** The reader a name or a Card's `derived` folds a dropdown's choice through. */
export function choiceReaderFor(env: FormulaEnv): ChoiceReader {
	return env.choices === undefined ? READ_CHOICE_AS_STORED : choiceReaderOf(env.choices);
}

/**
 * The environment with no sheet around it: a component rendered on its own, a
 * formula evaluated in a test. Nothing resolves, no function is defined, and no
 * table holds rows — which is the truth there rather than a fallback.
 */
export const NO_ENV: FormulaEnv = {
	sheet: EMPTY_SCOPE,
	library: NO_FUNCTIONS,
	rows: NO_ROWS,
	modifiers: NO_MODIFIERS,
	selfGuard: new Set(),
};

/**
 * The sheet-wide environment as one expression's own: **the sheet becomes
 * `base`**, which is what a layout function's body sees besides its parameters.
 *
 * One function because that rename is the whole of the conversion and it is
 * silent when it goes missing. The two types are otherwise structurally
 * compatible, so passing a `FormulaEnv` straight to `evaluate` used to compile
 * and leave every function body reading an empty scope — a failure that cannot
 * happen in the app, reported by a test as though it could. `FunctionEnv`
 * declares `sheet?: never` to make that a compile error, and this is what the
 * error sends the caller to.
 */
export function callsFrom(env: FormulaEnv): FunctionEnv {
	return {
		library: env.library,
		base: env.sheet,
		rows: env.rows,
		selfGuard: env.selfGuard,
		...(env.declares === undefined ? {} : { declares: env.declares }),
	};
}

/** Numeric-looking strings become numbers; anything else passes through. */
export function coerceValue(raw: unknown): Value | undefined {
	if (typeof raw === 'number' || typeof raw === 'boolean') return raw;
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		const numeric = Number(trimmed);
		return trimmed !== '' && !Number.isNaN(numeric) ? numeric : raw;
	}
	return undefined;
}

/**
 * Whether a field path is one the component declared as accepting a formula.
 *
 * A declaration may carry `*` in place of a path segment, which is what lets
 * a component with repeating structure declare its formulas at all: a Skill
 * card's columns are a list, so its expressions live at `columns.0.formula`,
 * `columns.1.formula`, and so on, and no static list could name them. SPEC
 * §4.2 has always described that component's formula fields as "each column's
 * formula"; this is that sentence made addressable.
 */
function isDeclared(patterns: readonly string[], field: string): boolean {
	const parts = field.split('.');
	return patterns.some((pattern) => {
		const segments = pattern.split('.');
		if (segments.length !== parts.length) return false;
		return segments.every((segment, i) => segment === '*' || segment === parts[i]);
	});
}

/** Follow a dotted path into the config, through objects and arrays alike. */
function readPath(record: Record<string, unknown>, field: string): unknown {
	let current: unknown = record;
	for (const segment of field.split('.')) {
		if (Array.isArray(current)) {
			const index = Number(segment);
			if (!Number.isInteger(index) || index < 0) return undefined;
			current = current[index];
			continue;
		}
		if (typeof current !== 'object' || current === null) return undefined;
		current = (current as Record<string, unknown>)[segment];
	}
	return current;
}

/**
 * Every expression a component's configuration holds, handed to `visit` in
 * declaration order with a way to replace it — expanding a `*` in a declaration
 * over whatever the config has there, through objects and arrays alike.
 *
 * **The one walk from a `formulaFields` pattern to the strings it names**, read
 * by `formulaTexts` below and written by a paste's rewrite
 * (`editor/paste.ts`). It was spelled twice, once each way, and two copies of
 * "what does `columns.*.formula` reach" could only be tested for still agreeing
 * — `docs/PATTERNS.md` §1's "share the application, not the number". `readPath`
 * above stays separate: it is handed one concrete field and must not guess.
 */
export function visitFormulaFields(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
	/**
	 * `path` is the concrete config path the text sits at, `*` expanded —
	 * `max`, `columns.2.formula` — so a report can name the field it is in.
	 */
	visit: (text: string, replace: (next: string) => void, path: readonly string[]) => void,
): void {
	const walk = (current: unknown, segments: readonly string[], at: readonly string[]): void => {
		const [head, ...rest] = segments;
		if (head === undefined || typeof current !== 'object' || current === null) return;
		const holder = current as Record<string, unknown>;
		const keys =
			head === '*' ? Object.keys(holder) : Object.hasOwn(holder, head) ? [head] : [];
		for (const key of keys) {
			if (rest.length > 0) {
				walk(holder[key], rest, [...at, key]);
				continue;
			}
			const value = holder[key];
			if (typeof value === 'string') {
				visit(
					value,
					(next) => {
						holder[key] = next;
					},
					[...at, key],
				);
			}
		}
	};
	for (const pattern of component.formulaFields) walk(config, pattern.split('.'), []);
}

/**
 * Every non-blank expression this component's configuration holds, in
 * declaration order.
 *
 * Its first consumer is the modifier accepting set (SPEC §5), which asks
 * whether any formula on a component mentions `mod.self`. Held per expression
 * rather than joined into one string: `referencesName` tokenises, and one
 * unparseable definition joined to the rest would report the whole component as
 * mentioning nothing.
 */
export function formulaTexts(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
): readonly string[] {
	const found: string[] = [];
	visitFormulaFields(component, config, (text) => {
		if (text.trim() !== '') found.push(text);
	});
	return found;
}

function scopeFromData(data: unknown): Scope {
	const record =
		typeof data === 'object' && data !== null
			? (data as Record<string, unknown>)
			: {};
	return (name) => coerceValue(record[name]);
}

/**
 * The one evaluation both public field readers are built from: read the
 * declared field, layer `extra` over the component's data over the sheet, and
 * evaluate. The two readers differ only in what they do with the outcome, and
 * they must not differ in anything else — an explanation produced under
 * different scope rules would explain a failure that did not happen.
 */
function fieldReaders(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv,
): FormulaReaders {
	const record = config as unknown as Record<string, unknown>;
	const dataScope = scopeFromData(data);
	// The sheet, and only the sheet, is what a function body sees: `prof`
	// reading `level` is the point of a library, and `mod(score)` silently
	// reading the calling card's own `value` would be the end of it. The row
	// table goes through untouched: an aggregate names the table it walks, so
	// there is no caller's scope for it to leak.
	const calls = callsFrom(env);

	/** The evaluation itself, or a thrown FormulaError. */
	const read = (
		field: string,
		extra: Record<string, unknown>,
		/** The published name this evaluation produces, where it produces one. */
		published: string | undefined,
		/**
		 * Whether this evaluation is for display only rather than the one that
		 * *becomes* the published name (SPEC §5).
		 *
		 * One name may be evaluated twice: a Card's `derived` becomes the name, and
		 * its `effective` is a second reading of the same slot for the value pill.
		 * Both want the value phase; only the first may take the result phase and
		 * the override, which land on the published number. Without the
		 * distinction the pill would show a "+1 to checks" as part of the score and
		 * an override of the ability modifier as the score itself.
		 */
		displayOnly = false,
		/**
		 * This evaluation's own rows, for `self` (SPEC §5). See
		 * `FieldResolver`'s own doc comment; `config.id` is what the guard
		 * against a self walk re-entering itself is keyed on, since a
		 * component's config is what this reader closes over.
		 */
		selfRows?: RowsSource,
	): { literal: Value } | { evaluated: Value } | null => {
		if (!isDeclared(component.formulaFields, field)) return null;
		const expression = readPath(record, field);
		// A field configured as a bare number or boolean is its own answer.
		// The explainer sees this as "nothing to explain", which is the same
		// thing said the other way round.
		if (typeof expression === 'number' || typeof expression === 'boolean') {
			return { literal: expression };
		}
		if (typeof expression !== 'string') return null;
		return {
			evaluated: evaluateText(expression, extra, published, displayOnly, selfRows),
		};
	};

	/**
	 * The evaluation `read` runs once it has the text, and the one an expression
	 * a component holds runs with text it was handed
	 * (`docs/features/record-ceiling-formula.md`). **One evaluator, not two**: a
	 * ceiling in a note and a formula in the layout see the same three layers,
	 * the same function library and the same modifier slots, so a name that
	 * resolves in one cannot fail in the other. Throws a FormulaError.
	 */
	const evaluateText = (
		expression: string,
		extra: Record<string, unknown>,
		published: string | undefined,
		displayOnly: boolean,
		selfRows: RowsSource | undefined,
	): Value => {
		/**
		 * The name whose slot this evaluation actually read, or null.
		 *
		 * **This is the bound on the override step, and it is the tightest one
		 * available.** SPEC §5's rule is that "an override reaches a target on
		 * exactly the same condition an addition does — the target's own formula
		 * reads `mod.self`", and this is that sentence made exact: the slot was
		 * asked for, on the path this evaluation actually took. A static set over
		 * the formula *text* would be wider, and wider in a way that shows: the
		 * language's `if` is lazy, so `if(equipped, value + mod.self, value)` on a
		 * stowed item reads no slot, takes no addition, and must take no override
		 * either.
		 *
		 * **It also means the override step widens nothing**, which is half of what
		 * SPEC §13's finding says and the half that is now wrong there: nothing here
		 * asks the walk a question the formula did not already ask it, so *this*
		 * step leaves the two cycle guards the shares of a ring they had before the
		 * feature. The widening the finding describes is real and comes from
		 * somewhere else — `ModifierContext.outcomes`, which a modifier cell asks for
		 * every filled cell it draws, bounded by the accepting set and by nothing
		 * narrower, and which running at render can be the first entry into the walk
		 * in a render (`formula/sheet.ts`).
		 */
		let asked: string | null = null;
		const scope: Scope = (name) => {
			// An own-property check, not `in`: the caller's scope is an ordinary
			// object, so `in` answers yes for every name on Object.prototype and
			// a formula reading `constructor` or `toString` would be captured
			// here and resolve to nothing, instead of falling through to the
			// data and the sheet where the name might genuinely live.
			if (Object.hasOwn(extra, name)) {
				return coerceValue(extra[name]);
			}
			/*
			 * `mod.self` is what has been pushed at the name this evaluation
			 * *becomes*, which is the exact shape `value` already has read one
			 * layer out: `value` is the number this evaluation is about.
			 *
			 * **Through the sheet, not around it.** The slot is an ordinary name
			 * in the ordinary name table, so it keeps that table's memo and its
			 * re-entry guard — a modifier whose amount reads the target it
			 * modifies is a ring the guard closes loudly, and the slot then throws
			 * with the row named rather than answering with a silent zero.
			 *
			 * **Zero where the evaluation publishes no name, and only there.** A
			 * Table's computed column runs on declared rows carrying a `key` and on
			 * rows carrying none, from one formula; a row with no key cannot be
			 * pushed at, so its slot is empty, so it is zero — and a column reading
			 * `mod.self` shows numbers down every row rather than `?` on half of
			 * them. The same answer covers a formula field nothing publishes at
			 * all, and the cost is the risk `FieldResolver` records: a component
			 * that forgets to pass its own name reads 0 and nothing says so.
			 *
			 * **Where a name *is* given, the sheet's answer stands as it is.** No
			 * fallback, deliberately: the slot's own guard answers `undefined` for a
			 * ring — a modifier whose amount reads the target it modifies — and a
			 * `?? 0` there would turn the one failure this shape is built to make
			 * loud into a silently wrong number. Unresolved, the formula fails, the
			 * amount is unreadable, and the slot throws naming the row. That
			 * loudness is the argument for the whole design (SPEC §5), not a side
			 * effect of it.
			 */
			if (name === SELF_SLOT) {
				if (published === undefined) return 0;
				asked = published;
				return env.sheet(modifierSlot(published));
			}
			// The component's own data shadows the sheet, so a card's `value`
			// always means its own — never some other component that happens
			// to share the name.
			return dataScope(name) ?? env.sheet(name);
		};
		// `self` merged in per call rather than baked into `calls`: it is this
		// one evaluation's own rows, not this component's for the whole of its
		// life, so a stat with no `self` of its own must not see a sibling
		// stat's. `resolve` is this same reader, referenced through the
		// closure below rather than passed in — a row may hold a computed
		// column that reads the rest of the sheet, which is exactly what
		// `RowsSource` is lazy for.
		//
		// **The guard's key is the published name, not the bare component id.**
		// A Roster publishes one `self`-carrying entry per stat, and two stats
		// on one roster are two unrelated bands: a row under Insight reading
		// Prowess's own published reading — a live, first-time touch, not yet
		// memoised — must not be refused as "ring2 is already being read" for
		// a walk that is Prowess's and not Insight's. Keying on `config.id`
		// alone conflated the two, and the failure was silent: the read did
		// not throw, it caught its own refusal and returned an absent value
		// for that one cell, indistinguishable from a formula that never
		// resolved — wrong only when a row happens to read a value nobody had
		// asked for yet. The same-band ring this guard exists to catch —
		// `stat`, resolving this stat's own `derived`, aggregating `self` back
		// over the column that read `stat` — keeps exactly one `published`
		// throughout, so it is caught precisely as before. Falls back to
		// `config.id` where nothing publishes this evaluation, which is every
		// call from inside a row's own scope: `self` is never read there.
		const value = evaluate(
			expression,
			scope,
			selfRows === undefined
				? calls
				: {
						...calls,
						// The sheet's state reader with it, so a band's own rows read
						// a level or flag a modifier set as every other reader does.
						self: {
							id: published ?? config.id,
							build: () => selfRows(resolve, stateReaderFor(env)),
						},
					},
		);
		return displayOnly ? value : withPublishedModifiers(asked, value);
	};

	/**
	 * An override applied to what a formula that read its own slot came to.
	 *
	 * ```
	 * name = override applies ? highest override + additive total
	 *                         : the formula's own result
	 * ```
	 *
	 * So an override replaces **the result of the formula that read the slot**,
	 * and the additive total is re-added on top: override 18, addition +1, result
	 * 19. That is the owner's arithmetic and CSB's operator order — "set are
	 * applied first, then … addition" — against Foundry's, whose override has
	 * priority 50 and so wipes the additions; dnd5e#6622 is an open bug from a
	 * user hitting exactly that.
	 *
	 * **Here rather than in `buildSheetScope`'s thunk**, and that is a correction
	 * to the feature spec rather than a preference. The name table is only one of
	 * the two callers of this evaluation: a Card draws its number through
	 * `context.resolveField('derived', …, config.id)` and the sheet publishes it
	 * through `resolve(display.field, …, name)`, and an override applied in the
	 * thunk alone would put 20 into every formula reading the card and 14 on the
	 * card's own face. That is the existing rule that a name and the cell it came
	 * from must not disagree, and it is why one place is the only correct number
	 * of places.
	 *
	 * **What it costs, stated because it is a real edge.** A formula using
	 * `mod.self` as anything but a plain addend gets different arithmetic under an
	 * override: `value + mod.self * 2` doubles the additive total when nothing
	 * overrides and adds it once when something does, because this can only re-add
	 * what the slot holds, which is the total. Small, because `+ mod.self` is the
	 * canonical spelling everywhere, and unavoidable without a base to replace —
	 * which `10 + abilities.DEX + mod.self` does not have.
	 */
	const withPublishedModifiers = (
		asked: string | null,
		value: Value,
	): Value => {
		if (asked === null) return value;
		const pushed = env.modifiers(asked);
		// A refused slot has already thrown out of the scope above, so this only
		// ever sees one that resolved; the guard is what makes that readable rather
		// than assumed.
		if ('error' in pushed) return value;
		/*
		 * The override first, exactly as before: it replaces what the formula came
		 * to and the value-phase total is re-added on top.
		 */
		const overridden =
			pushed.override === null ? value : pushed.override + pushed.total;
		/*
		 * **Then the floor, on what that came to** (`docs/features/character-forms.md`):
		 * `max(base, highest at least)`, so an override and the value-phase total
		 * are what the floor compares against, and the result phase still lands on
		 * top. Whether it raised the number is recorded here, the one place both
		 * numbers exist, so the breakdown and the tint read a fact rather than
		 * re-deriving it. Not a number: the formula's own value, and the floor is
		 * listed as not applying, as a result-phase addition has nothing to add to
		 * a string.
		 */
		let base = overridden;
		const floor = pushed.atLeast ?? null;
		if (floor !== null) {
			if (typeof overridden !== 'number') {
				env.floors?.set(asked, 'the value is not a number');
			} else if (floor > overridden) {
				env.floors?.set(asked, null);
				base = floor;
			} else {
				env.floors?.set(asked, ALREADY_HIGHER);
			}
		}
		/*
		 * **Then the result phase, on top of either.** It is added rather than
		 * folded into `mod.self` because that is what distinguishes it: a modifier
		 * here lands on the number the formula produced, wherever the author put
		 * `mod.self` inside it. On a formula with no transform — `10 +
		 * abilities.DEX + mod.self` — the two phases are arithmetically the same
		 * place, which is why the choice only ever *matters* on a card that
		 * transforms its value, and why it is harmless everywhere else.
		 */
		/*
		 * No `?? 0`: this is a `ModifierResult`, the engine's own shape, where
		 * `resultTotal` is required and the error branch has already returned above.
		 * The fallback that used to sit here was dead and read as though this were
		 * the *component*-facing `ModifierBreakdown`, whose `resultTotal` is
		 * deliberately optional so a breakdown built to ask about something else
		 * need not state a second number. Two shapes, two audiences, one of them
		 * total — and a defensive `??` at the seam is what makes a reader think
		 * otherwise.
		 */
		const after = pushed.resultTotal;
		/*
		 * **Only onto a number.** A formula may come to a string or a boolean, and a
		 * result modifier has nothing to add to one — the honest answer there is the
		 * value the formula gave, not a concatenation. `roundSum` is the same helper
		 * the totals row and `sum()` use, so the number on the card and the
		 * breakdown's own total cannot disagree about `0.30000000000000004`.
		 */
		if (after === 0 || typeof base !== 'number') return base;
		return roundSum(base + after);
	};

	// A named const, so `read` above can call back into this same reader when
	// it builds `self`'s row source — the same resolver a published row's
	// cell already runs its own computed columns against, one layer out
	// (`table.ts`'s `rowValues`), read here for the component's own rows.
	const resolve: FieldResolver = (field, extra, published, displayOnly, selfRows) => {
		try {
			const outcome = read(field, extra, published, displayOnly, selfRows);
			if (outcome === null) return null;
			return 'literal' in outcome ? outcome.literal : outcome.evaluated;
		} catch {
			return null;
		}
	};

	return {
		resolve,
		explain: (field, extra, published) => {
			try {
				read(field, extra, published);
				return null;
			} catch (error) {
				return error instanceof FormulaError ? error.message : String(error);
			}
		},
		/*
		 * No published name and no rows of its own: an expression a component
		 * holds becomes no name on the sheet, so `mod.self` reads 0 on the rule
		 * `read` already applies to a formula field nothing publishes.
		 */
		resolveExpression: (text, extra) => {
			try {
				return evaluateText(text, extra, undefined, false, undefined);
			} catch {
				return null;
			}
		},
		explainExpression: (text, extra) => {
			try {
				evaluateText(text, extra, undefined, false, undefined);
				return null;
			} catch (error) {
				return error instanceof FormulaError ? error.message : String(error);
			}
		},
	};
}

/**
 * Every reader a host hands a component, from one evaluation: a formula field's
 * resolver and explainer, and the same pair for an expression the component
 * holds in its data rather than in its layout
 * (`docs/features/record-ceiling-formula.md`).
 *
 * **One call for a host that does not go through `formulaContext`** — the reset
 * plan, which hands `bindingContext` the members one by one — so it builds one
 * reader rather than three, and its members cannot come from different builds
 * of the sheet any more than `formulaContext`'s can.
 */
export interface FormulaReaders {
	resolve: FieldResolver;
	explain: FieldExplainer;
	resolveExpression: ExpressionResolver;
	explainExpression: ExpressionExplainer;
}

export function makeFormulaReaders(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv = NO_ENV,
): FormulaReaders {
	return fieldReaders(component, config, data, env);
}

/**
 * A resolver that evaluates one formula field with extra names layered over
 * the component's data scope. Components with internal structure use this to
 * evaluate per entry or per row.
 */
export function makeFieldResolver(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv = NO_ENV,
): FieldResolver {
	return fieldReaders(component, config, data, env).resolve;
}

/**
 * The companion to makeFieldResolver: the same evaluation, reporting why it
 * failed rather than that it did.
 *
 * A component shows "?" from the resolver and asks this only for the cell
 * already known to have failed, so the second evaluation is paid on the error
 * path alone. Returns null where the field resolves, so "no explanation" and
 * "no problem" are the same answer.
 */
export function makeFieldExplainer(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv = NO_ENV,
): FieldExplainer {
	return fieldReaders(component, config, data, env).explain;
}

/**
 * Which published name each of the component's formula fields *becomes*
 * (SPEC §5), for the callers that evaluate a field without a name in hand.
 *
 * **The mapping is already declared; nothing here is new.** `scopeValues` says
 * "the name `<id>.count` is what the field `count` comes to", and this reads that
 * sentence in the other direction. So no contract member was added, and a
 * component that publishes a field under a name says so once.
 *
 * **Why it is needed at all.** `FieldResolver`'s own doc comment predicted this:
 * a formula evaluated without its published name reads `mod.self` as 0 and
 * nothing reports it. `resolveFormulaFields` below evaluated every field that
 * way, so a Track drew a run of three while `<id>.count` published five, and a
 * Pool drew a bar against 10 while `hp.max` published 14 — one layout, one
 * modifier, two ceilings, the second of which every other formula on the sheet
 * read. Card, Card set, Roster and Table never had the split because they pass
 * their own name at their own call sites.
 *
 * **The guard is the entry's own evaluation, not a count of names.** A name
 * belongs to *this* evaluation only where the caller reproduces what
 * `formula/sheet.ts` does for the name table — `resolve(display.field,
 * display.scope, name, false, display.rows)` — and the callers here supply an
 * empty scope and no rows. So an entry whose `display` wants an internal scope
 * or its own band is not this evaluation and is passed over: Card's entry is
 * `{ field: 'derived', scope: { value: … } }`, Card set's and Roster's are one
 * such entry per name, and all three keep exactly the behaviour they had. A
 * count of names would not do it — a one-entry Card set would pass, and its
 * `derived` would then be evaluated without the `value` it is about.
 *
 * **Two entries naming one field yield neither.** There is then no single name
 * the field becomes, and picking the first would make the answer depend on key
 * order in an object.
 *
 * **Data is not read**, on `modifierTargetSource`'s own terms: which name a field
 * publishes is a fact about the layout, so `null` is the right argument and
 * keeps this pure (Constraint 5).
 *
 * Here rather than in `formula/modifier-targets.ts`, which owns the other walk
 * over `ScopeValues`: that module imports `formulaTexts` from this one, so the
 * obvious home is a cycle.
 */
export function publishedFieldNames(
	component: Pick<ComponentDefinition, 'scopeValues'>,
	config: ComponentConfig,
): ReadonlyMap<string, string> {
	const values = component.scopeValues?.(null, config) ?? {};
	const entries: [string, ScopeEntry][] = [];
	if (values.self !== undefined) entries.push([config.id, values.self]);
	for (const [key, entry] of Object.entries(values.named ?? {})) {
		entries.push([`${config.id}.${key}`, entry]);
	}
	/** The name, or null where this field has one the caller may not take. */
	const byField = new Map<string, string | null>();
	for (const [name, entry] of entries) {
		const { display } = entry;
		if (display === undefined) continue;
		if (byField.has(display.field)) {
			byField.set(display.field, null);
			continue;
		}
		const ours =
			Object.keys(display.scope).length === 0 && display.rows === undefined;
		byField.set(display.field, ours ? name : null);
	}
	const found = new Map<string, string>();
	for (const [field, name] of byField) {
		if (name !== null) found.set(field, name);
	}
	return found;
}

/**
 * The formula members every `renderGrid` host hands a component: what its
 * fields resolved to, a resolver for its per-scope fields, and why one failed —
 * and the same pair for an expression the component holds in its data
 * (`docs/features/record-ceiling-formula.md`), built from the one reader so the
 * two cannot see different sheets.
 *
 * One function because four hosts built these by hand — the sheet view, the
 * layout editor's canvas, the component picker's preview and the harness — and
 * a host that dropped or rewired one of them would draw a component the others
 * do not (`docs/PATTERNS.md` §1: three consumers, extract). Spread into the
 * host's own context, which adds what differs per host.
 */
export function formulaContext(
	component: Pick<ComponentDefinition, 'formulaFields' | 'scopeValues'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv = NO_ENV,
): {
	resolved: ResolvedValues;
	resolveField: FieldResolver;
	explainField: FieldExplainer;
	resolveExpression: ExpressionResolver;
	explainExpression: ExpressionExplainer;
	readState: StateReader;
} {
	const readers = fieldReaders(component, config, data, env);
	return {
		resolved: resolveFormulaFields(component, config, data, env),
		resolveField: readers.resolve,
		explainField: readers.explain,
		resolveExpression: readers.resolveExpression,
		explainExpression: readers.explainExpression,
		// The sheet's own reader, so a ring on the card and a name in a formula
		// fold one state through one function.
		readState: stateReaderFor(env),
	};
}

/**
 * Evaluate each of the component's formula fields against the data scope
 * alone. Literals pass through, and a field that fails to evaluate resolves
 * to null so the component can show a placeholder without taking the sheet
 * down.
 *
 * A field that becomes a published name is evaluated *as* that name, so what a
 * component draws and what the rest of the sheet reads are one number rather
 * than two. See `publishedFieldNames` above for which fields those are.
 */
export function resolveFormulaFields(
	component: Pick<ComponentDefinition, 'formulaFields' | 'scopeValues'>,
	config: ComponentConfig,
	data: unknown,
	env: FormulaEnv = NO_ENV,
): ResolvedValues {
	const resolve = makeFieldResolver(component, config, data, env);
	const published = publishedFieldNames(component, config);
	const record = config as unknown as Record<string, unknown>;
	const resolved: Record<string, Value | null> = {};
	for (const field of component.formulaFields) {
		// A pattern names a family of fields rather than one, and the family's
		// members only exist per row or per column — there is no single value
		// to hand back here. Those components resolve through resolveField
		// with the scope that gives the expression its meaning.
		if (field.includes('*')) continue;
		if (record[field] === undefined || record[field] === null) continue;
		if (typeof record[field] === 'object') continue;
		resolved[field] = resolve(field, {}, published.get(field));
	}
	return resolved;
}
