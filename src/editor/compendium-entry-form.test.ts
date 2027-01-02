// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { answer, bookMenu, countWrites, EditorTab, heldReads, modifierButton, modifierSaid, openEditorTab, removeModifier, savesTo, undo, unsavedRows } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { STRAY_NOTES, STRAY_TEXT, STRAY_TEXT_SAFE } from '../test/entry-text-forms';
import { lastNotice } from '../test/notice';
import { MarkdownRenderer, Notice } from '../test/obsidian-stub';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';
const STEP = 'my-table/long-tide-step';

/** A kind with a field of each type. */
const CHARM = {
	id: 'charm',
	name: 'Charm',
	fields: [
		{ id: 'hue', name: 'Hue', type: 'text' },
		{ id: 'weight', name: 'Weight', type: 'number' },
		{ id: 'cursed', name: 'Cursed', type: 'toggle' },
		{ id: 'uses', name: 'Uses', type: 'list' },
		{ id: 'text', name: 'Text', type: 'prose' },
	],
};

/** The user's book holding one charm. */
async function charm(fields: Loose, more: Loose = {}): Promise<{ tab: EditorTab; saved: () => Promise<Loose> }> {
	const tab = await openEditorTab({
		files: {
			...EMBERFALL_FILES,
			'system.json': { ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, CHARM] },
			[MINE]: { ...MY_TABLE, entries: [{ id: 'bell', kind: 'charm', name: 'Bell', fields, ...more }] },
		},
	});
	await tab.open({ entry: 'my-table/bell' });
	return { tab, saved: async () => (JSON.parse(await tab.text(MINE)) as { entries: Loose[] }).entries[0] ?? {} };
}

/** A version of Tide step, whose original holds `original`'s keys too. */
async function version(mine: Loose, original: Loose = {}): Promise<EditorTab> {
	const change = (entries: readonly { id: string }[], id: string, more: Loose): unknown[] =>
		entries.map((one) => (one.id === id ? { ...one, ...more } : one));
	const tab = await openEditorTab({
		files: {
			...EMBERFALL_FILES,
			'core-rules.json': { ...CORE_RULES, entries: change(CORE_RULES.entries, 'tide-step', original) },
			[MINE]: { ...MY_TABLE, entries: change(MY_TABLE.entries, 'long-tide-step', mine) },
		},
	});
	await tab.open({ entry: STEP });
	return tab;
}

/** What a book is chosen by in the menu of where a form is saved. */
const bookKeyOf = (tab: EditorTab, name: string): string => Array.from(bookMenu(tab).options).find(({ text }) => text === name)?.value ?? '?';

/** What one line under a field says, or null where it is not shown. */
function line(tab: EditorTab, key: string, which: string): string | null {
	const el = tab.field(key).querySelector<HTMLElement>(`.sheetsmith-compendium-editor-${which}`);
	return el === null || el.hidden ? null : el.textContent;
}

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe('each type of field', () => {
	const FULL = { hue: 'red', weight: 2, cursed: true, uses: ['one', 'two'], text: 'Rings.\n\nTwice.' };

	it('is read', async () => {
		const { tab } = await charm(FULL);
		expect(CHARM.fields.map(({ id }) => tab.control(`field-${id}`).value)).toEqual(['red', '2', 'yes', 'one\ntwo', 'Rings.\n\nTwice.']);
		// A number pad on a phone has no minus.
		expect(tab.control('field-weight').getAttribute('inputmode')).toBe('text');
	});

	it('is changed', async () => {
		const { tab, saved } = await charm(FULL);
		tab.type('field-hue', 'blue');
		tab.type('field-weight', '-1.5');
		tab.type('field-cursed', 'no');
		tab.type('field-uses', 'one\ntwo\nthree');
		tab.type('field-text', 'Rings.');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ hue: 'blue', weight: -1.5, cursed: false, uses: ['one', 'two', 'three'], text: 'Rings.' });
	});

	it('is emptied, which takes its key out', async () => {
		const { tab, saved } = await charm(FULL);
		for (const { id } of CHARM.fields) tab.type(`field-${id}`, '');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({});
	});

	it('says a value of the wrong type stays until it is filled in', async () => {
		const { tab, saved } = await charm({ weight: 'heavy' });
		expect(line(tab, 'field-weight', 'now')).toBe('The file holds "heavy" here, which is not a number. It stays in the file until this is filled in.');
		tab.type('field-hue', 'red');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ weight: 'heavy', hue: 'red' });
	});

	it('writes nothing of an untouched text that uses Windows line endings', async () => {
		const { tab } = await charm({ hue: 'red', text: 'Rings.\r\nTwice.' });
		const before = await tab.text(MINE);
		tab.type('field-hue', 'blue');
		await tab.press('Save');
		expect(await tab.text(MINE)).toBe(before.replace('"red"', '"blue"'));
	});

	it('writes no key when a field is typed in and put back', async () => {
		const { tab } = await charm({ hue: 'red' });
		tab.type('field-hue', 'blue');
		tab.type('field-hue', 'red');
		expect(tab.page().textContent).toContain('Saved in homebrew/my-table.json');
	});
});

/** A field whose kind gave it another type since the entry was written (**Q2**). */
describe('a field that changed type', () => {
	it.each([
		['a number, now text', 'hue', 3, '3', 'Was a number. Save to keep it as text.', '3'],
		['a text that is a number', 'weight', '1.5', '1.5', 'Was text. Save to keep it as a number.', 1.5],
		['a text, now a list', 'uses', 'one, two', 'one, two', 'Was text. Save to keep it as a list.', ['one, two']],
		['a list of one, now long text', 'text', ['Rings.'], 'Rings.', 'Was a list. Save to keep it as text.', 'Rings.'],
	])('shows %s, converted, and Save writes it', async (_, id, held, shown, said, saves) => {
		const { tab, saved } = await charm({ [id]: held });
		const before = await tab.text(MINE);
		expect(tab.control(`field-${id}`).value).toBe(shown);
		expect(line(tab, `field-${id}`, 'now')).toBe(said);
		// Opening it is nothing of the user's: no draft, and no row that says so.
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		expect(tab.el.textContent).not.toContain('kept on this device');
		expect(await tab.text(MINE)).toBe(before);
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ [id]: saves });
		expect(line(tab, `field-${id}`, 'now')).toBeNull();
	});

	it.each([
		['a list of two, now text', 'hue', ['red', 'blue'], '["red","blue"]', 'text'],
		['a text that is no number', 'weight', '007', '"007"', 'a number'],
		['a number, now yes or no', 'cursed', 1, '1', 'yes or no'],
	])('shows %s under the field, with nothing filled in', async (_, id, held, quoted, type) => {
		const { tab } = await charm({ [id]: held });
		const writes = countWrites(tab.app);
		expect(tab.control(`field-${id}`).value).toBe('');
		expect(line(tab, `field-${id}`, 'now')).toBe(`The file holds ${quoted} here, which is not ${type}. It stays in the file until this is filled in.`);
		await tab.press('Save');
		expect(writes).toEqual([]);
	});

	it('is saved with what is typed elsewhere, and typed over like any other', async () => {
		const { tab, saved } = await charm({ hue: 3, weight: '2' });
		tab.type('field-hue', 'red');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ hue: 'red', weight: 2 });
	});

	it.each(['2.50', '12345678901234567890', '1e2', '-0.10'])('shows the number %s as its file has it, and saves that', async (spelled) => {
		const { tab } = await charm({ hue: 0 });
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('"hue":0', `"hue":${spelled}`));
		await settled();
		expect(tab.control('field-hue').value).toBe(spelled);
		await tab.press('Save');
		expect(await tab.text(MINE)).toContain(`"hue":"${spelled}"`);
	});

	it('is copied into a version of it as its own file has it', async () => {
		const [lash, ...rest] = CORE_RULES.entries;
		const core = JSON.stringify({ ...CORE_RULES, entries: [{ ...lash, fields: { range: 0 } }, ...rest] }).replace('"range":0', '"range":2.50');
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core } });
		await tab.open({ entry: 'core-rules/ember-lash' });
		await tab.press('Edit a copy');
		expect(tab.control('field-range').value).toBe('2.50');
		await tab.press('Save');
		expect(await tab.text(MINE)).toMatch(/"range":\s*"2\.50"/);
	});

	it('says in the head that opening it converted a value', async () => {
		const { tab } = await charm({ hue: 3 });
		expect(tab.page().textContent).toContain('Not saved yet, a value was converted');
		await tab.press('Save');
		expect(tab.page().textContent).toContain(`Saved in ${MINE}`);
		expect(tab.page().textContent).not.toContain('a value was converted');
	});
});

/** What is typed is nowhere else, so no change to the kind may drop it (**Q8**). */
describe('text typed in a field that then changes type', () => {
	const retype = async (tab: EditorTab, id: string, type: string): Promise<void> => {
		const fields = CHARM.fields.map((one) => (one.id === id ? { ...one, type } : one));
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, { ...CHARM, fields }] }));
		await settled();
	};
	/** The same of a spell's range. */
	const retypeRange = async (tab: EditorTab, type: string): Promise<void> => {
		await tab.app.vault.modify(tab.file('system.json'), (await tab.text('system.json')).replace(/("id":"range","name":"Range","type":)"\w+"/, `$1"${type}"`));
		await settled();
	};

	it.each([
		['with its form open', false, 'list', 'far off'],
		['with its form closed', true, 'list', 'far off'],
		['into yes or no', false, 'toggle', ''],
	])('comes back by the Undo of what took its place meanwhile, %s', async (_, closes, type, shown) => {
		const tab = await version({});
		tab.type('field-range', 'far off');
		await tab.press('Use this Range of Core rules');
		const old = Notice.instances.at(-1);
		if (closes) await tab.open({ entry: 'core-rules/ember-lash' });
		await retypeRange(tab, type);
		await undo(old);
		if (closes) await tab.open({ entry: STEP });
		expect(tab.control('field-range').value).toBe(shown);
		expect(tab.field('field-range').textContent + tab.control('field-range').value).toContain('far off');
		expect(Notice.instances.some(({ messageEl }) => messageEl.textContent?.startsWith('Not undone'))).toBe(false);
	});

	it('is offered again where its Undo has to be refused', async () => {
		const tab = await version({});
		tab.type('field-range', 'far off');
		await tab.press('Use this Range of Core rules');
		const theirs = tab.control('field-range').value;
		const old = Notice.instances.at(-1);
		tab.type('field-range', 'nearer');
		await undo(old);
		expect(lastNotice()).toContain('Not undone. Range was changed again since.');
		tab.type('field-range', theirs);
		await undo();
		expect(tab.control('field-range').value).toBe('far off');
	});

	it.each([
		['two items', ['fire', 'ice'], ['fire', 'ice']],
		['an item that holds a line break', ['Ash,\nat dusk', 'ice'], ['Ash,\nat dusk', 'ice']],
	])('is the list it was once that is a list again, with %s', async (_, items, saves) => {
		const { tab, saved } = await charm({ uses: ['a\nb'] });
		const boxes = Array.from(tab.field('field-uses').querySelectorAll('textarea'));
		boxes.forEach((box, at) => {
			box.value = items[at] ?? '';
			box.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await settled();
		await retype(tab, 'uses', 'text');
		expect(tab.control('field-uses').value).toBe(items.join('\n'));
		await retype(tab, 'uses', 'list');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ uses: saves });
	});

	it('is kept in the file where it is half a number and the field is yes or no now, as is said', async () => {
		const { tab, saved } = await charm({ weight: 6 });
		tab.type('field-weight', '6d');
		await retype(tab, 'weight', 'toggle');
		expect(tab.field('field-weight').textContent).toContain('Saving keeps it in the file.');
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ weight: '6d' });
		expect(tab.page().textContent).toContain(`Saved in ${MINE}`);
		expect(line(tab, 'field-weight', 'now')).toContain('The file holds "6d" here, which is not yes or no.');
	});

	it.each([
		['text, now a number', 'hue', 'sixty', 'number', 'sixty'],
		['text, now long text', 'hue', 'sixty', 'prose', 'sixty'],
		['text, now a list', 'hue', 'sixty', 'list', 'sixty'],
		['a list, now text', 'uses', 'one\ntwo', 'prose', 'one\ntwo'],
		['half a number, now text', 'weight', '1.', 'text', '1.'],
		['yes, now text', 'cursed', 'yes', 'text', 'yes'],
	])('is in the box as %s, and the next key adds to it', async (_, id, typed, type, shown) => {
		const { tab } = await charm({});
		tab.type(`field-${id}`, typed);
		await retype(tab, id, type);
		expect(tab.control(`field-${id}`).value).toBe(shown);
		tab.type(`field-${id}`, `${shown}6`);
		expect(tab.plugin.compendiumDrafts.of('emberfall').map((one) => one.typed.fields?.[id])).toEqual([
			{ type, value: type === 'list' ? [`${shown}6`] : `${shown}6` },
		]);
		await retype(tab, id, 'prose');
		expect(tab.control(`field-${id}`).value).toBe(`${shown}6`);
	});

	it('waits where the field is yes or no now, and goes only when it is discarded', async () => {
		const { tab, saved } = await charm({});
		tab.type('field-hue', 'sixty');
		await retype(tab, 'hue', 'toggle');
		const menu = (): HTMLSelectElement => tab.control('field-hue') as HTMLSelectElement;
		expect(menu().disabled).toBe(true);
		expect(tab.field('field-hue').textContent).toContain('You typed this before it became yes or no. Saving keeps it in the file.');
		expect(tab.field('field-hue').textContent).toContain('sixty');
		await tab.press('Discard it, Hue');
		expect([menu().disabled, tab.plugin.compendiumDrafts.of('emberfall')]).toEqual([false, []]);
		await undo();
		expect(menu().disabled).toBe(true);
		await tab.press('Save');
		expect((await saved()).fields).toEqual({ hue: 'sixty' });
	});
});

/** Whoever is sent a book alone needs what else declares its kinds (**Whose `system.json` it is**). */
describe('a kind or a field another book declares', () => {
	const VESSEL = { id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number' }] };
	const MISHAP = { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'prose' }] };
	const homebrew = { book: { id: 'homebrew', name: 'Homebrew' }, entries: [
		{ id: 'gull', kind: 'vessel', name: 'Gull', fields: { crew: 3 } },
		{ id: 'fog', kind: 'spell', name: 'Fog' },
	] };
	const files = { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, kinds: [VESSEL, MISHAP] }, 'homebrew/homebrew.json': homebrew };
	const needed = (what: string, book = 'My table'): string => `${what} is declared in ${book}. Anyone you send Homebrew to needs ${book} too.`;

	it('is said once of the kind, and of a field once it is filled in', async () => {
		const tab = await openEditorTab({ files, own: ['emberfall/my-table', 'emberfall/homebrew'] });
		await tab.open({ entry: 'homebrew/gull' });
		expect(tab.page().textContent).toContain(needed('Vessel'));
		expect(tab.page().textContent).not.toContain('Crew is declared');
		await tab.open({ entry: 'homebrew/fog' });
		expect(tab.page().textContent).not.toContain('Anyone you send');
		tab.type('field-mishap', 'It rains.');
		expect(tab.page().textContent).toContain(needed('Mishap'));
		await tab.open({ entry: STEP });
		tab.type('field-mishap', 'It rains.');
		expect(tab.page().textContent).not.toContain('Anyone you send');
	});

	it('has a sentence for each book, naming that one', async () => {
		const other = { book: { id: 'other', name: 'Other' }, kinds: [{ id: 'spell', fields: [{ id: 'mood', name: 'Mood', type: 'text' }] }], entries: [] };
		const tab = await openEditorTab({ files: { ...files, 'homebrew/other.json': other }, own: ['emberfall/homebrew'] });
		await tab.open({ entry: 'homebrew/fog' });
		tab.type('field-mishap', 'It rains.');
		tab.type('field-mood', 'Grim');
		expect(tab.page().textContent).toContain(needed('Mishap'));
		expect(tab.page().textContent).toContain(needed('Mood', 'Other'));
	});

	it('is one sentence for several fields of one book, and names a new book that has no name yet', async () => {
		const mood = { id: 'mood', name: 'Mood', type: 'text' };
		const tab = await openEditorTab({
			files: { ...files, [MINE]: { ...MY_TABLE, kinds: [{ ...MISHAP, fields: [...MISHAP.fields, mood] }] } },
			own: ['emberfall/homebrew'],
		});
		await tab.open({ entry: 'homebrew/fog' });
		tab.type('field-mishap', 'It rains.');
		tab.type('field-mood', 'Grim');
		expect(tab.page().textContent).toContain('Mishap and Mood are declared in My table. Anyone you send Homebrew to needs My table too.');
		await tab.open({ write: { kind: 'spell', name: 'Fog walk' } });
		bookMenu(tab);
		tab.type('book', '');
		await settled();
		tab.type('book-name', ' ');
		tab.type('field-mood', 'Grim');
		expect(tab.page().textContent).toContain('Mood is declared in My table. Anyone you send this book to needs My table too.');
	});
});

describe('what is wrong', () => {
	it('is tied to its field, and Save goes to the first', async () => {
		const { tab } = await charm({ weight: 2 });
		const writes = countWrites(tab.app);
		tab.type('field-weight', 'two');
		tab.type('name', ' ');
		tab.control('field-hue').focus();
		await tab.press('Save');
		expect(document.activeElement).toBe(tab.control('name'));
		for (const [key, said] of [
			['name', 'Give the charm a name.'],
			['field-weight', 'Weight is a number, such as 2 or 1.5. Correct it, or leave it empty.'],
		] as const) {
			const control = tab.control(key);
			expect(control.getAttribute('aria-invalid')).toBe('true');
			const described = (control.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
			expect(described).toContain(said);
		}
		expect(writes).toEqual([]);
		tab.type('field-weight', '3');
		expect(tab.control('field-weight').getAttribute('aria-invalid')).toBeNull();
	});

	it('is gone to where it is first on the form', async () => {
		const { tab } = await charm({ weight: 2 });
		tab.type('field-weight', 'two');
		await tab.press('Add modifier');
		await tab.press('Save');
		expect(document.activeElement).toBe(tab.control('field-weight'));
	});

	it('is said of a number as it is left', async () => {
		const { tab } = await charm({});
		tab.type('field-weight', 'two');
		expect(line(tab, 'field-weight', 'error')).toBeNull();
		tab.control('field-weight').blur();
		expect(line(tab, 'field-weight', 'error')).toContain('Weight is a number');
	});
});

describe('a saved entry\'s kind', () => {
	it('is text and not a control, and is never written', async () => {
		const { tab } = await charm({ hue: 'red' }, { kind: 'Charm' });
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-details')?.textContent).toBe('DetailsCharm in My table, as my-table/bell');
		expect(Array.from(tab.page().querySelectorAll('label')).map((one) => one.textContent)).not.toContain('Kind');
		tab.type('field-hue', 'blue');
		await tab.press('Save');
		expect(await tab.text(MINE)).toContain('"kind":"Charm"');
	});
});

it('ties what a delete leaves behind to its button', async () => {
	const { tab } = await charm({});
	const [id] = (tab.button('Delete').getAttribute('aria-describedby') ?? '').split(' ');
	expect(document.getElementById(id ?? '')?.textContent).toBe('Characters who picked it keep it.');
});

it('keeps the id of an entry whose name changes', async () => {
	const { tab, saved } = await charm({ hue: 'red' });
	tab.type('name', 'Fog walk');
	await tab.press('Save');
	expect(await saved()).toMatchObject({ id: 'bell', name: 'Fog walk' });
});

describe('what the original says', () => {
	it('is under each field that differs, with Use this and its Undo', async () => {
		const tab = await version({});
		expect(line(tab, 'field-range', 'original')).toBe('Core rules says 10 pacesUse this');
		expect(line(tab, 'field-level', 'original')).toBeNull();
		const writes = countWrites(tab.app);
		await tab.press('Use this Range of Core rules');
		expect(tab.control('field-range').value).toBe('10 paces');
		expect(line(tab, 'field-range', 'original')).toBeNull();
		expect(writes).toEqual([]);
		await undo();
		expect(tab.control('field-range').value).toBe('40 paces');
		expect(tab.page().textContent).toContain('Saved in homebrew/my-table.json');
	});

	it('is nothing where only the space around a list\'s items differs', async () => {
		const kinds = EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, fields: [...kind.fields, { id: 'paths', name: 'Paths', type: 'list' }] }));
		const tab = await version({ fields: { paths: ['Tide ', 'Ash'] } }, { fields: { paths: ['Tide ', ' Ash', ''] } });
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds }));
		await settled();
		expect(tab.control('field-paths').value).toBe('Tide\nAsh');
		expect(line(tab, 'field-paths', 'original')).toBeNull();
	});

	it('is that it says nothing, where only the version does', async () => {
		const tab = await version({ fields: { stronger: 'Further.' } });
		expect(line(tab, 'field-stronger', 'original')).toBe('Core rules says nothingUse this');
		await tab.press('Use this Stronger casts of Core rules');
		expect(tab.control('field-stronger').value).toBe('');
	});

	it('names what it replaces, and who else does', async () => {
		const tab = await version({});
		const about = tab.page().querySelector('.sheetsmith-compendium-editor-about')?.textContent;
		expect(about).toContain('Replaces Tide step (Core rules)');
		expect(about).toContain('Tide step (Core rules, revised) also replaces Tide step (Core rules).');
	});

	it('is gone from its book, and Stop replacing it takes the key out', async () => {
		const tab = await version({ replaces: 'core-rules/tide-walk' });
		expect(tab.page().textContent).toContain('core-rules/tide-walk is not in Core rules any more.');
		await tab.press('Stop replacing it');
		// The button went with what it said.
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		expect(await tab.text(MINE)).toContain('core-rules/tide-walk');
		await undo();
		expect(tab.has('Stop replacing it')).toBe(true);
		await tab.press('Stop replacing it');
		await tab.press('Save');
		expect(await tab.text(MINE)).not.toContain('replaces');
	});

	it('is nothing where the whole book is missing', async () => {
		const tab = await version({ replaces: 'old-songs/bell' });
		expect(tab.page().textContent).not.toContain('old-songs/bell is not');
		expect(tab.has('Stop replacing it')).toBe(false);
	});
});

describe('the original\'s modifiers', () => {
	const ward = { change: 'armor += 2 as ward', applies: 'while on' };
	const might = { change: 'armor += might', applies: 'always' };
	const said = (tab: EditorTab): string | null => line(tab, 'modifiers', 'original');

	it('are shown where they differ, and where only one side has any', async () => {
		expect(said(await version({ modifiers: [might] }, { modifiers: [ward] }))).toBe('Core rules says armor += 2 as ward, while onUse these');
		expect(said(await version({}, { modifiers: [ward] }))).toBe('Core rules says armor += 2 as ward, while onUse these');
		expect(said(await version({ modifiers: [ward] }))).toBe('Core rules has no modifiersUse these');
		expect(said(await version({}, { modifiers: [ward, might] }))).toContain('armor += 2 as ward, while on\narmor += might, always');
	});

	it('are shown as written where one cannot be read', async () => {
		expect(said(await version({}, { modifiers: [{ change: 'armor plus two', applies: 'always' }] }))).toContain('armor plus two');
	});

	it('are the same whatever their order, spacing or unknown keys', async () => {
		const mine = [{ ...might, note: 'mine' }, { change: 'armor  +=  2 as ward', applies: 'while on' }];
		expect(said(await version({ modifiers: mine }, { modifiers: [ward, might] }))).toBeNull();
		expect(said(await version({}))).toBeNull();
	});

	it('are the same where a formula is only spaced another way, and not where it says more', async () => {
		const modifier = (change: string): Loose => ({ modifiers: [{ change, applies: 'always' }] });
		expect(said(await version(modifier('armor += might+1 when might>3'), modifier('armor += might + 1 when might > 3')))).toBeNull();
		expect(said(await version(modifier("armor += if(a = 'x y', 1, 2)"), modifier("armor += if(a = 'xy', 1, 2)")))).not.toBeNull();
		expect(said(await version(modifier('armor += might +'), modifier('armor += might  +')))).not.toBeNull();
	});

	it('show a line break, in the only one too and between two parts', async () => {
		const mine = { modifiers: [might] };
		const quoted = (tab: EditorTab): string | null | undefined =>
			tab.field('modifiers').querySelector('.sheetsmith-compendium-editor-original .sheetsmith-compendium-editor-quoted')?.textContent;
		expect(quoted(await version(mine, { modifiers: [{ change: 'armor += 2 +\nmight', applies: 'always' }] }))).toBe('armor += 2 +\nmight, always');
		expect(quoted(await version(mine, { modifiers: [{ change: 'armor +=\n2', applies: 'always' }] }))).toBe('armor +=\n2, always');
	});

	it('leave whoever pressed Use these on the first of them, or on Add modifier where there are none', async () => {
		for (const [theirs, first] of [[[ward], 'turn'], [[], null]] as const) {
			const tab = await version({ modifiers: [might] }, { modifiers: theirs });
			tab.button('Use these modifiers of Core rules').focus();
			await tab.press('Use these modifiers of Core rules');
			expect(document.activeElement).toBe(first === null ? tab.button('Add modifier') : modifierButton(tab, 0, first));
		}
	});

	it('leave whoever is on Use these in the modifiers where the file comes to say the same', async () => {
		const tab = await version({ modifiers: [might] }, { modifiers: [ward] });
		tab.type('field-range', '45 paces');
		tab.button('Use these modifiers of Core rules').focus();
		const core = JSON.parse(await tab.text('core-rules.json')) as { entries: Loose[] };
		const entries = core.entries.map((one) => (one.id === 'tide-step' ? { ...one, modifiers: [might] } : one));
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...core, entries }));
		await settled();
		expect(tab.has('Use these modifiers of Core rules')).toBe(false);
		expect(document.activeElement).toBe(modifierButton(tab, 0, 'turn'));
	});

	it('are taken whole by Use these, and written only at Save', async () => {
		const theirs = [{ ...ward, page: 12 }];
		const tab = await version({ modifiers: [might] }, { modifiers: theirs });
		const before = await tab.text(MINE);
		await tab.press('Use these modifiers of Core rules');
		expect(modifierSaid(tab, 0)).toBe('While on: adds 2 to "armor" (ward)');
		expect(await tab.text(MINE)).toBe(before);
		await undo();
		expect(modifierSaid(tab, 0)).toBe('Adds might to "armor"');
		await tab.press('Use these modifiers of Core rules');
		await tab.press('Save');
		const [entry] = (JSON.parse(await tab.text(MINE)) as { entries: Loose[] }).entries;
		expect(entry?.modifiers).toEqual(theirs);
	});
});

describe('the form around them', () => {
	it('keeps what is typed when it is left, and asks nothing', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.open({ entry: 'core-rules/ember-lash' });
		await tab.open({ entry: STEP });
		expect(tab.control('field-range').value).toBe('45 paces');
		expect(document.querySelector('.modal')).toBeNull();
	});

	it('discards with a way back', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.press('Discard');
		expect(tab.control('field-range').value).toBe('40 paces');
		await undo();
		expect(tab.control('field-range').value).toBe('45 paces');
	});

	/** What the last notice with no action says. */
	const told = (): string | undefined => Notice.messages.at(-1) || lastNotice()?.replace(/ Undo$/, '');

	describe('whose Undo is pressed late', () => {
		const elsewhere = async (tab: EditorTab): Promise<void> => {
			await tab.open({ entry: 'core-rules/ember-lash' });
			await tab.open({ entry: STEP });
		};

		it('keeps what was typed since, here and where the form was opened again', async () => {
			for (const between of [async () => undefined, elsewhere]) {
				const tab = await version({});
				await tab.press('Use this Range of Core rules');
				const old = Notice.instances.at(-1);
				await between(tab);
				tab.type('field-range', '77 paces');
				await undo(old);
				expect(tab.control('field-range').value).toBe('77 paces');
				expect(told()).toBe('Not undone. Range was changed again since.');
			}
		});

		it('keeps modifiers changed since', async () => {
			const tab = await version({ modifiers: [{ change: 'armor += 1', applies: 'always' }] });
			await removeModifier(tab, 0);
			const old = Notice.instances.at(-1);
			await elsewhere(tab);
			await tab.press('Add modifier');
			tab.type('modifier-0-target', 'speed');
			await undo(old);
			expect(tab.field('modifier-0-target').textContent).toContain('speed');
			expect(told()).toBe('Not undone. The modifiers were changed again since.');
		});

		it('takes back one part and leaves the others as they are now', async () => {
			const tab = await version({});
			await tab.press('Use this Range of Core rules');
			const old = Notice.instances.at(-1);
			await elsewhere(tab);
			tab.type('name', 'Tide walk');
			await tab.open({ entry: 'core-rules/ember-lash' });
			await undo(old);
			await tab.open({ entry: STEP });
			expect(tab.control('field-range').value).toBe('40 paces');
			expect(tab.control('name').value).toBe('Tide walk');
		});

		it('keeps text typed after a Discard, and offers what was discarded again', async () => {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			await tab.press('Discard');
			tab.type('field-range', '7');
			await undo();
			expect(tab.control('field-range').value).toBe('7');
			const said = 'Not undone. You have typed in Tide step, the long way since. Save or discard that first.';
			// A press closes its notice, so the way back has to be on this one.
			expect(lastNotice()).toBe(`${said} Undo`);
			const again = Notice.instances.at(-1);
			await tab.press('Discard');
			await undo(again);
			expect(tab.control('field-range').value).toBe('45 paces');
			expect(tab.plugin.compendiumDrafts.of('emberfall')).toHaveLength(1);
		});

		it('brings back what a save from the form opened again wrote over', async () => {
			for (const [words, key, was] of [
				['Use this Range of Core rules', 'field-range', '40 paces'],
				['Use these modifiers of Core rules', null, 'Adds might to "armor"'],
			] as const) {
				for (const leave of [false, true]) {
					const tab = await version({ modifiers: [{ change: 'armor += might', applies: 'always' }] }, { modifiers: [{ change: 'armor += 2', applies: 'always' }] });
					const before = await tab.text(MINE);
					await tab.press(words);
					const old = Notice.instances.at(-1);
					await elsewhere(tab);
					await tab.press('Save');
					expect(await tab.text(MINE)).not.toBe(before);
					if (leave) await tab.open({ entry: 'core-rules/ember-lash' });
					await undo(old);
					if (leave) await tab.open({ entry: STEP });
					expect(key === null ? modifierSaid(tab, 0) : tab.control(key).value).toBe(was);
					await tab.press('Save');
					expect(await tab.text(MINE)).toBe(before);
				}
			}
		});

		it('keeps what is typed while the file is read for it, and offers what was discarded again', async () => {
			const { tab } = await charm({ hue: 'red' });
			tab.type('field-hue', 'blue');
			await tab.press('Discard');
			const go = heldReads(tab);
			await undo();
			tab.type('field-hue', 'green');
			await go();
			expect(tab.control('field-hue').value).toBe('green');
			expect(tab.plugin.compendiumDrafts.of('emberfall').map(({ typed }) => typed.fields?.hue?.value)).toEqual(['green']);
			expect(lastNotice()).toContain('Not undone. You have typed in Bell since. Save or discard that first.');
			await tab.press('Discard');
			await undo(Notice.instances.at(-2));
			expect(tab.control('field-hue').value).toBe('blue');
		});

		it('waits for a save on its way, and brings back what was typed over it', async () => {
			// What was typed over the save, then what the file said before it, from the form opened again.
			for (const [typed, back] of [['1 pace', '1 pace'], [null, '40 paces']] as const) {
				const tab = await version({});
				const real = tab.app.vault.process.bind(tab.app.vault);
				let land = (): void => undefined;
				const landed = new Promise<void>((resolve) => (land = resolve));
				tab.app.vault.process = async (file, change) => {
					await landed;
					return real(file, change);
				};
				if (typed === null) await tab.press('Use this Range of Core rules');
				else tab.type('field-range', '10 paces');
				const first = Notice.instances.at(-1);
				await tab.press('Save');
				if (typed !== null) tab.type('field-range', typed);
				await elsewhere(tab);
				if (typed !== null) await tab.press('Use this Range of Core rules');
				expect(tab.control('field-range').value).toBe('10 paces');
				await undo(typed === null ? first : Notice.instances.at(-1));
				land();
				await settled();
				expect(await tab.text(MINE)).toContain('10 paces');
				expect(tab.control('field-range').value).toBe(back);
				expect(tab.plugin.compendiumDrafts.of('emberfall')).toHaveLength(1);
			}
		});

		it('leaves no draft of what a save wrote meanwhile', async () => {
			const tab = await version({});
			const real = tab.app.vault.process.bind(tab.app.vault);
			let land = (): void => undefined;
			const landed = new Promise<void>((resolve) => (land = resolve));
			tab.app.vault.process = async (file, change) => {
				await landed;
				return real(file, change);
			};
			tab.type('field-range', '8 paces');
			await tab.press('Save');
			await tab.press('Use this Range of Core rules');
			const part = Notice.instances.at(-1);
			await tab.press('Discard');
			await undo();
			land();
			await settled();
			await undo(part);
			expect(await tab.text(MINE)).toContain('8 paces');
			expect(tab.control('field-range').value).toBe('8 paces');
			expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		});

		it('goes to the entry a new one became, and leaves no other', async () => {
			for (const start of ['New spell', 'version'] as const) {
				const tab = await openEditorTab();
				if (start === 'version') {
					await tab.open({ entry: 'core-rules/ember-lash' });
					await tab.press('Edit a copy');
				} else await tab.press(start);
				tab.type('name', 'Moon');
				await tab.press('Add modifier');
				tab.type('modifier-0-target', 'speed');
				await removeModifier(tab, 0);
				const old = Notice.instances.at(-1);
				await tab.open({ entry: STEP });
				unsavedRows(tab)[0]?.click();
				await settled();
				await tab.press('Save');
				await undo(old);
				const drafts = tab.plugin.compendiumDrafts.of('emberfall');
				expect(drafts.map(({ id }) => id)).toEqual([start === 'version' ? 'ember-lash' : 'moon']);
				expect(tab.field('modifier-0-target').textContent).toContain('speed');
				tab.type('modifier-0-amount', '1');
				await tab.press('Save');
				const { entries } = JSON.parse(await tab.text(MINE)) as { entries: Loose[] };
				expect(entries.filter(({ name }) => name === 'Moon')).toHaveLength(1);
			}
		});

		it('brings no new entry back that was discarded since', async () => {
			const tab = await openEditorTab();
			await tab.press('New spell');
			tab.type('name', 'Moon');
			await tab.press('Add modifier');
			await removeModifier(tab, 0);
			const old = Notice.instances.at(-1);
			await tab.press('Discard');
			await undo(old);
			expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
			expect(told()).toBe('Not undone. The modifiers were changed again since.');
		});
	});

	/** Hold the next write until it is told to land or to fail. */
	const held = (tab: EditorTab): ((fails?: boolean) => Promise<void>) => {
		const real = tab.app.vault.process.bind(tab.app.vault);
		let land: (fails: boolean) => void = () => undefined;
		const wait = new Promise<boolean>((resolve) => (land = resolve));
		tab.app.vault.process = async (file, change) => {
			tab.app.vault.process = real;
			if (await wait) throw new Error('EACCES');
			return real(file, change);
		};
		return async (fails = false) => {
			land(fails);
			await settled();
		};
	};
	const drafted = (tab: EditorTab): unknown[] =>
		tab.plugin.compendiumDrafts.of('emberfall').map(({ typed }) => typed.fields?.range?.value ?? typed.name);

	describe('whose form was opened again while it was being written', () => {
		it('keeps what was typed since, whatever became of the write', async () => {
			for (const fails of [true, false]) {
				for (const newer of ['77 paces', '40 paces']) {
					const tab = await version({});
					tab.type('field-range', '45 paces');
					const land = held(tab);
					await tab.press('Save');
					await tab.open({ entry: 'core-rules/ember-lash' });
					await tab.open({ entry: STEP });
					tab.type('field-range', newer);
					await land(fails);
					expect(tab.control('field-range').value).toBe(newer);
					expect(await tab.text(MINE)).toContain(fails ? '40 paces' : '45 paces');
					expect(drafted(tab)).toEqual(fails && newer === '40 paces' ? [] : [newer]);
					expect(tab.has('Save my changes')).toBe(false);
				}
			}
		});

		it('follows a new entry to the one it became', async () => {
			const tab = await openEditorTab();
			await tab.press('New spell');
			tab.type('name', 'Moon');
			const land = held(tab);
			await tab.press('Save');
			await tab.open({ entry: STEP });
			unsavedRows(tab)[0]?.click();
			await settled();
			tab.type('name', 'Moonrise');
			await land();
			expect(tab.control('name').value).toBe('Moonrise');
			expect(drafted(tab)).toEqual(['Moonrise']);
			await tab.press('Save');
			const { entries } = JSON.parse(await tab.text(MINE)) as { entries: Loose[] };
			expect(entries.slice(-1)).toEqual([{ id: 'moon', kind: 'spell', name: 'Moonrise' }]);
			expect(drafted(tab)).toEqual([]);
		});

		it('keeps with a deleted entry what was typed while it went', async () => {
			for (const leave of [false, true]) {
				const tab = await version({});
				tab.type('field-range', '45 paces');
				const land = held(tab);
				await tab.press('Delete');
				if (leave) {
					await tab.open({ entry: 'core-rules/ember-lash' });
					await tab.open({ entry: STEP });
				}
				tab.type('field-range', '77 paces');
				await land();
				expect(drafted(tab)).toEqual([]);
				await undo();
				await tab.open({ entry: STEP });
				expect(tab.control('field-range').value).toBe('77 paces');
			}
		});

		it('keeps no draft that changes nothing where a delete failed', async () => {
			for (const leave of [false, true]) {
				const tab = await version({});
				const land = held(tab);
				await tab.press('Delete');
				if (leave) {
					await tab.open({ entry: 'core-rules/ember-lash' });
					await tab.open({ entry: STEP });
				}
				tab.type('field-range', '45 paces');
				tab.type('field-range', '40 paces');
				await land(true);
				expect(drafted(tab)).toEqual([]);
				expect(await tab.text(MINE)).toContain('long-tide-step');
			}
		});
	});

	it('is one for every tab: a Discard in one empties the other, and its Undo fills both', async () => {
		const tab = await version({});
		const other = await openEditorTab({ app: tab.app, files: null, plugin: tab.plugin });
		await other.open({ entry: STEP });
		tab.type('field-range', '45 paces');
		expect(other.control('field-range').value).toBe('45 paces');
		await other.press('Discard');
		const old = Notice.instances.at(-1);
		expect(tab.control('field-range').value).toBe('40 paces');
		tab.type('field-range', '46 paces');
		await undo(old);
		expect([tab, other].map((one) => one.control('field-range').value)).toEqual(['46 paces', '46 paces']);
		await tab.press('Discard');
		await undo();
		expect([tab, other].map((one) => one.control('field-range').value)).toEqual(['46 paces', '46 paces']);
	});

	it('drops one new entry of two, whichever tab it is in', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Moon');
		const other = await openEditorTab({ app: tab.app, files: null, plugin: tab.plugin });
		await other.press('New spell');
		other.type('name', 'Star');
		await tab.press('Discard');
		expect(drafted(tab)).toEqual(['Star']);
		expect(other.control('name').value).toBe('Star');
		await undo();
		expect(drafted(tab)).toEqual(['Star', 'Moon']);
		expect([tab, other].map((one) => one.control('name').value)).toEqual(['Moon', 'Star']);
	});

	it('is let go of where the text typed is what the file came to say, and kept where it is the old text', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces'));
		await settled();
		// Not what the file says any more, so it is typed like anything else.
		tab.type('field-range', '40 paces');
		expect(drafted(tab)).toEqual(['40 paces']);
		expect(tab.has('Save my changes')).toBe(true);
		tab.type('field-range', '60 paces');
		expect(drafted(tab)).toEqual([]);
		expect(tab.has('Save my changes')).toBe(false);
		expect(document.activeElement).toBe(tab.control('field-range'));
	});

	it('gives back after a Save what Use this and Use these replaced', async () => {
		for (const leave of [false, true]) {
			const tab = await version({ modifiers: [{ change: 'armor += might', applies: 'always', page: 3 }] }, { modifiers: [{ change: 'armor += 2', applies: 'always' }] });
			const before = await tab.text(MINE);
			await tab.press('Use this Range of Core rules');
			const range = Notice.instances.at(-1);
			await tab.press('Use these modifiers of Core rules');
			const modifiers = Notice.instances.at(-1);
			await tab.press('Save');
			expect(await tab.text(MINE)).not.toBe(before);
			if (leave) await tab.open({ entry: 'core-rules/ember-lash' });
			await undo(range);
			await undo(modifiers);
			if (leave) await tab.open({ entry: STEP });
			expect(tab.control('field-range').value).toBe('40 paces');
			await tab.press('Save');
			expect(await tab.text(MINE)).toBe(before);
		}
	});

	it('says so where a save left nothing to go back to', async () => {
		const tab = await version({ replaces: 'core-rules/tide-walk' });
		await tab.press('Stop replacing it');
		const old = Notice.instances.at(-1);
		await tab.press('Save');
		await undo(old);
		expect(told()).toBe('Not undone. It is saved already, and what was there before is not something the form can set.');
	});

	it('keeps what is typed while a save is on its way, the old text included', async () => {
		for (const fails of [false, true]) {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			const real = tab.app.vault.process.bind(tab.app.vault);
			tab.app.vault.process = async (file, change) => {
				tab.type('field-range', '40 paces');
				if (fails) throw new Error('EACCES');
				return real(file, change);
			};
			await tab.press('Save');
			tab.app.vault.process = real;
			expect(tab.control('field-range').value).toBe('40 paces');
			const drafts = tab.plugin.compendiumDrafts.of('emberfall');
			if (fails) expect(drafts).toEqual([]);
			else {
				expect(await tab.text(MINE)).toContain('45 paces');
				expect(drafts).toHaveLength(1);
				await tab.press('Save');
				expect(await tab.text(MINE)).not.toContain('45 paces');
			}
		}
	});

	const live = async (tab: EditorTab): Promise<string> => {
		await new Promise((resolve) => window.setTimeout(resolve, 60));
		return tab.el.querySelector('[aria-live]')?.textContent ?? '';
	};
	const state = (tab: EditorTab): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-state')?.textContent;
	const seen: Element[] = [];
	beforeEach(() => {
		seen.length = 0;
		vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
			seen.push(this);
		});
	});

	it('brings the answer to a press to whoever pressed, and the head says there is one', async () => {
		const touch = (text: string): string => text.replace('40 paces', '60 paces');
		const leave = (text: string): string => {
			const book = JSON.parse(text) as { entries: Loose[] };
			return JSON.stringify({ ...book, entries: book.entries.slice(1) });
		};
		for (const [edit, press, says, head] of [
			[() => '{', 'Save', 'Not saved. homebrew/my-table.json is not valid JSON', 'Not saved, the reason is at the top of the form'],
			[touch, 'Save', 'changed in homebrew/my-table.json', 'Not saved, a question needs your answer'],
			[touch, 'Delete', 'changed in homebrew/my-table.json', 'Not deleted, a question needs your answer'],
			[leave, 'Save', 'is no longer in homebrew/my-table.json', 'Not saved, a question needs your answer'],
			[() => '{', 'Delete', 'Not deleted. homebrew/my-table.json is not valid JSON', 'Not deleted, the reason is at the top of the form'],
		] as const) {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			// Changed with nobody told, so the press is what finds it.
			const quiet = vi.spyOn(tab.app.vault, 'trigger').mockImplementation(() => undefined);
			await tab.app.vault.modify(tab.file(MINE), edit(await tab.text(MINE)));
			quiet.mockRestore();
			await tab.press(press);
			const message = document.activeElement;
			expect(message?.classList.contains('sheetsmith-compendium-editor-message')).toBe(true);
			expect(message?.textContent).toContain(says);
			expect(seen).toContain(message);
			expect(state(tab)).toBe(head);
			// Focus on it reads it out, so it is named by its words, and the live region is left alone.
			expect(message?.getAttribute('role')).toBe('group');
			expect(document.getElementById(message?.getAttribute('aria-labelledby') ?? '')?.textContent).toContain(says);
			expect(await live(tab)).toBe('');
		}
	});

	it('takes the place of what the live region said before, or was about to', async () => {
		for (const heard of [true, false]) {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces'));
			await settled();
			if (heard) expect(await live(tab)).toContain('changed in homebrew/my-table.json');
			await tab.press('Save');
			expect(document.activeElement?.textContent).toContain('changed in homebrew/my-table.json');
			expect(await live(tab)).toBe('');
		}
	});

	it('is brought clear of the head as tall as it is by then', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
			if (!this.classList.contains('sheetsmith-compendium-editor-head')) return new DOMRect();
			return new DOMRect(0, 0, 300, this.textContent?.includes('the reason is') === true ? 107 : 92);
		});
		const covered: string[] = [];
		vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {
			covered.push(tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-page')?.style.getPropertyValue('--sheetsmith-covered-top') ?? '');
		});
		tab.app.vault.process = () => Promise.reject(new Error('EACCES'));
		await tab.press('Save');
		expect(covered).toEqual(['107px']);
	});

	it('is one, where the file was deleted while it was being saved', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		const real = tab.app.vault.process.bind(tab.app.vault);
		tab.app.vault.process = async (file, change) => {
			await tab.app.vault.delete(file);
			return real(file, change);
		};
		await tab.press('Save');
		const messages = Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-message'), (el) => el.textContent);
		expect(messages).toEqual(['Tide step, the long way is no longer in homebrew/my-table.json.Save it againDiscard']);
		expect(tab.control('field-range').value).toBe('45 paces');
	});

	it('is that a delete did not happen, in the head too, with nothing typed', async () => {
		const tab = await version({});
		tab.app.vault.process = () => Promise.reject(new Error('EACCES'));
		await tab.press('Delete');
		expect(document.activeElement?.textContent).toContain('Not deleted. homebrew/my-table.json could not be written: EACCES');
		expect(state(tab)).toBe('Not deleted, the reason is at the top of the form');
		tab.type('field-range', '45 paces');
		expect(state(tab)).toBe('Not saved, kept on this device');
	});

	it('takes what is typed against what the file says, whichever press found it changed', async () => {
		for (const press of ['Save', 'Delete'] as const) {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			const quiet = vi.spyOn(tab.app.vault, 'trigger').mockImplementation(() => undefined);
			await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces'));
			quiet.mockRestore();
			await tab.press(press);
			// The old text is a change by now, and the new one is not.
			tab.type('field-range', '40 paces');
			expect(drafted(tab)).toEqual(['40 paces']);
			tab.type('field-range', '60 paces');
			expect(drafted(tab)).toEqual([]);
			expect(tab.el.querySelector('.sheetsmith-compendium-editor-message')).toBeNull();
		}
	});

	it('keeps the old text typed again where the entry left the file, since it is nowhere else', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		const book = JSON.parse(await tab.text(MINE)) as { entries: Loose[] };
		await tab.app.vault.modify(tab.file(MINE), JSON.stringify({ ...book, entries: book.entries.slice(1) }));
		await settled();
		tab.type('field-range', '40 paces');
		expect(drafted(tab)).toEqual(['40 paces']);
	});

	it('keeps the old text an Undo brings back while the file says another, and any typed in another field', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces').replace('any water', 'still water'));
		await settled();
		tab.type('field-range', '40 paces');
		tab.type('field-text', 'You step into any water you can see and out of any other.');
		await tab.press('Use this Range of Core rules');
		await undo();
		const typed = tab.plugin.compendiumDrafts.of('emberfall')[0]?.typed.fields;
		expect(typed).toMatchObject({ range: { value: '40 paces' }, text: { value: 'You step into any water you can see and out of any other.' } });
	});

	it('keeps what an Undo brings back though nobody had typed it, where the file came to say another', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.press('Discard');
		const discarded = Notice.instances.at(-1);
		await tab.press('Use this Range of Core rules');
		const used = Notice.instances.at(-1);
		tab.type('field-range', '50 paces');
		await tab.press('Save');
		await undo(discarded);
		tab.type('field-range', '10 paces');
		await undo(used);
		expect(tab.control('field-range').value).toBe('40 paces');
		expect(drafted(tab)).toEqual(['40 paces']);
	});

	it('keeps the modifiers an Undo brings back, where the file came to say others', async () => {
		const tab = await version(
			{ modifiers: [{ change: 'armor += 1', applies: 'always' }] },
			{ modifiers: [{ change: 'armor += 2', applies: 'always' }] },
		);
		tab.type('field-range', '45 paces');
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('armor += 1', 'armor += 3'));
		await settled();
		await tab.press('Use these modifiers of Core rules');
		await undo();
		expect(modifierSaid(tab, 0)).toBe('Adds 1 to "armor"');
		expect(tab.plugin.compendiumDrafts.of('emberfall')[0]?.typed.modifiers).toHaveLength(1);
	});

	it('is a notice where the form was closed before it came', async () => {
		for (const [press, says] of [['Save', 'Not saved.'], ['Delete', 'Not deleted.']] as const) {
			const tab = await version({});
			tab.type('field-range', '45 paces');
			const land = held(tab);
			await tab.press(press);
			await tab.open({ entry: 'core-rules/ember-lash' });
			await land(true);
			const said = `${says} homebrew/my-table.json could not be written: EACCES`;
			expect(told()).toBe(said);
			expect(await live(tab)).toBe(said);
			expect(drafted(tab)).toEqual(['45 paces']);
		}
	});

	it('takes no focus and scrolls nowhere for a change nobody pressed for', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		tab.control('field-range').focus();
		await tab.app.vault.modify(tab.file(MINE), (await tab.text(MINE)).replace('40 paces', '60 paces'));
		await settled();
		expect(state(tab)).toBe('Not saved, a question needs your answer');
		expect(document.activeElement).toBe(tab.control('field-range'));
		expect(seen).toEqual([]);
	});

	it('says aloud what a Discard dropped, and once that the device keeps nothing', async () => {
		const tab = await version({});
		tab.type('field-range', '45 paces');
		await tab.press('Discard');
		expect(await live(tab)).toBe('Discarded what you typed in Tide step, the long way.');
		tab.app.saveLocalStorage = () => {
			throw new Error('QuotaExceededError');
		};
		tab.type('field-range', '46 paces');
		tab.plugin.compendiumDrafts.flush();
		expect(await live(tab)).toBe('Not saved, and lost if Obsidian closes: there is no room left on this device.');
		tab.el.querySelector('[aria-live]')?.setText('');
		tab.type('field-range', '47 paces');
		tab.plugin.compendiumDrafts.flush();
		expect(await live(tab)).toBe('');
	});

	it('previews long text, following it', async () => {
		const tab = await version({});
		await tab.press('Preview Text');
		const shown = tab.field('field-text').querySelector<HTMLElement>('.sheetsmith-compendium-editor-preview');
		expect(shown?.hidden).toBe(false);
		expect(shown?.textContent).toContain('You step into any water you can see');
	});

	it('previews it safe, says what changed, follows it, and saves what was typed', async () => {
		const rendered = vi.spyOn(MarkdownRenderer, 'render');
		const tab = await version({});
		await tab.press('Preview Text');
		const notes = (): (string | null)[] =>
			Array.from(tab.field('field-text').querySelectorAll('.sheetsmith-compendium-said li')).map((one) => one.textContent);
		expect(notes()).toEqual([]);
		tab.type('field-text', STRAY_TEXT);
		await new Promise((resolve) => window.setTimeout(resolve, 350));
		await settled();
		expect(rendered.mock.calls.at(-1)?.[1]).toBe(STRAY_TEXT_SAFE);
		expect(notes()).toEqual(STRAY_NOTES);
		await tab.press('Save');
		const book = JSON.parse(await tab.text(MINE)) as { entries: { id: string; fields: Loose }[] };
		expect(book.entries.find(({ id }) => id === 'long-tide-step')?.fields.text).toBe(STRAY_TEXT);
	});

	it('draws an entry to read safe, with what changed over it', async () => {
		const rendered = vi.spyOn(MarkdownRenderer, 'render');
		const core = { ...CORE_RULES, entries: CORE_RULES.entries.map((one) => (one.id === 'ember-lash' ? { ...one, fields: { ...one.fields, text: STRAY_TEXT } } : one)) };
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'core-rules.json': core } });
		const before = await tab.text('core-rules.json');
		await tab.open({ entry: 'core-rules/ember-lash' });
		const drawn = rendered.mock.calls.map(([, markdown]) => markdown);
		expect(drawn).toContain(STRAY_TEXT_SAFE);
		expect(drawn).not.toContain(STRAY_TEXT);
		expect(Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-said li')).map((one) => one.textContent)).toEqual(STRAY_NOTES);
		expect(await tab.text('core-rules.json')).toBe(before);
	});

	it('says aloud that it saved', async () => {
		const tab = await version({});
		const live = (): string => tab.el.querySelector('[aria-live]')?.textContent ?? '';
		tab.type('field-range', '45 paces');
		await tab.press('Save');
		await new Promise((resolve) => window.setTimeout(resolve, 60));
		expect(live()).toBe('Saved in homebrew/my-table.json');
	});

	it('keeps the caret where the form is drawn again', async () => {
		const tab = await version({});
		tab.type('field-text', 'You step in.');
		const box = tab.control('field-text') as HTMLTextAreaElement;
		box.setSelectionRange(4, 4);
		await tab.app.vault.modify(
			tab.file('system.json'),
			JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: EMBERFALL_SYSTEM.kinds.map((kind) => ({ ...kind, name: `${kind.name}!` })) }),
		);
		await settled();
		const now = tab.control('field-text') as HTMLTextAreaElement;
		expect(now).not.toBe(box);
		expect(document.activeElement).toBe(now);
		expect(now.selectionStart).toBe(4);
	});
});

describe('the Book menu, on a device without the marks', () => {
	const book = (id: string, name: string): Loose => ({ book: { id, name }, entries: [] });
	const FILES = {
		...EMBERFALL_FILES,
		'homebrew/first.json': book('homebrew', 'Homebrew'),
		'Homebrew/second.json': book('homebrew-2', 'homebrew'),
		// On both sides, so it is no hint.
		'homebrew/split.json': book('split', 'Split'),
		'split-more.json': book('split', 'Split'),
	};
	const choices = (tab: EditorTab): (string | null)[] => Array.from(bookMenu(tab).options).map((one) => one.textContent);
	const face = (tab: EditorTab): string | null | undefined => tab.field('book').querySelector('.sheetsmith-select-face')?.textContent;
	const choose = async (tab: EditorTab, words: string): Promise<void> => {
		const option = Array.from(bookMenu(tab).options).find((one) => one.textContent === words);
		tab.type('book', option?.value ?? words);
		await settled();
	};
	const start = async (own: readonly string[], files: Loose = FILES): Promise<EditorTab> => {
		const tab = await openEditorTab({ files, own });
		await tab.open({ write: { kind: 'spell', name: 'Fog walk' } });
		return tab;
	};

	it('offers each book whose every file is in a homebrew folder, after a new one, and says the id of two of one name', async () => {
		const tab = await start([]);
		expect(choices(tab)).toEqual([
			'New book…',
			'Allow editing Homebrew (homebrew)…',
			'Allow editing My table…',
			'Allow editing homebrew (homebrew-2)…',
		]);
	});

	it('says the id beside a book of that name that may be edited too, and offers none where every one is', async () => {
		const some = await start(['emberfall/homebrew']);
		expect(choices(some)).toEqual(['Homebrew (homebrew)', 'New book…', 'Allow editing My table…', 'Allow editing homebrew (homebrew-2)…']);
		const all = await start(['emberfall/my-table'], EMBERFALL_FILES);
		expect(choices(all)).toEqual(['My table', 'New book…']);
	});

	it('asks, and on yes lets the book be changed and puts the entry in it, with what was typed', async () => {
		const tab = await start([]);
		tab.type('field-range', 'Far');
		bookMenu(tab);
		tab.type('book-name', 'Night book');
		const before = await tab.text(MINE);
		const writes = countWrites(tab.app);
		await choose(tab, 'Allow editing My table…');
		// Not chosen until the question is answered.
		expect(document.querySelector('.modal')?.textContent).toContain('Allow editing My table? Saving an entry, a kind, a field or a variable then changes its file.');
		expect([tab.control('book').value, face(tab), tab.control('book-name').value]).toEqual(['', 'New book…', 'Night book']);
		expect(tab.plugin.settings.ownBooks).toEqual([]);

		await answer('Allow editing');
		expect(tab.plugin.settings.ownBooks).toEqual(['emberfall/my-table']);
		expect(face(tab)).toBe('My table');
		expect(savesTo(tab)).toBe(`Saves to My table (${MINE})`);
		expect([tab.control('name').value, tab.control('field-range').value]).toEqual(['Fog walk', 'Far']);
		expect(document.activeElement).toBe(tab.control('book'));
		expect(writes).toEqual([]);
		expect(await tab.text(MINE)).toBe(before);

		await tab.press('Save');
		expect(JSON.parse(await tab.text(MINE))).toMatchObject({ entries: [{}, {}, { id: 'fog-walk', name: 'Fog walk', fields: { range: 'Far' } }] });
	});

	it('is as it was after Cancel, a typed name of a new book included', async () => {
		const tab = await start([]);
		tab.type('field-range', 'Far');
		bookMenu(tab);
		tab.type('book-name', 'Night book');
		const held = tab.plugin.compendiumDrafts.of('emberfall');
		const writes = countWrites(tab.app);
		await choose(tab, 'Allow editing My table…');
		await answer('Cancel');
		expect(tab.plugin.settings.ownBooks).toEqual([]);
		expect([face(tab), tab.control('book-name').value, tab.control('field-range').value]).toEqual(['New book…', 'Night book', 'Far']);
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual(held);
		expect(document.activeElement).toBe(tab.control('book'));
		expect(writes).toEqual([]);
	});

	it('follows an answer given elsewhere', async () => {
		const tab = await start([]);
		await tab.plugin.ownBooks.mark('emberfall', 'my-table');
		await settled();
		expect(choices(tab)).toContain('My table');
		expect(choices(tab)).not.toContain('Allow editing My table…');
	});
});

it('opens where it is saved where its book is what refused it, with focus on why', async () => {
	const tab = await openEditorTab();
	await tab.press('New spell');
	tab.type('name', 'Fog');
	expect(tab.has('Change')).toBe(true);
	await tab.app.vault.modify(tab.file(MINE), '{');
	await tab.press('Save');
	expect(document.activeElement?.classList).toContain('sheetsmith-compendium-editor-message');
	expect(document.activeElement?.textContent).toMatch(/^Not saved\. .*is not valid JSON/);
	expect(tab.has('Change')).toBe(false);
	expect(tab.control('book').tagName).toBe('SELECT');
});

describe('a refused save of a new entry', () => {
	const NO = 'homebrew/no.json';
	const refusal = (tab: EditorTab): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-messages')?.textContent;

	it('says no more of a book that cannot take it once another is chosen', async () => {
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, [NO]: { book: { id: 'no', name: 'No list' }, entries: [] } },
			own: ['emberfall/my-table', 'emberfall/no'],
		});
		await tab.press('New spell');
		tab.type('name', 'Fog');
		tab.type('book', bookKeyOf(tab, 'No list'));
		await settled();
		await tab.app.vault.modify(tab.file(NO), JSON.stringify({ book: { id: 'no', name: 'No list' }, entries: {} }));
		await settled();
		await tab.press('Save');
		expect(refusal(tab)).toMatch(/^Not saved\. .*"entries" list/);
		expect(tab.has('Change')).toBe(false);
		tab.type('book', bookKeyOf(tab, 'My table'));
		await settled();
		expect(savesTo(tab)).toBe(`Saves to My table (${MINE})`);
		expect(refusal(tab)).toBe('');
		await tab.press('Save');
		expect(await tab.text(MINE)).toContain('"Fog"');
	});

	it('leaves the book closed where its kind is what is gone, and says so whatever book is chosen', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Fog');
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: EMBERFALL_SYSTEM.kinds.filter(({ id }) => id !== 'spell') }));
		await tab.press('Save');
		const said = refusal(tab);
		expect(said).toMatch(/^Not saved\. /);
		expect(tab.has('Change')).toBe(true);
		bookMenu(tab);
		tab.type('book', '');
		await settled();
		expect(savesTo(tab)).toMatch(/^Saves to a new book/);
		expect(refusal(tab)).toBe(said);
	});

	it('opens the menu for a book that lost its mark, with focus on why', async () => {
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, [NO]: { book: { id: 'no', name: 'No list' }, entries: [] } },
			own: ['emberfall/my-table', 'emberfall/no'],
		});
		await tab.press('New spell');
		tab.type('name', 'Fog');
		expect(tab.has('Change')).toBe(true);
		expect(savesTo(tab)).toBe(`Saves to No list (${NO})`);
		await tab.plugin.ownBooks.takeBack('emberfall', 'no');
		await settled();
		await tab.press('Save');
		expect(refusal(tab)).toMatch(/^Not saved\. .* is read-only, so it is not changed\./);
		expect([tab.has('Change'), document.activeElement?.textContent]).toEqual([false, refusal(tab)]);
		tab.type('book', bookKeyOf(tab, 'My table'));
		await settled();
		expect(refusal(tab)).toBe('');
	});

	it('leaves the book closed where the game\'s folder is what is gone', async () => {
		const tab = await openEditorTab();
		await tab.press('New spell');
		tab.type('name', 'Fog');
		// Gone, and the tab has not heard of it yet: once it has, it shows no form.
		tab.plugin.compendiums.openAt = () => Promise.resolve(null);
		await tab.press('Save');
		const said = refusal(tab);
		expect(said).toMatch(/^Not saved\. No compendium called "emberfall"/);
		expect([tab.has('Change'), document.activeElement?.textContent]).toEqual([true, said]);
		tab.page().querySelector<HTMLElement>('[data-key="change-book"]')?.click();
		tab.type('book', '');
		expect(refusal(tab)).toBe(said);
	});
});

describe('an entry that is read-only', () => {
	/** The line under its name, what **Details** says over the id, and its first button after the way back. */
	const says = (tab: EditorTab): readonly unknown[] => [
		tab.page().querySelector('.sheetsmith-compendium-editor-book-line')?.textContent,
		tab.page().querySelector('.sheetsmith-compendium-editor-details .sheetsmith-compendium-editor-about')?.firstChild?.textContent,
		tab.page().querySelector('button:not([data-key="back"])')?.textContent,
		tab.page().querySelectorAll('.mod-cta, .sheetsmith-compendium-editor-read-only').length,
	];

	it('says of a book in a homebrew folder that it may be the user\'s own, and offers a copy first', async () => {
		const tab = await openEditorTab({ own: [] });
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(says(tab)).toEqual([
			'Spell · My table · Read-only',
			'Allow editing if My table is your book. If it is not, your own copy of this entry is offered in its place when you pick.',
			'Edit a copy',
			0,
		]);
	});

	it('says of any other that a newer copy would replace what is written, and offers a copy first', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'core-rules/ember-lash' });
		expect(says(tab)).toEqual([
			'Spell · Core rules · Read-only',
			'Core rules is not changed here, since a newer copy of it would replace what you wrote. Your own copy is offered in its place when you pick.',
			'Edit a copy',
			0,
		]);
	});
});
