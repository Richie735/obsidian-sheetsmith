// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CompendiumWriter, SaveRequest } from './compendium-writer';
import type { OpenSystem } from './compendiums';
import { BYTE_ORDER_MARK } from './parse/compendium';
import type { CutItem, JsonObject } from './parse/compendium-edit';
import { TypedEntry } from './parse/compendium-typed';
import { answer, countWrites, enter, openEditorTab, pick, tick } from './test/compendium-editor-tab';
import { arrivesMidWrite, Bench, bench, COPIED, midWrite, TABLE, twice } from './test/compendium-writer-bench';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from './test/compendium-example';
import { EMBERFALL_PATH } from './test/emberfall-vault';
import { sharedEnds } from './test/json-forms';

const MINE = 'homebrew/my-table.json';
/** The same name, made again once its file went. */
const MADE_AGAIN = 'homebrew/my-table.sheetbook';

const range = (value: string): TypedEntry => ({ fields: { range: { type: 'text', value } } });
const level = (value: string): TypedEntry => ({ fields: { level: { type: 'number', value } } });
const LONG = 'my-table/long-tide-step';
const NEW: SaveRequest = {
	system: 'emberfall',
	kind: 'spell',
	book: TABLE,
	file: null,
	id: null,
	base: {},
	spelled: undefined,
	typed: { name: 'Salt wall', ...level('3') },
};

const book = (id: string, name: string, entries: readonly unknown[] = []): unknown => ({ book: { id, name }, entries });
const spell = (id: string, name = id): unknown => ({ id, kind: 'spell', name });
const knack = (id: string, name = id): unknown => ({ id, kind: 'knack', name });
const pretty = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

describe('a save', () => {
	it('changes one value and no other byte', async () => {
		const files = { ...EMBERFALL_FILES, [MINE]: pretty(EMBERFALL_FILES[MINE]) };
		const { writer, request, text, writes } = await bench(files);
		const before = text(MINE);
		const outcome = await writer.save(await request(LONG, range('60 paces')));
		expect(outcome).toMatchObject({ state: 'saved', file: MINE, id: 'long-tide-step' });
		const after = text(MINE);
		const { start, end } = sharedEnds(before, after);
		expect(before.slice(start, -end)).toBe('4');
		expect(after.slice(start, -end)).toBe('6');
		expect(writes).toEqual([`process ${MINE}`]);
	});

	it('keeps a number of a modifier retyped to say what one taken out said', async () => {
		const [first, second] = ['{ "change": "a += 1", "applies": "always", "ref": 100 }', '{ "change": "b += 1", "applies": "while on", "ref": 12345678901234567891 }'];
		const holding = (modifiers: string): string =>
			`{ "book": { "id": "my-table", "name": "My table" }, "entries": [ { "id": "ward", "kind": "spell", "name": "Ward", "modifiers": [ ${modifiers} ] } ] }`;
		const { writer, request, text } = await bench({ ...EMBERFALL_FILES, [MINE]: holding(`${first}, ${second}`) });
		const asked = await request('my-table/ward', {
			modifiers: [{ was: JSON.parse(second) as unknown, typed: { change: 'a += 1', applies: 'always' } }],
		});
		expect(await writer.save(asked)).toMatchObject({ state: 'saved' });
		expect(text(MINE)).toBe(holding(second.replace('b += 1', 'a += 1').replace('while on', 'always')));
	});

	it('writes nothing where the file already says it', async () => {
		const { writer, request, writes } = await bench();
		const [raw] = [(await request(LONG, {})).base];
		const said = (raw.fields as Record<string, string>).range as string;
		expect(await writer.save(await request(LONG, range(said)))).toMatchObject({ state: 'saved' });
		expect(writes).toEqual([]);
	});

	it('refuses a book with no mark, even when asked directly', async () => {
		const { writer, request, writes, own } = await bench(EMBERFALL_FILES, []);
		const asked = await request(LONG, range('60 paces'));
		expect(await writer.save(asked)).toEqual({
			state: 'refused',
			why: 'mark',
			said: 'My table is read-only, so it is not changed.',
		});
		expect(await writer.remove(asked, () => undefined)).toMatchObject({ state: 'refused', why: 'mark' });
		expect(await writer.save(NEW)).toMatchObject({ state: 'refused', why: 'mark' });
		expect(writes).toEqual([]);
		await own.mark('Emberfall', 'My-Table');
		expect(await writer.save(asked)).toMatchObject({ state: 'saved' });
	});

	it('refuses a mark taken back while the file was being read', async () => {
		const { app, writer, request, own, text } = await bench();
		const before = text(MINE);
		const asked = await request(LONG, range('60 paces'));
		const read = app.vault.readBinary.bind(app.vault);
		app.vault.readBinary = async (file) => {
			const bytes = await read(file);
			await own.takeBack('emberfall', 'my-table');
			return bytes;
		};
		expect(await writer.save(asked)).toMatchObject({ state: 'refused', why: 'mark' });
		expect(text(MINE)).toBe(before);
	});

	it('writes one change however often the callback runs', async () => {
		const { app, writer, text } = await bench();
		app.vault.process = async (file, change) => {
			const held = app.vault.rawContent(file.path) ?? '';
			change(held);
			const now = change(held);
			await app.vault.modify(file, now);
			return now;
		};
		const before = text(MINE);
		expect(await writer.save(NEW)).toMatchObject({ state: 'saved', id: 'salt-wall' });
		const entries = (JSON.parse(text(MINE)) as { entries: { id: string }[] }).entries;
		expect(entries.filter(({ id }) => id === 'salt-wall')).toHaveLength(1);
		expect(entries).toHaveLength((JSON.parse(before) as { entries: unknown[] }).entries.length + 1);
	});

	it('says why a write failed, and leaves the file', async () => {
		const { app, writer, request, text } = await bench();
		const before = text(MINE);
		app.vault.process = () => Promise.reject(new Error('EACCES: permission denied'));
		expect(await writer.save(await request(LONG, range('60 paces')))).toEqual({
			state: 'failed',
			said: `${MINE} could not be written: EACCES: permission denied`,
		});
		expect(text(MINE)).toBe(before);
	});

	it('writes nothing where the app hands over other text than the bytes hold, and says so after three', async () => {
		const { app, writer, request, text } = await bench();
		const before = text(MINE);
		let asked = 0;
		app.vault.process = async (file, change) => {
			asked++;
			return change(`${app.vault.rawContent(file.path) ?? ''} `);
		};
		expect(await writer.save(await request(LONG, range('60 paces')))).toEqual({
			state: 'failed',
			said: `${MINE} keeps changing. Try again in a moment.`,
		});
		expect(asked).toBe(3);
		expect(text(MINE)).toBe(before);
	});
});

/** What each row of the table does to the file, given its parsed book. */
type Book = { book: unknown; entries: { id: string; kind: string; name: string; fields: Record<string, unknown> }[] };
const parsed = (text: string): Book => JSON.parse(text) as Book;

describe('a file changed since it was read', () => {
	/** Run a change before the save, or after its bytes were read and before `process`. */
	async function saveWith(
		when: 'before Save' | 'before process',
		change: (at: Bench) => Promise<void>,
		typed: TypedEntry = range('60 paces'),
	): Promise<{ at: Bench; outcome: Awaited<ReturnType<CompendiumWriter['save']>> }> {
		const at = await bench();
		const asked = await at.request(LONG, typed);
		if (when === 'before Save') await change(at);
		else {
			const real = at.app.vault.process.bind(at.app.vault);
			let done = false;
			at.app.vault.process = async (file, fn) => {
				if (!done) {
					done = true;
					await change(at);
				}
				return real(file, fn);
			};
		}
		return { at, outcome: await at.writer.save(asked) };
	}

	describe.each(['before Save', 'before process'] as const)('%s', (when) => {
		it('takes the save where another entry came, changed or moved', async () => {
			const { at, outcome } = await saveWith(when, async ({ outside, text }) => {
				const now = parsed(text(MINE));
				now.entries.reverse();
				now.entries.unshift({ ...(spell('fog') as Book['entries'][0]) });
				await outside(MINE, `${JSON.stringify(now, null, '\t')}\r\n`);
			});
			expect(outcome).toMatchObject({ state: 'saved' });
			const now = at.text(MINE);
			expect(now.endsWith('}\r\n')).toBe(true);
			expect(parsed(now).entries[0]?.id).toBe('fog');
			expect(parsed(now).entries.find(({ id }) => id === 'long-tide-step')?.fields.range).toBe('60 paces');
		});

		it('asks where the same entry changed, and then writes only what was typed', async () => {
			const { at, outcome } = await saveWith(when, async ({ outside, text }) => {
				const now = parsed(text(MINE));
				const entry = now.entries.find(({ id }) => id === 'long-tide-step');
				Object.assign(entry?.fields ?? {}, { level: 7 });
				await outside(MINE, JSON.stringify(now));
			});
			expect(outcome).toMatchObject({ state: 'changed', file: MINE, now: { fields: { level: 7 } } });
			if (outcome.state !== 'changed') return;
			expect(parsed(at.text(MINE)).entries.find(({ id }) => id === 'long-tide-step')?.fields.level).toBe(7);
			const asked = await at.request(LONG, range('60 paces'));
			expect(await at.writer.save({ ...asked, base: outcome.now })).toMatchObject({ state: 'saved' });
			expect(parsed(at.text(MINE)).entries.find(({ id }) => id === 'long-tide-step')?.fields).toMatchObject({
				level: 7,
				range: '60 paces',
			});
		});

		it('takes what no field shows from the file, and asks nothing', async () => {
			const { at, outcome } = await saveWith(when, async ({ outside, text }) => {
				const now = parsed(text(MINE));
				Object.assign(now.entries.find(({ id }) => id === 'long-tide-step') ?? {}, { page: 40 });
				await outside(MINE, JSON.stringify(now));
			});
			expect(outcome).toMatchObject({ state: 'saved', entry: { page: 40 } });
			expect(at.text(MINE)).toContain('"page":40');
		});

		it('asks where the entry is gone', async () => {
			const { outcome } = await saveWith(when, async ({ outside, text }) => {
				const now = parsed(text(MINE));
				now.entries = now.entries.filter(({ id }) => id !== 'long-tide-step');
				await outside(MINE, JSON.stringify(now));
			});
			expect(outcome).toEqual({ state: 'gone', file: MINE });
		});

		it('refuses a file that no longer reads as one', async () => {
			const { at, outcome } = await saveWith(when, ({ outside }) => outside(MINE, '{ "book":'));
			expect(outcome.state).toBe('refused');
			expect('said' in outcome && outcome.said).toMatch(/^homebrew\/my-table\.json is not valid JSON at line 1\. Fix it/);
			expect(at.text(MINE)).toBe('{ "book":');
		});

		it('refuses where the kind is gone, and keeps the rest where a field is', async () => {
			const without = (cut: (kinds: typeof EMBERFALL_SYSTEM.kinds) => unknown) => async (at: Bench) =>
				at.outside('system.json', JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: cut(EMBERFALL_SYSTEM.kinds) }));
			const gone = await saveWith(when, without((kinds) => kinds.filter(({ id }) => id !== 'spell')));
			expect(gone.outcome).toEqual({
				state: 'refused',
				said: 'Emberfall has no kind called "spell" any more. Put it back in system.json or in a book, then try again.',
			});
			const field = await saveWith(
				when,
				without((kinds) => kinds.map((kind) => ({ ...kind, fields: kind.fields.filter(({ id }) => id !== 'range') }))),
			);
			expect(field.outcome).toMatchObject({ state: 'saved', entry: { fields: { range: '60 paces' } } });
		});
	});

	it('finds the entry in another file of its book, where a hand moved it', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		await at.app.vault.rename(at.file(MINE), `${EMBERFALL_PATH}/moved.json`);
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: 'moved.json' });
		expect(at.text(MINE)).toBe('NO FILE');
	});

	it('makes no file where its own was deleted, in between or on the way to the write', async () => {
		for (const when of ['read', 'asked', 'unheard'] as const) {
			const at = await bench();
			const asked = await at.request(LONG, range('60 paces'));
			const read = at.app.vault.readBinary.bind(at.app.vault);
			const real = at.app.vault.process.bind(at.app.vault);
			if (when === 'read') {
				at.app.vault.readBinary = async (file) => {
					const bytes = await read(file);
					await at.app.vault.delete(file);
					return bytes;
				};
			} else if (when === 'asked') {
				at.app.vault.process = async (file, change) => {
					await at.app.vault.delete(file);
					return real(file, change);
				};
			} else {
				// Off the disk, and the app has not heard: it lists the file still.
				const missing = (): Promise<never> => Promise.reject(new Error("ENOENT: no such file or directory, open '/Users/me/vault/my-table.json'"));
				at.app.vault.process = () => {
					at.app.vault.readBinary = missing;
					return missing();
				};
			}
			// One answer, which is where the entry went.
			expect(await at.writer.save(asked)).toEqual({ state: 'gone', file: MINE });
			if (when !== 'unheard') expect(at.text(MINE)).toBe('NO FILE');
			expect(at.writes.filter((one) => one.startsWith('create'))).toEqual([]);
		}
	});

	it('does not write a file that came to hold another book', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		const other = JSON.stringify({ ...parsed(at.text(MINE)), book: { id: 'other', name: 'Other' } });
		await at.outside(MINE, other);
		expect(await at.writer.save(asked)).toEqual({ state: 'gone', file: MINE });
		expect(at.text(MINE)).toBe(other);
	});

	it('saves it again: into the book, or into a file made for it where that went too', async () => {
		const at = await bench();
		const asked = { ...(await at.request(LONG, range('60 paces'))), again: true };
		await at.app.vault.delete(at.file(MINE));
		at.writes.length = 0;
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', id: 'long-tide-step', file: MADE_AGAIN });
		expect(at.writes).toEqual([`create ${MADE_AGAIN}`]);
		const made = parsed(at.text(MADE_AGAIN));
		expect(made.book).toEqual(TABLE);
		expect(made.entries).toHaveLength(1);
		expect(made.entries[0]).toMatchObject({ ...asked.base, fields: { range: '60 paces' } });
	});
});

describe('an entry the game leaves out', () => {
	it('is not said to be gone where another file of its book cannot be read', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'homebrew/more.json': `{ "book": ${JSON.stringify(TABLE)}, "entries": [{ "id": "long-tide-step", }] }` });
		const asked = await at.request(LONG, range('60 paces'));
		await at.outside(MINE, JSON.stringify(book('my-table', 'My table')));
		for (const again of [false, true]) {
			const outcome = await at.writer.save({ ...asked, again });
			expect('said' in outcome && outcome.said).toContain('homebrew/more.json is not valid JSON');
		}
		expect(at.writes).toEqual([]);
	});

	it.each([
		'{ "name": "[WIP] My table", "id": "my-table" }',
		'{ "name": "My {table}", "id": "my-table" }',
		'"id": "my-table", "name": "My table" }',
		'{ "id": "my-table, "name": "My table" }',
	].flatMap((said) => {
		const broken = `{ "book": ${said}, "entries": [{ "id": "long-tide-step", "kind": "spell" },] }`;
		// As typed, with the quotes a text editor made curly, and with others or none.
		return [broken, broken.replace(/"([^"]*)"/g, '\u201c$1\u201d'), broken.replaceAll('"', "'"), broken.replace('"long-tide-step"', 'long-tide-step')];
	}))('is not written twice where it was moved into a second file that broke: %s', async (broken) => {
		const at = await bench({ ...EMBERFALL_FILES, 'homebrew/more.json': broken });
		const asked = await at.request(LONG, range('60 paces'));
		const whole = at.text(MINE);
		await at.outside(MINE, JSON.stringify(book('my-table', 'My table')));
		for (const again of [false, true]) {
			const outcome = await at.writer.save({ ...asked, again });
			expect('said' in outcome && outcome.said).toContain('homebrew/more.json is not valid JSON');
		}
		// Nor by putting back what was deleted here before.
		await at.outside(MINE, whole);
		const cuts: CutItem[] = [];
		await at.writer.remove(await at.request(LONG, {}), (one) => cuts.push(one));
		const outcome = await at.writer.putBack(asked, cuts[0] as CutItem);
		expect('said' in outcome && outcome.said).toContain('homebrew/more.json is not valid JSON');
		expect(at.text(MINE)).not.toContain('long-tide-step');
	});

	it('is said to be gone, and saved again, where a file that cannot be read has nothing to do with it', async () => {
		// An entry under the book's id, and a file of the book that does not hold this one.
		for (const text of ['{ "book": { "id": "friend" }, "entries": [{ "id": "my-table", }] }', `{ "book": ${JSON.stringify(TABLE)}, "entries": [ }`]) {
			const at = await bench({ ...EMBERFALL_FILES, 'junk.json': text });
			const asked = await at.request(LONG, range('60 paces'));
			await at.outside(MINE, JSON.stringify(book('my-table', 'My table')));
			expect(await at.writer.save(asked)).toEqual({ state: 'gone', file: MINE });
			expect(await at.writer.save({ ...asked, again: true })).toMatchObject({ state: 'saved', file: MINE });
		}
	});

	it('says why a file could not be written, without where the vault is on the disk', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		at.app.vault.process = () => Promise.reject(new Error("EACCES: permission denied, open '/Users/me/vault/my-table.json'"));
		expect(await at.writer.save(asked)).toEqual({ state: 'failed', said: `${MINE} could not be written: EACCES: permission denied` });
	});

	it('is not saved again where the file came to hold it meanwhile', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		const whole = at.text(MINE);
		await at.outside(MINE, JSON.stringify(book('my-table', 'My table')));
		// Gone when it is looked for, and back when the file is read to add it.
		const read = at.app.vault.readBinary.bind(at.app.vault);
		let reads = 0;
		at.app.vault.readBinary = (file) => (++reads === 2 ? Promise.resolve(new TextEncoder().encode(whole).buffer) : read(file));
		expect(await at.writer.save({ ...asked, again: true })).toEqual({ state: 'failed', said: `${MINE} keeps changing. Try again in a moment.` });
		expect(at.writes).toEqual([]);
	});

	it('is not said to be gone, and is not saved again beside itself', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		await at.outside(MINE, at.text(MINE).replace('"id":"long-tide-step","kind":"spell"', '"id":"long-tide-step","kind":"spel"'));
		const before = at.text(MINE);
		expect(before).toContain('"spel"');
		at.writes.length = 0;
		const refused = {
			state: 'refused',
			said: '"long-tide-step" is in homebrew/my-table.json, but the game leaves it out. Give it a name, and a kind the game has, in a text editor.',
		};
		expect(await at.writer.save(asked)).toEqual(refused);
		expect(await at.writer.save({ ...asked, again: true })).toEqual(refused);
		expect(await at.writer.remove(asked, () => undefined)).toEqual(refused);
		expect(at.writes).toEqual([]);
		expect(at.text(MINE)).toBe(before);
	});
});

describe('a field its kind no longer has', () => {
	it('is asked about where the file changed it too', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		const kinds = EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, fields: kind.fields.filter(({ id }) => id !== 'range') }));
		await at.outside('system.json', JSON.stringify({ ...EMBERFALL_SYSTEM, kinds }));
		await at.outside(MINE, at.text(MINE).replace('40 paces', '90 paces'));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'changed', now: { fields: { range: '90 paces' } } });
		expect(at.text(MINE)).toContain('90 paces');
	});
});

describe('a file that may not be written', () => {
	it('is one that cannot be read at all, which is an answer and not a throw', async () => {
		const at = await bench();
		const asked = await at.request(LONG, range('60 paces'));
		const opened = await at.compendiums.openAt('emberfall');
		at.app.vault.readBinary = () => Promise.reject(new Error('EACCES'));
		const said = `${MINE} could not be read: EACCES. Check that it opens, then try again.`;
		expect(opened && (await at.writer.problemIn(opened, MINE))).toBe(said);
		expect(await at.writer.save(asked)).toEqual({ state: 'refused', said });
	});

	const latin = (): ArrayBuffer => {
		const text = `{\n "book": { "id": "latin", "name": "Latin" },\n "entries": [\n  { "id": "eclat", "kind": "spell", "name": "\u00c9clat" }\n ]\n}`;
		return Uint8Array.from(text, (letter) => letter.charCodeAt(0)).buffer;
	};

	it('is refused by its bytes, with the line and the fix', async () => {
		const at = await bench(EMBERFALL_FILES, ['emberfall/latin']);
		await at.app.vault.createBinary(`${EMBERFALL_PATH}/homebrew/latin.json`, latin());
		const before = new Uint8Array(await at.app.vault.readBinary(at.file('homebrew/latin.json')));
		const said =
			'homebrew/latin.json is not saved as UTF-8 text (line 4), so saving here would damage it. Save it as UTF-8 in a text editor, then try again.';
		const LATIN = { ...NEW, book: { id: 'latin', name: 'Latin' } };
		expect(await at.writer.save(LATIN)).toEqual({ state: 'refused', why: 'file', said });
		const opened = await at.compendiums.openAt('emberfall');
		expect(opened && (await at.writer.problemIn(opened, 'homebrew/latin.json'))).toBe(said);
		expect(opened && (await at.writer.problemIn(opened, MINE))).toBeNull();
		expect(new Uint8Array(await at.app.vault.readBinary(at.file('homebrew/latin.json')))).toEqual(before);
	});

	it('takes an accepted � and a byte order mark', async () => {
		const kept = `${BYTE_ORDER_MARK}${pretty(book('my-table', 'My table', [spell('odd', 'A � mark')]))}`;
		const at = await bench({ ...EMBERFALL_FILES, [MINE]: kept });
		expect(await at.writer.save(await at.request('my-table/odd', level('2')))).toMatchObject({ state: 'saved' });
		expect(at.text(MINE).startsWith(`${BYTE_ORDER_MARK}{`)).toBe(true);
		expect(at.text(MINE)).toContain('A � mark');
		// The app hands the mark over from a read straight after a write.
		const opened = await at.compendiums.openAt('emberfall');
		expect(opened?.system.byTie.get('my-table/odd')?.name).toBe('A � mark');
		expect(opened?.system.problems).toEqual([]);
	});

	it('is one whose entries are not a list, or whose fields would be erased', async () => {
		const at = await bench({ ...EMBERFALL_FILES, [MINE]: '{"book":{"id":"my-table"},"entries":{}}' });
		expect(await at.writer.save(NEW)).toMatchObject({ state: 'refused', said: expect.stringContaining('"entries" list') as string });
		const odd = await bench({
			...EMBERFALL_FILES,
			[MINE]: book('my-table', 'My table', [{ id: 'odd', kind: 'spell', name: 'Odd', fields: ['a'] }]),
		});
		expect(await odd.writer.save(await odd.request('my-table/odd', level('2')))).toMatchObject({
			state: 'refused',
			said: expect.stringMatching(/^homebrew\/my-table\.json: Its "fields" is not a set/) as string,
		});
		expect(odd.writes).toEqual([]);
	});
});

describe('where a new entry goes', () => {
	it('the end of the book, keys in the order the format writes them, its id told first', async () => {
		const at = await bench();
		const told: string[] = [];
		const outcome = await at.writer.save({
			...NEW,
			base: { replaces: 'core-rules/ember-lash', page: 3 },
			reserve: (id) => told.push(`${id}, ${at.writes.length} writes`),
		});
		expect(outcome).toMatchObject({ state: 'saved', id: 'salt-wall', file: MINE });
		expect(told).toEqual(['salt-wall, 0 writes']);
		const last = parsed(at.text(MINE)).entries.at(-1) ?? {};
		expect(Object.keys(last)).toEqual(['id', 'kind', 'name', 'replaces', 'fields', 'page']);
	});

	it('the first file that has its kind, or else the first by path', async () => {
		const at = await bench({
			...EMBERFALL_FILES,
			[MINE]: book('my-table', 'My table', [knack('a')]),
			'homebrew/n.json': book('my-table', 'My table', [spell('b')]),
			'homebrew/o.json': book('my-table', 'My table', [spell('c'), knack('d')]),
			'homebrew/p.json': book('my-table', 'My table', []),
		});
		expect(await at.writer.save(NEW)).toMatchObject({ file: 'homebrew/n.json' });
		const none = await bench({
			...EMBERFALL_FILES,
			[MINE]: book('my-table', 'My table', [knack('a')]),
			'homebrew/n.json': book('my-table', 'My table', [knack('b')]),
		});
		expect(await none.writer.save(NEW)).toMatchObject({ file: MINE });
	});

	it('an id free in every file of the book', async () => {
		const at = await bench({
			...EMBERFALL_FILES,
			[MINE]: book('my-table', 'My table', [knack('a')]),
			'homebrew/n.json': book('my-table', 'My table', [knack('SALT-wall')]),
		});
		expect(await at.writer.save(NEW)).toMatchObject({ id: 'salt-wall-2' });
	});

	it('a new book, made in one write that holds it and marked as the user\'s', async () => {
		const at = await bench();
		const HOME = { id: 'homebrew', name: 'Homebrew' };
		expect(await at.writer.save({ ...NEW, book: HOME, newBook: true })).toMatchObject({
			state: 'saved',
			file: 'homebrew/homebrew.sheetbook',
		});
		expect(at.writes).toEqual(['create homebrew/homebrew.sheetbook']);
		expect(parsed(at.text('homebrew/homebrew.sheetbook'))).toEqual({
			book: HOME,
			entries: [{ id: 'salt-wall', kind: 'spell', name: 'Salt wall', fields: { level: 3 } }],
		});
		expect(at.held.books).toEqual(['emberfall/my-table', 'emberfall/homebrew']);
	});

	it('a path and an id that are free, in the homebrew folder there is', async () => {
		const files = Object.fromEntries(Object.entries(EMBERFALL_FILES).filter(([path]) => !path.startsWith('homebrew/')));
		const at = await bench({ ...files, 'Homebrew/House.json': book('friend', 'Friend') });
		expect(
			await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true }),
		).toMatchObject({ file: 'Homebrew/house-2.sheetbook', book: { id: 'house-2', name: 'House' } });
	});

	it('an id no file of the game is named for, since one that cannot be read may hold it', async () => {
		const broken = '{ "book": { "id": "homebrew", "name": "Homebrew" }, "entries": [], }';
		for (const path of ['homebrew/homebrew.sheetbook', 'old/HOMEBREW.json', 'homebrew.json']) {
			const at = await bench({ ...EMBERFALL_FILES, [path]: broken });
			const outcome = await at.writer.save({ ...NEW, book: { id: 'homebrew', name: 'Homebrew' }, newBook: true });
			expect(outcome).toMatchObject({ state: 'saved', file: 'homebrew/homebrew-2.sheetbook', book: { id: 'homebrew-2' } });
			expect(parsed(at.text('homebrew/homebrew-2.sheetbook')).book).toEqual({ id: 'homebrew-2', name: 'Homebrew' });
			expect(at.held.books).toEqual(['emberfall/my-table', 'emberfall/homebrew-2']);
		}
	});

	it('nowhere while none of its book\'s files can be read, and names the one to fix', async () => {
		const broken = JSON.stringify(EMBERFALL_FILES[MINE]).replace(/\}$/, ',}');
		// By the id it says, wherever it is, and by its name where its text cannot be had.
		for (const [path, blind] of [[MINE, false], ['house.json', false], [MINE, true]] as const) {
			const at = await bench({ ...EMBERFALL_FILES, [MINE]: book('friend', 'Friend'), [path]: broken });
			if (blind) at.app.vault.cachedRead = async (file) => (file.path.endsWith(MINE) ? Promise.reject(new Error('EACCES')) : (at.app.vault.rawContent(file.path) ?? ''));
			const outcome = await at.writer.save(NEW);
			expect(outcome).toMatchObject({ state: 'refused' });
			expect('said' in outcome && outcome.said).toContain(`${path} is not valid JSON at line 1. Fix it there`);
			expect(at.writes).toEqual([]);
			expect(at.writer.fileFor((await at.compendiums.openAt('emberfall')) as OpenSystem, TABLE, 'spell')).toBe(path);
			await at.outside(path, JSON.stringify(EMBERFALL_FILES[MINE]));
			if (!blind) expect(await at.writer.save(NEW)).toMatchObject({ state: 'saved', file: path });
		}
	});

	it('an id that no file which cannot be read may hold, of an entry or of a book', async () => {
		const wall = `{ "book": ${JSON.stringify(TABLE)}, "entries": [{ "id": "salt-wall, "kind": "spell", "name": "Salt wall" }] }`;
		const at = await bench({ ...EMBERFALL_FILES, 'homebrew/more.json': wall });
		expect(await at.writer.save(NEW)).toMatchObject({ state: 'saved', id: 'salt-wall-2', file: MINE });
		const house = await bench({ ...EMBERFALL_FILES, 'shared/from-a-friend.json': '{ "book": { "id": "House" "name": "A house" }, "entries": [] }' });
		expect(await house.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true })).toMatchObject({ book: { id: 'house-2' } });
	});

	it('where any other file of the game cannot be read', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'shared/friend.json': '{ "book": { "id": "friend" }, "entries": [ }' });
		expect(await at.writer.save(NEW)).toMatchObject({ state: 'saved', id: 'salt-wall', file: MINE });
		expect(await at.writer.save(await at.request(LONG, range('60 paces')))).toMatchObject({ state: 'saved' });
	});

	it('no id the bytes hold, whatever was last read of the file', async () => {
		const at = await bench();
		await at.compendiums.openAt('emberfall');
		// Written with nobody told, as a sync may between two events.
		const now = parsed(at.text(MINE));
		now.entries.push(spell('salt-wall') as Book['entries'][0]);
		at.app.vault.trigger = () => undefined;
		await at.outside(MINE, JSON.stringify(now));
		const told: string[] = [];
		expect(await at.writer.save({ ...NEW, reserve: (id) => told.push(id) })).toMatchObject({ state: 'saved', id: 'salt-wall-2' });
		expect(told).toEqual(['salt-wall-2']);
	});

	it('nowhere when its file cannot be made, and leaves no mark on the book it did not make', async () => {
		const at = await bench();
		const HOME = { ...NEW, book: { id: 'homebrew', name: 'Homebrew' }, newBook: true };
		at.app.vault.create = () => Promise.reject(new Error('ENOSPC'));
		expect(await at.writer.save(HOME)).toMatchObject({ state: 'failed' });
		expect(at.held.books).toEqual(['emberfall/my-table']);
		// One that was the user's before keeps its mark.
		at.held.books = ['emberfall/homebrew'];
		expect(await at.writer.save(HOME)).toMatchObject({ state: 'failed' });
		expect(at.held.books).toEqual(['emberfall/homebrew']);
	});

	it('the homebrew folder there is, empty and whatever its case', async () => {
		const files = Object.fromEntries(Object.entries(EMBERFALL_FILES).filter(([path]) => !path.startsWith('homebrew/')));
		const at = await bench(files);
		await at.app.vault.createFolder(`${EMBERFALL_PATH}/Homebrew`);
		at.writes.length = 0;
		await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true });
		expect(at.writes).toEqual(['create Homebrew/house.sheetbook']);
	});

	it('a homebrew folder of its own where there is none', async () => {
		const files = Object.fromEntries(Object.entries(EMBERFALL_FILES).filter(([path]) => !path.startsWith('homebrew/')));
		const at = await bench(files);
		await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true });
		expect(at.writes).toEqual(['createFolder homebrew', 'create homebrew/house.sheetbook']);
	});
});

describe('a delete', () => {
	async function cutOf(at: Bench, tie: string): Promise<{ cut: CutItem; asked: SaveRequest }> {
		const asked = await at.request(tie, {});
		let held: CutItem | null = null;
		const outcome = await at.writer.remove(asked, (cut) => {
			held = cut;
			expect(at.writes).toEqual([]);
		});
		expect(outcome).toEqual({ state: 'deleted', file: MINE });
		at.writes.length = 0;
		return { cut: held as unknown as CutItem, asked };
	}

	it('hands over the way back before it writes, and puts it back byte for byte', async () => {
		const at = await bench({ ...EMBERFALL_FILES, [MINE]: pretty(EMBERFALL_FILES[MINE]) });
		const before = at.text(MINE);
		const { cut, asked } = await cutOf(at, LONG);
		expect(at.text(MINE)).not.toBe(before);
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: MINE });
		expect(at.text(MINE)).toBe(before);
	});

	it.each([
		['its own file', (twin: JsonObject) => ({ [MINE]: { ...MY_TABLE, entries: [...MY_TABLE.entries, twin] } })],
		['another of its book', (twin: JsonObject) => ({ 'homebrew/z.json': { book: MY_TABLE.book, entries: [twin] } })],
	])('puts it back byte for byte where %s held a second with its id all along', async (_, more) => {
		const at = await bench({ ...EMBERFALL_FILES, ...more({ id: 'Long-Tide-Step', kind: 'spell', name: 'Second' }) });
		const before = at.text(MINE);
		const { cut, asked } = await cutOf(at, LONG);
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: MINE });
		expect(at.text(MINE)).toBe(before);
	});

	it('is refused back where another file came to hold its id since', async () => {
		const at = await bench({ ...EMBERFALL_FILES, 'homebrew/z.json': { book: MY_TABLE.book, entries: [] } });
		const { cut, asked } = await cutOf(at, LONG);
		await at.outside('homebrew/z.json', JSON.stringify({ book: MY_TABLE.book, entries: [{ id: 'long-tide-step', kind: 'spell', name: 'Second' }] }));
		at.writes.length = 0;
		expect(await at.writer.putBack(asked, cut)).toMatchObject({ state: 'refused' });
		expect(at.writes).toEqual([]);
	});

	it('asks where any of the entry changed', async () => {
		const at = await bench();
		const asked = await at.request(LONG, {});
		const now = parsed(at.text(MINE));
		Object.assign(now.entries.find(({ id }) => id === 'long-tide-step') ?? {}, { page: 40 });
		await at.outside(MINE, JSON.stringify(now));
		const before = vi.fn();
		expect(await at.writer.remove(asked, before)).toMatchObject({ state: 'changed', now: { page: 40 } });
		expect(before).not.toHaveBeenCalled();
		expect(await at.writer.remove({ ...asked, id: 'none' }, before)).toEqual({ state: 'gone', file: MINE });
	});

	it('does not put back over an id in use, in a book not marked, or in a file that cannot be read', async () => {
		const at = await bench();
		const { cut, asked } = await cutOf(at, LONG);
		at.held.books = [];
		expect(await at.writer.putBack(asked, cut)).toMatchObject({ state: 'refused', why: 'mark' });
		at.held.books = ['emberfall/my-table'];
		const good = at.text(MINE);
		await at.outside(MINE, '{');
		expect(await at.writer.putBack(asked, cut)).toMatchObject({ state: 'refused' });
		expect(at.text(MINE)).toBe('{');
		await at.outside(MINE, good);
		await at.writer.save({ ...NEW, typed: { name: 'Long tide step' } });
		at.writes.length = 0;
		expect(await at.writer.putBack(asked, cut)).toMatchObject({
			state: 'refused',
			said: expect.stringContaining('already has an entry with the id "long-tide-step"') as string,
		});
		expect(at.writes).toEqual([]);
	});

	it('does not put it back beside a file of its book that was renamed and cannot be read', async () => {
		const at = await bench();
		const { cut, asked } = await cutOf(at, LONG);
		await at.app.vault.rename(at.file(MINE), at.file(MINE).path.replace('my-table', 'renamed'));
		await at.outside('homebrew/renamed.json', at.text('homebrew/renamed.json').replace(/\}$/, ',}'));
		at.writes.length = 0;
		const outcome = await at.writer.putBack(asked, cut);
		expect('said' in outcome && outcome.said).toContain('homebrew/renamed.json is not valid JSON');
		expect(at.writes).toEqual([]);
	});

	it('puts it back into a file made for it where the book is gone', async () => {
		const at = await bench();
		const { cut, asked } = await cutOf(at, LONG);
		await at.app.vault.delete(at.file(MINE));
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: MADE_AGAIN });
		expect(parsed(at.text(MADE_AGAIN)).entries).toEqual([asked.base]);
	});
});

/** Every kind of write to an entry, each on what the last left: the outcomes, with the file each went to. */
async function everyWrite(at: Bench, more: Partial<SaveRequest> = {}): Promise<unknown[]> {
	const SALT = 'my-table/salt-oath';
	const outcomes: { state: string; file?: string }[] = [];
	const ask = async (tie: string, typed: TypedEntry): Promise<SaveRequest> => ({ ...(await at.request(tie, typed)), ...more });
	outcomes.push(await at.writer.save(await ask(LONG, range('60 paces'))));
	outcomes.push(await at.writer.save({ ...NEW, ...more }));
	const asked = await ask(SALT, {});
	let held: CutItem | null = null;
	outcomes.push(await at.writer.remove(asked, (cut) => void (held = cut)));
	// Gone from the game, and not brought back by another file that still has it.
	expect((await at.compendiums.open('emberfall'))?.byTie.has(SALT)).toBe(false);
	expect(await at.writer.save(asked)).toMatchObject({ state: 'gone' });
	if (held === null) throw new Error('nothing was cut');
	outcomes.push(await at.writer.putBack(asked, held));
	expect((await at.compendiums.open('emberfall'))?.byTie.has(SALT)).toBe(true);
	return outcomes.map(({ state, file }) => [state, file]);
}
const every = (file: string): unknown[] => [['saved', file], ['saved', file], ['deleted', file], ['back', file]];
const OLD = MINE;
const FRESH = MADE_AGAIN;

describe('two files of one name', () => {
	it('has every write in the .sheetbook, and the .json as it was', async () => {
		const at = await bench(twice(OLD, FRESH));
		const before = at.text(OLD);
		expect(await everyWrite(at)).toEqual(every(FRESH));
		// What remembers the path from before the other came means the one that is used.
		at.writes.length = 0;
		expect(await at.writer.save({ ...(await at.request(LONG, range('70 paces'))), file: OLD })).toMatchObject({ state: 'saved', file: FRESH });
		expect(at.writes).toEqual([`process ${FRESH}`]);
		expect(at.text(OLD)).toBe(before);
	});

	it.each([
		['an edit', async (at: Bench) => at.writer.save(await at.request(LONG, range('60 paces')))],
		['a new entry', async (at: Bench) => at.writer.save(NEW)],
		['a delete', async (at: Bench) => at.writer.remove(await at.request(LONG, {}), () => undefined)],
	])('has %s there where that arrives in the middle of it', async (_, write) => {
		const at = await bench();
		const before = at.text(OLD);
		const asked = write(at);
		arrivesMidWrite(at, FRESH, before);
		expect(await asked).toMatchObject({ file: FRESH });
		expect(at.text(OLD)).toBe(before);
		expect(at.text(FRESH)).not.toBe(before);
	});

	it('refuses where the .sheetbook cannot be read, and writes neither', async () => {
		const at = await bench({ ...EMBERFALL_FILES, [FRESH]: JSON.stringify(MY_TABLE).slice(0, -1) });
		const before = [at.text(OLD), at.text(FRESH)];
		const LOST = { ...NEW, id: 'long-tide-step', file: OLD, base: {}, typed: range('60 paces') };
		for (const ask of [NEW, LOST, { ...LOST, again: true }]) {
			expect(await at.writer.save(ask)).toMatchObject({ state: 'refused', said: expect.stringContaining(`${FRESH} is not valid JSON`) as string });
		}
		expect([at.text(OLD), at.text(FRESH)]).toEqual(before);
	});

	it('stays in a .json that is alone, whose ending no save changes', async () => {
		const at = await bench();
		expect(await everyWrite(at)).toEqual(every(OLD));
		expect(at.writes.every((one) => one === `process ${OLD}`)).toBe(true);
		expect(at.text(FRESH)).toBe('NO FILE');
	});

	it.each(['homebrew/house.json', 'homebrew/house.sheetbook', 'homebrew/HOUSE.Json', 'homebrew/House.SHEETBOOK'])('are never made by the plugin beside %s', async (path) => {
		const at = await bench({ ...EMBERFALL_FILES, [path]: book('friend', 'Friend') });
		const outcome = await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true });
		expect(outcome).toMatchObject({ state: 'saved', file: 'homebrew/house-2.sheetbook', book: { id: 'house-2' } });
	});

	it.each(['json', 'sheetbook'])('are not made where a .%s of that name comes while the file is being made', async (ending) => {
		const at = await bench();
		const own = at.own.mark.bind(at.own);
		at.own.mark = async (...asked) => {
			await own(...asked);
			await at.app.vault.create(`${EMBERFALL_PATH}/homebrew/house.${ending}`, 'theirs');
		};
		expect(await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true })).toEqual({
			state: 'failed',
			said: 'homebrew/house.sheetbook could not be written: a file of that name was made just now.',
		});
		expect(at.text(`homebrew/house.${ending}`)).toBe('theirs');
		expect(at.app.vault.getFiles().filter(({ path }) => path.includes('house'))).toHaveLength(1);
		expect(at.held.books).toEqual(['emberfall/my-table']);
	});
});

describe('a book that was copied', () => {
	it.each(COPIED)('has every write in %s, and %s as it was', async (original, copy) => {
		const at = await bench(twice(original, copy));
		const before = at.text(copy);
		expect(await everyWrite(at)).toEqual(every(original));
		expect(at.text(copy)).toBe(before);
	});

	it.each(COPIED)('has them in %s where what is saved remembers %s', async (original, copy) => {
		const at = await bench(twice(original, copy));
		const before = at.text(copy);
		expect(await everyWrite(at, { file: copy })).toEqual(every(original));
		expect(at.text(copy)).toBe(before);
	});

	it('has them in the original among several copies, a folder that was copied included', async () => {
		const copies = ['homebrew/my-table 10.sheetbook', 'homebrew/My-Table 2.json', 'homebrew/my-table 1 1.json', 'homebrew 1/my-table.sheetbook'];
		const at = await bench({ ...EMBERFALL_FILES, ...Object.fromEntries(copies.map((path) => [path, MY_TABLE])) });
		const before = copies.map(at.text);
		expect(await everyWrite(at)).toEqual(every(MINE));
		expect(copies.map(at.text)).toEqual(before);
	});

	it.each(COPIED)('is read and written in the copy once %s is gone', async (original, copy) => {
		const at = await bench(twice(original, copy));
		const asked = { ...(await at.request(LONG, range('60 paces'))) };
		expect(asked.file).toBe(original);
		await at.app.vault.delete(at.file(original));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: copy });
		expect(await everyWrite(at)).toEqual(every(copy));
		expect(at.text(original)).toBe('NO FILE');
	});

	it.each(COPIED)('is written in neither where %s cannot be read', async (original, copy) => {
		const at = await bench(twice(original, copy));
		const asked = await at.request(LONG, range('60 paces'));
		await at.outside(original, at.text(original).slice(0, -1));
		const before = [at.text(original), at.text(copy)];
		at.writes.length = 0;
		for (const ask of [asked, { ...asked, file: copy }, { ...asked, file: copy, again: true }, NEW]) {
			expect(await at.writer.save(ask)).toMatchObject({ state: 'refused', said: expect.stringContaining(`${original} is not valid JSON`) as string });
		}
		expect(await at.writer.remove({ ...asked, file: copy }, () => undefined)).toMatchObject({ state: 'refused' });
		expect([at.text(original), at.text(copy)]).toEqual(before);
		expect(at.writes).toEqual([]);
	});

	it.each(COPIED)('has a write in %s where that comes back in the middle of one in %s', async (original, copy) => {
		const at = await bench(twice(original, copy));
		const whole = at.text(original);
		await at.app.vault.delete(at.file(original));
		const asked = await at.request(LONG, range('60 paces'));
		expect(asked.file).toBe(copy);
		arrivesMidWrite(at, original, whole);
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: original });
		expect(at.text(copy)).toBe(whole);
	});

	it.each(COPIED)('has a write in %s where %s is made in the middle of it', async (original, copy) => {
		const at = await bench(twice(original, original));
		const whole = at.text(original);
		arrivesMidWrite(at, copy, whole);
		expect(await at.writer.save(await at.request(LONG, range('60 paces')))).toMatchObject({ state: 'saved', file: original });
		expect(at.text(copy)).toBe(whole);
	});

	it.each(COPIED)('has every entry deleted from %s stay gone, and %s as it was', async (original, copy) => {
		const at = await bench(twice(original, copy, book('my-table', 'My table', ['a', 'b', 'c', 'd'].map((id) => spell(id)))));
		const before = at.text(copy);
		let held: { asked: SaveRequest; cut: CutItem } | null = null;
		const has = async (): Promise<string[]> => ((await at.compendiums.open('emberfall'))?.entries ?? []).flatMap(({ tie }) => (tie.startsWith('my-table/') ? [tie] : []));
		for (const [index, id] of ['a', 'b', 'c', 'd'].entries()) {
			const asked = await at.request(`my-table/${id}`, {});
			expect(await at.writer.remove(asked, (cut) => void (held = { asked, cut }))).toEqual({ state: 'deleted', file: original });
			expect(await has()).toHaveLength(3 - index);
			expect(at.text(copy)).toBe(before);
		}
		expect(await at.writer.save(NEW)).toMatchObject({ state: 'saved', file: original });
		expect(await has()).toEqual(['my-table/salt-wall']);
		if (held === null) throw new Error('nothing was cut');
		const { asked, cut } = held as { asked: SaveRequest; cut: CutItem };
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: original });
		expect(await at.writer.save(await at.request('my-table/d', { name: 'Edited' }))).toMatchObject({ state: 'saved', file: original });
		expect((await has()).sort()).toEqual(['my-table/d', 'my-table/salt-wall']);
		expect(at.text(copy)).toBe(before);
	});

	const LARGE = book('my-table', 'My table', Array.from({ length: 40 }, (_, at) => spell(`e${at}`)));
	const ONE = book('my-table', 'My table', [spell('e0')]);
	it.each([
		['a large book', LARGE, 'homebrew/backup.sheetbook'],
		['a large book, in another folder', LARGE, 'backup/a.json'],
		['a book of one entry', ONE, 'homebrew/backup.sheetbook'],
		['a book of one entry, in another folder', ONE, 'backup/a.json'],
	])('has edits and new entries in the original of %s where the copy was given a name that comes first', async (_, value, copy) => {
		const at = await bench(twice(MINE, copy, value));
		const before = at.text(copy);
		for (const file of [MINE, copy]) {
			expect(await at.writer.save({ ...(await at.request('my-table/e0', { name: `Edited by ${file}` })), file })).toMatchObject({ state: 'saved', file: MINE });
			expect(await at.writer.save({ ...NEW, file })).toMatchObject({ state: 'saved', file: MINE });
			expect(await at.writer.kinds.save({ system: 'emberfall', book: TABLE, id: null, file: null, base: {}, spelled: undefined, typed: { name: `Vessel ${file.length}` } })).toMatchObject({ state: 'saved', file: MINE });
		}
		expect(at.text(copy)).toBe(before);
	});

	it('has an entry deleted from a large original stay gone where the copy was given another name', async () => {
		const at = await bench(twice(MINE, 'homebrew/backup.sheetbook', LARGE));
		const before = at.text('homebrew/backup.sheetbook');
		await at.writer.remove(await at.request('my-table/e0', {}), () => undefined);
		expect((await at.compendiums.open('emberfall'))?.byTie.has('my-table/e0')).toBe(false);
		expect(at.text('homebrew/backup.sheetbook')).toBe(before);
	});

	it('has a write in the file named for the book where that comes in the middle of one in a copy of another name', async () => {
		const at = await bench(twice('homebrew/backup.sheetbook', 'homebrew/backup.sheetbook'));
		const whole = at.text('homebrew/backup.sheetbook');
		const asked = await at.request(LONG, range('60 paces'));
		arrivesMidWrite(at, MADE_AGAIN, whole);
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: MADE_AGAIN });
		expect(at.text('homebrew/backup.sheetbook')).toBe(whole);
	});

	it.each(COPIED)('has every write in %s where that was renamed since, and %s as it was', async (original, copy) => {
		const large = { ...MY_TABLE, entries: [...MY_TABLE.entries, spell('a'), spell('b'), spell('c')] };
		const at = await bench(twice(original, copy, large));
		const before = at.text(copy);
		const table = original.replace('my-table', 'table');
		const asked = await at.request(LONG, range('60 paces'));
		await at.app.vault.rename(at.file(original), `${EMBERFALL_PATH}/${table}`);
		expect((await at.compendiums.open('emberfall'))?.copies).toEqual([copy]);
		// What remembers the old path, and what remembers the copy's.
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: table });
		expect(await everyWrite(at)).toEqual(every(table));
		expect(await everyWrite(at, { file: copy })).toEqual(every(table));
		expect(at.text(copy)).toBe(before);
	});

	it('has edits and new entries in a renamed original that is too small to tell the copy by', async () => {
		const at = await bench(twice(MINE, 'homebrew/my-table 1.json'));
		const before = at.text('homebrew/my-table 1.json');
		await at.app.vault.rename(at.file(MINE), `${EMBERFALL_PATH}/homebrew/table.json`);
		expect(await at.writer.save(await at.request(LONG, range('60 paces')))).toMatchObject({ state: 'saved', file: 'homebrew/table.json' });
		expect(await at.writer.save(NEW)).toMatchObject({ state: 'saved', file: 'homebrew/table.json' });
		expect(at.text('homebrew/my-table 1.json')).toBe(before);
	});

	it('is written in neither where the original was renamed and cannot be read', async () => {
		const large = { ...MY_TABLE, entries: [...MY_TABLE.entries, spell('a'), spell('b')] };
		const at = await bench(twice(MINE, 'homebrew/my-table 1.json', large));
		const asked = await at.request(LONG, range('60 paces'));
		await at.app.vault.rename(at.file(MINE), `${EMBERFALL_PATH}/homebrew/table.json`);
		await at.outside('homebrew/table.json', at.text('homebrew/table.json').slice(0, -1));
		const before = at.text('homebrew/my-table 1.json');
		for (const ask of [asked, { ...asked, file: 'homebrew/my-table 1.json' }, NEW]) {
			expect(await at.writer.save(ask)).toMatchObject({ state: 'refused', said: expect.stringContaining('homebrew/table.json is not valid JSON') as string });
		}
		expect(at.text('homebrew/my-table 1.json')).toBe(before);
	});

	it('has a write in the renamed original where that comes back in the middle of one in the copy', async () => {
		const large = { ...MY_TABLE, entries: [...MY_TABLE.entries, spell('a'), spell('b')] };
		const copy = 'homebrew/my-table 1.json';
		const at = await bench(twice(copy, copy, large));
		const whole = at.text(copy);
		const asked = await at.request(LONG, range('60 paces'));
		arrivesMidWrite(at, 'homebrew/table.json', whole);
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: 'homebrew/table.json' });
		expect(at.text(copy)).toBe(whole);
	});

	it.each([
		['homebrew/my-table 1.json', 'is broken', '{'],
		['homebrew/my-table 1.json', 'holds another book', JSON.stringify(book('other', 'Other', []))],
		['homebrew/backup.json', 'is broken', '{'],
		['homebrew/backup.json', 'holds another book', JSON.stringify(book('other', 'Other', []))],
	])('has a write in the original and not in %s where that one %s and is itself again in the middle of it', async (copy, _, was) => {
		const at = await bench(twice(MINE, copy));
		const whole = at.text(copy);
		await at.outside(MINE, was);
		const asked = await at.request(LONG, range('60 paces'));
		expect(asked.file).toBe(copy);
		midWrite(at, () => at.outside(MINE, whole));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: MINE });
		expect(at.text(copy)).toBe(whole);
		expect((await at.raw(LONG)).fields).toMatchObject({ range: '60 paces' });
	});

	it.each([
		['holds another book', book('other', 'Other', [spell('z')])],
		['holds a part of this one that shares no entry', book('my-table', 'My table', [spell('z')])],
		['holds a part of this one that shares one', book('my-table', 'My table', [spell('a'), spell('z')])],
	])('has a write in the original where a file that %s becomes that in the middle of one in the copy', async (_, was) => {
		const copy = 'homebrew/my-table 1.sheetbook';
		const table = 'homebrew/table.sheetbook';
		const large = { ...MY_TABLE, entries: [...MY_TABLE.entries, spell('a'), spell('b'), spell('c')] };
		const at = await bench({ ...twice(copy, copy, large), [table]: was });
		const whole = at.text(copy);
		const asked = await at.request(LONG, range('60 paces'));
		expect(asked.file).toBe(copy);
		midWrite(at, () => at.outside(table, whole));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: table });
		expect(at.text(copy)).toBe(whole);
		expect((await at.raw(LONG)).fields).toMatchObject({ range: '60 paces' });
	});

	it('is saved in a copy that is the book now, where an unrelated file comes in the middle of it', async () => {
		const copy = 'homebrew/my-table 1.json';
		const at = await bench(twice(copy, copy));
		const asked = await at.request(LONG, range('60 paces'));
		arrivesMidWrite(at, 'notes.json', JSON.stringify(book('notes', 'Notes', [])));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: copy });
	});

	it.each([
		['with a number and a space, which is left out', 'homebrew/my-table 2.json', false],
		['with a number and a dash', 'homebrew/my-table-2.json', true],
		['with words added', 'homebrew/my-table-more.json', true],
		['with a name of its own', 'homebrew/a-spells.json', true],
	])('is told from a part of the book that shares no id, %s', async (_, more, used) => {
		const at = await bench({ ...EMBERFALL_FILES, [more]: book('my-table', 'My table', ['x', 'y', 'z'].map((id) => spell(id))) });
		const system = await at.compendiums.open('emberfall');
		expect([system?.copies, system?.byTie.has('my-table/x'), system?.byTie.has(LONG)]).toEqual([used ? [] : [more], used, true]);
		if (!used) return;
		expect(await at.writer.save(await at.request('my-table/x', { name: 'Edited' }))).toMatchObject({ state: 'saved', file: more });
		expect(await at.writer.save(await at.request(LONG, range('60 paces')))).toMatchObject({ state: 'saved', file: MINE });
	});

	it('leaves a book split over files that are named alike whole', async () => {
		const more = 'homebrew/my-table-2.json';
		const at = await bench({ ...EMBERFALL_FILES, [more]: book('my-table', 'My table', [spell('salt-line', 'Salt line')]) });
		const asked = await at.request('my-table/salt-line', range('Far'));
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', file: more });
		expect(await at.writer.remove({ ...asked, base: await at.raw('my-table/salt-line') }, () => undefined)).toMatchObject({ state: 'deleted', file: more });
	});
});

describe('the module', () => {
	const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts') && !path.startsWith('test/'))
		.map((path) => ({ path, text: readFileSync(join('src', path), 'utf8') }));

	it('deletes, trashes, renames and moves nothing', () => {
		const own = sources.find(({ path }) => path === 'compendium-writer.ts')?.text ?? '';
		expect(own).toMatch(/vault\.process\(/);
		expect(own).not.toMatch(/\.(?:delete|trash|trashFile|trashSystem|trashLocal|rename|renameFile|copy|modify|append|rmdir)\(/);
	});

	it('is the only one of the compendium\'s that writes', () => {
		const about = sources.filter(({ path }) => /compendium/.test(path));
		expect(about.length).toBeGreaterThan(8);
		const writing = about.filter(({ text }) =>
			/(?:vault|fileManager|adapter)\s*\.(?:process|create|createFolder|createBinary|modify|modifyBinary|append|delete|trash|rename|copy|write)\b/.test(text),
		);
		expect(writing.map(({ path }) => path)).toEqual(['compendium-writer.ts']);
	});
});

describe('the tab over it', () => {
	it('asks the vault for no write until Save', async () => {
		const tab = await openEditorTab({ own: [] });
		const writes = countWrites(tab.app);
		await tab.open({ entry: 'core-rules/tide-step' });
		enter(tab.el.querySelector<HTMLInputElement>('[type="search"]')!, 'tide');
		tick(tab, 'level', '2');
		tick(tab, 'level', '2');
		tick(tab, '/book', 'My table');
		await tab.open({ entry: LONG });
		await pick(tab, 'entry-more', 'Allow editing');
		await answer('Allow editing');
		await tab.press('Preview Text');
		tab.type('field-range', '60 paces');
		await tab.choose('Game settings');
		await tab.open({ write: { kind: 'spell', name: '' } });
		tab.type('name', 'Fog walk');
		await tab.press('Discard');
		await tab.view.onClose();
		expect(writes).toEqual([]);
	});

	it('leaves the file, the form and the draft as they were where the write is refused', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: LONG });
		tab.type('field-range', '60 paces');
		const before = await tab.text(MINE);
		vi.spyOn(tab.app.vault, 'process').mockRejectedValueOnce(new Error('EACCES: permission denied'));
		await tab.press('Save');
		expect(await tab.text(MINE)).toBe(before);
		expect(tab.control('field-range').value).toBe('60 paces');
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toHaveLength(1);
		expect(tab.page().textContent).toContain('Not saved.');
		await tab.press('Try again');
		expect(await tab.text(MINE)).toContain('60 paces');
	});
});

it('leaves a book that is not the user\'s with its bytes', async () => {
	const at = await bench();
	const before = at.text('core-rules.json');
	await at.writer.save(NEW);
	expect(at.text('core-rules.json')).toBe(before);
	expect(parsed(before).entries).toHaveLength(CORE_RULES.entries.length);
});

describe('an item that is written whole keeps the spelling of its numbers', () => {
	const mine = 'mine.sheetbook';
	const mineBook = { id: 'mine', name: 'Mine' };
	const HELD = {
		entries: { id: 'tide', kind: 'spell', name: 'Tide', weight: 2.5 },
		kinds: { id: 'vessel', name: 'Vessel', fields: [], weight: 2.5 },
		variables: { id: 'ward', name: 'Ward', weight: 2.5 },
	};
	type List = keyof typeof HELD;
	const holding = (held: Partial<typeof HELD>): string => {
		const lists = Object.fromEntries(Object.entries(held).map(([key, one]) => [key, [one]]));
		return JSON.stringify({ book: mineBook, entries: [], ...lists }, null, 2).replace('2.5', '2.50');
	};
	const asked = (list: List) => ({ system: 'emberfall', book: mineBook, file: mine, id: HELD[list].id, base: HELD[list], spelled: { weight: '2.50' } });
	const save = ({ writer }: Bench, list: List, more: { id?: null; again?: true }): Promise<{ state: string }> => {
		const request = { ...asked(list), ...more, typed: { name: 'Other' } };
		return list === 'entries' ? writer.save({ ...request, kind: 'spell' }) : list === 'kinds' ? writer.kinds.save(request) : writer.variables.save(request);
	};
	const start = (list: List): Promise<Bench> => bench({ ...EMBERFALL_FILES, [mine]: holding({ [list]: HELD[list] }) }, ['emberfall/mine']);

	it.each(['entries', 'kinds', 'variables'] as const)('of %s, saved again or put back, in its file or in a new one', async (list) => {
		for (const gone of ['item', 'file']) {
			const at = await start(list);
			if (gone === 'item') await at.outside(mine, holding({}));
			else await at.app.vault.delete(at.file(mine));
			expect(await save(at, list, { again: true })).toMatchObject({ state: 'saved', spelled: { weight: '2.50' } });
			expect(at.text(mine)).toContain('"weight": 2.50');

			const back = await start(list);
			const { writer } = back;
			const request = asked(list);
			const cuts: CutItem[] = [];
			const keep = (cut: CutItem): void => void cuts.push(cut);
			const home = list === 'entries' ? writer : writer[list];
			await (home as typeof writer).remove({ ...request, kind: 'spell' }, keep);
			if (gone === 'item') await back.outside(mine, holding({}));
			else await back.app.vault.delete(back.file(mine));
			expect(await (home as typeof writer).putBack({ ...request, kind: 'spell' }, cuts[0]!)).toMatchObject({ state: 'back' });
			expect(back.text(mine)).toContain('"weight": 2.50');
		}
	});

	it.each(['entries', 'variables'] as const)('of %s, added with what it was begun from', async (list) => {
		const at = await start('kinds');
		const { id: _, ...base } = HELD[list];
		const request = { ...asked(list), id: null, base, typed: {} };
		expect(await (list === 'entries' ? at.writer.save({ ...request, kind: 'spell' }) : at.writer.variables.save(request))).toMatchObject({ state: 'saved', spelled: { weight: '2.50' } });
		expect((at.text(mine).match(/"weight": 2\.50/g) ?? []).length).toBe(2);
	});
});
