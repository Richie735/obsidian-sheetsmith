/*
 * What is set up wrongly for a whole list that picks from a compendium, in words
 * (`docs/features/compendium.md`, **What is set up wrongly for the whole list**).
 *
 * **A fault of the layout is said once and not on every row**: the picker draws
 * these lines above its first group, and its rows leave out what they covered.
 * The layout editor reports the ones a layout alone can have
 * (`compendium-report.ts`), so both say one sentence.
 *
 * **It converts no entry.** Each different value is tried once in the function
 * that converts it, and each name a modifier changes is looked up once, from
 * counts whoever read the file made (`EntryTally`).
 *
 * Pure, and it knows a record's fields and no component.
 */

import { isWrongField } from '../parse/import-rows';
import type { CompendiumKind, EntryTally, EntryValue, ModifierContext, PickSetup, PickSource } from '../types';
import { countOf, grouped } from '../ui/noun-in-sentence';
import { convertPlain, isFormulaMaximum, missingName, PickedField, PickList, switchOf, takesEntryValue } from './picked-record';
import { fieldLabel, fieldType } from './record-fields';

/** A fault that touches fewer entries than this is theirs, and stays on their rows. */
const A_FAULT_OF_THE_LIST = 2;

/** Why a field a compendium fills stays blank, or null where it does not. */
export function missingField(kind: CompendiumKind, field: PickedField): string | null {
	const { from } = field;
	if (from === undefined || kind.fields.some((one) => one.id === from)) return null;
	return `${kind.name} has no field called "${from}", so ${fieldLabel(field)} stays blank. Choose another, or clear it.`;
}

/** What a list of these fields cannot take of a modifier, or null where it takes each. */
function lacks(fields: readonly PickedField[]): 'modifiers' | 'switched' | null {
	if (!fields.some((field) => fieldType(field) === 'modifier')) return 'modifiers';
	return switchOf(fields) === undefined ? 'switched' : null;
}

/** How many entries carry a modifier this list cannot take, or null where it takes each. */
export function modifiersUnheld(
	kind: CompendiumKind,
	{ carrying, switched }: Pick<EntryTally, 'carrying' | 'switched'>,
	fields: readonly PickedField[],
): string | null {
	const counted = (found: number, what: string, lacking: string, fix: string): string | null => {
		if (found === 0) return null;
		return `${countOf(found, kind.name)} ${found === 1 ? 'carries' : 'carry'} ${what}, and this list has no ${lacking}. ${fix}`;
	};
	switch (lacks(fields)) {
		case 'modifiers':
			return counted(carrying, 'modifiers', 'modifier field', 'Add a modifier field to keep them.');
		case 'switched':
			return counted(
				switched,
				'modifiers that apply while on',
				'field that turns them on',
				'Add a toggle and tick "Turns picked modifiers on" to keep them.',
			);
		case null:
			return null;
	}
}

/** What a field takes, after its name: `takes a number`. */
function takesWords(field: PickedField, { group }: PickList): string {
	switch (fieldType(field)) {
		case 'number':
			return 'a number';
		case 'level':
			return field.levels === undefined ? 'one of its levels' : 'one of its names';
		case 'toggle':
			return 'yes or no';
		default:
			return group?.key === field.key ? `a name of at most ${group.limit} characters` : 'one line of text';
	}
}

/**
 * The sentence for a field most of whose values it cannot hold, or null.
 *
 * At half or under the field is right and some of the values are odd, and each says
 * so on its own row.
 */
function misfit(kind: CompendiumKind, field: PickedField, tally: EntryTally, list: PickList): string | null {
	const held = field.from === undefined || !takesEntryValue(field) ? [] : (tally.values.get(field.from) ?? []);
	/** A formula for a maximum needs the sheet, so nothing is said of one here. */
	const blank = (value: EntryValue): boolean => {
		if (isFormulaMaximum(field, value)) return false;
		const { stored, said } = convertPlain(field, value, list.group);
		return stored === null && said !== null;
	};
	let [having, left] = [0, 0];
	for (const { value, entries } of held) {
		having += entries;
		if (blank(value)) left += entries;
	}
	if (left < A_FAULT_OF_THE_LIST || !isWrongField(having - left, having)) return null;
	const affected = left === having ? 'all' : `${grouped(left)} of the`;
	return `${fieldLabel(field)} takes ${takesWords(field, list)}, and ${affected} ${countOf(having, kind.name)} that have one hold something else. It is left blank on those.`;
}

/** Everything wrong for the whole list, and what its rows then need not say. */
export function setupOf(
	tally: EntryTally,
	{ kind }: PickSource,
	list: PickList,
	modifiers: ModifierContext | undefined,
): PickSetup {
	const lines: string[] = [];
	const fields = new Set<string>();
	for (const field of list.fields) {
		const lost = tally.entries < A_FAULT_OF_THE_LIST || !takesEntryValue(field) ? null : missingField(kind, field);
		const said = lost ?? misfit(kind, field, tally, list);
		if (said === null) continue;
		lines.push(said);
		if (lost === null) fields.add(field.key);
	}
	const lacking = lacks(list.fields);
	const affected = lacking === null ? 0 : lacking === 'modifiers' ? tally.carrying : tally.switched;
	const unheld = affected < A_FAULT_OF_THE_LIST ? null : modifiersUnheld(kind, tally, list.fields);
	if (unheld !== null) lines.push(unheld);
	const names = new Set<string>();
	// A modifier that is not written changes no name, and that has been said.
	if (modifiers !== undefined && lacking !== 'modifiers') {
		const missing = new Map<string, number>();
		for (const [target, { entries, always }] of tally.changed) {
			const name = missingName(target, modifiers);
			if (name !== null) missing.set(name, (missing.get(name) ?? 0) + (lacking === null ? entries : always));
		}
		for (const [name, entries] of missing) {
			if (entries < A_FAULT_OF_THE_LIST) continue;
			names.add(name);
			lines.push(`${countOf(entries, kind.name)} change "${name}", which this sheet has no value for, so those modifiers change nothing.`);
		}
	}
	return {
		lines,
		ungrouped: list.groupedBy !== undefined && fields.has(list.groupedBy),
		covered: { fields, modifiers: unheld !== null && lacking === 'modifiers', switched: unheld !== null && lacking === 'switched', names },
	};
}
