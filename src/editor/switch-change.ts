/*
 * What changing the field that turns picked modifiers on does to the records
 * already picked, said before it happens or after
 * (`docs/features/compendium.md`, **Changing the switch field**).
 *
 * A picked "while on" modifier is stored in the note as `when Active`, and no
 * layout edit rewrites that text. Renaming the field, removing it or changing
 * what it holds therefore changes every value those records reach, in some cases
 * to a wrong number that nothing on the sheet reports.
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

import { getComponent } from '../components';
import { ColumnType, fallbackColumnType } from '../components/column-types';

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

/** One entry of a list, as far as this module looks at it. */
interface Entry {
	key?: unknown;
	type?: unknown;
	whileOn?: unknown;
}

/** The entries of `record`'s list `key`, or none where it holds no list. */
function entriesOf(record: Record<string, unknown>, key: string): Entry[] {
	const value = record[key];
	if (!Array.isArray(value)) return [];
	return value.filter((entry): entry is Entry => typeof entry === 'object' && entry !== null);
}

/**
 * What an edit from `before` to `after`, two configs of one component, did to
 * each field ticked as the switch in `before`.
 *
 * **A rename is read as the migration reads one** (`json-apply.ts`): a new key at
 * the same place that the old list did not hold. Anything else that lost the key
 * is a removal. The two break the same records in the same way, so a guess wrong
 * between them names the wrong gesture and nothing worse.
 */
export function switchChanges(
	before: Record<string, unknown>,
	after: Record<string, unknown>,
): SwitchChange[] {
	const definition = typeof after.type === 'string' ? getComponent(after.type) : undefined;
	const changes: SwitchChange[] = [];
	for (const field of definition?.configFields ?? []) {
		if (field.kind !== 'columns' || field.columnOptions?.compendium !== true) continue;
		const fallback = fallbackColumnType(field.columnOptions.types);
		const typeOf = (entry: Entry): string =>
			typeof entry.type === 'string' ? entry.type : fallback;
		const old = entriesOf(before, field.key);
		const now = entriesOf(after, field.key);
		old.forEach((entry, index) => {
			const { key } = entry;
			if (entry.whileOn !== true || typeof key !== 'string') return;
			const kept = now.find((other) => other.key === key);
			if (kept !== undefined) {
				const to = typeOf(kept);
				if (to !== typeOf(entry) && to !== 'toggle') {
					changes.push({ kind: 'type', key, to: to as ColumnType });
				}
				return;
			}
			const there = now[index]?.key;
			const renamed = typeof there === 'string' && !old.some((other) => other.key === there);
			changes.push(renamed ? { kind: 'rename', key, to: there } : { kind: 'remove', key });
		});
	}
	return changes;
}
