/*
 * The banner that says "you are looking at the past": a panel holding a
 * *Snapshot · 21 days ago* chip, the snapshot's label at the note title's rank,
 * a muted meta line (under it in the snapshot view, after it on a compare's
 * one line), and a polite live region
 * (`docs/features/character-snapshots.md` § The snapshot view,
 * `docs/features/snapshot-banner.md` § The heading).
 *
 * **Shared by two views since a sheet can compare with a snapshot**
 * (`docs/features/snapshot-compare.md` § The banner): the snapshot view and the
 * sheet in compare say the same thing the same way, so the structure and its
 * classes live here once rather than as a copy in each. What differs is the
 * parts the chip and the meta line hold, which the caller hands in:
 * *Read-only* on the chip and the character's link on the meta on a snapshot,
 * and nothing after the date on a sheet in compare.
 *
 * **What the banner is headed with is read here too**, from the snapshot's
 * fields: its label or, without one, the file's name, and its time first on
 * the meta line or, where it has none that reads, no time at all, and its age
 * on the chip the same way. Both views fall back the same way because neither
 * spells it.
 *
 * **A compare keeps its banner across a redraw** (`docs/features/snapshot-switcher.md`
 * § The select is kept across a redraw): `update` rewrites the chip and the
 * meta line in place and keeps the heading line, its end drawer and the live region, so a
 * control in the label's place keeps focus. The snapshot view never calls it.
 *
 * DOM over a root. Two reaches into the app: the locale's moment, through
 * `snapshot-time.ts`, which reads the time and the age; and `setIcon`, which
 * draws the chip's history glyph.
 */

import { setIcon } from 'obsidian';
import type { SnapshotFields } from '../parse/snapshot';
import { readableTime, snapshotAge } from '../snapshot-time';

/** The snapshot a banner heads: its fields as read, and its file's name for a missing label. */
export interface BannerSnapshot {
	fields: Partial<SnapshotFields>;
	basename: string;
}

/** One part of the meta line: plain text, or a drawing of its own (a link). */
export type BannerPart = string | ((into: HTMLElement) => void);

/**
 * What a view adds to the banner: the chip's words after *Snapshot* and the
 * age (*Read-only* on a snapshot's own view), and the meta line's parts after
 * the date (the character's link there; nothing in compare).
 */
export interface BannerParts {
	chip: readonly string[];
	meta: readonly BannerPart[];
	/**
	 * Whether the chip carries the snapshot's time too: a compare's, whose
	 * phone draws the date there in place of the meta line
	 * (`docs/features/snapshot-banner.md` § Owner amendment, 2026-12-12).
	 * The stylesheet shows it at that width only.
	 */
	dated?: boolean;
}

/** What the banner hands back: itself, the live region a view speaks through, and its update. */
export interface SnapshotBanner {
	banner: HTMLElement;
	live: HTMLElement;
	/**
	 * Head the same banner with another snapshot: the chip and the meta line
	 * rewritten, and the plain label's text where the banner drew it. A label
	 * drawn by the caller's `drawLabel` is the caller's to update.
	 */
	update(snapshot: BannerSnapshot, parts: BannerParts): void;
	/**
	 * Put the meta line back where the banner draws it, after the heading line,
	 * from wherever a `drawLabel` adopted it: a compare's switch giving way to
	 * the plain label. The same element, so its contents stay.
	 */
	releaseMeta(): void;
}

/**
 * The label's class pair, which a caller drawing in its place reuses
 * (`drawPlainLabel`): the note title's rank, not a component label's
 * (`docs/features/snapshot-banner.md`, owner point 2).
 */
const LABEL_CLASS = 'sheetsmith-snapshot-title sheetsmith-snapshot-label';

/** What a snapshot is called on its banner and in what is said of it: its label, or its file's name. */
export function snapshotLabel(snapshot: BannerSnapshot): string {
	return snapshot.fields.label ?? snapshot.basename;
}

/** The plain label at the end of `into`, at the note title's rank. */
export function drawPlainLabel(into: HTMLElement, text: string): HTMLElement {
	return into.createDiv({ cls: LABEL_CLASS, text });
}

/**
 * Draw the banner at the end of `root`: the chip, then the snapshot's label at
 * the note title's rank on its heading line, then its time and `parts.meta` on
 * one muted line, each after the first held to its ` · `, and a polite live
 * region last.
 *
 * `labelEnd`, where given, draws at the heading line's end, after the label:
 * a compare's phone **Back to now** (`compare-chrome.ts`). `drawLabel`, where
 * given, draws in the label's place instead of the plain label: a compare's
 * snapshot switch (`snapshot-switch.ts`). It is handed the meta line too, which
 * a switch adopts into its block so the whole heading is one press
 * (`docs/features/snapshot-switcher.md` § Amendment); `update` rewrites the
 * meta in place wherever it sits. Without it the label is plain and the meta
 * stays the banner's, which is all the snapshot view draws.
 */
export function drawSnapshotBanner(
	root: HTMLElement,
	snapshot: BannerSnapshot,
	parts: BannerParts,
	labelEnd?: (into: HTMLElement) => void,
	drawLabel?: (into: HTMLElement, text: string, meta: HTMLElement) => void,
): SnapshotBanner {
	const banner = root.createDiv('sheetsmith-snapshot-banner');
	// First, and outside the switch's press target, so it is read before it.
	const chip = banner.createDiv('sheetsmith-snapshot-chip');
	const icon = chip.createSpan('sheetsmith-snapshot-chip-icon');
	icon.setAttribute('aria-hidden', 'true');
	setIcon(icon, 'history');
	const words = chip.createSpan('sheetsmith-snapshot-chip-words');
	const date = parts.dated === true ? chip.createSpan('sheetsmith-snapshot-chip-date') : null;
	writeChip(words, date, snapshot, parts.chip);
	const heading = banner.createDiv('sheetsmith-snapshot-heading');
	// Drawn before the label so a caller's label can adopt it; it stays here,
	// after the heading, unless one does.
	const meta = banner.createDiv('sheetsmith-snapshot-meta');
	drawMeta(meta, snapshot, parts.meta);
	const plain = drawLabel === undefined ? drawPlainLabel(heading, snapshotLabel(snapshot)) : null;
	drawLabel?.(heading, snapshotLabel(snapshot), meta);
	labelEnd?.(heading);
	const live = banner.createSpan('sheetsmith-sr-only');
	live.setAttribute('aria-live', 'polite');
	return {
		banner,
		live,
		update(next, nextParts) {
			plain?.setText(snapshotLabel(next));
			writeChip(words, date, next, nextParts.chip);
			meta.empty();
			drawMeta(meta, next, nextParts.meta);
		},
		releaseMeta() {
			if (meta.previousElementSibling !== heading) heading.after(meta);
		},
	};
}

/**
 * The chip's words: *Snapshot*, its age where its stamp reads, then `after`,
 * joined by ` · `. The age is read at each draw and does not tick.
 *
 * **Where an age follows, *Snapshot ·* is a span of its own**, which a
 * compare's phone chip keeps in its name and drops from sight, so the chip
 * there reads the glyph, the age and the date. The words' text is the same
 * either way. `date`, where the chip has one, is the time after a ` · `, or
 * empty where the stamp does not read.
 */
function writeChip(words: HTMLElement, date: HTMLElement | null, snapshot: BannerSnapshot, after: readonly string[]): void {
	const { taken } = snapshot.fields;
	const age = snapshotAge(taken);
	words.empty();
	if (age === null) words.setText(['Snapshot', ...after].join(' · '));
	else {
		words.createSpan({ cls: 'sheetsmith-snapshot-chip-kind', text: 'Snapshot · ' });
		words.appendText([age, ...after].join(' · '));
	}
	const time = taken === undefined ? null : readableTime(taken);
	date?.setText(time === null ? '' : ` · ${time}`);
}

/**
 * The meta line's parts: the time first where it reads, then `after`. **A wrap
 * breaks only between parts, and never before a dot**: each part is held to
 * one line in a span of its own, the time in its own span inside the first,
 * and the separator ends the part before it, so a narrow phone moves a whole
 * part down, never splits a date, and never starts a line with `·` (§ The date
 * never breaks inside a part). Shared with the snapshot view, deliberately, so
 * the two meta lines cannot drift.
 */
function drawMeta(meta: HTMLElement, snapshot: BannerSnapshot, after: readonly BannerPart[]): void {
	const { fields } = snapshot;
	const time = fields.taken === undefined ? null : readableTime(fields.taken);
	const parts: BannerPart[] = time === null ? [...after] : [(into) => into.createSpan({ cls: 'sheetsmith-snapshot-meta-date', text: time }), ...after];
	parts.forEach((part, index) => {
		if (index > 0) meta.appendText(' ');
		const followed = index < parts.length - 1;
		const held = meta.createSpan('sheetsmith-snapshot-meta-part');
		// A written part and its dot are one text run, so the engine lays the
		// span out as one fragment: Chromium hands back a client rect per text
		// node, and two read as a break the line never made.
		if (typeof part === 'string') {
			held.setText(followed ? `${part} ·` : part);
			return;
		}
		part(held);
		if (followed) held.appendText(' ·');
	});
}
