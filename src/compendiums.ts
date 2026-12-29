/*
 * The compendium folder: which systems it holds, and one of them read whole
 * (`docs/features/compendium.md`, **Q5. When files are read**).
 *
 * It reads the vault for everything that shows a compendium. Two others read a file
 * themselves: `compendium-writer.ts`, the bytes of one about to be changed, and
 * `compendium-conversion.ts`, each `.json` before it is renamed. **Nothing is read
 * until something asks**, so a vault holding none pays nothing, and a sheet on a
 * layout naming none asks nothing. What is read is kept for one system, the last
 * one asked for, and an entry file is read again only where the vault says it
 * changed or its modified time or size did.
 *
 * Reads go through one queue, so two askers at once share one read. An event
 * arriving mid-read leaves what was read marked stale, and the next use reads
 * the changed file.
 *
 * **It is the one resolver** (`docs/features/compendium-file-type.md`, **Q1**,
 * **Q7**). Two files may have one name, and one may be a copy of another, so which
 * file a path means is asked here (`fileAt`) by everything that reads or writes
 * one, whether a file may be written still (`mayWrite`), and whether a name is
 * taken (`filesNamed`).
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
	SystemRead,
	tieKey,
	UnreadFile,
} from './parse/compendium';
import { addedTo, inPathOrder, isCompendiumFile, isSystemFile, LeftOut, leftOutSaid, nameKey, namesOf, rankIn, sameName } from './parse/compendium-file';
import { DeclaringFolder, usesOf } from './parse/compendium-folder';

/** One system the folder holds, as a menu offers it. */
export interface ListedSystem {
	/** The system's folder, by its whole vault path. */
	folder: string;
	id: string;
	name: string;
}

/** A folder whose game has the id of another one, which is used. */
export interface SameGame {
	/** The folder of the one that is used, by its whole vault path. */
	used: string;
	/** It has the name Obsidian gives a copy of that folder, so it is a backup. One with another name may be another game. */
	isCopy: boolean;
	problem: CompendiumProblem;
}

/** The folder's systems, by name, and why any other folder in it is not one. */
export interface SystemList {
	systems: readonly ListedSystem[];
	problems: readonly CompendiumProblem[];
	/** Those of the problems that are another folder with a game's id, for that game to show too. */
	sameGames: readonly SameGame[];
	/** Every game's own file that is no game as it stands. Its id is known only from its text. */
	unread: readonly UnreadFile[];
}

/** What a game's own file reads as, with its text where that is no game. */
type DeclarationRead = (SystemRead & { ok: true }) | (SystemRead & { ok: false; text: string });

/** One system, and the folder it was read from. */
export interface OpenSystem {
	folder: string;
	system: CompendiumSystem;
	/** How every file its names meant stood then, its own aside, by `nameKey` of its path inside the folder. */
	files: ReadonlyMap<string, { mtime: number; size: number }>;
}

/** The files that a folder's names mean, by path, and those left out for one of the same name. */
interface Names {
	used: TFile[];
	leftOut: LeftOut<TFile>[];
}

/** A file's parse, and what says whether it still holds. */
interface Kept<T> {
	mtime: number;
	size: number;
	read: T;
}

/** A game that opens, with what its folder holds besides its own file. */
interface DeclaredSystem extends ListedSystem, Names {
	read: SystemRead & { ok: true };
}

/** The same before it is known to open, since another folder may hold the game too. */
interface DeclaringSystem extends DeclaredSystem, DeclaringFolder {
	/** Its own file, by its path in the compendium folder. */
	shown: string;
}

/** A file's path inside a folder that it is in. */
const insideOf = (folder: string, { path }: TFile): string => path.slice(folder.length + 1);

/** One problem for each file left out for its name, its path as it is inside `shownFrom`: the game's folder unless told. */
const leftOutProblems = (leftOut: Names['leftOut'], folder: string, shownFrom = folder): CompendiumProblem[] =>
	leftOut.map(({ file, by }) => ({ file: insideOf(shownFrom, file), said: leftOutSaid(insideOf(folder, file), insideOf(folder, by)) }));

const UNREADABLE = 'It could not be read. Check that it opens.';
const UNPARSED = 'It opens, but what it holds could not be understood, so it is left out. Undo its last change or use another copy, and it is read again.';

/** How long a run of parsing may hold the screen before it lets a frame through. */
const YIELD_AFTER = 16;

export class Compendiums {
	/** Every game's own file read so far, by path. */
	private readonly declarations = new Map<string, Kept<DeclarationRead>>();
	/** The entry files of the one system kept, by path. */
	private books = new Map<string, Kept<BookFile>>();
	private held: (OpenSystem & { stamp: number }) | null = null;
	/** The copies in each game's folder as it was last read, kept past the game itself: a save may still be on its way there. */
	private readonly copies = new Map<string, readonly string[]>();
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

	/** Every system in the folder. Reads each one's own file and nothing else. */
	list(): Promise<SystemList> {
		return this.inTurn(async () => {
			const { systems, problems, sameGames, unread } = await this.declared();
			return {
				systems: systems.map(({ folder, id, name }) => ({ folder, id, name })),
				problems,
				sameGames,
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
	 * its own file changes, or a book of it that declares any, or another file takes
	 * the name of one of those, until something asks for the system again.
	 */
	holdsKinds(folder: string): boolean {
		const own = this.namesIn(folder).used.find((file) => isSystemFile(insideOf(folder, file)));
		return own !== undefined && this.declarations.has(own.path) && !this.kindsMoved;
	}

	/**
	 * The file used for a name in a game's folder, `inside` being a path there with
	 * either ending. Null where there is none, or where it is a copy of another, as
	 * the game was last read: a path to one of those was kept from before, and what
	 * it named is in its book's other files.
	 */
	fileAt(folder: string, inside: string): TFile | null {
		const key = nameKey(inside);
		const file = this.namesIn(folder).used.find((one) => nameKey(insideOf(folder, one)) === key);
		return file === undefined || this.copies.get(folder)?.includes(insideOf(folder, file)) === true ? null : file;
	}

	/** Every file that a name in a game's folder means, by path. */
	filesIn(folder: string): readonly TFile[] {
		return this.namesIn(folder).used;
	}

	/**
	 * Whether a file is still in the game's `folder`, the one its name means there, and
	 * no copy, so that a change decided on `opened` may go into it. Asked at the
	 * moment of the write, which cannot wait for a read: a file that came or changed
	 * since the game was read may be the one this is a copy of, whatever it held then,
	 * where its name with something added is this one's or puts it before this one
	 * (`rankIn`). The game's own file never is. `opened` is null where the game cannot be
	 * read, and then a name with a number is a copy's.
	 */
	mayWrite(file: TFile, folder: string, opened: OpenSystem | null): boolean {
		if (this.gameFolderOf(file.path) !== folder) return false;
		const inside = insideOf(folder, file);
		if (this.fileAt(folder, inside) !== file) return false;
		if (opened === null) return !this.filesIn(folder).some((other) => addedTo(inside, insideOf(folder, other)) === 'number');
		if (this.isCurrent(opened)) return true;
		const book = opened.system.files.find((one) => sameName(one.file, inside))?.book;
		return !this.filesIn(folder).some((other) => {
			const its = insideOf(folder, other);
			const then = opened.files.get(nameKey(its));
			if (isSystemFile(its) || (then?.mtime === other.stat.mtime && then.size === other.stat.size)) return false;
			return addedTo(inside, its) !== null || (book !== undefined && rankIn(its, book) < rankIn(inside, book));
		});
	}

	/** Every compendium file under a folder, used or not, in no order. */
	filesUnder(folder: string): TFile[] {
		return this.app.vault.getFiles().filter(({ path }) => path.startsWith(`${folder}/`) && isCompendiumFile(path));
	}

	/** Every compendium file that has the name of a vault path, under either ending and in any letter case, since some disks fold it. */
	filesNamed(path: string): TFile[] {
		const key = nameKey(path);
		return this.app.vault.getFiles().filter((file) => isCompendiumFile(file.path) && nameKey(file.path) === key);
	}

	/** The folder in the compendium folder that a path is in, or null where it is in none. */
	gameFolderOf(path: string): string | null {
		const root = `${this.folder}/`;
		const end = path.startsWith(root) ? path.indexOf('/', root.length) : -1;
		return end === -1 ? null : path.slice(0, end);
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
			// A file that takes the name of one that declares some is a change to those too.
			for (const [kept, { read }] of this.books) {
				if (read.ok && read.declared.length > 0 && nameKey(kept) === nameKey(path)) this.kindsMoved = true;
			}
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


	/** What the names under a folder mean. */
	private namesIn(folder: string): Names {
		return namesOf(this.filesUnder(folder), ({ path }) => path);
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
		systems: DeclaredSystem[];
		problems: CompendiumProblem[];
		sameGames: SameGame[];
		unread: UnreadFile[];
	}> {
		const root = this.folder;
		const folders = new Set(this.filesUnder(root).flatMap(({ path }) => this.gameFolderOf(path) ?? []));
		const unread: UnreadFile[] = [];
		const declaring: DeclaringSystem[] = [];
		/** By path as the folders are, since which one of a game opens is known only once all are read. */
		const read: (DeclaringSystem | readonly CompendiumProblem[])[] = [];
		for (const folder of inPathOrder([...folders], (path) => path)) {
			const { used, leftOut } = this.namesIn(folder);
			const called = folder.slice(root.length + 1);
			// The game's own list has those left out where it opens.
			const refuse = (problem: CompendiumProblem): void => void read.push([problem, ...leftOutProblems(leftOut, folder, root)]);
			const file = used.find((one) => isSystemFile(insideOf(folder, one)));
			if (file === undefined) {
				refuse({
					file: called,
					said: 'It has no system.sheetbook or system.json, so it is not a compendium. If you renamed that file, change its name back. If not, add one, or move the folder out.',
				});
				continue;
			}
			const shown = insideOf(root, file);
			const own = await this.parsed<DeclarationRead>(
				file,
				this.declarations,
				(text) => {
					const made = readSystem(text, shown);
					return made.ok ? made : { ...made, text };
				},
				(said, text) => ({ ok: false, text, problem: { file: shown, said } }),
			);
			if (!own.ok) {
				refuse(own.problem);
				unread.push({ file: shown, text: own.text });
				continue;
			}
			const { id, name } = own.system;
			const one = { folder, called, shown, id, name, read: own, used: used.filter((other) => other !== file), leftOut };
			declaring.push(one);
			read.push(one);
		}

		const uses = usesOf(declaring, unread);
		const systems: DeclaredSystem[] = [];
		const problems: CompendiumProblem[] = [];
		const sameGames: SameGame[] = [];
		for (const one of read) {
			if (!('called' in one)) {
				problems.push(...one);
				continue;
			}
			const { called, shown, id } = one;
			const use = uses.get(one);
			if (use?.is === 'left') {
				const { folder: used, called: original } = use.by;
				const problem = {
					file: shown,
					said: `Its id "${id}" is already used by the game in the folder ${original}, so the folder ${called} is left out. If it is a copy, keep it as a backup, or delete it. If it is another game, give it an id of its own.`,
				};
				problems.push(problem);
				sameGames.push({ used, isCopy: addedTo(called, original) === 'number', problem });
			} else if (use?.is === 'held') {
				problems.push({
					file: shown,
					said: `It may be a copy of ${use.by.file}, which cannot be read, so the folder ${called} is left out. Fix that file, or delete its folder to use this one.`,
				});
			} else systems.push(one);
		}
		return {
			systems: systems.sort((left, right) => left.name.localeCompare(right.name)),
			problems,
			sameGames,
			unread,
		};
	}

	private async load(id: string): Promise<OpenSystem | null> {
		const { stamp } = this;
		const { systems } = await this.declared();
		const found = systems.find((one) => tieKey(one.id) === tieKey(id));
		if (found === undefined) return null;
		const { folder, read, used: files, leftOut } = found;
		if (this.held?.folder === folder && this.held.stamp === stamp) return this.held;
		if (this.held?.folder !== folder) this.books = new Map();

		const books: BookFile[] = [];
		const known = new Map<string, { mtime: number; size: number }>();
		// From before they are read, so one that changes meanwhile is heard.
		this.kindsMoved = false;
		let since = Date.now();
		for (const file of files) {
			const inside = insideOf(folder, file);
			// As it stood before it is read, so one that changes meanwhile is not taken for what was read.
			const { mtime, size } = file.stat;
			known.set(nameKey(inside), { mtime, size });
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
		const system = assembleSystem(read.system, books, [
			...read.problems,
			...leftOutProblems(leftOut, folder),
		]);
		this.held = { folder, stamp, system, files: known };
		this.copies.set(folder, system.copies);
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
