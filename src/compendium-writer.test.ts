// @vitest-environment happy-dom
import type { App as ObsidianApp } from 'obsidian';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CompendiumWriter, SaveRequest } from './compendium-writer';
import { Compendiums, OpenSystem } from './compendiums';
import { OwnBooks } from './compendium-own';
import { BYTE_ORDER_MARK } from './parse/compendium';
import { CutEntry, JsonObject } from './parse/compendium-edit';
import { TypedEntry } from './parse/compendium-typed';
import { answer, countWrites, enter, openEditorTab } from './test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM } from './test/compendium-example';
import { COMPENDIUM_FOLDER, EMBERFALL_PATH, writeCompendium } from './test/emberfall-vault';
import { sharedEnds } from './test/json-forms';
import { App, TFile } from './test/obsidian-stub';

const MINE = 'homebrew/my-table.json';
const TABLE = { id: 'my-table', name: 'My table' };

interface Bench {
	app: App;
	writer: CompendiumWriter;
	compendiums: Compendiums;
	own: OwnBooks;
	held: { books: readonly string[] };
	/** Every write asked of the vault, by its member and path. */
	writes: string[];
	text: (path: string) => string;
	file: (path: string) => TFile;
	/** Write from outside, as another program would. */
	outside: (path: string, text: string) => Promise<void>;
	raw: (tie: string) => Promise<JsonObject>;
	request: (tie: string, typed: TypedEntry) => Promise<SaveRequest>;
}

async function bench(
	files: Readonly<Record<string, unknown>> = EMBERFALL_FILES,
	books: readonly string[] = ['emberfall/my-table'],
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
	const held = { books };
	const own = new OwnBooks({
		held: () => held.books,
		keep: async (next) => void (held.books = next),
	});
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
			const { file: at, id, raw } = place;
			const kind = raw.kind as string;
			return { system: 'emberfall', kind, book: TABLE, file: at, id, base: raw, typed };
		},
	};
	return made;
}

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
			said: 'My table is not marked as yours, so it is not changed.',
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
		expect(await at.writer.save(asked)).toMatchObject({ state: 'saved', id: 'long-tide-step', file: MINE });
		expect(at.writes).toEqual([`create ${MINE}`]);
		const made = parsed(at.text(MINE));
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
		const cuts: CutEntry[] = [];
		await at.writer.remove(await at.request(LONG, {}), (one) => cuts.push(one));
		const outcome = await at.writer.putBack(asked, cuts[0] as CutEntry);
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
		expect(await at.writer.save(LATIN)).toEqual({ state: 'refused', said });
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

	it('the file holding its last entry of the kind, or else the first by path', async () => {
		const at = await bench({
			...EMBERFALL_FILES,
			[MINE]: book('my-table', 'My table', [knack('a')]),
			'homebrew/n.json': book('my-table', 'My table', [spell('b')]),
			'homebrew/o.json': book('my-table', 'My table', [spell('c'), knack('d')]),
			'homebrew/p.json': book('my-table', 'My table', []),
		});
		expect(await at.writer.save(NEW)).toMatchObject({ file: 'homebrew/o.json' });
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
			file: 'homebrew/homebrew.json',
		});
		expect(at.writes).toEqual(['create homebrew/homebrew.json']);
		expect(parsed(at.text('homebrew/homebrew.json'))).toEqual({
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
		).toMatchObject({ file: 'Homebrew/house-2.json', book: { id: 'house-2', name: 'House' } });
	});

	it('an id no file of the game is named for, since one that cannot be read may hold it', async () => {
		const broken = '{ "book": { "id": "homebrew", "name": "Homebrew" }, "entries": [], }';
		for (const path of ['homebrew/homebrew.json', 'old/HOMEBREW.json', 'homebrew.json']) {
			const at = await bench({ ...EMBERFALL_FILES, [path]: broken });
			const outcome = await at.writer.save({ ...NEW, book: { id: 'homebrew', name: 'Homebrew' }, newBook: true });
			expect(outcome).toMatchObject({ state: 'saved', file: 'homebrew/homebrew-2.json', book: { id: 'homebrew-2' } });
			expect(parsed(at.text('homebrew/homebrew-2.json')).book).toEqual({ id: 'homebrew-2', name: 'Homebrew' });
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
		expect(at.writes).toEqual(['create Homebrew/house.json']);
	});

	it('a homebrew folder of its own where there is none', async () => {
		const files = Object.fromEntries(Object.entries(EMBERFALL_FILES).filter(([path]) => !path.startsWith('homebrew/')));
		const at = await bench(files);
		await at.writer.save({ ...NEW, book: { id: 'house', name: 'House' }, newBook: true });
		expect(at.writes).toEqual(['createFolder homebrew', 'create homebrew/house.json']);
	});
});

describe('a delete', () => {
	async function cutOf(at: Bench, tie: string): Promise<{ cut: CutEntry; asked: SaveRequest }> {
		const asked = await at.request(tie, {});
		let held: CutEntry | null = null;
		const outcome = await at.writer.remove(asked, (cut) => {
			held = cut;
			expect(at.writes).toEqual([]);
		});
		expect(outcome).toEqual({ state: 'deleted', file: MINE });
		at.writes.length = 0;
		return { cut: held as unknown as CutEntry, asked };
	}

	it('hands over the way back before it writes, and puts it back byte for byte', async () => {
		const at = await bench({ ...EMBERFALL_FILES, [MINE]: pretty(EMBERFALL_FILES[MINE]) });
		const before = at.text(MINE);
		const { cut, asked } = await cutOf(at, LONG);
		expect(at.text(MINE)).not.toBe(before);
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: MINE });
		expect(at.text(MINE)).toBe(before);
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
		expect(await at.writer.putBack(asked, cut)).toEqual({ state: 'back', file: MINE });
		expect(parsed(at.text(MINE)).entries).toEqual([asked.base]);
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
		const [, kind, from] = Array.from(tab.el.querySelectorAll('select'));
		enter(kind!, 'knack');
		enter(kind!, 'spell');
		enter(from!, 'my-table');
		await tab.open({ entry: LONG });
		await tab.press('This book is mine');
		await answer('Mark as mine');
		await tab.press('Preview Text');
		tab.type('field-range', '60 paces');
		await tab.press('Emberfall: books and deleted entries');
		await tab.press('New spell');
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
