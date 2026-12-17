# Start a reset trigger from the command palette

Status: shipped (2026-12-16, landed on `release/0.13.0`; the owner-run iPhone
check stays open until `/release`)
Brief: the owner's, to close before 0.13.0 ships. The header action
(`docs/features/placed-trigger-buttons.md`) left three places with no way to
start a reset trigger, because the app draws no view header there: a sheet
docked in a sidebar, a sheet in the phone's drawer, and desktop or tablet with
**Show tab title bar** off. The retired bar reached all three. A command reaches
them too, since the palette does not depend on the header.

Route: **Standard** (`docs/WORKFLOW.md` § Routes). Every part already exists:
the commands and their `checkCallback`s (`src/commands.ts`), two
`SuggestModal`s (`src/layout-picker.ts`, `src/starters/picker.ts`), and the
trigger list and press the header menu uses (`view/trigger-context.ts`,
`view/trigger-menu.ts`, `SheetView.pressTrigger`). Stops: spec approval, the
land stop. No design wave: the chooser is Obsidian's own chrome, with no class
or rule of ours (§ Design, "No styling of ours").

In scope: the command and its chooser, and the one sentence naming the command
in `site/guide/recipes.md` with its pin in `site/guide/guide.test.ts`
(§ Commit boundaries, 3). Unchanged: the header action and its
menu, SPEC §6's plan, confirm, apply and undo, reset scope, `where`, `column`
and every binding rule.

## Model question

None. A trigger is still a declared name and a binding (SPEC §6). This adds a
second door to the same press. No layout key, note format or component changes.

## What it does

**Start a reset trigger** in the command palette opens a chooser listing the
active sheet's declared triggers, in the layout's order. Choosing one does what
choosing it from the header menu does: plan, confirm, apply, offer undo. A
trigger nothing on the sheet binds to is listed with its reason, and choosing it
shows the reason as a notice and changes nothing. The command works wherever
the sheet is the active view, the sidebar and the phone's drawer included. A
reader can bind a hotkey to it in **Settings → Hotkeys**, but none ships.

## Smallest version

One command, one chooser, one accessor on the sheet view. It does not add a
command per trigger, a fallback to a sheet that is not active, or a fake header
in the sidebar.

## Design

### 1. One command with a chooser, not a command per trigger

**Recommendation: one command, `start-reset-trigger`, that opens a chooser.**

Commands register once in `onload`, but trigger names belong to a layout, and
the active sheet changes whenever focus moves. A command per trigger would need
re-registering on every `active-leaf-change` and every layout edit, through
`addCommand` and `removeCommand` (the d.ts says `removeCommand` "should not be
needed unless your plugin registers commands dynamically", since 1.7.2, inside
`minAppVersion` 1.9.0). It would also need ids made from free text: two layouts
declaring *Long rest* would share one, a rename would orphan a hotkey a reader
bound, and a removed trigger would leave a binding pointing at nothing. Settings
→ Hotkeys would list commands that come and go with whichever sheet was last
focused. The one thing per-trigger commands buy is a hotkey per rest, and the
chooser gets close to that: bind the command, type two letters, press Enter.

### 2. Which view counts as active

**Recommendation: `workspace.getActiveViewOfType(SheetView)`, with no fallback.**

The d.ts (`node_modules/obsidian/obsidian.d.ts`, 1.13.1) says only:

```ts
/**
 * Get the currently active view of a given type.
 * @public
 * @since 0.9.16
 */
getActiveViewOfType<T extends View>(type: Constructor<T>): T | null;
```

It does not say whether a sidebar leaf can be "active". The app's own code
settles it (1.15.1's `app.js`, extracted from the installed asar into the
session scratchpad):

- `getActiveViewOfType(e){let i=this.activeLeaf;if(!i)return null;let r=i.view;return r instanceof e?r:null}`.
  The stub transcribes the same line (`src/test/obsidian-stub.ts`).
- Every `WorkspaceLeaf`'s constructor does
  `r.addEventListener("focusin",()=>{this.app.workspace.setActiveLeaf(this)})`
  and the same on `pointerdown` (capture). That covers every leaf, whatever
  split it sits in.
- `setActiveLeaf(e,i,r)` returns early only when the leaf is not attached
  (`!this.isAttached(e)`). It applies no filter by split or root.
- The d.ts says the same thing indirectly. `getMostRecentLeaf` is "Useful for
  interacting with the leaf in the root split while a sidebar leaf might be
  active".

So a sheet docked in a sidebar becomes the active leaf as soon as the reader
clicks or focuses into it, and `getActiveViewOfType(SheetView)` returns it.
Opening the palette is a modal and leaves `activeLeaf` alone. On desktop with
the tab title bar off, the sheet in the main area is active as it always was.

**The phone's drawer is the one case this reading does not prove.** Tapping the
sheet in the drawer makes it active by the same listener. Whether it is still
active once the palette opens on a phone, if opening it closes the drawer, is
the app's behaviour and is not visible in the code read above. The owner-run
iPhone check decides it (§ Acceptance criteria). If the drawer leaf has stopped
being active by then, the fix is the one the app's own Markdown commands use: fall back
to the `SheetView` leaf with the latest `activeTime` (`iterateAllLeaves`). It is
not built now. It would let the command reach a sheet the reader is not looking
at, and the confirmation does not name the character.

### 3. When the command is offered

A `checkCallback`, like `open-as-sheet`, `take-snapshot` and the rest. It is
offered only where the header action would be shown:

```ts
const context = plugin.app.workspace.getActiveViewOfType(SheetView)?.offeredTriggers() ?? null;
if (context === null) return false;
if (!checking) chooseTrigger(plugin.app, context);
return true;
```

`SheetView.offeredTriggers(): TriggerContext | null` is a new public accessor.
It returns the view's `triggers` field when that holds a context with at least
one declared name, and null otherwise. It reads the same condition
`showTriggers` already uses to toggle the action, so the command and the action
cannot disagree. The predicate gets one named private helper that both call.
That gives:

| Active view | Offered |
| --- | --- |
| Live sheet, layout declares triggers (main area, sidebar, drawer) | yes |
| Live sheet, layout declares none | no |
| Missing layout, unparseable layout, unparseable note | no (`showTriggers(null)`) |
| Comparing with a snapshot | no (the compare branch calls `showTriggers(null)`); offered again on **Back to now** |
| Snapshot view | no: `SnapshotView extends FileView`, not `SheetView` |
| Markdown view, layout editor, anything else | no |

The command is hidden rather than answered with a sentence. That differs from
**Create a character**, which stays offered because hiding it would hide the
plugin's only door from the reader who needs it. Here the reader who needs the
command is looking at a sheet that has triggers, and the header action already
sets that precedent.

**Id and hotkey.** `start-reset-trigger`, with no plugin prefix and no default
hotkey, for the reasons the comment over `layout-editor-undo` already records.

### 4. The chooser

**`src/view/trigger-chooser.ts`**, beside `trigger-menu.ts`, exporting
`chooseTrigger(app, context): TriggerModal` and the class for its tests. It
follows `pickLayout`, which returns the modal it opened so a test can reach
what choosing a row does.

- `SuggestModal<string>` over `context.declared`, read once when it opens, as
  `LayoutModal` reads its list once.
- Placeholder *Choose a reset trigger*, a literal at its one site.
- `getSuggestions(query)` returns the declared names in order on an empty
  query. Otherwise it returns the names containing the trimmed, lower-cased
  query, matched against the name only, as `LayoutModal` does. The reason is the
  same sentence on every unbound row, so searching it would tell the rows apart
  by nothing.
- `renderSuggestion(name, el)`: `el.createDiv({ cls: 'suggestion-title', text: name })`.
  For an unbound trigger it also adds
  `el.createEl('small', { cls: 'suggestion-note', text: unboundReason(name) })`,
  which is the starter picker's second line.
- `onChooseSuggestion(name)` calls one shared function, `runTrigger(context,
  name)`, exported from `view/trigger-menu.ts` beside `unboundReason`. It
  presses where `context.binds(name)` and otherwise raises
  `new Notice(unboundReason(name))`. The menu's two `onClick`s call it too. That
  way "an unbound trigger runs nothing" lives at one site, and the chooser cannot
  drift from the menu.
- **The press is the view's own.** `context.press` is the closure
  `showTriggers` was handed: `(name) => this.pressTrigger(name, prepared, env)`.
  So the chooser goes through `pressTrigger`'s `confirming` guard (one
  confirmation however many presses arrive) and `ConfirmModal`'s Apply-once.
  The context is the one held when the chooser opened, as the menu holds the
  one held when it opened.
- **The empty state is `SuggestModal`'s.** The command is never offered over
  zero triggers, so the list is empty only when a query matches no name. The
  app then draws its own *No results found.*
- Escape closes it and runs nothing (`SuggestModal`).

**What an unbound trigger does: what the menu's does (ruling 5 of
`placed-trigger-buttons.md`).** It is listed and selectable, with its reason as
a second line. Choosing it shows that reason as a notice: no plan, no
confirmation, no write. The keyboard reaches it, since a suggestion row is never
skipped.

**No styling of ours.** The chooser uses only the app's `suggestion-title` and
`suggestion-note`, as `starters/picker.ts` does. It adds no class, no rule in
`src/styles/` and nothing under `.sheetsmith-view`. One difference from the menu
follows. The menu mutes an unbound trigger's *name* with a plugin class, but here
the name is drawn in the app's normal suggestion colour. The app's
`suggestion-note` styling sets the reason apart under it. That is accepted so
that the chooser stays app chrome, which is why **no design review runs**.
Adding a muted-name class would bring the design wave back, for a row the
reason already explains.

### 5. The name

**Recommendation: *Start a reset trigger*, a new `TEXT.startResetTrigger` in
`src/en.ts`.** The palette shows it as *Sheetsmith: Start a reset trigger*.

- `TEXT.resetTriggers` (*Reset triggers*) on its own reads as an imperative in a
  palette, as if the command reset the triggers. That name is right for the
  header action, whose job is to open a menu. The other commands are verb
  phrases (*Take a snapshot*, *Show snapshots*, *Open as sheet*).
- "Start", not "run". The trigger list's description and
  `placed-trigger-buttons.md`'s config-help criterion settled on "start" for
  beginning a trigger, and "run" suggests something happens with no
  confirmation.
- The words are shared, so they go in `TEXT`. The site recipe names the command
  (§ Commit boundaries, 3), and `site/guide/guide.test.ts` pins it through
  `TEXT`, as it pins `TEXT.takeSnapshotCommand`. Its comment names both sites.

## Config fields

None.

## Data and file model

Unchanged. The command writes through the same `pressTrigger` → `applyPlan`
path, so what reaches a note is SPEC §6's, as byte-identical as the menu's.

## Acceptance criteria

**Command**

- [ ] `commands.test.ts` (or a new `reset-trigger-command.test.ts`), through
      `pressCommand` on the plugin's own `onload`: `start-reset-trigger` is
      registered with the name `TEXT.startResetTrigger` and no `hotkeys`.
- [ ] Offered (`checking` returns true) with a live sheet active whose layout
      declares triggers. Not offered with no active view, a markdown view, the
      layout editor, a `SnapshotView`, a sheet on a layout declaring none, a
      missing layout, an unparseable layout, or a sheet comparing. Offered again
      after **Back to now**.
- [ ] Running it opens a `TriggerModal` whose suggestions are the declared names
      in order.
- [ ] Choosing **Long rest** from the chooser opens the confirmation and writes
      the text `placed-trigger-flow.test.ts` pins for the same press. A second choice
      while that confirmation is open opens no second one. **Apply** twice in one
      task writes once.
- [ ] Choosing an unbound trigger raises *Nothing on this sheet resets on
      <name>.* as a notice, opens no confirmation and leaves the note unchanged.

**Chooser** (`view/trigger-chooser.test.ts`)

- [ ] An empty query lists every declared name in order. A query filters by
      name, case-insensitively, and never matches the reason's words.
- [ ] A bound row holds one `.suggestion-title`. An unbound row also holds a
      `small.suggestion-note` reading `unboundReason(name)`. No row carries a
      `sheetsmith-` class.
- [ ] Choosing a bound row calls `press` with its name. Choosing an unbound row
      raises the notice and never calls `press`.

**One rule, one site**

- [ ] `view/trigger-menu.ts` exports `runTrigger`, and both the menu items and
      the chooser call it. `trigger-menu.test.ts` passes unchanged in what it
      asserts.
- [ ] `src/styles/` and `styles.css` are byte-identical to `HEAD`
      (`git diff HEAD --quiet` on both).
- [ ] **The header menu behaves exactly as before the `runTrigger` refactor.**
      `npm run vault:check -- placed-trigger-buttons` passes with its
      assertions unchanged: commit 1 moves its steps into
      `vault-check/trigger-drive.mjs` and edits no expected value, selector or
      step. Neither the refactor commit nor `runTrigger` changes any harness
      shot: `npm run harness:shot` before and after gives the same PNGs.

**Vault check** (`npm run vault:check -- reset-triggers-command`), on the
fixture `placed-trigger-buttons` already declares and restores
(`Sheetsmith layouts/Trigger buttons variations.sheetsmith`,
`Characters/Ilse.md`, Hit points 4 / 10). It is written as
`placed-trigger-buttons.mjs` is (`docs/features/vault-check.md`), and every
press is real. It needs no new runner capability: a sidebar leaf is opened
through the app's API in the page and detached at the end.

- [ ] **Main area.** With Ilse open and focused, Mod+P, type *Start a reset
      trigger*, Enter. The chooser lists *Long rest, Clear stress, Downtime,
      Unbound*, with the reason under **Unbound**. Choose **Long rest**: the
      confirmation lists Hit points. **Apply**: 10. **Undo**: 4.
- [ ] **Docked in the right sidebar.** Open Ilse as a sheet in
      `getRightLeaf(false)`. Read that the leaf's `.view-header` computes to
      `display: none`, which shows this is a place the header action cannot
      reach. Focus the sheet with a real click in its content. Run the command
      from the palette as above, choose **Long rest**, **Apply**, then **Undo**:
      10, then 4.
- [ ] **Unbound.** From the palette, choose **Unbound**: the notice reads
      *Nothing on this sheet resets on Unbound.*, no confirmation opens, and
      the note's sha256 is unchanged.
- [ ] **Not offered.** With Ilse open as markdown (**Open as Markdown**) and
      that leaf active, the palette filtered to *Start a reset trigger* lists
      no such command.
- [ ] The sidebar leaf is detached and the fixture is restored byte-identical,
      as the runner's hashes prove.

**Owner-run, on an iPhone**, in the same sitting as the header's iPhone check
(`placed-trigger-buttons.md` § Acceptance criteria). This is the drawer case,
which the vault check cannot reach:

- [ ] With Ilse open as a sheet in the right drawer, tap into the sheet, open
      the command palette and run **Start a reset trigger**. The chooser lists
      the four triggers. Choose **Long rest**, see the confirmation listing Hit
      points, and **Apply**.
- [ ] **If the command is missing from the palette there, or the chooser shows
      no triggers, that is a release blocker for 0.13.0.** The fallback to the
      most recently active sheet (§ Design 2), named here and not built, is then
      routed next as its own feature. Nobody adds it to this build unasked.

## Commit boundaries

1. **`refactor: Share the reset trigger steps between vault checks`**.
   `vault-check/trigger-drive.mjs` takes the steps both checks use out of
   `checks/placed-trigger-buttons.mjs`: `confirmation`, `apply`, `stored`,
   `MODAL`, `APPLY`, `UNDO`, `REASON`, `TRIGGERS`. That check then imports them.
   Nothing changes in behaviour: this is `compare-drive.mjs`'s precedent, so the
   new check does not copy them.
2. **`feat: Start a reset trigger from the command palette`**. The subject is
   the release note. The body names the places it serves: a sidebar, the phone's
   drawer, and **Show tab title bar** off. It holds `src/commands.ts`,
   `src/view/trigger-chooser.ts` and its test, `runTrigger` in
   `view/trigger-menu.ts`, `offeredTriggers` in `view/sheet-view.ts`,
   `TEXT.startResetTrigger` in `src/en.ts`, the command tests, and
   `vault-check/checks/reset-triggers-command.mjs`.
3. **`docs: Record the reset trigger command`**. It holds the SPEC amendments
   below. It adds one sentence to `site/guide/recipes.md`'s **Rest buttons**
   paragraph, pinned in `site/guide/guide.test.ts` through `TEXT`: *Where the
   header is hidden, **Start a reset trigger** in the command palette offers the
   same list.* It also carries the cross-reference this spec adds to
   `placed-trigger-buttons.md` and that doc's § Deliberately not doing entry,
   which changes from "a command is the cheap addition" to a pointer here.

`docs/SPEC.md` amendments in commit 3:

- **§6:** "…from the **Reset triggers** menu in its header, and nowhere else."
  becomes "…from the **Reset triggers** menu in its header, and from the
  **Start a reset trigger** command, which offers the same list wherever the
  sheet is the active view."
- **§8:** "Where the app draws no view header (a sidebar, the phone's drawer,
  **Show tab title bar** off) a sheet offers no trigger." becomes "Where the app
  draws no view header (a sidebar, the phone's drawer, **Show tab title bar**
  off), the **Start a reset trigger** command offers the same list."

## Deliberately not doing

- **A command per trigger** (§ Design 1).
- **Falling back to the most recent sheet** when no sheet is active. It is named
  in § Design 2 for the case where the iPhone check shows the drawer losing
  focus.
- **A muted name in the chooser.** The app's suggestion styling only, so no
  design wave (§ Design 4).
- **A vault-check step with Show tab title bar off.** It would write the app's
  `appearance.json`. The main-area step already shows the command does not
  depend on the header.
- **Anything about the header action, its menu, or what a trigger does once
  pressed.**
- **The narrow desktop compare's snapshot name cut 9.6px early**
  (`docs/BACKLOG.md` § UI). It is a snapshot-compare banner gap and has nothing
  to do with this command.
- **Each vault:check run deleting the previous run's screenshots**
  (`docs/BACKLOG.md` § Patterns). Run this check on its own, or read its shots before the
  next run.
- **A theme's `--text-muted` reading under 4.5:1** (`docs/BACKLOG.md` § UI). The
  chooser adds no muted text of ours. The app's `suggestion-note` is the app's.
