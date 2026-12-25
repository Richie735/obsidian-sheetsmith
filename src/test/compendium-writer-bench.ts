/*
 * The writer over a stub vault holding the invented compendium, and everything it
 * asks of that vault: for the tests that hold a save to the file's own bytes.
 */

import type { App as ObsidianApp } from 'obsidian';
import { OwnBooks } from '../compendium-own';
import { CompendiumWriter, SaveRequest } from '../compendium-writer';
import { Compendiums } from '../compendiums';
import type { JsonObject } from '../parse/compendium-edit';
import type { TypedEntry } from '../parse/compendium-typed';
import { EMBERFALL_FILES } from './compendium-example';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, writeCompendium } from './emberfall-vault';
import { App, TFile } from './obsidian-stub';

/** The one book the writer is told is the user's. */
export const TABLE = { id: 'my-table', name: 'My table' };

export interface Bench {
	app: App;
	writer: CompendiumWriter;
	compendiums: Compendiums;
	own: OwnBooks;
	held: { books: readonly string[]; games: readonly string[] };
	/** Every write asked of the vault, by its member and path. */
	writes: string[];
	text: (path: string) => string;
	file: (path: string) => TFile;
	/** Write from outside, as another program would. */
	outside: (path: string, text: string) => Promise<void>;
	raw: (tie: string) => Promise<JsonObject>;
	request: (tie: string, typed: TypedEntry) => Promise<SaveRequest>;
}

export async function bench(
	files: Readonly<Record<string, unknown>> = EMBERFALL_FILES,
	books: readonly string[] = ['emberfall/my-table'],
	games: readonly string[] = [],
): Promise<Bench> {
	const app = new App();
	await writeCompendium(app, files);
	const compendiums = new Compendiums(app as unknown as ObsidianApp, () => COMPENDIUM_FOLDER);
	for (const event of ['modify', 'create', 'delete', 'rename']) {
		app.vault.on(event, (file, from) => {
			compendiums.changed((file as { path: string }).path);
			if (typeof from === 'string') compendiums.changed(from);
		});
	}
	const held: Bench['held'] = { books, games };
	const own = new OwnBooks(
		{ held: () => held.books, keep: async (next) => void (held.books = next) },
		{ held: () => held.games, keep: async (next) => void (held.games = next) },
	);
	const writes: string[] = [];
	for (const member of ['create', 'createFolder', 'process', 'delete', 'rename'] as const) {
		const real = (app.vault[member] as (...args: unknown[]) => unknown).bind(app.vault);
		(app.vault as unknown as Record<string, unknown>)[member] = (...args: unknown[]) => {
			const [at] = args;
			writes.push(`${member} ${(typeof at === 'string' ? at : (at as { path: string }).path).slice(EMBERFALL_PATH.length + 1)}`);
			return real(...args);
		};
	}
	const file = (path: string): TFile => {
		const found = app.vault.getFileByPath(`${EMBERFALL_PATH}/${path}`);
		if (found === null) throw new Error(`no file ${path}`);
		return found;
	};
	const made: Bench = {
		app,
		compendiums,
		own,
		held,
		writes,
		writer: new CompendiumWriter(app as unknown as ObsidianApp, compendiums, own),
		file,
		text: (path) => app.vault.rawContent(`${EMBERFALL_PATH}/${path}`) ?? 'NO FILE',
		outside: (path, text) => app.vault.modify(file(path), text),
		raw: async (tie) => {
			const system = await compendiums.open('emberfall');
			const place = system?.places.get(tie);
			if (place === undefined) throw new Error(`no entry ${tie}`);
			return place.raw;
		},
		request: async (tie, typed) => {
			const system = await compendiums.open('emberfall');
			const place = system?.places.get(tie);
			if (place === undefined) throw new Error(`no entry ${tie}`);
			const { file: at, id, raw, spelled } = place;
			const kind = raw.kind as string;
			return { system: 'emberfall', kind, book: TABLE, file: at, id, base: raw, spelled, typed };
		},
	};
	return made;
}
