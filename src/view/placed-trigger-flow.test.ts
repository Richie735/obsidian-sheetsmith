// @vitest-environment happy-dom
/*
 * Reset triggers in a real sheet's header (`docs/features/placed-trigger-buttons.md`,
 * § Acceptance criteria, Header and Pressing): the `flame-kindling` action, the
 * menu it opens, when it is hidden, that More options never lists a trigger,
 * and what choosing one does — one confirmation, one write on **Apply**, and a
 * reset reaching any tab.
 *
 * Through a real `SheetView` on a note (`test/sheet-on-note.ts`), so what is
 * asserted is the DOM the view drew, the menu it opened, and the text it would
 * save. The menu's own shape is `trigger-menu.test.ts`'s; compare's hiding is
 * `snapshot-compare.test.ts`'s, since that file owns entering one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Menu, Notice, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import {
	chooseTrigger,
	note,
	openTriggerMenu,
	settle,
	sheetOn,
	triggerAction,
	triggerActionShown,
	triggerItem,
} from '../test/sheet-on-note';
import { SheetView } from './sheet-view';

const at = (col: number, row: number, width = 3, height = 1) => ({ col, row, width, height });

const POOL = {
	id: 'hp',
	type: 'pool',
	label: 'Hit points',
	position: at(1, 1),
	max: 10,
	reset: [{ trigger: 'Long rest', action: 'full' }],
};

const TRACK = {
	id: 'stress',
	type: 'track',
	label: 'Stress',
	position: at(1, 2),
	count: 9,
	reset: [{ trigger: 'Short rest', action: 'empty' }],
};

const TRIGGERS = { triggers: ['Long rest', 'Short rest', 'Unbound'] };

const NOTE = note(['Hit points', '```sheet\ncurrent: 4\n```\n'], ['Stress', '```sheet\nvalue: 5\n```\n']);

const modals = () => document.body.querySelectorAll('.modal-container');
const apply = () => document.body.querySelector<HTMLButtonElement>('.modal-container .mod-warning')!;
const confirmationText = () => document.body.querySelector('.modal-container')?.textContent ?? '';

const appOf = (view: SheetView): App => (view as unknown as { app: App }).app;

/** The layout file `sheetOn` wrote, narrowed rather than cast. */
function layoutFile(view: SheetView): TFile {
	const file = appOf(view).vault.getFileByPath(`${LAYOUT_FOLDER}/L.json`);
	if (!(file instanceof TFile)) throw new Error('no layout file');
	return file;
}

/** Rewrite the layout file and re-render, as a save in the layout editor does. */
async function rewriteLayout(view: SheetView, text: string): Promise<void> {
	await appOf(view).vault.modify(layoutFile(view), text);
	view.refresh();
	await settle();
}

/** The layout `sheetOn` wrote, with `edit` applied to its parsed form. */
async function editLayout(view: SheetView, edit: (layout: Record<string, unknown>) => void): Promise<void> {
	const layout = JSON.parse(await appOf(view).vault.read(layoutFile(view))) as Record<string, unknown>;
	edit(layout);
	await rewriteLayout(view, JSON.stringify(layout));
}

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});

afterEach(() => {
	Menu.open?.hide();
	document.body.replaceChildren();
});

describe('the header action', () => {
	it('sits first among the actions, named Reset triggers, and opens a menu of every trigger in order', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		const actions = view.containerEl.querySelectorAll<HTMLElement>('.view-action');
		const first = actions[0];
		expect(first).toBe(triggerAction(view));
		expect(first?.getAttribute('aria-label')).toBe('Reset triggers');
		expect(first?.getAttribute('aria-haspopup')).toBe('menu');
		expect(triggerActionShown(view)).toBe(true);

		const items = openTriggerMenu(view);
		expect(Menu.open?.dom.classList.contains('mod-no-icon')).toBe(true);
		expect(Menu.open?.useNativeMenu).toBe(false);
		expect(items.map((item) => item.querySelector('.sheetsmith-trigger-name')?.textContent ?? item.textContent)).toEqual([
			'Long rest',
			'Short rest',
			'Unbound',
		]);
	});

	it('opens the menu under the icon, ending at its right edge as More options does', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		const action = triggerAction(view)!;
		vi.spyOn(action, 'getBoundingClientRect').mockReturnValue(
			{ left: 900, right: 926, top: 8, bottom: 34, width: 26, height: 26, x: 900, y: 8 } as DOMRect,
		);
		const shown = vi.spyOn(Menu.prototype, 'showAtPosition');
		openTriggerMenu(view);
		expect(shown).toHaveBeenCalledWith({ x: 900, y: 34, width: 26, overlap: true, left: true });
		shown.mockRestore();
	});

	it('lists an unbound trigger selectable, and choosing it says why and changes nothing', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		const before = view.getViewData();
		const writes = vi.spyOn(view as unknown as { applyEdits: () => void }, 'applyEdits');
		openTriggerMenu(view);
		const unbound = triggerItem('Unbound')!;
		expect(unbound.classList.contains('is-disabled')).toBe(false);
		expect(unbound.querySelector('.sheetsmith-trigger-reason')?.textContent).toBe(
			'Nothing on this sheet resets on Unbound.',
		);
		unbound.click();
		await settle();
		// The reason as a notice, and nothing else: no confirmation, no write.
		expect(Notice.messages).toEqual(['Nothing on this sheet resets on Unbound.']);
		expect(modals()).toHaveLength(0);
		expect(writes).not.toHaveBeenCalled();
		expect(view.getViewData()).toBe(before);
	});

	it('is hidden on a layout declaring no triggers, and shown once an edit declares a first one', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE);
		expect(triggerAction(view)).not.toBeNull();
		expect(triggerActionShown(view)).toBe(false);
		await editLayout(view, (layout) => {
			layout.triggers = ['Long rest'];
		});
		expect(triggerActionShown(view)).toBe(true);
	});

	it('is hidden while the layout is missing or unparseable', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		expect(triggerActionShown(view)).toBe(true);
		await rewriteLayout(view, '{ not json');
		expect(triggerActionShown(view)).toBe(false);
		await rewriteLayout(view, JSON.stringify({ name: 'L', components: [POOL, TRACK], ...TRIGGERS }));
		expect(triggerActionShown(view)).toBe(true);
		await appOf(view).vault.delete(layoutFile(view));
		view.refresh();
		await settle();
		expect(triggerActionShown(view)).toBe(false);
	});

	it('leaves More options without any trigger, on a layout declaring them', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		for (const source of ['more-options', 'tab-header']) {
			const menu = new Menu();
			view.onPaneMenu(menu as never, source);
			const titles = menu.items.map((item) => item.dom.textContent ?? '');
			for (const name of [...TRIGGERS.triggers, 'Reset triggers']) {
				expect(titles.some((title) => title.includes(name))).toBe(false);
			}
		}
	});
});

describe('choosing a trigger', () => {
	it('confirms what it resets and writes the plan, as a press always has', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		chooseTrigger(view, 'Long rest');
		expect(confirmationText()).toContain('Hit points');
		expect(confirmationText()).not.toContain('Stress');
		apply().click();
		await settle();
		const text = view.getViewData();
		expect(text).toContain('## Hit points\n```sheet\ncurrent: 10\n```');
		// Stress binds to another trigger and is left as it was.
		expect(text).toContain('## Stress\n```sheet\nvalue: 5\n```');
	});

	it('opens one confirmation however often one is chosen while one is open', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		openTriggerMenu(view);
		const item = triggerItem('Long rest')!;
		item.click();
		// The same item again, after its menu has gone.
		item.click();
		expect(modals()).toHaveLength(1);
		// Nor does the menu, opened again, open a second one beside it.
		chooseTrigger(view, 'Long rest');
		chooseTrigger(view, 'Short rest');
		expect(modals()).toHaveLength(1);
	});

	it('writes once and offers one undo when Apply is pressed twice in one task', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		// The plan's edits are values, so a second run would write the same text
		// and offer nothing: the write itself is what is counted.
		const writes = vi.spyOn(view as unknown as { applyEdits: () => void }, 'applyEdits');
		chooseTrigger(view, 'Long rest');
		const button = apply();
		button.click();
		button.click();
		await settle();
		expect(writes).toHaveBeenCalledTimes(1);
		expect(view.getViewData()).toContain('current: 10');
		expect(Notice.instances).toHaveLength(1);
	});

	it('opens a confirmation again once the first has gone', async () => {
		const { view } = await sheetOn([POOL, TRACK], NOTE, TRIGGERS);
		chooseTrigger(view, 'Long rest');
		document.body.querySelector<HTMLButtonElement>('.modal-container button:not(.mod-warning)')!.click();
		expect(modals()).toHaveLength(0);
		chooseTrigger(view, 'Long rest');
		expect(modals()).toHaveLength(1);
	});

	it('resets a component on a tab nobody opened and one at the top level', async () => {
		const coin = {
			id: 'coin',
			type: 'track',
			label: 'Coin',
			position: at(1, 1),
			count: 4,
			reset: [{ trigger: 'Downtime', action: 'empty' }],
		};
		const pages = {
			id: 'pages',
			type: 'tab-set',
			label: 'Pages',
			position: at(1, 4, 6, 2),
			children: [
				{ id: 'tab_main', type: 'group', label: 'Main', position: at(1, 1, 6, 1), children: [] },
				// Coin on the second tab, which nobody has opened.
				{ id: 'tab_downtime', type: 'group', label: 'Downtime', position: at(1, 1, 6, 1), children: [coin] },
			],
		};
		const pool = { ...POOL, reset: [{ trigger: 'Downtime', action: 'full' }] };
		const { view } = await sheetOn(
			[pool, TRACK, pages],
			note(
				['Hit points', '```sheet\ncurrent: 4\n```\n'],
				['Stress', '```sheet\nvalue: 5\n```\n'],
				['Coin', '```sheet\nvalue: 2\n```\n'],
			),
			{ triggers: ['Downtime', 'Short rest'] },
		);
		const writes = vi.spyOn(view as unknown as { applyEdits: () => void }, 'applyEdits');
		chooseTrigger(view, 'Downtime');
		expect(confirmationText()).toContain('Coin');
		expect(confirmationText()).toContain('Hit points');
		apply().click();
		await settle();
		expect(writes).toHaveBeenCalledTimes(1);
		const text = view.getViewData();
		expect(text).toContain('## Coin\n```sheet\nvalue: 0\n```');
		expect(text).toContain('current: 10');
	});
});
