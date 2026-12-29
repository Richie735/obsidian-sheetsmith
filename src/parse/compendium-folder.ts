/*
 * Which of the folders that hold one game is the original, and which are copies of
 * it (`docs/features/compendium-file-type.md`, **Q7**).
 *
 * **A game's folder is named for the game, and its id is made from the same name**
 * (`compendium-kind-writer.ts` `create`). The id never changes, while the game can be
 * given another name, so the folder that the id was made from is the original, whatever
 * another one is called. `Backup` comes before `Emberfall` by path, and says nothing of
 * the game that is in it.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { UnreadFile } from './compendium';
import { addedTo } from './compendium-file';
import { beforeFreed, sameByName } from './compendium-id';
import { isGame, mayHold } from './compendium-unread';
import { folderNameOf } from './file-name';
import { tieKey } from './tie-key';

/** A folder whose own file declares a game. */
export interface DeclaringFolder {
	/** What the folder is called, in the compendium folder. */
	called: string;
	/** The game's id and name, as the folder's own file says them. */
	id: string;
	name: string;
}

/** What becomes of such a folder: it is the one that opens, or it is left out for another. */
export type FolderUse<T> =
	| { is: 'used' }
	/** Another folder of the game is used. */
	| { is: 'left'; by: T }
	/** It may be a copy of a folder whose own file cannot be read. */
	| { is: 'held'; by: UnreadFile };

/**
 * How little a folder's name says that it is the original of a game, the lowest saying
 * the most: 0 where it is named for the game's id and for its name, 1 for its id, 2 for
 * its name, and 3 for neither. `name` is null where the game's folders say different ones.
 *
 * **Where the game's name makes the id, it says what the folder was called.** With the id
 * `emberfall-2` and the name "Emberfall", that is `Emberfall`, and the 2 of `Emberfall 2`
 * is a copy's. Where the game has another name since, either may be the folder.
 *
 * One that starts with a sign makes the same id: `_Emberfall` may be a backup, while
 * `🔥 Emberfall` may be the folder the id was made from. So it is 2, and only where the
 * name does not make the id without that sign.
 *
 * Any other number at the end says nothing. `Emberfall 1` is a copy, or a backup that was
 * gone back to and is the game now, and `rankIn` of a book's files does not go for folders.
 */
function rankOf(called: string, id: string, name: string | null): 0 | 1 | 2 | 3 {
	const ids = [id, beforeFreed(id)];
	const byName = name === null ? [] : ids.filter((one) => sameByName(name, one));
	const forId = (byName.length > 0 ? byName : ids).some((one) => sameByName(called, one));
	const forName = name !== null && tieKey(called) === tieKey(folderNameOf(name));
	if (forId && forName) return 0;
	if (forId && /^[\p{L}\p{N}]/u.test(called)) return 1;
	return forName || (forId && byName.length === 0) ? 2 : 3;
}

/**
 * What becomes of each folder that declares a game. `folders` and `unread` are by path,
 * and two folders of one rank stay so: nothing in them says which came first.
 *
 * A name counts only where every folder of the game says it. A copy can be given another
 * one in its file as well as in the file explorer, and is then named for it.
 *
 * A folder that may be a copy of one that cannot be read does not open in its place.
 * What was saved in it would be gone once the original was fixed.
 */
export function usesOf<T extends DeclaringFolder>(folders: readonly T[], unread: readonly UnreadFile[]): ReadonlyMap<T, FolderUse<T>> {
	const games = new Map<string, [T, ...T[]]>();
	for (const folder of folders) {
		const its = games.get(tieKey(folder.id));
		if (its === undefined) games.set(tieKey(folder.id), [folder]);
		else its.push(folder);
	}
	const uses = new Map<T, FolderUse<T>>();
	for (const its of games.values()) {
		const [{ id, name: said }] = its;
		const name = its.every((one) => tieKey(one.name) === tieKey(said)) ? said : null;
		const ranked = its.map((folder) => ({ folder, rank: rankOf(folder.called, id, name) })).sort((one, other) => one.rank - other.rank);
		let used: T | undefined;
		for (const { folder, rank } of ranked) {
			if (used !== undefined) {
				uses.set(folder, { is: 'left', by: used });
				continue;
			}
			const broken = unread.find(({ file, text }) => {
				const called = file.slice(0, file.lastIndexOf('/'));
				// The name of a numbered copy says whose it is. Of any other, the text has to say it is the same game.
				return addedTo(folder.called, called) === 'number' ? mayHold(text, id) : rankOf(called, id, name) < rank && isGame(text, id);
			});
			if (broken === undefined) used = folder;
			uses.set(folder, broken === undefined ? { is: 'used' } : { is: 'held', by: broken });
		}
	}
	return uses;
}
