/*
 * The compendium folder: which systems it holds, and one of them read whole
 * (`docs/features/compendium.md`, **Q5. When files are read**).
 *
 * The only module that reads the vault for a compendium, but for the bytes of a
 * file about to be changed (`compendium-writer.ts`). **Nothing is read
 * until something asks**, so a vault holding none pays nothing, and a sheet on a
 * layout naming none asks nothing. What is read is kept for one system, the last
 * one asked for, and an entry file is read again only where the vault says it
 * changed or its modified time or size did.
 *
 * Reads go through one queue, so two askers at once share one read. An event
 * arriving mid-read leaves what was read marked stale, and the next use reads
 * the changed file.
 *
 * It never writes. `compendium-writer.ts` is the one module that does, only when
 * the user saves, deletes or puts back something in the compendium editor, or
 * imports a file there (SPEC §3.4).
 */

import { App, normalizePath, TFile } from 'obsidian';
import type SheetsmithPlugin from './main';
import {
	assembleSystem,
	BookFile,
	CompendiumProblem,
	CompendiumSystem,
	readBook,
	readSystem,
	SYSTEM_FILE,
	SystemRead,
	tieKey,
	UnreadFile,
} from './parse/compendium';

/** One system the folder holds, as a menu offers it. */
export interface ListedSystem {
	/** The system's folder, by its whole vault path. */
	folder: string;
	id: string;
	name: string;
}

/** The folder's systems, by name, and why any other folder in it is not one. */
export interface SystemList {
	systems: readonly ListedSystem[];
	problems: readonly CompendiumProblem[];
	/** Every `system.json` that is no game as it stands. Its id is known only from its text. */
	unread: readonly UnreadFile[];
}

/** What a `system.json` reads as, with its text where that is no game. */
type DeclarationRead = (SystemRead & { ok: true }) | (SystemRead & { ok: false; text: string });

/** One system, and the folder it was read from. */
export interface OpenSystem {
	folder: string;
	system: CompendiumSystem;
}

/** A file's parse, and what says whether it still holds. */
interface Kept<T> {
	mtime: number;
	size: number;
	read: T;
}

const UNREADABLE = 'It could not be read. Check that it opens.';
const UNPARSED = 'It opens, but what it holds could not be understood, so it is left out. Undo its last change or use another copy, and it is read again.';

/** How long a run of parsing may hold the screen before it lets a frame through. */
const YIELD_AFTER = 16;

export class Compendiums {
	/** Every `system.json` read so far, by path. */
	private readonly declarations = new Map<string, Kept<DeclarationRead>>();
	/** The entry files of the one system kept, by path. */
	private books = new Map<string, Kept<BookFile>>();
	private held: (OpenSystem & { stamp: number }) | null = null;
	/** Whether a book that declares kinds changed since the held system was read. */
	private kindsMoved = false;
	/** Moves with every event under the folder and with the folder itself, so a read knows what overtook it. */
	private stamp = 0;
	private queue: Promise<unknown> = Promise.resolve();
	private readonly listeners = new Set<() => void>();

	constructor(
		private readonly app: App,
		/** The folder setting as it stands. A change to it is told by `moved`, which drops what was read. */
		private readonly setting: () => string,
	) {}

	/** The folder every system's own folder sits in, as the vault spells it. */
	get folder(): string {
		return normalizePath(this.setting());
	}

	/** Every system in the folder. Reads each one's `system.json` and nothing else. */
	list(): Promise<SystemList> {
		return this.inTurn(async () => {
			const { systems, problems, unread } = await this.declared();
			return {
				systems: systems.map(({ folder, id, name }) => ({ folder, id, name })),
				problems,
				unread,
			};
		});
	}

	/** One system read whole, or null where the folder holds none with this id. */
	async open(id: string): Promise<CompendiumSystem | null> {
		return (await this.openAt(id))?.system ?? null;
	}

	/** The same, with the system's own folder by its whole vault path. */
	openAt(id: string): Promise<OpenSystem | null> {
		return this.inTurn(() => this.load(id));
	}

	/**
	 * Whether a system's kinds are still the ones last read: false from the moment
	 * its `system.json` changes, or a book of it that declares any, until something
	 * asks for the system again.
	 */
	holdsKinds(folder: string): boolean {
		return this.declarations.has(`${folder}/${SYSTEM_FILE}`) && !this.kindsMoved;
	}

	/** Whether nothing under the folder has changed since this was read. */
	isCurrent(opened: OpenSystem): boolean {
		return this.held?.system === opened.system && this.held.stamp === this.stamp;
	}

	/** Hear that something under the folder changed. Returns the way to stop. */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	/** Hear that the folder setting names another folder: everything read was the old one's. */
	moved(): void {
		this.stamp += 1;
		for (const listener of [...this.listeners]) listener();
	}

	/** Mark what a vault event at `paths` made stale. Any other path is ignored. */
	changed(...paths: readonly string[]): void {
		const inside = paths.filter((path) => path.startsWith(`${this.folder}/`));
		if (inside.length === 0) return;
		for (const path of inside) {
			this.declarations.delete(path);
			const book = this.books.get(path)?.read;
			if (book?.ok === true && book.declared.length > 0) this.kindsMoved = true;
			this.books.delete(path);
		}
		this.stamp += 1;
		for (const listener of [...this.listeners]) listener();
	}

	/** Run `work` once everything asked for before it is done, whatever became of that. */
	private inTurn<T>(work: () => Promise<T>): Promise<T> {
		const turn = this.queue.then(work, work);
		this.queue = turn.catch(() => undefined);
		return turn;
	}

	/** Every `.json` file under the folder, in path order. */
	private files(folder: string): TFile[] {
		return this.app.vault
			.getFiles()
			.filter((file) => file.extension === 'json' && file.path.startsWith(`${folder}/`))
			.sort((left, right) => (left.path < right.path ? -1 : 1));
	}

	/**
	 * A file's parse, from `kept` where the file has not changed since. `failed`
	 * makes one of a file that gave none, from the reason and what text was read.
	 */
	private async parsed<T>(
		file: TFile,
		kept: Map<string, Kept<T>>,
		parse: (text: string) => T,
		failed: (said: string, text: string) => T,
	): Promise<T> {
		const { mtime, size } = file.stat;
		const before = kept.get(file.path);
		if (before !== undefined && before.mtime === mtime && before.size === size) {
			return before.read;
		}
		let text: string;
		try {
			text = await this.app.vault.cachedRead(file);
		} catch {
			// Gone or unreadable since it was listed. Not kept, so the next use asks again.
			kept.delete(file.path);
			return failed(UNREADABLE, '');
		}
		let read: T;
		try {
			read = parse(text);
		} catch {
			// No text is known to do this. Kept as any other parse is, since the same text would throw again.
			read = failed(UNPARSED, text);
		}
		kept.set(file.path, { mtime, size, read });
		return read;
	}

	/** Every system the folder declares, with what is wrong with the rest. */
	private async declared(): Promise<{
		systems: (ListedSystem & { read: SystemRead & { ok: true } })[];
		problems: CompendiumProblem[];
		unread: UnreadFile[];
	}> {
		const root = this.folder;
		const cut = root.length + 1;
		const files = this.files(root);
		const problems: CompendiumProblem[] = [];
		const unread: UnreadFile[] = [];
		const systems: (ListedSystem & { read: SystemRead & { ok: true } })[] = [];
		const names = new Set(
			files
				.map((file) => file.path.slice(cut))
				.filter((path) => path.includes('/'))
				.map((path) => path.slice(0, path.indexOf('/'))),
		);
		for (const name of names) {
			const folder = `${root}/${name}`;
			const shown = `${name}/${SYSTEM_FILE}`;
			const file = files.find((one) => one.path === `${folder}/${SYSTEM_FILE}`);
			if (file === undefined) {
				problems.push({
					file: name,
					said: `It has no ${SYSTEM_FILE}, so it is not a compendium. Add one, or move the folder out.`,
				});
				continue;
			}
			const read = await this.parsed<DeclarationRead>(
				file,
				this.declarations,
				(text) => {
					const made = readSystem(text, shown);
					return made.ok ? made : { ...made, text };
				},
				(said, text) => ({ ok: false, text, problem: { file: shown, said } }),
			);
			if (!read.ok) {
				problems.push(read.problem);
				unread.push({ file: shown, text: read.text });
				continue;
			}
			const { id } = read.system;
			const first = systems.find((other) => tieKey(other.id) === tieKey(id));
			if (first !== undefined) {
				problems.push({
					file: shown,
					said: `Its id "${id}" is already used by ${first.name}, so it is left out. Give it an id of its own.`,
				});
				continue;
			}
			systems.push({ folder, id, name: read.system.name, read });
		}
		return {
			systems: systems.sort((left, right) => left.name.localeCompare(right.name)),
			problems,
			unread,
		};
	}

	private async load(id: string): Promise<OpenSystem | null> {
		const { stamp } = this;
		const { systems } = await this.declared();
		const found = systems.find((one) => tieKey(one.id) === tieKey(id));
		if (found === undefined) return null;
		const { folder, read } = found;
		if (this.held?.folder === folder && this.held.stamp === stamp) return this.held;
		if (this.held?.folder !== folder) this.books = new Map();

		const own = `${folder}/${SYSTEM_FILE}`;
		const files = this.files(folder).filter((file) => file.path !== own);
		const books: BookFile[] = [];
		// From before they are read, so one that changes meanwhile is heard.
		this.kindsMoved = false;
		let since = Date.now();
		for (const file of files) {
			const inside = file.path.slice(folder.length + 1);
			books.push(
				await this.parsed<BookFile>(
					file,
					this.books,
					(text) => readBook(text, inside),
					(said, text) => ({ ok: false, file: inside, text, problems: [{ file: inside, said }] }),
				),
			);
			if (Date.now() - since < YIELD_AFTER) continue;
			await new Promise((resolve) => window.setTimeout(resolve, 0));
			since = Date.now();
		}
		const system = assembleSystem(read.system, books, read.problems);
		this.held = { folder, stamp, system };
		return this.held;
	}
}

/**
 * Listen for compendium files arriving, changing, moving and going, for the
 * plugin's life. In `onLayoutReady`, since the app raises `create` for every
 * file while the vault first loads (`view/layout-file-events.ts`).
 */
export function registerCompendiumEvents(plugin: SheetsmithPlugin): void {
	const { app, compendiums } = plugin;
	app.workspace.onLayoutReady(() => {
		plugin.registerEvent(app.vault.on('create', (file) => compendiums.changed(file.path)));
		plugin.registerEvent(app.vault.on('modify', (file) => compendiums.changed(file.path)));
		plugin.registerEvent(app.vault.on('delete', (file) => compendiums.changed(file.path)));
		plugin.registerEvent(
			app.vault.on('rename', (file, oldPath) => compendiums.changed(oldPath, file.path)),
		);
	});
}
