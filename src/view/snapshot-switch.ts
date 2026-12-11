/*
 * The compare banner's snapshot name as a dropdown of the character's
 * snapshots (`docs/features/snapshot-switcher.md`): a native select, newest
 * first, one `<optgroup>` per month, the compared one chosen, named by a
 * visually hidden *Compare with* label and drawn through a face that
 * ellipsises (`ui/select-face.ts`).
 *
 * **Kept across every compare redraw, and updated in place** (§ The select is
 * kept across a redraw). Removing the element is the one thing that drops
 * focus and closes an open iOS picker under the reader, so `update` rewrites
 * the options only where the list changed, then sets the value. A redraw whose
 * list is the same touches no option, so an open list is left alone.
 *
 * **Named by a `<label for>`, never `aria-label`**: the app draws a tooltip for
 * every `aria-label`, and the snapshots window's rows were moved off it for
 * that reason. The visible text is the value, so the spoken name and value
 * are what is on screen (WCAG 2.5.3).
 *
 * It draws and reports a pick; what a pick does is the compare's
 * (`compare-session.ts`). The months and the times are read the way the
 * snapshots window reads them (`snapshot-time.ts`), so one snapshot is filed
 * under one month in both.
 */

import type { TFile } from 'obsidian';
import type { FoundSnapshot } from '../snapshot-scan';
import { monthOf, readableTime } from '../snapshot-time';
import { drawSelectFace } from '../ui/select-face';

/** The class on the switch's wrapper, which carries the label's rank and the chevron. */
export const SWITCH_CLASS = 'sheetsmith-snapshot-switch';

/** The class on the select itself. `-select`, so `styles.test.ts` holds its scope. */
export const SWITCH_SELECT_CLASS = 'sheetsmith-snapshot-switch-select';
/** On the wrapper while its select is `:focus-visible`: the ring is drawn there. */
export const SWITCH_FOCUSED_CLASS = 'sheetsmith-snapshot-switch-focused';

/**
 * Whether `select` is focused and the platform would show its focus. An engine
 * that cannot parse `:focus-visible` throws; there the ring follows focus alone.
 */
function focusVisible(select: HTMLSelectElement): boolean {
	if (select.ownerDocument.activeElement !== select) return false;
	try {
		return select.matches(':focus-visible');
	} catch {
		return true;
	}
}

/** What the banner holds of the switch between draws. */
export interface SnapshotSwitch {
	/** The wrapper, which takes the plain label's place on the heading line. */
	element: HTMLElement;
	select: HTMLSelectElement;
	/** Rewrite the options where the list changed, and choose `compared`. */
	update(list: readonly FoundSnapshot[], compared: TFile): void;
}

/** One option as drawn: which file, what it says, and which month it is under. */
interface Entry {
	path: string;
	text: string;
	month: string;
}

/** Tells one switch's select id from the next one's, for its `<label for>`. */
let drawn = 0;

/**
 * `list` with the compared snapshot first where the list no longer holds it
 * (its `sheet-snapshot` link edited away mid-compare), so the select never
 * shows another snapshot as chosen.
 */
export function withCompared(list: readonly FoundSnapshot[], compared: FoundSnapshot): FoundSnapshot[] {
	return list.some((one) => one.file === compared.file) ? [...list] : [compared, ...list];
}

/** Whether the list offers a choice: one snapshot is drawn as the plain label. */
export function offersSwitch(list: readonly FoundSnapshot[]): boolean {
	return list.length > 1;
}

/**
 * Each snapshot's option: its label, grouped by month, and ` · <short time>`
 * added to each of two or more that share a label in one month, so the list
 * never shows two identical entries.
 */
export function switchEntries(list: readonly FoundSnapshot[]): Entry[] {
	const months = list.map((one) => monthOf(one.taken, one.file.stat.ctime));
	const shared = new Map<string, number>();
	const key = (at: number): string => `${months[at] ?? ''}\n${list[at]?.label ?? ''}`;
	list.forEach((_one, at) => shared.set(key(at), (shared.get(key(at)) ?? 0) + 1));
	return list.map((one, at) => {
		const month = months[at] ?? '';
		if ((shared.get(key(at)) ?? 0) < 2) return { path: one.file.path, text: one.label, month };
		// A stamp that does not read falls back to the file's creation, as the month does.
		const time =
			(one.taken === null ? null : readableTime(one.taken, 'short')) ??
			readableTime(new Date(one.file.stat.ctime), 'short');
		return { path: one.file.path, text: time === null ? one.label : `${one.label} · ${time}`, month };
	});
}

/** Whether two option lists draw the same options in the same groups. */
function sameEntries(a: readonly Entry[], b: readonly Entry[]): boolean {
	return (
		a.length === b.length &&
		a.every((one, at) => one.path === b[at]?.path && one.text === b[at]?.text && one.month === b[at]?.month)
	);
}

/**
 * Draw the switch at the end of `into`: the hidden *Compare with* label, then
 * the select in its face's stack. `onPick` hears the file chosen; choosing the
 * chosen option again fires nothing, which is the platform's own no-op.
 */
export function drawSnapshotSwitch(
	into: HTMLElement,
	list: readonly FoundSnapshot[],
	compared: TFile,
	onPick: (file: TFile) => void,
): SnapshotSwitch {
	const element = into.createDiv(`sheetsmith-component-label ${SWITCH_CLASS}`);
	const id = `sheetsmith-snapshot-switch-${++drawn}`;
	element.createEl('label', { cls: 'sheetsmith-sr-only', text: 'Compare with', attr: { for: id } });
	const select = element.createEl('select', { cls: SWITCH_SELECT_CLASS });
	select.id = id;
	const refresh = drawSelectFace(select);

	let entries: Entry[] = [];
	let files = new Map<string, TFile>();

	const update = (next: readonly FoundSnapshot[], chosen: TFile): void => {
		files = new Map(next.map((one) => [one.file.path, one.file]));
		const wanted = switchEntries(next);
		if (!sameEntries(entries, wanted)) {
			entries = wanted;
			select.replaceChildren();
			// One group per month in the order its first snapshot comes, as the
			// window groups its rows, so a month is never listed twice.
			const groups = new Map<string, HTMLOptGroupElement>();
			for (const entry of entries) {
				let group = groups.get(entry.month);
				if (group === undefined) {
					group = select.createEl('optgroup');
					group.label = entry.month;
					groups.set(entry.month, group);
				}
				group.createEl('option', { text: entry.text, value: entry.path });
			}
		}
		select.value = chosen.path;
		refresh();
	};

	select.addEventListener('change', () => {
		const file = files.get(select.value);
		if (file !== undefined) onPick(file);
	});
	// **A press on the chevron opens the list.** The chevron is the wrapper's
	// `::after`, outside the select's box (a select carries no pseudo-element),
	// so without this it is a dead target beside the select. Routed as a Card's
	// press beside its dropdown is (`components/card-face.ts`): focus, so a
	// dismissed picker leaves the keyboard there, then the picker, which throws
	// where the platform will not honour it, leaving the focus as the fallback.
	element.addEventListener('click', (event) => {
		if (event.target !== element) return;
		select.focus();
		try {
			select.showPicker();
		} catch {
			// Focused, which is the outcome where no picker can open.
		}
	});
	// **The ring is the wrapper's**, so it holds the chevron too: marked while
	// the select is `:focus-visible`, read again on each focus change and key,
	// since a key press is what turns a pointer's focus visible.
	const ring = (): void => {
		element.classList.toggle(SWITCH_FOCUSED_CLASS, focusVisible(select));
	};
	select.addEventListener('focus', ring);
	select.addEventListener('blur', ring);
	select.addEventListener('keyup', ring);
	update(list, compared);
	return { element, select, update };
}
