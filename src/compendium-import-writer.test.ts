// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ImportOutcome, ImportPlan, ImportRequest } from './compendium-import-writer';
import { looksOwn } from './compendium-own';
import { isReplaced, readBook } from './parse/compendium';
import { JsonObject } from './parse/compendium-edit';
import { importKeyOf, wasChanged } from './parse/import-key';
import { idPlace } from './parse/import-ids';
import { filledFields, matchKind, matchNew } from './parse/import-match';
import { rowsOf } from './parse/import-rows';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from './test/compendium-example';
import { arrivesMidWrite, bench, Bench, midWrite } from './test/compendium-writer-bench';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH } from './test/emberfall-vault';
import { chosen, listOf, SPELLS, SPELLS_EDITION, SPELLS_NEXT } from './test/import-example';

const BOOK = 'imported/emberfall-spells.sheetbook';
const RITE = { name: 'Rite' };

/** What the page would ask for a file as it starts out. */
function asked(value: unknown, more: Partial<ImportRequest> = {}, into: { fields?: (typeof EMBERFALL_SYSTEM.kinds)[number]['fields'] } = {}): ImportRequest {
	const { items, at, name } = listOf(value);
	const id = idPlace(items, name ?? []);
	const rows = rowsOf(items, name);
	const kind = into.fields === undefined ? null : { id: 'spell', name: 'Spell', fields: into.fields.map((one) => ({ filter: false, ...one })) as never };
	return {
		file: 'emberfall-spells.json',
		list: at,
		items,
		rows,
		name: name ?? [],
		id,
		filled: filledFields(rows, kind === null ? matchNew(rows, id) : matchKind(rows, kind, id), kind, items.length),
		game: { id: 'emberfall' },
		kind: RITE,
		book: { name: 'Emberfall spells' },
		updates: null,
		remove: false,
		...more,
	};
}
async function plan({ writer: { imports } }: Bench, request: ImportRequest): Promise<ImportPlan> {
	const look = await imports.look(request);
	if (!look.ok) throw new Error(look.said);
	return look.plan;
}
async function run(at: Bench, request: ImportRequest): Promise<ImportOutcome> {
	return at.writer.imports.write(request, await plan(at, request));
}
async function done(at: Bench, request: ImportRequest): Promise<ImportOutcome & { state: 'done' }> {
	const outcome = await run(at, request);
	if (outcome.state !== 'done') throw new Error('said' in outcome ? outcome.said : outcome.state);
	return outcome;
}
/** The same match again, over another copy of the file. */
const again = (value: unknown, more: Partial<ImportRequest> = {}): ImportRequest => asked(value, { kind: { id: 'rite' }, book: { id: 'emberfall-spells' }, filled: asked(SPELLS).filled, ...more });
const root = (at: Bench, path = BOOK): JsonObject => JSON.parse(at.text(path)) as JsonObject;
const entries = (at: Bench, path = BOOK): JsonObject[] => root(at, path).entries as JsonObject[];
const counts = ({ merged: { added, changed, gone } }: ImportPlan): unknown => [added, changed, gone.length];

describe('a first import', () => {
	it('writes one new book, unmarked, in the folder for imports', async () => {
		const at = await bench();
		await done(at, asked(SPELLS));
		expect(at.writes).toEqual(['createFolder imported', `create ${BOOK}`]);
		expect(at.held.books).toEqual(['emberfall/my-table']);
		expect(looksOwn([BOOK])).toBe(false);
		const read = readBook(at.text(BOOK), BOOK);
		expect(read.ok && read.problems).toEqual([]);
		expect(entries(at)).toHaveLength(12);
		expect(importKeyOf(root(at))).toMatchObject({ file: 'emberfall-spells.json', list: [], kind: 'rite', name: ['name'], id: ['index'] });
		expect(wasChanged(root(at))).toBe(false);
		expect(at.text(BOOK)).toContain('"price": 2.50');
	});

	it('declares the kind in the book where the game is not the user\'s, and leaves the game alone', async () => {
		const at = await bench();
		const system = at.text('system.json');
		await done(at, asked(SPELLS));
		expect(at.text('system.json')).toBe(system);
		expect(root(at).kinds).toMatchObject([{ id: 'rite', name: 'Rite' }]);
		const read = await at.compendiums.open('emberfall');
		expect(read?.problems).toEqual([]);
		expect(read?.byTie.get('emberfall-spells/ember-lash')?.values.get('school')).toBe('Ash');
	});

	it('declares again what only another book does, just as it is there', async () => {
		const mishap = { id: 'mishap', name: 'Bad luck', type: 'text' };
		const at = await bench({ ...EMBERFALL_FILES, 'core-rules.json': { ...CORE_RULES, kinds: [{ id: 'spell', fields: [mishap] }] } });
		const fields = [...(EMBERFALL_SYSTEM.kinds[0]?.fields ?? []), mishap];
		await done(at, asked(SPELLS_NEXT, { kind: { id: 'spell' } }, { fields }));
		expect(root(at).kinds).toEqual([{ id: 'spell', name: 'Spell', fields: [mishap] }]);
	});

	it('writes the kind into system.json first where the game is the user\'s, and nothing else in it', async () => {
		const at = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const was = at.text('system.json');
		await done(at, asked(SPELLS));
		expect(at.writes).toEqual(['process system.json', 'createFolder imported', `create ${BOOK}`]);
		const now = JSON.parse(at.text('system.json')) as { kinds: unknown[] };
		expect(now.kinds.slice(0, 2)).toEqual(EMBERFALL_SYSTEM.kinds);
		expect(at.text('system.json').startsWith(was.slice(0, was.lastIndexOf(']}')))).toBe(true);
		expect(root(at)).not.toHaveProperty('kinds');
	});

	it('keeps the list of a game it goes into, and of one it declares a kind in, and makes none', async () => {
		const files = { ...EMBERFALL_FILES, 'system.json': { ...EMBERFALL_SYSTEM, variables: [{ id: 'tide', name: 'Tide' }] } };
		for (const games of [[], ['emberfall']]) {
			const at = await bench(files, [], games);
			await done(at, asked(SPELLS));
			expect(root(at, 'system.json').variables).toEqual([{ id: 'tide', name: 'Tide' }]);
			expect(root(at)).not.toHaveProperty('variables');
		}
		const at = await bench(files);
		await done(at, asked(SPELLS, { game: { name: 'Lantern court' } }));
		expect(root(at, 'system.json').variables).toEqual([{ id: 'tide', name: 'Tide' }]);
		const made = at.app.vault.getFiles().filter(({ path }) => path.includes('Lantern court')).map(({ path }) => at.app.vault.rawContent(path));
		expect(made.join('')).not.toContain('variables');
	});

	it('makes a game, marks it and not its book, and says whether its folder was there', async () => {
		const at = await bench();
		const outcome = await done(at, asked(SPELLS, { game: { name: 'Lantern court' } }));
		expect(outcome.made?.game).toEqual({ id: 'lantern-court', name: 'Lantern court', folder: `${COMPENDIUM_FOLDER}/Lantern court`, there: false });
		expect([at.held.games, at.held.books]).toEqual([['lantern-court'], ['emberfall/my-table']]);
		const system = await at.compendiums.open('lantern-court');
		expect([system?.entries.length, system?.problems]).toEqual([12, []]);
		await at.app.vault.createFolder(`${COMPENDIUM_FOLDER}/Tide court`);
		expect((await done(at, asked(SPELLS, { game: { name: 'tide court' } }))).made?.game).toMatchObject({ folder: `${COMPENDIUM_FOLDER}/Tide court`, there: true });
	});

	it('uses the folder there is whatever its case, and a free path and id', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'Imported/EMBERFALL-spells.json': 'not a book' });
		const { plan: made } = await done(at, asked(SPELLS));
		expect([made.file, made.book.id]).toEqual(['Imported/emberfall-spells-2.sheetbook', 'emberfall-spells-2']);
	});

	it('refuses a new kind called like one that is there', async () => {
		const at = await bench();
		expect(await at.writer.imports.look(asked(SPELLS, { kind: { name: 'spell' } }))).toEqual({ ok: false, said: 'Emberfall already has a kind called Spell. Choose it under Kind.' });
	});

	it('writes hostile names safely', async () => {
		const at = await bench();
		const hostile = JSON.stringify(SPELLS.map((one, nth) => (nth > 2 ? one : { ...one, index: ['__proto__', 'constructor', '../../x/con'][nth], constructor: 'x' })));
		await done(at, asked(hostile.replaceAll('"constructor":"x"', '"__proto__":{"a":1},"constructor":"x"'), { book: { name: '../../x/con' } }));
		expect(entries(at, 'imported/x-con.sheetbook').slice(0, 3).map(({ id }) => id)).toEqual(['proto', 'constructor', 'x-con']);
		expect((entries(at, 'imported/x-con.sheetbook')[0]?.fields as JsonObject).constructor).toBe('x');
		expect(Object.prototype).not.toHaveProperty('a');
	});
});

describe('an update', () => {
	const imported = async (more: Partial<ImportRequest> = {}, books: readonly string[] = [], games: readonly string[] = []): Promise<Bench> => {
		const at = await bench(EMBERFALL_FILES, books, games);
		await done(at, asked(SPELLS, more));
		at.writes.length = 0;
		return at;
	};

	it('says what is new, changed and gone, writes it in one, and stays an unchanged import', async () => {
		const at = await imported();
		const first = await plan(at, again(SPELLS_NEXT));
		expect([counts(first), first.changed, first.marked]).toEqual([[1, 3, 1], false, false]);
		await done(at, again(SPELLS_NEXT));
		expect(at.writes).toEqual([`process ${BOOK}`]);
		expect(entries(at)).toHaveLength(13);
		expect(wasChanged(root(at))).toBe(false);
		expect(counts(await plan(at, again(SPELLS_NEXT)))).toEqual([0, 0, 1]);
	});

	it('takes what is gone out only where told to', async () => {
		const at = await imported();
		await done(at, again(SPELLS_NEXT, { remove: true }));
		expect(entries(at).map(({ id }) => id)).not.toContain('undertow');
		expect(entries(at)).toHaveLength(12);
	});

	it('keeps both pages of a list read a page at a time', async () => {
		const at = await bench();
		const [one, two] = [SPELLS.slice(0, 6), SPELLS.slice(6)];
		await done(at, asked(one));
		await done(at, again(two));
		await done(at, again(one));
		expect(entries(at)).toHaveLength(12);
	});

	it('keeps the book\'s name, what it updates, its kinds and unknown keys', async () => {
		const own = await imported();
		await own.outside(BOOK, JSON.stringify({ ...root(own), book: { id: 'emberfall-spells', name: 'Mine', updates: 'core-rules' }, note: 'kept' }));
		await done(own, again(SPELLS_NEXT));
		expect(root(own)).toMatchObject({ book: { name: 'Mine', updates: 'core-rules' }, note: 'kept', kinds: [{ id: 'rite' }] });
	});

	it('stays changed once it was, through every later update, and back after Undo', async () => {
		const at = await imported({}, [], []);
		at.held.books = ['emberfall/emberfall-spells'];
		const saved = await at.writer.save({ system: 'emberfall', kind: 'rite', book: { id: 'emberfall-spells', name: 'Emberfall spells' }, file: BOOK, id: null, base: {}, spelled: undefined, typed: { name: 'My own' } });
		expect(saved.state).toBe('saved');
		const before = at.text(BOOK);
		expect(await plan(at, again(SPELLS_NEXT))).toMatchObject({ changed: true, marked: true });
		at.held.books = [];
		const { undo } = await done(at, again(SPELLS_NEXT));
		const after = at.text(BOOK);
		if (undo === null) throw new Error('no way back');
		expect(await at.writer.imports.undo(undo)).toBeNull();
		expect(at.text(BOOK)).toBe(before);
		expect((await plan(at, again(SPELLS_NEXT))).changed).toBe(true);
		await at.outside(BOOK, after);
		for (const file of [SPELLS, SPELLS_NEXT]) {
			expect((await plan(at, again(file))).changed).toBe(true);
			await done(at, again(file));
			expect(entries(at).map(({ name }) => name)).toContain('My own');
		}
	});

	it('keeps the variables its book lists, with their numbers and unknown keys, and asks first once one was added', async () => {
		const at = await imported();
		at.held.books = ['emberfall/emberfall-spells'];
		expect((await plan(at, again(SPELLS_NEXT))).changed).toBe(false);
		await at.writer.variables.add({ system: 'emberfall', book: SPELLS_BOOK }, [{ id: 'tide', name: 'Tide' }]);
		await at.outside(BOOK, at.text(BOOK).replace('"name": "Tide"', '"name": "Tide", "weight": 2.50'));
		expect((await plan(at, again(SPELLS_NEXT))).changed).toBe(true);
		await done(at, again(SPELLS_NEXT));
		expect(root(at).variables).toEqual([{ id: 'tide', name: 'Tide', weight: 2.5 }]);
		expect(at.text(BOOK)).toContain('"weight": 2.50');
	});

	const SPELLS_BOOK = { id: 'emberfall-spells', name: 'Emberfall spells' };

	it('is of an unchanged book after a delete is taken back', async () => {
		const at = await imported();
		at.held.books = ['emberfall/emberfall-spells'];
		const raw = await at.raw('emberfall-spells/kindle');
		const address = { system: 'emberfall', kind: 'rite', book: SPELLS_BOOK, file: BOOK, id: 'kindle' };
		let cut: Parameters<typeof at.writer.putBack>[1] | null = null;
		await at.writer.remove({ ...address, base: raw }, (one) => (cut = one));
		expect(wasChanged(root(at))).toBe(true);
		if (cut === null) throw new Error('nothing was cut');
		await at.writer.putBack(address, cut);
		expect(wasChanged(root(at))).toBe(false);
	});

	it('is of a changed one after an entry of it is saved, and after a kind is added', async () => {
		const edited = await imported();
		edited.held.books = ['emberfall/emberfall-spells'];
		const base = await edited.raw('emberfall-spells/kindle');
		const saved = await edited.writer.save({ system: 'emberfall', kind: 'rite', book: SPELLS_BOOK, file: BOOK, id: 'kindle', base, spelled: undefined, typed: { name: 'Kindling' } });
		expect(saved.state).toBe('saved');
		expect((await plan(edited, again(SPELLS_NEXT))).changed).toBe(true);

		const widened = await imported();
		widened.held.books = ['emberfall/emberfall-spells'];
		const crew = { tag: 'a', name: 'Crew', type: 'number' as const, filter: false };
		const added = await widened.writer.kinds.save({ system: 'emberfall', book: SPELLS_BOOK, id: null, file: null, base: {}, spelled: undefined, typed: { name: 'Vessel', added: [crew] } });
		expect(added).toMatchObject({ state: 'saved', file: BOOK });
		expect((await plan(widened, again(SPELLS_NEXT))).changed).toBe(true);
	});

	it('refuses to take back what was changed since', async () => {
		const at = await imported();
		const { undo } = await done(at, again(SPELLS_NEXT));
		await at.outside(BOOK, `${at.text(BOOK)} `);
		const was = at.text(BOOK);
		expect(undo === null ? null : await at.writer.imports.undo(undo)).toBe('Emberfall spells was changed, moved or replaced after the update, so it was left as it is.');
		expect(at.text(BOOK)).toBe(was);
	});

	it.each([
		['no import key', (held: JsonObject) => ({ ...held, import: undefined })],
		['a broken one', (held: JsonObject) => ({ ...held, import: { ...(held.import as JsonObject), fields: 'x' } })],
	])('never writes a book with %s, whatever its id and its mark', async (_, change) => {
		const at = await imported();
		at.held.books = ['emberfall/emberfall-spells'];
		await at.outside(BOOK, JSON.stringify(change(root(at))));
		const was = at.text(BOOK);
		expect(await at.writer.imports.look(again(SPELLS_NEXT))).toMatchObject({ ok: false, said: expect.stringContaining('was not made by an import') as string });
		expect(at.writes).toEqual([]);
		expect(at.text(BOOK)).toBe(was);
	});

	it('refuses a book in several files, and one a broken file may add to', async () => {
		const at = await imported();
		const { import: _, ...more } = root(at);
		await at.app.vault.create(`${EMBERFALL_PATH}/more.json`, JSON.stringify({ ...more, entries: [] }));
		expect(await at.writer.imports.look(again(SPELLS_NEXT))).toEqual({ ok: false, said: 'Emberfall spells is in 2 files, so it cannot be updated. Import this as a new book.' });
		await at.outside('more.json', '{"book": {"id": "emberfall-spells"}, "entries": [{"id": "lamp-oil"');
		expect(await at.writer.imports.look(again(SPELLS_NEXT))).toMatchObject({ ok: false, said: expect.stringMatching(/^more\.json is not valid JSON/) as string });
	});

	it('writes nothing where the files are not what was shown', async () => {
		const at = await imported();
		const request = again(SPELLS_NEXT);
		const showed = await plan(at, request);
		await at.outside(BOOK, JSON.stringify({ ...root(at), entries: entries(at).slice(1) }));
		const was = at.text(BOOK);
		const outcome = await at.writer.imports.write(request, showed);
		expect(outcome.state === 'moved' && counts(outcome.plan)).toEqual([2, 2, 1]);
		expect(at.text(BOOK)).toBe(was);
	});
});

describe('a write that fails', () => {
	it('says what was written, and pressing again finishes with nothing twice', async () => {
		const at = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const { vault } = at.app;
		const create = vault.create.bind(vault);
		vault.create = () => Promise.reject(new Error('ENOSPC: no space left on device, open \'/Users/x/y\''));
		const outcome = await run(at, asked(SPELLS));
		expect(outcome).toMatchObject({
			state: 'failed',
			said: `Not finished. ${BOOK} could not be written: ENOSPC: no space left on device. Rite was added to system.json, and no entries were written. Try again.`,
			made: { game: null, kind: 'rite' },
		});
		vault.create = create;
		const system = at.text('system.json');
		await done(at, again(SPELLS, { book: { name: 'Emberfall spells' } }));
		expect(at.text('system.json')).toBe(system);
		expect(entries(at)).toHaveLength(12);
	});

	it('clears the mark a book of its id once had, and leaves it where the book is not made', async () => {
		const at = await bench(EMBERFALL_FILES, ['emberfall/my-table', 'emberfall/emberfall-spells']);
		const { vault } = at.app;
		const create = vault.create.bind(vault);
		vault.create = () => Promise.reject(new Error('ENOSPC'));
		expect((await run(at, asked(SPELLS))).state).toBe('failed');
		expect([...at.held.books].sort()).toEqual(['emberfall/emberfall-spells', 'emberfall/my-table']);
		vault.create = create;
		await done(at, asked(SPELLS));
		expect(at.held.books).toEqual(['emberfall/my-table']);
		expect(root(at).book).toMatchObject({ id: 'emberfall-spells' });
	});

	it('writes no entries where system.json cannot be written, and says why before the press', async () => {
		const at = await bench({ ...EMBERFALL_FILES }, [], ['emberfall']);
		at.app.vault.process = () => Promise.reject(new Error('EROFS: read-only file system'));
		expect(await run(at, asked(SPELLS))).toMatchObject({ state: 'failed', said: expect.stringContaining('system.json could not be written') as string, made: null });
		expect(at.writes).toEqual([]);
	});
});

describe('a newer edition', () => {
	const fields = EMBERFALL_SYSTEM.kinds[0]?.fields;
	const first = async (): Promise<Bench> => {
		const at = await bench();
		await done(at, asked(SPELLS, { kind: { id: 'spell' } }, { fields }));
		return at;
	};
	const second = (more: Partial<ImportRequest> = {}): ImportRequest => asked(SPELLS_EDITION, { kind: { id: 'spell' }, book: { name: 'Second edition' }, ...more }, { fields });

	it('is offered by kind and id, and writes nothing of it unless chosen', async () => {
		const at = await first();
		expect((await plan(at, second())).editions.map(({ book, shared }) => [book.id, shared])).toEqual([['emberfall-spells', 12]]);
		expect((await plan(at, second({ kind: RITE }))).editions).toEqual([]);
		await done(at, second());
		expect(root(at, 'imported/second-edition.sheetbook').book).toEqual({ id: 'second-edition', name: 'Second edition' });
	});

	it('writes what it updates, and the reader shows the newer of each', async () => {
		const at = await first();
		await done(at, second({ updates: { id: 'emberfall-spells', name: 'Emberfall spells' } }));
		const system = await at.compendiums.open('emberfall');
		if (system === null) throw new Error('no game');
		expect(isReplaced(system, 'emberfall-spells/kindle')).toBe(true);
		expect(isReplaced(system, 'second-edition/kindle')).toBe(false);
		expect(wasChanged(root(at, 'imported/second-edition.sheetbook'))).toBe(false);
	});

	it('writes nothing where the chosen book is gone at the press', async () => {
		const at = await first();
		const request = second({ updates: { id: 'emberfall-spells', name: 'Emberfall spells' } });
		const showed = await plan(at, request);
		await at.app.vault.delete(at.file(BOOK));
		at.writes.length = 0;
		expect(await at.writer.imports.write(request, showed)).toEqual({
			state: 'refused',
			said: 'Emberfall spells is no longer in Emberfall, or shares too few entries now. Check Newer version of and press Import again.',
		});
		expect(at.writes).toEqual([]);
	});
});

describe('the modules of an import', () => {
	it('ask the network for nothing', () => {
		const about = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((path) => /(?:^|\/)(?:compendium-import|import-)[^/]*\.ts$/.test(path) && !path.endsWith('.test.ts') && !path.startsWith('test/'));
		expect(about.length).toBeGreaterThan(8);
		for (const path of about) expect(readFileSync(join('src', path), 'utf8')).not.toMatch(/requestUrl|\bfetch\b|XMLHttpRequest/);
	});

	it('read a chosen file as the tests give it', () => {
		expect(chosen(SPELLS).name).toBe('emberfall-spells.json');
	});
});

describe('an imported book whose file was given another name, or has a copy', () => {
	const REFUSED = 'Emberfall spells was changed, moved or replaced after the update, so it was left as it is.';
	/** The book under a name, in a game where it is the user's or not. */
	async function under(path: string): Promise<Bench> {
		const at = await bench();
		await done(at, asked(SPELLS));
		if (path !== BOOK) await at.app.vault.rename(at.file(BOOK), `${EMBERFALL_PATH}/${path}`);
		at.writes.length = 0;
		return at;
	}
	/** An update, and the way back from it. */
	async function updated(at: Bench): Promise<NonNullable<(ImportOutcome & { state: 'done' })['undo']>> {
		const { undo } = await done(at, again(SPELLS_NEXT));
		if (undo === null) throw new Error('no way back');
		return undo;
	}

	it.each([
		['renamed', 'imported/spells-of-mine.sheetbook'],
		['moved within the game', 'emberfall-spells.sheetbook'],
		['converted', BOOK],
	])('is put back by Undo where it was %s since', async (_, to) => {
		const from = to === BOOK ? 'imported/emberfall-spells.json' : BOOK;
		const at = await under(from);
		const before = at.text(from);
		const undo = await updated(at);
		expect(at.text(from)).not.toBe(before);
		await at.app.vault.rename(at.file(from), `${EMBERFALL_PATH}/${to}`);
		expect(await at.writer.imports.undo(undo)).toBeNull();
		expect(at.text(to)).toBe(before);
	});

	/** The book's file, in the folder of a second game. */
	async function toAnother({ app, file }: Bench): Promise<void> {
		await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Saltmarsh`);
		await app.vault.create(`${COMPENDIUM_FOLDER}/Saltmarsh/system.json`, JSON.stringify({ system: { id: 'saltmarsh', name: 'Saltmarsh' }, kinds: [] }));
		await app.vault.rename(file(BOOK), `${COMPENDIUM_FOLDER}/Saltmarsh/emberfall-spells.sheetbook`);
	}

	it.each<[string, (at: Bench) => Promise<unknown>]>([
		['deleted', (at) => at.app.vault.delete(at.file(BOOK))],
		['moved out of the compendium folder', (at) => at.app.vault.rename(at.file(BOOK), 'emberfall-spells.sheetbook')],
		['moved out of the game\'s folder', (at) => at.app.vault.rename(at.file(BOOK), `${COMPENDIUM_FOLDER}/emberfall-spells.sheetbook`)],
		['moved into another game', (at) => toAnother(at)],
		['moved into another game, and its own cannot be read', async (at) => {
			await toAnother(at);
			await at.outside('system.json', '{');
		}],
	])('is left alone by Undo where it was %s', async (_, change) => {
		const at = await under(BOOK);
		const undo = await updated(at);
		await change(at);
		const now = at.app.vault.getFiles().map(({ path }) => [path, at.app.vault.rawContent(path)]);
		expect(await at.writer.imports.undo(undo)).toBe(REFUSED);
		expect(at.app.vault.getFiles().map(({ path }) => [path, at.app.vault.rawContent(path)])).toEqual(now);
	});

	it.each([
		['one of its name in the new ending', 'imported/emberfall-spells.json', BOOK],
		['the original of what is a copy now', 'imported/emberfall-spells 1.sheetbook', BOOK],
	])('is left alone by Undo where %s came', async (_, from, arrives) => {
		const at = await under(from);
		const undo = await updated(at);
		const after = at.text(from);
		await at.app.vault.create(`${EMBERFALL_PATH}/${arrives}`, after);
		expect(await at.writer.imports.undo(undo)).toBe(REFUSED);
		expect([at.text(from), at.text(arrives)]).toEqual([after, after]);
	});

	it.each([
		[BOOK, 'imported/emberfall-spells 1.sheetbook'],
		['imported/emberfall-spells.json', 'imported/emberfall-spells 1.json'],
		['imported/emberfall-spells.json', 'imported/emberfall-spells 1.sheetbook'],
		[BOOK, 'imported/emberfall-spells 1.json'],
		[BOOK, 'imported/emberfall-spells.json'],
		['imported/spells-of-mine.sheetbook', 'imported/emberfall-spells 1.sheetbook'],
	])('is updated in %s, and put back there, beside %s, which stays as it was', async (used, other) => {
		const at = await under(used);
		const before = at.text(used);
		await at.app.vault.create(`${EMBERFALL_PATH}/${other}`, before);
		at.writes.length = 0;
		const undo = await updated(at);
		expect(at.writes).toEqual([`process ${used}`]);
		expect([at.text(used) === before, at.text(other)]).toEqual([false, before]);
		expect(await at.writer.imports.undo(undo)).toBeNull();
		expect([at.text(used), at.text(other)]).toEqual([before, before]);
	});

	it('has a copy that stays one when an update replaces nearly all of it', async () => {
		const other = 'imported/emberfall-spells 1.sheetbook';
		const at = await under(BOOK);
		const before = at.text(BOOK);
		await at.app.vault.create(`${EMBERFALL_PATH}/${other}`, before);
		// One entry it has, and the rest are new.
		const [first] = SPELLS;
		const next = [first, ...SPELLS.slice(1).map((one, index) => ({ ...one, index: `new-${index}`, name: `New ${index}` }))];
		const { undo } = await done(at, again(next, { remove: true }));
		const system = await at.compendiums.open('emberfall');
		const its = system?.entries.filter(({ tie }) => tie.startsWith('emberfall-spells/')).map(({ tie }) => tie);
		expect([system?.copies, its?.length, its?.filter((tie) => tie.includes('/new-')).length]).toEqual([[other], 12, 11]);
		expect(at.text(other)).toBe(before);
		if (undo === null) throw new Error('no way back');
		expect(await at.writer.imports.undo(undo)).toBeNull();
		expect([at.text(BOOK), at.text(other)]).toEqual([before, before]);
	});

	it('is not written where the other ending arrives in the middle of an update', async () => {
		const from = 'imported/emberfall-spells.json';
		const at = await under(from);
		const before = at.text(from);
		const request = again(SPELLS_NEXT);
		const made = await plan(at, request);
		arrivesMidWrite(at, BOOK, before);
		const outcome = await at.writer.imports.write(request, made);
		expect(at.text(from)).toBe(before);
		expect(outcome).toMatchObject({ state: 'failed', said: 'imported/emberfall-spells.json changed just now. No entries were written. Try again.' });
		expect(at.text(BOOK)).toBe(before);
		// Pressed again, it is the one that is used now.
		await done(at, request);
		expect([at.text(from), at.text(BOOK) === before]).toEqual([before, false]);
	});

	it('is updated and put back in a copy that is the book now where another book changed before, and stops once where it changes in the middle', async () => {
		const from = 'imported/emberfall-spells 1.sheetbook';
		const at = await under(from);
		const before = at.text(from);
		const request = again(SPELLS_NEXT);
		const made = await plan(at, request);
		const change = (): Promise<void> => at.outside('core-rules.json', `${at.text('core-rules.json')}\n`);
		midWrite(at, change);
		expect(await at.writer.imports.write(request, made)).toMatchObject({ state: 'failed', said: expect.stringContaining(`${from} changed just now.`) as string });
		expect(at.text(from)).toBe(before);
		await change();
		const outcome = await at.writer.imports.write(request, made);
		if (outcome.state !== 'done' || outcome.undo === null) throw new Error('no way back');
		const after = at.text(from);
		midWrite(at, change);
		expect(await at.writer.imports.undo(outcome.undo)).toBe(REFUSED);
		expect(at.text(from)).toBe(after);
		await change();
		expect(await at.writer.imports.undo(outcome.undo)).toBeNull();
		expect(at.text(from)).toBe(before);
	});

	it('is not updated where a part of it arrives under its own name in the middle, which the update was not made for', async () => {
		const from = 'imported/embers.sheetbook';
		const at = await under(from);
		const before = at.text(from);
		const whole = JSON.parse(before) as { entries: unknown[] };
		const part = JSON.stringify({ ...whole, entries: whole.entries.slice(0, 2) });
		const request = again(SPELLS_NEXT);
		const made = await plan(at, request);
		arrivesMidWrite(at, BOOK, part);
		expect(await at.writer.imports.write(request, made)).toMatchObject({ state: 'failed', said: expect.stringContaining(`${from} changed just now.`) as string });
		expect([at.text(from), at.text(BOOK)]).toEqual([before, part]);
	});

	it('is not written in a copy where its original arrives in the middle and the game cannot be read by then', async () => {
		const from = 'imported/emberfall-spells 1.sheetbook';
		const at = await under(from);
		const before = at.text(from);
		const undo = await updated(at);
		const after = at.text(from);
		await at.outside('system.json', '{');
		arrivesMidWrite(at, BOOK, before);
		expect(await at.writer.imports.undo(undo)).toBe(REFUSED);
		expect([at.text(from), at.text(BOOK)]).toEqual([after, before]);
	});

	it('is not updated in a copy where both happen once the update is decided', async () => {
		const from = 'imported/emberfall-spells 1.sheetbook';
		const at = await under(from);
		const before = at.text(from);
		const request = again(SPELLS_NEXT);
		const made = await plan(at, request);
		const openAt = at.compendiums.openAt.bind(at.compendiums);
		let asked = 0;
		at.compendiums.openAt = async (id) => {
			if (++asked === 2) {
				await at.app.vault.create(`${EMBERFALL_PATH}/${BOOK}`, before);
				await at.outside('system.json', '{');
			}
			return openAt(id);
		};
		expect(await at.writer.imports.write(request, made)).toMatchObject({ state: 'failed', said: expect.stringContaining(`${from} changed just now.`) as string });
		expect([at.text(from), at.text(BOOK)]).toEqual([before, before]);
	});

	it('is made under a name that neither ending has', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'imported/emberfall-spells.json': { book: { id: 'friend', name: 'Friend' }, entries: [] } });
		expect((await plan(at, asked(SPELLS))).file).toBe('imported/emberfall-spells-2.sheetbook');
	});
});
