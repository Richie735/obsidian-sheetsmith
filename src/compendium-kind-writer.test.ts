// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { SaveKindRequest } from './compendium-kind-writer';
import type { CutItem, JsonObject } from './parse/compendium-edit';
import type { TypedKind } from './parse/compendium-typed-kind';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, GAME_FILE, MY_TABLE } from './test/compendium-example';
import { arrivesMidWrite, Bench, bench, COPIED, TABLE, twice } from './test/compendium-writer-bench';
import { COMPENDIUM_FOLDER } from './test/emberfall-vault';
import { sharedEnds } from './test/json-forms';

const MINE = 'homebrew/my-table.json';
const MORE = 'homebrew/my-table-more.json';
const [SPELL, KNACK] = EMBERFALL_SYSTEM.kinds;
const mishap: TypedKind = { added: [{ tag: 'a', name: 'Mishap', type: 'prose', filter: false }] };
const vessel: TypedKind = { name: 'Vessel', added: [{ tag: 'a', name: 'Crew', type: 'number', filter: true }] };
const MISHAP = { id: 'mishap', name: 'Mishap', type: 'prose' };
const VESSEL = { id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number', filter: true }] };

/** What is asked where the book holds nothing of the kind yet. */
const toBook = (typed: TypedKind, more: Partial<SaveKindRequest> = {}): SaveKindRequest => ({
	system: 'emberfall', book: TABLE, id: 'spell', file: null, base: {}, spelled: undefined, typed, ...more,
});
const toGame = (typed: TypedKind, more: Partial<SaveKindRequest> = {}): SaveKindRequest => ({
	system: 'emberfall', book: null, id: 'spell', file: GAME_FILE, base: SPELL as JsonObject, spelled: undefined, typed, ...more,
});
const kinds = (text: string): unknown => (JSON.parse(text) as { kinds?: unknown }).kinds;
const problems = async ({ compendiums }: Bench): Promise<readonly unknown[]> => (await compendiums.open('emberfall'))?.problems ?? ['no game'];

describe("a kind in a game that is not the user's", () => {
	it("puts a new field and a new kind in their book, and system.json keeps its bytes", async () => {
		const made = await bench();
		const { writer, text, writes } = made;
		const [game, before] = [text(GAME_FILE), text(MINE)];
		expect(await writer.kinds.save(toBook(mishap))).toMatchObject({ state: 'saved', file: MINE, id: 'spell', entry: { id: 'spell', fields: [MISHAP] } });
		expect(await writer.kinds.save(toBook(vessel, { id: null }))).toMatchObject({ state: 'saved', file: MINE, id: 'vessel' });
		expect(JSON.parse(text(MINE))).toEqual({ ...(JSON.parse(before) as object), kinds: [{ id: 'spell', fields: [MISHAP] }, VESSEL] });
		expect(text(GAME_FILE)).toBe(game);
		expect(writes).toEqual([`process ${MINE}`, `process ${MINE}`]);
		expect(await problems(made)).toEqual([]);
	});

	it('goes into the one book chosen, and no other changes', async () => {
		const { writer, text } = await bench(EMBERFALL_FILES, ['emberfall/my-table', 'emberfall/core-rules']);
		const before = text(MINE);
		await writer.kinds.save(toBook(mishap, { book: CORE_RULES.book }));
		expect(kinds(text('core-rules.json'))).toEqual([{ id: 'spell', fields: [MISHAP] }]);
		expect(text(MINE)).toBe(before);
	});

	it.each([
		['the one that declares this kind', { [MINE]: { ...MY_TABLE, kinds: [VESSEL] }, [MORE]: { book: TABLE, kinds: [{ id: 'spell', fields: [] }], entries: [] } }, MORE],
		['else the one that declares any', { [MINE]: MY_TABLE, [MORE]: { book: TABLE, kinds: [VESSEL], entries: [] } }, MORE],
		['else the one named for the book', { 'homebrew/a.json': { book: TABLE, entries: [] }, [MINE]: MY_TABLE }, MINE],
		['else the first by path', { [MINE]: MY_TABLE, [MORE]: { book: TABLE, entries: [] } }, MINE],
	])('of several files takes %s', async (_, files, into) => {
		const { writer, compendiums } = await bench({ ...EMBERFALL_FILES, ...files });
		const opened = await compendiums.openAt('emberfall');
		expect(opened === null ? null : writer.kinds.fileFor(opened, TABLE, 'spell')).toBe(into);
		expect(await writer.kinds.save(toBook(mishap))).toMatchObject({ state: 'saved', file: into });
	});

	it('makes a book with an empty list of entries where there is none, which reads with nothing wrong', async () => {
		const made = await bench(EMBERFALL_FILES, []);
		const { writer, text, held } = made;
		const homebrew = { id: 'homebrew', name: 'Homebrew' };
		expect(await writer.kinds.save(toBook(vessel, { id: null, book: homebrew, newBook: true }))).toMatchObject({ file: 'homebrew/homebrew.sheetbook' });
		expect(JSON.parse(text('homebrew/homebrew.sheetbook'))).toEqual({ book: homebrew, kinds: [VESSEL], entries: [] });
		expect(held.books).toEqual(['emberfall/homebrew']);
		expect(await problems(made)).toEqual([]);
	});

	it('is refused in what is not marked, even when asked directly', async () => {
		const { writer, writes, text, own } = await bench(EMBERFALL_FILES, []);
		const before = [text(GAME_FILE), text(MINE)];
		const { kinds: kind } = writer;
		const cut: CutItem = { element: '{"id":"spell"}', cut: '{"id":"spell"}', at: 0, left: '', after: null };
		const said = 'Emberfall is not marked as yours, so it is not changed.';
		expect(await kind.save(toGame({ name: 'Spells' }))).toEqual({ state: 'refused', why: 'mark', said });
		expect(await kind.save(toGame(vessel, { id: null, base: {} }))).toMatchObject({ why: 'mark' });
		expect(await kind.remove(toGame({}), () => undefined)).toMatchObject({ why: 'mark' });
		expect(await kind.putBack(toGame({}), cut)).toMatchObject({ why: 'mark' });
		expect(await kind.rename('emberfall', 'Emberfall', 'Mine')).toMatchObject({ why: 'mark' });
		expect(await kind.save(toBook(mishap))).toMatchObject({ why: 'mark' });
		// A book's mark is not the game's, nor the other way round.
		await own.mark('emberfall', 'my-table');
		expect(await kind.save(toGame({ name: 'Spells' }))).toMatchObject({ why: 'mark' });
		await own.takeBack('emberfall', 'my-table');
		await own.markGame('emberfall');
		expect(await kind.save(toBook(mishap))).toMatchObject({ why: 'mark' });
		expect([text(GAME_FILE), text(MINE)]).toEqual(before);
		expect(writes).toEqual([]);
	});
});

it('asks of a part that came to be there with a name only where another was typed', async () => {
	const files = { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds: [{ id: 'knack', name: 'Gift', fields: [] }] } };
	const { writer, text } = await bench(files);
	const asked = toBook({ name: 'Present', ...mishap }, { id: 'knack' });
	expect(await writer.kinds.save(asked)).toMatchObject({ state: 'changed', now: { name: 'Gift' } });
	expect(await writer.kinds.save({ ...asked, typed: { name: ' Gift ', ...mishap } })).toMatchObject({ state: 'saved' });
	expect(kinds(text(MINE))).toEqual([{ id: 'knack', name: 'Gift', fields: [MISHAP] }]);
});

describe("a kind in the user's own game", () => {
	it('changes one value and no other byte', async () => {
		const pretty = `${JSON.stringify(EMBERFALL_SYSTEM, null, 2)}\n`;
		const { writer, text, writes } = await bench({ ...EMBERFALL_FILES, [GAME_FILE]: pretty }, [], ['emberfall']);
		expect(await writer.kinds.save(toGame({ fields: { range: { name: 'Reach' } } }))).toMatchObject({ state: 'saved', file: GAME_FILE });
		expect(text(GAME_FILE)).toBe(pretty.replace('"Range"', '"Reach"'));
		expect(await writer.kinds.rename('emberfall', 'Emberfall', 'Cinderfall')).toMatchObject({ state: 'saved', entry: { name: 'Cinderfall' } });
		expect(text(GAME_FILE)).toBe(pretty.replace('"Range"', '"Reach"').replace('"Emberfall"', '"Cinderfall"'));
		expect(writes).toEqual([`process ${GAME_FILE}`, `process ${GAME_FILE}`]);
	});

	it('takes a new kind, under an id nothing declares', async () => {
		const { writer, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const before = text(GAME_FILE);
		const asked = toGame({ name: 'Spell' }, { id: null, base: {}, file: null, besides: ['spell-2'] });
		expect(await writer.kinds.save(asked)).toMatchObject({ state: 'saved', id: 'spell-3', entry: { id: 'spell-3', name: 'Spell' } });
		const { start, end } = sharedEnds(before, text(GAME_FILE));
		expect(start + end).toBe(before.length);
	});

	it.each([
		['has changed', { ...EMBERFALL_SYSTEM, kinds: [{ ...SPELL, name: 'Charm' }, KNACK] }, { state: 'changed', file: GAME_FILE, now: { name: 'Charm' } }],
		['is gone', { ...EMBERFALL_SYSTEM, kinds: [KNACK] }, { state: 'gone', file: GAME_FILE }],
	])('asks where it %s, and writes nothing', async (_, now, outcome) => {
		const { writer, outside, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		await outside(GAME_FILE, JSON.stringify(now));
		expect(await writer.kinds.save(toGame({ name: 'Spells' }))).toMatchObject(outcome);
		expect(text(GAME_FILE)).toBe(JSON.stringify(now));
	});

	it('is saved where only another kind changed, or the order', async () => {
		const { writer, outside, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		await outside(GAME_FILE, JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [{ ...KNACK, name: 'Gift' }, SPELL] }));
		expect(await writer.kinds.save(toGame({ name: 'Spells' }))).toMatchObject({ state: 'saved' });
		expect(kinds(text(GAME_FILE))).toEqual([{ ...KNACK, name: 'Gift' }, { ...SPELL, name: 'Spells' }]);
	});

	it.each([
		['no JSON', '{ "system":', /^system\.json is not valid JSON at line 1/],
		['no system', JSON.stringify({ kinds: [SPELL] }), /names no system/],
		['no list', JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: {} }), /has no "kinds" list/],
	])('is refused in a system.json that holds %s, which stays as it is', async (_, now, said) => {
		const { writer, compendiums, outside, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const opened = await compendiums.openAt('emberfall');
		if (opened === null) throw new Error('no game');
		// Changed as it is saved, when the game was read already.
		compendiums.openAt = async () => opened;
		await outside(GAME_FILE, now);
		const outcome = await writer.kinds.save(toGame({ name: 'Spells' }));
		expect(outcome).toMatchObject({ state: 'refused', said: expect.stringMatching(said) as string });
		expect(text(GAME_FILE)).toBe(now);
	});

	it('takes no id a book that cannot be read may hold', async () => {
		const files = { ...EMBERFALL_FILES, 'friend.json': '{ "book": { "id": "friend", "name": "Friend" }, "kinds": [{ "id": "vessel" }],, "entries": [] }' };
		const { writer } = await bench(files);
		expect(await writer.kinds.save(toBook(vessel, { id: null }))).toMatchObject({ state: 'saved', id: 'vessel-2' });
	});

	it('is not written in a system.json that came to be of another game', async () => {
		const { app, writer, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const read = app.vault.readBinary.bind(app.vault);
		// Another device's copy, which the app has not heard of.
		const other = new TextEncoder().encode(text(GAME_FILE).replace('"id":"emberfall"', '"id":"stranger"'));
		expect(new TextDecoder().decode(other)).toContain('stranger');
		app.vault.readBinary = (file) => (file.path.endsWith(GAME_FILE) ? Promise.resolve(other.buffer) : read(file));
		app.vault.process = () => Promise.reject(new Error('it was written'));
		expect(await writer.kinds.save(toGame({ name: 'Charm' }))).toMatchObject({ state: 'gone', file: GAME_FILE });
		expect(await writer.kinds.save(toGame({ name: 'Charm' }, { again: true }))).toMatchObject({ state: 'failed' });
		expect(await writer.kinds.rename('emberfall', 'Emberfall', 'Cinderfall')).toMatchObject({ state: 'failed', said: 'system.json keeps changing. Try again in a moment.' });
	});

	it('refuses a field under an id that the kind has come to have', async () => {
		const files = { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds: [{ id: 'spell', fields: [MISHAP] }] } };
		const again = { added: [{ tag: 'a', id: 'mishap', name: 'Mishap', type: 'text', filter: false }] } as const;
		const { writer, writes } = await bench(files, ['emberfall/my-table'], ['emberfall']);
		const said = 'Spell has a field with the id "mishap" already. Remove Mishap here, then try again.';
		expect(await writer.kinds.save(toGame(again))).toEqual({ state: 'refused', said });
		// The same where the file holds nothing of the kind yet.
		const empty = await bench(files, ['emberfall/core-rules']);
		expect(await empty.writer.kinds.save(toBook(again, { book: CORE_RULES.book }))).toEqual({ state: 'refused', said });
		expect([...writes, ...empty.writes]).toEqual([]);
	});

	it('refuses a mark taken back while the file was being read', async () => {
		const { app, writer, own, text } = await bench(EMBERFALL_FILES, [], ['emberfall']);
		const before = text(GAME_FILE);
		const read = app.vault.readBinary.bind(app.vault);
		app.vault.readBinary = async (file) => {
			const bytes = await read(file);
			await own.takeBackGame('emberfall');
			return bytes;
		};
		expect(await writer.kinds.save(toGame({ name: 'Spells' }))).toMatchObject({ state: 'refused', why: 'mark' });
		expect(text(GAME_FILE)).toBe(before);
	});

	it('decides again where another file came to declare the kind', async () => {
		const { app, writer, outside, text } = await bench(EMBERFALL_FILES, ['emberfall/my-table'], ['emberfall']);
		const read = app.vault.readBinary.bind(app.vault);
		let once = true;
		app.vault.readBinary = async (file) => {
			const bytes = await read(file);
			if (once) {
				once = false;
				await outside(MINE, JSON.stringify({ ...MY_TABLE, kinds: [{ id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'text' }] }] }));
			}
			return bytes;
		};
		// Its id is taken by then, though nothing in system.json changed.
		expect(await writer.kinds.save(toGame(mishap))).toMatchObject({ state: 'saved', entry: { fields: [...(SPELL?.fields ?? []), { ...MISHAP, id: 'mishap-2' }] } });
		expect(kinds(text(MINE))).toHaveLength(1);
	});
});

describe('deleting a kind', () => {
	it("takes out one file's part, and puts it back byte for byte", async () => {
		const files = { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds: [{ id: 'spell', fields: [MISHAP] }] } };
		const { writer, text } = await bench(files);
		const before = [text(GAME_FILE), text(MINE)];
		let cut: CutItem | null = null;
		const asked = toBook({}, { file: MINE, base: { id: 'spell', fields: [MISHAP] } });
		expect(await writer.kinds.remove(asked, (what) => (cut = what))).toEqual({ state: 'deleted', file: MINE });
		expect(kinds(text(MINE))).toEqual([]);
		expect(text(GAME_FILE)).toBe(before[0]);
		if (cut === null) throw new Error('nothing was cut');
		expect(await writer.kinds.putBack(asked, cut)).toEqual({ state: 'back', file: MINE });
		expect([text(GAME_FILE), text(MINE)]).toEqual(before);
		expect(await writer.kinds.putBack(asked, cut)).toMatchObject({ state: 'refused' });
	});
});

describe('a kind whose first of two is deleted', () => {
	it('comes back byte for byte while the file is as the delete left it', async () => {
		const files = { ...EMBERFALL_FILES, [GAME_FILE]: { ...EMBERFALL_SYSTEM, kinds: [SPELL, KNACK, { id: 'Spell', name: 'Second' }] } };
		const { writer, text, outside } = await bench(files, [], ['emberfall']);
		const before = text(GAME_FILE);
		let cut: CutItem | null = null;
		expect(await writer.kinds.remove(toGame({}), (what) => (cut = what))).toMatchObject({ state: 'deleted' });
		if (cut === null) throw new Error('nothing was cut');
		const left = text(GAME_FILE);
		expect(await writer.kinds.putBack(toGame({}), cut)).toEqual({ state: 'back', file: GAME_FILE });
		expect(text(GAME_FILE)).toBe(before);
		await outside(GAME_FILE, `${left} `);
		expect(await writer.kinds.putBack(toGame({}), cut)).toMatchObject({ state: 'refused' });
	});
});

describe('a part that was moved to another file of its book and changed there', () => {
	it('is asked about once it is saved again, and then saved there', async () => {
		const base = { id: 'spell', fields: [MISHAP] };
		const now = { id: 'spell', fields: [MISHAP, { id: 'cost', name: 'Cost', type: 'text' }] };
		const { writer, text } = await bench({ ...EMBERFALL_FILES, [MORE]: { book: TABLE, kinds: [now], entries: [] } });
		const asked = toBook({ fields: { mishap: { name: 'Mine' } } }, { file: 'homebrew/old.json', base });
		expect(await writer.kinds.save(asked)).toEqual({ state: 'gone', file: 'homebrew/old.json' });
		expect(await writer.kinds.save({ ...asked, again: true })).toEqual({ state: 'changed', file: MORE, now });
		expect(await writer.kinds.save({ ...asked, base: now })).toMatchObject({ state: 'saved', file: MORE });
		expect(kinds(text(MORE))).toEqual([{ ...now, fields: [{ ...MISHAP, name: 'Mine' }, now.fields[1]] }]);
	});
});

describe('a file that a save makes', () => {
	it('is not made where the mark was taken back while it was decided', async () => {
		const { app, writer, own, writes, file, text } = await bench();
		await app.vault.delete(file(MINE));
		writes.length = 0;
		const base = { id: 'spell', fields: [MISHAP] };
		const reserve = (): void => void own.takeBack('emberfall', 'my-table');
		expect(await writer.kinds.save(toBook({ name: 'Charm' }, { file: MINE, base, again: true, reserve }))).toMatchObject({ state: 'refused', why: 'mark' });
		expect(writes).toEqual([]);
		expect(text(MINE)).toBe('NO FILE');
	});

	it('keeps the mark of a new book that another save has just made', async () => {
		const { writer, own, held, text } = await bench(EMBERFALL_FILES, []);
		// Settings that take a moment to be written, so each would find the other's mark or its file.
		const mark = own.mark.bind(own);
		own.mark = async (...book) => {
			await mark(...book);
			await new Promise((resolve) => window.setTimeout(resolve, 5));
		};
		const making = (name: string): SaveKindRequest => toBook({ name }, { id: null, book: { id: 'homebrew', name: 'Homebrew' }, newBook: true });
		const [first, second] = await Promise.all([writer.kinds.save(making('Vessel')), writer.kinds.save(making('Relic'))]);
		expect([first.state, second.state].sort()).toEqual(['failed', 'saved']);
		expect(kinds(text('homebrew/homebrew.sheetbook'))).toHaveLength(1);
		expect(held.books).toEqual(['emberfall/homebrew']);
	});
});

describe('a new game', () => {
	it('takes no id a system.json that cannot be read may hold, so its mark opens no other', async () => {
		const { app, writer, compendiums, held } = await bench();
		const good = '{ "system": { "id": "mistvale", "name": "Mistvale, the box" }, "kinds": [] }';
		await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Core`);
		const core = await app.vault.create(`${COMPENDIUM_FOLDER}/Core/system.json`, good.replace(', "kinds"', ',, "kinds"'));
		expect(await writer.kinds.create('Mistvale', () => undefined)).toMatchObject({ state: 'saved', id: 'mistvale-2' });
		await app.vault.modify(core, good);
		expect(held.games).toEqual(['mistvale-2']);
		expect((await compendiums.openAt('mistvale-2'))?.folder).toBe(`${COMPENDIUM_FOLDER}/Mistvale`);
		expect(await writer.kinds.rename('mistvale', 'Mistvale, the box', 'Mine')).toMatchObject({ state: 'refused', why: 'mark' });
	});

	it('has no folder where a file sits', async () => {
		const { app, writer, writes } = await bench();
		await app.vault.create(`${COMPENDIUM_FOLDER}/Cinder`, 'a file');
		writes.length = 0;
		const said = `"Cinder" is a file in "${COMPENDIUM_FOLDER}" already. Give the game another name.`;
		expect(writer.kinds.folderFor('cinder')).toEqual({ ok: false, said });
		expect(await writer.kinds.create('cinder', () => undefined)).toEqual({ state: 'refused', said });
		expect(writes).toEqual([]);
	});

	it('makes its folder and its system.sheetbook, marked before either is there', async () => {
		const { app, writer, held } = await bench();
		const order: string[] = [];
		const make = app.vault.create.bind(app.vault);
		app.vault.create = async (path, data) => {
			order.push(`${path}, marked ${held.games.join()}`);
			return make(path, data);
		};
		const heard: string[] = [];
		const outcome = await writer.kinds.create('Cinder: fall', (id) => heard.push(id));
		expect(outcome).toEqual({ state: 'saved', id: 'cinder-fall', file: 'Cinder fall/system.sheetbook', entry: { id: 'cinder-fall', name: 'Cinder: fall' } });
		expect(order).toEqual([`${COMPENDIUM_FOLDER}/Cinder fall/system.sheetbook, marked cinder-fall`]);
		expect(heard).toEqual(['cinder-fall']);
		expect(JSON.parse(app.vault.rawContent(`${COMPENDIUM_FOLDER}/Cinder fall/system.sheetbook`) ?? '')).toEqual({
			system: { id: 'cinder-fall', name: 'Cinder: fall' },
			kinds: [],
		});
	});

	it('is unmarked again where nothing was made, and marked still where it was', async () => {
		const { app, writer, held } = await bench();
		app.vault.create = () => Promise.reject(new Error('EACCES: permission denied'));
		expect(await writer.kinds.create('Cinder', () => undefined)).toMatchObject({ state: 'failed', said: 'Cinder/system.sheetbook could not be written: EACCES: permission denied' });
		expect(held.games).toEqual([]);
		held.games = ['cinder'];
		await writer.kinds.create('Cinder', () => undefined);
		expect(held.games).toEqual(['cinder']);
	});

	it('takes an id no game has, and refuses a folder that has a game', async () => {
		const { app, writer } = await bench({ ...EMBERFALL_FILES, [GAME_FILE]: { ...EMBERFALL_SYSTEM, system: { id: 'cinder', name: 'Emberfall' } } });
		expect(await writer.kinds.create('Cinder', () => undefined)).toMatchObject({ id: 'cinder-2' });
		expect(await writer.kinds.create('EMBERFALL', () => undefined)).toMatchObject({
			state: 'refused',
			said: 'The folder "Emberfall" has a game already. Give this one another name.',
		});
		await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Kept`);
		await app.vault.create(`${COMPENDIUM_FOLDER}/Kept/notes.md`, 'mine');
		expect(writer.kinds.folderFor('kept')).toMatchObject({ ok: true, name: 'Kept', there: true });
		expect(await writer.kinds.create('kept', () => undefined)).toMatchObject({ state: 'saved', file: 'Kept/system.sheetbook' });
		expect(app.vault.rawContent(`${COMPENDIUM_FOLDER}/Kept/notes.md`)).toBe('mine');
		expect(writer.kinds.folderFor('??')).toMatchObject({ ok: false });
	});
});

describe('a file left out, for its name or as a copy', () => {
	const COST = { id: 'cost', name: 'Cost', type: 'text' };
	const PARTS = { ...MY_TABLE, kinds: [{ id: 'spell', fields: [COST] }] };
	const cost: TypedKind = { fields: { cost: { name: 'Price' } } };

	/** Every kind of write to a book's part, each on what the last left, with the file each went to. */
	async function everyWrite({ writer, compendiums }: Bench, file: string | null): Promise<unknown[]> {
		const outcomes: { state: string; file?: string }[] = [];
		outcomes.push(await writer.kinds.save(toBook(cost, { file, base: PARTS.kinds[0] as unknown as JsonObject })));
		const base = { id: 'spell', fields: [{ ...COST, name: 'Price' }] } as unknown as JsonObject;
		outcomes.push(await writer.kinds.save(toBook(mishap, { file, base })));
		outcomes.push(await writer.kinds.save(toBook(vessel, { id: null, file })));
		const now = { id: 'spell', fields: [{ ...COST, name: 'Price' }, MISHAP] } as unknown as JsonObject;
		let cut: CutItem | null = null;
		outcomes.push(await writer.kinds.remove(toBook({}, { file, base: now }), (what) => (cut = what)));
		// Gone from the game too: no other file still adds it.
		const spell = (await compendiums.open('emberfall'))?.kinds.find(({ id }) => id === 'spell');
		expect(spell?.fields).toHaveLength(SPELL?.fields.length ?? 0);
		if (cut === null) throw new Error('nothing was cut');
		outcomes.push(await writer.kinds.putBack(toBook({}, { file }), cut));
		return outcomes.map((one) => [one.state, one.file]);
	}
	const every = (file: string): unknown[] => [['saved', file], ['saved', file], ['saved', file], ['deleted', file], ['back', file]];

	const NAMED: readonly (readonly [string, string])[] = [['homebrew/my-table.sheetbook', 'homebrew/my-table.json']];
	it.each([...COPIED, ...NAMED])('is not written by any change to a kind: all go to %s, and %s stays as it was', async (used, other) => {
		for (const file of [used, other]) {
			const made = await bench(twice(used, other, PARTS));
			const before = made.text(other);
			expect(await everyWrite(made, file)).toEqual(every(used));
			expect(made.text(other)).toBe(before);
			expect(new Set(made.writes)).toEqual(new Set([`process ${used}`]));
		}
	});

	it.each(COPIED)('brings nothing back that was deleted from a book of kinds alone: %s, and %s as it was', async (used, other) => {
		const both = { id: 'spell', fields: [COST, MISHAP] };
		const made = await bench(twice(used, other, { book: TABLE, kinds: [both, VESSEL], entries: [] }));
		const before = made.text(other);
		const { kinds: writer } = made.writer;
		const added = async (): Promise<unknown> => {
			const all = (await made.compendiums.open('emberfall'))?.kinds ?? [];
			return [all.find(({ id }) => id === 'spell')?.fields.slice(SPELL?.fields.length).map(({ id }) => id), all.some(({ id }) => id === 'vessel')];
		};
		expect(await added()).toEqual([['cost', 'mishap'], true]);
		expect(await writer.save(toBook({ fields: { cost: { removed: true } } }, { file: used, base: both as unknown as JsonObject }))).toMatchObject({ state: 'saved', file: used });
		expect(await added()).toEqual([['mishap'], true]);
		expect(await writer.remove(toBook({}, { id: 'vessel', file: used, base: VESSEL as unknown as JsonObject }), () => undefined)).toMatchObject({ state: 'deleted', file: used });
		expect(await added()).toEqual([['mishap'], false]);
		expect(await writer.remove(toBook({}, { file: used, base: { id: 'spell', fields: [MISHAP] } as unknown as JsonObject }), () => undefined)).toMatchObject({ state: 'deleted', file: used });
		expect(await added()).toEqual([[], false]);
		expect(made.text(other)).toBe(before);
	});

	it.each([...COPIED, ...NAMED])('gets no new part where %s is there', async (used, other) => {
		const made = await bench(twice(used, other));
		const before = made.text(other);
		expect(await made.writer.kinds.save(toBook(mishap))).toMatchObject({ state: 'saved', file: used });
		expect(made.text(other)).toBe(before);
	});

	it('is the game\'s own .json, once there is a .sheetbook', async () => {
		const made = await bench({ ...EMBERFALL_FILES, 'system.sheetbook': EMBERFALL_SYSTEM }, [], ['emberfall']);
		const before = made.text(GAME_FILE);
		expect(await made.writer.kinds.save(toGame({ name: 'Spells' }))).toMatchObject({ state: 'saved', file: 'system.sheetbook' });
		expect(await made.writer.kinds.rename('emberfall', 'Emberfall', 'Mine')).toMatchObject({ state: 'saved', file: 'system.sheetbook' });
		expect(made.text(GAME_FILE)).toBe(before);
	});

	it.each([
		['of the game\'s own', 'system.sheetbook', GAME_FILE, (at: Bench) => at.writer.kinds.save(toGame({ name: 'Spells' }))],
		['of a book', 'homebrew/my-table.sheetbook', MINE, (at: Bench) => at.writer.kinds.save(toBook(mishap))],
	])('is one that a .sheetbook %s takes the name from in the middle of a write', async (_, arrives, held, write) => {
		const made = await bench(EMBERFALL_FILES, ['emberfall/my-table'], ['emberfall']);
		const before = made.text(held);
		arrivesMidWrite(made, arrives, before);
		expect(await write(made)).toMatchObject({ state: 'saved', file: arrives });
		expect(made.text(held)).toBe(before);
	});

	it.each(['json', 'sheetbook'])('is no reason to make a game where a system.%s is', async (ending) => {
		const { app, writer, writes, held } = await bench();
		await app.vault.createFolder(`${COMPENDIUM_FOLDER}/Kept`);
		await app.vault.create(`${COMPENDIUM_FOLDER}/Kept/System.${ending}`, '{');
		writes.length = 0;
		const said = 'The folder "Kept" has a game already. Give this one another name.';
		expect(writer.kinds.folderFor('kept')).toEqual({ ok: false, said });
		expect(await writer.kinds.create('kept', () => undefined)).toEqual({ state: 'refused', said });
		expect([writes, held.games]).toEqual([[], []]);
	});
});
