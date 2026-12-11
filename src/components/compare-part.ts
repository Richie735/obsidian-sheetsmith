/*
 * The stamps a snapshot compare finds its places by
 * (`docs/features/snapshot-compare.md` § How a component takes part).
 *
 * A component's `compare` names each mark's place by a key of its own — a Card
 * set card's fenced key, a record's position in the data it was handed, a
 * Record set field's `field:<key>`, a Table column's `column:<key>` or a
 * declared row's `row:<label>` — and stamps the element that is that place with
 * the same key, so the view's pass finds the box without knowing what a card,
 * a record or a column is. A second stamp says where a part's name sits, so
 * the words a reader hears with it (*Not in this snapshot*) are put beside the
 * name and never on a control whose name is its own. A third names the
 * published name a derived number stands for, so a press on one can say its
 * current value without the pass knowing what a card is.
 *
 * **Written on the live sheet too**, where nothing reads them: a component
 * draws one way whichever sheet it is on, so a compare never draws a component
 * its live sheet does not.
 *
 * One attribute and one writer each, so the spelling is here once and the
 * pass reads the same constant.
 */

/** The attribute naming a part of a component as its `compare` names it. */
export const COMPARE_PART_ATTRIBUTE = 'data-sheetsmith-compare-part';

/** The attribute on the element a part's or a record's name sits in. */
export const COMPARE_NAME_ATTRIBUTE = 'data-sheetsmith-compare-name';

/** Name `el` as the place a compare mark keyed `part` lands on. */
export function stampComparePart(el: HTMLElement, part: string): void {
	el.setAttribute(COMPARE_PART_ATTRIBUTE, part);
}

/** The attribute `stampCompareRow` writes. */
export const COMPARE_ROW_ATTRIBUTE = 'data-sheetsmith-compare-row';

/**
 * Name `el` as the line a part reads on, whose inline end a tag inside the
 * part sits at: a record's summary row, which holds its name and fields and
 * leaves its end empty, where a removed record's *Now removed* goes.
 */
export function stampCompareRow(el: HTMLElement): void {
	el.setAttribute(COMPARE_ROW_ATTRIBUTE, '');
}

/** Name `el` as where the name of the part it sits in is drawn. */
export function stampCompareName(el: HTMLElement): void {
	el.setAttribute(COMPARE_NAME_ATTRIBUTE, '');
}

/**
 * The attribute naming the published name a drawn number stands for, on every
 * derived number a card face draws, modified or not
 * (`docs/features/snapshot-compare.md` § The marks).
 *
 * **Not the form tint's name attribute**, which reads as "something was pushed
 * at this": stamping that on every derived number would tint numbers no form
 * touched.
 */
export const PUBLISHED_ATTRIBUTE = 'data-sheetsmith-published';

/** Name the published name `host`'s number stands for, where it has one. */
export function stampPublishedHost(host: HTMLElement, name: string | undefined): void {
	if (name !== undefined) host.setAttribute(PUBLISHED_ATTRIBUTE, name);
}

/**
 * The attribute on a component's own frame: the bordered box a reader sees as
 * the component, where that is not the first thing its placement holds — a
 * Table's wrapper under its label, a placed box under its heading
 * (`docs/features/snapshot-compare.md` § The marks). A mark on the whole
 * placement, a compare's or a form's, goes on this frame, so it looks the same
 * as on a Card, whose frame is the first thing it draws and needs no stamp.
 */
export const FRAME_ATTRIBUTE = 'data-sheetsmith-frame';

/**
 * Where a whole-placement tag sits on a frame, as its component declares it:
 *
 * - `edge`, the default: straddling the frame's bottom edge at the inline end,
 *   hung from outside the frame where the frame clips (`placementTagHost`).
 * - `inside`: inside the frame, at its bottom inline end, for a frame whose
 *   edge cannot hold a tag without the tag covering something of its own or
 *   reaching into the next row. A Pool, whose bar runs along its foot
 *   (owner, the land stop's second design ruling). Where in the frame is the
 *   component's stylesheet's to say, through `--sheetsmith-tag-inside-end`.
 *
 * **One declaration per component, read by both passes**: the compare's
 * (`compare-decorations.ts`) and the form tint's (`placement-decorations.ts`)
 * place a whole-placement tag through `placementTagHost`, which reads this
 * stamp and names no component.
 */
export type TagPlace = 'edge' | 'inside';

/** Name `el` as its component's frame, with where its whole-placement tag sits. */
export function stampFrame(el: HTMLElement, tag: TagPlace = 'edge'): void {
	el.setAttribute(FRAME_ATTRIBUTE, tag);
}
