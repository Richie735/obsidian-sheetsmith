/*
 * The sheet-wide name table (SPEC §5).
 *
 * Every component that holds values publishes them here, and every formula
 * on the sheet resolves against the result. This is what lets an armour
 * class read `abilities.DEX` instead of being told a number by hand.
 *
 * A bare name gives what the card *shows* — `abilities.DEX` is the +6 in
 * large type, not the 22 behind it — because that is the number the sheet
 * has already decided is the ability's meaning. `abilities.DEX.value` digs
 * out the stored score for the formula that genuinely wants it.
 *
 * Publishing a computed value means one name can depend on another, so the
 * table is lazy, memoised, and guards against a name that needs its own
 * result. SPEC §5 wants circular references caught when the layout is
 * saved; this is the runtime floor under that, and it is not optional —
 * without it a two-line cycle takes the app down with a stack overflow
 * rather than showing an error on two cards.
 *
 * The file also ties the name table to the row table an aggregate walks
 * (rows.ts). That is one job rather than two: this is where what every formula
 * on the sheet resolves against gets built, and that is now two tables instead
 * of one. They have to be built together because they are mutually lazy — a
 * published name may hold an aggregate, and a row's computed column may read a
 * published name — so neither can be finished before the other starts.
 */

import {
	ComponentConfig,
	ComponentDefinition,
	FieldExplainer,
	FieldResolver,
	ModifierContext,
	ModifierDefinitionView,
	ModifierSource,
	ModifierTarget,
	PromoteResult,
	RowsSource,
	RowValues,
	ScopeEntry,
	ModifierOutcome,
	ModifierGroup,
	ScopeValues,
	StateAccount,
	StateReader,
	StateTarget,
	TypedEffect,
	StoppedModifier,
	BufferAccount,
	BufferTarget,
	ChoiceAccount,
	ChoiceReader,
	ChoiceTarget,
	NameLabel,
} from '../types';
import {
	EMPTY_SCOPE,
	FormulaError,
	FunctionEnv,
	FunctionLibrary,
	NO_FUNCTIONS,
	Scope,
	Value,
} from './expression';
import { Layout } from '../parse/layout';
import { parseModifierDefinitions } from '../parse/modifier-definitions';
import { parseModifierTypes } from '../parse/modifier-types';
import { groupTargetLabel, parseModifierGroups, undeclaredGroup } from '../parse/modifier-groups';
import {
	groupsOf,
	mixedGroupList,
	namesNoGroup,
	spellGroups,
	WHERE_REFUSED,
} from '../parse/modifier-cell';
import { aimedAt, GroupAim, groupAim, GroupIndex, NO_GROUPS, reachOf } from './group-reach';
import {
	acceptingTargets,
	markedTargets,
	modifierTargetSource,
	ModifierTargetSource,
	noteTargets,
	publishedTargets,
	stateTargets,
	bufferTargets,
	choiceTargets,
	groupIndex,
	markedMembers,
} from './modifier-targets';
import {
	called,
	definitionTable,
	Enrolment,
	partCondition,
	resolveEnrolments,
	typedNoteTarget,
} from './modifier-definitions';
import {
	foldState,
	NO_STATES,
	shapesOf,
	StateLookup,
	stateVerdict,
} from './modifier-states';
import { suppressionWording } from './suppression-wording';
import { mayBeAtFault, readCondition, rowScope } from './condition';
import { Declarations, misconfigured, sheetDeclarations } from './declared';
import { withStopped } from './stopped';
import { faultInAnyBranch } from './every-branch';
import { nameText, withColumn } from './name-label';
import {
	ChoiceLookup,
	choiceShapesOf,
	choiceVerdict,
	foldChoice,
	NO_CHOICES,
} from './modifier-choices';
import {
	aimsAtBuffer,
	BufferLookup,
	bufferEntries,
	foldBuffer,
	grantAsked,
	grantVerdict,
	NO_BUFFERS,
	storedBuffer,
} from './modifier-buffers';
import {
	buildModifierTables,
	enrolmentOutcome,
	ModifierComponent,
	ModifierResult,
	modifierSlot,
	stackModifiers,
	withFloorVerdict,
} from './modifiers';
import {
	callsFrom,
	coerceValue,
	FormulaEnv,
	makeFieldExplainer,
	makeFieldResolver,
	NO_ENV,
	choiceReaderFor,
	stateReaderFor,
} from './resolve';
import { buildRowTable, RowComponent } from './rows';

export interface PublishedComponent {
	/** The component's layout id: the name formulas reference it by. */
	id: string;
	/**
	 * The component's own label, which is what a sentence naming one of its
	 * unnamed group members calls it (`docs/features/table-row-modifier-target.md`
	 * D5). Absent falls back to the id.
	 */
	label?: string;
	values: ScopeValues;
	/**
	 * The rows an aggregate may walk, where this component holds any. Absent
	 * on every component but a Table, and a component with none is still listed
	 * so that `sum(armour_class, x)` can say what is actually wrong with it
	 * rather than that no such name exists.
	 */
	rows?: RowsSource;
	/**
	 * Builds this component's field resolver against the environment it will
	 * read. A factory rather than a resolver, because that environment is the
	 * thing being built: a displayed value may reference another component,
	 * whose displayed value may reference a third, and a row's computed column
	 * may reference any of them.
	 */
	resolver?: (env: FormulaEnv) => FieldResolver;
	/**
	 * The companion to `resolver`, kept for the callers that ask a component why
	 * a field it has already seen fail did so.
	 *
	 * **No longer the modifier table's**, which is what it was added for: a
	 * refused slot still has to name the row *and the reason*, and the reason now
	 * comes from where the definition's amount is evaluated — the formula layer,
	 * which holds it in hand.
	 */
	explainer?: (env: FormulaEnv) => FieldExplainer;
	/**
	 * The enrolments this component's rows declare in the layout's modifier
	 * definitions (SPEC §5). Absent on every component but a Table, and on a
	 * Table with no modifier column.
	 */
	modifiers?: ModifierSource;
}

/** One component as the sheet found it: read, or the reason it was not. */
export interface ReadComponent {
	config: ComponentConfig;
	/** Undefined where the layout named a type the registry does not have. */
	component: ComponentDefinition | undefined;
	data: unknown;
	/** Why this component's section would not read, or null where it did. */
	error: string | null;
}

/**
 * What one component contributes to the two tables above.
 *
 * **A section that failed to read publishes nothing and holds no rows.** A
 * failed read leaves `data` null, and null is a card with nothing stored yet
 * rather than a card that could not be read — so without this a Table whose
 * markdown is malformed hands out its declared rows with blank cells, a total
 * reads 0 and an aggregate reads 0 or the declared-row count, beside a card
 * saying it could not read the section. That is the quietly wrong number
 * `columnTotal`, `scopeValues` and the row set all refuse by design, and from
 * here it reaches a Pool's max and a reset's `to`.
 *
 * **Every component is listed either way**, publishing nothing where it
 * cannot. That is what lets the row table tell "there is no table called that"
 * from "that component holds no rows": a component whose section would not read
 * is on the sheet, it just cannot say what it holds.
 *
 * **It was extracted because two callers built it, and it now has one.** The
 * sheet view and the harness both assembled this list and had already drifted —
 * the harness dropping a failed component where the view listed it. Both reach it
 * through `buildSheet` now, so *that* function is where the two-hosts argument
 * lives and `sheet.test.ts`'s host scan is what holds it; outside tests, nothing
 * else calls this at all.
 *
 * **What keeps it a function of its own is the policy above, not a second
 * caller.** Turning one read component into what it publishes is a rule with
 * three paragraphs behind it, and `buildSheet` is a five-line sequence that
 * should not also be the place the rule is stated — PATTERNS §1's "one
 * responsibility per file" read at the function.
 *
 * The test files that mirror `renderSheet` call this directly, and that is not a
 * mirror calling the thing it mirrors: what they exist to prove is the
 * composition — read every section, publish, resolve, write — which no test can
 * reach through the view itself. Re-deriving the publication policy beside it
 * would only mean their assertions held for a lookalike.
 */
export function publishedComponent({
	config,
	component,
	data,
	error,
}: ReadComponent): PublishedComponent {
	const readable = error === null ? component : undefined;
	return {
		id: config.id,
		label: config.label,
		values: readable?.scopeValues?.(data, config) ?? {},
		rows: readable?.scopeRows?.(data, config),
		modifiers: readable?.scopeModifiers?.(data, config),
		resolver: component
			? (env) => makeFieldResolver(component, config, data, env)
			: undefined,
		explainer: component
			? (env) => makeFieldExplainer(component, config, data, env)
			: undefined,
	};
}

/**
 * An absent or blank value is left out rather than published as "", so a
 * formula reading it fails as an unknown name — and the component says so —
 * instead of quietly computing from nothing.
 */
function clean(raw: unknown): Value | undefined {
	const value = coerceValue(raw);
	return value === '' ? undefined : value;
}

/**
 * Build everything a formula on the sheet resolves against: the names
 * components publish, the layout's functions, the rows an aggregate walks, and
 * what has been pushed at each published name.
 *
 * The three tables are mutually lazy, and that is the whole of the construction.
 * `env` is handed out before any of them exists, holding closures that reach the
 * tables built below it; nothing calls them until a formula is evaluated, which
 * is long after all three are in place. Each keeps its own memoisation and its
 * own re-entry guard, because they guard different things: one a name that needs
 * its own result, one a row set being walked while it is already being walked,
 * and one a modifier amount waiting on the total it is part of.
 */
export function buildSheetEnv(
	components: readonly PublishedComponent[],
	library: FunctionLibrary = NO_FUNCTIONS,
	/**
	 * The layout's modifier definitions, and the names a breakdown is offered
	 * for. Assembled once by `sheetModifierInput`, so the slot table and the
	 * sheet's own `ModifierContext` cannot disagree about either.
	 */
	modifiers: SheetModifiers = NO_SHEET_MODIFIERS,
	/** What the layout declares beside what is published, given whether a name is. */
	declares?: (has: (name: string) => boolean) => Declarations,
): FormulaEnv {
	const env: FormulaEnv = {
		library,
		...(declares === undefined ? {} : { declares: declares((name) => names.has(name)) }),
		sheet: (name) => names(name),
		has: (name) => names.has(name),
		rows: (id, caller) => rows(id, caller),
		modifiers: (name) => slots(name),
		states: (name, column) => states(name, column),
		choices: (name) => choices(name),
		// What the walk found, with what the note stores of the buffer beside it.
		buffers: (name) => {
			const result = buffers(name);
			const held = notes.get(name);
			return result === null || 'error' in result || held === undefined
				? result
				: { ...result, ...held };
		},
		// One guard for the whole sheet build, on `FormulaEnv.selfGuard`'s own
		// comment: the ring it catches crosses several separate `resolveField`
		// calls, so it must not be reset per evaluation.
		selfGuard: new Set(),
		floors: new Map(),
	};
	/** What each buffer's note stores, its own points and its records, by name. */
	const notes = new Map<string, { stored?: string; spent: Readonly<Record<string, string>> }>();
	for (const component of components) {
		for (const { name, buffer, entry } of bufferEntries(component.id, component.values)) {
			const stored = storedBuffer(entry);
			notes.set(name, { ...(stored === undefined ? {} : { stored }), spent: buffer.spent });
		}
	}
	const names = buildSheetScope(components, env);
	// One reader for every row on the sheet, so an aggregate and a published
	// name read one level or flag the same way (D10).
	const readState = stateReaderFor(env);
	const rows = buildRowTable(
		components.map((component): RowComponent => {
			const source = component.rows;
			if (source === undefined) return { id: component.id };
			// The resolver a row's computed columns run against, bound to the
			// same environment the name table's own entries are bound to: a
			// column formula and a published cell must not resolve differently.
			const resolve = component.resolver?.(env) ?? ((): null => null);
			return { id: component.id, rows: () => source(resolve, readState) };
		}),
	);
	const { slots, states, buffers, choices } = buildModifierTables(
		components.map((component): ModifierComponent => {
			const source = component.modifiers;
			if (source === undefined) return { id: component.id };
			// The same resolver the name table binds, so a computed column in a
			// modifier row's scope resolves through exactly the path a published
			// row's cell does. A component with none still declares enrolments;
			// what it gets is a reader that finds no field, which is what a
			// component declaring no formula fields would have anyway.
			const resolve = component.resolver?.(env) ?? ((): null => null);
			return { id: component.id, pushes: () => source(resolve) };
		}),
		modifiers.definitions,
		// The sheet as a definition's expressions see it: the layout's functions,
		// the names to fall through to, and the row table an amount may aggregate
		// over. Through `callsFrom`, which is the one conversion (`resolve.ts`).
		callsFrom(env),
		shapesOf(modifiers.states ?? []),
		new Set((modifiers.buffers ?? []).map((target) => target.name)),
		choiceShapesOf(modifiers.choices ?? []),
		modifiers.groupIndex ?? NO_GROUPS,
	);
	return env;
}


/**
 * The layout's half of the modifier machinery, assembled once.
 *
 * Two facts, and both are properties of the *layout* rather than of a note: which
 * changes it declares, and which of its published names take one. Held together
 * because every consumer wants both — the slot table resolves an enrolment against
 * the definitions, and both of `ModifierContext`'s questions are bounded by the
 * accepting set — and because deriving either twice is precisely the bug the
 * shipped feature had to fix.
 *
 * **Nothing here bounds the arithmetic.** That is worth saying at the top because
 * this file said the opposite of its own member two paragraphs down, and a reader
 * checking the bound got whichever answer they read first. The override is applied
 * in `formula/resolve.ts`, bounded by the slot actually having been read on the
 * path an evaluation took — which is tighter than this set and must be, since the
 * language's `if` is lazy and this set is deliberately lazy-proof.
 */
export interface SheetModifiers {
	/** Every usable definition, in declaration order. */
	definitions: readonly ModifierDefinitionView[];
	/**
	 * The accepting targets with their labels, in publication order.
	 *
	 * The form's **Value** select is over this, and so is the layout editor's own
	 * picker: one derivation, so the sheet and the pane cannot offer different
	 * lists. It is the same set `accepting` below is a bare index of.
	 */
	targets: readonly ModifierTarget[];
	/**
	 * Every published name and its label, whether or not it accepts a modifier.
	 *
	 * What gives a stored target outside the accepting set a *word*. Without it a
	 * popover on a player's own inventory row read `passive_perception`, which is
	 * the identifier and not the value's name.
	 */
	published: readonly ModifierTarget[];
	/**
	 * The layout's declared bonus types, in declaration order.
	 *
	 * The form's **Bonus type** select, and the test behind `<type> (not declared)`
	 * on a typed effect naming one the layout dropped.
	 */
	bonusTypes: readonly string[];
	/**
	 * The published names some formula reads a modifier for: the wide set
	 * (`acceptingTargets`).
	 *
	 * What an enrolment's outcome is bounded by, and nothing more: an enrolment
	 * whose target accepts none reports that it changes nothing, which keeps a
	 * modifier cell's glyph from claiming an effect and is the only bound on the
	 * one query that enters the modifier walk from the sheet. A breakdown, and so
	 * a mark, is bounded by `marked` below, which is narrower.
	 *
	 * **The override step is bounded elsewhere and more tightly** — by the slot
	 * actually having been read on the path an evaluation took (`resolve.ts`) — so
	 * nothing here decides arithmetic. The header above says the same thing; they
	 * disagreed once, which is how a second `override + total` came to be written
	 * under this bound instead of that one.
	 */
	accepting: ReadonlySet<string>;
	/**
	 * The published names a modifier can move: those whose *own* component's
	 * formulas mention `mod.self` or `mod.<that name>` (`markedTargets`).
	 *
	 * **What a breakdown's arithmetic, and so every mark on a number, is bounded
	 * by.** A subset of `accepting`, which also admits a name some *other*
	 * formula reads through `mod.<name>` — that name's own number never moves, so
	 * bounding the mark on the wide set drew it, and listed contributors, over a
	 * value nothing changed. `accepting` keeps the outcomes, because a push at
	 * such a name does move the component reading it; this keeps the mark, which
	 * is about the number on the card.
	 */
	marked: ReadonlySet<string>;
	/**
	 * Every published name a note may be aimed at, with its label: the names
	 * whose component draws notes (`noteTargets`). The form's **Value** select
	 * offers the ones outside `targets` under **Notes only**.
	 *
	 * Optional together with `notable`, and absent means none: a pair assembled
	 * by hand before notes existed bounds notes to nothing, which is the truth
	 * for it (`sheetModifierInput` always sets both).
	 */
	noteTargets?: readonly ModifierTarget[];
	/**
	 * The same set as a bare index, which is what bounds notes the way
	 * `accepting` bounds arithmetic: a name outside it is never handed a note,
	 * and the outcome of a note aimed at one says so.
	 */
	notable?: ReadonlySet<string>;
	/**
	 * Every level and flag a modifier may set (`stateTargets`), which the walk
	 * reduces apart from the slots and the form offers under **Levels and
	 * flags**. Optional on `noteTargets`' terms, and absent means none.
	 */
	states?: readonly StateTarget[];
	/**
	 * Every buffer a grant may raise (`bufferTargets`), which the walk reduces
	 * apart from the slots and the form offers under **Temporary points**.
	 * Optional on `states`' terms, and absent means none.
	 */
	buffers?: readonly BufferTarget[];
	/**
	 * Every dropdown a change may choose an option of (`choiceTargets`), which
	 * the walk reduces apart from the slots and the form offers under
	 * **Dropdowns**. Optional on `states`' terms, and absent means none.
	 */
	choices?: readonly ChoiceTarget[];
	/**
	 * The layout's declared modifier groups, in declaration order
	 * (`docs/features/table-row-modifier-target.md` D6): what the form's **Value**
	 * select offers under **Modifier groups**. Optional on `states`' terms, and
	 * absent means none.
	 */
	groups?: readonly ModifierGroup[];
	/**
	 * Which values are in each group, read off the sheet as it is now, character
	 * rows included (`groupIndex`): what the walk expands a group change into and
	 * what the row's reach line counts. Absent is none.
	 */
	groupIndex?: GroupIndex;
}

/** A layout with no modifiers, and the paths with no layout at all. */
export const NO_SHEET_MODIFIERS: SheetModifiers = {
	definitions: [],
	targets: [],
	published: [],
	bonusTypes: [],
	accepting: new Set(),
	marked: new Set(),
	noteTargets: [],
	notable: new Set(),
	states: [],
	buffers: [],
	choices: [],
	groups: [],
	groupIndex: NO_GROUPS,
};

/**
 * The one assembly of the pair above.
 *
 * Here beside `buildSheetEnv`, `sheetModifiers` and `publishedComponent`, and
 * **`buildSheet` is its only caller** — the two-hosts argument that extracted all
 * four of them is that function's now, and `sheet.test.ts`'s host scan is what
 * holds the view and the harness to it. What earns this one its own name is the
 * derivation below: the accepting set is a property of the layout and getting it
 * from anywhere else is the bug this function exists to make unspellable.
 *
 * **The accepting set is derived from the static sources**, which is the half that
 * had a bug in it before: deriving it from a note's data made a transient fact
 * about one character decide what a layout accepts — a broken section or an
 * unreadable column total dropped names the editor still offered.
 * `modifierTargetSource` is the one answer, and both hosts reach it through the
 * same function the editor does.
 */
export function sheetModifierInput(
	definitions: readonly ModifierDefinitionView[],
	sources: readonly ModifierTargetSource[],
	/**
	 * The layout's declared bonus types, already read.
	 *
	 * Handed in rather than parsed here, because `parseModifierTypes` also reports
	 * every definition typed against a name the layout does not declare and that
	 * report belongs to the editor. This wants only the vocabulary.
	 */
	bonusTypes: readonly string[] = [],
): SheetModifiers {
	const targets = acceptingTargets(sources);
	const notes = noteTargets(sources);
	return {
		definitions,
		targets,
		published: publishedTargets(sources),
		bonusTypes,
		accepting: new Set(targets.map((target) => target.name)),
		marked: new Set(markedTargets(sources).map((target) => target.name)),
		noteTargets: notes,
		notable: new Set(notes.map((target) => target.name)),
		states: stateTargets(sources),
		buffers: bufferTargets(sources),
		choices: choiceTargets(sources),
	};
}

/**
 * Every name some part on this sheet could carry a note to, found by reading
 * text and never by evaluating it (`docs/features/modifier-notes.md` F).
 *
 * **What bounds a breakdown's entry into the modifier walk at a name outside
 * `marked`.** `marked` bounds that entry for the arithmetic, and
 * `sheetModifiers` argues why the bound matters; notes need a wider set, and
 * asking at every note target on every render would move the walk's first
 * entry on sheets carrying no note at all. With this, a sheet with no note
 * anywhere enters the walk from a breakdown at the `marked` names alone.
 *
 * **A static scan, because gathering pushes is not one.** The spec's first
 * choice was to read the pushes themselves; it does not hold, since a Table's
 * and a Record set's sources build each row's `RowValues` eagerly, and that
 * evaluates every computed column through the resolver they are handed. So the
 * sources are called here with a resolver that finds nothing, which reads
 * every part's own text and evaluates no formula, and the definitions are read
 * as declared. A named part's note is its definition's, so a definition noting
 * a target makes it a candidate whether or not a row enrols — a superset, which
 * only means the walk is entered and finds nothing.
 */
export function noteCandidates(
	components: readonly PublishedComponent[],
	definitions: readonly ModifierDefinitionView[],
	/**
	 * The sheet's groups, so a note aimed at a group makes each of its members a
	 * candidate (`docs/features/table-row-modifier-target.md` D3): a note through
	 * a group lands per member, exactly as one aimed at the member by name.
	 * Absent is none.
	 */
	groups: GroupIndex = NO_GROUPS,
	/** The sheet's calls, for whether a condition could be at fault. Absent finds none that is. */
	calls: FunctionEnv = {},
): ReadonlySet<string> {
	const found = new Set<string>();
	const add = (target: string): void => {
		const listed = groupsOf(target);
		if (listed === null) {
			found.add(target);
			return;
		}
		for (const { member } of reachOf(listed, groups)) found.add(member.name);
	};
	for (const definition of definitions) {
		for (const change of definition.changes) {
			const target = change.target.trim();
			if ((change.note ?? '').trim() !== '' && target !== '') add(target);
		}
	}
	// A resolver that resolves nothing: the scan reads text and must not reach
	// the name table, the row table or the walk.
	const inert: FieldResolver = () => null;
	const table = definitionTable(definitions);
	for (const component of components) {
		for (const push of component.modifiers?.(inert) ?? []) {
			const target = typedNoteTarget(push.part);
			if (target !== null) add(target);
			// A modifier its own condition stops is listed where a note is, so a
			// value one could be aimed at may look too.
			const { when, targets } = partCondition(table, push.part);
			if (when !== null && mayBeAtFault(when, push.row, calls)) targets.forEach(add);
		}
	}
	return found;
}

/**
 * A stopped modifier as one name lists it, or nothing: its number where the name
 * takes one, and its words where the name draws notes. Where it takes no number,
 * the words are all the reader would have seen here.
 */
function listedStopped(one: StoppedModifier, accepts: boolean, notesHere: boolean): StoppedModifier[] {
	const words = one.note !== undefined && notesHere;
	if (one.noteOnly === true || !accepts) return words ? [{ ...one, noteOnly: true }] : [];
	if (words || one.note === undefined) return [one];
	const { note: _unseen, ...rest } = one;
	return [rest];
}

/**
 * Everything a formula on this sheet resolves against, assembled in one call.
 *
 * **The one place the sequence is spelled, and it exists because review could not
 * see it.** Four steps have to happen in one order — a source per component, the
 * layout's definitions read against those sources, the pair held together, the
 * environment built over it, the context built over that — and they were written
 * out at three sites: the sheet view, the harness, and the fixture test.
 * `sheetModifierInput` extracted the *number* and left the *application*
 * triplicated, which is `PATTERNS.md` §1's own named trap: share the application,
 * not just the fact.
 *
 * **What that cost, measured rather than argued.** On a copy of the tree, three
 * separate mutations each left the full suite green: dropping the third argument
 * to `buildSheetEnv` in the view, the same in the harness, and handing `[]` where
 * the parsed definitions go. None of them crashes — the slot table simply holds
 * no definitions, so nothing applies and every card reads unmodified, **while a
 * modifier cell still resolves its own name against `modifiers.definitions` and
 * draws `zap`.** A sheet of magic items that do nothing, with glyphs saying they
 * do. `sheet.test.ts`'s host scan is what turns each of those mutations red now.
 *
 * It also makes the ordering unstateable wrongly, which is the half a guard
 * cannot cover: the environment must exist before the context that reads it, and
 * both must be built over one `SheetModifiers`.
 *
 * **It takes the `Layout`, and that is a folder dependency this file did not have
 * before.** `parse/` already imports `formula/` — `parse/layout.ts` takes `isName`
 * and the reserved id — so the two are now mutually dependent at the folder level,
 * with no module cycle: nothing `parse/modifier-definitions.ts` reaches imports
 * this file back. The alternative is a fourth copy of the sequence somewhere that
 * may import both, and a copy is what this function exists to delete. Both halves
 * stay pure, so Constraint 5 is untouched.
 */
export function buildSheet(
	layout: Layout,
	/** Every component as the sheet found it, read or refused. */
	prepared: readonly ReadComponent[],
	library: FunctionLibrary = NO_FUNCTIONS,
	/**
	 * How this host writes one appended definition into the layout file (§8).
	 *
	 * **A host's, because a component never touches the file and neither does
	 * `formula/`.** Absent where there is nothing to write to — a component
	 * rendered on its own, a formula evaluated in a test — and the form then
	 * refuses the gesture with a sentence rather than hiding it, so nothing about
	 * the surface depends on which host drew it.
	 */
	promote?: (name: string, effect: TypedEffect) => Promise<PromoteResult>,
): {
	env: FormulaEnv;
	modifiers: ModifierContext;
	/**
	 * The names whose own formula reads a modifier (`SheetModifiers.marked`),
	 * which is every name a breakdown can list a line at — so every name the
	 * sheet's in-play tint can land on (`view/placement-decorations.ts`).
	 */
	marked: ReadonlySet<string>;
} {
	/*
	 * The sources come from the *configuration* and never from a note, which is
	 * SPEC §7's decision: which names accept a modifier, and which changes the
	 * layout declares, are properties of the layout. `modifierTargetSource` is
	 * where that is argued, and one call here is what stops a host reaching a
	 * different answer from the layout editor's.
	 */
	const sources = prepared.map((entry) =>
		modifierTargetSource(entry.config, entry.component),
	);
	// A definition that cannot be used is left out and reported in the editor,
	// exactly as an unparseable function definition is.
	const input = sheetModifierInput(
		parseModifierDefinitions(layout, sources).definitions,
		sources,
		// The vocabulary only. Every problem this parser reports is the editor's,
		// and reporting one here would be `docs/UI.md` §9's two answers to one
		// question.
		parseModifierTypes(layout).names,
	);
	const published = prepared.map(publishedComponent);
	/*
	 * **Groups are read off the values as they are now**, because a row the
	 * character added joins its table's default and has a slot of its own
	 * (`docs/features/table-row-modifier-target.md` D5) — a fact about this
	 * note, unlike everything above. The static sources keep every formula; only
	 * the values are the note's. An unnamed member whose own component reads
	 * `mod.self` is marked, and so accepting, on `markedTargets`' relative rule.
	 */
	const live = sources.map((source, at) => ({
		...source,
		values: published[at]?.values ?? {},
	}));
	const declaredGroups = parseModifierGroups(layout).groups;
	const members = markedMembers(live);
	/*
	 * An unnamed member of a component that draws notes can show a note pushed
	 * through its group, as a named one can (D3); nothing can aim at it by name.
	 */
	const notableMembers = live
		.filter((source) => source.drawsNotes === true)
		.flatMap((source) => (source.values.unnamed ?? []).map((member) => member.key));
	const grouped: SheetModifiers = {
		...input,
		groups: declaredGroups,
		groupIndex: groupIndex(declaredGroups, live),
		marked: new Set([...input.marked, ...members]),
		accepting: new Set([...input.accepting, ...members]),
		notable: new Set([...(input.notable ?? []), ...notableMembers]),
	};
	// A component with no section in the note read nothing, so its error is still to ask for.
	const troubled = (id: string): boolean =>
		prepared.some(
			({ config, component, error }) => config.id === id && (error !== null || misconfigured(component, config)),
		);
	const env = buildSheetEnv(published, library, grouped, (has) =>
		sheetDeclarations(
			sources,
			troubled,
			layout.functions ?? [],
			library,
			has,
		),
	);
	/** Memoised, and taken only when a breakdown first needs it. */
	let candidates: ReadonlySet<string> | null = null;
	const modifiers = sheetModifiers(
		grouped,
		env,
		promote,
		() => (candidates ??= noteCandidates(published, input.definitions, grouped.groupIndex, callsFrom(env))),
	);
	return {
		env,
		marked: grouped.marked,
		modifiers: {
			...modifiers,
			faultIn: (effect, own) => {
				const aim = groupAim({ target: effect.target, where: effect.where ?? null });
				return faultInAnyBranch(
					effect,
					own,
					new Set(
						aim.kind === 'groups'
							? reachOf(aim.groups, grouped.groupIndex ?? NO_GROUPS).map(({ member }) => member.name)
							: [effect.target],
					),
					{ has: (name) => env.has?.(name) ?? false, library, rows: env.rows },
				);
			},
		},
	};
}

/**
 * What a component cannot work out about modifiers for itself (SPEC §5): which
 * changes this layout declares, what one row's enrolment comes to, and what has
 * been pushed at a given name.
 *
 * Here beside `buildSheetEnv` and `publishedComponent`, and **`buildSheet` is its
 * only caller** — the two-hosts argument that extracted all four of them is that
 * function's now, and `sheet.test.ts`'s host scan is what holds the view and the
 * harness to it. What earns this one its own name is the two rules below, which
 * decide what a component may draw and are too load-bearing to state inside a
 * five-line sequence.
 *
 * **No arithmetic for a name a push cannot move**, and that is a rule rather
 * than an optimisation. Three sets bound three things: an enrolment's outcome
 * by `accepting`, the wide set, since a push there moves *something*; a
 * breakdown's arithmetic, and so every mark, by `marked`, the names whose own
 * formula reads the push, so a name read only through another component's
 * `mod.<name>` lists nothing; and notes by `notable`, because a note needs no
 * slot. A name outside all three gets nothing. It is what keeps a card from
 * drawing a mark over an enrolment that is not moving its number — a definition
 * aimed at a value whose formula reads no slot changes nothing, and the place
 * that says so is the editor's report beside the target picker that chose it.
 * It also means a name nothing could read never sets the walk going.
 *
 * **A refused slot has no breakdown either.** The refusal is already on the card
 * as `?` with the row named under it, through the formula that read the slot; a
 * breakdown of nothing is the honest companion, because there is no number to
 * take apart.
 */
export function sheetModifiers(
	modifiers: SheetModifiers,
	env: FormulaEnv,
	/** The host's layout write (§8), or nothing where this host has none. */
	promote?: (name: string, effect: TypedEffect) => Promise<PromoteResult>,
	/**
	 * The names some part could carry a note to (`noteCandidates`), which is what
	 * lets a breakdown enter the walk at a note target outside `marked`.
	 * Absent offers none: notes then reach `marked` names only, which is never
	 * a wider walk than the one a breakdown enters for its arithmetic.
	 */
	candidates: () => ReadonlySet<string> = () => new Set(),
): ModifierContext {
	const table = definitionTable(modifiers.definitions);
	const calls = callsFrom(env);
	const notable = modifiers.notable ?? new Set<string>();
	/**
	 * The reader's own word for a published name.
	 *
	 * The accepting map first, since a definition's own view is built from it;
	 * then the published one, which is the case the sheet had wrong — a value that
	 * reads no modifier is still *published*, so it has a label. The bare name is
	 * left only for a target this layout does not publish at all, where there is
	 * nothing else it could be called, which is the case a typed effect reaches by
	 * a hand-edited cell naming a value that is not there.
	 */
	const labels = new Map<string, string>();
	for (const target of modifiers.published) labels.set(target.name, target.label);
	for (const target of modifiers.targets) labels.set(target.name, target.label);
	const label = (name: string): string => labels.get(name) ?? name;
	/*
	 * **The same name as parts, beside the label**
	 * (`docs/features/published-name-labels.md`), so a surface drawing another
	 * width composes rather than splitting `targetLabel`. Only a published name
	 * has parts; a target this layout does not publish has none, and its outcome
	 * carries no `targetName`.
	 */
	const nameParts = new Map<string, NameLabel>();
	for (const target of [...modifiers.published, ...modifiers.targets]) {
		if (target.parts !== undefined) nameParts.set(target.name, target.parts);
	}
	/** An outcome's `targetName`, the column on the parts where it names one. */
	const targetName = (name: string, column: string | null = null): { targetName?: NameLabel } => {
		const parts = nameParts.get(name);
		if (parts === undefined) return {};
		return { targetName: column === null ? parts : { ...parts, column } };
	};
	/**
	 * A column state's full label, composed with the column on the parts. A
	 * target this layout does not publish has no parts, and none is made up for
	 * it: what `label` says of it, then the column.
	 */
	const columnLabel = (name: string, column: string): string => {
		const parts = nameParts.get(name);
		return parts === undefined
			? withColumn(label(name), column)
			: nameText({ ...parts, column }, 'full', { component: true });
	};
	/**
	 * What has been pushed at a name, with its floor's verdict on the line
	 * (`withFloorVerdict`). A name holding an at least that nothing has evaluated
	 * yet is evaluated first, through the sheet's own memoised name, because the
	 * verdict exists only once the number does — and a breakdown or a glyph saying
	 * a floor applies before anybody knew is the disagreement the record is for.
	 */
	const settled = (name: string): ModifierResult => {
		const result = env.modifiers(name);
		if ('error' in result || (result.atLeast ?? null) === null) return result;
		if (env.floors !== undefined && !env.floors.has(name)) env.sheet(name);
		return withFloorVerdict(result, env.floors?.get(name));
	};
	/**
	 * Why a note aimed at this name will not be shown, or null where it will.
	 *
	 * The reader's sentence, in the split the arithmetic one below argues for:
	 * the author's sentence is in `parse/modifier-definitions.ts` beside the
	 * picker that chose the target. Both read `notable`, which is the one
	 * derivation (`noteTargets`). **One sentence for every name outside it**,
	 * published or a typo: a second wording for an unpublished name would put two
	 * different lines under one misspelt part with an amount, and "cannot show a
	 * note" is true of both.
	 */
	const noteRefusal = (target: string): string | null => {
		if (target === '' || notable.has(target)) return null;
		return `${label(target)} cannot show a note yet, so this note is not shown. Its layout has to aim it at a value that draws notes.`;
	};
	const shapes = shapesOf(modifiers.states ?? []);
	const lookup: StateLookup = env.states ?? NO_STATES;
	/**
	 * What one part comes to where it is aimed at a level or a flag, or null
	 * where it is aimed at a number (`docs/features/non-number-modifiers.md`).
	 *
	 * **Each verdict is the walk's**, read through the same address, position and
	 * fold, so the row's popup and the ring cannot disagree about a refusal. One
	 * thing it cannot say: whether an At least is already beaten by what the note
	 * stores, because the row is not the state's — so the ring's own door is
	 * where `already higher` against the note is said.
	 */
	const stateOutcome = (
		found: Exclude<Enrolment, { kind: 'unknown' }>,
		pushed: boolean,
	): ModifierOutcome | null => {
		const { fields } = found;
		// The walk's own verdict, through the one function both read.
		const verdict = stateVerdict(shapes, found, label);
		if (verdict.kind === 'number' || (verdict.kind === 'quiet' && found.kind !== 'stopped')) {
			return null;
		}
		const named = {
			definition: found.definition,
			change: found.change,
			typed: found.typed,
			target: fields.target,
			// The column goes on the label, so the row's popup says which ring:
			// on the parts, composed, never appended to a string.
			...targetName(fields.target, fields.column),
			targetLabel:
				fields.column === null
					? label(fields.target)
					: columnLabel(fields.target, fields.column),
			...(verdict.kind !== 'stray' && verdict.shape !== null ? { state: verdict.shape } : {}),
		};
		const refused = (suppressed: string, amount: number | null = null): ModifierOutcome => ({
			...named,
			applies: false,
			amount,
			condition: null,
			suppressed,
		});
		if (found.kind === 'stopped') {
			return refused(found.reason, found.amount === null ? null : Number(found.amount));
		}
		if (verdict.kind === 'quiet') return null;
		if (verdict.kind !== 'set') return refused(verdict.reason);
		if (found.kind !== 'applies') return null;
		const result = pushed ? lookup(fields.target, fields.column) : null;
		if (result !== null && 'error' in result) return refused(result.error, verdict.position);
		/*
		 * **Beaten only by a higher change of its own kind**: the row is not the
		 * state's, so what the note stores is unknown here, and whether a floor is
		 * already met is the ring's door's to say. A tie is not a loss — the two
		 * rows are symmetric, as `suppressionOf` rules for a number.
		 */
		const { operator } = found.contribution;
		const rivals = (result === null ? [] : result.lines).filter((line) => line.operator === operator);
		const top = Math.max(verdict.position, ...rivals.map((line) => line.amount));
		const suppressed =
			verdict.position < top
				? suppressionWording(operator === 'override' ? 'override' : 'at least', false, 'value')
				: null;
		return {
			...named,
			applies: suppressed === null,
			amount: verdict.position,
			condition: found.conditional ? true : null,
			suppressed,
		};
	};
	const choiceShapes = choiceShapesOf(modifiers.choices ?? []);
	const chosen: ChoiceLookup = env.choices ?? NO_CHOICES;
	/**
	 * What one part comes to where it carries an option, or null where it does
	 * not (`docs/features/text-value-modifiers.md`).
	 *
	 * **Each verdict is the walk's**, through `choiceVerdict` and the fold, so the
	 * row's popup and the card's door cannot disagree about a refusal: a stray
	 * (D7), an operator (D3), a literal naming no option (D4), and two rows
	 * disagreeing (D5) all reach the row in the door's own sentence.
	 */
	const choiceOutcome = (
		found: Exclude<Enrolment, { kind: 'unknown' }>,
		row: RowValues,
		/** The row's component, as its pushes name it. */
		source: string,
		pushed: boolean,
	): ModifierOutcome | null => {
		const { fields } = found;
		const verdict = choiceVerdict(choiceShapes, found, label);
		if (verdict.kind === 'none') return null;
		const named = {
			definition: found.definition,
			change: found.change,
			typed: found.typed,
			target: fields.target,
			targetLabel: label(fields.target),
			...targetName(fields.target),
			...(verdict.kind === 'stray' || fields.option === null
				? {}
				: { choice: { shape: verdict.shape, option: fields.option } }),
		};
		const refused = (suppressed: string): ModifierOutcome => ({
			...named,
			applies: false,
			amount: null,
			condition: null,
			suppressed,
		});
		if (verdict.kind === 'stray' || verdict.kind === 'refused') return refused(verdict.reason);
		if (found.kind === 'stopped') return refused(found.reason);
		if (verdict.kind === 'quiet') {
			// A false condition still says what the row would choose, as an
			// inactive number says what it would add.
			return found.kind === 'inactive'
				? { ...named, applies: false, amount: null, condition: false, suppressed: null }
				: null;
		}
		if (found.kind !== 'applies') return null;
		const result = pushed ? chosen(fields.target) : null;
		if (result !== null && 'error' in result) return refused(result.error);
		const account = result === null ? null : foldChoice(result, undefined);
		if (account !== null && account.error !== null) return refused(account.error);
		/*
		 * **A tie is listed as the walk lists it**: the first line naming the
		 * option applies and the rest say another override of the same value
		 * applies. This row's own line is the one with its component and its
		 * label; a miss reads as applying, since nothing beat it.
		 */
		const first = account?.lines[0];
		const isFirst =
			first === undefined || (first.source === source && first.label === row.label);
		return {
			...named,
			applies: isFirst,
			amount: null,
			condition: found.conditional ? true : null,
			suppressed: isFirst ? null : suppressionWording('override', true, 'value'),
		};
	};
	const bufferNames = new Set((modifiers.buffers ?? []).map((target) => target.name));
	const grants: BufferLookup = env.buffers ?? NO_BUFFERS;
	/**
	 * What one part comes to where it is aimed at a buffer, or null where it is
	 * not (`docs/features/granted-temporary-points.md`).
	 *
	 * **Each verdict is the walk's**, through the same sentences in the same
	 * order, so the row's popup and the pill's door cannot disagree about a
	 * refusal. What it cannot say is whether the pool's own points beat it, since
	 * the row is not the buffer's: the door says that.
	 */
	const bufferOutcome = (
		found: Exclude<Enrolment, { kind: 'unknown' }>,
		row: RowValues,
		/** The row's component, whose label is half of the grant's key. */
		source: string,
		pushed: boolean,
	): ModifierOutcome | null => {
		const { fields } = found;
		if (!aimsAtBuffer(bufferNames, fields.target, fields.column)) return null;
		// Text is known and judged here, as the walk judges it (D4); what nothing
		// knows falls through to the row's own unreadable line, as it refuses the
		// buffer (D11).
		const asked = grantAsked(found);
		if (asked === null && found.kind !== 'stopped') return null;
		const named = {
			definition: found.definition,
			change: found.change,
			typed: found.typed,
			target: fields.target,
			targetLabel: label(fields.target),
			...targetName(fields.target),
			grant: true as const,
		};
		const refused = (suppressed: string, amount: number | null = null): ModifierOutcome => ({
			...named,
			applies: false,
			amount,
			condition: null,
			suppressed,
		});
		if (found.kind === 'stopped') {
			return refused(found.reason, typeof found.amount === 'number' ? found.amount : null);
		}
		if (asked === null) return null;
		// The walk's own verdict, through the one function both read.
		const verdict = grantVerdict(
			fields.operator,
			asked,
			called(found),
			source,
			row.label,
		);
		if (verdict.refused !== null || verdict.amount === null) {
			return refused(verdict.refused ?? '');
		}
		const result = pushed ? grants(fields.target) : null;
		if (result !== null && 'error' in result) return refused(result.error, verdict.amount);
		/*
		 * **The door's own verdict**: the grants folded against what the note
		 * stores of the buffer, its own points and its records, so a grant spent
		 * down below another is the one passed over, and one the pool's own points
		 * beat is `already higher`, on the row as at the door (D6). Its own line is
		 * found by key and nothing else: a label alone would match a same-named
		 * row on another component, which is what the source in the key keeps
		 * apart. A miss weighs the grant's whole amount against what the buffer
		 * draws.
		 */
		const account =
			result === null ? null : foldBuffer('', result.stored, result.spent ?? {}, result);
		const own = account?.grants.find(
			(line) => line.refused === undefined && verdict.key !== null && line.key === verdict.key,
		);
		const suppressed =
			own !== undefined
				? own.suppressed
				: account !== null && verdict.amount < account.effective
					? suppressionWording('grant', false, 'value')
					: null;
		return {
			...named,
			applies: suppressed === null,
			amount: verdict.amount,
			condition: found.kind === 'applies' && found.conditional ? true : null,
			suppressed,
		};
	};
	/**
	 * The verdict on one enrolment aimed at one value.
	 *
	 * **A part whose row pushed nothing is judged alone.** Each lookup answers
	 * for the pushes that were made, so asking it why this part lost names a
	 * rival it never met, or an error another row caused. Not asked, what is left
	 * to say is what is true of the part itself.
	 */
	const judged = (
		found: Enrolment,
		row: RowValues,
		source: string,
		pushed: boolean,
	): ModifierOutcome => {
		if (found.kind !== 'unknown') {
			// A dropdown's option, in the walk's words; never arithmetic.
			const option = choiceOutcome(found, row, source, pushed);
			if (option !== null) return option;
			// A grant at a buffer, in the walk's words.
			const granted = bufferOutcome(found, row, source, pushed);
			if (granted !== null) return granted;
			// A level or a flag, or a boolean at a number, in the walk's words.
			const stated = stateOutcome(found, pushed);
			if (stated !== null) return stated;
		}
		// Alone, the slot holds this contribution and nothing else, so the stacking
		// rule still says an addition of 0 adds nothing.
		const slot =
			!pushed && found.kind === 'applies'
				? () => stackModifiers([{ ...found.contribution, label: row.label, source }])
				: settled;
		/*
		 * **A note's own verdict, beside the arithmetic's.** A note-only part
		 * at a name that can show it applies — it needs no slot, so the
		 * accepting set has nothing to say about it — and one that cannot is
		 * not applying, saying why. **A part with an amount *and* a note keeps
		 * its amount's verdict exactly as before notes existed** — the spec's
		 * "judged as today" — and carries what its note is doing beside it in
		 * `noteLine`: refused where the target cannot show it, or still shown
		 * where the amount changes nothing.
		 */
		const refused =
			found.kind === 'unknown' || found.fields.note === null
				? null
				: noteRefusal(found.fields.target);
		const withRefusal = refused === null ? {} : { noteLine: refused };
		if (found.kind === 'noted') {
			const outcome = { ...enrolmentOutcome(found, slot, label), ...targetName(found.fields.target) };
			return refused === null
				? outcome
				: { ...outcome, applies: false, suppressed: refused };
		}
		if (
			found.kind === 'applies' &&
			!modifiers.accepting.has(found.contribution.target)
		) {
			const named = label(found.contribution.target);
			const noteShows = pushed && found.fields.note !== null && refused === null;
			return {
				definition: found.definition,
				change: found.change,
				typed: found.typed,
				target: found.contribution.target,
				targetLabel: named,
				...targetName(found.contribution.target),
				applies: false,
				amount: found.contribution.amount,
				condition: found.conditional ? true : null,
				suppressed: `${named} does not take modifiers, so nothing changes. Its own formula has to ask for them, which is a layout edit.`,
				...(noteShows ? { noteLine: 'Its note still shows.' } : withRefusal),
			};
		}
		return {
			...enrolmentOutcome(found, slot, label),
			...(found.kind === 'unknown' ? {} : targetName(found.fields.target)),
			...withRefusal,
		};
	};
	/**
	 * What one enrolment comes to on its row, aimed at one value: the body every
	 * part aimed at a name runs, and the one a group part runs once per member
	 * (`docs/features/table-row-modifier-target.md` D10), so a member's verdict
	 * on the reach line is the verdict the same change aimed at it by name gets.
	 *
	 * A part that would stand alone still changes nothing while its row pushes
	 * nothing, and says that is the only reason (`ModifierOutcome.unpushed`).
	 */
	const single = (
		found: Enrolment,
		row: RowValues,
		source: string,
		pushed: boolean,
	): ModifierOutcome => {
		const outcome = judged(found, row, source, pushed);
		return pushed || !outcome.applies ? outcome : { ...outcome, applies: false, unpushed: true };
	};
	const declaredGroups = modifiers.groups ?? [];
	const index = modifiers.groupIndex ?? NO_GROUPS;
	/**
	 * What a part aimed at modifier groups comes to on its row (D10): the groups
	 * by their labels, and how far it reached.
	 *
	 * **Each member's verdict is `single`'s**, the change re-aimed at that member
	 * through the same `aimedAt` the walk uses, so the reach line and the numbers
	 * cannot disagree about which values moved. The outcome applies where any
	 * member is changing, which is the glyph's own any-not-every rule.
	 */
	const groupOutcome = (
		found: Exclude<Enrolment, { kind: 'unknown' }>,
		aim: Exclude<GroupAim, { kind: 'name' }>,
		row: RowValues,
		source: string,
		pushed: boolean,
	): ModifierOutcome => {
		const listed = aim.kind === 'groups' ? aim.groups : (groupsOf(found.fields.target) ?? null);
		const base = {
			definition: found.definition,
			change: found.change,
			typed: found.typed,
			target: found.fields.target,
			targetLabel:
				groupTargetLabel(listed, declaredGroups) ?? label(found.fields.target),
		};
		const amount =
			found.kind === 'applies'
				? found.contribution.amount
				: found.kind === 'inactive'
					? found.amount
					: null;
		/*
		 * **A refusal is said as its own sentence, under the first line**, as the
		 * other group sentences are (`reach.said`), rather than after a "Not
		 * applied:" that would put a capital after a colon and frame a sentence
		 * that already says the change does nothing. `suppressed` still carries it
		 * for every reader that wants the reason alone.
		 */
		const refused = (suppressed: string): ModifierOutcome => ({
			...base,
			applies: false,
			amount: aim.kind === 'withheld' ? null : amount,
			condition: null,
			suppressed,
			reach: { values: 0, changed: 0, missed: null, more: 0, said: [suppressed] },
		});
		// The reserved member condition, on any target (D8).
		if (aim.kind === 'withheld') return refused(WHERE_REFUSED);
		// A published name in the list changes nothing, and says which (D1).
		if (aim.kind === 'mixed') return refused(mixedGroupList(aim.name));
		// `@` alone names no group yet, said as the definitions list says it (D1).
		if (aim.kind === 'none') return refused(namesNoGroup('This modifier'));
		// The condition is one for every member, so the whole part says it once.
		if (found.kind === 'stopped') {
			return {
				...base,
				applies: false,
				amount: typeof found.amount === 'number' ? found.amount : null,
				condition: null,
				suppressed: found.reason,
			};
		}
		/*
		 * **Every group with nothing to reach is said, whatever else the part
		 * reaches** (D7): one nothing declares, and one declared but holding no
		 * value on this sheet, beside a group that does reach something.
		 */
		const said = aim.groups.map((name) => {
			const group = index.declared.get(name);
			if (group === undefined) return undeclaredGroup(spellGroups([name]));
			return (index.members.get(name) ?? []).length === 0
				? `${group.label} holds no value on this sheet, so this changes nothing.`
				: null;
		}).filter((line): line is string => line !== null);
		const reached = reachOf(aim.groups, index);
		if (reached.length === 0) {
			return {
				...base,
				applies: false,
				amount,
				condition: null,
				suppressed: null,
				reach: { values: 0, changed: 0, missed: null, more: 0, said },
			};
		}
		const each = reached.map(({ member }) => ({
			member,
			outcome: single(aimedAt(found, member.name), row, source, pushed),
		}));
		const changed = each.filter(({ outcome }) => outcome.applies).length;
		// One member the part would change is enough, as one it changes is.
		const unpushed = each.filter(({ outcome }) => outcome.unpushed === true).length;
		const condition = each[0]?.outcome.condition ?? null;
		// A false condition is the whole story; no member is "missed" by it.
		const misses =
			condition === false
				? []
				: each.filter(({ outcome }) => !outcome.applies && outcome.suppressed !== null);
		const first = misses[0];
		return {
			...base,
			applies: changed > 0,
			amount: each[0]?.outcome.amount ?? amount,
			condition,
			suppressed:
				changed === 0 && unpushed === 0 && first !== undefined ? (first.outcome.suppressed ?? null) : null,
			...(unpushed === 0 ? {} : { unpushed: true as const }),
			reach: {
				values: reached.length,
				changed,
				...(unpushed === 0 ? {} : { unpushed }),
				missed:
					first === undefined
						? null
						: { parts: first.member.parts, reason: first.outcome.suppressed ?? '' },
				more: Math.max(0, misses.length - 1),
				said,
			},
		};
	};
	/**
	 * One enrolment's outcome, whatever it is aimed at: the reserved member
	 * condition refused on any target (D8), a group part through its members,
	 * and everything else as it always was.
	 */
	const outcomeOf = (
		found: Enrolment,
		row: RowValues,
		source: string,
		pushed: boolean,
	): ModifierOutcome => {
		if (found.kind !== 'unknown') {
			const aim = groupAim(found.fields);
			if (aim.kind !== 'name') return groupOutcome(found, aim, row, source, pushed);
		}
		return single(found, row, source, pushed);
	};
	return {
		definitions: modifiers.definitions,
		targets: modifiers.targets,
		published: modifiers.published,
		noteTargets: modifiers.noteTargets ?? [],
		bonusTypes: modifiers.bonusTypes,
		states: modifiers.states ?? [],
		state: (name, column, stored): StateAccount | null => {
			const result = lookup(name, column);
			if (result === null) return null;
			const account = foldState(result, stored);
			return account.error === null && account.lines.length === 0 && account.stopped === undefined
				? null
				: account;
		},
		choices: modifiers.choices ?? [],
		groups: declaredGroups,
		choice: (name, stored): ChoiceAccount | null => {
			const result = chosen(name);
			if (result === null) return null;
			const account = foldChoice(result, stored);
			return account.error === null && account.lines.length === 0 && account.stopped === undefined
				? null
				: account;
		},
		buffers: modifiers.buffers ?? [],
		buffer: (name, stored, spent): BufferAccount | null => {
			const result = grants(name);
			if (result === null) return null;
			const account = foldBuffer(
				(modifiers.buffers ?? []).find((target) => target.name === name)?.called ?? name,
				stored,
				spent,
				result,
			);
			return account.error === null && account.grants.length === 0 && account.leftovers.length === 0 && account.stopped === undefined
				? null
				: account;
		},
		/*
		 * **Bounded by the accepting set**, which is wider than `breakdown`'s
		 * bound on purpose: a push at a name another component reads through
		 * `mod.<name>` moves that component, so saying it changes nothing would
		 * be false. That bound is doing two jobs.
		 *
		 * It is the *only* bound on this query, and this query is what enters the
		 * modifier walk from the sheet: a modifier cell asks it **once per modifier
		 * its cells name**, so ungated it entered the walk at the enrolment's own
		 * target — which need not accept a modifier and need not even be published
		 * — and, running at render in grid order, could be the first entry in a
		 * render. That is the widening SPEC §13's finding describes; the override
		 * step widens nothing, because `resolve.ts` asks only where a formula
		 * already asked. Bounded here, the widening is exactly the accepting set,
		 * which is what the finding was written against.
		 *
		 * **A cell holding a list changed the wording and not the substance**: the
		 * count was always per *enrolment*, so three modifiers in one cell ask three
		 * times exactly as three cells did. What is new is one clause, and it
		 * *narrows*: the cell's popup asks this for definitions the row does **not**
		 * name, to say what each would do — but it asks on a **press**, which happens
		 * after a render has finished, so those calls can never be the first entry
		 * into the walk *in a render*. They add reachability, bounded by the layout's
		 * own definitions list, at one opening's cost. Recorded, not designed around,
		 * and not closed.
		 *
		 * And it stops the glyph saying the wrong thing at rest. A definition aimed
		 * at a value whose own formula reads no modifier changes nothing, and
		 * ungated the row drew `zap` claiming it did — the reduction at that name
		 * has no line to suppress, so nothing downstream could tell. Nothing is
		 * lost by refusing here: there is no arithmetic at a name nothing reads.
		 *
		 * **The sentence is the reader's and not the author's, which is a split
		 * rather than a softening.** This one is read on a sheet by whoever is
		 * holding the character, and the fix is a formula in a file they may not
		 * own — so it names the target in the words the sheet already uses for it
		 * (`targetLabel`, which now falls back to the *published* label and not to
		 * the identifier), says the value does not take modifiers, and says whose
		 * job that is. The literal `+ mod.self` stays in
		 * `parse/modifier-definitions.ts`'s report, which is drawn beside the target
		 * picker that chose the target, for the person who can act on it — and where
		 * the raw name is right too, because an author works in names. Two surfaces,
		 * one fact, each in its own reader's vocabulary; the stray-reference message
		 * already has the same shape, telling the reader to choose another and the
		 * author to add one.
		 */
		outcomes: (part, row, source, pushed) =>
			// One per change the part's modifier names, in the definition's own
			// order, so a two-change modifier states both on the row that enrols in
			// it. The gate below is per change for the same reason the walk's is:
			// one of a definition's values may read no modifier while another does.
			resolveEnrolments(table, part, row, calls).map((found) => outcomeOf(found, row, source, pushed)),
		/*
		 * **Two bounds, one per group.** The arithmetic is bounded by `marked`,
		 * the names whose own formula reads a modifier for them, and not by the
		 * accepting set: a name reaching that set only through another
		 * component's `mod.<name>` has no number a push moves, so listing
		 * contributors there was listing contributors with no effect. Every
		 * arithmetic mark is drawn from this answer, so the mark follows too.
		 * Notes come for every note target — a note needs no slot — but a name
		 * outside `marked` enters the walk only where some part on the sheet
		 * could carry a note to it (`candidates`), which keeps the walk's first
		 * entry no wider than it was on a sheet with none. An arithmetic refusal
		 * does not hide a note: the card draws `?` and the notes group still says
		 * what was noted.
		 */
		breakdown: (name) => {
			const accepts = modifiers.marked.has(name);
			const notesHere = notable.has(name);
			if (!accepts && !(notesHere && candidates().has(name))) {
				return { lines: [], override: null, total: 0, resultTotal: 0 };
			}
			const result = accepts ? settled(name) : env.modifiers(name);
			const notes =
				notesHere && result.notes !== undefined && result.notes.length > 0
					? { notes: result.notes }
					: {};
			const stopped = withStopped(
				(result.stopped ?? []).flatMap((one) => listedStopped(one, accepts, notesHere)),
			);
			return 'error' in result || !accepts
				? { lines: [], override: null, total: 0, resultTotal: 0, ...notes, ...stopped }
				: {
						lines: result.lines,
						override: result.override,
						...((result.atLeast ?? null) === null ? {} : { atLeast: result.atLeast }),
						total: result.total,
						resultTotal: result.resultTotal,
						...notes,
						...stopped,
					};
		},
		notable: (name) => notable.has(name) && candidates().has(name),
		condition: (when, row) => {
			const read = readCondition(when, row, rowScope(row, calls.base ?? EMPTY_SCOPE), calls);
			return 'reason' in read ? { reason: read.reason } : { holds: read.kind === 'holds' };
		},
		/*
		 * **Refused rather than absent where the host has no writer**, so the form
		 * is one surface however it was drawn: a member that came and went would
		 * make the promote row appear on a sheet and vanish in a harness, and a
		 * reviewer could not tell which was the design.
		 */
		promote:
			promote ??
			(() =>
				Promise.resolve({
					error: 'This sheet cannot save a modifier to its layout.',
				})),
	};
}

/**
 * Build the name lookup every formula on the sheet shares. Component ids are
 * unique by the time a layout parses, so no entry can shadow another.
 *
 * Exported beside `buildSheetEnv` rather than folded into it, because a test
 * driving the name table alone is driving the thing whose job has not changed.
 * Without an environment it builds one over itself: the sheet is then all there
 * is to resolve against, which is the truth for a name table with no layout
 * around it.
 */
export function buildSheetScope(
	components: readonly PublishedComponent[],
	env?: FormulaEnv,
): Scope & { has: (name: string) => boolean } {
	const thunks = new Map<string, () => Value | undefined>();
	/**
	 * What resolved, and only what resolved.
	 *
	 * **A failure is not an answer to cache.** Before the aggregate a name could
	 * fail for one reason only, a cycle it was in, and caching that was right
	 * because it would fail again. Now a name's own thunk can fail *transiently*
	 * — a published name aggregating over a table whose column reads that name
	 * back is refused while the row walk is in flight and resolves perfectly once
	 * it is not (SPEC §5's coarse edge) — so caching the miss would decide the
	 * name's value by which formula the sheet happened to evaluate first. A
	 * genuine cycle still terminates on `active` and simply recomputes its own
	 * refusal, which is the same price the explainer already pays for evaluating
	 * a failed field twice.
	 */
	const memo = new Map<string, Value>();
	const active = new Set<string>();

	const scope: Scope = (name) => {
		if (memo.has(name)) return memo.get(name);
		const thunk = thunks.get(name);
		if (thunk === undefined) return undefined;
		if (active.has(name)) {
			// A formula that needs its own result to produce its own result.
			// Reporting it unresolvable beats recursing until the stack goes,
			// and leaves every component not in the cycle still working.
			return undefined;
		}
		active.add(name);
		try {
			const value = thunk();
			if (value !== undefined) memo.set(name, value);
			return value;
		} finally {
			active.delete(name);
		}
	};

	const bound: FormulaEnv = env ?? { ...NO_ENV, sheet: scope };
	/**
	 * How a name built from a level or a flag reads it once modifiers have had
	 * their say: the same reader the rows and the cards fold through. Built over
	 * a closure, so it reaches the state lookup the environment holds by the time
	 * anything is evaluated.
	 */
	const readState: StateReader = (name, column, stored) =>
		stateReaderFor(bound)(name, column, stored);
	/** How a name built from a dropdown reads its chosen option, on the same terms. */
	const readChoice: ChoiceReader = (name, stored) => choiceReaderFor(bound)(name, stored);

	/** Every name registered below, in declaration order, for the slot pass. */
	const published: string[] = [];
	/** Every unnamed member's slot key, which takes a slot and no name. */
	const slotted: string[] = [];

	for (const component of components) {
		const resolve = component.resolver?.(bound);

		const register = (name: string, entry: ScopeEntry): void => {
			// The stored value is always reachable, whatever the card shows.
			published.push(name);
			thunks.set(`${name}.value`, () => clean(entry.value));

			// A display that will not resolve publishes nothing rather than
			// falling back to the stored value: handing back 22 where 6 was
			// meant is a worse answer than none at all. The same holds for a
			// computed entry, which is why both go through this.
			const worth = (result: Value | null | undefined) =>
				result === null || result === undefined ? undefined : clean(result);

			// A second reserved suffix beside `.value`, registered here so both
			// the `<name>` thunk below and this one exist whichever of the
			// display/compute branches the entry takes, or neither. Gated on
			// the entry carrying a `left` at all — most never do, and a
			// component that never sets one costs nothing here, same as it
			// costs nothing on `ScopeEntry` itself. Not pushed onto `published`:
			// unlike `.value`, `.left` is not itself a name the `mod.` slot
			// pass below needs to see, and it never has been asked to be.
			if (entry.left !== undefined) {
				const { left } = entry;
				thunks.set(`${name}.left`, () => worth(left(resolve ?? (() => null))));
			}

			const { display, compute } = entry;
			if (compute !== undefined) {
				// A component with no resolver of its own still computes: what
				// it is handed is a resolver that finds no field, which is what
				// a component declaring no formula fields would have anyway.
				thunks.set(name, () =>
					worth(compute(resolve ?? (() => null), readState, readChoice)),
				);
				return;
			}
			/*
			 * **A dropdown's chosen option folds here**, with no component code
			 * involved, where the entry has no `compute` of its own: the bare name
			 * reads the chosen option and `.value`, registered above, what the note
			 * stores (`docs/features/text-value-modifiers.md` D6). A refusal throws
			 * with its sentence, as a refused slot does.
			 */
			if (entry.choice !== undefined) {
				thunks.set(name, () => clean(readChoice(name, entry.value)));
				return;
			}
			/*
			 * **A value that is itself a level or a flag folds here**, with no
			 * component code involved: the bare name reads the modified state and
			 * `.value`, registered above, what the note stores (D4). A refusal
			 * throws out of the thunk with the row named, as a refused slot does.
			 */
			if (entry.state !== undefined) {
				thunks.set(name, () => clean(readState(name, null, entry.value)));
				return;
			}
			/*
			 * **A buffer a grant may raise folds here too**, with no component code
			 * involved: the bare name reads the effective buffer and `.value`,
			 * registered above, what the note stores. A buffer no grant addresses
			 * reads exactly as it did, the stored value as stored. A refused one
			 * throws with the row named, as a refused slot does (D11).
			 */
			if (entry.buffer !== undefined) {
				const { buffer } = entry;
				thunks.set(name, () => {
					const result = bound.buffers?.(name) ?? null;
					if (result === null) return clean(entry.value);
					if ('error' in result) throw new FormulaError(result.error);
					const account = foldBuffer(buffer.label, storedBuffer(entry), buffer.spent, result);
					if (account.grants.every((line) => line.refused !== undefined)) return clean(entry.value);
					return account.effective;
				});
				return;
			}
			if (display === undefined || resolve === undefined) {
				thunks.set(name, () => clean(entry.value));
				return;
			}
			// The name it is being registered under goes to the resolver, so
			// `mod.self` inside a `display` means the slot of the name this
			// formula's result becomes — and publication and render resolve the
			// same expression against the same scope, which is the existing rule
			// that a name and the cell it came from must not disagree. `rows`
			// goes with it undisturbed: a `self` inside this same formula reads
			// this entry's own band and nobody else's (SPEC §5).
			thunks.set(name, () =>
				worth(resolve(display.field, display.scope, name, false, display.rows)),
			);
		};

		if (component.values.self) register(component.id, component.values.self);
		for (const [name, entry] of Object.entries(component.values.named ?? {})) {
			register(`${component.id}.${name}`, entry);
		}
		/*
		 * **An unnamed group member gets a slot and no name**
		 * (`docs/features/table-row-modifier-target.md` D5): only its key goes into
		 * the slot pass below, so `mod.attacks[3]` is registered — under a key no
		 * formula can spell, read through the row's own `mod.self` — while
		 * `attacks.Longsword` still fails as an unknown name.
		 */
		for (const member of component.values.unnamed ?? []) slotted.push(member.key);
	}

	/*
	 * One slot per published name (SPEC §5), registered after every name so the
	 * namespace's domain *is* the published-name set. That is what makes the two
	 * rules structural rather than checked: `mod.armour_class` resolves to 0 on a
	 * sheet publishing `armour_class` and nothing pushing at it, and
	 * `mod.armor_class` on the same sheet fails as an unknown name rather than
	 * quietly reading zero.
	 *
	 * A slot is a name in this table, behind this table's guard, and so is lazy
	 * like every other name — deliberately, since warming them in a fixed order
	 * would bias which of the two cycle guards closes a ring both could catch,
	 * and that is SPEC §13's open question rather than this feature's to take.
	 *
	 * Only the bare names get one. `mod.<name>.value` is not a thing to ask for:
	 * a `mod.` entry is not a `ScopeEntry` and answers to no `.value`, which is
	 * what keeps §13's published-name depth question closed.
	 *
	 * A refused slot throws rather than answering undefined, because that is the
	 * only route to the sentence: a thrown `FormulaError` reaches `fieldReaders`'
	 * `explain` and lands under the reader's eye naming the row that stopped it,
	 * where an absent name would only ever say `mod.self` is unknown. The memo
	 * above holds only what resolved, so nothing caches the refusal.
	 */
	for (const name of [...published, ...slotted]) {
		thunks.set(modifierSlot(name), () => {
			const result = bound.modifiers(name);
			if ('error' in result) throw new FormulaError(result.error);
			return result.total;
		});
	}

	return Object.assign(scope, { has: (name: string) => thunks.has(name) });
}
