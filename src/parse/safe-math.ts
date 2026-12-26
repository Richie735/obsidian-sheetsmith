/*
 * Display math left open in a compendium entry's text, shown as text
 * (`docs/features/safe-entry-text.md`, **Math left open**).
 *
 * Obsidian ends a block that `$$` opens at a line that ends in `$$` and has no other
 * `$`, and at nothing else, so one with no such line takes in the rest of the note.
 * **It is escaped and never closed**, since a `$$` added where none was open would open one.
 *
 * **All of a text's math or none of it.** Marks pair, so one that a reader does not see
 * changes what every mark after it is. Unless each block surely ends, every `$$` that
 * starts a line is shown as text, one in a code block included.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { ahead } from './ahead';
import { afterLine, ENDS_MATH, innermost, OUTSIDE } from './open-fence';
import { LINE_START, PARAGRAPH_END } from './text-marks';

const MARKS = /(^|\n)([ \t]*)(\$\$+)/g;
/** A line that opens math for certain: two signs, with no other two on it. */
const OPENS = /^[ \t]*\$\$(?!\$|.*\$\$)/;
/** The end of math and the line break before it. A `$$` after a backslash of its own is left to `MAY_CLOSE`. */
const CLOSES = /\n(?:[^$\n\\]|\\[^$\n])*\$\$ *(?=\n|$)/g;
/** An end that may be none: a third sign in front of it, or a backslash. */
const MAY_CLOSE = /[$\\]\$\$[^\S\n]*(?:\n|$)/g;
/** A line that may start HTML, in which `$$` is no mark. Which tags start it is not asked. */
const TAG = new RegExp(`^${LINE_START}<`);
const ITEM = /^[ \t>]*(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;

/** Text whose display math all ends in it, or that has none. */
export function plainMath(text: string): string {
	if (text.search(MARKS) < 0 || allEnds(text)) return text;
	return text.replace(MARKS, (_, start: string, indent: string, signs: string) => start + indent + '\\$'.repeat(signs.length));
}

/** Whether each block of display math in a text ends in it, however its tags and lists are read. */
function allEnds(text: string): boolean {
	// The one tag kept that runs on past a blank line.
	if (/<pre/i.test(text)) return false;
	const closes = ahead(text, CLOSES);
	const mayClose = ahead(text, MAY_CLOSE);
	const blank = ahead(text, PARAGRAPH_END);
	let state = OUTSIDE;
	let next = 0;
	/** Whether a tag starts a line above, with no blank line since. */
	let tagged = false;
	/** The same for a tag or a list item, either of which a blank line may end math under. */
	let held = false;
	for (const line of text.split('\n')) {
		const end = next + line.length;
		const after = afterLine(state, line);
		if (line.trim() === '') tagged = held = false;
		else if (!state.math) {
			// A line that is not indented to a list item is read here as out of it, but goes on with math the item holds.
			const [was, is] = [innermost(state), innermost(after)];
			if (was.math && state.within?.from !== Infinity && is !== was && (is !== OUTSIDE || !ENDS_MATH.test(line))) return false;
			tagged ||= state.open === null && TAG.test(line);
			// Whether it is a list or a code block, and so what is in one, depends on the tag.
			if (tagged && (after.within !== null || after.open !== null || ITEM.test(line))) return false;
			if (after.math) {
				const closed = closes(end);
				if (!OPENS.test(line) || closed >= (held ? blank(next) : text.length) || mayClose(end) < closed) return false;
			}
			held ||= tagged || ITEM.test(line) || (after.within !== null && after.within.from !== Infinity);
		}
		state = after;
		next = end + 1;
	}
	return true;
}
