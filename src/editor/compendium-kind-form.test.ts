// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COLUMNS } from './compendium-entry-table';
import { answer, bookMenu, countWrites, EditorTab, heldReads, openEditorTab, savesTo, undo } from '../test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_LAYOUT, EMBERFALL_SYSTEM, GAME_FILE, MY_TABLE } from '../test/compendium-example';
import { COPIED, twice } from '../test/compendium-writer-bench';
import { EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { lastNotice } from '../test/notice';
import { Notice } from '../test/obsidian-stub';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';
const MORE = 'homebrew/my-table-more.json';
const [SPELL, KNACK] = EMBERFALL_SYSTEM.kinds as unknown as [Loose, Loose];
const MISHAP = { id: 'mishap', name: 'Mishap', type: 'prose' };
const PART = { id: 'spell', fields: [MISHAP] };
const LAYOUT = `${JSON.stringify(EMBERFALL_LAYOUT, null, 2)}\n`;
const NOTE = '---\nsheet-layout: Emberfall\n---\n\n## Spells\n\n### Tide step\n\n```sheetsmith\nLevel: 2\nRange: 10 paces\n```\n';

/** The compendium with the user's book holding part of a kind. */
const withPart = (...kinds: readonly unknown[]): Readonly<Record<string, unknown>> => ({ ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds } });

interface Opened {
	tab: EditorTab;
	/** Every write to the vault, by member and path in the game's folder. */
	writes: () => readonly string[];
	/** The layout and the note are the bytes they were. */
	untouched: () => void;
	kinds: (path: string) => Promise<unknown>;
}

async function open(
	kind: string | null,
	{ files = EMBERFALL_FILES, own = ['emberfall/my-table'], games = [] }: { files?: Readonly<Record<string, unknown>>; own?: readonly string[]; games?: readonly string[] } = {},
): Promise<Opened> {
	const tab = await openEditorTab({ files, own, games });
	await tab.app.vault.create('Emberfall.sheetsmith', LAYOUT);
	await tab.app.vault.create('Mira.md', NOTE);
	const writes = countWrites(tab.app);
	if (kind === null) {
		await tab.choose('Game settings');
		await tab.press('Add kind');
	} else await tab.open({ kind });
	return {
		tab,
		// The double's `process` ends in its `modify`, which is one write and not two.
		writes: () =>
			writes
				.filter((one, at) => !(one.startsWith('modify ') && writes[at - 1] === one.replace('modify', 'process')))
				.map((one) => one.replace('Sheetsmith compendiums/Emberfall/', '')),
		untouched: () => {
			expect(tab.app.vault.rawContent('Emberfall.sheetsmith')).toBe(LAYOUT);
			expect(tab.app.vault.rawContent('Mira.md')).toBe(NOTE);
		},
		kinds: async (path) => (JSON.parse(await tab.text(path)) as { kinds?: unknown }).kinds,
	};
}

const text = (tab: EditorTab): string => tab.page().textContent ?? '';
/** How often the page says something. */
const times = (tab: EditorTab, said: string): number => text(tab).split(said).length - 1;
const options = (tab: EditorTab): (string | null)[] => Array.from(bookMenu(tab).options).map((one) => one.textContent);
const chosen = (tab: EditorTab): string | null | undefined => bookMenu(tab).selectedOptions[0]?.textContent;
/** Every field with boxes, by the key of its name's. */
const boxes = (tab: EditorTab): string[] =>
	Array.from(tab.page().querySelectorAll<HTMLElement>('[data-field^="kind-"][data-field$="-name"]')).filter((one) => one.querySelector('textarea') !== null).map((one) => one.dataset.field ?? '');

/** Add a field and name it, and answer the key of its boxes. */
async function add(tab: EditorTab, name: string, type?: string): Promise<string> {
	const before = new Set(boxes(tab));
	await tab.press('Add field');
	const key = boxes(tab).find((one) => !before.has(one))?.replace(/-name$/, '') ?? '';
	tab.type(`${key}-name`, name);
	if (type !== undefined) tab.type(`${key}-type`, type);
	await settled();
	return key;
}
/** What is wrong in the game's files as they are now, by file. */
const problems = async (tab: EditorTab): Promise<[string, string][]> =>
	((await tab.plugin.compendiums.openAt('emberfall'))?.system.problems ?? []).map(({ file, said }) => [file, said]);
const choose = async (tab: EditorTab, words: string): Promise<void> => {
	const option = Array.from(bookMenu(tab).options).find((one) => one.textContent === words);
	if (option === undefined) throw new Error(`no choice "${words}"`);
	tab.type('book', option.value);
	await settled();
};
/** What is tied to a control, as a screen reader says it after its name. */
const describedBy = (el: Element): string =>
	(el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
/** What one line under a field says, or null where it is not shown. */
function line(tab: EditorTab, key: string, which: string): string | null {
	const el = tab.field(key).querySelector<HTMLElement>(`.sheetsmith-compendium-editor-${which}`);
	return el === null || el.hidden ? null : el.textContent;
}
/** What the head says of how it stands. */
const state = (tab: EditorTab): string => tab.page().querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? '';
const pageTitle = (tab: EditorTab): string | null | undefined => tab.page().querySelector('h3')?.textContent;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

it('says under Fields how many the table shows, and on each of them what makes it one', async () => {
	const { tab } = await open('spell', { games: ['emberfall'] });
	// In words, and as many as the table has a rule for.
	const said = ['no', 'one', 'two', 'three', 'four', 'five', 'six'][COLUMNS];
	const fields = Array.from(tab.page().querySelectorAll('h4')).find((one) => one.textContent === 'Fields');
	expect(fields?.nextElementSibling?.textContent).toBe(`The table has room for up to ${said} columns. The rest are under the name.`);
	const labels = Array.from(tab.page().querySelectorAll<HTMLElement>('[data-key^="filter "]'), (one) => one.closest('label')?.textContent);
	expect(labels.length).toBeGreaterThan(1);
	expect(new Set(labels)).toEqual(new Set(['Show as a column and filter']));
});

/** **Q2**, in the user's own game. */
describe('what a change costs', () => {
	const mine = { games: ['emberfall'] };

	it('is nothing for another name, of the kind or of a field', async () => {
		const { tab, writes, untouched } = await open('spell', mine);
		const before = await tab.text(GAME_FILE);
		tab.type('name', 'Charm');
		tab.type('kind-range-name', 'Reach');
		// The id is under the name it is of.
		expect(tab.field('kind-range-name').textContent).toContain('In files and layouts, range');
		expect(tab.field('name').nextElementSibling?.textContent).toBe('Kind in Emberfall, as spell');
		await tab.press('Save');
		expect(await tab.text(GAME_FILE)).toBe(before.replace('"Spell"', '"Charm"').replace('"Range"', '"Reach"'));
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
		expect(await problems(tab)).toEqual([]);
		untouched();
	});

	it('is nothing for a whole kind that is added', async () => {
		const { tab, kinds, untouched, writes } = await open(null, mine);
		tab.type('name', 'Vessel');
		await add(tab, 'Crew', 'number');
		await tab.press('Save');
		expect(await kinds(GAME_FILE)).toEqual([SPELL, KNACK, { id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number' }] }]);
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
		expect(await problems(tab)).toEqual([]);
		untouched();
	});

	it('is nothing for a kind or a field that is added', async () => {
		const { tab, kinds, untouched, writes } = await open('knack', mine);
		await add(tab, 'Cost', 'number');
		await tab.press('Save');
		expect(await kinds(GAME_FILE)).toEqual([SPELL, { ...KNACK, fields: [...(KNACK.fields as unknown[]), { id: 'cost', name: 'Cost', type: 'number' }] }]);
		expect(text(tab)).toContain('Saved in system.json');
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
		expect(await problems(tab)).toEqual([]);
		untouched();
	});

	it('is said of a field that is removed, and the values stay', async () => {
		const { tab, kinds, untouched, writes } = await open('spell', mine);
		await tab.press('Remove Casting time');
		expect(text(tab)).toContain(
			'7 entries hold a Casting time. It stays in their files and is no longer shown. A layout that fills a field from it leaves that field blank.',
		);
		await tab.press('Save');
		expect(((await kinds(GAME_FILE)) as [{ fields: { id: string }[] }])[0].fields.map(({ id }) => id)).not.toContain('casting');
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
		expect(await tab.text('core-rules.json')).toBe(JSON.stringify(CORE_RULES));
		expect(new Set((await problems(tab)).map(([, said]) => said))).toEqual(new Set([
			'Spell has no field called "casting", so it is not shown. Use a field it has, or add the file that declares this one.',
		]));
		untouched();
	});

	it('is said of a field of another type, and not where every value fits it', async () => {
		const { tab, untouched, writes } = await open('spell', mine);
		tab.type('kind-level-type', 'text');
		expect(text(tab)).toContain('7 entries hold a Level that is not text. Each reads as blank until it is saved again.');
		tab.type('kind-text-type', 'text');
		expect(text(tab)).not.toContain('hold a Text');
		await tab.press('Save');
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
		expect(new Set((await problems(tab)).map(([, said]) => said))).toEqual(new Set(['Level is not text in quotation marks, so it is left out. Correct it.']));
		untouched();
		// The repair is one press, on the entry.
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(text(tab)).toContain('Was a number. Save to keep it as text.');
	});

	it('is said of a kind that is deleted, whose entries stay', async () => {
		const { tab, kinds, untouched, writes } = await open('knack', mine);
		const before = await tab.text(GAME_FILE);
		expect(text(tab)).toContain('3 entries are of this kind. They stay in their files and are no longer listed. Characters who picked one keep it.');
		expect(describedBy(tab.button('Delete'))).toBe('3 entries are of this kind. They stay in their files and are no longer listed. Characters who picked one keep it.');
		const listed = async (): Promise<string[]> => {
			const opened = await tab.plugin.compendiums.openAt('emberfall');
			return (opened?.system.entries ?? []).filter((one) => one.kind === 'knack').map(({ tie }) => tie);
		};
		expect(await listed()).toHaveLength(3);
		await tab.press('Delete');
		expect(await listed()).toEqual([]);
		const gone = 'Emberfall has no kind called "knack", so it is left out. Use a kind it has, or add the file that declares this one.';
		expect(await problems(tab)).toEqual([['core-rules.json', gone], ['core-rules.json', gone], [MINE, gone]]);
		expect(await kinds(GAME_FILE)).toEqual([SPELL]);
		expect(await tab.text('core-rules.json')).toBe(JSON.stringify(CORE_RULES));
		expect(lastNotice()).toContain('Deleted Knack from system.json.');
		await undo();
		expect(await tab.text(GAME_FILE)).toBe(before);
		expect(writes()).toEqual([`process ${GAME_FILE}`, `process ${GAME_FILE}`]);
		untouched();
	});

	it('comes back whole where a field is removed and added again', async () => {
		const { tab, kinds } = await open('spell', mine);
		await tab.press('Remove Casting time');
		await tab.press('Save');
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(text(tab)).toContain('This entry also holds casting');
		await tab.open({ kind: 'spell' });
		// Its id was not made from its name, so it is offered.
		expect(text(tab)).toContain('Use a field already in the entries');
		await tab.press('Use it, casting');
		expect(text(tab)).toContain('Takes the values entries hold in casting.');
		await tab.press('Save');
		expect(((await kinds(GAME_FILE)) as [{ fields: unknown[] }])[0].fields.at(-1)).toEqual({ id: 'casting', name: 'Casting', type: 'text' });
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(tab.control('field-casting').value).toBe('1 action');
	});

	it('comes back by its name alone, where its id was made from that', async () => {
		const { tab } = await open('spell', mine);
		await tab.press('Remove Range');
		await tab.press('Save');
		await add(tab, 'Range');
		await tab.press('Save');
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(tab.control('field-range').value).toBe('40 paces');
	});

	it('is nothing where a removed field is kept after all', async () => {
		const { tab } = await open('spell', mine);
		await tab.press('Remove Range');
		expect(describedBy(tab.button('Keep it, Range'))).toContain('It stays in their files and is no longer shown.');
		await tab.press('Keep it, Range');
		expect(tab.control('kind-range-name').value).toBe('Range');
		expect(tab.plugin.compendiumDrafts.every('emberfall')).toEqual([]);
	});
});

describe('which file it goes into', () => {
	const HERE = `Saves to My table (${MINE})`;

	it.each([['an existing kind', 'spell'], ['a new one', null]])('is named before Save in a read-only game, for %s', async (_, kind) => {
		const { tab, writes, kinds } = await open(kind);
		const [game, book] = [await tab.text(GAME_FILE), await tab.text(MINE)];
		expect(savesTo(tab)).toBe(HERE);
		// A new kind has no field of the game's, so nothing over it says that those cannot be changed.
		expect(times(tab, 'Fields are read-only')).toBe(kind === null ? 0 : 1);
		// Not of all of it, since an entry can be added to it.
		expect(times(tab, 'Read-only')).toBe(0);
		expect(times(tab, 'cannot be changed here. What you add is saved in a book of yours.')).toBe(1);
		if (kind === null) {
			const said = tab.page().querySelector('.sheetsmith-compendium-editor-saves-to + .sheetsmith-compendium-editor-saves-to-game');
			expect(said?.textContent).toBe('Emberfall cannot be changed here. What you add is saved in a book of yours.Allow editing');
		}
		expect(times(tab, 'Allow editing')).toBe(1);
		if (kind === null) tab.type('name', 'Vessel');
		await add(tab, 'Crew');

		await tab.press('Allow editing');
		expect(document.querySelector('.modal')?.textContent).toContain(
			'Allow editing Emberfall? Saving its name, a kind, a field or a variable then changes its system.json. If someone else sends you a newer copy of that file, replacing it loses what you changed.',
		);
		await answer('Cancel');
		expect(savesTo(tab)).toBe(HERE);
		expect(document.activeElement?.textContent).toBe('Allow editing');
		expect(tab.plugin.settings.ownGames).toEqual([]);

		await tab.press('Allow editing');
		await answer('Allow editing');
		expect(savesTo(tab)).toBe('Saves to Emberfall (system.json)');
		expect(text(tab)).not.toContain('Allow editing');
		expect(boxes(tab).map((key) => tab.control(key).value)).toContain('Crew');
		if (kind === null) expect(tab.control('name').value).toBe('Vessel');
		expect(writes()).toEqual([]);
		expect([await tab.text(GAME_FILE), await tab.text(MINE)]).toEqual([game, book]);

		await tab.press('Save');
		const crew = { id: 'crew', name: 'Crew', type: 'text' };
		expect(await kinds(GAME_FILE)).toEqual(
			kind === null
				? [SPELL, KNACK, { id: 'vessel', name: 'Vessel', fields: [crew] }]
				: [{ ...SPELL, fields: [...(SPELL.fields as unknown[]), crew] }, KNACK],
		);
		expect(await tab.text(MINE)).toBe(book);
		expect(writes()).toEqual([`process ${GAME_FILE}`]);
	});

	it('is said at the end of a saved kind once anything is typed, since its head says it no more', async () => {
		const shown = (tab: EditorTab): string | null => {
			const el = tab.page().querySelector<HTMLElement>('.sheetsmith-compendium-editor-saves-to');
			return el === null || el.hidden ? null : el.textContent;
		};
		const { tab } = await open('spell', { games: ['emberfall'] });
		expect(shown(tab)).toBeNull();
		tab.type('name', 'Charm');
		expect(shown(tab)).toBe('Saves to Emberfall (system.json)');
		tab.type('name', 'Spell');
		expect(shown(tab)).toBeNull();
		tab.type('name', 'Charm');
		await tab.press('Save');
		expect(shown(tab)).toBeNull();
		expect(text(tab)).toContain('Saved in system.json');
	});

	it('is still the book that declares part of it once the game may be edited', async () => {
		const { tab, kinds, writes } = await open('spell', { files: withPart(PART) });
		const game = await tab.text(GAME_FILE);
		await add(tab, 'Mood');
		await tab.press('Allow editing');
		await answer('Allow editing');
		expect(savesTo(tab)).toBe(HERE);
		// No new book and none that is not marked: it goes into the game, or where part of it is.
		expect(options(tab)).toEqual(['system.json', 'My table']);
		expect(chosen(tab)).toBe('My table');
		await tab.press('Save');
		expect(await kinds(MINE)).toEqual([{ id: 'spell', fields: [MISHAP, { id: 'mood', name: 'Mood', type: 'text' }] }]);
		expect(await tab.text(GAME_FILE)).toBe(game);
		expect(writes()).toEqual([`process ${MINE}`]);
	});

	it('is said with the fix where system.json cannot be written, and the text stays', async () => {
		const { tab } = await open('spell');
		await add(tab, 'Mood');
		// One byte of Latin-1 in a name, as an old editor saves it.
		const latin = `${JSON.stringify(EMBERFALL_SYSTEM, null, 2)}\n`.replace('"Knack"', '"Kn\u00e4ck"');
		const { path } = tab.file(GAME_FILE);
		await tab.app.vault.delete(tab.file(GAME_FILE));
		await tab.app.vault.createBinary(path, new Uint8Array(Array.from(latin, (letter) => letter.charCodeAt(0))).buffer);
		await settled();
		await tab.press('Allow editing');
		await answer('Allow editing');
		expect(text(tab)).toContain(
			'Not saved. system.json is not saved as UTF-8 text (line 48), so saving here would damage it. Save it as UTF-8 in a text editor, then try again.',
		);
		expect(boxes(tab).map((key) => tab.control(key).value)).toContain('Mood');
	});

	it('has a menu of the books that are theirs, and of those that may be', async () => {
		const files = { ...EMBERFALL_FILES, 'homebrew/other.json': { book: { id: 'other', name: 'Other' }, entries: [] } };
		const { tab, writes, kinds } = await open('spell', { files, own: ['emberfall/other'] });
		expect(options(tab)).toEqual(['Other', 'New book…', 'Allow editing My table…']);
		await add(tab, 'Mood');
		await choose(tab, 'Allow editing My table…');
		await answer('Cancel');
		expect(chosen(tab)).toBe('Other');
		await choose(tab, 'Allow editing My table…');
		await answer('Allow editing');
		expect(chosen(tab)).toBe('My table');
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mood']);
		expect(writes()).toEqual([]);
		await tab.press('Save');
		expect(await kinds(MINE)).toEqual([{ id: 'spell', fields: [{ id: 'mood', name: 'Mood', type: 'text' }] }]);
		expect(await kinds('homebrew/other.json')).toBeUndefined();
	});

	it("offers in the user's own game a read-only book only where it has part of the kind", async () => {
		const files = {
			...withPart(PART),
			'homebrew/other.json': { book: { id: 'other', name: 'Other' }, kinds: [{ id: 'spell', fields: [] }], entries: [] },
			'homebrew/third.json': { book: { id: 'third', name: 'Third' }, entries: [] },
		};
		const { tab } = await open('spell', { files, games: ['emberfall'] });
		expect(options(tab)).toEqual(['system.json', 'My table', 'Allow editing Other…']);
	});

	it('is a book that has nothing of the kind yet, and the head says so', async () => {
		const { tab } = await open('spell');
		expect(state(tab)).toBe('Nothing added yet');
		await add(tab, 'Mood');
		expect(state(tab)).toBe('Not saved, kept on this device');
		await tab.press('Save');
		expect(state(tab)).toBe(`Saved in ${MINE}`);
	});

	it('cannot be changed while the name the file has is, for another place has none to change', async () => {
		const { tab } = await open('vessel', { files: withPart({ id: 'vessel', name: 'Vessel', fields: [] }) });
		const menu = (): boolean => bookMenu(tab).disabled;
		await add(tab, 'Crew');
		expect(menu()).toBe(false);
		tab.type('name', 'Ship');
		await settled();
		expect(menu()).toBe(true);
		expect(line(tab, 'book', 'break')).toBe(`You changed what ${MINE} already holds. Save or discard that first.`);
		tab.type('name', 'Vessel');
		await settled();
		expect(menu()).toBe(false);
	});

	it('keeps a field being added through a book that has the same one, and back', async () => {
		const files = { ...withPart(PART), 'homebrew/other.json': { book: { id: 'other', name: 'Other' }, entries: [] } };
		const { tab } = await open('spell', { files, own: ['emberfall/my-table', 'emberfall/other'] });
		await choose(tab, 'Other');
		const key = await add(tab, 'Mishap', 'prose');
		await choose(tab, 'My table');
		expect(boxes(tab)).toEqual(['kind-mishap-name', `${key}-name`]);
		expect(line(tab, `${key}-name`, 'hint')).toBe('This kind already has a field called Mishap.');
		expect(state(tab)).toBe('Not saved, kept on this device');
		await choose(tab, 'Other');
		expect(boxes(tab)).toEqual([`${key}-name`]);
		expect(tab.control(`${key}-name`).value).toBe('Mishap');
		expect(tab.plugin.compendiumDrafts.every('emberfall')).toHaveLength(1);
	});

	it("is only system.json in the user's own game, with no menu", async () => {
		const { tab } = await open('spell', { games: ['emberfall'] });
		expect(tab.page().querySelector('[data-field="book"]')).toBeNull();
		// Its head says where it is saved, and nothing says it again.
		expect(state(tab)).toBe('Saved in system.json');
		expect(times(tab, 'system.json')).toBe(1);
		expect(savesTo(tab)).toBeUndefined();
		await add(tab, 'Mood');
		expect(savesTo(tab)).toBe('Saves to Emberfall (system.json)');
		expect(tab.has('Change')).toBe(false);
	});

	it('is a new book where they have none, holding what is added and no entry', async () => {
		const { tab, writes } = await open(null, { own: [], files: { [GAME_FILE]: EMBERFALL_SYSTEM } });
		tab.type('name', 'Vessel');
		await tab.press('Save');
		expect(JSON.parse(await tab.text('homebrew/homebrew.sheetbook'))).toEqual({
			book: { id: 'homebrew', name: 'Homebrew' }, kinds: [{ id: 'vessel', name: 'Vessel' }], entries: [],
		});
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/homebrew']);
		expect(writes()).toEqual(['createFolder homebrew', 'create homebrew/homebrew.sheetbook']);
		expect(pageTitle(tab)).toBe('Vessel');
	});

	it('is each of two files of one book that declare it, by its path, with the other locked', async () => {
		const files = { ...withPart(PART), [MORE]: { book: MY_TABLE.book, kinds: [{ id: 'spell', fields: [{ id: 'mood', name: 'Mood', type: 'text' }] }], entries: [] } };
		const { tab, kinds } = await open('spell', { files });
		expect(options(tab)).toEqual([`My table (${MINE})`, `My table (${MORE})`, 'New book…']);
		await choose(tab, `My table (${MORE})`);
		expect(boxes(tab)).toEqual(['kind-mood-name']);
		expect(text(tab)).toContain(`From ${MINE}. To change these, choose that file at the end of this page.`);
		await choose(tab, `My table (${MINE})`);
		expect(boxes(tab)).toEqual(['kind-mishap-name']);
		await tab.press('Remove Mishap');
		await tab.press('Save');
		expect(await kinds(MINE)).toEqual([{ id: 'spell', fields: [] }]);
		expect(await kinds(MORE)).toHaveLength(1);
	});

	it.each(COPIED)('is %s and never its copy %s', async (original, copy) => {
		const { tab, kinds } = await open('spell', { files: twice(original, copy, { ...MY_TABLE, kinds: [PART] }) });
		const before = await tab.text(copy);
		await add(tab, 'Mood');
		expect(options(tab)).toEqual(['My table', 'New book…']);
		await tab.press('Remove Mood');
		await tab.press('Remove Mishap');
		await tab.press('Save');
		expect(await kinds(original)).toEqual([{ id: 'spell', fields: [] }]);
		expect(await tab.text(copy)).toBe(before);
	});

	it('is a book whose id is game, beside the game\'s own file', async () => {
		const files = { ...EMBERFALL_FILES, 'homebrew/game.json': { book: { id: 'game', name: 'Game' }, kinds: [PART], entries: [] } };
		const { tab, kinds } = await open('spell', { files, own: ['emberfall/game'], games: ['emberfall'] });
		expect(options(tab)).toEqual([GAME_FILE, 'Game']);
		const before = await tab.text(GAME_FILE);
		await choose(tab, 'Game');
		expect(chosen(tab)).toBe('Game');
		expect(savesTo(tab)).toBe('Saves to Game (homebrew/game.json)');
		await add(tab, 'Mood');
		await tab.press('Save');
		expect(await kinds('homebrew/game.json')).toEqual([{ id: 'spell', fields: [MISHAP, { id: 'mood', name: 'Mood', type: 'text' }] }]);
		expect(await tab.text(GAME_FILE)).toBe(before);
	});

	it('is named for its own book where another book\'s file came to have the name it had', async () => {
		const { tab, kinds } = await open('spell', { files: withPart(PART) });
		tab.type('kind-mishap-name', 'Mishaps');
		await tab.app.vault.rename(tab.file(MINE), tab.file(MINE).path.replace('my-table', 'renamed'));
		await tab.app.vault.create(`${EMBERFALL_PATH}/homebrew/my-table.sheetbook`, JSON.stringify({ book: { id: 'friend', name: 'Friend' }, entries: [] }));
		await settled();
		await tab.press('Save');
		expect(state(tab)).toBe('Saved in homebrew/renamed.json');
		expect(await kinds('homebrew/renamed.json')).toEqual([{ id: 'spell', fields: [{ ...MISHAP, name: 'Mishaps' }] }]);
	});

	it('is named as it would be made again where its book is gone and another\'s file has the name', async () => {
		const { tab } = await open('spell', { files: withPart(PART) });
		tab.type('kind-mishap-name', 'Mishaps');
		await tab.app.vault.delete(tab.file(MINE));
		await settled();
		expect(savesTo(tab)).toBe('Saves to My table (homebrew/my-table.sheetbook)');
		await tab.app.vault.create(`${EMBERFALL_PATH}/homebrew/my-table.sheetbook`, JSON.stringify({ book: { id: 'friend', name: 'Friend' }, entries: [] }));
		await settled();
		expect(savesTo(tab)).toBe('Saves to My table (homebrew/my-table-2.sheetbook)');
	});

	it('takes what is being added along, and stays where what it holds was changed', async () => {
		const { tab } = await open('spell', { files: withPart(PART), own: ['emberfall/my-table', 'emberfall/core-rules'] });
		expect(chosen(tab)).toBe('My table');
		await add(tab, 'Mood');
		await choose(tab, 'Core rules');
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mood']);
		await choose(tab, 'My table');
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mishap', 'Mood']);
		tab.type('kind-mishap-name', 'Mishaps');
		await settled();
		expect(bookMenu(tab).disabled).toBe(true);
		expect(text(tab)).toContain(`You changed what ${MINE} already holds. Save or discard that first.`);
		tab.type('kind-mishap-name', 'Mishap');
		await settled();
		expect(bookMenu(tab).disabled).toBe(false);
	});
});

describe('a refused save of a kind', () => {
	const NO = 'homebrew/no.json';
	const refusal = (tab: EditorTab): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-messages')?.textContent;
	const files = { ...EMBERFALL_FILES, [NO]: { book: { id: 'no', name: 'No list' }, entries: [] } };
	const own = ['emberfall/my-table', 'emberfall/no'];
	/** A form with something typed that goes into No list, and its menu closed again, as one opened from **Unsaved** has it. */
	async function into(kind: string | null): Promise<Opened> {
		const opened = await open(kind, { files, own });
		const { tab } = opened;
		if (kind === null) tab.type('name', 'Vessel');
		await add(tab, 'Crew');
		await choose(tab, 'No list');
		await tab.open({ entry: 'core-rules/ember-lash' });
		tab.el.querySelector<HTMLElement>('[data-key^="unsaved "]')?.click();
		await settled();
		expect([savesTo(tab), tab.has('Change')]).toEqual([`Saves to No list (${NO})`, true]);
		return opened;
	}

	describe.each([['a new one', null], ['one of the game', 'spell']])('of %s', (_, kind) => {
		it('opens the menu for a file that cannot take it, and says no more of it once another is chosen', async () => {
			const { tab, kinds } = await into(kind);
			// The tab has not heard of it as Save is pressed.
			void tab.app.vault.modify(tab.file(NO), JSON.stringify({ book: { id: 'no', name: 'No list' }, kinds: {}, entries: [] }));
			await tab.press('Save');
			expect(refusal(tab)).toMatch(/^Not saved\. .*"kinds"/);
			expect(tab.has('Change')).toBe(false);
			expect(document.activeElement?.textContent).toBe(refusal(tab));
			await choose(tab, 'My table');
			expect(refusal(tab)).toBe('');
			await tab.press('Save');
			expect(await kinds(MINE)).toEqual([expect.objectContaining({ id: kind ?? 'vessel' })]);
		});

		it('opens it for a book that lost its mark too, and offers to allow editing it', async () => {
			const { tab, writes } = await into(kind);
			await tab.plugin.ownBooks.takeBack('emberfall', 'no');
			await settled();
			await tab.press('Save');
			expect(refusal(tab)).toMatch(/^Not saved\. No list is read-only, so it is not changed\./);
			expect([tab.has('Change'), tab.has('Allow editing', tab.page().querySelector<HTMLElement>('.sheetsmith-compendium-editor-messages')!)]).toEqual([false, true]);
			expect(document.activeElement?.textContent).toBe(refusal(tab));
			expect(writes()).toEqual([]);
			await choose(tab, 'My table');
			expect(refusal(tab)).toBe('');
		});

		it('leaves it closed where the game\'s folder is what is gone, and says so whatever is chosen', async () => {
			const { tab, writes } = await into(kind);
			// Gone, and the tab has not heard of it yet: once it has, it shows no form.
			tab.plugin.compendiums.openAt = () => Promise.resolve(null);
			await tab.press('Save');
			const said = refusal(tab);
			expect(said).toMatch(/^Not saved\. No compendium called "emberfall"/);
			expect([tab.has('Change'), document.activeElement?.textContent]).toEqual([true, said]);
			tab.page().querySelector<HTMLElement>('[data-key="change-book"]')?.click();
			tab.type('book', Array.from((tab.control('book') as HTMLSelectElement).options).find(({ text: called }) => called === 'My table')?.value ?? '?');
			expect(refusal(tab)).toBe(said);
			expect(writes()).toEqual([]);
		});
	});
});

describe('what another file declares', () => {
	it('is there to read, says where it comes from, and says so once', async () => {
		const { tab } = await open('spell', { files: withPart(PART) });
		expect(boxes(tab)).toEqual(['kind-mishap-name']);
		expect(times(tab, 'From Emberfall')).toBe(1);
		expect(times(tab, 'Fields are read-only')).toBe(1);
		expect(text(tab)).toContain('Fields from Emberfall cannot be changed here. What you add is saved in a book of yours.');
		expect(Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-fixed-fields li'), (one) => one.textContent)).toEqual([
			'Level · Number · Column and filter', 'Casting time · Text · Column and filter', 'Range · Text', 'Paths · List · Column and filter', 'Text · Long text', 'Stronger casts · Long text',
		]);
		expect(times(tab, 'Allow editing')).toBe(1);
		expect(tab.page().querySelector('[data-field="name"]')).toBeNull();
	});

	it('leaves the name to whoever is the first to give one', async () => {
		const { tab, kinds } = await open('vessel', { files: withPart({ id: 'vessel', fields: [] }) });
		// Nothing names it, so this may.
		tab.type('name', 'Vessel');
		await tab.press('Save');
		expect(await kinds(MINE)).toEqual([{ id: 'vessel', fields: [], name: 'Vessel' }]);
	});

	it('keeps the kind where only a part of it is deleted, and says why and what goes', async () => {
		const files = {
			...withPart({ id: 'spell', fields: [MISHAP, { id: 'range', name: 'Range', type: 'text' }] }),
			'core-revised.json': { book: { id: 'core-revised', name: 'Revised' }, entries: [{ id: 'fog', kind: 'spell', name: 'Fog', fields: { mishap: 'It rains.' } }] },
		};
		const { tab, kinds, untouched } = await open('spell', { files });
		const before = [await tab.text(GAME_FILE), await tab.text(MINE)];
		expect(text(tab)).toContain('Spell stays, since system.json has it too. 1 entry holds a Mishap. It stays in its file and is no longer shown.');
		expect(text(tab)).toContain('system.json has it too, as text, and that one is used. Remove yours.');
		await tab.press('Delete');
		expect(await kinds(MINE)).toEqual([]);
		expect(await tab.text(GAME_FILE)).toBe(before[0]);
		await undo();
		expect([await tab.text(GAME_FILE), await tab.text(MINE)]).toEqual(before);
		untouched();
	});
});

/** **Q8** and **Q9**, of a kind. */
describe('what is typed', () => {
	it('leaves nothing where nothing is, and comes back after the page was left', async () => {
		const { tab } = await open(null);
		await tab.open({ kind: 'spell' });
		expect(tab.plugin.compendiumDrafts.every('emberfall')).toEqual([]);
		await add(tab, 'Mood');
		await tab.open({ entry: 'my-table/salt-oath' });
		expect(tab.el.textContent).toContain('SpellKind in My table');
		await tab.press('SpellKind in My table');
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mood']);
		await tab.press('Discard');
		expect(tab.plugin.compendiumDrafts.every('emberfall')).toEqual([]);
		await undo();
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mood']);
	});

	it('asks where the same kind changed, and not where another did', async () => {
		const { tab, kinds } = await open('spell', { games: ['emberfall'] });
		tab.type('name', 'Charm');
		const change = async (spell: Loose, knack: Loose): Promise<void> => {
			await tab.app.vault.modify(tab.file(GAME_FILE), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [spell, knack] }));
			await settled();
		};
		await change(SPELL, { ...KNACK, name: 'Gift' });
		expect(text(tab)).not.toContain('since you opened it');
		await change({ ...SPELL, fields: [{ id: 'level', name: 'Circle', type: 'number' }] }, KNACK);
		expect(text(tab)).toContain('Spell changed in system.json since you opened it.');
		expect(text(tab)).toContain('The file now says Circle, a number. Saving keeps that.');
		await tab.press('Save my changes');
		expect(await kinds(GAME_FILE)).toEqual([{ ...SPELL, name: 'Charm', fields: [{ id: 'level', name: 'Circle', type: 'number' }] }, KNACK]);
	});

	it('is saved again where the kind left its file, once asked', async () => {
		const { tab, kinds } = await open('vessel', { files: withPart({ id: 'vessel', name: 'Vessel', fields: [MISHAP] }) });
		tab.type('name', 'Ship');
		await tab.app.vault.modify(tab.file(MINE), JSON.stringify(MY_TABLE));
		await settled();
		expect(text(tab)).toContain(`Vessel is no longer in ${MINE}.`);
		await tab.press('Save it again');
		expect(await kinds(MINE)).toEqual([{ id: 'vessel', name: 'Ship', fields: [MISHAP] }]);
	});

	it('stays where more is typed while the file is read for an Undo', async () => {
		const { tab } = await open('spell', { files: withPart(PART) });
		tab.type('kind-mishap-name', 'Mishaps');
		await tab.press('Discard');
		const go = heldReads(tab);
		await undo();
		tab.type('kind-mishap-name', 'Trouble');
		await go();
		expect(tab.control('kind-mishap-name').value).toBe('Trouble');
		expect(tab.plugin.compendiumDrafts.every('emberfall').map(({ typed }) => typed)).toEqual([{ fields: { mishap: { name: 'Trouble' } } }]);
		expect(lastNotice()).toContain('Not undone. You have typed in Spell since. Save or discard that first.');
	});

	it('says a name another kind or field has already, and saves it all the same', async () => {
		const { tab, kinds } = await open('knack', { games: ['emberfall'] });
		tab.type('name', 'spell');
		expect(line(tab, 'name', 'hint')).toBe('Emberfall already has a kind called Spell.');
		tab.type('name', 'Gift');
		expect(line(tab, 'name', 'hint')).toBe('Name one of them, such as Spell or Feat.');
		const key = await add(tab, 'RANK');
		expect(line(tab, `${key}-name`, 'hint')).toBe('This kind already has a field called RANK.');
		expect(line(tab, 'kind-rank-name', 'hint')).toBe('This kind already has a field called Rank.');
		await tab.press('Save');
		expect(((await kinds(GAME_FILE)) as Loose[])[1]).toMatchObject({ name: 'Gift', fields: [{ id: 'rank' }, { id: 'text' }, { id: 'rank-2', name: 'RANK' }] });
	});

	it('is beside what the file came to say of the name, and of fields that came or went', async () => {
		const { tab } = await open('knack', { games: ['emberfall'] });
		tab.type('kind-rank-name', 'Order');
		const change = async (knack: Loose): Promise<void> => {
			await tab.app.vault.modify(tab.file(GAME_FILE), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [SPELL, knack] }));
			await settled();
		};
		const [rank] = KNACK.fields as [Loose];
		await change({ ...KNACK, name: 'What now?', fields: [rank, { id: 'cost', name: 'Cost', type: 'number', filter: true }] });
		expect(line(tab, 'name', 'now')).toBe('The file now says What now? Saving keeps that.');
		expect(line(tab, 'kind-text-name', 'now')).toBe('The file no longer has this field.');
		expect(line(tab, 'kind-rank-name', 'now')).toBeNull();
		expect(text(tab)).toContain('The file now also has Cost, a number, shown as a column and filter. Saving keeps that.');
		// With a name typed, a save writes that one.
		tab.type('name', 'Gift');
		expect(line(tab, 'name', 'now')).toBe('The file now says What now?');
		await change({ id: 'knack', fields: [rank] });
		expect(line(tab, 'name', 'now')).toBe('The file now says nothing');
	});

	it('is asked about where a part came to be with a name, and not where its name is empty', async () => {
		const { tab, kinds } = await open('vessel', {
			files: { ...withPart({ id: 'vessel', fields: [] }), 'homebrew/other.json': { book: { id: 'other', name: 'Other' }, entries: [] } },
			own: ['emberfall/other'],
		});
		tab.type('name', 'Ship');
		const other = async (name: string): Promise<void> => {
			await tab.app.vault.modify(
				tab.file('homebrew/other.json'),
				JSON.stringify({ book: { id: 'other', name: 'Other' }, kinds: [{ id: 'vessel', name, fields: [MISHAP] }], entries: [] }),
			);
			await settled();
		};
		await other('');
		expect(text(tab)).not.toContain('since you opened it');
		expect(boxes(tab)).toEqual(['kind-mishap-name']);
		await tab.press('Save');
		expect(await kinds('homebrew/other.json')).toEqual([{ id: 'vessel', name: 'Ship', fields: [MISHAP] }]);
		// The same with a name, which the one typed would take the place of.
		await tab.press('Delete');
		await tab.open({ kind: 'vessel' });
		tab.type('name', 'Ship');
		await other('Boat');
		expect(text(tab)).toContain('Boat changed in homebrew/other.json since you opened it.');
		expect(tab.control('name').value).toBe('Ship');
		expect(line(tab, 'name', 'now')).toBe('The file now says Boat');
		expect(text(tab)).toContain('The file now also has Mishap, long text. Saving keeps that.');
		await tab.press('Save my changes');
		expect(await kinds('homebrew/other.json')).toEqual([{ id: 'vessel', name: 'Ship', fields: [MISHAP] }]);
	});

	it('asks nothing where a part came to be with the very name that was typed', async () => {
		const { tab, kinds } = await open('vessel', {
			files: { ...withPart({ id: 'vessel', fields: [] }), 'homebrew/other.json': { book: { id: 'other', name: 'Other' }, entries: [] } },
			own: ['emberfall/other'],
		});
		tab.type('name', 'Ship');
		await add(tab, 'Crew');
		await tab.app.vault.modify(
			tab.file('homebrew/other.json'),
			JSON.stringify({ book: { id: 'other', name: 'Other' }, kinds: [{ id: 'vessel', name: 'Ship', fields: [MISHAP] }], entries: [] }),
		);
		await settled();
		expect(text(tab)).not.toContain('since you opened it');
		expect(line(tab, 'name', 'now')).toBeNull();
		await tab.press('Save');
		expect(await kinds('homebrew/other.json')).toEqual([{ id: 'vessel', name: 'Ship', fields: [MISHAP, { id: 'crew', name: 'Crew', type: 'text' }] }]);
	});

	it('is on one line, in a name that is drawn again too', async () => {
		const { tab } = await open('vessel', { files: withPart({ id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew\nof all', type: 'text' }] }) });
		expect(line(tab, 'kind-crew-name', 'break')).toContain('A name is one line. It is read as "Crew of all".');
		tab.type('name', 'Tall\nship');
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.open({ kind: 'vessel' });
		expect(line(tab, 'name', 'break')).toContain('A name is one line. It is read as "Tall ship".');
		await tab.press('Put it on one line', tab.field('name'));
		expect(tab.control('name').value).toBe('Tall ship');
		expect(line(tab, 'name', 'break')).toBeNull();
	});

	it('counts no field that is only typed among those a delete takes', async () => {
		const { tab } = await open('spell', { files: withPart(PART) });
		const cost = describedBy(tab.button('Delete'));
		expect(cost).toBe('Spell stays, since system.json has it too. No entry holds a Mishap. A layout that fills a field from it leaves that field blank.');
		await add(tab, 'Mood');
		expect(describedBy(tab.button('Delete'))).toBe(cost);
	});

	it('calls a field that is on or off "Yes or no" wherever it names one, as the layout editor does', async () => {
		const raised = { id: 'raised', name: 'Raised', type: 'toggle', filter: true };
		const lit = { id: 'lit', name: 'Lit', type: 'toggle' };
		const mine = (...fields: readonly unknown[]): unknown => ({
			...MY_TABLE,
			kinds: [{ id: 'spell', fields }],
			entries: [{ id: 'fog', kind: 'spell', name: 'Fog', fields: { warm: true } }],
		});
		const files = {
			...EMBERFALL_FILES,
			[GAME_FILE]: { ...EMBERFALL_SYSTEM, kinds: [{ ...SPELL, fields: [...(SPELL.fields as unknown[]), raised] }, KNACK] },
			[MINE]: mine(lit, { id: 'raised', name: 'Up', type: 'text' }),
		};
		const { tab, kinds } = await open('spell', { files });
		const menu = tab.control('kind-lit-type') as HTMLSelectElement;
		expect(menu.selectedOptions[0]?.textContent).toBe('Yes or no');
		expect(Array.from(menu.options, (one) => one.textContent)).toEqual(['Text', 'Number', 'Yes or no', 'List', 'Long text']);
		expect(text(tab)).toContain('Raised · Yes or no · Column and filter');
		expect(text(tab)).toContain('system.json has it too, as yes or no, and that one is used. Remove yours.');
		expect(text(tab)).toContain('warmYes or no, in 1 entry');
		tab.type('kind-lit-name', 'Alight');
		await settled();
		await tab.app.vault.modify(tab.file(MINE), JSON.stringify(mine({ ...lit, name: 'Burning', filter: true }, { id: 'cold', name: 'Cold', type: 'toggle' })));
		await settled();
		expect(text(tab)).toContain('The file now says Burning, yes or no, shown as a column and filter');
		expect(text(tab)).toContain('The file now also has Cold, yes or no. Saving keeps that.');
		expect(text(tab)).not.toMatch(/toggle/i);
		await tab.press('Save my changes');
		expect(await kinds(MINE)).toMatchObject([{ fields: [{ id: 'lit', type: 'toggle' }, { id: 'cold', type: 'toggle' }] }]);
	});

	it('refuses a name that is none, on its box', async () => {
		const { tab, writes } = await open(null);
		await tab.press('Save');
		expect(text(tab)).toContain('Give the kind a name.');
		expect(document.activeElement).toBe(tab.control('name'));
		tab.type('name', 'Vessel');
		await tab.press('Add field');
		await tab.press('Save');
		expect(text(tab)).toContain('Give the field a name, or remove it.');
		expect(writes()).toEqual([]);
	});

	it('is put back with a kind that was deleted, over a new start', async () => {
		const { tab } = await open('spell', { files: withPart(PART) });
		await add(tab, 'Mood');
		await tab.press('Delete');
		// Its table is still there, since the game has the kind too.
		expect(pageTitle(tab)).toBeUndefined();
		await tab.choose('Deleted lately');
		expect(text(tab)).toContain('Kind, My table, homebrew/my-table.json · With text not saved');
		await tab.press('Put back Spell');
		await tab.open({ kind: 'spell' });
		expect(boxes(tab).map((key) => tab.control(key).value)).toEqual(['Mishap', 'Mood']);
	});
});
