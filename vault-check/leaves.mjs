/**
 * The workspace leaves a run must leave as it found them, as plain data.
 *
 * A check opens tabs: the runner's sheet, a snapshot view from a row action,
 * and a second sheet where mobile emulation reloads the app, restores the
 * runner's tab and the check opens another. Every one of them is Sheetsmith's
 * view or a note the feature names, so those are the leaves watched; an owner's
 * other tabs are never counted and never touched.
 *
 * Pure, so it is tested without an app (`leaves.test.mjs`). `drive.mjs` reads
 * the leaves off the app and detaches what this module names.
 */

/** The view types a run opens. */
export const WATCHED_TYPES = ['sheetsmith-sheet', 'sheetsmith-snapshot'];

/**
 * Whether a run may have opened this leaf: a Sheetsmith view on any file, or a
 * markdown view on one of `paths` (a sheet's tab before it becomes a sheet).
 */
export function isWatched(leaf, paths) {
	if (WATCHED_TYPES.includes(leaf.type)) return true;
	return leaf.type === 'markdown' && leaf.file !== null && paths.includes(leaf.file);
}

/** What two leaves of one kind share: the view type and the file. */
export const leafKey = (leaf) => `${leaf.type}|${leaf.file ?? ''}`;

/**
 * The watched leaves open now beyond what was open at `baseline`, to detach.
 *
 * Counted per kind (type and file) rather than by id, so a reload that gives
 * every leaf a new id still keeps the owner's own tabs: of a kind with more
 * leaves now than then, the surplus is taken from the leaves whose id the
 * baseline never held first, and from the newest of the rest after.
 */
export function surplusLeaves(baseline, current, paths) {
	const before = new Map();
	const knownIds = new Set();
	for (const leaf of baseline.filter((one) => isWatched(one, paths))) {
		before.set(leafKey(leaf), (before.get(leafKey(leaf)) ?? 0) + 1);
		if (leaf.id !== null) knownIds.add(leaf.id);
	}
	const now = new Map();
	for (const leaf of current.filter((one) => isWatched(one, paths))) {
		const list = now.get(leafKey(leaf)) ?? [];
		list.push(leaf);
		now.set(leafKey(leaf), list);
	}
	const surplus = [];
	for (const [key, list] of now) {
		const extra = list.length - (before.get(key) ?? 0);
		if (extra <= 0) continue;
		const unknown = list.filter((leaf) => !knownIds.has(leaf.id));
		const known = list.filter((leaf) => knownIds.has(leaf.id)).reverse();
		surplus.push(...[...unknown.reverse(), ...known].slice(0, extra));
	}
	return surplus;
}

/**
 * The sheet a run already has open on `path`, to adopt rather than open a
 * second: a `sheetsmith-sheet` leaf on that file beyond the baseline's count of
 * them, or null. **By kind and count, never by id**: a reload of the app (mobile
 * emulation) restores the runner's tab under a new id and drops the window's
 * handle with it, so the only thing that still tells the run's tab from the
 * owner's is that there is one more of them than there was.
 */
export function adoptableLeaf(baseline, current, path) {
	const sheet = (leaf) => leaf.type === 'sheetsmith-sheet' && leaf.file === path;
	const ours = surplusLeaves(baseline.filter(sheet), current.filter(sheet), [path]);
	return ours.find((leaf) => leaf.id !== null) ?? null;
}

/** The watched leaves, one line each, for the log. */
export const describeLeaves = (leaves, paths) =>
	leaves.filter((leaf) => isWatched(leaf, paths)).map((leaf) => `${leaf.type} ${leaf.file ?? '(no file)'}`);
