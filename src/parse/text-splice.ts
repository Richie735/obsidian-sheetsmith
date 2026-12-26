/*
 * Replacing spans of a text by offset, every other byte kept
 * (`docs/features/character-snapshots.md` § Link rewriting).
 *
 * Pure and knowing nothing of what it replaces: `snapshot-links.ts` finds a
 * note's links through Obsidian's index, and the rule for an entry's text
 * (`safe-text.ts`) what is dangerous in it.
 */

/** One replacement of `text.slice(start, end)`. */
export interface TextEdit {
	start: number;
	end: number;
	replacement: string;
}

/**
 * Apply edits to `text`, whatever order they come in, with offsets into the text
 * as it was. With no edits the input comes back byte for byte. The text is copied
 * once however many edits there are. An edit that starts inside another is left
 * out. The rule for an entry's text reads its result again, so that one gets its
 * turn; `snapshot-links.ts` does not.
 */
export function spliceText(text: string, edits: readonly TextEdit[]): string {
	const out: string[] = [];
	let kept = 0;
	for (const { start, end, replacement } of [...edits].sort((a, b) => a.start - b.start || a.end - b.end)) {
		if (start < kept) continue;
		out.push(text.slice(kept, start), replacement);
		kept = end;
	}
	return out.join('') + text.slice(kept);
}
