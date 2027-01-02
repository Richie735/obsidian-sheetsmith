/*
 * The editing gesture, shared by every stored value on a sheet: cards, table
 * cells and a block of prose alike (SPEC §4.2, "Card interaction").
 *
 * Feedback and persistence are deliberately separate. Typing, Enter, and
 * arrow steps all only change the draft; leaving the field commits it, and
 * Escape abandons it. Nothing reaches the file until a commit.
 *
 * Two bindings, over one policy. `bindEditable` is the one-line field, and
 * `bindMultiline` at the foot of the file is the same policy on a `<textarea>`:
 * what differs is mechanical — Enter is a newline rather than a commit, the
 * arrows are caret movement, the value is not flattened to one line, and nothing
 * is drawn per keystroke — and what is identical is the part that matters, that
 * typing only drafts, blur commits, and Escape restores the stored value and
 * says so.
 */

import { EMPTY_SCOPE, evaluate } from '../formula/expression';
import { hasDrifted } from './finger-tap';
import { bindMarkdownTyping } from './markdown-typing';

/**
 * How long a draft may fail to resolve before a computed display says so. A
 * value on its way to being valid passes through states that are not wrong
 * yet ("-" before "-1"), and marking those unresolved fires a warning at
 * input the user is still in the middle of. Only a settled bad value earns
 * the glyph.
 */
export const UNRESOLVED_DELAY = 300;

export interface EditableOptions {
	initial: string;
	/** Arrow keys step a numeric draft, exactly like typing the number. */
	step?: boolean;
	/**
	 * Take over what a step means. Given the signed amount, and responsible for
	 * writing the field itself.
	 *
	 * For the field whose arithmetic is not simply "add one to this number": a
	 * pool spends its temporary points before itself, so a step down may not
	 * touch this field at all. Without this the arrow keys would be the one
	 * gesture that skipped the buffer, and the same key and button on one
	 * control would disagree.
	 */
	onStep?: (delta: number) => void;
	/**
	 * Read arithmetic on commit, so `43-7` settles as `36`.
	 *
	 * The one thing a sheet with an expression parser in it should never do is
	 * ask the user to do the sum themselves, and a field that only accepted a
	 * settled number did exactly that.
	 *
	 * Unambiguous by construction, which is the whole reason it can live on the
	 * value field while an *amount* cannot: it differs from a plain number only
	 * when an operator follows one, so `-7` sets the field to minus seven and
	 * `0-17` sets it to minus seventeen. Text that is not arithmetic is left
	 * exactly as typed, because a field may legitimately hold a word.
	 */
	arithmetic?: boolean;
	/** Bounds for the stepped value, when the field has any. */
	min?: number;
	max?: number;
	/** Live feedback per keystroke, before anything is committed. */
	onDraft?: () => void;
	/** Where Enter goes once it has committed, if anywhere. */
	onEnter?: () => void;
	/** Announced once per commit, before the view reacts to the change. */
	announceCommit?: (next: string) => void;
	/** Announced when Escape puts the stored value back. */
	announceRestore?: (restored: string) => void;
	/**
	 * Why this draft must not be written, or null where it may be.
	 *
	 * `bindMultiline`'s member, on the same argument and with the same shape: a
	 * refusal has to stop the write, and `onCommit` *is* the write — so a caller
	 * refusing there has already had `committed` moved on to the draft it
	 * refused, and the Escape that should put the stored value back restores the
	 * bad draft instead. `docs/UI.md` §9 names this module as the editing gesture
	 * for every stored value on a sheet, and a field abandoning a refused draft
	 * differently from a block of prose is the instrument disagreeing with
	 * itself.
	 *
	 * The one case that needs it here is a note reference typed into a field
	 * whose component stores it in a fence: Obsidian indexes no link inside one
	 * (CLAUDE.md 2), so the commit is declined and the draft is kept.
	 *
	 * **Keeping the draft is the binding's rule and not a caller's choice**, which
	 * is a narrowing of what `docs/PATTERNS.md` §11's row asked for before this
	 * hook existed: it proposed making it optional so the one call site that does
	 * the opposite could opt out. That call site — a record's blank name — does not
	 * reach this hook at all, because it is a "put the stored one back and say so"
	 * inside `onCommit` rather than a refusal to write, so an option here would
	 * have one consumer and that consumer would be the wrong one (§1). It states
	 * its own departure instead, at `record-set.ts`'s `drawName`.
	 *
	 * **That "one consumer" is out of date and the conclusion is now only
	 * half-held.** A Track row the character named departs the same way
	 * (`components/track.ts`), so the option would have two — which is the
	 * exemption-whose-reason-expires failure `docs/PATTERNS.md` §5 keeps as its
	 * own worked example, arriving one module over. What has been taken out of
	 * the duplication is the *sentence*, below, on §1's one-step tier; what is
	 * still spelled twice is the mechanism, and `docs/BACKLOG.md` § Patterns
	 * holds that row rather than this comment.
	 */
	refuse?: (next: string) => string | null;
	/**
	 * The standing refusal's message, or null where the draft is acceptable.
	 *
	 * Called on every commit attempt including the ones that succeed and the
	 * ones that change nothing, so the caller can clear a message it is showing
	 * without tracking when to.
	 */
	onRefusal?: (message: string | null) => void;
	onCommit: (next: string) => void;
}

/**
 * What a field says when a blank commit put the stored value back.
 *
 * **A sentence, so it extracts on the second consumer** — `docs/PATTERNS.md`
 * §1's one-step tier, and `components/fenced-link.ts`'s own entry is the
 * precedent this follows by name: the sentence is the whole of what the reader
 * is told, and two copies of it are one design pass away from saying two
 * things. The two-consumer rung that would have allowed the duplication is not
 * available, for the reason it usually is not — each component's suite drives
 * its own copy, and to different standards at that: Record set asserted the
 * substring "needs a name" while Track asserted the whole line, so a rewording
 * of one would have gone green.
 *
 * **Here rather than in a sibling module**, which is the one judgement in it:
 * `interaction/arm-to-confirm.ts` already holds three sentences beside the
 * gesture they are spoken around, this one is spoken around *this* binding's
 * own departure, and a new file under `components/` would need a name added to
 * §2's sibling allowlist — a decision reserved for something that earns it,
 * which one sentence does not.
 *
 * The noun arrives as an argument so this knows that neither a record nor a
 * Track row exists, which is `linked-text.ts`'s arrangement.
 */
export function keptRatherThanBlank(noun: string, kept: string): string {
	return `A ${noun} needs a name, so "${kept}" was kept.`;
}

/**
 * Evaluate an amount, allowing the leading `+` the parser has no form for.
 *
 * Exported for the control that owns an amount rather than a value: a Pool's
 * adjust control takes `17`, `+17` or `-2*3` and applies it as a change, and it
 * has to read them the same way a field reads its own arithmetic — the same
 * parser, never an evaluated string (CLAUDE.md 1).
 */
export function amountOf(source: string): number | null {
	const body = source.startsWith('+') ? source.slice(1) : source;
	if (body.trim() === '') return null;
	try {
		const value = evaluate(body, EMPTY_SCOPE);
		return typeof value === 'number' && Number.isFinite(value) ? value : null;
	} catch {
		return null;
	}
}

/**
 * The value a committed entry settles to.
 *
 * A plain number is itself — checked first, so a leading minus is never read
 * as an operator on nothing. Anything else is offered to the expression
 * parser, and taken only if it produces a real number; there is no `eval`
 * anywhere near this (CLAUDE.md 1), it is the same parser the formula engine
 * runs. An entry the parser refuses is returned untouched.
 *
 * **Exported for the one field that commits without this binding**: a Track's
 * **Add** form writes its **Length** on a button press rather than on blur, and
 * that length lands in the same entry the row's own bound length field writes.
 * Settled here and there by one function, so `2+1` cannot be `3` in one field
 * and a stored sum in the other (`docs/features/track-add-length-settles.md`).
 */
export function settleEntry(raw: string, arithmetic: boolean): string {
	if (!arithmetic || raw === '') return raw;
	if (isPlainNumber(raw)) return raw;
	try {
		const value = evaluate(raw, EMPTY_SCOPE);
		return typeof value === 'number' && Number.isFinite(value)
			? String(value)
			: raw;
	} catch {
		return raw;
	}
}

/**
 * Whether trimmed text is a number as typed, before any arithmetic.
 *
 * One predicate for the three readers that ask it — a commit settling an entry,
 * an arrow key stepping one, and a focus deciding whether to select — because
 * the focus selection's whole claim is that it keys on the test the arrows
 * already use, and two spellings of that would be free to disagree. The empty
 * string is not a number here; the arrows' own rule that an empty field steps
 * from zero is theirs, stated in front of this.
 */
function isPlainNumber(raw: string): boolean {
	return raw !== '' && Number.isFinite(Number(raw));
}

/** Clamp a stepped value, where the field declares bounds. */
function clamp(value: number, options: EditableOptions): number {
	let next = value;
	if (options.min !== undefined) next = Math.max(options.min, next);
	if (options.max !== undefined) next = Math.min(options.max, next);
	return next;
}

/**
 * Select a field's number whenever focus arrives at it without a caret having
 * been aimed (`docs/features/number-field-focus-select.md`).
 *
 * A finger cannot aim a caret at a digit, so a tap on `27` followed by `5` gave
 * `527`; with the number selected it gives `5`. Only a mouse or a pen press on
 * the field itself keeps the platform's caret, because only those were aimed.
 * A press routed from a card's padding, Tab, and any focus called from code
 * all select. **No option**, on `docs/PATTERNS.md` §1: the rule follows from
 * `step` and `arithmetic`, which every number field already declares, and the
 * value test is what keeps a stepping field holding a word (a species) at its
 * caret.
 *
 * Three decisions the spec left to the build, each with its reason:
 *
 * - **`focusin`, not `focus`.** The card face and Roster swap the stored number
 *   into the field on `focus`, in listeners added after this binding, and the
 *   selection must be of what the swap leaves. `focusin` is dispatched after
 *   every `focus` listener has run, synchronously, so no timer is needed and no
 *   keystroke can land between the swap and the selection. A microtask would
 *   not do: a focus the browser dispatches checkpoints microtasks between
 *   listeners, so it would run before the swap.
 * - **The touch reselect is on `click`.** WebKit places the caret when a tap
 *   ends, after `focus`, which undoes a selection made there; `click` is the
 *   last event of a tap on both mobile engines, after the synthesised mouse
 *   events that focus and place the caret, where `pointerup` comes before them.
 *   The device check decides whether this holds.
 * - **`setSelectionRange`, not `select()`**, because iOS Safari is known not to
 *   honour `select()` reliably on a text input, and the range is the spelling
 *   that works on every engine.
 *
 * The recorded press is used up by the focus it caused, and cleared by the
 * press's `click` or `pointercancel`. **Not by `pointerup`**, because a phone
 * focuses the field after `pointerup`, from the synthesised mouse events, so
 * clearing there would lose every touch. The cost is a press that slides off:
 * it fires no click, so its kind waits for the next focus. A stale touch makes
 * that focus select, which a Tab does anyway, and leaves a reselect pending
 * that the next press into the now-focused field drops; a stale pen makes the
 * next Tab keep the caret. Every press drops a pending reselect, and every
 * focus sets it afresh, so a blur needs no listener of its own. A press into a
 * field that already has focus records nothing — `picture-frame.ts`'s own
 * guard — and a touch one collapses the selection first, so a second tap
 * places the caret rather than opening iOS's edit menu, and one digit can
 * still be fixed.
 */
/**
 * A one-line field as the element its listeners go on. The union of the two
 * field types has no single `addEventListener` overload to resolve, so the
 * events are typed through the element they share.
 */
function field(input: HTMLInputElement | HTMLTextAreaElement): HTMLElement {
	return input;
}

function selectNumberOnFocus(input: HTMLInputElement | HTMLTextAreaElement): void {
	/** The `pointerType` of the press that is about to focus the field, if any. */
	let pressedBy: string | null = null;
	/** Whether this focus came from a touch, whose tap end may move the caret. */
	let reselect = false;
	/** The press that collapsed a selection, until it turns out to be a tap. */
	let collapsed: PointerEvent | null = null;

	const wholeValueSelected = (): boolean =>
		input.value !== '' &&
		input.selectionStart === 0 &&
		input.selectionEnd === input.value.length;

	const selectNumber = (): void => {
		if (!isPlainNumber(input.value.trim())) return;
		input.setSelectionRange(0, input.value.length);
	};

	/** A finger that only passed over the number leaves it selected, as it found it. */
	const passed = (): void => {
		if (collapsed === null) return;
		collapsed = null;
		if (input.ownerDocument.activeElement === input) selectNumber();
	};

	field(input).addEventListener('pointerdown', (event) => {
		reselect = false;
		collapsed = null;
		if (input.ownerDocument.activeElement === input) {
			pressedBy = null;
			// A tap on selected text is iOS's own gesture for its edit menu, so a
			// second tap onto the number this selected opened Cut / Copy / Paste
			// and kept the selection. Collapsed here, before the tap ends, the
			// platform places the caret where the finger lands. Touch only: a
			// mouse or pen press already places its caret, and only the whole
			// value, which is what this binding selects, so a selection the
			// reader made themselves keeps the platform's menu. Before the press is
			// known to be a tap, so one that was not puts it back.
			if (event.pointerType === 'touch' && wholeValueSelected()) {
				const end = input.value.length;
				input.setSelectionRange(end, end);
				collapsed = event;
			}
			return;
		}
		pressedBy = event.pointerType;
	});
	field(input).addEventListener('pointerup', (event) => {
		// A sidebar swipe, which the app handles and which ends in no `click`.
		if (collapsed !== null && hasDrifted(collapsed, event)) passed();
	});
	field(input).addEventListener('pointercancel', () => {
		pressedBy = null;
		reselect = false;
		passed();
	});
	field(input).addEventListener('focusin', () => {
		const by = pressedBy;
		pressedBy = null;
		reselect = by === 'touch';
		if (by === 'mouse' || by === 'pen') return;
		selectNumber();
	});
	field(input).addEventListener('click', () => {
		const pending = reselect;
		reselect = false;
		pressedBy = null;
		if (!pending) return;
		selectNumber();
	});
}

/** What a caller keeps hold of after binding, for the edits it drives itself. */
export interface EditableHandle {
	/**
	 * Set the field and take it as committed, without reporting it.
	 *
	 * For the caller reporting several fields together: a pool spending temp
	 * and current in one gesture writes both in one change, so each field is
	 * settled here and the combined report is made once. Without it the
	 * binding's idea of what is committed goes stale and the next blur reports
	 * a change that has already been saved.
	 */
	sync(next: string): void;
	/**
	 * Set the field from outside and commit it, as a Pool's step buttons do.
	 *
	 * It goes through the same commit as the keyboard rather than writing
	 * `input.value` directly, because the binding remembers what is committed
	 * in order to know whether a blur changed anything. A caller that set the
	 * value behind its back would leave that stale, and the next blur would
	 * report a change that had already been saved.
	 */
	set(next: string): void;
}

export function bindEditable(
	/**
	 * A one-line field. A `<textarea>` is taken too, for a one-line value whose
	 * text has to wrap where an `<input>` would clip it — a Stat block's action
	 * cell: Enter still commits rather than breaking the line, so it is the same
	 * gesture on a field that can show all of what it holds.
	 */
	input: HTMLInputElement | HTMLTextAreaElement,
	options: EditableOptions,
): EditableHandle {
	let committed = options.initial;
	const redraw = () => options.onDraft?.();

	const commitIfChanged = () => {
		const typed = input.value.trim();
		// A value, always. A field that also read an amount — `-17` meaning
		// "take seventeen" — could not tell the two apart from its own text, and
		// the ambiguity cost more than the shortcut was worth: a caret landing
		// left of the digits turned a spend of two into a value of minus twenty,
		// and everything painted from the field read the amount as the value
		// while it sat there. A Pool now owns that gesture in a control of its
		// own, where the direction is a button rather than a character.
		const next = settleEntry(typed, options.arithmetic === true);
		// Show the answer, not the sum: the field has to agree with what was
		// committed, and everything derived from it repaints from the field.
		if (next !== input.value.trim()) {
			input.value = next;
			redraw();
		}
		// A draft equal to what is stored is not a write, and it is also not a
		// refusal: this is the path that clears a message the last attempt put up.
		if (next === committed) {
			options.onRefusal?.(null);
			return;
		}
		const refused = options.refuse?.(next) ?? null;
		options.onRefusal?.(refused);
		// **The draft is kept, not discarded.** `committed` is left alone so the
		// next blur tries again and Escape still restores what is stored, which
		// is the half a refusal inside `onCommit` cannot have.
		if (refused !== null) return;
		committed = next;
		options.announceCommit?.(next);
		options.onCommit(next);
	};

	// Live feedback on every keystroke; persistence only on commit.
	field(input).addEventListener('input', redraw);
	field(input).addEventListener('blur', commitIfChanged);
	field(input).addEventListener('keydown', (event) => {
		if (event.key === 'Enter') {
			// Commit in place. Blurring would also throw away the user's
			// position in the document, and Enter never asked for that.
			event.preventDefault();
			commitIfChanged();
			options.onEnter?.();
		} else if (event.key === 'Escape') {
			// Forgiveness: abandon the draft, restore what is stored — and
			// say so, since an undo nobody can perceive is not obviously one.
			const abandoned = input.value.trim() !== committed;
			input.value = committed;
			redraw();
			if (abandoned) options.announceRestore?.(committed);
			input.blur();
		} else if (
			options.step === true &&
			(event.key === 'ArrowUp' || event.key === 'ArrowDown')
		) {
			const size = event.shiftKey ? 10 : 1;
			const delta = event.key === 'ArrowUp' ? size : -size;
			// A field that defines its own step owns the whole arithmetic:
			// which field ends up holding the change, and whether a step can
			// apply at all. It is reached before the numeric check below,
			// because refusing visibly is better than a dead key — the check
			// exists to leave a *text* field's arrows as caret movement, and a
			// field with its own step is not one.
			if (options.onStep) {
				event.preventDefault();
				options.onStep(delta);
				return;
			}
			const raw = input.value.trim();
			// An empty field steps from zero: pressing up on a fresh card is
			// the obvious first gesture, and it should not be a dead key.
			// Genuinely non-numeric text is not a number to step, so the
			// arrows stay caret movement there.
			if (raw !== '' && !isPlainNumber(raw)) return;
			const current = raw === '' ? 0 : Number(raw);
			event.preventDefault();
			input.value = String(clamp(current + delta, options));
			redraw();
		}
	});

	if (options.step === true || options.arithmetic === true) {
		selectNumberOnFocus(input);
	}

	return {
		set: (next) => {
			input.value = next;
			redraw();
			commitIfChanged();
		},
		sync: (next) => {
			input.value = next;
			committed = next;
			redraw();
		},
	};
}


/** A multi-line draft, for the component whose value is a block of prose. */
export interface MultilineOptions {
	initial: string;
	/** Announced once per commit, before the view reacts to the change. */
	announceCommit?: (next: string) => void;
	/** Announced when Escape puts the stored value back. */
	announceRestore?: (restored: string) => void;
	/**
	 * Why this draft must not be written, or null where it may be.
	 *
	 * The one case that needs it is a body the *file model* cannot hold: `## ` at
	 * the start of a line is the note's own section delimiter, so a prose block
	 * saving one splits the note underneath itself and comes back showing only
	 * what was above it. Checked here rather than left to `onCommit` because a
	 * refusal has to stop the write, and `onCommit` is the write.
	 */
	refuse?: (next: string) => string | null;
	/**
	 * The standing refusal's message, or null where the draft is acceptable.
	 *
	 * Called on every commit attempt including the ones that succeed, so the
	 * caller can clear a message it is showing without tracking when to.
	 */
	onRefusal?: (message: string | null) => void;
	onCommit: (next: string) => void;
}

/**
 * Bind the editing gesture to a `<textarea>`.
 *
 * A binding here rather than in the component that wanted it, because the
 * policy is exactly what must not drift: `docs/UI.md` §9 names `editable.ts` as
 * the editing gesture for "every stored value on a sheet", and a block of prose
 * that abandoned a draft differently from a card would be the instrument
 * disagreeing with itself. Three differences from the field above, each
 * mechanical rather than a departure from the policy:
 *
 * - **Enter inserts a newline and commits nothing.** A paragraph break is what
 *   the key means inside prose, and a block whose Enter committed could not hold
 *   a second paragraph. Blur is what commits, which the field already agrees on.
 * - **The arrows are caret movement.** There is no `step`, no `onStep` and no
 *   `arithmetic`: none of the three has a reading over prose, and a block of
 *   text is the case the field's own numeric check already declines to step.
 * - **The value is not flattened.** It is trimmed at each end, which is what
 *   `read` stores, and untouched in between.
 *
 * **What a keystroke does to the draft is `markdown-typing.ts`'s**, which closes
 * brackets and continues lists; it owns none of the policy here and commits
 * nothing, so this binding reads exactly as it did before it arrived.
 *
 * **Three of the field's members are deliberately absent**, on one rule —
 * PATTERNS §1's "do not generalise ahead of evidence" — and the third of them was
 * declared here and caught in review, which is why they are listed rather than
 * left to symmetry with the field above:
 *
 * - No `set` or `sync`, and so no `EditableHandle`: nothing sets a block of prose
 *   from outside, the way a Pool's step buttons set its value.
 * - No `step`, `onStep`, `arithmetic`, `min` or `max`, per the second bullet
 *   above.
 * - **No `onDraft`**, and it has a reason of its own rather than only the rule:
 *   there is nothing on a prose block derived from its draft. A card repaints a
 *   `derived` per keystroke and a table repaints its totals; the rendered layer
 *   here is deliberately not repainted even on *commit*, since the rebuild always
 *   comes and a repaint would destroy an anchor the browser had just focused. A
 *   component that later finds something to draw per keystroke adds the member
 *   back with its caller.
 */
export function bindMultiline(
	textarea: HTMLTextAreaElement,
	options: MultilineOptions,
): void {
	let committed = options.initial;
	bindMarkdownTyping(textarea);

	const commitIfChanged = () => {
		// Trimmed at each end and nowhere else, because that is what `read`
		// hands back: a body's own leading and trailing whitespace is the
		// note's spelling and belongs to `write`, not to the draft.
		const next = textarea.value.trim();
		// A draft equal to what is stored is not a write, and it is also not a
		// refusal: Escape restores the stored value and blurs, and this is the path
		// that clears a message the last attempt put up.
		if (next === committed) {
			options.onRefusal?.(null);
			return;
		}
		const refused = options.refuse?.(next) ?? null;
		options.onRefusal?.(refused);
		// **The draft is kept, not discarded.** `committed` is left alone so the
		// next blur tries again, and the caller shows the draft rather than the
		// stored text — a refusal that hid what the reader typed would be the
		// silent loss this exists to stop, wearing a message.
		if (refused !== null) return;
		committed = next;
		options.announceCommit?.(next);
		options.onCommit(next);
	};

	// No `input` listener: with nothing drawn from the draft there is nothing for
	// one to do. Typing changes the textarea and nothing else until a commit.
	textarea.addEventListener('blur', commitIfChanged);
	textarea.addEventListener('keydown', (event) => {
		// Enter is deliberately not handled: the browser's own newline is the
		// whole of what it should do here, and intercepting it to commit is the
		// one change that would make a two-paragraph block impossible to type.
		if (event.key !== 'Escape') return;
		// Forgiveness, unchanged from the field: abandon the draft, restore what
		// is stored — and say so, since an undo nobody can perceive is not
		// obviously one (SPEC §5).
		const abandoned = textarea.value.trim() !== committed;
		textarea.value = committed;
		if (abandoned) options.announceRestore?.(committed);
		textarea.blur();
	});
}
