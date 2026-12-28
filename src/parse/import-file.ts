/*
 * What a file the user chose to import holds, or the sentence that says why it
 * cannot be (`docs/features/compendium-import.md`, **What stops an import**).
 *
 * Decided by what the file holds and not by its name, but for one: the ending that
 * only a file of this plugin's own has, which may be one that cannot be read and is
 * still to be mended in its game's folder and not imported. Whatever a
 * hostile one does to the reading, a list a million deep among it, comes out as one
 * of these sentences.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { isCompendiumId, withoutMark } from './compendium';
import { isJsonObject, JsonObject } from './compendium-edit';
import { isSheetbook } from './compendium-file';
import { findLists, Lists } from './import-lists';
import { lineAt, syntaxErrorOffset } from './json-position';
import { spellingOf } from './json-spelling';
import type { Spelling } from './json-splice';
import { decodeUtf8 } from './utf8';

/** A file that lists were found in. */
export interface ChosenFile {
	/** Its name, with its ending. */
	name: string;
	root: unknown;
	/** How its numbers are spelled. */
	spelled: Spelling | undefined;
	lists: Lists & { state: 'found' };
}

export type ChosenRead = { ok: true; file: ChosenFile } | { ok: false; said: string };

/** The largest file read, in megabytes. */
const LARGEST = 50;
const MEGABYTE = 1024 * 1024;

/** Whether a root is a book's or a game's file of this plugin's own. */
function isOurs(root: JsonObject): boolean {
	const named = (key: string): boolean => {
		const held = Object.hasOwn(root, key) ? root[key] : undefined;
		return isJsonObject(held) && typeof held.id === 'string' && isCompendiumId(held.id.trim());
	};
	return (named('book') && Array.isArray(root.entries)) || (named('system') && Array.isArray(root.kinds));
}

/** Why a file this large is not read, or null where it is not too large. */
export function tooLarge(name: string, size: number): string | null {
	return size > LARGEST * MEGABYTE ? `${name} is ${Math.ceil(size / MEGABYTE)} MB. Sheetsmith can import up to ${LARGEST} MB.` : null;
}

const oursSaid = (name: string, folder: string): string =>
	`${name} is already a Sheetsmith file. Put it in its game's folder in "${folder}", and it is read as it is.`;

/** Why a file is not read, or null where its bytes are to be. `folder` is the compendium folder, as the settings name it. */
export function notRead(name: string, size: number, folder: string): string | null {
	return isSheetbook(name) ? oursSaid(name, folder) : tooLarge(name, size);
}

/** Read the bytes of a chosen file. `folder` is the compendium folder, as the settings name it. */
export function readChosen(name: string, bytes: Uint8Array, folder: string): ChosenRead {
	const refuse = (said: string): ChosenRead => ({ ok: false, said: `${name} ${said}` });
	const unread = notRead(name, bytes.length, folder);
	if (unread !== null) return { ok: false, said: unread };
	const decoded = decodeUtf8(bytes);
	if (!decoded.ok) return refuse(`is not saved as UTF-8 text (line ${decoded.line}). Save it as UTF-8 in a text editor, then choose it again.`);
	const text = withoutMark(decoded.text);
	if (text.trim() === '') return refuse('is empty. Choose another file.');
	try {
		let root: unknown;
		try {
			root = JSON.parse(text);
		} catch (error) {
			if (error instanceof RangeError) throw error;
			const offset = syntaxErrorOffset(text);
			const where = offset === null ? '' : ` at line ${lineAt(text, offset)}`;
			return refuse(`is not valid JSON${where}. Ask whoever made it for another copy, or fix it there.`);
		}
		if (isJsonObject(root) && isOurs(root)) {
			return { ok: false, said: oursSaid(name, folder) };
		}
		const spelled = spellingOf(text);
		const lists = findLists(root, spelled);
		if (lists.state === 'found') return { ok: true, file: { name, root, spelled, lists } };
		return refuse(
			lists.state === 'one'
				? 'holds one entry, not a list. Sheetsmith can import a file that holds a list of them. Look for one from the same source.'
				: 'is not a list of entries, or keeps them in a way Sheetsmith cannot read. Sheetsmith can import a file where most of what it holds is one or more lists. Look for another file from the same source, such as one for spells or items only. Nothing was written.',
		);
	} catch (error) {
		if (error instanceof RangeError) return refuse('is nested too deeply to be read. Look for another file from the same source.');
		throw error;
	}
}
