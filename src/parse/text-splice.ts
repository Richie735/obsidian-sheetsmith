/*
 * Replacing spans of a text by offset, every other byte kept
 * (`docs/features/character-snapshots.md` § Link rewriting).
 *
 * Pure and knowing nothing of links: the caller, `snapshot-links.ts`, finds the
 * spans through Obsidian's index and hands them here. On its own because a
 * splice is not a snapshot's format, which `snapshot.ts` is.
 */

/** One replacement of `text.slice(start, end)`. */
export interface TextEdit {
	start: number;
	end: number;
	replacement: string;
}

/**
 * Apply edits to `text` from the last offset to the first, so an earlier
 * offset stays valid whatever a later replacement's length. With no edits the
 * input comes back byte for byte. Edits are not expected to overlap; the
 * caller's edits are the cache's link spans, which never do.
 */
export function spliceText(text: string, edits: readonly TextEdit[]): string {
	let out = text;
	for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
		out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
	}
	return out;
}
