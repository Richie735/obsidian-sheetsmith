/*
 * The banner that says "you are looking at the past": a snapshot's label at a
 * component label's rank, a muted meta line under it, and a polite live region
 * (`docs/features/character-snapshots.md` § The snapshot view).
 *
 * **Shared by two views since a sheet can compare with a snapshot**
 * (`docs/features/snapshot-compare.md` § The banner): the snapshot view and the
 * sheet in compare say the same thing the same way, so the structure and its
 * classes live here once rather than as a copy in each. What differs is the
 * parts each meta line holds, which the caller hands in: *Read-only* and the
 * character's link on a snapshot, *Comparing* on a sheet.
 *
 * **What the banner is headed with is read here too**, from the snapshot's
 * fields: its label or, without one, the file's name, and its time first on
 * the meta line or, where it has none that reads, no time at all. Both views
 * fall back the same way because neither spells it.
 *
 * **A compare keeps its banner across a redraw** (`docs/features/snapshot-switcher.md`
 * § The select is kept across a redraw): `update` rewrites the meta line in
 * place and keeps the heading line, its end drawer and the live region, so a
 * control in the label's place keeps focus. The snapshot view never calls it.
 *
 * DOM over a root. Its one reach into the app is the locale's moment, through
 * `snapshot-time.ts`, which reads the time.
 */

import type { SnapshotFields } from '../parse/snapshot';
import { readableTime } from '../snapshot-time';

/** The snapshot a banner heads: its fields as read, and its file's name for a missing label. */
export interface BannerSnapshot {
	fields: Partial<SnapshotFields>;
	basename: string;
}

/** One part of the meta line: plain text, or a drawing of its own (a link). */
export type BannerPart = string | ((into: HTMLElement) => void);

/** What the banner hands back: itself, the live region a view speaks through, and its update. */
export interface SnapshotBanner {
	banner: HTMLElement;
	live: HTMLElement;
	/**
	 * Head the same banner with another snapshot: the meta line rewritten, and
	 * the plain label's text where the banner drew it. A label drawn by the
	 * caller's `drawLabel` is the caller's to update.
	 */
	update(snapshot: BannerSnapshot, after: readonly BannerPart[]): void;
}

/** The label's class pair, which a caller drawing in its place reuses (`drawPlainLabel`). */
const LABEL_CLASS = 'sheetsmith-component-label sheetsmith-snapshot-label';

/** What a snapshot is called on its banner and in what is said of it: its label, or its file's name. */
export function snapshotLabel(snapshot: BannerSnapshot): string {
	return snapshot.fields.label ?? snapshot.basename;
}

/** The plain label at the end of `into`, at a component label's rank. */
export function drawPlainLabel(into: HTMLElement, text: string): HTMLElement {
	return into.createDiv({ cls: LABEL_CLASS, text });
}

/**
 * Draw the banner at the end of `root`: the snapshot's label at a component
 * label's rank on its heading line, then its time and `parts` on one muted
 * line, each after the first held to its ` · `, and a polite live region last.
 *
 * `labelEnd`, where given, draws at the heading line's end, after the label:
 * a compare's phone **Back to now** (`compare-chrome.ts`). `drawLabel`, where
 * given, draws in the label's place instead of the plain label: a compare's
 * snapshot switch (`snapshot-switch.ts`). Without it the label is plain, which
 * is all the snapshot view draws.
 */
export function drawSnapshotBanner(
	root: HTMLElement,
	snapshot: BannerSnapshot,
	after: readonly BannerPart[],
	labelEnd?: (into: HTMLElement) => void,
	drawLabel?: (into: HTMLElement, text: string) => void,
): SnapshotBanner {
	const banner = root.createDiv('sheetsmith-snapshot-banner');
	const heading = banner.createDiv('sheetsmith-snapshot-heading');
	const plain = drawLabel === undefined ? drawPlainLabel(heading, snapshotLabel(snapshot)) : null;
	drawLabel?.(heading, snapshotLabel(snapshot));
	labelEnd?.(heading);
	const meta = banner.createDiv('sheetsmith-snapshot-meta');
	drawMeta(meta, snapshot, after);
	const live = banner.createSpan('sheetsmith-sr-only');
	live.setAttribute('aria-live', 'polite');
	return {
		banner,
		live,
		update(next, parts) {
			plain?.setText(snapshotLabel(next));
			meta.empty();
			drawMeta(meta, next, parts);
		},
	};
}

/** The meta line's parts: the time first where it reads, then `after`. */
function drawMeta(meta: HTMLElement, snapshot: BannerSnapshot, after: readonly BannerPart[]): void {
	const { fields } = snapshot;
	const time = fields.taken === undefined ? null : readableTime(fields.taken);
	const parts = time === null ? after : [time, ...after];
	// Every part after the first in a span of its own with its separator, held
	// to one line, so a wrap breaks before a dot and never after one.
	parts.forEach((part, index) => {
		let into: HTMLElement = meta;
		if (index > 0) {
			meta.appendText(' ');
			into = meta.createSpan({ cls: 'sheetsmith-snapshot-meta-part', text: '· ' });
		}
		if (typeof part === 'string') into.appendText(part);
		else part(into);
	});
}
