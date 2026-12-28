/*
 * Giving `.json` compendium files the ending that Obsidian shows, when the user
 * asks for it (`docs/features/compendium-file-type.md`, **Q4**).
 *
 * The one place in the plugin that renames a compendium file (SPEC §3.4), and the
 * **Convert JSON compendium files** command is the only way to it: both endings
 * work, so nothing is offered on load. No file's bytes are written.
 *
 * Only what reads as a book or as a game's own file is renamed. Anything else in
 * the folder may be another tool's, and is named and left.
 */

import { Notice } from 'obsidian';
import { messageOf } from './error-message';
import type SheetsmithPlugin from './main';
import { readBook, readSystem } from './parse/compendium';
import { asSheetbook, COMPENDIUM_EXTENSION, inPathOrder, isSheetbook, JSON_EXTENSION } from './parse/compendium-file';
import { firstFew } from './parse/spelled';

/** What became of each `.json` file, by its path in the compendium folder. */
export interface CompendiumConversion {
	converted: readonly string[];
	/** A `.sheetbook` file has its name already. */
	skipped: readonly string[];
	/** No book's and no game's. */
	left: readonly string[];
	/** Why each of the others was not renamed. */
	failed: readonly string[];
}

/** What a conversion did, in one notice. */
export function compendiumConversionSaid({ converted, skipped, left, failed }: CompendiumConversion, folder: string): string {
	const said: string[] = [];
	const [reason] = failed;
	if (converted.length > 0) said.push(`Converted ${converted.length} compendium ${converted.length === 1 ? 'file' : 'files'} to .${COMPENDIUM_EXTENSION}.`);
	if (skipped.length > 0) {
		const why = skipped.length === 1 ? `a .${COMPENDIUM_EXTENSION} file already has its name` : `.${COMPENDIUM_EXTENSION} files already have their names`;
		said.push(`Skipped ${skipped.length}, because ${why}: ${firstFew(skipped)}.`);
	}
	if (left.length > 0) said.push(`Left ${left.length} that Sheetsmith cannot read as ${left.length === 1 ? 'a compendium file' : 'compendium files'}: ${firstFew(left)}.`);
	if (reason !== undefined) said.push(`Could not convert ${failed.length}: ${/[.!?]$/.test(reason) ? reason : `${reason}.`}`);
	return said.length === 0 ? `No .${JSON_EXTENSION} compendium files in "${folder}".` : said.join(' ');
}

/** Rename every `.json` file of a compendium in `folder`. */
async function convert({ app, compendiums }: SheetsmithPlugin, folder: string): Promise<CompendiumConversion> {
	const { vault, fileManager } = app;
	const done = { converted: [] as string[], skipped: [] as string[], left: [] as string[], failed: [] as string[] };
	const files = compendiums.filesUnder(folder).filter(({ path }) => !isSheetbook(path));
	for (const file of inPathOrder(files, ({ path }) => path)) {
		const was = file.path.slice(folder.length + 1);
		try {
			if (!isOurs(await vault.cachedRead(file), was)) {
				done.left.push(was);
				continue;
			}
			// Asked now and not before the read, since a sync may have brought one meanwhile.
			if (compendiums.filesNamed(file.path).some(({ path }) => isSheetbook(path))) {
				done.skipped.push(was);
				continue;
			}
			await fileManager.renameFile(file, asSheetbook(file.path));
			done.converted.push(was);
		} catch (error) {
			done.failed.push(messageOf(error));
		}
	}
	return done;
}

const isOurs = (text: string, file: string): boolean => readBook(text, file).ok || readSystem(text, file).ok;

/**
 * Convert the files, once every file being made has its name, and say what that came to.
 *
 * In the folder the setting names when it is asked: one it is changed to during the
 * wait was not what the user asked for.
 */
export async function convertJsonCompendiums(plugin: SheetsmithPlugin): Promise<void> {
	const { folder } = plugin.compendiums;
	const done = await plugin.compendiumWriter.inMaking(() => convert(plugin, folder));
	const all = done.skipped.length + done.left.length + done.failed.length === 0;
	new Notice(compendiumConversionSaid(done, folder), all ? undefined : 0);
}
