/*
 * A component's reset bindings (SPEC §6), as a field in the layout editor.
 *
 * `reset` is the one piece of config the editor renders rather than the
 * component declaring it — every component that can act on a reset binds the
 * same way, so declaring it per component would be one field copied into each
 * of them. That is why it renders from here and not from `configFields`, and
 * why `RESERVED_KEYS` forbids a component from declaring the key. Which
 * components are offered it is the editor's call, on `applyReset`.
 *
 * Its own module rather than a method on the editor, on the same argument as
 * `trigger-list-field.ts` beside it: the two halves of SPEC §6 are the layout's
 * list of trigger names and a component's bindings onto them, and the editor's
 * job is to hand each of them a form element and the layout. What the two share
 * is `parse/triggers.ts`, which both read and neither owns.
 */

import { Setting } from 'obsidian';
import { getComponent } from '../components';
import { onCommit } from './field-commit';
import { showFieldError } from './field-error';
import { formulaProblem } from './field-formula';
import { groupHeading } from './form-group';
import { heldCondition } from '../formula/field-condition';
import { Layout } from '../parse/layout';
import { parseTriggers } from '../parse/triggers';
import {
	checksResetCondition,
	claimsSamePart,
	ComponentConfig,
	ResetBinding,
	resolvesResetPerPart,
} from '../types';

/** Dropdown sentinel for a binding that acts on the buffer only. */
const NO_ACTION_OPTION = '::none::';

/**
 * Dropdown sentinel for a binding that names no part of the component.
 *
 * Only ever *offered* where that is already the case, on the trigger dropdown's
 * own rule: a value the list does not hold is added to the list so that opening
 * the form cannot silently rebind the component. A picker that quietly wrote the
 * first column into the layout on a redraw would be that bug with worse
 * consequences, since the trigger would then start clearing a column nobody
 * chose.
 */
const NO_COLUMN_OPTION = '::nothing::';

/**
 * Dropdown value for a binding that names no part, on a component that reads one
 * as the whole of itself (`resetWhole`).
 *
 * **A real choice, not a sentinel shown only where it is already the case**: on
 * a list where every field is a counter, "refill all of it" is what the author
 * means, and offering it only where it is already selected would make it a
 * one-way door (`docs/features/record-set-reset-field-targeting.md`, Part 2).
 * Its own value rather than `NO_COLUMN_OPTION`'s, because the two mean opposite
 * things to the component that owns each.
 */
const WHOLE_OPTION = '::whole::';

/**
 * The **Acts on** row's description.
 *
 * A constant rather than an inline string for the reason the two above it are:
 * it is long enough that inlining it wraps the call that draws the row into
 * something a reader has to unpick before they can see what the row *is*.
 */
const ACTS_ON_DESC =
	'What this trigger acts on. Everything else is left exactly as it is.';

/**
 * What **Acts on** adds after a claim, under both bindings of a claiming pair
 * already in the file, which only a hand edit can produce
 * (`docs/features/record-set-reset-field-targeting.md`, Part 5): the editor
 * refuses to make one, and the sheet refuses both at the press. No noun for a
 * part, since the row serves components whose parts are called different things.
 */
const NEITHER_APPLIES =
	'so neither applies when it is pressed. Point one of them at something else, or remove one.';

/**
 * One of a binding's continuation rows: the buffer toggle, the column picker,
 * the expression field.
 *
 * Obsidian 1.13 draws every settings row as a card of its own with a gap under
 * it, so a trigger, the column it acts on and the expression it resets to came
 * out as three peers with nothing but their order saying which belonged to
 * which — and on two bindings, the first binding's last row sat against
 * `Trigger 2` and read as that one's. The class is what `editor.css` closes the
 * gap on, so a binding is one block and the gap that is left falls between
 * bindings. Marked here rather than inferred in CSS from the row's name,
 * because the name is copy and this is structure.
 */
function detailRow(form: HTMLElement): Setting {
	const row = new Setting(form);
	row.settingEl.addClass('sheetsmith-reset-binding-detail');
	// And the row this one hangs under loses its bottom margin and its bottom
	// corners, so the pair reads as one block. That was
	// `.setting-item:has(+ .sheetsmith-reset-binding-detail)`, which asked the
	// question in the one place the answer is knowable without asking anyone to
	// remember; this asks it here instead, on the statement that creates the
	// sibling the selector was looking for. A chain of detail rows marks each of
	// its predecessors in turn, which is what the `+` did.
	//
	// Stamped unconditionally: the stylesheet still requires `.setting-item`, so
	// a heading or a divider that happens to precede a binding is untouched.
	row.settingEl.previousElementSibling?.addClass(
		'sheetsmith-reset-binding-head',
	);
	return row;
}

/**
 * A component's own refusal, drawn as a line of its own.
 *
 * `ResetColumn.refuses` is framed as a `ResetResult` error — it continues
 * `<component label> — `, so it opens lower case — and this is the only reader
 * that draws it with no prefix. Adapting here rather than asking the component
 * for two spellings: one string means the sheet and the pane cannot come to
 * disagree about why a column refuses an action, and a capital is the whole of
 * what the two surfaces differ by.
 */
function asOwnLine(reason: string): string {
	return reason.charAt(0).toUpperCase() + reason.slice(1);
}

/** Held as a constant because it is an expression, not prose to be cased. */
const RESET_FORMULA_EXAMPLE = 'mod(abilities.CON) * level';

/**
 * What is wrong with a formula reset's expression, or `null` where there is
 * nothing to say.
 *
 * One function for both moments the field is judged — as the pane draws it and
 * as a commit lands — so a stored expression is marked exactly as a typed one
 * is (`docs/features/field-render-validation.md`). Neither moment reverts, so
 * unlike the rows and columns lists there is no revert clause to split off:
 * the same sentence serves both.
 *
 * **The blank rule runs first and cannot be `formulaProblem`'s**, which is why
 * the two are composed rather than the parser's helper called alone. Blank in
 * an ordinary formula field means the key is absent, which every component
 * reading one has an answer for; blank here means `parseBinding` refuses the
 * binding and the layout will not load at all. The two rules are opposite about
 * the same input, so this one answers first and hands everything else to the
 * parser through `formulaProblem` — never `eval` (Constraint 1).
 */
function resetToProblem(to: string | undefined): string | null {
	const trimmed = (to ?? '').trim();
	// The layout would not load: parseReset requires an expression for this
	// action.
	if (trimmed === '') return 'A formula reset needs an expression.';
	return formulaProblem(trimmed);
}

/** Held as a constant because it is an expression, not prose to be cased. */
const RESET_WHERE_EXAMPLE = 'Recharges == 1';

/**
 * What **Only where** says under a component that cannot check a condition
 * (`docs/features/record-set-reset-scope.md`, Part 4).
 *
 * Its own sentence rather than the plan's `UNCHECKED_CONDITION`, because the two
 * stand in different places: that one continues `<label> — ` in a confirmation
 * and names this field from outside, while this one is on the field and so says
 * what clearing *it* does.
 */
const UNCHECKED_WHERE =
	'This component resets as a whole and cannot check a condition, so this trigger leaves it as it is. Clear this to reset all of it.';

/**
 * What is wrong with a reset's condition, or `null` where there is nothing to
 * say.
 *
 * **Blank is the ordinary binding**, unlike **Resets to**'s blank, which the
 * parser refuses: an absent `where` reaches everything. The check is parsing
 * only — an unknown name is a claim about a character's data, and the
 * confirmation is where that is reported, record by record.
 */
function resetWhereProblem(where: string | undefined, checks: boolean): string | null {
	if (heldCondition(where) === null) return null;
	if (!checks) return UNCHECKED_WHERE;
	return formulaProblem((where ?? '').trim());
}

/**
 * Held as a constant because the examples are the names of games, and exported
 * so the help-text vocabulary check (`components/config-help.test.ts`) reads it.
 */
export const TEMP_CLEAR_DESC =
	'Which event clears temporary points is a rule of the system, so the layout says it here: a long rest in 5e, the end of an encounter in 4e, the next score in Blades.';

/**
 * The line under **Resets on** once the layout declares a trigger. Exported for
 * the same check as the one above, which it sits beside in the form.
 */
export const RESETS_ON_DESC =
	'Which triggers restore this component, and what each restores it to. Where a long rest also covers the short rest, give this component a reset for each.';

/**
 * The three reset actions (SPEC §6), labelled as what they do to a component
 * rather than as the words stored. "Restore to max" reads as a pool's ceiling
 * and would read as nonsense over a toggle, which is why the stored names are
 * the states.
 */
const RESET_ACTIONS: readonly (readonly [string, string])[] = [
	['full', 'Restore to full'],
	['empty', 'Set to empty'],
	['formula', 'Set to a formula'],
	// A trigger may be about the buffer alone — 4e clears temporary hit points
	// at the end of an encounter and touches nothing else — so "nothing" is a
	// real choice here rather than the absence of one.
	[NO_ACTION_OPTION, 'Leave the value alone'],
];

/**
 * What this field needs from the editor around it.
 *
 * Three members and not `ListContext`: this field has no list chrome, so
 * reusing that one would hand it a drag index and a confirmation it never
 * touches, and the next reader would have to check whether it does. The shape
 * is `TriggerListContext`'s — the pane's write and the pane's redraw — plus the
 * error map, because an inline error here must outlive the redraw that a
 * changed dropdown causes.
 */
export interface ResetFieldContext {
	/** Write the layout. */
	persist: () => void;
	/** Rebuild the pane. */
	redraw: () => void;
	/** Inline errors by focus token, so they outlive a rebuild of the pane. */
	errors: Map<string, string>;
	/**
	 * Bind the formula-name suggester to **Resets to**, for as long as this
	 * render's DOM lives (`docs/features/formula-name-suggestions.md`).
	 *
	 * Optional, on `ListContext`'s own reason: a context assembled by a test or
	 * the harness for whatever the case is about leaves it out, and a field that
	 * suggests nothing behaves exactly as it did.
	 */
	suggestNames?: (input: HTMLInputElement, owner?: string) => void;
	/**
	 * The **Set to a formula** choices waiting for their expression, by the
	 * action dropdown's focus token (`docs/features/unsaveable-layout.md` §1).
	 *
	 * Panel posture, like `errors`, and optional on `suggestNames`' reason: a
	 * context without it writes the choice at once, as the field always did.
	 */
	drafts?: Set<string>;
	/** Focus this token once the redraw has happened. */
	focusAfterRedraw?: (token: string) => void;
}

/**
 * The reset binding (SPEC §6), for a component that can act on one.
 *
 * Three controls rather than one, because the action decides whether the
 * expression field means anything: `full` and `empty` need nothing typed,
 * and only `formula` carries a `to`. Unbinding is a first-class choice in
 * the trigger dropdown rather than a cleared text field, since "resets on
 * nothing" is a state a layout holds deliberately.
 *
 * **What the component conditions is a row of its own, never a control in the
 * binding line.** A buffer toggle, an expression field and a column picker each
 * get a settings row underneath, because a third dropdown beside the trigger and
 * the action would be a third control on a line the pane cannot afford
 * (`docs/UI.md` §12).
 */
export function renderResetField(
	form: HTMLElement,
	layout: Layout,
	config: ComponentConfig,
	context: ResetFieldContext,
): void {
	const { names, problems } = parseTriggers(layout);
	const bindings = config.reset ?? [];
	/** Bound once: every inline error here outlives a rebuild of the pane. */
	const fieldError = (input: HTMLInputElement, message: string | null) =>
		showFieldError(input, message, context.errors);

	/*
	 * Both asked of the component, never inferred: the editor knowing that a
	 * Pool has temporary points and a Table has columns is exactly the coupling
	 * the contract exists to prevent.
	 *
	 * **Whether the member exists and what it answers are two questions**, and
	 * the controls below need them apart. A component that declares no
	 * `resetColumns` binds as a whole and draws exactly the form it drew before
	 * this existed; one that declares it and returns nothing has nothing for a
	 * trigger to act on yet, which is a state to report rather than a form to
	 * draw.
	 */
	const definition = getComponent(config.type);
	const buffered = definition?.hasBuffer === true;
	const usesColumns = definition?.resetColumns !== undefined;
	const columns = definition?.resetColumns?.(config) ?? [];
	/** Whether this component reads a binding's `where`, the plan's own gate. */
	const checksCondition = checksResetCondition(definition);

	/** What the component calls a binding naming no part, where it reads one as the whole. */
	const whole = definition?.resetWhole;
	/** What the reader calls a part, as the component labels it. */
	const shown = (key: string): string =>
		columns.find((entry) => entry.key === key)?.label ?? key;

	/**
	 * Why moving `self` to this trigger-and-column would make it claim a part
	 * another binding already claims, or null where it would not.
	 *
	 * Through `claimsSamePart`, the one spelling the sheet's plan reads too, so
	 * the editor cannot come to disagree with the file format — or with the press
	 * — about what a duplicate is. The sentence says which of the three shapes it
	 * is: the same part twice, the whole beside a part, or a part beside the
	 * whole.
	 */
	const collision = (
		self: ResetBinding,
		trigger: string,
		column: string | undefined,
	): string | null => {
		const moved = { trigger, column };
		const other = bindings.find(
			(one) => one !== self && claimsSamePart(definition, moved, one),
		);
		if (other === undefined) return null;
		const claim = wholeBesidePart(trigger, column, other.column);
		if (claim !== null) return `${claim}.`;
		return !usesColumns || column === undefined
			? 'This component already resets on that trigger.'
			: `This component already resets "${shown(column)}" on ${trigger}.`;
	};

	/**
	 * The clause naming a whole beside a part on one trigger, from whichever side
	 * `column` is on, or null where the two are not that pair. One composition for
	 * the refusal of an edit and the report of a pair already in the file, so the
	 * two cannot describe one pair in two ways.
	 */
	const wholeBesidePart = (
		trigger: string,
		column: string | undefined,
		otherColumn: string | undefined,
	): string | null => {
		if (whole === undefined) return null;
		if (column === undefined && otherColumn !== undefined) {
			return `Another reset on ${trigger} names "${shown(otherColumn)}", which ${whole} includes`;
		}
		if (column !== undefined && otherColumn === undefined) {
			return `Another reset on ${trigger} covers ${whole}, which includes "${shown(column)}"`;
		}
		return null;
	};

	/** What a pair already in the file says under this binding, or null. */
	const pairReport = (self: ResetBinding): string | null => {
		for (const other of bindings) {
			if (other === self || !claimsSamePart(definition, self, other)) continue;
			const claim = wholeBesidePart(self.trigger, self.column, other.column);
			if (claim !== null) return `${claim}, ${NEITHER_APPLIES}`;
		}
		return null;
	};

	groupHeading(
		form,
		'Resets on',
		names.length === 0
			? 'This layout declares no triggers yet. Add one below and it appears here.'
			: RESETS_ON_DESC,
		bindings.length,
	);

	bindings.forEach((reset, index) => {
		const setting = new Setting(form).setName(`Trigger ${index + 1}`);

		setting.addDropdown((dropdown) => {
			for (const name of names) dropdown.addOption(name, name);
			// A binding pointing at a trigger that no longer exists still has
			// to be selectable, or opening the form would silently rebind the
			// component to whatever happened to be first.
			if (!names.includes(reset.trigger)) {
				dropdown.addOption(reset.trigger, `${reset.trigger} (not declared)`);
			}
			dropdown.setValue(reset.trigger);
			dropdown.selectEl.dataset.sheetsmithFocus = `reset-trigger-${config.id}-${index}`;
			dropdown.onChange((value) => {
				// Two bindings on one trigger-and-column pair have no sensible
				// reading, and the parser refuses the file over it — so it is
				// refused here, where it can still be corrected.
				const refused = collision(reset, value, reset.column);
				if (refused !== null) {
					showFieldError(dropdown.selectEl, refused);
					dropdown.setValue(reset.trigger);
					return;
				}
				reset.trigger = value;
				context.persist();
				context.redraw();
			});
		});

		/*
		 * **Set to a formula with no expression yet is a draft, not a commit.**
		 * Writing `action: "formula"` alone is a binding the parser refuses, so
		 * the pane would hold a layout it cannot save
		 * (`docs/features/unsaveable-layout.md` §1). The binding is left as it is, the dropdown
		 * and **Resets to** show the choice, and the expression's commit writes
		 * both halves in one step. A binding that kept a `to` is valid and
		 * commits at once, as it always did.
		 */
		const actionToken = `reset-action-${config.id}-${index}`;
		const hasTo = (reset.to ?? '').trim() !== '';
		if (reset.action === 'formula' || hasTo) context.drafts?.delete(actionToken);
		const drafting = context.drafts?.has(actionToken) === true;
		const action = drafting ? 'formula' : reset.action;

		setting.addDropdown((dropdown) => {
			for (const [value, label] of RESET_ACTIONS) {
				// Leaving the value alone is only a choice where something
				// else on the binding can still act; otherwise it would be a
				// binding that does nothing, which the parser refuses.
				if (value === NO_ACTION_OPTION && !buffered) continue;
				dropdown.addOption(value, label);
			}
			dropdown.setValue(action ?? NO_ACTION_OPTION);
			dropdown.selectEl.dataset.sheetsmithFocus = actionToken;
			dropdown.onChange((value) => {
				const drafts = context.drafts;
				if (value === 'formula' && !hasTo && drafts !== undefined) {
					drafts.add(actionToken);
					context.focusAfterRedraw?.(`reset-to-${config.id}-${index}`);
					context.redraw();
					return;
				}
				drafts?.delete(actionToken);
				if (value === NO_ACTION_OPTION) {
					delete reset.action;
					// Something has to happen, so the buffer takes over.
					reset.buffer = 'clear';
				} else {
					// The expression is kept when the action moves off
					// formula, so switching away and back does not throw away
					// what was typed. parseReset keeps it too.
					reset.action = value as ResetBinding['action'];
				}
				context.persist();
				context.redraw();
			});
		});

		if (buffered) {
			detailRow(form)
				.setName('Also clear temporary points')
				.setDesc(TEMP_CLEAR_DESC)
				.addToggle((toggle) => {
					toggle.setValue(reset.buffer === 'clear');
					toggle.toggleEl.dataset.sheetsmithFocus = `reset-buffer-${config.id}-${index}`;
					toggle.onChange((on) => {
						if (on) reset.buffer = 'clear';
						else if (reset.action === undefined) {
							// The binding would be left doing nothing at all.
							// The container's own checkbox, which is where an
							// inline error is anchored. The `?? createEl` this
							// used to carry was there because `toggleEl` *was*
							// the input, so the query found nothing and the
							// fallback quietly built a second one.
							const box = toggle.toggleEl.querySelector('input');
							if (box?.instanceOf(HTMLInputElement)) {
								showFieldError(
									box,
									'Give the binding an action first, or remove it.',
								);
							}
							toggle.setValue(true);
							return;
						} else delete reset.buffer;
						context.persist();
						context.redraw();
					});
				});
		}

		/*
		 * **Its own settings row underneath**, exactly where **Also clear
		 * temporary points** and **Resets to** already sit. A third dropdown in
		 * the binding row would be a third control on a line the pane cannot
		 * afford — `docs/UI.md` §12 already carries a row for the pane having no
		 * narrow regime below about 470px — and this file's own precedent is
		 * that a field the action or the component conditions gets a row of its
		 * own.
		 *
		 * Named for what the trigger does rather than for what it picks: the
		 * entries carry their own labels out of the component, and the editor
		 * calling the row **Column** would be naming the kind of thing this
		 * component holds, which is the coupling `resetColumns` exists to avoid.
		 *
		 * **Acts on** and not **Applies to**, which was the first choice and is
		 * taken twice already — `modifier-definitions-field.ts` puts it on every
		 * definition *in this pane*, and `components/modifier-form.ts` on the
		 * sheet's own panel, both meaning which number a modifier moves. One
		 * label for two questions one form apart is the lookalike `docs/UI.md`
		 * §9 opens against. This row's own description already used the words.
		 */
		if (usesColumns) {
			const chosen = columns.find((entry) => entry.key === reset.column);
			// The picker is what having something to pick conditions. The report
			// under it is not: a binding on a component that now offers no column
			// at all is exactly the binding that will fail at the press, and the
			// editor is the earlier and better-placed half of that message.
			const refused =
				reset.action === undefined
					? undefined
					: chosen?.refuses?.[reset.action];
			/*
			 * **None of these name a component's kind.** The row serves a Table's
			 * columns and a Record set's fields, so "column" would be wrong on one
			 * of them; "number or toggle" is the shared column-type vocabulary
			 * (`column-types.ts`), not a component's noun.
			 */
			const problem =
				whole === undefined && columns.length === 0
					? // No picker is drawn, so neither line below can name a
						// control the author can reach: the fix is on the component
						// rather than on the binding.
						'There is nothing on this component for this trigger to act on, so it resets nothing. Give it a number or toggle to act on, or remove this binding.'
					: reset.column === undefined
						? // Absent is the whole of it on a component declaring
							// `resetWhole`, and a mistake on one that does not.
							whole === undefined
							? 'Choose what this trigger acts on, or it resets nothing.'
							: pairReport(reset)
						: chosen === undefined
							? `This component does not offer "${reset.column}" for a trigger to act on. Choose one it does, or this trigger resets nothing.`
							: refused !== undefined
								? asOwnLine(refused)
								: pairReport(reset);

			// A component reading a missing part as its whole always has one
			// thing to offer — the whole — so its picker is drawn even where it
			// offers no part, and a binding naming none is not a problem there.
			if (columns.length > 0 || whole !== undefined) {
				detailRow(form)
					.setName('Acts on')
					.setDesc(ACTS_ON_DESC)
					.addDropdown((dropdown) => {
						// First, where the component declares it: the whole is the
						// widest reading, and the parts follow it in their own order.
						if (whole !== undefined) dropdown.addOption(WHOLE_OPTION, whole);
						for (const entry of columns) {
							dropdown.addOption(
								entry.key,
								entry.label ?? entry.key,
							);
						}
						// A selected value the list does not hold is added to it, on
						// the trigger dropdown's own rule: opening the form must not
						// silently rebind the component.
						if (reset.column === undefined && whole === undefined) {
							dropdown.addOption(NO_COLUMN_OPTION, 'Nothing yet');
						} else if (reset.column !== undefined && chosen === undefined) {
							/*
							 * **Short, because a `<select>` clips with no ellipsis
							 * and nothing to hover.** `ui/truncation.ts` cannot
							 * reach an option and `modifier-definitions-field.ts`
							 * already records that a clipped select carries no
							 * `title`, so at this control's width a longer marker
							 * cut mid-word — `Memorised (not on this`, a dangling
							 * bracket that reads as damaged data rather than as a
							 * missing column (`docs/UI.md` §12's stat-note row).
							 *
							 * Measured rather than guessed: about 22 characters fit,
							 * so `(not offered)` at thirteen still cut its own
							 * closing bracket off a nine-character name and *(not
							 * on this component)* at twenty-two never had a
							 * chance. Nine is what leaves an ordinary column name
							 * whole. The precision the word gives up — this state
							 * also catches a column that exists and is not
							 * *eligible*, since `resetColumns` withholds a `text`
							 * one — is carried in full by the error line directly
							 * under the row, which names the column and says the
							 * component does not offer it.
							 */
							dropdown.addOption(reset.column, `${reset.column} (missing)`);
						}
						const selected =
							reset.column ??
							(whole !== undefined ? WHOLE_OPTION : NO_COLUMN_OPTION);
						dropdown.setValue(selected);
						dropdown.selectEl.dataset.sheetsmithFocus = `reset-column-${config.id}-${index}`;
						/*
						 * Obsidian's `Setting` draws its name as a sibling div
						 * with nothing wiring the two together, so a select in
						 * one announces its value and no more. That is
						 * pane-wide and pre-existing; it bites here because
						 * **Acts on** repeats per binding, so two pickers would
						 * announce two column names with nothing saying which
						 * trigger either belongs to. Named for the trigger for
						 * that reason, on `modifier-definitions-field.ts`'s own
						 * shape — the item's identity, then the control's job.
						 */
						dropdown.selectEl.setAttribute(
							'aria-label',
							`${reset.trigger || 'This trigger'} acts on`,
						);
						dropdown.onChange((value) => {
							const column = value === WHOLE_OPTION ? undefined : value;
							// The same guard the trigger dropdown runs, because
							// either control can create a pair that claims one part.
							const refusal = collision(reset, reset.trigger, column);
							if (refusal !== null) {
								showFieldError(dropdown.selectEl, refusal);
								dropdown.setValue(selected);
								return;
							}
							// Choosing the whole deletes the key, which is how the
							// file already says it: no second spelling for it.
							if (column === undefined) delete reset.column;
							else reset.column = column;
							context.persist();
							context.redraw();
						});
						/*
						 * **Marked on the control that would fix it**, through
						 * the same `showFieldError` every other inline
						 * validation in this pane uses — including this
						 * dropdown's own duplicate-pair guard, which is why one
						 * field answering with two different treatments was the
						 * instrument disagreeing with itself (`docs/UI.md` §11).
						 *
						 * A boxed `.sheetsmith-error` after the row is anchored
						 * to nothing: it floated between **Acts on** and
						 * **Resets to** with an equal gap each side, and on a
						 * second binding it sat directly above `Trigger 2` and
						 * read as that binding's problem.
						 *
						 * Through the errors map, so it survives the rebuild a
						 * sibling control causes, and recomputed on every render
						 * — which is `docs/features/field-render-validation.md`'s
						 * rule: a state that has been corrected clears its own
						 * message on the next redraw.
						 */
						showFieldError(dropdown.selectEl, problem, context.errors);
					});
			} else if (problem !== null) {
				// The one state with no control to hang a message on: the
				// component offers nothing, so there is no picker and the boxed
				// form is what is left.
				form.createDiv('sheetsmith-error', (el) => el.setText(problem));
			}
		}

		/*
		 * **Only where**: which records this binding reaches
		 * (`docs/features/record-set-reset-scope.md`). After **Acts on** and before
		 * **Resets to**, so scope reads before amount.
		 *
		 * **Drawn where the component declares it can check one — or where the
		 * binding already holds one**, on the trigger dropdown's rule that opening
		 * the form must not silently change the binding: a hand-written `where` on a
		 * Pool is shown with the reason it does nothing but hold the trigger back,
		 * and clearing it removes the key.
		 */
		if (checksCondition || reset.where !== undefined) {
			detailRow(form)
				.setName('Only where')
				.setDesc(
					// The example goes in a code element, as **Resets to**'s does: an
					// expression is not a sentence.
					createFragment((fragment) => {
						fragment.appendText('Resets only where this condition holds, such as ');
						fragment.createEl('code', { text: RESET_WHERE_EXAMPLE });
						fragment.appendText(
							', and leaves everything else exactly as it is. Blank resets all of it. A level is read by its position, from 0 for its first name.',
						);
					}),
				)
				.addText((text) => {
					text.setPlaceholder('All of it');
					text.setValue(reset.where ?? '');
					text.inputEl.dataset.sheetsmithFocus = `reset-where-${config.id}-${index}`;
					// Named for its binding, on **Acts on**'s argument: the row repeats
					// per binding, and a field announcing only its text says nothing
					// about which trigger it narrows.
					text.inputEl.setAttribute(
						'aria-label',
						`${reset.trigger || 'This trigger'} only where`,
					);
					// With this component as owner, so the record's own field keys
					// come first, as they do under **Shown when**.
					context.suggestNames?.(text.inputEl, config.id);
					fieldError(text.inputEl, resetWhereProblem(reset.where, checksCondition));
					onCommit(text, (raw) => {
						const trimmed = raw.trim();
						// Stored whatever it says, as every formula field is (§7): an
						// expression is invalid for most of the time it is being typed.
						if (trimmed === '') delete reset.where;
						else reset.where = trimmed;
						fieldError(text.inputEl, resetWhereProblem(reset.where, checksCondition));
						context.persist();
						// On a component that cannot check one, a cleared condition
						// takes its row with it, which only a redraw can do.
						if (!checksCondition && reset.where === undefined) context.redraw();
					});
				});
		}

		setting.addExtraButton((button) =>
			button
				.setIcon('trash-2')
				.setTooltip('Remove this reset')
				.onClick(() => {
					bindings.splice(index, 1);
					if (bindings.length === 0) delete config.reset;
					context.persist();
					context.redraw();
				}),
		);

		if (action === 'formula') {
			const perPart = resolvesResetPerPart(definition, reset);
			detailRow(form)
				.setName('Resets to')
				.setDesc(
					// The example goes in a code element rather than the prose,
					// as the function library's does: an expression is not a
					// sentence, and sentence-casing it would change what it means.
					createFragment((fragment) => {
						/*
						 * **Worked out per entry, where the binding names a part
						 * of a component that has per-part scopes**
						 * (`docs/features/record-set-reset-field-targeting.md`,
						 * Part 4), so the example reads the binding's own part:
						 * `Uses + 1`. "Entry" because the editor must not say
						 * "record" — the word is the component's.
						 */
						fragment.appendText(
							perPart
								? "Formula giving the value to restore, worked out separately for each entry this trigger reaches, reading that entry's own values first."
								: 'Formula giving the value to restore.',
						);
						fragment.createEl('br');
						// Framed, for `line-list-field.ts`'s reason. The fourth of the
						// four call sites that drew a bare example, and the one the
						// backlog row did not name.
						fragment.appendText('For example: ');
						fragment.createEl('code', {
							text: perPart
								? `${reset.column ?? ''} + 1`
								: RESET_FORMULA_EXAMPLE,
						});
					}),
				)
				.addText((text) => {
					text.setValue(reset.to ?? '');
					text.inputEl.dataset.sheetsmithFocus = `reset-to-${config.id}-${index}`;
					// Per part, with this component as owner, so the part's own
					// keys come first, as they do under **Only where**; otherwise
					// against the sheet, like every formula field above it.
					if (perPart) context.suggestNames?.(text.inputEl, config.id);
					else context.suggestNames?.(text.inputEl);
					/*
					 * Judged as it renders, against whatever the binding already
					 * holds — the **Acts on** picker's rule above, on the field
					 * beside it.
					 *
					 * The blank state is not a hand-edited file, which
					 * `parseBinding` refuses: it is the draft this pane draws
					 * when **Set to a formula** is chosen on a binding with no
					 * expression yet, and nothing is written until this field
					 * commits one, so the field is the only thing on screen
					 * saying what is still missing.
					 */
					fieldError(text.inputEl, resetToProblem(reset.to));
					onCommit(text, (raw) => {
						const trimmed = raw.trim();
						const problem = resetToProblem(trimmed);
						fieldError(text.inputEl, problem);
						// Blank is refused rather than stored, because the
						// layout would stop loading. An expression that will
						// not *parse* is stored and marked, which is the
						// formula fields' own ruling one module over: an
						// expression is invalid for most of the time it is
						// being written, and a field refusing what its own
						// checker refuses is a field nobody can type into.
						if (trimmed === '') return;
						reset.to = trimmed;
						if (!drafting) {
							context.persist();
							return;
						}
						// The draft's second half: the action and its expression
						// land together, in one write and so one undo step.
						context.drafts?.delete(actionToken);
						reset.action = 'formula';
						context.persist();
						context.redraw();
					});
				});
		}
	});

	/**
	 * The first part this trigger has not been bound to yet, if any — and none at
	 * all on a trigger a binding naming no part already holds, where that
	 * component reads it as the whole of itself, since every part is then
	 * claimed (`claimsSamePart`).
	 */
	const unbound = (trigger: string) =>
		columns.find(
			(entry) =>
				!bindings.some((reset) =>
					claimsSamePart(definition, { trigger, column: entry.key }, reset),
				),
		);

	/*
	 * Only triggers this component can still be bound to: offering one it
	 * answers to already would create the duplicate the parser refuses.
	 *
	 * **With columns, a trigger is available while any eligible column is still
	 * unbound for it**, because the duplicate is the pair. One long rest
	 * clearing Conditions and refilling Uses on the same table is two bindings,
	 * so dropping the trigger from the list after the first would put the second
	 * out of reach. **Add reset** always names a part where there are parts, so a
	 * new binding on a component with a whole never lands as the whole beside a
	 * part.
	 *
	 * **A component with a whole and no part to name binds as the whole**, as it
	 * did before it could name one: the picker then offers the whole alone, and a
	 * trigger is free while nothing holds it.
	 */
	const wholeOnly = whole !== undefined && columns.length === 0;
	const available = names.filter((name) =>
		usesColumns && !wholeOnly
			? unbound(name) !== undefined
			: !bindings.some((reset) => reset.trigger === name),
	);
	new Setting(form).addButton((button) =>
		button
			.setButtonText('Add reset')
			.setDisabled(available.length === 0)
			.setTooltip(
				names.length === 0
					? 'Declare a trigger below first.'
					: usesColumns && columns.length === 0 && !wholeOnly
						? 'There is nothing on this component for a trigger to act on.'
						: available.length === 0
							? usesColumns
								? 'This component already resets everything it offers on every trigger.'
								: 'This component already resets on every trigger.'
							: 'Bind this component to another trigger.',
			)
			.onClick(() => {
				const trigger = available[0];
				if (trigger === undefined) return;
				const column =
					usesColumns && !wholeOnly ? unbound(trigger) : undefined;
				if (usesColumns && !wholeOnly && column === undefined) return;
				// Restoring to full is what a reset means most of the time,
				// and an action is required, so it is the one that gets to
				// be assumed. The column is the first one still free for this
				// trigger, for the same reason: it is a starting point the
				// author changes, and it cannot be the pair the parser refuses.
				config.reset = [
					...bindings,
					{
						trigger,
						...(column !== undefined ? { column: column.key } : {}),
						action: 'full',
					},
				];
				context.persist();
				context.redraw();
			}),
	);

	// Only this component's own problems. The trigger list below shows every
	// one, which is where the whole picture belongs.
	for (const problem of problems.filter(
		(p) => p.component === config.label,
	)) {
		form.createDiv('sheetsmith-error', (el) => el.setText(problem.message));
	}
}
