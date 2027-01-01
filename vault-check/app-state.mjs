/*
 * What a run changes that no file backup holds, kept on disk until it is back:
 * Obsidian's own settings, whether its window is throttled out of view, and what the
 * compendium editor keeps on the device, unsaved text included. The vault's files are `backupStore`'s (`vault-guard.mjs`).
 *
 * **Saved whole before the first change, and dropped only once it was read back
 * from the app.** So wherever a run ends, killed outright included, either nothing
 * was changed or this file says what to put back, and the next run does.
 *
 * **The next run may not be the next thing that happened.** Somebody may have used
 * Obsidian in between, so what is there is compared with what the run itself left,
 * and what is neither that nor what was saved is somebody's, and is never lost.
 *
 * Pure Node: no Obsidian, no CLI. `app-settings.mjs`, `drawing.mjs` and
 * `compendium-editor-state.mjs` ask the app and change it.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const parsed = (raw) => {
	try {
		return JSON.parse(raw);
	} catch {
		return null;
	}
};

/** How often a run says that it is still going. */
const BEAT_MS = 1000;

/**
 * How long after a run's last beat what it began may still land: the beat's own
 * second, half a second until typed text is stored, and a call on its way.
 */
const LANDS_MS = 3000;

/** What a run can have to put back. The file goes with the last of them. */
const PARTS = ['settings', 'throttling', 'compendium'];

/** Which of them a file has. */
export const partsIn = (state) => PARTS.filter((part) => part in state);

/**
 * The file a run keeps what it found in: each of `PARTS`, there only while it has
 * something to put back, beside what the run says of itself in `about`.
 *
 * **Its time is when the run was last alive**, touched every second while it holds
 * anything, which is what tells a run's text from text typed after it was killed.
 * One opened without `about` is another run's, and is never touched so. A run that has
 * its own says that of itself over what it reads, and `ended` was never its own.
 */
export function stateStore(file, about = null) {
	let beat = null;
	const read = () => {
		if (!existsSync(file)) return {};
		const state = parsed(readFileSync(file, 'utf8'));
		if (typeof state?.vault !== 'string') throw new Error(`${file} cannot be read, so what a run left to put back is not known. Look at it, and move it away to go on`);
		return state;
	};
	// Under another name first: a run killed while writing leaves the file it had.
	const write = (state) => {
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(`${file}.new`, `${JSON.stringify(state, null, '\t')}\n`);
		renameSync(`${file}.new`, file);
	};
	const stop = () => {
		clearInterval(beat);
		beat = null;
	};
	return {
		file,
		/** What there is to put back, or an empty object. */
		read,
		/** Hold these parts, over what is held. */
		hold(parts) {
			const { ended, ...held } = read();
			write(about === null ? { ...held, ended, ...parts } : { ...held, ...about, ...parts });
			if (about !== null) beat ??= setInterval(() => existsSync(file) && utimesSync(file, new Date(), new Date()), BEAT_MS).unref();
		},
		/** Let go of one part, which was read back, and of the file with the last of them. */
		drop(part) {
			const { [part]: _, ...left } = read();
			if (partsIn(left).length > 0) {
				write(left);
				return;
			}
			stop();
			rmSync(file, { force: true });
		},
		/** When the run that left this was last alive. Kept in the file before anything writes it again. */
		ended() {
			const state = read();
			if (state.ended !== undefined) return state.ended;
			const ended = statSync(file).mtimeMs;
			write({ ...state, ended });
			return ended;
		},
	};
}

/* --- A setting of the app ------------------------------------------------------- */

/**
 * Whether what the app has now may be put back to what was found: it is what the
 * run set, or it is back already. Each is `{ value }`, or `{}` where it is unset.
 */
export const settingIsRuns = ({ was, put }, now) => [was, { value: put }].some((one) => isDeepStrictEqual(one, now));

/** Whether two files of settings say the same, but for these keys. No file says nothing. */
export function sameSettings(a, b, besides = []) {
	const said = (bytes) => Object.entries(bytes === null ? {} : JSON.parse(bytes.toString('utf8'))).filter(([key]) => !besides.includes(key));
	return isDeepStrictEqual(Object.fromEntries(said(a)), Object.fromEntries(said(b)));
}

/* --- What the compendium editor keeps on the device ------------------------------ */

const DELETED = 'sheetsmith-compendium-deleted';
/** Only which game and which book a tab and a menu start on. */
const LAST = ['sheetsmith-compendium-last-book', 'sheetsmith-compendium-last-game'];
const DRAFTS = Array.from({ length: 100 }, (_, at) => `sheetsmith-compendium-draft-${at}`);
/** Every key the editor may use on the device (`compendium-drafts.ts`). */
export const KEYS = [DELETED, ...LAST, ...DRAFTS];

/** What a reader would know a draft or a deleted entry by. */
const nameOf = (held) => held?.typed?.name ?? held?.name ?? held?.base?.name ?? held?.id ?? 'text that cannot be read';

/** What is deleted, or null where it is no list of that. */
const deletedIn = (raw) => {
	const list = parsed(raw ?? '[]');
	return Array.isArray(list) && list.every((one) => typeof one?.tag === 'string') ? list : null;
};

/**
 * What the device is to hold once `saved` is put back beside `now`, both raw text by
 * key, where `isRuns` answers whether a value is one the run itself left:
 *
 * - `keys`: what was saved, and whatever is not the run's. A new draft takes the first
 *   free number, so somebody's is often where a saved one was, and it moves to another.
 * - `kept`: the names of those kept beside it.
 * - `left`: what was saved and has no place, by key. The device keeps the newer.
 * - `clash`, `full`: the names of those, by why. The editor holds one text of a thing,
 *   and as many texts as there are numbers.
 */
export function mergeKept(saved, now, isRuns) {
	const keys = { ...saved };
	const [kept, clash, full] = [[], [], []];
	const left = {};
	const leave = (key, names) => {
		left[key] = saved[key];
		names.push(nameOf(parsed(saved[key])));
		delete keys[key];
	};
	const tagAt = (key) => parsed(saved[key])?.tag;
	const isSaved = (key) => key in saved && keys[key] === saved[key];
	for (const [key, raw] of Object.entries(now)) {
		// Where putting it back was stopped, one may be in its new place already.
		if (isRuns(key, raw) || Object.values(saved).includes(raw)) continue;
		if (LAST.includes(key)) {
			keys[key] = raw;
			continue;
		}
		if (key === DELETED) {
			const [before, since] = [deletedIn(saved[key]), deletedIn(raw)];
			if (before === null || since === null) {
				if (key in saved) {
					left[key] = saved[key];
					clash.push('what was deleted');
				}
				keys[key] = raw;
				continue;
			}
			const added = since.filter((one) => !before.some((other) => isDeepStrictEqual(one, other)));
			const older = before.filter((one) => added.some(({ tag }) => tag === one.tag));
			if (older.length > 0) left[key] = JSON.stringify(older);
			clash.push(...older.map(nameOf));
			kept.push(...added.map(nameOf));
			keys[key] = JSON.stringify([...added, ...before.filter((one) => !older.includes(one))]);
			continue;
		}
		const held = parsed(raw);
		const twin = DRAFTS.find((one) => isSaved(one) && typeof held?.tag === 'string' && tagAt(one) === held.tag);
		if (twin !== undefined) leave(twin, clash);
		let free = [key, ...DRAFTS].find((one) => !(one in keys));
		if (free === undefined) {
			free = DRAFTS.find(isSaved);
			leave(free, full);
		}
		keys[free] = raw;
		kept.push(nameOf(held));
	}
	return { keys, kept, left, clash, full };
}

/* --- Whose it is: the run's, or somebody's since ---------------------------------- */

/** Whether something happened after the run was over, `ended` being null for the run itself, whose everything is. */
const isLate = (at, ended) => ended !== null && at > ended + LANDS_MS;

/** Whether a text is the run's own: the app noted that it was written, and when. One it did not note is somebody's. */
export const textIsRuns = (written, ended) => (key, raw) =>
	ended === null || (written[key]?.raw === raw && !isLate(written[key].at, ended));

/**
 * The marks to put back: those found, and what somebody marked since. Which can only be
 * where the plugin's settings were saved after the run was over, and then it is each
 * the run is not known to have set.
 */
export function marksBack({ marks, put, putGames = [] }, now, savedAt, ended) {
	const added = (which, runs) => (isLate(savedAt, ended) ? now[which].filter((one) => ![...marks[which], ...runs].includes(one)) : []);
	const [own, games] = [added('own', put), added('games', putGames)];
	return { marks: { own: [...marks.own, ...own], games: [...marks.games, ...games] }, kept: [...own, ...games].map((one) => `the mark on ${one}`) };
}

/**
 * The tabs somebody opened since, beyond those held. One never looked at has no time,
 * and after a restart of the app most have none, so no time reads as somebody's.
 */
export const tabsSince = (now, held, ended) =>
	ended === null ? [] : tabsBeyond(now.filter(({ used }) => used === 0 || isLate(used, ended)), held);

/** The tabs in `tabs` that show what none of `others` does, each of which stands for one. */
export function tabsBeyond(tabs, others) {
	const left = others.map(({ state }) => state.state);
	return tabs.filter(({ state }) => {
		const at = left.findIndex((one) => isDeepStrictEqual(one, state.state));
		if (at !== -1) left.splice(at, 1);
		return at === -1;
	});
}

/** What a file holds, in words, for whoever has to decide about it. */
export function describeHeld({ settings = {}, throttling, compendium }) {
	const { keys = {}, tabs = [], put = null } = compendium ?? {};
	const drafts = DRAFTS.filter((key) => key in keys).map((key) => nameOf(parsed(keys[key])));
	const deleted = (deletedIn(keys[DELETED]) ?? []).map(nameOf);
	return [
		...Object.keys(settings).map((key) => `the setting ${key}`),
		...(throttling === undefined ? [] : ["the throttling of Obsidian's window"]),
		...(drafts.length > 0 ? [`unsaved text (${drafts.join(', ')})`] : []),
		...(deleted.length > 0 ? [`deleted entries (${deleted.join(', ')})`] : []),
		...(put === null ? [] : ['what is marked as yours']),
		...(tabs.length > 0 ? [`${tabs.length} of the compendium editor's tabs`] : []),
	].join(', ');
}
