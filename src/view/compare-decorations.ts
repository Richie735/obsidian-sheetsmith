/*
 * The marks a snapshot compare paints onto a drawn sheet
 * (`docs/features/snapshot-compare.md` § The marks, § Records, § Parts added
 * since).
 *
 * **A pass after the render, like the in-play tint beside it**
 * (`placement-decorations.ts`), and for that pass's reason: a component draws
 * its own parts and stamps where each sits (`components/compare-part.ts`),
 * and what it cannot know is that the sheet is comparing. So the plan's marks
 * land here, found by the part a component stamped inside the cell carrying
 * its id, or on the placement where a mark names no part.
 *
 * **The compare classes are never the in-play ones**: the in-play pass and its
 * clearing key on those, and they must keep meaning only a form. The two share
 * their declarations through `:is()` lists in the stylesheet instead.
 *
 * Imports nothing from `obsidian` and names no component, like the other
 * passes over a drawn sheet.
 */

import { COMPARE_NAME_ATTRIBUTE, COMPARE_PART_ATTRIBUTE, COMPARE_ROW_ATTRIBUTE, PUBLISHED_ATTRIBUTE } from '../components/compare-part';
import { TEXT } from '../en';
import { markViewOnly } from '../interaction/view-only';
import { CompareMark, TINT_ATTRIBUTE } from '../types';
import { showPopover } from '../ui/popover';
import type { ComparedComponent } from './compare-plan';
import { LAYOUT_ADDED_CLASS } from './grid-cells';
import {
	COMPARE_BOX,
	COMPARE_MARK,
	COMPONENT_ATTRIBUTE,
	IN_PLAY_BOX,
	pickTagText,
	placementFrame,
	placementTagHost,
} from './placement-decorations';

/** The class on what carries a compare tag, which positions it. */
export const COMPARE_MARKED = 'sheetsmith-compare-marked';

/** A record only now has, drawn struck through. */
export const COMPARE_STRUCK = 'sheetsmith-compare-struck';

/**
 * A record only the snapshot has, deleted since: drawn as it was, tagged
 * *Now removed*. The class draws nothing; it names the record for a check.
 */
export const COMPARE_REMOVED = 'sheetsmith-compare-removed';

/** The longest current value a tag reads out; a longer one reads *Changed*. */
const TAG_LIMIT = 8;

/** One place the banner's **Previous**, **Next** and **Changes** list step to. */
export interface ComparePlace {
	element: HTMLElement;
	kind: 'changed' | 'added' | 'removed';
	/**
	 * What the Changes list calls it: the component's label, or *label · part*
	 * where the part has a name of its own that differs from the label
	 * (`docs/features/snapshot-banner.md` § Where a place's name comes from).
	 */
	name: string;
	/** What the sheet says about it, in the tag's own words. */
	detail: string;
}

/** What a struck record's hidden words say, and what its list row says. */
const NOT_IN_SNAPSHOT = 'Not in this snapshot';

/**
 * A changed place's category in words: *Changed · now 7* where the tag reads
 * *Now 7*, and *Changed* where it reads *Changed*. Built from the tag's own
 * words, so the list and the sheet cannot disagree.
 */
function changedDetail(now: string | null): string {
	const tag = tagOf(now);
	return tag.text === 'Changed' ? 'Changed' : `Changed · ${tag.spoken}`;
}

/** A place's name: the label, joined to its part's own name where that differs. */
function placeName(label: string, part: string | null): string {
	return part === null || part === label ? label : `${label} · ${part}`;
}

/** What the pass found on the sheet, for the banner and its key. */
export interface ComparePaint {
	/** Every marked place, in reading order. */
	places: ComparePlace[];
}

/**
 * Paint every compared component's marks onto the sheet under `root`, and
 * return the marked places in reading order.
 *
 * A box counts once however many of its values changed: a mark on a part
 * already marked adds nothing. A `layout-added` part is dimmed and never a
 * place.
 */
export function applyCompareMarks(root: HTMLElement, compared: readonly ComparedComponent[]): ComparePaint {
	const places: ComparePlace[] = [];
	const seen = new Set<HTMLElement>();
	for (const { id, label, marks } of compared) {
		const cell = cellOf(root, id);
		if (cell === null) continue;
		for (const mark of marks) {
			const boxes = boxesOf(cell, mark.part);
			const first = boxes[0];
			if (first === undefined) continue;
			if (mark.kind === 'layout-added') {
				for (const box of boxes) box.classList.add(LAYOUT_ADDED_CLASS);
				say(nameOf(boxes), TEXT.addedSinceSnapshot);
				continue;
			}
			if (seen.has(first)) continue;
			seen.add(first);
			if (mark.kind === 'added') {
				first.classList.add(COMPARE_STRUCK);
				// Read before the hidden words join the name, or they would be read as part of it.
				const name = placeName(label, partLabel(first, mark.part));
				say(nameOf([first]), NOT_IN_SNAPSHOT);
				places.push({ element: first, kind: 'added', name, detail: NOT_IN_SNAPSHOT });
				continue;
			}
			if (mark.kind === 'removed') {
				// Drawn as it was, with the changed tag's look and no tint: the
				// tag's name carries what a struck record's hidden words carry.
				first.classList.add(COMPARE_REMOVED);
				const part = partLabel(first, mark.part);
				drawTag(rowOf(first), part ?? label, REMOVED_TAG, true);
				places.push({ element: first, kind: 'removed', name: placeName(label, part), detail: REMOVED_TAG.text });
				continue;
			}
			const part = partLabel(first, mark.part);
			paintChanged(first, mark, part ?? label, mark.part === null);
			places.push({
				element: first,
				kind: 'changed',
				name: placeName(label, part),
				detail: changedDetail(mark.now),
			});
		}
	}
	places.sort((left, right) =>
		left.element.compareDocumentPosition(right.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
	);
	pickTagText(root);
	return { places };
}

/**
 * The tint and the tag on one changed box. A whole placement's box is its
 * frame, and its tag goes where `placementTagHost` says, so it straddles the
 * frame's foot as a Card's does even on a frame that clips.
 */
function paintChanged(box: HTMLElement, mark: CompareMark, label: string, whole: boolean): void {
	const host = whole ? placementTagHost(box) : box;
	box.classList.add(COMPARE_BOX);
	// A box a form is in already carries its form's colour, which Clean
	// shows; the stylesheet draws the accent over it while marks show.
	if (!box.classList.contains(IN_PLAY_BOX)) box.setAttribute(TINT_ATTRIBUTE, 'accent');
	drawTag(host, label, tagOf(mark.now));
}

/**
 * The tag that sits inside its row's inline end, centred on the row, rather
 * than straddling a bottom edge: a removed record's (owner, fifth run). A
 * record's outline means "different now", so a removed record keeps none
 * and its tag alone says it is gone.
 */
export const COMPARE_MARK_ROW = 'sheetsmith-compare-mark-row';

/**
 * The line a part reads on, as its component stamped it (`stampCompareRow`),
 * and only the part's own, not a nested part's; the part itself where it
 * stamped none.
 */
function rowOf(part: HTMLElement): HTMLElement {
	for (const row of Array.from(part.querySelectorAll<HTMLElement>(`[${COMPARE_ROW_ATTRIBUTE}]`))) {
		if (row.closest(`[${COMPARE_PART_ATTRIBUTE}]`) === part) return row;
	}
	return part;
}

/** What a removed record's tag reads, says and opens. */
const REMOVED_TAG = { text: 'Now removed', spoken: 'now removed', popover: 'No longer on the sheet.' };

/**
 * One compare tag in `host`: a view-only button reading `told.text`, named by
 * the box's label and what it says, opening `told.popover` on a press.
 */
function drawTag(
	host: HTMLElement,
	label: string,
	told: { text: string; spoken: string; popover: string },
	inRow = false,
): void {
	host.classList.add(COMPARE_MARKED);
	const tag = host.createEl('button', { cls: COMPARE_MARK, text: told.text });
	if (inRow) tag.classList.add(COMPARE_MARK_ROW);
	tag.type = 'button';
	tag.setAttribute(TINT_ATTRIBUTE, 'accent');
	tag.setAttribute('aria-label', `${label}: ${told.spoken}`);
	tag.setAttribute('title', told.popover);
	markViewOnly(tag);
	tag.addEventListener('click', (event) => {
		event.stopPropagation();
		event.preventDefault();
		showPopover(tag, told.popover);
	});
}

/** What a tag's popover and a derived number's popover say where there is no value to show. */
const DIFFERENT_NOW = `Different now. Select ${TEXT.backToNow} to see it.`;

/**
 * What a tag reads, says and opens, from the component's current value. A
 * value cleared since is `''`, which would read *Now* with nothing after it,
 * so it reads as one with no value to show: *Changed*.
 */
export function tagOf(current: string | null): { text: string; spoken: string; popover: string } {
	const now = current === '' ? null : current;
	if (now !== null && now.length <= TAG_LIMIT) {
		return { text: `Now ${now}`, spoken: `now ${now}`, popover: `Now: ${now}` };
	}
	return {
		text: 'Changed',
		spoken: 'changed',
		popover: now === null ? DIFFERENT_NOW : `Now: ${now}`,
	};
}

/**
 * What a derived number's popover says in compare: its value on the note's own
 * sheet, signed where the card drew it signed, or the generic sentence where
 * the note's sheet publishes no such name now.
 */
export function nowText(value: string | number | boolean | undefined, drawn: string): string {
	if (value === undefined) return DIFFERENT_NOW;
	const signed = drawn.trim().startsWith('+');
	return `Now: ${typeof value === 'number' && signed && value >= 0 ? `+${value}` : String(value)}`;
}

/** The cell a component was drawn into, by its id. */
function cellOf(root: HTMLElement, id: string): HTMLElement | null {
	for (const cell of Array.from(root.querySelectorAll<HTMLElement>(`[${COMPONENT_ATTRIBUTE}]`))) {
		if (cell.getAttribute(COMPONENT_ATTRIBUTE) === id) return cell;
	}
	return null;
}

/**
 * The boxes a mark lands on: every element stamped with its part inside the
 * cell, in DOM order, or the placement's own box where it names none.
 */
function boxesOf(cell: HTMLElement, part: string | null): HTMLElement[] {
	if (part === null) {
		const frame = placementFrame(cell);
		return frame === null ? [] : [frame];
	}
	return Array.from(cell.querySelectorAll<HTMLElement>(`[${COMPARE_PART_ATTRIBUTE}]`)).filter(
		(el) => el.getAttribute(COMPARE_PART_ATTRIBUTE) === part,
	);
}

/**
 * Where a part's name sits, as its component stamped it, or the first box
 * where it stamped none. A part stamped on several elements (a Table column's
 * header and its cells) names itself once, at its header.
 */
function nameOf(boxes: readonly HTMLElement[]): HTMLElement | null {
	for (const box of boxes) {
		if (box.hasAttribute(COMPARE_NAME_ATTRIBUTE)) return box;
		const inside = box.querySelector<HTMLElement>(`[${COMPARE_NAME_ATTRIBUTE}]`);
		if (inside !== null) return inside;
	}
	return boxes[0] ?? null;
}

/** A part's own name, read off where its component stamped it. */
function partLabel(box: HTMLElement, part: string | null): string | null {
	if (part === null) return null;
	const name = nameOf([box]);
	if (name === null || name === box) return null;
	const control = name.querySelector<HTMLInputElement>('input, textarea');
	const text = (control?.value ?? name.textContent ?? '').trim();
	return text === '' ? null : text;
}

let said = 0;

/**
 * The visually hidden words a mark says, inside the element its name sits in,
 * so they are read with the name. A field in there is described by them too,
 * since its own name is its `aria-label`.
 */
function say(name: HTMLElement | null, words: string): void {
	if (name === null) return;
	const span = name.createSpan({ cls: 'sheetsmith-sr-only sheetsmith-compare-said', text: ` ${words}` });
	span.id = `sheetsmith-compare-said-${++said}`;
	const control = name.querySelector<HTMLElement>('input, textarea');
	if (control !== null) {
		const before = control.getAttribute('aria-describedby');
		control.setAttribute('aria-describedby', before === null ? span.id : `${before} ${span.id}`);
	}
}

/**
 * The derived number a press landed in, by the name its card publishes
 * (`stampPublishedHost`), or null where the press was elsewhere.
 */
export function publishedAt(target: Element): { host: HTMLElement; name: string } | null {
	const host = target.closest<HTMLElement>(`[${PUBLISHED_ATTRIBUTE}]`);
	const name = host?.getAttribute(PUBLISHED_ATTRIBUTE);
	return host === null || host === undefined || name === null || name === undefined ? null : { host, name };
}

/**
 * Open whatever closed thing holds a marked place — an inactive tab, a
 * collapsed group, a closed record — by pressing the view-only control naming
 * it through `aria-controls`, so the reader's posture moves exactly as a press
 * would move it. Every one of those opens in place, without a redraw.
 *
 * Closed is `hidden` (a record's body, a group's) or `inert` (a tab's panel,
 * which stays laid out).
 *
 * **The control is looked for inside the place's own view**, never the whole
 * document: a component's region ids are keyed on its layout id, so a second
 * sheet open on the same layout (another leaf, a background tab) holds the same
 * ids, and the first match in the document was that other sheet's tab. It was
 * pressed instead, this sheet's panel stayed `inert`, and the focus that
 * followed landed nowhere.
 */
export function openAround(place: HTMLElement): void {
	const scope: ParentNode = place.closest('.sheetsmith-view') ?? place.ownerDocument;
	const closed: HTMLElement[] = [];
	for (let at: HTMLElement | null = place; at !== null; at = at.parentElement) {
		if (at.id !== '' && (at.hasAttribute('hidden') || at.hasAttribute('inert'))) closed.push(at);
	}
	// Outermost first, so a tab opens before a record inside it.
	for (const region of closed.reverse()) {
		const control = Array.from(scope.querySelectorAll<HTMLElement>('[aria-controls]')).find((el) =>
			(el.getAttribute('aria-controls') ?? '').split(/\s+/).includes(region.id),
		);
		control?.click();
	}
}
