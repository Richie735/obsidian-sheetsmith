# Vault check

Status: shipped (the full design, approved by the owner on 2026-12-03, because checks 3 and 4 are where the real app is most likely to differ from the harness). The pilot ran on 2026-12-03; its results are below. Since 2026-12-30 a run keeps the window drawing while it is out of view (**A window that is out of view**).
Board card: the owner's brief: a runner that checks a feature in the real
Obsidian app against the throwaway test vault rather than in the harness, piloted
on Record set text fields. If the pilot holds, a later session retires the
harness. That session is not part of this one.

Standard route (`docs/WORKFLOW.md` § Routes). This is tooling over a mechanism the
repository already has: `harness/inspect.mjs` attaches to a running Obsidian, and
`harness/cdp.mjs` drives a page over CDP. Stops: spec approval, the land stop.
There are no pixels in the plugin to review, so there is no design wave. The
runner's PNGs go to the land stop as evidence.

## Model question

None. This is tooling. It touches no component, no file format and no SPEC §13
question, and nothing under `src/` changes.

## What it does

`npm run vault:check -- <feature>` builds the plugin and reloads it in the
running Obsidian. It then opens the feature's fixture note as a sheet and drives
it with real keyboard and clipboard input. It prints one `PASS` or `FAIL` line per
check and saves real screenshots. Finally it puts the fixture files back
byte-identical and proves that with hashes. A failure exits non-zero. A check
only ever reports something the app really did, never a stub or a stand-in
renderer.

## Smallest version

The runner reaches Obsidian through the Obsidian CLI only, the shared CDP session
is extracted with `inspect.mjs` moved onto it, and checks 1, 2 and 5 below run
with the full guard (refuse, back up, restore, verify). It drops checks 3 and 4,
which need the suggestion popup and the pane-width search, and it has no
debug-port transport. If the background-window measurement finds that only a
relaunch flag makes captures current, this version saves no PNGs and says so.

The owner did not take this version. The full design below is the one agreed.

## Design

### Where it lives (`docs/PATTERNS.md` §2)

§2's tree covers `src/` only. It has no entry for any top-level tooling folder,
which is the gap the `docs/BACKLOG.md` § Patterns rows record for `harness/`. So
this work adds two §2 entries of its own, and does not lean on analogy:

- **`cdp/`**: one CDP session over a WebSocket. It has no dependency, and it knows
  neither the harness nor the runner: it imports nothing from `harness/` or
  `vault-check/` and names no feature, no fixture and no vault. PATTERNS applies
  to it.
- **`vault-check/`**: the runner that checks a feature in the real Obsidian, and
  one check script per feature. It touches only the vault that
  `SHEETSMITH_TEST_VAULT` names, and only through the guard described below.
  PATTERNS applies to it.

The `harness/` rows in `docs/BACKLOG.md` stay as they are, apart from "Two CDP
session clients, and they have drifted", which the session extraction fixes and
so deletes. The retirement session closes the rest by deleting the folder, or
writes the `harness/` entry if the pilot fails.

```
cdp/
  session.mjs        one CDP session over a WebSocket: connect, send, evaluate,
                     next, and attach(port), which finds Obsidian's page target
  session.test.mjs
vault-check/
  run.mjs            the entry point: refuse, guard, build, reload, run, restore
  obsidian-cli.mjs   the CLI transport: spawn, parse the output, fail on "Error:"
  vault-guard.mjs    the vault identity check, the backup, and the hash manifest
  app-state.mjs      what a run holds of the app until it is back, on disk, and
                     what is put back over what somebody did since
  app-settings.mjs   the one way a check changes a setting of Obsidian's own
  compendium-editor-state.mjs
                     the compendium editor's unsaved text, marks and tabs, set
                     aside for a check and put back
  drive.mjs          real input, finding a control, polling the note, pane width,
                     screenshots, clearing the screen after a failed check
  expectation.mjs    what a check read against what it expected, by value
  at-rest.mjs        the one wait for the page to come to rest (below)
  pictured.mjs       what a picture says where there is nothing to see (below)
  boxes.mjs          how a box is measured, to a hundredth, and what a failure
                     calls it
  theme-matrix.mjs   the four theme combinations every shot and colour read
                     runs in, applied without writing the vault (below)
  contrast.mjs       the colour reader every contrast check uses, off computed
                     styles, and its dropdown application, closed and open
  focus-wait.mjs     the preflight's wait for the window to draw
  drawing.mjs        the window kept drawing out of view, its throttling put back,
                     and the run ended where it does not draw all the same
  vault-guard.test.mjs
  obsidian-cli.test.mjs
  checks/
    record-set-text-fields.mjs
  out/               gitignored: backup, manifest, shots/*.png
```

- **The runner gets a top-level folder of its own, not a place under `harness/`.**
  §2 places a module by what it does. The runner drives the real app, and the
  harness renders a stand-in, which is the job the pilot may retire. If the runner
  sat inside `harness/`, retiring the harness would mean moving the runner first.
- **The shared session goes in a top-level `cdp/`, which is neither consumer's
  folder.** `harness/cdp.mjs` keeps the Chrome launch and the platform staging,
  which belong to the harness, and imports `connect` from `cdp/session.mjs`.
  `harness/inspect.mjs` drops its own `connect`, `evaluate` and `mainTarget` and
  imports `attach`, which opens its session through `connect`. That leaves one copy where there were two
  drifted ones. The surviving copy is `cdp.mjs`'s, which names the method in a
  protocol error and routes events to `next`. `cdp.mjs`'s header paragraph
  ("They stay duplicated because…") is rewritten to say where the session went.
  The harness can then be retired without touching the runner, and the runner
  imports nothing from `harness/`.
- **A check script is named for its feature doc's slug**, so
  `vault-check/checks/record-set-text-fields.mjs` sits beside
  `docs/features/record-set-text-fields.md`. Its exports are `note`, the
  vault-relative note each check opens, `fixtures`, the vault-relative files it
  may change, and `checks`, an ordered list of `{ name, run(ctx) }`. The runner holds no knowledge of any feature.
  **A fourth export, `created`, is optional**: the vault-relative paths a check
  may create on purpose, such as a snapshot it takes
  (`docs/features/character-snapshots.md`). The runner refuses the run unless
  each is a plain path absent from the vault before it starts, since an existing
  path is the owner's file, and deletes exactly those that exist, by path and
  outside any trash, after every check and before the final verify. Anything
  else a check adds is still an `added:` and fails the verify.
- **Lint and type coverage match the harness's.** Today `harness/*.mjs` sits in
  `eslint.config.mts`'s `globalIgnores`, and `tsconfig.json` includes only `.ts`,
  so eslint and tsc each cover none of those scripts. The reason given in the
  config is that `obsidianmd`'s recommended set is type-aware and needs
  tsconfig's project, which a Node script sits outside of. `cdp/*.mjs` and
  `vault-check/**/*.mjs` join that ignore entry with the same comment. They are
  not covered either, and this doc says so instead of implying they are. Their
  `.test.mjs` files are the exception. Vitest's default include picks them up,
  so `npm test` runs them.
- **No new dependency.** Node's built-in `child_process`, `crypto`, `fs`,
  `fetch` and `WebSocket` are enough (the `harness/cdp.mjs` rule).

### Transport: the CLI only

**The runner speaks the Obsidian CLI, and nothing else.** It needs no relaunch, so it
works against the Obsidian the owner already has open. Everything the runner does
is a CLI call, and that includes raw CDP through `dev:cdp`. This was probed
read-only on 2026-12-03, against Obsidian 1.15.1:

- `obsidian vault=<name> <command>` works, and `vault=` must be the first
  argument.
- The CLI exits 0 on every failure. `Vault not found.`, `Error: <message>` and
  `Error: '<method>' wasn't found` all printed with exit 0. So the parser is the
  only failure signal. `obsidian-cli.mjs` treats any first line starting with
  `Error:`, or equal to `Vault not found.`, as a thrown error that carries the
  line. `obsidian-cli.test.mjs` holds that parser to the strings seen above,
  because a parser that misses a failure turns it into a pass and nobody would see
  it (§10).
- `dev:cdp method=Runtime.evaluate params={…returnByValue, awaitPromise}`
  returns the protocol's JSON, with `exceptionDetails` on a throw. So `evaluate`
  goes through `dev:cdp` and not `eval`, which prints `=> value` and rejects a
  top-level `return`. That way the runner has a single output format to parse.
- The calls are spawned with an argument array and no shell, so neither a quote
  in a param nor a Unicode thin space in a path is ever reinterpreted. Captures
  come from `dev:cdp method=Page.captureScreenshot`, base64 in the JSON, and
  never from `dev:screenshot`.

`obsidian-cli.mjs`'s `send` and `evaluate` have the shape of `cdp/session.mjs`'s
session, and it reads an evaluate's result with that module's `evaluateResult`,
so the two spell the protocol's evaluate policy once.

**The debug-port route was built and then removed.** The agreed design had a
second transport, chosen by setting `OBSIDIAN_DEBUG_PORT` and going through
`cdp/session.mjs`'s `attach`. It existed only in case the background window
needed a relaunch flag to paint (next section), since a relaunch is also what
opens a port. The pilot answered that question without one: `dev:cdp` captures
are current with another app in front. The route was never exercised, and review
found a refusal gap in it (a throw after a successful attach exited 1 with the
debugger left attached). So the owner had it removed at the land stop rather
than fixed. `attach` stays in `cdp/session.mjs` for `harness/inspect.mjs`, and
`OBSIDIAN_DEBUG_PORT` is no longer the runner's configuration.

### The background-window question: measured by the build, not presumed

The hand run on 2026-12-03 saw `dev:screenshot` return a stale frame until
Obsidian came to the front. A read-only probe for this spec found the window
reporting `document.visibilityState === 'visible'` and
`document.hasFocus() === false` while another app was in front.

**Pass and fail never depend on paint.** Every assertion reads the DOM or the
file. `getBoundingClientRect` forces layout, container queries included, even in
a window that is not painting. So only the PNGs can go stale. One thing is an
open risk rather than an assumption: whatever the plugin hangs on a
`ResizeObserver` or `requestAnimationFrame` may not run in a throttled window.
Check 4 is where that would show.

With another app in front, the build tries each of the following. For each, it
records whether a capture taken after a visible DOM change shows the change, and
whether it took the owner's screen:

1. Nothing: `Page.captureScreenshot` alone.
2. `Emulation.setFocusEmulationEnabled { enabled: true }`, then a capture. This
   is undone at the end.
3. `Page.bringToFront`, then a capture.
4. A relaunch with `--disable-backgrounding-occluded-windows`,
   `--disable-renderer-backgrounding` and
   `--disable-background-timer-throttling`, then 1 again.

The runner uses the first option that works and does not take the screen. If
only 3 works, the runner brings Obsidian forward and prints a line saying it did.
The answer goes under **Pilot results** below, which settles whether the runner
can run while the owner works.

**That answer was for a window that still drew, and one out of view may not.** The
next section has what the runner does about it.

### A window that is out of view

Electron throttles a page whose window is out of view: it draws no frames, no
resize observer fires, and a press is answered late or not at all. Measured by the
owner in the test vault, at 380 by 800 with touch on:

| The page | It draws | A tap is heard |
| --- | --- | --- |
| Loaded with the window shown, throttling then turned off, then hidden | About 120 frames a second | Within about 45ms |
| Loaded with the window hidden, throttling turned off after | The same at first, and 0 or 1 once a phone's size and touch are on | 1.3 to 2s late |

Turning it off once more did not help the second. Showing the window first did. So
(`drawing.mjs`):

- **A run turns the throttling off** (`setBackgroundThrottling(false)`) before it
  builds, and puts back what it found at the end.
- **After every load of the page** the window is shown without the focus
  (`showInactive`), waited for until it is in view and draws, and only then is the
  throttling turned off again. A page starts throttled whatever the app says of it.
- **Drawing is told by the rate of frames**, and by nothing the page says of itself:
  `document.visibilityState` can say hidden of a page that draws. Under 30 frames a
  second, counted over 250ms and once more over 1s, is not drawing. One frame is no
  proof, since a slowed page still draws about one a second.
- **The rate is read** after each reload of the plugin, before each check, after each
  load of the page, once a phone's size or touch is set, and where a press or a tap
  gets no answer or what it aims at does not settle.
- **Where it is too low the run stops**, and everything is put back: `the window
  stopped drawing`, or `the window could not be shown after the page was loaded again`.
  No later check is run, since nothing it said could be trusted.
- **A press with no answer also says what the page heard of it**, so one that never
  reached the page is told from one the page did nothing with.

**Known gap: between two runs.** A run waits for the window to draw before it turns the
throttling off, and puts it back at its end. So if another window covers Obsidian
between two runs, the next one waits two minutes and is then refused. Bring Obsidian
to the front, or keep its window on top, for a row of them.

`drawing.test.mjs` holds `drawing.mjs` without the app, and `focus-wait.test.mjs` the wait.

### What one run does

1. **Refuse unless the vault is the test vault.** `SHEETSMITH_TEST_VAULT` holds
   the vault's absolute path, and the vault's name is the folder's basename. The
   runner refuses, with exit code 2 and a sentence saying why, when any of these
   holds:
   - the variable is unset;
   - Obsidian is not running;
   - the CLI's active vault is not that name;
   - `app.vault.adapter.basePath` does not realpath to the variable;
   - `.obsidian/plugins/sheetsmith` in that vault is not a symlink resolving to
     this repository;
   - another vault check is still going;
   - the compendium editor holds unsaved text the device had no room for
     (§ An interrupted run);
   - `vault-check/out/` holds a backup from a run that never restored, and the
     vault's files are not as that run found them (§ An interrupted run);
   - the app's window does not draw within 120s (`focus-wait.mjs`). Once the
     vault is known to be the test vault, the runner counts its frames and reads
     `document.hasFocus()` through `dev:cdp` every 2s and prints each
     reading as a `window` line, but refuses only a window that draws fewer than
     30 frames a second. Focus is
     logged and never refused on: `document.hasFocus()` read from outside the
     window follows the last reload or input, not the owner's click (the
     owner activated the window by hand and both `dev:cdp` and `obsidian
     eval` still read it false), so a focus gate refused a window that was in
     front. A check that needs focus asserts it where it matters, as
     `snapshot-compare.mjs`'s forced-colors step does. `focus-wait.test.mjs`
     holds the polling with a stand-in clock.

   The runner also prints the window's theme before the first check and after
   the restore (`Theme at the start:` and `Theme at the end:`): the theme the
   app has loaded, the body's scheme class and the theme its config names, so
   a run shows that the theme matrix put the window back.

   The symlink condition is what marks a dev vault, since a real vault installs
   the plugin as a copy. The leftover backup condition prints the command to put
   it back. The identity check always asks for the open vault without `vault=`
   first, and names the vault only once it has matched, so whether `vault=<name>`
   opens a closed vault is never relied on. A refusal after the first `dev:cdp`
   call detaches the debugger again where the run found it detached, so a refused
   run touches nothing, but for putting back what a killed run left of the app.
2. **Guard the fixtures.**
   - Write a sha256 manifest of every file in the vault. It excludes
     `.obsidian/workspace.json`, `.obsidian/workspace-mobile.json`, and the
     `sheetsmith` plugin symlink, which is this repository. Obsidian rewrites the
     two workspace files on every pane change, and the runner changes panes.
     Anything else the build finds it must exclude is added to that one list in
     `vault-guard.mjs` with its reason.
   - One known candidate: `.obsidian/plugins/notebook-navigator/data.json`. That
     plugin probably rewrites it as notes are opened and selected. The first run
     records whether it changes. If it does, it joins the exclusion list with that
     reason, so a correct run never exits 3 because of another plugin's state.
   - Copy the check's `fixtures` into `vault-check/out/backup/`.
   - The manifest is taken at the start of the run, so the fixed Skills ranks
     (below) are the baseline the moment the dev has made the edit.
3. **Build and reload.**
   - Turn the window's throttling off first (§ A window that is out of view).
   - Run `npm run build`. Stop on a non-zero exit.
   - Clear errors with `dev:errors clear`.
   - Run `plugin:reload id=sheetsmith`.
   - Poll until the plugin instance is loaded and has stayed the same instance
     for a settle window. This waits out the Hot Reload plugin, which reloads on
     its own when `main.js` changes, because the repository carries
     `.hotreload`.
   - Fail if `dev:errors` is not empty.
4. **Run each check in order.** Before the first, read the open Sheetsmith
   leaves (`leaves.mjs`). Each check, once the window is seen to draw:
   - opens the note in a new tab (`open path=… newtab`), or adopts the
     runner's own tab where a reload of the app restored it under a lost
     handle (its leaf id is kept in session storage);
   - runs `command id=sheetsmith:open-as-sheet` if the leaf is still markdown;
   - waits for the sheet view and its component labels;
   - drives the sheet;
   - where it failed, turns touch and phone emulation off and closes every open
     modal (`clearStage`), so the next check finds nothing over its sheet;
   - closes its tab, then detaches every Sheetsmith leaf open beyond those at
     the start, logged as `LEFT OPEN`;
   - restores the fixtures.

   After the last check the run asserts it ends with as many Sheetsmith leaves
   as it started with, logging both counts and each leaf's file. It is a
   runner step, not a check's, because the runner opens a tab for every check.

   Restoring after every check means a check that writes cannot change what the
   next one reads, and one failure cannot cascade. A check that throws counts as
   failed, and the run goes on to the next, unless the window stopped drawing.
5. **Report.**
   - One line per check: `PASS` or `FAIL`, the check's name, its seconds and, on
     a failure, what it read against what it expected.
   - The screenshots in `vault-check/out/shots/<check>.png`, cropped to the
     component.
   - The total time.
6. **Restore and verify, always.**
   - This happens in a `finally`, and on `SIGINT` and `SIGTERM`, once every call
     already on its way to the app is over.
   - Put back what the run changed of the app, after the files and before the
     hashes, the window's throttling last of it (§ An interrupted run).
   - Undo any emulation the run set, close any modal it left open, and restore
     the pane width.
   - Close any tab the run opened, the sweep included, so a run stopped midway
     leaves no tab either.
   - Write every backed-up fixture back, and delete each declared `created`
     path that exists.
   - Wait for the manifest to stay the same across a settle window, then
     recompute it.
   - Print the before and after hashes of each fixture, and the whole manifest's
     digest before and after.
   - Any difference fails with exit code 3, naming the file. The backup is then
     kept and not deleted.

   Exit codes: 0 when everything passed, 1 when a check failed, 2 when the run was
   refused, 3 when the vault or the app was not restored.

### An interrupted run

A check may change what no file of the vault holds: a setting of Obsidian's own
(`withAppSetting`), and what the compendium editor keeps, which is its unsaved
text on the device, the marks in the plugin's `data.json` and its open tabs
(`staged`). Every run changes one more, whether the window is throttled out of view. `vault-check/out/app-state.json` holds what was there, whole, from
before the first change until it was read back from the app. It is written under
another name and renamed, so a kill while writing leaves the last whole one.

- **The run puts it back however it ends**, on Ctrl-C too. The CLI runs in a
  process group of its own, since a CLI that Ctrl-C stopped says nothing of the
  call the app is still making. npm sends its child the Ctrl-C the terminal sent
  it already, so the same signal within a second is not a second press. A second
  press stops at once, and the next run puts back the rest.
- **The next run puts it back where this one was killed**, of any feature that has
  checks, once the vault is known to be the test vault and before anything else. It
  refuses while the other run is still going.
- **A setting is back once the app has it in memory and in `app.json`**, read off
  the app's own table and not `getConfig`, so an unset one is unset again. The
  file's bytes come back unless another setting in it changed.
- **The editor's tabs are closed, then its keys written, then the plugin loaded
  again, then the tabs opened**, since a tab stores its text as it closes. The text
  is read back before the tabs are opened, since the editor lets go of a draft whose
  file says the same already. The tabs open in their group and place, or among the
  tabs in use where their split closed with them, and without their history. Between
  two checks they stay closed.
- **Nothing somebody did after a kill is lost.** The file's time is when the run
  was last alive, and while the text is set aside the app notes what is written
  over it, and when. So the run's own text goes, and any other is kept beside what
  is put back, under a free number. The run then stops and names it, with exit 3.
  Where it is newer text of the same thing, or no number is free, all the rest is
  put back, and that one saved text stays in the file. Every run stops with exit 3
  and names it until there is a place for it. A setting that is neither what it was
  nor what the run set is left, and named once.
- **Text the device had no room for is never lost to a reload.** It is only in the
  plugin's memory, so a run is refused while there is any, before it builds.
- **The files a killed run left are not put back by the next one.** A note says
  nothing of who wrote it last, so one that differs may hold what the owner did
  since. The app does not wait for that: it is put back first, and then the run is
  refused as before, naming every file that differs. Where none does, the backup
  is of nothing: it is dropped and the run goes on. Only files are compared, so an
  empty folder a check made is not seen, and that check then refuses to begin.

After a kill the app may have been reloaded, by a check or by the owner, and its
notes are then incomplete. Text they do not account for reads as somebody's, and is
kept, and so does a tab with no time of use.

**What is not put back:**

- An import open in the editor: its tab opens again, and the file chosen in it is
  gone, as with any reload of the plugin, which every run makes.
- After Ctrl-C and after a kill: the sidebar tab and the folders `withExplorer`
  opened, the page menus of `withPageMenus` until the app is loaded again, and the
  sorts `keepingSorts` in `checks/sorted-entries.mjs` holds in memory.
- After a kill alone: the sheet's tab, an open modal, the sidebar's width, and an
  emulated phone where nothing else was held.

### Driving the sheet (`drive.mjs`)

These are the techniques the hand run proved. Each one is a single function, so
a check never spells out raw CDP:

- **Finding a control.** Find the component by its
  `.sheetsmith-component-label` text, the label class every component carries, then the input inside it by
  `aria-label="<record> <field>"`. Scoping to the component is required because
  "Bless Duration" exists in three components on this note.
- **Focusing.** Focus the input in place with a click: `Input.dispatchMouseEvent`
  at the centre of its rect.
- **Typing.** `Input.insertText`.
- **Keys.** Enter and Escape are `Input.dispatchKeyEvent` `keyDown` and `keyUp`
  with `windowsVirtualKeyCode`.
- **Pasting.**
  - Save the clipboard.
  - `require('electron').clipboard.writeText(…)` in an evaluate.
  - Send Cmd+V as a `keyDown` with `modifiers: 4, commands: ['paste']`.
  - Restore the clipboard, so the owner's clipboard survives a run.
  - **How much of the clipboard survives is the dev's choice, made on whichever
    approach holds in the build.**
    - Option one: save every format Electron's `clipboard` exposes
      (`availableFormats()` and `readBuffer` for each) and write all of them back.
    - Option two: save and restore the text only. This doc then states that
      limitation, and the runner's first line of output says it too, for example
      "Clipboard: only text is kept across a run".
- **Waiting for a write.** Poll the note's bytes on disk until they change, with
  a bound of 8s. For "nothing was written", wait out a 4s settle window and
  compare. The hand run saw writes land 1 to 3s after the commit. Both numbers
  are named constants carrying that reason.
- **Waiting for the page to come to rest** (`atRest`, `at-rest.mjs`). What is measured or
  pictured is at rest first, and not after a fixed wait.
  - **At rest is by where things are, frame after frame.** For 150ms and at least five
    frames, the element asked about and every window, suggestion list, menu and notice in
    sight is the same element in the same place and as large. None of those windows is
    still below the screen, nothing in them was drawn again or scrolled, and no animation
    that ends is running.
  - `getAnimations()` is not enough. On a phone the app holds a window out of place for up
    to a tenth of a second before its slide begins, and no animation runs then.
  - It fails after 5s and says what moved last, from where to where.
  - `screenshotElement` waits like this by itself. A press on a phone waits until the
    window or menu it is in is in place.
  - **An element with no size is at rest too**: one in a tab that is not in front, or one
    the page let go of. So `screenshotElement` and `frameShot` fail where there is nothing
    to see (`pictured.mjs`), and say whether the element is still in the page, which file
    and view the active tab shows, the window's size, and whether Sheetsmith was loaded
    again during the check.
  - **Known limit:** an element inside a page or window that a script moves by its style
    is not noticed (`docs/BACKLOG.md` § Patterns).
  - A fixed wait is still right where a check holds that something does not happen.
- **How high a control is.** At least 44px under a finger, measured to a hundredth of a
  pixel (`boxes.mjs`), so that a rounding error of the browser is not a failure. A failure
  says the name, the height and the place of each box that is too low.
- **Pane width.**
  - Read `app.workspace.leftSplit.size` first.
  - Search `setSize` for the split widths that put the list's measured width on
    either side of a target.
  - Restore the original size in the runner's `finally`.
- **Screenshots.** `Page.captureScreenshot` with a `clip` set to the component's
  rect.
- **Loading the app again**, for a restart or in and out of a phone's emulation. The
  page answers the call first and loads again 50ms later, since the answer goes out
  through that same page and could be lost with it.

### The first consumer: `checks/record-set-text-fields.mjs`

The fixtures are `Characters/Records.md` and
`Sheetsmith layouts/Record variations.sheetsmith`. The five checks below are the
brief's. The by-hand list in `record-set-text-fields.md` is what they replace,
apart from its phone emulation and WebKit items.

1. **duration commits.**
   - In "Spell details headed", type `1 minute` into the blank "Fireball
     Duration" and press Enter.
   - The note then differs from the backup in exactly one line, and that line is
     `Duration: 1 minute` inside the Fireball record of that section.
2. **link refused.**
   - Paste `[[Self]]` into "Shield Range" and press Enter.
   - After the settle window the note is unchanged, and the input still holds
     `[[Self]]`.
   - The refusal text is shown, word for word: the brief's sentence, which
     `fenced-link.ts` assembles.
   - Escape puts `Self` back, and the component's status region reads "Shield
     Range restored to Self".
3. **key suggests, field does not.**
   - Typing into a Class field in "Homebrew features" opens Obsidian's suggestion
     container with "Fighter" among its items.
   - Typing into "Bless Duration" opens none.
   - Each typed draft is dismissed with Escape. The fixture restore after the
     check covers any draft that reached the note.
4. **strip threshold.**
   - At the narrowest reachable list width of 520px or more, "Range and duration"
     draws its heading strip. At the widest reachable width of 518px or less, it
     does not. The check prints both widths it reached. 520 is 232 + 96 × 3.
   - At the first of those widths, every record name is at least 96px wide, and
     every text input's rect lies inside its record row's rect on the left and on
     the right.
   - Screenshots are taken at both widths.
5. **no write on reading.** Record the note's hash, then do each of these with
   the settle window after it:
   - close and reopen the note;
   - collapse a group in "Spell details" and expand it again;
   - focus "Bless Range" and press Tab out of it.

   After each one the hash is unchanged.

### The vault fixture fix

`Characters/Records.md`'s "Skills with specialties" records store `Rank: Trained`
and `Rank: Expert`. A `level` field stores a position, so every ring draws
Untrained.

- **The fix:** `Rank: 0` for Untrained, `Rank: 1` for Trained and `Rank: 2` for
  Expert, as `harness/samples.ts` stores its ranks.
- **Who and when:** the dev, by hand during the build, before the first runner
  run. It is a vault edit outside the repository, so no commit carries it, and the
  runner's baseline picks it up (step 2 above).
- **The recipe:** the recipe in `record-set-text-fields.md` § "The throwaway
  vault fixture" is amended to say the records store positions, giving the five
  values. That edit is a commit.
- **The check:** the dev checks the rings in the app and records what they show.
  This is not a runner check.

### Error states

- When the run is refused, nothing has been touched, the debugger's attached
  state included, but for what a killed run left of the app, which is put back
  first. The run prints a sentence naming the failed condition and exits 2.
- When the build fails, the runner restores (only the throttling was changed), prints the
  build's own output and exits 1.
- When the CLI returns `Error:` mid-check, that check fails with the CLI line, and
  the run goes on to the next check and then to the restore.
- When the window stops drawing, that check fails, no other is run, and the run goes
  on to the restore and exits 1.
- When the restore of the files fails, the run exits 3. The backup stays in
  `vault-check/out/backup/` and the next run is refused until it is dealt with.
  When that of the app does, `vault-check/out/app-state.json` stays, and the next
  run tries again. One that cannot be read stops every run with exit 3, naming it.
  This is the one state that needs the owner, and the message says so.

## The theme matrix

Added for GitHub issue 6 (a dropdown's open list unreadable in light mode,
reported in ITS Theme and reproduced in the default theme). Bug route, so no
feature doc of its own; the rule and its mechanism live here.

**The rule.** A check that takes a shot, or reads a colour or a contrast, runs
it in four combinations: Obsidian's default theme and ITS Theme, each light and
dark, named `default-light`, `default-dark`, `its-light` and `its-dark`. A
behaviour assertion that colour cannot change may run once. ITS Theme joins the
default because it is widely used by TTRPG players, which is who this plugin is
for. `docs/WORKFLOW.md` § Gates carries the rule.

**One helper, `theme-matrix.mjs`.** `withThemeMatrix(ctx, each)` calls
`each(combo)` once per combination, theme by theme so ITS Theme's stylesheet is
loaded once for both its schemes, and a shot is named
`shotName(base, combo)`, the check's name then the combination's. It replaced
the hand-rolled light and dark loops in `character-snapshots.mjs` and
`snapshot-compare.mjs`; every shot those checks took in two schemes they now
take in four, so their PNG names end in the combination's slug rather than
`-light` or `-dark`. The enumeration, the names and the order of the switches,
the restore after a throw included, are held by `theme-matrix.test.mjs`.

**Switching a theme writes nothing.** Read in the app's own code (1.15.1):
`app.customCss.setTheme(name)` writes `cssTheme` to `.obsidian/appearance.json`
and then loads the theme, by setting `customCss.theme` and calling
`customCss.loadTheme()`, which reads `.obsidian/themes/<name>/theme.css` and
puts it in the app's theme `<style>` element. The helper does only the second
half. The scheme is the body's `theme-light` or `theme-dark` class, as the
checks always swapped it, and `css-change` is triggered after each switch as
the app's own `updateTheme` does, so a view that re-picks a colour on that
event (`pickTagText`) is read as a reader would see it. After a switch the theme's fonts
get up to 3s to load, since text is as wide as its font, and the run says so where they
did not. Each switch then
asserts that the theme the app has is the one asked for, that its stylesheet is
non-empty for ITS Theme and empty for the default, and that `cssTheme` still
reads what it read before the matrix, which would catch a switch that
persisted. The window's state is put back in a `finally`, reloading the found
theme's stylesheet unless it is certainly the one loaded.

**The vault guard covers this.** The manifest hashes every file in the vault
but `.obsidian/workspace.json`, `.obsidian/workspace-mobile.json` and the
plugin symlink, so `.obsidian/appearance.json` and the theme folders are in it:
a matrix that wrote either would fail the verify with exit 3, naming the file.

**The fixture.** ITS Theme 1.4.22 installed in `.obsidian/themes/ITS Theme/`
and not selected, with the default theme active. The matrix refuses a
combination, naming how to install it, where the theme is missing, rather than
reading the default twice.

**An open `<select>` list is read, not photographed** (`contrast.mjs`). On
macOS the list is a native menu: a page capture does not hold it, and a real
press opens it and blocks the run (`checks/snapshot-compare.mjs`). On Windows
and Linux Chromium draws the list itself from each option's computed `color`,
`-webkit-text-fill-color` and `background-color`, so those are read, and the
ratio is computed with the text's alpha laid over its background, the select's
and the window's `Canvas` in its colour scheme. A shot shows the closed face.
So the list's contrast is proven on every platform as the colours the page
hands the list, and its pixels on Windows and Linux only by reasoning.

**Issue 6's check, `checks/dropdown-contrast.mjs`**, on `Characters/Harness
populated.md`: every dropdown on the sheet, in the modifier form, and in the
layout editor (as it opens, then with *Inventory* and *Heritage* chosen) reads
at least 4.5:1 closed and open in all four combinations, each shot; and under
forced colors no face is drawn, every option is left to the mode, and every
reading holds. The compare banner's snapshot switch is read in
`snapshot-compare.mjs`, in its panel contrast step and its forced-colors step.

**Issue 8's check, `checks/finger-tap.mjs`**, in the app's phone mode, with a
finger that goes down on a Track, a Pool's number, its card, **Adjust**, **+** and
**−**, and a Stat block's **+** and **−**. **First run on 2027-01-02: 3 of its 6 parts
passed.** The three failures were the script's and not the plugin's: its swipe stopped
before it lifted, which the app does not open its sidebar for, the record's maximum was
too low for six taps, and the scroll was read from the Stat block's own area. **The
corrected check, which is what follows, ran the same day and all 6 parts passed**: the
sheet scrolled 149 to 150px from each of the eight controls, and the sidebar was open from
all eight where the finger still moved as it lifted and closed from all eight where it
stopped.

- **The fixture is `Characters/Pools.md` and its layout**, the pair
  `docs/features/pool-value-hugs-ceiling.md` describes, which has no Track and is
  too short to scroll. Each check writes its own content over both
  (`finger-tap-fixture.mjs`) and the runner puts them back: eight plain cards,
  **Level** `1`, a Track **Stress** at 2 of 5, a Pool **Hit points** at 5 of 30,
  a Stat block **Forms** with one record **Wolf** at `HP: 7 / 60`, and eight more
  plain cards. A second note on the same layout, with no value the same, is written
  over `Characters/Bran of the lanterns.md`.
- **Forms is five rows tall**, so that its record fits. Where it does not, the card
  scrolls in an area of its own, which takes the first scroll. The check looks for any
  such area between each control and the sheet before it scrolls, and fails with its
  class and how far it goes.
- **A scroll** from each moves the sheet, read from what the sheet itself scrolls in.
- **A swipe** across each, with both endings. A finger still moving as it lifts opens the
  left sidebar. One that stops first need not, and the log says which it did.
- **Neither changes a value or the note, or gives anything on the sheet the focus.** The
  app itself takes the focus off whatever has it as its sidebar begins to open, so where
  it goes off the sheet is logged and not held.
- **The first tap** on each does its job: the one line it writes and no other, or
  the focus in the number, or the panel open. A hold on **+** repeats, as one write.
- **Six taps 750ms apart** on **+**, each down for 200ms, count six: a run is
  written 700ms after its last step, and that moment falls under a finger. The
  check says so from the times the page heard, and fails where none did.
  **This part passes on the code from before the fix too**, so it guards how the taps are
  counted and does not prove the fix.
- **A tap followed at once by the second note** is written into the first, and the
  second keeps its bytes.
- **A tap that leaves an unsaved edit** on **Level** keeps the edit, and **+**,
  **−** and **Adjust** are still answered.
- A scroll and a swipe are each **one** protocol call
  (`Input.synthesizeScrollGesture`), since the app gives a swipe up after 200ms
  without movement and each call is a process of its own.
- No keyboard shows in phone mode on a computer, so what is read is whether a
  field has the focus.

## Config fields

None. The runner is configured only by `SHEETSMITH_TEST_VAULT`, which is
required and never committed with a value. `OBSIDIAN_DEBUG_PORT` is not read by
the runner: it was its opt-in second transport until that route was removed
(Transport, above), and it remains `harness/inspect.mjs`'s own setting.

## Data and file model

The runner writes nothing in the repository except `vault-check/out/`, which is
gitignored. Inside the vault it writes only the declared fixtures, and only to
put their backed-up bytes back, and deletes only the declared `created` paths,
which it refused to run over had any existed before. Edits made by a check go through the plugin, as a
player's would. No note format, layout format or `src/` module changes, so
Constraints 3 and 4 are untouched. The manifest check is itself a Constraint 3
witness: a sheet that rewrote a note it only read would fail check 5 and the
final verify.

Nothing committed names a path, a vault or a person. The vault is reached only
through `SHEETSMITH_TEST_VAULT`, and docs refer to it by that variable.

## Acceptance criteria

### Held by tests and gates

- [x] `npm test`, `npm run lint` and `npm run build` pass.
- [x] `obsidian-cli.test.mjs` passes. It holds the output parser to the strings
  the CLI printed on 2026-12-03: `Vault not found.`, `Error: x`, a `dev:cdp`
  `exceptionDetails` reply, and `Error: 'Bogus.method' wasn't found` each throw,
  and a `{"result":…}` reply returns the value.
- [x] `vault-guard.test.mjs` passes. It covers the manifest's exclusion list and
  the diff that names a changed, added or removed file, run against a temp
  folder.
- [x] `harness/inspect.mjs` and `harness/cdp.mjs` each import their session from
  `cdp/session.mjs`, and neither defines `connect` or `evaluate`.
  `npm run harness:shot -- only=sheet-text-fields` still writes every
  `sheet-text-fields*` PNG.
- [x] `docs/PATTERNS.md` §2 has an entry for `cdp/`. It says the folder holds the
  shared CDP session, that the module has no dependency and knows neither the
  harness nor the runner, and that PATTERNS applies to it. Nothing under `cdp/`
  imports from `harness/` or `vault-check/`.
- [x] `docs/PATTERNS.md` §2 has an entry for `vault-check/`. It says the folder
  holds the runner and the per-feature check scripts, that it touches only the
  vault `SHEETSMITH_TEST_VAULT` names, and that PATTERNS applies to it.
- [x] The `harness/` rows in `docs/BACKLOG.md` § Patterns are unchanged, apart
  from "Two CDP session clients, and they have drifted", which is deleted because
  this work fixes it.
- [x] `docs/BACKLOG.md` § Patterns has a row for a plain-JS eslint block over
  the Node scripts in `harness/`, `cdp/` and `vault-check/`. The row is new: on
  2026-12-03 BACKLOG had none.
- [x] `git grep` over the diff finds no home path, vault name or user name.

### Held by running it (brought to the land stop)

- [x] With `SHEETSMITH_TEST_VAULT` unset, and again when it is set to another
  folder, the runner exits 2 before any build, and the vault manifest is
  unchanged.
- [x] `npm run vault:check -- record-set-text-fields` prints five `PASS` lines
  and exits 0, with `vault-check/out/shots/*.png` present.
- [x] A deliberately broken expectation fails its check: for example, check 1
  expecting `2 minutes`. The run then exits 1, still restores, and prints
  matching before and after hashes.
- [x] A check that throws on purpose gets the same restore and verify.
- [x] The before and after manifest digests match on every run, and both are
  shown at the land stop.
- [x] The clipboard is handled one way or the other:
  - either every format Electron exposes is restored after a run, shown by a
    clipboard holding an image or rich text that comes back intact;
  - or only text is restored, and both this doc and the runner's start-up line
    say so.

### Recorded in this doc's Pilot results before landing

- [x] The end-to-end time of the five checks, measured beside
  `npm run harness:shot -- only=sheet-text-fields` plus
  `node harness/measure-groups.mjs text-fields` on the same machine.
- [x] The background-window answer, covering the four options above, which one
  the runner uses, and whether it takes the screen.
- [x] That the identity check always asks for the open vault without `vault=`
  first, so whether `vault=<name>` opens a closed vault is never relied on.
- [x] Whether `dev:cdp` needs `dev:debug on`, and if it does, that the runner
  restores the debugger state it found.
- [x] What the runner could not check. At least: phone checks, because
  `dev:mobile` is Chromium emulating a phone and not WebKit, and the one real iOS
  check so far needed a page Safari could load, which was the harness. Also
  `record-set-text-fields.md`'s WebKit ellipsis item.
- [x] The Skills with specialties rings, as seen after the fixture fix.
- [x] Whether `.obsidian/plugins/notebook-navigator/data.json` changed during
  the first run, and if it did, that it was added to the exclusion list with its
  reason.
- [x] Which clipboard approach the runner took.

## Pilot results

Measured on 2026-12-03, against Obsidian 1.15.1 on macOS, one display, with the
test vault open and another app in front for every run.

- **Time.** `npm run vault:check -- record-set-text-fields` took 41s end to
  end on the final run (52s on the first), of which the five checks took 29s
  (3.2, 8.7, 2.0, 2.3 and 13.0s) and the build and reload most of the rest. The
  settle windows are the bulk of the checks: check 5 waits out three of them. On
  the same machine `npm run harness:shot -- only=sheet-text-fields` took 27s
  (eight PNGs, after `npm run harness`) and
  `node harness/measure-groups.mjs text-fields` 109s: 136s together, against
  41s.
- **The background window. Option 1 is enough, and the runner takes nothing
  from the screen.** With another app frontmost and covering Obsidian, a
  magenta panel added to the DOM appeared in the very next
  `Page.captureScreenshot` through `dev:cdp`, and was gone from the one after
  it was removed. `dev:screenshot` under the same conditions returned a stale
  frame without the panel, which is what the hand run saw.
  - Option 2, `Emulation.setFocusEmulationEnabled`: also current, so not
    needed, and the runner sets no emulation.
  - Option 3, `Page.bringToFront`: also current, and it did not take the
    screen either (the other app stayed frontmost). Not needed.
  - Option 4, the relaunch flags: not tried, because option 1 already works
    and a relaunch would close the owner's running app.
  - The open risk is closed for this machine: `requestAnimationFrame` ran 4ms
    after it was asked and a `ResizeObserver` 7ms, in the background window.
    *It was open again for a window out of view, and is closed by
    § A window that is out of view.*
    Check 4's strip is a container query and its widths are read with
    `getBoundingClientRect`, and it passed.
- **Whether `vault=<name>` opens a closed vault: not measured.** The CLI knows
  three vaults, and the other two are the owner's real ones; opening one to find
  out is what the test-vault rule forbids. It does not matter to the guard: the
  runner asks for the open vault without `vault=` first, refuses unless it is the
  test vault, and only then names it.
- **`dev:cdp` does not need `dev:debug on`: it attaches the debugger itself.**
  With the debugger detached, a `dev:cdp` call answered and left it attached.
  So the runner reads `dev:debug` before its first `dev:cdp` call and runs
  `dev:debug off` at the end, refused runs included, when it found it detached.
  In the pilot it was already attached, and was left so.
- **What the runner could not check:**
  - phones: `dev:mobile` is Chromium emulating a phone, not WebKit, and the one
    real iOS check so far needed a page Safari could load, which was the harness;
  - `record-set-text-fields.md`'s WebKit ellipsis item;
  - the by-hand list's "at Obsidian's 15/16 offset" and the larger text sizes,
    which no check drives;
  - nothing through a debug port: that route was removed at the land stop,
    since no relaunch was needed (Transport, above).
- **The Skills with specialties rings, after the fixture fix:** Athletics T,
  Performance E, Arcana T, Stealth an empty ring, Survival T, read from each
  ring's accessible name and seen in the app.
- **`.obsidian/plugins/notebook-navigator/data.json` did not change** during the
  first run or any run after it (it is an empty file in this vault), so it is
  not excluded. Nothing else changed either, so `EXCLUDED` holds only the three
  entries the design named.
- **Clipboard: text only.** Saving every format does not work in Electron on
  macOS: `availableFormats()` named `text/plain` while `readBuffer('text/plain')`
  read back zero bytes, because `readBuffer` wants the platform's own type names.
  A combined `clipboard.write` of text, HTML, RTF and an image dropped the image
  and rewrote the HTML. So the runner keeps the text, and its first line says
  so.
- **Found by the build, and handled:**
  - The CLI sometimes prints its whole answer and never exits: 6 of 150
    `dev:cdp` calls, each with complete JSON, and the process ignores SIGTERM.
    The transport takes a `dev:cdp` reply the moment it parses and any other
    once its output goes quiet for 2s, then kills the process with SIGKILL.
    Before that fix one hung capture cost a check 30s and a FAIL.
  - Obsidian collapses the left sidebar when it would leave the main area too
    little room, so check 4's search treats such a size as unreachable and opens
    the sidebar again at its old size. Here the strip came in at a 520px list
    with the sidebar at 908px, and was withheld at 518px with it at 910px.
- **Held by running it:**
  - unset, and set to another folder: `REFUSED`, exit 2, no build;
  - a leftover backup: `REFUSED` with the `cp` and `rm` lines, exit 2;
  - check 1 expecting `Duration: 2 minutes`, and a check that throws after a
    write: both FAIL with what was read against what was expected, exit 1, and
    matching before and after hashes;
  - SIGINT during check 2: the restore ran, the checks still in flight were
    refused further input, matching hashes, exit 1;
  - every run's manifest digests matched.

## Commit boundaries

These are a plan for `/land-it`, not a schedule. The tree stays uncommitted
until the land stop.

1. **`refactor: Share one CDP session between the harness and inspect`.** Adds
   `cdp/session.mjs` (`connect`, `attach`), puts `harness/cdp.mjs` and
   `harness/inspect.mjs` on it, rewrites `cdp.mjs`'s header paragraph, and adds
   `cdp/*.mjs` to eslint's ignore beside `harness/*.mjs`. Also adds
   `cdp/session.test.mjs`, the `cdp/` entry to `docs/PATTERNS.md` §2, and deletes
   the `docs/BACKLOG.md` row "Two CDP session clients, and they have drifted".
2. **`test: Check a feature in the real Obsidian against the test vault`.** Adds
   the runner: `vault-check/run.mjs`, `obsidian-cli.mjs`, `vault-guard.mjs`,
   `drive.mjs` and their `.test.mjs` files. Also the `vault:check` script in
   `package.json`, `vault-check/out` in `.gitignore`, and the eslint ignore entry.
   Also adds the `vault-check/` entry to `docs/PATTERNS.md` §2.
3. **`test: Check Record set text fields in the real app`.** Adds
   `vault-check/checks/record-set-text-fields.mjs`.
4. **`docs: Store Skills with specialties ranks as positions in the vault recipe`.**
   Amends `record-set-text-fields.md`'s fixture recipe (`Rank: 0`/`1`/`2`),
   corrects it to say Fireball's Duration is the blank one, which check 1 types
   into, and names the vault by `SHEETSMITH_TEST_VAULT` instead of a home-folder
   path. It also adds a line in its by-hand section naming the items `npm run vault:check --
   record-set-text-fields` now runs.
5. **`docs: Record the vault check pilot`.** Covers this doc's status and Pilot
   results, plus one bullet in `AGENTS.md` § Testing naming
   `SHEETSMITH_TEST_VAULT` and `npm run vault:check`. Also adds the
   `docs/BACKLOG.md` § Patterns row for a plain-JS eslint block over the Node
   scripts.

## Deliberately not doing

- **Anything that retires or changes the harness.** That covers
  `npm run harness:shot`, the WORKFLOW gates, `docs/UI.md`'s references to harness
  shots, and the skills that read harness PNGs: design-review, orchestrate,
  feature-spec, spec-review, findings and diagnose. The pilot's results decide
  those, in a later session. The only change under `harness/` is the session
  extraction.
- **iOS, and phones generally.** Recorded above as not covered.
- **Any change under `src/`.**
- **A lint or type check over the new `.mjs`.** This keeps parity with
  `harness/*.mjs`. The fix is a plain-JS eslint block over the Node scripts in
  `harness/`, `cdp/` and `vault-check/`, and that is its own change. The new
  `docs/BACKLOG.md` § Patterns row (commit 5) holds it.
- **A check script for any other feature.** One consumer proves the runner;
  others follow on their own routes.
- **Driving the layout editor pane or the settings tab.** The first consumer is
  a sheet.
