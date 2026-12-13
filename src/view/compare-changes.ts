/*
 * **Changes**, the first control of a compare's footer, and the list it opens
 * (`docs/features/snapshot-banner.md` § The footer, § The Changes list).
 *
 * Its own module because it is its own job: the button's words (a count
 * that never truncates, a step's *n of N*, the *· layout changed* suffix and
 * the hidden lead that makes its accessible name), and a dialog listing every
 * marked place and every layout change. `compare-chrome.ts` places it in the
 * footer and hands it what it lists; `compare-session.ts` reads its key and
 * its words. The split follows `ui/modifier-form.ts`, which left the table's
 * cell the same way (`docs/PATTERNS.md` §1, §2).
 *
 * It draws and reports presses; what a row's step does is the session's.
 */

import { TEXT } from '../en';
import { closeAnchoredPanel, focusFirstControl, openAnchoredPanelKey, showAnchoredPanel } from '../ui/anchored-panel';
import type { ComparePlace } from './compare-decorations';

/** The key the Changes list opens under, which a redraw and a leave close by. */
export const CHANGES_LIST_KEY = 'sheetsmith-compare-changes';

/** What the Changes list is drawn from. */
export interface ChangesOptions {
	/** The layout's changes since the snapshot, in order; the list's second section. */
	strip: readonly string[];
	/** The marked places as the sheet holds them now, in reading order: the list's rows. */
	places: () => readonly ComparePlace[];
	/** A row of the list pressed: step to the place at `index`. */
	onStepTo: (index: number) => void;
}

/** What the Changes button says. */
export interface CountState {
	total: number;
	/** The place last stepped to, from 0, or null before the reader steps. */
	step: number | null;
	hidden: boolean;
}

/**
 * The Changes button's words: what it shows, the suffix it adds, and whether
 * a hidden *Changes,* leads them. **The accessible name is not here**: it is
 * the button's own text, lead, words and spoken suffix, drawn once in
 * `drawChanges`, so there is one derivation of it and a test reads the DOM.
 */
export interface ChangesWords {
	/** The count, which never truncates: *10 changes*, *3 of 10*, *Layout changed*. */
	shown: string;
	/** Whether *· layout changed* follows the count. */
	suffix: boolean;
	/** Whether the name leads with *Changes,*: where the shown words do not say what they count. */
	led: boolean;
}

/**
 * The Changes button's words for `state`, where `layout` says the layout
 * changed since the snapshot (`docs/features/snapshot-banner.md` § The
 * footer). Hiding the marks changes none of them.
 */
export function countWords(state: CountState, layout: boolean): ChangesWords {
	const { total, step } = state;
	if (total === 0) return { shown: layout ? 'Layout changed' : changeCount(0), suffix: false, led: layout };
	if (step === null) return { shown: changeCount(total), suffix: layout, led: false };
	return { shown: `${step + 1} of ${total}`, suffix: layout, led: true };
}

/** *10 changes*, *1 change*, *No changes*: the one word for one thing (owner ruling 2). */
export function changeCount(total: number): string {
	if (total === 0) return 'No changes';
	return total === 1 ? '1 change' : `${total} changes`;
}

/** What the polite region says on a step: *Change 3 of 10*. */
export function stepWords(at: number, total: number): string {
	return `Change ${at + 1} of ${total}`;
}

/** The Changes button and what writes its words. */
export interface ChangesButton {
	/** The slot the button holds its place in, the controls line's child. */
	slot: HTMLElement;
	button: HTMLElement;
	/** *No changes* as plain text, drawn in the button's place where there is nothing to list. */
	plain: HTMLElement;
	write(state: CountState, layout: boolean): void;
	/** Whether the button is drawn: false where the slot reads *No changes* as text. */
	pressable(): boolean;
}

/** The suffix after the count, drawn: its dot and its words. */
const SUFFIX = ' · layout changed';

/** The total the slot is held at, at least: three digits of tabular figures. */
const RESERVED_TOTAL = 999;

/**
 * **Changes**: the count, which never truncates, the *· layout changed*
 * suffix that gives way first, and the sheet's one chevron after its words,
 * one phrase with no gap inside it. A press opens the list.
 *
 * **Where there is nothing to list it is not a button** (design wave, D3):
 * no marked place and no layout change draws *No changes* as plain text in
 * the button's place, with no chevron, no popup and no tab stop, since the
 * chevron is the one thing saying a word opens a list (`docs/UI.md` §9). It
 * is still read where it sits on the line. *Layout changed* with no marked
 * place still opens the list, so it stays a button.
 *
 * **Its width is held by a slot, and the button fills it**
 * (`docs/features/snapshot-banner.md` § Owner amendment, 2026-12-13): two
 * copies of the button share the slot's one cell with it, hidden and out of
 * reach, and the button stretches to the wider, its words at its start and
 * its chevron at its end, so no gap opens between it and the arrows after it.
 * **The copies do not read this compare's count**: they read the count's two
 * forms at 999, *999 changes* and *999 of 999*, each with the suffix, so the
 * slot is the same width for every compare of up to 999 changes, layout
 * changed or not, and neither a step nor a pick moves **Previous** or
 * **Next**. A compare of 1,000 changes or more reads its own total there
 * instead, so the slot widens for it alone: the one case the arrows move.
 */
export function drawChanges(into: HTMLElement, options: ChangesOptions, hidden: () => boolean): ChangesButton {
	const slot = into.createDiv('sheetsmith-compare-changes-slot');
	const button = slot.createEl('button', { cls: 'sheetsmith-compare-changes' });
	button.type = 'button';
	button.setAttribute('aria-haspopup', 'dialog');
	button.setAttribute('aria-expanded', 'false');
	// Named by its own words, with *Changes,* where the words lack it: a
	// hidden lead inside rather than an `aria-label`, so the name is the label
	// (WCAG 2.5.3) and the app draws no tooltip.
	const lead = button.createSpan({ cls: 'sheetsmith-sr-only' });
	const count = button.createSpan({ cls: 'sheetsmith-compare-changes-count' });
	const suffix = button.createSpan({ cls: 'sheetsmith-compare-changes-suffix', text: SUFFIX });
	suffix.setAttribute('aria-hidden', 'true');
	// Read where the suffix is not drawn, a phone's footer, as where it is.
	const spokenSuffix = button.createSpan({ cls: 'sheetsmith-sr-only', text: ', layout changed' });
	// In the button's cell, so the slot, which the copies size, is the same
	// width either way.
	const plain = slot.createSpan({ cls: 'sheetsmith-compare-changes-plain' });
	plain.hidden = true;
	const reserves = [0, 1].map(() => drawReserve(slot));
	let total = 0;
	let disabled = true;
	button.addEventListener('click', () => {
		if (disabled) return;
		if (openAnchoredPanelKey() === CHANGES_LIST_KEY) {
			closeAnchoredPanel();
			return;
		}
		openList(button, options, hidden());
	});
	return {
		slot,
		button,
		plain,
		pressable: () => !disabled,
		write(state, layout) {
			total = state.total;
			const words = countWords(state, layout);
			lead.setText(words.led ? `${TEXT.changes}, ` : '');
			count.setText(words.shown);
			// Both of the count's forms at three digits, or at this total where
			// it has more, suffix and all: the widest the button says for any
			// compare up to 999, so a step or a pick leaves the slot alone.
			const held = Math.max(total, RESERVED_TOTAL);
			const forms = [changeCount(held), `${held} of ${held}`];
			reserves.forEach((reserve, index) => {
				reserve.count.setText(forms[index] ?? words.shown);
			});
			suffix.hidden = !words.suffix;
			spokenSuffix.setText(words.suffix ? ', layout changed' : '');
			disabled = total === 0 && !layout;
			button.hidden = disabled;
			plain.hidden = !disabled;
			plain.setText(disabled ? words.shown : '');
		},
	};
}

/** A hidden copy of the Changes button, holding the slot's width for one form of the count. */
interface Reserve {
	count: HTMLElement;
}

/**
 * A copy of the button in the slot, drawn as the button is so it measures
 * the same, and never seen, pressed, focused or read: `visibility: hidden`
 * by the stylesheet, and `inert` and `aria-hidden` for anything the
 * stylesheet does not reach.
 */
function drawReserve(slot: HTMLElement): Reserve {
	const reserve = slot.createEl('button', { cls: 'sheetsmith-compare-changes sheetsmith-compare-changes-reserve' });
	reserve.type = 'button';
	reserve.tabIndex = -1;
	reserve.setAttribute('inert', '');
	reserve.setAttribute('aria-hidden', 'true');
	const count = reserve.createSpan({ cls: 'sheetsmith-compare-changes-count' });
	// Always drawn, so the slot holds the suffix's width whether this compare
	// has one or not; a phone's stylesheet hides it, on the copies as on the button.
	reserve.createSpan({ cls: 'sheetsmith-compare-changes-suffix', text: SUFFIX });
	return { count };
}

/**
 * The Changes list, in the shared anchored panel under its button: the marked

 * places in reading order, each a row that steps to it, then the layout's
 * changes since the snapshot, which have nowhere on the sheet to go.
 */
function openList(button: HTMLElement, options: ChangesOptions, hidden: boolean): void {
	const panel = showAnchoredPanel(button, TEXT.changes, CHANGES_LIST_KEY, null, () => {
		button.setAttribute('aria-expanded', 'false');
		button.removeAttribute('aria-controls');
	});
	button.setAttribute('aria-expanded', 'true');
	const dialog = panel.body.parentElement;
	if (dialog !== null) button.setAttribute('aria-controls', dialog.id);
	const list = panel.body.createDiv('sheetsmith-compare-list');
	const places = options.places();
	if (places.length > 0) {
		if (hidden) list.createDiv({ cls: 'sheetsmith-compare-list-lead', text: `Choose ${TEXT.markedMode} to step to these.` });
		const rows = list.createEl('ul', { cls: 'sheetsmith-compare-list-places' });
		places.forEach((place, index) => {
			const row = rows.createEl('li').createEl('button', { cls: 'sheetsmith-compare-list-row' });
			row.type = 'button';
			row.createSpan({ cls: 'sheetsmith-compare-list-name', text: place.name });
			// A comma between the two, heard and not seen: *Level, Changed · now 7*.
			row.createSpan({ cls: 'sheetsmith-sr-only', text: ', ' });
			row.createSpan({ cls: 'sheetsmith-compare-list-detail', text: place.detail });
			if (hidden) row.setAttribute('aria-disabled', 'true');
			row.addEventListener('click', () => {
				if (row.getAttribute('aria-disabled') === 'true') return;
				// Closed without sending focus back: the step moves it to the place.
				closeAnchoredPanel();
				options.onStepTo(index);
			});
		});
	}
	if (options.strip.length > 0) {
		const heading = list.createDiv({ cls: 'sheetsmith-compare-list-heading', text: 'Layout changed since this snapshot' });
		heading.id = `${dialog?.id ?? 'sheetsmith-compare-list'}-layout`;
		const lines = list.createEl('ul', { cls: 'sheetsmith-compare-list-layout' });
		lines.setAttribute('aria-labelledby', heading.id);
		for (const line of options.strip) lines.createEl('li', { text: line });
	}
	panel.place();
	focusFirstControl(panel);
	// A list of layout lines alone has no row to land on, so the list itself
	// takes focus, which keeps Escape and the reader inside the dialog.
	if (!list.contains(list.ownerDocument.activeElement)) {
		list.setAttribute('tabindex', '-1');
		list.focus();
	}
}
