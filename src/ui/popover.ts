/*
 * The second door onto what a hover shows.
 *
 * A `title` is the right carrier on a desktop — it costs no layout, no tab
 * stop, and no attention until asked for. It is also the whole story only
 * where there is a pointer: it has no long-press behaviour, and on a touch
 * device it never appears at all. So a mark standing in for a word leaves no
 * route to the word, and a value computed from an expression leaves no route
 * to the expression, or to the name the expression could not find. Both were
 * observed on touch before this existed — on a level ring and on a computed
 * table cell — but the shape is the general one, and this module is not
 * entitled to know what either of those is.
 *
 * This is that route: anchored to whatever element it explains, one at a time,
 * and dismissed by the next thing the user does.
 */

import { byFinger, hasDrifted } from '../interaction/finger-tap';

/** How long a press has to be held before it is a request, not a tap. */
export const LONG_PRESS = 450;

/** Gap between the anchor and a floating surface, in pixels. */
export const ANCHOR_OFFSET = 8;

/**
 * The least room a floating surface leaves between itself and either side of the
 * viewport, in pixels: `--size-4-4`, the gutter both surfaces' `100vw` caps in
 * `shared.css` take off each side.
 *
 * **Its own number rather than `ANCHOR_OFFSET`, because the clamp has to agree
 * with the cap.** It was the 8px anchor gap, so a panel the cap had made
 * `100vw - 32px` wide was pushed against the side its anchor was nearer to: at a
 * true 380px viewport it sat 24px from the left edge and 8px from the right
 * (`sheet-modifier-form-viewport-380`). With the two equal, a surface the cap
 * bites on is centred, and on a phone it lines up with the sheet's own column.
 */
export const EDGE_GUTTER = 16;

/**
 * Place a floating element against the control that opened it: above where there
 * is room, below where there is not, and clamped into the viewport horizontally
 * so a cell at the edge of a scrolled table still reads.
 *
 * **Shared with `ui/anchored-panel.ts` rather than copied**, and that is the whole
 * reason it is a function: "clamped into the viewport" is one policy, and two
 * copies of it drifting apart is a visible bug at the one edge nobody photographs.
 * The panel is the bubble's *kind* grown a body (`docs/UI.md` §9), so it is the
 * same arithmetic and not merely a similar one — `anchored-panel.test.ts` clamps both at
 * one edge and asserts they answer alike.
 *
 * Both surfaces are attached to the document rather than to the cell, because a
 * table scrolls inside an overflow box and anything inside that box would be
 * clipped by it. So this reads the anchor's viewport box and writes `position:
 * fixed` coordinates.
 */
export function placeAnchored(el: HTMLElement, anchor: HTMLElement): void {
	const view = anchor.ownerDocument.defaultView;
	const box = anchor.getBoundingClientRect();
	const size = el.getBoundingClientRect();
	const width = view?.innerWidth ?? size.width;
	const above = box.top - size.height - ANCHOR_OFFSET;
	el.setCssStyles({
		top: `${above >= 0 ? above : box.bottom + ANCHOR_OFFSET}px`,
		left: `${Math.max(
			EDGE_GUTTER,
			Math.min(
				width - size.width - EDGE_GUTTER,
				box.left + box.width / 2 - size.width / 2,
			),
		)}px`,
	});
}

let openEl: HTMLElement | null = null;
let teardown: (() => void) | null = null;
let counter = 0;

/** Whether a popover is open, which a view's own Escape asks before acting. */
export function popoverOpen(): boolean {
	return openEl !== null;
}

/** Close whatever is open, and unhook everything it registered. */
export function closePopover(): void {
	teardown?.();
	teardown = null;
	openEl?.remove();
	openEl = null;
}

/**
 * Show `text` anchored to `anchor`. Placed above where there is room and
 * below where there is not, and clamped into the viewport horizontally so a
 * cell at the edge of a scrolled table still reads.
 *
 * Attached to the document rather than the cell: the table scrolls inside an
 * overflow box, and a bubble inside that box would be clipped by it.
 */
export function showPopover(anchor: HTMLElement, text: string): void {
	const doc = anchor.ownerDocument;
	const view = doc.defaultView;
	closePopover();

	const el = doc.body.createDiv({ cls: 'sheetsmith-popover', text });
	el.id = `sheetsmith-popover-${++counter}`;
	el.setAttribute('role', 'tooltip');

	// Named by what it explains, for as long as it is explaining it — and then
	// given back whatever described it before. A glyph door or a ring that points
	// at a `.sheetsmith-sr-only` twin of its own would otherwise lose that twin
	// after one press, which is a reader with no pointer losing the account the
	// moment they asked for it once. Each caller used to re-set it on focus; one
	// restore here is the policy applied once (`PATTERNS.md` §1).
	const previous = anchor.getAttribute('aria-describedby');
	anchor.setAttribute('aria-describedby', el.id);

	placeAnchored(el, anchor);

	const dismiss = () => closePopover();
	/*
	 * **An Escape spent closing the bubble goes no further.** Stopped and its
	 * default cancelled here, in capture on the document, so a listener further
	 * down — a view's own Escape, such as a sheet leaving a snapshot compare
	 * (`docs/features/snapshot-compare.md` § The banner) — never sees the same
	 * key and acts on it as well. Right without that caller: one key, one effect.
	 */
	const onKey = (event: KeyboardEvent) => {
		if (event.key !== 'Escape') return;
		event.stopPropagation();
		event.preventDefault();
		dismiss();
	};
	// The next press anywhere, a scroll, or Escape. Capture, so a press that
	// something else swallows still counts as "the user moved on".
	doc.addEventListener('pointerdown', dismiss, true);
	doc.addEventListener('keydown', onKey, true);
	view?.addEventListener('scroll', dismiss, true);

	teardown = () => {
		doc.removeEventListener('pointerdown', dismiss, true);
		doc.removeEventListener('keydown', onKey, true);
		view?.removeEventListener('scroll', dismiss, true);
		if (previous === null) anchor.removeAttribute('aria-describedby');
		else anchor.setAttribute('aria-describedby', previous);
	};
	openEl = el;
}

/**
 * Reveal `text()` on a long press, and tell the caller to swallow the click
 * that follows. The press is a second gesture on a control that already has
 * one, so the tap it grew out of must not also fire.
 *
 * Touch only. A mouse already has the hover that `title` answers, so the
 * press would buy nothing and cost the thing it disambiguates against: a
 * click held past LONG_PRESS would open a bubble and then be swallowed,
 * which is a deliberate click that does nothing. Holding a click that long
 * is ordinary for a hand with a tremor, so the cost lands hardest on the
 * people least able to avoid it. A disambiguation delay is only worth paying
 * where the gesture it disambiguates actually exists.
 *
 * Returns a function reporting whether the click now arriving belongs to a
 * long press that already did its job.
 *
 * **Two arguments, which is every caller's shape.** The swallow above works
 * because every control this serves runs its own action on `click`, so a caller
 * can decline that click. The one control that could not — a native `<select>`,
 * whose picker the browser opens on the press itself, under the bubble — no
 * longer exists: a modifier cell is a button with one gesture, and its popup
 * carries the explanation the hold used to open.
 */
export function bindLongPress(
	el: HTMLElement,
	text: () => string | null,
): () => boolean {
	const view = el.ownerDocument.defaultView;
	let timer: number | undefined;
	let down: PointerEvent | null = null;
	let fired = false;

	const cancel = () => {
		if (timer !== undefined) view?.clearTimeout(timer);
		timer = undefined;
		down = null;
	};

	el.addEventListener('pointerdown', (event) => {
		fired = false;
		cancel();
		if (event.pointerType === 'mouse') return;
		down = event;
		timer = view?.setTimeout(() => {
			const message = text();
			if (message === null) return;
			fired = true;
			showPopover(el, message);
		}, LONG_PRESS);
	});
	// A finger on its way across, slowly, is not holding still: the press it
	// began with is a scroll or a swipe, which asks nothing.
	el.addEventListener('pointermove', (event) => {
		if (down !== null && byFinger(event) && hasDrifted(down, event)) cancel();
	});
	el.addEventListener('pointerup', cancel);
	for (const event of ['pointerleave', 'pointercancel']) {
		el.addEventListener(event, cancel);
	}

	return () => {
		if (!fired) return false;
		fired = false;
		return true;
	};
}
