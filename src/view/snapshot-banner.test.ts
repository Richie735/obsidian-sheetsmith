// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readableTime } from '../snapshot-time';
import { drawSnapshotBanner, snapshotLabel } from './snapshot-banner';

/*
 * The banner a snapshot and a compare share (`docs/features/snapshot-compare.md`
 * § The banner): what it is headed with, where the time goes, and the drawer at
 * the heading line's end.
 */

afterEach(() => {
	document.body.replaceChildren();
});

const TAKEN = '2026-12-07T14:32';

function meta(root: HTMLElement): string | undefined {
	return root.querySelector('.sheetsmith-snapshot-meta')?.textContent ?? undefined;
}

describe('snapshotLabel', () => {
	it("says the snapshot's label where it has one", () => {
		expect(snapshotLabel({ fields: { label: 'Level 5' }, basename: 'Mira - Level 5' })).toBe('Level 5');
	});

	it("falls back to the file's name where it has none", () => {
		expect(snapshotLabel({ fields: {}, basename: 'Mira - Session 12' })).toBe('Mira - Session 12');
	});
});

describe('drawSnapshotBanner', () => {
	it('heads the banner with the label, or the basename without one', () => {
		const root = document.body.createDiv();
		drawSnapshotBanner(root, { fields: { label: 'Level 5' }, basename: 'Mira - Level 5' }, []);
		drawSnapshotBanner(root, { fields: {}, basename: 'Mira - Session 12' }, []);
		const labels = Array.from(root.querySelectorAll('.sheetsmith-snapshot-heading > .sheetsmith-snapshot-label'));
		expect(labels.map((el) => el.textContent)).toEqual(['Level 5', 'Mira - Session 12']);
	});

	it('puts the time first on the meta line, each part held to the dot after it', () => {
		const root = document.body.createDiv();
		const time = readableTime(TAKEN);
		expect(time).not.toBeNull();
		drawSnapshotBanner(root, { fields: { label: 'Level 5', taken: TAKEN }, basename: 'x' }, ['Comparing']);
		expect(meta(root)).toBe(`${time} · Comparing`);
		const held = Array.from(root.querySelectorAll('.sheetsmith-snapshot-meta-part'));
		expect(held.map((el) => el.textContent)).toEqual([`${time} ·`, 'Comparing']);
	});

	it('omits the time where there is none, or none that reads', () => {
		const root = document.body.createDiv();
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'A' }, basename: 'a' }, ['Read-only']);
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'B', taken: 'yesterday' }, basename: 'b' }, ['Read-only']);
		const lines = Array.from(root.querySelectorAll('.sheetsmith-snapshot-meta')).map((el) => el.textContent);
		expect(lines).toEqual(['Read-only', 'Read-only']);
	});

	it('draws a part that draws itself, in its own held span', () => {
		const root = document.body.createDiv();
		drawSnapshotBanner(root, { fields: {}, basename: 'a' }, ['Read-only', (into) => into.createEl('a', { text: 'Aramil' })]);
		const part = root.querySelectorAll('.sheetsmith-snapshot-meta-part')[1];
		expect(part?.querySelector('a')?.textContent).toBe('Aramil');
		expect(meta(root)).toBe('Read-only · Aramil');
	});

	it('draws labelEnd at the heading line’s end, after the label, and nothing there without it', () => {
		const root = document.body.createDiv();
		drawSnapshotBanner(root, { fields: { label: 'Level 5' }, basename: 'x' }, [], (into) =>
			into.createEl('button', { cls: 'sheetsmith-test-end', text: 'Back to now' }),
		);
		const heading = root.querySelector('.sheetsmith-snapshot-heading');
		expect(Array.from(heading?.children ?? []).map((el) => el.className)).toEqual([
			'sheetsmith-component-label sheetsmith-snapshot-label',
			'sheetsmith-test-end',
		]);

		const plain = document.body.createDiv();
		drawSnapshotBanner(plain, { fields: { label: 'Level 5' }, basename: 'x' }, []);
		expect(plain.querySelector('.sheetsmith-snapshot-heading')?.children.length).toBe(1);
	});

	it('draws drawLabel in the label’s place, before labelEnd, and no plain label with it', () => {
		const root = document.body.createDiv();
		drawSnapshotBanner(
			root,
			{ fields: { label: 'Level 5' }, basename: 'x' },
			[],
			(into) => into.createEl('button', { cls: 'sheetsmith-test-end' }),
			(into, text) => into.createEl('select', { cls: 'sheetsmith-test-switch', attr: { 'data-text': text } }),
		);
		const heading = root.querySelector('.sheetsmith-snapshot-heading');
		expect(Array.from(heading?.children ?? []).map((el) => el.className)).toEqual(['sheetsmith-test-switch', 'sheetsmith-test-end']);
		expect(heading?.firstElementChild?.getAttribute('data-text')).toBe('Level 5');
		expect(root.querySelector('.sheetsmith-snapshot-label')).toBeNull();
	});

	it('updates in place: the meta line and a plain label rewritten, the heading, its drawer and the live region kept', () => {
		const root = document.body.createDiv();
		const drawn = drawSnapshotBanner(root, { fields: { label: 'Level 5', taken: TAKEN }, basename: 'x' }, ['Comparing'], (into) =>
			into.createEl('button', { cls: 'sheetsmith-test-end' }),
		);
		const heading = root.querySelector('.sheetsmith-snapshot-heading');
		const label = root.querySelector('.sheetsmith-snapshot-label');
		const end = root.querySelector('.sheetsmith-test-end');
		drawn.update({ fields: { label: 'Session 12' }, basename: 'y' }, ['Comparing']);
		expect(root.querySelector('.sheetsmith-snapshot-heading')).toBe(heading);
		expect(root.querySelector('.sheetsmith-snapshot-label')).toBe(label);
		expect(label?.textContent).toBe('Session 12');
		expect(root.querySelector('.sheetsmith-test-end')).toBe(end);
		expect(meta(root)).toBe('Comparing');
		expect(drawn.banner.lastElementChild).toBe(drawn.live);
		expect(root.querySelectorAll('.sheetsmith-snapshot-banner')).toHaveLength(1);
	});

	it('leaves a label drawn by drawLabel to its caller on update', () => {
		const root = document.body.createDiv();
		const drawn = drawSnapshotBanner(root, { fields: { label: 'Level 5' }, basename: 'x' }, [], undefined, (into, text) =>
			into.createDiv({ cls: 'sheetsmith-test-switch', text }),
		);
		drawn.update({ fields: { label: 'Session 12' }, basename: 'y' }, []);
		expect(root.querySelector('.sheetsmith-test-switch')?.textContent).toBe('Level 5');
	});

	it('holds the date to one line in a span of its own, and each part to the dot after it, for any view', () => {
		const root = document.body.createDiv();
		const time = readableTime(TAKEN);
		// The snapshot view's parts and a compare's, drawn by the one function.
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'A', taken: TAKEN }, basename: 'a' }, ['Read-only', (into) => into.createEl('a', { text: 'Mira' })]);
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'B', taken: TAKEN }, basename: 'b' }, ['Comparing']);
		const lines = Array.from(root.querySelectorAll('.sheetsmith-snapshot-meta'));
		const read = (line: Element) =>
			Array.from(line.children).map((el) => `${el.className}=${el.textContent ?? ''}`);
		expect(lines.map(read)).toEqual([
			[`sheetsmith-snapshot-meta-part=${time ?? ''} ·`, 'sheetsmith-snapshot-meta-part=Read-only ·', 'sheetsmith-snapshot-meta-part=Mira'],
			[`sheetsmith-snapshot-meta-part=${time ?? ''} ·`, 'sheetsmith-snapshot-meta-part=Comparing'],
		]);
		// The date in a span of its own, first in the first part.
		expect(lines.map((line) => line.firstElementChild?.firstElementChild?.className ?? null)).toEqual([
			'sheetsmith-snapshot-meta-date',
			'sheetsmith-snapshot-meta-date',
		]);
	});

	it('never begins a part with its separator, so a wrapped line never starts with a dot, for any view', () => {
		// The meta line breaks only between parts, so where a part starts is
		// where a wrapped line can start. The dot ends the part before it:
		// the 380px phone shot had "· Comparing" on a line of its own.
		const root = document.body.createDiv();
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'A', taken: TAKEN }, basename: 'a' }, ['Read-only', (into) => into.createEl('a', { text: 'Mira' })]);
		drawSnapshotBanner(root.createDiv(), { fields: { label: 'B', taken: TAKEN }, basename: 'b' }, ['Comparing']);
		for (const line of Array.from(root.querySelectorAll('.sheetsmith-snapshot-meta'))) {
			const parts = Array.from(line.children).map((el) => el.textContent ?? '');
			expect(parts.length).toBeGreaterThan(1);
			expect(parts.filter((text) => text.startsWith('·'))).toEqual([]);
			expect(parts.slice(0, -1).every((text) => text.endsWith(' ·'))).toBe(true);
		}
	});

	it('draws a written part and its dot as one text run, so the engine lays it out as one fragment', () => {
		// Chromium gives an inline one client rect per text node it holds, even
		// on one line: "· " and "Comparing" as two nodes read as two rects at
		// 380px, which is what the vault check's one-line test counted.
		const root = document.body.createDiv();
		drawSnapshotBanner(root, { fields: { label: 'A' }, basename: 'a' }, ['Read-only', 'Comparing']);
		const parts = Array.from(root.querySelectorAll('.sheetsmith-snapshot-meta-part'));
		expect(parts.map((part) => Array.from(part.childNodes).map((node) => node.textContent))).toEqual([['Read-only ·'], ['Comparing']]);
	});

	it('hands drawLabel the meta line to adopt, and rewrites it in place wherever it sits', () => {
		const root = document.body.createDiv();
		let adopted: HTMLElement | null = null;
		const drawn = drawSnapshotBanner(root, { fields: { label: 'Level 5', taken: TAKEN }, basename: 'x' }, ['Comparing'], undefined, (into, text, line) => {
			const block = into.createDiv({ cls: 'sheetsmith-test-switch', text });
			block.appendChild(line);
			adopted = line;
		});
		const block = root.querySelector('.sheetsmith-test-switch');
		expect(adopted).not.toBeNull();
		expect(root.querySelector('.sheetsmith-snapshot-meta')?.parentElement).toBe(block);
		drawn.update({ fields: { label: 'Session 12', taken: '2026-12-08T20:00' }, basename: 'y' }, ['Comparing']);
		const line = root.querySelector('.sheetsmith-snapshot-meta');
		expect(line).toBe(adopted);
		expect(line?.parentElement).toBe(block);
		expect(line?.textContent).toBe(`${readableTime('2026-12-08T20:00') ?? ''} · Comparing`);
	});

	it('puts an adopted meta line back after the heading on releaseMeta, the same element', () => {
		const root = document.body.createDiv();
		const drawn = drawSnapshotBanner(root, { fields: { label: 'Level 5', taken: TAKEN }, basename: 'x' }, ['Comparing'], undefined, (into, text, adopted) => {
			into.createDiv({ cls: 'sheetsmith-test-switch', text }).appendChild(adopted);
		});
		const line = root.querySelector('.sheetsmith-snapshot-meta');
		// Adopted first, so the release below has somewhere to bring it back from.
		expect(line?.parentElement?.classList.contains('sheetsmith-test-switch')).toBe(true);
		drawn.releaseMeta();
		expect(line?.parentElement).toBe(drawn.banner);
		expect(line?.previousElementSibling?.classList.contains('sheetsmith-snapshot-heading')).toBe(true);
		expect(line?.closest('.sheetsmith-test-switch')).toBeNull();
		expect(drawn.banner.lastElementChild).toBe(drawn.live);
		// Releasing a line already in place moves nothing.
		drawn.releaseMeta();
		expect(line?.previousElementSibling?.classList.contains('sheetsmith-snapshot-heading')).toBe(true);
	});

	it("keeps the meta line the banner's own, after the heading, where no drawLabel takes the label", () => {
		const root = document.body.createDiv();
		const { banner } = drawSnapshotBanner(root, { fields: { label: 'Level 5', taken: TAKEN }, basename: 'x' }, ['Read-only']);
		const line = root.querySelector('.sheetsmith-snapshot-meta');
		expect(line?.parentElement).toBe(banner);
		expect(line?.previousElementSibling?.classList.contains('sheetsmith-snapshot-heading')).toBe(true);
		expect(line?.closest('.sheetsmith-snapshot-switch')).toBeNull();
	});

	it('ends with a polite live region and hands it back', () => {
		const root = document.body.createDiv();
		const { banner, live } = drawSnapshotBanner(root, { fields: {}, basename: 'a' }, []);
		expect(banner.parentElement).toBe(root);
		expect(banner.lastElementChild).toBe(live);
		expect(live.getAttribute('aria-live')).toBe('polite');
		expect(live.classList.contains('sheetsmith-sr-only')).toBe(true);
	});
});
