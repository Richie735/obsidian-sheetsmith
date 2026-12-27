/*
 * Files somebody else made, all of them invented, as an import finds them: for
 * the tests and the harness views of an import. The vault fixture is built out of
 * the same lists (`vault-check/compendium-import-fixture.mjs`).
 */

import { ChosenFile, readChosen } from '../parse/import-file';
import type { FoundList } from '../parse/import-lists';
import lists from './fixtures/emberfall-import.json';

/** A file's text, laid out as most are, with a price spelled `2.50`. */
export function textOf(value: unknown): string {
	return `${JSON.stringify(value, null, 2).replace(/"price": 2\.5(?=,)/g, '"price": 2.50')}\n`;
}

/** Twelve spells. */
export const SPELLS: readonly Record<string, unknown>[] = lists.first;
/** A newer copy: one new, one gone, three changed, and some with a mishap. */
export const SPELLS_NEXT: readonly Record<string, unknown>[] = lists.next;
/** The same twelve in another layout. */
export const SPELLS_EDITION: readonly Record<string, unknown>[] = lists.edition;
/** Three lists of different kinds. */
export const SEVERAL: Readonly<Record<string, unknown>> = lists.all;
/** Entries under their ids, and one list of authors. */
export const TREE: Readonly<Record<string, unknown>> = lists.tree;

export const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/** What a file of this name and content is read as. */
export function chosen(value: unknown, name = 'emberfall-spells.json'): ChosenFile {
	const read = readChosen(name, bytesOf(typeof value === 'string' ? value : textOf(value)), 'Sheetsmith compendiums');
	if (!read.ok) throw new Error(read.said);
	return read.file;
}

/** The one list of such a file. */
export function listOf(value: unknown): FoundList {
	const [list] = chosen(value).lists.lists;
	if (list === undefined) throw new Error('no list');
	return list;
}
