/*
 * Generate the harness's Obsidian chrome from the installed Obsidian.
 *
 * Obsidian ships its stylesheet inside a versioned asar in the user data
 * directory, so the real variable palette and the real settings-tab rules are
 * readable from disk. That beats approximating them by eye, which is where the
 * harness drifted: it was built against a pre-1.13 settings design and rendered
 * the layout editor in a frame Obsidian no longer uses.
 *
 * Output is `harness/obsidian.generated.css`, which `index.html` loads after
 * `theme.css` so it wins. It is **gitignored on purpose**: it is Obsidian's own
 * CSS, and this repository is public, so it is generated locally rather than
 * redistributed. Without it the harness falls back to the hand-written
 * approximation in `theme.css` and still works.
 *
 *   npm run harness:calibrate
 *
 * Re-run after an Obsidian update. `theme.css` documents which parts are
 * contract and which are chrome; this replaces the chrome with the real thing.
 */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Where Obsidian keeps the versioned app bundle it updates itself into. */
function dataDir() {
	if (process.platform === 'darwin') {
		return join(homedir(), 'Library', 'Application Support', 'obsidian');
	}
	if (process.platform === 'win32') {
		return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'obsidian');
	}
	return join(homedir(), '.config', 'obsidian');
}

/** The newest obsidian-<version>.asar, by version order rather than name order. */
function newestAsar(dir) {
	const found = readdirSync(dir)
		.filter((name) => /^obsidian-[\d.]+\.asar$/.test(name))
		.map((name) => ({
			name,
			parts: (name.match(/[\d]+/g) ?? []).map(Number),
		}))
		.sort((a, b) => {
			for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i++) {
				const diff = (b.parts[i] ?? 0) - (a.parts[i] ?? 0);
				if (diff !== 0) return diff;
			}
			return 0;
		});
	if (found.length === 0) throw new Error(`No obsidian-*.asar in ${dir}`);
	return join(dir, found[0].name);
}

/**
 * Read one file out of an asar.
 *
 * The header is four little-endian uint32s — a Chromium Pickle wrapping the
 * JSON directory — and the payload starts after it. The JSON begins at byte 16,
 * not 12: the pickle carries its own size *and* the string's.
 */
function readFromAsar(asarPath, name) {
	const buf = readFileSync(asarPath);
	const pickleSize = buf.readUInt32LE(4);
	const jsonLength = buf.readUInt32LE(12);
	const header = JSON.parse(buf.subarray(16, 16 + jsonLength).toString('utf8'));
	const entry = header.files[name];
	if (!entry) throw new Error(`${name} not found in ${asarPath}`);
	const start = 8 + pickleSize + Number(entry.offset);
	return buf.subarray(start, start + entry.size).toString('utf8');
}

/**
 * Global resets, taken whole.
 *
 * A category of its own rather than another CHROME entry, because a universal
 * selector is not settings chrome and the reason it has to come along is
 * different in kind. `* { box-sizing: border-box }` sits at the top level of
 * app.css and changes what every width and height in the app *means*; leaving
 * it out made the harness disagree with Obsidian by padding plus border at
 * every `height: 100%` — 18px on a card — which reads in a screenshot as a
 * component overflowing its grid cell.
 *
 * That is the worst possible failure for this harness to have. Reviewing
 * appearance here means reading the shots, so a false positive is not a
 * cosmetic problem: it invites a fix, with margins, for a collision that only
 * exists in the instrument. It masks the real thing just as well, since 18px of
 * phantom slack hides genuine overflow at the same sites.
 */
const RESET = /^(\*|:focus)$/;

/*
 * **`:focus { outline: none }` is the second reset, and it is a reset in exactly
 * the sense above: it changes what every control on every surface *means*.**
 * Obsidian turns the browser's default focus ring off globally and puts a ring
 * back only on its own control kinds, so any element this plugin makes focusable
 * that is not one of those — a `<code role="button">`, a bare `<div>` with a
 * `tabindex` — has no focus mark at all in the app while the harness drew the
 * browser's.
 *
 * That is the same direction of error as the missing `box-sizing`, and it is the
 * worse one to have: an instrument kinder than the thing it measures passes a
 * review on a real defect rather than inviting a fix for a phantom one. The
 * published-name inventory is how it was found — dozens of focusable chips whose
 * ring existed only here — and every future review of a non-native control would
 * have inherited it.
 */

/**
 * A bare element carrying one attribute selector, in either of CSS's spellings.
 *
 * `[type=text]`, `[type='text']` and `[type="text"]` are the same selector, and
 * Obsidian's own stylesheet uses two of the three — unquoted for the checkbox,
 * single-quoted for the text input, within a few thousand lines of each other.
 * Nothing warns when a hand-written pattern picks the wrong one: the entry simply
 * matches no rule, `calibrate` reports a smaller count than expected, and the
 * harness falls back to `theme.css` for that control while claiming to be
 * calibrated. That is the failure this file's `customProperties` comment already
 * calls the worst one available — an instrument claiming a fidelity it does not
 * have — so the spelling is not a thing to get right once.
 *
 * Anchored, and still refusing a class or an id after the bracket, which is what
 * keeps the app's own `button.mod-cta`-shaped scoped rules out. A pseudo-class or
 * a second attribute after it is wanted: `:disabled` and `:focus` are the same
 * control's states.
 */
function attribute(element, name, value) {
	return new RegExp(`^${element}\\[${name}=['"]?${value}['"]?\\](?![.#])`);
}

/** Rules whose *whole* body is wanted: Obsidian's real settings chrome. */
const CHROME = [
	/^\.setting-item/,
	/*
	 * **The wrappers Obsidian's declarative renderer puts around a row**, and
	 * `/^\.setting-item/` above does not reach them: every rule that matters here
	 * is spelled `.setting-group .setting-item…`, so it is anchored on the group
	 * and fell outside that pattern.
	 *
	 * Leaving them out is what let a settings tab converted to
	 * `getSettingDefinitions()` photograph byte-identically to the imperative one
	 * it replaced. The app renders definitions into
	 * `.setting-group > .setting-items`, and `.setting-group .setting-items`
	 * supplies one shared card while `.setting-group .setting-item` takes each
	 * row's own card, border, radius and `margin-bottom` away and puts `::before`
	 * hairlines between them instead. Four cards became one, in the app, and the
	 * harness went on drawing four — which is this file's own worst failure, an
	 * instrument claiming a fidelity it does not have.
	 *
	 * Unanchored past the prefix on purpose. The group's own search chrome, its
	 * `mod-list`/`mod-hotkeys` variants and the filter pills all come along; none
	 * of them matches anything this plugin draws, because nothing here sets those
	 * classes, and the alternative is an allowlist that has to be widened every
	 * time a reviewer wonders why a shot disagrees with the app.
	 */
	/^\.setting-group/,
	/^\.setting-editor/,
	/^\.clickable-icon/,
	/^\.vertical-tab-content/,
	/^\.checkbox-container/,
	// A bare checkbox, which Obsidian gives `appearance: none` and repaints from
	// `--checkbox-*`. Without it the harness showed the browser's own control —
	// a blue box in a purple form — so the editor's per-column flags were
	// reviewed against something the app never draws. Anchored, and refused a
	// class or an id after it, so the app's own `.metadata-input-checkbox` and
	// the gallery's scoped rules do not come with it.
	attribute('input', 'type', 'checkbox'),
	/^\.dropdown$/,
	/*
	 * **A bare `select`, which `.dropdown` above does *not* stand in for.** Obsidian
	 * paints the two together — `select, .combobox-button, .dropdown { … }` — so the
	 * base rule arrived here through the `.dropdown` half of that list and the
	 * control looked right. Every *state* rule spells the same list, and none of
	 * those was carried: `.dropdown:focus-visible` is not `.dropdown`, so an entry
	 * anchored with `$` matched the one rule where the class stands alone and missed
	 * `:focus-visible`, `:disabled` and the forced-colors border.
	 *
	 * What that cost is a whole finding rather than a shade of paint. The panel opens
	 * on an empty cell with **Changes** focused, which is the claim that path exists
	 * to make; the app draws that focus with `select:focus-visible`; nothing carried
	 * it, and `theme.css`'s fallback is inside `@layer harness-fallback`, which loses
	 * to *any* unlayered rule whatever the specificity — so the base rule alone was
	 * enough to suppress the fallback's focus ring as well. The shot showed a select
	 * with no focus mark on it, and the surface was reviewed as though focus never
	 * landed.
	 */
	/^select(?![.#\w-])/,
	/*
	 * A bare text input and a bare button, which the sheet's anchored panel leaves
	 * to the host on purpose — `.sheetsmith-panel-input` sets flex and a width and
	 * nothing else, and the three action buttons take the app's chrome whole
	 * (`docs/UI.md` §1). Without these the panel photographed **unpainted**: white
	 * boxes with black text on a dark panel, native grey buttons, and this wave's
	 * largest surface reviewed against something the app never draws.
	 *
	 * Anchored and refused a class or an id after them, on the checkbox entry's own
	 * argument, so the app's own `button.mod-cta` and its scoped input rules do not
	 * come along and outrank a plugin class they should lose to. What arrives is the
	 * bare element rule at (0,0,1), which is exactly what a plugin class beats in the
	 * app.
	 *
	 * **The text input goes through `attribute()`, and that is the whole finding.**
	 * Written as a literal `input[type=text]` it matched **nothing**: Obsidian spells
	 * that one selector quoted — `input[type='text']` — while it spells the checkbox
	 * unquoted, in the same stylesheet. So the entry above it worked, this one was
	 * dead, and the panel was re-photographed *still* unpainted while the diff said
	 * it had been fixed. An attribute selector's quotes are optional in CSS and
	 * Obsidian uses both spellings, so matching one of them by hand is a coin flip
	 * that has to come up right on every machine this is ever run on.
	 */
	attribute('input', 'type', 'text'),
	/^button(?![.#\w-])/,
	/^\.svg-icon/,
	/*
	 * The type-ahead popup the layout editor's formula fields open
	 * (`docs/features/formula-name-suggestions.md` §7). The plugin writes no rule
	 * for it at all — it takes the app's `.suggestion-*` chrome whole — so without
	 * this entry every shot of it is an unstyled column of divs, and the review is
	 * of the wrong thing.
	 *
	 * Unanchored past the prefix, on `/^\.setting-group/`'s own argument: the
	 * container, the list, an item, its `is-selected` state, `.suggestion-note`
	 * and the flair classes all come along, and none of them matches anything this
	 * plugin draws except inside that popup.
	 */
	/^\.suggestion/,
	/*
	 * The app's own context menu, which the layout editor's tree opens from each
	 * row's menu button (`docs/features/layout-editor-tree.md` §5). The plugin
	 * writes no rule for it, so the shot of an open menu is only a review of the
	 * app's menu if the app's rules come along: `.menu`, `.menu-item` with its
	 * `is-disabled` and `is-warning` states, `.menu-item-icon`, `.menu-item-title`
	 * and `.menu-separator`, all under one prefix.
	 */
	/^\.menu/,
	/*
	 * The app's modal, which the sheet's reset confirmation is
	 * (`docs/features/record-set-reset-scope.md`, `confirm=`). The plugin draws
	 * its list inside it and nothing else, so without these the confirmation would
	 * photograph as a bare paragraph at the foot of the page. The container, the
	 * box, its content and its title all come along under one prefix; the app's
	 * other modals' `mod-*` variants come too and match nothing drawn here.
	 */
	/^\.modal/,
	// The confirmation's destructive button, which `ConfirmModal` marks with
	// the class rather than `setDestructive` for 1.9. `button(?![.#\w-])` above
	// refuses a class after the element on purpose, so this one is named.
	/^button\.mod-warning/,
	// The workspace pane the layout editor is a view in. A settings tab and a
	// leaf are two different frames, and the editor now sits in the second: the
	// leaf's own box, its header, and the scrolling content area a view builds
	// into. Without these the pane would be reviewed with no frame at all.
	/^\.workspace-leaf-content/,
	/^\.view-header/,
	/^\.view-content/,
	/*
	 * **A bare control under a platform class**, which is where Obsidian keeps
	 * the rules that outrank a plugin's own on a phone or a tablet:
	 * `.is-tablet button:not(.clickable-icon)` sets a button's padding at
	 * (0,2,1), over every sheet button rule at (0,2,0) or lighter, and
	 * `.is-mobile input[type='text']` sets a field's width the same way
	 * (`docs/features/phone-input-width.md`). Inert here until something puts
	 * the class on `body`, which only a driven shot does (`platform=` in
	 * `shot.mjs`), so every other view is unchanged by carrying them.
	 *
	 * Anchored on the element and refused a class after it, on the bare
	 * button's own argument above: `.is-mobile button.mod-warning` and the
	 * app's other scoped platform rules stay out.
	 */
	/^\.is-(mobile|tablet|phone) (button|input|select|textarea)(?![.#\w-])/,
	/*
	 * **The app's phone modal**: its container's dialog width, near the whole
	 * screen, and its box and content padding. Without them a phone shot drew a
	 * modal at the desktop's `80vw`, 304px at a 380px viewport, where the app
	 * draws 356px, and the snapshots modal's take row was reviewed wrapping onto
	 * three lines the app never draws (`docs/features/character-snapshots.md`
	 * § The snapshots modal, Phone). Inert until a shot stages `platform=phone`,
	 * on the entry above's argument.
	 */
	/^\.is-phone \.modal/,
];

/**
 * Rules where only the custom properties are wanted, never the layout.
 *
 * The colour palette lives on bare `.theme-light` / `.theme-dark`, not on
 * `body.theme-*`: Obsidian sets the class on `body`, so both forms match at
 * runtime, and requiring the prefix here silently dropped every colour and left
 * the semantic variables pointing at an undefined `--color-base-00`.
 */
const PALETTE =
	/^(:root|body|\.theme-dark|\.theme-light|body\.theme-dark|body\.theme-light)$/;

/**
 * The platform classes' own variables, custom properties only, on `PALETTE`'s
 * argument. A tablet is `is-mobile is-tablet` on `body`, and `.is-mobile`
 * re-derives the type scale, the input height and the button chrome from the
 * device's text size — so a staged tablet carrying the platform's control rules
 * without these would be a desktop palette wearing a tablet's padding. Inert
 * until a driven shot sets the class (`platform=` in `shot.mjs`).
 */
const PLATFORM = /^\.is-(mobile|tablet|phone)(\.theme-(dark|light))?$/;

/**
 * Split a stylesheet into top-level rules.
 *
 * Deliberately crude: a real parser would be a dependency, and nearly everything
 * wanted here sits at the top level. An at-rule comes back as one rule whose
 * `selector` is the query and whose `body` is the CSS inside it, which is what
 * lets `insideMode` run this over that body a second time rather than teaching
 * the scanner to nest.
 */
function rules(source) {
	// Comments first: a `}` inside one desyncs the brace depth for the rest of
	// the file, which is how this produced rules with selectors like `input`
	// spliced out of the middle of a declaration block.
	const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
	const out = [];
	let depth = 0;
	let start = 0;
	/** The quote character of the string being scanned through, if any. */
	let quote = '';
	for (let i = 0; i < css.length; i++) {
		const ch = css[i];
		// A brace inside a string is data, not syntax — the same hazard as the
		// comments stripped above, and the same desync. Not what broke this file
		// (see customProperties, which is where the real cut was) but the stylesheet
		// is full of quoted data URLs and a `content: "}"` would be enough.
		if (quote !== '') {
			if (ch === '\\') i++;
			else if (ch === quote) quote = '';
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch === '{') {
			if (depth === 0) start = i;
			depth++;
		} else if (ch === '}') {
			depth--;
			if (depth === 0) {
				const head = css.slice(out.at(-1)?.end ?? 0, start);
				out.push({
					selector: head.trim(),
					body: css.slice(start + 1, i),
					end: i + 1,
				});
			}
			if (depth < 0) depth = 0;
		}
	}
	return out;
}

/**
 * The custom property declarations in a rule body.
 *
 * Split with a scanner rather than `/--x:[^;]+;/`, because **a semicolon inside a
 * quoted value is data**. Obsidian carries pdf.js's variables, one of which is
 * `url("data:image/svg+xml;charset=UTF-8,<svg …>")`, and stopping at the first
 * semicolon emitted `url("data:image/svg+xml;` — an unterminated string. A
 * browser handed that swallows every rule after it looking for the closing quote,
 * so the entire generated file was dead from its eleventh line.
 *
 * That failure is worth the scanner on its own: nothing reported it. The harness
 * loaded a calibration that did nothing, the hand-written fallback in theme.css
 * carried every colour, and the shots looked plausible — an instrument claiming a
 * fidelity it did not have, which is worse for a review than no calibration at
 * all.
 */
function customProperties(body) {
	const found = [];
	let quote = '';
	let start = 0;
	for (let i = 0; i < body.length; i++) {
		const ch = body[i];
		if (quote !== '') {
			if (ch === '\\') i++;
			else if (ch === quote) quote = '';
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			continue;
		}
		if (ch !== ';') continue;
		const declaration = body.slice(start, i).trim();
		start = i + 1;
		if (/^--[a-z0-9-]+\s*:/i.test(declaration)) found.push(`${declaration};`);
	}
	// A last declaration may carry no semicolon at all.
	const tail = body.slice(start).trim();
	if (/^--[a-z0-9-]+\s*:/i.test(tail)) found.push(`${tail};`);
	return found;
}

/**
 * The at-rules worth carrying, which is a much shorter list than "all of them".
 *
 * At-rules are otherwise skipped here on purpose — a crude scanner is the price
 * of having no CSS parser as a dependency — and that was fine while everything
 * wanted sat at the top level. It stopped being fine the first time a shot was
 * taken in one of these modes. Obsidian answers `forced-colors` for its own
 * toggle, giving the pill and its thumb a `ButtonBorder` outline and the enabled
 * state `SelectedItem`; without the block the harness drew a control painted with
 * nothing but `background-color`, which the system palette overwrites — so
 * `editor-forced-colors` showed **no toggle at all** beside its label, and every
 * boolean in the pane looked like a missing control the plugin would have to fix.
 * It has none to fix: this is the app's, and the app handles it.
 *
 * Deliberately only the modes a shot can actually be taken in — Chrome takes
 * `--force-high-contrast` and `--force-prefers-reduced-motion` on the command
 * line, and `shot.mjs` uses both. Width queries stay out: what Obsidian's own
 * narrow-settings CSS would do to a *leaf* is a question `docs/UI.md` §12 has a
 * row for, and answering it by quietly changing what the instrument draws would
 * settle it in the wrong place.
 */
const MODES = /\(\s*(forced-colors|prefers-reduced-motion)\s*:/;

/** The chrome rules inside one at-rule, or nothing if it is not a mode wanted. */
function insideMode(rule) {
	if (!MODES.test(rule.selector)) return [];
	return rules(rule.body)
		.filter((inner) =>
			inner.selector
				.split(',')
				.map((s) => s.trim())
				.some((s) => CHROME.some((re) => re.test(s))),
		)
		.map((inner) => `${inner.selector} {${inner.body}}`);
}

const asar = newestAsar(dataDir());
const version = asar.match(/obsidian-([\d.]+)\.asar/)?.[1] ?? 'unknown';
const css = readFromAsar(asar, 'app.css');

const lines = [
	'/*',
	' * GENERATED — do not edit, and do not commit.',
	` * Extracted from Obsidian ${version} by harness/calibrate.mjs.`,
	' *',
	' * Obsidian\'s own stylesheet, narrowed to the theme palette and the settings',
	' * chrome the layout editor sits in. Loaded after theme.css so it overrides the',
	' * hand-written approximation there.',
	' */',
	'',
];

let palettes = 0;
let chrome = 0;
let resets = 0;
let modes = 0;
for (const rule of rules(css)) {
	if (rule.selector === '') continue;
	if (rule.selector.startsWith('@')) {
		const inner = insideMode(rule);
		if (inner.length === 0) continue;
		lines.push(`${rule.selector} {`, ...inner, '}', '');
		modes++;
		continue;
	}
	const parts = rule.selector.split(',').map((s) => s.trim());
	if (parts.some((s) => RESET.test(s))) {
		lines.push(`${rule.selector} {${rule.body}}`, '');
		resets++;
		continue;
	}
	if (parts.some((s) => PALETTE.test(s) || PLATFORM.test(s))) {
		const props = customProperties(rule.body);
		if (props.length === 0) continue;
		lines.push(`${rule.selector} {`, ...props.map((p) => `\t${p}`), '}', '');
		palettes++;
		continue;
	}
	if (parts.some((s) => CHROME.some((re) => re.test(s)))) {
		lines.push(`${rule.selector} {${rule.body}}`, '');
		chrome++;
	}
}

const out = 'harness/obsidian.generated.css';
writeFileSync(out, lines.join('\n'));
console.log(
	`Wrote ${out} from Obsidian ${version}: ${palettes} palette blocks, ` +
		`${chrome} chrome rules, ${modes} mode blocks, ${resets} global resets.`,
);
