/*
 * Which fields of a list a kind of compendium entry fills by itself when it is
 * chosen, and what was left (`docs/features/compendium-editor-layout.md`,
 * **The layout: choosing a kind fills the fields**).
 *
 * **A type fits where a pick converts it as a rule**, so what fills a field by
 * itself never leaves it blank on one entry and not on the next: text in a number
 * is said and not filled. A level and a maximum do take text, which names a level
 * or is a formula, and the picker says so where one value is neither. The
 * conversion is `components/picked-record.ts`'s, and `compendium-match.test.ts`
 * runs this table through it.
 *
 * **What was left is worked out from the layout as it stands**, never remembered
 * from the choice, so it goes once it is no longer true.
 *
 * Pure: a kind, a list's fields and its template go in. Writing what fills them, and drawing
 * the sentences, are `compendium-field.ts`'s.
 */

import type { ColumnType } from '../components/column-types';
import { PickedField } from '../components/picked-record';
import { fieldLabel, fieldType, recordsOwnMax } from '../components/record-fields';
import { sameByName } from '../parse/compendium-id';
import { templateFields } from '../parse/entry-template';
import { series } from '../parse/spelled';
import { CompendiumKind, KindField, KindFieldType } from '../types';
import { typeSaid } from './compendium-kind-costs';

/** What a field that stores a value takes, and what a sentence calls it. */
interface Holds {
	takes: readonly KindFieldType[];
	said: string;
}

/** By type. One that is absent stores nothing a compendium gives, a type this version does not know included. */
const HOLDS: Readonly<Partial<Record<ColumnType, Holds>>> = {
	text: { takes: ['text', 'number', 'toggle', 'list'], said: 'one line of text' },
	number: { takes: ['number'], said: 'a number' },
	level: { takes: ['number', 'text'], said: 'a level' },
	toggle: { takes: ['toggle'], said: 'yes or no' },
};

/** A number each record holds a maximum for, which may be a formula. */
const OWN_MAXIMUM: Holds = { takes: ['number', 'text'], said: 'a number' };

function holdsOf(field: PickedField): Holds | undefined {
	return recordsOwnMax(field) ? OWN_MAXIMUM : HOLDS[fieldType(field)];
}

const fits = (field: PickedField, one: KindField): boolean => holdsOf(field)?.takes.includes(one.type) === true;

/** How a field of the list and one of the kind may share a name, the names a reader sees first. */
const shownAlike = (field: PickedField, one: KindField): boolean => sameByName(fieldLabel(field), one.name);
const WAYS: readonly ((field: PickedField, one: KindField) => boolean)[] = [
	shownAlike,
	(field, one) => [fieldLabel(field), field.key].some((name) => sameByName(name, one.name) || sameByName(name, one.id)),
];

/** The list's fields nothing fills yet, and the kind's that fill nothing. */
function unused(kind: CompendiumKind, fields: readonly PickedField[]): { open: PickedField[]; free: KindField[] } {
	const filling = fields.filter((field) => holdsOf(field) !== undefined);
	const used = new Set(filling.map(({ from }) => from));
	return {
		open: filling.filter(({ from }) => from === undefined || from === ''),
		free: kind.fields.filter(({ id }) => !used.has(id)),
	};
}

/** What choosing `kind` fills: each empty field with a namesake that fits, and what goes in its `from`. */
export function fieldsFilled(
	kind: CompendiumKind,
	fields: readonly PickedField[],
): ReadonlyMap<PickedField, string> {
	const { open, free } = unused(kind, fields);
	const filled = new Map<PickedField, string>();
	const taken = new Set<KindField>();
	for (const same of WAYS) {
		for (const field of open) {
			if (filled.has(field)) continue;
			const found = free.find((one) => !taken.has(one) && fits(field, one) && same(field, one));
			if (found === undefined) continue;
			filled.set(field, found.id);
			taken.add(found);
		}
	}
	return filled;
}

/** The unused field of the kind that shares this one's name and does not fit it, where none that shares it does. */
function misfitOf(field: PickedField, free: readonly KindField[]): KindField | undefined {
	const namesakes = WAYS.flatMap((same) => free.filter((one) => same(field, one)));
	return namesakes.some((one) => fits(field, one)) ? undefined : namesakes[0];
}

/** Whether picked modifiers wait for this toggle, which a player turns on by hand and no entry sets. */
const isSwitch = (field: PickedField): boolean => field.whileOn === true && fieldType(field) === 'toggle';

/**
 * What of a list and its kind is not matched, a line each, or none where the list
 * is finished.
 *
 * **Only what is left to do is named.** A long text goes into the record's text,
 * and so does what `template` names, so neither is left over. A switch is not
 * waiting to be filled. A field choosing the kind again would fill, one added
 * later most often, has a line of its own saying where to fill it, by the match
 * that would (`fieldsFilled`). A type that does not fit is always explained.
 */
export function unmatchedSaid(
	kind: CompendiumKind,
	fields: readonly PickedField[],
	/** **Text of a picked record**, blank where the list has none. */
	template: string,
): readonly string[] {
	const { open, free } = unused(kind, fields);
	const fillable = fieldsFilled(kind, fields);
	const misfits = new Map<PickedField, KindField>();
	for (const field of open) {
		const one = fillable.has(field) ? undefined : misfitOf(field, free);
		if (one !== undefined) misfits.set(field, one);
	}
	const blank = open.filter((field) => !fillable.has(field) && !misfits.has(field) && !isSwitch(field));
	const elsewhere = new Set([...fillable.values(), ...templateFields(template)]);
	// One known by another name in the reason is named here, or it is nowhere.
	const said = new Set([...misfits].filter(([field, one]) => shownAlike(field, one)).map(([, one]) => one));
	const left = free.filter((one) => one.type !== 'prose' && !elsewhere.has(one.id) && !said.has(one));
	const line = [
		...(blank.length === 0 ? [] : [`Not filled: ${series(blank.map(fieldLabel))}.`]),
		...(left.length === 0 ? [] : [`${kind.name} also has ${series(left.map(({ name }) => name))}, which no field here takes.`]),
	].join(' ');
	return [
		...(fillable.size === 0
			? []
			: [`${series([...fillable.keys()].map(fieldLabel))} can be filled from ${kind.name}, under "Filled from".`]),
		...(line === '' ? [] : [line]),
		...[...misfits].map(
			([field, one]) =>
				`${fieldLabel(field)} is not filled, since ${kind.name} holds ${typeSaid(one.type)} there and this field is ${holdsOf(field)?.said ?? ''}.`,
		),
	];
}
