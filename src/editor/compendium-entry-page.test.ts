// @vitest-environment happy-dom
// What an entry's page and its form show, and in what order (docs/features/compendium-editor-layout.md, **A read-only entry's page**).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countWrites, EditorTab, answer, heard, offers, openEditorTab, pick } from '../test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { settled } from '../test/emberfall-vault';
import { WHOLE } from './compendium-page';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';
const CORE = 'core-rules.json';

/** A kind that mixes short fields and long ones. */
const FERRY = {
	id: 'ferry',
	name: 'Ferry',
	fields: [
		{ id: 'log', name: 'Log', type: 'prose' },
		{ id: 'crew', name: 'Crew', type: 'number' },
		{ id: 'terms', name: 'Terms', type: 'text' },
		{ id: 'after', name: 'Afterwards', type: 'prose' },
		{ id: 'stops', name: 'Stops', type: 'list' },
		{ id: 'night', name: 'By night', type: 'toggle' },
	],
};
/** One whose fields are all long. */
const TALE = { id: 'tale', name: 'Tale', fields: [{ id: 'told', name: 'Told', type: 'prose' }] };
const TERMS = 'Paid in rope on the first dry morning, unless somebody has whistled on deck, in which case nobody is paid.';
const FULL = { log: 'It left.', crew: 4, terms: TERMS, after: 'It came back.', stops: ['Quay', 'Bar'], night: false };
const MODIFIERS = [{ change: 'armor += 2 as ward', applies: 'while on' }];

/** The entry `one` of Core rules, or of `book`, open. */
async function entry(kind: string, fields: Loose, more: Loose = {}, book = CORE, own: readonly string[] = []): Promise<EditorTab> {
	const { book: about } = book === CORE ? CORE_RULES : MY_TABLE;
	const tab = await openEditorTab({
		files: {
			...EMBERFALL_FILES,
			'system.json': { ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, FERRY, TALE] },
			[book]: { book: about, entries: [{ id: 'one', kind, name: 'The slow one', fields, ...more }] },
		},
		own,
	});
	await tab.open({ entry: `${about.id}/one` });
	return tab;
}

const all = (tab: EditorTab, selector: string): HTMLElement[] => Array.from(tab.page().querySelectorAll<HTMLElement>(selector));
const part = (tab: EditorTab, name: string): HTMLElement => {
	const [found] = all(tab, `.sheetsmith-compendium-editor-${name}`);
	if (found === undefined) throw new Error(`no ${name}`);
	return found;
};
const details = (tab: EditorTab): HTMLDetailsElement => part(tab, 'details') as HTMLDetailsElement;

/** The parts of the page from its top to **Details**, by class or element, with what each is under. */
const parts = (tab: EditorTab): string[] =>
	Array.from(tab.page().children, (one) => (one.classList[0] ?? one.tagName).replace('sheetsmith-compendium-editor-', ''));

/** The line, what is beside the name, what is over the fields and what **Details** holds. */
function state(tab: EditorTab): Loose {
	const at = part(tab, 'over-entry');
	return {
		line: part(tab, 'book-line').textContent,
		beside: Array.from(at.querySelectorAll('button'), (one) => one.getAttribute('aria-label') ?? one.textContent),
		above: all(tab, ':scope > .sheetsmith-compendium-editor-message, :scope > .sheetsmith-compendium-editor-note').map((one) => one.textContent),
		details: Array.from(part(tab, 'about').children, (one) => one.textContent),
	};
}

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe('the head of a read-only entry', () => {
	it('is the way back, the name, a copy, [...] and the line with its lock before Read-only', async () => {
		const tab = await entry('ferry', FULL);
		expect(parts(tab)).toEqual(['head', 'over', 'facts', 'details']);
		expect(Array.from(part(tab, 'head').children, (one) => (one as HTMLElement).dataset.key)).toEqual(['back']);
		expect(Array.from(part(tab, 'over').children, (one) => one.tagName)).toEqual(['H3', 'DIV', 'DIV']);
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		const line = part(tab, 'book-line');
		expect(heard(line)).toBe('Ferry · Core rules · Read-only');
		const locked = line.querySelector('.sheetsmith-compendium-editor-locked');
		expect([locked?.firstElementChild?.getAttribute('aria-hidden'), locked?.lastElementChild?.textContent]).toEqual(['true', 'Read-only']);
		expect(all(tab, '.sheetsmith-compendium-editor-read-only, .mod-cta')).toEqual([]);
	});

	it('is as wide as the pane, which the form that takes its place is not', async () => {
		const tab = await entry('ferry', FULL);
		const wide = (): boolean => tab.page().classList.contains(WHOLE);
		expect(wide()).toBe(true);
		await tab.press('Edit a copy');
		expect([tab.page().querySelector('form, [data-field]') !== null, wide()]).toEqual([true, false]);
	});

	it('offers Allow editing alone in [...], which asks, and writes nothing', async () => {
		const tab = await entry('ferry', FULL);
		const writes = countWrites(tab.app);
		expect(await offers(tab, 'entry-more')).toEqual(['Allow editing']);
		await pick(tab, 'entry-more', 'Allow editing');
		await answer('Cancel');
		expect((document.activeElement as HTMLElement).dataset.key).toBe('entry-more');
		expect(tab.has('Save')).toBe(false);
		await pick(tab, 'entry-more', 'Allow editing');
		await answer('Allow editing');
		expect(tab.has('Save')).toBe(true);
		expect(document.activeElement).toBe(tab.page().querySelector('h3'));
		expect(writes).toEqual([]);
	});
});

describe('each state of a read-only entry', () => {
	const NEWER = 'Core rules is not changed here, since a newer copy of it would replace what you wrote. Your own copy is offered in its place when you pick.';
	const HOMEBREW = 'Allow editing if My table is your book. If it is not, your own copy of this entry is offered in its place when you pick.';
	const COPY = { id: 'ours', kind: 'spell', name: 'Our lash', replaces: 'core-rules/ember-lash' };
	const spell = async (tie: string, files: Loose = {}, own: readonly string[] = ['emberfall/my-table']): Promise<EditorTab> => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, ...files }, own });
		await tab.open({ entry: tie });
		return tab;
	};

	it('is a book that may not be edited', async () => {
		expect(state(await spell('core-rules/lantern-ward', { 'core-revised.json': { book: { id: 'core-revised', name: 'Core rules, revised' }, entries: [] } }))).toEqual({
			line: 'Spell · Core rules · Read-only',
			beside: ['Edit a copy', 'More options for Lantern ward'],
			above: [],
			details: [NEWER, 'Spell in Core rules, as core-rules/lantern-ward'],
		});
	});

	it('is the same in a homebrew folder, but for its sentence', async () => {
		expect(state(await spell('my-table/salt-oath', {}, []))).toMatchObject({
			beside: ['Edit a copy', expect.stringContaining('More options for ')],
			above: [],
			details: [HOMEBREW, expect.stringContaining('My table, as my-table/salt-oath')],
		});
	});

	it('is one with a saved copy of the user\'s', async () => {
		const files = { 'core-revised.json': { book: { id: 'core-revised', name: 'Core rules, revised' }, entries: [] }, [MINE]: { ...MY_TABLE, entries: [COPY] } };
		expect(state(await spell('core-rules/ember-lash', files))).toEqual({
			line: 'Spell · Core rules · Read-only',
			beside: ['Open my copy', 'More options for Ember lash'],
			above: ['Replaced by Our lash (My table)'],
			details: [NEWER, 'Spell in Core rules, as core-rules/ember-lash'],
		});
	});

	it('is one whose copy is not saved, which Edit a copy opens again', async () => {
		const tab = await spell('core-rules/tide-step', { 'core-revised.json': { book: { id: 'core-revised', name: 'Core rules, revised' }, entries: [] }, [MINE]: { ...MY_TABLE, entries: [] } });
		await tab.press('Edit a copy');
		tab.type('field-range', '99 paces');
		await tab.open({ entry: 'core-rules/tide-step' });
		expect(state(tab)).toMatchObject({ beside: ['Edit a copy', 'More options for Tide step'], above: [] });
		await tab.press('Edit a copy');
		expect(tab.control('field-range').value).toBe('99 paces');
	});

	it('is one that another book replaces', async () => {
		expect(state(await spell('core-rules/ember-lash'))).toMatchObject({
			beside: ['Edit a copy', 'More options for Ember lash'],
			above: ['Replaced by Cinder lash (Core rules, revised)'],
		});
	});

	it('is one of a book that may be edited, whose file cannot be read', async () => {
		const tab = await openEditorTab();
		vi.spyOn(tab.app.vault, 'read').mockRejectedValue(new Error('EACCES'));
		vi.spyOn(tab.app.vault, 'readBinary').mockRejectedValue(new Error('EACCES'));
		await tab.open({ entry: 'my-table/long-tide-step' });
		expect(state(tab)).toEqual({
			line: 'Spell · My table',
			beside: [],
			above: [expect.stringContaining('homebrew/my-table.json could not be read: EACCES.')],
			details: ['Spell in My table, as my-table/long-tide-step'],
		});
	});
});

describe('the fields of a read-only entry', () => {
	/** Its short fields, and each part under them as its heading and its text. A heading that is only heard is in brackets. */
	const fields = (tab: EditorTab): unknown[] => [
		all(tab, '.sheetsmith-compendium-editor-short > div').map((one) => [one.querySelector('dt')?.textContent, one.querySelector('dd')?.textContent]),
		all(tab, '.sheetsmith-compendium-editor-text').map((one) => {
			const heading = one.querySelector('h4');
			return heading?.classList.contains('sheetsmith-sr-only') === true ? `(${heading.textContent})` : heading?.textContent;
		}),
	];

	it('are the short ones and then the long ones, each in the order of the kind', async () => {
		expect(fields(await entry('ferry', FULL, { modifiers: MODIFIERS }))).toEqual([
			[['Crew', '4'], ['Terms', TERMS], ['Stops', 'Quay, Bar'], ['By night', 'No']],
			['(Log)', 'Afterwards', 'Modifiers'],
		]);
	});

	it('have a heading in sight on every long text but the first of the kind, also where that is empty', async () => {
		const { log, ...rest } = FULL;
		expect(log).not.toBe('');
		expect(fields(await entry('ferry', rest))[1]).toEqual(['Afterwards']);
	});

	it('are not there without a value, or with one of the wrong type', async () => {
		expect(fields(await entry('ferry', { crew: 'many', terms: 'None.' }))).toEqual([[['Terms', 'None.']], []]);
	});

	it('are ruled off as what there is needs', async () => {
		// A rule over what holds them, always. One under the short ones, where something is under those.
		const ruled = (tab: EditorTab): unknown[] => {
			const facts = part(tab, 'facts');
			const short = facts.querySelector('.sheetsmith-compendium-editor-short');
			return [facts.nextElementSibling === details(tab), short !== null, short?.nextElementSibling != null];
		};
		expect(ruled(await entry('ferry', FULL))).toEqual([true, true, true]);
		document.body.replaceChildren();
		expect(ruled(await entry('tale', { told: 'Once.' }))).toEqual([true, false, false]);
		document.body.replaceChildren();
		expect(ruled(await entry('ferry', { crew: 2 }))).toEqual([true, true, false]);
		document.body.replaceChildren();
		expect(ruled(await entry('ferry', { crew: 2 }, { modifiers: MODIFIERS }))).toEqual([true, true, true]);
		document.body.replaceChildren();
		const none = await entry('tale', {});
		expect(ruled(none)).toEqual([true, false, false]);
		expect(part(none, 'facts').childElementCount).toBe(0);
	});
});

describe('Details', () => {
	/** Its file changes elsewhere. */
	const changed = async (tab: EditorTab, path: string): Promise<void> => {
		const held = JSON.parse(await tab.text(path)) as { entries: Loose[] };
		await tab.app.vault.modify(tab.file(path), JSON.stringify({ ...held, entries: [...held.entries, { id: 'two', kind: 'tale', name: 'Two' }] }));
		await settled();
	};

	it('is closed and last on the page, and stays open with its focus where the files change under it', async () => {
		const tab = await entry('ferry', FULL);
		expect([details(tab).open, tab.page().lastElementChild === details(tab)]).toEqual([false, true]);
		const before = details(tab);
		before.open = true;
		before.querySelector('summary')?.focus();
		await changed(tab, CORE);
		expect(details(tab)).not.toBe(before);
		expect([details(tab).open, document.activeElement === details(tab).querySelector('summary')]).toEqual([true, true]);
		details(tab).querySelector<HTMLElement>('code')?.focus();
		await changed(tab, MINE);
		expect(document.activeElement).toBe(details(tab).querySelector('code'));
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.open({ entry: 'core-rules/one' });
		expect(details(tab).open).toBe(false);
	});

	it('is before Delete on a form, stays open where that is drawn again, and is not on a new one', async () => {
		const tab = await entry('ferry', FULL, {}, MINE, ['emberfall/my-table']);
		expect(details(tab).nextElementSibling?.classList.contains('sheetsmith-compendium-editor-delete')).toBe(true);
		expect(details(tab).textContent).toBe('DetailsFerry in My table, as my-table/one');
		expect(details(tab).open).toBe(false);
		details(tab).open = true;
		details(tab).querySelector('summary')?.focus();
		await tab.app.vault.modify(tab.file('system.json'), JSON.stringify({ ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, { ...FERRY, name: 'Crossing' }] }));
		await settled();
		expect(details(tab).textContent).toBe('DetailsCrossing in My table, as my-table/one');
		expect([details(tab).open, document.activeElement === details(tab).querySelector('summary')]).toEqual([true, true]);
		await tab.open({ write: { kind: 'ferry', name: 'Another' } });
		expect(all(tab, 'details')).toEqual([]);
	});
});

describe('the form of an entry', () => {
	it('has its short fields side by side, then the long ones, every one of them', async () => {
		const tab = await entry('ferry', { terms: TERMS }, {}, MINE, ['emberfall/my-table']);
		const keys = (within: string): unknown[] => all(tab, `${within} > [data-field]`).map((one) => one.dataset.field);
		expect(keys('.sheetsmith-compendium-editor-side-by-side')).toEqual(['field-crew', 'field-terms', 'field-stops', 'field-night']);
		expect(keys(':scope')).toEqual(['name', 'field-log', 'field-after']);
		expect(all(tab, '[data-field]').map((one) => one.dataset.field).slice(0, 7)).toEqual(['name', 'field-crew', 'field-terms', 'field-stops', 'field-night', 'field-log', 'field-after']);
		// Each long text keeps its name in sight, the first too.
		expect(tab.field('field-log').querySelector('label')?.textContent).toBe('Log');
	});

	it('says what it replaces over the fields, and what is good to know after them', async () => {
		const tab = await entry('ferry', { ...FULL, mood: 'dark' }, { replaces: 'core-rules/gone' }, MINE, ['emberfall/my-table']);
		const order = Array.from(tab.page().children, (one) => {
			const [first = ''] = one.className.split(' ');
			return (one as HTMLElement).dataset.field ?? first.replace('sheetsmith-compendium-editor-', '');
		});
		expect(order).toEqual(['head', 'messages', 'name', 'about', 'side-by-side', 'field-log', 'field-after', 'section', 'about', 'note', 'details', 'delete']);
		const [over, after] = all(tab, ':scope > .sheetsmith-compendium-editor-about');
		expect(over?.textContent).toBe('core-rules/gone is not in Core rules any more. Stop replacing it');
		expect(after?.textContent).toBe('This entry also holds mood, which no field shows. Saving keeps it.');
	});

	it('ends in where it is saved, where it is new', async () => {
		const tab = await entry('ferry', FULL, {}, MINE, ['emberfall/my-table']);
		await tab.open({ write: { kind: 'ferry', name: '' } });
		expect(tab.page().lastElementChild?.classList.contains('sheetsmith-compendium-editor-saves-to')).toBe(true);
	});
});
