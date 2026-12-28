/*
 * What changing the field that turns picked modifiers on does to the records
 * already picked, said before it happens or after
 * (`docs/features/field-change-conditions.md`, **Exact texts** C).
 *
 * A picked "while on" modifier is stored in the note as `when Active`. A rename
 * carries into that text; removing the field or changing what it holds cannot, so
 * either changes what those records do, in some cases with nothing on the sheet to
 * say so.
 *
 * **One set of sentences for two callers.** The columns editor asks before each
 * gesture (`list-fields.ts`), and the JSON view, which has no gesture to
 * interrupt, says the same after **Apply** (`json-apply.ts`). `switch-change.test.ts`
 * runs every row of the spec's table through the real sheet, so the sentences
 * cannot drift from what happens.
 *
 * **Asked of the field's own tick, never of the notes**: a search that missed one
 * would read as an all-clear. Changing it back to a toggle is the fix, so it says
 * nothing.
 */

import { ColumnType } from '../components/column-types';
import { readableName } from '../formula/rename-names';
import { FieldEdit } from './field-list';

/** What was done, or is about to be, to the field keyed `key`. */
export type SwitchChange =
	| { kind: 'rename'; key: string; to: string }
	| { kind: 'remove'; key: string }
	/** `formula`: whether the field already holds one, which a computed field then uses. */
	| { kind: 'type'; key: string; to: ColumnType; formula?: boolean };

/** What stopping every picked modifier looks like on the sheet. */
const MARKED = 'Each value they change shows its own number and a mark saying why.';

/** The change's cost and its fix, which the question and the notice both end on. */
function cost(change: SwitchChange, answered: boolean): string {
	const { key } = change;
	const opens = 'It turns picked modifiers on';
	const sheet = `The sheet also has a value called "${key}", so`;
	const unsaid = 'and nothing on the sheet will say so.';
	const stops = `Modifiers already picked stop applying, even where ${key} is on. ${MARKED}`;
	const follows = `${sheet} modifiers already picked will follow that value instead, ${unsaid}`;
	const back = 'Making it a toggle again fixes them.';
	if (change.kind === 'rename') {
		const named = `Naming it "${key}" again fixes them.`;
		return answered
			? `${opens}, and no modifier can read a name like that. ${follows} ${named}`
			: `${opens}, and no modifier can read a name like that. Modifiers already picked stop applying, even where it is on. ${MARKED} ${named}`;
	}
	if (change.kind === 'remove') {
		const picked = `${opens}, and records already picked look for it.`;
		const again = `Adding a toggle keyed "${key}" fixes them.`;
		return answered
			? `${picked} ${sheet} those modifiers will follow that value instead, ${unsaid} ${again}`
			: `${picked} Those modifiers stop applying, even where ${key} is on. ${MARKED} ${again}`;
	}
	switch (change.to) {
		case 'text':
			return `${opens}, and no condition can read text. ${answered ? follows : stops} ${back}`;
		case 'computed': {
			if (change.formula === true) {
				return `${opens}. Its formula will decide for every record, not the player. ${back}`;
			}
			const then = 'After that the formula decides for every record, not the player.';
			return answered
				? `${opens}. ${sheet} until this field has a formula, modifiers already picked will follow that value instead, ${unsaid} ${then}`
				: `${opens}. Until it has a formula, modifiers already picked stop applying, and each value they change shows its own number and a mark saying why. ${then}`;
		}
		case 'level':
			return `${opens}. Records where ${key} is on count as off until a level is chosen, ${unsaid} ${back}`;
		case 'number':
			return `${opens}. Records already picked keep working: no, 0 and blank count as off, and anything else counts as on.`;
		default:
			return `${opens}. Records already picked keep working: no and blank count as off, and anything else counts as on.`;
	}
}

/**
 * The question asked before the change, and the button that makes it. `answered` is
 * whether something else on the sheet has a value by the field's name, which its
 * modifiers would then follow with nothing to say so.
 */
export function switchQuestion(
	change: SwitchChange,
	answered = false,
): { message: string; cta: string } {
	const { key } = change;
	const ask = (question: string, cta: string) => ({ message: `${question} ${cost(change, answered)}`, cta });
	switch (change.kind) {
		case 'rename':
			return ask(`Rename "${key}" to "${change.to}"?`, 'Rename');
		case 'remove':
			return ask(`Remove the field "${key}"?`, 'Remove');
		case 'type':
			return ask(`Make "${key}" a ${change.to} field?`, 'Change type');
	}
}

/** The same said of a change already made, for a surface with nothing to ask. */
export function switchNotice(change: SwitchChange, answered = false): string {
	const { key } = change;
	const done =
		change.kind === 'rename'
			? `"${key}" was renamed to "${change.to}".`
			: change.kind === 'remove'
				? `The field "${key}" was removed.`
				: `"${key}" was made a ${change.to} field.`;
	return `${done} ${cost(change, answered)}`;
}

/**
 * What an edit did to the fields ticked as the switch, where it costs records already
 * picked anything. A new name that a modifier can read is carried into them, and a
 * toggle again is the fix, so neither is one.
 */
export function switchChanges(edits: readonly FieldEdit[]): SwitchChange[] {
	return edits
		.filter(({ was }) => was.whileOn)
		.flatMap((edit): SwitchChange[] => {
			const { key } = edit.was;
			switch (edit.kind) {
				case 'rename':
					return readableName(edit.to) ? [] : [{ kind: 'rename', key, to: edit.to }];
				case 'remove':
					return [{ kind: 'remove', key }];
				case 'type':
					// Under a name no modifier reads, what it holds decides nothing.
					return edit.to === 'toggle' || !readableName(key)
						? []
						: [{ kind: 'type', key, to: edit.to as ColumnType, formula: edit.formula }];
			}
		});
}
