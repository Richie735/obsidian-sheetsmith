/*
 * Which notes are a character's snapshots (`docs/features/character-snapshots.md`
 * § Finding them).
 *
 * **By link, never by folder.** A note is one of this character's snapshots
 * where it carries `sheet-snapshot` and that property's link resolves, from the
 * snapshot's own path, to the character's `TFile`. So a snapshot moved into any
 * folder is still found, and one whose character was renamed is found as long
 * as Obsidian's link updating carried the property along. A cache read per
 * note, never a body read, as `layoutCandidates` costs.
 *
 * Four callers: the snapshots modal's list (`snapshot-modal.ts`), the take,
 * which puts a new snapshot in the folder holding the newest of the
 * character's others (`snapshots.ts`), the snapshot view, which asks
 * `snapshotCharacter` for its banner and its menu (`view/snapshot-view.ts`),
 * and the compare, whose banner switch lists the character's snapshots at each
 * draw (`view/compare-session.ts`).
 */

import { App, TFile } from 'obsidian';
import { SNAPSHOT_KEY, SNAPSHOT_LABEL_KEY, SNAPSHOT_TAKEN_KEY } from './parse/snapshot';
import { linkDestination } from './view/link-resolution';

/** One snapshot of a character, as its frontmatter names it. */
export interface FoundSnapshot {
	file: TFile;
	/** The label as typed, or the file's name where the property is missing. */
	label: string;
	/** The stored `sheet-snapshot-taken`, where it is there. */
	taken: string | null;
}

/**
 * A property's value as text, or null where it is absent, empty or not a
 * scalar. `unknown` first: YAML may hand a label such as `12` back as a number.
 */
function scalar(value: unknown): string | null {
	if (typeof value === 'string') return value === '' ? null : value;
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	return null;
}

/**
 * The character a snapshot links back to, or null where it carries no
 * `sheet-snapshot` link or the link resolves to nothing. Resolved from the
 * snapshot's own path, as Obsidian's index resolves it; the one reading both
 * the modal's list and the snapshot view's banner and menu ask.
 */
export function snapshotCharacter(app: App, file: TFile): TFile | null {
	const link = app.metadataCache.getFileCache(file)?.frontmatterLinks?.find((entry) => entry.key === SNAPSHOT_KEY);
	if (!link) return null;
	return linkDestination(app, link.link, file.path);
}

/**
 * Every snapshot of `character`, newest first: by `sheet-snapshot-taken`,
 * which sorts as text because it is `YYYY-MM-DDTHH:mm`, then by the file's
 * creation time, which also orders the ones with no stamp.
 */
export function snapshotsOf(app: App, character: TFile): FoundSnapshot[] {
	const found: FoundSnapshot[] = [];
	for (const file of app.vault.getMarkdownFiles()) {
		if (file === character) continue;
		const cache = app.metadataCache.getFileCache(file);
		const frontmatter = cache?.frontmatter;
		if (frontmatter?.[SNAPSHOT_KEY] === undefined) continue;
		if (snapshotCharacter(app, file) !== character) continue;
		found.push({
			file,
			label: scalar(frontmatter[SNAPSHOT_LABEL_KEY]) ?? file.basename,
			taken: scalar(frontmatter[SNAPSHOT_TAKEN_KEY]),
		});
	}
	return found.sort(
		(a, b) =>
			(b.taken ?? '').localeCompare(a.taken ?? '') || b.file.stat.ctime - a.file.stat.ctime,
	);
}
