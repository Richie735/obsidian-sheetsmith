// @vitest-environment happy-dom
import type { App as ObsidianApp, Scope as ObsidianScope } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type SheetsmithPlugin from '../main';
import { takeSnapshot } from '../snapshots';
import { App, Component, Notice, Scope, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin } from '../test/plugin-shell';
import { setClip } from '../test/clipped';
import { faceOf } from '../test/select-face';
import { CHARACTER as GLYPH, ELLIPSIS, fakeTextMetrics } from '../test/text-metrics';
import { openView, showFile } from '../test/workspace';
import { closeAnchoredPanel, openAnchoredPanelKey } from '../ui/anchored-panel';
import { CompareHost, SheetCompare, SNAPSHOT_GONE } from './compare-session';
import { SheetView } from './sheet-view';
import { SWITCH_NAME_WIDTH } from './switch-fit';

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
		root(view).querySelector('.sheetsmith-compare-changes-count')?.textContent ?? '';
	const changes = (view: SheetView): HTMLElement =>
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes') as HTMLElement;
	/** Every line of the Changes list's *Layout changed since* section, read by opening it. */
	const strip = (view: SheetView): string[] => {
		changes(view).click();
		const lines = Array.from(document.querySelectorAll('.sheetsmith-compare-list-layout li')).map((li) => li.textContent ?? '');
		closeAnchoredPanel();
		return lines;
	};
	/** Choose a mode, as the platform reports a radio chosen. */
	const choose = (view: SheetView, mode: 'Marked' | 'Clean'): void => {
		const radio = Array.from(root(view).querySelectorAll<HTMLInputElement>('.sheetsmith-compare-mode-radio')).find(
			(one) => one.closest('label')?.querySelector('.sheetsmith-compare-mode-word')?.textContent === mode,
		);
		if (radio === undefined) throw new Error(`expected a ${mode} mode`);
		radio.checked = true;
		radio.dispatchEvent(new Event('change'));
	};
	const checked = (view: SheetView): string | null | undefined =>
		root(view)
			.querySelector<HTMLInputElement>('.sheetsmith-compare-mode-radio:checked')
			?.closest('label')
			?.querySelector('.sheetsmith-compare-mode-word')?.textContent;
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

	/** Clean chosen, a step taken, the Features tab open with a record open. */
	function posture(view: SheetView): void {
		root(view).querySelector<HTMLElement>('[aria-label="Next change"]')?.click();
		expect(count(view)).toMatch(/^1 of /);
		tab(view, 'Features')?.click();
		root(view).querySelector<HTMLElement>('[data-sheetsmith-component="features"] .sheetsmith-record-disclosure')?.click();
		expect(openRecords(view)).toBe(1);
		choose(view, 'Clean');
		// The count keeps its words while the marks are hidden.
		expect(count(view)).toMatch(/^1 of /);
	}

	/** What one rule keeps and resets, whichever door switched. */
	function expectCarried(view: SheetView): void {
		expect(root(view).classList.contains('sheetsmith-marks-hidden')).toBe(true);
		expect(checked(view)).toBe('Clean');
		expect(tab(view, 'Features')?.getAttribute('aria-selected')).toBe('true');
		expect(openRecords(view)).toBe(0);
		// The step reset: the count is the new total, not "n of m".
		expect(count(view)).not.toMatch(/ of /);
		choose(view, 'Marked');
		expect(count(view)).not.toMatch(/ of /);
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
		expect(count(view)).toBe('3 changes');
		const at = select(view);
		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');
		const block = root(view).querySelector('.sheetsmith-snapshot-switch');
		const line = root(view).querySelector('.sheetsmith-snapshot-meta');
		const grid = root(view).querySelector('.sheetsmith-grid');
		expect(strip(view)).toEqual(['Armor class: formula changed', 'Speed: removed', 'Hit points: removed', 'Functions changed']);
		at.focus();
		await pick(view, session12);

		expect(view.comparedSnapshot()?.path).toBe(session12);
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		expect(root(view).querySelector('.sheetsmith-snapshot-banner')).toBe(banner);
		expect(root(view).querySelector('.sheetsmith-grid')).not.toBe(grid);
		expect(at.value).toBe(session12);
		expect(faceOf(at)?.textContent).toBe('Session 12');
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')?.textContent).toMatch(/^December 8, 2026, [^·]*$/);
		// The heading block and its date line are the same elements, the date the new one's.
		expect(root(view).querySelector('.sheetsmith-snapshot-switch')).toBe(block);
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')).toBe(line);
		expect(line?.parentElement).toBe(block);
		// No marked place, but the layout changed, which is still something to list.
		expect(count(view)).toBe('Layout changed');
		expect(root(view).querySelector('.sheetsmith-compare-changed, .sheetsmith-compare-mark')).toBeNull();
		expect(live(view)).toBe('Comparing with Session 12: no changes.');
		// The layout lines are the new snapshot's, drawn against its own frozen layout.
		expect(strip(view)).toEqual([
			'Armor class: formula changed',
			'Hit points: removed',
			'Initiative: removed',
			'Luck: removed',
			'Functions changed',
		]);
		at.focus();
		// One banner, the line drawn again after it.
		expect(Array.from(root(view).children).map((child) => child.className.split(' ')[0]).slice(0, 3)).toEqual([
			'sheetsmith-snapshot-banner',
			'sheetsmith-compare-controls',
			'sheetsmith-grid',
		]);

		await pick(view, level5);
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		expect(strip(view)).toEqual(['Armor class: formula changed', 'Speed: removed', 'Hit points: removed', 'Functions changed']);
		expect(root(view).querySelector('[data-sheetsmith-component="level"] .sheetsmith-compare-mark')?.textContent).toBe('Now 7');
		expect(count(view)).toBe('3 changes');
		expect(live(view)).toBe('Comparing with Level 5: 3 changes.');
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
	});

	describe('Changes held across a redraw (design wave, D3)', () => {
		/** A snapshot of the note as it is now, under today's layout: nothing to list. */
		const today = (): Promise<string> => take(NOW, 'Today', new Date(2026, 11, 10, 20, 0));
		const plain = (view: SheetView): HTMLElement | null =>
			root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes-plain:not([hidden])');

		it('puts focus back on the new Changes button where a redraw keeps it a button', async () => {
			const view = await sheet();
			await enter(view, level5);
			changes(view).focus();
			view.setViewData(NOW.replace('value: 7', 'value: 8'), false);
			await settle();
			expect(changes(view).isConnected).toBe(true);
			expect(document.activeElement).toBe(changes(view));
		});

		it('sends focus to the switch where a redraw turns Changes into text, never leaving it on a removed node', async () => {
			const path = await today();
			const view = await sheet();
			view.setViewData(NOW.replace('value: 7', 'value: 8'), false);
			await settle();
			await enter(view, path);
			expect(count(view)).toBe('1 change');
			expect(plain(view)).toBeNull();
			changes(view).focus();
			expect(document.activeElement).toBe(changes(view));

			// The note back as the snapshot has it: nothing to list.
			view.setViewData(NOW, false);
			await settle();
			expect(plain(view)?.textContent).toBe('No changes');
			expect(changes(view).hidden).toBe(true);
			expect(document.activeElement).toBe(select(view));
		});

		it('draws No changes as text on entering a snapshot of now, and the steppers stay disabled', async () => {
			const path = await today();
			const view = await sheet();
			await enter(view, path);
			expect(plain(view)?.textContent).toBe('No changes');
			expect(changes(view).hidden).toBe(true);
			expect(root(view).querySelector('[aria-label="Previous change"]')?.getAttribute('aria-disabled')).toBe('true');
			expect(root(view).querySelector('[aria-label="Next change"]')?.getAttribute('aria-disabled')).toBe('true');
		});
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
		expect(line?.textContent).toMatch(/^November 20, 2026, [^·]*$/);

		const options = Array.from(at.options);
		await app.vault.modify(fileAt(level5), (app.vault.rawContent(level5) ?? '').replace('\n## Level', '\n## Level'));
		await settle();
		expect(select(view)).toBe(at);
		expect(document.activeElement).toBe(at);
		// The list did not change, so no option was touched.
		Array.from(at.options).forEach((option, index) => expect(option).toBe(options[index]));
	});

	it('follows one rule from the banner: the mode and the tab kept, the step and records reset', async () => {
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

	it("steps to a list row's place: what holds it opened, it focused, the count and the region saying where", async () => {
		const view = await sheet();
		await enter(view, level5);
		changes(view).click();
		const rows = Array.from(document.querySelectorAll<HTMLElement>('.sheetsmith-compare-list-row'));
		expect(rows).toHaveLength(3);
		const last = rows[rows.length - 1] as HTMLElement;
		last.click();
		expect(openAnchoredPanelKey()).toBeNull();
		expect(count(view)).toBe('3 of 3');
		expect(live(view)).toBe('Change 3 of 3');
		const focused = document.activeElement as HTMLElement;
		expect(root(view).contains(focused)).toBe(true);
		// Whatever held it was opened: nothing around it is closed.
		expect(focused.closest('[hidden], [inert]')).toBeNull();
	});

	it('says Marks hidden and Marks shown on a flip, and keeps the total while hidden', async () => {
		const view = await sheet();
		await enter(view, level5);
		choose(view, 'Clean');
		expect(live(view)).toBe('Marks hidden');
		expect(count(view)).toBe('3 changes');
		expect(root(view).querySelector('[aria-label="Next change"]')?.getAttribute('aria-disabled')).toBe('true');
		choose(view, 'Marked');
		expect(live(view)).toBe('Marks shown');
		expect(root(view).querySelector('[aria-label="Next change"]')?.hasAttribute('aria-disabled')).toBe(false);
	});

	it('closes an open list on a redraw, and puts focus on the new Changes button', async () => {
		const view = await sheet();
		await enter(view, level5);
		const before = changes(view);
		before.click();
		expect(openAnchoredPanelKey()).not.toBeNull();
		view.setViewData(NOW.replace('value: 7', 'value: 8'), false);
		await settle();
		expect(openAnchoredPanelKey()).toBeNull();
		expect(changes(view)).not.toBe(before);
		expect(document.activeElement).toBe(changes(view));
	});

	it("watches the view for the banner's fit, and lets it go on leaving", async () => {
		/*
		 * The view's second observer (`switch-fit.ts`), on headline-fit's
		 * lifecycle: a compare draw watches the view, for the switch's name,
		 * and a leave's rebuild releases it.
		 * The headline observer watches the view too, so the banner's is told
		 * apart as the one the compare made.
		 */
		const made: Set<Element>[] = [];
		class Recording {
			observed = new Set<Element>();
			constructor() {
				made.push(this.observed);
			}
			observe(target: Element): void {
				this.observed.add(target);
			}
			unobserve(target: Element): void {
				this.observed.delete(target);
			}
			disconnect(): void {
				this.observed.clear();
			}
		}
		const real = (window as unknown as { ResizeObserver?: unknown }).ResizeObserver;
		(window as unknown as { ResizeObserver: unknown }).ResizeObserver = Recording;
		try {
			const view = await sheet();
			const before = made.length;
			await enter(view, level5);
			expect(made).toHaveLength(before + 1);
			const banner = made.at(-1);
			expect(banner?.has(root(view))).toBe(true);
			await view.leaveCompare('view');
			await settle();
			expect(banner?.size).toBe(0);
		} finally {
			(window as unknown as { ResizeObserver: unknown }).ResizeObserver = real;
		}
	});

	it("refits the banner's name on a theme change, which resizes nothing", async () => {
		/*
		 * A theme, snippet or font change fires the workspace's `css-change`
		 * and resizes no view, so the observer never hears it and only the
		 * view's listener refits (`switch-fit.ts`, "When it runs"). happy-dom
		 * lays nothing out, so the text's widths are `test/text-metrics.ts`'s
		 * (its `CHARACTER` imported as `GLYPH`, since this block's `CHARACTER`
		 * is the note's path) and the face's box is set by `setClip`.
		 */
		const restore = fakeTextMetrics();
		try {
			const view = await sheet();
			await enter(view, level5);
			const element = root(view).querySelector<HTMLElement>('.sheetsmith-snapshot-switch') as HTMLElement;
			const face = faceOf(select(view)) as HTMLElement;
			const width = (): string => element.style.getPropertyValue(SWITCH_NAME_WIDTH);
			// Drawn with the whole name in view, so nothing was fitted.
			expect(width()).toBe('');
			// The new theme's font cuts it: three characters and the "…" fit
			// the box, a fourth does not.
			setClip(face, 70, 3 * GLYPH + ELLIPSIS + 2);
			app.switchTheme(true);
			expect(width()).toBe(`${3 * GLYPH + ELLIPSIS}px`);
		} finally {
			restore();
			app.switchTheme(false);
		}
	});

	it('closes an open list on leaving, so nothing is left listing a compare that is gone', async () => {
		/*
		 * Left without a redraw, as a file change and a close leave: a redraw
		 * would drop the list anyway, its button detached (`sheet-view.ts`,
		 * `dropDetachedAnchoredPanel`), so only this leave shows that the
		 * session closes its own list rather than relying on its callers.
		 */
		const view = await sheet();
		await enter(view, level5);
		changes(view).click();
		expect(openAnchoredPanelKey()).not.toBeNull();
		await view.leaveCompare('view', false);
		expect(view.comparedSnapshot()).toBeNull();
		expect(openAnchoredPanelKey()).toBeNull();
		expect(document.querySelector('.sheetsmith-compare-list')).toBeNull();
	});

	it('closes the list on one Escape and stays comparing; a second leaves', async () => {
		const view = await sheet();
		await enter(view, level5);
		changes(view).click();
		const escape = (): void => {
			// The app's keymap hears what reaches the window; a spent key never does.
			let reached = false;
			const hear = (): void => void (reached = true);
			window.addEventListener('keydown', hear);
			(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			window.removeEventListener('keydown', hear);
			if (reached) (view.scope as unknown as { press(modifiers: string[], key: string): boolean }).press([], 'Escape');
		};
		escape();
		await settle();
		expect(openAnchoredPanelKey()).toBeNull();
		expect(view.comparedSnapshot()?.path).toBe(level5);
		expect(document.activeElement).toBe(changes(view));
		escape();
		await settle();
		expect(view.comparedSnapshot()).toBeNull();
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
