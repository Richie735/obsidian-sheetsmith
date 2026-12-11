// @vitest-environment happy-dom
import type { App as ObsidianApp, Scope as ObsidianScope } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type SheetsmithPlugin from '../main';
import { takeSnapshot } from '../snapshots';
import { App, Component, Notice, Scope, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin } from '../test/plugin-shell';
import { faceOf } from '../test/select-face';
import { openView, showFile } from '../test/workspace';
import { CompareHost, SheetCompare, SNAPSHOT_GONE } from './compare-session';
import { SheetView } from './sheet-view';

/*
 * One sheet's compare at its own boundary (`docs/features/snapshot-compare.md`):
 * what it registers, and through what, and what it does while off. Entering,
 * stepping, Hide marks, Esc and the snapshot's file events are driven through
 * the sheet view, where they are observable, in `snapshot-compare.test.ts`.
 *
 * Switching snapshots while comparing (`docs/features/snapshot-switcher.md`)
 * is here, driven through a real sheet view: the banner's switch, the window's
 * row, the one rule both follow, the kept select, and the two refusals.
 */

afterEach(() => {
	document.body.replaceChildren();
});

function host(app: App, overrides: Partial<CompareHost> = {}): CompareHost & { calls: string[] } {
	const calls: string[] = [];
	const contentEl = document.body.createDiv('sheetsmith-view');
	const scope = new Scope();
	return {
		calls,
		app: app as unknown as ObsidianApp,
		contentEl,
		scope: () => scope as unknown as ObsidianScope,
		path: () => 'Characters/Mira.md',
		character: () => null,
		flushSave: async () => {
			calls.push('flush');
		},
		renderSheet: async () => {
			calls.push('render');
		},
		paintHistory: (on) => calls.push(`history ${on}`),
		focusHistory: () => calls.push('focus history'),
		say: (sentence) => calls.push(`say ${sentence}`),
		...overrides,
	};
}

describe('SheetCompare', () => {
	it("registers every listener through the view it is handed, so the view's unload removes them", () => {
		const app = new App();
		const view = new Component();
		const registerEvent = vi.spyOn(view, 'registerEvent');
		const registerDomEvent = vi.spyOn(view, 'registerDomEvent');
		const on = host(app);
		new SheetCompare(on).register(view as never);

		// The compared snapshot's modify, delete and rename, and the stuck line's scroll.
		expect(registerEvent).toHaveBeenCalledTimes(3);
		expect(registerDomEvent).toHaveBeenCalledTimes(1);
		expect(registerDomEvent.mock.calls[0]?.[0]).toBe(on.contentEl);
		expect(registerDomEvent.mock.calls[0]?.[1]).toBe('scroll');
		expect(registerDomEvent.mock.calls[0]?.[3]).toEqual({ passive: true });
	});

	it('is off until entered: no file, and drawing or leaving does nothing', async () => {
		const on = host(new App());
		const compare = new SheetCompare(on);
		expect(compare.active).toBe(false);
		expect(compare.file).toBeNull();
		compare.draw({} as never);
		await compare.leave('view');
		expect(on.contentEl.childElementCount).toBe(0);
		expect(on.calls).toEqual([]);
	});

	it('refuses a snapshot it cannot read with its sentence, and enters nothing', async () => {
		const app = new App();
		const on = host(app);
		const compare = new SheetCompare(on);
		const file = await app.vault.create('Snapshot.md', '# Not a snapshot\n');
		const refused = await compare.enter(file as never);
		expect(refused).toBe('This snapshot holds no copy of its layout, so it cannot be compared.');
		expect(compare.active).toBe(false);
		// Refused before the pending edit is written or anything is painted.
		expect(on.calls).toEqual([]);
	});
});

describe('switching snapshots while comparing', () => {
	const AT = (row: number) => ({ col: 1, row, width: 6, height: 3 });
	const FROZEN = {
		name: 'L',
		components: [
			{ id: 'level', type: 'card', label: 'Level', position: AT(1) },
			{ id: 'speed', type: 'card', label: 'Speed', position: AT(4) },
			{ id: 'armor', type: 'card', label: 'Armor class', derived: '10 + level', position: AT(7) },
			{ id: 'hp', type: 'pool', label: 'Hit points', max: 'level * 8', position: AT(10) },
			{
				id: 'pages',
				type: 'tab-set',
				label: 'Pages',
				position: AT(13),
				children: [
					{ id: 'notes', type: 'rich-text', label: 'Notes', position: AT(1) },
					{
						id: 'features',
						type: 'record-set',
						label: 'Features',
						position: AT(1),
						fields: [{ key: 'Uses', type: 'number' }],
					},
				],
			},
		],
	};
	/** Four strip lines, so the strip has its **+1 more** to open. */
	const TODAY = {
		...FROZEN,
		functions: ['half(x) = floor(x / 2)'],
		components: FROZEN.components
			.filter((one) => one.id !== 'speed' && one.id !== 'hp')
			.map((one) => (one.id === 'armor' ? { ...one, derived: '12 + level' } : one)),
	};
	/**
	 * Session 12's layout: no Speed, but two cards today's has lost, so its
	 * strip names other lines than Level 5's and a stale strip would show.
	 */
	const MIDDLE = {
		...FROZEN,
		components: [
			...FROZEN.components.filter((one) => one.id !== 'speed'),
			{ id: 'initiative', type: 'card', label: 'Initiative', position: AT(20) },
			{ id: 'luck', type: 'card', label: 'Luck', position: AT(23) },
		],
	};
	const CHARACTER = 'Characters/Mira.md';
	const text = (level: string, features: string[]): string =>
		[
			'---',
			'sheet-layout: L',
			'---',
			'',
			'## Level',
			'```sheet',
			`value: ${level}`,
			'```',
			'',
			'## Notes',
			'Carries a rope.',
			'',
			'## Features',
			'',
			...features.flatMap((name) => [`### ${name}`, '```sheet', 'Uses: 1', '```', '']),
		].join('\n');
	const THEN = text('5', ['Second wind', 'Tough']);
	const NOW = text('7', ['Second wind', 'Indomitable']);

	let app: App;
	let plugin: SheetsmithPlugin;
	let level5: string;
	let session12: string;

	const settle = async (): Promise<void> => {
		for (let i = 0; i < 4; i++) await new Promise((resolve) => window.setTimeout(resolve, 0));
	};
	const fileAt = (path: string): TFile => {
		const file = app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
		return file;
	};
	/** Take a snapshot of the note as `body`, under whatever layout is on disk now. */
	async function take(body: string, label: string, at: Date): Promise<string> {
		await app.vault.modify(fileAt(CHARACTER), body);
		const source = { file: fileAt(CHARACTER), flushSave: async () => undefined, getViewData: () => body };
		const taken = await takeSnapshot(plugin, source as never, label, at);
		if (!taken.ok) throw new Error(taken.error);
		return taken.path;
	}

	beforeEach(async () => {
		app = new App();
		document.body.replaceChildren();
		Notice.messages = [];
		await app.vault.createFolder(LAYOUT_FOLDER);
		const layout = await app.vault.create(`${LAYOUT_FOLDER}/L.json`, JSON.stringify(FROZEN));
		await app.vault.createFolder('Characters');
		const file = await app.vault.create(CHARACTER, THEN);
		plugin = await loadPlugin(app);
		// Each under its own layout, so each draws its own strip of four or more.
		level5 = await take(THEN, 'Level 5', new Date(2026, 10, 20, 19, 0));
		await app.vault.modify(layout, JSON.stringify(MIDDLE));
		session12 = await take(NOW, 'Session 12', new Date(2026, 11, 8, 20, 0));
		await app.vault.modify(layout, JSON.stringify(TODAY));
		await app.vault.modify(file, NOW);
	});

	async function sheet(): Promise<SheetView> {
		const view = await openView(app, document.body, SheetView, plugin);
		await showFile(view, CHARACTER);
		await settle();
		return view;
	}

	const root = (view: SheetView): HTMLElement => view.contentEl;
	const select = (view: SheetView): HTMLSelectElement =>
		root(view).querySelector<HTMLSelectElement>('.sheetsmith-snapshot-switch-select') as HTMLSelectElement;
	const count = (view: SheetView): string =>
		root(view).querySelector('.sheetsmith-compare-count-wide')?.textContent ?? '';
	/** Every line of the *Layout changed since* strip, shown or behind its **+n more**. */
	const strip = (view: SheetView): string[] =>
		Array.from(root(view).querySelectorAll('.sheetsmith-compare-strip li')).map((li) => li.textContent ?? '');
	const live = (view: SheetView): string =>
		root(view).querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? '';
	const tab = (view: SheetView, name: string): HTMLElement | undefined =>
		Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-tabset-tab')).find((one) =>
			one.textContent?.includes(name),
		);
	const openRecords = (view: SheetView): number =>
		root(view).querySelectorAll('[data-sheetsmith-component="features"] .sheetsmith-record-body:not([hidden])').length;

	async function enter(view: SheetView, path: string): Promise<void> {
		expect(await view.enterCompare(fileAt(path) as never)).toBeNull();
		await settle();
	}

	/** A pick from the banner's switch, as the platform reports one. */
	async function pick(view: SheetView, path: string): Promise<void> {
		const at = select(view);
		at.value = path;
		at.dispatchEvent(new Event('change'));
		await settle();
	}

	/** Hide marks on, a step taken, the Features tab open with a record open, the strip open. */
	function posture(view: SheetView): void {
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-strip-more')?.click();
		root(view).querySelector<HTMLElement>('[aria-label="Next difference"]')?.click();
		expect(count(view)).toMatch(/^1 of /);
		tab(view, 'Features')?.click();
		root(view).querySelector<HTMLElement>('[data-sheetsmith-component="features"] .sheetsmith-record-disclosure')?.click();
		expect(openRecords(view)).toBe(1);
		expect(root(view).querySelector('.sheetsmith-compare-strip-more')?.getAttribute('aria-expanded')).toBe('true');
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-hide')?.click();
		expect(count(view)).toBe('Marks hidden');
	}

	/** What one rule keeps and resets, whichever door switched. */
	function expectCarried(view: SheetView): void {
		expect(root(view).classList.contains('sheetsmith-marks-hidden')).toBe(true);
		expect(root(view).querySelector('.sheetsmith-compare-hide')?.getAttribute('aria-pressed')).toBe('true');
		expect(count(view)).toBe('Marks hidden');
		expect(tab(view, 'Features')?.getAttribute('aria-selected')).toBe('true');
		expect(openRecords(view)).toBe(0);
		expect(root(view).querySelector('.sheetsmith-compare-strip-more')?.getAttribute('aria-expanded')).toBe('false');
		// The step reset: with marks back on, the count is the new total, not "n of m".
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-hide')?.click();
		expect(count(view)).toMatch(/differences?$/);
	}

	it("draws the banner's name as a switch over the character's snapshots, the compared one chosen", async () => {
		const view = await sheet();
		await enter(view, level5);
		const at = select(view);
		expect(at).not.toBeNull();
		expect(Array.from(at.querySelectorAll('optgroup')).map((group) => group.label)).toEqual(['December 2026', 'November 2026']);
		expect(Array.from(at.options).map((option) => option.text)).toEqual(['Session 12', 'Level 5']);
		expect(at.value).toBe(level5);
		expect(faceOf(at)?.textContent).toBe('Level 5');
	});

	it('redraws the compare against a pick, keeping the same select with focus on it', async () => {
		const view = await sheet();
		await enter(view, level5);
		expect(count(view)).toBe('3 differences');
		const at = select(view);
		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');
		const block = root(view).querySelector('.sheetsmith-snapshot-switch');
		const line = root(view).querySelector('.sheetsmith-snapshot-meta');
		const grid = root(view).querySelector('.sheetsmith-grid');
		at.focus();
		expect(strip(view)).toEqual(['Armor class: formula changed', 'Speed: removed', 'Hit points: removed', 'Functions changed']);
		await pick(view, session12);

		// The strip is the new snapshot's, drawn against its own frozen layout.
		expect(strip(view)).toEqual([
			'Armor class: formula changed',
			'Hit points: removed',
			'Initiative: removed',
			'Luck: removed',
			'Functions changed',
		]);
		expect(view.comparedSnapshot()?.path).toBe(session12);
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		expect(root(view).querySelector('.sheetsmith-snapshot-banner')).toBe(banner);
		expect(root(view).querySelector('.sheetsmith-grid')).not.toBe(grid);
		expect(at.value).toBe(session12);
		expect(faceOf(at)?.textContent).toBe('Session 12');
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')?.textContent).toMatch(/^December 8, 2026, .* · Comparing$/);
		// The heading block and its date line are the same elements, the date the new one's.
		expect(root(view).querySelector('.sheetsmith-snapshot-switch')).toBe(block);
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')).toBe(line);
		expect(line?.parentElement).toBe(block);
		expect(count(view)).toBe('No differences');
		expect(root(view).querySelector('.sheetsmith-compare-changed, .sheetsmith-compare-mark')).toBeNull();
		expect(live(view)).toBe('Comparing with Session 12: no differences.');
		// One banner, the rest drawn again after it in their order.
		expect(Array.from(root(view).children).map((child) => child.className.split(' ')[0]).slice(0, 4)).toEqual([
			'sheetsmith-snapshot-banner',
			'sheetsmith-compare-controls',
			'sheetsmith-compare-strip',
			'sheetsmith-grid',
		]);

		await pick(view, level5);
		expect(strip(view)).toEqual(['Armor class: formula changed', 'Speed: removed', 'Hit points: removed', 'Functions changed']);
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		expect(root(view).querySelector('[data-sheetsmith-component="level"] .sheetsmith-compare-mark')?.textContent).toBe('Now 7');
		expect(count(view)).toBe('3 differences');
		expect(live(view)).toBe('Comparing with Level 5: 3 differences.');
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
	});

	it('keeps the select through an outside change to the note and an edit to the compared snapshot', async () => {
		const view = await sheet();
		await enter(view, level5);
		const at = select(view);
		at.focus();

		const block = root(view).querySelector('.sheetsmith-snapshot-switch');
		const line = root(view).querySelector('.sheetsmith-snapshot-meta');

		view.setViewData(NOW.replace('value: 7', 'value: 8'), false);
		await settle();
		expect(root(view).querySelector('[data-sheetsmith-component="level"] .sheetsmith-compare-mark')?.textContent).toBe('Now 8');
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		expect(root(view).querySelector('.sheetsmith-snapshot-switch')).toBe(block);
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')).toBe(line);
		expect(line?.textContent).toMatch(/^November 20, 2026, .* · Comparing$/);

		const options = Array.from(at.options);
		await app.vault.modify(fileAt(level5), (app.vault.rawContent(level5) ?? '').replace('\n## Level', '\n## Level'));
		await settle();
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		// The list did not change, so no option was touched.
		Array.from(at.options).forEach((option, index) => expect(option).toBe(options[index]));
	});

	it('follows one rule from the banner: Hide marks and the tab kept, the step, records and strip reset', async () => {
		const view = await sheet();
		await enter(view, level5);
		posture(view);
		await pick(view, session12);
		expectCarried(view);
	});

	it("follows the same rule from the window's row, through the same enter", async () => {
		const view = await sheet();
		await enter(view, level5);
		posture(view);
		view.openSnapshots('list');
		const row = Array.from(document.body.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-open')).find((open) =>
			open.textContent?.includes('Session 12'),
		);
		row?.click();
		await settle();
		expect(view.comparedSnapshot()?.path).toBe(session12);
		expectCarried(view);
	});

	it('starts a fresh compare from every reset, as entering always has', async () => {
		const view = await sheet();
		await enter(view, level5);
		posture(view);
		await view.leaveCompare('view');
		await enter(view, session12);
		expect(root(view).classList.contains('sheetsmith-marks-hidden')).toBe(false);
		expect(tab(view, 'Notes')?.getAttribute('aria-selected')).toBe('true');
	});

	it('refuses a pick it cannot compare in place: the select back on the compared one, said, and focus kept', async () => {
		const broken = await take(NOW, 'Broken', new Date(2026, 11, 9, 20, 0));
		await app.vault.modify(fileAt(broken), (app.vault.rawContent(broken) ?? '').replace(/```sheetsmith-layout[\s\S]*$/, ''));
		const view = await sheet();
		await enter(view, level5);
		const at = select(view);
		const grid = root(view).querySelector('.sheetsmith-grid');
		at.focus();
		await pick(view, broken);

		const sentence = 'This snapshot holds no copy of its layout, so it cannot be compared.';
		expect(view.comparedSnapshot()?.path).toBe(level5);
		expect(at.value).toBe(level5);
		expect(faceOf(at)?.textContent).toBe('Level 5');
		expect(live(view)).toBe(sentence);
		expect(Notice.messages).toContain(sentence);
		expect(document.activeElement).toBe(at);
		expect(root(view).querySelector('.sheetsmith-grid')).toBe(grid);
		expect(Array.from(at.options).map((option) => option.text)).toContain('Broken');
	});

	it('refuses a pick of a snapshot deleted since the draw, and takes its option away', async () => {
		// A third, so the list still offers a choice once Session 12 is gone.
		await take(NOW, 'Level 6', new Date(2026, 11, 1, 19, 0));
		const view = await sheet();
		await enter(view, level5);
		const at = select(view);
		at.focus();
		await app.vault.delete(fileAt(session12));
		await settle();
		// Not the compared one, so nothing redrew and the option is still there.
		expect(Array.from(at.options).map((option) => option.text)).toEqual(['Session 12', 'Level 6', 'Level 5']);
		await pick(view, session12);

		expect(view.comparedSnapshot()?.path).toBe(level5);
		expect(select(view)).toBe(at);
		expect(Array.from(at.options).map((option) => option.text)).toEqual(['Level 6', 'Level 5']);
		expect(at.value).toBe(level5);
		expect(live(view)).toBe(SNAPSHOT_GONE);
		expect(Notice.messages).toContain(SNAPSHOT_GONE);
		expect(document.activeElement).toBe(at);
	});
});
