/*
 * Screenshot the harness, so a review can look at the UI instead of reading CSS.
 *
 * Uses whatever Chrome is installed, headless. No browser dependency is added
 * to the project for this: the harness is a static page, and a screenshot of it
 * is not worth a hundred megabytes of node_modules.
 *
 *   node harness/shot.mjs                          # every default view
 *   node harness/shot.mjs surface=settings theme=dark width=620
 *   node harness/shot.mjs only=pool-ceiling- only=headline-narrow-   # named defaults
 *
 * Views are addressed by the harness's own query parameters, so anything
 * reachable by clicking is reachable by a shot. Output lands in harness/shots/,
 * which is gitignored.
 *
 * **Two capture paths.** A view is shot by `--screenshot` unless it needs
 * something only a *driven* browser can do, and then it is shot over the
 * DevTools Protocol (`cdp.mjs`, `shootDriven` below). A view is driven when it
 * names any of these, as a field on a default view or as an argument here:
 *
 *   size=380,1400                     # a frame under 500px wide: a true viewport
 *   media=prefers-contrast:more       # an emulated media feature; repeatable
 *   media=forced-colors:active
 *   hover=<selector>                  # a real pointer resting on the element
 *   hold=<selector>|<dx>,<dy>         # pressed there, moved by (dx, dy), held;
 *                                     # a touch under `platform=`, else the mouse
 *                                     # (a default view may ask for the mouse there)
 *   platform=tablet                   # Obsidian's tablet body classes, and touch
 *   platform=phone                    # the phone's, `is-mobile is-phone`, and touch
 *   frame=<selector>                  # the PNG clipped to that element, plus 16px
 *   pad=<px>                          # what a frame adds round the element
 *
 * A default view may also say `staged`, for a page that presses its way to a state:
 * it is driven, shot once the page says it got there, and **fails where the page says
 * it did not**. A budget cannot tell the two apart, and photographs whatever is there.
 *
 * and `flag=<chrome flag>` passes a launch flag on either path, so a custom view
 * can ask for `--force-high-contrast` as a default view does. The values are
 * read here and never reach the page; everything else is the harness's query.
 *
 * `platform=` is a body class the page cannot be asked for: the stub never
 * sets Obsidian's platform classes, so the driven path adds `is-mobile` and
 * `is-tablet` to `body` the moment it exists, before the harness's script
 * draws or presses anything, so a panel a `press=` opens is placed against
 * the tablet's own sizes; and with touch emulated so a
 * coarse pointer's rules answer as they do on the device. What the classes
 * reach is what `calibrate.mjs` carries under them — the platform's own
 * variables and its bare-control rules — so it is the app's tablet CSS, not a
 * device.
 *
 * `frame=` clips the capture to one element's box, wherever it sits on the
 * page, so a component deep in the sample sheet can be looked at without a
 * frame the sheet's whole height: the page is still laid out at the view's
 * `size`, so a frame shows the component at the width it has there.
 *
 * `--screenshot` cannot do any of the four: headless Chrome floors the viewport
 * at 500px whatever `--window-size` says (a narrower frame is a 500px render
 * cropped), `--force-prefers-contrast` renders a byte-identical PNG, and nothing
 * in the page can move the real pointer that `:hover` and a pointer capture
 * answer to.
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHROME, checkPlatform, launch, stagePlatform, wait } from './cdp.mjs';
import { TINT_COLOURS } from './tint-colours.mjs';

/**
 * Whether this file is being run, or imported for its view list. Imported, it
 * shoots nothing: `measure-lists.mjs` reads `DEFAULTS` so the widths it
 * measures are the widths these views stage, rather than a copy of them.
 *
 * Through `realpathSync`, because Node realpaths the entry module's
 * `import.meta.url` and leaves `argv[1]` as typed: run through a symlink — the
 * repository is symlinked into the test vault's plugins folder — the two
 * differed, and a run shot nothing and exited 0.
 */
const MAIN = process.argv[1] !== undefined && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;

if (MAIN && !CHROME) {
	console.error('No Chrome-family browser found. Install one, or open harness/index.html by hand.');
	process.exit(1);
}

const root = fileURLToPath(new URL('.', import.meta.url));
const page = `file://${root}index.html`;
const outDir = `${root}shots`;
if (MAIN) mkdirSync(outDir, { recursive: true });

/**
 * The views worth having by default: both themes, both surfaces, and narrow.
 *
 * The sheet frames are 2500 tall because the sample sheet is about 2400, and a
 * default view that crops most of it is a default view that hides findings. They
 * were 900 while the sheet still fitted, and stayed 900 after it stopped — so the
 * tab set, and then the flag row below it, were only ever looked at through a
 * one-off `size=` on the command line. Raise this when the sample sheet grows
 * again; the number is the sheet's height and nothing else. Last raised when the
 * row of Image frames was added to the sample, at which point it measured 3442.
 *
 * **All three sheet frames are one number in three places and go stale together.**
 * `sheet-narrow` and `sheet-large-text` were left behind when this one was raised
 * for the Image row, and each then cropped the feature it was supposed to show.
 * Measure all three when the sample grows: load the harness through the view's own
 * query and read **`document.body.scrollHeight`**, never
 * `document.scrollingElement.scrollHeight` — the paragraph below says why, and
 * this line said the wrong one of the two for long enough to mislead somebody who
 * read it. Last raised when the modifier
 * tables gained a `Worn` column and a row, at which point the default measured
 * 3810, the narrow one 7000 and the large-text one 3800 — which is why only two of
 * the three moved.
 *
 * **And the third one's measurement was wrong, which is worth recording because it
 * is the failure mode this comment exists to prevent.** Re-measured at the view's
 * own width *and its own text size*, `sheet-large-text` is 4716 and not 3800 — the
 * 3800 was the sheet at the default text size, so the one view whose whole subject
 * is a larger text size was measured without it. `sheet-narrow` has the same trap
 * with `&width=`. Measure each view **through its own query**, not at its own
 * width; `document.body.scrollHeight` is the steadier number, because
 * `scrollingElement.scrollHeight` returns the greater of the content and the
 * viewport and so agrees with any frame big enough.
 *
 * **And all three moved again for a reason that is not the sample growing.**
 * `harness:calibrate` never carried Obsidian's `input[type='text']` rule — the
 * entry meant to match it was spelled unquoted and matched nothing — so every text
 * field on a sheet was photographed at its padding's height instead of the app's
 * `--input-height: 30px`. There are 110 of them on the sample sheet, and putting
 * the app's own rule back added about 500px to it: 3810 to **4312** here, 7020 to
 * **7613** narrow, and 4760 to **4965** at `text=24`. Nothing in the plugin
 * changed. The instrument had been drawing a shorter sheet than Obsidian does
 * since before this feature, and every frame in this file was measured against it.
 *
 * **Raised again for the Record sets**, which add a three-row band under the
 * modifier tables and a one-row empty list under that: 4340 to **4700** here,
 * 7640 to **8240** narrow, and 5000 to **5500** at `text=24`. Measured through
 * each view's own query, as this comment asks — the narrow one is the widest
 * jump, because at one column the lists stack rather than sitting side by side.
 *
 * **Raised again for the six-up "Ability checks" group** (`docs/SPEC.md` §4.3),
 * an outer Group of six inner Groups under the Rituals block: 4700 to **5200**
 * here, 8700 to **10050** narrow — 8240 to 8700 was a separate fix for a
 * staleness this addition did not cause — and 5500 to **6050** at `text=24`.
 * The narrow jump is again the widest, for the reason above squared: six pairs
 * collapse from two-per-row to one-per-row, and each pair's own Card and Table
 * stack rather than sitting side by side.
 *
 * **Raised again for the two Passports and the proficiency card that reads one**
 * (`docs/features/passport.md`): measured 5371 here against the 5200 this was set
 * to, 10725 narrow against 10050, 6332 at `text=24` against 6050 and 6020 at
 * `&width=520` against 6000 — **all four over the frame**, so every one of those
 * views was cropping. 5200 to **5600** here, 10050 to **11000** narrow, 6050 to
 * **6600** at `text=24` and 6000 to **6300** at 520, each measured through its own
 * query as this comment asks. The narrow jump is the widest for the usual reason
 * one step further: a stacked passport is a name, a landscape picture and a wrapped
 * line of fields where a placed one is a square beside three words.
 *
 * **Raised once more for the one- and two-column Passports** the design wave
 * asked for (`docs/UI.md` §11 wants 1, 2 and 3 columns and no sample had the
 * first two): 5531 here against 5600, 11216 narrow against 11000 — over again —
 * 6568 at `text=24` against 6600 and 6180 at 520 against 6300. Two of the four
 * had under 70px left, which is not headroom. 5600 to **5800**, 11000 to
 * **11500**, 6600 to **6800**, 6300 to **6400**.
 *
 * **And once more for the six-field wrap sample** the owner's tag reading asked
 * for: 11554 narrow against 11500 and 6399 at 520 against 6400 — one over and one
 * with a single pixel left. 11500 to **11800**, 6400 to **6600**. The other two
 * were unchanged at 5531 and 6568, because the sample sits beside the narrow pair
 * on a row that already existed.
 *
 * **Measure with the harness *built*, which is the trap this pass fell into
 * first.** `harness:shot` renders `index.html` and does not build it, so a first
 * round of these numbers was taken against the previous bundle and every one of
 * them came out about 250px short — a shot of the sheet before this feature,
 * looking exactly like a finished measurement. `node harness/build.mjs` first.
 *
 * **What these numbers do not fix is `EDITOR_FRAME` and its siblings**, which
 * measure 12105 at 1500 against the 8600 they are set to. That staleness is not
 * this addition's — three more tree rows is a few hundred pixels, not 3500 — and
 * raising it here would be repairing somebody else's instrument inside a diff
 * about a component. Measured and recorded rather than fixed, which is what this
 * comment keeps asking for.
 *
 * **Raised again for the Roster fixture** (two rosters, one six-band wide and
 * one three-band narrow, beside the six-up "Ability checks" group): measured
 * 6342 here against the 5800 this was set to, 13077 narrow against 11800, 7182
 * at 520 against 6600 and 7884 at `text=24` against 6800 — **all four over the
 * frame**, on the exact trap this comment's own opening paragraph names, and
 * the exact one a Roster addition was always going to fall into: two new
 * components on the sheet and all three siblings went stale together, not
 * only the default. Each measured through its own query, harness built first.
 * 5800 to **6400**, 11800 to **13200**, 6600 to **7300**, 6800 to **8000**.
 *
 * **Raised again for the fit rows** (`docs/features/picture-fit-and-suggest.md`):
 * a Cover and a Stretch Image beside a Passport in cover, one full-width row at
 * the default, plus a Passport in stretch on its own row under that — four
 * placements over two rows at the default, six separate one-column rows
 * narrow. Measured twice as the second row was added; final numbers: 6667 here
 * against the 6400 this was set to, 14195 at 380 against 13200, 7636 at 520
 * against 7300, 8437 at `text=24` against 8000 — all four over, each measured
 * through its own query with the harness built first. 6400 to **6700**, 13200
 * to **14300**, 7300 to **7700**, 8000 to **8500**.
 *
 * **And over again, one feature later, which is why this paragraph keeps
 * growing rather than being replaced.** Two Track cards were added to
 * `samples.ts` and every full-sheet frame went stale in the same pass:
 * measured `document.body.scrollHeight` of **7137** here against 6700,
 * 15213 at 380 against 14700, 8449 at 520 against 7850, 9009 at
 * `text=24` against 8500. What that cost is the part worth recording: the
 * new cards were the *last* two on the sheet, so they fell outside every
 * standard capture, and a real defect in them — a run collapsed to 0.58px
 * at a 520px container — was invisible to the whole run and findable only
 * by shooting an explicit frame. **A frame that is too short does not look
 * wrong**, which is what makes this the one number here that has to be
 * re-measured whenever `samples.ts` gains a row. 6700 to **7200**, 14700
 * to **15500**, 7850 to **8600**, 8500 to **9100**.
 *
 * The 380 number is the one that had to be taken twice. 15300 was measured
 * against the tree *before* the run-floor fix below, and once a narrow card
 * wrapped differently the content came to 15295 — five pixels of headroom,
 * which is a frame that fits today and clips on the next row anybody adds. So
 * it is 15500, and the lesson is the order: **measure after the CSS settles,
 * not before.**
 * **Raised again for the granted-segment runs**
 * (`docs/features/modifier-granted-track-segments.md`), which add one full grid
 * row of Tracks under the modifier tables. Measured after the CSS settled, as
 * the paragraph above asks: 7133 against 7200, 8967 against 9100 and 15431
 * against 15500 — all three still fitting, and all three inside 135px of their
 * frame, which is the state this comment's own history says goes stale on the
 * next addition. 7200 to **7500**, 9100 to **9300**, 15500 to **15800**.
 *
 * **And again in the same wave**, when a design review asked for the states the
 * first pass had left unphotographed: five Track cards over two grid rows rather
 * than two over one. 7500 to **7800**, 9300 to **9600**, 15800 to **16100**.
 *
 * **Both of those raises were justified by a number that could not have detected
 * staleness, and the paragraph above had already said so.** They were taken from
 * `document.scrollingElement.scrollHeight`, which returns the greater of the
 * content and the viewport — so at a frame of 7500 it reported 7413, at 7800 it
 * reported 7713, and it would have reported "87px of headroom" against any frame
 * whatsoever. The instruction at the top of this comment said to read exactly that
 * property, which is the whole of how it happened: the correction was written down
 * and the instruction was not updated to match it. Both are fixed now.
 *
 * Re-measured honestly, through each view's own query and off `document.body`:
 * **7117** here, **8912** at `text=24`, **15709** at `&width=380` (the heading row
 * a modified Track grows costs about 12px in each). So the frames
 * stand — the narrow one genuinely needed the first raise, since 15500 was 174px
 * *under* today's content — but the slack is now 695, 699 and 426 rather than the
 * tight margin this file usually runs. **Measure before raising again rather than
 * following the pattern**, because two of these three did not need the second
 * raise at all.
 *
 * **Raised again for the conditioned Record sets**
 * (`docs/features/conditional-field-visibility.md`): two grid rows of them at the
 * foot of the sheet. Measured off `document.body` through each view's own query,
 * harness built first: **7886** here against 7800, **17048** at `&width=380`
 * against 16600, **9028** at 520 against 8600 and **9931** at `text=24` against
 * 9600 — all four over, so the new lists were the ones cropped. 7800 to
 * **8100**, 16600 to **17300**, 8600 to **9300**, 9600 to **10200**.
 *
 * **Raised again for the scoped reset** (`docs/features/record-set-reset-scope.md`):
 * `rest_features` and its pool take rows 84–86 (now 86–88) at the foot of the sheet. Measured
 * off `document.body` over the DevTools Protocol, harness built first, through
 * each view's own query and window — and HEAD measured by the same script first,
 * which reproduced the four numbers above to the pixel, so the instrument is the
 * one those were taken with. **8122** here against 8100, **17433** at `&width=380`
 * against 17300, **9264** at 520 against 9300 and **10281** at `text=24` against
 * 10200: three over, and the 520 one inside by 36px. 8100 to **8500**, 17300 to
 * **17800**, 9300 to **9600**, 10200 to **10600**.
 *
 * **Raised again when the Passport row stopped sitting under the six-up group**:
 * `cacbe54` moved the group down two rows and left Passport and Playbook over its
 * foot, so they and everything below them moved two rows down. Measured off
 * `document.body` over the DevTools Protocol, harness built first, through each
 * view's own query: **8423** here against 8500, **9625** at 520 against 9600 and
 * **10629** at `text=24` against 10600, two over and this one inside by 77px.
 * `&width=380` is one column, where rows place nothing, and it measured
 * **18338** both before and after the move, against 18300: already over by a
 * stale 38px this pass did not cause. 8500 to **8800**, 9600 to **9900**, 10600
 * to **10900**, 18300 to **18600**.
 *
 * **Re-measured, not raised, for Reservoir** (`docs/features/pool-headline-narrow-fit.md`),
 * a Pool in row 49, which the six-field Passport already spans, so the sheet
 * gains no grid row but the row grows by what a Pool is taller than the
 * Passport's share. Off `document.body`, harness built first, through each
 * view's own query: **8562** here against 8800, **9551** at 520 against 9900,
 * **10701** at `text=24` against 10900, **18611** at `&width=380` against
 * `sheet-narrow`'s 18900, and **18782** at a true 380 against
 * `sheet-viewport-380`'s 19000. All inside; the last two by under 300px.
 */
const SHEET_FRAME = '1400,8800';

/**
 * The snapshots modal's states (`harness/snapshot-pane.ts`'s
 * `SNAPSHOT_MODAL_STATES`), each shot four ways: light and dark at a laptop's
 * 1000 by 700, and light and dark at a true 380px phone viewport. The phone's
 * height is 800 so the many-snapshot timeline still scrolls under the top bar.
 */
const SNAPSHOT_MODAL_SHOTS = [
	'empty',
	'one',
	'many',
	'long',
	'focus',
	'create',
	'writing',
	'error',
	'deleted',
	'deleted-last',
	'from-snapshot',
	'delete',
].flatMap((state) => {
	const name = state === 'delete' ? 'delete-standin' : state;
	const query = (theme) => `surface=snapshot&theme=${theme}&modal=${state}&bar=off`;
	const hover = state === 'focus' ? { hover: '.sheetsmith-snapshots-row:first-child' } : {};
	return [
		{ name: `snapshot-modal-${name}-light`, query: query('light'), size: '1000,700', ...hover },
		{ name: `snapshot-modal-${name}-dark`, query: query('dark'), size: '1000,700', ...hover },
		{ name: `snapshot-modal-${name}-phone-light`, query: query('light'), size: '380,800', platform: 'phone' },
		{ name: `snapshot-modal-${name}-phone-dark`, query: query('dark'), size: '380,800', platform: 'phone' },
	];
});

/**
 * Picking from a compendium (`docs/features/compendium.md`, **Held by the
 * harness**), through `harness/compendium-pane.ts`: each state in light and dark,
 * at a desktop frame and at a phone's. An editor view is framed to its panel and
 * its page is as tall as its form, on `editor-phone-skills`' terms.
 */
const COMPENDIUM_SHOTS = [
	...['picker', 'preview', 'several', 'empty', 'nothing', 'problems', 'missing'].map((view) => ({
		name: view === 'picker' ? 'compendium-picker' : `compendium-picker-${view}`,
		view,
		desktop: '1000,800',
		phone: '380,800',
	})),
	{ name: 'compendium-picker-safe', view: 'safe', desktop: '1000,1100', phone: '380,1300' },
	{ name: 'compendium-picker-again', view: 'again', desktop: '1000,900', phone: '380,900' },
	{ name: 'sheet-record-set-compendium', view: 'sheet', desktop: '1000,1520', phone: '380,1720' },
	{ name: 'sheet-record-set-compendium-missing', view: 'sheet-missing', desktop: '1000,1520', phone: '380,1720' },
	{ name: 'editor-switch-warning', view: 'switch', desktop: '1400,900', phone: '380,800' },
	...['layout', 'layout-problems', 'list', 'list-problems', 'list-kind', 'list-no-system', 'list-fill', 'list-added'].map((view) => ({
		name: `editor-compendium-${view}`,
		view,
		desktop: '1400,3200',
		phone: '380,7000',
		frame: '.sheetsmith-editor-panel',
	})),
].flatMap(({ name, view, desktop, phone, frame }) =>
	['light', 'dark'].flatMap((theme) => {
		const query = `surface=compendium&theme=${theme}&view=${view}&bar=off`;
		const framed = frame === undefined ? {} : { frame };
		return [
			{ name: `${name}-${theme}`, query, size: desktop, ...framed },
			{ name: `${name}-phone-${theme}`, query, size: phone, platform: 'phone', ...framed },
		];
	}),
).concat(
	// The keyboard on a ticked row, a desktop state: the app's own ring on a
	// checkbox is a shadow, and forced colors draws none.
	['light', 'dark', 'forced-colors'].map((palette) => ({
		name: `compendium-picker-focused-${palette}`,
		query: `surface=compendium&theme=${palette === 'dark' ? 'dark' : 'light'}&view=focused&bar=off`,
		size: '1000,800',
		...(palette === 'forced-colors' ? { flags: ['--force-high-contrast'] } : {}),
	})),
	// The warning is told by its icon and words there, since every color is one.
	{
		name: 'compendium-picker-again-forced-colors',
		query: 'surface=compendium&theme=light&view=again&bar=off',
		size: '1000,900',
		flags: ['--force-high-contrast'],
	},
);

/**
 * The compendium editor (`docs/features/compendium-entry-editor.md` and
 * `docs/features/compendium-editor-layout.md`, **Held by the harness**), through
 * `harness/compendium-editor-pane.ts`: each state in light and dark, with the kinds
 * beside the rest and at a phone's width with one of the three.
 */
const COMPENDIUM_EDITOR_SHOTS = [
	{ view: 'kinds', phone: '380,700' },
	{ view: 'table', desktop: '1200,700', phone: '380,800' },
	{ view: 'only-replaced', desktop: '1200,700', phone: '380,900' },
	{ view: 'no-entries', desktop: '1200,600', phone: '380,700' },
	{ view: 'no-kinds', desktop: '1200,600', phone: '380,600' },
	{ view: 'none-match', desktop: '1200,600', phone: '380,700' },
	{ view: 'filters', desktop: '1200,700', phone: '380,1100' },
	{ view: 'unsaved', desktop: '1200,700', phone: '380,800' },
	{ view: 'columns', desktop: '1200,700', phone: '380,900' },
	{ view: 'twenty', desktop: '1200,618' },
	{ view: 'sorted', desktop: '1200,700', phone: '380,800' },
	{ view: 'many', desktop: '1200,700', phone: '380,800' },
	{ view: 'entry', desktop: '1200,1100', phone: '380,1300' },
	{ view: 'read-end', phone: '380,800' },
	{ view: 'read', desktop: '1200,700', phone: '380,800' },
	{ view: 'read-homebrew', desktop: '1200,700', phone: '380,800' },
	{ view: 'read-safe', desktop: '1200,1200', phone: '380,1400' },
	{ view: 'entry-safe', desktop: '1200,1700', phone: '380,2200' },
	{ view: 'modifiers', desktop: '1200,1850', phone: '380,3000' },
	{ view: 'breaks', desktop: '1200,1100', phone: '380,1300' },
	{ view: 'conflict', desktop: '1200,1200', phone: '380,1500' },
	{ view: 'gone', desktop: '1200,1100', phone: '380,1300' },
	{ view: 'refused', desktop: '1200,900', phone: '380,900' },
	{ view: 'empty', desktop: '1200,600', phone: '380,600' },
	{ view: 'game', desktop: '1200,1000', phone: '380,1200' },
	{ view: 'game-read', desktop: '1200,800', phone: '380,1000' },
	{ view: 'new', desktop: '1200,1100', phone: '380,1200' },
	{ view: 'kind', desktop: '1200,1500', phone: '380,1900' },
	{ view: 'kind-read', desktop: '1200,900', phone: '380,1200' },
	{ view: 'kind-next', desktop: '1200,1100', phone: '380,1500' },
	{ view: 'kind-add', desktop: '1200,1300', phone: '380,1700' },
	// A new kind in a game that is read-only.
	{ view: 'kind-new', desktop: '1200,700', phone: '380,900' },
	// The same, as its save leaves it: all of it the user's, and the game still read-only.
	{ view: 'kind-saved', desktop: '1200,900', phone: '380,1200' },
	{ view: 'kind-mine', desktop: '1200,1700', phone: '380,2700' },
	{ view: 'new-game', desktop: '1200,600', phone: '380,700' },
	// A file selected in the file explorer (`docs/features/compendium-file-type.md`, **Q2**).
	{ view: 'file-broken', desktop: '1200,700', phone: '380,700' },
	{ view: 'file-outside', desktop: '1200,700', phone: '380,700' },
	{ view: 'book', desktop: '1200,600', phone: '380,700' },
	{ view: 'file-left-out', desktop: '1200,700', phone: '380,700' },
	{ view: 'file-copy', desktop: '1200,700', phone: '380,700' },
	{ view: 'copies', desktop: '1200,800', phone: '380,1000' },
	// An import (`docs/features/compendium-import.md`), named for itself.
	{ view: 'import-start', desktop: '1200,600', phone: '380,600' },
	{ view: 'import-new', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-lists', desktop: '1200,600', phone: '380,700' },
	{ view: 'import-refused', desktop: '1200,600', phone: '380,700' },
	{ view: 'import-update', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-name', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-differs', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-unfit', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-edition', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-new-fields', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-done', desktop: '1200,900', phone: '380,1100' },
	{ view: 'import-end', phone: '380,360' },
	{ view: 'import-ask', desktop: '1200,900', phone: '380,900' },
	{ view: 'import-missing', desktop: '1200,1500', phone: '380,2100' },
	{ view: 'import-updated', desktop: '1200,900', phone: '380,1100' },
].flatMap(({ view, desktop, phone }) =>
	['light', 'dark'].flatMap((theme) => {
		const query = `surface=compendium-editor&theme=${theme}&view=${view}&bar=off`;
		const name = view.startsWith('import-') ? `compendium-${view}` : `compendium-editor-${view}`;
		return [
			...(desktop === undefined ? [] : [{ name: `${name}-${theme}`, query, size: desktop }]),
			...(phone === undefined ? [] : [{ name: `${name}-phone-${theme}`, query, size: phone, platform: 'phone' }]),
		];
	}),
).concat(
	['light', 'dark', 'forced-colors'].map((palette) => ({
		name: `compendium-editor-focused-${palette}`,
		query: `surface=compendium-editor&theme=${palette === 'dark' ? 'dark' : 'light'}&view=focused&bar=off`,
		size: '1200,900',
		...(palette === 'forced-colors' ? { flags: ['--force-high-contrast'] } : {}),
	})),
	// The open kind and the sorted heading, each told by more than its color.
	{
		name: 'compendium-editor-table-forced-colors',
		query: `surface=compendium-editor&theme=light&view=table&bar=off&focus=${encodeURIComponent('[data-key="sort /name"]')}`,
		size: '1200,700',
		flags: ['--force-high-contrast'],
	},
	// **Unsaved** is a disclosure among rows that are buttons, and reads as one of them.
	{
		name: 'compendium-editor-unsaved-forced-colors',
		query: 'surface=compendium-editor&theme=light&view=unsaved&bar=off',
		size: '1200,700',
		flags: ['--force-high-contrast'],
	},
	// **Problems** open, a disclosure as **Unsaved** is, with what is wrong as text under it.
	{
		name: 'compendium-editor-copies-forced-colors',
		query: 'surface=compendium-editor&theme=light&view=copies&bar=off',
		size: '1200,800',
		flags: ['--force-high-contrast'],
	},
	// Each width the columns change at, where none may scroll sideways.
	[480, 720, 1000, 1400].map((width) => ({
		name: `compendium-editor-columns-${width}`,
		query: 'surface=compendium-editor&theme=light&view=columns&bar=off',
		size: `${width},700`,
	})),
	// As tall as a phone, so that what stays in sight over a scroll is seen to.
	['twenty', 'many', 'entry-end', 'read-end'].map((view) => ({
		name: `compendium-editor-${view}-phone-large-short`,
		query: `surface=compendium-editor&theme=light&view=${view}&bar=off&scale=1.5`,
		size: '380,760',
		platform: 'phone',
	})),
	// A phone set to text half as large again, where nothing may be cut or scroll
	// sideways. `text=` would not do: this tab reads only the app's `--font-ui-*`.
	['kinds', 'entry', 'table', 'modifiers', 'refused', 'game', 'kind', 'kind-add', 'kind-mine', 'import-update', 'import-new', 'import-updated'].map((view) => ({
		name: `compendium-${view.startsWith('import-') ? '' : 'editor-'}${view}-phone-large`,
		query: `surface=compendium-editor&theme=light&view=${view}&bar=off&scale=1.5`,
		size: view === 'kind-mine' ? '380,3900' : view === 'modifiers' ? '380,4600' : view === 'kind' || view === 'kind-add' ? '380,2800' : '380,2600',
		platform: 'phone',
	})),
).map((view) => ({ ...view, staged: true }));

/**
 * The `pinned-add` state at a 520px container with its wide Table scrolled to one
 * end; the caller appends `left` or `right`. `:has()` picks the one table with a
 * text column, which is the wide one.
 */
const WIDE =
	'surface=sheet&theme=dark&state=pinned-add&width=520&scrollx=.sheetsmith-table-wrapper:has(.sheetsmith-table-has-text)%7C';

/**
 * The editor pane's frame, tall because the tree is the whole layout.
 *
 * The pane lists every component the layout holds, one settings row each, under
 * a schematic of the grid — so it is about as tall as the sheet is and for the
 * same reason. Same rule as SHEET_FRAME above: the number is the pane's height
 * and nothing else. Raise it when the harness layout grows — **or when the pane
 * grows a region**, which is how it last went stale: drawing the grid a nested
 * selection sits on added a second schematic to the left column and pushed the
 * add row out of the frame, silently, in the shot that is supposed to show it.
 */
/*
 * Re-measured with the Modifiers list in the pane: 6650 at 1500 through
 * `open=weapons`, against the 5000 this was set to, so `editor-light`,
 * `editor-dark` and `editor-forced-colors` were each cutting about 1650px off the
 * bottom of the tree — the column this frame's own comment says it is tall for.
 * Stale before this feature rather than by it; found by measuring, which is the
 * instruction above.
 *
 * Re-measured again after the calibration fix SHEET_FRAME's comment describes,
 * which grows the pane for the same reason and by about the same proportion:
 * 7372 at 1500 through `open=weapons`, 7766 stacked and 8018 at 380.
 *
 * **Re-measured a third time with sample values on**, and the number is 8500 at
 * 1500 through `open=weapons` — so this was cutting about 1100px off the tree.
 * Only about 180 of that is the preview: the pane measures 8290 through
 * `samples=off`, which is the canvas this file was photographing before the
 * feature existed. The rest went stale earlier and nothing said so, which is
 * exactly what this comment keeps being rewritten about — the instrument is only
 * as good as the last time somebody measured it (`docs/UI.md` §11).
 */
/*
 * **Re-measured a fourth time for the tree's nesting**
 * (`docs/features/layout-editor-tree.md`), and the number is not the tree's:
 * the leaf ends at **16629** at 1500 through `open=weapons`, byte for byte the
 * same on the tree before that feature and after it, since the nested wrappers
 * change no row's height and the two controls a row lost did not set it. So
 * this frame was cutting about 8000px — the whole bottom half of the tree,
 * every container in it included — off every editor shot, and had been since
 * some earlier addition to `samples.ts` nobody measured the pane for. Found
 * because the tree shots exist to show the tree whole. 8600 to **16800**, off
 * `.workspace-leaf`'s own bottom rather than `document.body`, which reports
 * the taller of the page and the window and so cannot see staleness at all.
 */
const EDITOR_FRAME = '1500,16800';

/*
 * **The three paste views grow the tree, so they get a frame of their own**
 * (`docs/features/component-copy-paste.md`, Look criteria). Measured off the
 * last row that is not page background, at 1500: the same-layout paste of
 * `Proficiencies` ends at **17744**, the cross-layout Track at 16829 — already
 * past `EDITOR_FRAME` — and the refused paste at 16704. 18000 leaves the others'
 * margin, and its bottom row is page background where 16800's was inside the
 * leaf. A frame of their own rather than a taller `EDITOR_FRAME`, because
 * raising that would re-shoot every editor view taller for three that grew.
 */
const PASTE_FRAME = '1500,18000';

/**
 * The presses that open the panel on the sample's *mixed* row, and then its typed
 * part's own fields.
 *
 * One spelling, because there are now six views behind it and each was carrying its
 * own copy of the same URL-encoded selector — `docs/PATTERNS.md` §1 extracts at
 * three. The row is named by the one thing only a mixed row's `title` says, and the
 * line by `data-sheetsmith-part`, so neither can be moved by a fixture growing a row
 * or a part above it.
 */
const OPEN_MIXED_GLYPH =
	"press=.sheetsmith-table-modifier-button%5Btitle*%3D'item%20%2B1%20%28changes%20nothing%29'%5D";
/** One press on the cycle sheet's only Stealth ring. */
const CYCLE_PRESS =
	"press=%5Bdata-sheetsmith-component%3D'skills'%5D%20.sheetsmith-level-ring";
const OPEN_MIXED_FORM = `${OPEN_MIXED_GLYPH}&press=.sheetsmith-panel-line%5Bdata-sheetsmith-part%3D'typed'%5D`;

/**
 * The `Bear charm` row's glyph, and then its one line.
 *
 * Named by the count in its accessible name, which is the one thing only a row
 * whose modifier moves several values says — a fixture growing a row above it
 * cannot move that, where an `:nth-child` would. `*=` rather than `=` because the
 * count is the stable half and the label before it is the column's, which
 * `hideHeading` leaves the shot unable to assert.
 */
const OPEN_MULTI_FORM =
	"press=.sheetsmith-table-modifier-button%5Baria-label*%3D'0%20applying%2C%202%20changing%20nothing'%5D&press=.sheetsmith-panel-line";


/*
 * A Track that lets the character add rows, and the three states only a press
 * reaches (`docs/features/character-added-track-rows.md`).
 *
 * Registered rather than shot by hand, which is this file's own standard and
 * the thing this feature shipped without: the modifier form has six views and
 * a Track's **Add** form had none, so its panel, its refusals and its armed
 * row were reviewed by whoever remembered to open them. A state nothing
 * registers is a state the next full run silently stops covering.
 *
 * The triggers are named by `aria-label`, which is the one string on them that
 * says which card they belong to, so a fixture growing a card above cannot
 * move them.
 */
const TRACK_ADD_TRIGGER =
	"press=%5Baria-label%3D'Add%20to%20Open%20hit%20dice'%5D";
const TRACK_REMOVE_TRIGGER =
	"press=%5Baria-label%3D'Remove%20from%20Open%20hit%20dice'%5D";
/** The Languages table's cell, the one sample whose Table level is a select. */
const TABLE_SELECT = ".sheetsmith-cell:has([aria-label='Common Fluency'])";
/**
 * Under the grid's 8px gap, so the card beside it, whose border sits 8px from
 * the cell's edge, stays out of the frame: at the default 16 its right border
 * was a stray line down the left of every shot.
 */
const TABLE_SELECT_PAD = 6;

export const DEFAULTS = [
	{ name: 'sheet-light', query: 'surface=sheet&theme=light', size: SHEET_FRAME },
	{ name: 'sheet-dark', query: 'surface=sheet&theme=dark', size: SHEET_FRAME },
	{
		// A second, roomier width for the alignment a container's design rests on:
		// a card inside a group lining up column for column with a card outside
		// it. Added when the default 1400 could not show it at all — every
		// four-column group stacked there, under a threshold since corrected — and
		// kept because tracks of 148px are easier to check by eye than 106px ones.
		name: 'sheet-wide',
		query: 'surface=sheet&theme=light',
		size: '1900,1100',
	},
	{
		// 6600 because the one-column sheet measures about 6500 — it was 6280 until
		// the second sizing pair added a seventh Image frame, which in this reflow
		// is another full-width block and about 230px of it, leaving roughly 100px
		// of slack here where there used to be 320. **Measure before adding the
		// next sample rather than after**, because this frame is now the tightest
		// of the three. It was 4200 before that — so
		// every look criterion ever settled "at 380" was settled against a
		// picture holding part of the sheet. **This is the second time this
		// number went stale, and the second time it hid a whole feature:** it
		// was 1400 while the sheet was 4100 and cropped the dropdown row, and
		// 4200 while the sheet was 6280, which cut three of the four Rich text
		// blocks and every Image frame. Same rule as SHEET_FRAME above — the
		// number is the sheet's height in this reflow and nothing else — and the
		// same instruction: raise it when the sample sheet grows.
		//
		// **Measure it rather than guessing.** Eyeballing a shot is what let it
		// go stale twice, because a cropped shot looks like a finished sheet. In
		// a browser on the harness page: `document.body.scrollHeight`, through
		// this view's own query rather than merely at its width. **Not
		// `document.scrollingElement.scrollHeight`**, which returns the greater of
		// the content and the viewport and so reports whatever frame it is given
		// — this line named that one and somebody raised all three frames on it.
		// A test cannot hold it — that needs a real browser, and this file opens
		// with the reason it does not drive one.
		//
		// Found stale and fixed to 8700 in a separate pass just before this one
		// (it was cropping Rituals and everything below it, for reasons this
		// change had nothing to do with). Raised again here, to 10050, for the
		// "Ability checks" six-up (`docs/SPEC.md` §4.3): at one column its six
		// pairs stack one-per-row rather than two, which is the widest jump of
		// the three frames this addition touches.
		//
		// Raised again with SHEET_FRAME for the Roster fixture: measured 13077
		// against 11800. Roster's own narrow reflow is the reason this jump is
		// again the widest of the three — a wide roster's band head wraps its
		// name, value and reading onto their own lines at one column, on top
		// of every row underneath it stacking the same way Table's already do.
		//
		// Raised again with SHEET_FRAME for the fit rows: measured 14195 against
		// 13200 — the widest jump of the three again, since four placements that
		// sit in two rows at the default each become a full-width row of their own
		// at one column.
		//
		// Raised again for the multiclass list field (`docs/features/
		// passport-field-lists.md`): measured 14529 against 14300, 229 over. At
		// the default and at `text=24` the new Passport sits beside a *taller*
		// one already in its row band and adds nothing to either frame, which is
		// the one reflow that is not true of: at one column it becomes a
		// full-width row of its own, the same shape every addition to this frame
		// has taken. 14300 to **14700**.
		//
		// Raised again for the Overfull block (`docs/features/
		// track-stored-value-past-shortened-run.md`): seven cards at the foot of
		// the sheet, each a full-width row at one column, and the last of them the
		// wrapping sample this view exists to show. Measured 16326 against 16100,
		// so that sample was the one cropped. 16100 to **16600**.
		//
		// Raised again with SHEET_FRAME for the conditioned Record sets: measured
		// 17048 against 16600. 16600 to **17300**.
		//
		// Raised again with SHEET_FRAME for the scoped reset: measured 17433
		// against 17300. 17300 to **17800**.
		//
		// Raised again for the three Pools whose ceiling a modifier moved
		// (`docs/features/pool-ceiling-modifier-door.md`), and alone of the four
		// this time: two share Rituals' row and the third the six-field
		// Passport's, so at the default, at 520 and at `text=24` they add only what
		// a pool is taller than the component beside it (8193,
		// 9343 and 10302, all inside their frames by more than 250px),
		// while at one column each is a full-width row of its own. Measured
		// 17893 against 17800, so the last cards on the sheet were the ones
		// cropped. 17800 to **18300**.
		//
		// Found over at 18338 by the pass that moved the Passport row, which
		// does not reach this view (SHEET_FRAME's note). 18300 to **18600**.
		//
		// Raised again for the Languages table, a Table select beside the cards
		// roster: free columns at every other width, a full-width row of its own
		// here. Measured 18575 against 18600, 25px of headroom. 18600 to
		// **18900**.
		name: 'sheet-narrow',
		query: 'surface=sheet&theme=dark&width=380',
		size: '520,18900',
	},
	{
		/*
		 * **A true 380px viewport**, which `sheet-narrow` is not: that one is a
		 * 380 *container* in a 520 window, because `--screenshot` floors the
		 * viewport at 500. A frame under 500 wide is driven (`driven` below), so
		 * this is the first sheet shot whose `innerWidth` is the phone's, and the
		 * first where a rule sized against the viewport — `100vw`, a media query,
		 * the anchored panel's cap — sees the number the frame says.
		 *
		 * No `&width=`: the stage fills the viewport, as a pane fills a phone.
		 * Measured off `document.body` at this viewport, harness built first:
		 * **18459**; **18632** once the Languages table joined the sample.
		 */
		name: 'sheet-viewport-380',
		query: 'surface=sheet&theme=dark',
		size: '380,19000',
	},
	{
		/*
		 * **A tablet**: Obsidian's `is-mobile is-tablet` on `body` and touch
		 * emulated, at an 820px portrait viewport, so the app's tablet CSS that
		 * `calibrate.mjs` carries applies — the platform's variables and
		 * `.is-tablet button:not(.clickable-icon)`'s padding, at (0,2,1), which
		 * outranked every sheet button rule until they were doubled (the foot of
		 * `src/styles/sheet.css`). Every glyph button, ring and tab is the thing
		 * to look at. Needs a calibrated harness: without
		 * `obsidian.generated.css` the classes reach nothing and this is a
		 * desktop sheet at 820. Measured off `document.body` through this
		 * view's own staging, harness built first: **10596**.
		 */
		name: 'sheet-tablet',
		query: 'surface=sheet&theme=light',
		size: '820,11000',
		platform: 'tablet',
	},
	{
		/*
		 * **The anchored panel on a tablet**: the modifier form open on a mixed
		 * row, as `sheet-modifier-form-light` opens it, framed to the panel.
		 * What to look at is the two kinds of button side by side: the list
		 * lines and **Add**, whose padding is the plugin's and doubled past the
		 * tablet rule, and **Save** and **Remove**, which take the app's chrome
		 * whole and so its tablet padding, `var(--size-4-1) var(--size-4-5)`.
		 * At the tablet's 44px inputs the form outgrows the panel's cap, so the
		 * body is scrolled to **Save**, which brings **Remove** with it.
		 */
		name: 'sheet-tablet-panel',
		query: `surface=sheet&theme=light&${OPEN_MIXED_FORM}&scroll=.sheetsmith-panel-save`,
		size: '820,11000',
		platform: 'tablet',
		frame: '.sheetsmith-panel',
	},
	{
		/*
		 * **A Table's level drawn as a select**, framed: the Languages table, the
		 * one sample staging a cell's menu, sits some 6800px down the default
		 * sheet, where every full-sheet frame shows it at a twentieth of its
		 * size. What to look at is `docs/UI.md` §9's one chevron inside the
		 * select's own field, at its end, clear of the longest option's text.
		 * Named by a select's accessible name, which only this table carries.
		 */
		name: 'sheet-table-select',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		frame: TABLE_SELECT,
		pad: TABLE_SELECT_PAD,
	},
	{
		name: 'sheet-table-select-dark',
		query: 'surface=sheet&theme=dark',
		size: SHEET_FRAME,
		frame: TABLE_SELECT,
		pad: TABLE_SELECT_PAD,
	},
	{
		// The chevron is two borders, which forced colors repaints, where the
		// app's own `.dropdown` chevron is invisible there (`docs/BACKLOG.md` § UI).
		name: 'sheet-table-select-forced-colors',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		frame: TABLE_SELECT,
		pad: TABLE_SELECT_PAD,
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **A 520px container, which is a different question from a 520px
		 * viewport** — and the one a design review had to generate for itself
		 * before it could rule on a look criterion that names the number.
		 *
		 * `sheet-narrow` is `width=380`, which is *below* the sheet's own 480px
		 * collapse: at one column every component has the whole pane and a summary
		 * line has room, so 380 is not the harsher case. At 520 the sheet has **not**
		 * collapsed, so a list placed five columns wide gets about 190px and its
		 * line has to break — which is where a Record set's own reflow lives and
		 * where Table's columns compete for a width they do not have.
		 *
		 * A 620px window rather than a 620px container: `&width=` is the harness's
		 * own container width and the window only has to be wide enough not to
		 * clip it, which is also why this one cleared the 500px floor `--screenshot`
		 * imposed when it was added. A frame under 500 wide is now a true viewport
		 * (`driven` below; `sheet-viewport-380`), so the window is a choice here.
		 */
		// Raised to 6000 for the "Ability checks" six-up: at 520 the sheet has
		// not collapsed, so the outer group's six pairs still sit two-per-row —
		// the same shape as the wide view, only narrower — and the added rows
		// push the sheet about 700px taller. Raised again to 6300 for the two
		// Passports: measured 6020 against the 6000 it was set to, which is 20px
		// over and therefore cropping.
		//
		// Raised again with SHEET_FRAME for the Roster fixture: measured 7182
		// against 6600.
		//
		// Raised again with SHEET_FRAME for the fit rows: measured 7636 against
		// 7300 — at 520 the sheet has not collapsed, so the four new placements
		// still sit in two rows and the jump is the smallest of the three.
		//
		// Raised again for the multiclass list field: measured 7725 against
		// 7700, 25 over. Unlike the other two frames this one does move: at
		// 520 the new Passport's own face is already under its 400px stacking
		// threshold, so it stacks picture-over-text in the row it shares with
		// the fit row's own stacked Passport, and the row grows to hold both.
		// 7700 to **7850**.
		//
		// Raised again with SHEET_FRAME for the conditioned Record sets: measured
		// 9028 against 8600. 8600 to **9300**.
		//
		// Raised again with SHEET_FRAME for the scoped reset: measured 9264
		// against 9300 — inside, by 36px, which is a frame that clips on the next
		// row anybody adds. 9300 to **9600**.
		//
		// Raised again with SHEET_FRAME for the moved Passport row: measured 9625
		// against 9600. 9600 to **9900**.
		name: 'sheet-list-narrow',
		query: 'surface=sheet&theme=light&width=520',
		size: '620,9900',
	},
	{
		// UI.md §5 puts the card's headline number in `em` rather than pixels
		// so it follows the sheet's own size, and until this entry existed
		// nothing had ever rendered a sheet at any size but the default: the
		// claim was argued in a comment and never once looked at. 24px is half
		// again the harness's 16px default. It stands for a theme or snippet that
		// sets the sheet's size, not for the vault's text-size setting, which
		// reaches no `em` on a sheet (UI.md §5). What it shows is truncation that grew, a
		// hierarchy that reordered, and controls that collided. See
		// `reference/legibility.md` §4. Taller frame because everything on the
		// sheet gets taller with it: 4500 against a measured 4201, where 3000
		// cut the whole Image row and most of the prose. It went stale in the
		// same pass as `sheet-narrow` and for the same reason — SHEET_FRAME was
		// raised for the wide views and these two were missed, which is the
		// argument for measuring all three together whenever the sample grows.
		name: 'sheet-large-text',
		query: 'surface=sheet&theme=light&text=24',
		// 4760 against a measured 4716, which is 216 more than the 4500 this was set
		// to: see SHEET_FRAME's note above — the earlier figure was taken without
		// `text=24`, so the view existing to show a larger text size had its frame
		// measured at the smaller one and cropped the bottom 204px of the sheet.
		//
		// Raised again with SHEET_FRAME for the "Ability checks" six-up, measured
		// through `text=24` rather than assumed from the default-size delta.
		//
		// Raised again with SHEET_FRAME for the Roster fixture: measured 7884
		// against 6800.
		//
		// Raised again with SHEET_FRAME for the fit rows: measured 8437 against
		// 8000, through `text=24` as this comment asks.
		//
		// Raised again with SHEET_FRAME for the conditioned Record sets: measured
		// 9931 against 9600. 9600 to **10200**.
		//
		// Raised again with SHEET_FRAME for the scoped reset: measured 10281
		// against 10200. 10200 to **10600**.
		//
		// Raised again with SHEET_FRAME for the moved Passport row: measured
		// 10629 against 10600. 10600 to **10900**.
		size: '1400,10900',
	},
	{
		/*
		 * **A record whose every body field is hidden, opened**
		 * (`docs/features/conditional-field-visibility.md`): Darkvision holds no
		 * rest, so its `Save DC` is hidden and the body block with it, and the prose
		 * takes the first row with no empty step above it. The first Darkvision in
		 * the tree is the headed `recharging` list's; the press opens it and the
		 * scroll brings it into its own list's scrollport, since it is the third
		 * record in a box showing two.
		 */
		name: 'sheet-recharging-open',
		query: "surface=sheet&theme=light&press=%5Baria-label%3D'Open%20Darkvision'%5D&scroll=%5Baria-label%3D'Close%20Darkvision'%5D",
		size: SHEET_FRAME,
	},
	{
		name: 'sheet-recharging-open-dark',
		query: "surface=sheet&theme=dark&press=%5Baria-label%3D'Open%20Darkvision'%5D&scroll=%5Baria-label%3D'Close%20Darkvision'%5D",
		size: SHEET_FRAME,
	},
	/*
	 * **What a trigger's confirmation says it will reset**
	 * (`docs/features/record-set-reset-scope.md`). `confirm=` plans the trigger
	 * over the sample sheet through the view's own `planTrigger` and opens the
	 * real `ConfirmModal`, so the lines are the ones a reader is shown: `Rest
	 * features — Uses 3 of 6` beside the sheet's other Short rest components in their
	 * existing words, and `Focus points`' refusal of a condition it cannot check.
	 *
	 * **A window-sized frame rather than `SHEET_FRAME`**, because the modal is
	 * fixed to the viewport and centred in it: at 8100 tall it would sit four
	 * thousand pixels down a mostly irrelevant sheet. 1000 is the height of a
	 * laptop window, which is where a reader meets it.
	 */
	{
		name: 'sheet-reset-confirm',
		query: 'surface=sheet&theme=light&confirm=Short%20rest',
		size: '1400,1000',
	},
	{
		name: 'sheet-reset-confirm-dark',
		query: 'surface=sheet&theme=dark&confirm=Short%20rest',
		size: '1400,1000',
	},
	{
		// The wider rest: `Recharges == 1 || Recharges == 2 || Recharges == 4`, so
		// `Uses 4 of 6`, and `Recharging features, unheaded` as a bare label.
		name: 'sheet-reset-confirm-long',
		query: 'surface=sheet&theme=light&confirm=Long%20rest',
		size: '1400,1000',
	},
	{
		// The rename trap: the Short rest condition reads `Recharge`, so the list
		// says it will not reset, naming every feature and the unknown name — the
		// longest line this modal draws, and the one whose wrap is the review.
		name: 'sheet-reset-confirm-broken',
		query: 'surface=sheet&theme=light&state=broken&confirm=Short%20rest',
		size: '1400,1000',
	},
	{
		// The same list at a phone's width. **A 520px window, not a `width=380`
		// query**: the modal sizes against the viewport rather than the harness's
		// own container, so the query in this window would photograph a 520px
		// modal and call it 380. Chosen while `--screenshot` floored the viewport at 500; a frame
		// under 500 is now a true viewport (the driven path, `driven` below).
		name: 'sheet-reset-confirm-narrow',
		query: 'surface=sheet&theme=light&confirm=Short%20rest',
		size: '520,1000',
	},
	{
		// And the broken state at that width, because its lines are the longest
		// the modal draws and so the ones whose wrap is the review.
		name: 'sheet-reset-confirm-narrow-broken',
		query: 'surface=sheet&theme=light&state=broken&confirm=Short%20rest',
		size: '520,1000',
	},
	{
		// The first view to photograph a focus ring at all. A still cannot press
		// Tab, so `&focus=` was added to the harness for this (see harness.ts),
		// and the sheet's rule is `:focus` rather than `:focus-visible`, so what
		// this shows is exactly what a tab press shows. The dropdown card,
		// because a native `<select>` is the one control here that arrives with
		// a focus treatment of its own: if the view scope ever lost, Obsidian's
		// ring would sit beside the card's and nothing else would report it.
		name: 'sheet-focus',
		query: 'surface=sheet&theme=light&focus=.sheetsmith-card-select',
		size: SHEET_FRAME,
	},
	{
		/*
		 * The focus ring on a control whose whole face is a glyph.
		 *
		 * **It moved onto the thing being focused**, which is the correction the
		 * control kind bought. The cell used to stack a transparent `<select>` over
		 * the glyph, so the ring had to be drawn on the *box* around an invisible
		 * half; the cell is a `<button>` now, so the ring is on the button. Still an
		 * `outline`, because that is the one mark that survives forced-colors mode
		 * where a `box-shadow` is discarded. Worth photographing for the reason
		 * `sheet-focus` exists: a ring nobody photographs is a ring that regresses
		 * quietly, and this control resets `box-shadow` — where Obsidian's own ring
		 * lives — to strip the app's button chrome.
		 *
		 * Light rather than dark, matching `sheet-focus`, so the two rings are
		 * comparable side by side.
		 */
		name: 'sheet-modifier-focus',
		query: 'surface=sheet&theme=light&focus=.sheetsmith-table-modifier-button',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The first sheet shot in forced colors, for any component.**
		 * `editor-forced-colors` has existed since the pane found that its selected
		 * tree row had no mark at all in this mode; the sheet had none, so every
		 * `forced-colors` rule on it — the card's border, the table's, the dotted
		 * mark on a modified number — was reasoned about and never rendered.
		 *
		 * The modifier column is what makes it a default view rather than a one-off.
		 * It is the first control on a sheet whose *entire* state is a glyph, and
		 * this mode is where a colour channel goes: forced colors repaints the page
		 * in one system palette, so `zap` and `zap-off` both paint the same colour
		 * and the distinction survives on shape alone. That is the strongest
		 * evidence the glyph *pair* was the right call rather than one glyph with two
		 * strengths, and it belongs in the repository instead of in a reviewer's
		 * scratch directory.
		 *
		 * **And a multi-mark run's dividers in all three states**, on the
		 * Quartered card beside Clocks: a wholly lit segment, one lit for a mark of
		 * four, and an unlit one. The unlit one is the case the dividers were
		 * redrawn for — as a fill this mode repainted them `Canvas`, so an unlit
		 * segment lost its count of targets left — and before that card no run on
		 * the sheet had one, which is what this row's fix waited on.
		 *
		 * `theme=light`, which forced colors overrides anyway — the flag decides the
		 * palette, so naming a theme here only says which one the page asked for.
		 */
		name: 'sheet-forced-colors',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **The first view at `prefers-contrast: more`, for any component.** The
		 * sheet carries several of these blocks — the card's border, the
		 * abbreviation, the unresolved glyph, a dropdown's chevron, a record
		 * group's outline — and none had been rendered: Chrome's
		 * `--force-prefers-contrast` flag draws a byte-identical PNG, so the
		 * feature is emulated over the DevTools Protocol instead (`media` below,
		 * which makes this a driven view).
		 *
		 * Both palettes, because what the blocks do is strengthen a muted mark, and
		 * the page a muted mark fades against is the other half of the question.
		 */
		name: 'sheet-contrast-more',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-contrast-more-dark',
		query: 'surface=sheet&theme=dark',
		size: SHEET_FRAME,
		media: { 'prefers-contrast': 'more' },
	},
	{
		/*
		 * The modifier breakdown, which is what a press reveals and so what no
		 * still could reach until `&press=` existed (see harness.ts).
		 *
		 * The armour class card rather than an ability score, and for two reasons.
		 * Its breakdown draws on *two* modifier tables, which is the only state in
		 * which a contributor line carries its component's label — so this is the
		 * qualified form, and the unqualified one is on the STR card a row above,
		 * unpressed, in every other sheet shot. And it sits low enough on the page
		 * that the bubble *used to* clear the harness bar — which stopped being true
		 * the moment the breakdown grew: the bubble is fixed to the viewport, and at
		 * nine contributors it opens at y=76 under a bar whose bottom is 85, slicing
		 * the first contributor's ascenders and taking the bubble's own top border
		 * out of frame. **So this shot passes `&bar=off`**, which drops chrome the
		 * app does not have; there is no lower card with two sources to press
		 * instead, and lengthening the frame cannot help a surface positioned against
		 * the viewport.
		 *
		 * What to look at: whether the lines read as a list — one visual line per
		 * contributor, and the total separated from them by a blank one. Both are
		 * answers to what this shot caught twice. At `max-width: 20em`, a cap
		 * chosen when this bubble only ever held a formula, a two-contributor
		 * breakdown rendered as six wrapped lines with nothing saying where a
		 * contributor began; a hanging indent then made exactly one line flush,
		 * because `text-indent` addresses the first line of a block and a newline
		 * under `pre-wrap` starts no block. The cap is the fix, and `shared.css`
		 * carries the measurement it was set from. So a wrapped contributor line
		 * here is a regression, not a cosmetic quibble.
		 */
		name: 'sheet-breakdown',
		query:
			'surface=sheet&theme=light&bar=off&press=.sheetsmith-card-single .sheetsmith-card-derived.sheetsmith-modified',
		size: SHEET_FRAME,
	},
	{
		// The same door on a table cell, where the payload is *joined*: the cell
		// has carried a second door onto its own formula since computed columns
		// shipped, so a modified cell shows the formula, a blank line, the
		// contributors and the total in one bubble rather than growing a second
		// control. Dark, so the one surface that stacks two payloads is
		// photographed in both themes across these two views.
		name: 'sheet-breakdown-cell',
		query:
			'surface=sheet&theme=dark&press=.sheetsmith-table-value.sheetsmith-modified',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The third door onto one builder, and the first on a control whose own
		 * press is taken.** A Card opens its breakdown from the number and a
		 * computed cell from the cell; a Track cannot, because a press on the run
		 * sets the value — so the affordance is a glyph button beside the card's
		 * name, and this is the only view in which it is open.
		 *
		 * It is also the only way this surface can be looked at at all. The
		 * content was reachable before it, through the run's `title` and its
		 * `.sheetsmith-sr-only` twin, and neither appears in a screenshot — a
		 * native tooltip is the host's and a twin is 1px of clipped text. So the
		 * bubble here is the whole of what a sighted reader ever sees of it.
		 *
		 * What to look at: that the mark reads beside an uppercase name a rank
		 * quieter than it, that it measures the same as the two picker glyphs
		 * under the runs, and that the bubble's lines read as a list the way
		 * `sheet-breakdown`'s do. The glyph is `info` and deliberately not the
		 * `zap` a modifier cell draws — that one opens a control that edits and
		 * this opens an account that does not (`docs/UI.md` §9).
		 */
		name: 'sheet-breakdown-track',
		query:
			"surface=sheet&theme=light&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Endurance'%5D",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The fourth door onto one builder, and the first in a corner**
		 * (`docs/features/pool-ceiling-modifier-door.md`). A Pool's numeral has no
		 * press of its own, so the breakdown opens from a glyph button — Track's
		 * door — but a Pool is centred like a Card, so it sits in the note mark's
		 * corner rather than in a heading row that would push the label off centre.
		 *
		 * What to look at: the dotted rule under the raised ceiling and nothing
		 * else under the reading, the label still centred over it, and the bubble
		 * listing the talisman. The lowered Ward beside it is dotted again; the
		 * typed Rolled HP, beside the six-field Passport further down, draws nothing.
		 */
		name: 'sheet-breakdown-pool',
		query:
			"surface=sheet&theme=light&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Stamina%20reserve'%5D",
		size: SHEET_FRAME,
	},
	{
		// The same, in forced colors, because this is a *fourth* figure on a
		// component that already draws three — a plain square, a granted ring and
		// a blocked slash — and the mode that strips every fill is where a fourth
		// one would collide with the other three if it were going to. It is a
		// circle where those are rounded squares, on the label's row rather than
		// in the run, and at a smaller size: three ways of not being one of them.
		name: 'sheet-breakdown-track-forced-colors',
		query:
			"surface=sheet&theme=light&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Endurance'%5D",
		size: SHEET_FRAME,
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **The same door in the dark theme**, which this surface had never been
		 * seen in on a Track: the bubble is the host's own popover chrome and the
		 * bolt is `--text-muted`, and both are palette-dependent.
		 */
		name: 'sheet-breakdown-track-dark',
		query:
			"surface=sheet&theme=dark&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Endurance'%5D",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **Anchored at the right edge of the grid**, which is the case a
		 * viewport clamp exists for. Unmade sits at columns 9 to 12, so its bolt
		 * is within a bubble's width of the pane's edge — the arithmetic says it
		 * fits at 1400 and `docs/UI.md` §11 is precisely the rule that arithmetic
		 * does not settle where a picture can. It is also the `?` card, so this
		 * is the one view holding the sentence the popover now carries.
		 */
		name: 'sheet-breakdown-track-right',
		query:
			"surface=sheet&theme=light&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Unmade'%5D",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **And at 380px of container**, where a bubble anchored near the edge has
		 * the least room to be clamped into and the lines wrap hardest. The
		 * narrowest true viewport a still can hold is 520 (`docs/BACKLOG.md`), so
		 * this is the floor rather than a phone.
		 */
		name: 'sheet-breakdown-track-narrow',
		query:
			"surface=sheet&theme=dark&width=380&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Endurance'%5D",
		size: '520,16100',
	},
	{
		/*
		 * **The form, which is the one surface of this feature a still cannot
		 * otherwise reach**: it is behind a press, and `docs/UI.md` §11 is the
		 * standing argument against reviewing a surface by reading its code.
		 *
		 * **Two presses, in order**, which is why `&press=` now takes several. The
		 * first opens the panel on the *mixed* row — a name and an effect typed on
		 * the row, in one cell — and the second opens the typed part's own six
		 * fields. One press would photograph the list and none of the form.
		 *
		 * **Selected by state, never by position.** The row is named by the one thing
		 * only a *mixed* row's `title` says — a suppressed line with `(changes
		 * nothing)` appended, which is the several-part summary form — and the line by
		 * `data-sheetsmith-part`, so neither selector can be moved by a fixture
		 * growing a row or a part above it. An `:nth-child` here has already gone
		 * quietly wrong once in this repository.
		 *
		 * What is in the frame: the list with a `zap-off` line and its reason under
		 * it, the `zap` line for the typed part, the six labelled fields, the promote
		 * row and **Remove**. The panel is this plugin's own surface rather than
		 * Obsidian's, so — unlike the menu it replaces — it is fully reviewable
		 * without `harness:calibrate` having been run.
		 *
		 * **The same state in both themes**, on `sheet-light` / `sheet-dark`'s own
		 * arrangement rather than the menu round's two different rows: the surface is
		 * the plugin's now, so what a reviewer checks is its own palette in each
		 * theme rather than whether borrowed chrome and the words inside it read
		 * together.
		 */
		name: 'sheet-modifier-form-light',
		query:
			`surface=sheet&theme=light&${OPEN_MIXED_FORM}`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * The same row and the same disclosure in the dark palette. **Taller than
		 * `SHEET_FRAME` on purpose**: the panel is the largest surface this plugin
		 * draws on a sheet — six fields plus a list plus a promote row — and at the
		 * standard height it ran past the bottom of the page, so the shot evidenced
		 * the list and quietly did not evidence the fields. The app clamps and the
		 * harness has no such logic and should not grow one to make a screenshot
		 * work, so the page is taller instead.
		 */
		name: 'sheet-modifier-form-dark',
		query:
			`surface=sheet&theme=dark&${OPEN_MIXED_FORM}`,
		size: '1400,4200',
	},
	{
		/*
		 * **The panel as a first press leaves it**, which neither form shot above
		 * reaches: both press twice, so what a reader actually sees when they press a
		 * glyph — the list, and nothing open — was unphotographed.
		 *
		 * It is also the only view of the list at its own length: two lines, a reason
		 * under the first, the heading that says a line answers a press, and
		 * `+ Add a modifier` under them. What to look at is whether a line reads as
		 * pressable, which is the question the heading now answers in words because
		 * nothing in the line's own paint does.
		 */
		name: 'sheet-modifier-form-closed',
		query:
			`surface=sheet&theme=light&bar=off&${OPEN_MIXED_GLYPH}`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The empty-cell path, which is first use and the case the design argues
		 * hardest for**: press the faint `plus` and the panel opens with
		 * `This row applies no modifier.` and one part *already open*, `Changes`
		 * focused — one opening where the menu round needed two. Nothing photographed
		 * it, so the claim was reviewable only by reading the code.
		 *
		 * The `Chalk` row, which is the sample's blank one, and the `plus` is the only
		 * mark in its cell.
		 */
		name: 'sheet-modifier-form-empty',
		query:
			"surface=sheet&theme=light&bar=off&press=.sheetsmith-table-modifier-button%5Baria-label%3D'Chalk%20Modifiers'%5D",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **A named part open**, which is the most common configuration on a shared
		 * layout and had never been rendered: `Modifier` showing a definition, the
		 * four fields below it read-only, the line saying where they are edited, and
		 * **no promote row** — a part that already names a definition has nothing to
		 * promote.
		 *
		 * Dark, because the read-only treatment is a contrast question and dark is
		 * where a quieted control has least room; the pair measures 7.0:1 light and
		 * 5.83:1 dark, so what this shot is for is whether it *reads* as read-only
		 * rather than as broken.
		 */
		name: 'sheet-modifier-form-named',
		query:
			"surface=sheet&theme=dark&bar=off&press=.sheetsmith-table-modifier-button%5Btitle%3D'Armour%20class%20%E2%80%94%20sets%20to%2018'%5D&press=.sheetsmith-panel-line",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **A part naming a modifier that moves two values**, which is three strings
		 * no other view can reach (`docs/features/multi-change-definitions.md`): the
		 * line's indented continuation under one name, each change's own second line,
		 * and — once the line is open — the fields block's `changes 2 values`
		 * sentence and the `(2 values)` the **Modifier** picker's chosen option hangs
		 * on the name — beside it rather than after the outcome, which is where a
		 * `<select>`'s clipping starts from.
		 *
		 * **The row it presses moves no number**, which is what let it be added at
		 * all. `Blessing of the Bear` carries `when: 'Worn'` and the `Bear charm`
		 * row leaves Worn off, so every arithmetic assertion and every measured
		 * comment about this sheet is untouched while the panel still draws the
		 * whole shape. The row exists for this and nothing else, which is
		 * `sheet-modifier-form-repeat`'s own arrangement one state over.
		 *
		 * Named by its accessible name rather than by an `:nth-child`: the count is
		 * the one thing only a multi-change row says, so a fixture growing a row
		 * above it cannot move the selector.
		 */
		name: 'sheet-modifier-form-multi',
		query: `surface=sheet&theme=light&bar=off&${OPEN_MULTI_FORM}`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * The same state at a phone's *container* width, in the dark palette.
		 *
		 * **And it does not narrow the panel, which is worth saying rather than
		 * hoping otherwise.** It was added to catch an indented hanging block
		 * wrapping under its own indent, and it cannot: the panel hangs off
		 * `document.body` and its width is `min(30em, 100vw - 2 * --size-4-4)` of
		 * *viewport*, so in this 520 window it draws at the same 390px as at 1400
		 * (`docs/UI.md` §5 records the same for the reader's text size, §9 the
		 * true-380 width). What this does photograph is the two-line part in the
		 * other palette against a narrow sheet.
		 *
		 * **Driving the wrap needs `Emulation.setDeviceMetricsOverride` over the
		 * DevTools protocol, not `--window-size`**, and the expectation this view
		 * was added under was wrong about the mechanism as well as about the
		 * outcome. That override is now the driven path's: a frame under 500 wide
		 * gets it, as `sheet-modifier-form-viewport-380` does.
		 */
		name: 'sheet-modifier-form-multi-narrow',
		query: `surface=sheet&theme=dark&width=380&bar=off&${OPEN_MULTI_FORM}`,
		// Kept equal to `sheet-modifier-form-narrow`'s own frame, for its reason.
		size: '520,11800',
	},
	{
		/*
		 * **One cell naming the same modifier twice, with the second line open.**
		 * Two lines are drawn for one enrolment, so the second says
		 * `Already applied above; removing either takes both` and **Remove** on it
		 * reads `Remove all 2`.
		 *
		 * Here because that pair is the fix for the only real defect the owner found
		 * in this feature — a **Remove** that took one of two byte ranges and left the
		 * row still applying the modifier — and no sample spelled a name twice, so the
		 * fix for the loudest bug was the one thing in the feature nobody could look
		 * at. The `Warded bracers` row exists for this and nothing else.
		 */
		name: 'sheet-modifier-form-repeat',
		query:
			"surface=sheet&theme=light&bar=off&press=.sheetsmith-table-modifier-button%5Baria-label%5E%3D'Warded%20bracers'%5D&press=.sheetsmith-panel-entry:last-of-type .sheetsmith-panel-line",
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The armed Remove**, which is the other half of the gesture and had never
		 * been photographed: the error tint mixed most of the way back to the page,
		 * and the word becoming `Remove — select again`.
		 *
		 * A third press, on the control the second press disclosed. It is also the one
		 * state where the panel's own paint has to beat the host's — Obsidian gives a
		 * `button` `--interactive-normal`, so an unscoped arming tint would leave the
		 * first press changing nothing a reader can see.
		 */
		name: 'sheet-modifier-form-armed',
		query: `surface=sheet&theme=light&bar=off&${OPEN_MIXED_FORM}&press=.sheetsmith-panel-remove`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The panel at `Text → 24`, and the answer is that nothing in it moves.**
		 * Taken expecting the height cap to bite here — a cap in px over type that
		 * follows the sheet's size is the shape of a clip — and it does not, for a
		 * reason worth having a shot of rather than a sentence: the panel hangs off
		 * `document.body` and sets `font-size: var(--font-ui-small)` on itself, so
		 * the stage's font size, which is what `text=` moves, does not reach it. It
		 * is 390 x 479 here and 390 x 479 at the default, beside a sheet that grew
		 * 650px.
		 *
		 * That is Obsidian's own regime — every panel the app draws is `--font-ui-*`,
		 * and `docs/UI.md` §1 is why the plugin does not invent a type scale to
		 * follow the sheet instead — so what this view evidences is the *pairing*: a
		 * reader who has enlarged their sheet gets a panel at the app's UI size, and
		 * whether that reads as consistent or as small is a question a shot can put
		 * and prose cannot.
		 */
		name: 'sheet-modifier-form-large-text',
		query: `surface=sheet&theme=light&text=24&bar=off&${OPEN_MIXED_FORM}`,
		// Kept equal to `sheet-large-text`'s own frame (see SHEET_FRAME's note):
		// the panel is anchored off `document.body` and adds nothing to the
		// document's own height.
		size: '1400,6800',
	},
	{
		/*
		 * **The panel on a narrow pane**, inside a table that is itself scrolling.
		 * A 520 window with a 380 container, from when 520 was the narrowest a shot
		 * could honestly show; `sheet-modifier-form-viewport-380` is the true 380.
		 * **What this one shows is the overhang, and it is ruled** (`docs/UI.md`
		 * §9): the panel is bounded by the window, not the pane, so it draws at its
		 * full 390 from 105 to 495 against a sheet ending at 449, and stays
		 * inside the window's 16px gutter, as `Menu` would.
		 */
		name: 'sheet-modifier-form-narrow',
		query: `surface=sheet&theme=dark&width=380&bar=off&${OPEN_MIXED_FORM}`,
		// Kept equal to `sheet-narrow`'s own frame, for the same reason as
		// `sheet-modifier-form-large-text` above.
		size: '520,11800',
	},
	{
		/*
		 * **The panel at a true 380px viewport**, which the view above cannot be:
		 * the panel hangs off `document.body` and is capped against the viewport,
		 * so a 380 container in a 520 window draws it at its wide size. Here the
		 * cap bites — 348 wide, the viewport less its gutter — inside a table that
		 * is itself scrolling, and `placeAnchored` centres it, 16px a side.
		 * Measured at this viewport, off the panel's *body*, which is where the
		 * scroll is: 547 of content, which is why the cap is 570 (`shared.css`).
		 * The box's own `scrollHeight` reads 498 against a cap of 500 whatever the
		 * body holds, which is how an earlier note here read a fit that was not
		 * one. The sheet is 18240 tall.
		 */
		name: 'sheet-modifier-form-viewport-380',
		query: `surface=sheet&theme=dark&bar=off&${OPEN_MIXED_FORM}`,
		size: '380,18800',
	},
	{
		/*
		 * **A row with three parts and one of them open, at the same true 380** —
		 * the one state `shared.css`'s `570px` cap says does not fit, and so the one
		 * place the panel scrolls (625 against a body of 568): two closed lines with their reasons, then the
		 * typed part's six fields, its **Remove** and the promote row. The
		 * `Charm bracelet` row exists for this and nothing else, in a state of its
		 * own (`state=three-parts`) so the populated sheet every other shot
		 * draws is unchanged; every part waits on Worn, which is off.
		 *
		 * What to look at is the foot: the body scrolls inside the capped box, so
		 * the cut falls inside the form and the box's own edge stays drawn.
		 * Named by the row's accessible name, which begins with its own name.
		 */
		name: 'sheet-modifier-form-three-parts-viewport-380',
		query:
			"surface=sheet&theme=dark&state=three-parts&bar=off&press=.sheetsmith-table-modifier-button%5Baria-label%5E%3D'Charm%20bracelet%20Modifiers'%5D&press=.sheetsmith-panel-line%5Bdata-sheetsmith-part%3D'typed'%5D",
		size: '380,18800',
	},
	{
		/*
		 * **The panel in forced-colors mode.** Every fill and border on the page is
		 * repainted one system colour, so what is left has to be shape and text: the
		 * read-only fields' missing box, the list line's outline focus mark, and the
		 * armed **Remove**'s tint — which forced colors discards outright, leaving the
		 * word `— select again` as the whole of the mark.
		 */
		name: 'sheet-modifier-form-forced-colors',
		query: `surface=sheet&theme=light&bar=off&${OPEN_MIXED_FORM}`,
		size: SHEET_FRAME,
		flags: ['--force-high-contrast'],
	},
	{ name: 'sheet-empty', query: 'surface=sheet&theme=dark&state=empty', size: SHEET_FRAME },
	{
		/*
		 * **A fresh character: rows entered, no modifiers named.** The one state
		 * `sheet-empty` cannot reach — that view drops the bodies, so both modifier
		 * tables draw `No rows yet.` and the column is never photographed at all.
		 *
		 * Here for a ruling rather than for completeness. An empty cell's `plus` is
		 * the *only* mark in its column here, with no bolt anywhere to read the
		 * absence against, and that is the state where its contrast has teeth — the
		 * glyph was `--text-faint` at 2.20:1 and is now `--text-muted`. Light,
		 * because light is where faint measured worst.
		 */
		name: 'sheet-no-modifiers',
		query: 'surface=sheet&theme=light&state=unmodified',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The value pill reading a number nobody typed**, which is the one
		 * surface of the effective value that no shot has ever contained.
		 *
		 * `effective` is opt-in — the plugin cannot work out where a modifier
		 * landed (SPEC §4.2) — so the populated layout does not declare it, and
		 * until this state existed the accent on a computed pill and its swap back
		 * to the stored number under a caret had only ever been reasoned about. A
		 * colour that nobody has looked at is exactly what `docs/UI.md` §11 refuses
		 * to take on trust, and a pill is the smallest surface on the sheet.
		 *
		 * What is in the frame, top to bottom. The **Abilities** strip, where STR
		 * reads 19 against a stored 15 and carries the accent while the other five
		 * read what they store and do not — one marked number among six, which is
		 * the comparison the accent has to survive. The **Armour class** card just
		 * under it, where the pill reads 20 and the number above it 22, because
		 * only the evaluation that becomes the published name takes the override.
		 * And the **Stealth** dropdown far down the sheet, which declares
		 * `effective` and must ignore it: a menu reading `Expertise`, unaccented.
		 *
		 * Both themes, because the accent is `--text-accent` and the two palettes
		 * put it at different strengths against the pill's own fill.
		 */
		name: 'sheet-effective-light',
		query: 'surface=sheet&theme=light&state=effective',
		size: SHEET_FRAME,
	},
	{
		name: 'sheet-effective-dark',
		query: 'surface=sheet&theme=dark&state=effective',
		size: SHEET_FRAME,
	},
	{
		/*
		 * The same pill **under a caret**, which is the half that is not decoration:
		 * `current` is `bindEditable`'s baseline, so a field left reading 19 would
		 * step to 20 and commit 20 as the character's *stored* Strength — a note
		 * rewritten by a reader who never typed a digit (CLAUDE.md 4). Focused, the
		 * field is the stored 15 and reads as one, in `--text-normal` rather than
		 * the accent.
		 *
		 * `sheet-focus`'s own argument, on the one control where focus changes the
		 * text rather than only the ring: a swap nobody photographs is a swap that
		 * regresses quietly, and this one is a data rule wearing a display.
		 */
		name: 'sheet-effective-focus',
		query:
			'surface=sheet&theme=light&state=effective&focus=.sheetsmith-card-input-effective',
		size: SHEET_FRAME,
	},
	{ name: 'sheet-error', query: 'surface=sheet&theme=dark&state=broken', size: SHEET_FRAME },
	{
		/*
		 * **The three ceiling states below the traits card's cut.**
		 *
		 * The list is six records in a three-row box, so at the default width a
		 * shot holds the first three: a ceiling above its value, one at zero of
		 * one, and a record with none. Records four to six are the reader's own
		 * `1/2` spacing, a value *above* its ceiling — the state this feature
		 * deliberately gives no warning treatment, so a shot is the only way
		 * anyone can check that decision — and a counter sitting at its ceiling.
		 *
		 * Scrolled rather than re-cut: the clipping is the component honouring its
		 * placement, and shaping the sample so these landed above the fold would
		 * be shaping the subject to the photograph.
		 *
		 * **Pointed at `traits` by its field count, not by document order.** The
		 * selector used to be `.sheetsmith-record-set-list .sheetsmith-record`
		 * and took the first match on the page, which is the Spellbook's
		 * `known_spells` — a list that does not scroll — so the shot scrolled
		 * nothing and no PNG held the states this comment names. `-fields-5` is
		 * `traits` alone among the lists with a strip, and is also what makes this
		 * the picture of the sticky strip (`docs/features/record-set-heading-strip.md`):
		 * scrolled to the last record, the strip is at the top edge, opaque, with a
		 * hairline under it and no record text above or through it.
		 */
		name: 'sheet-record-ceilings',
		query:
			'surface=sheet&theme=light&scroll=.sheetsmith-record-set-fields-5%20.sheetsmith-record%3Alast-of-type',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **A control the scrolled list has put under the strip, focused.** A still
		 * cannot press Tab, and a programmatic focus scrolls its control into view by
		 * the same algorithm — honouring `scroll-padding-top`, which is what keeps it
		 * from being obscured (WCAG 2.4.11). So: scrolled to the last record, then
		 * the *first* record's ring focused, which brings it back up to sit directly
		 * under the strip and never behind it. The sheet styles `:focus`, so what
		 * paints is what a Tab press paints (`docs/UI.md` §11).
		 */
		name: 'sheet-record-strip-focus',
		query:
			'surface=sheet&theme=light&scroll=.sheetsmith-record-set-fields-5%20.sheetsmith-record%3Alast-of-type&focus=.sheetsmith-record-set-fields-5%20.sheetsmith-record%3Afirst-of-type%20.sheetsmith-record-field-toggle%20.sheetsmith-level-ring',
		size: SHEET_FRAME,
	},
	{
		// The pane above its reflow threshold: the tree beside the panel, with a
		// container selected so the second schematic is on screen and the rows of
		// what it holds sit directly under its own row — which is the docs/UI.md
		// §12 row this pane closed, and the only way to see that it stayed
		// closed is to look.
		name: 'editor-light',
		query: 'surface=editor&theme=light&open=weapons',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **The name suggester, which exists only while somebody is typing**
		 * (`docs/features/formula-name-suggestions.md` §7). It is disarmed on
		 * focus by design, so no stored layout and no press can reach it — the
		 * `&suggest=` query is the third sibling of `&focus=` and `&press=`, and
		 * without it this popup is drawn in no PNG at all.
		 *
		 * The top level: a name in code type with the component's label beside it,
		 * against the pane it is drawn over.
		 *
		 * **`%2B` and not `+`.** `harness.ts` reads the query through
		 * `URLSearchParams`, which decodes a `+` as a space — so these two views
		 * rendered `10   abil` for a wave, and the one thing they exist to show
		 * about §2's central claim, that the splice replaces the fragment and not
		 * the value, had no operator left of the caret to survive.
		 */
		name: 'editor-suggest-light',
		query:
			'surface=editor&theme=light&open=armour_class&suggest=cfg-armour_class-derived:10 %2B abil',
		size: EDITOR_FRAME,
	},
	{
		// The same, in the other theme: the popup is Obsidian's own chrome and
		// the plugin writes no rule for it, so what is being checked is that the
		// code type and the muted note are legible on the app's own surface.
		name: 'editor-suggest-dark',
		query:
			'surface=editor&theme=dark&open=armour_class&suggest=cfg-armour_class-derived:10 %2B abil',
		size: EDITOR_FRAME,
	},
	{
		// The second level, which is the half a flat list could not have: the dot
		// opens the component's own members rather than listing every name the
		// layout publishes at once.
		name: 'editor-suggest-members',
		query:
			'surface=editor&theme=light&open=armour_class&suggest=cfg-armour_class-derived:10 %2B abilities.',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **A real pointer resting on the third member**, which is the half of
		 * `docs/BACKLOG.md`'s suggestion-popup row a driven browser can reach — and
		 * what it shows is that nothing moves. Obsidian writes no `:hover` rule for
		 * a suggestion item: its `mousemove` moves `is-selected` (`app.js`'s
		 * `onSuggestionMouseover`), and `obsidian-stub.ts` binds no `mousemove`, so
		 * the highlight stays on the first item under the pointer. Kept as the
		 * picture that row points at, so the gap is seen rather than asserted. A
		 * window-sized frame: the popup sits about 900px down, beside the field.
		 */
		name: 'editor-suggest-hover',
		query:
			'surface=editor&theme=light&open=armour_class&suggest=cfg-armour_class-derived:10 %2B abilities.',
		size: '1500,1400',
		hover: '.suggestion-item:nth-child(3)',
	},
	{
		// Inside an aggregate's second argument, where the named table's own
		// columns come before anything on the sheet. Nothing else photographs the
		// argument-aware half of the vocabulary.
		name: 'editor-suggest-aggregate',
		query:
			'surface=editor&theme=light&open=encumbrance&suggest=cfg-encumbrance-derived:sum(inventory, We',
		size: EDITOR_FRAME,
	},
	{
		// The inventory that replaced the panel's single copyable id: six groups
		// of chips, each a name and the forms built on it.
		name: 'editor-inventory',
		query: 'surface=editor&theme=light&open=abilities',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * A table's inventory, which is the *other* shape: a published row's own
		 * name beside the two aggregate calls, where a card set has names and no
		 * rows.
		 *
		 * **Not the eighteen-group case the design accepted the sizing on**, and
		 * the correction is measured: this sample's Skills table carries four rows
		 * of which one has a key, so it draws three groups, and `abilities` at six
		 * is the largest anything here stages. Eighteen exists only in the vault's
		 * 5e layout. `docs/BACKLOG.md` § UI holds the row.
		 */
		name: 'editor-inventory-table',
		query: 'surface=editor&theme=light&open=skills',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * A roster's own inventory: six stats and four published rows put ten
		 * chips in the panel — each with its `.value` and `mod.` forms — plus
		 * the two aggregate calls (`self` inside the roster's own formulas,
		 * and `count()`/`sum()` from elsewhere). `docs/BACKLOG.md`'s
		 * inventory-sizing row names this exact count as the criterion, and
		 * it is closed only if this view is the one selecting the roster.
		 */
		name: 'editor-inventory-roster',
		query: 'surface=editor&theme=light&open=stat_roster',
		size: EDITOR_FRAME,
	},
	/*
	 * The **ID** row (`docs/features/component-id-rename.md` §1): the id as a
	 * field, first in the form, with the inventory as the row's description
	 * between its name and its field, as Label's and Key's rows read. A Card publishes a bare name; a Record set publishes none and
	 * reads only through its aggregates, which is the inventory's other shape.
	 * Both themes, and the narrow regime, where the row stacks.
	 */
	{
		name: 'editor-id-card',
		query: 'surface=editor&theme=light&open=armour_class',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-id-card-dark',
		query: 'surface=editor&theme=dark&open=armour_class',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-id-record-set',
		query: 'surface=editor&theme=light&open=traits',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-id-record-set-dark',
		query: 'surface=editor&theme=dark&open=traits',
		size: EDITOR_FRAME,
	},
	/*
	 * Each settings form whose help text `docs/features/config-field-descriptions.md`
	 * rewrote most, in both themes, framed on the form: Pool's Max and Temporary
	 * points, Passport's Name key and its Fit menu reading Fitted, Record set's
	 * Group by, Stat block's Uses, One at a time by and Tint menu, Image's Fit,
	 * and the menus that now show words rather than stored values: Card set's
	 * four and Track's Sense. Card, Table and Roster follow for the shorter,
	 * descriptive help their toggles and lists now carry. The phone view is
	 * Passport, the longest descriptions beside the narrowest column.
	 */
	{
		name: 'editor-help-pool',
		query: 'surface=editor&theme=light&open=hit_points',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-pool-dark',
		query: 'surface=editor&theme=dark&open=hit_points',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-passport',
		query: 'surface=editor&theme=light&open=header',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-passport-dark',
		query: 'surface=editor&theme=dark&open=header',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-record-set',
		query: 'surface=editor&theme=light&open=spells',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-record-set-dark',
		query: 'surface=editor&theme=dark&open=spells',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-stat-block',
		query: 'surface=editor&theme=light&state=forms&open=wild_shape',
		size: '1400,4200',
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-stat-block-dark',
		query: 'surface=editor&theme=dark&state=forms&open=wild_shape',
		size: '1400,4200',
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-image',
		query: 'surface=editor&theme=light&open=portrait',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-image-dark',
		query: 'surface=editor&theme=dark&open=portrait',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-card-set',
		query: 'surface=editor&theme=light&open=abilities',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-card-set-dark',
		query: 'surface=editor&theme=dark&open=abilities',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-track',
		query: 'surface=editor&theme=light&open=death_saves',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-track-dark',
		query: 'surface=editor&theme=dark&open=death_saves',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-card',
		query: 'surface=editor&theme=light&open=armour_class',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-card-dark',
		query: 'surface=editor&theme=dark&open=armour_class',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-table',
		query: 'surface=editor&theme=light&open=skills',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-table-dark',
		query: 'surface=editor&theme=dark&open=skills',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-roster',
		query: 'surface=editor&theme=light&open=stat_roster',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-roster-dark',
		query: 'surface=editor&theme=dark&open=stat_roster',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		// Card sizing Fixed, the one state that draws Alignment and its menu.
		name: 'editor-help-card-set-fixed',
		query: 'surface=editor&theme=light&state=modifier-options&open=speed',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		// Card sizing Fixed, the one state that draws Alignment and its menu.
		name: 'editor-help-card-set-fixed-dark',
		query: 'surface=editor&theme=dark&state=modifier-options&open=speed',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-component-form',
	},
	{
		name: 'editor-help-passport-phone',
		query: 'surface=editor&theme=light&open=header',
		size: '380,36400',
		platform: 'phone',
		frame: '.sheetsmith-component-form',
	},
	{
		// Framed on the form, since the stacked pane puts it 28,000px down.
		name: 'editor-id-narrow',
		query: 'surface=editor&theme=light&open=armour_class',
		size: '380,30200',
		frame: '.sheetsmith-component-form',
	},
	{
		// The Record set's row at the same width: its two aggregate chips are
		// the widest thing the description holds, so this is where it wraps.
		name: 'editor-id-record-set-narrow',
		query: 'surface=editor&theme=light&open=traits',
		size: '380,30200',
		frame: '.sheetsmith-component-form',
	},
	{
		// A refused id, which exists only after a commit: an id another
		// component already holds, typed and left, so the field shows the old
		// id again with the sentence under it.
		name: 'editor-id-refused',
		query:
			'surface=editor&theme=light&open=armour_class&type=%5Bdata-sheetsmith-focus%3D%22id-armour_class%22%5D%7Cabilities',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **This feature's editor surface, which no default view opened.**
		 * `editor-layout` draws the layout's own form and the other two open
		 * Tables, so neither **Maximum from** nor the **Maximum** it withholds was
		 * photographed anywhere — and the picker, its two labels composed from the
		 * field's own vocabulary, and the footnote saying a declared maximum is
		 * kept are the whole of what an author meets.
		 */
		/*
		 * **Now the conditioned list** (`docs/features/conditional-field-visibility.md`),
		 * which still carries a per-record `Uses` maximum and so everything this
		 * view was added for, and adds **Shown when** last on every detail line,
		 * the position legend under `Uses`' and `Active`'s, and the amended
		 * `Fields` description. `editor-record-fields-traits` below keeps the list
		 * this view used to open, whose five field types are the other half.
		 */
		name: 'editor-record-fields',
		query: 'surface=editor&theme=light&open=recharging',
		// **Wider than `EDITOR_FRAME`, because the canvas preview is the subject
		// and it has to be wide enough for the strip.** At 1500 the Traits preview
		// is 467px against the 712px a five-field list needs, so the setting read
		// ON over a preview that drew nothing — correct, and indistinguishable from
		// a fault (`docs/features/record-set-heading-strip.md`, Layout editor). At
		// 2000 it is 759px and the strip draws. The threshold is not lowered to fit
		// a frame.
		size: '2000,8600',
	},
	{
		// The list `editor-record-fields` opened before conditions existed: five
		// field types, a named level's sample and two body fields, each detail line
		// now ending in an empty **Shown when**.
		name: 'editor-record-fields-traits',
		query: 'surface=editor&theme=light&open=traits',
		size: '2000,8600',
	},
	{
		// The broken copy: the self-naming refusal under `Active`'s **Shown when**,
		// and `Uses`' rename-trap condition, which parses and so reports nothing
		// here — the sheet's own line is where an unknown name is reported.
		// Scrolled to `Active` inside the list's own scrollport, since the error
		// under it is below that list's cap.
		name: 'editor-record-fields-broken',
		query:
			"surface=editor&theme=light&open=recharging_broken&scroll=input%5Baria-label%3D'Active%20shown%20when'%5D",
		size: '2000,8600',
	},
	/*
	 * **Only where** (`docs/features/record-set-reset-scope.md`): each binding of
	 * `rest_features` as one block, trigger and action, then **Acts on** showing
	 * `Uses`, then the condition, then on Short rest **Resets to** with
	 * `Uses + 1` (`docs/features/record-set-reset-field-targeting.md`). The reset
	 * field is at the foot of the panel, so the frame is the pane's own.
	 */
	{
		name: 'editor-reset-where',
		query: 'surface=editor&theme=light&open=rest_features',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-reset-where-dark',
		query: 'surface=editor&theme=dark&open=rest_features',
		size: EDITOR_FRAME,
	},
	{
		// A Pool carrying a hand-written condition it cannot check: **Only where**
		// holds the stored text, with the refusal under it.
		name: 'editor-reset-where-refused',
		query: 'surface=editor&theme=light&state=broken&open=rest_pool',
		size: EDITOR_FRAME,
	},
	{
		// At `Text → 24`, where the row's description and its error have to share
		// **Resets to**'s `--font-ui-small` rather than growing past it.
		name: 'editor-reset-where-large-text',
		query: 'surface=editor&theme=light&text=24&open=rest_features',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **A Record set binding that names no field**
		 * (`docs/features/record-set-reset-field-targeting.md`): **Acts on** with
		 * **Every field** selected and no error, which is what every Record set
		 * binding meant before one could name a field. `rest_features` above is the
		 * other half — a picker showing `Uses`, and **Resets to** reading the record.
		 */
		name: 'editor-reset-every-field',
		query: 'surface=editor&theme=light&open=recharging_plain',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-reset-every-field-dark',
		query: 'surface=editor&theme=dark&open=recharging_plain',
		size: EDITOR_FRAME,
	},
	{
		// A Table column carrying a condition by hand: no **Shown when** input, and
		// the report under the list that the condition does nothing on a table.
		name: 'editor-table-condition',
		query: 'surface=editor&theme=light&open=inventory',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **The same list with the ceiling still the field's**, which is what every
		 * layout written before this feature shows and what an author meets before
		 * touching the picker. It is the branch that carries the **Maximum** input,
		 * so it is the only view where the detail line's order can be checked —
		 * *Minimum, Maximum, Maximum from*, with the picker after the number it
		 * governs rather than between the two.
		 */
		name: 'editor-record-max-declared',
		query: 'surface=editor&theme=light&open=spells',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **This feature's editor surface, which no default view opened**
		 * (`docs/features/reset-on-a-table-column.md`): the **Acts on** row, which
		 * is drawn only for a component whose `resetColumns` answers with
		 * something and so appears on no Table any other view opens. The sample
		 * layout binds this table's `Prepared` column to **Long rest**, so what
		 * is on screen is the ordinary state — the picker offering the two
		 * columns a trigger can act on, `Level` and `Prepared`, and none of the
		 * text ones.
		 *
		 * The four states that report — no column, a column that is gone, an
		 * action the column refuses, and a component offering none — are
		 * unreachable from a sample layout by construction, since each needs a
		 * binding the editor itself will not write. They are driven in
		 * `reset-field.test.ts` and read rather than seen.
		 */
		name: 'editor-reset-column',
		query: 'surface=editor&theme=light&open=tab_spells',
		size: EDITOR_FRAME,
	},
	{
		// Both themes, because the criterion is about both and an error line and
		// a select are the two things a theme most easily gets wrong.
		name: 'editor-reset-column-dark',
		query: 'surface=editor&theme=dark&open=tab_spells',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **A reset expression that will not parse, said on the field rather than
		 * at the press** (`docs/features/reset-and-modifier-render-validation.md`).
		 * `state=broken` gives the Spell list a second binding on **Long rest**,
		 * acting on `Level` with a half-typed `mod(abilities.CON) *`, so the
		 * parser's own sentence is under **Resets to** on first paint with
		 * nothing typed and no commit fired. The binding above it is the ordinary
		 * one `editor-reset-column` photographs, so the pair is what to read: the
		 * marked field has to be legible as belonging to `Trigger 2` and not to
		 * the row above it, which is what `.sheetsmith-reset-binding-detail`
		 * closes the gap for.
		 *
		 * One theme, unlike the pair above. What is new here is a
		 * `.sheetsmith-field-error` under a `Setting`'s text input, which is the
		 * construction `editor-formula-error` and `editor-formula-error-dark`
		 * already photograph in both — the dark half would be a second picture of
		 * a message this feature did not write.
		 */
		name: 'editor-reset-formula-error',
		query: 'surface=editor&theme=light&state=broken&open=tab_spells',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **The pane at the harness's `Text → 24`, which no editor view had.**
		 * Two shots existed at `text=24` and both were `surface=sheet`, so §5's
		 * "relative units follow the sheet's size" had never been checked on the
		 * surface where most of a sheet is actually configured — and it is not
		 * one message. `editor.css` declares `--font-smallest`, which is `0.8em`
		 * and follows the stage's size, in six places against eight tokens
		 * fixed in px: at Text 24 the six grow 1.5× while their neighbours hold,
		 * so eight muted *secondary* labels render 48% larger than the 104
		 * primary ones around them (`reference/legibility.md` §4, inverted
		 * hierarchy). That is a pane-wide pass and a `docs/BACKLOG.md` § UI row,
		 * not this feature; this view is what that row points at.
		 *
		 * It doubles as the verification shot for the one instance this feature
		 * did fix: **Resets to** and **Acts on** now share `--font-ui-small`, so
		 * the two messages of a binding measure the same here. At the default
		 * setting that fix is 12.8px against 13px and no shot can show it, which
		 * is why the view is at this one.
		 *
		 * `state=broken&open=tab_spells` is `editor-reset-formula-error`'s own
		 * query, so the pair differ by the setting alone.
		 *
		 * **What it does not reach**, so nobody goes looking:
		 * `.sheetsmith-field-name` is `display: none` above the 380px container
		 * query, so it needs the narrow regime `docs/BACKLOG.md` already records
		 * as unshot, and `.sheetsmith-preview-legend` is absent from this view.
		 */
		name: 'editor-reset-formula-error-large-text',
		query:
			'surface=editor&theme=light&state=broken&open=tab_spells&text=24',
		/*
		 * The smallest editor frame in the set, and measured rather than taken
		 * from `EDITOR_FRAME`: at Text 24 every affected instance lands between
		 * y=757 and y=1335 — the field error at 757, the footnote at 1034–1107,
		 * the Columns header at 1247, the position labels at 1312 — each beside
		 * a `.setting-item-name` holding at 13px. The pane grows 10–15% at this
		 * setting and all of that growth is below this fold, which is a crop on
		 * purpose, as `editor-threshold`'s is.
		 */
		size: '1500,1800',
	},
	{
		name: 'editor-dark',
		query: 'surface=editor&theme=dark&open=weapons',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **This feature's own editor surface, which no default view opened**
		 * (`docs/features/field-render-validation.md`): a stored value a list
		 * field's rule refuses, marked on first paint with nothing typed and no
		 * `change` fired. Nothing new to stage for it — `state=broken` already
		 * rewrites the Skills table's Perception row to publish under
		 * `passive perception`, a key `isName` refuses, so opening it under that
		 * state is the whole of what this view needs. Look at the "Publishes as"
		 * field on the Perception row: the red text has to be there beside a
		 * value nobody touched, which is `docs/UI.md` §12's row this feature
		 * closed and the only way to see that it stayed closed.
		 */
		name: 'editor-row-error',
		query: 'surface=editor&theme=light&state=broken&open=skills',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **A formula field saying what the parser makes of it**
		 * (`docs/features/formula-field-errors.md`), on the panel's own
		 * `kind: 'formula'` branch: `state=broken` gives the **Weight worn**
		 * card a truncated `sum(inventory, Weight, Worn`, so the message is
		 * there on first paint with nothing typed and no `change` fired.
		 *
		 * Both themes, because `--text-error` is a host variable and the light
		 * theme is the half `docs/BACKLOG.md` measures at 4.20:1 — the one shot
		 * where a reviewer can see what that ratio looks like under a red
		 * outline.
		 *
		 * The canvas above it draws this card's own `?`, and the card beside it
		 * — `encumbrance`, whose formula parses and cannot resolve — draws the
		 * *same* `?`. That is the whole argument for the field: on a card the
		 * two failures are one mark, and only the author's own field can tell
		 * them apart. The unmarked half is `editor-formula-unresolved` below,
		 * and it has to be a view of its own because a panel draws one
		 * component's form at a time.
		 */
		name: 'editor-formula-error',
		query: 'surface=editor&theme=light&state=broken&open=worn_weight',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-formula-error-dark',
		query: 'surface=editor&theme=dark&state=broken&open=worn_weight',
		size: EDITOR_FRAME,
	},
	{
		/*
		 * **Question 2 as a picture, and the view to look at first**
		 * (`docs/features/formula-field-errors.md`): `encumbrance` reads
		 * `sum(inventroy, Qty * Weight)` in this state — a misspelled table, so
		 * it parses perfectly and can never resolve. Its **Derived** field is
		 * therefore **unmarked**, beside a canvas drawing `?` for that very card.
		 *
		 * What it is evidence for: this feature checks an expression's text and
		 * nothing about its names. A marker that fired here would fire on four of
		 * the six formulas a real system asks for — a modifier over a score
		 * nothing has published yet, a pool fraction over a max of zero, a stat
		 * off an unchosen frame, a sum over an empty inventory — and a marker
		 * that fires on things that are not wrong is one that gets switched off.
		 */
		name: 'editor-formula-unresolved',
		query: 'surface=editor&theme=light&state=broken&open=encumbrance',
		size: EDITOR_FRAME,
	},
	{
		// The pane below it, stacked: schematic, tree, then panel. 1190 rather
		// than a comfortably narrow width on purpose — the threshold is 1176px of
		// pane and 1190 of window is 1164 of pane, so this and the two above
		// bracket the number itself rather than illustrating two arbitrary widths.
		// Move it with the threshold. (The window loses 2px to Chrome before
		// `.view-content` spends its 24 on padding; this comment used to name the
		// padding alone and so put the pane 2px high.)
		//
		// Taller than EDITOR_FRAME because stacking puts the panel *under* the
		// tree rather than beside it, and a frame that cropped the panel would
		// crop the half this view exists to show.
		name: 'editor-stacked',
		query: 'surface=editor&theme=light&open=weapons',
		// 7100 against a measured 7046 at this width. Stacking is taller than the
		// split by about 400px, for the reason above, and 5700 was cutting the
		// panel this view exists to put under the tree. Re-measured with sample
		// values on, on EDITOR_FRAME's own third measurement: 8680 at this width,
		// so 7800 was cutting the bottom of the tree here too. And again with
		// EDITOR_FRAME's fourth measurement: the leaf ends at 16709 here.
		size: '1190,16900',
	},
	{
		// Forced colors, which the system palette repaints the whole page in and
		// which discards every `box-shadow` on it. **Chrome does take a switch for
		// this** — `--force-high-contrast` — which `docs/UI.md` §12's contrast row
		// had recorded as impossible, having only tried the two flags for
		// `prefers-contrast`. That is worth a default view rather than a one-off,
		// because what it shows cannot be reasoned about from the stylesheet: the
		// pane's selected tree row has no border to recolour (Obsidian gives
		// `.setting-item` none), so its accent ring is a shadow and nothing else,
		// and without the transparent-outline companion the row this pane's whole
		// right-hand column belongs to is unmarked among forty.
		//
		// A Table rather than the container the three shots above open, because
		// this is the mode the pane's booleans fail in and a Table's form is the
		// only one holding both kinds: Obsidian's toggle, which the app repaints
		// here, and the bare per-column checkbox, which it does not. Ticked ones
		// were pixel-identical to clear ones until `editor.css` answered it, and a
		// defect with no default view is a defect that comes back.
		name: 'editor-forced-colors',
		query: 'surface=editor&theme=light&open=inventory',
		size: EDITOR_FRAME,
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **The pane holding a layout it cannot save**
		 * (`docs/features/unsaveable-layout.md` §7), in both of its variants and
		 * both themes. A pane state, so it is photographed: the block has to sit
		 * directly under the **Layout file** row and above **Sample values**,
		 * with the whole message wrapped inside its border at this frame.
		 *
		 * `write` is reached by the real route — the stub vault refuses the
		 * planted file and **Label** on `rest_pool` is committed through its own
		 * field — and shows **Try again** inside the block. `invalid` is reached
		 * through the plugin's store, since no field reaches it any more: a kept
		 * layout with a formula reset and no expression, put back on first render
		 * as reopening would.
		 */
		name: 'editor-unsaved-write-light',
		query: 'surface=editor&theme=light&open=rest_pool&unsaved=write',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-unsaved-write-dark',
		query: 'surface=editor&theme=dark&open=rest_pool&unsaved=write',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-unsaved-invalid-light',
		query: 'surface=editor&theme=light&open=rest_pool&unsaved=invalid',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-unsaved-invalid-dark',
		query: 'surface=editor&theme=dark&open=rest_pool&unsaved=invalid',
		size: EDITOR_FRAME,
	},
	{
		// The vault's own kind of refusal: a long path with no space to break at,
		// which is what decides whether the message stays inside the block's
		// border at this frame. Light only, since the wrap is the same in both.
		name: 'editor-unsaved-write-path-light',
		query: 'surface=editor&theme=light&open=rest_pool&unsaved=write-path',
		size: EDITOR_FRAME,
	},
	{
		// The write variant in forced colors, because it is the one of the four
		// with a button inside a bordered box: the box's border and the button's
		// outline both have to survive the repaint.
		name: 'editor-unsaved-write-forced-colors',
		query: 'surface=editor&theme=light&open=rest_pool&unsaved=write',
		size: EDITOR_FRAME,
		flags: ['--force-high-contrast'],
	},
	{
		// The one view with a fold in it. Every other shot here lets the pane
		// grow past the window, so what a reader sees at once has never been
		// photographed at all — only the whole surface, laid out flat. `&bounded`
		// gives the leaf the window's own height. 900 because that is about what a
		// leaf gets on a laptop, and not because anything here was measured at it
		// — and note the frame is not the fold: headless Chrome spends window
		// chrome out of it and the harness bar takes 47px more, so the leaf here
		// is 766px. `theme.css` carries both subtractions. `editor-threshold`
		// below gets 728, because at 1210 the bar wraps to two rows.
		//
		// `alignment` is a component low in the tree, so the panel is the far
		// end of a long list rather than the top of a short one.
		//
		// **What it shows, and what it does not.** It shows how much of the pane
		// arrives in one screen, and what falls below the fold. It also shows the
		// two-column promise holding: the tree and the panel clip on one line,
		// the leaf's own bottom edge, because each column is its own scroller —
		// where one shared scroller would put the panel's top wherever the tree
		// had been scrolled to. The leaf's edge being *drawn at all* is the whole
		// of the difference from a grown shot, and it is worth knowing that a
		// missing `height` anywhere in the chain takes it away while leaving a
		// picture that still looks cropped. See `theme.css`.
		//
		// It does not show a *scrolled* pane — a still has no scroll position, and
		// the single-scroller defect that made this row would need one. No
		// scrollbar is in the picture either, whatever `--hide-scrollbars` is
		// doing: macOS paints overlay scrollbars, which appear while scrolling and
		// nowhere else.
		name: 'editor-bounded',
		query: 'surface=editor&theme=light&open=alignment&bounded',
		size: '1400,900',
	},
	{
		/*
		 * The layout editor with a modifier table selected, which is where three of
		 * this feature's editor surfaces live and where none of them had ever been
		 * photographed: the **Modifier** checkbox and the **Bonus type** select on
		 * a ticked column, and the accepting-targets list under the columns field.
		 *
		 * **The panel here is the table's, and only the table's.** This comment used
		 * to claim the layout's own **Bonus types** field was "further down" in the
		 * same shot; it is not, and never was — the layout's fields are behind the
		 * tree's `Layout` row, so selecting a component replaces them. `editor-layout`
		 * below is the view that has them. A comment naming a surface a shot does not
		 * hold is worse than no comment, because a reviewer checks it off unlooked at.
		 *
		 * 1500 rather than the usual editor width because the panel is what this is
		 * about, and the columns list is the widest thing in it — a modifier column
		 * puts seven controls on one detail line, which is what earned that line
		 * its `flex-wrap`.
		 */
		name: 'editor-modifiers',
		query: 'surface=editor&theme=light&open=magic_items',
		size: '1500,1500',
	},
	{
		/*
		 * The same panel at the split's tightest, which is the width the detail
		 * line's wrap has to survive: seven controls on one line at 1184 of pane is
		 * where a collapsed field shows, and a **Bonus type** select rendering as
		 * an empty 8px box is the defect this exists to catch.
		 *
		 * **Not `&bounded`, and that was measured rather than assumed.** Bounded
		 * gives the leaf the window's height, and the columns list sits well below
		 * a 900px fold — so the bounded version of this view photographs a panel
		 * whose subject is off-screen, which is worse than no shot because the name
		 * promises otherwise. A still has no scroll position, which `editor-bounded`
		 * already records as the thing it cannot show; that limitation decides this
		 * view rather than being worked around by it.
		 */
		name: 'editor-modifiers-narrow',
		query: 'surface=editor&theme=light&open=magic_items',
		size: '1210,2600',
	},
	{
		/*
		 * The layout's own settings, which no default view had ever shown: the grid
		 * column count, the reset triggers, the function library, and the **Bonus
		 * types** field this feature added beside it. Every editor shot above opens
		 * a component, and selecting one replaces the layout's form with it — so the
		 * pane's other half was reachable only by rendering with no `open` at all,
		 * which is how two verified findings here (the field's "For example:" line
		 * and the heading reading **Bonus types** rather than "Modifier types") came
		 * to have no view to be checked against.
		 *
		 * `open=::sheet::` rather than omitting `open`, deliberately: the layout is
		 * what the pane falls back to, but a shot whose subject is a *default* says
		 * nothing about what it is showing, and a later change to the fallback would
		 * silently repoint it. Naming the selection is the same argument
		 * `editor-light` makes for naming a container.
		 *
		 * The usual editor width, because these are ordinary `.setting-item` rows and
		 * three of the four are textarea fields that size to their content — none of
		 * them is the columns list, which is what earns the two shots above their
		 * 1500.
		 *
		 * **Framed to the panel, not to the pane**, which is why the height is 1200
		 * against EDITOR_FRAME's 5000: the layout's form ends about 1020px down and
		 * the rest of that 5000 is the tree, which `editor-light` and `editor-dark`
		 * already photograph whole. So the tree is cut here on purpose, the way
		 * `editor-modifiers` cuts it — the cut edge is the frame and not a clip, and
		 * the number to raise is this one if the layout ever grows a fifth field.
		 */
		name: 'editor-layout',
		query: 'surface=editor&theme=light&open=::sheet::',
		/*
		 * Raised from 1200 when the Modifiers list arrived, from 2300 when the
		 * report went out of frame, and from 2600 when **Applies to** arrived and
		 * split each definition's detail across two rows: ten definitions, each a
		 * row plus a six-control detail line over two lines, and **the problem
		 * report under them is the whole point of the view** — it is the only thing
		 * explaining why one **Value** select shows a bare `passive_perception`
		 * where the others show reader-facing labels.
		 *
		 * **Raised again for the Promoted fields list, and the re-measurement found
		 * the old number already stale.** Measured as the panel's own bottom in
		 * page coordinates, which is the quantity a frame has to clear: 3206
		 * *without* that list, against the 2941 recorded here — so 3000 had been
		 * cropping the report this view exists to show, for some earlier growth
		 * nobody re-measured. With the list it is 3484: a header, a six-sentence
		 * description, four rows, one problem and a count. 3550 clears it with the
		 * same small margin.
		 *
		 * Worth recording because it is exactly what this comment's instruction is
		 * for. A frame that is too short crops the bottom of the panel, which looks
		 * identical to a panel that ends there — so the number goes stale silently
		 * and the only way to notice is to measure rather than to look.
		 *
		 * **Raised again for a definition's Changes list**
		 * (`docs/features/multi-change-definitions.md`), and this one is the largest
		 * single jump the number has taken: every definition gained an **Add change**
		 * footer and moved **Only when** onto a line of its own, and the list gained
		 * an eleventh entry — the one spelled with a `changes` list, which is the
		 * state this view now exists to show. Measured the way this comment asks: the
		 * panel's own bottom in page coordinates is 4718 against the 3484 recorded
		 * above; 4910 once each list gained its own **Changes** heading; **4980**
		 * once the list gained a closing rule and the field's description grew a
		 * sentence about a modifier moving several values. 5080 clears it with the
		 * same small margin.
		 *
		 * Three re-measurements in one feature is the number worth noticing, and
		 * every one of them was a line of chrome per entry across eleven entries.
		 * The instruction above is the whole defence: measure, never estimate.
		 */
		size: '1400,5080',
	},
	{
		/*
		 * The Layout panel in forced colors, which `editor-forced-colors` cannot
		 * show: that view opens `inventory`, and selecting a component replaces the
		 * layout's own form with it — so the Modifiers list, the newest and the
		 * densest form in the pane, had no shot in this mode at all.
		 *
		 * What it is for: five controls on one detail line, of which three are
		 * pickers and two are typed, and forced colors is the mode that flattens
		 * every one of them to the same box with the same border. It is where a
		 * missing affordance is most visible and where the chevron that now says
		 * "this opens a menu" either survives or does not.
		 */
		name: 'editor-layout-forced-colors',
		query: 'surface=editor&theme=light&open=::sheet::',
		// Matches `editor-layout`'s own measurement: forced colors repaints the
		// page and reflows nothing, so the two frames move together whenever the
		// panel's content does — as they did not for a while, which is why this one
		// used to carry the finding the other view's frame was too short to show.
		size: '1400,5080',
		flags: ['--force-high-contrast'],
	},
	/*
	 * The Modifiers report naming what the notes on this layout use and the
	 * layout does not declare (`docs/features/undeclared-modifier-report.md`):
	 * `notes=undeclared` plants seven notes in the stub vault before the pane
	 * opens, six enrolling in "War Caster" and one in "Bless", so the scan at
	 * open draws the more-than-five line and the one-note line above the count.
	 * Framed on the report, padded to take in the list's **Add modifier** foot
	 * above it, because the panel above is `editor-layout`'s whole subject and
	 * this one's is the three lines. The page is still laid out at the frame's
	 * height, so the frame is `editor-layout`'s own.
	 */
	{
		name: 'editor-undeclared',
		query: 'surface=editor&theme=light&open=::sheet::&notes=undeclared',
		size: '1400,5080',
		frame: '.sheetsmith-list-modifiers ~ .sheetsmith-field-problems',
		pad: 64,
	},
	{
		name: 'editor-undeclared-dark',
		query: 'surface=editor&theme=dark&open=::sheet::&notes=undeclared',
		size: '1400,5080',
		frame: '.sheetsmith-list-modifiers ~ .sheetsmith-field-problems',
		pad: 64,
	},
	/*
	 * The same report in the narrow regime, at a true 380, where the lines wrap
	 * in the problem clothes and the more-than-five line is the longest a line
	 * can be: five names and a count. The height is the page's own, measured off
	 * `document.body` through this view's query, harness built first:
	 * **36959**.
	 */
	{
		name: 'editor-undeclared-narrow',
		query: 'surface=editor&theme=light&open=::sheet::&notes=undeclared',
		size: '380,37100',
		frame: '.sheetsmith-list-modifiers ~ .sheetsmith-field-problems',
		pad: 64,
	},
	{
		name: 'editor-undeclared-narrow-dark',
		query: 'surface=editor&theme=dark&open=::sheet::&notes=undeclared',
		size: '380,37100',
		frame: '.sheetsmith-list-modifiers ~ .sheetsmith-field-problems',
		pad: 64,
	},
	{
		/*
		 * The Modifiers list at the split's tightest, which is the regime the
		 * detail line's widths have to survive and which had no view: every editor
		 * shot of the Layout panel was 1400, so wide and narrow failed differently
		 * and only one was photographed. 1210 of window is 1184 of pane, eight
		 * pixels above the 1176 threshold — the same bracketing `editor-threshold`
		 * and `editor-stacked` do for the pane's other half. Move it with the
		 * threshold.
		 *
		 * **What this shows changed twice, and is worth stating rather than
		 * assumed.** It was added because at 1210 the five-control line wrapped to
		 * two rows, hiding the truncation the wide shot had: `Abilities · ST` with
		 * the T sliced through, `Armour clas`, `Skills · perc(`. A later fix gave
		 * `Changes` more than an equal share, which for a while made this the one
		 * view where the line still fit at five controls. **`Applies to`'s own
		 * arrival broke that fix**, not by narrowing further but by adding a sixth
		 * content-sized field that outgrew the dividend `Changes` had just been
		 * given — which is why this view and the wide one both regressed together
		 * rather than trading places, and why the fix this time is a forced line
		 * break rather than another width redistribution: `Changes`, `Operator` and
		 * `Amount` group on one row and `Applies to`, `Bonus type` and `Only when`
		 * on the next, at *every* width, so there is no regime left for a wrap to
		 * arrive in unannounced. What this now photographs is that grouping at the
		 * narrowest split, not a line surviving at five.
		 */
		name: 'editor-layout-threshold',
		query: 'surface=editor&theme=light&open=::sheet::',
		// Re-measured the same way as `editor-layout`, the panel's bottom in page
		// coordinates: 3530 here against its 3484, where before the Promoted
		// fields list the pair was 3253 against 3206. The relationship holds —
		// the forced break makes every detail line two rows regardless of width,
		// and the new list is a two-field row that does not wrap either — so the
		// panel is only slightly taller narrow than wide rather than a different
		// shape. 3600 clears both with the same small margin.
		//
		// Re-measured again for a definition's Changes list, and again after its
		// closing rule: 4996 here against the wide view's 4980, so the relationship
		// still holds and 5080 clears both
		// (`docs/features/multi-change-definitions.md`).
		size: '1210,5080',
	},
	{
		// The narrowest split there is, bounded. 1210 of window is 1184 of pane —
		// eight pixels above the 1176 threshold, so this is the two-column regime
		// at its tightest, and `editor-stacked` at 1190 is the same pane twelve
		// pixels the other side of it. Two subtractions, as with the height:
		// headless Chrome spends 2px of the width it is given, and `.view-content`
		// spends 24 more on padding.
		//
		// Above the threshold rather than on it, deliberately. `size=1202` lands
		// the pane on 1176 exactly and the panel on the 580px the CSS comment
		// names — and sits one pixel from photographing the stacked regime
		// instead, silently, in the shot that exists to show the split.
		//
		// It exists because `editor.css` stopped pinning the panel at 620 there:
		// the two columns now share what the pane cannot give both, so the form is
		// 584px here rather than 620 — half of 1184 less the gap. That is 36px
		// under the width these forms are known at, and the only way to judge a
		// form is to see it — bounded,
		// because a form that reads fine laid out flat can still put its last
		// field below the fold.
		name: 'editor-threshold',
		query: 'surface=editor&theme=light&open=inventory&bounded',
		size: '1210,900',
	},
	{
		// The narrow regime (`docs/features/layout-editor-narrow-regime.md`), at a
		// true 380: the canvas drawn as one column with its note, the rows
		// stacked, **Back to the selection** in the panel's title row. Framed whole,
		// which it had not been since the driven path made it a true viewport:
		// measured off `document.body` through this view's own query, harness
		// built first, **30087**.
		name: 'editor-narrow',
		query: 'surface=editor&theme=light&open=weapons',
		size: '380,30200',
	},
	{
		// The same pane under the app's phone CSS: 44px fields, so every row is
		// taller, and the position fields' 75px, which the app's text-width rule
		// does not reach because they are `number` inputs. Measured the same way:
		// **33971**.
		name: 'editor-phone',
		query: 'surface=editor&theme=light&open=weapons',
		size: '380,34250',
		platform: 'phone',
	},
	{
		// A list field at phone width, which `editor-phone` does not stage: it
		// opens Weapons, and no other view puts a Rows or Columns list under the
		// app's phone CSS. Skills holds both, stacked, inside their scroll cap
		// (`docs/features/list-scroll-cap.md`). Framed to the form, so the PNG is
		// the panel and not the 33,000px of canvas and tree above it; the page is
		// still laid out at the frame's full height. Measured off
		// `document.body` through this view's own query, harness built first:
		// **36025** under the 320px cap, **36185** under 400.
		name: 'editor-phone-skills',
		query: 'surface=editor&theme=light&open=skills',
		size: '380,36400',
		platform: 'phone',
		frame: '.sheetsmith-editor-panel',
	},
	{
		// The same form at the larger text size, which is where the touch row's
		// down arrow could leave its place: it is offset by one control width,
		// and this is the setting that would move a width the offset counts on
		// (`docs/features/list-field-phone-floor.md`). Measured the same way:
		// **40047**.
		name: 'editor-phone-skills-large-text',
		query: 'surface=editor&theme=light&open=skills&text=24',
		size: '380,40200',
		platform: 'phone',
		frame: '.sheetsmith-editor-panel',
	},
	{
		// The layout's own form under phone staging: its promoted fields, a touch
		// row of two fields, and its Modifiers, one field filling the row
		// (`docs/features/list-field-phone-floor.md`). Nothing is opened, so the
		// panel is the layout's. Measured the same way: **42162**.
		name: 'editor-phone-layout-lists',
		query: 'surface=editor&theme=light',
		size: '380,42300',
		platform: 'phone',
		frame: '.sheetsmith-editor-panel',
	},
	{
		// The pane on a tablet, stacked at 820, where `.is-tablet
		// button:not(.clickable-icon)` took 4px 20px of padding off the tree's
		// names and chevrons until they were doubled past it (`editor.css`).
		// Measured: **23841**.
		name: 'editor-tablet',
		query: 'surface=editor&theme=light&open=weapons',
		size: '820,23950',
		platform: 'tablet',
	},
	{
		// The same pane with Weapons, the selected block, held by a finger and
		// carried two of Proficiencies' columns right
		// (`docs/features/canvas-touch-select-step.md`): the guides drawn and the
		// block moved, which a touch can do only on the block already selected.
		// The press is a touch because the view stages a platform (`hold` below).
		// Measured: **23901**.
		name: 'editor-tablet-drag',
		query: 'surface=editor&theme=light&open=weapons',
		size: '820,23950',
		platform: 'tablet',
		hold: { at: '[data-sheetsmith-focus="preview-weapons"]', by: [140, 0] },
	},
	{
		// A list field's touch arrows at their ends (`docs/features/disabled-controls.md`):
		// Abilities' entries, STR's up arrow and CHA's down arrow disabled and
		// faded by the app's `.clickable-icon[aria-disabled='true']`, the rest at
		// full strength. An entry list has no scroll cap, so both ends are in the
		// frame. Measured off `document.body` through this query at 380 under
		// phone staging, harness built first: **35756**.
		name: 'editor-reorder-arrows-phone',
		query: 'surface=editor&theme=light&open=abilities',
		size: '380,35900',
		platform: 'phone',
		frame: '.sheetsmith-editor-panel',
	},
	{
		// The same in forced colors, where the end arrows read GrayText: the
		// system's own disabled colour, which `editor.css` gives both reorder
		// sites since the system cannot know the tab order's div is disabled.
		name: 'editor-reorder-arrows-phone-forced-colors',
		query: 'surface=editor&theme=light&open=abilities',
		size: '380,35900',
		platform: 'phone',
		frame: '.sheetsmith-editor-panel',
		flags: ['--force-high-contrast'],
	},
	{
		// A tab set's tab order: Combat's up arrow and Rest's down arrow
		// disabled, Spells' two enabled. The app draws a disabled extra button
		// as an enabled one, so the fade is the `aria-disabled` this feature adds.
		name: 'editor-tab-order',
		query: 'surface=editor&theme=light&open=pages',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-editor-panel',
	},
	{
		name: 'editor-tab-order-forced-colors',
		query: 'surface=editor&theme=light&open=pages',
		size: EDITOR_FRAME,
		frame: '.sheetsmith-editor-panel',
		flags: ['--force-high-contrast'],
	},
	{
		// The canvas's threshold, bracketed: 530 is a 504 pane, so the canvas's
		// view is under 480 of content and draws one column with its note; 546 is
		// a 520 pane and a grid. Measured: **28853** and **21294**.
		name: 'editor-canvas-column',
		query: 'surface=editor&theme=light&open=weapons',
		size: '530,28950',
	},
	{
		name: 'editor-canvas-grid',
		query: 'surface=editor&theme=light&open=weapons',
		size: '546,21400',
	},
	{
		// The rows' threshold, bracketed: 600 is a 574 pane, stacked; 620 a 594
		// pane, side by side. Measured: **21066** and **20922**.
		name: 'editor-rows-stacked',
		query: 'surface=editor&theme=light&open=weapons',
		size: '600,21150',
	},
	{
		name: 'editor-rows-beside',
		query: 'surface=editor&theme=light&open=weapons',
		size: '620,21000',
	},
	{
		// No layouts at all: the first thing a new vault shows, and one of the
		// three states `docs/features/layout-editor-pane.md` says are "worse in a
		// pane than in a settings tab, which is why they are designed rather than
		// inherited". Designed, and until now never once drawn — the **State**
		// buttons break a component's config, which leaves the layout file
		// perfectly parseable, so neither this nor the one below had any view.
		name: 'editor-vacant',
		query: 'surface=editor&theme=light&layout=none',
		size: '1000,700',
	},
	{
		// Both themes, because `docs/UI.md` §11's first bullet asks for both and
		// this state is one sentence and one control: there is nothing else on
		// the pane for a theme to get right, and the one control is the only
		// `mod-cta` this plugin draws.
		name: 'editor-vacant-dark',
		query: 'surface=editor&theme=dark&layout=none',
		size: '1000,700',
	},
	{
		// A valid layout opened from outside the layout folder
		// (`docs/features/visible-layout-files.md`): the header carries the
		// file's basename, the dropdown carries the file as an extra first
		// option labelled with its vault path, and a line under the row says no
		// character can use it from there. Light, because the line is in the
		// muted description style and light is where muted text is faintest.
		name: 'editor-outside-folder-light',
		query: 'surface=editor&theme=light&layout=outside',
		size: '1400,900',
	},
	{
		// The same state dark, which `docs/UI.md` §11 asks of every error and
		// empty state: the line is muted description text, and dark is the other
		// half of where muted text can fade.
		name: 'editor-outside-folder-dark',
		query: 'surface=editor&theme=dark&layout=outside',
		size: '1400,900',
	},
	{
		// The same state in a 380px pane, because the dropdown's selected label
		// is now a whole vault path. **`&width=380` rather than a 380-wide
		// window**, which is `sheet-narrow`'s own spelling, and chosen when
		// `--screenshot` was the only path: it floors the viewport at 500, so a
		// `380,…` frame was a 500px render cropped to 380 — and it drew this
		// row's description as cut off mid-sentence at the frame's edge, which
		// looks exactly like a line that fails to wrap. Measured in a true 380px
		// pane the row is 354 wide, the controls and the description 322 each,
		// with nothing past the row's edge.
		name: 'editor-outside-folder-narrow',
		query: 'surface=editor&theme=light&layout=outside&width=380',
		size: '520,1400',
	},
	{
		// Layouts in the folder and none open: a pane whose file was deleted from
		// outside, or a restored workspace naming a layout that is gone. The row
		// with nothing selected, and the row's own line saying what to do.
		name: 'editor-no-file',
		query: 'surface=editor&theme=light&layout=no-file',
		size: '1400,400',
	},
	{
		// A layout file that will not parse. The order is the load-bearing part:
		// the picker first, because it is how an author leaves a layout they
		// cannot edit, then the message where the tree would be — and no panel, so
		// the two-column rule reserves no empty track beside one line of error.
		name: 'editor-broken',
		query: 'surface=editor&theme=dark&layout=broken',
		size: '1400,420',
	},
	{
		// The same state light, with **Edit as JSON** under the sentence: the
		// in-app way to fix the file, and on a phone the only one
		// (`docs/features/layout-json-view.md` §2). An ordinary button, not the
		// pane's call to action.
		name: 'editor-broken-light',
		query: 'surface=editor&theme=light&layout=broken',
		size: '1400,420',
	},
	{
		// A JSON view's draft kept across a toggle (§5): the block in the
		// standing slot under **Layout file**, with **Edit as JSON**, and the
		// pane live under it.
		name: 'editor-json-draft-light',
		query: 'surface=editor&theme=light&kept=json&bar=off',
		size: '1400,500',
	},
	{
		name: 'editor-json-draft-dark',
		query: 'surface=editor&theme=dark&kept=json&bar=off',
		size: '1400,500',
	},
	/*
	 * The JSON view (`docs/features/layout-json-view.md` § In the harness), each
	 * in both themes. On the Forged in the Dark starter: one screen of layout,
	 * real formulas, so the dangling report has a formula to name.
	 */
	{
		// Clean: the bar at the top, **No changes** muted, **Apply** disabled
		// and **Discard** absent, line numbers, wrapped lines, token colors.
		name: 'json-clean-light',
		query: 'surface=json&theme=light&bar=off',
		size: '1000,600',
	},
	{
		name: 'json-clean-dark',
		query: 'surface=json&theme=dark&bar=off',
		size: '1000,600',
	},
	{
		// Not parsing: a comma missing after `name`. **Does not parse**, the
		// message line reading `Line 3: …`, and the diagnostic's gutter marker
		// and underline on line 3.
		name: 'json-error-light',
		query: 'surface=json&theme=light&json=error&bar=off',
		size: '1000,600',
	},
	{
		name: 'json-error-dark',
		query: 'surface=json&theme=dark&json=error&bar=off',
		size: '1000,600',
	},
	{
		// After an Apply that left a formula reading a removed id: the report
		// block under the bar, which stays until the next Apply or reload.
		name: 'json-dangling-light',
		query: 'surface=json&theme=light&json=dangling&bar=off',
		size: '1000,600',
	},
	{
		name: 'json-dangling-dark',
		query: 'surface=json&theme=dark&json=dangling&bar=off',
		size: '1000,600',
	},
	{
		// A phone, not parsing: the bar wraps, **Search**, **Discard** and
		// **Apply** take the 44px floor under the coarse pointer, nothing
		// scrolls sideways, and the message wraps in full.
		name: 'json-phone-light',
		query: 'surface=json&theme=light&json=error&bar=off',
		size: '380,800',
		platform: 'phone',
	},
	{
		name: 'json-phone-dark',
		query: 'surface=json&theme=dark&json=error&bar=off',
		size: '380,800',
		platform: 'phone',
	},
	{
		// A phone with CodeMirror's search panel open through **Search**, the
		// only route to it with no chord: the panel and its replace field fit
		// the width.
		name: 'json-phone-search-light',
		query: 'surface=json&theme=light&json=error&search=open&bar=off',
		size: '380,800',
		platform: 'phone',
	},
	{
		name: 'json-phone-search-dark',
		query: 'surface=json&theme=dark&json=error&search=open&bar=off',
		size: '380,800',
		platform: 'phone',
	},
	/*
	 * Character snapshots (`docs/features/character-snapshots.md`, Harness),
	 * through `harness/snapshot-pane.ts`: the real `SnapshotView` on a snapshot
	 * the take wrote of the populated sheet, each in both themes. The disabled
	 * fields' contrast is `harness/measure-snapshot-contrast.mjs`'s to measure,
	 * not a still's.
	 */
	{
		name: 'snapshot-light',
		query: 'surface=snapshot&theme=light&bar=off',
		size: '1400,2000',
	},
	{
		name: 'snapshot-dark',
		query: 'surface=snapshot&theme=dark&bar=off',
		size: '1400,2000',
	},
	{
		name: 'snapshot-phone-light',
		query: 'surface=snapshot&theme=light&bar=off',
		size: '380,1400',
		platform: 'phone',
	},
	{
		name: 'snapshot-phone-dark',
		query: 'surface=snapshot&theme=dark&bar=off',
		size: '380,1400',
		platform: 'phone',
	},
	{
		name: 'snapshot-tab-light',
		query: 'surface=snapshot&theme=light&snapshot=tab&bar=off',
		size: '1400,8800',
		frame: '.sheetsmith-tabset',
	},
	{
		name: 'snapshot-tab-dark',
		query: 'surface=snapshot&theme=dark&snapshot=tab&bar=off',
		size: '1400,8800',
		frame: '.sheetsmith-tabset',
	},
	{
		name: 'snapshot-tab-phone-light',
		query: 'surface=snapshot&theme=light&snapshot=tab&bar=off',
		size: '380,8800',
		frame: '.sheetsmith-tabset',
		platform: 'phone',
	},
	{
		name: 'snapshot-tab-phone-dark',
		query: 'surface=snapshot&theme=dark&snapshot=tab&bar=off',
		size: '380,8800',
		frame: '.sheetsmith-tabset',
		platform: 'phone',
	},
	{
		name: 'snapshot-record-light',
		query: 'surface=snapshot&theme=light&snapshot=record&bar=off',
		size: '1400,8800',
		frame: '.sheetsmith-cell:has(.sheetsmith-record-disclosure[aria-expanded=\'true\'])',
	},
	{
		name: 'snapshot-record-dark',
		query: 'surface=snapshot&theme=dark&snapshot=record&bar=off',
		size: '1400,8800',
		frame: '.sheetsmith-cell:has(.sheetsmith-record-disclosure[aria-expanded=\'true\'])',
	},
	{
		name: 'snapshot-record-phone-light',
		query: 'surface=snapshot&theme=light&snapshot=record&bar=off',
		size: '380,8800',
		frame: '.sheetsmith-cell:has(.sheetsmith-record-disclosure[aria-expanded=\'true\'])',
		platform: 'phone',
	},
	{
		name: 'snapshot-record-phone-dark',
		query: 'surface=snapshot&theme=dark&snapshot=record&bar=off',
		size: '380,8800',
		frame: '.sheetsmith-cell:has(.sheetsmith-record-disclosure[aria-expanded=\'true\'])',
		platform: 'phone',
	},
	{
		name: 'snapshot-old-light',
		query: 'surface=snapshot&theme=light&snapshot=old&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-old-dark',
		query: 'surface=snapshot&theme=dark&snapshot=old&bar=off',
		size: '1400,500',
	},
	/*
	 * The snapshots modal, direction C (`docs/features/character-snapshots.md`
	 * § The snapshots modal): every state, each in light and dark and at phone
	 * width, 380px under a coarse pointer, in both. `focus` also rests a real
	 * pointer on the first row at desktop width; a phone has no hover, so its
	 * shots show the focus ring only. `delete` is the harness's stand-in for
	 * the app's confirmation, as its name says.
	 */
	...SNAPSHOT_MODAL_SHOTS,
	...COMPENDIUM_SHOTS,
	...COMPENDIUM_EDITOR_SHOTS,
	/*
	 * The sheet's header with the `history` action beside **Open as Markdown**,
	 * under a stand-in tab strip whose snapshot tab shows the same icon.
	 */
	{
		name: 'snapshot-header-light',
		query: 'surface=snapshot&theme=light&snapshot=header&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-header-dark',
		query: 'surface=snapshot&theme=dark&snapshot=header&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-no-tail-light',
		query: 'surface=snapshot&theme=light&snapshot=no-tail&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-no-tail-dark',
		query: 'surface=snapshot&theme=dark&snapshot=no-tail&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-bad-layout-light',
		query: 'surface=snapshot&theme=light&snapshot=bad-layout&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-bad-layout-dark',
		query: 'surface=snapshot&theme=dark&snapshot=bad-layout&bar=off',
		size: '1400,500',
	},
	{
		name: 'snapshot-unresolved-light',
		query: 'surface=snapshot&theme=light&snapshot=unresolved&bar=off',
		size: '1400,700',
	},
	{
		name: 'snapshot-unresolved-dark',
		query: 'surface=snapshot&theme=dark&snapshot=unresolved&bar=off',
		size: '1400,700',
	},
	{
		name: 'snapshot-forced-colors',
		query: 'surface=snapshot&theme=light&bar=off',
		size: '1400,1200',
		flags: ['--force-high-contrast'],
	},
	/*
	 * The component picker (`docs/features/component-picker.md`), every state
	 * its Look criteria name. On `layout=canvas-demo` unless a view says
	 * otherwise: its canvas is a few hundred pixels tall where the harness
	 * layout's is four thousand, so the picker, which sits under the canvas,
	 * is on screen rather than below a frame nobody would open. It also holds a
	 * Group, so the destination dropdown is on the bar as it is on most real
	 * layouts. The frames are the open picker's own height at the view's width
	 * plus the tree under it, measured rather than inherited.
	 */
	{
		// The **Choose** row where the three old controls were.
		name: 'picker-closed',
		query: 'surface=editor&theme=light&layout=canvas-demo',
		size: '1500,1400',
	},
	{
		// Open, Card active: the bare type draws itself from an empty config.
		name: 'picker-open-light',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open',
		size: '1500,2600',
	},
	{
		name: 'picker-open-dark',
		query: 'surface=editor&theme=dark&layout=canvas-demo&picker=open',
		size: '1500,2600',
	},
	{
		// A bare Track draws from its `example` — five boxes — under the tag,
		// never from Checkbox's config.
		name: 'picker-example',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=track',
		size: '1500,2600',
	},
	{
		// An entry draws its own config, which is what it inserts: no tag.
		name: 'picker-entry',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=track:0',
		size: '1500,2600',
	},
	{
		// Card's Computed entry: a label over a single `0`, which is its
		// placeholder formula resolving, with no pill and no note line.
		name: 'picker-computed',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=card:1',
		size: '1500,2600',
	},
	{
		// A container draws the two placeholder children the picker supplies,
		// as two tabs, under the tag.
		name: 'picker-container',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=tab-set',
		size: '1500,2800',
	},
	{
		// Image declares no sample: its empty frame is the component.
		name: 'picker-image',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=image',
		size: '1500,2800',
	},
	{
		// A shape word finds Track's whole block.
		name: 'picker-search',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerQuery=box',
		size: '1500,1600',
	},
	{
		// A job word finds nothing, and the line says what does work.
		name: 'picker-no-match',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerQuery=stress',
		size: '1500,1400',
	},
	{
		// The harness layout, whose containers fill the destination dropdown,
		// with one chosen. Framed to the picker's bar, not to the pane: the
		// harness canvas is about 4000px, the picker ends near 8350, and the
		// tree under it is cut on purpose, as `editor-layout` cuts it.
		name: 'picker-destination',
		query: 'surface=editor&theme=light&picker=open&pickerInto=weapons',
		size: '1500,10400',
	},
	{
		// After **Add**: still open, the report on the bar, the new Track on
		// the canvas above and selected in the panel beside it.
		name: 'picker-after-add',
		query: 'surface=editor&theme=light&layout=canvas-demo&pickerActive=track&pickerAdd',
		size: '1500,2800',
	},
	{
		// The leaf at a laptop's height, with the list running past it: the bar
		// stays pinned at the leaf's foot, so **Add** is in reach.
		name: 'picker-bounded',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open&bounded',
		size: '1400,900',
	},
	{
		// The single-column regime: the picker takes the pane's width, still
		// under **Choose** and above the tree, the panel after both.
		name: 'picker-stacked',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open',
		size: '1190,3600',
	},
	{
		// Below the pane's missing narrow regime (`docs/BACKLOG.md` § UI).
		// `&width=` rather than a narrow window, `editor-outside-folder-narrow`'s
		// spelling, chosen when `--screenshot` floored the viewport at 500.
		name: 'picker-narrow-480',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open&width=480',
		size: '520,4600',
	},
	{
		name: 'picker-narrow-380',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open&width=380',
		size: '520,5200',
	},
	{
		name: 'picker-large-text',
		query: 'surface=editor&theme=light&layout=canvas-demo&picker=open&text=24',
		size: '1500,3600',
	},
	{
		// Forced colors: the active line takes the system selection, and the
		// list's focus ring is an outline, so both survive. The list is focused
		// after the page draws, which a detached pane cannot be.
		name: 'picker-forced-colors',
		query:
			'surface=editor&theme=light&layout=canvas-demo&pickerActive=pool&focus=.sheetsmith-picker-list',
		size: '1500,2600',
		flags: ['--force-high-contrast'],
	},
	{
		// The grid canvas's own layout (`docs/features/grid-canvas.md`):
		// two overlapping cards and a Group holding a Table, all rendered
		// live — real card faces and a real `<table>`, not the interim
		// schematic's grey blocks. Nothing selected, so `Behind` and
		// `Front` paint in layout order, `Front` on top.
		name: 'canvas-live-light',
		query: 'surface=editor&theme=light&layout=canvas-demo',
		size: '1400,1400',
	},
	{
		name: 'canvas-live-dark',
		query: 'surface=editor&theme=dark&layout=canvas-demo',
		size: '1400,1400',
	},
	{
		/*
		 * The covered-component hazard, resolved (§2): `Behind` is drawn
		 * first and `Front` overlaps it, so selecting `Behind` is the case
		 * where its own handles would be invisible without the raise —
		 * `.sheetsmith-preview-editing`'s `z-index: 1`. What to look at:
		 * `Behind`'s resize corner and selection ring sit on top of
		 * `Front`'s card, and `Front` still paints over `Behind` everywhere
		 * neither is selected.
		 */
		name: 'canvas-overlap-selected',
		query: 'surface=editor&theme=light&layout=canvas-demo&open=behind',
		size: '1400,1400',
	},
	{
		/*
		 * Mid-resize, a real pointer gesture left in flight rather than a
		 * static end state (`editor-pane.ts`'s `resizeInPlace`): the
		 * `Inventory` table's own box has genuinely grown under a real
		 * browser's layout, so its columns have real width to reflow into.
		 * §3's own claim — a component visibly reflows as its box changes,
		 * with no re-render — is a look criterion, and this is the frame
		 * that has to show it rather than assert it.
		 */
		name: 'canvas-resize',
		query: 'surface=editor&theme=light&layout=canvas-demo&resize=gear%3A150%2C0',
		size: '1400,1400',
	},
	{
		/*
		 * Mid-move, in the other theme: `Front` picked up and carried down and
		 * right, pointer still down (`editor-pane.ts`'s `dragInPlace`). What to
		 * look at is the grid drawn behind the canvas for the length of a
		 * gesture (`grid-guides.ts`) — hairlines in the gutters on the tracks the
		 * browser actually resolved, held still for the gesture — and the accent
		 * outline marking the cells the card will occupy on release. The resize
		 * view above shows the same in light.
		 */
		name: 'canvas-drag-grid',
		query: 'surface=editor&theme=dark&layout=canvas-demo&drag=front%3A180%2C120',
		size: '1400,1400',
	},
	/*
	 * **A bad drag, held by a real pointer** (`hold` below, so these are driven
	 * views). `-clamped` exists only while a gesture runs, and `-overlap` is
	 * repainted by it, so a still reaches either only with the press held:
	 * `&drag=` does that with synthetic `PointerEvent`s, and these do it with the
	 * browser's own mouse, which `setPointerCapture` and `:hover` both answer to.
	 * `Front` is the block, found by its focus token rather than by position.
	 */
	{
		// Carried past the grid's right edge: the block stops at the last column
		// and is marked `-clamped`.
		name: 'canvas-drag-clamped',
		query: 'surface=editor&theme=light&layout=canvas-demo',
		size: '1400,1400',
		hold: { at: '[data-sheetsmith-focus="preview-front"]', by: [700, 0] },
	},
	{
		// The same, in forced colors, where every border is one system colour.
		// The launch flag rather than emulated `forced-colors: active`, as every
		// forced-colors view here: emulation repaints the page's own colours but
		// not native controls, so its buttons lose the ButtonFace fill this flag
		// draws and its placeholders change colour.
		name: 'canvas-drag-clamped-forced-colors',
		query: 'surface=editor&theme=light&layout=canvas-demo',
		size: '1400,1400',
		hold: { at: '[data-sheetsmith-focus="preview-front"]', by: [700, 0] },
		flags: ['--force-high-contrast'],
	},
	{
		// Nudged left and still over `Behind`: both blocks are marked `-overlap`.
		name: 'canvas-drag-overlap-forced-colors',
		query: 'surface=editor&theme=light&layout=canvas-demo',
		size: '1400,1400',
		hold: { at: '[data-sheetsmith-focus="preview-front"]', by: [-60, 0] },
		flags: ['--force-high-contrast'],
	},
	/*
	 * **The tree** (`docs/features/layout-editor-tree.md`): nesting drawn as a
	 * narrower card and a guide per enclosing container, the fold, the row menu
	 * and a refused chord. The default layout already holds every shape these
	 * need — `Proficiencies › Weapons › Attack bonus` two containers deep, the tab
	 * set `Pages`, and `Ability checks` with its three groups — so no fixture of
	 * their own. On EDITOR_FRAME, because the tree is the whole left column.
	 */
	{
		// Everything expanded: a reviewer should be able to say each row's depth
		// without counting pixels.
		name: 'editor-tree',
		query: 'surface=editor&theme=light',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-tree-dark',
		query: 'surface=editor&theme=dark',
		size: EDITOR_FRAME,
	},
	{
		// Two containers shut: the closed chevron, the count, nothing of theirs
		// listed, and the gap to the next row the same as between two top-level
		// rows.
		name: 'editor-tree-collapsed',
		query: 'surface=editor&theme=light&collapse=proficiencies,pages',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-tree-collapsed-dark',
		query: 'surface=editor&theme=dark&collapse=proficiencies,pages',
		size: EDITOR_FRAME,
	},
	{
		// The ring on a depth-1 container row, with its guide running down
		// through what it holds.
		name: 'editor-tree-selected',
		query: 'surface=editor&theme=light&open=weapons',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-tree-selected-dark',
		query: 'surface=editor&theme=dark&open=weapons',
		size: EDITOR_FRAME,
	},
	{
		// A depth-2 row's name focused, beside a selected row in the same shot, so
		// the two rings can be told apart where they sit together.
		name: 'editor-tree-focus',
		query:
			'surface=editor&theme=light&open=weapons&focus=%5Bdata-sheetsmith-focus%3D%22edit-weapon_bonus%22%5D',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-tree-focus-dark',
		query:
			'surface=editor&theme=dark&open=weapons&focus=%5Bdata-sheetsmith-focus%3D%22edit-weapon_bonus%22%5D',
		size: EDITOR_FRAME,
	},
	{
		// The split at its narrowest, grown rather than bounded so the tree is in
		// the picture: `editor-threshold` is the same width held to the window,
		// which shows the panel and none of the tree. A two-deep card here is
		// the narrowest the tree draws one — measured 514px wide at 1210 — and it
		// has to hold its name and its two controls. 17200 against a leaf that
		// ends at 17022.
		name: 'editor-tree-threshold',
		query: 'surface=editor&theme=light&open=weapons',
		size: '1210,17200',
	},
	{
		// The app's own menu, painted by the calibrated `.menu` rules: a disabled
		// item visibly disabled, and **Remove** in the warning colour. Light only,
		// since the menu is the app's chrome and not the plugin's.
		name: 'editor-tree-menu',
		query: 'surface=editor&theme=light&menu=weapon_bonus',
		size: EDITOR_FRAME,
	},
	{
		// A same-layout paste of a container (`docs/features/component-copy-paste.md`
		// §4): the pane copies `Proficiencies` through its own Mod+C and pastes it
		// back by Mod+V. "Proficiencies 2" lands selected at the foot of the top
		// level with every child suffixed, and the panel on it. Light only: the
		// tree's rows and the panel are shot in both themes elsewhere.
		name: 'editor-paste-landed',
		query: 'surface=editor&theme=light&paste=proficiencies%3Aself',
		size: PASTE_FRAME,
	},
	{
		// A hit-dice Track copied from another layout, pasted after `Death saves`.
		// Its ids are kept where they are free, it sits at the foot of its level,
		// and the panel shows its `long rest` binding exactly as it came. The
		// notice naming what to check is not drawn by the harness, so its words
		// are asserted in `layout-editor.test.ts`.
		name: 'editor-paste-cross',
		query: 'surface=editor&theme=light&paste=death_saves%3Ahit-dice',
		size: PASTE_FRAME,
	},
	{
		name: 'editor-paste-cross-dark',
		query: 'surface=editor&theme=dark&paste=death_saves%3Ahit-dice',
		size: PASTE_FRAME,
	},
	{
		// Paste configuration of a Pool onto a Track, refused in place: the line
		// under `Death saves` names both types.
		name: 'editor-paste-refused',
		query: 'surface=editor&theme=light&paste=death_saves%3Apool%3Aconfig',
		size: PASTE_FRAME,
	},
	{
		name: 'editor-paste-refused-dark',
		query: 'surface=editor&theme=dark&paste=death_saves%3Apool%3Aconfig',
		size: PASTE_FRAME,
	},
	{
		// A chord the row cannot take: `Tools` into `Weapons`, which would put
		// Tools, a Group holding components, inside two containers, where it may
		// hold nothing. The refusal line under the row, in `canReparent`'s own
		// sentence: Tools holds components, and says to move them out first.
		name: 'editor-tree-key-refused',
		query: 'surface=editor&theme=light&treeKey=tools%3AArrowRight',
		size: EDITOR_FRAME,
	},
	{
		name: 'editor-tree-key-refused-dark',
		query: 'surface=editor&theme=dark&treeKey=tools%3AArrowRight',
		size: EDITOR_FRAME,
	},
	{
		// A valid drop, hovering: `Front` dragged onto `Gear`, a container
		// that accepts it, showing the drop highlight before release.
		name: 'canvas-tree-drag-valid',
		query: 'surface=editor&theme=light&layout=canvas-demo&treeHover=front%3Agear',
		size: '1400,1400',
	},
	{
		// A valid drop, completed: the same pair as `canvas-tree-drag-valid`
		// released rather than left hovering, so `Front` actually lands
		// inside `Gear`'s own subgrid — `docs/features/grid-canvas.md` §5's
		// placement rule photographed rather than only asserted by
		// `reparent.test.ts`. What to look at: `Front` sits at `Gear`'s own
		// column 1, below `Inventory` rather than overlapping it, even
		// though `Front`'s own top-level column (3) no longer exists in
		// `Gear`'s 6-wide grid.
		name: 'canvas-tree-drag-complete',
		query: 'surface=editor&theme=light&layout=canvas-demo&treeDrop=front%3Agear',
		size: '1400,1400',
	},
	{
		// A refused drop: `Front` over `Inventory`, a Table rather than a
		// container, which shows the inline message in place rather than the
		// drag being silently ignored. Held over the row rather than released,
		// since a browser fires no drop there and the message shows while the
		// pointer rests on the row.
		name: 'canvas-tree-drag-refused',
		query: 'surface=editor&theme=light&layout=canvas-demo&treeDrop=front%3Ainventory',
		size: '1400,1400',
	},
	{
		/*
		 * **The canvas filled with each component's own sample values**
		 * (`docs/features/preview-sample-values.md`), which is what a pane now
		 * opens on. The whole sample layout rather than the small canvas demo
		 * above, because the rules a sample follows are checked *across* the
		 * catalog: no two neighbouring numbers equal, a Track part-marked, a
		 * Pool below its max with a buffer, a Table showing both states of a flag
		 * column, and no filled component overflowing the placement it fits when
		 * empty — which is the failure this feature exists to reveal and the one
		 * it must not introduce.
		 *
		 * The frame is the canvas rather than the pane: 3900 against a canvas
		 * that ends just under 3800 at this width, so the tree and the panel
		 * below and beside it are cut. That is deliberate here, the same cut
		 * `editor-modifiers` makes the other way round — this view's subject is
		 * what is drawn in the cells, and `editor-light` above is where the whole
		 * pane is photographed.
		 */
		name: 'canvas-samples-light',
		query: 'surface=editor&theme=light',
		size: '1500,3900',
	},
	{
		name: 'canvas-samples-dark',
		query: 'surface=editor&theme=dark',
		size: '1500,3900',
	},
	{
		// The same layout with the toggle pressed off, which is the comparison
		// the two above are read against: every card back to what a brand-new
		// character sees, and byte for byte the canvas that shipped before this
		// feature. Image and the two containers are the ones to look at — they
		// declare no sample, so they are identical in all three shots.
		name: 'canvas-samples-off',
		query: 'surface=editor&theme=light&samples=off',
		size: '1500,3900',
	},
	{ name: 'settings-light', query: 'surface=settings&theme=light', size: '1000,520' },
	{ name: 'settings-dark', query: 'surface=settings&theme=dark', size: '1000,520' },
	/*
	 * The narrow regime, and until now the tab had none — which made `UI.md`
	 * §11's claim that the set covers "the narrow reflow on each" of the three
	 * screens false for this one.
	 *
	 * The two shots above run at the Full frame, where Obsidian's
	 * `--setting-group-max-width` caps the group at 700px and the description
	 * column is 464px. Nothing wraps awkwardly there, which is exactly why it
	 * proves nothing: **every wrapping question on this tab lives below the cap**,
	 * where the column is 286px and both folder descriptions run to four lines.
	 * That is where a quoted app path wraps after its arrows (`UI.md` §9: each
	 * arrow is bound to the label before it, so a line may end on an arrow and
	 * never begins with one), and where any measurement of it has to be taken.
	 *
	 * `1000,620` rather than the 520 above: the card's bottom sits at 556px at
	 * this width, and the harness bar rewraps to a second row at some widths
	 * (its own § UI row), which a 560px frame would let eat the last row.
	 */
	{
		name: 'settings-620-light',
		query: 'surface=settings&theme=light&width=620',
		size: '1000,620',
	},
	{
		name: 'settings-620-dark',
		query: 'surface=settings&theme=dark&width=620',
		size: '1000,620',
	},
	{
		// The stylesheet carries five `prefers-reduced-motion` blocks and the
		// gesture code two more branches, and none of it was ever rendered —
		// the unit tests cover the script paths, but nothing looked at what
		// the CSS does. A still cannot show motion; it can show a control
		// that lost a transform it needed for its resting state, which is the
		// failure a reduced-motion block actually risks.
		name: 'sheet-reduced-motion',
		query: 'surface=sheet&theme=dark',
		size: '1400,900',
		flags: ['--force-prefers-reduced-motion'],
	},
	{
		/*
		 * **Focus on a Passport's identity field**, which `docs/UI.md` §11 asks for
		 * on every interactive element and which no shot had: `sheet-focus` focuses
		 * a card's `<select>`, so the only focus treatment ever photographed was
		 * the one a native menu draws. A passport adds a field per identity value,
		 * and its treatment is the shared transparent-field list — an accent border
		 * over the page background — which is exactly the kind of rule that goes
		 * missing without anyone noticing (that list lost four declarations once
		 * and every gate stayed green).
		 */
		name: 'sheet-passport-focus',
		query: 'surface=sheet&theme=light&focus=.sheetsmith-passport-input',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **And on the picture's reference field**, which is the other control the
		 * face adds. It is Image's own field and Image's own focus rule, and
		 * neither had been photographed either: this one is worth its own frame
		 * because the field is *inert and transparent at rest* and takes both the
		 * press and its colour back on focus, so a still of it focused is the only
		 * way to see that the reference is legible over whatever is behind it.
		 */
		name: 'sheet-passport-picture-focus',
		query:
			'surface=sheet&theme=light&focus=.sheetsmith-passport%20.sheetsmith-image-input',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The first hover shot this instrument has ever taken**, and the frame a
		 * design question turns on: a passport draws a 22px bold read-only name
		 * over 13px editable values, and neither has chrome at rest. Whether that
		 * reads correctly depends on what hover reveals — the field takes a border
		 * and the page background, and the name takes nothing — so the state that
		 * answers it is the pointer resting on a field with the name beside it.
		 *
		 * Hovered rather than queried, because `:hover` matches on the real pointer
		 * position and nothing in the page can move it. `shootDriven` below is the
		 * whole of what that costs.
		 */
		name: 'sheet-passport-hover',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		hover: '.sheetsmith-passport-input',
	},
	{
		/*
		 * **Focus on the name**, the largest control on a sheet and, until the
		 * owner's reversal made it a stored value, not a control at all. It is
		 * chromeless at rest so it reads as a headline, which makes the focused
		 * frame the one that says it is a field.
		 *
		 * It also photographs the thing a shot caught and no gate did: the class
		 * carrying the headline rank was unscoped and lost its `font-size` to
		 * Obsidian's own `input[type='text']` — 13px where 28px was meant, on the
		 * one control whose entire job is to be the largest thing on the card.
		 */
		name: 'sheet-passport-name-focus',
		query: 'surface=sheet&theme=light&focus=.sheetsmith-passport-name-input',
		size: SHEET_FRAME,
	},
	{
		/*
		 * The name hovered, which is the other half of the same question: a
		 * chromeless headline that is in fact a field has to say so before the
		 * press, and hover is where it does — the shared transparent-field
		 * treatment, the same one a table cell and a record's name take.
		 */
		name: 'sheet-passport-name-hover',
		query: 'surface=sheet&theme=light',
		size: SHEET_FRAME,
		hover: '.sheetsmith-passport-name-input',
	},
	{
		/*
		 * **A list field's own part focused**, the state the owner's
		 * refinement made focus-triggered rather than always-visible turns on
		 * (`docs/features/passport-field-lists.md`, "Showing the delete
		 * control: focus, not hover, not always"). The resting state alone
		 * cannot show a delete control that only exists while a reader's
		 * attention is on that one part, and no other shot exercises
		 * `:focus-within` on `.sheetsmith-passport-part` — so this is the one
		 * place a design review can see it appear at all, and check that the
		 * sibling part's own delete stays hidden beside it.
		 */
		name: 'sheet-passport-list-part-focus',
		query:
			'surface=sheet&theme=light&focus=.sheetsmith-passport-list%20.sheetsmith-passport-input',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The same part's delete armed**, against the bare card background
		 * `.sheetsmith-passport-list` sits on now — the group tint this shot
		 * was first added to check against was itself withdrawn at a later
		 * land stop (`docs/features/passport-field-lists.md`, "Grouping:
		 * tried, and withdrawn"), so what this checks today is narrower but
		 * still real: the armed part's own reddened border and red-mixed
		 * delete-button fill stay legible directly against the card, and the
		 * sibling part's own delete control stays hidden beside it. `&focus=`
		 * first, since the button does not exist to press at all until its
		 * part has focus.
		 */
		name: 'sheet-passport-list-part-armed',
		query:
			'surface=sheet&theme=light&focus=.sheetsmith-passport-list%20.sheetsmith-passport-input&press=.sheetsmith-passport-part-remove',
		size: SHEET_FRAME,
	},
	{
		// The same armed state, in the theme its own contrast has to hold in
		// as well — the armed fill is derived from `--background-primary`
		// against `--background-secondary`'s card, and both are a different
		// colour in each theme.
		name: 'sheet-passport-list-part-armed-dark',
		query:
			'surface=sheet&theme=dark&focus=.sheetsmith-passport-list%20.sheetsmith-passport-input&press=.sheetsmith-passport-part-remove',
		size: SHEET_FRAME,
	},
	{
		/*
		 * **A wikilink refused at the commit**, which is a whole class of refusal no
		 * fixture can hold: `editable.ts` reports one on *blur*, so the sentence
		 * exists only after somebody types and looks away. Nothing in a stored body
		 * could stand in for it, because a note that already holds a link is
		 * rendered and carried rather than corrected (SPEC §10) — the message is for
		 * the reader typing one now.
		 *
		 * `&type=` is what makes it reachable, and this is its live consumer. It was
		 * added for a rename collision that the owner's reversal removed; the
		 * capability survives because Constraint 2's refusal is the same shape and
		 * reaches four other components' commits besides.
		 *
		 * On the *name*, which is where the reversal put it: it is an entry in the
		 * same fence as the values now, so it takes the same sentence. The frame
		 * shows the whole shape of the decision — the reader's own text kept in the
		 * field, the sentence under it, and the picture and every value still live.
		 */
		name: 'sheet-passport-link-refused',
		query:
			'surface=sheet&theme=light&type=.sheetsmith-passport-name-input%7C%5B%5BThora%5D%5D',
		size: SHEET_FRAME,
	},
	{
		/*
		 * The **Add** form, open under the one declared row still on offer, so
		 * the rule between the list and the form is in a shot and so is the
		 * form's own shape: two labelled fields and one button, in the panel's
		 * clothes rather than a second surface inside it.
		 */
		name: 'sheet-track-add-form',
		query: `surface=sheet&theme=light&${TRACK_ADD_TRIGGER}`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * The same form in the dark palette, on `sheet-modifier-form-dark`'s own
		 * argument: the panel is this plugin's own surface, so what a reviewer
		 * checks is its palette in each theme rather than borrowed chrome.
		 */
		name: 'sheet-track-add-form-dark',
		query: `surface=sheet&theme=dark&${TRACK_ADD_TRIGGER}`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * **A rename refused at the commit**, which is a class of surface no
		 * stored body can hold: the sentence exists only after somebody types a
		 * name that is already taken and looks away, so `&type=` is the only
		 * route to it (`docs/UI.md` §11). Typing `d6` over the character's own
		 * row collides with the declared `d6` one column up.
		 *
		 * What to look at is that the message is *drawn* at all: it was
		 * announced and not drawn, so the card showed two rows reading `d6`
		 * with nothing on screen saying why the second was not taken.
		 */
		name: 'sheet-track-rename-refused',
		query:
			'surface=sheet&theme=light&type=.sheetsmith-track-row-name-input%7Cd6',
		size: SHEET_FRAME,
	},
	{
		/*
		 * A row armed for removal, **on the mixed card rather than the one that
		 * is all the character's**. Clocks would arm just as well and says less:
		 * the picker's whole job here is that it lists two kinds of row in one
		 * list — the declared character-owned ones first, then the ones the
		 * character named — and what is worth photographing is an armed line
		 * against its unarmed neighbours of the *other* kind. It is also the one
		 * delete in this plugin whose target does not come back, so what to
		 * check is that the armed line reads as heavier than the lines around it
		 * without having become a second gesture.
		 */
		name: 'sheet-track-remove-armed',
		query: `surface=sheet&theme=light&${TRACK_REMOVE_TRIGGER}&press=.sheetsmith-panel-line`,
		size: SHEET_FRAME,
	},
	{
		/*
		 * **The refused rename in forced colors, because that is where its
		 * treatment was decided.** The message drops `.sheetsmith-error`'s box
		 * and keeps a leading border, on the argument that the border is the
		 * one channel that survives this mode — every foreground repaints to
		 * one system colour, so the red says nothing here and the bar is the
		 * whole of what marks the line as a refusal.
		 *
		 * That argument rested on a rendering nothing rendered: the view was
		 * shot into a scratch directory to check it and then thrown away, which
		 * is the situation `docs/UI.md` §11 keeps being rewritten about. **An
		 * argument that rests on a rendering owes a registered picture of it**,
		 * or the next person to touch the rule has only the comment.
		 */
		name: 'sheet-track-rename-refused-forced-colors',
		query:
			'surface=sheet&theme=light&type=.sheetsmith-track-row-name-input%7Cd6',
		size: SHEET_FRAME,
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **The add control pinned to the foot of the card**
		 * (`docs/features/table-add-row-pinned-bottom.md`), on the `pinned-add`
		 * state's own sheet rather than the populated one: the control can only be
		 * seen at a cell's foot in a cell taller than its rows, and nothing on the
		 * populated sheet makes one. Tall open Tables with and without a totals row
		 * beside a closed one that must not have moved, the same two with more rows
		 * than their placement, two Record sets, an empty open Table and a wide one.
		 *
		 * Its own frame, 1500 against a measured 1460: it is a fixture sheet, not
		 * the populated one, so SHEET_FRAME's number does not apply.
		 */
		name: 'sheet-pinned-add',
		query: 'surface=sheet&theme=light&state=pinned-add',
		size: '1400,1500',
	},
	{
		name: 'sheet-pinned-add-dark',
		query: 'surface=sheet&theme=dark&state=pinned-add',
		size: '1400,1500',
	},
	{
		/*
		 * Forced colors, where the rule is one system colour, the hover is dropped
		 * and the inset focus ring is the one signal the control has. Focused so the
		 * ring is in the picture.
		 */
		name: 'sheet-pinned-add-forced-colors',
		query: 'surface=sheet&theme=light&state=pinned-add&focus=.sheetsmith-table-add-button',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		/*
		 * **A container narrower than the wide Table, scrolled to each end.** The
		 * control is outside the scroller, so its label has to be fully in view at
		 * both. 520 was the narrowest a shot could honestly show when this was
		 * added (the 500px floor), so the table is made wide enough to scroll at it.
		 */
		name: 'sheet-pinned-add-scrolled-left',
		query: `${WIDE}left`,
		size: '620,1500',
	},
	{
		name: 'sheet-pinned-add-scrolled-right',
		query: `${WIDE}right`,
		size: '620,1500',
	},
	{
		/*
		 * **Character forms** (`docs/features/character-forms.md`): a Moon druid's
		 * sheet with Brown Bear in play, so the tint is on a Card set, a Table and
		 * a Card at once, and beside it the three that must not tint — Perception,
		 * where the druid's own number is higher; Speed, with no derived; and an
		 * initiative an item raises, which keeps the shape-only mark alone.
		 */
		name: 'sheet-forms-light',
		query: 'surface=sheet&theme=light&state=forms',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-dark',
		query: 'surface=sheet&theme=dark&state=forms',
		size: '1400,1500',
	},
	{
		// The block's own reflow at a phone's width: the picker on a line of its
		// own, each stat on its own line, the action table wrapping its cells.
		// Measured off `document.body` with the harness built: 3009 at 380, the
		// `checks` Roster's tag ending at 2646, past the 2600 this was. 3200.
		name: 'sheet-forms-narrow',
		query: 'surface=sheet&theme=light&state=forms&width=380',
		size: '380,3200',
	},
	// No form active: the empty state, Choosing one spends a use, no Revert, and
	// a brief of each form — and the rest of the In play polish's views
	// (`docs/features/stat-block-in-play-polish.md`), each in four palettes.
	...formsPolishViews(),
	// A placed box that scrolls says more is below, and says nothing at the end.
	...placedScrollCueViews(),
	// A companion block read until Edit, and behind it, in five presentations.
	...companionViews(),
	// Prose drawn through the markdown pass, on the canvas and on the sheet.
	...markdownViews(),
	{
		// Both on by hand: the picker's extra line, the report and both blocks.
		name: 'sheet-forms-two-on',
		query: 'surface=sheet&theme=light&state=forms-two',
		size: '1400,1700',
	},
	{
		// Every form, Brown Bear open under its line.
		name: 'sheet-forms-library',
		query: 'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-switch',
		size: '1400,1700',
	},
	{
		// A form at 0, still active: the number alone, no error colour and no sentence.
		name: 'sheet-forms-zero-hp',
		query: 'surface=sheet&theme=light&state=forms-zero',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-forced-colors',
		query: 'surface=sheet&theme=light&state=forms',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'sheet-forms-contrast-more',
		query: 'surface=sheet&theme=light&state=forms',
		size: '1400,1500',
		media: { 'prefers-contrast': 'more' },
	},
	{
		// Every form under more contrast: the attack table's frame, the tiles'
		// and the open form's rule at the darkened edge, on the edit face.
		name: 'sheet-forms-library-contrast-more',
		query: 'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-switch',
		size: '1400,1700',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-forms-library-contrast-more-dark',
		query: 'surface=sheet&theme=dark&state=forms&press=.sheetsmith-stat-block-switch',
		size: '1400,1700',
		media: { 'prefers-contrast': 'more' },
	},
	{
		// **Every form** in both palettes and at a phone's width, the edit form
		// drawn through the same anatomy as In play: Brown Bear open, Wolf closed
		// with its vitals on its line.
		name: 'sheet-forms-library-dark',
		query: 'surface=sheet&theme=dark&state=forms&press=.sheetsmith-stat-block-switch',
		size: '1400,1700',
	},
	{
		name: 'sheet-forms-library-narrow',
		query: 'surface=sheet&theme=light&state=forms&width=380&press=.sheetsmith-stat-block-switch',
		size: '380,3000',
		frame: '.sheetsmith-stat-block',
	},
	{
		// The forms sample's Abilities Card set selected in the editor: **Short
		// label** under **Label**, and each entry's **Short** on its detail line
		// with the one footnote under the list (`docs/features/published-name-labels.md`).
		name: 'editor-forms-short-labels',
		query: 'surface=editor&theme=light&state=forms&open=abilities',
		size: '1500,2000',
	},
	{
		// Every form with every form closed, so each line's vitals summary shows.
		name: 'sheet-forms-library-closed',
		query:
			'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-switch&press=.sheetsmith-record-disclosure',
		size: '1400,1700',
	},
	{
		// Traits open In play: the prose rendered, a trait's bold-italic name as its
		// lead-in, and the indent under the disclosure.
		name: 'sheet-forms-traits',
		query: 'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-disclosure',
		size: '1400,1700',
	},
	{
		/*
		 * **Stat block zones** (`docs/features/stat-block-zones.md`): Brown Bear in
		 * play with its picture, its Attacks table and the aliased Claws link, its
		 * Actions features with a usage and a list, its collapsed Traits, and the
		 * Reactions block no zone owns, drawn after the zones as not in this layout.
		 */
		name: 'sheet-forms-zones',
		query: 'surface=sheet&theme=light&state=forms',
		size: '1400,1700',
		frame: '.sheetsmith-stat-block',
	},
	{
		name: 'sheet-forms-zones-dark',
		query: 'surface=sheet&theme=dark&state=forms',
		size: '1400,1700',
	},
	{
		// At a phone's width: the thumbnail wraps with the title, the features
		// read in their own markdown, the table wraps its cells.
		name: 'sheet-forms-zones-narrow',
		query: 'surface=sheet&theme=light&state=forms&width=380',
		size: '380,3000',
	},
	{
		// The Fate-style mook in play, every zone empty: its head and vitals and
		// nothing else, no heading, no box, no None yet.
		name: 'sheet-forms-zones-empty',
		query: 'surface=sheet&theme=light&state=forms-mook',
		size: '1400,2000',
		frame: '.sheetsmith-stat-block',
	},
	{
		// Every form, Brown Bear open: the Picture section, the editing table, each
		// entry a line of name, usage and delete over its text, Traits drawn open,
		// and the drift read-only.
		name: 'sheet-forms-zones-library',
		query: 'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-switch',
		size: '1400,2600',
		frame: '.sheetsmith-stat-block',
	},
	{
		// A second Traits heading and a line above the first heading: each drift
		// block under its own heading and its own sentence.
		name: 'sheet-forms-zones-drift',
		query: 'surface=sheet&theme=light&state=forms-drift',
		size: '1400,1900',
		frame: '.sheetsmith-stat-block',
	},
	{
		// Attacks holding prose: the zone's error and the prose under it, and every
		// other zone still drawn.
		name: 'sheet-forms-zones-error',
		query: 'surface=sheet&theme=light&state=forms-error',
		size: '1400,1700',
	},
	{
		// Two forms on, so each form's own name row carries its own picture.
		name: 'sheet-forms-picture',
		query: 'surface=sheet&theme=light&state=forms-two',
		size: '1400,2400',
	},
	{
		// A picture naming no file: no thumbnail, and the painter's sentence under
		// the head.
		name: 'sheet-forms-picture-missing',
		query: 'surface=sheet&theme=light&state=forms-missing',
		size: '1400,1700',
	},
	{
		/*
		 * **One shot per zone option, its editor label beside the sheet it
		 * produces.** `collapsed` on: Traits closed in play, and **Collapsed in
		 * play** ticked on its card in the pane beside.
		 */
		name: 'sheet-forms-zone-collapsed',
		query: 'surface=both&theme=light&state=forms&open=wild_shape',
		size: '1500,5200',
	},
	{
		// `collapsed` off: Traits open in play with a plain heading, and the box
		// unticked beside it.
		name: 'sheet-forms-zone-expanded',
		query: 'surface=both&theme=light&state=forms-expanded&open=wild_shape',
		size: '1500,5200',
	},
	{
		// The Zones field: each zone a stacked card, the built-ins marked Built in.
		name: 'editor-stat-block-zones',
		query: 'surface=editor&theme=light&state=forms&open=wild_shape',
		size: '1400,4200',
		frame: '.sheetsmith-list-zones',
	},
	{
		name: 'editor-stat-block-zones-narrow',
		query: 'surface=editor&theme=light&state=forms&open=wild_shape&width=380',
		size: '380,8000',
		frame: '.sheetsmith-list-zones',
	},
	{
		// The form tag at the app's own 15px body (the first small fix): the pill
		// on each tinted card's bottom inline-end corner, inside by its padding
		// alone, checked by `measure-form-tag.mjs`.
		name: 'sheet-forms-tag-text-15',
		query: 'surface=sheet&theme=light&state=forms&text=15',
		size: '1400,1700',
		frame: '.sheetsmith-grid',
	},
	/*
	 * **Form tint colour** (`docs/features/form-tint-colour.md`): Brown Bear in
	 * play in each of the theme's named colours, in both palettes, through
	 * `&tint=` on Wild Shape, every one at an explicit frame so a scoped run
	 * draws what a full one draws. `sheet-forms-light` and `-dark` are the accent
	 * pair. The tag is the neutral chip with a coloured edge in every one.
	 */
	...TINT_COLOURS.filter((colour) => colour !== 'accent').flatMap((colour) => [
		{
			name: `sheet-forms-tint-${colour}`,
			query: `surface=sheet&theme=light&state=forms&tint=${colour}`,
			size: '1400,1500',
		},
		{
			name: `sheet-forms-tint-${colour}-dark`,
			query: `surface=sheet&theme=dark&state=forms&tint=${colour}`,
			size: '1400,1500',
		},
	]),
	{
		// More contrast at yellow, the tightest colour: no fill on the box or the
		// tag, a 2px edge on the box, the tag's edge kept in colour.
		name: 'sheet-forms-tint-contrast-more',
		query: 'surface=sheet&theme=light&state=forms&tint=yellow',
		size: '1400,1500',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-forms-tint-contrast-more-dark',
		query: 'surface=sheet&theme=dark&state=forms&tint=yellow',
		size: '1400,1500',
		media: { 'prefers-contrast': 'more' },
	},
	{
		// Forced colors at green: the box, the row and the tag as before, and the
		// head's rule the mode's plain line, no hue.
		name: 'sheet-forms-tint-forced-colors',
		query: 'surface=sheet&theme=light&state=forms&tint=green',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		// Brown Bear orange raising Hit points' ceiling: a Pool stamps no host, so
		// the tint and the tag land on its placed box, the case
		// `measure-form-tag.mjs` measures beside the cards.
		name: 'sheet-forms-tint-pool',
		query: 'surface=sheet&theme=light&state=forms-tint-pool&tint=orange',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-tint-pool-dark',
		query: 'surface=sheet&theme=dark&state=forms-tint-pool&tint=orange',
		size: '1400,1500',
	},
	{
		// Brown Bear orange lengthening Rage's run by one: a Track stamps no host,
		// so the tag lands on its placed box, the case `measure-form-tag.mjs`
		// measures beside the cards and the Pool.
		name: 'sheet-forms-tint-track',
		query: 'surface=sheet&theme=light&state=forms-tint-track&tint=orange',
		size: '1400,1500',
	},
	{
		// The Wolf adding to the Constitution score of the `checks` Roster and to
		// none of its rows: the pill tinted, the Concentration row not, and the
		// card's tag flush under that untinted last row — the score-only case Cat Form's
		// Strength is (`docs/features/character-forms.md`).
		name: 'sheet-forms-roster-score',
		query: 'surface=sheet&theme=light&state=forms-roster-score',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-roster-score-dark',
		query: 'surface=sheet&theme=dark&state=forms-roster-score',
		size: '1400,1500',
	},
	/*
	 * The `checks` Roster drawn as one table with Brown Bear on
	 * (`docs/features/character-forms.md`, "A Roster's band head"): the
	 * Constitution band tinted with Concentration, closed on all four sides
	 * and tagged once at the start of the reading's line, clear of the name,
	 * the score and the reading; the Wisdom band untinted with Insight tinted and untagged. Framed
	 * on the Roster, in each mode and at a true 380.
	 */
	{
		name: 'sheet-forms-roster-band',
		query: 'surface=sheet&theme=light&state=forms-roster-band',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
	},
	{
		name: 'sheet-forms-roster-band-dark',
		query: 'surface=sheet&theme=dark&state=forms-roster-band',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
	},
	{
		name: 'sheet-forms-roster-band-narrow',
		query: 'surface=sheet&theme=light&state=forms-roster-band&width=380',
		size: '380,3200',
		frame: '[data-sheetsmith-component="checks"]',
	},
	{
		name: 'sheet-forms-roster-band-contrast-more',
		query: 'surface=sheet&theme=light&state=forms-roster-band',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-forms-roster-band-forced-colors',
		query: 'surface=sheet&theme=light&state=forms-roster-band',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
		flags: ['--force-high-contrast'],
	},
	{
		// The Roster one column wide, the one width at which the score and the
		// reading wrap under the name: the tag falls back to the name's line,
		// the reading's line start being where they now sit.
		name: 'sheet-forms-roster-band-onecol',
		query: 'surface=sheet&theme=light&state=forms-roster-band&place=checks:1,1',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
	},
	{
		// The Wolf alone adding to Constitution's score: the band head the only
		// tinted box, closed on all four sides, its tag on the reading's line.
		name: 'sheet-forms-roster-band-score',
		query: 'surface=sheet&theme=light&state=forms-roster-band-score',
		size: '1400,1500',
		frame: '[data-sheetsmith-component="checks"]',
	},
	/*
	 * Brown Bear on with a tinted row at each corner a class decides
	 * (`docs/features/character-forms.md`, "A row at a corner of its
	 * scroller"): Saving throws' Constitution above a totals foot and Skills'
	 * Stealth above an open table's add control, both square at the bottom, and
	 * the headless `checks` Roster's Constitution band rounded at the top. Each
	 * mode, since forced colors draws those corners on a layer of its own.
	 */
	{
		name: 'sheet-forms-tint-corners',
		query: 'surface=sheet&theme=light&state=forms-tint-corners&tint=orange',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-tint-corners-dark',
		query: 'surface=sheet&theme=dark&state=forms-tint-corners&tint=orange',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-tint-corners-forced-colors',
		query: 'surface=sheet&theme=light&state=forms-tint-corners&tint=orange',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		// Brown Bear orange and Wolf green on by hand: Initiative, which both add
		// to, in the accent; Strength and Constitution orange and Dexterity green
		// in one Card set whose one tag names both, in the accent.
		name: 'sheet-forms-tint-two-on',
		query: 'surface=sheet&theme=light&state=forms-tint-two&tint=green',
		size: '1400,1500',
	},
	/*
	 * The two-on name rows' rules in the other three palettes
	 * (`docs/features/stat-block-in-play-polish.md` §2): each row's own colour
	 * in the dark theme, the 2px edge kept under more contrast, and the mode's
	 * plain 1px line in forced colors. The one-form head rule already has its
	 * four in the colour shots, their more-contrast pair and the forced one.
	 */
	{
		name: 'sheet-forms-tint-two-on-dark',
		query: 'surface=sheet&theme=dark&state=forms-tint-two&tint=green',
		size: '1400,1500',
	},
	{
		name: 'sheet-forms-tint-two-on-contrast-more',
		query: 'surface=sheet&theme=light&state=forms-tint-two&tint=green',
		size: '1400,1500',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-forms-tint-two-on-forced-colors',
		query: 'surface=sheet&theme=light&state=forms-tint-two&tint=green',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		// Every form, Brown Bear open on its Tint section: the dropdown on Orange
		// and its swatch.
		name: 'sheet-forms-tint-library',
		query: 'surface=sheet&theme=light&state=forms-tint&tint=green&press=.sheetsmith-stat-block-switch',
		size: '1400,1500',
	},
	{
		// The Thug in play holding `Tint: brown`: tinted in the block's green, and
		// the sentence under the head.
		name: 'sheet-forms-tint-error',
		query: 'surface=sheet&theme=light&state=forms-tint-error&tint=green',
		size: '1400,1500',
	},
	{
		// The same form under Every form, Brown Bear closed and the Thug opened: the
		// disabled `"brown" (not a tint)` option selected, and the sentence under
		// the dropdown.
		name: 'sheet-forms-tint-error-library',
		query:
			'surface=sheet&theme=light&state=forms-tint-error&tint=green&press=.sheetsmith-stat-block-switch&press=.sheetsmith-stat-block-record:nth-child(1)%20.sheetsmith-record-disclosure&press=.sheetsmith-stat-block-record:nth-child(3)%20.sheetsmith-record-disclosure',
		size: '1400,1500',
	},
	{
		// The layout's own `tint` outside the list: the whole block drawn, Brown
		// Bear in its own orange, and the one *Tint is "brown"* line under the head.
		name: 'sheet-forms-tint-layout-error',
		query: 'surface=sheet&theme=light&state=forms-tint&tint=brown',
		size: '1400,1500',
	},
	{
		// At a phone's width: the head's green rule under the title as it wraps.
		name: 'sheet-forms-tint-narrow',
		query: 'surface=sheet&theme=light&state=forms-tint&tint=green&width=380',
		size: '380,3000',
	},
	{
		// And the Tint section's dropdown and swatch at that width.
		name: 'sheet-forms-tint-library-narrow',
		query: 'surface=sheet&theme=light&state=forms-tint&tint=green&width=380&press=.sheetsmith-stat-block-switch',
		size: '380,3000',
		frame: '.sheetsmith-stat-block',
	},
	{
		// The two fields in the layout editor, Tint on green, Tint per record on.
		name: 'editor-stat-block-tint',
		query: 'surface=editor&theme=light&state=forms-tint&open=wild_shape&tint=green',
		size: '1400,4200',
		frame: '.sheetsmith-component-form',
	},
	{
		// A hand-edited `brown`: the dropdown holding it disabled with the message
		// under it, and the canvas still drawing the block.
		name: 'editor-stat-block-tint-error',
		query: 'surface=editor&theme=light&state=forms-tint&open=wild_shape&tint=brown',
		size: '1400,4200',
	},
	{
		// HP below 0 names the stored number (the fourth small fix).
		name: 'sheet-forms-below-zero',
		query: 'surface=sheet&theme=light&state=forms-below',
		size: '1400,1700',
	},
	{
		// A record body's edit box grown to its text (the second small fix):
		// under Every form, a paragraph and a half typed into Traits and committed,
		// then the box focused, so the field is on screen holding four lines past
		// its two-line floor. Framed to the open form's Traits zone.
		name: 'sheet-forms-body-grows',
		query:
			'surface=sheet&theme=light&state=forms&press=.sheetsmith-stat-block-switch&type=.sheetsmith-stat-block-detail%20.sheetsmith-stat-block-zone-text%20textarea|The%20bear%20has%20advantage%20on%20Wisdom%20(Perception)%20checks%20that%20rely%20on%20smell%2C%20and%20it%20tracks%20a%20wounded%20creature%20for%20miles%20through%20rain%2C%20snow%20and%20running%20water.%0A%0AIt%20forages%20at%20dusk%20and%20sleeps%20through%20the%20worst%20of%20winter.&focus=.sheetsmith-stat-block-detail%20.sheetsmith-stat-block-zone-text%20textarea',
		size: '1400,2600',
		frame: '.sheetsmith-stat-block-detail .sheetsmith-stat-block-zone-text',
	},
	{
		/*
		 * **Grouped Record sets** (`docs/features/record-set-groups.md`), on the
		 * `record-groups` state's own sheet: lists with neighbours above, below and
		 * beside them, so a collapse that moved anything would show. Every group
		 * open, then the first header drawn pressed shut. The frame is the fixture
		 * sheet's, not the populated one's.
		 */
		name: 'sheet-record-groups',
		query: 'surface=sheet&theme=light&state=record-groups',
		size: '1400,1900',
	},
	{
		name: 'sheet-record-groups-dark',
		query: 'surface=sheet&theme=dark&state=record-groups',
		size: '1400,1900',
	},
	{
		/*
		 * The same sheet at `prefers-contrast: more`, both palettes, because the
		 * record group's outline and its header's rule are the one contrast block
		 * the populated sheet cannot show: no grouped list is on it. The rest of
		 * the sheet's blocks are in `sheet-contrast-more` and its dark twin.
		 */
		name: 'sheet-record-groups-contrast-more',
		query: 'surface=sheet&theme=light&state=record-groups',
		size: '1400,1900',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-record-groups-contrast-more-dark',
		query: 'surface=sheet&theme=dark&state=record-groups',
		size: '1400,1900',
		media: { 'prefers-contrast': 'more' },
	},
	{
		name: 'sheet-record-groups-collapsed',
		query:
			'surface=sheet&theme=light&state=record-groups&press=.sheetsmith-record-group-toggle',
		size: '1400,1900',
	},
	{
		/*
		 * **Sorted lists** (`docs/features/sorted-entries.md` § Held by looking), on
		 * the `sorted` state's own sheet. Sorted gear is sorted by Worn, on first,
		 * then Weight, high to low: arrows and ranks in two headings, the first
		 * under Worn's hidden heading. Gear in note order is the same Table and the
		 * same rows unsorted, so the button at rest is beside it sorted. Below,
		 * Sorted spells by Level then Name, with its line under the list, beside a
		 * grouped list sorted by Name inside each group.
		 */
		name: 'sheet-sorted-light',
		query: 'surface=sheet&theme=light&state=sorted',
		size: '1400,1400',
	},
	{
		name: 'sheet-sorted-dark',
		query: 'surface=sheet&theme=dark&state=sorted',
		size: '1400,1400',
	},
	{
		/*
		 * **Children reach the foot of a row a neighbour made taller** (SPEC §8;
		 * `rowFillSamples` says what each row holds, and
		 * `harness/measure-row-fill.mjs` measures it). Abilities' four cards and
		 * Senses' two end level with Proficiency bonus beside them; Saving throws,
		 * whose own cards set row 2, is the control; Defenses' card, two groups
		 * in, ends level with Movement. Narrow, the sheet is one column and every
		 * cell is its content, so nothing has slack to fill. Measured off
		 * `document.body`, harness built first: **996** at 1400, **1762** at 380.
		 */
		name: 'sheet-row-fill-light',
		query: 'surface=sheet&theme=light&state=row-fill',
		size: '1400,1100',
	},
	{
		name: 'sheet-row-fill-dark',
		query: 'surface=sheet&theme=dark&state=row-fill',
		size: '1400,1100',
	},
	{
		name: 'sheet-row-fill-narrow-light',
		query: 'surface=sheet&theme=light&state=row-fill&width=380',
		size: '520,1850',
	},
	{
		name: 'sheet-row-fill-narrow-dark',
		query: 'surface=sheet&theme=dark&state=row-fill&width=380',
		size: '520,1850',
	},
	{
		/*
		 * The panel open over Sorted gear, two keys held: two lines, **Sort by**
		 * and **Then by**, each with its column, its direction and its remove
		 * glyph, then **Add sort** and **Clear sort**.
		 */
		name: 'sheet-sorted-panel',
		query:
			'surface=sheet&theme=light&state=sorted&bar=off&press=[data-sheetsmith-component="sorted_gear"]%20.sheetsmith-sort-button',
		size: '1400,1400',
	},
	{
		name: 'sheet-sorted-panel-dark',
		query:
			'surface=sheet&theme=dark&state=sorted&bar=off&press=[data-sheetsmith-component="sorted_gear"]%20.sheetsmith-sort-button',
		size: '1400,1400',
	},
	{
		/*
		 * The panel open over a Record set nobody sorted: no line, **Add sort**
		 * alone and focused. Pressed from the foot of the populated sheet's
		 * Traits list, which starts unsorted, beside its add control, and framed
		 * to the panel with room for the foot it hangs from.
		 */
		name: 'sheet-sorted-panel-records',
		query: 'surface=sheet&theme=light&press=[data-sheetsmith-component="traits"]%20.sheetsmith-sort-button',
		size: SHEET_FRAME,
		frame: '.sheetsmith-panel',
		pad: 120,
	},
	{
		name: 'sheet-sorted-panel-records-dark',
		query: 'surface=sheet&theme=dark&press=[data-sheetsmith-component="traits"]%20.sheetsmith-sort-button',
		size: SHEET_FRAME,
		frame: '.sheetsmith-panel',
		pad: 120,
	},
	{
		/*
		 * **A true 380px viewport**, the panel open over Sorted gear: the name
		 * heading's button must not push the heading text out, and the panel takes
		 * the phone regime, capped against the viewport.
		 */
		name: 'sheet-sorted-narrow',
		query:
			'surface=sheet&theme=light&state=sorted&bar=off&press=[data-sheetsmith-component="sorted_gear"]%20.sheetsmith-sort-button',
		size: '380,1800',
	},
	{
		// The button, the marks and the line stay legible where forced colors
		// repaint them.
		name: 'sheet-sorted-forced-colors',
		query: 'surface=sheet&theme=light&state=sorted',
		size: '1400,1400',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'sheet-sorted-contrast-more',
		query: 'surface=sheet&theme=light&state=sorted',
		size: '1400,1400',
		media: { 'prefers-contrast': 'more' },
	},
	{
		/*
		 * The editor's canvas beside the sheet: it draws the layout's own components
		 * through the same render path, so the grouped lists (groups open, on sample
		 * values) and the problem line for a key naming nothing or a toggle show here.
		 */
		name: 'editor-record-groups',
		query: 'surface=both&theme=light&state=record-groups&open=bad_group_missing',
		size: '1500,2400',
	},
	{
		name: 'sheet-record-groups-narrow',
		query: 'surface=sheet&theme=light&state=record-groups&width=520',
		size: '620,3200',
	},
	{
		/*
		 * **A Record set grouped by what the player types**
		 * (`docs/features/free-text-group-key.md`), on the `text-groups` state's
		 * own sheet: a text key on the summary line (headed and unheaded) and
		 * inside the opened record, a case-variant pair under one header, a blank
		 * and an `Other` sharing one **Other**, a hand-edited link, a colon and a
		 * ninety-character value in the strip list, and the two lists that were
		 * once half-valid configurations and now draw: a text field with no Group
		 * by, and a key beside a second text field
		 * (`docs/features/record-set-text-fields.md`).
		 */
		name: 'sheet-text-groups',
		query: 'surface=sheet&theme=light&state=text-groups',
		size: '1400,1900',
	},
	{
		name: 'sheet-text-groups-dark',
		query: 'surface=sheet&theme=dark&state=text-groups',
		size: '1400,1900',
	},
	{
		/*
		 * **A modifier saying something without changing a number**
		 * (`docs/features/modifier-notes.md`), on the `notes` state's own sheet:
		 * the note mark on a Card with its own note line filled, on a Card with
		 * both marks, on a note-only Card and on a Card with its label hidden; on
		 * a Table's computed cell, its stored level cell and a column total; and
		 * on a Roster's computed row, band head, stat card and stored level cell.
		 * What to look at: the glyph reads as distinct from the underline, sits on
		 * the label's line without moving a card's number off centre, and widens
		 * no stored cell enough to clip at the threshold width.
		 */
		name: 'sheet-notes',
		query: 'surface=sheet&theme=light&state=notes',
		size: '1400,1500',
	},
	{
		name: 'sheet-notes-dark',
		query: 'surface=sheet&theme=dark&state=notes',
		size: '1400,1500',
	},
	{
		// The glyph is an SVG in `currentColor`, so this mode keeps it; the
		// underline beside it is the arithmetic's, and both must still read.
		name: 'sheet-notes-forced-colors',
		query: 'surface=sheet&theme=light&state=notes',
		size: '1400,1500',
		flags: ['--force-high-contrast'],
	},
	{
		// One tab stop per noted value, on the Track door's own ring.
		name: 'sheet-notes-focus',
		query: 'surface=sheet&theme=light&state=notes&focus=.sheetsmith-note-mark',
		size: '1400,1500',
	},
	{
		// A computed cell's mark opens the cell's own popover text: the formula,
		// a blank line, then the notes.
		name: 'sheet-notes-cell',
		query:
			'surface=sheet&theme=light&state=notes&bar=off&press=td.sheetsmith-table-computed .sheetsmith-note-mark',
		size: '1400,1500',
	},
	{
		// The card with both marks: arithmetic, the total, then `Notes`.
		name: 'sheet-notes-both',
		query:
			'surface=sheet&theme=dark&state=notes&bar=off&press=.sheetsmith-card-has-note .sheetsmith-modified',
		size: '1400,1500',
	},
	{
		name: 'sheet-notes-narrow',
		query: 'surface=sheet&theme=light&state=notes&width=520',
		size: '620,3200',
	},
	{
		// A modifier whose condition is at fault, on every surface that marks one
		// (`docs/features/field-change-conditions.md`): the triangle, and
		// no mark under any value but Initiative's, where a ring does apply.
		name: 'sheet-stopped',
		query: 'surface=sheet&theme=light&state=stopped&bar=off',
		size: '1400,950',
	},
	{
		// The same sheet at a phone's width, in a true viewport.
		name: 'sheet-stopped-phone',
		query: 'surface=sheet&theme=light&state=stopped&bar=off',
		size: '390,1700',
	},
	{
		// Under touch the mark is larger, so a name has less of its card's line:
		// "Constitution" breaks onto a second one and "Dexterity" just fits.
		name: 'sheet-stopped-phone-touch',
		query: 'surface=sheet&theme=light&state=stopped&bar=off',
		size: '390,1800',
		platform: 'phone',
	},
	{
		name: 'sheet-stopped-dark',
		query: 'surface=sheet&theme=dark&state=stopped&bar=off',
		size: '1400,950',
	},
	{
		name: 'sheet-stopped-phone-dark',
		query: 'surface=sheet&theme=dark&state=stopped&bar=off',
		size: '390,1700',
	},
	{
		// What the mark opens where an applied line and a note are listed too.
		name: 'sheet-stopped-account',
		query: 'surface=sheet&theme=light&state=stopped&bar=off&press=[data-sheetsmith-component="initiative"] .sheetsmith-note-mark',
		size: '1400,950',
	},
	{
		// The same at a phone's width, where the account wraps.
		name: 'sheet-stopped-account-phone',
		query: 'surface=sheet&theme=dark&state=stopped&bar=off&press=[data-sheetsmith-component="initiative"] .sheetsmith-note-mark',
		size: '390,1700',
	},
	{
		// The glyph is a shape, so this mode keeps it apart from a note's.
		name: 'sheet-stopped-forced-colors',
		query: 'surface=sheet&theme=light&state=stopped&bar=off',
		size: '1400,950',
		flags: ['--force-high-contrast'],
	},
	{
		// The editor opening on note-bearing changes: the **Note** field on a
		// change line's second row, beside a blank **Amount** on the two
		// note-only definitions and a filled one on Ring of Warmth. The editor
		// alone, and tall enough to reach the third definition: beside the sheet
		// the column ended at Reset triggers and no Note field was in frame.
		name: 'editor-notes',
		query: 'surface=editor&theme=light&state=notes',
		size: '1500,2600',
	},
	/*
	 * Rings a modifier set (`docs/features/non-number-modifiers.md`): on the
	 * skills Table and the Checks Roster, one ring raised by At least, one
	 * already higher, one set by Sets and one refused, beside one nothing
	 * reaches; and the Inspiration flag turned on by a push, its door beside its
	 * label. In each column the doors stand in line and the rings stay in line
	 * whether or not a row is marked.
	 */
	{
		name: 'modifier-states-light',
		query: 'surface=sheet&theme=light&state=modifier-states',
		size: '1400,1100',
	},
	{
		name: 'modifier-states-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states',
		size: '1400,1100',
	},
	{
		name: 'modifier-states-forced-colors',
		query: 'surface=sheet&theme=light&state=modifier-states',
		size: '1400,1100',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'modifier-states-phone',
		query: 'surface=sheet&theme=light&state=modifier-states',
		size: '380,3200',
		platform: 'phone',
	},
	// The same state at Text 20 and 24, where the doors keep their fixed-px box
	// and the rings and their faces grow with the sheet's `em`.
	{
		name: 'modifier-states-text-20',
		query: 'surface=sheet&theme=light&state=modifier-states&text=20',
		size: '1400,1300',
	},
	{
		name: 'modifier-states-text-24',
		query: 'surface=sheet&theme=light&state=modifier-states&text=24',
		size: '1400,1500',
	},
	/*
	 * The halo on a ring a modifier set (`docs/features/modifier-set-ring-mark.md`):
	 * the Skills Table and the Checks Roster over the same six rows. Persuasion
	 * (raised), Medicine (lowered) and Nature (raised by Cat Form in play, tinted
	 * and tagged) are marked; Arcana and History, where the modifier agrees with
	 * the note, and Survival, which nothing reaches, are not. The Inspiration
	 * flag is turned on over a stored off, so it is marked too. Both palettes,
	 * forced colors, 1400 and 520, Text 20 and 24, a phone, a focused marked
	 * ring and Nature's row framed. Heights measured through each view's query:
	 * the sheet ends at 1030 at 1400, 1090 at 520 and 1890 on a phone.
	 */
	...['light', 'dark'].flatMap((theme) => [
		{
			name: `modifier-set-ring-mark-${theme}`,
			query: `surface=sheet&theme=${theme}&state=modifier-set-ring-mark`,
			size: '1400,1100',
		},
		{
			name: `modifier-set-ring-mark-narrow-${theme}`,
			query: `surface=sheet&theme=${theme}&state=modifier-set-ring-mark&width=520`,
			size: '620,1200',
		},
	]),
	{
		name: 'modifier-set-ring-mark-forced-colors',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark',
		size: '1400,1100',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'modifier-set-ring-mark-narrow-forced-colors',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark&width=520',
		size: '620,1200',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'modifier-set-ring-mark-text-20',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark&text=20',
		size: '1400,1300',
	},
	{
		name: 'modifier-set-ring-mark-text-24',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark&text=24',
		size: '1400,1500',
	},
	{
		name: 'modifier-set-ring-mark-phone',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark',
		size: '380,2000',
		platform: 'phone',
	},
	// Persuasion's ring focused: where the accent outline meets the dots.
	{
		name: 'modifier-set-ring-mark-focus',
		query: `surface=sheet&theme=light&state=modifier-set-ring-mark&bar=off&focus=${encodeURIComponent(
			"[data-sheetsmith-component='skills'] .sheetsmith-level-ring",
		)}`,
		size: '1400,700',
		frame: '[data-sheetsmith-component="skills"]',
	},
	// Nature under Cat Form's tint: its halo, its tag and its door in one frame.
	{
		name: 'modifier-set-ring-mark-form',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark&bar=off',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="skills"]',
	},
	/*
	 * The same halo under a theme whose corners are not round. The ring is a
	 * `<button>`, so the app's `button` rule gives it the theme's
	 * `--corner-shape`; the halo inherits it. The calibrated stylesheet sets
	 * `round`, which hid a round halo round a squircle ring in every view above,
	 * so these set the shape through `&corner=`: `superellipse(1.1)`, which a
	 * community theme in real use sets, and `squircle`, the keyword, which is
	 * `superellipse(2)` and so the plainer case to see. The views above are the
	 * `round` case, unchanged. Same sizes as theirs.
	 */
	...[
		['superellipse', 'superellipse(1.1)'],
		['squircle', 'squircle'],
	].flatMap(([slug, shape]) => {
		const query = `surface=sheet&state=modifier-set-ring-mark&corner=${encodeURIComponent(shape)}`;
		return [
			...['light', 'dark'].flatMap((theme) => [
				{
					name: `modifier-set-ring-mark-${slug}-${theme}`,
					query: `${query}&theme=${theme}`,
					size: '1400,1100',
				},
				{
					name: `modifier-set-ring-mark-${slug}-narrow-${theme}`,
					query: `${query}&theme=${theme}&width=520`,
					size: '620,1200',
				},
			]),
			{
				name: `modifier-set-ring-mark-${slug}-forced-colors`,
				query: `${query}&theme=light`,
				size: '1400,1100',
				flags: ['--force-high-contrast'],
			},
			{
				name: `modifier-set-ring-mark-${slug}-narrow-forced-colors`,
				query: `${query}&theme=light&width=520`,
				size: '620,1200',
				flags: ['--force-high-contrast'],
			},
		];
	}),
	// The squircle's two checks the round views make at their own: where the
	// focus outline meets the dots, and whether Text 24 still clears the frame.
	{
		name: 'modifier-set-ring-mark-squircle-focus',
		query: `surface=sheet&theme=light&state=modifier-set-ring-mark&corner=squircle&bar=off&focus=${encodeURIComponent(
			"[data-sheetsmith-component='skills'] .sheetsmith-level-ring",
		)}`,
		size: '1400,700',
		frame: '[data-sheetsmith-component="skills"]',
	},
	{
		name: 'modifier-set-ring-mark-squircle-text-24',
		query: 'surface=sheet&theme=light&state=modifier-set-ring-mark&corner=squircle&text=24',
		size: '1400,1500',
	},
	/*
	 * The Lore row's modifier form open on `skills.investigation = 2 in
	 * Training`: Value, the Sets operator, and the position legend under Amount.
	 */
	{
		name: 'modifier-states-form',
		query:
			"surface=sheet&theme=light&state=modifier-states&bar=off&press=.sheetsmith-table-modifier-button%5Btitle*%3D'investigation'%5D&press=.sheetsmith-panel-line",
		size: '1400,1100',
	},
	/*
	 * The Druid's Dexterity card in small, Cat Form in play: Stealth's door
	 * beside a Proficient ring, a note mark after Acrobatics' Total, and the
	 * strip's state floor, stamped from the layout, putting each card on a line
	 * of its own where two would scroll sideways. Every Text size the harness
	 * stages and a phone, in both palettes, and forced colors at default.
	 */
	{
		name: 'modifier-states-roster-card-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-text-20-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off&text=20',
		size: '1400,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-text-24-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off&text=24',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-phone-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off',
		size: '380,1800',
		platform: 'phone',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states-roster-card&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-text-20-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states-roster-card&bar=off&text=20',
		size: '1400,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-text-24-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states-roster-card&bar=off&text=24',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-phone-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states-roster-card&bar=off',
		size: '380,1800',
		platform: 'phone',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-forced-colors',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
		flags: ['--force-high-contrast'],
	},
	/*
	 * The card's bottom-corner tag for a row that is not the card's last:
	 * Cat Form raising Acrobatics, a middle row, and then Acrobatics with
	 * Stealth, two rows and one tag, so a review can judge whether the tag
	 * still reads as the changed row's (`docs/features/character-forms.md`,
	 * "Row first"). Every Text size the harness stages and a phone.
	 */
	{
		name: 'modifier-states-roster-card-middle-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-middle&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-middle-text-20-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-middle&bar=off&text=20',
		size: '1400,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-middle-text-24-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-middle&bar=off&text=24',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-middle-phone-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-middle&bar=off',
		size: '380,1800',
		platform: 'phone',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-two-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-two&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-two-text-20-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-two&bar=off&text=20',
		size: '1400,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-two-text-24-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-two&bar=off&text=24',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-two-phone-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-two&bar=off',
		size: '380,1800',
		platform: 'phone',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	/*
	 * Text 20 in a 700px frame, which keeps each card at its 235px floor
	 * where the 1400 frame's Text 20 cards are about 450px wide and give the
	 * name cell slack: the width at which Stealth's tag covered 23px of its
	 * label (`measure-form-tag.mjs`'s Text 20 at 700 run). The cards stack one
	 * to a line here too; what this frame holds is their narrow width.
	 */
	{
		name: 'modifier-states-roster-card-text-20-700-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card&bar=off&text=20&width=700',
		size: '700,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-middle-text-20-700-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-middle&bar=off&text=20&width=700',
		size: '700,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-card-two-text-20-700-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-card-two&bar=off&text=20&width=700',
		size: '700,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	/*
	 * The same Roster as one table two columns wide, Cat Form on Stealth's
	 * ring: the row's name cell has no slack, so the tag sits in the lane the
	 * table sets aside at the row's end, after the door, and the narrow table
	 * scrolls sideways to reach it rather than covering the label
	 * (`docs/features/table-row-end-room.md`). At Text 20 too, the size the
	 * covered label was measured at.
	 */
	{
		name: 'modifier-states-roster-band-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-band&bar=off',
		size: '1400,900',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-band-text-20-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-band&bar=off&text=20',
		size: '1400,1000',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	{
		name: 'modifier-states-roster-band-text-24-light',
		query: 'surface=sheet&theme=light&state=modifier-states-roster-band&bar=off&text=24',
		size: '1400,1100',
		frame: '[data-sheetsmith-component="abilities"]',
	},
	/*
	 * Three tables ending on a ring (`docs/features/table-row-end-room.md`): a
	 * Table with its ring column totalled, a Roster table, and a Table with its
	 * name drawn last, each holding a door, an empty slot and a note mark after
	 * its rings, one place down the column, and Cat Form's tag in the lane after
	 * the door. The `-off` twin is the same sheet with the form not in play, so
	 * each pair is the lane's reflow on one table: nothing but the tint, the
	 * tag and the lane may differ. At 520 too, where the tables scroll sideways
	 * and the sheet must not.
	 */
	{
		name: 'modifier-states-ring-end-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end&bar=off',
		size: '1400,900',
	},
	{
		name: 'modifier-states-ring-end-text-20-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end&bar=off&text=20',
		size: '1400,1000',
	},
	{
		name: 'modifier-states-ring-end-text-24-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end&bar=off&text=24',
		size: '1400,1100',
	},
	{
		name: 'modifier-states-ring-end-dark',
		query: 'surface=sheet&theme=dark&state=modifier-states-ring-end&bar=off',
		size: '1400,900',
	},
	{
		name: 'modifier-states-ring-end-off-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end-off&bar=off',
		size: '1400,900',
	},
	{
		name: 'modifier-states-ring-end-520-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end&bar=off&width=520',
		size: '620,900',
	},
	{
		name: 'modifier-states-ring-end-off-520-light',
		query: 'surface=sheet&theme=light&state=modifier-states-ring-end-off&bar=off&width=520',
		size: '620,900',
	},
	/*
	 * Stealth's door opened under Cat Form, stored Untrained (the test vault's
	 * Thorne): the account opens on `Your own: Untrained`, then the line and the
	 * drawn state.
	 */
	{
		name: 'modifier-states-own-door',
		query:
			"surface=sheet&theme=light&state=modifier-states-roster-card&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Stealth'%5D",
		size: '1400,900',
	},
	/*
	 * A Roster row whose ring and Total a modifier both changed, its one door
	 * at the row's end opened: Insight under Bulls strength, the ring's lines
	 * first and then the Total's.
	 */
	{
		name: 'modifier-states-row-door',
		query:
			"surface=sheet&theme=light&state=modifier-states&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Insight'%5D",
		size: '1400,1100',
	},
	/*
	 * A refused state's door opened: Perception's row, whose Training the Cursed eye
	 * sets to 3 on a list running 0 to 2, so the account opens on the refusal's
	 * sentence over the stored level (UI.md §10, "Error text names the fix").
	 */
	{
		name: 'modifier-states-refused-door',
		query:
			"surface=sheet&theme=light&state=modifier-states&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Perception'%5D",
		size: '1400,1100',
	},
	/*
	 * An already-higher ring's door opened: Arcana, stored Expertise under the
	 * Scholar's At least Proficient, so the account names the level it already
	 * is, `already Expertise`.
	 */
	{
		name: 'modifier-states-already-door',
		query:
			"surface=sheet&theme=light&state=modifier-states&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Arcana'%5D",
		size: '1400,1100',
	},
	/*
	 * One Stealth ring, stored Untrained under Cat Form's At least Proficient,
	 * pressed one, two and three times: the first press moves the note and not
	 * the ring; the second moves the ring to Expertise; and the third wraps the
	 * note to Untrained, which the ring draws as Proficient. No press opens a
	 * popover, and the door is the `info` glyph throughout: the reader's own
	 * level is in its account.
	 */
	{
		name: 'modifier-states-cycle-1',
		query: `surface=sheet&theme=light&state=modifier-states-cycle&bar=off&${CYCLE_PRESS}`,
		size: '1400,700',
	},
	{
		name: 'modifier-states-cycle-2',
		query: `surface=sheet&theme=light&state=modifier-states-cycle&bar=off&${CYCLE_PRESS}&${CYCLE_PRESS}`,
		size: '1400,700',
	},
	{
		name: 'modifier-states-cycle-3',
		query: `surface=sheet&theme=light&state=modifier-states-cycle&bar=off&${CYCLE_PRESS}&${CYCLE_PRESS}&${CYCLE_PRESS}`,
		size: '1400,700',
	},
	/*
	 * The editor opening on Cat Form's two changes, each aimed at a level: the
	 * Value select on **Levels and flags**, the Operator offering Sets and At
	 * least only, and the position legend under Amount.
	 */
	{
		name: 'editor-modifier-states',
		query: 'surface=editor&theme=light&state=modifier-states',
		size: '1500,2600',
	},
	/*
	 * Dropdowns a modifier chose (`docs/features/text-value-modifiers.md`): Size
	 * chosen Large by the Brown bear form in play, Creature type chosen Beast by
	 * the layout's Beast shape, Alignment refused on case alone, Lifestyle with
	 * nothing aimed at it, and the Speed set's climb floored by the form. The
	 * door sits at the label line's end on each modified card, and the dotted
	 * rule is under the three modified selects and not under Lifestyle's.
	 */
	{
		name: 'modifier-options-light',
		query: 'surface=sheet&theme=light&state=modifier-options',
		size: '1400,1100',
	},
	{
		name: 'modifier-options-dark',
		query: 'surface=sheet&theme=dark&state=modifier-options',
		size: '1400,1100',
	},
	{
		name: 'modifier-options-forced-colors',
		query: 'surface=sheet&theme=light&state=modifier-options',
		size: '1400,1100',
		flags: ['--force-high-contrast'],
	},
	{
		name: 'modifier-options-phone',
		query: 'surface=sheet&theme=light&state=modifier-options',
		size: '380,3200',
		platform: 'phone',
	},
	// Size's door open: its own choice, the form's line, and what it draws.
	{
		name: 'modifier-options-door',
		query:
			"surface=sheet&theme=light&state=modifier-options&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Size'%5D",
		size: '1400,1100',
	},
	// Alignment's door open on D4's sentence, over the stored choice.
	{
		name: 'modifier-options-refused-door',
		query:
			"surface=sheet&theme=light&state=modifier-options&bar=off&press=%5Baria-label%3D'Modifiers%20on%20Alignment'%5D",
		size: '1400,1100',
	},
	// Size focused by code: the stored Medium, the dotted rule still under it.
	{
		name: 'modifier-options-focus',
		query:
			"surface=sheet&theme=light&state=modifier-options&bar=off&focus=%5Bdata-sheetsmith-component%3D'size'%5D%20.sheetsmith-card-select",
		size: '1400,1100',
	},
	// Brown bear's row form open on its size part: Value Size, Operator Sets,
	// Option Large.
	{
		name: 'modifier-options-form',
		query:
			'surface=sheet&theme=light&state=modifier-options&bar=off&press=.sheetsmith-stat-block-change-glyph%20button&press=.sheetsmith-panel-line',
		size: '1400,1100',
	},
	// The form tint on Size and Creature type, with one tag per placement.
	{
		name: 'modifier-options-tint',
		query: 'surface=sheet&theme=light&state=modifier-options&tint=green',
		size: '1400,1100',
	},
	// The editor's definitions list holding Beast shape: Value Creature type,
	// Operator Sets, Option Beast.
	{
		name: 'editor-modifier-options',
		query: 'surface=editor&theme=light&state=modifier-options',
		size: '1500,2600',
	},
	/*
	 * Modifiers aimed at groups (`docs/features/table-row-modifier-target.md`).
	 * Seven views, each in both themes. The Value select open on its **Modifier
	 * groups** optgroup is not one of them: a native `<select>`'s list is the
	 * browser's own popup and a headless shot draws it closed, so the picker
	 * views show the form open on a group part instead, its chips under the
	 * select, and the optgroup is held by `modifier-form.test.ts`.
	 */
	...['light', 'dark'].flatMap((theme) => [
		// The Dexterity save's breakdown: the cloak's one line, `via Saving throws`.
		{
			name: `group-target-saves-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-saves&bar=off&press=%5Bdata-sheetsmith-component%3D'saves'%5D%20tbody%20tr:nth-child(2)%20.sheetsmith-table-value.sheetsmith-modified`,
			size: '1400,1100',
		},
		// The Strength save's breakdown with the ring worn: the cloak's line suppressed.
		{
			name: `group-target-stacking-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-stacking&bar=off&press=%5Bdata-sheetsmith-component%3D'saves'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-value.sheetsmith-modified`,
			size: '1400,1100',
		},
		// The cloak's own row form, its reach line counting five of six.
		{
			name: `group-target-reach-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-stacking&bar=off&press=%5Bdata-sheetsmith-component%3D'gear'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-modifier-button`,
			size: '1400,1400',
		},
		// Bless reaching both Longsword rows a character added; the first one's breakdown.
		{
			name: `group-target-open-rows-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-saves&bar=off&press=%5Bdata-sheetsmith-component%3D'attacks'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-value.sheetsmith-modified`,
			size: '1400,1100',
		},
		// The cloak's form open on its one group part: Value Saving throws, one chip.
		{
			name: `group-target-picker-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-saves&bar=off&press=%5Bdata-sheetsmith-component%3D'gear'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-modifier-button&press=.sheetsmith-panel-line`,
			size: '1400,1400',
		},
		// Frightened's form open: five groups as chips, one part.
		{
			name: `group-target-picker-chips-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-frightened&bar=off&press=%5Bdata-sheetsmith-component%3D'conditions'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-modifier-button&press=.sheetsmith-panel-line`,
			size: '1400,1400',
		},
		// The layout's Modifier groups list with each group's members counted.
		{
			name: `group-target-editor-${theme}`,
			query: `surface=editor&theme=${theme}&state=group-target-saves`,
			size: '1500,2600',
		},
		// The Skills table's form: its row default, and Acrobatics' own group beside
		// it. Three rows, so it is also the short list for the description footnote:
		// the whole list and the footnote under it are in the frame.
		{
			name: `group-target-editor-rows-${theme}`,
			query: `surface=editor&theme=${theme}&state=group-target-saves&open=skills`,
			size: '1500,2600',
		},
		// The same form over all eighteen 5e skills: the list's scroller moved to
		// its last row, Survival, so the end of the list and the footnote under it
		// are both in the frame, to judge whether the footnote reads as the list's
		// rather than the last row's.
		{
			name: `group-target-editor-rows-long-${theme}`,
			query: `surface=editor&theme=${theme}&state=group-target-long&open=skills&scroll=%5Bdata-sheetsmith-focus%3D%22skills-row-17-groups%22%5D`,
			size: '1500,2600',
		},
		// Stealth out of the Skills table's row groups, Frightened on: its own
		// popover reads +2 with no contributor and so no `via` line, while
		// Athletics beside it drops to +1.
		{
			name: `group-target-inherit-off-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-inherit-off&bar=off&press=%5Bdata-sheetsmith-component%3D'skills'%5D%20tbody%20tr:nth-child(3)%20.sheetsmith-table-value`,
			size: '1400,1100',
		},
		// Frightened's own form there: `Reaches 12 values`, one fewer than with
		// Stealth in (group-target-picker-chips' sheet reads 13).
		{
			name: `group-target-inherit-off-reach-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-inherit-off&bar=off&press=%5Bdata-sheetsmith-component%3D'conditions'%5D%20tbody%20tr:nth-child(1)%20.sheetsmith-table-modifier-button`,
			size: '1400,1400',
		},
		// Rows saying the undeclared-group, empty-group and reserved-clause
		// sentences, one popup each: Old charm, Hollow token, Jack of All Trades.
		...[
			['undeclared', 'gear', 3],
			['empty', 'gear', 4],
			['where', 'conditions', 3],
		].map(([which, id, row]) => ({
			name: `group-target-errors-${which}-${theme}`,
			query: `surface=sheet&theme=${theme}&state=group-target-errors&bar=off&press=%5Bdata-sheetsmith-component%3D'${id}'%5D%20tbody%20tr:nth-child(${row})%20.sheetsmith-table-modifier-button`,
			size: '1400,1400',
		})),
	]),
	{
		name: 'sheet-text-groups-collapsed',
		query:
			'surface=sheet&theme=light&state=text-groups&press=.sheetsmith-record-group-toggle',
		size: '1400,1900',
	},
	{
		name: 'sheet-text-groups-narrow',
		query: 'surface=sheet&theme=light&state=text-groups&width=520',
		size: '620,3200',
	},
	{
		// The editor's canvas on sample values: two groups from the first two
		// sample records for a key, and the two lists whose text field is not the
		// key drawing their records rather than an error.
		name: 'editor-text-groups',
		query: 'surface=both&theme=light&state=text-groups&open=bad_text_plain',
		size: '1500,2400',
	},
	{
		// A refused commit, which exists only after somebody types and looks away:
		// a link is kept in the field under the shared sentence.
		name: 'sheet-text-groups-refused-link',
		query:
			'surface=sheet&theme=light&state=text-groups&type=.sheetsmith-record-input-text%7C%5B%5BWizard%5D%5D',
		size: '1400,1900',
	},
	{
		// And a name over the 40-character limit, 57 characters.
		name: 'sheet-text-groups-refused-length',
		query:
			'surface=sheet&theme=light&state=text-groups&type=.sheetsmith-record-input-text%7CThe%20Order%20of%20the%20Seventh%20Lantern%20and%20the%20Wanderers',
		size: '1400,1900',
	},
	{
		// The **Other** group of the first list, scrolled to: below the fold of a
		// four-row box in every other frame. It holds the blank record (the `—`
		// placeholder on an empty text field) and the `Other` typed by hand, which
		// share the one group.
		name: 'sheet-text-groups-other',
		query:
			'surface=sheet&theme=light&state=text-groups&scroll=.sheetsmith-record-group-toggle%5Baria-controls%3D%22sheetsmith-record-group-homebrew_features-3%22%5D',
		size: '1400,1900',
	},
	{
		// A text key inside an **opened** record: "Homebrew in the body", whose
		// Class is placed in the body. Shot closed everywhere else.
		name: 'sheet-text-groups-body-open',
		query:
			'surface=sheet&theme=light&state=text-groups&press=%5Baria-controls%3D%22sheetsmith-record-homebrew_body-0%22%5D',
		size: '1400,1900',
	},
	{
		// The shared hover a transparent field takes, on a text field. A clipped
		// group name's reveal is a native `title`, which no still captures; that is
		// measured by `harness/measure-groups.mjs` check 6 instead.
		name: 'sheet-text-groups-hover',
		query: 'surface=sheet&theme=light&state=text-groups',
		size: '1400,1900',
		hover: '.sheetsmith-record-input-text',
	},
	/*
	 * **A text field that is not the group key**
	 * (`docs/features/record-set-text-fields.md`), on the `text-fields` state's
	 * own sheet: three text fields beside a number key, headed and unheaded, a
	 * blank, a hand-edited link, a colon and a ninety-character value; two headed
	 * text fields alone; a level beside a specialty; and a long phrase inside the
	 * opened record, where the field block lets a text field grow.
	 */
	{
		name: 'sheet-text-fields',
		query: 'surface=sheet&theme=light&state=text-fields',
		size: '1400,1900',
	},
	{
		name: 'sheet-text-fields-dark',
		query: 'surface=sheet&theme=dark&state=text-fields',
		size: '1400,1900',
	},
	{
		name: 'sheet-text-fields-narrow',
		query: 'surface=sheet&theme=light&state=text-fields&width=380',
		size: '480,4200',
	},
	{
		name: 'sheet-text-fields-text-24',
		query: 'surface=sheet&theme=light&state=text-fields&text=24',
		size: '1400,3200',
	},
	{
		// Revivify opened: its fifty-seven-character material in the field block, the
		// one place a text field is let past its 14ch.
		name: 'sheet-text-fields-body-open',
		query:
			'surface=sheet&theme=light&state=text-fields&press=%5Baria-controls%3D%22sheetsmith-record-text_material-0%22%5D',
		size: '1400,1900',
	},
	{
		name: 'sheet-text-fields-body-open-narrow',
		query:
			'surface=sheet&theme=light&state=text-fields&width=380&press=%5Baria-controls%3D%22sheetsmith-record-text_material-0%22%5D',
		size: '480,4200',
	},
	/*
	 * Two headed text fields either side of the strip's threshold, which for
	 * two text fields is 232 + 96 × (2 + 1) = 520px of container. Sheet width
	 * 1080 gives that list a 519px block (stacked, no strip) and 1084 a 521px
	 * one (strip), measured off the block itself. Framed, so the window is
	 * explicit and the 520 boundary is the one shot.
	 */
	...[
		['under-520', 1080],
		['over-520', 1084],
	].map(([which, width]) => ({
		name: `sheet-text-fields-two-headed-${which}`,
		query: `surface=sheet&theme=light&state=text-fields&width=${width}`,
		size: '1200,1900',
		frame: "[data-sheetsmith-component='text_two_headed']",
	})),
	{
		name: 'editor-text-fields',
		query: 'surface=both&theme=light&state=text-fields&open=text_spells',
		size: '1500,2400',
	},
	...poolHeadlineViews(),
	...headlineNarrowViews(),
	...poolCeilingViews(),
	/*
	 * Temporary points a modifier grants (`docs/features/granted-temporary-points.md`):
	 * a Pool beside a Stat block's form in play, a Record set's spell and a
	 * Table's worn item, each active and then ended, so each pair shows the card
	 * holding its size while the grant comes and goes. Then the form view's door
	 * opened on the account, and a value typed under the bear's grant, the pill
	 * still drawing the grant and D8's sentence under it.
	 */
	...['form-active', 'form-ended', 'spell-active', 'spell-ended', 'item-active', 'item-ended'].map(
		(variant) => ({
			name: `pool-grant-${variant}`,
			query: `surface=sheet&theme=light&state=pool-grant-${variant}&bar=off`,
			size: '1400,700',
		}),
	),
	{
		name: 'pool-grant-door',
		query:
			'surface=sheet&theme=light&state=pool-grant-door&bar=off&press=.sheetsmith-pool-modifier-button',
		size: '1400,900',
	},
	/*
	 * The bear spent down to 1 left beside the ring worn whole: the ring is the
	 * grant in effect, so the pill draws 5 and the Gear row's glyph applies.
	 */
	{
		name: 'pool-grant-spent-below',
		query: 'surface=sheet&theme=light&state=pool-grant-spent-below&bar=off',
		size: '1400,700',
	},
	{
		name: 'pool-grant-typed-under',
		query:
			'surface=sheet&theme=light&state=pool-grant-form-active&bar=off&type=.sheetsmith-pool-temp-input%7C2',
		size: '1400,700',
	},
	...selectLongValueViews(),
	...roundTrackViews(),
];

/**
 * A select's long chosen value, drawn in its face (`docs/features/select-long-value.md`):
 * the `long-values` sheet's *Saves and Perception · Perception · Rank*, the
 * longest label a bundled starter puts in a select, on the three families
 * staged to hold it. Each at a phone's 380 under phone staging and at 1400, in
 * both themes; what to look at is every staged select ending its value in `…`
 * short of its chevron, no glyph cut and no text doubled.
 *
 * - `form`: the modifier form open on the `Circlet of the sage` row's typed
 *   part, whose **Value** holds the label;
 * - `card`: Heritage, whose dropdown has it chosen;
 * - `editor`: the layout's own panel, whose promoted field's **Value** and the
 *   `Circlet of the sage` definition's **Changes** hold the longest names their
 *   pickers offer. At 1400 the pane gives both room, so the clip is the 380's.
 *
 * And the form under forced colors, where the face goes and the select's own
 * text returns. Heights measured off `document.body` through each view's own
 * query, harness built first: 20839 for the sheet at 380, 8555 at 1400, 43131
 * for the editor at 380 and 20401 at 1400.
 */
function selectLongValueViews() {
	const OPEN =
		"press=.sheetsmith-table-modifier-button%5Baria-label%5E%3D'Circlet%20of%20the%20sage'%5D&press=.sheetsmith-panel-line%5Bdata-sheetsmith-part%3D'typed'%5D";
	const subjects = [
		{
			id: 'form',
			query: `surface=sheet&state=long-values&bar=off&${OPEN}`,
			frame: '.sheetsmith-panel',
			sizes: { 380: '380,21000', 1400: SHEET_FRAME },
		},
		{
			id: 'card',
			query: 'surface=sheet&state=long-values&bar=off',
			frame: '[data-sheetsmith-component="heritage"]',
			sizes: { 380: '380,21000', 1400: SHEET_FRAME },
		},
		{
			id: 'editor',
			query: 'surface=editor&state=long-values&open=::sheet::',
			frame: '.sheetsmith-editor-panel',
			sizes: { 380: '380,43400', 1400: '1400,20600' },
		},
	];
	return [
		...subjects.flatMap((subject) =>
			[380, 1400].flatMap((width) =>
				['light', 'dark'].map((theme) => ({
					name: `select-long-value-${subject.id}-${width}-${theme}`,
					query: `${subject.query}&theme=${theme}`,
					size: subject.sizes[width],
					frame: subject.frame,
					...(width === 380 ? { platform: 'phone' } : {}),
				})),
			),
		),
		{
			name: 'select-long-value-form-forced-colors',
			query: `surface=sheet&state=long-values&bar=off&${OPEN}&theme=light`,
			size: SHEET_FRAME,
			frame: '.sheetsmith-panel',
			flags: ['--force-high-contrast'],
		},
	];
}

/**
 * `&type=` for a view builder: the selector and the text in one encoded
 * parameter, `<selector>|<text>`, which is what `harness.ts` splits. One
 * spelling for every builder below, so a change to the format is one edit.
 * Declarations rather than `const`, since `DEFAULTS` above calls the builders
 * before this line runs.
 */
function typed(selector, text) {
	return `type=${encodeURIComponent(`${selector}|${text}`)}`;
}

/** A Pool's grid cell, named by its value field's accessible name, its label. */
function poolCell(label) {
	return `.sheetsmith-cell:has(.sheetsmith-pool-current[aria-label='${label}'])`;
}

/**
 * A Pool's reading in a narrow card (`docs/features/pool-headline-narrow-fit.md`),
 * framed to one Pool's cell per shot, in the five conditions the spec names and
 * the reported case.
 *
 * Two Pools per condition, because no free placement puts them side by side:
 * **Stamina reserve**, a two-digit calculated ceiling with the dotted mark, and
 * **Reservoir**, `100 / 120` with the mark on the `120`. The reported case is
 * Hit points moved to one unit on the wide sheet by `&place=` with `100` typed
 * into its temporary points, once at `6 / 9` and once with `100` typed into its
 * current too.
 *
 * Framed views take the driven path, which captures beyond the viewport, so a
 * window one screen tall frames a cell anywhere on the sheet. The cell is named
 * by its value field's accessible name, which is the Pool's label. The pad sits
 * under the grid's 8px gap, `TABLE_SELECT_PAD`'s reason: at 16 the neighbouring
 * card's border is a stray line along the frame's edge.
 */
function poolHeadlineViews() {
	const REPORTED =
		'surface=sheet&theme=light&text=24&place=hit_points:5,1&' +
		typed(".sheetsmith-pool-temp-input[aria-label='Hit points temporary']", '100');
	const conditions = [
		{ id: 'default-1400', query: 'surface=sheet&theme=light', size: '1400,1900' },
		{ id: 'default-520', query: 'surface=sheet&theme=light&width=520', size: '1400,1900' },
		{ id: 'large-520', query: 'surface=sheet&theme=light&width=520&text=24', size: '1400,1900' },
		{ id: 'large-380', query: 'surface=sheet&theme=light&width=380&text=24', size: '1400,1900' },
		{ id: 'phone-380', query: 'surface=sheet&theme=light', size: '380,1900', platform: 'phone' },
	];
	return [
		...conditions.flatMap(({ id, ...view }) =>
			['Stamina reserve', 'Reservoir'].map((label) => ({
				...view,
				name: `pool-headline-${id}-${label === 'Reservoir' ? 'reservoir' : 'stamina'}`,
				frame: poolCell(label),
				pad: 6,
			})),
		),
		{
			// The wrapped reading in the dark theme (`docs/UI.md` §11, both
			// themes): the one condition where the ceiling takes a line of its
			// own, muted, under a number at full contrast.
			name: 'pool-headline-large-520-reservoir-dark',
			query: 'surface=sheet&theme=dark&width=520&text=24',
			size: '1400,1900',
			frame: poolCell('Reservoir'),
			pad: 6,
		},
		{
			name: 'pool-headline-reported',
			query: REPORTED,
			size: '1400,1900',
			frame: poolCell('Hit points'),
			pad: 6,
		},
		{
			name: 'pool-headline-reported-three-digits',
			query: `${REPORTED}&${typed(".sheetsmith-pool-current[aria-label='Hit points']", '100')}`,
			size: '1400,1900',
			frame: poolCell('Hit points'),
			pad: 6,
		},
	];
}

/**
 * A Pool's ceiling and temporary points at the sheet's text size
 * (`docs/features/pool-ceiling-text-size.md`), framed to one Pool per shot, at
 * the default size and `text=24`, on the 1400 and the 520 sheet.
 *
 * Two Pools, because no sample Pool has both: **Hit points**, with temporary
 * points under a calculated `/9`, and **Rolled HP**, whose ceiling the
 * character owns, with `120` typed into it by `&type=`, so its digits are seen
 * beside its `/` at one size. The pad sits under the grid's 8px gap, as
 * `poolHeadlineViews` argues.
 */
function poolCeilingViews() {
	const OWNED = typed(".sheetsmith-pool-max-input[aria-label='Rolled HP maximum']", '120');
	const conditions = [
		{ id: 'default-1400', query: 'surface=sheet&theme=light' },
		{ id: 'default-520', query: 'surface=sheet&theme=light&width=520' },
		{ id: 'large-1400', query: 'surface=sheet&theme=light&text=24' },
		{ id: 'large-520', query: 'surface=sheet&theme=light&width=520&text=24' },
	];
	const FIELD = ".sheetsmith-pool-ceiling .sheetsmith-pool-max-input[aria-label='Rolled HP maximum']";
	// The sample's own `22`, not a typed `120`: the harness focuses a field
	// already on screen before it types, and the commit's rebuild then drops
	// that focus, so a typed and focused ceiling photographs unfocused.
	const focused = `focus=${encodeURIComponent(FIELD)}`;
	return [
		...conditions.flatMap(({ id, query }) => [
			{ name: `pool-ceiling-${id}-temp`, query, size: '1400,1900', frame: poolCell('Hit points'), pad: 6 },
			{
				name: `pool-ceiling-${id}-owned`,
				query: `${query}&${OWNED}`,
				size: '1400,1900',
				frame: poolCell('Rolled HP'),
				pad: 6,
			},
		]),
		/*
		 * The typed ceiling focused at `text=24`, where its ring is largest
		 * against the slash beside it (`docs/features/qualifier-fit-and-size.md`):
		 * with 1px of padding the ring is drawn half inside the field, and these
		 * are where it is seen whole and clear of the slash. Forced colors
		 * discards the box-shadow and draws the shared transparent outline
		 * instead, wholly outside, so that path is shot too.
		 */
		...conditions
			.filter(({ id }) => id.startsWith('large-'))
			.map(({ id, query }) => ({
				name: `pool-ceiling-${id}-owned-focused`,
				query: `${query}&${focused}`,
				size: '1400,1900',
				frame: poolCell('Rolled HP'),
				pad: 6,
			})),
		/*
		 * Rolled HP moved to one unit with `120` typed, the design review's case:
		 * the wrapped ceiling is wider than the cell, and the reading's
		 * `safe center` starts it at the content's start, so the card's clip cuts
		 * its end and the slash stays (`docs/features/qualifier-fit-and-size.md`).
		 * Plain centring clipped both ends, and at `text=24` it read `120`.
		 * `&type=` focuses the field; the card is `overflow: clip`, no scroll
		 * container, so the focus no longer scrolls it sideways and leaves it
		 * there, which these views once undid with `&scrollx=`.
		 */
		...[
			['default', 'surface=sheet&theme=light&width=520'],
			['large', 'surface=sheet&theme=light&width=520&text=24'],
		].map(([id, query]) => ({
			name: `pool-ceiling-one-${id}-520-owned`,
			query: `${query}&place=rolled_health:10,1&${OWNED}`,
			size: '1400,1900',
			frame: poolCell('Rolled HP'),
			pad: 6,
		})),
		{
			name: 'pool-ceiling-large-1400-owned-focused-forced-colors',
			query: `surface=sheet&theme=light&text=24&${focused}`,
			size: '1400,1900',
			frame: poolCell('Rolled HP'),
			pad: 6,
			flags: ['--force-high-contrast'],
		},
	];
}

/**
 * Every headline in a narrow cell (`docs/features/headline-narrow-cell.md`),
 * framed to one cell per shot, on the 520px sheet at the default size and at
 * `text=24`, holding `100` and then `355000`, which is marked wherever it does
 * not fit.
 *
 * The cells: **Load**, a two-unit Card whose derived reads Carried, so a value
 * typed into Carried is Load's headline; a **Strength** tile of Abilities, a
 * Card set tile whose derived is `floor((value + mod.self - 10) / 2)` with a
 * belt's `+2` in it, so `208` reads `+100` and `710008` reads `+355000`, the
 * sign a fourth character; a **Gold** coin of Currency, a tile with
 * no derived, so its own field is the headline; and **Hit points**, a Pool
 * moved to two units and to one by `&place=`. Every value arrives by `&type=`,
 * so what is shot is what a commit and its rebuild draw.
 *
 * Then the reveal and the mark's other palettes: Load cut with its popover
 * open, the Gold coin and a one-unit Hit points cut and focused, and the
 * marked Load in the dark theme and in forced colors. The pad sits under the grid's 8px gap, as
 * `poolHeadlineViews` argues.
 */
function headlineNarrowViews() {
	const field = (label) => `.sheetsmith-card-input[aria-label='${label}']`;
	const tile = (label) => `.sheetsmith-card:has(> .sheetsmith-card-value > ${field(label)})`;
	const POOL = ".sheetsmith-pool-current[aria-label='Hit points']";
	const LOAD = '[data-sheetsmith-component="load"]';
	const HP = '[data-sheetsmith-component="hit_points"]';
	/** Each cell, and how a value is put into it. */
	const cells = [
		{ id: 'card', frame: LOAD, value: (v) => typed(field('Carried'), v) },
		/*
		 * The sample's items push Strength by 4 inside the parenthesis, so
		 * `204` reads `+99`: the tile's three-character reading, since its sign
		 * makes `+100` four. `710006` reads `+355000`. The view is named for
		 * what the tile shows.
		 */
		{
			id: 'tile',
			frame: tile('Strength'),
			shows: (v) => (v === '100' ? '99' : v),
			value: (v) => typed(field('Strength'), v === '100' ? '204' : String(2 * Number(v) + 6)),
		},
		{ id: 'coin', frame: tile('Gold'), value: (v) => typed(field('Gold'), v) },
		{ id: 'pool-two', frame: HP, place: 'hit_points:5,2', value: (v) => typed(POOL, v) },
		{ id: 'pool-one', frame: HP, place: 'hit_points:5,1', value: (v) => typed(POOL, v) },
	];
	const conditions = [
		{ id: 'default-520', query: 'surface=sheet&theme=light&width=520' },
		{ id: 'large-520', query: 'surface=sheet&theme=light&width=520&text=24' },
	];
	const view = (name, query, frame, extra = {}) => ({
		name,
		query,
		size: '1400,1900',
		frame,
		pad: 6,
		...extra,
	});
	const cellQuery = (condition, cell, value) =>
		[condition.query, cell.place === undefined ? null : `place=${cell.place}`, cell.value(value)]
			.filter((part) => part !== null)
			.join('&');
	const MARKED = 'surface=sheet&theme=light&width=520';
	const LOAD_MARKED = `${typed(field('Carried'), '355000')}`;
	return [
		...conditions.flatMap((condition) =>
			['100', '355000'].flatMap((value) =>
				cells.map((cell) =>
					view(
						`headline-narrow-${cell.id}-${condition.id}-${cell.shows?.(value) ?? value}`,
						cellQuery(condition, cell, value),
						cell.frame,
					),
				),
			),
		),
		/*
		 * The reveal: a press on a cut derived opens its value, then its
		 * breakdown. Load at one unit, where its own `13` is already cut, since
		 * `&press=` runs before `&type=` would have committed a longer value.
		 * Framed on the bubble, which hangs off the body above the card.
		 */
		view(
			'headline-narrow-card-popover',
			`${MARKED}&place=load:11,1&press=${encodeURIComponent(`${LOAD} .sheetsmith-card-derived`)}`,
			'.sheetsmith-popover',
			{ pad: 90 },
		),
		/*
		 * A cut field, focused: its digits and no mark. The focus names the
		 * field by its cut state, which exists only after the typed value has
		 * committed and been measured, so the harness focuses it after the
		 * typing rather than before (`harness.ts`, `focusWanted`).
		 */
		view(
			'headline-narrow-coin-focused',
			`${MARKED}&${typed(field('Gold'), '355000')}&focus=${encodeURIComponent(`${field('Gold')}.sheetsmith-headline-cut`)}`,
			tile('Gold'),
		),
		view('headline-narrow-card-dark', `surface=sheet&theme=dark&width=520&${LOAD_MARKED}`, LOAD),
		/*
		 * Forced colors by the browser's own flag, which repaints, as the other
		 * forced-colors views take it: emulating the media feature answers the
		 * queries and repaints nothing, so a transparent glyph would pass
		 * unseen.
		 */
		view('headline-narrow-card-forced-colors', `${MARKED}&${LOAD_MARKED}`, LOAD, {
			flags: ['--force-high-contrast'],
		}),
		/*
		 * The cut derived focused, in forced colors: its ring in the system's
		 * highlight, since the cut number keeps its own colours there. `&focus=`
		 * paints what a Tab paints here, the derived having no pointer focus.
		 */
		view(
			'headline-narrow-card-forced-colors-focused',
			`${MARKED}&${LOAD_MARKED}&focus=${encodeURIComponent(`${LOAD} .sheetsmith-card-derived.sheetsmith-headline-cut`)}`,
			LOAD,
			{ flags: ['--force-high-contrast'] },
		),
		/*
		 * A cut Pool field, focused: its digits and no mark, the Pool half of
		 * the reveal. Named by its cut state for the reason the coin's is.
		 */
		view(
			'headline-narrow-pool-one-focused',
			`${MARKED}&place=hit_points:5,1&${typed(POOL, '355000')}&focus=${encodeURIComponent(`${POOL}.sheetsmith-headline-cut`)}`,
			HP,
		),
	];
}

/**
 * **The Stat block's In play polish** (`docs/features/stat-block-in-play-polish.md`):
 * every view it names, each in light, dark, more contrast and forced colors,
 * since each changes an edge those modes repaint. The briefs with no form on
 * (several, one, a green block with Brown Bear's own orange, none written), the
 * head's pair at a phone's width, and Every form with one form open beside two
 * closed, framed on the block so a scoped run draws what a full one draws.
 */
function formsPolishViews() {
	const BLOCK = '.sheetsmith-stat-block';
	const views = [
		// Brown Bear, Wolf and the Thug as briefs, the bear's with its picture.
		{ name: 'sheet-forms-none', query: 'surface=sheet&state=forms-none', size: '1400,1500' },
		// One form: one brief at the grid's track width, not across the box.
		{ name: 'sheet-forms-none-one', query: 'surface=sheet&state=forms-none-one', size: '1400,1500', frame: BLOCK },
		// Each brief's rule previews its colour: the bear orange, the rest green.
		{ name: 'sheet-forms-none-tint', query: 'surface=sheet&state=forms-none-tint&tint=green', size: '1400,1500', frame: BLOCK },
		// No form written yet: No forms yet. and Add form, as before.
		{ name: 'sheet-forms-empty', query: 'surface=sheet&state=forms-empty', size: '1400,1500', frame: BLOCK },
		// The picker on its own line under the title, Revert beside it, one height.
		{ name: 'sheet-forms-head-narrow', query: 'surface=sheet&state=forms&width=380', size: '380,3000', frame: BLOCK },
		// Brown Bear open and the others closed: one title size on every line.
		{
			name: 'sheet-forms-library-mixed',
			query: 'surface=sheet&state=forms&press=.sheetsmith-stat-block-switch',
			size: '1400,2600',
			frame: BLOCK,
		},
		// The Wolf's changes past two lines, so the clamp's ellipsis shows, and its
		// blank Speed left out of its brief.
		{ name: 'sheet-forms-none-long', query: 'surface=sheet&state=forms-none-long', size: '1400,1500', frame: BLOCK },
		// The briefs one a row at a phone's width.
		{ name: 'sheet-forms-none-narrow', query: 'surface=sheet&state=forms-none&width=380', size: '380,3000', frame: BLOCK },
		// The brief zone (`docs/features/stat-block-brief-zone.md`): the bear's and
		// the Wolf's Ability Scores in their changes line's place, the Thug's line kept.
		{ name: 'sheet-forms-none-zone', query: 'surface=sheet&state=forms-none-zone', size: '1400,1500', frame: BLOCK },
		// One brief a row, each grid on one line.
		{ name: 'sheet-forms-none-zone-narrow', query: 'surface=sheet&state=forms-none-zone&width=380', size: '380,3000', frame: BLOCK },
	];
	return [
		...views.flatMap(({ name, query, ...view }) => [
			{ ...view, name, query: `${query}&theme=light` },
			{ ...view, name: `${name}-dark`, query: `${query}&theme=dark` },
			{ ...view, name: `${name}-contrast-more`, query: `${query}&theme=light`, media: { 'prefers-contrast': 'more' } },
			{ ...view, name: `${name}-forced-colors`, query: `${query}&theme=light`, flags: ['--force-high-contrast'] },
		]),
		// The zone at the larger sheet size, light only: every size in it is a
		// fixed-px token, and its neighbours are not all fixed.
		{
			name: 'sheet-forms-none-zone-text24',
			query: 'surface=sheet&state=forms-none-zone&text=24&theme=light',
			size: '1400,1500',
			frame: BLOCK,
		},
	];
}

/**
 * **Prose rendered on both surfaces** (`docs/features/canvas-renders-markdown.md`):
 * the `markdown` state's Rich text and Stat block, drawn on the canvas from
 * their samples and on the sheet from their bodies, each through
 * `view/markdown-pass.ts` over the harness's stand-in renderer. In light, dark,
 * a true 380px, more contrast and forced colours, from one loop as the
 * companion views are; the canvas framed so the pane's tree and panel stay out
 * of a picture about prose. Then the sheet with `renderer=none`, which keeps the
 * fallback a failed render draws photographed: hyphens and asterisks as source.
 */
function markdownViews() {
	const presentations = [
		{ suffix: '-light', query: '&theme=light', wide: true },
		{ suffix: '-dark', query: '&theme=dark', wide: true },
		{ suffix: '-narrow', query: '&theme=light&width=380', wide: false },
		{ suffix: '-contrast', query: '&theme=light', wide: true, media: { 'prefers-contrast': 'more' } },
		{ suffix: '-forced', query: '&theme=light', wide: true, flags: ['--force-high-contrast'] },
	];
	return [
		...presentations.map(({ suffix, query, wide, ...view }) => ({
			...view,
			name: `editor-markdown${suffix}`,
			query: `surface=editor&state=markdown${query}`,
			size: wide ? '1500,4000' : '380,4000',
			frame: '.sheetsmith-editor-canvas',
		})),
		...presentations.map(({ suffix, query, wide, ...view }) => ({
			...view,
			name: `sheet-markdown${suffix}`,
			query: `surface=sheet&state=markdown${query}`,
			size: wide ? '1400,1200' : '380,2000',
		})),
		{
			name: 'sheet-markdown-renderer-none',
			query: 'surface=sheet&state=markdown&theme=light&renderer=none',
			size: '1400,1200',
		},
		// The prose box in forced colors in each state its field can be in
		// (`docs/features/sheet-contrast-pass.md`): focused, the source alone;
		// emptied, the placeholder; refused, the draft and the error under the
		// box. The `#` is escaped or the query ends at it. Forced colors draws one
		// palette, so a theme twin would be the same PNG. Then the unresolved
		// link wrapped across two lines, at a sheet width where *Torch of* ends
		// one line and *Revealing* starts the next, for its dotted rule on both.
		...[
			{ suffix: '-focused', query: '&focus=.sheetsmith-rich-text-input' },
			{ suffix: '-empty', query: '&type=.sheetsmith-rich-text-input|' },
			{ suffix: '-refused', query: '&type=.sheetsmith-rich-text-input|%23%23 Heading%0AA draft' },
			{ suffix: '-wrapped', query: '&width=620' },
		].map(({ suffix, query }) => ({
			name: `sheet-markdown-forced${suffix}`,
			query: `surface=sheet&state=markdown&theme=light${query}`,
			size: '1400,1200',
			flags: ['--force-high-contrast'],
			frame: '.sheetsmith-rich-text',
		})),
	];
}

/**
 * **A companion Stat block** (`docs/features/stat-block-companion-face.md`): a
 * block with no `exclusive`, read as In play reads at rest and edited behind
 * **Edit**. The Familiar, the Fate mook first and the main NPC first, each at
 * rest and behind the press (`-edit`), in light, dark, a true 380px, more
 * contrast in both themes and forced colours, from one loop as the tint views are. Each frames
 * the one Stat block its state draws, so a scoped shot reproduces its width.
 * Then the Familiar's Notes opened at rest, its picture at two widths, and the
 * empty block.
 */
function companionViews() {
	const BLOCK = '.sheetsmith-stat-block';
	// Under the 8px grid gap, so a neighbouring box's edge (the NPC states'
	// Refresh card, stacked under the block on a narrow sheet) never reaches the
	// frame. Every companion view takes it, so they all frame alike.
	const PAD = 6;
	const presentations = [
		{ suffix: '', query: '&theme=light', size: '1400,1500' },
		{ suffix: '-dark', query: '&theme=dark', size: '1400,1500' },
		{ suffix: '-narrow', query: '&theme=light&width=380', size: '380,2400' },
		{ suffix: '-contrast-more', query: '&theme=light', size: '1400,1500', media: { 'prefers-contrast': 'more' } },
		{ suffix: '-contrast-more-dark', query: '&theme=dark', size: '1400,1500', media: { 'prefers-contrast': 'more' } },
		{ suffix: '-forced-colors', query: '&theme=light', size: '1400,1500', flags: ['--force-high-contrast'] },
	];
	const faces = [
		{ suffix: '', press: '' },
		{ suffix: '-edit', press: '&press=.sheetsmith-stat-block-edit' },
	];
	return [
		...['familiar', 'mook', 'npc'].flatMap((state) =>
			faces.flatMap((face) =>
				presentations.map(({ suffix, query, ...view }) => ({
					...view,
					name: `sheet-companion-${state}${face.suffix}${suffix}`,
					query: `surface=sheet&state=companion-${state}${query}${face.press}`,
					frame: BLOCK,
					pad: PAD,
				})),
			),
		),
		{
			// Notes opened at rest: the prose in its box, scrolling the block.
			name: 'sheet-companion-familiar-open',
			query: 'surface=sheet&state=companion-familiar&theme=light&press=.sheetsmith-stat-block-disclosure',
			size: '1400,1500',
			frame: BLOCK,
			pad: PAD,
		},
		{
			// Picture on: the Owl's thumbnail after the chevron, at its name's start.
			name: 'sheet-companion-picture',
			query: 'surface=sheet&state=companion-picture&theme=light',
			size: '1400,1500',
			frame: BLOCK,
			pad: PAD,
		},
		{
			name: 'sheet-companion-picture-narrow',
			query: 'surface=sheet&state=companion-picture&theme=light&width=380',
			size: '380,2400',
			frame: BLOCK,
			pad: PAD,
		},
		{
			// No familiar yet: the sentence and Add familiar, with no foot.
			name: 'sheet-companion-empty',
			query: 'surface=sheet&state=companion-empty&theme=light',
			size: '1400,1500',
			frame: BLOCK,
			pad: PAD,
		},
	];
}

/**
 * **The placed scroll cue** (`sheet.css`, "A placed box that scrolls says more
 * is below"): a shadow along a placed scroller's foot while its content runs
 * past it, gone once it is scrolled to the end. Three scrollers, each at the
 * top and at the end, in six palettes, so every one shows the cue present and
 * gone.
 *
 * - `stat-block-play`: Brown Bear in play with the Stat block placed four rows
 *   tall rather than sixteen (`&place=` with a height), so the In play panel and
 *   the Attacks table are what the foot cuts;
 * - `stat-block-briefs`: no form on, the briefs drawing the Ability Scores zone,
 *   the same four rows, so the second row of briefs is under the foot;
 * - `record-set`: the sample's Traits, six records in its own three rows,
 *   unchanged;
 * - `stat-block-short`, light only: the briefs at five rows, which leaves 19px
 *   to scroll, less than the 24px the cue fades over, so it shows the cue
 *   opening whole on a short overflow rather than part faded.
 *
 * Shot at the top, which is how the sheet opens, and at the end through
 * `&scrolly=`, since `&scroll=` centres a target and never reaches the end.
 */
function placedScrollCueViews() {
	const SHORT = 'place=wild_shape:7,6,4';
	const STAT = '.sheetsmith-stat-block-content';
	const LIST = '.sheetsmith-record-set-fields-5 .sheetsmith-record-set-list';
	const subjects = [
		{ name: 'stat-block-play', query: `state=forms&${SHORT}`, frame: '.sheetsmith-stat-block', scroller: STAT },
		{ name: 'stat-block-briefs', query: `state=forms-none-zone&${SHORT}`, frame: '.sheetsmith-stat-block', scroller: STAT },
		{ name: 'record-set', query: '', frame: '.sheetsmith-record-set-fields-5', scroller: LIST },
	];
	const palettes = [
		{ suffix: 'light', query: 'theme=light', size: '1400,1500' },
		{ suffix: 'dark', query: 'theme=dark', size: '1400,1500' },
		{ suffix: 'narrow', query: 'theme=light&width=380', size: '380,3000' },
		{ suffix: 'contrast-more', query: 'theme=light', size: '1400,1500', media: { 'prefers-contrast': 'more' } },
		{ suffix: 'contrast-more-dark', query: 'theme=dark', size: '1400,1500', media: { 'prefers-contrast': 'more' } },
		{ suffix: 'forced-colors', query: 'theme=light', size: '1400,1500', flags: ['--force-high-contrast'] },
	];
	const short = { name: 'stat-block-short', query: 'state=forms-none-zone&place=wild_shape:7,6,5', frame: '.sheetsmith-stat-block', scroller: STAT };
	return [...subjects, short].flatMap(({ name, query, frame, scroller }) =>
		(name === short.name ? palettes.slice(0, 1) : palettes).flatMap(({ suffix, query: palette, ...view }) =>
			['top', 'end'].map((end) => ({
				...view,
				name: `sheet-scroll-cue-${name}-${end}-${suffix}`,
				query: [
					'surface=sheet',
					query,
					palette,
					end === 'end' ? `scrolly=${encodeURIComponent(`${scroller}|bottom`)}` : '',
				]
					.filter((part) => part !== '')
					.join('&'),
				frame,
			})),
		),
	);
}

const args = process.argv.slice(2);

/** The arguments `shot.mjs` reads itself, which never reach the page's query. */
const OWN = ['size', 'media', 'hover', 'hold', 'flag', 'platform', 'frame', 'pad', 'only'];
const own = (name) =>
	args.filter((arg) => arg.startsWith(`${name}=`)).map((arg) => decodeURIComponent(arg.slice(name.length + 1)));

/** `name:value` pairs into the object a view's `media` field holds. */
function mediaOf(pairs) {
	if (pairs.length === 0) return undefined;
	return Object.fromEntries(
		pairs.map((pair) => {
			const at = pair.indexOf(':');
			if (at < 1) throw new Error(`Bad media "${pair}"; want "<feature>:<value>".`);
			return [pair.slice(0, at), pair.slice(at + 1)];
		}),
	);
}

/** `<selector>|<dx>,<dy>` into the object a view's `hold` field holds. */
function holdOf(spec) {
	if (spec === undefined) return undefined;
	const at = spec.lastIndexOf('|');
	const by = spec.slice(at + 1).split(',').map(Number);
	if (at < 1 || by.length !== 2 || !by.every(Number.isFinite)) {
		throw new Error(`Bad hold "${spec}"; want "<selector>|<dx>,<dy>".`);
	}
	return { at: spec.slice(0, at), by };
}

/**
 * `only=<prefix>`, repeatable: the default views whose names start with one of
 * the prefixes, each under its own name, so a re-shot of a family stays scoped
 * without writing `custom.png`. Fails on matching nothing, since an empty run
 * looks like a passing one.
 */
const only = own('only');
const scoped = DEFAULTS.filter((view) => only.some((prefix) => view.name.startsWith(prefix)));
if (only.length > 0 && scoped.length === 0) throw new Error(`No default view starts with ${only.join(' or ')}.`);
if (only.length > 0 && args.some((arg) => !arg.startsWith('only='))) {
	throw new Error('`only=` picks default views by name and takes no other argument.');
}

const views =
	only.length > 0
		? scoped
		: args.length === 0
		? DEFAULTS
		: [
				{
					name: 'custom',
					query: args.filter((arg) => !OWN.some((name) => arg.startsWith(`${name}=`))).join('&'),
					// `size=1500,3000` for a view that runs longer than the
					// default frame: an open component form is most of one.
					size: own('size')[0] ?? '1500,1500',
					media: mediaOf(own('media')),
					hover: own('hover')[0],
					hold: holdOf(own('hold')[0]),
					platform: own('platform')[0],
					frame: own('frame')[0],
					pad: own('pad')[0] === undefined ? undefined : Number(own('pad')[0]),
					flags: own('flag'),
				},
			];

/**
 * Whether a view needs the driven path: anything `--screenshot` cannot reach.
 *
 * **A frame under 500px wide is driven without asking**, because on the other
 * path it is a lie rather than a limitation: Chrome lays the page out at 500 and
 * the PNG is cut to the frame, which looks exactly like a narrow sheet that
 * overflows its pane. `editor-narrow` was that picture until this existed.
 */
function driven(view) {
	const width = Number(view.size.split(',')[0]);
	return (
		view.media !== undefined ||
		view.hover !== undefined ||
		view.hold !== undefined ||
		view.platform !== undefined ||
		view.frame !== undefined ||
		view.staged === true ||
		width < 500
	);
}

/**
 * Real time the page is given to draw before anything is driven or captured:
 * the budget `--virtual-time-budget` gives the other path, as wall-clock time,
 * since a driven page runs on the real clock.
 */
const DRAW_BUDGET = 3000;

/**
 * How many moves a `hold` takes to cover its distance, by touch or by mouse:
 * in steps, as a hand moves, so a gesture that reads each move — a drag
 * snapping cell by cell — sees a path and not a teleport.
 */
const HOLD_STEPS = 8;

/**
 * Where an element's centre is, for a pointer to go to. Throws on no match,
 * because a hover shot of nothing looks exactly like a hover shot.
 */
async function centreOf(browser, view, selector) {
	const at = await browser.evaluate(`(() => {
		const el = document.querySelector(${JSON.stringify(selector)});
		if (el === null) return null;
		el.scrollIntoView({ block: 'nearest' });
		const b = el.getBoundingClientRect();
		return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
	})()`);
	if (at === null) {
		throw new Error(`nothing matches "${selector}" in ${view.name}: the selector is stale.`);
	}
	return at;
}

/** How long a page may take to reach its state: long, since only a page that is stuck takes it. */
const STAGE_LIMIT = 60_000;

/**
 * Wait until the page says that it is what the view is a picture of
 * (`harness.ts`, `ensureCompendiumEditor`), and then for two frames of it. Throws
 * where it says that it could not get there, or says nothing. The caret is taken out,
 * since it blinks, and a picture would depend on when it was taken.
 */
async function untilStaged(browser, view) {
	const said = await browser.evaluate(`new Promise((resolve) => {
		const { dataset } = document.documentElement;
		document.head.append(Object.assign(document.createElement('style'), { textContent: '* { caret-color: transparent !important; }' }));
		const until = Date.now() + ${STAGE_LIMIT};
		const look = () => {
			if (dataset.unstaged !== undefined) resolve(dataset.unstaged);
			else if (dataset.staged !== undefined) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolve(null), 200)));
			else if (Date.now() > until) resolve('the page never said that it was ready');
			else setTimeout(look, 50);
		};
		look();
	})`);
	if (said !== null) throw new Error(`${view.name} was not reached: ${said}`);
}

/**
 * Capture a view by driving Chrome over the DevTools Protocol.
 *
 * **The second capture path, and it exists for four states the first cannot
 * reach** (the header lists them). It started as the hover path alone: every
 * other state a still could not get to became a query on the harness page —
 * `&focus=`, `&press=`, `&scroll=` — because each is something JavaScript can
 * do, and `:hover` is not. A viewport, a media feature and a held press are the
 * same kind of thing: properties of the browser, not of the page.
 *
 * The page loads *after* the viewport and the media are set, so it never draws
 * at another width first and reflows: what is captured is a first layout at the
 * frame's own size, as `--screenshot`'s is.
 *
 * A real `mouseMoved` rather than `CSS.forcePseudoState`, deliberately: forcing
 * the pseudo-state paints the CSS and fires none of the listeners, and half of
 * what a hover does on this sheet is a `pointerenter` handler — `ui/truncation.ts`
 * decides whether to reveal a clipped string on exactly that event. And a real
 * press for a hold, rather than the synthetic `PointerEvent`s `&drag=` sends,
 * so the gesture is the browser's own: `setPointerCapture`, `:active` and the
 * pointer's own position all answer to it.
 *
 * The clip is the whole frame, so the file matches what `--screenshot` produces
 * for every other view and a reviewer can diff the two — unless the view names
 * a `frame`, which is the one view that asked for less.
 */
async function shootDriven(view, out) {
	const [width, height] = view.size.split(',').map(Number);
	const browser = await launch([...(view.flags ?? []), `--window-size=${view.size}`]);
	try {
		await browser.send('Page.enable');
		// A headless page is unfocused until its first input event, and the
		// window focus that event delivers is itself a state change: it closed
		// the name suggester before a pointer resting on it could be captured.
		// An Obsidian window being used has focus, so the page starts with it.
		await browser.send('Emulation.setFocusEmulationEnabled', { enabled: true });
		// No floor: this is what the 500px `--window-size` cannot do.
		await browser.send('Emulation.setDeviceMetricsOverride', {
			width,
			height,
			deviceScaleFactor: 1,
			mobile: false,
		});
		// Before the load, so the page's first layout already answers to a
		// coarse pointer and no hover, as a tablet's does, and the body classes
		// are on before the module script: a class added after the load would
		// restyle a panel already placed (`cdp.mjs`, `stagePlatform`).
		const platform =
			view.platform === undefined ? undefined : await stagePlatform(browser.send, view.platform);
		if (view.media !== undefined) {
			await browser.send('Emulation.setEmulatedMedia', {
				features: Object.entries(view.media).map(([name, value]) => ({ name, value })),
			});
		}
		const loaded = browser.next('Page.loadEventFired');
		await browser.send('Page.navigate', { url: `${page}?${view.query}` });
		await loaded;
		if (view.staged === true) await untilStaged(browser, view);
		else await wait(DRAW_BUDGET);
		// Held rather than trusted: a staging that silently fails draws a
		// plausible desktop sheet, which is the failure above.
		if (platform !== undefined) await checkPlatform(browser.evaluate, platform);

		if (view.hover !== undefined) {
			const at = await centreOf(browser, view, view.hover);
			await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
		}
		if (view.hold !== undefined && platform !== undefined && view.hold.mouse !== true) {
			// **A finger, where the view stages a touch platform**, because the
			// canvas answers a touch differently from a mouse: a touch drags only
			// the selected block, and on any other it pans or selects
			// (`docs/features/canvas-touch-select-step.md`). A mouse here would
			// photograph a drag no tablet reader can make. The browser decides the
			// pan from the touched element's `touch-action` at `touchStart`, as on
			// the device, and no view staged a platform with a `hold` before this
			// branch, so no earlier shot changes.
			const at = await centreOf(browser, view, view.hold.at);
			const [dx, dy] = view.hold.by;
			const touch = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
			await browser.send('Input.dispatchTouchEvent', {
				type: 'touchStart',
				touchPoints: touch(at.x, at.y),
			});
			for (let step = 1; step <= HOLD_STEPS; step++) {
				await browser.send('Input.dispatchTouchEvent', {
					type: 'touchMove',
					touchPoints: touch(at.x + (dx * step) / HOLD_STEPS, at.y + (dy * step) / HOLD_STEPS),
				});
			}
			// No `touchEnd`: the press is what is being photographed.
		} else if (view.hold !== undefined) {
			const at = await centreOf(browser, view, view.hold.at);
			const [dx, dy] = view.hold.by;
			await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
			await browser.send('Input.dispatchMouseEvent', {
				type: 'mousePressed',
				x: at.x,
				y: at.y,
				button: 'left',
				buttons: 1,
				clickCount: 1,
			});
			for (let step = 1; step <= HOLD_STEPS; step++) {
				await browser.send('Input.dispatchMouseEvent', {
					type: 'mouseMoved',
					x: at.x + (dx * step) / HOLD_STEPS,
					y: at.y + (dy * step) / HOLD_STEPS,
					button: 'left',
					buttons: 1,
				});
			}
			// No `mouseReleased`: the press is what is being photographed.
		}
		// A `title` is the host's own tooltip and never appears in a screenshot,
		// so nothing here waits for one; what this pause is for is the transition
		// a hovered surface runs (160ms on a card, per `sheet.css`).
		if (view.hover !== undefined || view.hold !== undefined) await wait(400);

		// The whole frame, unless the view names one element to frame, in page
		// coordinates so it is found wherever the sheet has scrolled it.
		const clip =
			view.frame === undefined
				? { x: 0, y: 0, width, height, scale: 1 }
				: await browser.evaluate(`(() => {
						const target = document.querySelector(${JSON.stringify(view.frame)});
						if (target === null) throw new Error('No element matches frame=' + ${JSON.stringify(view.frame)});
						const box = target.getBoundingClientRect();
						const pad = ${view.pad ?? 16};
						const x = Math.max(0, box.left + scrollX - pad);
						const y = Math.max(0, box.top + scrollY - pad);
						return { x, y, width: Math.min(${width} - x, box.width + 2 * pad), height: box.height + 2 * pad, scale: 1 };
					})()`);
		const shot = await browser.send('Page.captureScreenshot', {
			format: 'png',
			captureBeyondViewport: true,
			clip,
		});
		writeFileSync(out, Buffer.from(shot.data, 'base64'));
	} finally {
		await browser.close();
	}
}

for (const view of MAIN ? views : []) {
	const out = `${outDir}/${view.name}.png`;
	if (driven(view)) {
		// One that fails leaves no picture, not the last run's.
		rmSync(out, { force: true });
		await shootDriven(view, out);
		console.log(`${view.name.padEnd(16)} ${out}`);
		continue;
	}
	execFileSync(
		CHROME,
		[
			'--headless=new',
			'--disable-gpu',
			'--hide-scrollbars',
			// The page renders, then the settings tab renders asynchronously.
			// Without a budget the shot lands on an empty stage.
			'--virtual-time-budget=3000',
			...(view.flags ?? []),
			`--window-size=${view.size}`,
			`--screenshot=${out}`,
			`${page}?${view.query}`,
		],
		{ stdio: ['ignore', 'ignore', 'ignore'] },
	);
	console.log(`${view.name.padEnd(16)} ${out}`);
}

/**
 * Round Tracks, one card per state (`docs/features/track-segment-shape.md`,
 * Held by eye; `roundTrackSamples` in `samples.ts` says what each card holds).
 * At phone width under phone staging in both themes and in forced colors, where
 * the coarse pointer draws every segment at 1.5em; at a fine pointer at 520,
 * where the circle is smallest and the `E` and `☠` ink has to clear the ring,
 * once at 1x and once at 2x through `--force-device-scale-factor`, which the
 * `--screenshot` path honours (the driven path sets its own scale of 1), so the
 * clearance can be read in device pixels; and the four-mark pills held
 * mid-drag by a mouse, as one plugged into a tablet is, so the pending ghost is on
 * screen past the fill: a finger's drag previews nothing (`interaction/finger-tap.ts`). Measured off `document.body` through the phone query, harness built
 * first: **1369**.
 */
function roundTrackViews() {
	const query = 'surface=sheet&state=round-tracks&bar=off';
	return [
		{ name: 'sheet-round-tracks-phone', query: `${query}&theme=light`, size: '380,1700', platform: 'phone' },
		{ name: 'sheet-round-tracks-phone-dark', query: `${query}&theme=dark`, size: '380,1700', platform: 'phone' },
		{
			name: 'sheet-round-tracks-phone-forced-colors',
			query: `${query}&theme=light`,
			size: '380,1700',
			platform: 'phone',
			flags: ['--force-high-contrast'],
		},
		{ name: 'sheet-round-tracks-fine', query: `${query}&theme=light&width=520`, size: '520,1500' },
		{
			name: 'sheet-round-tracks-fine-2x',
			query: `${query}&theme=light&width=520`,
			size: '520,1500',
			flags: ['--force-device-scale-factor=2'],
		},
		{
			name: 'sheet-round-tracks-phone-held',
			query: `${query}&theme=light`,
			size: '380,1700',
			platform: 'phone',
			hold: { at: "[aria-label^='Round (four marks)']", by: [12, 0], mouse: true },
		},
	];
}
