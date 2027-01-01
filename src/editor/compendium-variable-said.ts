/*
 * What is said of a variable: who uses it, who else lists it, what deleting it comes
 * to, and what may use it that could not be read
 * (`docs/features/compendium-variables.md`, **A variable's page**).
 *
 * All of it is of the files as they are now. No entry is ever changed with a variable,
 * so each sentence says that the entries stay as they are.
 */

import { EntryDraft } from '../compendium-drafts';
import { CompendiumEntry, CompendiumSystem, kindIn, readModifiers, tieKey } from '../parse/compendium';
import { sameName } from '../parse/compendium-file';
import { withTyped } from '../parse/compendium-typed';
import { countsUnder, namesUsed, Unknown, unlistedWithout, usesIn } from '../parse/compendium-variable-uses';
import { NAMED, VariablePlace } from '../parse/compendium-variables';
import { capital } from '../parse/import-value';
import { firstFew, series } from '../parse/spelled';
import { countOf } from '../ui/noun-in-sentence';
import { draftName } from './compendium-unsaved';

/** `9 entries`, `1 entry` or `Not used`. */
export function usedBySaid(count: number): string {
	return count === 0 ? 'Not used' : countOf(count, 'entry');
}

export function entriesUsing(system: CompendiumSystem, id: string): readonly CompendiumEntry[] {
	return usesIn(system).by.get(id) ?? [];
}

/** Why its spelling cannot change, with who uses it. */
export function inUseSaid(using: readonly CompendiumEntry[]): string {
	const one = using.length === 1;
	return `${countOf(using.length, 'entry')} ${one ? 'uses' : 'use'} this spelling, so it cannot change: ${firstFew(using.map(({ name }) => name), NAMED)}.`;
}

/** The others that list a spelling, in the order they are read, by the place of the one asked about. */
function othersOf(system: CompendiumSystem, { id, file }: Pick<VariablePlace, 'id' | 'file'>): readonly VariablePlace[] {
	const all = system.listed.filter((one) => one.id === id);
	const own = all.findIndex((one) => sameName(one.file, file));
	return all.filter((_, at) => at !== own);
}

const bookNamed = ({ name, books }: CompendiumSystem, book: string | null): string =>
	book === null ? name : (books.find(({ id }) => tieKey(id) === tieKey(book))?.name ?? book);

/** What another place is called beside this one: its book, or its file where that is of the same book. */
function placeNamed(system: CompendiumSystem, other: VariablePlace, own: Pick<VariablePlace, 'book'>): string {
	const same = other.book !== null && own.book !== null && tieKey(other.book) === tieKey(own.book);
	return same ? other.file : bookNamed(system, other.book);
}

/** Who else lists the spelling, or null where nobody does. Two inside one file are told in **Problems**. */
export function alsoListedSaid(system: CompendiumSystem, own: Pick<VariablePlace, 'id' | 'file' | 'book'>): string | null {
	const others = othersOf(system, own).filter(({ file }) => !sameName(file, own.file));
	if (others.length === 0) return null;
	const names = [...new Set(others.map((one) => placeNamed(system, one, own)))];
	const who = `${firstFew(names, names.length > NAMED ? 2 : NAMED)} ${names.length === 1 ? 'lists' : 'list'} it too.`;
	const used = system.variables.find(({ id }) => id === own.id);
	return used === undefined || sameName(used.file, own.file) ? `${who} This one is used.` : `${who} The one in ${placeNamed(system, used, own)} is used.`;
}

/** Which one is used once this one is gone, or null where nobody else lists it. */
function usedInstead(system: CompendiumSystem, own: Pick<VariablePlace, 'id' | 'file' | 'book'>): string | null {
	const [next] = othersOf(system, own);
	if (next === undefined) return null;
	return sameName(next.file, own.file) ? `the other one in ${next.file}` : `the one in ${placeNamed(system, next, own)}`;
}

/** What deleting it comes to, beside the button. */
export function deletingSaid(system: CompendiumSystem, own: Pick<VariablePlace, 'id' | 'file' | 'book'>): string {
	const { length } = entriesUsing(system, own.id);
	const next = usedInstead(system, own);
	if (length === 0) return next === null ? 'No entry uses it.' : `${capital(next)} is used instead.`;
	const keep = length === 1 ? '1 entry uses it. It keeps working' : `${countOf(length, 'entry')} use it. They keep working`;
	if (next !== null) return `${keep}, and ${next} is used instead.`;
	const left = unlistedWithout(system, own.id);
	if (left.length === 0) return `${keep}.`;
	return `${keep}, and ${series(left)} ${left.length === 1 ? 'is shown as a name that is' : 'are shown as names that are'} not listed.`;
}

/** That it was deleted, where another one is used from then on, or null. */
export function deletedSaid(system: CompendiumSystem, own: Pick<VariablePlace, 'id' | 'file' | 'book'>, name: string): string | null {
	const next = usedInstead(system, own);
	return next === null ? null : `Deleted ${name}. ${capital(next)} is used now.`;
}

/** What could not be read and so may use a spelling, a sentence for each kind of thing. */
export function unknownSaid(system: CompendiumSystem, id: string): readonly string[] {
	const { unknown } = usesIn(system);
	const of = (what: Unknown['what']): readonly Unknown[] => unknown.filter((one) => one.what === what);
	const where = ({ entry, file }: Unknown): string => `${entry ?? ''} in ${file}`;
	const files = of('file');
	const entries = of('entry');
	const modifiers = of('modifier');
	return [
		...(files.length === 0 ? [] : [`${firstFew(files.map(({ file }) => file), NAMED)} could not be read, so entries in ${files.length === 1 ? 'it' : 'them'} may use ${id}. They would not change.`]),
		...(entries.length === 0 ? [] : [`${firstFew(entries.map(where), NAMED)} could not be read, so ${mayUse(entries, id)}`]),
		...(modifiers.length === 0 ? [] : [`${modifiers.length === 1 ? 'A modifier' : 'Modifiers'} of ${firstFew(modifiers.map(where), NAMED)} could not be read, so ${mayUse(modifiers, id)}`]),
	];
}

const mayUse = ({ length }: readonly unknown[], id: string): string => (length === 1 ? `it may use ${id}. It would not change.` : `they may use ${id}. They would not change.`);

/** Which entries with text that is not saved use a spelling there, or null. It is no entry yet, so it is counted nowhere. */
export function unsavedUseSaid(system: CompendiumSystem, drafts: readonly EntryDraft[], id: string): string | null {
	const listed = new Set([id, ...system.variables.map((one) => one.id)]);
	const using = drafts.filter(({ id: saved, base, typed }) => {
		if (typed.modifiers === undefined && saved !== null) return false;
		const modifiers = readModifiers(withTyped(base, typed).modifiers, () => undefined);
		return modifiers.some(({ effect }) => {
			const { values, conditions } = namesUsed(effect);
			return [...values, ...conditions].some((name) => countsUnder(name, listed) === id);
		});
	});
	if (using.length === 0) return null;
	return `Unsaved text in ${firstFew(using.map((draft) => draftName(draft, kindIn(system, draft.kind)?.name ?? draft.kind)), NAMED)} uses ${id}.`;
}

/** The other variables that go by a name as well, or null where none does. It is allowed. */
export function sharedSaid(system: CompendiumSystem, own: string | null, words: readonly string[]): string | null {
	const others = system.variables.filter(({ id }) => id !== own);
	const said = words.flatMap((word) => {
		const same = (text: string): boolean => text.toLowerCase() === word.toLowerCase();
		const other = word === '' ? undefined : others.find(({ name, also }) => same(name) || also.some(same));
		if (other === undefined) return [];
		return [same(other.name) ? `${other.id} is called ${other.name} too. Both are offered.` : `${other.name} is also called ${other.also.find(same) ?? word}. Both are offered.`];
	});
	return said.length === 0 ? null : said.join(' ');
}
