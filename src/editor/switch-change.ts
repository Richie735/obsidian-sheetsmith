/*
 * What changing the field that turns picked modifiers on does to the records
 * already picked, said before it happens or after
 * (`docs/features/compendium.md`, **Changing the switch field**).
 *
 * A picked "while on" modifier is stored in the note as `when Active`. A rename
 * carries into that text where a modifier can read the new name; removing the field
 * or changing what it holds cannot, so either changes what those records do.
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
	| { kind: 'type'; key: string; to: ColumnType };

/** What a rename and a removal both do: every reader's target fails. */
const BREAKS =
	'Every value they change will show ? instead of its number, even where';

/** The change's cost and its fix, which the question and the notice both end on. */
function cost(change: SwitchChange): string {
	const { key } = change;
	if (change.kind === 'rename') {
		return `It turns picked modifiers on, and records already picked look for it by this name. ${BREAKS} ${key} is off. Naming it "${key}" again fixes them.`;
	}
	if (change.kind === 'remove') {
		return `It turns picked modifiers on, and records already picked look for it. ${BREAKS} ${key} is off. Adding a toggle keyed "${key}" fixes them.`;
	}
	const back = 'Making it a toggle again fixes them.';
	switch (change.to) {
		case 'text':
			return `It turns picked modifiers on, and no condition can read text. Every value that records already picked change will show ? instead of its number, even where ${key} is off. ${back}`;
		case 'computed':
			return 'It turns picked modifiers on. Until it has a formula, every value that records already picked change will show ? instead of its number. After that the formula decides for every record, not the player.';
		case 'level':
			return `It turns picked modifiers on. Records where ${key} is on will count as off, and nothing on the sheet will say so. ${back}`;
		default:
			return `It turns picked modifiers on. Records where a player turned ${key} off will count as on, and nothing on the sheet will say so. ${back}`;
	}
}

/** The question asked before the change, and the button that makes it. */
export function switchQuestion(change: SwitchChange): { message: string; cta: string } {
	const { key } = change;
	const ask = (question: string, cta: string) => ({ message: `${question} ${cost(change)}`, cta });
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
export function switchNotice(change: SwitchChange): string {
	const { key } = change;
	const done =
		change.kind === 'rename'
			? `"${key}" was renamed to "${change.to}".`
			: change.kind === 'remove'
				? `The field "${key}" was removed.`
				: `"${key}" was made a ${change.to} field.`;
	return `${done} ${cost(change)}`;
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
						: [{ kind: 'type', key, to: edit.to as ColumnType }];
			}
		});
}
