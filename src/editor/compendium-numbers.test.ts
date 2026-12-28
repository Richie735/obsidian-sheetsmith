// @vitest-environment happy-dom
/*
 * A number nobody changed is written with the characters it had
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**), by every
 * press that writes a thing where its file no longer has it: a version, what is
 * put back, what is saved again, and a part an Undo brought back.
 *
 * No one module owns that. The characters are read with a file, held by a form,
 * kept on the device and written by the writer, and losing them at any step looks
 * the same from the outside, so these follow each press to the file's own bytes.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DELETED_KEY } from '../compendium-drafts';
import { asSheetbook } from '../parse/compendium-file';
import { spelled } from '../parse/json-spelling';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { EditorTab, openEditorTab, restarted, undo } from '../test/compendium-editor-tab';
import { EMBERFALL_PATH } from '../test/emberfall-vault';
import { Notice } from '../test/obsidian-stub';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';
const NEW_BOOK = 'homebrew/homebrew.sheetbook';
/** None of them is what its value prints. */
const NUMBERS = ['2.50', '1.0', '1e3', '12345678901234567891'];

/** An entry with `n` in a field, in keys no field shows, and in its modifiers. */
const gauge = (n: string, more = ''): string =>
	`{ "id": "gauge", "kind": "spell", "name": "Gauge", "page": ${n}, "fields": { "level": ${n}, "range": "Near", "hidden": { "deep": [ "x", [ ${n}, 7 ] ] } }, ` +
	`"modifiers": [ { "change": "armor += 2", "applies": "always", "ref": ${n} }, { "change": "might += 1", "applies": "always", "in": { "w": [ ${n} ] } } ]${more} }`;
const bookOf = (id: string, name: string, entries: string): string => `{ "book": { "id": "${id}", "name": "${name}" }, "entries": [ ${entries} ] }`;
const core = (n: string): string => bookOf('core-rules', 'Core rules', gauge(n));
const mine = (entries: string): string => bookOf('my-table', 'My table', entries);

/** A list of a file, each number in it as its own characters. */
const listIn = (text: string, key: 'entries' | 'kinds'): Loose[] => (spelled(text) as Record<string, Loose[]>)[key] ?? [];
const read = (text: string): Loose => spelled(text) as Loose;
/** A file's text, under the new ending where it was made again. */
const textOf = (tab: EditorTab, path: string): Promise<string> =>
	tab.text(tab.app.vault.getFileByPath(`${EMBERFALL_PATH}/${path}`) === null ? asSheetbook(path) : path);
const lastIn = async (tab: EditorTab, path = MINE, key: 'entries' | 'kinds' = 'entries'): Promise<Loose | undefined> => listIn(await textOf(tab, path), key).at(-1);

const openMine = (n: string): Promise<EditorTab> => openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: mine(gauge(n)) } });
const change = (tab: EditorTab, path: string, text: string): Promise<void> => tab.app.vault.modify(tab.file(path), text);
/** The game with a spell's Level as another type. */
const levelIs = (type: string): string =>
	JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, fields: kind.fields.map((one) => (one.id === 'level' ? { ...one, type } : one)) })) });
const drop = (tab: EditorTab, path: string): Promise<void> => tab.app.vault.delete(tab.file(path));

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe.each(NUMBERS)('%s, where nobody changed it', (n) => {
	/** The entry as its text says it, with `more` in the place of what it says. */
	const kept = (more: Loose = {}): Loose => ({ ...read(gauge(n)), ...more });
	const modifiers = kept().modifiers as Loose[];

	describe('is written as it was by Make my version', () => {
		const VERSION = { replaces: 'core-rules/gauge' };
		async function version(own = ['emberfall/my-table']): Promise<EditorTab> {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core(n), [MINE]: mine('') }, own });
			await tab.open({ entry: 'core-rules/gauge' });
			await tab.press('Make my version');
			return tab;
		}

		it('in a book there is', async () => {
			const tab = await version();
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept(VERSION));
		});

		it('in a new book', async () => {
			const tab = await version([]);
			await tab.press('Save');
			expect(await lastIn(tab, NEW_BOOK)).toEqual(kept(VERSION));
		});

		it('after a restart, though the original says another by then', async () => {
			const first = await version();
			first.type('name', 'My gauge');
			first.plugin.compendiumDrafts.flush();
			await change(first, 'core-rules.json', core('5'));
			const tab = await restarted(first);
			await tab.press('My gaugeNew spell in My table');
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept({ ...VERSION, name: 'My gauge' }));
		});

		it('beside one that was typed, which is written as typing it always was', async () => {
			const tab = await version();
			tab.type('field-level', '3.10');
			tab.type('modifier-0-amount', '4');
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(
				kept({
					...VERSION,
					fields: { ...(kept().fields as Loose), level: '\u00003.1' },
					modifiers: [{ ...modifiers[0], change: 'armor += 4' }, modifiers[1]],
				}),
			);
		});
	});

	describe('is written as it was by a delete taken back, the file gone', () => {
		it('by Undo', async () => {
			const tab = await openMine(n);
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Delete');
			await drop(tab, MINE);
			await undo();
			expect(await lastIn(tab)).toEqual(kept());
		});

		it('from Deleted lately, after a restart', async () => {
			const first = await openMine(n);
			await first.open({ entry: 'my-table/gauge' });
			await first.press('Delete');
			await drop(first, MINE);
			const tab = await restarted(first);
			await tab.press('Emberfall: kinds and books');
			await tab.press('Put back Gauge');
			expect(await lastIn(tab)).toEqual(kept());
		});
	});

	describe('is written as it was where a modifier is taken out, saved, and brought back', () => {
		async function takenOut(entry = gauge(n)): Promise<EditorTab> {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: mine(entry) } });
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Remove modifier 1');
			await tab.press('Save');
			return tab;
		}

		it('beside another', async () => {
			const tab = await takenOut();
			expect((await lastIn(tab))?.modifiers).toEqual([modifiers[1]]);
			await undo();
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept());
		});

		it('as the only one there was', async () => {
			const alone = `{ "id": "gauge", "kind": "spell", "name": "Gauge", "modifiers": [ { "change": "armor += 2", "applies": "always", "ref": [ ${n} ] } ] }`;
			const tab = await takenOut(alone);
			expect(await lastIn(tab)).not.toHaveProperty('modifiers');
			await undo();
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(read(alone));
		});

		it('after a restart, and typed in since', async () => {
			const first = await takenOut();
			await undo();
			first.plugin.compendiumDrafts.flush();
			const tab = await restarted(first);
			await tab.open({ entry: 'my-table/gauge' });
			tab.type('modifier-0-amount', '9');
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept({ modifiers: [{ ...modifiers[0], change: 'armor += 9' }, modifiers[1]] }));
		});

		it('twice over, with no reading of the file in between', async () => {
			const tab = await takenOut();
			await undo();
			await tab.press('Save');
			await tab.press('Remove modifier 1');
			await tab.press('Save');
			await undo();
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept());
		});
	});

	describe('is written as it was by Save it again', () => {
		it.each([
			['its file', null],
			['itself alone', mine('')],
		])('of an entry that lost %s', async (_, left) => {
			for (const starts of [false, true]) {
				const first = await openMine(n);
				await first.open({ entry: 'my-table/gauge' });
				first.type('field-range', 'Far');
				first.plugin.compendiumDrafts.flush();
				if (left === null) await drop(first, MINE);
				else await change(first, MINE, left);
				const tab = starts ? await restarted(first) : first;
				await tab.open({ entry: 'my-table/gauge' });
				await tab.press('Save it again');
				expect(await lastIn(tab)).toEqual(kept({ fields: { ...(kept().fields as Loose), range: 'Far' } }));
				document.body.replaceChildren();
			}
		});

		it('of an entry saved once already since it was opened', async () => {
			const tab = await openMine(n);
			await tab.open({ entry: 'my-table/gauge' });
			tab.type('field-range', 'Far');
			await tab.press('Save');
			tab.type('field-range', 'Farther');
			await drop(tab, MINE);
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save it again');
			expect(await lastIn(tab)).toEqual(kept({ fields: { ...(kept().fields as Loose), range: 'Farther' } }));
		});

		it('of one that changed in its file, and was answered with Save my changes, before it went', async () => {
			const tab = await openMine('5');
			await tab.open({ entry: 'my-table/gauge' });
			tab.type('field-range', 'Far');
			await change(tab, MINE, mine(gauge(n)));
			await tab.open({ entry: 'my-table/gauge' });
			const real = tab.app.vault.process.bind(tab.app.vault);
			tab.app.vault.process = () => Promise.reject(new Error('EACCES'));
			await tab.press('Save my changes');
			tab.app.vault.process = real;
			await drop(tab, MINE);
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save it again');
			expect(await lastIn(tab)).toEqual(kept({ fields: { ...(kept().fields as Loose), range: 'Far' } }));
		});
	});

	describe('is written as it was where a part was the original\'s, or was brought back over it', () => {
		const VERSION = ', "replaces": "core-rules/gauge"';
		async function over(own: string): Promise<EditorTab> {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core(n), [MINE]: mine(own) } });
			await tab.open({ entry: 'my-table/gauge' });
			return tab;
		}

		it('by Use this and Use these', async () => {
			const tab = await over(`{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 }${VERSION} }`);
			await tab.press('Use this Level of Core rules');
			await tab.press('Use these modifiers of Core rules');
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: (kept().fields as Loose).level }, modifiers });
		});

		it('by Use this and Use these, after a restart', async () => {
			const first = await over(`{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 }${VERSION} }`);
			await first.press('Use this Level of Core rules');
			await first.press('Use these modifiers of Core rules');
			first.plugin.compendiumDrafts.flush();
			await change(first, 'core-rules.json', core('5'));
			const tab = await restarted(first);
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: (kept().fields as Loose).level }, modifiers });
		});

		it.each([
			['text', n],
			['list', [n]],
		])('by Use this, its field a %s before Save', async (type, wanted) => {
			const tab = await over(`{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 }${VERSION} }`);
			await tab.press('Use this Level of Core rules');
			await change(tab, 'system.json', levelIs(type));
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: wanted } });
		});

		it('but not where another was typed in the text it had become', async () => {
			const tab = await over(`{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 }${VERSION} }`);
			await tab.press('Use this Level of Core rules');
			await change(tab, 'system.json', levelIs('text'));
			await tab.open({ entry: 'my-table/gauge' });
			tab.type('field-level', '3.10');
			await change(tab, 'system.json', levelIs('number'));
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: '\u00003.1' } });
		});

		it('by the Undo of Use this once it was saved, its field a text by then', async () => {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core('5'), [MINE]: mine(gauge(n, VERSION)) } });
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Use this Level of Core rules');
			await tab.press('Save');
			await undo();
			await change(tab, 'system.json', levelIs('text'));
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: n } });
		});

		it('and Undo still takes back a Use this whose field is a text by then', async () => {
			const tab = await over(`{ "id": "gauge", "kind": "spell", "name": "Gauge"${VERSION} }`);
			await tab.press('Use this Level of Core rules');
			const used = Notice.instances.at(-1);
			await change(tab, 'system.json', levelIs('text'));
			await tab.open({ entry: 'my-table/gauge' });
			expect(tab.control('field-level').value).toBe(n);
			await undo(used);
			expect(tab.control('field-level').value).toBe('');
		});

		it.each([[['text']], [['list']], [['text', 'list']], [['list', 'prose']]])('by Use this, its field a %s and then a number again', async (types) => {
			const was = `{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 }${VERSION} }`;
			async function thereAndBack(): Promise<EditorTab> {
				document.body.replaceChildren();
				const tab = await over(was);
				await tab.press('Use this Level of Core rules');
				for (const type of [...types, 'number']) {
					await change(tab, 'system.json', levelIs(type));
					await tab.open({ entry: 'my-table/gauge' });
				}
				return tab;
			}
			const tab = await thereAndBack();
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ fields: { level: (kept().fields as Loose).level } });
			const other = await thereAndBack();
			const said = Notice.messages.length;
			await undo();
			expect(other.control('field-level').value).toBe('5');
			expect(Notice.messages.slice(said)).toEqual([]);
		});

		it('by their Undo once they were saved', async () => {
			const tab = await openEditorTab({
				files: {
					...EMBERFALL_FILES,
					'core-rules.json': bookOf('core-rules', 'Core rules', '{ "id": "gauge", "kind": "spell", "name": "Gauge", "fields": { "level": 5 } }'),
					[MINE]: mine(gauge(n, VERSION)),
				},
			});
			await tab.open({ entry: 'my-table/gauge' });
			await tab.press('Use this Level of Core rules');
			const level = Notice.instances.at(-1);
			await tab.press('Use these modifiers of Core rules');
			const all = Notice.instances.at(-1);
			await tab.press('Save');
			await undo(level);
			await undo(all);
			await tab.press('Save');
			expect(await lastIn(tab)).toEqual(kept({ replaces: 'core-rules/gauge' }));
		});
	});

	describe('is written as it was in a kind', () => {
		const KIND = `{ "id": "vessel", "name": "Vessel", "rate": ${n}, "fields": [ { "id": "crew", "name": "Crew", "type": "number", "in": [ ${n} ] }, { "id": "sail", "name": "Sail", "type": "text", "ref": ${n} } ] }`;
		const kinds = (list: string): string => `{ "book": { "id": "my-table", "name": "My table" }${list}, "entries": [] }`;
		const open = async (): Promise<EditorTab> => {
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: kinds(`, "kinds": [ ${KIND} ]`) } });
			await tab.open({ kind: 'vessel' });
			return tab;
		};

		it.each([
			['the file', null],
			['its list', kinds('')],
			['another of its list', kinds(', "kinds": [ { "id": "ship", "name": "Ship", "rate": 4.0 } ]')],
		])('that is put back where the delete left it without %s', async (_, left) => {
			const first = await open();
			await first.press('Delete');
			if (left === null) await drop(first, MINE);
			else await change(first, MINE, left);
			const tab = await restarted(first);
			await tab.press('Emberfall: kinds and books');
			await tab.press('Put back Vessel');
			expect(listIn(await textOf(tab, MINE), 'kinds').find(({ id }) => id === 'vessel')).toEqual(read(KIND));
		});

		it('that is saved again, one field taken out and one changed', async () => {
			for (const starts of [false, true]) {
				const first = await open();
				await first.press('Remove Crew');
				first.type('kind-sail-name', 'Sails');
				first.plugin.compendiumDrafts.flush();
				await drop(first, MINE);
				const tab = starts ? await restarted(first) : first;
				await tab.open({ kind: 'vessel' });
				await tab.press('Save it again');
				const was = read(KIND);
				expect(await lastIn(tab, MINE, 'kinds')).toEqual({ ...was, fields: [{ ...(was.fields as Loose[])[1], name: 'Sails' }] });
				document.body.replaceChildren();
			}
		});

		it('that is saved again, its fields no list', async () => {
			const odd = `{ "id": "vessel", "name": "Vessel", "rate": ${n}, "fields": { "a": ${n}, "b": [ ${n} ] } }`;
			const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: kinds(`, "kinds": [ ${odd} ]`) } });
			await tab.open({ kind: 'vessel' });
			tab.type('name', 'Ship');
			await drop(tab, MINE);
			await tab.open({ kind: 'vessel' });
			await tab.press('Save it again');
			expect(await lastIn(tab, MINE, 'kinds')).toEqual({ ...read(odd), name: 'Ship' });
		});
	});
});

describe('a number too large to be one', () => {
	it('is written as it was by Make my version, after a restart or not', async () => {
		for (const starts of [false, true]) {
			const first = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core('2').replace('"page": 2', '"page": 1e999'), [MINE]: mine('') } });
			await first.open({ entry: 'core-rules/gauge' });
			await first.press('Make my version');
			first.type('name', 'My gauge');
			first.plugin.compendiumDrafts.flush();
			const tab = starts ? await restarted(first) : first;
			if (starts) await tab.press('My gaugeNew spell in My table');
			await tab.press('Save');
			expect(await lastIn(tab)).toMatchObject({ name: 'My gauge', page: '\u00001e999' });
			document.body.replaceChildren();
		}
	});

	it('asks nothing after a restart, in a modifier that was typed in', async () => {
		const first = await openMine('1e999');
		await first.open({ entry: 'my-table/gauge' });
		first.type('modifier-0-amount', '9');
		first.plugin.compendiumDrafts.flush();
		const tab = await restarted(first);
		await tab.open({ entry: 'my-table/gauge' });
		expect(tab.has('Save my changes')).toBe(false);
		await tab.press('Save');
		expect(await textOf(tab, MINE)).toBe(mine(gauge('1e999').replace('armor += 2', 'armor += 9')));
	});
});

describe('what the device holds of it', () => {
	const held = (tab: EditorTab): string => JSON.stringify(tab.app.loadLocalStorage('sheetsmith-compendium-draft-0'));
	async function typedIn(n: string): Promise<EditorTab> {
		// Another entry of its file has numbers of its own.
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: mine(`{ "id": "other", "kind": "spell", "name": "Other", "n": 1.0 }, ${gauge(n)}`) } });
		await tab.open({ entry: 'my-table/gauge' });
		tab.type('modifier-0-amount', '9');
		tab.plugin.compendiumDrafts.flush();
		return tab;
	}

	it('is nothing more where every number prints as it is spelled', async () => {
		expect(held(await typedIn('2'))).not.toContain('spelled');
	});

	it('is the numbers alone where one does not', async () => {
		expect(JSON.parse(held(await typedIn('2.50')))).toMatchObject({
			spelled: { page: '2.50', fields: { level: '2.50', hidden: { deep: { 1: { 0: '2.50' } } } }, modifiers: { 0: { ref: '2.50' }, 1: { in: { w: { 0: '2.50' } } } } },
			typed: { modifiers: [{ spelled: { ref: '2.50' } }, { spelled: { in: { w: { 0: '2.50' } } } }] },
		});
	});

	it('may be anything, and saves all the same', async () => {
		for (const wrong of ['2.50', 7, null, [], { page: { 0: 'x' }, fields: 'x', modifiers: [null, 3] }]) {
			const first = await typedIn('2.50');
			const draft = first.app.loadLocalStorage('sheetsmith-compendium-draft-0') as Loose & { typed: { modifiers: Loose[] } };
			first.app.saveLocalStorage('sheetsmith-compendium-draft-0', {
				...draft, spelled: wrong, typed: { modifiers: draft.typed.modifiers.map((one) => ({ ...one, spelled: wrong })) },
			});
			await drop(first, MINE);
			const again = await restarted(first);
			await again.open({ entry: 'my-table/gauge' });
			await again.press('Save it again');
			expect(await lastIn(again)).toMatchObject({ id: 'gauge', page: '\u00002.5' });
			document.body.replaceChildren();
		}
	});
});

describe('what was stored on the device before the characters were', () => {
	const book = { id: 'my-table', name: 'My table' };
	async function left(stored: Readonly<Record<string, unknown>>, files: Readonly<Record<string, unknown>>): Promise<EditorTab> {
		const first = await openEditorTab({ files: { ...EMBERFALL_FILES, ...files } });
		for (const [key, value] of Object.entries(stored)) first.app.saveLocalStorage(key, value);
		return restarted(first);
	}

	it('is a version that opens and saves, from its values', async () => {
		const base = { ...(JSON.parse(gauge('2.50')) as Loose), replaces: 'core-rules/gauge' };
		const tab = await left(
			{ 'sheetsmith-compendium-draft-0': { tag: 'version:emberfall/core-rules/gauge', system: 'emberfall', kind: 'spell', book, file: null, id: null, base, typed: { name: 'Old' } } },
			{ 'core-rules.json': core('2.50'), [MINE]: mine('') },
		);
		await tab.press('OldNew spell in My table');
		await tab.press('Save');
		expect((JSON.parse(await textOf(tab, MINE)) as { entries: unknown[] }).entries).toEqual([{ ...base, name: 'Old' }]);
		expect(tab.app.loadLocalStorage('sheetsmith-compendium-draft-0')).toBeNull();
	});

	it('is a modifier brought back, which saves from its value and asks nothing', async () => {
		const was = JSON.parse(gauge('2.50')) as { modifiers: unknown[] };
		const now = { ...was, modifiers: was.modifiers.slice(1) };
		const tab = await left(
			{
				'sheetsmith-compendium-draft-0': {
					tag: 'entry:emberfall/my-table/gauge', system: 'emberfall', kind: 'spell', book, file: MINE, id: 'gauge', base: now,
					typed: { modifiers: was.modifiers.map((one) => ({ was: one })) },
				},
			},
			{ [MINE]: mine(gauge('2.50').replace(/\{ "change": "armor \+= 2".*?\}, /, '')) },
		);
		await tab.open({ entry: 'my-table/gauge' });
		expect(tab.has('Save my changes')).toBe(false);
		await tab.press('Save');
		expect(await lastIn(tab)).toMatchObject({ page: '\u00002.50', modifiers: [{ ref: '\u00002.5' }, { in: { w: ['\u00002.50'] } }] });
	});

	it('is a deleted entry, whose own characters it always held', async () => {
		const element = gauge('2.50');
		const gone = {
			tag: 'new:mbx1-del', system: 'emberfall', kind: 'spell', book, file: MINE, id: 'gauge', name: 'Gauge',
			cut: { element, cut: element, at: 1, left: '', after: null },
			draft: { tag: 'entry:emberfall/my-table/gauge', system: 'emberfall', kind: 'spell', book, file: MINE, id: 'gauge', base: JSON.parse(element) as unknown, typed: { name: 'Dial' } },
		};
		const tab = await left({ [DELETED_KEY]: [gone] }, { [MINE]: mine('') });
		await drop(tab, MINE);
		await tab.press('Emberfall: kinds and books');
		await tab.press('Put back Gauge');
		expect(await lastIn(tab)).toEqual(read(element));
		await tab.open({ entry: 'my-table/gauge' });
		await tab.press('Save');
		expect(await lastIn(tab)).toEqual({ ...read(element), name: 'Dial' });
	});
});
