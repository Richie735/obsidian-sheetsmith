/*
 * The words a note spells a yes or a no with
 * (`docs/features/field-change-conditions.md`, 1).
 *
 * One list for the two sides that read one: `components/stored-flag.ts`, which
 * says what a stored toggle means, and `formula/condition.ts`, which says when a
 * modifier's condition is off. It sits here because `formula/` imports nothing
 * from `components/` (`docs/PATTERNS.md` §2). `flag-spelling.test.ts` scans for a
 * second list.
 */

/** What the note is written as. `yes` and `no` read well in a file for a flag. */
export const TRUE_TEXT = 'yes';
export const FALSE_TEXT = 'no';

/**
 * Everything that reads as set. Wider than what is written, because a note is
 * hand-editable and a person writing a flag by hand writes whichever of these
 * their own sheets use.
 */
export const SET_SPELLINGS: ReadonlySet<string> = new Set([TRUE_TEXT, 'true', 'x', '✓', '✔', '1']);

/**
 * Everything that reads as cleared, beyond a blank and a zero.
 *
 * Named rather than left as "anything else" because two callers need to tell a
 * flag from a mistake: Track reports a value that is neither a number nor a flag
 * as a malformed section, and a modifier's condition holds on any text but these.
 */
export const CLEAR_SPELLINGS: ReadonlySet<string> = new Set([FALSE_TEXT, 'false']);
