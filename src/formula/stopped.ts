/*
 * The modifiers a sheet lists and does not apply, because their own condition is
 * at fault (`docs/features/field-change-conditions.md`, 3).
 *
 * One job: what such a modifier's line holds. The walk (`modifiers.ts`) collects
 * them beside what applies and never lets one refuse a target; the account
 * builders (`components/modifier-breakdown.ts`) word them.
 */

import { isNoteOnly } from '../parse/modifier-cell';
import { ModifierGroup, ModifierPush, StoppedModifier } from '../types';
import type { Enrolment } from './modifier-definitions';

export type Stopped = Extract<Enrolment, { kind: 'stopped' }>;

export function stoppedLine(
	found: Stopped,
	push: ModifierPush,
	via: readonly ModifierGroup[] | undefined,
): StoppedModifier {
	const { operator, bonusType, applies, option, note } = found.fields;
	return {
		label: push.row.label,
		source: push.source,
		...(found.definition === null ? {} : { definition: found.definition.name }),
		...(via === undefined ? {} : { via }),
		operator,
		type: bonusType,
		applies,
		amount: typeof found.amount === 'boolean' ? Number(found.amount) : found.amount,
		...(option === null ? {} : { option }),
		...(note === null ? {} : { note }),
		...(isNoteOnly(found.fields) ? { noteOnly: true as const } : {}),
		reason: found.reason,
	};
}

/** `stopped` as a member only where there are any, so every other result stays as it was. */
export function withStopped(
	stopped: readonly StoppedModifier[] | undefined,
): { stopped?: readonly StoppedModifier[] } {
	return stopped === undefined || stopped.length === 0 ? {} : { stopped };
}
