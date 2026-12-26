/*
 * The marks that more than one part of the rule for an entry's text looks for
 * (`docs/features/safe-entry-text.md`), each spelled once, so that no two parts
 * can disagree on where a line starts or a paragraph ends.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

/**
 * What may stand before a line's text: blank space, quotes, list markers, a task's
 * box and a footnote's mark. **Blank is what JavaScript's `trim` takes**, since a
 * plugin trims code before it reads it. One loop with no two ways through a
 * character, which is what keeps it linear.
 *
 * **Never behind the `^` of a pattern with the `m` flag**, which also matches after a
 * line separator that this takes for blank, and so starts again at each of them.
 * A line starts after a `\n` and nothing else: `(?:^|\\n)`, or a line by itself.
 */
export const LINE_START = String.raw`(?:[^\S\n]|>|[-+*](?=[ \t])|\d{1,9}[.)](?=[ \t])|\[[^\]\n]\](?=[ \t])|\[\^[^\]\n]*\]:)*`;

/**
 * How a Dataview query in inline code starts, JavaScript's with the `$`. Two gates
 * are wider on purpose, and have to stay so: `RISKY` in `safe-text.ts`, which only
 * decides whether to look at all, and `startsQuery` in `safe-tag.ts`, which cannot
 * see what markdown makes of what comes first.
 */
export const QUERY = String.raw`\$?=`;

/** Where a paragraph ends, for `ahead`. */
export const PARAGRAPH_END = /\n[ \t]*\n/g;

/** Whether the character at `at` has a backslash of its own in front. */
export function isEscaped(text: string, at: number): boolean {
	let from = at;
	while (text[from - 1] === '\\') from--;
	return (at - from) % 2 === 1;
}
