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
import { expect } from './expectation.mjs';
import { SHOWN_BOUND_MS, waitForShown } from './focus-wait.mjs';
import { describeLeaves, isWatched, surplusLeaves } from './leaves.mjs';
import { readState } from './theme-matrix.mjs';
import {
	backupStore,
	createdProblem,
	describeDiff,
	diffManifests,
	digest,
	fileHash,
	identityProblem,
	isClean,
	manifest,
	removeCreated,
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

	// **The window shown**, read through the run's own channel
	// (`focus-wait.mjs`), before anything is touched. Focus is printed with
	// each reading but never refused on: read from outside, it follows the
	// last reload or input, not the owner's click.
	print('Window: waiting for it to be shown (focus is logged, not required)');
	const seen = await waitForShown({
		read: () => cli.evaluate('({ hidden: document.hidden, focused: document.hasFocus() })'),
		log: (line) => print(`  window ${line}`),
	});
	if (!seen.shown) {
		await decline(
			`The Obsidian window was not shown within ${SHOWN_BOUND_MS / 1000}s. ` +
				'Bring it to the front and run again.',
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
	if (module.created !== undefined && !Array.isArray(module.created)) {
		refuse(`vault-check/checks/${feature}.mjs exports created, which must be a list of vault paths.`);
	}
	return { ...module, created: module.created ?? [] };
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

/**
 * **Every create, delete and rename the app's vault reports, for the whole
 * run**, each stamped with the time to the millisecond and the phase the runner
 * was in: `setup`, a check's name, `between` (the runner's own restore after a
 * check), or `restore`. Registered in the running app through
 * `app.vault.on`, so it sees what the app sees, a disk write the runner makes
 * included once the app's watcher picks it up; which is why a disk write's
 * event can land a little after its phase ends, and the times are printed so
 * the two can be lined up.
 */
const EVENTS = 'window.__sheetsmithVaultCheckEvents';

const watchVault = (evaluate) =>
	evaluate(`(() => {
		${EVENTS}?.refs?.forEach((ref) => app.vault.offref(ref));
		const store = { phase: 'setup', log: [], refs: [] };
		${EVENTS} = store;
		for (const name of ['create', 'delete', 'rename']) {
			store.refs.push(app.vault.on(name, (file, old) => {
				store.log.push({ at: new Date().toISOString(), event: name, path: file.path, old: old ?? null, phase: store.phase });
			}));
		}
		return true;
	})()`);

const vaultPhase = (evaluate, phase) =>
	evaluate(`(() => { if (${EVENTS}) ${EVENTS}.phase = ${JSON.stringify(phase)}; return true; })()`);

/** Print the log, and take the listeners off the vault. */
async function unwatchVault(evaluate) {
	const log = await evaluate(`(() => {
		const store = ${EVENTS};
		if (!store) return null;
		store.refs.forEach((ref) => app.vault.offref(ref));
		delete ${EVENTS};
		return store.log;
	})()`);
	print('');
	print('Vault events:');
	if (log === null) {
		print('  (no log: the listeners were not registered)');
		return;
	}
	if (log.length === 0) print('  none');
	for (const entry of log) {
		const from = entry.old === null ? '' : ` from ${entry.old}`;
		print(`  ${entry.at} [${entry.phase}] ${entry.event} ${entry.path}${from}`);
	}
}

/** The window's theme as a line, from the theme matrix's own read (`readState`). */
const windowTheme = async (evaluate) => {
	const state = await readState({ evaluate });
	const scheme = state.scheme === 'neither' ? 'neither' : `theme-${state.scheme}`;
	return `loaded "${state.css || 'default'}", body ${scheme}, cssTheme config "${state.config || 'default'}"`;
};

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
	print(`Theme at the start: ${await windowTheme(cli.evaluate)}`);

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
	// **The paths a check declares it creates** — a snapshot it takes, say — are
	// deleted by exact path before every verify, so a note the check made on
	// purpose is not an `added:`. Refused unless each is absent now: the runner
	// deletes them outright, and an existing path is the owner's file.
	const createdRefusal = createdProblem(vault, feature.created, before);
	if (createdRefusal !== null) {
		if (!debuggerWasAttached) await cli.command('dev:debug', { off: true });
		print(`REFUSED ${createdRefusal}`);
		return EXIT.refused;
	}
	const beforeDigest = digest(before);
	writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(before, null, '\t')}\n`);
	const fixtureHashes = store.save(vault, feature.fixtures, { digest: beforeDigest });

	let pane = null;
	// Whether the app was emulating a phone when the run started.
	let mobile = null;
	let cleaned = null;
	/*
	 * **The tabs a run opens are closed on every path** (`leaves.mjs`). The
	 * watched leaves are read once the plugin is reloaded, and after every
	 * check, and again in cleanup, whatever is open beyond them is detached:
	 * a tab a reload restored under a lost handle, a snapshot view a row
	 * action opened, a sheet a check reopened. Reuse is `openSheet`'s; this is
	 * the net under it, since a check that throws midway leaves whatever it
	 * opened, and the next check must not start beside it.
	 */
	const leafPaths = [feature.note, ...feature.fixtures];
	let leafBaseline = null;
	const leaked = [];
	const sweepLeaves = async (session, when) => {
		if (leafBaseline === null) return;
		const left = surplusLeaves(leafBaseline, await drive.listLeaves(session), leafPaths);
		if (left.length === 0) return;
		print(`  LEFT OPEN after ${when}, detached: ${describeLeaves(left, leafPaths).join('; ')}`);
		leaked.push(...left.map((leaf) => `${when}: ${leaf.type} ${leaf.file ?? ''}`));
		await drive.detachLeaves(session, left.map((leaf) => leaf.id).filter((id) => id !== null));
	};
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
			await attempt('marking the restore', () => vaultPhase(direct.evaluate, 'restore'));
			// Before the rest: a reload it makes drops the window's handles.
			if (mobile !== null) {
				await attempt('clearing the screen', () => drive.clearStage({ ...direct, log: (line) => print(`  ${line}`) }, { mobile }));
			}
			if (pane !== null) await attempt('restoring the sidebar', () => drive.restorePane(direct, pane));
			await attempt('closing the tab', async () => {
				if (await drive.hasOpenSheet(direct)) await drive.closeSheet(direct);
			});
			await attempt('closing the tabs the run left open', () => sweepLeaves(direct, 'the run'));
			await attempt('restoring the fixtures', async () => store.restore(vault, feature.fixtures));
			await attempt('removing what the checks created', async () => {
				for (const path of removeCreated(vault, feature.created)) print(`  removed created ${path}`);
			});
			// The app's watcher reports a disk write after a moment, so the log is
			// read once that has passed, and before the debugger it is read through
			// is detached.
			await drive.wait(drive.SETTLE_MS);
			await attempt('reading the vault events', () => unwatchVault(direct.evaluate));
			await attempt('reading the theme', async () => print(`Theme at the end: ${await windowTheme(direct.evaluate)}`));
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
		await watchVault(ctx.evaluate);
		print(`Events: watching the vault from ${new Date().toISOString()}`);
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
		mobile = await ctx.evaluate('app.isMobile === true');
		leafBaseline = await drive.listLeaves(ctx);
		const startLeaves = describeLeaves(leafBaseline, leafPaths);
		print(`Leaves: ${startLeaves.length} Sheetsmith leaves open at the start${startLeaves.length > 0 ? `: ${startLeaves.join('; ')}` : ''}`);

		for (const check of feature.checks) {
			if (stopping) break;
			const checkStarted = Date.now();
			await vaultPhase(ctx.evaluate, check.name);
			print(`  ${new Date(checkStarted).toISOString()} start ${check.name}`);
			const slug = check.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
			const checkCtx = {
				...ctx,
				original: store.bytes(feature.note),
				shot: (label, suffix = '') =>
					drive.screenshot(ctx, label, join(SHOTS, `${slug}${suffix === '' ? '' : `-${suffix}`}.png`)),
				// A marked frame whole with what hangs off it, clear of the status
				// bar (`drive.frameShot`); `parts` name what must be in it.
				frameShotOf: (elementExpr, suffix, parts) =>
					drive.frameShot(ctx, elementExpr, join(SHOTS, `${slug}-${suffix}.png`), parts),
				// Any element, a modal say, named by an expression; `suffix` as above,
				// `options` as `drive.screenshotElement` takes them.
				shotOf: (elementExpr, suffix = '', options = {}) =>
					drive.screenshotElement(ctx, elementExpr, join(SHOTS, `${slug}${suffix === '' ? '' : `-${suffix}`}.png`), options),
				// With the run's starting leaves, so a tab a reload restored is adopted.
				open: () => drive.openSheet(ctx, feature.note, leafBaseline),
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
			// Apart from the restore below, which has to run even if this cannot.
			if (error !== null) {
				await drive.clearStage(checkCtx, { mobile }).catch((thrown) => print(`  NOT CLEARED after ${check.name}: ${thrown.message}`));
			}
			try {
				await vaultPhase(ctx.evaluate, 'between');
				print(`  ${new Date().toISOString()} runner restore after ${check.name}`);
				await drive.closeSheet(ctx);
				await sweepLeaves(ctx, check.name);
				await drive.restorePane(ctx, pane);
				store.restore(vault, feature.fixtures);
				for (const path of removeCreated(vault, feature.created)) {
					print(`  ${new Date().toISOString()} runner removed created ${path}`);
				}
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
		/*
		 * **The run ends with the tabs it started with**, for every feature: the
		 * runner opens a tab for every check, so the count is the runner's to
		 * hold, not one check's. Read after the last check's sweep, so it proves
		 * the sweeps took; a tab a check left is named above as LEFT OPEN.
		 */
		const endLeaves = (await drive.listLeaves(ctx)).filter((leaf) => isWatched(leaf, leafPaths));
		const startCount = leafBaseline.filter((leaf) => isWatched(leaf, leafPaths)).length;
		print(`Leaves: ${startCount} at the start, ${endLeaves.length} at the end${endLeaves.length > 0 ? `: ${describeLeaves(endLeaves, leafPaths).join('; ')}` : ''}`);
		if (leaked.length > 0) print(`Leaves: ${leaked.length} left open by a check and detached by the runner`);
		if (endLeaves.length !== startCount) {
			failed = true;
			print(`FAIL the run ends with ${endLeaves.length} Sheetsmith leaves open, not the ${startCount} it started with`);
		} else {
			print('PASS the run ends with the Sheetsmith leaves it started with');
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
