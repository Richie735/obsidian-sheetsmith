/*
 * Decorations the sheet applies to placements after they are drawn, each driven
 * by a condition (`docs/features/character-forms.md`, "The tint").
 *
 * **Neither a contract member nor a component's job.** A component draws its
 * own number and marks it modified (`stampModifiedHost`); what it cannot know
 * is that the push came from a form the character is in, because the push is
 * another component's row. So the sheet asks the modifier resolution, once per
 * render, which published names a form changed, and paints them here — after
 * `renderGrid`, in the view and the harness alike, which is why this imports
 * nothing from `obsidian` (`grid-cells.ts`'s argument).
 *
 * **One kind today, `in-play`, and the list is built to take a second.** A
 * later `dimWhen` is a decoration whose condition is a sheet-scope boolean and
 * whose target is a placement: it joins the same list and the same pass rather
 * than becoming a second mechanism.
 *
 * **What it marks is what a form set, not everything that moved.** A form
 * pushing at Strength tints Strength; Athletics moves through its own formula
 * and stays untinted, because nothing was pushed at it. Tinting dependants
 * would need the dependency graph at render time, which a `compute` hides by
 * design, and would paint half a 5e sheet for one form.
 */

import {
	ModifierBreakdown,
	ModifierContext,
	ModifierLine,
	TINT_ATTRIBUTE,
	TintColour,
} from '../types';
import { contrast, over, readColour, Rgb } from '../ui/contrast';
import { bufferEntries, storedBuffer } from '../formula/modifier-buffers';
import { publishedEntries } from '../formula/modifier-targets';
import type { ReadComponent } from '../formula/sheet';
// The attributes a stamped value and its box carry, declared once beside the stamp.
import {
	BOX_ATTRIBUTE,
	NAME_ATTRIBUTE,
	ROW_END_CLASS,
	STATE_COLUMN_ATTRIBUTE,
	STATE_STORED_ATTRIBUTE,
	TAG_BOX_ATTRIBUTE,
} from '../components/modifier-breakdown';
import { FRAME_ATTRIBUTE } from '../components/compare-part';

/**
 * The class on the box a form changed — a card, a table row, a Roster card's
 * score pill, or the placement where the component names no box. The fill and the outline are drawn on it.
 */
export const IN_PLAY_BOX = 'sheetsmith-in-play';

/**
 * The class on the row above a tinted row, which forced colors reads to draw
 * the tinted row's top rule as that row's bottom (`styles/sheet.css`).
 */
export const IN_PLAY_ABOVE = 'sheetsmith-in-play-above';

/** The class on a placement a form changed where its component stamped no host. */
export const IN_PLAY_PLACEMENT = 'sheetsmith-in-play-placement';

/**
 * The class on what carries the pill: the first box tinted, or the element its
 * component named to carry the tag for it, which takes no fill or outline.
 */
export const IN_PLAY_MARKED = 'sheetsmith-in-play-marked';

/** The pill naming the form, and its spoken twin. */
export const IN_PLAY_MARK = 'sheetsmith-in-play-mark';

/**
 * The pill's class where it rides one line of a row — its row-end cell's
 * lane, or a Roster band's tag line — rather than a box's corner.
 */
export const IN_PLAY_MARK_INLINE = 'sheetsmith-in-play-mark-inline';

/**
 * The class on a table whose row's tag sits in its row-end cell, which the
 * stylesheet reads to set the tag's lane aside at the end of every row of it,
 * head and foot included (`docs/features/table-row-end-room.md`). Stamped
 * only where the tag's host is a row-end cell: a band head's tag rides its own
 * line and needs no lane.
 */
export const IN_PLAY_LANE = 'sheetsmith-in-play-lane';

/**
 * The pill's class where it names more than one form. Its words are the only
 * thing telling the forms apart where it is drawn in the accent
 * (`docs/features/form-tint-colour.md`), so on a box it takes the box's width
 * rather than the one form's 12ch.
 */
export const IN_PLAY_MARK_SEVERAL = 'sheetsmith-in-play-mark-several';

/**
 * The attribute on a drawn pill saying which text it is written in, `black` or
 * `white`; absent where nothing could be measured. The stylesheet maps the
 * word; `pickTagText` writes it.
 */
export const TAG_TEXT_ATTRIBUTE = 'data-sheetsmith-tag-text';

/**
 * The class on a box a snapshot compare marked as different now, and on its
 * tag (`compare-decorations.ts`). Declared here rather than there because the
 * tag text pick below reads both kinds of tag, and kept distinct from the
 * in-play classes, which this module's own pass clears and must mean only a
 * form (`docs/features/snapshot-compare.md` § The marks).
 */
export const COMPARE_BOX = 'sheetsmith-compare-changed';
export const COMPARE_MARK = 'sheetsmith-compare-mark';

/** The attribute a cell carries naming the component drawn into it. */
export const COMPONENT_ATTRIBUTE = 'data-sheetsmith-component';

/** One decoration: what it is, what it says, and the published names it lands on. */
export interface PlacementDecoration {
	kind: 'in-play';
	/** What the mark says: the form's name, as its row reads. */
	label: string;
	/** The colour it paints in: the push's `tint`, the accent where it carried none. */
	tint: TintColour;
	names: readonly string[];
}

/**
 * The colour one box or one pill takes from the forms reaching it
 * (`docs/features/form-tint-colour.md`, "Two forms on by hand"): **a form's
 * colour where every form reaching it agrees, and the accent where they
 * disagree**, since no named colour can claim two forms. The words on the tag
 * say who did it.
 */
function agreed(tints: readonly TintColour[]): TintColour {
	const first = tints[0];
	return first !== undefined && tints.every((tint) => tint === first) ? first : 'accent';
}

/**
 * The in-play decorations a sheet owes: **a published name is in play where an
 * applied line at it came from a push flagged `inPlay`** — unsuppressed by the
 * stacking rule, and for an at least, only where it raised the number.
 *
 * Read off the breakdown rather than worked out beside it, so the tint and the
 * popover behind the number cannot disagree: the breakdown carries the floor's
 * verdict on its line (`withFloorVerdict`), which is the one fact both read.
 * One decoration per form, in the order the names first meet it: **a form is
 * its label and its tint together**, so two forms sharing a name and differing
 * in colour stay two decorations.
 */
export function inPlayDecorations(
	names: Iterable<string>,
	breakdown: (name: string) => ModifierBreakdown,
	/**
	 * The lines at each level or flag a ring on the sheet draws, already folded
	 * against what its note stores (`stateLinesIn`), so a ring a form in play
	 * set is tinted as a number it changed would be (D11). Absent is none.
	 */
	states: readonly { name: string; lines: readonly ModifierLine[] }[] = [],
): PlacementDecoration[] {
	const byForm = new Map<string, { label: string; tint: TintColour; names: string[] }>();
	const read = [
		...[...names].map((name) => ({ name, lines: breakdown(name).lines })),
		...states,
	];
	for (const { name, lines } of read) {
		const seen = new Set<string>();
		for (const line of lines) {
			if (line.inPlay !== true || line.suppressed !== null) continue;
			const tint = line.tint ?? 'accent';
			// A row's label is one line, so a newline keys the pair without a collision.
			const key = `${line.label}\n${tint}`;
			if (seen.has(key)) continue;
			seen.add(key);
			const held = byForm.get(key);
			if (held === undefined) byForm.set(key, { label: line.label, tint, names: [name] });
			else held.names.push(name);
		}
	}
	return [...byForm.values()].map((form) => ({ kind: 'in-play', ...form }));
}

/**
 * Every ring on the sheet a modifier set, with its lines folded against the
 * position its note stores, read off the attributes the component stamped
 * (`stampStateHost`) — so the pass learns no component, and the verdict an
 * `already higher` floor carries is the one the ring's own door shows.
 */
export function stateLinesIn(
	root: HTMLElement,
	modifiers: Pick<ModifierContext, 'state'>,
): { name: string; lines: readonly ModifierLine[] }[] {
	if (modifiers.state === undefined) return [];
	const found: { name: string; lines: readonly ModifierLine[] }[] = [];
	for (const host of Array.from(root.querySelectorAll<HTMLElement>(`[${STATE_COLUMN_ATTRIBUTE}]`))) {
		const name = host.getAttribute(NAME_ATTRIBUTE);
		if (name === null) continue;
		const column = host.getAttribute(STATE_COLUMN_ATTRIBUTE) ?? '';
		const stored = Number(host.getAttribute(STATE_STORED_ATTRIBUTE) ?? '0');
		const account = modifiers.state(name, column === '' ? null : column, stored);
		if (account !== null) found.push({ name, lines: account.lines });
	}
	return found;
}

/**
 * The grant in effect at each buffer on the sheet, as the one line the tint
 * reads (`docs/features/granted-temporary-points.md` D12): a form in play whose
 * grant is the buffer the card draws changed that card directly, so its card is
 * tinted as a number the form changed would be. A grant a higher one passed
 * over, or that the pool's own points beat, changed nothing and lists nothing.
 *
 * Read off the components as the sheet read them, since a buffer's account
 * needs the note's stored points and records, which no box on the sheet stamps.
 */
export function bufferLinesIn(
	prepared: readonly ReadComponent[],
	modifiers: Pick<ModifierContext, 'buffer'>,
): { name: string; lines: readonly ModifierLine[] }[] {
	if (modifiers.buffer === undefined) return [];
	const found: { name: string; lines: readonly ModifierLine[] }[] = [];
	for (const { config, component, data, error } of prepared) {
		if (component === undefined || error !== null) continue;
		const values = component.scopeValues?.(data, config) ?? {};
		for (const { name, buffer, entry } of bufferEntries(config.id, values)) {
			const account = modifiers.buffer(name, storedBuffer(entry), buffer.spent);
			const grant = account?.inEffect ?? null;
			if (grant === null) continue;
			found.push({
				name,
				lines: [
					{
						label: grant.label,
						source: grant.source,
						operator: 'upgrade',
						type: null,
						amount: grant.left,
						applies: 'result',
						suppressed: null,
						...(grant.inPlay === true ? { inPlay: true } : {}),
						...(grant.tint === undefined ? {} : { tint: grant.tint }),
					},
				],
			});
		}
	}
	return found;
}

/**
 * The option chosen at each dropdown on the sheet, as the one line the tint
 * reads (`docs/features/text-value-modifiers.md` D12): a form in play whose
 * Sets chose the option the card draws changed that card directly, so its card
 * is tinted as a number the form changed would be. A tie's second line and a
 * refused choice changed nothing and list nothing.
 *
 * Read off the components as the sheet read them, `bufferLinesIn`'s way, since
 * the account needs what the note stores.
 */
export function choiceLinesIn(
	prepared: readonly ReadComponent[],
	modifiers: Pick<ModifierContext, 'choice'>,
): { name: string; lines: readonly ModifierLine[] }[] {
	if (modifiers.choice === undefined) return [];
	const found: { name: string; lines: readonly ModifierLine[] }[] = [];
	for (const { config, component, data, error } of prepared) {
		if (component === undefined || error !== null) continue;
		const values = component.scopeValues?.(data, config) ?? {};
		for (const { name, entry } of publishedEntries({ id: config.id, values })) {
			if (entry.choice === undefined) continue;
			const stored = entry.value === undefined ? undefined : String(entry.value);
			const account = modifiers.choice(name, stored);
			if (account === null || account.error !== null) continue;
			found.push({
				name,
				lines: account.lines.map((line) => ({
					label: line.label,
					source: line.source,
					operator: 'override',
					type: null,
					amount: 0,
					applies: 'result',
					suppressed: line.suppressed,
					...(line.inPlay === true ? { inPlay: true } : {}),
					...(line.tint === undefined ? {} : { tint: line.tint }),
				})),
			});
		}
	}
	return found;
}

/**
 * The frame a mark on a whole placement goes on: the element its component
 * stamped as its frame (`stampFrame`), or the first thing the cell holds where
 * it stamped none, which for a Card, a Pool or a Track is the card itself. Only
 * this cell's own frame: a container's cell holds its children's frames too.
 */
export function placementFrame(cell: HTMLElement): HTMLElement | null {
	for (const frame of Array.from(cell.querySelectorAll<HTMLElement>(`[${FRAME_ATTRIBUTE}]`))) {
		if (frame.closest(`[${COMPONENT_ATTRIBUTE}]`) === cell) return frame;
	}
	const first = cell.firstElementChild;
	return first instanceof HTMLElement ? first : null;
}

/** The zero-height line a clipping frame's tag hangs from, in a block parent. */
export const TAG_ANCHOR = 'sheetsmith-placement-tag-anchor';

/**
 * Where a whole placement's tag is drawn, so it straddles the frame's bottom
 * edge as a Card's does. Inside the frame where the frame lets content show
 * past its edge. A frame that clips (a Table's scroller, a placed box) would
 * cut the tag off at the edge it is meant to sit on, so the tag goes outside:
 *
 * - **inside a frame its component stamped `inside`**, clipping or not
 *   (`stampFrame`): its stylesheet puts the tag at the frame's bottom inline
 *   end, over nothing of its own. A Pool is one.
 * - **in a flex or grid parent, the parent.** Every frame stamped there fills
 *   its parent to the foot by design (a placed box, an open table's box), so
 *   the parent's foot is the frame's.
 * - **in a block parent, a zero-height line drawn right after the frame.** A
 *   closed table's scroller sits in its cell, which may be taller than the
 *   rows, so the cell's foot is not the frame's; the line's is. A zero-height
 *   block with no margin moves nothing, which is the rule a mark keeps
 *   (`docs/UI.md` § Compare). A flex parent would give it a gap, which is why
 *   that case takes the parent instead.
 */
export function placementTagHost(frame: HTMLElement): HTMLElement {
	const view = frame.ownerDocument.defaultView;
	const style = view?.getComputedStyle(frame);
	const shows = (value: string | undefined): boolean => value === undefined || value === '' || value === 'visible';
	const clips = !shows(style?.overflow) || !shows(style?.overflowX) || !shows(style?.overflowY);
	const parent = frame.parentElement;
	// A frame whose component declared its tag inside it (`stampFrame`).
	if (frame.getAttribute(FRAME_ATTRIBUTE) === 'inside') return frame;
	if (!clips || parent === null) return frame;
	const display = view?.getComputedStyle(parent).display ?? '';
	if (/flex|grid/.test(display)) return parent;
	const next = frame.nextElementSibling;
	if (next instanceof HTMLElement && next.classList.contains(TAG_ANCHOR)) return next;
	const anchor = parent.createDiv(TAG_ANCHOR);
	frame.after(anchor);
	return anchor;
}

/** The cell a component was drawn into, by its id. */
function cellOf(root: HTMLElement, id: string): HTMLElement | null {
	for (const cell of Array.from(root.querySelectorAll<HTMLElement>(`[${COMPONENT_ATTRIBUTE}]`))) {
		if (cell.getAttribute(COMPONENT_ATTRIBUTE) === id) return cell;
	}
	return null;
}

/** The value hosts inside a cell stamped with one name. */
function hostsOf(cell: HTMLElement, name: string): HTMLElement[] {
	return Array.from(cell.querySelectorAll<HTMLElement>(`[${NAME_ATTRIBUTE}]`)).filter(
		(host) => host.getAttribute(NAME_ATTRIBUTE) === name,
	);
}

/** The box a stamped value belongs to: its card or its row, or itself. */
function boxOf(host: HTMLElement): HTMLElement {
	return host.closest<HTMLElement>(`[${BOX_ATTRIBUTE}]`) ?? host;
}

/**
 * Paint every decoration onto the sheet under `root`, clearing whatever the last
 * pass painted first.
 *
 * **Where it lands**: the owning component is the segment of the name before its
 * first `.`, which is SPEC §5's naming rule. Inside that component's cell, each
 * value stamped with the name leads to the **box it belongs to** — a Card's card,
 * each card of a Card set the form changed, a Roster card's score pill, a
 * Table's or a Roster's row — and the box takes the fill and the outline, so
 * the form reads as having changed that thing rather than one number in it. Where the component stamped
 * nothing — a Pool, a Track — the placement's own box does. The underline stays
 * on the number, which the component drew.
 *
 * **The pill is once per placement, on the first box tinted**, so it never sits
 * over a card the form left alone — or on what its component named to carry the
 * tag for that box (`TAG_BOX_ATTRIBUTE`), a Roster card for its score's pill
 * and its rows, which holds the box and takes no tint of its own. It is laid
 * over the box and takes no room: on a card-like box in its bottom inline-end
 * corner, inside by exactly the box's bottom padding so it can reach no
 * content in any font, where no note mark, door, score or value sits; on a
 * table row in its row-end cell, in a lane the table sets aside after the
 * row's last value and its slot while such a tag is drawn (`IN_PLAY_LANE`,
 * `docs/features/table-row-end-room.md`), since a row's name cell has no room
 * that is its own to give; on a Roster's band head, a row with no name cell,
 * at the inline start of the tag line its component named to carry it
 * (`carrierOf`). The CSS places it; this only says which box and which cell
 * carry it.
 */
export function applyDecorations(
	root: HTMLElement,
	decorations: readonly PlacementDecoration[],
	/** Where the pill may reveal a name it clips, as `ui/truncation.ts` does. */
	reveal?: (el: HTMLElement) => void,
): void {
	// The colour first, off the boxes the last pass tinted, which the class
	// still names: a Stat block's head, its name rows, its briefs and its Tint
	// swatch carry the attribute too, and are not this pass's to clear.
	for (const el of Array.from(root.querySelectorAll(`.${IN_PLAY_BOX}`))) el.removeAttribute(TINT_ATTRIBUTE);
	for (const cls of [IN_PLAY_BOX, IN_PLAY_ABOVE, IN_PLAY_PLACEMENT, IN_PLAY_MARKED, IN_PLAY_LANE]) {
		for (const el of Array.from(root.querySelectorAll(`.${cls}`))) el.classList.remove(cls);
	}
	for (const el of Array.from(root.querySelectorAll(`.${IN_PLAY_MARK}`))) el.remove();

	/** The boxes each cell's forms reached, in DOM order, and which forms. */
	const marked = new Map<HTMLElement, { boxes: HTMLElement[]; labels: string[]; tints: TintColour[] }>();
	/** The colours of the forms reaching each box. */
	const boxTints = new Map<HTMLElement, TintColour[]>();
	/** Where a whole placement's tag goes, by its frame (`placementTagHost`). */
	const placementHosts = new Map<HTMLElement, HTMLElement>();
	for (const decoration of decorations) {
		for (const name of decoration.names) {
			const owner = name.split('.')[0] ?? name;
			const cell = cellOf(root, owner);
			if (cell === null) continue;
			const hosts = hostsOf(cell, name);
			let boxes: HTMLElement[];
			if (hosts.length > 0) {
				boxes = hosts.map(boxOf);
			} else {
				cell.classList.add(IN_PLAY_PLACEMENT);
				const frame = placementFrame(cell);
				boxes = frame === null ? [] : [frame];
				if (frame !== null) placementHosts.set(frame, placementTagHost(frame));
			}
			const held = marked.get(cell) ?? { boxes: [], labels: [], tints: [] };
			for (const box of boxes) {
				box.classList.add(IN_PLAY_BOX);
				// **The row above, stamped beside the row and cleared with it.** This
				// was `tr:has(+ tr.sheetsmith-in-play)`, whose subject was every row on
				// the sheet, and Obsidian's plugin review flags every `:has()`
				// (`docs/PATTERNS.md` §5). The cost: a row drawn between the two
				// after this pass would leave the class on the wrong row, and only a
				// rebuild does that, which runs this pass again.
				if (box.tagName === 'TR') box.previousElementSibling?.classList.add(IN_PLAY_ABOVE);
				if (!held.boxes.includes(box)) held.boxes.push(box);
				const tints = boxTints.get(box) ?? [];
				tints.push(decoration.tint);
				boxTints.set(box, tints);
			}
			if (!held.labels.includes(decoration.label)) held.labels.push(decoration.label);
			held.tints.push(decoration.tint);
			marked.set(cell, held);
		}
	}
	for (const [box, tints] of boxTints) box.setAttribute(TINT_ATTRIBUTE, agreed(tints));
	for (const [cell, { boxes, labels, tints }] of marked) {
		const said = labels.join(', ');
		// The first tinted box in reading order, which is where a reader meets it.
		const first = [...boxes].sort((left, right) =>
			left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
		)[0];
		if (first === undefined) continue;
		const row = first.tagName === 'TR';
		// What the component named to carry the tag — the card holding a score
		// pill or a row, a band's own tag line — takes it, and no fill or
		// outline (`carrierOf`). Otherwise a row takes it in its row-end cell,
		// in the lane set aside after its value and slot; a row with none, in
		// its name cell, unmarked, since that is the pinned cell and a
		// carrier's `position: relative` would unpin it; a row with no name
		// cell either, in its first cell.
		const carrier = placementHosts.get(first) ?? carrierOf(first, row);
		const rowEnd = carrier === null && row ? rowEndOf(first) : null;
		const rowName =
			carrier === null && rowEnd === null ? first.querySelector<HTMLElement>('th[scope="row"]') : null;
		const firstCell = first.firstElementChild;
		const marked =
			carrier ?? rowEnd ?? (rowName === null && firstCell instanceof HTMLElement ? firstCell : null);
		const host = rowName ?? marked;
		// A row with no cell has nowhere a tag may go; the spoken twin still does.
		if (host === null) {
			cell.createSpan({ cls: `sheetsmith-sr-only ${IN_PLAY_MARK}`, text: `Changed by ${said}` });
			continue;
		}
		marked?.classList.add(IN_PLAY_MARKED);
		// Every row of the table sets the lane aside, so the slots stay in one
		// place down it; only where the tag is in a row's end cell.
		if (rowEnd !== null) rowEnd.closest('table')?.classList.add(IN_PLAY_LANE);
		// A tag inside a row rides one line, wherever in the row that line is;
		// one a card carries for its row takes the card's bottom corner.
		const inline = host.closest('tr') !== null;
		const pill = host.createSpan({
			cls: [
				IN_PLAY_MARK,
				...(inline ? [IN_PLAY_MARK_INLINE] : []),
				...(labels.length > 1 ? [IN_PLAY_MARK_SEVERAL] : []),
			].join(' '),
			text: said,
		});
		pill.setAttribute('aria-hidden', 'true');
		pill.setAttribute(TINT_ATTRIBUTE, agreed(tints));
		reveal?.(pill);
		cell.createSpan({ cls: `sheetsmith-sr-only ${IN_PLAY_MARK}`, text: `Changed by ${said}` });
	}
	pickTagText(root);
}

/**
 * What carries the tag for the first tinted box: what its component named
 * (`TAG_BOX_ATTRIBUTE`), or a box that is not a row itself. Null for a row its
 * component named nothing for — a Table's, a Roster table's — which takes the
 * tag in its row-end cell.
 *
 * **A carrier holds its box from outside or sits inside it**: a Roster card
 * holds its score's pill and its rows, and a Roster band's `tr`, which has no
 * name cell, holds the tag line its component stamped
 * (`docs/features/character-forms.md`, "A Roster's band head"). **So a Roster
 * card's row never takes its own name cell**, which is as narrow as the card:
 * laid over that cell's inline end the tag had no slack and covered the label,
 * Stealth reading "Stea[Cat Form]" (`docs/features/character-forms.md`, "Row
 * first"). Down before up, so a band keeps its own tag line.
 *
 * **A tag is never a direct child of a `tr`**: a span there is outside every
 * cell, resolves its containing block outside the row, and takes the
 * `:last-child` the row's end edge is drawn on.
 */
function carrierOf(first: HTMLElement, row: boolean): HTMLElement | null {
	const named = `[${TAG_BOX_ATTRIBUTE}]`;
	if (!row) return first.closest<HTMLElement>(named) ?? first;
	return first.querySelector<HTMLElement>(named) ?? first.closest<HTMLElement>(named);
}

/**
 * A row's end cell, as its component stamped it (`ROW_END_CLASS`): the row's
 * last value cell, never its name cell, or null on a row with none.
 */
function rowEndOf(row: HTMLElement): HTMLElement | null {
	for (const cell of Array.from(row.children)) {
		if (cell.instanceOf(HTMLElement) && cell.classList.contains(ROW_END_CLASS)) return cell;
	}
	return null;
}

/** The two text colours a tag may be written in, as the stylesheet's words map them. */
const TAG_TEXTS = { black: [0, 0, 0], white: [1, 1, 1] } as const satisfies Record<string, Rgb>;

/**
 * **Write each drawn pill in black or white, whichever reads better on the fill
 * the theme actually drew**, and measure again whenever the theme or a snippet
 * changes, which is the view's `css-change` (`docs/features/form-tint-colour.md`,
 * "The tag's text, picked at runtime").
 *
 * The pill is the form's colour at 85%, so what a reader sees is that colour
 * laid over what is under it, and the pill straddles its box's edge: part of it
 * sits on the tinted box, part on the surface around the box. Both are read off
 * computed styles — the box's own surface and its tint layer, and the first
 * opaque surface outside it — and the pick takes the candidate whose worse
 * contrast of the two is higher. Black or white reaches at least 4.58:1 on any
 * opaque colour, which the theme's own text and page colours did not. Nothing
 * here assumes what a colour is, so a theme that redefines `--color-*` or the
 * accent is measured as it stands. A fill or a surface that does not read — no
 * layout engine — leaves the stylesheet's default.
 */
export function pickTagText(root: HTMLElement): void {
	// A compare's tag too, which is a button rather than a hidden pill and
	// sits on its box exactly as a form's does.
	const pills = Array.from(
		root.querySelectorAll<HTMLElement>(`.${IN_PLAY_MARK}[aria-hidden="true"], .${COMPARE_MARK}`),
	);
	for (const pill of pills) {
		const box = pill.parentElement === null ? null : tintedBoxOf(pill.parentElement);
		const view = pill.ownerDocument.defaultView;
		const fill = view === null ? null : readColour(view.getComputedStyle(pill).backgroundColor);
		const surface = view === null || box === null ? null : surfaceOf(view, box);
		const around = view === null || box?.parentElement == null ? null : surfaceOf(view, box.parentElement);
		if (view === null || box === null || fill === null || surface === null || around === null) {
			pill.removeAttribute(TAG_TEXT_ATTRIBUTE);
			continue;
		}
		// The box's tint is a layer over its surface, not a colour of its own.
		const layer = layerOf(view, box);
		const tinted = layer === null ? surface : over(layer.rgb, layer.alpha, surface);
		const grounds = [over(fill.rgb, fill.alpha, tinted), over(fill.rgb, fill.alpha, around)];
		const worst = (text: Rgb) => Math.min(...grounds.map((ground) => contrast(text, ground)));
		pill.setAttribute(TAG_TEXT_ATTRIBUTE, worst(TAG_TEXTS.white) > worst(TAG_TEXTS.black) ? 'white' : 'black');
	}
}

/**
 * The box a tag straddles, from where the tag was drawn: the box itself,
 * or for a clipping frame's tag (`placementTagHost`) the frame its anchor
 * follows or the frame its parent holds.
 */
function tintedBoxOf(host: HTMLElement): HTMLElement {
	const boxed = (el: Element): boolean => el.classList.contains(IN_PLAY_BOX) || el.classList.contains(COMPARE_BOX);
	if (boxed(host)) return host;
	const before = host.previousElementSibling;
	if (host.classList.contains(TAG_ANCHOR) && before instanceof HTMLElement && boxed(before)) return before;
	for (const child of Array.from(host.children)) {
		if (child.instanceOf(HTMLElement) && child.hasAttribute(FRAME_ATTRIBUTE) && boxed(child)) return child;
	}
	return host;
}

/**
 * The tint layer nearest at or above the tag's carrier, **no further out than
 * the tinted box holding it**.
 *
 * A band's carrier is its name, which wears no layer, while the band's cell
 * around it is tinted, so the layer the tag sits on is read there
 * (`docs/features/character-forms.md`, "A Roster's band head"). A carrier no
 * tinted box holds — a Roster card — is read alone, and wears none, so its tag
 * is read on its plain surface. Bounded because a sheet has other gradients
 * that are not a tint: a table scroller's sideways shadow opens on an opaque
 * stop, which an unbounded walk would take for one.
 */
function layerOf(view: Window, el: HTMLElement): ReturnType<typeof readColour> {
	const bound = el.closest<HTMLElement>(`.${IN_PLAY_BOX}, .${COMPARE_BOX}`) ?? el;
	for (let at: HTMLElement | null = el; at !== null; at = at.parentElement) {
		const layer = readColour(view.getComputedStyle(at).backgroundImage);
		if (layer !== null || at === bound) return layer;
	}
	return null;
}

/** The first opaque background at or above `el`: what a translucent layer on it is seen against. */
function surfaceOf(view: Window, el: HTMLElement): Rgb | null {
	for (let at: HTMLElement | null = el; at !== null; at = at.parentElement) {
		const paint = readColour(view.getComputedStyle(at).backgroundColor);
		if (paint !== null && paint.alpha >= 1) return paint.rgb;
	}
	return null;
}
