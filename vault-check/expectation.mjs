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
