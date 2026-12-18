/*
 * Holding a just-added list entry in place until the reader leaves it, and
 * letting it go once the interaction that took focus away has finished
 * (`docs/features/sorted-entries.md` D11).
 *
 * A sorted list would otherwise move a new row away from its **Add** control
 * at the first commit into it, out of view, while the reader is still filling
 * it in. The component draws the entry last while it is held and asks this
 * module when to stop. Nothing here knows what a row or a record is: it watches
 * an element, focus and the pointer, and says when.
 *
 * **Armed when focus leaves the entry**, a `focusout` whose new target is
 * outside it, and fired by one of two routes:
 *
 * - **Pointer.** A press is in progress (a `pointerdown` with no `click`,
 *   `pointerup` or `pointercancel` after it yet). It fires **one task after
 *   that press's `click`**, once every click handler has run, so the control the
 *   reader pressed answers the press it received before any row moves under
 *   the pointer: a press focuses on `pointerdown` and commits on `click`
 *   (`docs/PATTERNS.md` §6). A press that slides off and fires no `click`
 *   fires one task after its `pointerup`, which also covers the `click`, since
 *   a browser fires that in the same task; a `pointercancel` fires at once. The
 *   press is watched on the document in the capture phase, so a press a
 *   control swallows still counts, which is `arm-to-confirm.ts`'s outside-press
 *   rule.
 * - **Keyboard.** No press in progress: Tab, Shift+Tab or any key route out of
 *   the entry. It fires **one task later**, which is the first moment focus has
 *   landed where the key sent it; inside `focusout` the document still reports
 *   the body.
 *
 * **Armed once more after every render that holds an entry**, one task later:
 * a rebuild draws the held entry before the view puts focus back, so a reader
 * who left during the commit that rebuilt has no `focusout` left to arm with.
 * Where focus came back into the entry, the check turns itself away.
 *
 * **It fires only if focus is still outside the entry**, found again in the
 * current DOM. That turns away what is not the reader leaving: the window
 * losing focus (focus stays in the entry), a rebuild replacing the entry's
 * controls (the entry is gone from this render, and the next render holds it
 * again), and a press that ends back inside.
 *
 * **One set of document listeners per window**, shared by every hold in it and
 * removed once none is left. **A hold belongs to its entry element, not to a
 * component id**: two sheets on one layout share every id, and a render of one
 * must not end the other's watch. So nothing ends a hold by name. A rebuild
 * detaches the entry it watched, and a watch whose entry is detached is pruned
 * at the next hold or the next press in that window, whichever comes first.
 *
 * **It has a test file of its own**, which `docs/PATTERNS.md` §10 says a
 * gesture module should not grow. The departure is deliberate: a gesture
 * module that owns state shared across views gets its own file, because the
 * shared listeners and the pruning cannot be seen through one component. The
 * routes a reader presses stay tested in the Table and Record set suites.
 */

import type { RenderContext } from '../types';

/**
 * The entry a component holds this render, by its focus key, or null: the
 * view's hold where the list can be sorted, let go (and the view told) where
 * no entry `answers` to it any more, because the entry was deleted.
 */
export function heldKeyOf(
	context: Pick<RenderContext, 'heldEntry' | 'onHoldEntry'>,
	sorting: boolean,
	answers: (key: string) => boolean,
): string | null {
	const key = sorting ? (context.heldEntry ?? null) : null;
	if (key === null || answers(key)) return key;
	context.onHoldEntry?.(null);
	return null;
}

/** What a hold needs from the component holding its entry. */
export interface EntryHoldOptions {
	/** The held entry as this render drew it. */
	entry: HTMLElement;
	/** Called once, when the reader has left and the interaction has finished. */
	release: () => void;
}

/** One hold: its entry, its release, and whether a focus loss is waiting to fire. */
interface Watch {
	entry: HTMLElement;
	release: () => void;
	armed: boolean;
	timer: number | undefined;
	onFocusOut: (event: FocusEvent) => void;
}

/** A window's holds, the press in progress there, and its listeners. */
interface WindowHolds {
	watches: Set<Watch>;
	pressing: boolean;
	onPointerDown: () => void;
	onSettled: () => void;
	onCancel: () => void;
}

/** Every window with a hold in force, by its document. */
const windows = new WeakMap<Document, WindowHolds>();

/** Stop one watch: its own listener, its timer, its place in its window. */
function stop(doc: Document, watch: Watch): void {
	watch.entry.removeEventListener('focusout', watch.onFocusOut);
	if (watch.timer !== undefined) doc.defaultView?.clearTimeout(watch.timer);
	watch.timer = undefined;
	const held = windows.get(doc);
	if (held === undefined) return;
	held.watches.delete(watch);
	if (held.watches.size > 0) return;
	doc.removeEventListener('pointerdown', held.onPointerDown, true);
	doc.removeEventListener('pointerup', held.onSettled, true);
	doc.removeEventListener('click', held.onSettled, true);
	doc.removeEventListener('pointercancel', held.onCancel, true);
	windows.delete(doc);
}

/** Stop every watch whose entry a rebuild detached. */
function prune(doc: Document): void {
	const held = windows.get(doc);
	if (held === undefined) return;
	for (const watch of [...held.watches]) if (!watch.entry.isConnected) stop(doc, watch);
}

/** Fire a watch: release it where focus is outside its entry, now. */
function fire(doc: Document, watch: Watch): void {
	watch.timer = undefined;
	if (!watch.armed) return;
	watch.armed = false;
	// A rebuild took the entry: the render that replaced it holds it now.
	if (!watch.entry.isConnected) {
		stop(doc, watch);
		return;
	}
	// Still or again inside: not the reader leaving. Armed again by the next
	// focus loss.
	const active = doc.activeElement;
	if (active !== null && watch.entry.contains(active)) return;
	stop(doc, watch);
	watch.release();
}

/** Fire one task from now, once, however many routes ask. */
function later(doc: Document, watch: Watch): void {
	if (watch.timer !== undefined) return;
	const view = doc.defaultView;
	if (view === null) {
		fire(doc, watch);
		return;
	}
	watch.timer = view.setTimeout(() => fire(doc, watch), 0);
}

/** The window's shared state, its listeners added on first use. */
function windowOf(doc: Document): WindowHolds {
	const found = windows.get(doc);
	if (found !== undefined) return found;
	const held: WindowHolds = {
		watches: new Set(),
		pressing: false,
		onPointerDown: () => {
			prune(doc);
			held.pressing = true;
		},
		onSettled: () => {
			held.pressing = false;
			for (const watch of [...held.watches]) if (watch.armed) later(doc, watch);
		},
		onCancel: () => {
			held.pressing = false;
			for (const watch of [...held.watches]) {
				if (!watch.armed) continue;
				if (watch.timer !== undefined) doc.defaultView?.clearTimeout(watch.timer);
				fire(doc, watch);
			}
		},
	};
	doc.addEventListener('pointerdown', held.onPointerDown, true);
	doc.addEventListener('pointerup', held.onSettled, true);
	doc.addEventListener('click', held.onSettled, true);
	doc.addEventListener('pointercancel', held.onCancel, true);
	windows.set(doc, held);
	return held;
}

/**
 * Watch `entry` and call `release` once the reader has left it (the header).
 * Returns what stops the watch without releasing.
 */
export function holdEntry(options: EntryHoldOptions): () => void {
	const { entry } = options;
	const doc = entry.ownerDocument;
	const held = windowOf(doc);
	const watch: Watch = {
		entry,
		release: options.release,
		armed: false,
		timer: undefined,
		onFocusOut: (event) => {
			// `relatedTarget` is an element or null, so `contains` takes it
			// whole, with no `instanceof` to fail across a popout window.
			const next = event.relatedTarget as Node | null;
			if (next !== null && entry.contains(next)) return;
			watch.armed = true;
			if (!held.pressing) later(doc, watch);
		},
	};
	entry.addEventListener('focusout', watch.onFocusOut);
	held.watches.add(watch);
	// **Pruned after this watch joins, never before**: the watch a rebuild
	// detached is often the window's only one, and emptying the window first
	// would drop its listeners and forget a press in progress, whose commit is
	// what caused this rebuild.
	prune(doc);
	// The check after a render (the header): armed, and turned away where focus
	// is back in the entry by then. A press in progress fires it at its end
	// instead, so no row moves between its two halves.
	watch.armed = true;
	if (!held.pressing) later(doc, watch);
	return () => stop(doc, watch);
}

/**
 * How many holds a window has in force. A test seam, exported for
 * `entry-hold.test.ts` alone and kept deliberately: a pruned watch has no other
 * mark a test can read, since a detached entry draws nothing and its listeners
 * are shared with every other hold in the window. It only reads.
 */
export function holdsIn(doc: Document): number {
	return windows.get(doc)?.watches.size ?? 0;
}
