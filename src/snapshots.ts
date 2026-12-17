/*
 * Taking a snapshot of a character: which folder, which name, what the note
 * holds, and the write (`docs/features/character-snapshots.md` § Taking a
 * snapshot).
 *
 * **The character is only ever read.** The take flushes the sheet's pending
 * save so disk holds what the reader sees, reads the note from disk, copies its
 * body and its layout's bytes into one new note, and writes nothing else.
 * Every refusal is a sentence and leaves the vault as it was, apart from a
 * folder made just before a write that then failed.
 *
 * **Disk, not the view's buffer**, because the link rewrite reads positions
 * from `metadataCache`, and the index describes the file on disk. Where disk
 * and the buffer disagree after the flush, the reader edited during it: the
 * take reads once more, then refuses.
 *
 * **Where it goes.** `Sheetsmith snapshots/<character>/` at the vault root,
 * outside any characters folder so a party Base filtered by folder never counts
 * one — unless the character already has snapshots, when a new one goes beside
 * the newest of them, which keeps a renamed character's history together.
 */

import { App, normalizePath, TFile } from 'obsidian';
import { messageOf } from './error-message';
import { layoutFileFor } from './layouts';
import type SheetsmithPlugin from './main';
import { parseCharacter, splitFrontmatter } from './parse/character';
import { parseLayout } from './parse/layout';
import { availablePath } from './parse/available-name';
import { snapshotBaseName } from './parse/snapshot-name';
import { serialiseSnapshot, snapshotFrontmatter, takenStamp } from './parse/snapshot';
import { rewriteLinks } from './snapshot-links';
import { snapshotsOf } from './snapshot-scan';

/** The folder every character's snapshots go under, fixed this cycle. */
export const SNAPSHOT_FOLDER = 'Sheetsmith snapshots';

/** What a take reads: the open sheet, through the members it needs and no more. */
export interface SnapshotSource {
	file: TFile | null;
	/** Write what the view holds, if it holds an edit nobody has saved. */
	flushSave(): Promise<void>;
	/** The text the view is showing. */
	getViewData(): string;
}

export type TakeResult = { ok: true; path: string } | { ok: false; error: string };

/**
 * The folder a new snapshot of `character` goes in: the newest existing
 * snapshot's, or `Sheetsmith snapshots/<character>`.
 */
export function snapshotFolderFor(app: App, character: TFile): string {
	const newest = snapshotsOf(app, character)[0];
	const parent = newest?.file.parent?.path;
	if (parent !== undefined && parent !== '' && parent !== '/') return parent;
	if (newest !== undefined) return '/';
	return normalizePath(`${SNAPSHOT_FOLDER}/${character.basename}`);
}

/** A free path for `<character> - <label>.md` in `folder`. */
function snapshotPath(app: App, folder: string, character: TFile, label: string, taken: Date): string {
	const join = (name: string): string =>
		normalizePath(folder === '/' ? `${name}.md` : `${folder}/${name}.md`);
	return availablePath(snapshotBaseName(character.basename, label, taken), join, app.vault);
}

/**
 * The character's text as the sheet shows it, from disk: flushed, read, and
 * compared with the buffer, once more where they differ.
 */
async function readCharacter(
	app: App,
	view: SnapshotSource,
	file: TFile,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
	for (let attempt = 0; attempt < 2; attempt++) {
		await view.flushSave();
		const text = await app.vault.read(file);
		if (text === view.getViewData()) return { ok: true, text };
	}
	return {
		ok: false,
		error: `${file.basename} changed while the snapshot was being taken. Take it again.`,
	};
}

/**
 * Take a snapshot of the sheet `view` shows, labelled `label`, at `taken`.
 * Writes one new note and nothing else; every refusal says why.
 */
export async function takeSnapshot(
	plugin: SheetsmithPlugin,
	view: SnapshotSource,
	label: string,
	taken: Date,
): Promise<TakeResult> {
	const { app } = plugin;
	const file = view.file;
	if (!file) return { ok: false, error: 'There is no character on this sheet to snapshot.' };

	let text: string;
	try {
		const read = await readCharacter(app, view, file);
		if (!read.ok) return read;
		text = read.text;
	} catch (error) {
		return { ok: false, error: `Sheetsmith could not read ${file.basename}: ${messageOf(error)}` };
	}

	let layoutName: string;
	try {
		layoutName = parseCharacter(text).layoutName;
	} catch (error) {
		const why = messageOf(error);
		return {
			ok: false,
			error: `${file.basename} does not read as a character, so there is nothing to snapshot: ${why}`,
		};
	}

	const folder = plugin.settings.layoutFolder;
	const layoutFile = layoutFileFor(app, folder, layoutName);
	if (!layoutFile) {
		return {
			ok: false,
			error: `Layout "${layoutName}" was not found in "${folder}", so the snapshot would have nothing to read through.`,
		};
	}
	let layoutText: string;
	try {
		layoutText = await app.vault.read(layoutFile);
	} catch (error) {
		return {
			ok: false,
			error: `Layout "${layoutName}" could not be read, so the snapshot would have nothing to read through: ${messageOf(error)}`,
		};
	}
	try {
		// Only to prove the copy will be readable. The bytes are copied as they
		// are, so a key this version does not know survives.
		parseLayout(layoutText);
	} catch {
		return {
			ok: false,
			error: `Layout "${layoutName}" does not parse, so a snapshot taken now could not be read. Repair it with Edit as JSON first.`,
		};
	}

	const into = snapshotFolderFor(app, file);
	const path = snapshotPath(app, into, file, label, taken);
	const rewritten = await rewriteLinks(app, file, text, path);
	if (!rewritten.ok) return rewritten;
	const body = splitFrontmatter(rewritten.text)?.rest ?? '';

	const contents = serialiseSnapshot({
		frontmatter: snapshotFrontmatter({
			character: app.metadataCache.fileToLinktext(file, path, true),
			label,
			taken: takenStamp(taken),
		}),
		body,
		layoutText,
		end: '\n',
	});

	try {
		if (into !== '/' && !app.vault.getFolderByPath(into)) await app.vault.createFolder(into);
		await app.vault.create(path, contents);
	} catch (error) {
		return { ok: false, error: `Sheetsmith could not write the snapshot: ${messageOf(error)}` };
	}
	return { ok: true, path };
}
