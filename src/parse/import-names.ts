/*
 * What an import calls its book and its kind until the user says otherwise
 * (`docs/features/compendium-import.md`, **The page**).
 *
 * Guesses, out of the file's name and the key its list is under. Each lands in a
 * field the user can type over, so a wrong one costs a word and never an entry.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { idFromName } from './compendium-id';
import { capital, Steps } from './import-value';

/** Keys that say a list is there, and not of what. */
const PLAIN = ['data', 'results', 'result', 'records', 'rows', 'list', 'values', 'content', 'contents'];

/** Words that are their own plural. */
const UNCHANGED = ['species', 'series'];

/** A book's id is cut here, since it names its file. */
const LONGEST_ID = 100;

/** A name as words, its own capitals kept: `emberfall-spells` is "emberfall spells". */
function spaced(name: string): string {
	return name.replace(/[-_\s]+/g, ' ').trim();
}

function withoutEnding(file: string): string {
	return file.replace(/\.[^.]*$/, '');
}

/** One of a plural, as English mostly makes one. */
export function singular(word: string): string {
	if (UNCHANGED.includes(word.toLowerCase())) return word;
	if (/[^aeiou]ies$/i.test(word)) return `${word.slice(0, -3)}y`;
	if (/(?:ss|x|ch|sh)es$/i.test(word)) return word.slice(0, -2);
	return /[^s]s$/i.test(word) ? word.slice(0, -1) : word;
}

/** The new book's name: the file's, and which list it was where the file has several. */
export function bookNameFor(file: string, list: Steps, several: boolean): string {
	const words = [spaced(withoutEnding(file)), ...(several ? [spaced(list.at(-1) ?? '')] : [])].filter((one) => one !== '');
	return capital(words.join(' '));
}

/** The new kind's name: one of what the list's key says, or the last word of the file's name. */
export function kindNameFor(file: string, list: Steps): string {
	const key = spaced((list.at(-1) ?? '').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2'));
	const word = spaced(withoutEnding(file))
		.split(' ')
		.filter((one) => /\p{L}/u.test(one))
		.at(-1);
	const said = key === '' || PLAIN.includes(key.toLowerCase()) ? (word ?? '') : key;
	return capital(singular(said).replace(/\p{Lu}\p{Ll}+/gu, (one) => one.toLowerCase()));
}

/** The id a new book of this name would have, short enough for a file's name. */
export function bookIdFor(name: string): string {
	return [...idFromName(name, 'book')].slice(0, LONGEST_ID).join('').replace(/-+$/, '');
}
