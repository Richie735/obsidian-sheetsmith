/*
 * Inspect the real Obsidian instead of approximating it.
 *
 * Obsidian is Electron, so its renderer speaks the Chrome DevTools Protocol
 * when the app is launched with a debug port. That makes the running app
 * readable: its actual computed theme variables, and a screenshot of the actual
 * settings tab. The harness approximates Obsidian's chrome by eye, and eye is
 * exactly where it drifts — this is how the approximation gets corrected
 * against the thing it approximates.
 *
 * Requires Obsidian started with the port open, which is not its normal state:
 *
 *   /Applications/Obsidian.app/Contents/MacOS/Obsidian --remote-debugging-port=9222
 *
 * The port allows arbitrary code execution in the app, so open it for a
 * calibration session against the throwaway test vault (CLAUDE.md 6) and quit
 * afterwards. It binds to localhost.
 *
 * Usage:
 *   node harness/inspect.mjs vars              # theme variables as CSS
 *   node harness/inspect.mjs settings          # open the plugin's settings tab
 *   node harness/inspect.mjs shot out.png      # screenshot the window
 *   node harness/inspect.mjs eval "<js>"       # evaluate in the renderer
 *
 * No dependencies: the session is `cdp/session.mjs`'s, shared with the harness's
 * own Chrome, and it needs only Node's `fetch` and `WebSocket`. The port
 * defaults to 9222 here, and only here: `attach` takes no default, so the choice
 * of app stays with its caller.
 */

import { writeFileSync } from 'node:fs';

import { attach } from '../cdp/session.mjs';

const PORT = process.env.OBSIDIAN_DEBUG_PORT ?? '9222';

/** Every variable the plugin's stylesheet consumes, plus the ones the harness needs. */
const VARIABLES = [
	'--background-primary',
	'--background-primary-alt',
	'--background-secondary',
	'--background-modifier-border',
	'--background-modifier-hover',
	'--background-modifier-active-hover',
	'--background-modifier-error',
	'--background-modifier-box-shadow',
	'--background-modifier-form-field',
	'--text-normal',
	'--text-muted',
	'--text-faint',
	'--text-accent',
	'--text-error',
	'--text-on-accent',
	'--interactive-accent',
	'--interactive-accent-hover',
	'--font-normal',
	'--font-ui-medium',
	'--font-ui-small',
	'--font-ui-smaller',
	'--font-smallest',
	'--font-medium',
	'--font-semibold',
	'--font-bold',
	'--font-monospace',
	'--size-2-1',
	'--size-2-2',
	'--size-2-3',
	'--size-4-1',
	'--size-4-2',
	'--size-4-3',
	'--size-4-4',
	'--size-4-6',
	'--size-4-8',
	'--radius-s',
	'--radius-m',
	'--radius-l',
	'--icon-xs',
	'--icon-s',
	'--layer-popover',
	'--file-line-width',
];

const COMMANDS = {
	async vars(session) {
		const read = await session.evaluate(
			`(() => {
				const style = getComputedStyle(document.body);
				const out = {};
				for (const name of ${JSON.stringify(VARIABLES)}) {
					out[name] = style.getPropertyValue(name).trim();
				}
				return { theme: document.body.className, vars: out };
			})()`,
		);
		const dark = read.theme.includes('theme-dark');
		const missing = Object.entries(read.vars).filter(([, v]) => v === '');
		console.log(`/* Read from Obsidian, theme: ${dark ? 'dark' : 'light'} */`);
		console.log(`body.theme-${dark ? 'dark' : 'light'} {`);
		for (const [name, value] of Object.entries(read.vars)) {
			if (value !== '') console.log(`\t${name}: ${value};`);
		}
		console.log('}');
		if (missing.length > 0) {
			console.log(
				`\n/* Not defined by this theme: ${missing.map(([n]) => n).join(', ')} */`,
			);
		}
		console.log(
			'\n/* Run again after switching the app theme to capture the other block. */',
		);
	},

	async settings(session) {
		const opened = await session.evaluate(
			`(() => {
				app.setting.open();
				app.setting.openTabById('sheetsmith');
				return app.setting.activeTab?.id ?? null;
			})()`,
		);
		console.log(
			opened === 'sheetsmith'
				? 'Plugin settings tab open.'
				: `Opened settings, active tab: ${opened ?? 'none'} (is the plugin enabled?)`,
		);
	},

	async shot(session, out = 'harness/obsidian.png') {
		const { data } = await session.send('Page.captureScreenshot', {
			format: 'png',
			captureBeyondViewport: false,
		});
		writeFileSync(out, Buffer.from(data, 'base64'));
		console.log(`Wrote ${out}`);
	},

	async eval(session, ...rest) {
		console.log(JSON.stringify(await session.evaluate(rest.join(' ')), null, 2));
	},
};

const [command, ...args] = process.argv.slice(2);
const run = COMMANDS[command ?? ''];
if (!run) {
	console.error(`Usage: node harness/inspect.mjs <${Object.keys(COMMANDS).join('|')}> [args]`);
	process.exit(1);
}

const session = await attach(PORT);
try {
	await run(session, ...args);
} finally {
	session.close();
}
