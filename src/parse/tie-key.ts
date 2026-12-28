/*
 * What two spellings of one name in a compendium share: an id, a tie, or the name
 * of a file (`compendium-file.ts`). Its own module since the parser and what it
 * asks about files both fold one.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

/**
 * What two spellings of one id or tie share. Case is folded because a line in a
 * note may be retyped by hand, and an accent composed or decomposed by a sync is
 * the same letter.
 */
export function tieKey(text: string): string {
	return text.normalize('NFC').toLowerCase();
}
