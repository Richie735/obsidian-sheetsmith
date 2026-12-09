/*
 * What keeps the test vault exactly as it was: the checks that it is the test
 * vault, the backup of the files a check may change, and the hash manifest that
 * proves they came back.
 *
 * **The manifest is the witness, not the backup.** A backup can only put back
 * the files a check declared; the manifest covers every file in the vault, so a
 * write nobody declared — a sheet rewriting a note it only read, which is
 * Constraint 3 broken — shows up as a named file rather than as nothing.
 *
 * Pure Node: no Obsidian, no CLI. `run.mjs` asks the app what it needs to ask
 * and hands the answers here.
 */

import { createHash } from 'node:crypto';
import {
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';

/**
 * Vault paths the manifest leaves out, each with the reason. One list, so
 * anything else a run finds it must leave out is added here and nowhere else.
 */
export const EXCLUDED = [
	{
		path: '.obsidian/workspace.json',
		why: 'Obsidian rewrites it on every pane change, and a run opens and closes panes.',
	},
	{
		path: '.obsidian/workspace-mobile.json',
		why: 'The same file for the mobile layout, rewritten the same way.',
	},
	{
		path: '.obsidian/plugins/sheetsmith',
		why: 'The plugin symlink, which is this repository: a build rewrites main.js inside it.',
	},
];

/** Whether a vault-relative path is excluded, itself or under an excluded folder. */
export function isExcluded(path, excluded = EXCLUDED) {
	return excluded.some((entry) => path === entry.path || path.startsWith(`${entry.path}/`));
}

/** The sha256 of some bytes, as hex: the one hash every vault comparison uses. */
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * A sha256 for every file under `root`, keyed by its vault-relative path with
 * forward slashes, sorted. Symlinks are not followed: the one a dev vault holds
 * is the plugin, which is excluded, and following any other could walk out of
 * the vault.
 */
export function manifest(root, excluded = EXCLUDED) {
	const files = {};
	const walk = (dir) => {
		for (const name of readdirSync(dir).sort()) {
			const full = join(dir, name);
			const path = relative(root, full).split(sep).join('/');
			if (isExcluded(path, excluded)) continue;
			const stat = lstatSync(full);
			if (stat.isDirectory()) walk(full);
			else if (stat.isFile()) files[path] = sha256(readFileSync(full));
			else if (stat.isSymbolicLink()) files[path] = `symlink:${sha256(Buffer.from(realpathTarget(full)))}`;
		}
	};
	walk(root);
	return files;
}

const realpathTarget = (full) => {
	try {
		return realpathSync(full);
	} catch {
		return '(dangling)';
	}
};

/** One hash over the whole manifest, so two runs compare in a line. */
export function digest(files) {
	return sha256(JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))));
}

/** The files that differ between two manifests, by kind. */
export function diffManifests(before, after) {
	const changed = [];
	const added = [];
	const removed = [];
	for (const [path, hash] of Object.entries(before)) {
		if (!(path in after)) removed.push(path);
		else if (after[path] !== hash) changed.push(path);
	}
	for (const path of Object.keys(after)) if (!(path in before)) added.push(path);
	return { changed, added, removed };
}

/** Whether a diff is empty. */
export const isClean = ({ changed, added, removed }) =>
	changed.length === 0 && added.length === 0 && removed.length === 0;

/** A diff as lines a reader can act on, each naming its file. */
export function describeDiff({ changed, added, removed }) {
	return [
		...changed.map((path) => `changed: ${path}`),
		...added.map((path) => `added: ${path}`),
		...removed.map((path) => `removed: ${path}`),
	];
}

/**
 * Whether two paths name the same folder once links are resolved: the one test
 * for "this is the vault `SHEETSMITH_TEST_VAULT` names", whichever transport
 * reported the other path. A path that does not resolve is not the same.
 */
export function sameFolder(a, b) {
	try {
		return realpathSync(a) === realpathSync(b);
	} catch {
		return false;
	}
}

/**
 * Why `vault` is not the test vault on disk, or null where it is. `vault` is the
 * path `SHEETSMITH_TEST_VAULT` names, `appBasePath` the one the running app
 * reports, and `repository` this checkout.
 *
 * **The plugin symlink is what marks a dev vault**: a real vault installs the
 * plugin as a copy, so a vault whose `sheetsmith` folder is a link into this
 * repository is one somebody set up to develop against.
 */
export function identityProblem({ vault, appBasePath, repository }) {
	if (!existsSync(vault)) return `SHEETSMITH_TEST_VAULT names ${vault}, which does not exist.`;
	if (!sameFolder(appBasePath, vault)) {
		return `The open vault is at ${appBasePath}, not the one SHEETSMITH_TEST_VAULT names.`;
	}
	const plugin = join(vault, '.obsidian', 'plugins', 'sheetsmith');
	let stat;
	try {
		stat = lstatSync(plugin);
	} catch {
		return 'The vault has no .obsidian/plugins/sheetsmith, so it is not a dev vault for this repository.';
	}
	if (!stat.isSymbolicLink()) {
		return 'The vault installs the plugin as a copy, not a symlink to this repository, so it is not a dev vault.';
	}
	if (!sameFolder(plugin, repository)) {
		return "The vault's sheetsmith plugin links to another checkout, not this repository.";
	}
	return null;
}

/** The vault's name, as Obsidian knows it: the folder's own name. */
export const vaultName = (vault) => basename(vault);

/**
 * The backup of a run's fixtures, kept in `dir` (`vault-check/out/backup`).
 *
 * Its record, `backup.json`, is written last, so a backup is only ever "left
 * over" once it is whole. A run deletes it only after the verify passed; any
 * other ending leaves it for the owner.
 */
export function backupStore(dir) {
	const record = join(dir, 'backup.json');
	const filesDir = join(dir, 'files');
	return {
		dir,
		/** The record of a backup a run never cleared, or null. */
		leftover() {
			if (!existsSync(record)) return existsSync(dir) ? { fixtures: [], incomplete: true } : null;
			return JSON.parse(readFileSync(record, 'utf8'));
		},
		/** Copy each fixture into the backup, then write the record. */
		save(vault, fixtures, extra = {}) {
			rmSync(dir, { recursive: true, force: true });
			mkdirSync(filesDir, { recursive: true });
			const hashes = {};
			for (const path of fixtures) {
				const from = join(vault, path);
				const to = join(filesDir, path);
				mkdirSync(dirname(to), { recursive: true });
				cpSync(from, to);
				hashes[path] = sha256(readFileSync(from));
			}
			writeFileSync(record, `${JSON.stringify({ vault, fixtures, hashes, ...extra }, null, '\t')}\n`);
			return hashes;
		},
		/** The backed-up bytes of one fixture. */
		bytes(path) {
			return readFileSync(join(filesDir, path));
		},
		/**
		 * Put back every fixture whose bytes differ from the backup, returning the
		 * paths written. One already identical is left alone, so its mtime and
		 * the app's reload of it are not churned for nothing.
		 */
		restore(vault, fixtures) {
			const written = [];
			for (const path of fixtures) {
				const saved = readFileSync(join(filesDir, path));
				const target = join(vault, path);
				const now = existsSync(target) ? readFileSync(target) : null;
				if (now !== null && now.equals(saved)) continue;
				writeFileSync(target, saved);
				written.push(path);
			}
			return written;
		},
		/** The commands that put a leftover backup back by hand. */
		restoreCommands(found) {
			const lines = found.fixtures.map(
				(path) => `cp ${JSON.stringify(join(filesDir, path))} ${JSON.stringify(join(found.vault, path))}`,
			);
			return [...lines, `rm -r ${JSON.stringify(dir)}`];
		},
		clear() {
			rmSync(dir, { recursive: true, force: true });
		},
	};
}

/** The sha256 of one file's bytes, or null where it does not exist. */
export function fileHash(path) {
	return existsSync(path) ? sha256(readFileSync(path)) : null;
}

/**
 * Why a check's declared `created` paths cannot be trusted, or null where they
 * can: each must be a plain vault-relative path, inside the vault, not excluded
 * from the manifest, and **absent before the run**. A path that already exists
 * is the owner's file, and the runner deletes created paths outright, so
 * declaring one would be a way to delete it.
 */
export function createdProblem(vault, created, files) {
	for (const path of created) {
		if (typeof path !== 'string' || path === '' || path.startsWith('/') || path.split('/').includes('..')) {
			return `The created path ${JSON.stringify(path)} is not a plain vault-relative path.`;
		}
		if (isExcluded(path)) return `The created path ${JSON.stringify(path)} is one the manifest leaves out.`;
		if (path in files || existsSync(join(vault, path))) {
			return `The created path ${JSON.stringify(path)} already exists in the vault, so it is not the check's to delete.`;
		}
	}
	return null;
}

/**
 * Delete each declared `created` path that exists now, by exact path and
 * outside any trash, returning the paths deleted. Files only: a folder at a
 * created path is left, since a check declares the notes it makes, and an
 * unexpected folder is for the manifest to report. Anything a check created
 * that it did not declare is still an `added:` in the verify.
 */
export function removeCreated(vault, created) {
	const removed = [];
	for (const path of created) {
		const target = join(vault, path);
		let stat;
		try {
			stat = lstatSync(target);
		} catch {
			continue;
		}
		if (!stat.isFile()) continue;
		rmSync(target);
		removed.push(path);
	}
	return removed;
}
