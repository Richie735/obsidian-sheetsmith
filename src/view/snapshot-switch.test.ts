// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TFile } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import type { FoundSnapshot } from '../snapshot-scan';
import { readableTime } from '../snapshot-time';
import { TFile as StubFile } from '../test/obsidian-stub';
import { faceOf } from '../test/select-face';
import { drawSnapshotSwitch, offersSwitch, switchEntries, withCompared } from './snapshot-switch';

/*
 * The compare banner's snapshot switch (`docs/features/snapshot-switcher.md`
 * § The control, § The select is kept across a redraw): its options, its
 * groups, its name, its face, and an update that touches no option it need not.
 */

afterEach(() => {
	document.body.replaceChildren();
});

/** A snapshot file from the stub, created at `ctime`; typed as the app's, as a view receives it. */
function fileOf(name: string, ctime = 0): TFile {
	const file = new StubFile(`Snapshots/${name}.md`, null as never);
	file.stat = { ctime, mtime: ctime, size: 0 };
	return file as never;
}

const SESSION_12 = { file: fileOf('Session 12'), label: 'Session 12', taken: '2026-12-08T20:00' };
const SESSION_11 = { file: fileOf('Session 11'), label: 'Session 11', taken: '2026-12-01T20:00' };
const LEVEL_5 = { file: fileOf('Level 5'), label: 'Level 5', taken: '2026-11-20T19:00' };
const LIST: FoundSnapshot[] = [SESSION_12, SESSION_11, LEVEL_5];

const groups = (select: HTMLSelectElement): { label: string; options: string[] }[] =>
	Array.from(select.querySelectorAll('optgroup')).map((group) => ({
		label: group.label,
		options: Array.from(group.querySelectorAll('option')).map((option) => option.text),
	}));

describe('drawSnapshotSwitch', () => {
	it('lists the snapshots newest first, one optgroup per month, the compared one chosen', () => {
		const into = document.body.createDiv();
		const { select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		expect(groups(select)).toEqual([
			{ label: 'December 2026', options: ['Session 12', 'Session 11'] },
			{ label: 'November 2026', options: ['Level 5'] },
		]);
		expect(select.value).toBe(LEVEL_5.file.path);
		expect(select.selectedOptions[0]?.text).toBe('Level 5');
	});

	it('is named Compare with by a hidden label for it, never aria-label', () => {
		const into = document.body.createDiv();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const label = element.querySelector('label');
		expect(label?.textContent).toBe('Compare with');
		expect(label?.classList.contains('sheetsmith-sr-only')).toBe(true);
		expect(label?.getAttribute('for')).toBe(select.id);
		expect(select.id).not.toBe('');
		expect(select.hasAttribute('aria-label')).toBe(false);
		// A second switch takes an id of its own.
		const other = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		expect(other.select.id).not.toBe(select.id);
	});

	it('draws the chosen label in a face that ellipsises, and moves with the value', () => {
		const into = document.body.createDiv();
		const drawn = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const { select } = drawn;
		expect(faceOf(select)?.textContent).toBe('Level 5');
		drawn.update(LIST, SESSION_12.file);
		expect(faceOf(select)?.textContent).toBe('Session 12');
	});

	it("takes the note title's rank and the switch class on its wrapper, at the end of where it is drawn", () => {
		const into = document.body.createDiv();
		into.createSpan({ text: 'before' });
		const { element } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		expect(into.lastElementChild).toBe(element);
		expect(element.classList.contains('sheetsmith-snapshot-title')).toBe(true);
		expect(element.classList.contains('sheetsmith-component-label')).toBe(false);
		expect(element.classList.contains('sheetsmith-snapshot-switch')).toBe(true);
	});

	it('reports the file picked, and nothing for a value it does not hold', () => {
		const picked: TFile[] = [];
		const into = document.body.createDiv();
		const { select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, (file) => picked.push(file));
		select.value = SESSION_11.file.path;
		select.dispatchEvent(new Event('change'));
		expect(picked).toEqual([SESSION_11.file]);
	});

	it('touches no option where the list is unchanged, and rewrites them where it changed', () => {
		const into = document.body.createDiv();
		const drawn = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const { select } = drawn;
		const before = Array.from(select.querySelectorAll('option'));
		// A new array holding the same snapshots: the same options.
		drawn.update([...LIST], SESSION_11.file);
		const same = Array.from(select.querySelectorAll('option'));
		expect(same).toHaveLength(before.length);
		same.forEach((option, at) => expect(option).toBe(before[at]));
		expect(select.value).toBe(SESSION_11.file.path);

		// One deleted: its option goes, the others are drawn again.
		drawn.update([SESSION_12, LEVEL_5], LEVEL_5.file);
		expect(groups(select)).toEqual([
			{ label: 'December 2026', options: ['Session 12'] },
			{ label: 'November 2026', options: ['Level 5'] },
		]);
		expect(select.value).toBe(LEVEL_5.file.path);
	});

	it('rewrites the options where only a label changed', () => {
		const into = document.body.createDiv();
		const drawn = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const { select } = drawn;
		drawn.update([SESSION_12, SESSION_11, { ...LEVEL_5, label: 'Level five' }], LEVEL_5.file);
		expect(select.selectedOptions[0]?.text).toBe('Level five');
		expect(faceOf(select)?.textContent).toBe('Level five');
	});
});

describe('switchEntries', () => {
	it('adds the short time to each of two snapshots sharing a label in one month, and to no other', () => {
		const a = { file: fileOf('A'), label: 'Session', taken: '2026-12-08T20:00' };
		const b = { file: fileOf('B'), label: 'Session', taken: '2026-12-01T20:00' };
		// The same label in another month is not a duplicate.
		const c = { file: fileOf('C'), label: 'Session', taken: '2026-11-20T19:00' };
		const texts = switchEntries([a, b, c]).map((entry) => entry.text);
		expect(texts).toEqual([
			`Session · ${readableTime(a.taken, 'short') ?? ''}`,
			`Session · ${readableTime(b.taken, 'short') ?? ''}`,
			'Session',
		]);
	});

	it("reads a snapshot with no stamp by its file's creation, for its month and its time", () => {
		const created = new Date(2026, 11, 3, 9, 15).getTime();
		const a = { file: fileOf('A', created), label: 'Session', taken: null };
		const b = { file: fileOf('B'), label: 'Session', taken: '2026-12-08T20:00' };
		const [first] = switchEntries([b, a]).slice(1);
		expect(first?.month).toBe('December 2026');
		expect(first?.text).toBe(`Session · ${readableTime(new Date(created), 'short') ?? ''}`);
	});
});

describe('withCompared and offersSwitch', () => {
	it('puts the compared snapshot first where the list lacks it, and leaves a list holding it alone', () => {
		expect(withCompared(LIST, LEVEL_5)).toEqual(LIST);
		const gone = { file: fileOf('Gone'), label: 'Gone', taken: null };
		expect(withCompared(LIST, gone)).toEqual([gone, ...LIST]);
	});

	it('offers a switch from two snapshots, never for one', () => {
		expect(offersSwitch([LEVEL_5])).toBe(false);
		expect(offersSwitch([SESSION_12, LEVEL_5])).toBe(true);
	});
});

describe('the whole heading as the target', () => {
	const metaLine = (): HTMLElement => {
		const meta = document.body.createDiv('sheetsmith-snapshot-meta');
		meta.createSpan({ cls: 'sheetsmith-snapshot-meta-date', text: 'November 20, 2026, 7:00 PM' });
		return meta;
	};

	it('adopts the meta line after the select, readable: not hidden and not the select\'s description', () => {
		const into = document.body.createDiv();
		const meta = metaLine();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined, meta);
		expect(meta.parentElement).toBe(element);
		expect(select.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(element.lastElementChild).toBe(meta);
		expect(meta.hasAttribute('aria-hidden')).toBe(false);
		expect(meta.closest('[aria-hidden]')).toBeNull();
		expect(select.hasAttribute('aria-describedby')).toBe(false);
		// The name stays the hidden label's, the value the snapshot's.
		expect(select.labels[0]?.textContent).toBe('Compare with');
		expect(select.hasAttribute('aria-label')).toBe(false);
	});

	it('keeps the adopted meta across an update', () => {
		const into = document.body.createDiv();
		const meta = metaLine();
		const drawn = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined, meta);
		drawn.update(LIST, SESSION_12.file);
		expect(meta.parentElement).toBe(drawn.element);
	});

	it('routes no press to showPicker and marks no focus class: the select is the target and the ring', () => {
		const into = document.body.createDiv();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined, metaLine());
		const before = element.className;
		const acted: string[] = [];
		select.showPicker = () => acted.push('picker');
		element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		select.focus();
		select.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown' }));
		expect(acted).toEqual([]);
		expect(element.className).toBe(before);
	});
});

describe('the hidden name under the real stylesheet', () => {
	it("keeps its own case at the title rank, which transforms nothing, so it is read Compare with", () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles.css'), 'utf8'));
		document.adoptedStyleSheets = [sheet];
		try {
			const heading = document.body.createDiv('sheetsmith-view').createDiv('sheetsmith-snapshot-heading');
			const { element, select } = drawSnapshotSwitch(heading, LIST, LEVEL_5.file, () => undefined);
			const label = select.labels[0] as HTMLElement;
			expect(getComputedStyle(element).textTransform).toBe('none');
			expect(getComputedStyle(label).textTransform).toBe('none');
		} finally {
			document.adoptedStyleSheets = [];
		}
	});

	it('pads the fill and the ring off the text and hands the padding back, so no state moves a word', () => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles.css'), 'utf8'));
		document.adoptedStyleSheets = [sheet];
		try {
			// The app's two sizes, which the plugin's stylesheet only names.
			const app = new CSSStyleSheet();
			app.replaceSync('body { --size-2-2: 4px; --size-4-2: 8px; }');
			document.adoptedStyleSheets = [app, sheet];
			const heading = document.body.createDiv('sheetsmith-view').createDiv('sheetsmith-snapshot-heading');
			const { element } = drawSnapshotSwitch(heading, LIST, LEVEL_5.file, () => undefined);
			const style = getComputedStyle(element);
			// A hover row's padding, Obsidian's own file list's 4px over 8px.
			expect([style.paddingTop, style.paddingLeft, style.paddingBottom]).toEqual(['4px', '8px', '4px']);
			// And handed back by the block's own rule, read as written, since
			// the test DOM resolves no `calc()`.
			const block = Array.from(sheet.cssRules).find(
				(rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === '.sheetsmith-snapshot-heading > .sheetsmith-snapshot-switch',
			);
			const margin = (name: string) => block?.style.getPropertyValue(name).replace(/\s+/g, ' ') ?? null;
			expect([margin('margin-block'), margin('margin-inline-start')]).toEqual(['calc(-1 * var(--size-2-2))', 'calc(-1 * var(--size-4-2))']);
		} finally {
			document.adoptedStyleSheets = [];
		}
	});
});
