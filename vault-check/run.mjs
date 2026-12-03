/*
 * Check a feature in the real Obsidian against the throwaway test vault.
 *
 *   SHEETSMITH_TEST_VAULT=<absolute path> npm run vault:check -- <feature>
 *
 * `<feature>` is a feature doc's slug: `checks/<feature>.mjs` holds its checks.
 * One run refuses unless the open vault is the test vault, backs up the files
 * the checks may change and hashes every file in the vault, builds the plugin
 * and reloads it in the running app, runs each check against a sheet opened in
 * a new tab, and then puts the files back and proves it with the hashes.
 *
 * **A check only ever reports what the app really did.** Every assertion reads
 * the app's DOM or the note on disk, and every input is a real one.
 *
 * Exit codes: 0 every check passed, 1 a check or the build failed, 2 the run
 * was refused (nothing was touched), 3 the vault was not put back as it was —
 * the one ending that needs the owner, and the backup is kept for it.
 *
 * Transport: the Obsidian CLI only, which needs no relaunch, and raw CDP goes
 * through its `dev:cdp`. A debug-port route existed in case a background window
 * needed relaunch flags to paint; the pilot found it did not, and the route went
 * (`docs/features/vault-check.md`).
 *
 * Nothing here knows a feature; nothing here imports from `harness/`.
 */

import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { connectCli, parseOutput, runCli } from './obsidian-cli.mjs';
import * as drive from './drive.mjs';
import {
	backupStore,
	describeDiff,
	diffManifests,
	digest,
	fileHash,
	identityProblem,
	isClean,
	manifest,
	vaultName,
} from './vault-guard.mjs';

const EXIT = { passed: 0, failed: 1, refused: 2, notRestored: 3 };

const HERE = dirname(fileURLToPath(import.meta.url));
const REPOSITORY = realpathSync(join(HERE, '..'));
const OUT = join(HERE, 'out');
const SHOTS = join(OUT, 'shots');

/**
 * How long the plugin must stay the same instance before a run trusts it. The
 * repository carries `.hotreload`, so the Hot Reload plugin reloads Sheetsmith
 * on its own when a build rewrites `main.js`, a moment after the CLI's reload;
 * a check started between the two would run against a plugin about to vanish.
 */
const PLUGIN_SETTLE_MS = 3000;

/** How long the plugin may take to come back after a reload. */
const PLUGIN_BOUND_MS = 30000;

/** How many settle windows the final verify waits for the vault to stop changing. */
const VERIFY_ROUNDS = 5;

const print = (line = '') => process.stdout.write(`${line}\n`);

class Refused extends Error {}

const refuse = (why) => {
	throw new Refused(why);
};

/** Whether an Obsidian app process is running, without asking the CLI, which may launch one. */
async function obsidianRunning() {
	const name = process.platform === 'darwin' ? 'Obsidian' : 'obsidian';
	return new Promise((resolve) => {
		execFile('pgrep', ['-x', name], (error) => resolve(error === null));
	});
}

/**
 * Every condition under which the run must not touch anything. Resolves to the
 * vault's path and name, the CLI session on it, and the debugger state found,
 * or throws `Refused` naming the condition.
 *
 * **The active vault is asked for without `vault=`**, so a check never names a
 * vault the CLI might open: only once the running app's own vault is the one
 * `SHEETSMITH_TEST_VAULT` names does any call carry its name.
 *
 * **A refusal touches nothing, the debugger included.** The first `dev:cdp`
 * call attaches it, so every refusal after that point goes through `decline`,
 * which detaches it again where it was found detached.
 */
async function checkIdentity(store) {
	const vault = process.env.SHEETSMITH_TEST_VAULT;
	if (vault === undefined || vault === '') {
		refuse('SHEETSMITH_TEST_VAULT is unset. Set it to the absolute path of the throwaway test vault.');
	}
	const name = vaultName(vault);
	if (!(await obsidianRunning())) refuse('Obsidian is not running. Open the test vault in it first.');
	let active;
	try {
		active = parseOutput(await runCli(['vault', 'info=name']));
	} catch (error) {
		refuse(`The Obsidian CLI could not name the open vault: ${error.message}`);
	}
	if (active !== name) refuse(`The open vault is "${active}", not "${name}", the one SHEETSMITH_TEST_VAULT names.`);
	const cli = connectCli(name);
	// Read before any `dev:cdp` call, because the first one attaches the
	// debugger itself; the run puts back whatever it found.
	const debuggerWasAttached = (await cli.command('dev:debug')).includes('is attached');
	const decline = async (why) => {
		if (!debuggerWasAttached) await cli.command('dev:debug', { off: true });
		refuse(why);
	};
	const appBasePath = await cli.evaluate('app.vault.adapter.basePath');
	const problem = identityProblem({ vault, appBasePath, repository: REPOSITORY });
	if (problem !== null) await decline(problem);

	const left = store.leftover();
	if (left !== null) {
		const how = left.incomplete
			? [`rm -r ${JSON.stringify(store.dir)}`]
			: store.restoreCommands(left);
		await decline(
			'A backup from a run that never restored is still in vault-check/out/backup. ' +
				'Check the vault, then put it back with:\n  ' +
				how.join('\n  '),
		);
	}
	return { vault, name, cli, debuggerWasAttached };
}

/** Load a feature's checks, or refuse naming what is missing. */
async function loadChecks(feature) {
	if (feature === undefined || feature.startsWith('-')) {
		refuse('Name a feature: npm run vault:check -- <feature>, where checks/<feature>.mjs exists.');
	}
	const file = join(HERE, 'checks', `${feature}.mjs`);
	if (!existsSync(file)) refuse(`No checks for "${feature}": vault-check/checks/${feature}.mjs does not exist.`);
	const module = await import(pathToFileURL(file).href);
	if (!Array.isArray(module.fixtures) || !Array.isArray(module.checks) || typeof module.note !== 'string') {
		refuse(`vault-check/checks/${feature}.mjs must export note, fixtures and checks.`);
	}
	return module;
}

/** Run `npm run build`, resolving to its exit code and its output. */
function build() {
	return new Promise((resolve) => {
		const child = spawn('npm', ['run', 'build'], { cwd: REPOSITORY, stdio: ['ignore', 'pipe', 'pipe'] });
		let output = '';
		child.stdout.on('data', (chunk) => (output += chunk));
		child.stderr.on('data', (chunk) => (output += chunk));
		child.on('close', (code) => resolve({ code, output }));
	});
}

/**
 * Reload the plugin and wait until it has stayed one instance for
 * `PLUGIN_SETTLE_MS`, then fail on any error the app captured meanwhile.
 */
async function reload(ctx) {
	await ctx.command('dev:errors', { clear: true });
	await ctx.command('plugin:reload', { id: 'sheetsmith' });
	const instance = `(() => {
		const plugin = app.plugins.plugins.sheetsmith;
		if (!plugin || !plugin._loaded) return null;
		const seen = (window.__sheetsmithVaultCheckPlugins ??= new WeakMap());
		if (!seen.has(plugin)) seen.set(plugin, Math.random());
		return seen.get(plugin);
	})()`;
	const start = Date.now();
	let current = null;
	let since = Date.now();
	for (;;) {
		const id = await ctx.evaluate(instance);
		if (id !== current) {
			current = id;
			since = Date.now();
		} else if (id !== null && Date.now() - since >= PLUGIN_SETTLE_MS) {
			break;
		}
		if (Date.now() - start > PLUGIN_BOUND_MS) throw new Error('The plugin did not settle after its reload.');
		await drive.wait(200);
	}
	await ctx.evaluate('delete window.__sheetsmithVaultCheckPlugins');
	const errors = await ctx.command('dev:errors');
	if (errors !== 'No errors captured.') throw new Error(`The app captured errors after the reload:\n${errors}`);
}

/** Wait until the vault's manifest stays the same across a settle window, and return it. */
async function settledManifest(vault) {
	let previous = manifest(vault);
	for (let round = 0; round < VERIFY_ROUNDS; round++) {
		await drive.wait(drive.SETTLE_MS);
		const now = manifest(vault);
		if (isClean(diffManifests(previous, now))) return now;
		previous = now;
	}
	return previous;
}

/** A failed expectation, worded as what was read against what was expected. */
function expect(actual, expected, what) {
	const same = JSON.stringify(actual) === JSON.stringify(expected);
	if (!same) throw new Error(`${what}: read ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}

async function main() {
	const started = Date.now();
	const store = backupStore(join(OUT, 'backup'));
	print(drive.CLIPBOARD_NOTE);

	let identity;
	let feature;
	try {
		feature = await loadChecks(process.argv[2]);
		identity = await checkIdentity(store);
	} catch (error) {
		if (error instanceof Refused) {
			print(`REFUSED ${error.message}`);
			return EXIT.refused;
		}
		throw error;
	}
	const { vault, name, cli, debuggerWasAttached } = identity;
	print(`Vault: ${name}`);

	// The checks' context is gated: once a signal has started the restore, a
	// check still in flight must not type into the app behind it, or it could
	// write the note after the verify read it. The restore uses `direct`.
	let stopping = false;
	const gate =
		(call) =>
		(...args) => {
			if (stopping) return Promise.reject(new Error('the run was interrupted'));
			return call(...args);
		};
	const direct = {
		vault,
		note: feature.note,
		send: cli.send,
		evaluate: cli.evaluate,
		command: cli.command,
		expect,
	};
	const ctx = { ...direct, send: gate(direct.send), evaluate: gate(direct.evaluate), command: gate(direct.command) };

	// The guard, before anything can change: the whole vault's hashes, and a
	// copy of every file the checks declared.
	// A run's shots are that run's: an earlier run's would read as this one's.
	rmSync(SHOTS, { recursive: true, force: true });
	mkdirSync(SHOTS, { recursive: true });
	const before = manifest(vault);
	const beforeDigest = digest(before);
	writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(before, null, '\t')}\n`);
	const fixtureHashes = store.save(vault, feature.fixtures, { digest: beforeDigest });

	let pane = null;
	let cleaned = null;
	/**
	 * Put everything back and prove it. Runs once, from the `finally` or from a
	 * signal, whichever comes first; a second caller awaits the first.
	 */
	const cleanup = () =>
		(cleaned ??= (async () => {
			const problems = [];
			const attempt = async (what, step) => {
				try {
					await step();
				} catch (error) {
					problems.push(`${what}: ${error.message}`);
				}
			};
			if (pane !== null) await attempt('restoring the sidebar', () => drive.restorePane(direct, pane));
			await attempt('closing the tab', async () => {
				if (await drive.hasOpenSheet(direct)) await drive.closeSheet(direct);
			});
			await attempt('restoring the fixtures', async () => store.restore(vault, feature.fixtures));
			if (!debuggerWasAttached) await attempt('detaching the debugger', () => direct.command('dev:debug', { off: true }));

			print('');
			print('Verify:');
			const after = await settledManifest(vault);
			for (const path of feature.fixtures) {
				print(`  ${path}`);
				print(`    before ${fixtureHashes[path]}`);
				print(`    after  ${fileHash(join(vault, path))}`);
			}
			const afterDigest = digest(after);
			print(`  vault manifest before ${beforeDigest}`);
			print(`  vault manifest after  ${afterDigest}`);
			const diff = describeDiff(diffManifests(before, after));
			for (const problem of problems) print(`  cleanup: ${problem}`);
			if (diff.length > 0 || afterDigest !== beforeDigest) {
				for (const line of diff) print(`  NOT RESTORED ${line}`);
				print(
					'The vault is not as it was. The backup is kept in vault-check/out/backup, and the next run is ' +
						'refused until the owner has checked the vault and put it back.',
				);
				return false;
			}
			store.clear();
			print('  restored: every file matches');
			return true;
		})());

	for (const signal of ['SIGINT', 'SIGTERM']) {
		process.once(signal, () => {
			stopping = true;
			print(`\n${signal}: restoring before exit.`);
			void cleanup().then((restored) => process.exit(restored ? EXIT.failed : EXIT.notRestored));
		});
	}

	let failed = false;
	try {
		print('Build: npm run build');
		const built = await build();
		if (built.code !== 0) {
			print(built.output);
			print(`FAIL build exited ${built.code}`);
			failed = true;
			return EXIT.failed;
		}
		print('Reload: plugin:reload id=sheetsmith');
		await reload(ctx);
		pane = await drive.paneState(ctx);

		for (const check of feature.checks) {
			if (stopping) break;
			const checkStarted = Date.now();
			const slug = check.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
			const checkCtx = {
				...ctx,
				original: store.bytes(feature.note),
				shot: (label, suffix = '') =>
					drive.screenshot(ctx, label, join(SHOTS, `${slug}${suffix === '' ? '' : `-${suffix}`}.png`)),
				open: () => drive.openSheet(ctx, feature.note),
				close: () => drive.closeSheet(ctx),
				log: (line) => print(`       ${line}`),
			};
			let error = null;
			try {
				await checkCtx.open();
				await check.run(checkCtx);
			} catch (thrown) {
				error = thrown;
			}
			try {
				await drive.closeSheet(ctx);
				await drive.restorePane(ctx, pane);
				store.restore(vault, feature.fixtures);
			} catch (thrown) {
				error ??= thrown;
			}
			const seconds = ((Date.now() - checkStarted) / 1000).toFixed(1);
			if (error === null) {
				print(`PASS ${check.name} (${seconds}s)`);
			} else {
				failed = true;
				print(`FAIL ${check.name} (${seconds}s): ${error.message}`);
			}
		}
	} catch (error) {
		failed = true;
		print(`FAIL ${error.message}`);
	} finally {
		const restored = await cleanup();
		print('');
		print(`Shots: ${SHOTS}`);
		print(`Total: ${((Date.now() - started) / 1000).toFixed(1)}s`);
		if (!restored) process.exitCode = EXIT.notRestored;
	}
	return failed ? EXIT.failed : EXIT.passed;
}

const code = await main().catch((error) => {
	print(`FAIL ${error.stack ?? error.message}`);
	return EXIT.failed;
});
process.exitCode = process.exitCode === EXIT.notRestored ? EXIT.notRestored : code;
