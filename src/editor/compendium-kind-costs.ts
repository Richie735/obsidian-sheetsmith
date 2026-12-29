/*
 * What a change to a kind costs the entries that use it, said before Save
 * (`docs/features/compendium-entry-editor.md`, **Q2**).
 *
 * Counted over every entry of the kind, those that are replaced included, as the
 * files are now. Nothing is ever converted or removed from an entry, so what is
 * said is what will no longer be shown.
 */

import { CompendiumSystem, kindIn, placesOf } from '../parse/compendium';
import { sameName } from '../parse/compendium-file';
import { entriesHolding, entriesOfKind, entriesUnfit, HeldField } from '../parse/compendium-typed-kind';
import { series } from '../parse/spelled';
import { KindField, KindFieldType } from '../types';

/** What each type is, in a sentence. */
export const TYPE_SAID: Readonly<Record<KindFieldType, string>> = {
	text: 'text',
	number: 'a number',
	toggle: 'yes or no',
	list: 'a list of texts',
	prose: 'text',
};

/** The same where a long text is to be told from a short one. */
export const typeSaid = (type: KindFieldType): string => (type === 'prose' ? 'long text' : TYPE_SAID[type]);

/** A name with the article a sentence needs before it. */
const one = (name: string): string => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/** The files besides `file` that declare a field of a kind, or the kind where no field is named. */
function othersWith(system: CompendiumSystem, kind: string, file: string, field?: string): readonly string[] {
	return placesOf(system, kind)
		.filter((place) => !sameName(place.file, file) && (field === undefined || place.fields.some(({ id }) => id === field)))
		.map((place) => place.file);
}

const has = (files: readonly string[]): string => `${series(files)} ${files.length === 1 ? 'has' : 'have'}`;

/** What removing a field from `file` costs. */
export function removalCost(system: CompendiumSystem, kind: string, file: string, field: Pick<KindField, 'id' | 'name' | 'type'>): string {
	const others = othersWith(system, kind, file, field.id);
	if (others.length > 0) return `${field.name} stays, since ${has(others)} it too.`;
	return `${entriesCost(system, kind, field)} ${blankFrom('it')}`;
}

/** What becomes of the values entries hold in a field that goes. */
function entriesCost(system: CompendiumSystem, kind: string, field: Pick<KindField, 'id' | 'name' | 'type'>): string {
	const count = entriesHolding(system, kind, field);
	if (count === 0) return `No entry holds ${one(field.name)}.`;
	const stays = count === 1 ? '1 entry holds' : `${count} entries hold`;
	return `${stays} ${one(field.name)}. It stays in ${count === 1 ? 'its file' : 'their files'} and is no longer shown.`;
}

const blankFrom = (what: string): string => `A layout that fills a field from ${what} leaves that field blank.`;

/** What giving a field another type costs, or null where every value fits it. */
export function retypeCost(system: CompendiumSystem, kind: string, field: Pick<KindField, 'id' | 'name'>, type: KindFieldType): string | null {
	const count = entriesUnfit(system, kind, field.id, type);
	if (count === 0) return null;
	const held = count === 1 ? '1 entry holds' : `${count} entries hold`;
	return `${held} ${one(field.name)} that is not ${TYPE_SAID[type]}. ${count === 1 ? 'It' : 'Each'} reads as blank until it is saved again.`;
}

/**
 * What deleting one file's part of a kind costs. Where another file declares the
 * kind too it stays, and only the fields that no other has go.
 */
export function deletingCost(system: CompendiumSystem, kind: string, file: string, fields: readonly HeldField[]): string {
	const others = othersWith(system, kind, file);
	if (others.length > 0) {
		const going = fields.filter(({ id }) => othersWith(system, kind, file, id).length === 0);
		return [
			`${kindIn(system, kind)?.name ?? kind} stays, since ${has(others)} it too.`,
			...going.map((field) => entriesCost(system, kind, field)),
			// Once for all of them, and none where nothing goes.
			...(going.length === 0 ? [] : [blankFrom(going.length === 1 ? 'it' : 'one of these')]),
		].join(' ');
	}
	const count = entriesOfKind(system, kind);
	if (count === 0) return 'No entry is of this kind.';
	const stays = count === 1
		? '1 entry is of this kind. It stays in its file and is no longer listed.'
		: `${count} entries are of this kind. They stay in their files and are no longer listed.`;
	return `${stays} Characters who picked one keep it.`;
}
