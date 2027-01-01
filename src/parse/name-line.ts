/*
 * A name on one line, since it becomes a heading, a row or a word of a sentence.
 * Its own module since the parser of a compendium's files and what that asks about
 * its variables both read one.
 *
 * Pure, and imports nothing (Constraint 5).
 */

const LINE_BREAK = /\s*[\r\n]+\s*/g;

/** The name, and whether it had to be put on one line. */
export function oneLine(name: string): { name: string; broken: boolean } {
	const trimmed = name.trim();
	const joined = trimmed.replace(LINE_BREAK, ' ');
	return { name: joined, broken: joined !== trimmed };
}

/** A name as a heading holds it: one line, and nothing around it. */
export function nameOnOneLine(name: string): string {
	return oneLine(name).name;
}
