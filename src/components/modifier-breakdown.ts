/*
 * What a modified number is made of, as one block of text.
 *
 * Nothing in the surveyed category answers "why is this 17" at the number.
 * Sandbox System Builder colours a modified attribute green; Custom System
 * Builder ships an Active Effect Displayer with an Origin Column. Both are
 * separate surfaces from the number, and both establish the floor: a sheet must
 * at minimum *show* that a value was modified. Here the modifier rows are on the
 * sheet and each names its target, so a modified card can list its own
 * contributors — which is the feature's differentiator rather than a flourish.
 *
 * **One builder, two carriers.** The same text goes into the popover a press
 * opens and into the `.sheetsmith-sr-only` line beside the number, so the two
 * cannot say different things. That is the whole reason this is a module rather
 * than a paragraph inside a component: `card-face.ts` draws it for a Card and a
 * Card set, `table.ts` folds it into the popover a computed cell already opens,
 * and a copy in each could only be held together by a test asserting they still
 * read alike (PATTERNS §1's policy tier).
 *
 * **Five texts, in two wordings.** Four share the sentence that matters. The breakdown says
 * what a *number* is made of; `modifierOutcomeText` says what one *modifier* is
 * doing, and is what a line in the form reads; `modifierRowText` and
 * `modifierRowName` say what a *row* is doing, at the two depths a cell carries —
 * the `title` and the accessible name. The fifth, `changeSentence`, is for a change
 * no row has yet, in a compendium's preview: it says what the change *will do*, in
 * words of its own, since there is nothing to work an outcome out on.
 *
 * **And each of the four gains the typed case rather than a second builder for it.** A
 * part with no name is spelled by *what it does* — which is the outcome half these
 * four already share — so a breakdown line for a typed effect falls back to the
 * row's own label, and a row's `title` and accessible name spell it
 * `Armour class — item +2`. Nothing about the words differs by tier, which is what
 * stops a sheet saying two things about one number. All four spell **the outcome** the same
 * way — `item +2`, `sets to 18` — through one private helper, because a row
 * reading "+1" beside a breakdown reading "item +1" is the instrument disagreeing
 * with itself (`docs/UI.md` §11).
 *
 * **The outcome and not the whole line, which is worth being exact about.** The
 * identifying half differs by surface on purpose: each drops the token the
 * reader's own position already supplies, so a breakdown line carries no target
 * — every line of it changes the number in front of them — and a popup line
 * carries no row, since the reader pressed that row's own glyph to open it.
 * `docs/UI.md` §9 has the table. Forcing one shape would put four tokens on every
 * line where the reader needs two, and the one it added would be the one they are
 * already looking at.
 *
 * **The row's two builders are here rather than in the component, and at another
 * arity rather than in a module of their own.** It is the same job — say what a
 * modifier is doing, in words — for one row instead of one enrolment, and the
 * whole point of one module is that a row's `title`, its accessible name and a
 * line in its popup cannot disagree about what the same modifier does.
 *
 * **A suppressed line is listed and says why**, and that is the line the whole
 * breakdown exists for: a reader who bought two rings of protection and watched
 * the number not move will otherwise conclude the plugin is broken.
 *
 * Text and not markup, deliberately. `showPopover` sets `textContent` and
 * `.sheetsmith-popover` already carries `white-space: pre-wrap`, so a newline
 * here is already a line — and a second kind of panel beside a row of cards is
 * what `docs/UI.md` §9 forbids. What that costs is per-line styling: a
 * suppressed line cannot be drawn faint, so the parenthetical carries it.
 */

import {
	contestsByValue,
	ModifierBreakdown,
	ModifierNote,
	ModifierOperator,
	ModifierPhase,
	ModifierOutcome,
	StateAccount,
	StateShape,
	TypedEffect,
	ModifierContext,
	BufferAccount,
	ChoiceAccount,
	ChoiceShape,
	GroupReach,
	ModifierGroup,
	StoppedModifier,
} from '../types';
import { groupTargetOf, isNoteOnly } from '../parse/modifier-cell';
import { series } from '../parse/spelled';
import { roundSum } from '../formula/expression';
import { positionWord, statePosition } from '../formula/modifier-states';
import { optionWord } from '../formula/modifier-choices';
import { nameText } from '../formula/name-label';

/**
 * The mark on a number something has been pushed at.
 *
 * A shape channel and not a colour one: `docs/UI.md` §1 gives the plugin no
 * colours of its own — Sandbox's green is exactly what may not be drawn here —
 * and §6 refuses a mark whose only channel is fill strength. `text-decoration`
 * also survives forced-colors mode, where a border or a shadow would not.
 *
 * Named for the mark rather than for a caller, the way `.sheetsmith-level-ring`
 * is: a table cell carrying a class called `card` is a name a reader would
 * believe. Both consumers add this one class and the rule is written once.
 */
export const MODIFIED_CLASS = 'sheetsmith-modified';

/**
 * The attribute saying which published name a modified value is the number of
 * (`docs/features/character-forms.md`, "Where a decoration lands").
 *
 * **What lets a sheet-wide pass find a value without knowing a component.** A
 * component already knows which element is which number at the one moment it
 * marks one modified, so the name is written there, beside the mark, and the
 * tint pass (`view/placement-decorations.ts`) looks for it rather than for any
 * component's own classes. A component that stamps nothing is tinted at its box.
 */
export const NAME_ATTRIBUTE = 'data-sheetsmith-name';

/**
 * The attribute on the box a modified value belongs to — its card, its table
 * row, or a Roster card's score pill — which is what the form tint fills and
 * outlines (`docs/features/character-forms.md`, "The tint"). Written by the component,
 * which alone knows which box is which value's.
 */
export const BOX_ATTRIBUTE = 'data-sheetsmith-box';

/**
 * The attribute on the element that carries the form's tag where the box a
 * value belongs to cannot (`docs/features/character-forms.md`, "The text
 * mark"). Outside the box or inside it: a Roster card holds its score pill,
 * which has no room for the tag, and its rows, whose name cells are as narrow
 * as the card (`stampRowTagBox`), while a Roster band's tag line sits inside
 * its `tr`, which has no name cell for it. The carrier takes the tag and no
 * fill or outline of its own. Written by the component, which alone knows
 * which element carries which box's tag and why.
 */
export const TAG_BOX_ATTRIBUTE = 'data-sheetsmith-tag-box';

/**
 * The class on a table row's last value cell — never its name cell, wherever
 * the name column falls, and never an open table's delete cell — in a body
 * row, the head row and the foot row alike
 * (`docs/features/table-row-end-room.md`). The row's door, a note mark or an
 * empty slot sits at that cell's inline end, and a form's tag in a lane after
 * them, so the pass looks for it where a row names no carrier. Stamped by
 * `state-ring.ts`'s `stampRowEnd`; declared here, beside the attributes the
 * pass reads, so the view takes it without the drawing modules.
 */
export const ROW_END_CLASS = 'sheetsmith-row-end';

/**
 * Mark a value something has been pushed at, say which published name it is,
 * say which box it belongs to, and say what carries the tag where that box
 * cannot.
 *
 * **The one route to the mark**, so the name cannot be missing where the mark
 * is. The attributes are written in this module alone, here and by
 * `stampRowTagBox` for a row's carrier — a scan in
 * `components/isolation.test.ts` holds every other spelling of them to none.
 * `name` is absent where the caller publishes no name, or where another value
 * already carries it, which leaves the mark alone and nothing for the tint to
 * find. `box` is the card, pill or row the value sits
 * in: absent or null, the value is its own box. `tagBox` is what carries the
 * tag where `box` is the first one tinted: absent, the box carries it.
 */
export function stampModifiedHost(
	host: HTMLElement,
	name: string | undefined,
	box?: HTMLElement | null,
	tagBox?: HTMLElement | null,
): void {
	host.classList.add(MODIFIED_CLASS);
	if (name !== undefined) host.setAttribute(NAME_ATTRIBUTE, name);
	box?.setAttribute(BOX_ATTRIBUTE, '');
	tagBox?.setAttribute(TAG_BOX_ATTRIBUTE, '');
}

/**
 * Name `tagBox` as what carries the form's tag for `row`, once a value or a
 * ring in the row has stamped it as its box: a Roster's stat card, whose rows'
 * name cells are as narrow as the card, so a tag laid over one covered the
 * label (`docs/features/character-forms.md`, "Row first"). Called after the
 * row is drawn, since its stamps are made by whichever cell a modifier
 * reached, a ring's by `state-ring.ts`.
 */
export function stampRowTagBox(row: HTMLElement, tagBox: HTMLElement): void {
	if (row.hasAttribute(BOX_ATTRIBUTE)) tagBox.setAttribute(TAG_BOX_ATTRIBUTE, '');
}

/**
 * The attributes on a ring a modifier set, beside `NAME_ATTRIBUTE`: which of
 * the name's levels or flags it is, and the position the note stores
 * (`docs/features/non-number-modifiers.md` D11). What lets the tint pass fold
 * the state itself and find the ring's box, without knowing a component.
 */
export const STATE_COLUMN_ATTRIBUTE = 'data-sheetsmith-state-column';
export const STATE_STORED_ATTRIBUTE = 'data-sheetsmith-state-stored';

/**
 * Say which level or flag a ring is and which box it belongs to, so a form in
 * play that set it tints that box as it would a number it changed (D11).
 * **No modified class**, since a ring has no number to underline: its door is
 * its mark. `column` is null for a name whose own value is the state.
 */
export function stampStateHost(
	host: HTMLElement,
	name: string,
	column: string | null,
	stored: number,
	box?: HTMLElement | null,
): void {
	host.setAttribute(NAME_ATTRIBUTE, name);
	host.setAttribute(STATE_COLUMN_ATTRIBUTE, column ?? '');
	host.setAttribute(STATE_STORED_ATTRIBUTE, String(stored));
	box?.setAttribute(BOX_ATTRIBUTE, '');
}

/**
 * Say which dropdown a menu is and which box it belongs to, so a form in play
 * that chose its option tints that box as it would a number it changed
 * (`docs/features/text-value-modifiers.md` D12). **No modified class**: the
 * menu's press edits, so it takes no underline, and its rule is its own.
 */
export function stampChoiceHost(host: HTMLElement, name: string, box?: HTMLElement | null): void {
	host.setAttribute(NAME_ATTRIBUTE, name);
	box?.setAttribute(BOX_ATTRIBUTE, '');
}

/**
 * The glyph every read-only account of a value wears: a Track's breakdown door,
 * a Pool's ceiling door and the note mark (`docs/UI.md` §9, "Which glyph").
 * `zap` is the modifier-*authoring* glyph; this is the one that opens something
 * a reader can only read. Named once, because three surfaces hand-spelling it is
 * how one of them drifts back to the bolt.
 */
export const ACCOUNT_GLYPH = 'info';

/**
 * The same door while its account lists a modifier its own condition stopped: a
 * shape and not a color, because the number beside it is right. **A triangle and
 * not a second circle**, which differs from `info` only in which way up its stroke
 * is, and the one the compendium picker already warns with.
 */
export const STOPPED_GLYPH = 'alert-triangle';

/** Which of the two a door draws. */
export function accountGlyph(stopped: number): string {
	return stopped === 0 ? ACCOUNT_GLYPH : STOPPED_GLYPH;
}

/**
 * The accessible name of a door onto what modifies a component's number. A glyph
 * button has no words of its own, so this is the whole of what a listener hears
 * on it (`docs/UI.md` §6); one spelling for the Track and Pool doors, so a sheet
 * holding both names them alike.
 */
export function modifiersOnName(label: string, stopped = 0): string {
	return withCannotApply(`Modifiers on ${label}`, stopped);
}

/** A door's name with how many modifiers its account lists as stopped, where there are any. */
export function withCannotApply(name: string, stopped: number): string {
	return stopped === 0 ? name : `${name}, ${stopped} cannot apply`;
}

/**
 * Whether the total line states the drawn value rather than a delta: an override
 * applied, or a floor raised the number (`docs/features/character-forms.md`).
 * Either way base-plus-total is not the arithmetic any more, so a signed number
 * would invite the reader to add it to something.
 */
function statesValue(breakdown: ModifierBreakdown): boolean {
	if (breakdown.override !== null) return true;
	return breakdown.lines.some(
		(line) => line.operator === 'upgrade' && line.suppressed === null,
	);
}

/**
 * Whether anything listed at a name moved its number: an applied line, as
 * against lines every one of which was suppressed — an at least the number
 * was already past, alone (`docs/features/character-forms.md`). The modified
 * mark follows this; the breakdown still lists what did not apply.
 */
export function movesNumber(breakdown: ModifierBreakdown | undefined): boolean {
	return (breakdown?.lines ?? []).some((line) => line.suppressed === null);
}

/** A number as a modifier reads: "+2", "-1". Zero never reaches here. */
function signed(amount: number): string {
	return amount > 0 ? `+${amount}` : String(amount);
}

/**
 * The breakdown as text, or null where nothing modifies the number.
 *
 * Null rather than an empty string, so a caller cannot draw a mark over nothing:
 * the mark and the text are the same fact, and asking for one is asking whether
 * there is the other. Takes an absent breakdown too, which is a component drawn
 * with no sheet around it — the same answer, for the same reason.
 *
 * No lines arrives both from a name nothing pushes at and from a name that
 * accepts no modifier, and the two look the same here on purpose: the stray
 * target is reported at the row that wrote it, which is where the fix is.
 */
export function modifierBreakdown(
	breakdown: ModifierBreakdown | undefined,
	/**
	 * The number the caller is drawing, where it has one.
	 *
	 * **This is what stops the total line stating a value the reader cannot see**,
	 * and it is here rather than derived because deriving it was the bug. This
	 * module used to print `override + total`, which is the arithmetic
	 * `formula/resolve.ts` also does — under a *different* bound, since a breakdown
	 * is offered on the lazy-proof text scan while an override is applied only
	 * where the slot was actually read. Both bounds are individually right and
	 * together they printed `Total 19` over the number 10, on
	 * `if(false, 10 + mod.self, 10)` and, with no lazy `if` at all, on any name
	 * that reached the accepting set through some *other* formula's `mod.<name>`
	 * while an override only ever arrives via `mod.self`. That second case is
	 * now closed upstream — a breakdown is bounded by the names whose own formula
	 * reads a modifier (`SheetModifiers.marked`) — and the lazy `if` is not, which
	 * is why the shown value still comes from the caller.
	 *
	 * A wrong delta was an unexplained delta; a wrong value is a false statement
	 * about the number under the cursor, which is exactly what `resolve.ts`'s own
	 * "a name and the cell it came from must not disagree" forbids. So the value
	 * comes from the one place it certainly exists — whoever drew it — and there is
	 * one arithmetic site left.
	 *
	 * Null where the caller has no number: an unresolved formula, or a cell with
	 * nothing to compute. The total then keeps its delta form, which asserts
	 * nothing about a value.
	 */
	shown?: number | null,
	/**
	 * That the reader is standing *inside a component with rows*, so an
	 * unqualified row name has a competing referent.
	 *
	 * **The drop rule's premise fails on exactly one surface and this is it.** The
	 * rule is that a token the same on every line carries no information — true of
	 * the *breakdown*, and false about the reader's surroundings: a computed cell in
	 * a Skills table drew `Eyes of the Eagle — item +2` for a contributor that lives
	 * in Magic items, so a reader read a row name while looking at a list of rows
	 * and went hunting for a skill called that. A card has no rows and so no such
	 * referent, which is why this is the table's flag and not a rule for everyone.
	 *
	 * Passed rather than inferred, because "does the surface I am drawn on have
	 * rows" is the caller's fact and nothing here could ask it.
	 */
	inRows?: boolean,
	/**
	 * What the push did to the number the caller drew, where the caller measured
	 * it (`docs/UI.md` §9, "Where the formula transforms the slot").
	 *
	 * **Supplied by the caller and never derived here, on `shown`'s own
	 * argument**: this module never re-derives a number somebody else drew, and
	 * the only place the effect certainly exists is the component that measured
	 * it. Absent or null, the text is exactly what it was before this existed.
	 */
	effect?: MeasuredEffect | null,
): string | null {
	const stopped = breakdown?.stopped ?? [];
	if (breakdown === undefined || (breakdown.lines.length === 0 && stopped.length === 0)) return null;
	/*
	 * **The component's label appears only where the breakdown draws on more than
	 * one component, and then on every line of it.**
	 *
	 * The rule, so a reviewer can check it against the text rather than guess:
	 * *a token that is the same on every line of a breakdown carries no
	 * information and is dropped.* That is already why an untyped modifier says
	 * nothing rather than "untyped", three lines down, and the common sheet has
	 * one modifier table — so qualifying every line there would put the same word
	 * in front of every contributor and push the amount, which is what the reader
	 * came for, further right on each one.
	 *
	 * What it buys is the case the row's label cannot carry: worn items and
	 * weapons on one sheet, each with a row called "Ring", giving two lines a
	 * reader cannot tell apart.
	 *
	 * **Uniformly across the breakdown rather than per line**, which is the half
	 * worth stating. Qualifying only the lines that collide would leave a
	 * reader unable to tell where an *un*qualified line came from, and would make
	 * one line's text depend on another line's spelling. Deciding it once per
	 * breakdown means the shape changes only when the fact does — when the last
	 * row from a second table goes, every line loses its prefix because they
	 * genuinely all come from one place now.
	 */
	const qualify = qualified([...breakdown.lines, ...stopped], inRows);
	return [...arithmeticLines(breakdown, shown, qualify, effect), ...fixLines(stopped)].join('\n');
}

/**
 * What a push did to the number a caller drew, and what that number is called.
 *
 * **The noun is the caller's**, the same kind of fact as `inRows`: it names
 * what the caller drew, and a builder holding `run` would be holding a Track
 * word in a module beside the components, which must not know a Track exists.
 */
export interface MeasuredEffect {
	/** What the number is, in the reader's words: `run` for a Track. */
	noun: string;
	/** How far the push moved it, signed. */
	amount: number;
}

/**
 * Whether every line of a breakdown names its component: where it draws on more
 * than one, or where it is read inside a component with rows (`inRows`).
 *
 * Over whatever lines the caller hands it, so the account below decides it
 * **once over both groups together** — one popover never qualifies half its
 * lines, which is the rule's own reason read across the arithmetic and the notes.
 */
function qualified(
	lines: readonly { source: string }[],
	inRows?: boolean,
): boolean {
	return new Set(lines.map((line) => line.source)).size > 1 || inRows === true;
}

/**
 * How one contributor or note is identified: component, row, modifier — widest
 * scope first, each where it informs.
 *
 * One spelling for both groups, because a note line uses the drop rule's own
 * tokens: a reader who can find a contributor's row from its line finds a note's
 * row the same way.
 */
function identity(
	line: { source: string; label: string; definition?: string; via?: readonly ModifierGroup[] },
	qualify: boolean,
): string {
	const from = qualify && line.source !== '' ? [line.source] : [];
	/*
	 * **The modifier's own name, where the row is not already called by it.**
	 *
	 * The same rule as the source's, read on the token beside it rather than on
	 * the same token down the breakdown: a token carrying no information is
	 * dropped. An item's row is normally named after the modifier it applies —
	 * `Ring of Protection` in both places — so printing both would print one
	 * word twice, and every line in this repository's fixtures is unchanged by
	 * this clause. It earns its place on the case a cell holding a list created:
	 * the Bracers of Defence reach armour class from a row called *Belt of Giant
	 * Strength*, and without this the line said a Strength item was giving the
	 * reader armour class.
	 *
	 * **Per line, where the source is decided per breakdown, and the difference
	 * is not an inconsistency.** Dropping the source on some lines would leave a
	 * fact unrecoverable — nothing else on an unqualified line says which
	 * component — and would make one line's text depend on another line's
	 * spelling. Dropping the modifier where it equals the row removes a
	 * *duplicate of a word already on the line*: nothing is missing, and no
	 * line's text depends on any other line's. So the granularity follows from
	 * the same rule rather than from a second one.
	 *
	 * Both, and never the modifier alone: the row is how a reader finds the
	 * thing to untick, and a breakdown naming only `Bracers of Defence` sends
	 * them scanning an inventory for a row that does not exist.
	 */
	const which =
		line.definition !== undefined &&
		line.definition !== '' &&
		line.definition !== line.label
			? [line.definition]
			: [];
	/*
	 * **The group the change reached this value through, last and never
	 * dropped** (`docs/features/table-row-modifier-target.md` D9): nothing else on
	 * the line says the modifier was not aimed at this value by name, which is the
	 * first thing a reader asks of a number that moved. A value in two of the
	 * groups a part names gets both, as a series.
	 */
	const through =
		line.via === undefined || line.via.length === 0
			? []
			: [`via ${series(line.via.map((group) => group.label))}`];
	return [...from, line.label, ...which, ...through].join(' · ');
}

/** The arithmetic group's lines, the blank line and the total, as a list. */
function arithmeticLines(
	breakdown: ModifierBreakdown,
	shown: number | null | undefined,
	qualify: boolean,
	effect?: MeasuredEffect | null,
): string[] {
	const said = breakdown.lines.map((line) => {
		const why = line.suppressed === null ? '' : ` (not applied: ${line.suppressed})`;
		return `${identity(line, qualify)} — ${change(line)}${why}`;
	});
	said.push(...stoppedLines(breakdown.stopped, qualify, numberWords));
	// Nothing listed could move the number, so there is no sum to state.
	if (breakdown.lines.length === 0) return said;
	/*
	 * **The total line changes shape only when an override applies, and only when
	 * the caller can say what the value is.** With nothing overriding it is
	 * `Total +3`, unchanged. With an override it is the value rather than the
	 * addend — `Total 19` — because base-plus-total is no longer the arithmetic and
	 * a signed number there would invite the reader to add it to something.
	 *
	 * The value is the caller's own, never recomputed here; see `shown` above for
	 * why that distinction is the whole of this parameter. Where the caller has no
	 * number the delta form stands, which asserts nothing.
	 */
	const total =
		!statesValue(breakdown) || typeof shown !== 'number'
			? `Total ${signed(breakdown.total)}${effectClause(breakdown, effect)}`
			: `Total ${shown}`;
	// A blank line before the total, so it reads as the sum rather than as one
	// more contributor. Flush with the rest it was a third entry on a
	// two-contributor breakdown. The table cell's own payload already separates
	// the formula from the breakdown this way, so the bubble is known to take it.
	return [...said, '', total];
}

/**
 * The total line's second half, `, run +1`, or nothing.
 *
 * **Only where the push and what it did differ**, so a slot the formula passes
 * through reads as it always did. Three cases add nothing, each for its own
 * reason (`docs/features/breakdown-measured-effect.md`):
 *
 * - **An override.** The line already states the drawn value, so a clause would
 *   be a second account of a number it just gave, and there is no slot total to
 *   compare against.
 * - **A zero effect.** A measured zero is ambiguous: a count reading its slot by
 *   the absolute spelling resolves the same with and without the push, so it
 *   measures zero over a run that genuinely moved, and `run +0` would be false.
 *   What this costs is the absorbed push, which reads as the push alone.
 * - **An effect equal to the slot total**, meaning both phases: the measured
 *   effect includes the result phase, because the published evaluation adds it,
 *   so comparing against `total` alone would qualify an untransformed slot that
 *   merely carries a result-phase line.
 *
 * A clamp at the run's floor or cap is something the push did, and is said.
 * Spelled through `signed`, so the two halves of one line spell a number alike.
 */
function effectClause(
	breakdown: ModifierBreakdown,
	effect: MeasuredEffect | null | undefined,
): string {
	if (effect === undefined || effect === null) return '';
	if (statesValue(breakdown) || effect.amount === 0) return '';
	// Rounded as the phases' own totals are (`roundSum`), so a fractional effect
	// that equals its push does not grow a clause off a float residue.
	const slot = roundSum(breakdown.total + (breakdown.resultTotal ?? 0));
	if (roundSum(effect.amount) === slot) return '';
	return `, ${effect.noun} ${signed(effect.amount)}`;
}

/**
 * A note as words: its own text in straight double quotes, with a line break a
 * hand-edited layout holds drawn as a space.
 *
 * **The outcome half of a note, and one helper for it**, on `change`'s own
 * argument below: the breakdown's note line, a row's popup line and its `title`
 * all spell a note through here, so `docs/UI.md` §9's "what is genuinely one
 * spelling across all three is the outcome" holds for notes too.
 */
function quoted(note: string): string {
	return `"${note.replace(/\s*[\r\n]+\s*/g, ' ')}"`;
}

/** One note line: who pushed it, an em dash, the words, and why not where not. */
function noteLine(note: ModifierNote, qualify: boolean): string {
	const why = note.suppressed === null ? '' : ` (not applied: ${note.suppressed})`;
	return `${identity(note, qualify)} — ${quoted(note.text)}${why}`;
}

/**
 * What a value's account says, and which of its two marks it owes
 * (`docs/features/modifier-notes.md`).
 *
 * **The marks are answers rather than inferences, and that is the one real trap
 * this closes.** Every caller of `modifierBreakdown` draws the arithmetic
 * underline wherever text came back, and under a note-only account that would
 * underline a number nothing moved — which is exactly what keeping notes out of
 * the arithmetic forbids. So the caller reads `arithmetic` for the underline and
 * `notes` for the note mark, and draws nothing from whether `text` is null.
 */
export interface ModifierAccount {
	/** Both groups as one block of text, or null where there is neither. */
	text: string | null;
	/** Whether any contributor is listed: the underline follows this alone. */
	arithmetic: boolean;
	/** How many notes are listed, for the note mark's accessible name. */
	notes: number;
	/**
	 * How many modifiers their own condition stopped, for the same mark: its
	 * glyph and its name change where there are any
	 * (`docs/features/field-change-conditions.md`, 3).
	 */
	stopped: number;
}

/*
 * **A modifier its own condition stopped**
 * (`docs/features/field-change-conditions.md`, 3): one line each, in the words a
 * line of its account already uses, with the reason where a suppressed line has
 * one, and then how to put it right. Every account builder here adds these the
 * same way, so a ring and a number say one fact alike.
 */

/** What a change whose amount nobody could work out would do. */
function unknownWords(operator: ModifierOperator, type: string | null): string {
	if (operator === 'override') return 'sets a value';
	if (operator === 'upgrade') return 'sets a floor';
	return `${type === null ? '' : `${type} `}bonus`;
}

function grantWords(amount: number | null): string {
	return amount === null ? 'grants temporary points' : `grants ${amount}`;
}

function numberWords({ operator, type, applies, amount }: StoppedModifier): string {
	const named = contestsByValue(operator) ? null : type;
	return amount === null
		? unknownWords(operator, named)
		: change({ operator, type: named, applies, amount });
}

function stoppedLines(
	stopped: readonly StoppedModifier[] | undefined,
	qualify: boolean,
	/** What one would do to this value, its words aside. */
	does: (one: StoppedModifier) => string,
): string[] {
	return (stopped ?? []).map((one) => {
		const words = one.note === undefined ? [] : [quoted(one.note)];
		const said = [...(one.noteOnly === true ? [] : [does(one)]), ...words].join(' and ');
		return `${identity(one, qualify)} — ${said} (not applied: ${one.reason})`;
	});
}

/** Where to put them right, under a blank line, or nothing where none is stopped. */
function fixLines(stopped: readonly StoppedModifier[] | undefined): string[] {
	const [first, ...more] = stopped ?? [];
	if (first === undefined) return [];
	if (more.length > 0) return ['', 'To fix them, correct each condition where it is written.'];
	return [
		'',
		first.definition === undefined
			? `To fix it, correct the condition in ${first.label}'s modifiers.`
			: `To fix it, correct the condition of "${first.definition}" in the layout.`,
	];
}

/**
 * How many stopped modifiers an account lists, for the glyph and the name of the
 * door onto it. None under a refusal, whose account is the refusal's alone.
 */
export function stoppedIn(
	account:
		| { stopped?: readonly StoppedModifier[]; error?: string | null }
		| null
		| undefined,
): number {
	return (account?.error ?? null) === null ? (account?.stopped ?? []).length : 0;
}

/** The accessible name of a mark: `1 modifier cannot apply, 2 notes`. */
export function markName({ notes, stopped }: Pick<ModifierAccount, 'notes' | 'stopped'>): string {
	return [
		...(stopped === 0 ? [] : [`${stopped} ${stopped === 1 ? 'modifier' : 'modifiers'} cannot apply`]),
		...(notes === 0 ? [] : [notes === 1 ? '1 note' : `${notes} notes`]),
	].join(', ');
}

/**
 * A value's whole account: the arithmetic exactly as `modifierBreakdown` spells
 * it, then its notes, and the marks each owes.
 *
 * **The notes group comes after the total, headed `Notes` only where arithmetic
 * lines are present too**: alone, the heading would be a token telling nothing
 * apart, which is the drop rule. The component qualifier is decided once over
 * both groups together. Where there are no notes this is `modifierBreakdown`'s
 * own text, byte for byte, so a sheet with none reads exactly as it did.
 *
 * A separate function rather than a second return shape on `modifierBreakdown`,
 * because the components no note reaches — Card set, Track — read that one and
 * stay as they are.
 */
export function modifierAccount(
	breakdown: ModifierBreakdown | undefined,
	/** `modifierBreakdown`'s `shown`, for the total under an override. */
	shown?: number | null,
	/** `modifierBreakdown`'s `inRows`. */
	inRows?: boolean,
): ModifierAccount {
	const lines = breakdown?.lines ?? [];
	const notes = breakdown?.notes ?? [];
	const stopped = breakdown?.stopped ?? [];
	const listed = lines.length > 0 || stopped.length > 0;
	if (breakdown === undefined || (!listed && notes.length === 0)) {
		return { text: null, arithmetic: false, notes: 0, stopped: 0 };
	}
	const qualify = qualified([...lines, ...stopped, ...notes], inRows);
	const noted = notes.map((note) => noteLine(note, qualify));
	const said = listed
		? [...arithmeticLines(breakdown, shown, qualify), ...fixLines(stopped)]
		: [];
	const text =
		noted.length === 0
			? said
			: listed
				? [...said, '', 'Notes', ...noted]
				: noted;
	// The underline says the number moved, so it follows an applied line and not
	// a listed one: an at least the number was already past lists, and moves nothing.
	return { text: text.join('\n'), arithmetic: movesNumber(breakdown), notes: notes.length, stopped: stopped.length };
}

/**
 * What one contributor did, as words: `item +2`, or `sets to 18`.
 *
 * **An override line reads "sets to" rather than a signed amount**, because an
 * override is not an addend, and a bonus type is never on one — overrides do not
 * contest by type, so the line carries none either. **An upgrade's floor is
 * unsigned for the same reason**, `at least 3`: a floor is a value the number
 * is raised to, a sign reads as an add, and `stateChange`'s `at least
 * Proficient` already says it so (`docs/UI.md` §9).
 *
 * The type, where the definition declared one. An untyped modifier says nothing
 * rather than saying "untyped": every modifier is untyped on a layout that has
 * never heard of bonus types, and a word repeated down every line of every
 * breakdown carries no information.
 *
 * **The phase is named only where it is not the default**, on exactly that rule.
 * A value-phase line is what every modifier was before phases existed and is
 * what most still are, so saying so on every line would bury the one line that
 * behaves differently. A result-phase line says `to the derived number`, because
 * without it two lines reading `item +2` under one total would be indistinguishable
 * while landing on different numbers — which is the question a breakdown exists
 * to answer.
 */
function change(line: {
	operator: ModifierOperator;
	type: string | null;
	applies?: ModifierPhase;
	amount: number;
}): string {
	if (line.operator === 'override') return `sets to ${line.amount}`;
	if (line.operator === 'upgrade') return `at least ${line.amount}`;
	const said = `${line.type === null ? '' : `${line.type} `}${signed(line.amount)}`;
	return line.applies === 'result' ? `${said} to the derived number` : said;
}

/**
 * What one change at a level or a flag did, as words: `sets to on`, `at least
 * Proficient` (`docs/features/non-number-modifiers.md`). `change`'s own two
 * verbs, with the position's word in place of the number — the words are the
 * shape's, handed over by the caller, so this module learns no component's
 * vocabulary (`MeasuredEffect.noun`'s rule).
 */
function stateChange(
	line: { operator: ModifierOperator; amount: number },
	shape: StateShape,
): string {
	const word = positionWord(shape, line.amount);
	return line.operator === 'upgrade' ? `at least ${word}` : `sets to ${word}`;
}

/**
 * A level or flag's account, as the door onto it opens it
 * (`docs/features/non-number-modifiers.md`): where the note holds another
 * position than the ring draws, `Your own: Untrained` first and a blank line,
 * since that is what a reader opening the door on a ring that will not move is
 * asking; then §9's line shape with a position word in place of a number, a
 * blank line, and the drawn state where a number has its total, `Now
 * Proficient`. Where the two agree there is no own line, which is the
 * measured-effect rule's "an effect of zero adds nothing". The last line names
 * the drawn state only, since the first already names the reader's own.
 *
 * A refused state starts with its sentence and never carries an own line: a
 * refusal draws what the note stores (`foldState`), so there is no second
 * position to name.
 *
 * **Each line names its source exactly as a number's account does**
 * (`qualified`, `identity`): the component wherever the lines come from more
 * than one, or wherever the ring is read inside a component with rows
 * (`inRows`) — so one door carrying a ring's lines and a Total's spells each
 * modifier one way, `Gear · Bulls strength` on both.
 */
export function stateAccountText(account: StateAccount, inRows?: boolean): string {
	const now = `Now ${positionWord(account.shape, account.drawn)}`;
	if (account.error !== null) return [account.error, '', now].join('\n');
	const own =
		account.drawn === account.stored
			? []
			: [`Your own: ${positionWord(account.shape, account.stored)}`, ''];
	const qualify = qualified([...account.lines, ...(account.stopped ?? [])], inRows);
	const said = account.lines.map((line) => {
		const why = line.suppressed === null ? '' : ` (not applied: ${line.suppressed})`;
		return `${identity(line, qualify)} — ${stateChange(line, account.shape)}${why}`;
	});
	said.push(
		...stoppedLines(account.stopped, qualify, ({ operator, amount }) =>
			amount === null
				? unknownWords(operator, null)
				: stateChange({ operator, amount }, account.shape),
		),
	);
	return [...own, ...said, '', now, ...fixLines(account.stopped)].join('\n');
}

/** What a dropdown's value is called in its account: its label, or `nothing chosen`. */
function choiceWord(shape: ChoiceShape, value: string): string {
	return value === '' ? 'nothing chosen' : optionWord(shape, value);
}

/**
 * A dropdown's account, as the door onto it opens it
 * (`docs/features/text-value-modifiers.md` D11):
 *
 * ```
 * Your own: Medium
 *
 * Wild Shape · Brown bear — sets to Large
 *
 * Now Large
 * ```
 *
 * The state account's shape, with the option's label as its word. The own line
 * is left out where the two agree, and a refused choice opens on its sentence
 * with no own line, since it draws what the note stores. **Every line names its
 * component**, as a grant's does, so the account and the disagreement sentence
 * (D5) name a source one way.
 */
export function choiceAccountText(account: ChoiceAccount): string {
	const now = `Now ${choiceWord(account.shape, account.drawn)}`;
	if (account.error !== null) return [account.error, '', now].join('\n');
	const own =
		account.drawn === account.stored ? [] : [`Your own: ${choiceWord(account.shape, account.stored)}`, ''];
	const said = account.lines.map((line) => {
		const why = line.suppressed === null ? '' : ` (not applied: ${line.suppressed})`;
		return `${identity(line, true)} — sets to ${optionWord(account.shape, line.option)}${why}`;
	});
	said.push(
		...stoppedLines(account.stopped, true, ({ option }) =>
			`sets to ${optionWord(account.shape, option ?? '')}`,
		),
	);
	return [...own, ...said, '', now, ...fixLines(account.stopped)].join('\n');
}

/**
 * What a dropdown says beside its drawn option when the note holds another:
 * `Set by a modifier; your own: Medium`, or null where they agree (D9).
 */
export function choiceOwnDescription(account: ChoiceAccount): string | null {
	if (account.drawn === account.stored) return null;
	return `Set by a modifier; your own: ${choiceWord(account.shape, account.stored)}`;
}

/**
 * What the live region says when a choice moved what the note holds and not
 * what the card draws: `Your own is now Small` (D9), the precedent's sentence.
 */
export function choiceOwnNowLine(account: ChoiceAccount): string {
	return `Your own is now ${choiceWord(account.shape, account.stored)}`;
}

/**
 * A buffer's account, as one block of text: what a Pool's door opens for its
 * temporary points (`docs/features/granted-temporary-points.md`).
 *
 * ```
 * Your own: 5
 *
 * Wild Shape · Brown Bear — grants 10, 7 left
 * Gear · Ring of Vitality — grants 5, 3 left (not applied: a higher grant applies)
 *
 * Not granting now: Gear · Old ring, 4 spent
 *
 * Now 7
 * ```
 *
 * The state account's shape read for a buffer: the reader's own first where a
 * grant is in effect over it, one line per grant, the leftovers, and what the
 * card draws last. **Every line names its component**, however few sources
 * there are, because the component is half of the key a grant's record is kept
 * under, and a leftover line is that key and nothing else: a reader matching
 * `Gear · Old ring` against the note's `spent · Gear · Old ring` finds it.
 * A refused buffer opens on its sentence and has no own line, since it draws
 * what the note stores.
 */
export function bufferAccountText(account: BufferAccount): string {
	const now = `Now ${account.effective}`;
	if (account.error !== null) return [account.error, '', now].join('\n');
	const own = account.inEffect === null ? [] : [`Your own: ${account.stored}`, ''];
	const said = account.grants.map((line) => {
		const named = identity(line, true);
		// A refused grant reads its sentence in place of the verdict, and keeps
		// what it asked for, since its amount is known (D5); it carries no
		// remainder, because it granted nothing and nothing was spent of it.
		if (line.refused !== undefined) {
			const asked =
				typeof line.asked === 'number' && Number.isInteger(line.asked)
					? String(line.amount)
					: String(line.asked ?? line.amount);
			return `${named} — grants ${asked} (not applied: ${line.suppressed ?? ''})`;
		}
		const why = line.suppressed === null ? '' : ` (not applied: ${line.suppressed})`;
		return `${named} — grants ${line.amount}, ${line.left} left${why}${recordMark(line.recordRefused)}`;
	});
	said.push(...stoppedLines(account.stopped, true, ({ amount }) => grantWords(amount)));
	const leftovers = account.leftovers.map(
		(record) =>
			`Not granting now: ${record.key}, ${record.spent} spent${recordMark(record.recordRefused)}`,
	);
	return [
		...own,
		...said,
		...(said.length > 0 && leftovers.length > 0 ? [''] : []),
		...leftovers,
		'',
		now,
		...fixLines(account.stopped),
	].join('\n');
}

/**
 * The mark on a spent record the rule refuses, on the stored buffer's own
 * terms (`storedTempMark`): it counts as none, and the note is not rewritten.
 */
function recordMark(refused: string | undefined): string {
	return refused === undefined ? '' : `. The note's "${refused}" is not a whole number, so it counts as none spent`;
}

/**
 * What a buffer's pill says beside the number it draws while a grant is in
 * effect over the reader's own points: `Granted by Wild Shape · Brown Bear;
 * your own: 5.`, or null where the pill draws the reader's own. The ring's
 * `Set by a modifier; your own: Untrained`, read for a buffer (D9).
 */
export function bufferOwnDescription(account: BufferAccount | null): string | null {
	if (account === null || account.error !== null || account.inEffect === null) return null;
	return `Granted by ${identity(account.inEffect, true)}; your own: ${account.stored}.`;
}

/**
 * What the pill says once a typed value lands below a grant still in effect,
 * which the pill goes on drawing (D8): `HP temporary 10, granted by Wild Shape ·
 * Brown Bear; your own is now 3.`, or null where the pill draws what was typed.
 */
export function bufferOwnNowSentence(account: BufferAccount): string | null {
	if (account.error !== null || account.inEffect === null) return null;
	return `${account.label} temporary ${account.effective}, granted by ${identity(account.inEffect, true)}; your own is now ${account.stored}.`;
}

/**
 * What a ring says beside its drawn state when the note holds another:
 * `Set by a modifier; your own: Untrained`, or null where they agree. A word
 * for the state that is *not* drawn, so `aria-pressed` still speaks alone for
 * the one that is (SPEC §13).
 */
export function stateOwnDescription(account: StateAccount): string | null {
	if (account.drawn === account.stored) return null;
	return `Set by a modifier; your own: ${positionWord(account.shape, account.stored)}`;
}

/**
 * What each position of a level or a flag means, in the amount a change writes
 * for it: `0 Untrained · 1 Proficient · 2 Expertise`, `0 … 4` for an unnamed
 * level, `true on · false off` for a flag. The **Shown when** legend's spelling
 * (`docs/features/conditional-field-visibility.md`), read under a modifier's
 * **Amount** in the sheet's form and in the layout editor alike.
 */
export function positionLegend(shape: StateShape): string {
	if (shape.flag) {
		return `true ${positionWord(shape, 1)} · false ${positionWord(shape, 0)}`;
	}
	if (shape.words.length === 0) return `0 … ${shape.positions - 1}`;
	return shape.words.map((word, at) => `${at} ${word}`).join(' · ');
}

/**
 * The first line of the popover a press opens when it moved what the note
 * holds and not what the ring draws: `Your own is now Proficient`.
 */
export function ownNowLine(account: StateAccount): string {
	return `Your own is now ${positionWord(account.shape, account.stored)}`;
}

/**
 * What one part's outcome does, in words: `sets to 4`, `item +2`, `at least 3`,
 * or its note — the outcome half every surface spells one way.
 *
 * **Exported for a Stat block's changes list**, which draws each part as
 * `<target's label> <outcome>` on a line of its own
 * (`docs/features/character-forms.md`), so its words cannot drift from the
 * form's and the row's.
 */
export function outcomeWords(outcome: ModifierOutcome): string {
	const { change: moved, typed } = outcome;
	/*
	 * **The five slots, from whichever tier holds them.** On the named tier they are
	 * the *change's* rather than the definition's, because a definition naming two
	 * values has two of each and the outcome is about one of them. Nothing below this line
	 * differs by tier, which is the property to keep: a row reading `item +2`
	 * because a definition said so and one reading `item +2` because the reader
	 * typed it are the same sentence about the same arithmetic.
	 */
	const operator: ModifierOperator =
		moved !== null ? (moved.operator ?? 'add') : (typed?.operator ?? 'add');
	const bonusType = moved !== null ? moved.bonusType : typed?.bonusType;
	// An amount of null is an expression that would not resolve, or one the reader
	// has not typed yet, and the reason is in `suppressed`; the line then says what
	// kind of change it is without claiming a number nobody could work out.
	/*
	 * **A note is said after the amount, joined by "and"**, because the row's
	 * surfaces describe the *change* and one change may do both — where a
	 * breakdown describes the value, and lists them as two lines in two groups. A
	 * note-only change is its note alone: there is no amount to say anything
	 * about, so "bonus" would claim one.
	 */
	const note = ((moved !== null ? moved.note : typed?.note) ?? '').trim();
	const noteOnly = isNoteOnly(moved ?? typed ?? {});
	const arithmetic =
		outcome.choice !== undefined
			? `sets to ${optionWord(outcome.choice.shape, outcome.choice.option)}`
			: outcome.grant === true
			? grantWords(outcome.amount)
			: outcome.amount !== null && outcome.state !== undefined
			? stateChange({ operator, amount: outcome.amount }, outcome.state)
			: outcome.amount === null
			? unknownWords(operator, bonusType ?? null)
			: change({
					operator,
					type: contestsByValue(operator) ? null : (bonusType ?? null),
					amount: outcome.amount,
				});
	return noteOnly
		? quoted(note)
		: note === ''
			? arithmetic
			: `${arithmetic} and ${quoted(note)}`;
}

/** What a sheet calls the values, levels, options and groups a change may name. */
export type ChangeNames = Pick<ModifierContext, 'states' | 'buffers' | 'choices'> & {
	readonly [Of in 'published' | 'targets' | 'groups']?: readonly { name: string; label: string }[];
};

/** An amount that is a number and nothing else, or null for a formula. */
function plainNumber(amount: string): number | null {
	const text = amount.trim();
	return /^[+-]?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}

/** What a level's or a flag's amount is called, or the formula as it stands. */
function statedPosition(shape: StateShape, operator: ModifierOperator, amount: string): string {
	const text = amount.trim();
	const read = text === 'true' ? true : text === 'false' ? false : plainNumber(text);
	const found = read === null ? null : statePosition(shape, operator, read, '');
	return found !== null && 'position' in found ? positionWord(shape, found.position) : text;
}

/** What a change's target is called, quoted as it is spelled where the sheet has no such value. */
function targetWords({ target, column }: TypedEffect, names: ChangeNames | undefined): string {
	const missing = (name: string): string => `"${name}"`;
	const groups = groupTargetOf(target)?.groups;
	if (groups !== undefined) {
		return series(groups.map((name) => names?.groups?.find((group) => group.name === name)?.label ?? missing(`@${name}`)));
	}
	const state = names?.states?.find((one) => one.name === target && one.column === column);
	if (state !== undefined) return state.label;
	const buffer = names?.buffers?.find((one) => one.name === target);
	if (buffer !== undefined) return buffer.called;
	const known = [names?.published, names?.targets, names?.choices]
		.flatMap((some) => some ?? [])
		.find((one) => one.name === target);
	return known?.label ?? missing(target);
}

/** What a change's amount does to its target: `adds 3 to Armor class (ward)`. */
function deedWords(effect: TypedEffect, names: ChangeNames | undefined): string {
	const { target, column, operator, option } = effect;
	const amount = effect.amount.trim();
	const on = targetWords(effect, names);
	if (option !== undefined) {
		const shape = names?.choices?.find((one) => one.name === target)?.shape;
		return `sets ${on} to ${shape === undefined ? option : optionWord(shape, option)}`;
	}
	if (names?.buffers?.some((one) => one.name === target) === true) {
		return `grants ${amount} temporary ${amount === '1' ? 'point' : 'points'} to ${on}`;
	}
	const shape = names?.states?.find((one) => one.name === target && one.column === column)?.shape;
	const worth = shape === undefined ? amount : statedPosition(shape, operator, amount);
	if (operator === 'override') return `sets ${on} to ${worth}`;
	if (operator === 'upgrade') return `raises ${on} to at least ${worth}`;
	const number = plainNumber(amount);
	const typed = effect.bonusType === undefined ? '' : ` (${effect.bonusType})`;
	const derived = effect.applies === 'result' ? ', to the derived number' : '';
	return number !== null && number < 0
		? `takes ${-number} from ${on}${typed}${derived}`
		: `adds ${number ?? amount} to ${on}${typed}${derived}`;
}

/**
 * What a change **will do**, as a sentence with no stop: `While active: adds 3 to
 * Armor class (ward)`. The compendium's preview, its notice and what is left out
 * all say it (`docs/features/compendium.md`, **The preview**).
 *
 * `outcomeWords` is what a change *came to* on a row that has it. This one has no
 * row to work it out on, so a formula and a condition are said as they are
 * written: any words for them could promise something they do not do.
 */
export function changeSentence(
	effect: TypedEffect,
	names: ChangeNames | undefined,
	/** What has to be on for it, in a sentence, where something has. */
	whileOn: string | null = null,
): string {
	const note = (effect.note ?? '').trim();
	const deed = isNoteOnly(effect)
		? `notes ${quoted(note)} on ${targetWords(effect, names)}`
		: `${deedWords(effect, names)}${note === '' ? '' : ` and notes ${quoted(note)}`}`;
	const when = (effect.when ?? '').trim();
	const held = [...(whileOn === null ? [] : [`while ${whileOn}`]), ...(when === '' ? [] : [`when ${when}`])].join(', ');
	const said = held === '' ? deed : `${held}: ${deed}`;
	return said.charAt(0).toUpperCase() + said.slice(1);
}

/**
 * What one row's enrolment is doing, as one block of text.
 *
 * The second consumer of this module and the reason it takes an outcome rather
 * than a breakdown: the same words reach the cell's `title`, the popover a
 * press-and-hold opens, and the accessible name's `changes nothing` clause, and
 * one builder is what stops the three saying different things.
 *
 * Three shapes, in the order a reader meets them:
 *
 * ```
 * Armour class — sets to 18
 * Only while Equipped, which holds now
 * ```
 * ```
 * Abilities · STR — item +1
 * Not applied: a larger item bonus applies
 * ```
 * ```
 * "Belt of Giant Strength" is not a modifier this layout declares.
 * Choose one it does, or add it in the layout editor.
 * ```
 *
 * **The suppression is said in preference to the condition**, where a row has
 * both: a row whose condition holds and whose bonus lost is not applying, and
 * "which holds now" over a row that changed nothing would be the more misleading
 * half of a true pair. A row that pushed nothing (`ModifierOutcome.unpushed`) has
 * no suppression to say instead, so its condition is named without that reading.
 */
export function modifierOutcomeText(
	/** The part's text as the note spells it. */
	stored: string,
	outcome: ModifierOutcome,
): string {
	const { definition, typed } = outcome;
	if (definition === null && typed === null) {
		// The one shape that names the cell's own text rather than a target: there
		// is no modifier to name a target with, and the spelling is the thing
		// the reader has to recognise as theirs before they replace it.
		return [
			`"${stored}" is not a modifier this layout declares.`,
			'Choose one it does, or add it in the layout editor.',
		].join('\n');
	}
	// The condition is the definition's and the other two are the change's, which
	// is the whole of "one `when` governs every change a definition names".
	const when = (definition !== null ? definition.when : typed?.when) ?? '';
	const did = outcomeWords(outcome);
	const lines = [`${outcome.targetLabel} — ${did}`];
	if (outcome.reach !== undefined) {
		lines.push(...reachLines(outcome.reach, conditionWords(outcome, when)));
	} else if (outcome.suppressed !== null) {
		lines.push(`Not applied: ${outcome.suppressed}`);
	} else {
		const condition = conditionWords(outcome, when);
		if (condition !== null) lines.push(`Only ${condition}`);
	}
	// Its own line, after the arithmetic's: an amount may apply while the note
	// aimed at the same name cannot show, and one line could not say both.
	if (outcome.noteLine !== undefined) lines.push(outcome.noteLine);
	return lines.join('\n');
}

/**
 * What a part's condition says, or null where it has none: `while Worn, which
 * holds now`, one spelling for a part's own line and a group's reach line.
 *
 * **On a row that pushed nothing a condition that holds is named and not
 * read**: "which holds now" beside a change that is not being made says the
 * opposite of what the reader sees. One that does not hold still says so, since
 * that would stop the change whether the row pushed or not.
 */
function conditionWords(outcome: ModifierOutcome, when: string): string | null {
	if (outcome.condition === null) return null;
	if (outcome.unpushed === true) return `while ${when}`;
	/*
	 * **"holds" rather than "yes", because the sheet never renders a flag as the
	 * word yes.** `yes` is the *markdown file's* spelling of a toggle; what a
	 * reader sees two cells away is a filled ring, and a two-state ring carries
	 * `aria-pressed` and its plain label, so it never says the word either. A
	 * sentence answering "why is this applying?" with a token from the storage
	 * format made the reader translate.
	 *
	 * And "holds" rather than any wording about the flag itself, because a
	 * condition is an arbitrary expression: it reads as well over
	 * `abilities.STR > 15` as over `Worn`, which "and it is" does not. "now"
	 * earns its place — the condition re-evaluates, so this is a live reading
	 * and not a property of the modifier.
	 */
	return `while ${when}, which ${outcome.condition ? 'holds' : 'does not hold'} now`;
}

/**
 * What a part aimed at groups says under its first line
 * (`docs/features/table-row-modifier-target.md` D10): how far it reached, and
 * then whatever the groups themselves have to say.
 *
 * ```
 * Saving throws — item +1
 * Reaches 6 values, only while Worn, which holds now
 * ```
 * ```
 * Saving throws — item +1
 * Changes 5 of 6 values. Not Saving throws · Strength: a larger item bonus applies.
 * ```
 * ```
 * Odds — +1
 * Reaches 1 of 2 values. Not Luck: Luck does not take modifiers, …
 * ```
 *
 * **The last is a row that pushed nothing**: it changes none of them, so counting
 * what it changes would hand one member's reason to them all.
 *
 * **The many-values half is said once, here, at the source row**: each member's
 * own breakdown is about that member and carries one line for the change, as it
 * would for a name (D9).
 */
function reachLines(
	reach: GroupReach,
	/** What `conditionWords` says of the part. */
	condition: string | null,
): string[] {
	if (reach.values === 0) return [...reach.said];
	const lines: string[] = [];
	if (reach.missed !== null) {
		const more = reach.more === 0 ? '' : ` and ${reach.more} more`;
		const reason = reach.missed.reason.replace(/\.?$/, '.');
		const count =
			reach.unpushed === undefined ? `Changes ${reach.changed}` : `Reaches ${reach.unpushed}`;
		lines.push(
			`${count} of ${reach.values} values. Not ${nameText(reach.missed.parts, 'full', { component: true })}${more}: ${reason}`,
		);
	} else {
		const count = `Reaches ${reach.values} ${reach.values === 1 ? 'value' : 'values'}`;
		lines.push(condition === null ? count : `${count}, only ${condition}`);
	}
	return [...lines, ...reach.said];
}

/**
 * How a part is named before its outcome, or null where it names itself.
 *
 * **The layout's name where there is one, and nothing where there is not.** A
 * typed effect has no name and §7's edge says it never will, so it is spelled by
 * *what it does* — which is `modifierOutcomeText`'s own first line, and is why
 * this returns null rather than inventing a word. A stray names itself inside its
 * own first line, so it takes no prefix either: appending one would say the same
 * text twice.
 *
 * Here rather than in the form, because "how is a modifier identified in words" is
 * this module's job and a second answer to it is how a form and a breakdown come
 * apart.
 */
export function modifierPartName(outcome: ModifierOutcome): string | null {
	return outcome.definition === null ? null : outcome.definition.name;
}

/**
 * How a part is identified in a summary: its name, or what it does.
 *
 * The accessible name's and the `title`'s identifying token. A named part is its
 * name; a typed part has none, so it is the outcome's own first line; a stray is
 * the cell's own spelling, which is what the reader has to recognise as theirs.
 *
 * **Read off the first outcome, which is the one place that is right.** Every
 * change of one definition carries the same name, so which one is asked cannot
 * matter — and a part with no outcomes at all has no sheet to have resolved it,
 * which is the cell's own spelling by the same rule a stray follows.
 */
function partIdentity(modifier: RowModifier): string {
	const outcome = modifier.outcomes[0];
	if (outcome === undefined) return modifier.stored;
	if (outcome.definition !== null) return outcome.definition.name;
	if (outcome.typed === null) return modifier.stored;
	return modifierOutcomeText(modifier.stored, outcome).split('\n')[0] as string;
}

/**
 * One name a row's modifier cell holds, and what each of its changes comes to on
 * that row.
 *
 * Exported because the two builders below own the shape and Table is the caller.
 *
 * **Empty where there is no sheet to ask** — a component drawn with no layout
 * around it — which is the same absence `modifierBreakdown` takes an undefined
 * breakdown for, and is why it replaced a nullable single outcome rather than
 * becoming a nullable list: a part that resolves always has at least one, so an
 * empty list already means exactly the one thing the null meant.
 */
export interface RowModifier {
	/** The name the cell holds, as the note spells it. */
	stored: string;
	/** One per change the part's modifier names, in the definition's own order. */
	outcomes: readonly ModifierOutcome[];
}

/**
 * A row's stored names paired with what each comes to on that row.
 *
 * A constructor beside the two builders that take the shape, because the mapping
 * is the same at both call sites that need it — the cell, which asks the sheet's
 * context, and the fixture check, which asks the same context a different way —
 * and a shape with two spellings of how it is built is a shape that can be built
 * wrong once.
 *
 * `ask` returns an empty list where there is no sheet to ask, which is a
 * component drawn with no layout around it.
 */
export function rowModifiers(
	names: readonly string[],
	ask: (name: string) => readonly ModifierOutcome[],
): RowModifier[] {
	return names.map((stored) => ({ stored, outcomes: ask(stored) }));
}

/**
 * Whether a part is changing any value. Nothing resolved is not an answer, so it
 * is no.
 *
 * **Any, not every**, which is the row glyph's own rule read on a part: a
 * definition with two changes of which one is suppressed is a row that *is*
 * applying, and that is what the glyph already says.
 *
 * **Exported, because it is a predicate with four consumers and it is new.**
 * `PATTERNS.md` §1's one-step tier is explicit that a predicate extracts on the
 * second, and the reason is exactly this rule's shape: two copies could only be
 * tested for still agreeing, and the drift would be silent — a Table's glyph
 * saying a row applies while the panel's line for the same row says it does not.
 * It takes the outcomes rather than a `RowModifier` so the form, which holds a
 * bare list, speaks the same name as the two cells, which hold the pair.
 */
export function applying(outcomes: readonly ModifierOutcome[]): boolean {
	return outcomes.some((outcome) => outcome.applies);
}

/**
 * How many values this part is moving, for a count the reader can check against
 * the sheet.
 *
 * **One where nothing resolved**, because the part is still a line the reader can
 * see: a cell with two names and no layout around it is two of something, and
 * zero would say the row holds nothing.
 */
function moves(modifier: RowModifier): number {
	return Math.max(1, modifier.outcomes.length);
}

/** Every resolved change on a row, with the part's own text beside each. */
function saidChanges(
	modifiers: readonly RowModifier[],
): { stored: string; outcome: ModifierOutcome }[] {
	return modifiers.flatMap((modifier) =>
		modifier.outcomes.map((outcome) => ({ stored: modifier.stored, outcome })),
	);
}

/**
 * What a row's modifiers are doing, as one block of text for a `title`.
 *
 * **Two shapes, and the second is a summary rather than a truncated detail.** One
 * change is `modifierOutcomeText` — the target, what it does, and why not on a
 * second line — with the clause below on its first line where the row pushed
 * nothing, since that has no reason to say instead. Several is one line each, with the *fact* of a
 * non-applying line inline and the reason left to the popup, so the block stays
 * bounded however many the row applies:
 *
 * ```
 * Strength — item +2
 * Armour class — circumstance +1
 * Passive perception — item +2 (changes nothing)
 * ```
 *
 * **A line per change and not per part**, which is what a definition naming two
 * values made of it: the reader is looking at a row and asking which numbers it
 * moves, and how those numbers were grouped into definitions is not a fact they
 * can see. Two changes of one definition therefore read as two lines, exactly as
 * two definitions would.
 *
 * Null where there is nothing to say: an empty cell, or a cell whose names have
 * no sheet to resolve against. A caller cannot then set a `title` over nothing,
 * which is `modifierBreakdown`'s own rule about a mark and its text being one
 * fact.
 *
 * **A stray takes no `(changes nothing)` clause**, because its own first line
 * already says the layout declares no modifier of that name, which *is* the fact
 * the clause carries. Appending it would say one thing twice.
 */
export function modifierRowText(
	modifiers: readonly RowModifier[],
): string | null {
	const said = saidChanges(modifiers);
	if (said.length === 0) return null;
	if (said.length === 1) {
		const only = said[0] as { stored: string; outcome: ModifierOutcome };
		const text = modifierOutcomeText(only.stored, only.outcome);
		// Here rather than in that builder, whose first line the accessible name
		// and the lines below reuse and mark for themselves.
		return only.outcome.unpushed === true
			? text.replace(/^.*/, (first) => `${first} (changes nothing)`)
			: text;
	}
	return said
		.map(({ stored, outcome }) => {
			const first = modifierOutcomeText(stored, outcome).split('\n')[0] as string;
			// A stray takes no `(changes nothing)` clause: its own first line already
			// says the layout declares no modifier of that name, which *is* the fact
			// the clause carries. A typed part earns one exactly as a named one does.
			const known = outcome.definition !== null || outcome.typed !== null;
			return known && !outcome.applies ? `${first} (changes nothing)` : first;
		})
		.join('\n');
}

/**
 * The accessible name for a row's modifier control (`docs/UI.md` §6).
 *
 * The level ring's own `${label}: ${state}` shape rather than a fifth way of
 * saying a control's state, in five forms:
 *
 * ```
 * Modifiers                                  (no modifier on this row)
 * Modifiers: Plate armour                    (one, applying)
 * Modifiers: Plate armour, changes nothing   (one, not applying)
 * Modifiers: 2 applying                      (several, all applying)
 * Modifiers: 2 applying, 1 changing nothing  (several, one not)
 * ```
 *
 * **The count is of changes and not of enrolments**, which is what a definition
 * naming several values changed here. The number is about how many values this
 * row is moving, and a reader standing on the row cannot see how those were
 * grouped into definitions — so one modifier moving two is `2 applying`, exactly
 * as two modifiers moving one each is. Only the wording's *subject* moved; the
 * wording did not.
 *
 * **The several-form gives a count and not the names, and that is parity rather
 * than a shortcut.** A sighted reader gets no names from the glyph either — one
 * bolt, however many modifiers — so naming three items in a cell a screen reader
 * is arrowing through would be *more* than the paint says, at the cost of the row
 * taking three times as long to pass. The names are one press away for both
 * readers, in the same popup.
 */
export function modifierRowName(
	/** The column's own heading, which is the thing being named. */
	label: string,
	modifiers: readonly RowModifier[],
): string {
	if (modifiers.length === 0) return label;
	const total = modifiers.reduce((sum, modifier) => sum + moves(modifier), 0);
	if (total === 1) {
		const only = modifiers[0] as RowModifier;
		// **A typed part is spelled by what it does**, because it has no name to be
		// spelled by (§7's edge) — `Modifiers: Armour class — item +2`. One builder,
		// so a row reading `item +2` and a breakdown reading `item +2` cannot come
		// apart.
		const said = partIdentity(only);
		return applying(only.outcomes)
			? `${label}: ${said}`
			: `${label}: ${said}, changes nothing`;
	}
	const on = modifiers.reduce(
		(sum, modifier) =>
			sum + modifier.outcomes.filter((outcome) => outcome.applies).length,
		0,
	);
	const off = total - on;
	// "2 applying" and not "2 of 3": the reader is asking what this row is doing,
	// and a fraction makes them do the subtraction to find out.
	const said = `${label}: ${on} applying`;
	return off === 0 ? said : `${said}, ${off} changing nothing`;
}
