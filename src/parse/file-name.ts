/*
 * A name a user typed, as part of a file's or a folder's name on any platform.
 *
 * Three consumers: a snapshot's label (`snapshot-name.ts`), a new game's folder
 * (`compendium-kind-writer.ts`), and which folder of a game is the original
 * (`compendium-folder.ts`). Shared because which characters Obsidian and the platforms
 * refuse is one fact.
 *
 * **The last one matches folders that exist already.** One made under an older rule here
 * would no longer be known by its game's name, so a copy of it could open instead.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

/** A name is cut here, so a long one never makes a path a platform refuses. */
const MAX_LENGTH = 100;

/** Characters a file name or a link cannot carry: the platform's, and `# ^ [ ]`, which links read. */
const REFUSED = /[\\/:*?"<>|#^[\]]/g;

/** Every refused character a space, runs of spaces collapsed, the ends trimmed, and cut at 100 characters. */
export function fileNamePart(name: string): string {
	const cleaned = name.replace(REFUSED, ' ').replace(/ {2,}/g, ' ').trim();
	return [...cleaned].slice(0, MAX_LENGTH).join('').trim();
}

/** A folder named for something, or nothing where the name leaves none. A dot at the start would hide it from the app, and one at the end is dropped by some disks. */
export function folderNameOf(name: string): string {
	return fileNamePart(name.replace(/\s+/g, ' ')).replace(/^[.\s]+|[.\s]+$/g, '');
}
