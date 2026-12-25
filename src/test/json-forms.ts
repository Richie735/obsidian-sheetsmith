/*
 * One JSON value in every layout a hand or a tool leaves a file in, for the
 * tests that hold a change to its own bytes
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 */

/** The same value, spelled seven ways. */
export function formsOf(value: unknown): Readonly<Record<string, string>> {
	const two = `${JSON.stringify(value, null, 2)}\n`;
	return {
		'two spaces': two,
		'Windows line endings': two.replaceAll('\n', '\r\n'),
		tabs: `${JSON.stringify(value, null, '\t')}\n`,
		'four spaces': `${JSON.stringify(value, null, 4)}\n`,
		'one line': JSON.stringify(value),
		'blank space at the end': `${two}\n  \n`,
		'no last line break': JSON.stringify(value, null, 2),
	};
}

/** How many characters two texts share at the start, and then at the end. */
export function sharedEnds(before: string, after: string): { start: number; end: number } {
	const most = Math.min(before.length, after.length);
	let start = 0;
	while (start < most && before[start] === after[start]) start++;
	let end = 0;
	while (end < most - start && before.at(-1 - end) === after.at(-1 - end)) end++;
	return { start, end };
}
