// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { answer, chooseFile, countWrites, EditorTab, enter, openEditorTab } from '../test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, settled } from '../test/emberfall-vault';
import { SEVERAL, SPELLS, SPELLS_EDITION, SPELLS_NEXT, textOf, TREE } from '../test/import-example';
import { importKeyOf } from '../parse/import-key';
import type { JsonObject } from '../parse/compendium-edit';

const BOOK = 'imported/emberfall-spells.sheetbook';

const choose = (tab: EditorTab, value: unknown, name = 'emberfall-spells.json'): Promise<void> => chooseFile(tab, typeof value === 'string' ? value : textOf(value), name);

const said = (tab: EditorTab): string => tab.page().textContent ?? '';
const title = (tab: EditorTab): string => tab.page().querySelector('h3')?.textContent ?? '';
const state = (tab: EditorTab): string => tab.page().querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? '';
/** A row by what it is called. */
const row = (tab: EditorTab, label: string): HTMLElement => {
	const found = Array.from(tab.page().querySelectorAll<HTMLElement>('.sheetsmith-compendium-import-row')).find((one) => one.firstElementChild?.textContent === label);
	if (found === undefined) throw new Error(`no row "${label}"`);
	return found;
};
const options = (tab: EditorTab, key: string): string[] => Array.from(tab.field(key).querySelectorAll('option')).map(({ text }) => text);
const OUT = 'details.sheetsmith-compendium-import-out';
const BY = 'details.sheetsmith-compendium-import-by';
/** Unfold the rows that are left out, or what an entry is recognized by, or fold it. */
function unfold(tab: EditorTab, which = OUT, open = true): void {
	const details = tab.page().querySelector<HTMLDetailsElement>(which);
	if (details === null) throw new Error('nothing is folded');
	details.open = open;
	details.dispatchEvent(new Event('toggle'));
}
function unfoldAny(tab: EditorTab): void {
	if (tab.page().querySelector(`${OUT}:not([open])`) !== null) unfold(tab);
}
/** Change a menu or a box, and wait for what it comes to. */
async function set(tab: EditorTab, key: string, value: string): Promise<void> {
	tab.type(key, value);
	await settled();
}
async function move(tab: EditorTab, label: string, value: string): Promise<void> {
	const select = row(tab, label).querySelector('select');
	if (select === null) throw new Error('no menu');
	enter(select, value);
	await settled();
}
const read = async (tab: EditorTab, path = BOOK): Promise<JsonObject> => JSON.parse(await tab.text(path)) as JsonObject;
const entriesOf = async (tab: EditorTab, path = BOOK): Promise<JsonObject[]> => (await read(tab, path)).entries as JsonObject[];

/** A tab with the first file imported into Emberfall, as a new kind or into Spell. */
async function imported(more: Parameters<typeof openEditorTab>[0] = {}, into = ''): Promise<EditorTab> {
	const tab = await openEditorTab(more);
	await tab.choose('Import');
	await choose(tab, SPELLS);
	if (into === '') {
		await set(tab, 'kind', '');
		await set(tab, 'kindName', 'Rite');
	}
	await tab.press('Import 12 entries');
	expect(title(tab)).toBe('Imported 12 entries');
	return tab;
}
async function update(tab: EditorTab, value: unknown, name = 'emberfall-spells-2.json'): Promise<void> {
	await tab.press('Books, see all');
	await tab.press('Emberfall spells', tab.page());
	await tab.press('Update from a file');
	await choose(tab, value, name);
}

const modals = (): number => document.querySelectorAll('.modal').length;
/** Change a file as another program would, and press while what that comes to is still being worked out. */
async function under(tab: EditorTab, change: () => Promise<unknown>, press: string): Promise<void> {
	const { imports } = tab.plugin.compendiumWriter;
	const look = imports.look.bind(imports);
	let go = (): void => undefined;
	const gate = new Promise<void>((resolve) => (go = resolve));
	imports.look = async (request) => {
		const looked = await look(request);
		await gate;
		return looked;
	};
	await change();
	await settled();
	tab.button(press, tab.page()).click();
	await settled();
	imports.look = look;
	go();
	await settled();
}
/** The first file as a book of Emberfall that a later one is a newer version of. */
async function edition(): Promise<EditorTab> {
	const tab = await imported({}, 'spell');
	await tab.choose('Import');
	await choose(tab, SPELLS_EDITION, 'second-edition.json');
	await set(tab, 'kind', 'spell');
	await set(tab, 'updates', 'emberfall-spells');
	return tab;
}

afterEach(() => document.body.replaceChildren());

describe('the first import', () => {
	it('asks for a file, reads it, and makes a game, a kind and a book in one press', async () => {
		const tab = await openEditorTab({ files: null });
		const writes = countWrites(tab.app);
		await tab.choose('Import');
		expect(said(tab)).toContain('Choose a JSON file on this device. It is read here and sent nowhere, and nothing is written until you select Import.');
		expect(tab.button('Import', tab.page()).hidden).toBe(true);
		await choose(tab, SPELLS);
		expect(document.activeElement?.textContent).toBe('Import from a file');
		expect(state(tab)).toBe('12 entries. Give the game a name.');
		expect([tab.control('bookName').value, tab.control('kindName').value, tab.control('gameName').value]).toEqual(['Emberfall spells', 'Spell', '']);
		while (!said(tab).includes('2.50')) await tab.press('Next example');
		expect(row(tab, 'Price').textContent).toContain('2.50');

		await tab.press('Import 12 entries');
		expect(tab.field('gameName').textContent).toContain('Give the game a name.');
		expect(document.activeElement).toBe(tab.control('gameName'));
		expect(writes).toEqual([]);

		await set(tab, 'gameName', 'Lantern court');
		expect(said(tab)).toMatch(/Will be saved in imported\/emberfall-spells\.sheetbook\. Spell and its \d fields go into system\.sheetbook\./);
		await tab.press('Import 12 entries');
		expect(document.activeElement?.textContent).toBe('Imported 12 entries');
		expect(tab.plugin.settings.ownGames).toEqual(['lantern-court']);
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
		expect(said(tab)).toContain(`To take this back, delete the folder Lantern court in ${COMPENDIUM_FOLDER}. That deletes everything in it, so check it first if you have added anything.`);
		expect(said(tab)).toContain('Emberfall spells uses kinds and fields kept in system.sheetbook. Anyone you send it to needs that file too.');
		expect(said(tab)).toContain('Url is left out: only web addresses or paths.');
		expect(tab.has('Undo')).toBe(false);

		await tab.press('Show the entries');
		// On the book's own page, whose tab says how many there are.
		expect(tab.view.getState()).toMatchObject({ openBook: { id: 'emberfall-spells', kind: 'spell' }, entries: true });
		expect(tab.el.querySelectorAll('.sheetsmith-compendium-editor-entries .sheetsmith-compendium-editor-entry')).toHaveLength(12);
		expect((document.activeElement as HTMLElement | null)?.classList.contains('sheetsmith-compendium-editor-entry')).toBe(true);
	});

	it('names the two files of a game made in a folder that was there', async () => {
		const tab = await openEditorTab({ files: null });
		await tab.app.vault.createFolder(COMPENDIUM_FOLDER);
		await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/Lantern court`);
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'gameName', 'Lantern court');
		expect(tab.field('gameName').textContent).toContain('The folder "Lantern court" is already there. Its files become this game\'s.');
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('To take this back, delete system.sheetbook and imported/emberfall-spells.sheetbook in the folder Lantern court. The folder was there before.');
	});

	it('takes no id that a file of that folder has, so that the book is one it can update', async () => {
		const tab = await openEditorTab({ files: null });
		const { vault } = tab.app;
		await vault.createFolder(COMPENDIUM_FOLDER);
		await vault.createFolder(`${COMPENDIUM_FOLDER}/Lantern court`);
		await vault.create(`${COMPENDIUM_FOLDER}/Lantern court/mine.json`, JSON.stringify({ book: { id: 'emberfall-spells', name: 'Mine' }, entries: [] }));
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'gameName', 'Lantern court');
		await tab.press('Import 12 entries');
		const system = await tab.plugin.compendiums.open('lantern-court');
		expect(system?.problems).toEqual([]);
		expect(system?.books.map(({ id }) => id).sort()).toEqual(['emberfall-spells', 'emberfall-spells-2']);
	});

	it('is beside the kinds and counts of the game it made, with its page still open, and moves nothing until it has', async () => {
		const tab = await openEditorTab();
		const kinds = (): (string | null)[] => Array.from(tab.el.querySelectorAll('[data-key^="kind "]')).map((one) => one.getAttribute('aria-label'));
		const was = kinds();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'game', '');
		await set(tab, 'gameName', 'Lantern court');
		const { vault } = tab.app;
		const create = vault.create.bind(vault);
		vault.create = () => Promise.reject(new Error('EACCES'));
		await tab.press('Import 12 entries');
		expect(tab.page().textContent).toContain('EACCES');
		expect(kinds()).toEqual(was);
		vault.create = create;
		await tab.press('Import 12 entries');
		expect(title(tab)).toBe('Imported 12 entries');
		expect(kinds()).toEqual(['Spells, 12 entries']);
		expect(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')?.selectedOptions[0]?.text).toBe('Lantern court');
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		expect(tab.view.getState()).toMatchObject({ game: 'lantern-court', shown: { page: 'import' } });
	});

	it('is beside the kinds and counts of another game it went into, new or updated, and moves nothing until it has', async () => {
		const tab = await openEditorTab();
		const { vault } = tab.app;
		await vault.createFolder(`${COMPENDIUM_FOLDER}/Lantern court`);
		await vault.create(`${COMPENDIUM_FOLDER}/Lantern court/system.json`, JSON.stringify({ system: { id: 'lantern-court', name: 'Lantern court' }, kinds: [] }));
		await settled();
		const beside = (): unknown[] => [tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')?.value, Array.from(tab.el.querySelectorAll('[data-key^="kind "]')).map((one) => one.getAttribute('aria-label'))];
		const was = beside();
		expect(was[0]).toBe('emberfall');
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'game', 'lantern-court');
		const create = vault.create.bind(vault);
		vault.create = () => Promise.reject(new Error('EACCES'));
		await tab.press('Import 12 entries');
		expect([tab.page().textContent?.includes('EACCES'), beside()]).toEqual([true, was]);
		vault.create = create;
		await tab.press('Cancel');
		expect(beside()).toEqual(was);
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'game', 'lantern-court');
		expect(beside()).toEqual(was);
		await tab.press('Import 12 entries');
		expect([title(tab), beside()]).toEqual(['Imported 12 entries', ['lantern-court', ['Spells, 12 entries']]]);
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		expect(tab.view.getState()).toMatchObject({ game: 'lantern-court', shown: { page: 'import' } });

		enter(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!, 'emberfall');
		await settled();
		await tab.choose('Import');
		await choose(tab, SPELLS_NEXT, 'emberfall-spells-2.json');
		await set(tab, 'game', 'lantern-court');
		await tab.press('Update');
		expect(beside()[0]).toBe('lantern-court');
		await tab.press('Undo');
		expect(title(tab)).toBe('Emberfall spells is as it was');
		expect(beside()).toEqual(['lantern-court', ['Spells, 12 entries']]);
	});

	it('is not the user\'s, though a book of its id was once', async () => {
		const tab = await openEditorTab({ own: ['emberfall/my-table', 'emberfall/Emberfall-spells'] });
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('To change one, open it and select Edit a copy.');
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
		await tab.open({ entry: 'emberfall-spells/kindle' });
		expect(tab.has('Edit a copy')).toBe(true);
	});

	it('says of a game what is so after system.json changed under the page, and writes nothing until then', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'kind', '');
		await set(tab, 'kindName', 'Rite');
		const system = JSON.parse(await tab.text('system.json')) as { kinds: object[] };
		const writes = countWrites(tab.app);
		await under(tab, () => tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...system, kinds: [...system.kinds, { id: 'rite', name: 'Prayer', fields: [] }] })), 'Import 12 entries');
		expect(document.activeElement?.textContent).toBe('Emberfall changed just now. Check the numbers and press Import again.');
		expect(writes.filter((one) => !one.startsWith('modify'))).toEqual([]);
	});

	it('starts on the entry that says the most, and not on one with empty values', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, [{ name: 'Bare', level: '', text: null, school: '' }, { name: 'Half', level: 1, text: null, school: '' }, { name: 'Full', level: 1, text: 'x', school: 'Ash' }]);
		expect(said(tab)).toContain('Example: Full');
	});

	it('starts in the open game and in its kind of that name, whose fields it only fills', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		expect([tab.control('game').value, tab.control('kind').value]).toEqual(['emberfall', 'spell']);
		expect(Array.from(tab.page().querySelectorAll('select')).filter(({ value }) => value.startsWith('new '))).toEqual([]);
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('To take this back, delete imported/emberfall-spells.sheetbook in the folder Emberfall.');
		expect(said(tab)).not.toContain('uses kinds and fields kept');
	});

	it('refuses a new kind called like one that is there, at its field', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'kind', '');
		expect(tab.field('kindName').textContent).toContain('Emberfall already has a kind called Spell. Choose it under Kind.');
		await tab.press('Import 12 entries');
		expect(document.activeElement).toBe(tab.control('kindName'));
		await set(tab, 'kindName', '');
		await tab.press('Import 12 entries');
		expect(tab.field('kindName').textContent).toContain('Give the kind a name, such as spell or item.');
		// Said until it is answered, whatever else is typed.
		await set(tab, 'bookName', 'Ashes');
		expect(tab.field('kindName').textContent).toContain('Give the kind a name, such as spell or item.');
		await set(tab, 'kindName', 'Rite');
		expect(tab.field('kindName').textContent).not.toContain('Give the kind');
		expect(tab.field('kindName').textContent).not.toContain('already has');
		expect(said(tab)).toMatch(/Rite and its \d fields go into the same file, since Emberfall is read-only\./);
	});

	it('says why a row that is called like a field is left out, before and after', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, level: at === 0 ? 1 : 'high' })));
		expect(row(tab, 'Level').textContent).toContain('Not matched to Level: only 1 of 12 values fit it.');
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('Not matched to Level: only 1 of 12 values fit it.');
	});

	it('says what does not fit, on the row with the value as it is, and after', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, level: at === 0 ? '4th-level' : 2 })));
		expect(row(tab, 'Level').textContent).toContain('1 of 12 does not fit and is left out');
		while (!said(tab).includes(`Example: ${String(SPELLS[0]?.name)}`)) await tab.press('Next example');
		expect(row(tab, 'Level').textContent).toContain('"4th-level" is not a number');
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain(`Level: 1 of 12 did not fit and was left out, in ${String(SPELLS[0]?.name)}.`);
	});

	it('says of a list what is not shown of it, and of a value what cannot be', async () => {
		const deep = JSON.parse('{"a": '.repeat(12) + '1' + '}'.repeat(12)) as object;
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one) => ({ ...one, tags: [{ name: 'Fire', page: 3 }], traits: [{ name: 'Ember aura', desc: 'Foes near it burn.', page: 3 }], deep: [deep] })));
		await set(tab, 'kind', '');
		unfoldAny(tab);
		expect(row(tab, 'Tags').textContent).toContain('Only the name of each');
		expect(row(tab, 'School').textContent).toContain('Only its name');
		await move(tab, 'Traits', 'new prose');
		unfoldAny(tab);
		expect(row(tab, 'Traits').textContent).toContain('Only the name and text of each');
		expect(row(tab, 'Deep').textContent).toContain('Nested too deeply to be read');
	});

	it('says why each row it left out is, and nothing of one that the user left out', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, source: 'Core', page: '', pk: at })));
		unfold(tab);
		expect(row(tab, 'School').textContent).toContain('No field of that name in Spell');
		expect(row(tab, 'Page').textContent).toContain('Empty in every entry');
		await set(tab, 'kind', '');
		unfoldAny(tab);
		expect(row(tab, 'Source').textContent).toContain('The same in every entry');
		expect(row(tab, 'Url').textContent).toContain('Only web addresses or paths');
		expect(row(tab, 'Pk').textContent).toContain('Only tells entries apart');
		await set(tab, 'kindName', 'Rite');
		await move(tab, 'Price', 'out');
		expect(row(tab, 'Price').querySelectorAll('.sheetsmith-compendium-import-note')).toHaveLength(0);
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('Source is left out: the same in every entry.');
		expect(said(tab)).toContain('Page is left out: empty in every entry.');
		expect(said(tab)).toContain('Price is left out.');
	});

	it('folds only what is left out, and keeps a row that is moved in sight and in focus', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, level: at === 1 ? one.level : `Circle ${at}` })));
		const fold = (): string => tab.page().querySelector(`${OUT} > summary`)?.textContent ?? '';
		const folded = (): (string | null | undefined)[] => Array.from(tab.page().querySelectorAll(`${OUT} .sheetsmith-compendium-import-row`)).map((one) => one.firstElementChild?.textContent);
		expect(fold()).toBe('4 fields are left out: School, Price, Ritual and Url');
		unfold(tab);
		await move(tab, 'Price', 'field level');
		expect(fold()).toBe('3 fields are left out: School, Ritual and Url');
		expect(folded()).toEqual(['School', 'Ritual', 'Url']);
		expect(document.activeElement).toBe(row(tab, 'Price').querySelector('select'));
		await move(tab, 'Price', 'out');
		expect(folded()).toEqual(['School', 'Ritual', 'Url']);
		expect(document.activeElement).toBe(row(tab, 'Price').querySelector('select'));
	});

	it('counts what does not fit at the top, once nothing is missing', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, level: at < 4 ? 'high' : one.level })));
		expect(state(tab)).toBe('12 entries. 4 values do not fit.');
		expect(row(tab, 'Level').querySelector('.sheetsmith-compendium-import-warns')?.textContent).toBe('4 of 12 do not fit and are left out');
		await set(tab, 'bookName', '');
		expect(state(tab)).toBe('12 entries. Give the book a name.');
	});

	it('moves a row to another field, and offers no field twice', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await move(tab, 'Level', 'out');
		unfold(tab);
		await move(tab, 'Price', 'field level');
		expect(document.activeElement).toBe(row(tab, 'Price').querySelector('select'));
		const level = Array.from(row(tab, 'Level').querySelectorAll('option')).find(({ value }) => value === 'field level');
		expect(level?.disabled).toBe(true);
		await tab.press('Import 12 entries');
		expect(importKeyOf(await read(tab))?.fields).toContainEqual({ from: ['price'], to: 'level' });
	});

	it('says that ids of only numbers were chosen', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map(({ index: _, ...one }, at) => ({ id: at + 1, ...one })));
		expect(tab.control('id').value).toBe('["name"]');
		await set(tab, 'id', '["id"]');
		expect(tab.field('id').textContent).toContain('These are only numbers. If they are just positions in the list, a later import mixes the entries up.');
		await tab.press('Import 12 entries');
		expect((await entriesOf(tab))[0]?.id).toBe('1');
	});
});

describe('the headings and the fold', () => {
	/** The line of **Recognized by**, and whether it is open. */
	const by = (tab: EditorTab): unknown[] => {
		const details = tab.page().querySelector<HTMLDetailsElement>(BY);
		return details === null ? [] : [details.querySelector('summary')?.textContent, details.open];
	};
	const heads = (tab: EditorTab): HTMLElement[] => Array.from(tab.page().querySelectorAll<HTMLElement>('.sheetsmith-compendium-import-heads'));
	const numbered = SPELLS.map(({ index: _, ...one }, at) => ({ id: at + 1, ...one }));
	const opened = async (value: unknown): Promise<EditorTab> => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, value);
		return tab;
	};

	it('heads the rows of the file once, after the two that go the other way', async () => {
		const tab = await opened(SPELLS);
		expect(heads(tab).map((one) => Array.from(one.children, (part) => part.textContent))).toEqual([['In the file', 'Example', 'Goes to']]);
		const [only] = heads(tab);
		expect(only?.previousElementSibling).toBe(tab.page().querySelector(BY));
		expect(only?.nextElementSibling?.classList.contains('sheetsmith-compendium-import-row')).toBe(true);
		unfoldAny(tab);
		expect(heads(tab)).toHaveLength(1);
		await tab.press('Import 12 entries');
		expect(heads(tab)).toEqual([]);
	});

	it('comes after what an update says of new fields', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT.map((one) => ({ ...one, omen: 'Rain' })));
		expect(heads(tab)[0]?.previousElementSibling?.classList.contains('sheetsmith-compendium-import-fresh')).toBe(true);
	});

	it('heads nothing with no such row in sight, as where every one starts folded, and before a list is chosen', async () => {
		const tab = await opened(SPELLS.map(({ index, name }) => ({ index, name })));
		expect([heads(tab), by(tab)]).toEqual([[], ['Recognized by index', false]]);
		const folded = await opened(SPELLS.map(({ index, name, url }) => ({ index, name, url })));
		expect(heads(folded)).toEqual([]);
		unfold(folded);
		expect([row(folded, 'Url').closest(OUT) !== null, heads(folded)]).toEqual([true, []]);
		const several = await opened(SEVERAL);
		expect([heads(several), by(several)]).toEqual([[], []]);
	});

	it('says in its line what was chosen, and as last time on an update', async () => {
		expect(by(await opened(SPELLS))).toEqual(['Recognized by index', false]);
		expect(by(await opened(numbered))).toEqual(['Recognized by name', false]);
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		expect(by(tab)).toEqual(['Recognized by index, as last time', false]);
	});

	it('opens by itself where the ids are only numbers, and then stays as the user leaves it', async () => {
		const tab = await opened(numbered);
		await set(tab, 'id', '["id"]');
		expect(by(tab)).toEqual(['Recognized by id', true]);
		unfold(tab, BY, false);
		tab.view.onResize();
		await move(tab, 'Level', 'out');
		expect(by(tab)).toEqual(['Recognized by id', false]);
		await tab.press('Import 12 entries');
		await update(tab, numbered.map((one, at) => (at === 0 ? { ...one, name: 'Ember whip' } : one)));
		expect(by(tab)).toEqual(['Recognized by id, as last time', true]);
	});

	it('keeps it open with the focus on its menu at a choice, and closed again for another file', async () => {
		const tab = await opened(SPELLS);
		unfold(tab, BY);
		await set(tab, 'id', '["name"]');
		expect([by(tab), document.activeElement === tab.control('id')]).toEqual([['Recognized by name', true], true]);
		await choose(tab, SPELLS, 'again.json');
		expect(by(tab)).toEqual(['Recognized by index', false]);
	});
});

describe('what has to be chosen', () => {
	it('chooses no list of several, and waits', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SEVERAL, 'emberfall-all.json');
		expect(options(tab, 'list')[0]).toBe('Choose a list');
		expect(options(tab, 'list')).toHaveLength(4);
		expect(tab.el.querySelector('[data-field="bookName"]')).toBeNull();
		await set(tab, 'list', '0');
		expect(tab.has('Choose another file')).toBe(true);
		expect(tab.el.querySelector('[data-field="bookName"]')).not.toBeNull();
		await tab.press(tab.page().querySelector('.mod-cta')?.textContent ?? '');
		await tab.press('Import another list');
		expect(tab.control('list').value).toBe('');
	});

	it('waits for a name it did not find', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map(({ name, ...one }) => ({ ...one, nome: name })));
		expect(tab.field('name').textContent).toContain('Choose which field is the name.');
		expect(row(tab, 'Level')).not.toBeNull();
		expect(state(tab)).toBe('12 entries. Choose which field is the name.');
		expect(options(tab, 'name')).toContain('nome: Ember lash');
		expect(tab.page().querySelector(`${OUT} > summary`)?.textContent).toBe('3 fields are left out: School, Price and Ritual');
		const menu = tab.control('name');
		expect(menu.getAttribute('aria-invalid')).toBeNull();
		await tab.press('Import', tab.page());
		expect(document.activeElement).toBe(menu);
		expect(menu.getAttribute('aria-invalid')).toBe('true');
		const wrong = tab.field('name').querySelector('.sheetsmith-compendium-import-wrong');
		expect(wrong?.textContent).toBe('Choose which field is the name.');
		expect(document.getElementById(menu.getAttribute('aria-describedby') ?? '')?.contains(wrong)).toBe(true);
		await set(tab, 'name', '["nome"]');
		await tab.press('Import 12 entries');
		expect(importKeyOf(await read(tab))?.name).toEqual(['nome']);
	});

	it.each([
		['a tree', TREE, 'emberfall-spells.json is not a list of entries, or keeps them in a way Sheetsmith cannot read. Sheetsmith can import a file where most of what it holds is one or more lists. Look for another file from the same source, such as one for spells or items only. Nothing was written.'],
		['one entry', { name: 'Ember lash', level: 1 }, 'emberfall-spells.json holds one entry, not a list. Sheetsmith can import a file that holds a list of them.'],
		['no JSON', '[{"name": "x"},\n', 'is not valid JSON at line'],
	])('refuses %s, says why on the page, and keeps nothing', async (_, value, why) => {
		const tab = await openEditorTab();
		const writes = countWrites(tab.app);
		await tab.choose('Import');
		await choose(tab, value);
		expect(document.activeElement?.textContent).toContain(why);
		expect(tab.has('Choose a file')).toBe(true);
		expect(writes).toEqual([]);
	});

	it('offers the texts in the one object of each record too, and calls the rows by what is chosen', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS.map(({ name, ...one }, at) => ({ pk: at + 1, code: `c${at}`, fields: { ...one, nome: name } })));
		expect(options(tab, 'name')).toContain('fields: nome: Ember lash');
		// All of it is one row until the name is found in there, and what goes into Text now goes nowhere after.
		unfoldAny(tab);
		await move(tab, 'Fields', 'field text');
		await set(tab, 'name', '["fields","nome"]');
		expect(row(tab, 'Level').querySelector('select')?.value).toBe('field level');
		expect(row(tab, 'Text').querySelector('select')?.value).toBe('field text');
		expect(options(tab, 'name')).toContain('nome');
		await set(tab, 'name', '["code"]');
		expect(row(tab, 'Fields').querySelector('select')?.value).toBe('field text');
		await set(tab, 'name', '["fields","nome"]');
		await tab.press('Import 12 entries');
		expect(importKeyOf(await read(tab))?.name).toEqual(['fields', 'nome']);
		expect((await read(tab)).import).not.toHaveProperty('wrapper');
	});

	it('chooses nothing in a file that looks like one entry with a list in it', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, { id: 'gloom', name: 'Gloom hound', attacks: SPELLS });
		expect(tab.field('list').textContent).toContain('This file looks like one entry with a list inside it.');
		expect(options(tab, 'list')).toEqual(['Choose a list', 'attacks (12)']);
		expect(tab.el.querySelector('[data-field="book"]')).toBeNull();
	});

	it('is kept while the tab is open, and dropped by Cancel', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'bookName', 'Ashes');
		await tab.open({ entry: 'core-rules/ember-lash' });
		await tab.choose('Import');
		expect(tab.control('bookName').value).toBe('Ashes');
		await tab.press('Cancel');
		await tab.choose('Import');
		expect(tab.has('Choose a file')).toBe(true);
	});
});

describe('a menu with one option', () => {
	const SPELL = EMBERFALL_SYSTEM.kinds[0];
	/** Which of the three menus are on the page. */
	const menus = (tab: EditorTab): string[] => ['book', 'game', 'kind'].filter((key) => tab.el.querySelector(`[data-field="${key}"]`) !== null);
	/** A name box is called what it is for, and is described by nothing that is not there. */
	function expectNamed(tab: EditorTab, key: string, label: string): void {
		const box = tab.control(key);
		expect(tab.el.querySelector(`label[for="${box.id}"]`)?.textContent).toBe(label);
		for (const id of (box.getAttribute('aria-describedby') ?? '').split(' ').filter((one) => one !== '')) {
			expect(tab.el.querySelector(`#${id}`)?.closest('[hidden]')).toBeNull();
		}
	}
	async function game(tab: EditorTab, folder: string, kinds: readonly unknown[]): Promise<void> {
		const path = `${COMPENDIUM_FOLDER}/${folder}`;
		const text = JSON.stringify({ system: { id: folder.toLowerCase(), name: folder }, kinds });
		const file = tab.app.vault.getFileByPath(`${path}/system.sheetbook`);
		if (file !== null) await tab.app.vault.modify(file, text);
		else {
			for (const one of [COMPENDIUM_FOLDER, path]) if (tab.app.vault.getFolderByPath(one) === null) await tab.app.vault.createFolder(one);
			await tab.app.vault.create(`${path}/system.sheetbook`, text);
		}
		await settled();
	}

	it('is not shown, and comes with a second one, whatever brings it', async () => {
		const tab = await openEditorTab({ files: null });
		await tab.choose('Import');
		await choose(tab, SPELLS);
		expect(menus(tab)).toEqual([]);
		expectNamed(tab, 'bookName', 'Name of the new book');
		expectNamed(tab, 'gameName', 'Name of the new game');
		expectNamed(tab, 'kindName', 'Name of the new kind');
		await tab.press('Import 12 entries');
		expectNamed(tab, 'gameName', 'Name of the new game');

		// Whoever is typing a name stays in it, with the caret where it was.
		await set(tab, 'gameName', 'Lantern court');
		(tab.control('gameName') as HTMLTextAreaElement).setSelectionRange(3, 3);
		await game(tab, 'Tides', []);
		expect(menus(tab)).toEqual(['game']);
		expect(document.activeElement).toBe(tab.control('gameName'));
		expect((tab.control('gameName') as HTMLTextAreaElement).selectionStart).toBe(3);

		await set(tab, 'game', 'tides');
		expect(menus(tab)).toEqual(['game']);
		expectNamed(tab, 'kindName', 'Name of the new kind');
		await tab.press('Import 12 entries');
		await tab.choose('Import');
		await choose(tab, SPELLS_EDITION, 'second-edition.json');
		expect(menus(tab)).toEqual(['book', 'game', 'kind']);
		await set(tab, 'game', '');
		expect(menus(tab)).toEqual(['game']);
	});

	it('leaves focus on the page where it went from under it', async () => {
		const tab = await openEditorTab({ files: null });
		await game(tab, 'Tides', [SPELL]);
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'game', 'tides');
		expect(menus(tab)).toEqual(['game', 'kind']);
		tab.control('kind').focus();
		await game(tab, 'Tides', []);
		expect(menus(tab)).toEqual(['game']);
		expect(document.activeElement?.textContent).toBe('Import from a file');
	});

	it('asks for a new kind where the only one was chosen and is gone', async () => {
		const tab = await openEditorTab({ files: null });
		await game(tab, 'Tides', [SPELL]);
		await tab.choose('Import');
		await choose(tab, SPELLS, 'rites.json');
		await set(tab, 'game', 'tides');
		await set(tab, 'kind', 'spell');
		await game(tab, 'Tides', []);
		expect(menus(tab)).toEqual(['game']);
		expect(said(tab)).not.toContain('has no kind called');
		await set(tab, 'kindName', 'Rite');
		await tab.press('Import 12 entries');
		expect(title(tab)).toBe('Imported 12 entries');
	});
});

describe('the line above the rows', () => {
	const HOW = 'This is how one entry will be saved. If something is in the wrong place, change its menu.';

	it('is there with the rows, once, and not before', async () => {
		const tab = await imported();
		expect(said(tab)).not.toContain(HOW);
		await tab.choose('Import');
		expect(said(tab)).not.toContain(HOW);
		await choose(tab, SEVERAL, 'emberfall-all.json');
		expect(said(tab)).not.toContain(HOW);
		await update(tab, SPELLS_NEXT);
		expect(said(tab).split(HOW)).toHaveLength(2);
		const line = Array.from(tab.page().querySelectorAll('p')).find((one) => one.textContent === HOW);
		expect(line?.nextElementSibling?.className).toBe('sheetsmith-compendium-import-rows');
	});
});

describe('a later import', () => {
	it('is begun from the book\'s page, which names the file, says what changes, and asks nothing of an unchanged one', async () => {
		const tab = await imported();
		await tab.press('Books, see all');
		await tab.press('Emberfall spells', tab.page());
		expect(tab.el.textContent).toContain('from emberfall-spells.json');
		await tab.press('Update from a file');
		expect(title(tab)).toBe('Update Emberfall spells');
		expect(said(tab)).toContain('nothing is written until you select Update.');
		await choose(tab, SPELLS_NEXT, 'emberfall-spells-2.json');
		expect(title(tab)).toBe('Update Emberfall spells');
		expect(tab.control('book').value).toBe('emberfall-spells');
		expect(state(tab)).toBe('1 new, 3 changed, 1 not in this file.');
		expect(said(tab)).toContain('Nobody has changed this book since its last import.');
		expect(said(tab)).toContain('New in this file, and left out: Mishap.');
		expect(tab.el.querySelector('[data-field="game"]')).toBeNull();
		const writes = countWrites(tab.app);
		await tab.press('Update');
		expect(writes.filter((one) => one.startsWith('process'))).toHaveLength(1);
		expect(title(tab)).toBe('Updated Emberfall spells');
		expect(said(tab)).toContain('New in this file, and left out: Mishap.');
		expect(said(tab)).toContain('1 entry not in the file was kept.');
	});

	it('finds the book by itself, and says when there is nothing new', async () => {
		const tab = await imported();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		expect(tab.control('book').value).toBe('emberfall-spells');
		expect(state(tab)).toBe('This file has nothing new for Emberfall spells.');
		expect(tab.page().querySelector<HTMLElement>('.mod-cta')?.hidden).toBe(true);
	});

	it('starts a new book from a file laid out alike with other entries', async () => {
		const tab = await imported();
		await tab.choose('Import');
		await choose(tab, SPELLS.map((one, at) => ({ ...one, index: `other-${at}`, name: `Other ${at}` })), 'others.json');
		expect(tab.control('book').value).toBe('');
	});

	it('puts a new field somewhere when told to, and no longer calls it new', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		await move(tab, 'Mishap', 'new prose');
		expect(said(tab)).not.toContain('New in this file');
		await tab.press('Update');
		expect(importKeyOf(await read(tab))?.fields).toContainEqual({ from: ['mishap'], to: 'mishap' });
	});

	it('removes what the file lacks only with the switch on', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		const box = tab.page().querySelector<HTMLInputElement>('input[type="checkbox"]');
		expect(box?.checked).toBe(false);
		expect(box?.parentElement?.textContent).toBe('Remove the 1 entry that is not in this file');
		expect(said(tab)).toContain('Characters who picked it keep it.');
		expect(said(tab)).not.toContain('you wrote in this book');
		box?.click();
		await settled();
		await tab.press('Update');
		expect(await entriesOf(tab)).toHaveLength(12);
	});

	it('asks where the book is marked as the user\'s, and Cancel writes nothing', async () => {
		const tab = await imported();
		await tab.plugin.ownBooks.mark('emberfall', 'emberfall-spells');
		await update(tab, SPELLS_NEXT);
		const writes = countWrites(tab.app);
		await tab.press('Update');
		expect(document.querySelector('.modal')?.textContent).toContain('Update Emberfall spells? You allowed editing it.');
		await answer('Cancel');
		expect(writes).toEqual([]);
		await tab.press('Update');
		await answer('Update');
		expect(writes.filter((one) => one.startsWith('process'))).toHaveLength(1);
		expect(tab.plugin.settings.ownBooks).toContain('emberfall/emberfall-spells');
	});

	it('says what is lost of a changed book, asks without the mark, and puts all of it back', async () => {
		const tab = await imported();
		const changed = await read(tab);
		(changed.entries as JsonObject[])[0] = { ...(changed.entries as JsonObject[])[0], modifiers: ['+1 to level'], name: 'Mine' };
		const was = JSON.stringify(changed);
		await tab.app.vault.modify(tab.file(BOOK), was);
		await settled();
		await update(tab, SPELLS_NEXT);
		expect(said(tab)).toContain('This book was changed after it was imported, in the editor or by hand in its file. Updating loses changes to names and to the fields filled below. Modifiers and other fields stay. Entries deleted from the book come back if this file has them.');
		expect(said(tab)).toContain('It may be an entry you wrote in this book.');
		await tab.press('Update');
		expect(document.querySelector('.modal')?.textContent).toContain('Update Emberfall spells? It was changed after it was imported.');
		await answer('Update');
		expect((await entriesOf(tab))[0]?.modifiers).toEqual(['+1 to level']);
		await tab.press('Undo');
		expect(await tab.text(BOOK)).toBe(was);
		expect(tab.has('Undo')).toBe(false);
		expect(title(tab)).toBe('Emberfall spells is as it was');
		expect(document.activeElement?.textContent).toBe('Emberfall spells is as it was');
		expect(said(tab)).toContain('The update was undone. Kinds and fields it added to the game stay, and change nothing by themselves.');
	});

	it('says beside Undo how long it works, for as long as it is there', async () => {
		const tab = await imported();
		const LASTS = 'Undo works only until you leave this page.';
		expect(said(tab)).not.toContain(LASTS);
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		const by = tab.button('Undo').getAttribute('aria-describedby') ?? '';
		expect(tab.el.querySelector(`#${by}`)?.textContent).toBe(LASTS);
		await tab.press('Undo');
		expect(said(tab)).not.toContain(LASTS);
		expect(document.activeElement?.textContent).toBe('Emberfall spells is as it was');
	});

	it('says so where an update cannot be put back', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		await tab.app.vault.modify(tab.file(BOOK), `${await tab.text(BOOK)} `);
		await settled();
		await tab.press('Undo');
		expect(title(tab)).toBe('Emberfall spells was not put back');
		expect(said(tab)).toContain('Emberfall spells was changed, moved or replaced after the update, so it was left as it is.');
	});

	it('names five entries the file lacks, and all of them when asked', async () => {
		const tab = await imported();
		await update(tab, SPELLS.slice(6));
		const names = (): string => tab.page().querySelector('.sheetsmith-compendium-import-gone span')?.textContent ?? '';
		const first = SPELLS.slice(0, 6).map(({ name }) => name as string);
		expect(names()).toBe(`${first.slice(0, 5).join(', ')}…`);
		expect(said(tab)).toContain('Characters who picked them keep them.');
		await tab.press('Show all');
		expect(names()).toBe(first.join(', '));
		expect(tab.has('Show all')).toBe(false);
	});

	it('says where a row went whose field the kind has lost', async () => {
		const tab = await imported();
		const book = await read(tab);
		const [kind] = book.kinds as { fields: { id: string }[] }[];
		if (kind === undefined) throw new Error('no kind');
		kind.fields = kind.fields.filter(({ id }) => id !== 'price');
		await tab.app.vault.modify(tab.file(BOOK), JSON.stringify(book));
		await settled();
		await update(tab, SPELLS_NEXT);
		expect(said(tab)).toContain('It went into "price" last time, which Rite no longer has.');
	});

	it('says how a file differs from the last one, and updates anyway', async () => {
		const tab = await imported();
		await update(tab, SPELLS_EDITION, 'emberfall-second-edition.json');
		expect(tab.control('book').value).toBe('');
		expect(said(tab)).toContain('This file is laid out differently from the last one imported into Emberfall spells: it has no field called "text". Import makes a new book. To change Emberfall spells instead, select Update Emberfall spells anyway.');
		expect(title(tab)).toBe('Import from a file');
		await tab.press('Update Emberfall spells anyway');
		expect(tab.control('book').value).toBe('emberfall-spells');
		expect(row(tab, 'Description').querySelector('select')?.value).toBe('field text');
	});

	/** A file of these imported as the kind Rite, by the name at a place where it is not found. */
	async function importedAs(items: object[], name: string | null = null): Promise<EditorTab> {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, items);
		if (name !== null) await set(tab, 'name', name);
		await set(tab, 'kind', '');
		await set(tab, 'kindName', 'Rite');
		await tab.press(`Import ${items.length} entries`);
		return tab;
	}
	const GAINED: readonly (readonly [string, (at: number) => object])[] = [
		['a label', (at) => ({ label: `n${at}` })],
		['more keys than a wrapper has', (at) => ({ a: at, b: at, c: at })],
	];

	it.each(GAINED)('reads a file wrapped round its names through every update, after it gained %s', async (_, more) => {
		const wrapped = (level: number, extra: (at: number) => object = () => ({})): object[] =>
			SPELLS.map((one, at) => ({ pk: at + 1, ...extra(at), fields: { ...one, level: level + at } }));
		const tab = await importedAs(wrapped(1));
		const was = importKeyOf(await read(tab))?.fields;
		for (const level of [5, 6, 7]) {
			await update(tab, wrapped(level, more));
			expect(state(tab)).toBe('0 new, 12 changed, 0 not in this file.');
			expect(said(tab).includes('New in this file, and left out')).toBe(level === 5);
			expect(said(tab)).not.toContain('Not in this file any more');
			expect(row(tab, 'Recognized by').textContent).toContain('By index, as last time.');
			await tab.press('Update');
			expect((await entriesOf(tab))[0]?.fields).toMatchObject({ level });
			expect(importKeyOf(await read(tab))?.fields).toEqual(was);
		}
	});

	it.each(GAINED)('reads an object beside the name as one more value through every update, after it gained %s', async (_, more) => {
		const items = (level: number, extra: (at: number) => object = () => ({})): object[] =>
			SPELLS.map(({ name, index: _index, ...one }, at) => ({ pk: at + 1, nome: name, ...extra(at), fields: { ...one, level: level + at } }));
		const tab = await importedAs(items(1), '["nome"]');
		const [first] = await entriesOf(tab);
		// It has a text of its own, so it is one field, all of it (Q2).
		expect((first?.fields as JsonObject).fields).toContain('level: 1, ');
		const ids = (await entriesOf(tab)).map(({ id }) => id);
		const was = importKeyOf(await read(tab))?.fields;
		for (const level of [5, 6, 7]) {
			await update(tab, items(level, more));
			expect(state(tab)).toBe('0 new, 12 changed, 0 not in this file.');
			expect(said(tab)).not.toContain('Not in this file any more');
			await tab.press('Update');
			const entries = await entriesOf(tab);
			expect(entries.map(({ id }) => id)).toEqual(ids);
			expect((entries[0]?.fields as JsonObject).fields).toContain(`level: ${level}, `);
			expect(importKeyOf(await read(tab))?.fields).toEqual(was);
		}
	});

	it('goes on seeing what changed where another name was taken for one that is gone', async () => {
		const items = (key: string, level: number): object[] => SPELLS.map(({ name }, at) => ({ pk: at + 1, [key]: name, fields: { level: level + at, range: `${at} m` } }));
		const tab = await importedAs(items('nome', 1), '["nome"]');
		const was = importKeyOf(await read(tab))?.fields;
		await update(tab, items('label', 5));
		expect(said(tab)).toContain('it has no field called "nome".');
		await tab.press('Update Emberfall spells anyway');
		expect(state(tab)).toBe('0 new, 12 changed, 0 not in this file.');
		await tab.press('Update');
		expect(await entriesOf(tab)).toHaveLength(12);
		expect((await entriesOf(tab))[0]?.fields).toMatchObject({ 'fields-level': 5, 'fields-range': '0 m' });
		expect(importKeyOf(await read(tab))?.fields).toEqual(was);
	});

	it('says what is gone and what is new where the object beside the name is called something else, and keeps its values', async () => {
		const items = (key: string, level: number): object[] => SPELLS.map(({ name }, at) => ({ pk: at + 1, nome: name, [key]: { level: level + at, range: `${at} m` } }));
		const tab = await importedAs(items('fields', 1), '["nome"]');
		const was = (await entriesOf(tab)).map(({ fields }) => fields);
		await update(tab, items('data', 5));
		await tab.press('Update Emberfall spells anyway');
		expect(said(tab)).toContain('New in this file, and left out: Data: level, Data: range.');
		expect(said(tab)).toContain('Not in this file any more, so the book keeps what it has: Fields: level, Fields: range.');
		expect(state(tab)).toBe('This file has nothing new for Emberfall spells.');
		await move(tab, 'Data: level', 'new number');
		await tab.press('Update');
		(await entriesOf(tab)).forEach(({ fields }, at) => expect(fields).toMatchObject(was[at] as object));
	});

	it.each([
		['in some records', '["nome"]', (cost: object | string | null) => ({ cost: cost ?? undefined })],
		['in every record', '["nome"]', (cost: object | string | null) => ({ cost: cost ?? { quantity: 9, unit: 'cp' } })],
		['in a wrapper round the name', '["fields","nome"]', (cost: object | string | null) => ({ cost: cost ?? { quantity: 9, unit: 'cp' } })],
	])('says before the press what no longer reads where an object %s has become a text, and keeps what the book had', async (_, name, more) => {
		const items = (first: object | string, level = 1): object[] =>
			[first, { quantity: 3, unit: 'sp' }, null].map((cost, at) => {
				const one = { nome: ['Lamp oil', 'Salt rope', 'Chalk'][at], level: level + at, ...more(cost) };
				return name === '["nome"]' ? one : { pk: at + 1, fields: one };
			});
		const tab = await importedAs(items({ quantity: 6, unit: 'sp' }), name);
		const costs = async (): Promise<unknown[]> => (await entriesOf(tab)).map(({ fields }) => [(fields as JsonObject)['cost-quantity'], (fields as JsonObject)['cost-unit']]);
		const was = await costs();
		expect(was[0]).toEqual([6, 'sp']);
		// One further down that is gone says nothing of how the file is laid out.
		await update(tab, items({ quantity: 6, unit: 'sp' }, 5));
		expect(state(tab)).toBe('0 new, 3 changed, 0 not in this file.');
		expect(row(tab, 'Cost: quantity')).toBeDefined();
		await update(tab, items('free', 5));
		expect(row(tab, 'Cost').textContent).toContain('free');
		expect(said(tab)).toContain('New in this file, and left out: Cost.');
		expect(said(tab)).toContain('Not in this file any more, so the book keeps what it has: Cost: quantity, Cost: unit.');
		await tab.press('Update');
		expect(await costs()).toEqual(was);
	});

	it('leaves the entry as it was where all of a record that wrapped its name has become a text', async () => {
		const items = (last: unknown): object[] => SPELLS.map((one, at) => ({ pk: at + 1, fields: at === 11 ? last : one }));
		const tab = await importedAs(items(SPELLS[11]));
		const was = await entriesOf(tab);
		await update(tab, items('free'));
		expect(said(tab)).toContain('Remove the 1 entry that is not in this file');
		expect(said(tab)).toContain('1 item has no name and is left out.');
		expect(await entriesOf(tab)).toEqual(was);
	});

	it('writes only what its question was about', async () => {
		const tab = await imported();
		await tab.plugin.ownBooks.mark('emberfall', 'emberfall-spells');
		await update(tab, SPELLS_NEXT);
		tab.page().querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
		await settled();
		await tab.press('Update');
		const held = await read(tab);
		const was = JSON.stringify({ ...held, entries: [...(held.entries as JsonObject[]), { id: 'mine', kind: 'rite', name: 'My own rite' }] });
		await tab.app.vault.modify(tab.file(BOOK), was);
		await settled();
		await answer('Update');
		expect(await tab.text(BOOK)).toBe(was);
		expect(document.activeElement?.textContent).toBe('Emberfall spells changed just now. Check the numbers and press Update again.');
		expect(state(tab)).toBe('1 new, 3 changed, 2 not in this file.');
		await tab.press('Update');
		await answer('Update');
		expect(title(tab)).toBe('Updated Emberfall spells');
	});

	it('says why where the book is gone when its question is answered', async () => {
		const tab = await imported();
		await tab.plugin.ownBooks.mark('emberfall', 'emberfall-spells');
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		await tab.app.vault.delete(tab.file(BOOK));
		await settled();
		const writes = countWrites(tab.app);
		await answer('Update');
		expect(writes).toEqual([]);
		expect(document.activeElement?.textContent).toBe('Emberfall changed just now. Check the numbers and press Import again.');
	});

	it('asks once, however often it is pressed, and again once it was answered', async () => {
		const tab = await imported();
		await tab.plugin.ownBooks.mark('emberfall', 'emberfall-spells');
		await update(tab, SPELLS_NEXT);
		const button = tab.button('Update', tab.page());
		button.click();
		button.click();
		await settled();
		button.click();
		await settled();
		expect(modals()).toBe(1);
		await answer('Cancel');
		expect(modals()).toBe(0);
		await tab.press('Update');
		expect(modals()).toBe(1);
	});

	it('writes nothing where the counts moved with the press, and shows the new ones', async () => {
		const tab = await imported();
		const held = await read(tab);
		await update(tab, SPELLS_NEXT);
		// Another device has imported the same file, so nothing says that anybody changed it.
		const other = await openEditorTab({ into: document.body.createDiv() });
		await other.choose('Import');
		await choose(other, SPELLS.slice(0, 6));
		await set(other, 'kind', '');
		await set(other, 'kindName', 'Rite');
		await other.press('Import 6 entries');
		const was = await other.text(BOOK);
		expect(JSON.parse(was)).not.toEqual(held);
		await under(tab, () => tab.app.vault.modify(tab.file(BOOK), was), 'Update');
		expect(await tab.text(BOOK)).toBe(was);
		expect(document.activeElement?.textContent).toBe('Emberfall spells changed just now. Check the numbers and press Update again.');
		expect(state(tab)).toBe('6 new, 3 changed, 0 not in this file.');
	});

	it('goes on with a name typed as it was pressed', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		tab.type('bookName', 'Ashes');
		tab.button('Import 12 entries').click();
		await settled();
		expect((await read(tab, 'imported/ashes.sheetbook')).book).toEqual({ id: 'ashes', name: 'Ashes' });
	});

	it('updates the book of the game it was started from, where another has one of that id', async () => {
		const tab = await openEditorTab({ files: null });
		for (const name of ['Alpha', 'Beta']) {
			await tab.choose('Import');
			await choose(tab, SPELLS);
			if (tab.el.querySelector('[data-field="bookName"]') === null) await set(tab, 'book', '');
			if (tab.el.querySelector('[data-field="gameName"]') === null) await set(tab, 'game', '');
			await set(tab, 'gameName', name);
			await tab.press('Import 12 entries');
		}
		for (const game of ['alpha', 'beta']) {
			await tab.view.show({ game }, null);
			await settled();
			await tab.press('Books, see all');
			await tab.press('Emberfall spells', tab.page());
			await tab.press('Update from a file');
		}
		await choose(tab, SPELLS_NEXT);
		expect(said(tab)).toContain('In Beta, as Spell.');
		await tab.press('Update');
		const count = async (game: string): Promise<number | undefined> => (await tab.plugin.compendiums.open(game))?.entries.length;
		expect([await count('alpha'), await count('beta')]).toEqual([12, 13]);
	});

	it('is of the book whose page it is pressed on, wherever the import was taken since', async () => {
		const tab = await openEditorTab({ files: null });
		for (const name of ['Alpha', 'Beta']) {
			await tab.choose('Import');
			await choose(tab, SPELLS);
			if (tab.el.querySelector('[data-field="bookName"]') === null) await set(tab, 'book', '');
			if (tab.el.querySelector('[data-field="gameName"]') === null) await set(tab, 'game', '');
			await set(tab, 'gameName', name);
			await tab.press('Import 12 entries');
		}
		const press = async (): Promise<void> => {
			await tab.view.show({ game: 'alpha' }, null);
			await settled();
			await tab.press('Books, see all');
			await tab.press('Emberfall spells', tab.page());
			await tab.press('Update from a file');
		};
		await press();
		await choose(tab, SPELLS_NEXT);
		expect(said(tab)).toContain('In Alpha, as Spell.');
		// Untouched, it is the one that was begun.
		await press();
		expect(said(tab)).toContain('In Alpha, as Spell.');
		await set(tab, 'book', '');
		await set(tab, 'game', 'beta');
		await press();
		expect(title(tab)).toBe('Update Emberfall spells');
		await choose(tab, SPELLS_NEXT);
		expect(said(tab)).toContain('In Alpha, as Spell.');
	});

	it('is of an unchanged book after one, and of a changed one after a save in it', async () => {
		const tab = await imported();
		await tab.plugin.ownBooks.mark('emberfall', 'emberfall-spells');
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		await answer('Update');
		const later = SPELLS_NEXT.map((one, at) => (at === 0 ? { ...one, level: 9 } : one));
		await update(tab, later);
		expect(said(tab)).toContain('Nobody has changed this book since its last import.');
		await tab.press('Cancel');
		await tab.open({ entry: 'emberfall-spells/kindle' });
		tab.type('name', 'Kindle, slowly');
		await tab.press('Save');
		await update(tab, later);
		expect(said(tab)).toContain('This book was changed after it was imported');
	});

	it('goes on using ids that are only numbers where the user chose them', async () => {
		const tab = await openEditorTab();
		const numbered = SPELLS.map(({ index: _, ...one }, at) => ({ id: at + 1, ...one }));
		await tab.choose('Import');
		await choose(tab, numbered);
		await set(tab, 'id', '["id"]');
		await tab.press('Import 12 entries');
		await update(tab, numbered.map((one, at) => (at === 0 ? { ...one, name: 'Ember whip' } : one)));
		expect(row(tab, 'Recognized by').textContent).toContain('By id, as last time.');
		expect(row(tab, 'Recognized by').textContent).toContain('These are only numbers.');
		expect(row(tab, 'Recognized by').querySelector('select')).toBeNull();
		expect(state(tab)).toBe('0 new, 1 changed, 0 not in this file.');
		await tab.press('Update');
		expect((await entriesOf(tab))[0]).toMatchObject({ id: '1', name: 'Ember whip' });
	});

	it('does not call a field new again once an update left it out', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		await update(tab, SPELLS_NEXT.map((one, at) => (at === 0 ? { ...one, level: 9 } : one)));
		expect(said(tab)).not.toContain('New in this file');
		unfold(tab);
		expect(row(tab, 'Mishap').querySelector('select')?.value).toBe('out');
	});

	it('speaks of deleted entries only where some come back', async () => {
		const tab = await imported();
		const held = await read(tab);
		(held.entries as JsonObject[])[0] = { ...(held.entries as JsonObject[])[0], name: 'Mine' };
		await tab.app.vault.modify(tab.file(BOOK), JSON.stringify(held));
		await settled();
		await update(tab, SPELLS);
		expect(state(tab)).toBe('0 new, 1 changed, 0 not in this file.');
		expect(said(tab)).toContain('This book was changed after it was imported');
		await tab.press('Update');
		expect(document.querySelector('.modal')?.textContent).toContain('Changes to names');
		expect(document.body.textContent).not.toContain('come back');
	});

	it('says what a friend needs after an update that adds nothing to system.json', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await tab.press('Import 12 entries');
		const system = await tab.text('system.json');
		await update(tab, SPELLS_NEXT);
		await tab.press('Update');
		expect(await tab.text('system.json')).toBe(system);
		expect(said(tab)).toContain('Emberfall spells uses kinds and fields kept in system.json. Anyone you send it to needs that file too.');
	});

	it('writes nothing where the book changed under the page', async () => {
		const tab = await imported();
		await update(tab, SPELLS_NEXT);
		const { vault } = tab.app;
		const process = vault.process.bind(vault);
		vault.process = async (file, change) => {
			vault.process = process;
			await process(file, (text) => `${text} `);
			return process(file, change);
		};
		await tab.press('Update');
		expect(said(tab)).toMatch(/changed just now/);
		await tab.press('Update');
		expect(title(tab)).toBe('Updated Emberfall spells');
	});
});

describe('an import that stops halfway', () => {
	it('keeps the page, says what was written, and finishes at the next press', async () => {
		const tab = await openEditorTab({ files: null });
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'gameName', 'Lantern court');
		const { vault } = tab.app;
		const create = vault.create.bind(vault);
		vault.create = (path, text) => (path.includes('imported') ? Promise.reject(new Error('ENOSPC: no space left on device')) : create(path, text));
		const filled = Array.from(tab.page().querySelectorAll('select')).filter(({ value }) => value.startsWith('new ')).length;
		await tab.press('Import 12 entries');
		expect(document.activeElement?.textContent).toContain('Not finished. imported/emberfall-spells.sheetbook could not be written');
		expect(tab.control('game').value).toBe('lantern-court');
		expect(Array.from(tab.page().querySelectorAll('select')).filter(({ value }) => value.startsWith('field '))).toHaveLength(filled);
		vault.create = create;
		await tab.press('Import 12 entries');
		expect(title(tab)).toBe('Imported 12 entries');
		expect(said(tab)).toContain('To take this back, delete the folder Lantern court');
	});

	it('names only what the finished import made, where another game was chosen since', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, SPELLS);
		await set(tab, 'game', '');
		await set(tab, 'gameName', 'Lantern court');
		const { vault } = tab.app;
		const create = vault.create.bind(vault);
		vault.create = (path, text) => (path.includes('imported') ? Promise.reject(new Error('ENOSPC')) : create(path, text));
		await tab.press('Import 12 entries');
		vault.create = create;
		await set(tab, 'game', 'emberfall');
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('To take this back, delete imported/emberfall-spells.sheetbook in the folder Emberfall.');
		expect(said(tab)).not.toContain('Lantern court');
	});
});

describe('a newer edition', () => {
	it('starts in the kind its entries are of, whatever its file is called', async () => {
		const tab = await imported({}, 'spell');
		await tab.choose('Import');
		await choose(tab, SPELLS_EDITION, 'second-edition.json');
		expect(tab.control('kind').value).toBe('spell');
		expect(tab.control('updates').value).toBe('');
		await set(tab, 'kind', '');
		expect(tab.control('kindName').value).toBe('Edition');
	});

	describe('whose kind followed its ids', () => {
		/** One that starts on Spell by its ids alone, with a second key and a second name to go by. */
		async function followed(own: object = {}): Promise<EditorTab> {
			const tab = await imported({}, 'spell');
			await tab.choose('Import');
			await choose(tab, SPELLS_EDITION.map((one, at) => ({ ...one, code: `c-${at}`, title: `Other ${at}`, power: at, ...own })), 'second-edition.json');
			expect(tab.control('kind').value).toBe('spell');
			unfoldAny(tab);
			return tab;
		}
		const kindOf = (tab: EditorTab): string => (tab.control('kind') as HTMLSelectElement).value;

		it('goes on following them until a row is placed', async () => {
			const tab = await followed();
			await set(tab, 'id', '["code"]');
			expect(kindOf(tab)).toBe('');
			await set(tab, 'id', '["index"]');
			expect(kindOf(tab)).toBe('spell');
		});

		it.each([
			['Recognized by', {}, async (tab: EditorTab) => set(tab, 'id', '["code"]')],
			// Recognized by its name, so another one is another id.
			['Name', { index: null, code: null }, async (tab: EditorTab) => set(tab, 'name', '["title"]')],
			['the other book', {}, async (tab: EditorTab) => {
				await tab.app.fileManager.trashFile(tab.file(BOOK));
				await settled();
			}],
		])('keeps it once a row was placed, whatever becomes of %s', async (_, own, change) => {
			const tab = await followed(own);
			await move(tab, 'Power', 'field level');
			await change(tab);
			expect(kindOf(tab)).toBe('spell');
			expect(row(tab, 'Power').querySelector('select')?.value).toBe('field level');
			await tab.press('Import 12 entries');
			const entries = await entriesOf(tab, 'imported/second-edition.sheetbook');
			expect(entries.map(({ fields }) => (fields as JsonObject).level)).toEqual(entries.map((_one, at) => at));
		});

		it('says why a row is left out where its field is gone, before and after', async () => {
			const tab = await followed();
			await move(tab, 'Power', 'field level');
			const system = JSON.parse(await tab.text('system.json')) as { kinds: { id: string; fields: { id: string }[] }[] };
			const kinds = system.kinds.map((one) => ({ ...one, fields: one.fields.filter(({ id }) => id !== 'level') }));
			await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...system, kinds }));
			await settled();
			unfoldAny(tab);
			expect(kindOf(tab)).toBe('spell');
			expect(row(tab, 'Power').textContent).toContain('No field of that name in Spell');
			await tab.press('Import 12 entries');
			expect(said(tab)).toMatch(/Level[^.]* and Power are left out: no field of that name in Spell\./);
		});

		it('says why a row is left out where its kind is gone', async () => {
			const tab = await followed();
			await move(tab, 'Power', 'field level');
			const system = JSON.parse(await tab.text('system.json')) as JsonObject;
			await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...system, kinds: (system.kinds as JsonObject[]).filter(({ id }) => id !== 'spell') }));
			await settled();
			expect(kindOf(tab)).toBe('');
			expect(row(tab, 'Power').querySelector('select')?.value).toBe('new number');
		});
	});

	it('is offered, says what it does, and falls back to None when it no longer can be', async () => {
		const tab = await imported({}, 'spell');
		await tab.choose('Import');
		await choose(tab, SPELLS_EDITION, 'second-edition.json');
		await set(tab, 'kind', 'spell');
		expect(options(tab, 'updates')).toEqual(['None', 'Emberfall spells, 12 of 12 shared']);
		expect(tab.control('updates').value).toBe('');
		expect(tab.field('updates').textContent).toContain('Choose a book if this file is a newer edition of it.');
		await set(tab, 'updates', 'emberfall-spells');
		await set(tab, 'kind', '');
		await set(tab, 'kindName', 'Rite');
		expect(tab.el.querySelector('[data-field="updates"]')).toBeNull();
		expect(said(tab)).toContain('Newer version of is None again, since Emberfall spells no longer shares half of these entries.');
		await set(tab, 'kind', 'spell');
		expect(tab.control('updates').value).toBe('');
		await set(tab, 'updates', 'emberfall-spells');
		await tab.press('Import 12 entries');
		expect(said(tab)).toContain('It is a newer version of Emberfall spells.');
		expect((await read(tab, 'imported/second-edition.sheetbook')).book).toMatchObject({ updates: 'emberfall-spells' });
	});

	it('is offered of two files whose ids are not the same, once both are recognized by name', async () => {
		const named = (value: readonly object[], edition: string): object[] => value.map((one) => ({ ...one, index: `${edition}_${(one as { index: string }).index}` }));
		const tab = await openEditorTab();
		await tab.choose('Import');
		await choose(tab, named(SPELLS, 'old'));
		await set(tab, 'id', '["name"]');
		await tab.press('Import 12 entries');
		await tab.choose('Import');
		await choose(tab, named(SPELLS_EDITION, 'new'), 'second-edition.json');
		await set(tab, 'kind', 'spell');
		expect(tab.el.querySelector('[data-field="updates"]')).toBeNull();
		await set(tab, 'id', '["name"]');
		expect(options(tab, 'updates')[1]).toMatch(/^Emberfall spells, \d+ of 12 shared$/);
		await tab.press('Import 12 entries');
		// What it is recognized by is settled from then on.
		await update(tab, named(SPELLS, 'old'));
		expect(row(tab, 'Recognized by').textContent).toContain('By name, as last time.');
		expect(row(tab, 'Recognized by').querySelector('select')).toBeNull();
	});

	it('is kept beside the older one by New book, where the page opens on an update of it', async () => {
		const tab = await imported({}, 'spell');
		await tab.choose('Import');
		await choose(tab, SPELLS_NEXT, 'second-edition.json');
		expect(title(tab)).toBe('Update Emberfall spells');
		expect(options(tab, 'book')).toEqual(['New book', 'Update Emberfall spells']);
		await set(tab, 'book', '');
		expect(tab.control('kind').value).toBe('spell');
		expect(options(tab, 'updates')).toHaveLength(2);
	});

	it('falls back to None when the entries are recognized by something else', async () => {
		const tab = await edition();
		await set(tab, 'id', '["url"]');
		expect(tab.el.querySelector('[data-field="updates"]')).toBeNull();
		expect(said(tab)).toContain('Newer version of is None again');
	});

	it('is no question on an update', async () => {
		const tab = await edition();
		await tab.press('Import 12 entries');
		await tab.press('Books, see all');
		await tab.press('Second edition', tab.page());
		await tab.press('Update from a file');
		await choose(tab, SPELLS_EDITION.map((one, at) => (at === 0 ? { ...one, level: 9 } : one)), 'second-edition.json');
		expect(state(tab)).toBe('0 new, 1 changed, 0 not in this file.');
		expect(tab.el.querySelector('[data-field="updates"]')).toBeNull();
		await tab.press('Update');
		expect((await read(tab, 'imported/second-edition.sheetbook')).book).toMatchObject({ updates: 'emberfall-spells' });
	});

	it('writes nothing where the chosen book is gone at the press, and says so', async () => {
		const tab = await edition();
		const writes = countWrites(tab.app);
		await under(tab, () => tab.app.vault.delete(tab.file(BOOK)), 'Import 12 entries');
		expect(writes.filter((one) => !one.startsWith('delete'))).toEqual([]);
		expect(document.activeElement?.textContent).toBe('Emberfall spells is no longer in Emberfall, or shares too few entries now. Check Newer version of and press Import again.');
		expect(said(tab)).toContain('Newer version of is None again');
	});
});

describe('the ways in', () => {
	it('are the menu, the page of an imported book, and nothing on any other', async () => {
		const tab = await openEditorTab({ files: EMBERFALL_FILES });
		await tab.press('Books, see all');
		expect(said(tab)).toContain('Core rules');
		await tab.press('Core rules', tab.page());
		expect(tab.has('Update from a file')).toBe(false);
		await tab.choose('Import');
		expect(title(tab)).toBe('Import from a file');
	});

	it('comes back empty after a restart, since the file cannot be read again', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		const kept = tab.view.getState();
		expect(kept.shown).toEqual({ page: 'import' });
		const next = await openEditorTab({ app: tab.app, files: null });
		await next.view.setState(kept, { history: false });
		await settled();
		expect(next.has('Choose a file')).toBe(false);
	});
});

describe('a compendium file with its own ending', () => {
	it('is refused before it is read, with where to put it', async () => {
		const tab = await openEditorTab();
		await tab.choose('Import');
		for (const text of [textOf(SPELLS), '{']) {
			await choose(tab, text, 'Core-rules.SheetBook');
			expect(said(tab)).toContain(`Core-rules.SheetBook is already a Sheetsmith file. Put it in its game's folder in "${COMPENDIUM_FOLDER}", and it is read as it is.`);
			expect(tab.button('Import', tab.page()).hidden).toBe(true);
		}
		await choose(tab, SPELLS);
		expect(said(tab)).not.toContain('already a Sheetsmith file');
	});

	it('takes the update that is being filled in, once it has the name of the book\'s file', async () => {
		const tab = await imported();
		const old = BOOK.replace('sheetbook', 'json');
		await tab.app.vault.rename(tab.file(BOOK), tab.file(BOOK).path.replace('sheetbook', 'json'));
		await settled();
		await update(tab, SPELLS_NEXT);
		expect(said(tab)).toContain(old);
		const before = await tab.text(old);
		await tab.app.vault.create(tab.file(old).path.replace(/json$/, 'sheetbook'), before);
		await settled();
		expect(said(tab)).toContain(BOOK);
		await tab.press(tab.page().querySelector<HTMLButtonElement>('button.mod-cta')?.textContent ?? '', tab.page());
		expect(await tab.text(old)).toBe(before);
		expect(await tab.text(BOOK)).not.toBe(before);
	});
});
