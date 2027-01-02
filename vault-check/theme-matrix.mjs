/*
 * The theme matrix: every vault check that takes a shot or reads a colour runs
 * in four combinations, Obsidian's default theme and ITS Theme, each light and
 * dark (`docs/features/vault-check.md` § The theme matrix).
 *
 * **ITS Theme joins the default because TTRPG players use it widely**, and a
 * rule that reads in the default theme can still fail in it: issue 6, the
 * dropdowns' unreadable options, was reported there first.
 *
 * **Nothing here writes to the vault.** A community theme is applied the way
 * the app loads one, without the step that persists it. `app.customCss.setTheme`
 * writes `cssTheme` into `.obsidian/appearance.json`; underneath it, the app
 * sets `customCss.theme` and calls `customCss.loadTheme()`, which reads the
 * theme's `theme.css` and puts it in the app's own theme `<style>` element.
 * This module does only the second half, read in the app's own code (1.15.1),
 * so the config file is never touched: `.obsidian/appearance.json` is in the
 * vault guard's manifest, which would name it if it were. The scheme is the
 * body's `theme-light` or `theme-dark` class, as the checks always swapped it,
 * and `css-change` is triggered after each switch as the app's own
 * `updateTheme` does, so a view that re-picks a colour on it (`pickTagText`) is
 * read as a reader would see it, with CSS transitions off across the switch as
 * the app's `changeTheme` has them (`switchExpression`).
 *
 * **The state the window had is put back in a `finally`**, whatever a
 * combination threw: the theme the app had loaded, then the scheme class.
 *
 * The enumeration, the names and the order of the steps are plain functions,
 * so `theme-matrix.test.mjs` holds them without the app.
 */

import { wait } from './drive.mjs';

/** The community theme the matrix adds to the default, as its folder in `.obsidian/themes/` names it. */
export const COMMUNITY_THEME = 'ITS Theme';

/**
 * The two themes, each by the slug a shot is named with and the name the app
 * loads it by: `''` is Obsidian's own, no community theme.
 */
export const THEMES = [
	{ slug: 'default', css: '' },
	{ slug: 'its', css: COMMUNITY_THEME },
];

/** The two schemes, as the body class names them. */
export const SCHEMES = ['light', 'dark'];

/** How long a switch is given to repaint before a combination is read. */
const REPAINT_MS = 300;

/**
 * How long a theme's fonts may take after that. Text is as wide as its font, so what is
 * read or pictured before one has come is not the theme's. One that never comes is said,
 * and the combination goes on with what a reader without it would see.
 */
const FONTS_MS = 3000;

/**
 * Every combination, theme by theme, so a theme's stylesheet is loaded once
 * for both its schemes. `name` is the combination's slug, `default-light` and
 * so on: what a shot's name ends in and what a log line names.
 */
export function combinations(themes = THEMES, schemes = SCHEMES) {
	return themes.flatMap((theme) =>
		schemes.map((scheme) => ({ theme: theme.slug, css: theme.css, scheme, name: `${theme.slug}-${scheme}` })),
	);
}

/** Two of the four, for a picture whose colors are held elsewhere: the default theme light and ITS Theme dark. */
export const TWO_THEMES = combinations().filter(({ css, scheme }) => (css === '') === (scheme === 'light'));

/** A shot's name in one combination: the check's own name, then the combination's. */
export const shotName = (base, combo) => `${base}-${combo.name}`;

/**
 * The switches a matrix makes, in order, one per combination. Each says the
 * theme and scheme it applies and whether the theme's stylesheet has to be
 * loaded for it, which it does only where it differs from the one before, so
 * a theme is read once for both its schemes.
 */
export function steps(found, combos) {
	const out = [];
	let loaded = found.css;
	for (const combo of combos) {
		out.push({ css: combo.css, scheme: combo.scheme, load: combo.css !== loaded, combo });
		loaded = combo.css;
	}
	return out;
}

/**
 * The switch that puts back what `found` was, after the matrix got as far as
 * `current`: the theme the last finished switch left loaded, or null where a
 * switch threw partway and nobody knows. The stylesheet is loaded again
 * unless it is certainly the one found.
 */
export const restoreStep = (found, current) => ({
	css: found.css,
	scheme: found.scheme,
	load: current !== found.css,
	combo: null,
});

/**
 * What the window has now: the theme the app has loaded (`''` for the
 * default), the scheme class (`'dark'`, `'light'`, or `'neither'` for a body
 * with no scheme class, which the restore puts back as it was), and the theme
 * its config names. The runner prints it at the start and the end of a run.
 */
export const readState = (ctx) =>
	ctx.evaluate(`({
		css: app.customCss.theme ?? '',
		scheme: document.body.hasClass('theme-dark') ? 'dark' : document.body.hasClass('theme-light') ? 'light' : 'neither',
		config: app.vault.getConfig('cssTheme') ?? '',
	})`);

/**
 * How long transitions stay off after a switch: the app's own `changeTheme`
 * turns them back on 200ms after it sets the theme.
 */
const TRANSITIONS_OFF_MS = 200;

/**
 * The page script that applies one step, in the app's own order.
 *
 * **CSS transitions are off across the switch because Obsidian's own switch
 * has them off** (`changeTheme`: `app.disableCssTransition()`, then
 * `enableCssTransition()` 200ms later), so a check reads the window as the
 * app's own switch leaves it. It is fidelity, not a fix for anything: a run
 * with transitions left on read the same as one with them off. So:
 * transitions off, the theme loaded where the step says so, the scheme class
 * set, `css-change`, the wait, transitions on, and only then is anything read.
 * Transitions are put back on in a `finally`, whatever threw.
 */
export function switchExpression(step) {
	return `(async () => {
		const css = app.customCss;
		const want = ${JSON.stringify(step.css)};
		if (want !== '' && !css.isThemeInstalled(want)) return { missing: true };
		if (typeof app.disableCssTransition !== 'function' || typeof app.enableCssTransition !== 'function') return { noTransitions: true };
		app.disableCssTransition();
		try {
			if (${step.load}) {
				css.theme = want;
				await css.loadTheme();
			}
			document.body.removeClass('theme-light', 'theme-dark');
			${step.scheme === 'neither' ? '' : `document.body.addClass(${JSON.stringify(`theme-${step.scheme}`)});`}
			app.workspace.trigger('css-change');
			await new Promise((resolve) => setTimeout(resolve, ${TRANSITIONS_OFF_MS}));
		} finally {
			app.enableCssTransition();
		}
		return {
			missing: false,
			theme: css.theme ?? '',
			styled: (css.styleEl?.textContent ?? '').length > 0,
			config: app.vault.getConfig('cssTheme') ?? '',
		};
	})()`;
}

/**
 * Apply one step in the app (`switchExpression`), and give it a moment to
 * repaint.
 *
 * Throws where a community theme is not installed, naming it, since the run
 * would otherwise read the default theme twice and call it the matrix; where
 * the app offers no way to turn transitions off; where the theme's stylesheet
 * did not land; or where the config names another theme than it did before,
 * which would mean the switch persisted.
 */
async function applyInApp(ctx, step, found) {
	const done = await ctx.evaluate(switchExpression(step));
	if (done.missing) {
		throw new Error(
			`The theme matrix needs "${step.css}" installed in the test vault's .obsidian/themes/, and it is not. ` +
				'Install it from Settings → Appearance → Themes, then switch back to the theme the vault had.',
		);
	}
	if (done.noTransitions) {
		throw new Error('The app has no disableCssTransition and enableCssTransition, so a switch cannot be made as its own is.');
	}
	if (done.theme !== step.css) throw new Error(`The theme matrix asked for "${step.css}" and the app has "${done.theme}".`);
	if (done.styled !== (step.css !== '')) {
		throw new Error(`The theme matrix applied "${step.css || 'default'}", and the theme stylesheet is ${done.styled ? 'not ' : ''}empty.`);
	}
	if (done.config !== found.config) {
		throw new Error(`The theme switch persisted: cssTheme reads "${done.config}", not "${found.config}".`);
	}
	await wait(REPAINT_MS);
	const have = await ctx.evaluate(`Promise.race([document.fonts.ready.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), ${FONTS_MS}))])`);
	if (!have) ctx.log(`the fonts of "${step.css || 'default'}" had not come after ${FONTS_MS / 1000}s`);
}

/**
 * Run `each(combo)` in every combination, and put the window back as it was.
 *
 * `combo` is `{ theme, css, scheme, name }` from `combinations`; name a shot
 * with `shotName(base, combo)`. The restore runs in a `finally`, so a
 * combination that throws still leaves the window as found, and the throw is
 * what the check reports. `apply` and `read` are the app's by default; a test
 * passes its own.
 */
export async function withThemeMatrix(ctx, each, { combos = combinations(), apply = applyInApp, read = readState } = {}) {
	const found = await read(ctx);
	let current = found.css;
	try {
		for (const step of steps(found, combos)) {
			current = null;
			await apply(ctx, step, found);
			current = step.css;
			await each(step.combo);
		}
	} finally {
		await apply(ctx, restoreStep(found, current), found);
	}
}
