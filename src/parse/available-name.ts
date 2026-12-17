/*
 * A free name for a note the plugin is about to write: `name`, then `name 1`,
 * `name 2` …, the first one the vault does not already hold.
 *
 * One numbering for every file kind the plugin writes a fresh copy of: a new
 * character (`characters.ts`) and a snapshot (`snapshots.ts`).
 *
 * **What counts as taken is anything at the path, file or folder**
 * (`getAbstractFileByPath`), since `vault.create` refuses either. It is written
 * once, in `availablePath`, because the two callers each spelled it and one
 * drifted to `getFileByPath`, which calls a name free where a folder already
 * holds it, so the write then failed. The vault is passed in by the one member
 * read, so this module still imports nothing from `obsidian`.
 */

/** The one vault lookup the taken check reads: anything at a path, or null. */
export interface PathLookup {
	getAbstractFileByPath(path: string): unknown;
}

/** The first of `name`, `name 1`, `name 2` … that `taken` does not hold. */
export function availableName(name: string, taken: (candidate: string) => boolean): string {
	let candidate = name;
	for (let n = 1; taken(candidate); n++) candidate = `${name} ${n}`;
	return candidate;
}

/**
 * The first free path for `name`, as `join` spells a name into a path:
 * taken where the vault holds anything there, file or folder. `join` must
 * normalise, so the path checked is the path `create` will write.
 */
export function availablePath(name: string, join: (candidate: string) => string, vault: PathLookup): string {
	return join(availableName(name, (candidate) => vault.getAbstractFileByPath(join(candidate)) !== null));
}
