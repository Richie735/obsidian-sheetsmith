/*
 * A vault holding the invented compendium, its layout and one character, with
 * the character's sheet open: for the tests that follow a pick from the button
 * to the note's bytes, or count what was read on the way.
 */

import { SheetView } from '../view/sheet-view';
import { EMBERFALL_FILES, EMBERFALL_LAYOUT } from './compendium-example';
import { App, TextFileView, TFile } from './obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from './plugin';
import { settle } from './sheet-on-note';
import { openView } from './workspace';

/** The compendium folder the settings start with. */
export const COMPENDIUM_FOLDER = 'Sheetsmith compendiums';
export const EMBERFALL_PATH = `${COMPENDIUM_FOLDER}/Emberfall`;
export const EMBERFALL_LAYOUT_PATH = `${LAYOUT_FOLDER}/Emberfall.json`;

/** Long enough for a compendium to be read, a pick checked and a sheet redrawn. */
export async function settled(): Promise<void> {
	for (let turn = 0; turn < 6; turn++) await settle();
}

export interface OpenedSheet {
	app: App;
	plugin: ReturnType<typeof fakePlugin>;
	view: SheetView;
	file: TFile;
	/** The note as the sheet holds it. */
	text: () => string;
	/** Every compendium file read so far, by its path in the compendium folder. */
	reads: readonly string[];
	/** One component of the sheet, by its id. */
	section: (id: string) => HTMLElement;
}

/** Put a system's files in the vault's compendium folder, each at its own path. */
export async function writeCompendium(
	app: App,
	files: Readonly<Record<string, unknown>> = EMBERFALL_FILES,
): Promise<void> {
	await app.vault.createFolder(COMPENDIUM_FOLDER);
	await app.vault.createFolder(EMBERFALL_PATH);
	for (const [path, value] of Object.entries(files)) {
		const folder = path.includes('/') ? `${EMBERFALL_PATH}/${path.slice(0, path.lastIndexOf('/'))}` : EMBERFALL_PATH;
		if (app.vault.getFolderByPath(folder) === null) await app.vault.createFolder(folder);
		await app.vault.create(
			`${EMBERFALL_PATH}/${path}`,
			typeof value === 'string' ? value : JSON.stringify(value),
		);
	}
}

/** Every compendium file read from now on, by its path in the compendium folder. */
export function countReads(app: App): readonly string[] {
	const reads: string[] = [];
	// `cachedRead` goes through `read` in the double, so this counts both, once.
	const read = app.vault.read.bind(app.vault);
	app.vault.read = (one: TFile) => {
		if (one.path.startsWith(`${COMPENDIUM_FOLDER}/`)) {
			reads.push(one.path.slice(COMPENDIUM_FOLDER.length + 1));
		}
		return read(one);
	};
	return reads;
}

export async function openEmberfall(
	note: string,
	{
		layout = EMBERFALL_LAYOUT,
		files = EMBERFALL_FILES,
		into = document.body,
	}: {
		layout?: unknown;
		files?: Readonly<Record<string, unknown>>;
		/** Where the sheet's leaf is drawn. */
		into?: HTMLElement;
	} = {},
): Promise<OpenedSheet> {
	const app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(EMBERFALL_LAYOUT_PATH, JSON.stringify(layout));
	await writeCompendium(app, files);
	const file = await app.vault.create('Mira.md', note);
	const reads = countReads(app);
	const plugin = fakePlugin(app);
	const view = await openView(app, into, SheetView, plugin);
	await (view as unknown as TextFileView).onLoadFile(file);
	await settled();
	return {
		app,
		plugin,
		view,
		file,
		text: () => view.getViewData(),
		reads,
		section: (id) => {
			const found = view.containerEl.querySelector<HTMLElement>(`[data-sheetsmith-component="${id}"]`);
			if (found === null) throw new Error(`no component "${id}"`);
			return found;
		},
	};
}
