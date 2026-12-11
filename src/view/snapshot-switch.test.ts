// @vitest-environment happy-dom
import type { TFile } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import type { FoundSnapshot } from '../snapshot-scan';
import { readableTime } from '../snapshot-time';
import { TFile as StubFile } from '../test/obsidian-stub';
import { faceOf } from '../test/select-face';
import { drawSnapshotSwitch, offersSwitch, SWITCH_FOCUSED_CLASS, switchEntries, withCompared } from './snapshot-switch';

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

	it('takes the label rank and the switch class on its wrapper, at the end of where it is drawn', () => {
		const into = document.body.createDiv();
		into.createSpan({ text: 'before' });
		const { element } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		expect(into.lastElementChild).toBe(element);
		expect(element.classList.contains('sheetsmith-component-label')).toBe(true);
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

describe('a press on the chevron', () => {
	it('focuses the select and opens its picker, as a press beside a Card dropdown does', () => {
		const into = document.body.createDiv();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const acted: string[] = [];
		select.focus = () => acted.push('focus');
		select.showPicker = () => acted.push('picker');
		// The chevron is the wrapper's ::after, so its press targets the wrapper.
		element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(acted).toEqual(['focus', 'picker']);
	});

	it('falls back to focus where the platform refuses the picker', () => {
		const into = document.body.createDiv();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const acted: string[] = [];
		select.focus = () => acted.push('focus');
		select.showPicker = () => {
			throw new Error('NotAllowedError');
		};
		expect(() => element.dispatchEvent(new MouseEvent('click', { bubbles: true }))).not.toThrow();
		expect(acted).toEqual(['focus']);
	});

	it('leaves a press on the select itself to the platform', () => {
		const into = document.body.createDiv();
		const { select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		const acted: string[] = [];
		select.showPicker = () => acted.push('picker');
		select.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(acted).toEqual([]);
	});
});

describe('the focus ring', () => {
	it('marks the wrapper, which holds the chevron, while the select is focus-visible, and not after blur', () => {
		const into = document.body.createDiv();
		const { element, select } = drawSnapshotSwitch(into, LIST, LEVEL_5.file, () => undefined);
		let visible = true;
		select.matches = (selector: string) => (selector === ':focus-visible' ? visible : false);
		select.focus();
		expect(element.classList.contains(SWITCH_FOCUSED_CLASS)).toBe(true);
		select.blur();
		expect(element.classList.contains(SWITCH_FOCUSED_CLASS)).toBe(false);
		visible = false;
		select.focus();
		expect(element.classList.contains(SWITCH_FOCUSED_CLASS)).toBe(false);
		// A key turns a pointer's focus visible.
		visible = true;
		select.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown' }));
		expect(element.classList.contains(SWITCH_FOCUSED_CLASS)).toBe(true);
	});
});
