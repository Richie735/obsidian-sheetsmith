/*
 * Making a drawn sheet read-only, as one pass over its DOM
 * (`docs/features/character-snapshots.md` § Read-only).
 *
 * A snapshot is drawn by the sheet's own draw, so its components draw live
 * controls: steppers, rings, fields, selects. Each would paint optimistically
 * under a press and then hand an `onChange` to nowhere. This pass runs after
 * the draw and leaves nothing a press can change:
 *
 * - **Text fields are read-only, every other form control disabled.** A text
 *   `input` and a `textarea` take `readonly`, so a value cut off at its cell's
 *   edge can still be focused, scrolled, selected and copied; a `select`, and a
 *   checkbox, radio, range or colour input, is `disabled`, since `readonly`
 *   means nothing to them and a disabled `select` opens no picker on a phone,
 *   where a capture-phase cancel might arrive after it. `contenteditable`
 *   becomes `"false"` wherever an element carries it. A clipped input still
 *   shows its whole value in a `title` on hover (`ui/truncation.ts`).
 * - **What a read-only field still refuses** is listed at `READONLY_REFUSED`:
 *   the platform writes nothing into it, but a component's own keydown
 *   handlers would still run (Enter commits, an arrow steps a number), so the
 *   listener below stops every key before them, and cancels the keys whose
 *   default a component reads as an edit. Blur commits nothing, since a field
 *   that cannot change hands back the value it was drawn with.
 * - **Buttons are blocked, except the view-only ones**: every `button` and
 *   `role="button"` without the view-only mark is `aria-disabled="true"`, so it
 *   is announced as unavailable, and a capture-phase listener on the root
 *   cancels every press and key that would reach a control before any
 *   component's own handler runs.
 * - **Write-only controls are taken out**: anything carrying the write-only
 *   mark (`interaction/write-only.ts`), a stepper or an add row, is `inert`,
 *   so it leaves the tab order and the accessibility tree, and the snapshot's
 *   stylesheet hides it, keeping its space where its component asked.
 * - **Let through**: links, so a snapshot's `[[Sunblade]]` still goes to
 *   Sunblade, and anything inside an element carrying the view-only mark
 *   (`interaction/view-only.ts`), with every key, so a tab strip's arrows work.
 *
 * **It names no component.** What it reads is the platform's vocabulary —
 * elements, roles, the one shared mark — so a component added later is frozen
 * with nothing to learn, and one that forgets the mark fails safe. A test scans
 * this file for a component's class name.
 *
 * DOM over a root, importing nothing from `obsidian` and knowing no view, like
 * the other passes in this folder, so the harness imports it rather than copies
 * it.
 *
 * **Refused: `inert`.** One attribute, and it takes the whole sheet out of the
 * accessibility tree and blocks every link and every tab — right for an
 * author's preview, wrong for a view whose purpose is to be read.
 */

import { VIEW_ONLY_ATTRIBUTE } from '../interaction/view-only';
import { WRITE_ONLY_ATTRIBUTE } from '../interaction/write-only';
import { revealWhenTruncated } from '../ui/truncation';

/** What the pass lets through without looking further. */
const LINK = 'a, .internal-link, .external-link';
const VIEW_ONLY = `[${VIEW_ONLY_ATTRIBUTE}]`;
/** Every element a press would change something through. */
const CONTROL =
	'button, input, select, textarea, [role="button"], [role="slider"], [role="checkbox"], [role="switch"], [role="spinbutton"], [contenteditable], [tabindex]';

/**
 * The input types `readonly` governs; every other one is disabled. The date
 * and time types too: `readonly` keeps their value focusable and copyable and
 * opens no picker, where `disabled` would dim them for nothing.
 */
export const TEXT_TYPES: ReadonlySet<string> = new Set([
	'',
	'text',
	'search',
	'number',
	'email',
	'url',
	'tel',
	'password',
	'date',
	'time',
	'datetime-local',
	'month',
	'week',
]);

/**
 * Whether a field is one the pass makes read-only rather than disabled: a
 * `textarea`, or an `input` whose type takes typed text.
 */
function isTextField(el: Element): el is HTMLInputElement | HTMLTextAreaElement {
	if (el.tagName === 'TEXTAREA') return true;
	return el.tagName === 'INPUT' && TEXT_TYPES.has((el.getAttribute('type') ?? '').toLowerCase());
}

/**
 * What a read-only field still refuses, cancelled where it would reach one.
 * The events that carry an edit, and the keys a component reads as one: Enter
 * commits, Up, Down or a page key steps a number, and a typed character, which
 * the platform already drops, so the reader is told why. A `textarea` refuses
 * Enter and typing, and lets its arrows and page keys move the caret.
 */
const READONLY_REFUSED = new Set(['beforeinput', 'paste', 'cut', 'drop', 'change']);
// Up and Down without Shift, and the page keys: they step a number field. Left,
// Right, Home and End move the caret, and Shift with any arrow a selection,
// which is how a value cut off at its cell's edge is read; those are stopped
// from every handler, never cancelled.
const READONLY_INPUT_KEYS = new Set(['Enter', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown']);

/**
 * Shift with Up or Down, which on a read-only input extends the selection to
 * an end of the value rather than stepping it, so it passes like Left and
 * Right do.
 */
function extendsSelection(event: KeyboardEvent): boolean {
	return event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown');
}

/**
 * A key that would type into a live field: a character, Backspace or Delete.
 * The platform types nothing into a read-only one, so cancelling it changes
 * nothing; it is refused so that the reader is told why nothing happened.
 */
function typesSomething(event: KeyboardEvent): boolean {
	return event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete';
}

/** Events cancelled wherever they would reach a control. */
const CANCELLED = [
	'pointerdown',
	'mousedown',
	'click',
	'dblclick',
	'beforeinput',
	'change',
	'paste',
	'cut',
	'drop',
	'dragstart',
	'keydown',
] as const;

/** The keys that move focus or leave, which a read-only sheet still answers. */
function passes(event: KeyboardEvent): boolean {
	return event.key === 'Tab' || event.key === 'Escape' || event.ctrlKey || event.metaKey;
}

/** A press `reveal` is asked about: a click, or Enter or Space. */
function asksReveal(event: Event): boolean {
	if (event.type === 'click') return true;
	return event instanceof KeyboardEvent && event.type === 'keydown' && (event.key === 'Enter' || event.key === ' ');
}

/** What `freezeControls` hands back. */
export interface Frozen {
	/** Take the listener off the root, before the next render freezes again. */
	release(): void;
}

/**
 * Freeze every control drawn under `root`, and keep anything drawn there from
 * answering a press until `release`.
 *
 * `onBlocked` is called once per freeze, on the first press or key the pass
 * cancels on a control, so the view can say why nothing happened; a press on a
 * view-only control or a link calls nothing.
 *
 * `reveal` is asked on a click, and on Enter or Space, before the press is
 * cancelled: a host that answers `true` has shown something read-only for the
 * target (a compare's popover over a derived number,
 * `docs/features/snapshot-compare.md` § The marks), so the press is spent and
 * the read-only sentence is not said. The press is still stopped and
 * cancelled, so no component's own handler runs. The pass asks and names
 * nothing; what the target is, is the host's question.
 */
export function freezeControls(
	root: HTMLElement,
	onBlocked: () => void,
	reveal?: (target: Element) => boolean,
): Frozen {
	for (const field of Array.from(root.querySelectorAll('input, select, textarea'))) {
		if (isTextField(field)) field.readOnly = true;
		else (field as HTMLInputElement | HTMLSelectElement).disabled = true;
		// Every input also reveals a clipped value on hover, measured when the
		// pointer arrives, for a reader who points rather than focuses.
		if (field.tagName === 'INPUT') revealWhenTruncated(field as HTMLElement);
	}
	for (const control of Array.from(root.querySelectorAll(`[${WRITE_ONLY_ATTRIBUTE}]`))) {
		control.setAttribute('inert', '');
	}
	for (const editable of Array.from(root.querySelectorAll('[contenteditable]'))) {
		editable.setAttribute('contenteditable', 'false');
	}
	for (const button of Array.from(root.querySelectorAll('button, [role="button"]'))) {
		if (button.closest(VIEW_ONLY) !== null) continue;
		if (button.closest(`[${WRITE_ONLY_ATTRIBUTE}]`) !== null) continue;
		button.setAttribute('aria-disabled', 'true');
	}

	let said = false;
	const block = (event: Event): void => {
		const target = event.target;
		if (!(target instanceof Element)) return;
		if (target.closest(LINK) !== null || target.closest(VIEW_ONLY) !== null) return;
		if (event instanceof KeyboardEvent && passes(event)) return;
		// Asked before anything is cancelled for what a press would read rather
		// than change; answered, the press is spent here and nothing is said.
		if (reveal !== undefined && asksReveal(event) && reveal(target)) {
			event.stopPropagation();
			event.preventDefault();
			return;
		}
		// Only a control drawn under the root: the root itself may carry a
		// `tabindex` from the workspace, and is never a control of the sheet's.
		const hit = target.closest(CONTROL);
		const control = hit !== null && hit !== root && root.contains(hit);
		// **A read-only field is read, not pressed**: focus, selection and copy
		// keep their defaults, and only what would edit it is cancelled. Every
		// event still stops here, so no component's own handler runs.
		if (control && isTextField(hit) && hit.readOnly) {
			event.stopPropagation();
			const refused =
				READONLY_REFUSED.has(event.type) ||
				(event instanceof KeyboardEvent &&
					event.type === 'keydown' &&
					(event.key === 'Enter' ||
						typesSomething(event) ||
						(hit.tagName === 'INPUT' && READONLY_INPUT_KEYS.has(event.key) && !extendsSelection(event))));
			if (!refused) return;
			event.preventDefault();
			if (!said) {
				said = true;
				onBlocked();
			}
			return;
		}
		// A press on plain text keeps its default, so a reader can still select
		// and copy what the snapshot says; only a control's press is cancelled.
		// The component's own handler is stopped either way, since a card routes
		// a press on its padding to its field.
		event.stopPropagation();
		if (control || (event.type !== 'pointerdown' && event.type !== 'mousedown')) {
			event.preventDefault();
		}
		if (control && !said && (event.type === 'click' || event.type === 'keydown')) {
			said = true;
			onBlocked();
		}
	};
	for (const type of CANCELLED) root.addEventListener(type, block, true);
	return {
		release: () => {
			for (const type of CANCELLED) root.removeEventListener(type, block, true);
		},
	};
}
