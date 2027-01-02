// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import { EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { EditorTab, modifierButton, openEditorTab } from '../test/compendium-editor-tab';
import { fakePlugin } from '../test/plugin';
import { drawListBox, drawTextBox, typedOver } from './compendium-text-field';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';
const BREAKS = { '\\n': '\n', '\\r\\n': '\r\n' };

afterEach(() => document.body.replaceChildren());

/** A key pressed and what a browser would do of it: a break where nothing refuses one. */
function pressEnter(box: HTMLTextAreaElement): void {
	const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
	if (!box.dispatchEvent(key)) return;
	const before = new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true });
	if (!box.dispatchEvent(before)) return;
	box.value += '\n';
	box.dispatchEvent(new Event('input', { bubbles: true }));
}

function paste(box: HTMLTextAreaElement, text: string): void {
	const before = new InputEvent('beforeinput', { inputType: 'insertFromPaste', bubbles: true, cancelable: true });
	if (!box.dispatchEvent(before)) return;
	box.value += text;
	box.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('a box', () => {
	it('adds no line on Enter, keeps a pasted one, and grows with it', () => {
		const said: string[] = [];
		const { el } = drawTextBox(document.body, 'Near', (value) => said.push(value));
		pressEnter(el);
		expect(el.value).toBe('Near');
		paste(el, '\nor far');
		expect(said).toEqual(['Near\nor far']);
		expect(el.parentElement?.dataset.text).toBe('Near\nor far');
	});

	it('refuses a phone\'s Enter that names no key', () => {
		const { el } = drawTextBox(document.body, 'Near', () => undefined);
		const before = new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true });
		expect(el.dispatchEvent(before)).toBe(false);
	});

	it('takes a line in long text and in a list', () => {
		const { el } = drawTextBox(document.body, 'Near', () => undefined, { lines: true });
		pressEnter(el);
		expect(el.value).toBe('Near\n');
	});

	it('hands back the line endings a value had, where it used one kind', () => {
		expect(typedOver('a\r\nb', 'a\nb')).toBe('a\r\nb');
		expect(typedOver('a\r\nb', 'a\nc')).toBe('a\r\nc');
		expect(typedOver('a\r\nb\nc', 'a\nb\nd')).toBe('a\nb\nd');
		expect(typedOver('a', 'a\nb')).toBe('a\nb');
	});
});

describe('a list', () => {
	it('is an item a line, or a box an item where one holds a break, with an empty one last', () => {
		const said: (readonly string[])[] = [];
		expect(drawListBox(document.body, ['a', 'b'], 'Paths', () => undefined).boxed).toBe(false);
		const into = document.body.createDiv();
		expect(drawListBox(into, ['a', 'b\nc'], 'Paths', (items) => said.push(items)).boxed).toBe(true);
		const boxes = (): HTMLTextAreaElement[] => Array.from(into.querySelectorAll('textarea'));
		expect(boxes().map(({ value }) => value)).toEqual(['a', 'b\nc', '']);
		expect(boxes().map((one) => one.getAttribute('aria-label'))).toEqual(['Paths, item 1', 'Paths, item 2', 'Paths, item 3']);
		paste(boxes()[2]!, 'd');
		expect(said.at(-1)).toEqual(['a', 'b\nc', 'd']);
		expect(boxes()).toHaveLength(4);
	});

	it('never changes over while someone types', () => {
		const into = document.body.createDiv();
		drawListBox(into, ['a\nb'], 'Paths', () => undefined);
		const [first] = Array.from(into.querySelectorAll('textarea'));
		first!.value = 'a';
		first!.dispatchEvent(new Event('input', { bubbles: true }));
		expect(into.querySelectorAll('textarea')).toHaveLength(2);
	});
});

describe('in the form', () => {
	const held = (end: string): Loose => ({
		id: 'fog',
		kind: 'spell',
		name: `Fog${end}walk`,
		fields: { range: `Near${end}or far`, casting: '1 action', paths: ['Ash', `Tide,${end}at dusk`] },
		modifiers: [{ change: `armor +=${end}2`, applies: 'always' }],
	});
	const files = (end: string): Readonly<Record<string, unknown>> => ({ ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries: [held(end)] } });
	const entry = async (tab: EditorTab): Promise<Loose> => (JSON.parse(await tab.text(MINE)) as { entries: Loose[] }).entries[0] ?? {};
	const boxes = (tab: EditorTab): HTMLTextAreaElement[] => Array.from(tab.field('field-paths').querySelectorAll('textarea'));

	for (const [how, end] of Object.entries(BREAKS)) {
		it(`shows each ${how} and writes none of them untouched`, async () => {
			const tab = await openEditorTab({ files: files(end) });
			await tab.open({ entry: 'my-table/fog' });
			expect(tab.control('name').value).toBe('Fog\nwalk');
			expect(tab.field('name').textContent).toContain('A name is one line. It is read as "Fog walk".');
			expect(tab.control('field-range').value).toBe('Near\nor far');
			expect(tab.field('field-range').textContent).toContain('This holds a line break.');
			expect(boxes(tab).map(({ value }) => value)).toEqual(['Ash', 'Tide,\nat dusk', '']);
			const before = await tab.text(MINE);
			tab.type('field-casting', '1 reaction');
			await tab.press('Save');
			expect(await tab.text(MINE)).toBe(before.replace('1 action', '1 reaction'));
		});

		it(`keeps ${how} in what is changed`, async () => {
			const tab = await openEditorTab({ files: files(end) });
			await tab.open({ entry: 'my-table/fog' });
			tab.type('field-range', 'Near\nor very far');
			const [first] = boxes(tab);
			first!.value = 'Ember';
			first!.dispatchEvent(new Event('input', { bubbles: true }));
			await tab.press('Save');
			expect((await entry(tab)).fields).toMatchObject({ range: `Near${end}or very far`, paths: ['Ember', `Tide,${end}at dusk`] });
		});

		it(`gives ${how} back equal from a draft, item for item`, async () => {
			const tab = await openEditorTab({ files: files(end) });
			await tab.open({ entry: 'my-table/fog' });
			tab.type('field-range', 'Near\nor very far');
			const [, second] = boxes(tab);
			second!.value = 'Tide,\nat dawn';
			second!.dispatchEvent(new Event('input', { bubbles: true }));
			tab.plugin.compendiumDrafts.flush();

			const plugin = fakePlugin(tab.app);
			plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(tab.app));
			const again = await openEditorTab({ app: tab.app, files: null, plugin });
			await again.open({ entry: 'my-table/fog' });
			expect(again.control('field-range').value).toBe('Near\nor very far');
			expect(boxes(again).map(({ value }) => value)).toEqual(['Ash', 'Tide,\nat dawn', '']);
			await again.press('Save');
			expect((await entry(again)).fields).toMatchObject({ range: `Near${end}or very far`, paths: ['Ash', `Tide,${end}at dawn`] });
		});
	}

	it.each(['armor +=\n2', 'armor += 2 +\nmight'])('shows the break of a modifier, wherever it is: %j', async (change) => {
		const fog = held('\n');
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries: [{ ...fog, modifiers: [{ change, applies: 'always' }] }] } },
		});
		await tab.open({ entry: 'my-table/fog' });
		modifierButton(tab, 0, 'turn').click();
		const row = tab.page().querySelector('.sheetsmith-compendium-editor-modifier');
		expect(Array.from(row?.querySelectorAll('textarea') ?? []).some(({ value }) => value.includes('\n'))).toBe(true);
		expect(row?.textContent).toContain('This holds a line break.');
	});

	it('drops an item whose box was emptied', async () => {
		const tab = await openEditorTab({ files: files('\n') });
		await tab.open({ entry: 'my-table/fog' });
		const [first] = boxes(tab);
		first!.value = '';
		first!.dispatchEvent(new Event('input', { bubbles: true }));
		await tab.press('Save');
		expect((await entry(tab)).fields).toMatchObject({ paths: ['Tide,\nat dusk'] });
	});

	it('refuses a changed name with a break, and puts it on one line when asked', async () => {
		const tab = await openEditorTab({ files: files('\n') });
		await tab.open({ entry: 'my-table/fog' });
		tab.type('name', 'Fog\nrun');
		const before = await tab.text(MINE);
		await tab.press('Save');
		expect(await tab.text(MINE)).toBe(before);
		expect(tab.field('name').textContent).toContain('Put the name on one line.');
		await tab.press('Put it on one line');
		expect(tab.control('name').value).toBe('Fog run');
		await tab.press('Save');
		expect((await entry(tab)).name).toBe('Fog run');
	});
});
