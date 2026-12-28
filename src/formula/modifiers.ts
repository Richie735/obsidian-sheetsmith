/*
 * The sheet-wide modifier table (SPEC §5).
 *
 * The third sibling of sheet.ts. That file answers "what is this name worth?",
 * rows.ts answers "which rows does this component hold?", and this one answers
 * "what has been pushed at this name, and what is it made of?".
 *
 * One job, and the whole of it: turn the enrolments every component declares into
 * one number and one breakdown per target. Lazy, memoised and re-entry-guarded,
 * against a live sheet. *Whether* anything could be pushed at a given name is a
 * different question against a different input, answered by
 * `modifier-targets.ts`; *what one enrolment comes to on its row* is a third,
 * answered by `modifier-definitions.ts`. This file held the first two until a
 * reader could not state its job without an "and" (`PATTERNS.md` §1), and the
 * third arrived with the definitions for the same reason.
 *
 * **The authoring experience is push and the engine stays pull.** A row enrols in
 * a definition that names its target, so the target names no source however many
 * rows push at it; what the target's own formula reads is `mod.self`, which is an
 * ordinary name in the ordinary name table, behind the ordinary guard. That is
 * what buys the one thing the closest prior art does not have: no second
 * evaluation pass, and so no ordering to get wrong. Foundry's dnd5e#3900 — an
 * effect adding to a derived `.mod` and silently doing nothing, because effects
 * are applied before `prepareDerivedData` runs — has an entire widely-installed
 * module existing to add the pass it needs. Here `derived` on a Card, `compute` on
 * a `ScopeEntry` and a Table column's `total` are all derived, so this project
 * would be *more* exposed to that bug than Foundry is.
 *
 * **The two steps are two reductions, not two evaluation passes**, and that
 * sentence is what keeps the override inside the shipped engine. There is still
 * one walk over the enrolments producing one contribution set per target; the
 * steps are two reductions of that one set, combined by one expression. Nothing
 * is evaluated twice, and there is no boundary for an ordering bug to live at.
 *
 * **A `mod.` entry is not a `ScopeEntry` and answers to no `.value`.** That rule
 * is what keeps SPEC §13's published-name depth question closed: `mod.abilities.DEX`
 * is not a component publishing a two-dot key, it is the sheet publishing a
 * reserved namespace, so nothing here can collide with the `.value` every
 * published entry already answers to.
 *
 * Pure, like its siblings: Constraint 5 holds, and `parse/layout.ts` imports the
 * reserved-id constant from here rather than spelling it twice.
 */

import {
	ChoiceLine,
	ModifierDefinitionView,
	ModifierLine,
	ModifierNote,
	ModifierOperator,
	ModifierOutcome,
	ModifierPhase,
	ModifierGroup,
	ModifierPush,
	StoppedModifier,
	TintColour,
	contestsByValue,
	phaseOf,
} from '../types';
import { FunctionEnv, inRowMessage, roundSum } from './expression';
import { isNoteOnly } from '../parse/modifier-cell';
import { aimedAt, groupAim, GroupIndex, NO_GROUPS, reachOf } from './group-reach';
import {
	called,
	Contribution,
	definitionTable,
	Enrolment,
	resolveEnrolments,
} from './modifier-definitions';
import {
	aimsAtBuffer,
	BufferLookup,
	FoundGrant,
	grantAsked,
	grantVerdict,
} from './modifier-buffers';
import {
	addressOf,
	StateLookup,
	StateResult,
	StateShapes,
	stateVerdict,
} from './modifier-states';
import { ChoiceLookup, ChoiceShapes, choiceVerdict } from './modifier-choices';
import { Stopped, stoppedLine, withStopped } from './stopped';
import { suppressionWording } from './suppression-wording';

/**
 * The reserved top-level namespace every slot sits under.
 *
 * Also a component id no layout may keep, and that is the same fact rather than
 * two: `buildSheetScope` registers `${id}` and `${id}.${name}` into the same flat
 * table the slots go into, so a component with this id would register `mod.DEX`
 * beside `mod.armour_class` and one name would mean two things.
 *
 * **Migrated rather than refused**, by the path `migrateId` already owns.
 * SPEC §5's precedent is the hyphenated id — an unreferencable id is one nothing
 * can be pointing at, and blanking a whole sheet over it would not be safe —
 * and here the same three things hold: a note is keyed by `label` and not by
 * `id`, so no character data moves (Constraint 4); a formula that said `mod` was
 * already ambiguous between a component and a library function, so nothing
 * well-formed breaks; and nothing is released, so no layout in the wild holds it.
 */
export const MODIFIER_NAMESPACE = 'mod';

/**
 * What a formula writes to read what has been pushed at the name its own result
 * becomes.
 *
 * The relative spelling is not a convenience. A Card can spell its own target,
 * because its `derived` is published under its bare id — but **a Card set
 * cannot**: its `derived` is one formula computed per entry, and no name in that
 * formula can say which entry it is running for. Without this the six ability
 * scores, which are the canonical modifier target in every system surveyed,
 * could not be modified at all, and "+2 STR from a Belt of Giant Strength" is the
 * feature's headline case.
 *
 * `self` is already the contract's word for the name a component publishes under
 * its bare id (`ScopeValues.self`), so the vocabulary is reused rather than
 * invented.
 *
 * **It is also the one condition an override reaches a target on**, which is the
 * rule that kept `modifier-targets.ts` untouched by the override: a value that
 * ignores additions ignores overrides, so there is one rule for a reader to hold
 * rather than two.
 */
export const SELF_SLOT = `${MODIFIER_NAMESPACE}.self`;

/**
 * The slot a published name's modifiers are registered under.
 *
 * **It does not collide with a layout's own `mod()`.** Checked against the
 * tokenizer: `mod.self` and `mod.armour_class` each tokenise as *one* name token,
 * while `mod(score)` is a bare `mod` token followed by `(`, which `parsePrimary`
 * turns into a `call` node. A no-argument `mod = 3` in a library is untouched
 * too, because bare `mod` is never registered in the name table — only
 * `mod.<something>` is. The two live side by side with no rule needed, which is
 * worth stating because every 5e layout writes `mod(score)`.
 */
export function modifierSlot(name: string): string {
	return `${MODIFIER_NAMESPACE}.${name}`;
}

/** The value a name is about: the one a slot belongs to, and any other name itself. */
export function slottedName(name: string): string {
	const prefix = modifierSlot('');
	return name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

/** What a slot is worth, or the row that stopped it being worth anything. */
export type ModifierResult =
	| {
			/**
			 * The winning override, or null where nothing overrode the value.
			 *
			 * Asked for by the published name's own thunk and never by a formula:
			 * there is no spelling for it in the language, and there should not be,
			 * because "an override applies first" is a rule the engine owes rather
			 * than one an author should have to write.
			 */
			override: number | null;
			/**
			 * The winning at least (`upgrade`), or null where none was pushed. Read
			 * by the published evaluation, which floors what the formula or the
			 * override came to at it and records whether that raised the number
			 * (`FormulaEnv.floors`). Optional, and absent means none, so a result a
			 * test or a host builds by hand stays the object it was.
			 */
			atLeast?: number | null;
			/** The value-phase total, which is what `mod.<name>` resolves to. */
			total: number;
			/**
			 * The result-phase total, added to the number the target's formula came
			 * to — the phase an override has always been in.
			 *
			 * Read only by the evaluation that becomes the published name, so a
			 * display-only field like a Card's `effective` shows the value phase
			 * alone and does not double-count what lands after the formula.
			 */
			resultTotal: number;
			lines: readonly ModifierLine[];
			/**
			 * The notes pushed at this name, where there are any. Absent means
			 * none, so a sheet with no notes produces exactly the results it always
			 * did, and `stackModifiers` never sets it: a note never reaches the
			 * stacking rule.
			 */
			notes?: readonly ModifierNote[];
			/** The modifiers their own condition stopped here, on `notes`' terms. */
			stopped?: readonly StoppedModifier[];
	  }
	/**
	 * A refused slot. **Its notes survive the refusal**, because a note moves no
	 * number and so cannot be what stopped one: a card drawing `?` still lists
	 * what was noted at it.
	 */
	| { error: string; notes?: readonly ModifierNote[]; stopped?: readonly StoppedModifier[] };

/**
 * Ask what has been pushed at one published name.
 *
 * `RowLookup`'s shape, and for its reasons: failure is a value here and never a
 * throw (PATTERNS §4), so the slot's thunk gets a reason it can put in front of
 * a reader and throws that itself.
 *
 * A name nothing pushes at is `{ override: null, total: 0, lines: [] }` rather
 * than a miss, on the aggregate's own empty-set rule: without it every target's
 * formula would break on every character who owns no magic items, which is every
 * character on the day they are made. A name the sheet does not publish never
 * reaches here at all — no slot is registered for one, so `mod.armor_class` on a
 * sheet spelling it `armour_class` fails as an unknown name rather than quietly
 * reading zero.
 */
export type ModifierLookup = (name: string) => ModifierResult;

/** A component as the modifier table sees it: an id, and enrolments or none. */
export interface ModifierComponent {
	/** The component's layout id, for wherever a message has to name one. */
	id: string;
	/**
	 * Builds this component's enrolments. Called at most once per sheet, since
	 * the table memoises the whole walk.
	 *
	 * Absent where the component declares none, which is every component but one
	 * — and every component is listed either way, so a component that declares
	 * nothing is on the sheet rather than missing from it.
	 */
	pushes?: () => readonly ModifierPush[];
}

const EMPTY: ModifierResult = {
	override: null,
	total: 0,
	resultTotal: 0,
	lines: [],
};

/**
 * The table for the paths with no sheet around them: a component rendered on its
 * own, a formula evaluated in a test. Every slot is empty, which is the truth
 * there — nothing pushes, because there is nothing to push.
 *
 * A constant rather than `buildModifierTables([], []).slots`, so this file never has to
 * reach for an environment it would then have to import `resolve.ts` for — and
 * `resolve.ts` imports this.
 */
export const NO_MODIFIERS: ModifierLookup = () => EMPTY;

/**
 * One resolved enrolment as the walk holds it: what it changes, and who said so.
 *
 * The push's own two strings travel with the contribution rather than being
 * looked up again, because they are what a breakdown line is made of and the
 * push is the only thing holding them.
 */
export interface Contributor extends Contribution {
	/** The row as a reader sees it. */
	label: string;
	/** The component the row lives on. */
	source: string;
	/** The push's own `inPlay`, carried to the line the tint reads. */
	inPlay?: boolean;
	/** The push's own `tint`, carried beside `inPlay` and never without it. */
	tint?: TintColour;
	/**
	 * The modifier, as the layout spells its name, or absent where it has none.
	 *
	 * Not the push's spelling: `resolveEnrolments` has already matched the cell's
	 * text against the layout's, so the definition it found is the canonical name
	 * and is what every other surface shows.
	 *
	 * **Absent for an effect typed on the row**, which has no name and never will
	 * (§7's edge). The breakdown line then falls back to the row's own label, and
	 * the *outcome* half — `item +2`, `sets to 18` — is what tells two typed lines
	 * on one row apart.
	 */
	definition?: string;
	/** The groups the change reached this value through, where it named groups. */
	via?: readonly ModifierGroup[];
}

/** A refusal, held against the target it refuses. */
interface Refused {
	label: string;
	reason: string;
}

/** Everything one walk found, keyed by the name it was aimed at. */
interface Walked {
	applied: Map<string, Contributor[]>;
	refused: Map<string, Refused>;
	/**
	 * The third reduction (`docs/features/non-number-modifiers.md`): every change
	 * aimed at a level or a flag, keyed by `stateKey`, its amount a position. It
	 * never reaches `applied`, so a state push leaves `mod.<target>` and the
	 * number's breakdown exactly as they were.
	 */
	stated: Map<string, Contributor[]>;
	/** A state refused, on `refused`'s terms: the first refusal names the row. */
	stateRefused: Map<string, Refused>;
	/**
	 * The fourth reduction (`docs/features/granted-temporary-points.md`): every
	 * change aimed at a buffer, keyed by its target, a grant of whole points or
	 * the sentence it grants nothing with. It never reaches `applied`, so a grant
	 * leaves `mod.<target>` and every slot's breakdown exactly as they were.
	 */
	granted: Map<string, FoundGrant[]>;
	/** A buffer refused (D11), on `refused`'s terms: the first refusal names the row. */
	grantRefused: Map<string, Refused>;
	/**
	 * The fifth reduction (`docs/features/text-value-modifiers.md`): every change
	 * carrying `option` aimed at a dropdown, keyed by its target, the option it
	 * names. It never reaches `applied`, so a choice leaves `mod.<target>` and
	 * every slot's breakdown exactly as they were (D1).
	 */
	chosen: Map<string, ChoiceLine[]>;
	/** A choice refused (D3, D4), on `refused`'s terms: the first refusal names the row. */
	choiceRefused: Map<string, Refused>;
	/**
	 * The notes, kept apart from the arithmetic from the walk onward
	 * (`docs/features/modifier-notes.md` E): only a change with an amount becomes a
	 * `Contributor`, so the stacking rule and both of its zero skips never see a
	 * note, and every claim they make stays true without an edit.
	 */
	noted: Map<string, ModifierNote[]>;
	/** Per account (`stoppedAt`), what its own condition stopped. None of them refuses anything. */
	stopped: Map<string, StoppedModifier[]>;
}

/** The accounts beside a name's own: a state has its key, and a name alone is the number's. */
const choiceAccountKey = (name: string): string => `choice\u0000${name}`;
const bufferAccountKey = (name: string): string => `buffer\u0000${name}`;

/** Which account a stopped modifier is listed in, or null where its target takes nothing of the kind. */
function stoppedAt(
	{ fields }: Stopped,
	shapes: StateShapes,
	buffers: ReadonlySet<string>,
	choices: ChoiceShapes,
): string | null {
	const { target, column, option } = fields;
	// A note is the name's own, whatever else the name is.
	if (isNoteOnly(fields)) return target;
	if (option !== null) {
		return column === null && choices.has(target) ? choiceAccountKey(target) : null;
	}
	if (aimsAtBuffer(buffers, target, column)) return bufferAccountKey(target);
	const address = addressOf(shapes, target, column);
	if (address.kind === 'stray') return null;
	return address.kind === 'state' ? address.key : target;
}

/**
 * Build the modifier lookup every slot on the sheet shares.
 *
 * One walk, memoised as a whole rather than per target: the enrolments arrive
 * keyed by the *definition* and resolve to a target, so there is no way to build
 * one target's set without running every component's source. The walk itself runs
 * each component's own resolver — the same `component.resolver?.(bound)` the name
 * table already builds for a `display` or a `compute` — so a computed column in a
 * modifier row's scope resolves through exactly the path a published row's cell
 * already resolves through, including the row table's own memo and guard.
 *
 * **The walk is lazy and stays lazy.** SPEC §13's open question is which of the
 * two cycle guards wins a ring both could catch, and warming this table in a
 * fixed order before drawing would decide that by biasing it toward the name
 * table's guard. So a slot is entered exactly as any other published name is.
 *
 * **The slot lookup and the state lookup come from that one walk**
 * (`docs/features/non-number-modifiers.md`): a change aimed at a level or a flag
 * is keyed by its address and reduced apart from the arithmetic, so asking either
 * lookup first warms both.
 */
export function buildModifierTables(
	components: readonly ModifierComponent[],
	definitions: readonly ModifierDefinitionView[],
	/**
	 * What a definition's expressions are evaluated with: the layout's functions,
	 * the sheet as the row's names layer over, and the row table an amount may
	 * aggregate through. A `FunctionEnv` rather than the sheet-wide environment,
	 * so this file stays upstream of `resolve.ts`.
	 */
	calls: FunctionEnv = {},
	/**
	 * Every declared level and flag, by `stateKey`, read statically from the
	 * layout (`stateTargets`). Empty is a sheet with none, which walks exactly as
	 * it did before states existed.
	 */
	shapes: StateShapes = new Map(),
	/**
	 * Every declared buffer a grant may raise, by name (`bufferTargets`). Empty
	 * is a sheet with none, which walks exactly as it did before grants existed.
	 */
	bufferNames: ReadonlySet<string> = new Set(),
	/**
	 * Every declared dropdown a change may choose an option of, by name
	 * (`choiceTargets`). Empty is a sheet with none, which walks exactly as it
	 * did before choices existed.
	 */
	choiceShapes: ChoiceShapes = new Map(),
	/**
	 * The layout's groups and the values in each (`groupIndex`), read from the
	 * sheet as it is now, character rows included. Empty is a sheet with none,
	 * which walks exactly as it did before groups existed.
	 */
	groups: GroupIndex = NO_GROUPS,
): { slots: ModifierLookup; states: StateLookup; buffers: BufferLookup; choices: ChoiceLookup } {
	const table = definitionTable(definitions);
	/**
	 * Every contribution by target, once the walk has produced a set nothing
	 * refused.
	 *
	 * **Held only where every amount resolved**, which is `buildSheetScope`'s own
	 * rule about its memo: an amount reading an aggregate over the table its own
	 * row lives in can be refused while a row walk is in flight and resolve
	 * perfectly once it is not, so holding the refusal would decide every slot on
	 * the sheet by which formula happened to be evaluated first. A genuine cycle
	 * still terminates on the guards below and simply recomputes its own refusal.
	 */
	let held: Walked | null = null;
	/** Slots already reduced, on the same terms: only what resolved. */
	const stacked = new Map<string, ModifierResult>();
	/**
	 * Whether the walk is already running.
	 *
	 * **The third guard on this sheet**, beside the name table's and the row
	 * table's, and it is not optional: a definition's amount is a formula like any
	 * other, so it may read `mod.X` itself, and answering that would mean building
	 * the contributions from inside the pass that is building them. Without this
	 * the walk re-enters itself. Refused rather than answered with a zero, because
	 * **one number per target is what keeps the single pass** and an amount that
	 * depends on a modifier total is asking for a second one.
	 *
	 * **What it refuses is wider than a cycle, and whether it fires at all depends
	 * on evaluation order.** Measured, not reasoned: an amount reading a *different*
	 * target's slot, with no ring anywhere, is refused when the slot is asked cold
	 * — and resolves when anything has walked first, because that earlier walk
	 * failed on the *name* table's guard instead, memoised the other slot, and left
	 * the contribution set uncached for this walk to rebuild against a memo that
	 * now has an answer. So the outcome turns on which card drew first.
	 *
	 * That is the same cost SPEC §5 already records for the two existing guards —
	 * "a `?` whose appearance depends on grid order" — and it is left alone for the
	 * same reason: the fix is warming the table in a fixed order, which is
	 * precisely what this feature may not do, since it would decide which guard
	 * wins a ring both could catch (SPEC §13).
	 */
	let walking = false;

	const walk = (): Walked => {
		const applied = new Map<string, Contributor[]>();
		const refused = new Map<string, Refused>();
		const noted = new Map<string, ModifierNote[]>();
		const stated = new Map<string, Contributor[]>();
		const stateRefused = new Map<string, Refused>();
		const granted = new Map<string, FoundGrant[]>();
		const grantRefused = new Map<string, Refused>();
		const chosen = new Map<string, ChoiceLine[]>();
		const choiceRefused = new Map<string, Refused>();
		const stopped = new Map<string, StoppedModifier[]>();
		/*
		 * **A change aimed at groups is the same change aimed at each member**
		 * (D3), expanded here before any reduction runs, so every rule after it —
		 * stacking, both contests, the two phases, notes, levels and flags, every
		 * refusal — is per member and unchanged. The amount was evaluated once,
		 * in the source row's scope, before this; a member contributes nothing to
		 * it, so an amount that will not resolve refuses every member's slot, on
		 * §5's rule that one unreadable amount makes a slot publish nothing.
		 *
		 * **Four shapes reach nothing and refuse nothing**, each said at the row
		 * (`formula/sheet.ts`) and told apart by `groupAim`: the reserved member
		 * condition (D8), on any target; a published name in a list of groups and
		 * `@` alone (D1); and a group nothing declares or with no member (D7). A
		 * member that does not accept the change is
		 * skipped by the rules below exactly as the change aimed at it by name
		 * would be.
		 */
		const aimed = (
			found: Enrolment,
		): readonly { found: Enrolment; via?: readonly ModifierGroup[] }[] => {
			if (found.kind === 'unknown') return [{ found }];
			const aim = groupAim(found.fields);
			if (aim.kind === 'name') return [{ found }];
			if (aim.kind !== 'groups') return [];
			return reachOf(aim.groups, groups).map(({ member, via }) => ({
				found: aimedAt(found, member.name),
				via,
			}));
		};
		/**
		 * One enrolment, aimed at one value: what every rule below the expansion
		 * sees. A change aimed at groups arrives here once per member, with the
		 * groups it came through, and is from then on exactly the change aimed at
		 * that value by name (`docs/features/table-row-modifier-target.md` D3).
		 */
		const take = (
			found: Enrolment,
			push: ModifierPush,
			via: readonly ModifierGroup[] | undefined,
		): void => {
			const reached = via === undefined ? {} : { via };
			/*
			 * A stray reference, an inactive row and an unfinished typed effect
			 * all contribute nothing and none of them is an error: the first is
			 * §4.2's "rendered, not corrected", the second is the condition doing
			 * its job, and the third is a cell the reader has not finished
			 * typing. All three are said at the row, which is where the reader is
			 * looking, and none of them may refuse a slot — an unfinished effect
			 * that refused would blank a card mid-keystroke.
			 */
			if (
				found.kind === 'unknown' ||
				found.kind === 'inactive' ||
				found.kind === 'unfinished'
			) {
				return;
			}
			const target = found.fields.target;
			if (target === '') return;
			if (found.kind === 'stopped') {
				const account = stoppedAt(found, shapes, bufferNames, choiceShapes);
				if (account === null) return;
				const line = stoppedLine(found, push, via);
				const already = stopped.get(account);
				if (already === undefined) stopped.set(account, [line]);
				else already.push(line);
				return;
			}
			/*
			 * **The note first, and listed whatever the arithmetic does.** A
			 * condition that will not resolve lists it as not applying, with
			 * the reason; an amount that will not resolve under a condition
			 * that holds leaves the note applying, because the note's own
			 * condition is all that governs it. In walk order and never
			 * combined: two rows noting the same words are two lines.
			 */
			const { note } = found.fields;
			if (note !== null) {
				const said: ModifierNote = {
					label: push.row.label,
					source: push.source,
					...(found.definition === null
						? {}
						: { definition: found.definition.name }),
					text: note,
					suppressed:
						found.kind === 'unreadable' && found.condition
							? found.reason
							: null,
				};
				const already = noted.get(target);
				if (already === undefined) noted.set(target, [said]);
				else already.push(said);
			}
			// A note-only change contributes nothing to the arithmetic.
			if (found.kind === 'noted') return;
			/*
			 * **A dropdown's option, the fifth reduction**, taken first: a
			 * change carrying `option` is never arithmetic, whatever it is
			 * aimed at. One aimed at no dropdown, or naming a column, changes
			 * nothing and refuses nothing (D7); an operator other than Sets, a
			 * condition that will not resolve and a literal naming no option
			 * refuse the choice (D3, D4).
			 */
			const choice = choiceVerdict(choiceShapes, found);
			if (choice.kind !== 'none') {
				if (choice.kind === 'refused') {
					if (!choiceRefused.has(target)) {
						choiceRefused.set(target, { label: push.row.label, reason: choice.reason });
					}
				} else if (choice.kind === 'set') {
					const line: ChoiceLine = {
						label: push.row.label,
						source: push.source,
						...(found.definition === null ? {} : { definition: found.definition.name }),
						option: choice.option,
						suppressed: null,
						...(push.inPlay === true ? { inPlay: true } : {}),
						...(push.inPlay === true && push.tint !== undefined ? { tint: push.tint } : {}),
					};
					const already = chosen.get(target);
					if (already === undefined) chosen.set(target, [line]);
					else already.push(line);
				}
				return;
			}
			/*
			 * **A buffer, the fourth reduction.** A change aimed at a name
			 * whose value is a buffer, with no column, is a grant: reduced by
			 * target, never reaching the slot. A grant that cannot be one is
			 * listed with its sentence and grants nothing (D2, D4, D5), text
			 * among them; only an amount that will not resolve refuses the
			 * buffer (D11).
			 */
			if (aimsAtBuffer(bufferNames, target, found.fields.column)) {
				const asked = grantAsked(found);
				if (asked === null) {
					// Only an unreadable change asks nothing (`grantAsked`): an
					// applying one always carries its amount, so the kind check
					// narrows the type rather than skipping a grant.
					if (found.kind === 'unreadable' && !isNoteOnly(found.fields) && !grantRefused.has(target)) {
						grantRefused.set(target, { label: push.row.label, reason: found.reason });
					}
					return;
				}
				const grant: FoundGrant = {
					...grantVerdict(
						found.fields.operator,
						asked,
						called(found),
						push.source,
						push.row.label,
					),
					label: push.row.label,
					source: push.source,
					...(found.definition === null ? {} : { definition: found.definition.name }),
					...(push.inPlay === true ? { inPlay: true } : {}),
					...(push.inPlay === true && push.tint !== undefined ? { tint: push.tint } : {}),
				};
				const already = granted.get(target);
				if (already === undefined) granted.set(target, [grant]);
				else already.push(grant);
				return;
			}
			/*
			 * **A level or a flag, the third reduction.** Where the change
			 * names a column, or its target's own value is a state, it is
			 * reduced by address and never reaches the slot. A column the
			 * target does not hold contributes nothing and refuses nothing:
			 * §5's rule for a push at a name the sheet does not publish, said
			 * at the row (D5).
			 */
			const verdict = stateVerdict(shapes, found);
			if (verdict.kind === 'stray' || verdict.kind === 'quiet') return;
			if (verdict.kind === 'refused' && verdict.key !== null) {
				if (!stateRefused.has(verdict.key)) {
					stateRefused.set(verdict.key, { label: push.row.label, reason: verdict.reason });
				}
				return;
			}
			if (verdict.kind === 'set' && found.kind === 'applies') {
				const line: Contributor = {
					...found.contribution,
					amount: verdict.position,
					label: push.row.label,
					source: push.source,
					...reached,
					...(push.inPlay === true ? { inPlay: true } : {}),
					...(push.inPlay === true && push.tint !== undefined ? { tint: push.tint } : {}),
					...(found.definition === null ? {} : { definition: found.definition.name }),
				};
				const already = stated.get(verdict.key);
				if (already === undefined) stated.set(verdict.key, [line]);
				else already.push(line);
				return;
			}
			/*
			 * A boolean amount at a number: refused with the shipped sentence,
			 * now that the target is known to be no level or flag (D6).
			 */
			if (verdict.kind === 'refused') {
				if (!refused.has(target)) {
					refused.set(target, { label: push.row.label, reason: verdict.reason });
				}
				return;
			}
			if (found.kind === 'unreadable') {
				// A note-only change never refuses a slot, even where its
				// condition will not resolve: it moves no number, so it cannot
				// be what stops one.
				if (isNoteOnly(found.fields)) return;
				// The first refusal wins, so the message names one row rather
				// than however many the reader has to read past.
				if (!refused.has(target)) {
					refused.set(target, {
						label: push.row.label,
						reason: found.reason,
					});
				}
				return;
			}
			const line: Contributor = {
				...found.contribution,
				label: push.row.label,
				source: push.source,
				...reached,
				...(push.inPlay === true ? { inPlay: true } : {}),
				...(push.inPlay === true && push.tint !== undefined ? { tint: push.tint } : {}),
				// The layout's name where the part named one, and nothing where
				// the row typed its own: a push carries no tier and neither does
				// the arithmetic, so this is the only place the two differ.
				...(found.definition === null
					? {}
					: { definition: found.definition.name }),
			};
			const already = applied.get(target);
			if (already === undefined) applied.set(target, [line]);
			else already.push(line);
		};
		for (const component of components) {
			for (const push of component.pushes?.() ?? []) {
				// A blank part enrols in nothing and is not an error: on an
				// inventory with a modifier column most rows are blank, and that is
				// the ordinary case rather than a degenerate one.
				if (push.part.trim() === '') continue;
				/*
				 * **One part, as many enrolments as its modifier names changes.** A
				 * definition moving two values pushes at two slots off one cell, and
				 * every rule below is per enrolment rather than per part — including
				 * the refusal, which the map already keys by target, so **an amount
				 * that will not resolve refuses only its own change's target.**
				 * Refusing every target a definition names because one of its amounts
				 * is broken would blank an unrelated card, which is the same failure
				 * the condition-before-amount ordering already exists to prevent.
				 */
				for (const found of resolveEnrolments(table, push.part, push.row, calls)) {
					for (const one of aimed(found)) take(one.found, push, one.via);
				}
			}
		}
		return { applied, refused, noted, stated, stateRefused, granted, grantRefused, chosen, choiceRefused, stopped };
	};

	/**
	 * The walk's result, or null where it is already running. One entry for both
	 * lookups, so the guard and the memo are one.
	 */
	const walked = (): Walked | null => {
		if (held !== null) return held;
		if (walking) return null;
		walking = true;
		let found: Walked;
		try {
			found = walk();
		} finally {
			walking = false;
		}
		if (
			found.refused.size === 0 &&
			found.stateRefused.size === 0 &&
			found.grantRefused.size === 0 &&
			found.choiceRefused.size === 0
		) {
			held = found;
		}
		return found;
	};

	const slots: ModifierLookup = (name) => {
		const done = stacked.get(name);
		if (done !== undefined) return done;
		const found = walked();
		if (found === null) {
			// Says only what has been established. It used to assert that "one of
			// them is waiting on the total it is part of", which is false whenever
			// the amount read a *different* target's slot — the common shape of
			// this refusal, and the one that sends a reader looking for a
			// self-reference that is not there.
			return {
				error: `A modifier's own amount reads "${modifierSlot(name)}", and the modifiers on this sheet are still being worked out, so there is no total to give it yet. Give the amount a plain number, or read the value being modified rather than what was pushed at it.`,
			};
		}
		// Attached only where there are any, so every result on a sheet with no
		// notes and nothing stopped is the object it always was.
		const notes = found.noted.get(name);
		const beside = {
			...(notes === undefined ? {} : { notes }),
			...withStopped(found.stopped.get(name)),
		};
		const refusal = found.refused.get(name);
		if (refusal !== undefined) {
			// One unreadable amount refuses the whole slot, and the message names
			// the row: that is the aggregate's rule exactly — a quietly wrong number
			// is worse than a missing one — and it is why this is an error rather
			// than a contribution worth zero.
			return { error: inRowMessage(refusal.label, refusal.reason), ...beside };
		}
		const contributions = found.applied.get(name);
		if (contributions === undefined) {
			return Object.keys(beside).length === 0 ? EMPTY : { ...EMPTY, ...beside };
		}
		const result = { ...stackModifiers(contributions), ...beside };
		stacked.set(name, result);
		return result;
	};

	const states: StateLookup = (name, column) => {
		const address = addressOf(shapes, name, column);
		if (address.kind !== 'state') return null;
		const { shape, key } = address;
		const found = walked();
		if (found === null) {
			/*
			 * **The walk's own guard, in a state's words**: `mod.<name>` names
			 * nothing here, so the cold half of the cycle case says what was read
			 * and what to read instead. The fix offered is the stored state, which
			 * no push changes, so it cannot loop.
			 */
			return {
				shape,
				error:
					column === null
						? `A modifier's own condition or amount reads "${name}", which a modifier sets, and the modifiers on this sheet are still being worked out. Read the value as stored (${name}.value) instead.`
						: `A modifier's own condition or amount reads ${column} on "${name}", which a modifier sets, and the modifiers on this sheet are still being worked out. Read a value no modifier sets instead.`,
			};
		}
		const stopped = withStopped(found.stopped.get(key));
		const refusal = found.stateRefused.get(key);
		if (refusal !== undefined) {
			return { shape, error: inRowMessage(refusal.label, refusal.reason), ...stopped };
		}
		const result: StateResult = { shape, lines: (found.stated.get(key) ?? []).map(stateLine), ...stopped };
		return result;
	};

	const buffers: BufferLookup = (name) => {
		if (!bufferNames.has(name)) return null;
		const found = walked();
		if (found === null) {
			/*
			 * **The walk's own guard, in a buffer's words** (D13): the cold half of
			 * the cycle case, naming what was read and the stored value to read
			 * instead, which no grant changes, so it cannot loop.
			 */
			return {
				error: `A modifier's own condition or amount reads "${name}", which a grant raises, and the modifiers on this sheet are still being worked out. Read the value as stored (${name}.value) instead.`,
			};
		}
		const stopped = withStopped(found.stopped.get(bufferAccountKey(name)));
		const refusal = found.grantRefused.get(name);
		if (refusal !== undefined) return { error: inRowMessage(refusal.label, refusal.reason), ...stopped };
		return { lines: found.granted.get(name) ?? [], ...stopped };
	};

	const choices: ChoiceLookup = (name) => {
		const shape = choiceShapes.get(name);
		if (shape === undefined) return null;
		const found = walked();
		if (found === null) {
			/*
			 * **The walk's own guard, in the state's words** (D14): the cold half of
			 * the cycle case, naming what was read and the stored choice to read
			 * instead, which no change moves, so it cannot loop.
			 */
			return {
				shape,
				error: `A modifier's own condition or amount reads "${name}", which a modifier sets, and the modifiers on this sheet are still being worked out. Read the value as stored (${name}.value) instead.`,
			};
		}
		const stopped = withStopped(found.stopped.get(choiceAccountKey(name)));
		const refusal = found.choiceRefused.get(name);
		if (refusal !== undefined) return { shape, error: inRowMessage(refusal.label, refusal.reason), ...stopped };
		return { shape, lines: found.chosen.get(name) ?? [], ...stopped };
	};

	return { slots, states, buffers, choices };
}

/** One state contributor as a line, its verdict left to `foldState`. */
function stateLine(entry: Contributor): ModifierLine {
	const { label, source, definition, operator, amount, inPlay, tint } = entry;
	return {
		label,
		source,
		definition,
		operator,
		type: null,
		amount,
		applies: 'result',
		suppressed: null,
		...(inPlay === true ? { inPlay: true } : {}),
		...(tint === undefined ? {} : { tint }),
	};
}

/** What a typed contribution contests for: its type and its direction. */
function contest(type: string, amount: number): string {
	return `${type} ${amount > 0 ? 'bonus' : 'penalty'}`;
}

/**
 * Combine the contributions at one target into one number and one breakdown.
 *
 * **Two fixed named steps, and no priority integer.** Step one resolves
 * overrides: the highest wins, and every other one is listed saying so. Step two
 * resolves the typed additive stacking below.
 *
 * *Step* rather than *phase* throughout, because `ModifierPhase` is a different
 * question this same function answers — value or result, *where* a modifier lands
 * — and one word for both is how the line below came to read "Phase two's …  per
 * phase" with the two senses in it.* The published name's own thunk then
 * combines them — `override + total` where one applies, and the formula's own
 * result plus `total` where none does — so the owner's arithmetic falls out:
 * override 18, addition +1, result 19.
 *
 * Foundry carried a user-facing priority integer for thirteen major versions and
 * added its own phases in v14 precisely to "avoid priority competition"; CSB applies
 * `set` first and addition last; and dnd5e#6622 is an open bug from a user
 * hitting Foundry's opposite default, arguing a Bless `+1d4` "should stack on top
 * of the overridden attack bonus". **Why two steps are enough** is that each
 * reduces to one number, so there is nothing to sequence within either — which is
 * the property to check any future operator against. A multiply does not have it,
 * which is where the priority integer comes back.
 *
 * **Typed additions: the best bonus and the worst penalty of a type apply, and
 * types add.** This is the finding the design most had to survive. Pathfinder 2e
 * types every bonus as circumstance, item or status, and for the same type "you
 * can use only the highest bonus on a given roll"; D&D 5e does it for the same
 * spell cast twice, "the most potent effect… applies"; Lancer rolls the maximum
 * of its Accuracy dice. Three of four systems surveyed combine by maximum
 * somewhere, and **a per-modifier operator cannot express it**, because whether a
 * given +2 applies depends on what else is present. So the rule belongs to the
 * set rather than to any one modifier.
 *
 * **"Highest within a type" is wrong for penalties**, which is why the arithmetic
 * is spelled out: the largest positive amount *plus* the smallest negative one,
 * per type, summed over the types. That is PF2e's actual rule, and applying
 * "highest" naively to negatives would have kept the *weakest* penalty, which is
 * the opposite of what every system says.
 *
 * **Untyped additions all stack**, each its own kind rather than all one kind.
 * That is what PF2e says and what the default has to be: with no types declared
 * anywhere the feature is plain addition, which is what an author who has never
 * heard of bonus types expects.
 *
 * **Zero means two different things and both are honoured.** An addition of 0
 * changes nothing and appears in no breakdown, which is the shipped rule. An
 * **override to 0 is a value** — "set to zero" is a real effect — so it is listed
 * and it contests.
 *
 * **No priority field, and that is a property rather than a hand-wave.** Max, min
 * and `+` are all commutative and associative, so neither step's result depends
 * on the order the enrolments are walked in — asserted by shuffling rather than
 * argued, over both steps. The sum runs through `roundSum`, the helper the totals
 * row and `sum()` already share, so the breakdown's total, the number on the card
 * and a formula reading the slot cannot disagree about `0.30000000000000004`.
 *
 * Lines come out in declaration order, overrides and additions alike: a
 * breakdown is the number's story told in the order the reader's rows are in, and
 * an override's line says "sets to" rather than needing a place in the list to
 * say what it is.
 */
export function stackModifiers(
	contributions: readonly Contributor[],
): ModifierResult {
	/*
	 * Step one. The winner is the highest, and 0 is a value here where it is
	 * nothing in step two: an override to 0 sets a number, and refusing to list
	 * it would leave a reader with a zero nobody claims.
	 */
	let override: number | null = null;
	/*
	 * **And the at least beside it, reduced the same way**: the highest floor is
	 * the only one that can matter, so the step reduces to one number and passes
	 * the test above (`docs/features/character-forms.md`). Whether it raised the
	 * number is not known here — that needs what the formula came to — so its
	 * winning line is listed as applying and the published evaluation's verdict
	 * replaces that where it did not (`withFloorVerdict`).
	 */
	let atLeast: number | null = null;
	for (const entry of contributions) {
		if (entry.operator === 'override') {
			override = override === null ? entry.amount : Math.max(override, entry.amount);
		} else if (entry.operator === 'upgrade') {
			atLeast = atLeast === null ? entry.amount : Math.max(atLeast, entry.amount);
		}
	}

	/*
	 * **A type contests within its phase and not across it**, which is why every
	 * key below carries the phase. An item bonus to a Strength *score* and an item
	 * bonus to a Strength *check* are two different quantities that happen to share
	 * a word; contested together, a belt would silently suppress a blessing that
	 * lands somewhere else entirely, and the breakdown would tell the reader a
	 * larger bonus of the same type applied while pointing at a number it never
	 * touched. Keying by phase is the whole of the fix, and it is why this is one
	 * walk with a wider key rather than the function run twice.
	 */
	const keyed = (phase: ModifierPhase, type: string) => `${phase}\u0000${type}`;

	/** Step two's winning bonus and penalty, per phase and declared type. */
	const best = new Map<string, number>();
	const worst = new Map<string, number>();
	for (const entry of contributions) {
		if (contestsByValue(entry.operator)) continue;
		const { amount, type } = entry;
		// Zero neither pushes nor suppresses anything: a breakdown is about what
		// changed the number.
		if (amount === 0 || type === null) continue;
		const key = keyed(phaseOf(entry), type);
		if (amount > 0) best.set(key, Math.max(best.get(key) ?? amount, amount));
		else worst.set(key, Math.min(worst.get(key) ?? amount, amount));
	}

	/** Which winner has already been spent, so a tie takes the first. */
	const taken = new Set<string>();
	const lines: ModifierLine[] = [];
	let total = 0;
	let resultTotal = 0;
	for (const entry of contributions) {
		const { label, source, definition, operator, type, amount, inPlay, tint, via } = entry;
		const applies = phaseOf(entry);
		/** Add to the phase this entry landed in, and to no other. */
		const add = (by: number) => {
			if (applies === 'result') resultTotal += by;
			else total += by;
		};
		const line = (suppressed: string | null) =>
			lines.push({
				label,
				source,
				definition,
				operator,
				type,
				// An override is in the result phase (SPEC §5): it replaces the number
				// the formula came to, which is where that phase lands. The line does
				// not *say* so — `change()` returns "sets to N" before reading this —
				// but the field is what the phase is, not what the wording shows.
				applies: contestsByValue(operator) ? 'result' : applies,
				amount,
				suppressed,
				...(inPlay === true ? { inPlay: true } : {}),
				// Carried as `inPlay` is: the rule that a tint means nothing without it
				// is applied once, where the contributor is built from its push.
				...(tint === undefined ? {} : { tint }),
				...(via === undefined ? {} : { via }),
			});

		if (operator === 'override') {
			if (amount === override && !taken.has('override')) {
				taken.add('override');
				line(null);
				continue;
			}
			line(suppressionWording('override', amount === override, 'value'));
			continue;
		}
		if (operator === 'upgrade') {
			// A floor of 0 is a value, as an override to 0 is: it is listed and it
			// contests, since it raises a number that came to less.
			if (amount === atLeast && !taken.has('upgrade')) {
				taken.add('upgrade');
				line(null);
				continue;
			}
			line(suppressionWording('at least', amount === atLeast, 'value'));
			continue;
		}
		if (amount === 0) continue;
		if (type === null) {
			line(null);
			add(amount);
			continue;
		}
		const key = keyed(applies, type);
		const winner = (amount > 0 ? best.get(key) : worst.get(key)) ?? amount;
		const slot = keyed(applies, contest(type, amount));
		if (amount === winner && !taken.has(slot)) {
			taken.add(slot);
			line(null);
			add(amount);
			continue;
		}
		line(suppressionWording(contest(type, amount), amount === winner, 'size'));
	}
	return {
		override,
		// Only where one was pushed, so every result with no floor is the object
		// it always was.
		...(atLeast === null ? {} : { atLeast }),
		total: roundSum(total),
		resultTotal: roundSum(resultTotal),
		lines,
	};
}

/**
 * The stacked result with the published evaluation's verdict on its winning at
 * least written onto the line (`docs/features/character-forms.md`).
 *
 * **Whether a floor raised the number is one fact**, and it can only be known
 * where the number is: `formula/resolve.ts` compares the floor against what the
 * formula or the override came to and records why it did not raise it in
 * `FormulaEnv.floors`. Every reader that lists or marks lines — the breakdown,
 * the tint, a row's own outcome — reads the result through here, so none of
 * them can call a floor applying that the number never felt.
 *
 * `why` is that record: absent where the name has not been evaluated or holds
 * no floor, null where the floor raised the number, a reason where it did not.
 */
export function withFloorVerdict(
	result: ModifierResult,
	why: string | null | undefined,
): ModifierResult {
	if ('error' in result || (result.atLeast ?? null) === null || typeof why !== 'string') {
		return result;
	}
	let marked = false;
	const lines = result.lines.map((line) => {
		if (marked || line.operator !== 'upgrade' || line.suppressed !== null) return line;
		marked = true;
		return { ...line, suppressed: why };
	});
	return { ...result, lines };
}


/**
 * Why one enrolment is not applying at its target, or null where it is.
 *
 * **The enrolment must be among the ones `result` was stacked from.** The answer
 * is read by comparing its amount with what won, so one that was never there
 * reads as beaten by a rival that need not exist. A row that pushed nothing is
 * asked against a result of its own (`formula/sheet.ts`, `judged`).
 *
 * **Answered by value rather than by identity, and the difference is a decision
 * rather than an approximation.** Two rows enrolling in the same definition at the
 * same amount tie: the breakdown has to attribute the number to exactly one of
 * them for the sum to work, and lists the other as not applied. The *rows* are
 * symmetric — deleting either changes nothing — so both read as changing the
 * value, and neither is arbitrarily marked inert. Doing better would mean an index
 * leaving the component, which §4.2 refuses.
 *
 * So what this reports is the case the mark exists for: a strictly larger bonus of
 * this type, or a strictly higher override, has taken the slot.
 */
export function suppressionOf(
	result: ModifierResult,
	enrolment: { operator: ModifierOperator; type: string | null; amount: number },
): string | null {
	if ('error' in result) {
		// Another row on this sheet stopped the slot, so nothing at this name is
		// applying — including this row.
		return result.error;
	}
	const { operator, type, amount } = enrolment;
	if (operator === 'override') {
		return result.override === amount
			? null
			: suppressionWording('override', false, 'value');
	}
	if (operator === 'upgrade') {
		if ((result.atLeast ?? null) !== amount) {
			return suppressionWording('at least', false, 'value');
		}
		// The winning floor's own verdict, which `withFloorVerdict` wrote onto its
		// line where the published evaluation found the number already higher.
		const winner = result.lines.find(
			(line) => line.operator === 'upgrade' && line.amount === amount,
		);
		return winner?.suppressed ?? null;
	}
	if (amount === 0) return 'it adds nothing';
	if (type === null) return null;
	const slot = contest(type, amount);
	const winner = result.lines.find(
		(line) =>
			line.operator === 'add' &&
			line.type === type &&
			line.suppressed === null &&
			contest(type, line.amount) === slot,
	);
	return winner === undefined || winner.amount === amount
		? null
		: suppressionWording(slot, false, 'size');
}

/**
 * One part as the cell that holds it needs it: which tier it came from, whether it
 * is applying, and what to say if it is not.
 *
 * Here rather than in `sheet.ts` because both halves of the answer are this
 * file's: `resolveEnrolments` says what the row comes to and `suppressionOf` says
 * what the slot did with it, and a caller composing them would be a second place
 * holding the rule that a suppressed contribution is not applying.
 *
 * `label` is how a target is named for a reader — the publishing component's own
 * word for the value. It arrives as a function rather than being looked up here,
 * because the published set is the sheet's and this file is upstream of it.
 */
export function enrolmentOutcome(
	found: Enrolment,
	slot: (target: string) => ModifierResult,
	label: (target: string) => string,
): ModifierOutcome {
	if (found.kind === 'unknown') {
		// A stray names nothing, so there is no target to label: the form's line for
		// it is about the *name* rather than about a value.
		return {
			definition: null,
			change: null,
			typed: null,
			target: '',
			targetLabel: '',
			applies: false,
			amount: null,
			condition: null,
			suppressed: null,
		};
	}
	const { definition, change, typed, fields } = found;
	const named = {
		definition,
		change,
		typed,
		target: fields.target,
		targetLabel: label(fields.target),
	};
	if (found.kind === 'stopped') {
		return {
			...named,
			applies: false,
			// Known, so its line still says what it would add.
			amount: typeof found.amount === 'boolean' ? null : found.amount,
			condition: null,
			suppressed: found.reason,
		};
	}
	if (found.kind === 'unreadable') {
		return {
			...named,
			applies: false,
			amount: null,
			condition: null,
			suppressed: found.reason,
		};
	}
	if (found.kind === 'unfinished') {
		/*
		 * **Changes nothing, refuses nothing, and says what it needs.** The sixth
		 * `zap-off` reason, and the one the form's own per-field commit depends on:
		 * a part exists the moment its target is chosen, and it must not blank a
		 * card while the reader is still typing an amount.
		 */
		return {
			...named,
			applies: false,
			amount: null,
			condition: null,
			suppressed: 'it needs an amount.',
		};
	}
	if (found.kind === 'noted') {
		// A note-only change applies wherever its condition holds. Whether its
		// target can show a note is the sheet's to say (`sheet.ts`), which holds the
		// set that decides it; nothing here has the layout.
		return {
			...named,
			applies: true,
			amount: null,
			condition: found.conditional ? true : null,
			suppressed: null,
		};
	}
	if (found.kind === 'inactive') {
		return {
			...named,
			applies: false,
			amount: found.amount,
			condition: false,
			suppressed: null,
		};
	}
	const { contribution } = found;
	const suppressed =
		contribution.target === ''
			? null
			: suppressionOf(slot(contribution.target), contribution);
	return {
		...named,
		applies: suppressed === null,
		amount: contribution.amount,
		condition: found.conditional ? true : null,
		suppressed,
	};
}
