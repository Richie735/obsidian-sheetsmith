/*
 * What a check read, held against what it expected.
 *
 * **Values are compared, not their text.** What `evaluate` brings back from the
 * app has its keys in alphabetical order, whatever order the page wrote them
 * in, so an object built in a check rarely has them in the same one. An array
 * keeps its order, which is often the thing being checked.
 */

/** A value as JSON, with every object's keys in one order. */
const text = (value) =>
	JSON.stringify(value, (_key, held) =>
		held !== null && typeof held === 'object' && !Array.isArray(held)
			? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)))
			: held,
	);

/** Throw, worded as what was read against what was expected, unless the two hold the same. */
export function expect(actual, expected, what) {
	const read = text(actual);
	const wanted = text(expected);
	if (read !== wanted) throw new Error(`${what}: read ${read}, expected ${wanted}`);
}

/** How many bytes either side of a difference are printed. */
const AROUND = 20;

/**
 * Throw unless two files are the same bytes, saying which differ: how long each
 * is, and the run between the first byte that differs and the last, with a few
 * either side. "Not the same" alone cannot tell a stray write from a value typed
 * wrong or from a file read while it was half written.
 */
export function expectBytes(actual, expected, what) {
	const read = Buffer.from(actual);
	const wanted = Buffer.from(expected);
	if (read.equals(wanted)) return;
	const shorter = Math.min(read.length, wanted.length);
	let start = 0;
	while (start < shorter && read[start] === wanted[start]) start++;
	let end = 0;
	while (end < shorter - start && read[read.length - 1 - end] === wanted[wanted.length - 1 - end]) end++;
	const shown = (bytes) => JSON.stringify(bytes.subarray(Math.max(0, start - AROUND), bytes.length - end + AROUND).toString('latin1'));
	throw new Error(`${what}: differs from byte ${start}. Read ${read.length} bytes, ${shown(read)}; expected ${wanted.length}, ${shown(wanted)}`);
}
