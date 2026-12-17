// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { companionSamples, effectiveSamples, recordGroupSamples, SAMPLES } from '../../harness/samples';
import { harnessLayout } from '../../harness/stub-app';
import { serialiseLayout } from '../parse/layout';
import { takeSnapshot } from '../snapshots';
import type { Sample } from '../standalone/sample';
import { App, TextFileView } from '../test/obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from '../test/plugin';
import { beforeinput } from '../test/beforeinput';
import { press } from '../test/pointer';
import { openView, showFile } from '../test/workspace';
import { walkLayout } from './grid-cells';
import type { SheetDrawOptions } from './sheet-draw';
import { TEXT_TYPES } from './freeze-controls';
import { SheetView } from './sheet-view';
import { SnapshotView } from './snapshot-view';

/*
 * A snapshot is read-only (`docs/features/character-snapshots.md` § Read-only),
 * over **the populated harness sheet**, snapshotted by the take itself: every
 * component the harness draws, with plausible values, so the freeze is checked
 * against the controls that exist rather than a handful chosen for the test.
 * Two smaller harness sheets add what the populated one does not hold: a
 * Record set grouped by a field, and a Stat block with a collapsed text zone.
 *
 * Every press goes through `src/test/` gestures, and **every `onChange` the
 * view hands a component is counted**, by wrapping the shared draw the view
 * calls: the backstop the freeze should leave unreachable is asserted
 * unreached, and the draw is asserted handed no `promote`, which is what keeps
 * a modifier form from offering **Save to the layout**.
 *
 * Beside `view/snapshot-view.test.ts` rather than in it: that file stages a
 * small hand-sized layout for the banner and the doors; this one needs the
 * harness's samples and a module mock, which would reach every case there.
 */

const seen = vi.hoisted(() => ({ changes: 0, promote: [] as unknown[] }));

vi.mock('./sheet-draw', async (importOriginal) => {
	const real = await importOriginal<typeof import('./sheet-draw')>();
	return {
		...real,
		drawSheetGrid: (root: HTMLElement, options: SheetDrawOptions) => {
			seen.promote.push(options.promote);
			return real.drawSheetGrid(root, {
				...options,
				context: (entry, drawn) => {
					const context = options.context(entry, drawn);
					return {
						...context,
						onChange: (...args: Parameters<typeof context.onChange>) => {
							seen.changes += 1;
							return context.onChange(...args);
						},
					};
				},
			});
		},
	};
});

const settle = (): Promise<unknown> => new Promise((resolve) => window.setTimeout(resolve, 0));

let app: App;
let path: string;

/** The harness sheet on `samples`, written as a character, snapshotted, and opened. */
async function snapshotOf(samples: readonly Sample[]): Promise<HTMLElement> {
	seen.changes = 0;
	seen.promote = [];
	const layout = harnessLayout(samples);
	const sections = samples.flatMap((sample) =>
		walkLayout([sample.config]).map(({ config }) => [
			config.label,
			config === sample.config ? sample.body : (sample.children?.[config.id] ?? null),
		] as const),
	);
	const text = `---\nsheet-layout: ${layout.name}\n---\n\n${sections
		.filter(([, body]) => body !== null)
		.map(([label, body]) => `## ${label}\n${body ?? ''}`)
		.join('\n')}`;
	app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/${layout.name}.sheetsmith`, serialiseLayout(layout));
	const file = await app.vault.create('Aramil.md', text);
	const plugin = fakePlugin(app);
	const source = { file, flushSave: async () => undefined, getViewData: () => text };
	const taken = await takeSnapshot(plugin, source as never, 'Level 5', new Date(2026, 11, 7, 14, 32));
	if (!taken.ok) throw new Error(taken.error);
	path = taken.path;
	const view = await openView(app, document.body, SnapshotView, plugin);
	await showFile(view, path);
	await settle();
	// The view's own refusal, not a cell's: the samples hold cells in error on purpose.
	expect(view.contentEl.querySelector(':scope > .sheetsmith-error')).toBeNull();
	expect(view.contentEl.querySelector('.sheetsmith-grid')).not.toBeNull();
	return view.contentEl;
}

const live = (root: HTMLElement): string =>
	root.querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? '';

/** Every first match of `selectors`, failing on a selector the sheet does not draw. */
function each(root: HTMLElement, selectors: readonly string[]): HTMLElement[] {
	return selectors.map((selector) => {
		const found = root.querySelector<HTMLElement>(`.sheetsmith-grid ${selector}`);
		if (found === null) throw new Error(`the sheet draws no ${selector}`);
		return found;
	});
}

/**
 * The plugin's built stylesheet adopted, after **the app's own dim rules**
 * transcribed from 1.15.1's `app.css` (`harness/obsidian.generated.css`): a
 * disabled field at `.5`, a blocked button at `.7` with `not-allowed`. The lift
 * is a rule against those, so a test of it has to stage them.
 */
function adoptStyles(): void {
	const here = dirname(fileURLToPath(import.meta.url));
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(
		`select:disabled, input[type=text]:disabled, input[type=number]:disabled, textarea:disabled { opacity: .5; cursor: not-allowed; }\n` +
			`button[disabled], button[aria-disabled=true] { cursor: not-allowed; opacity: .7; }\n` +
			readFileSync(join(here, '..', '..', 'styles.css'), 'utf8'),
	);
	document.adoptedStyleSheets = [sheet];
}

afterEach(() => {
	document.body.replaceChildren();
	document.adoptedStyleSheets = [];
	vi.restoreAllMocks();
});

describe('the populated harness sheet, snapshotted', () => {
	it('makes every text field read-only and disables every other, and marks every button but the view-only ones', async () => {
		const root = await snapshotOf(SAMPLES);

		const fields = Array.from(root.querySelectorAll<HTMLInputElement>('input, select, textarea'));
		expect(fields.length).toBeGreaterThan(100);
		for (const field of fields) {
			const typed = field.tagName === 'TEXTAREA' || (field.tagName === 'INPUT' && TEXT_TYPES.has((field.getAttribute('type') ?? '').toLowerCase()));
			if (typed) expect([field.readOnly, field.disabled]).toEqual([true, false]);
			else expect(field.disabled).toBe(true);
		}
		expect(fields.some((field) => field.readOnly)).toBe(true);
		const buttons = Array.from(root.querySelectorAll('button, [role="button"]'));
		for (const button of buttons) {
			const viewOnly = button.closest('[data-sheetsmith-view-only]') !== null;
			const writeOnly = button.closest('[data-sheetsmith-write-only]') !== null;
			expect(button.getAttribute('aria-disabled')).toBe(viewOnly || writeOnly ? null : 'true');
		}
	});

	it('takes every write-only control out, and leaves every control that shows state', async () => {
		const root = await snapshotOf(SAMPLES);

		const marked = Array.from(root.querySelectorAll<HTMLElement>('.sheetsmith-grid [data-sheetsmith-write-only]'));
		for (const el of marked) expect(el.hasAttribute('inert')).toBe(true);
		const hidden = (selector: string): boolean =>
			Array.from(root.querySelectorAll(`.sheetsmith-grid ${selector}`)).every(
				(el) => el.closest('[data-sheetsmith-write-only]')?.hasAttribute('inert') === true,
			);
		for (const selector of [
			'.sheetsmith-pool-step',
			'.sheetsmith-pool-adjust-trigger',
			'.sheetsmith-table-add-button',
			'.sheetsmith-table-remove-button',
			'.sheetsmith-record-add',
			'.sheetsmith-record-remove',
			'.sheetsmith-track-action-button',
			'.sheetsmith-passport-add',
		]) {
			expect(root.querySelector(`.sheetsmith-grid ${selector}`), selector).not.toBeNull();
			expect(hidden(selector), selector).toBe(true);
		}
		// What shows the character stays drawn, blocked rather than hidden.
		for (const selector of ['.sheetsmith-track-segment', '.sheetsmith-level-ring', '.sheetsmith-pool-modifier-button']) {
			const shown = Array.from(root.querySelectorAll(`.sheetsmith-grid ${selector}`));
			expect(shown.length, selector).toBeGreaterThan(0);
			for (const el of shown) expect(el.closest('[data-sheetsmith-write-only]'), selector).toBeNull();
		}
	});

	it('draws every frozen control at full strength, keeping the button’s not-allowed cursor', async () => {
		const root = await snapshotOf(SAMPLES);
		adoptStyles();

		const [select, field] = each(root, ['select:disabled', 'input[readonly]']);
		const button = Array.from(root.querySelectorAll<HTMLElement>('.sheetsmith-grid button[aria-disabled="true"]')).find(
			(el) => !el.classList.contains('clickable-icon'),
		);
		if (!button) throw new Error('the sheet draws no blocked button');
		// The lift, against the app's dim: a disabled select and a blocked button.
		for (const el of [select, button]) expect(getComputedStyle(el as HTMLElement).opacity).toBe('1');
		expect(getComputedStyle(button).cursor).toBe('not-allowed');
		// A read-only field is dimmed by nothing, so no rule sets it at all:
		// happy-dom reports an unset opacity as '', which a browser draws as 1.
		expect(['', '1']).toContain(getComputedStyle(field as HTMLElement).opacity);
	});

	it('hides a write-only control by its mark: its space kept, or given up', async () => {
		const root = await snapshotOf(SAMPLES);
		adoptStyles();

		// happy-dom lays nothing out, so a kept box cannot be measured against
		// the live sheet's: what is asserted is the rule, `visibility: hidden`,
		// which keeps a box by definition, where `display: none` gives it up.
		const [kept, removed] = each(root, ['[data-sheetsmith-write-only="keep"]', '[data-sheetsmith-write-only="remove"]']);
		expect(getComputedStyle(kept as HTMLElement).visibility).toBe('hidden');
		expect(getComputedStyle(kept as HTMLElement).display).not.toBe('none');
		expect(getComputedStyle(removed as HTMLElement).display).toBe('none');
	});

	it('draws the same write-only controls on the live sheet, unhidden, and marks no face switch', async () => {
		const snapshot = await snapshotOf(SAMPLES);
		const marked = (root: ParentNode): string[] =>
			Array.from(root.querySelectorAll('.sheetsmith-grid [data-sheetsmith-write-only]')).map(
				(el) => `${el.className} ${el.getAttribute('data-sheetsmith-write-only') ?? ''}`,
			);
		const inSnapshot = marked(snapshot);

		const host = document.body.createDiv();
		const sheet = await openView(app, host, SheetView, fakePlugin(app));
		const file = app.vault.getFileByPath('Aramil.md');
		await (sheet as unknown as TextFileView).onLoadFile(file as never);
		await settle();
		adoptStyles();

		expect(inSnapshot.length).toBeGreaterThan(0);
		expect(marked(sheet.contentEl)).toEqual(inSnapshot);
		// Outside a hidden tab panel, which hides everything in it on any sheet.
		const live = Array.from(sheet.contentEl.querySelectorAll<HTMLElement>('[data-sheetsmith-write-only]')).filter(
			(el) => el.closest('.sheetsmith-tabset-panel-hidden') === null,
		);
		expect(live.length).toBeGreaterThan(0);
		for (const el of live) {
			expect(el.hasAttribute('inert')).toBe(false);
			expect(getComputedStyle(el).visibility).not.toBe('hidden');
			// A Passport part's remove is hidden at rest on a live sheet by its own
			// rule, and shown under focus; it is the one that starts at none.
			if (!el.classList.contains('sheetsmith-passport-part-remove')) expect(getComputedStyle(el).display).not.toBe('none');
		}
		const companion = await snapshotOf(companionSamples('familiar'));
		expect(companion.querySelector('.sheetsmith-stat-block-switch, .sheetsmith-stat-block-edit')).not.toBeNull();
		expect(companion.querySelector('[data-sheetsmith-write-only] .sheetsmith-stat-block-switch, .sheetsmith-stat-block-switch[data-sheetsmith-write-only], .sheetsmith-stat-block-edit[data-sheetsmith-write-only]')).toBeNull();
	});

	it('changes nothing under typing, paste, Enter, an arrow or a blur on any read-only field', async () => {
		const root = await snapshotOf(SAMPLES);
		const text = app.vault.rawContent(path);
		const modify = vi.spyOn(app.vault, 'modify');
		const process = vi.spyOn(app.vault, 'process');
		const fields = Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.sheetsmith-grid input, .sheetsmith-grid textarea')).filter(
			(field) => field.readOnly,
		);
		expect(fields.length).toBeGreaterThan(50);
		const values = fields.map((field) => field.value);

		for (const field of fields) {
			field.focus();
			for (const key of ['9', 'x', 'Backspace', 'Delete', 'Enter', 'ArrowUp', 'ArrowDown', 'PageUp']) {
				field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
			}
			field.dispatchEvent(beforeinput(field, 'insertText', '9'));
			field.dispatchEvent(beforeinput(field, 'insertFromPaste', '42'));
			field.dispatchEvent(new Event('paste', { bubbles: true, cancelable: true }));
			field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
			field.dispatchEvent(beforeinput(field, 'insertCompositionText', '漢'));
			field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '漢' }));
			field.blur();
		}
		await settle();

		expect(fields.map((field) => field.value)).toEqual(values);
		expect(seen.changes).toBe(0);
		expect(modify).not.toHaveBeenCalled();
		expect(process).not.toHaveBeenCalled();
		expect(app.vault.rawContent(path)).toBe(text);
		expect(live(root)).toBe('This is a snapshot, so nothing on it changes.');
	});

	it('shows a Card pill’s stored number while it is focused, writing nothing', async () => {
		// The populated sheet with `effective` declared, so a pill reads other
		// than what is stored.
		const root = await snapshotOf(effectiveSamples());
		const text = app.vault.rawContent(path);
		const pill = root.querySelector<HTMLInputElement>('.sheetsmith-grid .sheetsmith-card-input-effective');
		if (pill === null) throw new Error('the sheet draws no Card pill reading other than its stored number');
		const atRest = pill.value;

		pill.focus();
		const focused = pill.value;
		pill.blur();
		await settle();

		expect(focused).not.toBe(atRest);
		expect(pill.value).toBe(atRest);
		expect(seen.changes).toBe(0);
		expect(app.vault.rawContent(path)).toBe(text);
	});

	it('hands the draw no promote, so no form can offer Save to the layout', async () => {
		await snapshotOf(SAMPLES);

		expect(seen.promote).toEqual([undefined]);
		expect(document.body.textContent).not.toContain('Save to the layout');
	});

	it('changes nothing under a press, a key or a typed character on each blocked control', async () => {
		const root = await snapshotOf(SAMPLES);
		const grid = root.querySelector('.sheetsmith-grid')?.innerHTML;
		const text = app.vault.rawContent(path);
		const modify = vi.spyOn(app.vault, 'modify');
		const process = vi.spyOn(app.vault, 'process');
		const controls = each(root, [
			'.sheetsmith-pool-step',
			'.sheetsmith-track-segment',
			'.sheetsmith-level-ring',
			'.sheetsmith-card-input',
			'.sheetsmith-card-select',
			'.sheetsmith-table-add-button',
			'.sheetsmith-table-modifier-button',
			// A Pool's account door, which carries the `info` glyph.
			'.sheetsmith-pool-modifier-button',
		]);

		for (const control of controls) {
			press(control);
			control.click();
			for (const key of ['Enter', ' ', 'ArrowUp', 'x']) {
				control.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
			}
			control.dispatchEvent(beforeinput(control, 'insertText', '9'));
			control.dispatchEvent(new Event('change', { bubbles: true }));
		}
		await settle();

		expect(root.querySelector('.sheetsmith-grid')?.innerHTML).toBe(grid);
		expect(document.body.querySelector('.sheetsmith-anchored-panel, .sheetsmith-popover')).toBeNull();
		expect(seen.changes).toBe(0);
		expect(modify).not.toHaveBeenCalled();
		expect(process).not.toHaveBeenCalled();
		expect(app.vault.rawContent(path)).toBe(text);
		expect(live(root)).toBe('This is a snapshot, so nothing on it changes.');
	});
});

describe('the view-only controls, in a snapshot', () => {
	it('collapses and expands a Record set group, calling nothing', async () => {
		const root = await snapshotOf(recordGroupSamples());
		const text = app.vault.rawContent(path);
		const [toggle] = each(root, ['.sheetsmith-record-group-toggle']);
		const group = toggle?.closest('.sheetsmith-record-group');
		const collapsed = (): boolean => group?.classList.contains('sheetsmith-record-group-collapsed') ?? false;
		const was = collapsed();

		toggle?.click();
		expect(collapsed()).toBe(!was);
		toggle?.click();
		expect(collapsed()).toBe(was);

		await settle();
		expect(seen.changes).toBe(0);
		expect(app.vault.rawContent(path)).toBe(text);
		expect(live(root)).toBe('');
	});

	it('opens a Stat block’s collapsed zone, calling nothing', async () => {
		const root = await snapshotOf(companionSamples('familiar'));
		const text = app.vault.rawContent(path);
		const [disclosure] = each(root, ['.sheetsmith-stat-block-disclosure']);
		expect(disclosure?.getAttribute('aria-expanded')).toBe('false');

		disclosure?.click();
		expect(disclosure?.getAttribute('aria-expanded')).toBe('true');

		await settle();
		expect(seen.changes).toBe(0);
		expect(app.vault.rawContent(path)).toBe(text);
		expect(live(root)).toBe('');
	});
});
