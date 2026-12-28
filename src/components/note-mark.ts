/*
 * The mark on a value something has noted, and the door onto its account
 * (`docs/features/modifier-notes.md`).
 *
 * A glyph-only `<button>` drawing Lucide `info`, drawn only where at least
 * one note is listed for the name, or a modifier its own condition stopped
 * (`docs/features/field-change-conditions.md`, 3), which changes the glyph to
 * `alert-triangle`. **A shape and not a colour** (`docs/UI.md`
 * §1), and an SVG in `currentColor`, so it survives `forced-colors: active`. It
 * is distinct from the arithmetic mark on every surface that draws one: the
 * arithmetic mark is an underline on the number, and this is a glyph beside it.
 *
 * **A button, so it is a tab stop**, which the underline deliberately is not.
 * The cost is one stop per value carrying a note, which is one or two on a
 * sheet; the gain is that the words reach a keyboard reader at all. Enter and
 * Space arrive as a click, so there is one route in.
 *
 * **`info`, the glyph `docs/UI.md` §9 gives every read-only account**: `zap`
 * edits, and `info` opens what reaches a value — the arithmetic, the notes, or
 * both — so this mark and a Track's breakdown door share it. It was
 * `sticky-note` until the land stop, where beside a Card's own editable note line
 * it read as that card's note, and as something to write in. Distinct from the
 * arithmetic mark still, because that mark is the underline.
 *
 * One painter for its three consumers — Card (through `card-face.ts`), Table and
 * Roster — which is `PATTERNS.md` §1's extraction line met exactly. It knows
 * nothing about where it is drawn: the caller hands it the parent and the text,
 * and places the parent.
 */

import { ModifierContext } from '../types';
import { renderAccountDoor } from './account-door';
import {
	markName,
	ModifierAccount,
	modifierAccount,
} from './modifier-breakdown';

/** The mark's class, which the stylesheet's glyph-button selector list names. */
export const NOTE_MARK_CLASS = 'sheetsmith-note-mark';

/**
 * The class a cell takes when its column holds a note mark anywhere, and the one
 * a table takes when any of its band heads does (`docs/features/modifier-notes.md`).
 */
export const NOTE_COLUMN_CLASS = 'sheetsmith-note-column';
export const NOTE_BANDS_CLASS = 'sheetsmith-note-bands';

/**
 * The class a slotted column's heading cell takes: the slot's room and nothing
 * drawn in it, so the heading stays centred over the values beside their slot
 * (`docs/features/table-row-end-room.md`, "The heading and the foot").
 */
export const NOTE_HEADING_CLASS = 'sheetsmith-note-heading';

/**
 * The class a table takes while it holds a note mark anywhere, a band head's
 * included, which the stylesheet reads to give the name column back half its
 * inline-end padding (`docs/features/modifier-notes.md`).
 */
export const NOTE_TABLE_CLASS = 'sheetsmith-note-table';

/**
 * Draw the note mark into `parent`: a door onto the whole account, named by
 * what it lists — `1 note`, `1 modifier cannot apply, 2 notes` — because its
 * visible mark is not words (`docs/UI.md` §6).
 */
export function renderNoteMark(
	parent: HTMLElement,
	/** The value's whole account, from `modifierAccount`. */
	account: string,
	/** What it lists: the notes, and the modifiers their own condition stopped. */
	listed: Pick<ModifierAccount, 'notes' | 'stopped'>,
): HTMLButtonElement {
	return renderAccountDoor(parent, {
		cls: NOTE_MARK_CLASS,
		name: markName(listed),
		stopped: listed.stopped,
		text: () => account,
	}).button;
}

/**
 * Draw the note mark on a value that has no breakdown of its own — a stored
 * published cell, a column total — where a note has been pushed at its name.
 * Answers whether it drew one.
 *
 * **Asks `notable` before it asks for a breakdown, and that ordering is the
 * point of the helper.** These values never opened a breakdown before notes
 * existed, so asking at each of them would move the modifier walk's first entry
 * on a sheet carrying no note at all (`docs/features/modifier-notes.md` F). One
 * spelling, because Table and Roster both draw such values and a copy that
 * skipped the question would be invisible in every shot.
 *
 * The mark's popover is the whole account, both groups — by default read as a
 * breakdown inside a component with rows, so every line names its component.
 */
export function renderNotesAt(
	parent: HTMLElement,
	modifiers: ModifierContext | undefined,
	/** The name the value publishes, or undefined where it publishes none. */
	name: string | undefined,
	/** The class the parent takes while it holds a mark, for its own layout. */
	holding: string,
	/**
	 * `modifierAccount`'s two readings of the surface: the number drawn, for the
	 * total under an override, and whether the value sits among rows. So a value
	 * whose own press opens an account opens the same one from its mark.
	 */
	reading: { shown?: number | null; inRows?: boolean } = {},
): boolean {
	if (name === undefined || modifiers?.notable?.(name) !== true) return false;
	const account = modifierAccount(
		modifiers.breakdown(name),
		reading.shown ?? null,
		reading.inRows ?? true,
	);
	return renderAccountNotes(parent, account, holding);
}

/** What `renderNotesAt` would open for a name, and how many stopped modifiers it lists. */
export interface NotesAt {
	text: string;
	stopped: number;
}

/**
 * The account of what was noted at a name, or null where nothing was — the
 * text `renderNotesAt` would open, for a control that carries the notes in an
 * account of its own instead of drawing a mark (a ring's state door, whose
 * face is the reader's own level). Asks `notable` first, on `renderNotesAt`'s
 * own argument.
 */
export function notesAt(
	modifiers: ModifierContext | undefined,
	name: string | undefined,
): NotesAt | null {
	if (name === undefined || modifiers?.notable?.(name) !== true) return null;
	const account = modifierAccount(modifiers.breakdown(name), null, true);
	return (account.notes === 0 && account.stopped === 0) || account.text === null
		? null
		: { text: account.text, stopped: account.stopped };
}

/**
 * Draw the note mark for an account already in hand, where it lists any notes,
 * and answer whether it drew one.
 *
 * **The one place "does this value owe a note mark" is decided**: a Card, a
 * Table's computed cell and a Roster's computed cell each build an account for
 * their own number's press, and asking the account here rather than at each of
 * them is what keeps the three from coming to different answers about the same
 * account (`PATTERNS.md` §1, share the application).
 */
export function renderAccountNotes(
	parent: HTMLElement,
	account: ModifierAccount | null | undefined,
	/** The class the parent takes while it holds a mark, for its own layout. */
	holding: string,
): boolean {
	if (account === null || account === undefined) return false;
	if ((account.notes === 0 && account.stopped === 0) || account.text === null) return false;
	parent.classList.add(holding);
	renderNoteMark(parent, account.text, account);
	return true;
}

/**
 * Mark every cell of a column that holds a note mark (or a door counted
 * alike) anywhere, its heading and its foot, and a table whose band heads hold
 * one, so the stylesheet sets the slot aside as inline-end padding on every
 * cell of that column, heading and foot included, and its values, doors and
 * marks line up down it whatever each value's width
 * (`docs/features/table-row-end-room.md`). A band head keeps an empty box
 * instead, its line being a flex line rather than a column.
 *
 * **Decided by the render, after the rows are drawn, rather than by `:has()`.**
 * A column is a position across rows, and no selector can say "every cell at
 * this index of a table where some cell at this index holds a mark" without one
 * rule per index. The render already knows: a cell holding a mark is one this
 * file drew into. So this walks the finished table by column position, once to
 * find the slotted columns and again to stamp their cells (the body and foot,
 * then the heading, which takes its class only where a cell below it
 * reserves), and the stylesheet reads one class. A table with no mark gains no class at all,
 * which is what keeps a sheet with no notes exactly as it was.
 *
 * A cell spanning several columns — a Roster band head — is no column's, and is
 * covered by the bands class instead.
 */
export function reserveNoteSlots(
	table: HTMLTableElement,
	/**
	 * Other controls that take the mark's slot: a Table or Roster row's state
	 * door, which sits where a note mark would and is the same box, so a column holding
	 * either keeps one line-up.
	 */
	alike: readonly string[] = [],
): void {
	const holds = (cell: Element) =>
		Array.from(cell.children).some(
			(child) =>
				child.classList.contains(NOTE_MARK_CLASS) || alike.some((cls) => child.classList.contains(cls)),
		);
	const noted = new Set<number>();
	for (const row of Array.from(table.rows)) {
		let at = 0;
		for (const cell of Array.from(row.cells)) {
			if (cell.colSpan === 1 && holds(cell)) noted.add(at);
			at += cell.colSpan;
		}
	}
	/*
	 * Only cells whose content is a drawn value or a ring take the slot. A
	 * field — a stored number's input, a level's select — is a box wider than
	 * any value beside it, so reserving after it would widen the column for a
	 * line-up the field's own fixed width already gives.
	 */
	const reservable = (cell: Element) =>
		Array.from(cell.children).some(
			(child) =>
				child.classList.contains('sheetsmith-table-value') ||
				child.classList.contains('sheetsmith-level-ring'),
		);
	/*
	 * **A foot cell is stamped whether or not it holds a value**: a Totals cell
	 * is a value, and an empty foot cell under a slotted column still keeps the
	 * line-up. **A heading cell takes the heading's class** where a body cell
	 * below it reserves, so it is centred over the values rather than over the
	 * values and their slot; over a column of fields, which reserve nothing, it
	 * stays as it was. Head and foot are walked like the body, by position.
	 */
	const section = (row: HTMLTableRowElement) => row.parentElement?.tagName ?? '';
	const reserving = new Set<number>();
	for (const row of Array.from(table.rows)) {
		if (section(row) === 'THEAD') continue;
		const foot = section(row) === 'TFOOT';
		let at = 0;
		for (const cell of Array.from(row.cells)) {
			if (cell.colSpan === 1 && noted.has(at) && (foot || reservable(cell))) {
				cell.classList.add(NOTE_COLUMN_CLASS);
				if (!foot) reserving.add(at);
			}
			at += cell.colSpan;
		}
	}
	for (const row of Array.from(table.rows)) {
		if (section(row) !== 'THEAD') continue;
		let at = 0;
		for (const cell of Array.from(row.cells)) {
			if (cell.colSpan === 1 && reserving.has(at)) cell.classList.add(NOTE_HEADING_CLASS);
			at += cell.colSpan;
		}
	}
	const bandNoted = Array.from(table.querySelectorAll('.sheetsmith-roster-band-inner')).some(holds);
	if (bandNoted) table.classList.add(NOTE_BANDS_CLASS);
	/*
	 * **A mark anywhere in the table, read here rather than by `:has()`.** This
	 * was `.sheetsmith-table:has(.sheetsmith-note-mark)`, which Obsidian's plugin
	 * review flags, and which armed a descendant check across the whole table
	 * (`docs/PATTERNS.md` §5). The cost of the class: a mark drawn after this
	 * call would not be counted, which is why both callers make it last, once
	 * every cell that will hold a mark holds it. The door counted alike is not a
	 * mark here, as it was not to the selector.
	 */
	if (table.querySelector(`.${NOTE_MARK_CLASS}`) !== null) table.classList.add(NOTE_TABLE_CLASS);
}
