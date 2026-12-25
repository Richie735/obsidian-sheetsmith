/*
 * What a snapshot note is called (`docs/features/character-snapshots.md` §
 * Where it goes and what it is called): `<character> - <label>.md`.
 *
 * **Only the filename is lossy.** The label is kept exactly as typed in the
 * note's frontmatter; here it loses every character Obsidian refuses in a file
 * name or a link breaks on, so the file can be created on every platform and
 * linked to without escaping.
 *
 * Beside `parse/snapshot.ts` and pure for its reason (Constraint 5): which names
 * are taken is a question the caller answers from the vault.
 */

import { fileNamePart } from './file-name';
import { takenStamp } from './snapshot';

/**
 * The label as a file name part (`file-name.ts`). Where nothing
 * is left, the time taken (`YYYY-MM-DD HHmm`) stands in, so a label made only
 * of refused characters still names a file.
 */
export function snapshotLabelPart(label: string, taken: Date): string {
	const cut = fileNamePart(label);
	if (cut !== '') return cut;
	return takenStamp(taken).replace('T', ' ').replace(':', '');
}

/** `<character> - <label part>`, without an extension. */
export function snapshotBaseName(character: string, label: string, taken: Date): string {
	return `${character} - ${snapshotLabelPart(label, taken)}`;
}
