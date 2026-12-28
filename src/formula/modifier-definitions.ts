/*
 * One part of one modifier cell, resolved against the row that holds it (SPEC §5).
 *
 * One job: read the part — a definition's name, or an effect the row spells out —
 * evaluate its condition and its amount in that row's own scope layered over the
 * sheet, and answer what it comes to or why not. Nothing here groups, stacks, or
 * knows what a target's formula does with the answer — that is `modifiers.ts`, and
 * this is what that file calls once per part.
 *
 * **Two consumers by construction, which is what entitles it to be a module
 * rather than a private helper.** The slot table asks in order to build one number
 * per target; the modifier cell asks in order to draw its own glyph and say what
 * the row is doing. Those two must not disagree about whether a row is applying,
 * and one copy is the only thing that says so for free (`PATTERNS.md` §1).
 *
 * **There is exactly one parse of a cell part in the codebase and it is here**, on
 * the formula side of the seam. Table imports the split, the join and
 * `spellTypedEffect` from `parse/modifier-cell.ts` — it has to, because it writes a
 * cell — and it reads a part's *fields* from `ModifierContext.outcomes`, never by
 * parsing the part itself. So the component spells a part and never reads one, this
 * file reads one and never spells one, and the two cannot come apart about what
 * `armour_class += 2 as item when Worn` means.
 *
 * **Nothing here differs by tier once the part is read**, and that is the property
 * to keep. A typed effect's condition is the same mechanism in the same scope as a
 * definition's; its amount is evaluated the same way; a typed override contests on
 * exactly the same terms as a named one. A condition that meant something different
 * on a typed effect would be a second engine.
 *
 * **The condition is evaluated before the amount, and that ordering is
 * load-bearing.** A stowed item's amount may be nonsense — a formula reading a
 * column the author has since renamed — and refusing its target's whole slot for
 * a row that is switched off would make an inactive item able to break a number
 * it is not touching. So an inactive row's amount is read *tolerantly*, for the
 * form's sake only, and never as a reason to refuse anything.
 *
 * Pure: Constraint 5 holds, and it takes a `FunctionEnv` rather than the
 * sheet-wide `FormulaEnv` so that `resolve.ts` — which imports the slot lookup
 * from `modifiers.ts` — stays downstream of both.
 */

import { isNoteOnly, isOptionChange, parseModifierPart } from '../parse/modifier-cell';
import {
	contestsByValue,
	ModifierChangeView,
	ModifierDefinitionView,
	ModifierOperator,
	ModifierPhase,
	operatorOf,
	phaseOf,
	RowValues,
	TypedEffect,
} from '../types';
import {
	EMPTY_SCOPE,
	evaluate,
	FormulaError,
	FunctionEnv,
	Scope,
	Value,
} from './expression';
import { ConditionReading, readCondition, rowScope } from './condition';

/** The layout's definitions by name, which is how a cell addresses one. */
export type DefinitionTable = ReadonlyMap<string, ModifierDefinitionView>;

/**
 * Index the layout's definitions.
 *
 * Byte for byte on the trimmed name, which is §4.2's rule for a Card's stored
 * option read on a fourth control: the trim is on the layout's side only, so a
 * cell whose text does not match exactly is a stray reference rather than a near
 * miss the sheet corrects.
 */
export function definitionTable(
	definitions: readonly ModifierDefinitionView[],
): DefinitionTable {
	return new Map(definitions.map((definition) => [definition.name, definition]));
}

/** What one enrolment changes, and how, once its row is known. */
export interface Contribution {
	/** The published name it changes. */
	target: string;
	operator: ModifierOperator;
	/**
	 * The declared bonus type, or null for untyped. **Always null on an
	 * override**, because overrides do not contest by type: the highest wins
	 * whatever either of them was called, and carrying a type here would invite a
	 * reader of the arithmetic to think it mattered.
	 */
	type: string | null;
	amount: number;
	/**
	 * Which phase the addition lands in. Absent is `value`, so an enrolment that
	 * says nothing means what it has always meant.
	 */
	applies?: ModifierPhase;
	/**
	 * The boolean the amount came to, where it came to one; `amount` is then its
	 * position, 1 or 0 (`docs/features/non-number-modifiers.md` D2). Only a Sets
	 * or an At least carries one, and only a level or a flag can take it: the
	 * walk refuses it at a number with `notNumber`, once it knows the target's
	 * shape, so the target check is in one place.
	 */
	literal?: boolean;
	/** The sentence a number refuses `literal` with: the shipped one, unchanged. */
	notNumber?: string;
	/**
	 * The option a change chooses, by its value, where it chooses one
	 * (`docs/features/text-value-modifiers.md`); `amount` is then 0 and never
	 * read. The walk checks it against the dropdown's options, since that is
	 * where the target's shape is known.
	 */
	option?: string;
}

/**
 * Which tier a resolved part came from. **Exactly one is ever set**, and a stray
 * has neither.
 *
 * Two nullable members rather than a discriminated union for `ModifierOutcome`'s
 * own reason: every consumer below reads the target, the amount and the reason
 * regardless of tier, so a union would make the common reads a narrow each.
 */
export interface PartSource {
	definition: ModifierDefinitionView | null;
	/**
	 * Which of that definition's changes this enrolment is, and null on the typed
	 * tier for the same reason `definition` is.
	 *
	 * **It does not make a third tier**, which is what the invariant above is
	 * about: `definition` and `change` are set together or neither is. What it adds
	 * is *which value of it* — a definition naming two moves two, so the tier alone
	 * no longer says what one enrolment is doing, and every surface that reads an
	 * operator or a bonus type off a part reads it here rather than off a
	 * definition that has as many as it has changes.
	 */
	change: ModifierChangeView | null;
	typed: TypedEffect | null;
}

/**
 * The facts one part holds, whichever tier it came from.
 *
 * Carried on every case but `unknown`, because `ModifierOutcome` owes a target and
 * a label even where the row is changing nothing: the form's line for a stowed
 * item says what it *would* do, and that needs the target.
 */
export interface PartFields {
	target: string;
	/**
	 * The level or flag on the target's row this sets, or null where it changes
	 * the value itself (`docs/features/non-number-modifiers.md`).
	 */
	column: string | null;
	operator: ModifierOperator;
	/** The amount as an expression, before it is evaluated. Blank is unfinished. */
	amount: string;
	/**
	 * The option a change chooses, trimmed, or null where it carries none
	 * (`docs/features/text-value-modifiers.md`). Blank is an option change not
	 * yet given its option. Present, `amount` is never evaluated.
	 */
	option: string | null;
	bonusType: string | null;
	/**
	 * Which phase an addition lands in (SPEC §5). Never null: absent storage
	 * settles to `value` here, so nothing downstream repeats the default.
	 */
	applies: ModifierPhase;
	when: string | null;
	/**
	 * The reserved member condition, or null where the part carries none
	 * (`docs/features/table-row-modifier-target.md` D8). Present, blank included,
	 * the part changes nothing in v1, and the row says so.
	 */
	where: string | null;
	/**
	 * The words shown at the target, or null where there are none. Never
	 * evaluated: a note is text, and nothing here reads it but the walk.
	 */
	note: string | null;
}

/** One part, resolved on its row. */
export type Enrolment =
	/** A name the layout declares no definition of: a stray, rendered as one. */
	| { kind: 'unknown' }
	/**
	 * A typed effect with no amount yet. **It changes nothing and refuses
	 * nothing** (SPEC §4.2), which is the departure from the named tier that
	 * makes the form safe to commit one field at a time: choosing a target brings
	 * the part into existence, and it must not blank a card while the reader is
	 * still typing.
	 */
	| ({ kind: 'unfinished'; fields: PartFields } & PartSource)
	/**
	 * The condition, or the amount of an active row, waits on something. The
	 * reason is a sentence, already lowercased for `inRowMessage` to prefix.
	 *
	 * `condition` says which: true where the condition is what failed, which is
	 * the one case a note on the same change is listed as not applying. Where the
	 * amount failed under a condition that holds, the note shows.
	 *
	 * `resolved` is what the amount came to where it **did** resolve and is not
	 * a number, and absent where it would not resolve at all. The walk needs the
	 * two apart only at a buffer: a text amount is that grant's own mistake and
	 * refuses that grant alone (D4), where one nothing can evaluate refuses the
	 * buffer (D11, `docs/features/granted-temporary-points.md`). Everywhere else
	 * both refuse the slot exactly alike.
	 */
	| ({
			kind: 'unreadable';
			fields: PartFields;
			reason: string;
			condition: boolean;
			resolved?: Value;
	  } & PartSource)
	/**
	 * A note and no amount, with its condition holding: a **note-only change**.
	 * Complete rather than unfinished, on both tiers, and it never refuses a
	 * slot, because a note moves no number (`docs/features/modifier-notes.md` E).
	 */
	| ({ kind: 'noted'; fields: PartFields; conditional: boolean } & PartSource)
	/**
	 * The condition is at fault, so it changes nothing and **refuses nothing**
	 * (`docs/features/field-change-conditions.md`): the value is worked out as if
	 * it were not there, and lists it with this reason.
	 */
	| ({
			kind: 'stopped';
			fields: PartFields;
			reason: string;
			/** What it would come to, where that resolves. For its line only. */
			amount: number | boolean | null;
	  } & PartSource)
	/** The condition is false on this row, so it changes nothing. */
	| ({
			kind: 'inactive';
			fields: PartFields;
			/** What it would come to, where that resolves. For the form only. */
			amount: number | null;
	  } & PartSource)
	/** It contributes. */
	| ({
			kind: 'applies';
			fields: PartFields;
			contribution: Contribution;
			/** Whether the part carries a condition at all. */
			conditional: boolean;
	  } & PartSource);

/** Evaluate one expression, or say why it would not. */
function read(
	source: string,
	scope: Scope,
	calls: FunctionEnv,
): { value: number | boolean | string } | { reason: string } {
	try {
		return { value: evaluate(source, scope, calls) };
	} catch (error) {
		return {
			reason:
				error instanceof FormulaError ? error.message : String(error),
		};
	}
}

/**
 * One change's five facts plus its definition's condition, as the fields both
 * tiers reduce to.
 *
 * **The condition comes from the definition and the other five from the change**,
 * which is the whole of sub-question 1 made mechanical: one `when` governs every
 * change a definition names, and every other slot is the change's own.
 */
function fieldsOfChange(
	change: ModifierChangeView,
	definition: ModifierDefinitionView,
): PartFields {
	const bonusType = (change.bonusType ?? '').trim();
	const when = (definition.when ?? '').trim();
	const note = (change.note ?? '').trim();
	const column = (change.column ?? '').trim();
	return {
		target: change.target.trim(),
		column: column === '' ? null : column,
		operator: operatorOf(change),
		amount: (change.amount ?? '').trim(),
		option: isOptionChange(change) ? (change.option ?? '').trim() : null,
		bonusType: bonusType === '' ? null : bonusType,
		applies: phaseOf(change),
		when: when === '' ? null : when,
		where: change.where === undefined ? null : change.where.trim(),
		note: note === '' ? null : note,
	};
}

/** A typed effect's five facts, in the same shape. */
function fieldsOfTyped(effect: TypedEffect): PartFields {
	const bonusType = (effect.bonusType ?? '').trim();
	const when = (effect.when ?? '').trim();
	const note = (effect.note ?? '').trim();
	const column = (effect.column ?? '').trim();
	return {
		target: effect.target.trim(),
		column: column === '' ? null : column,
		operator: effect.operator,
		amount: effect.amount.trim(),
		option: isOptionChange(effect) ? (effect.option ?? '').trim() : null,
		bonusType: bonusType === '' ? null : bonusType,
		applies: phaseOf(effect),
		when: when === '' ? null : when,
		where: effect.where === undefined ? null : effect.where.trim(),
		note: note === '' ? null : note,
	};
}

/**
 * How a refusal names the thing that refused, in the reader's own words.
 *
 * A definition has a name and says it; a typed effect has none by §7's edge, so it
 * is spelled by *what it does* — "this row's modifier" — which is the same
 * substitution `modifier-breakdown.ts` makes wherever a name is missing.
 */
export function called(source: PartSource): string {
	return source.definition === null
		? "this row's own modifier"
		: `the modifier "${source.definition.name}"`;
}

/**
 * Resolve one part of one cell on one row: **one enrolment per change** the
 * part's modifier names.
 *
 * A stray gives one, a typed part gives one — a cell part is one change by
 * construction, and the row tier already spells several by writing several parts
 * — and a named part gives one per change, never zero.
 *
 * The amount has to be a number: a modifier adding "yes" to an armour class is
 * the same failure a number column holding prose already is, and it refuses the
 * slot rather than contributing a silent zero, because a quietly wrong number is
 * worse than a missing one (SPEC §5).
 *
 * The condition is read for truth rather than for a number, so a `toggle` cell —
 * which arrives in the row scope as a boolean — is the ordinary spelling and
 * `Attuned && Equipped` works without anything being said about it here. A blank
 * string and a zero both read as false, which is what a cell nobody has filled in
 * is.
 *
 * **A blank amount is where the two tiers deliberately differ**, and it is the
 * honest way round. A definition with no amount is a layout problem the author
 * owns, so it refuses the slot and is reported in the editor. An unfinished cell is
 * the reader's own half-written text, so it changes nothing and refuses nothing —
 * the tier whose text lives in the note is the tier whose text can be half-written.
 */
export function resolveEnrolments(
	definitions: DefinitionTable,
	part: string,
	row: RowValues,
	calls: FunctionEnv,
): readonly Enrolment[] {
	const parsed = parseModifierPart(part);
	const scope = rowScope(row, calls.base ?? EMPTY_SCOPE);
	if (parsed.kind !== 'named') {
		const fields = fieldsOfTyped(parsed.effect);
		return [
			settle(
				{ definition: null, change: null, typed: parsed.effect },
				fields,
				verdictOf(fields.when, row, scope, calls),
				scope,
				calls,
			),
		];
	}
	const definition = definitions.get(parsed.name);
	if (definition === undefined) return [{ kind: 'unknown' }];
	/*
	 * **The condition is read once per part, not once per change**, which is
	 * sub-question 1 made mechanical: one `when`, one evaluation, one verdict
	 * covering every change the definition names. Mapping the whole resolution over
	 * the list would evaluate it once per change, which is the same answer at a
	 * price — until a condition calls a function with a cost, or until two
	 * evaluations of one expression disagree, at which point a definition would be
	 * half on. `modifier-definitions.test.ts` counts the reads rather than
	 * inferring it from the verdicts, because a per-change evaluation produces
	 * identical verdicts.
	 */
	const when = (definition.when ?? '').trim();
	const verdict = verdictOf(when === '' ? null : when, row, scope, calls);
	/*
	 * **Never zero, whatever the layout says.** `parseModifierDefinitions`
	 * normalises an empty `changes` list to one blank change precisely so this
	 * holds: a definition with no usable change still gives one enrolment with a
	 * blank target, because the form's line for it has to say what it *would* do.
	 *
	 * The fallback is here as well rather than only there, because the claim above
	 * is the one every caller reads — a cell part that resolved to nothing would
	 * disappear from the form's list, the row's count and the glyph's state all at
	 * once, and none of the three would report it.
	 */
	const changes: readonly ModifierChangeView[] =
		definition.changes.length === 0
			? [{ target: '', amount: '', targetLabel: definition.name }]
			: definition.changes;
	return changes.map((change) =>
		settle(
			{ definition, change, typed: null },
			fieldsOfChange(change, definition),
			verdict,
			scope,
			calls,
		),
	);
}

/**
 * The target a typed part notes, read from its text alone, or null where the
 * part is a name or carries no note.
 *
 * **Here because this file holds the codebase's one parse of a cell part**, and
 * the sheet's walk bound needs a second reading of the same text: which names a
 * typed part could carry a note to, without evaluating its condition or its
 * amount (`docs/features/modifier-notes.md` F). A named part's note is its
 * definition's, which the definitions already say.
 */
export function typedNoteTarget(part: string): string | null {
	const parsed = parseModifierPart(part);
	if (parsed.kind !== 'typed') return null;
	if ((parsed.effect.note ?? '').trim() === '') return null;
	const target = parsed.effect.target.trim();
	return target === '' ? null : target;
}

/**
 * A part's condition and the targets it governs, read from the text alone, or no
 * condition where it carries none or names nothing the layout declares.
 *
 * Here for `typedNoteTarget`'s reason: the sheet's walk bound asks which values a
 * modifier stopped by its condition could be listed at.
 */
export function partCondition(
	definitions: DefinitionTable,
	part: string,
): { when: string | null; targets: readonly string[] } {
	const parsed = parseModifierPart(part);
	const [when, targets] =
		parsed.kind === 'named'
			? [
					definitions.get(parsed.name)?.when,
					(definitions.get(parsed.name)?.changes ?? []).map((change) => change.target),
				]
			: [parsed.effect.when, [parsed.effect.target]];
	const asked = (when ?? '').trim();
	return {
		when: asked === '' ? null : asked,
		targets: targets.map((target) => target.trim()).filter((target) => target !== ''),
	};
}

/**
 * The effect a typed part spells, read from its text alone, or null where the
 * part names a definition.
 *
 * **Here for `typedNoteTarget`'s reason, one reader over**: this file holds the
 * codebase's one parse of a cell part, and an id rename's report has to read the
 * same text for which names a typed part reads — its target, its amount and its
 * condition — without evaluating any of them (`id-rename-report.ts`,
 * `docs/features/component-id-rename.md`). A named part reads nothing in the
 * note: its definition is in the layout.
 */
export function typedEffectOf(part: string): TypedEffect | null {
	const parsed = parseModifierPart(part);
	return parsed.kind === 'typed' ? parsed.effect : null;
}

/**
 * The definition name a part enrols in, trimmed, or null where the part types
 * an effect of its own.
 *
 * **Here for `typedEffectOf`'s reason, the other way round**: the modifier
 * report has to read which names a note's cells enrol in
 * (`undeclared-modifier-report.ts`), and the name it reads has to be the one
 * `resolveEnrolments` looks up above, or the report and the sheet would
 * disagree about which names are unknown
 * (`docs/features/undeclared-modifier-report.md`). An empty part names nothing:
 * the cells drop them before a push, and a blank is no name to report.
 */
export function enrolledName(part: string): string | null {
	const parsed = parseModifierPart(part);
	if (parsed.kind !== 'named' || parsed.name === '') return null;
	return parsed.name;
}

/**
 * What a part's condition came to, decided once however many changes it governs.
 *
 * `always` and `holds` are deliberately two: a part with no condition carries no
 * `Only while …` line, and one whose condition is true does.
 */
type Verdict = { kind: 'always' } | ConditionReading;

/**
 * Read one condition, or say there is none.
 *
 * One reader for the named tier and the typed one, and it is `condition.ts`: a
 * rule landing in one tier and not the other would be a typed effect behaving
 * differently from the identical definition, which is exactly the second engine
 * this file's header forbids.
 */
function verdictOf(
	when: string | null,
	row: RowValues,
	scope: Scope,
	calls: FunctionEnv,
): Verdict {
	return when === null ? { kind: 'always' } : readCondition(when, row, scope, calls);
}

/** One change, against a condition somebody else has already read. */
function settle(
	source: PartSource,
	fields: PartFields,
	verdict: Verdict,
	scope: Scope,
	calls: FunctionEnv,
): Enrolment {
	if (verdict.kind === 'unreadable') {
		return {
			kind: 'unreadable',
			...source,
			fields,
			reason: verdict.reason,
			condition: true,
		};
	}
	if (verdict.kind === 'off' || verdict.kind === 'fault') {
		// Read tolerantly: neither contributes, so an amount that cannot be
		// resolved must not be able to refuse its target's slot.
		const worked = fields.option === null ? read(fields.amount, scope, calls) : null;
		const amount = worked !== null && 'value' in worked ? worked.value : null;
		if (verdict.kind === 'fault') {
			return {
				kind: 'stopped',
				...source,
				fields,
				reason: verdict.reason,
				amount: typeof amount === 'string' ? null : amount,
			};
		}
		return {
			kind: 'inactive',
			...source,
			fields,
			amount: typeof amount === 'number' ? amount : null,
		};
	}

	/*
	 * **An option change is never evaluated: the literal is the amount**
	 * (`docs/features/text-value-modifiers.md`). Whether it names one of the
	 * dropdown's options, and whether its operator may choose one, are the
	 * walk's to say, where the target's shape is known. A blank option keeps the
	 * blank amount's two meanings: unfinished on a row, missing on a definition.
	 */
	if (fields.option !== null) {
		if (fields.option === '') {
			if (source.typed !== null) return { kind: 'unfinished', ...source, fields };
			return {
				kind: 'unreadable',
				...source,
				fields,
				reason: `${called(source)} has no option.`,
				condition: false,
			};
		}
		return {
			kind: 'applies',
			...source,
			fields,
			conditional: verdict.kind === 'holds',
			contribution: {
				target: fields.target,
				operator: fields.operator,
				type: null,
				applies: 'result',
				amount: 0,
				option: fields.option,
			},
		};
	}

	if (fields.amount === '') {
		/*
		 * **A note makes a blank amount complete**, on both tiers. Without one the
		 * two keep today's meanings exactly: a typed part is unfinished and
		 * refuses nothing, a definition has no amount and refuses its slot.
		 */
		if (isNoteOnly(fields)) {
			return {
				kind: 'noted',
				...source,
				fields,
				conditional: verdict.kind === 'holds',
			};
		}
		if (source.typed !== null) return { kind: 'unfinished', ...source, fields };
		return {
			kind: 'unreadable',
			...source,
			fields,
			reason: `${called(source)} has no amount.`,
			condition: false,
		};
	}
	const amount = read(fields.amount, scope, calls);
	if ('reason' in amount) {
		return {
			kind: 'unreadable',
			...source,
			fields,
			reason: amount.reason,
			condition: false,
		};
	}
	const notNumber = `"${String(amount.value)}" is not a number, so ${called(source)} has no amount.`;
	/*
	 * **A boolean passes only for an operator that contests by value**, because
	 * only a Sets or an At least can set a flag (D2). It is not yet known whether
	 * the target is one, so it travels as a position with the shipped sentence
	 * beside it, and the walk refuses it with that sentence at a number — which
	 * keeps `"true" is not a number` byte for byte, and the target check in one
	 * place.
	 */
	const literal =
		typeof amount.value === 'boolean' && contestsByValue(fields.operator)
			? amount.value
			: undefined;
	if (typeof amount.value !== 'number' && literal === undefined) {
		return {
			kind: 'unreadable',
			...source,
			fields,
			reason: notNumber,
			condition: false,
			resolved: amount.value,
		};
	}

	return {
		kind: 'applies',
		...source,
		fields,
		conditional: verdict.kind === 'holds',
		contribution: {
			target: fields.target,
			operator: fields.operator,
			// Blank is untyped, so every modifier of that kind stacks — which is
			// what an author who has never heard of bonus types expects. An
			// override carries none whatever the part says.
			type: contestsByValue(fields.operator) ? null : fields.bonusType,
			/*
			 * **An override is in the result phase**, which is what SPEC §5 means by
			 * "by construction": it replaces the number the formula came to, which is
			 * where the result phase lands. Its own `applies` is refused rather than
			 * stored precisely *because* the answer is already known, so this states
			 * the known answer rather than the default.
			 *
			 * It reported `value` until a review read the two against each other —
			 * arithmetically invisible, because `stackModifiers` takes an override
			 * through `Math.max` into `override` and never through `add()`, and
			 * because the phase key is only ever built for a contested type, which an
			 * override never has. That is exactly what made it worth fixing rather
			 * than leaving: the one field named for the phase carried the opposite of
			 * the phase, and nothing would have said so until something read it.
			 */
			applies: contestsByValue(fields.operator) ? 'result' : fields.applies,
			amount: literal === undefined ? (amount.value as number) : literal ? 1 : 0,
			...(literal === undefined ? {} : { literal, notNumber }),
		},
	};
}
