/*
 * What a compendium file that somebody selects comes to: a game, a book of one, or
 * why it is neither (`docs/features/compendium-file-type.md`, **Q2**).
 *
 * The reasons are the ones the problems list gives. Nothing here decides which file
 * is used or whether one can be read: `compendiums.ts` has done both, and this finds
 * what it said of one path.
 */

import type { App } from 'obsidian';
import type { Compendiums } from './compendiums';
import { problemText, tieKey } from './parse/compendium';
import { COMPENDIUM_EXTENSION, isCompendiumFile, isSystemFile, JSON_EXTENSION } from './parse/compendium-file';

export type FilePlace =
	/** The game's own file, or a book's where the game has no kinds to show it by. */
	| { is: 'game'; game: string }
	/** A book's file, and the kind to show of it: the first of the game's that it has an entry of, or the first there is. */
	| { is: 'book'; game: string; book: string; kind: string }
	/**
	 * Not used. `game` is the one whose folder it is in, or null. `shown` is as much
	 * of its path as tells it from others: inside its game's folder, else inside the
	 * compendium folder, else all of it.
	 */
	| { is: 'unused'; game: string | null; shown: string; said: readonly string[] };

const GONE = 'This file is no longer in the vault.';
/** In a game's folder, so only its name is wrong. */
const OTHER_ENDING = `Sheetsmith does not read this file, because its name does not end in .${COMPENDIUM_EXTENSION} or .${JSON_EXTENSION}. If it is a compendium file, rename it to end in .${COMPENDIUM_EXTENSION}.`;
const TO_FIX = 'Use a text editor. Sheetsmith does not change a file it cannot read.';

/** A game's own file has no game's folder to go into: the one it is in is that. */
const notInGame = (folder: string, path: string): string =>
	`Sheetsmith does not read this file, because it is not in a game's folder in "${folder}". ${
		isSystemFile(path.slice(path.lastIndexOf('/') + 1)) ? "Put it in a folder of its own there, with the game's books." : "Move it into its game's folder there."
	}`;

export async function placeOfFile(app: App, compendiums: Compendiums, path: string): Promise<FilePlace> {
	const root = compendiums.folder;
	const folder = compendiums.gameFolderOf(path);
	const outside = path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;
	const inside = folder === null ? outside : path.slice(folder.length + 1);
	const unused = (shown: string, ...said: string[]): FilePlace => ({ is: 'unused', game: null, shown, said });
	if (app.vault.getFileByPath(path) === null) return unused(inside, GONE);
	if (folder === null) return unused(outside, notInGame(root, path));
	if (!isCompendiumFile(path)) return unused(inside, OTHER_ENDING);

	const { systems, problems, unread } = await compendiums.list();
	const listed = systems.find((one) => one.folder === folder);
	const opened = listed === undefined ? null : await compendiums.openAt(listed.id);
	if (opened === null) {
		const own = problems.find(({ file }) => file === outside);
		if (own !== undefined) return unused(outside, own.said, ...(unread.some(({ file }) => file === outside) ? [TO_FIX] : []));
		const name = folder.slice(root.length + 1);
		// The folder's own reason names another file than this one, so that is said with it.
		const its = problems.find(({ file }) => file === name || (file.startsWith(`${name}/`) && isSystemFile(file.slice(name.length + 1))));
		return unused(outside, its === undefined ? notInGame(root, path) : problemText(its));
	}

	const { system } = opened;
	if (inside === system.file) return { is: 'game', game: system.id };
	const file = system.files.find((one) => one.file === inside);
	if (file !== undefined) {
		const prefix = `${tieKey(file.book)}/`;
		const its = system.entries.filter(({ tie }) => tieKey(tie).startsWith(prefix));
		const kind = system.kinds.find(({ id }) => its.some((entry) => entry.kind === id)) ?? system.kinds[0];
		return kind === undefined ? { is: 'game', game: system.id } : { is: 'book', game: system.id, book: file.book, kind: kind.id };
	}
	const said = system.problems.filter((one) => one.file === inside && one.entry === undefined).map((one) => one.said);
	return {
		is: 'unused',
		game: system.id,
		shown: inside,
		said: [...(said.length === 0 ? [notInGame(root, path)] : said), ...(system.unread.some((one) => one.file === inside) ? [TO_FIX] : [])],
	};
}
