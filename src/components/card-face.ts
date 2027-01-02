/*
 * The face of one card: title, abbreviation, derived number, editable value,
 * editable note line. Card renders its lone card through here, Card set one
 * per entry, and Pool takes the derived formatting; any future component
 * wanting the same look renders through here too.
 *
 * Named for the face rather than for the card because `card.ts` is the
 * component (SPEC §2), and the shared painter is what a card looks like
 * rather than the thing a layout places.
 *
 * The editing gesture itself lives in editable.ts, because a table cell has
 * to behave the same way under the hand as a card does.
 */

import { bindEditable, UNRESOLVED_DELAY } from '../interaction/editable';
import { onPressSettled } from '../interaction/finger-tap';
import {
	headlineValue,
	holdsHeadlineStop,
	isHeadlineCut,
	refitHeadline,
	stampHeadline,
} from '../ui/headline-fit';
import { showPopover } from '../ui/popover';
import { revealWhenTruncated } from '../ui/truncation';
import { drawSelectFace } from '../ui/select-face';
import { sameNumber } from './effective-value';
import { stampCompareName, stampPublishedHost } from './compare-part';
import { ModifierAccount, stampChoiceHost, stampModifiedHost } from './modifier-breakdown';
import { renderAccountDoor } from './account-door';
import { renderAccountNotes } from './note-mark';
import { STATE_DOOR_CLASS } from './state-ring';

/**
 * What nothing stored looks like in the value slot (SPEC §4.2). One constant
 * because the two controls in this file have to agree about it: the field
 * shows it as a placeholder, the menu as its first line, and the whole
 * argument for that line is that it is the mark the field already shows.
 * Spelled twice, changing one silently left the menu disagreeing with the
 * field it was justified by.
 */
const EMPTY_MARK = '—';

/** Said of the one line in the menu that the layout did not put there. */
const STRAY_TITLE =
	'Not one of this card\'s options. The note keeps it until something else is chosen.';

/**
 * Ids for the sr-only breakdown twins, so each anchor names its own.
 *
 * Module scope for `popover.ts`'s reason: an id has to be unique across every
 * card on the sheet, and a counter inside one render would restart at every card.
 */
let breakdowns = 0;

export interface CardFaceDerived {
	text: string;
	/** True when the formula did not resolve; styled as status, not data. */
	unresolved?: boolean;
	/**
	 * Why it did not resolve, in words. Same rule as a computed table cell:
	 * "mod() takes 1 argument, got 2" is a next action, and "did not
	 * resolve" is a status. Omitted where the caller has no explainer.
	 */
	reason?: string | null;
}

/**
 * A dropdown a modifier chose an option for, as the face draws it. Each member
 * takes the stored value as it stands now, since a choice moves it before the
 * sheet rebuilds.
 */
export interface CardFaceChoice {
	/** The option the menu draws at rest: the chosen one, or the stored one where refused. */
	drawn: (stored: string) => string;
	/**
	 * Whether the menu wears the dotted rule: a Sets line is listed, applied or
	 * refused. Not for a stopped one alone, which chose nothing.
	 */
	marked: boolean;
	/** `Set by a modifier; your own: Medium`, or null where the two agree. */
	own: (stored: string) => string | null;
	/** What the live region says after a choice the face does not plainly show, or null. */
	unshown: (stored: string) => string | null;
}

/**
 * A door onto a value's whole account at the label line's end, in the note
 * mark's slot, where the card draws one in its place
 * (`docs/features/text-value-modifiers.md` D10).
 */
export interface CardFaceDoor {
	/** What a listener hears on the glyph: `Modifiers on Size`. */
	name: string;
	/** How many modifiers the account lists as stopped, which picks the glyph. */
	stopped: number;
	/** The account the door opens, against what the note now stores. */
	text: (stored: string) => string;
	/** The door's description against what the note now stores, or null. */
	description: (stored: string) => string | null;
}

export interface CardFaceOptions {
	title: string;
	/**
	 * Hide the title text. It still names the card's controls for assistive
	 * tech, so hiding it costs nothing to a screen reader.
	 */
	hideTitle?: boolean;
	/** Small line under the title, e.g. "WIS" under "Wisdom". */
	abbreviation?: string;
	/**
	 * Keep the abbreviation's slot even when it is empty, so cards in a row
	 * share a baseline. Defaults to true; a lone card has no row to align
	 * with, and an empty slot there is just a gap.
	 */
	reserveAbbreviation?: boolean;
	/** Editable stored value; omit to hide the value entirely. */
	value?: {
		current: string;
		/**
		 * What the pill reads **at rest**, where that differs from what is stored.
		 *
		 * The one case is a score something else is layered over: a Strength of 15
		 * with an item +2 on it is a 17, and 17 is the number a player looks for.
		 * Absent — every card that declares no `effective` formula — leaves the
		 * pill exactly what it has always been, the number that was typed.
		 *
		 * **It is display only, and the field goes back to `current` the moment it
		 * is focused.** That is not a nicety: `current` is `bindEditable`'s
		 * `initial`, which is the baseline Escape restores to, the number an arrow
		 * step increments, and what a blur compares against to decide whether
		 * anything changed. A field left reading 17 would step to 18 and commit 18
		 * as the *stored* score, which is character data drifting under a reader
		 * who only pressed an arrow key (CLAUDE.md 4). So the swap is what makes
		 * the whole feature safe rather than what makes it pretty: at rest the
		 * effective number, under a caret the number you typed.
		 */
		shown?: string;
		/**
		 * Closed list of choices, which turns the value slot into a menu over
		 * them. Absent is the field, and that is the whole switch: a card with
		 * options is a dropdown and a card without is a field (SPEC §4.2), so
		 * there is nothing here saying which control to draw.
		 *
		 * Each choice stores its `value` and shows its `label`, or its value
		 * where it has no label.
		 *
		 * **`shown` is ignored here**, and a dropdown never takes one: its text is
		 * a *label* for the stored value, chosen from a closed list, so a
		 * computed reading would be a word the list does not contain.
		 */
		options?: readonly { value: string; label?: string }[];
		/**
		 * What a modifier chose for a dropdown, where one did
		 * (`docs/features/text-value-modifiers.md` D9). **The Card pill's rule
		 * on a menu**: at rest the menu draws the chosen option, and the moment a
		 * hand reaches for it — a press, a key, focus — it shows the stored choice,
		 * so the menu opens on the reader's own and a choice writes the reader's
		 * own. Absent is the menu it has always been.
		 */
		choice?: CardFaceChoice;
		onCommit: (next: string) => void;
	};
	/**
	 * The name this card's number publishes, written beside its modified mark so
	 * the sheet's tint can find the number (`stampModifiedHost`). Absent where
	 * the caller publishes none.
	 */
	publishes?: string;
	/**
	 * Derived display. When present it is the card's big number, and the
	 * stored value drops into a small pill beneath it. `compute` re-derives
	 * the display from a draft value while the user types.
	 */
	derived?: CardFaceDerived & {
		compute?: (draft: string) => CardFaceDerived;
		/**
		 * What has been pushed at the name this number publishes, as one block of
		 * text, or null where nothing has (SPEC §5).
		 *
		 * **The floor is nearly free and that is worth noticing.** A modifiable
		 * value has a `derived` by construction, and the card already shows the
		 * derived number in large type over the stored value — so "this number is
		 * not the number you typed" is on screen the moment a target reads its
		 * slot. What this adds is the answer to "why", which is the half nothing
		 * in the surveyed category puts at the number.
		 *
		 * A block of text rather than the lines themselves, because the same text
		 * has to reach two carriers — the popover and an `.sheetsmith-sr-only`
		 * twin — and one builder is what stops them saying different things
		 * (`modifier-breakdown.ts`).
		 */
		modifiers?: string | null;
	};
	/**
	 * Editable free-text line under the value, for the qualifier a number
	 * cannot carry — "chain mail, shield" under an armour class. Omit to
	 * leave the line off the card.
	 */
	note?: {
		current: string;
		placeholder?: string;
		onCommit: (next: string) => void;
	};
	/**
	 * The notes a modifier pushed at the name this card publishes, where there
	 * are any (`docs/features/modifier-notes.md`): the whole account, both groups,
	 * and how many notes it lists. Draws the note mark at the inline end of the
	 * label's line.
	 *
	 * **Nothing to do with `note` above**, which is the character's own line and
	 * stays exactly as it is: that is character data in an editable field, and
	 * this is computed text owned by whichever row or definition pushed it.
	 * Merging them would make one field show words the note does not store.
	 */
	notes?: ModifierAccount;
	/**
	 * A door onto the value's account, drawn in the note mark's place; the
	 * caller then hands no `notes`, since its account carries them
	 * (`docs/features/text-value-modifiers.md` D10).
	 */
	door?: CardFaceDoor;
}

/**
 * Turn one field resolution into the card's derived display.
 *
 * The three fields always move together — the text, whether it resolved, and
 * why it did not — so deriving them together is what keeps a card from ever
 * showing "?" with no reason, or a reason for a number that came out fine.
 * The explanation is asked for only where the value already failed, so the
 * second evaluation is paid on the error path alone.
 */
export function toDerived(
	resolved: string | number | boolean | null | undefined,
	signed: boolean,
	explain?: () => string | null,
): CardFaceDerived {
	const unresolved = resolved === null;
	return {
		text: formatDerived(resolved, signed),
		unresolved,
		reason: unresolved ? (explain?.() ?? null) : null,
	};
}

/** "?" while unresolved; signed numbers read like modifiers ("+4", "-1"). */
export function formatDerived(
	value: string | number | boolean | null | undefined,
	signed: boolean,
): string {
	if (value === null || value === undefined) return '?';
	if (typeof value === 'number' && signed && value >= 0) return `+${value}`;
	return String(value);
}


function setDerived(el: HTMLElement, derived: CardFaceDerived): void {
	el.textContent = derived.text;
	el.classList.toggle(
		'sheetsmith-card-derived-unresolved',
		derived.unresolved === true,
	);
	if (derived.unresolved === true) {
		el.setAttribute('title', derived.reason ?? 'The formula did not resolve.');
	} else {
		el.removeAttribute('title');
	}
	// A new value inside a capped box resizes nothing the view's observer would
	// see, so the number is measured again here (`ui/headline-fit.ts`).
	refitHeadline(el);
}

/**
 * The value slot as a menu over a closed list.
 *
 * A native `<select>`, and there is no custom menu behind it: Obsidian's own
 * property editor uses one, and on a phone it is the OS picker, which is
 * better than anything drawn here and free (docs/UI.md §7). It also has no
 * draft, which is why none of the card's Enter, Escape or arrow rules reach
 * it — those are about a value on its way to being committed, and choosing an
 * option *is* the commit.
 */
function renderDropdown(
	slot: HTMLElement,
	title: string,
	current: string,
	options: readonly { value: string; label?: string }[],
	on: {
		onCommit: (next: string) => void;
		showDerived: (draft: string) => void;
		/**
		 * Blank the empty line's text, which is what the field does with its
		 * placeholder when a `derived` owns the headline: the em dash would be
		 * the card's second copy of the same nothing, and the smaller of the two
		 * would be the control. The line stays — it is what clears the value —
		 * and the chevron is what says the pill is still a menu.
		 */
		quietEmpty: boolean;
		/** What a modifier chose, where one did (D9). */
		choice?: CardFaceChoice;
		/** Say a line to the card's live region. */
		say: (text: string) => void;
		/** Run after a choice moves what the note holds, with what it now holds. */
		moved: (stored: string) => void;
	},
): HTMLSelectElement {
	const select = slot.createEl('select', 'sheetsmith-card-select');
	// The card's own label. A control whose visible content is a value rather
	// than a name has to take its name from somewhere, and the label is on
	// screen where a reader can see it agree (docs/UI.md §6).
	select.setAttribute('aria-label', title);

	const line = (value: string, text: string) => {
		const option = select.createEl('option');
		option.value = value;
		option.textContent = text;
		return option;
	};

	// First, and not one of the options: it is what the card already shows for
	// an empty value, so the empty state reads the same whether the card is a
	// field or a menu — and it is what makes "no option is a default" true
	// rather than merely intended (SPEC §4.2).
	line('', on.quietEmpty ? '' : EMPTY_MARK);
	// A blank label shows the value, which is the ordinary case: a list of
	// plain words pays nothing for the split.
	for (const option of options) line(option.value, option.label || option.value);

	/*
	 * A stored value the layout no longer offers is rendered, not corrected.
	 * Snapping to the first option, or to blank, would be a layout edit
	 * deleting character data (Constraint 4), and this is the Track rule one
	 * level down: a stored value outside a run is rendered rather than fixed.
	 *
	 * Last rather than first, so the layout's own list keeps the shape its
	 * author gave it and the anomaly is not the first thing the eye meets.
	 */
	let stray =
		current !== '' && !options.some((option) => option.value === current)
			? line(current, current)
			: null;
	/** What the note holds, which a choice moves before the sheet rebuilds. */
	let stored = current;
	const { choice } = on;
	/*
	 * **The words a dropdown a modifier chose carries** (D9): the title keeps the
	 * stray's sentence first where the stored value is one, and the reader's own
	 * as a description where it differs from what is drawn. Adds to the name
	 * rather than replacing it, because the control's visible content is words
	 * (docs/UI.md §6). No status colour and no "?": that glyph is for a value
	 * that did not resolve, and this one resolved fine — it is exactly what the
	 * note says.
	 */
	const describe = () => {
		const own = choice?.own(stored) ?? null;
		const title = [...(stray ? [STRAY_TITLE] : []), ...(own === null ? [] : [own])];
		if (title.length === 0) select.removeAttribute('title');
		else select.setAttribute('title', title.join('\n'));
		if (own === null) select.removeAttribute('aria-description');
		else select.setAttribute('aria-description', own);
	};
	describe();
	select.value = choice === undefined ? current : choice.drawn(current);
	/** Redraws the select's face; set once the face exists, at the end. */
	let refreshFace = (): void => {};
	if (choice !== undefined) {
		if (choice.marked) select.classList.add('sheetsmith-card-select-chosen');
		/*
		 * **The swap, the pill's rule and not the ring's** (D9). A closed
		 * `<select>` takes arrow keys in some browsers and changes value without
		 * opening, so left on the chosen option one arrow press would write the
		 * option after it as the reader's own — the pill's own data argument. So
		 * every way a hand reaches the menu puts the stored choice in it first: a
		 * press (before the browser opens its menu, which then opens on the
		 * reader's own, a phone's picker included), a key (before its default
		 * moves the value), and focus. Leaving it, and making a choice, put the
		 * chosen option back, so a picker that closes on the choice shows what the
		 * modifier holds again.
		 */
		// Each swap redraws the face, since a value set in code fires no
		// `change` (`ui/select-face.ts`).
		const toOwn = () => {
			select.value = stored;
			refreshFace();
		};
		const toDrawn = () => {
			select.value = choice.drawn(stored);
			refreshFace();
		};
		// Before the menu opens, and not under a finger scrolling past, which would
		// leave the stored choice showing.
		onPressSettled(select, toOwn);
		select.addEventListener('keydown', toOwn);
		select.addEventListener('focus', toOwn);
		select.addEventListener('blur', toDrawn);
		select.addEventListener('change', () => {
			// After the commit below, which reads the stored choice off the menu.
			queueMicrotask(() => {
				if (choice.drawn(stored) !== stored) toDrawn();
			});
		});
	}

	select.addEventListener('change', () => {
		if (stray && select.value !== stray.value) {
			stray.remove();
			stray = null;
		}
		stored = select.value;
		describe();
		on.moved(stored);
		// Painted before the change is reported (docs/PATTERNS.md §5).
		on.showDerived(select.value);
		on.onCommit(select.value);
		// A choice the face does not plainly show is said (docs/UI.md §6).
		const unshown = choice?.unshown(stored) ?? null;
		if (unshown !== null) on.say(unshown);
	});

	/*
	 * **The chosen value in a face of its own** (`ui/select-face.ts`), so a label
	 * longer than the card ends in an ellipsis on every engine rather than cut
	 * mid-letter in WebKit.
	 */
	refreshFace = drawSelectFace(select);

	return select;
}

export function renderCardFace(
	container: HTMLElement,
	options: CardFaceOptions,
): void {
	// Rendering twice into one element must replace, not duplicate — and
	// state classes must be re-derived, not merely accumulated.
	container.replaceChildren();
	const doc = container.ownerDocument;
	container.classList.add('sheetsmith-card');
	container.classList.toggle(
		'sheetsmith-card-has-derived',
		options.derived !== undefined,
	);

	if (options.hideTitle !== true) {
		const label = container.createDiv();
		// The shared rank (docs/UI.md §9); the card's own class carries only the
		// narrow-card widening, which needs a container to ask about.
		label.classList.add('sheetsmith-component-label', 'sheetsmith-card-label');
		label.textContent = options.title;
		// Where the card's name sits, so the words a compare says of a card set's
		// card are read with its name (`compare-part.ts`).
		stampCompareName(label);
		// The label ellipsises in narrow cards, and the full text has to stay
		// reachable — but a tooltip repeating a label that is already fully
		// legible is noise, and the whole card is a hover target, so a row of
		// wide cards would pop one on every pass. The shared helper decides on
		// hover, when the text has been laid out and truncation is a fact.
		revealWhenTruncated(label);
	}

	if (options.reserveAbbreviation !== false || options.abbreviation) {
		const abbreviation = container.createDiv('sheetsmith-card-abbreviation');
		abbreviation.textContent = options.abbreviation ?? '';
	}

	/**
	 * The sr-only breakdown's id, for the value control to point at. The card
	 * holds one builder's text in two carriers, so the field's `aria-describedby`
	 * and the popover cannot describe the number differently.
	 */
	let describedBy: string | null = null;
	let derivedEl: HTMLElement | null = null;
	/**
	 * What a press on the derived opens, or null where the press is the card's
	 * router's to send on. Set where the derived is drawn.
	 */
	let derivedOpens: (() => string | null) | null = null;
	/** The breakdown, where this number has one, for the press routing below. */
	const breakdown = options.derived?.modifiers ?? null;
	if (options.derived) {
		derivedEl = container.createDiv('sheetsmith-card-derived');
		// A per-keystroke live region is noise; announcements happen once
		// per commit, via the status element below.
		if (!options.value) derivedEl.setAttribute('aria-label', options.title);
		/*
		 * The card's headline, marked where it does not fit and revealed in the
		 * popover it already opens (`docs/features/headline-narrow-cell.md`). Its
		 * own host, and a tab stop while cut: a read-only number is the one value
		 * a sighted reader without a pointer could not otherwise see.
		 *
		 * **While it holds that stop it is a button** (the module sets the role),
		 * so it is named and described here as one: by the card's title and the
		 * whole value, since what is drawn is a mark, and by the breakdown twin
		 * the card's field points at, where there is one. Given up with the stop,
		 * so an uncut number's name and description are what they always were.
		 */
		const cutAnchor = derivedEl;
		const restingLabel = cutAnchor.getAttribute('aria-label');
		stampHeadline(cutAnchor, cutAnchor, {
			stop: {
				onHold: (held) => {
					if (held) {
						cutAnchor.setAttribute('aria-label', `${options.title}, ${headlineValue(cutAnchor)}`);
						if (describedBy !== null) cutAnchor.setAttribute('aria-describedby', describedBy);
						return;
					}
					if (restingLabel === null) cutAnchor.removeAttribute('aria-label');
					else cutAnchor.setAttribute('aria-label', restingLabel);
					cutAnchor.removeAttribute('aria-describedby');
				},
			},
		});
		setDerived(cutAnchor, options.derived);
		// Every derived number says which name it stands for, modified or not, so
		// a compare can say what it reads now (`docs/features/snapshot-compare.md`).
		stampPublishedHost(cutAnchor, options.publishes);
		/*
		 * **What a press on the derived opens, decided once**, for the click, for
		 * Enter and Space, and for the card's router, which stands aside wherever
		 * this answers. A cut number opens its whole value, then the breakdown
		 * after a blank line where it has one: the breakdown's `Total +3` is the
		 * sum of the contributions, not the value, so the value has to be said.
		 * Uncut, the press is what it was: the breakdown where there is one, and
		 * nothing of its own otherwise, so the router sends it to the nearest
		 * control. One popover, one builder, no second hover surface.
		 */
		derivedOpens = () => {
			if (isHeadlineCut(cutAnchor)) {
				const value = headlineValue(cutAnchor);
				return breakdown === null ? value : `${value}\n\n${breakdown}`;
			}
			return breakdown;
		};
		const openDerived = () => {
			const text = derivedOpens?.() ?? null;
			if (text !== null) showPopover(cutAnchor, text);
		};
		// One listener rather than a branch of the card's hit target, because a
		// computed card with no controls installs no `onclick` at all.
		cutAnchor.addEventListener('click', openDerived);
		/*
		 * Enter and Space while the number holds its stop, through the same
		 * decision as a press. Focus alone opens nothing. A number that came to
		 * fit while focused keeps the stop until blur, and its key then does what
		 * a press would: the breakdown where it has one, and nothing where the
		 * whole value is now drawn and there is nothing more to show.
		 */
		cutAnchor.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			if (!holdsHeadlineStop(cutAnchor)) return;
			event.preventDefault();
			openDerived();
		});
		if (breakdown !== null) {
			/*
			 * A dotted underline and `cursor: help`, opening the shared popover
			 * on a press. No new gesture (UI §6, §9): a press on the derived is
			 * the same second door a computed cell and a level ring already use,
			 * and on touch it is an ordinary tap — a read-only number has no
			 * other use for one, so the tap is free to mean "why this number?".
			 *
			 * The press itself is `openDerived` above, which the routing below
			 * stands aside for rather than focusing the field underneath.
			 */
			stampModifiedHost(derivedEl, options.publishes, container);
			/*
			 * The same text where a pointer is not available. `showPopover`
			 * already sets `role="tooltip"` and `aria-describedby` while it is
			 * open, and this is what makes the breakdown reachable without one:
			 * the value's own field points at it below.
			 *
			 * **What is not fixed here** is that the anchor is not a tab stop.
			 * That is the existing computed cell's gap carried across rather than
			 * one this introduces — making a value display focusable would add a
			 * tab stop per modified card, which is a change to the card's
			 * keyboard model and not to this. The one exception is a number cut
			 * because it does not fit, above: it is the only value a sighted
			 * reader without a pointer could not see at all, so it is a stop
			 * while cut and only then (`docs/features/headline-narrow-cell.md`).
			 */
			const twin = container.createDiv('sheetsmith-sr-only');
			twin.id = `sheetsmith-breakdown-${++breakdowns}`;
			twin.textContent = breakdown;
			describedBy = twin.id;
		}
	}

	// Announces once per commit. Built up front and attached below, because a
	// live region has to be in the document before its text changes; updated
	// synchronously before the view reacts, so the message queues while the
	// node is still attached.
	// The *global* `createDiv`, which attaches to nothing: this is appended at
	// the end of the card rather than at creation (`PATTERNS.md` §5), and it is
	// invisible, so its position is reading order. The comment above says why it
	// must exist before anything writes to it; the global form is how it can,
	// without the declaration moving three hundred lines to meet its parent.
	const status =
		options.value || options.note
			? createDiv({ cls: 'sheetsmith-sr-only', attr: { 'aria-live': 'polite' } })
			: null;

	/**
	 * What the note stores, as a choice in the menu moves it before the sheet
	 * rebuilds: the one value the door's words are read against, handed over
	 * rather than held in a closure the door and the menu would both have to
	 * keep in step.
	 */
	let held = options.value?.current ?? '';
	/** Refreshes the door's words; set below where the card draws one. */
	let door: (() => void) | null = null;

	// Every control the card holds, in top-to-bottom order: the click routing
	// below aims at the nearest one, and a menu is as much a target as a field.
	const controls: (HTMLInputElement | HTMLSelectElement)[] = [];
	// Filled in by the note block below; the value's Enter reads it later.
	let noteInput: HTMLInputElement | null = null;

	/**
	 * The value's place on the card, whichever control ends up in it. One slot
	 * for both, so a menu and a field share the card's typography, its pill
	 * treatment and its position rather than agreeing about them twice.
	 */
	const valueSlot = () => {
		const el = container.createDiv('sheetsmith-card-value');
		return el;
	};

	if (options.value?.options) {
		const value = valueSlot();
		// The chevron rides on the slot rather than on the control: a select
		// cannot carry a pseudo-element, and painting one into its background
		// would mean a colour of this plugin's own (docs/UI.md §1).
		value.classList.add('sheetsmith-card-dropdown');
		const compute = options.derived?.compute;
		const menu = renderDropdown(
				value,
				options.title,
				options.value.current,
				options.value.options,
				{
					onCommit: options.value.onCommit,
					choice: options.value.choice,
					say: (text) => {
						if (status) status.textContent = text;
					},
					moved: (stored) => {
						held = stored;
						door?.();
					},
					// A menu has no draft, so the display is never held back:
					// the choice is settled the moment it is made, and the pill
					// under it must not lag the word above it (PATTERNS §5).
					showDerived: (draft) => {
						if (derivedEl && compute) setDerived(derivedEl, compute(draft));
					},
					// The same branch the field takes on its placeholder, three
					// lines down: with a derived above it the card must not show
					// the same nothing twice.
					quietEmpty: options.derived !== undefined,
				},
			);
		// A menu a modifier chose for is the card's box for the form tint (D12).
		if (options.value.choice !== undefined && options.publishes !== undefined) {
			stampChoiceHost(menu, options.publishes, container);
		}
		controls.push(menu);
	} else if (options.value) {
		const compute = options.derived?.compute;
		const value = valueSlot();

		const input = value.createEl('input');
		input.type = 'text';
		/*
		 * No keyboard hint, though a derived formula implies the value is used
		 * numerically: it is a number of any sign, and iOS's `numeric` keypad
		 * has no minus and no decimal point (`docs/UI.md` §7). `text` is said
		 * rather than left as the default so the decision is visible here.
		 */
		input.inputMode = 'text';
		input.classList.add('sheetsmith-card-input');
		/*
		 * At rest the effective number, where the layout declared one. Focus puts
		 * the stored number back before a caret can reach it — see `shown` — and
		 * the two listeners below are the whole of that swap.
		 */
		const stored = options.value.current;
		/*
		 * **Marked only where the number is genuinely different, not merely spelled
		 * differently.** `shown` arrives as `String(resolvedNumber)`, so a note
		 * holding `15.0` with nothing pushed at it produced `'15' !== '15.0'` — the
		 * accent, the title, the accessible name and the focus swap, all of them
		 * announcing modifiers on a card no modifier reaches. That is exactly the
		 * failure the mark exists to prevent, arrived at from the other side.
		 */
		const shown = options.value.shown;
		const atRest =
			shown !== undefined && !sameNumber(shown, stored) ? shown : stored;
		/*
		 * Exactly `sameNumber`'s answer read back: the line above folds a reading
		 * that is only a respelling onto `stored` itself, and `sameNumber` is true
		 * of two identical strings — so this is textual again only because the one
		 * case that would fool it has already been folded away.
		 */
		const differs = atRest !== stored;
		input.value = atRest;
		/**
		 * What the two numbers are, in one string, or null where they are one.
		 *
		 * **One builder, because it has to reach two carriers and they must not
		 * disagree** — the same rule the modifier glyph's three depths already
		 * follow. A number the reader did not type reads exactly like one they did,
		 * so this is the said channel (`docs/UI.md` §6); the breakdown behind the
		 * big number is where the *why* already lives.
		 */
		const bothNumbers = differs
			? `${atRest} with modifiers, ${stored} stored`
			: null;
		if (bothNumbers !== null) {
			input.classList.add('sheetsmith-card-input-effective');
			/*
			 * **The painted channel is the dotted underline, not a colour** — a
			 * design change from what shipped, replacing an accent-coloured number
			 * rather than adding to it. `MODIFIED_CLASS` is the mark a card's own
			 * `derived` already wears where a modifier has touched it (above this
			 * field, on the same card), so a number nobody typed reads the same way
			 * wherever it appears rather than in a second, invented vocabulary
			 * (`docs/UI.md` §9). Two things a shared colour could not give it: it
			 * survives forced-colors mode, which repaints every foreground the same
			 * and left an accent-only mark pixel-identical to an unmarked one — and
			 * it does not need `--text-accent` to clear a contrast bar a muted line
			 * under a normal-coloured number never has to.
			 *
			 * **Not the derived text's whole vocabulary**, because the two elements
			 * are not the same control. `.sheetsmith-modified`'s `cursor: help`
			 * assumes a read-only value whose only use for a click is opening the
			 * breakdown; this field is still an editable pill, so `sheet.css`
			 * restores the ordinary text cursor for it. The click-to-open-popover
			 * behaviour is not added either — the field already reaches the same
			 * breakdown through `aria-describedby`, and a click here means "put a
			 * caret here", which the field's own focus swap already owns.
			 */
			stampModifiedHost(input, options.publishes, container);
			input.setAttribute('title', bothNumbers);
		}
		// With a derived above it, the em dash would be the card's second
		// copy of the same nothing; the pill's own outline says "field".
		input.placeholder = options.derived ? '' : EMPTY_MARK;
		/*
		 * **The two numbers go in the accessible name, not only in the `title`.**
		 * `aria-label` beats `title` outright in the accessible-name computation, so
		 * a bare label here left the tooltip unreachable to every reader without a
		 * pointer — the paint and the tooltip both said the number was computed and
		 * assistive technology was told nothing at all, which is a state carried on
		 * one channel and §6 refuses that. Hover keeps the `title`, which is the
		 * shorter reading for the input that already has one.
		 */
		input.setAttribute(
			'aria-label',
			bothNumbers === null ? options.title : `${options.title}, ${bothNumbers}`,
		);
		controls.push(input);

		const view = doc.defaultView;
		let pending: number | undefined;
		/**
		 * Repaint the derived display from the draft. An unresolved result
		 * waits out UNRESOLVED_DELAY before it is allowed to show, so a
		 * half-typed value keeps the last good display instead of flashing
		 * a warning; a settled draft (a commit) shows the truth at once.
		 */
		const showDerived = (settled: boolean) => {
			const el = derivedEl;
			if (!el || !compute) return;
			if (pending !== undefined) {
				view?.clearTimeout(pending);
				pending = undefined;
			}
			const next = compute(input.value.trim());
			if (settled || next.unresolved !== true) {
				setDerived(el, next);
				return;
			}
			pending = view?.setTimeout(() => {
				pending = undefined;
				setDerived(el, next);
			}, UNRESOLVED_DELAY);
		};

		bindEditable(input, {
			initial: options.value.current,
			step: true,
			onDraft: () => showDerived(false),
			onEnter: () => {
				// Enter means "done with this field", and on a card with a
				// note the next field is the obvious place to be.
				noteInput?.focus();
				noteInput?.select();
			},
			announceCommit: (next) => {
				// Settle the display first: the announcement quotes it, and a
				// held draft would be quoted stale.
				showDerived(true);
				if (!status) return;
				status.textContent = derivedEl
					? `${options.title} ${next}, ${headlineValue(derivedEl)}`
					: `${options.title} ${next}`;
			},
			announceRestore: (restored) => {
				if (status) status.textContent = `${options.title} restored to ${restored}`;
			},
			onCommit: options.value.onCommit,
		});

		/*
		 * **The swap, and it is bound after `bindEditable` on purpose.** Listeners
		 * on one element fire in the order they were added, so the binding's own
		 * blur — the one that commits — runs before this one puts the effective
		 * number back. Bound first, this would hand the commit a number nobody
		 * typed.
		 *
		 * A commit re-renders the sheet and rebuilds this face with a fresh
		 * `shown`, so the restore below is for the other blur: a reader who focused
		 * the field, changed nothing, and moved on.
		 */
		if (differs) {
			input.addEventListener('focus', () => {
				// Before any caret, any arrow key and any draft: from here on the
				// field is the stored score and every gesture acts on that.
				input.value = stored;
			});
			input.addEventListener('blur', () => {
				// Only where the field still holds what it was given. Anything else
				// is a draft the binding has just committed, and the re-render that
				// follows owns the display.
				//
				// **Both sides trimmed, because the left one already was.** `stored`
				// is a free string from whatever built this face, and comparing a
				// trimmed draft against an untrimmed baseline means a value with
				// surrounding space never matches itself — the field would then be
				// left on the stored number with the accent still on it, saying
				// "computed" over a number that is not. Unreachable through either
				// caller today, since a fenced block's values arrive trimmed
				// (SPEC §4.2); reachable the moment a third one does not.
				if (input.value.trim() === stored.trim()) input.value = atRest;
			});
		}
		/*
		 * **A field with no derived above it is the card's headline**, marked where
		 * it does not fit and revealed by editing it: focused, the stylesheet shows
		 * its digits (`docs/features/headline-narrow-cell.md`). The pill under a
		 * derived is a qualifier, not a headline, and is never marked. Measured
		 * again on blur, after the swap above has put the number at rest back,
		 * since a value set in code resizes nothing the view's observer sees.
		 */
		if (!options.derived) {
			stampHeadline(input, value);
			input.addEventListener('blur', () => refitHeadline(input));
		}
	}

	if (options.note) {
		const note = container.createDiv('sheetsmith-card-note');

		const input = note.createEl('input');
		input.type = 'text';
		input.classList.add('sheetsmith-card-note-input');
		input.value = options.note.current;
		if (options.note.placeholder) input.placeholder = options.note.placeholder;
		input.setAttribute('aria-label', `${options.title} note`);
		controls.push(input);
		noteInput = input;
		// The note ellipsises where it does not fit the card, so its whole text
		// is revealed on hover — the label's own arrangement above, and only
		// while it actually clips.
		revealWhenTruncated(input);

		bindEditable(input, {
			initial: options.note.current,
			announceCommit: (next) => {
				if (!status) return;
				status.textContent =
					next === ''
						? `${options.title} note cleared`
						: `${options.title} note ${next}`;
			},
			announceRestore: () => {
				if (status) status.textContent = `${options.title} note restored`;
			},
			onCommit: options.note.onCommit,
		});
	}

	/*
	 * **Out of flow, at the label line's inline end, and last in the DOM.** Out
	 * of flow so it cannot move the number off the card's centre line, which a
	 * flex item beside the label would; last so the face's own first-and-last
	 * flex-item rules are still answered by the label and the value, with the
	 * stylesheet skipping it as it skips the sr-only carriers. With the label
	 * hidden it keeps the same corner, which is the line the number's run starts
	 * on. After the controls in reading order, so a reader meets the value before
	 * the door onto what was noted at it.
	 */
	renderAccountNotes(container, options.notes, 'sheetsmith-card-has-note');
	/*
	 * **The door onto the value's account, in the note mark's corner**
	 * (`docs/features/text-value-modifiers.md` D10): the one door there is
	 * (`renderAccountDoor`), in the state door's class so it is the same box,
	 * ink, hover and focus as every other door on a sheet, and the note mark's
	 * corner by the holding class. Its words are read against what the note
	 * stores now, so a choice in the menu re-reads them.
	 */
	const cardDoor = options.door;
	if (cardDoor !== undefined) {
		container.classList.add('sheetsmith-card-has-note');
		door = renderAccountDoor(container, {
			cls: STATE_DOOR_CLASS,
			name: cardDoor.name,
			stopped: cardDoor.stopped,
			text: () => cardDoor.text(held),
			description: () => cardDoor.description(held),
		}).refresh;
	}

	if (status) container.appendChild(status);

	// The breakdown reaches the keyboard through the control the reader is already
	// on, because the number itself is a tab stop only while it is cut (see above).
	if (describedBy !== null && controls[0]) {
		controls[0].setAttribute('aria-describedby', describedBy);
	}

	const primary = controls[0];
	if (primary) {
		// The card only promises an edit when it has one to give; the cursor
		// and the hover and press states hang off this class.
		container.classList.add('sheetsmith-card-editable');
		// The whole card is the hit target, not just the small inputs — but
		// never at the cost of a text selection in progress, and never
		// stealing focus from a field the click already landed in.
		container.onclick = (event) => {
			if (controls.some((candidate) => candidate === event.target)) return;
			// The derived owns its own press wherever it opens something
			// (`derivedOpens`), so the routing stands aside rather than focusing
			// the field under it. Everywhere else on
			// the card the press still goes to the nearest control — the padding
			// under the note belongs to the note.
			if (
				derivedEl?.contains(event.target as Node | null) === true &&
				(derivedOpens?.() ?? null) !== null
			) {
				return;
			}
			const selection = doc.getSelection?.();
			if (selection && !selection.isCollapsed) return;
			// Proximity has to mean something: a click in the padding under
			// the note belongs to the note, not to the number at the top.
			let target = primary;
			let closest = Infinity;
			for (const candidate of controls) {
				const box = candidate.getBoundingClientRect();
				const distance = Math.abs(event.clientY - (box.top + box.height / 2));
				if (distance < closest) {
					closest = distance;
					target = candidate;
				}
			}
			target.focus();
			/*
			 * A menu needs the press to *open* it, where a field only needed
			 * focus. Focus on an `<input>` is the edit gesture — a caret lands
			 * and a phone raises its keyboard — and focus on a `<select>` shows
			 * a ring on a desktop and produces nothing observable at all under
			 * a finger. So the card was answering its own hit target with
			 * silence, which is what docs/UI.md §7 rules out: the target is the
			 * card, not the mark.
			 *
			 * The measurement is why this reversed a decision the spec had
			 * taken the other way. A menu's own box is as wide as the chosen
			 * option and no wider, so at 1400 an Alignment card gives 196x29
			 * against a plain card's 432x29, a Heritage card 73x29, and the
			 * same card with nothing stored — the one a reader is most likely
			 * to press — 28x29, or 16x14 inside a derived's pill. None of that
			 * grows under a coarse pointer, while the level ring beside it does.
			 *
			 * `showPicker` throws where the platform will not honour it, and
			 * the focus above is already the outcome the spec originally
			 * described, so the catch is a fallback rather than a swallowed
			 * error.
			 */
			if (target.tagName === 'SELECT') {
				try {
					target.showPicker();
				} catch {
					// Focused, which is where this landed before.
				}
			}
		};
	} else {
		container.classList.remove('sheetsmith-card-editable');
		container.onclick = null;
	}
}
