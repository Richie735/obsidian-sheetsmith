// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { SaveVariableRequest } from './compendium-variable-writer';
import type { CutItem, JsonObject } from './parse/compendium-edit';
import type { TypedVariable } from './parse/compendium-typed-variable';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, GAME_FILE, MY_TABLE } from './test/compendium-example';
import { bench, Bench, midWrite, TABLE } from './test/compendium-writer-bench';

const MINE = 'homebrew/my-table.json';
const ARMOR = { id: 'armor', name: 'Armor', also: ['AR'], heading: 'Defense', weight: 2.5 };
const WARD = { id: 'ward', name: 'Ward' };
/** The game's own file with these, as a person writes one, with a key nothing knows. */
const listing = (variables: unknown): string => `${JSON.stringify({ ...EMBERFALL_SYSTEM, variables, note: 2.5 }, null, 2).replace(/2\.5\b/g, '2.50')}\n`;
const uses = (id: string, change: string): Record<string, unknown> => ({ id, kind: 'spell', name: `Uses ${id}`, modifiers: [{ change, applies: 'always' }] });
const book = (id: string, more: Record<string, unknown>): Record<string, unknown> => ({ book: { id, name: `Book ${id}` }, entries: [], ...more });

const owned = (variables: unknown = [ARMOR, WARD], more: Record<string, unknown> = {}): Promise<Bench> =>
	bench({ [GAME_FILE]: listing(variables), ...more }, ['emberfall/mine'], ['emberfall']);

const asks = (typed: TypedVariable, more: Partial<SaveVariableRequest> = {}): SaveVariableRequest => ({
	system: 'emberfall', book: null, id: 'ward', file: GAME_FILE, base: WARD, spelled: undefined, typed, ...more,
});
const fresh = (typed: TypedVariable, more: Partial<SaveVariableRequest> = {}): SaveVariableRequest => asks(typed, { id: null, file: null, base: {}, ...more });
const listed = async ({ compendiums }: Bench): Promise<string[]> => (await compendiums.open('emberfall'))?.variables.map(({ id }) => id) ?? [];

describe("a variable in the user's own game", () => {
	it('changes in place, and no other byte of the file does', async () => {
		const at = await owned();
		const before = at.text(GAME_FILE);
		expect(await at.writer.variables.save(asks({ name: 'Shield' }))).toMatchObject({ state: 'saved', id: 'ward', file: GAME_FILE, entry: { id: 'ward', name: 'Shield' } });
		expect(at.text(GAME_FILE)).toBe(before.replace('"Ward"', '"Shield"'));
	});

	it('keeps the spelling of its numbers, and is answered with it', async () => {
		const at = await owned();
		expect(await at.writer.variables.save(asks({ also: [] }, { id: 'armor', base: ARMOR }))).toMatchObject({ entry: { id: 'armor', name: 'Armor', heading: 'Defense', weight: 2.5 }, spelled: { weight: '2.50' } });
		expect(at.text(GAME_FILE)).toContain('"weight": 2.50');
		expect(at.text(GAME_FILE)).not.toContain('"also"');
	});

	it('is added to the game\'s own file, under the spelling its name gives', async () => {
		const at = await owned(undefined);
		const reserved: unknown[] = [];
		expect(await at.writer.variables.save(fresh({ name: 'Armor class' }, { reserve: (...said) => void reserved.push(said) }))).toMatchObject({ state: 'saved', book: null, id: 'armor_class', file: GAME_FILE });
		expect(reserved).toEqual([['armor_class', null]]);
		expect(await listed(at)).toEqual(['armor', 'ward', 'armor_class']);
	});

	it('changes no entry when it is renamed', async () => {
		const at = await owned([WARD], { 'mine.sheetbook': book('mine', { entries: [uses('a', 'ward += 1')] }) });
		const before = at.text('mine.sheetbook');
		await at.writer.variables.save(asks({ name: 'Shield' }));
		expect(at.text('mine.sheetbook')).toBe(before);
		expect(at.writes).toEqual([`process ${GAME_FILE}`]);
	});

	it('stays in the book it is in, where that is the user\'s, and is refused where it is not', async () => {
		const files = { 'mine.sheetbook': book('mine', { variables: [WARD] }), 'theirs.sheetbook': book('theirs', { variables: [{ id: 'lull', name: 'Lull' }] }) };
		const at = await owned([ARMOR], files);
		const before = [at.text(GAME_FILE), at.text('theirs.sheetbook')];
		expect(await at.writer.variables.save(asks({ name: 'W' }, { book: { id: 'mine', name: 'Mine' }, file: 'mine.sheetbook' }))).toMatchObject({ state: 'saved', file: 'mine.sheetbook' });
		const lull = asks({ name: 'L' }, { book: { id: 'theirs', name: 'Theirs' }, file: 'theirs.sheetbook', id: 'lull', base: { id: 'lull', name: 'Lull' } });
		expect(await at.writer.variables.save(lull)).toMatchObject({ state: 'refused', why: 'mark' });
		expect(await at.writer.variables.remove(lull, () => undefined)).toMatchObject({ state: 'refused', why: 'mark' });
		expect([at.text(GAME_FILE), at.text('theirs.sheetbook')]).toEqual(before);
		await at.own.mark('emberfall', 'theirs');
		expect(await at.writer.variables.save(lull)).toMatchObject({ state: 'saved' });
	});

	it('asks where the file came to say something else of it, and says where it is gone', async () => {
		const at = await owned();
		await at.outside(GAME_FILE, listing([ARMOR, { ...WARD, name: 'Shell' }]));
		expect(await at.writer.variables.save(asks({ heading: 'H' }))).toMatchObject({ state: 'changed', now: { name: 'Shell' } });
		await at.outside(GAME_FILE, listing([ARMOR]));
		expect(await at.writer.variables.save(asks({ heading: 'H' }))).toEqual({ state: 'gone', file: GAME_FILE });
		expect(await at.writer.variables.save(asks({ heading: 'H' }, { again: true }))).toMatchObject({ state: 'saved', entry: { ...WARD, heading: 'H' } });
		expect(await listed(at)).toEqual(['armor', 'ward']);
	});

	it('is not added to what is no list, and the kinds still save', async () => {
		const at = await owned({ hp: 1 });
		const before = at.text(GAME_FILE);
		expect(await at.writer.variables.save(fresh({ name: 'Ward' }))).toMatchObject({ state: 'refused', said: `The "variables" of ${GAME_FILE} is not a list. Make it a list, then add this.` });
		expect(at.text(GAME_FILE)).toBe(before);
		expect(await at.writer.kinds.rename('emberfall', 'Emberfall', 'Other')).toMatchObject({ state: 'saved' });
	});
});

describe('a changed spelling', () => {
	const unread = { 'broken.sheetbook': '{', 'mine.sheetbook': book('mine', { entries: [uses('a', 'armor plus 2')] }) };

	it('is saved while nothing uses it, whatever could not be read', async () => {
		const at = await owned([WARD], unread);
		expect(await at.writer.variables.save(asks({ id: 'shield' }))).toMatchObject({ state: 'saved', id: 'shield', entry: { id: 'shield', name: 'Ward' } });
		expect(await listed(at)).toEqual(['shield']);
	});

	it('is refused once an entry uses the old one, one that came between the form and the write included', async () => {
		const at = await owned([WARD], { 'mine.sheetbook': book('mine', {}) });
		midWrite(at, () => at.outside('mine.sheetbook', JSON.stringify(book('mine', { entries: [uses('a', 'ward += 1')] }))));
		const before = at.text(GAME_FILE);
		expect(await at.writer.variables.save(asks({ id: 'shield' }))).toMatchObject({ state: 'refused', said: '1 entry now uses ward: Uses a. Put the spelling back to save.' });
		await at.outside('mine.sheetbook', JSON.stringify(book('mine', { entries: ['a', 'b', 'c', 'd', 'e'].map((id) => uses(id, 'ward += 1')) })));
		expect(await at.writer.variables.save(asks({ id: 'shield' }))).toMatchObject({ said: '5 entries now use ward: Uses a, Uses b, Uses c and 2 more. Put the spelling back to save.' });
		expect(at.text(GAME_FILE)).toBe(before);
		expect(await at.writer.variables.save(asks({ id: 'ward', name: 'Shield' }))).toMatchObject({ state: 'saved' });
	});

	it('is refused where a file lists it, for a new one too, and not where only capitals differ', async () => {
		const at = await owned([ARMOR, WARD], { 'theirs.sheetbook': book('theirs', { variables: [{ id: 'lull', name: 'Lull' }] }) });
		expect(await at.writer.variables.save(asks({ id: 'lull' }))).toMatchObject({ said: 'Lull already uses lull. Choose another.' });
		expect(await at.writer.variables.save(fresh({ name: 'Armor' }))).toMatchObject({ said: 'Armor already uses armor. Choose another.' });
		expect(await at.writer.variables.save(fresh({ name: 'Armor', id: 'sum' }))).toMatchObject({ said: expect.stringContaining('already means something') as string });
		expect(await at.writer.variables.save(fresh({ name: 'Armor', id: 'Armor' }))).toMatchObject({ state: 'saved', id: 'Armor' });
	});

	it('does not stand in the way of one that another file lists too', async () => {
		const at = await owned([WARD], { 'theirs.sheetbook': book('theirs', { variables: [WARD] }) });
		expect(await at.writer.variables.save(asks({ name: 'Shield' }))).toMatchObject({ state: 'saved' });
	});
});

describe("a game that is not the user's", () => {
	it('gets nothing: each way to add writes to their book', async () => {
		const at = await bench({ ...EMBERFALL_FILES, [GAME_FILE]: listing([ARMOR]) });
		const before = at.text(GAME_FILE);
		expect(await at.writer.variables.save(fresh({ name: 'Ward' }))).toMatchObject({ state: 'refused', why: 'mark' });
		expect(await at.writer.variables.add({ system: 'emberfall', book: null }, [WARD])).toMatchObject({ state: 'refused', why: 'mark' });
		expect(await at.writer.variables.save(fresh({ name: 'Ward' }, { book: TABLE }))).toMatchObject({ state: 'saved', file: MINE });
		expect(await at.writer.variables.add({ system: 'emberfall', book: TABLE }, [{ id: 'tide', name: 'Tide' }])).toMatchObject({ state: 'added', file: MINE });
		expect((JSON.parse(at.text(MINE)) as JsonObject).variables).toEqual([WARD, { id: 'tide', name: 'Tide' }]);
		expect(at.text(GAME_FILE)).toBe(before);
	});

	it('takes the file of a book that lists some already', async () => {
		const more = 'homebrew/my-table-more.json';
		const at = await bench({ ...EMBERFALL_FILES, [more]: { book: TABLE, variables: [WARD], entries: [] } });
		expect(await at.writer.variables.save(fresh({ name: 'Tide' }, { book: TABLE }))).toMatchObject({ state: 'saved', file: more });
	});

	it('makes a book where there is none, which has no way back', async () => {
		const at = await bench(EMBERFALL_FILES, []);
		const added = await at.writer.variables.add({ system: 'emberfall', book: { id: 'homebrew', name: 'Homebrew' }, newBook: true }, [WARD]);
		expect(added).toMatchObject({ state: 'added', file: 'homebrew/homebrew.sheetbook', undo: null });
		expect(at.held.books).toEqual(['emberfall/homebrew']);
		expect(await listed(at)).toEqual(['ward']);
		expect((await at.compendiums.open('emberfall'))?.problems).toEqual([]);
	});
});

it('is not saved under a spelling that unsaved text waits under', async () => {
	const at = await owned([ARMOR]);
	const said = 'Unsaved text for ward is waiting, from when a file listed it. Save or discard that first.';
	expect(await at.writer.variables.save(fresh({ name: 'Ward' }, { besides: ['ward'] }))).toEqual({ state: 'refused', said });
	expect(await at.writer.variables.save(asks({ id: 'ward' }, { id: 'armor', base: ARMOR, besides: ['ward'] }))).toEqual({ state: 'refused', said });
	expect(at.writes).toEqual([]);
});

describe('several at once', () => {
	const many = ['tide', 'keel', '@crew'].map((id) => ({ id, name: `Name ${id}` }));

	it('are one write, and go in one', async () => {
		const at = await owned();
		const before = at.text(GAME_FILE);
		const added = await at.writer.variables.add({ system: 'emberfall', book: null }, [...many, { id: 'ward', name: 'Again' }]);
		if (added.state !== 'added') throw new Error(added.said);
		expect(added.added.map(({ id }) => id)).toEqual(['tide', 'keel', '@crew']);
		expect(at.writes).toEqual([`process ${GAME_FILE}`]);
		expect(await listed(at)).toEqual(['armor', 'ward', 'tide', 'keel', '@crew']);
		expect(await at.writer.variables.takeBack({ system: 'emberfall', ...added })).toEqual({ state: 'back', file: GAME_FILE });
		expect(at.text(GAME_FILE)).toBe(before);
	});

	it('stay where the file changed since', async () => {
		const at = await owned();
		const added = await at.writer.variables.add({ system: 'emberfall', book: null }, many);
		if (added.state !== 'added') throw new Error(added.said);
		const now = `${at.text(GAME_FILE)}\n`;
		await at.outside(GAME_FILE, now);
		expect(await at.writer.variables.takeBack({ system: 'emberfall', ...added })).toMatchObject({ state: 'refused', said: `${GAME_FILE} changed since. Delete the variables one by one.` });
		expect(at.text(GAME_FILE)).toBe(now);
	});

	it('are none where each is listed by now', async () => {
		const at = await owned();
		expect(await at.writer.variables.add({ system: 'emberfall', book: null }, [WARD])).toMatchObject({ state: 'refused' });
		expect(at.writes).toEqual([]);
	});
});

describe('a delete and its way back', () => {
	async function deleted(at: Bench, more: Partial<SaveVariableRequest> = {}): Promise<CutItem> {
		let kept: CutItem | null = null;
		const outcome = await at.writer.variables.remove(asks({}, more), (cut) => (kept = cut));
		if (outcome.state !== 'deleted' || kept === null) throw new Error(JSON.stringify(outcome));
		return kept;
	}

	it('gives the file its bytes again', async () => {
		const at = await owned();
		const before = at.text(GAME_FILE);
		const cut = await deleted(at, { id: 'armor', base: ARMOR });
		expect(await listed(at)).toEqual(['ward']);
		expect(await at.writer.variables.putBack(asks({}, { id: 'armor' }), cut)).toEqual({ state: 'back', file: GAME_FILE });
		expect(at.text(GAME_FILE)).toBe(before);
	});

	it('leaves the one of another file used, and back is used first again', async () => {
		const at = await owned([WARD], { 'theirs.sheetbook': book('theirs', { variables: [{ ...WARD, name: 'Theirs' }] }) });
		const names = async (): Promise<string[]> => (await at.compendiums.open('emberfall'))?.variables.map(({ name }) => name) ?? [];
		const before = at.text(GAME_FILE);
		const cut = await deleted(at);
		expect(await names()).toEqual(['Theirs']);
		expect(await at.writer.variables.putBack(asks({}), cut)).toMatchObject({ state: 'back' });
		expect(await names()).toEqual(['Ward']);
		expect(at.text(GAME_FILE)).toBe(before);
	});

	it('takes only the first of two in one file, and gives it back though the file changed since', async () => {
		const second = { ...WARD, name: 'Second' };
		const at = await owned([WARD, second]);
		const cut = await deleted(at);
		expect((JSON.parse(at.text(GAME_FILE)) as JsonObject).variables).toEqual([second]);
		await at.outside(GAME_FILE, listing([second, ARMOR]));
		expect(await at.writer.variables.putBack(asks({}), cut)).toMatchObject({ state: 'back' });
		expect((JSON.parse(at.text(GAME_FILE)) as JsonObject).variables).toEqual([WARD, second, ARMOR]);
	});

	it('is refused only where its own file gained the spelling since', async () => {
		const at = await owned();
		const cut = await deleted(at);
		await at.outside(GAME_FILE, listing([ARMOR, { ...WARD, name: 'New' }]));
		expect(await at.writer.variables.putBack(asks({}), cut)).toMatchObject({ state: 'refused', said: `ward was added to ${GAME_FILE} since. Delete that one first.` });
	});

	it('makes its book again where that is gone', async () => {
		const at = await owned([], { 'mine.sheetbook': book('mine', { variables: [WARD] }) });
		const mine = { book: { id: 'mine', name: 'Mine' }, file: 'mine.sheetbook' };
		const cut = await deleted(at, mine);
		await at.app.vault.delete(at.file('mine.sheetbook'));
		expect(await at.writer.variables.putBack(asks({}, mine), cut)).toEqual({ state: 'back', file: 'mine.sheetbook' });
		expect(await listed(at)).toEqual(['ward']);
	});
});

it('leaves a game with no list as it is, whatever else is saved in it', async () => {
	const at = await bench({ ...EMBERFALL_FILES, 'core-rules.json': CORE_RULES, [MINE]: MY_TABLE }, ['emberfall/my-table'], ['emberfall']);
	await at.writer.kinds.rename('emberfall', 'Emberfall', 'Other');
	await at.writer.save(await at.request('my-table/salt-oath', { name: 'Other' }));
	expect(at.writes).toEqual([`process ${GAME_FILE}`, `process ${MINE}`]);
	expect(at.text(GAME_FILE)).not.toContain('variables');
	expect(at.text(MINE)).not.toContain('variables');
});
