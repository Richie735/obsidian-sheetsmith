# Reset triggers in the sheet's header

Status: shipped (2026-12-16, landed on `release/0.13.0`; the owner-run iPhone
check and the release-notes line stay open until `/release`)
Brief: the owner's, from launch-thread feedback on 0.13.0. The rest buttons
"sit awkwardly in the corner". Today a sheet draws one button per declared reset
trigger in a bar above the grid, outside it, and a layout author cannot move
it.

Route: **Full** (`docs/WORKFLOW.md` § Routes). The plugin has never added a view
header action that opens a menu, and the bar every existing layout relies on
goes away. Stops: spec approval (again), the land stop.

In scope: where a sheet offers its reset triggers, what the snapshot view and
compare do with them, what the layout editor tells an author, and what replaces
the bar. Unchanged: what a trigger does once pressed. SPEC §6's plan, confirm,
apply and undo (`view/reset-plan.ts`, `view/reset-confirmation.ts`) stay as
they are, and so do reset scope, `where`, `column` and every binding rule.

The slug keeps its first name, `placed-trigger-buttons`, because the branch, the
vault check and the first build's commits all carry it. The title says what the
feature now is.

## Two direction changes, 2026-12-16

**First: the block's shape was wrong.** The owner looked at the built
standalone Trigger buttons block and rejected it. It put buttons on the grid as
a component of their own, so a rest became one more box on the sheet. It had a
label and a placement to fit in among the boxes that hold values. The revision
that followed put the buttons on component heads instead: a Group's heading and
a Passport's head would carry a `triggerButtons` key, and the view header would
list every trigger as an index.

**Second: header only.** The owner did not approve that revision either. The
direction now: no component carries trigger buttons. A sheet offers its
triggers in one place, the sheet view's header, as one action whose menu lists
every declared trigger. The bar retires. No starter changes.

## Rulings at approval

The owner approved the third design on 2026-12-16 with one change and three
rulings:

1. **Triggers live only in the header action's menu.** The draft also listed
   them in **More options**, under a *Reset triggers* label in section
   `'pane'`. That is removed: no entries, no label. The reason: the owner chose
   one place. More options is not a fallback for a header with no room
   (§ Where the header has no room).
2. **Icon `flame-kindling`, tooltip *Reset triggers*.** Unchanged.
3. **The disabled item's name and reason both `--text-muted`, the reason quieter
   by size only.** Accepted as drawn. The owner judges it in the vault check's
   real render.
4. **The owner-run iPhone check adds the icon.** The flame icon is visible in
   the sheet's header and pressing it opens the menu. If it is not visible, the
   feature fails and that is reported. Nobody adds More options back on their
   own.

## Ruling at the land stop, 2026-12-16

5. **An unbound trigger stays in the menu, muted, but selectable.** The vault
   check's keyboard probe showed 1.15.1's menu passes over a `setDisabled` item
   from the arrow keys (the walk read *Long rest, Clear stress, Downtime*, then
   round again), so a reader without a pointer could never reach the reason.
   The owner ruled: the item is an ordinary item, with the name and reason both
   muted as ruling 3 says. Choosing it raises its reason as a notice and runs
   nothing: no plan, no confirmation, no write. The arrows reach it, and a
   screen reader reads its name. **The screen-reader half is unverified**:
   the vault check proves the arrows reach the item, but 1.15.1's menu items
   carry no ARIA role and focus stays on the action, so whether VoiceOver
   announces the selected item is the app's, and nobody has listened. The
   owner-run iPhone check carries it. This supersedes the disabled item described
   at approval; § The menu, § Other states and the criteria say what ships.

Both earlier shapes are recorded under § Considered and dropped, so the next
person who wants a button beside a component sees where that went.

## Model question

**Nothing new in the model.** A trigger is still a name in the layout's
`triggers` list and a binding on a component (SPEC §6). The only question is
where the view offers it, and the answer is a view concern. No component, field
kind, layout key or note format changes.

What the first build added to the model goes, because nothing needs it now:

1. **`holdsChildren` / `hasSection`.** They separated "holds components" from
   "has a section" for a component that stored nothing and held nothing. With
   the block gone no such component exists, so `isContainer` goes back to
   `storage === 'none'`. The sorting of call sites is preserved under
   § Deliberately not doing for the build that needs it.
2. **`RenderContext.triggers`, `placesTriggers` and the `'triggers'` field
   kind.** No component receives a trigger or a press any more. The view builds
   what its menu needs for itself.

## What it does

A sheet whose layout declares reset triggers shows one header action,
**Reset triggers**. Pressing it opens a menu listing every declared trigger, in
the layout's order. Choosing one runs the trigger exactly as the bar's button
did: plan, confirm, apply, offer undo. A trigger nothing on the sheet binds to
is listed, muted, with its reason underneath, and choosing it says that reason
as a notice and changes nothing. The menu is the only
place a sheet offers its triggers. The bar above the grid is gone.

## Smallest version

The header action, its menu, and the bar retired. That is the whole design. It
does not include **More options** entries, placing a button anywhere else, or a
per-layout icon. All three are recorded below.

## Design

### The header action

What the API offers, read in `node_modules/obsidian/obsidian.d.ts` (1.13.1):

- `ItemView.addAction(icon: IconName, title: string, callback: (evt: MouseEvent) => any): HTMLElement`
  (since 1.1.0) adds an icon with a title, and nothing more. The stub's
  transcription of the app (`src/test/obsidian-stub.ts`, from 1.15.0's
  `app.js`) shows what it makes: a `<button class="clickable-icon view-action">`,
  **prepended** to `.view-actions`, with `setTooltip(el, title)`, which also
  sets its accessible name. No member removes or disables an action, so the
  returned element is the only handle.
- `Menu` has `addItem`, `addSeparator`, `showAtMouseEvent(evt)`,
  `showAtPosition(position, doc?)` and `onHide`. `MenuItem` has
  `setTitle(title: string | DocumentFragment)`, `setIcon`, `setDisabled`,
  `setSection` and `onClick`. A menu item has no tooltip.
- `setIcon(parent, iconId)` "does nothing if no icon associated with the
  iconId".

How the view adds actions today (`view/sheet-view.ts`, the constructor):
`addAction('file-text', TEXT.openAsMarkdown, …)`, then
`addAction('history', TEXT.snapshots, …)`. The app puts each new action first.
`onPaneMenu` repeats both in words, because a title is a tooltip that a finger
cannot raise, and notes that "a phone may show no header actions". That comment
is not true of 1.15.1 (§ Where the header has no room). The feat commit
corrects it. The two items it guards stay, since **Open as Markdown** in More
options is SPEC §8's own rule.

**One action, opening a menu of names. Not one action per trigger.** Layouts
name their triggers freely, so there is no icon vocabulary to give each one an
icon. A row of identical icons told apart by tooltips is unusable on touch, and
it would crowd a phone header. A menu puts the names in words, the only form a
finger can read.

**The action.** It is added once, in the constructor, after `history`, so it
sits first: **[Reset triggers] [Snapshots] [Open as Markdown]**, then
**More options**.

- **Icon: `flame-kindling`, one icon for every layout.** It reads as a camp
  fire: a rest, the commonest trigger, in a picture that does not belong to any
  one system's vocabulary. **It is in the app.** The dev found it in Obsidian
  1.15.1's bundled Lucide registry, the object `getIconIds()` reads in the
  asar's `app.js`, so `getIconIds()` lists it as `lucide-flame-kindling` and
  `setIcon('flame-kindling')` draws it. The evidence is the bundled `app.js`,
  not a live `getIconIds()` call, because `obsidian eval`'s context does not
  expose the module. The vault check's first press confirms it is drawn, and
  if it is not, the icon is `tent`. The icon name has one site, the
  `addAction` call, so it is a literal there.
  Rejected: `rotate-ccw`, which the app uses widely and which reads as undo,
  right beside this plugin's own **Undo** notice. `list-restart` and
  `refresh-ccw` read as reload. `bed-double` belongs to one system. `history`
  is taken.
- **Title, so tooltip and accessible name: *Reset triggers*.** It is the name
  SPEC §6 gives the concept and the heading the layout editor already shows over
  the trigger list (`editor/trigger-list-field.ts`). An author who declared
  triggers under **Reset triggers** finds them under the same words on the
  sheet. It is sentence case, and it names what is behind the icon, not a verb.
  Considered: *Rests*, which is one system's word and wrong for Blades'
  *Downtime*. *Reset*, which reads as a single act, close to undo. *Start a
  reset trigger*, which is long for a tooltip and wrong for the action itself,
  since it opens a menu. The title is `TEXT.resetTriggers` in `src/en.ts`,
  shared by the action and the trigger list's description, which names it, so
  renaming one renames the other (PATTERNS §1).
- **`aria-haspopup="menu"`** is set on the returned element, since the press
  opens a menu rather than acting.
- **Shown only where it can act.** It is hidden where the layout declares no
  trigger, where the layout is missing or will not parse, and while comparing.
  A render decides, because only a render knows the layout. The constructor
  adds it hidden. It is hidden with Obsidian's `toggle(shown)` on the element,
  an inline `display`, not with the `hidden` attribute, which the app's
  `.clickable-icon` display rule would override.
- **The press** opens a `Menu` with `showAtPosition` from the element's own
  rect, not `showAtMouseEvent`, so a keyboard activation, which has no
  meaningful pointer position, places the menu under the icon too. It passes
  what the app's own More options passes: `{ x: rect.left, y: rect.bottom,
  width: rect.width, overlap: true, left: true }`, which ends the menu at the
  icon's right edge where there is room. The action sits at the window's right
  edge, and a menu started at its bottom-left corner was pushed left until it
  ended beside the icon rather than under it.
- **The menu calls `setNoIcon()`.** On desktop, a menu whose items carry no icon
  still keeps an empty icon slot that indents every name. `setNoIcon()` (public,
  drawn by the app's `.menu.mod-no-icon .menu-item-icon:first-child { display:
  none }`) puts the names flush. An icon per item would repeat the action's own
  icon four times over and say nothing new.
- **The menu calls `setUseNativeMenu(false)`.** With the app's native-menu
  setting on, a desktop menu is drawn by the operating system, which takes a
  title as one line of plain text, so the reason line would not survive as a
  line. This menu is the plugin's own, and its unbound items are only legible
  with their reason, so it opts out of native drawing through the API that
  exists for this. **On macOS native is the app's default**: 1.15.1's
  `updateUseNativeMenu()` in `app.js` reads `nativeMenus`, and where it is unset
  (`null`) on macOS it sets `useNativeMenu = true`. So without this call, most
  desktop readers would get the flattened one-line item.

**Never in the snapshot view.** `SnapshotView` is a `FileView` of its own with
its own constructor (`view/snapshot-view.ts`). It never calls this code, so it
never has the action. That is the same reason it never had the bar.

### The menu

**`view/trigger-menu.ts`, `triggerMenu(context): Menu`**, builds the one menu
whole: `setNoIcon()`, `setUseNativeMenu(false)`, and the items. It now feeds one
menu, not two, so the question is whether a module of its own still earns its
place. **It does.** Its job is one: turning a `TriggerContext` into a `Menu`,
which is a drawing helper in `view/` and takes a test file of its own
(PATTERNS §10). That test reads every item's title, spans and click
without constructing a `SheetView`, which has a thousand lines of other jobs
and is costly to stand up in a test. Folded into `sheet-view.ts`, the
fragment-building and the reason sentence would be one more job in a file that
already holds too many (PATTERNS §1). The view keeps only the action, its
visibility, and `showAtPosition`.

- **One item per declared trigger**, in declaration order, titled with the
  trigger's name as the layout spells it, with no icon (`setNoIcon()`,
  above).
- **A trigger nothing binds to** is an ordinary, selectable item (ruling 5,
  at the land stop). Its title is a `DocumentFragment` holding two spans:
  `<span class="sheetsmith-trigger-name">Long rest</span>` and
  `<span class="sheetsmith-trigger-reason">Nothing on this sheet resets on Long
  rest.</span>`, the reason a block on its own line. Choosing it raises the
  same sentence as a `Notice` and does nothing else: `press` is never called,
  so nothing is planned, confirmed or written. **Not `setDisabled`**: 1.15.1's
  menu skips a disabled item from the arrow keys, which put the reason out of
  a keyboard's reach. A menu item has no tooltip, so the reason must be on the
  item to be readable at all, on touch especially. The sentence is
  `unboundReason(name)` in `view/trigger-menu.ts`, read by the line and the
  notice alike, so the two cannot drift. The first draft's hidden `: `
  separator is gone: it served only a menu flattened to plain text, and with
  native menus off and the notice saying the sentence whole it had no job.
- **The reason reads quieter than the name, and both meet 4.5:1.** Accepted as
  drawn by the owner at approval, to be judged in the vault check's render. Two
  rules
  pull here. The owner wants the reason quieter than the name: in the first
  mockup the faint name read lighter than the muted reason, which ranks them
  backwards. `docs/UI.md` § contrast says text a reader reads back meets 4.5:1
  on its surface, and `--text-faint` meets it on no surface a sheet has (2.12 to
  2.97:1). The app paints a disabled menu item `--text-faint`
  (`.menu-item.is-disabled`). WCAG exempts an inactive control's text, so
  that is right for an ordinary disabled item, whose name only repeats an
  enabled one somewhere else. This item is not disabled at all (ruling 5),
  which settles it further. Here the reason is the one place a reader learns
  why the trigger does nothing. So it is text read back, and faint is ruled
  out for it. The mockup's faint reason at `--font-ui-smaller` is rejected on
  that ground.

  **The ruling:** both spans are `--text-muted`, and the reason is quieter by
  size, not by colour.
  - `.sheetsmith-trigger-name` sets `color: var(--text-muted)`. A plugin
    class, not the app's `is-disabled`, which the item no longer carries. The
    name span is drawn only for an unbound trigger, a bound one's title being
    its plain name, so the class alone picks it out. It reads apart from the
    bound items' `--text-normal`, with the reason under it.
  - `.sheetsmith-trigger-reason` sets `color: var(--text-muted)`,
    `font-size: var(--font-ui-smaller)` and `display: block`.

  Muted reads 6.19 to 8.13:1 in the default theme (UI.md's figures). Under
  4.5:1 in ITS Theme light is the open question already in `docs/BACKLOG.md`
  § UI, the row on a theme's `--text-muted` under 4.5:1. That row is extended
  to name this site rather than duplicated. Under `forced-colors: active` the
  system's colours replace both.
  Menus hang off the document body, so the rules are scoped to the classes and
  not to `.sheetsmith-view`. They live in `src/styles/` beside the other
  body-level menu rules, never hand-edited into `styles.css`.
- **An undeclared name never appears**, since the menu lists declarations. The
  painter's third state goes with it.

The `TriggerContext` the menu reads stays in `view/trigger-context.ts`. It
holds `{ declared, binds(name), press }`, built by `triggerContext(layout,
prepared, press)` from `parseTriggers` and `boundTo`. It now also holds the type,
since no component sees it. The view rebuilds it after each live render's
`drawSheetGrid`, from that render's prepared sheet, and keeps the latest in a
field. That way the menu always offers what the sheet on screen would reset,
including components on tabs nobody has opened. `boundTo` and `planTrigger`
read every component on every tab, as they always have.

### Not in More options

The draft listed the triggers in **More options** too. The owner removed them
at approval: one place. The design work that went into it is kept here so it is
not redone blind:

- A section name the app does not know is appended after `danger` by 1.15.1's
  `Menu.sort()`, so a plugin section lands below **Delete file**. The public API
  has no `addSections`. `'pane'` was the draft's choice, headed by a
  `setIsLabel(true)` item.
- **More options** is the app's menu and follows the native-menus setting, so an
  unbound trigger's reason would arrive only as flattened text there.

`onPaneMenu` gains nothing. A test pins that it holds no trigger entry in any
state.

### Where the header has no room

What 1.15.1 does, read in the app's own `app.css` and `app.js` (extracted from
the installed asar into the session scratchpad, `mockups/app/`):

- **An action is never dropped for lack of room.** `addAction` is
  `createEl("button","clickable-icon view-action")`, then
  `this.actionsEl.prepend(n)`, on every platform. On mobile the view creates
  **More options** through the same `addAction` first, so later actions are
  prepended to its left. No rule in `app.css` hides a `.view-action` by
  platform or width. The one `display:none` on an action is
  `.workspace-leaf-content:not([data-type=browser]) .view-action.mod-bookmark`,
  the web viewer's bookmark.
- **The title gives way, not the actions.** `.view-header-title-container` is
  `flex:1 1 auto; min-width:0; overflow:hidden`, so it shrinks to nothing and
  ellipsizes (`.is-phone .view-header-title { text-overflow: ellipsis }`). On a
  phone `.is-phone .view-header .view-actions` is `flex-grow:0;
  margin-inline-start:auto`, and each `.is-phone .view-header .view-action` is
  a fixed `width: var(--view-header-height)`. Four buttons (this action,
  **Snapshots**, **Open as Markdown**, **More options**) take four header
  heights, well inside a phone's width, with the title ellipsized beside them.
- **On a phone the header slides away on scroll and comes back.**
  `.is-phone.is-hidden-nav .view-header` translates it up and sets `opacity:0`.
  That is the app's hidden navigation, shown again by scrolling up, and it hides
  every action alike.

So the view's comment, "a phone may show no header actions", is false for
1.15.1. A phone shows them, title first to give way. The owner-run iPhone check
is the confirmation in the real app.

**Where there is no header at all**, which `app.css` does name:

- A sheet docked in a sidebar:
  `.workspace-split.mod-primary-split .view-header,
  .workspace-split.mod-secondary-split .view-header { display: none }`.
- A sheet in the phone's drawer:
  `.workspace-drawer-active-tab-content .view-header { display: none !important }`.
- Desktop or tablet with **Show tab title bar** turned off:
  `body:not(.show-view-header):not(.is-phone) .view-header { display: none }`,
  toggled by `updateViewHeaderDisplay()` from the `showViewHeader` setting.

**What a reader gets there: no way to start a reset trigger.** There is no
action, and More options is not the fallback, by the owner's ruling. The menu
is also unreachable from More options, which sits in the same hidden header.
The bar, drawn in the view's content, used to reach these readers, so this is a
regression for them. It is recorded, not mitigated: the owner chose one place.
A command would be the cheap door if the owner later wants one, and it is under
§ Deliberately not doing. Obsidian's public docs were not consulted for this:
the app's own CSS is the authority on what it draws, and the evidence above is
from it.

Closed before 0.13.0 ships by the **Start a reset trigger** command
(`docs/features/reset-triggers-command.md`).

### Pressing

Every item's `onClick` calls `pressTrigger(name, prepared, env)` through the
context's `press`. That is the path the first build already gave the view:

- `pressTrigger` returns at once while a confirmation is open (the `confirming`
  field). It computes `boundTo`, plans, and calls
  `openResetConfirmation(…, onApply, onClosed)`. `onClosed` clears
  `confirming` however the modal goes.
- `ConfirmModal` runs **Apply** once, however often it is pressed in one task.
- The menu closes itself on the click, and the modal opens over the workspace.

The plan, the confirmation's text, the write and the undo are SPEC §6's,
unchanged. A trigger chosen from the header menu produces the same plan and
writes the same text as the bar's button did.

### Other states

| Where | Action |
| --- | --- |
| Live sheet, layout declares triggers | shown |
| Live sheet, layout declares none | hidden |
| Missing layout, or a layout that will not parse | hidden |
| Comparing with a snapshot | hidden, shown again on **Back to now** |
| Snapshot view | never added |
| Sidebar, phone drawer, **Show tab title bar** off | the app draws no header (§ Where the header has no room) |
| Layout editor canvas and picker preview | no header exists there |

| Menu item | Looks | Choosing it |
| --- | --- | --- |
| A trigger something on the sheet binds to | its name, `--text-normal` | plan, confirm, apply, offer undo |
| A trigger nothing binds to | name and reason, both `--text-muted`, reachable by the arrows | a notice with the reason; nothing planned, confirmed or written |

More options carries no trigger entry in any of these.

### What the editor tells an author

The trigger list's description (`editor/trigger-list-field.ts`) is the only
place the editor speaks about where triggers appear. It changes from "…in the
order their buttons appear on a sheet…" to:

> The named events this layout resets on, one per line. A sheet lists them, in
> this order, under **Reset triggers** in its header. A component binds to one
> in its own settings above.

In code the bold is plain text. The description is a string, and the names are
the UI's own. No fake header is drawn on the canvas, since the canvas has no
view header to imitate.

The site's **Rest buttons** recipe (`site/guide/recipes.md`) gains one sentence
saying where a sheet offers its triggers, in the same words.

### The starters

None changes. `src/starters/5e.json` and its test go back to `HEAD`, Passport
included, at `1,1,6,2`, and with no `rests` block. pf2e and Forged in the Dark
were never touched. Every starter's triggers now appear in the header with no
edit.

## Config fields

None. No component gains a field, and the `'triggers'` field kind the first
build added is removed.

## Data and file model

Unchanged. Layouts keep `triggers` and their bindings, and character notes do
not change. No layout written by any version reads differently. The bar was
never stored, so retiring it needs no migration.

## Acceptance criteria

**Header**

- [x] `sheet-view.test.ts` (or `placed-trigger-flow.test.ts`): on a layout
      declaring triggers, a `flame-kindling` action sits first among the view's
      actions, titled *Reset triggers*, with `aria-haspopup="menu"`. Pressing it
      opens a menu, with `setNoIcon()` and `setUseNativeMenu(false)`, listing
      every declared trigger in order.
- [x] An unbound trigger is a selectable item, never `is-disabled`, whose title
      holds the name span and a `.sheetsmith-trigger-reason` span reading
      *Nothing on this sheet resets on <name>.* Choosing it raises that sentence
      as a notice, opens no confirmation and writes nothing (ruling 5).
- [x] The action is hidden on a layout declaring none, on a missing layout, on
      an unparseable layout, and while comparing. It is shown again on **Back to
      now** and after a layout edit that declares a first trigger.
- [x] **More options** holds no trigger entry and no *Reset triggers* label in
      any state, a layout declaring triggers included.
- [x] `view/trigger-menu.test.ts`: `triggerMenu` returns a menu with
      `setNoIcon()` and `setUseNativeMenu(false)` applied, one item per declared
      name in order, none disabled, exactly the unbound ones carrying their
      reason, each bound item's click calling `press` with its name, each
      unbound item's click raising its reason and never calling `press`, and no
      items for an empty list.
- [x] `SnapshotView` has no `flame-kindling` action (`snapshot-read-only.test.ts`
      or `snapshot-view.test.ts`).
- [x] The `onPaneMenu` comment no longer says a phone may show no header
      actions.

**Bar retired**

- [x] No `.sheetsmith-triggers` or `.sheetsmith-trigger` element is drawn on any
      sheet. `snapshot-not-a-character.test.ts` asserts the live sheet has the
      action instead of the bar. `styles.test.ts` no longer lists
      `sheetsmith-trigger`.
- [x] `styles.css` and `src/styles/` hold no `.sheetsmith-trigger`,
      `.sheetsmith-triggers` or `.sheetsmith-trigger-buttons` rule, and do hold
      the two rules of § The menu: the unbound name and the reason at
      `--text-muted`, never `--text-faint`, the reason at `--font-ui-smaller`,
      neither hung off `is-disabled`. The styles test that compares the two passes, and
      the faint-confinement check in `styles.test.ts` still holds.

**Pressing**

- [x] A trigger chosen from the header menu gives the plan and the written text
      `reset-flow.test.ts` already pins for a press.
- [x] A second choice from the menu while a confirmation is open opens no second
      one.
      Once it has gone, a press opens one again.
- [x] **Apply** dispatched twice in one task writes once and offers one undo.
- [x] Choosing a trigger resets components on a tab nobody has opened, and at
      the top level, in one write.

**Kept from the first build**

- [x] `ConfirmModal` runs its action once and tells its caller it has gone, by
      any route (`ui/confirm-modal.test.ts`). The editor's ConfirmModal-backed
      removals still confirm once: a Forms zone's **Remove** confirmed twice in
      one task removes one zone (`layout-editor.test.ts`). A component's own
      **Remove** never confirmed and still does not.

**Unbuilt**

- [x] No `trigger-buttons` component, page, sample, harness state or shot.
      No `holdsChildren`, `hasSection` or `placesTriggers` in `types.ts` or the
      component contract (the editor's own `holdsChildren` in
      `editor/accepts-children.ts` is `HEAD`'s and stays), and no
      `RenderContext.triggers`, `'triggers'` field kind, `triggers-field.ts`,
      `store-list.ts` or `group-chips` `addPrompt`. `isContainer` reads
      `storage === 'none'`.
- [x] Every starter, `starters/index.test.ts`, `standalone/draw.ts`,
      `editor/canvas.ts`, `editor/component-picker.ts` and
      `editor/component-preview.ts` are byte-identical to `HEAD`. The checks are
      `git diff HEAD --quiet` on each path.
- [x] `config-help.test.ts` passes on the trigger list's new description, read
      as an `editor:` entry in `helpTexts()`, and it says "start", not "run", if
      it names starting at all.

**Seen, with PNGs at the land stop**

- [x] From the vault check, in the real app: the header menu open, in light and
      in dark (the theme matrix's combinations, default theme light and dark at
      least), and a close shot of the unbound **Unbound** item in each. Also,
      in default light and dark, the menu with **Unbound** selected from the
      keyboard and the notice choosing it raises (ruling 5). The
      owner judges the reason against the name on these; both are
      `--text-muted`, read from computed colours at 4.5:1 or better on the
      menu's surface in the default theme, with the PNG for the owner's
      judgement. Computed, as every vault check's contrast is
      (`vault-check/contrast.mjs`): a PNG's glyph pixels are antialiased, so a
      sampled ratio depends on which pixel is picked. The harness has no view header, so these
      come from the app, not `harness:shot`.
- [ ] **Owner-run, on an iPhone:** open the vault fixture's character. The flame
      icon is visible in the sheet's header. Press it: the menu opens. Choose
      **Long rest**, see the confirmation listing Hit points, and **Apply**.
      **If the icon is not visible, the feature fails**, and that is reported to
      the owner. Nobody adds More options back on their own. A confirmation that
      does not appear, or appears and cannot be pressed, also fails the feature.
      Then, with VoiceOver on, open the flame menu and move to **Unbound**;
      VoiceOver announces its name (ruling 5's unverified half).
      **Pending, owner-run, deferred to before the 0.13.0 release.** Not passed.

**Release**

- [ ] The 0.13.0 release notes say where the buttons went, in one line such as:
      *Reset trigger buttons have moved from above the sheet to **Reset
      triggers** in the sheet's header.* The feature
      commit's subject carries it so `/release` picks it up (§ Commit
      boundaries).

**Vault check** (`npm run vault:check -- placed-trigger-buttons`), on a fixture a
clone can rebuild (`AGENTS.md` § Testing). This replaces the first build's
fixture and check of the same name. **It needs no new runner capability.**
The runner already backs up and restores any declared fixture and hashes every
vault file, `.obsidian/appearance.json` included (`vault-check/vault-guard.mjs`,
`docs/features/vault-check.md` § Guard the fixtures). The check no longer
writes `appearance.json` at all: the native-menus step reads the setting and
does not toggle it (below).


- `Sheetsmith layouts/Trigger buttons variations.sheetsmith`, twelve columns,
  `triggers: ["Long rest", "Clear stress", "Downtime", "Unbound"]`:
  - `hp`, Pool **Hit points**, `1,1,4,1`, max 10, reset *Long rest* `full`.
  - `stress`, Track **Stress**, count 9, `5,1,4,1`, reset *Clear stress*
    `empty`.
  - `healing`, Track **Healing clock**, count 4, `9,1,4,1`, reset *Downtime*
    `empty`.
  - `pages`, Tab set **Pages**, `1,2,12,3`. Its first tab is `tab_main`, Group
    **Main**, holding `notes_xp`, Track **Playbook XP**, count 8, no binding.
    Its second tab is `tab_downtime`, Group **Downtime**, holding `coin`, Track
    **Coin**, count 4, reset *Downtime* `empty`.
  - *Unbound* is declared and nothing binds to it.
- `Sheetsmith layouts/No triggers.sheetsmith`, one Pool, no `triggers` key,
  with `Characters/Ilse plain.md` naming it.
- `Characters/Ilse.md`: `sheet-layout: Trigger buttons variations`, Hit points
  4 / 10, Stress 5, Healing clock 3, Coin 2, Playbook XP 6.

What to press, each check standing alone:

- [x] Open Ilse. No bar above the grid. The header's first action is
      `flame-kindling`, drawn and not an empty button, named *Reset triggers*.
- [x] Press it: the menu lists *Long rest, Clear stress, Downtime, Unbound* in
      that order, flush with no icon slot, **Unbound** muted and selectable,
      with *Nothing on this sheet resets on Unbound.* under it. In each theme combination, shoot
      the open menu (`ctx.shotOf` on `.menu`) and the **Unbound** item alone.
- [x] **The menu is drawn by Obsidian, not the OS.** The check reads the
      effective setting first: `app.vault.getConfig('nativeMenus')`, with
      `null` on macOS meaning native, as `updateUseNativeMenu()` does. Where
      native is in effect, the vault's own default on macOS, the open menu must
      be in the document as `.menu` holding a `.sheetsmith-trigger-reason`.
      That proves `setUseNativeMenu(false)` took, since an OS menu leaves no
      `.menu-item` in the document (measured in `character-snapshots.mjs`'s
      `paneMenu` note). Where native is not in effect, the check logs that this
      step proved nothing and carries on. It never writes the setting.
- [x] From the keyboard: Shift+Tab onto the action takes the app's visible
      focus, Enter opens the menu under the icon, and the arrows reach
      **Unbound**. Shoot the menu with **Unbound** selected, in default light
      and dark.
- [x] Choose **Unbound**: a notice reads *Nothing on this sheet resets on
      Unbound.*, no confirmation opens, and the note's text hash is unchanged.
      Shoot the notice in default light and dark.
- [x] Choose **Long rest**: the confirmation lists Hit points. **Apply**: 10.
      **Undo**: 4.
- [x] Choose **Downtime** with the **Main** tab showing: the confirmation lists
      Healing clock and Coin. **Apply**: both 0. Open **Downtime**: Coin reads 0.
- [x] Choose **Clear stress**, then dispatch a click on the menu's **Clear
      stress** again while the confirmation is open: one modal. Click **Apply**
      twice in one task: one write and one **Undo** notice.
- [x] Open **More options** through the view's `onPaneMenu` recorder
      (`character-snapshots.mjs`'s `paneMenu`): no trigger entry and no *Reset
      triggers* label.
- [x] Open the snapshots window and compare with a snapshot: the action is
      hidden. **Back to now** shows
      the action again. The check declares the snapshot file and the runner
      removes it.
- [x] Take a snapshot, then open the snapshot note itself: no trigger action.
      A check of its own, taking its own snapshot.
- [x] Open Ilse plain: no trigger action.
- [x] Open the layout: the trigger list's description reads as § What the editor
      tells an author.

## What the current tree keeps and removes

The tree holds the uncommitted build of the first design. Every hunk is
assigned here so the rebuild starts from it rather than over it.

**Kept, as built**

- `src/ui/confirm-modal.ts` and `ui/confirm-modal.test.ts`: the once-guard and
  `onClosed`. A menu press still leads to a confirmation, and **Apply** must run
  once.
- `src/view/reset-confirmation.ts`: `onClosed` passed through.
- `src/view/sheet-view.ts`: the `confirming` field and `pressTrigger`. The menu
  presses through them.
- `src/editor/layout-editor.test.ts`: the Forms zone's **Remove** confirmed
  twice test.

**Kept, changed**

- `src/view/trigger-context.ts` and its test: keep `TriggerContext` (moved here
  from `types.ts`) and `triggerContext()`. Remove `triggerPlacements` and
  `unplacedTriggers` and their tests.
- `src/view/sheet-view.ts`:
  - Remove `renderTriggers`, the bar's element and the `press` option handed to
    `drawSheetGrid`.
  - Add the action and the context field: build the context after
    `drawSheetGrid` and set the action's visibility. `onPaneMenu` gains
    nothing. Its "a phone may show no header actions" comment is corrected.
- `src/view/placed-trigger-flow.test.ts`: drop the "the bar, as the fallback"
  block, the block-placement tests and the undeclared-name test. Retarget the
  press, the one-modal guard, Apply twice, the confirm-again and the cross-tab
  tests at the header menu. The Group test goes, since no
  press comes from inside a component.
- `src/editor/trigger-list-field.ts` and its test: the description in § What the
  editor tells an author.
- `src/view/snapshot-compare.test.ts`, `src/view/snapshot-read-only.test.ts`:
  replace the bar assertions with the action's visibility.
- `src/snapshot-not-a-character.test.ts:126,133`: the live sheet has the action;
  the refused one has neither the action nor a bar.
- `src/styles.test.ts:4160`: drop `'sheetsmith-trigger'`, and list
  the three menu classes wherever the test lists body-level classes.
- `src/styles/sheet.css` and `styles.css`: remove the block's rules and the
  bar's `.sheetsmith-triggers`, `.sheetsmith-trigger` and `:disabled` rules,
  plus the tablet padding line that served the bar. Add
  `.sheetsmith-trigger-reason` in the part that holds body-level menu rules.
  Rebuild `styles.css` from `src/styles/`.
- `docs/BACKLOG.md`:
  - Revert the `draw.ts` row's edit.
  - Keep the label-rename row, which predates this feature. It reads "Group and
    Tab set store no section…", with Trigger buttons dropped, and the fix
    condition reads "skip the rename for a component whose storage is `none`"
    rather than `!hasSection`.
  - Keep the boundTo half of the two-scans row, reworded: a scan refusing
    `boundTo(` read as a boolean outside `view/trigger-context.ts`.
  - Extend the row on a theme's `--text-muted` under 4.5:1 to name the
    trigger menu's unbound name and reason as one more muted site.
  - Remove the sha256, group-chips naming and trigger-context two-jobs rows, and
    all six UI rows. Each describes something unbuilt.

**Removed entirely**

- `src/components/trigger-buttons.ts` and its test, and its line in
  `components/index.ts`.
- `src/ui/trigger-button.ts` and its test: a menu item is not a
  `.sheetsmith-trigger` button, and the bar is gone. Its sentence moves to the
  menu builder.
- `src/editor/triggers-field.ts` and its test; the `'triggers'` branch in
  `editor/config-panel.ts`; `addPrompt` in `components/group-chips.ts`.
- `src/editor/store-list.ts` and its test, and the `config-panel.ts` storeList
  hunks. These were a refactor made for the triggers field, so the panel goes
  back to `HEAD`'s inline handling. Recorded as a possible later tidy, not a
  survivor.
- `src/trigger-buttons-sites.test.ts`, `src/trigger-context-coverage.test.ts`.
- `src/types.ts`: the `'triggers'` kind, `TriggerContext`,
  `RenderContext.triggers`, `holdsChildren`, `placesTriggers`, `hasSection`,
  and `isContainer` back to `storage === 'none'`.
- Every `hasSection`/`holdsChildren` hunk: `section-adoption.ts`,
  `standalone/sections.ts`, `view/read-components.ts`, `editor/sample-read.ts`,
  `view/compare-plan.ts`, `id-rename-report.ts`, `editor/tree.ts`,
  `site/generate/blocks.ts`, `components/group.ts`, `components/tab-set.ts`.
  The tests are `contract`, `note-contract`, `canvas`, `published-name-labels`,
  `grid-cells`, `placement-decorations`, `promote-flow`, `reset-flow`,
  `vault-fixture`, `worked-examples` and `site/samples/samples.test.ts`.
  The `config-panel.ts` label description goes with `hasSection`.
- `src/view/sheet-draw.ts`: the `press` option, the returned `triggers` and
  `DrawnSheet.triggers`.
- `src/standalone/draw.ts`, `src/editor/canvas.ts`,
  `src/editor/component-preview.ts`, `src/editor/component-picker.ts`: the
  trigger context and the `triggers` parameter.
- `src/starters/5e.json`, `src/starters/index.test.ts`: back to `HEAD`.
- `harness/harness.ts`, `harness/samples.ts`, `harness/shot.mjs`: the
  trigger-buttons states, samples, shots, the `starter-5e` state and
  `starterLayout`. The harness has no view header, so the header has no harness
  state.
- `site/components/trigger-buttons.md`, `site/samples/trigger-buttons.ts`, the
  PAGES entry in `site/samples/index.ts`, the *Actions* group in
  `site/.vitepress/sidebar.ts`, the `KIND_NAMES` entry in
  `site/generate/settings-table.ts`. `site/.generated/trigger-buttons/` is
  generated; it goes when the generator runs.
- `vault-check/checks/placed-trigger-buttons.mjs`: rewritten to § Vault check,
  same name.

## Commit boundaries

Old plan to new:

| First build's commit | Now |
| --- | --- |
| 1 `refactor:` split `holdsChildren` / `hasSection` | dropped |
| 2 `fix:` ConfirmModal runs once | kept, commit 1 |
| 3 `refactor:` trigger painter out of the view | dropped |
| 4 `feat:` Trigger buttons block | dropped |
| 5 `feat:` 5e Rests | dropped |
| 6 `docs:` the block's site page | dropped |
| 7 `docs:` SPEC | rewritten, commit 4 |

No `vault-check` capability commit comes first. The runner already does what
the check needs (§ Vault check). One `refactor:` does come before the feat:

1. **`fix: Run a confirmed action once, however often Apply is pressed`**.
   `ui/confirm-modal.ts`, `ui/confirm-modal.test.ts`, the Forms zone test in
   `layout-editor.test.ts`. It stands alone and lands first. Its check: the
   suite passes, and the editor's ConfirmModal-backed removals still confirm
   once.
2. **`refactor: Share the snapshot compare steps between vault checks`**.
   `vault-check/compare-drive.mjs`, which takes `enterCompare`, `backToNow`,
   `comparing`, `HISTORY` and the snapshots window's selector out of
   `vault-check/checks/snapshot-compare.mjs`, and that check importing them.
   No behaviour change: the steps move as they were, so the trigger check can
   compare through the same ones rather than a copy.
3. **`feat: Move reset triggers from above the sheet into its header`**. The
   action, `view/trigger-menu.ts` and its test, `view/trigger-context.ts`
   trimmed, the `confirming` guard and `onClosed` in `reset-confirmation.ts`,
   the compare hiding, the corrected `onPaneMenu` comment, the bar and its CSS
   removed, the two menu rules, the BACKLOG edits, the trigger list
   description, the retargeted tests, `drive.mjs`'s two arrow keys, and the
   vault check with its real-app shots: the menu open in light and dark, the
   unbound item, the keyboard focus, the menu with Unbound selected from the
   keyboard, and its notice. The subject is the release note: it
   says where the buttons went. The body says an existing layout needs no
   edit.
4. **`docs: Record reset triggers in the sheet's header`**. The amendments
   below, the recipe sentence, and the §13 entry.

`docs/SPEC.md` amendments in commit 4:

- **§6:** "Sheet view shows one button per trigger." becomes: "A sheet offers
  every declared trigger, in the layout's order, from the **Reset triggers**
  menu in its header, and nowhere else. A trigger nothing on the sheet binds to is
  listed, muted, with the reason, and choosing it says that reason and changes
  nothing. A press while a confirmation is open opens
  no second one, and **Apply** runs once."
- **§8:**
  - "Reset trigger buttons are available." becomes: "A sheet's reset triggers
    are one press away: the **Reset triggers** header action opens a menu of
    them (§6). The action is hidden where the layout declares none. Where the
    app draws no view header (a sidebar, the phone's drawer, **Show tab title
    bar** off) a sheet offers no trigger."
  - The snapshot bullet's "It draws no trigger bar" becomes "It has no **Reset
    triggers** action".
  - The compare bullet's "no trigger bar" becomes "the **Reset triggers** action
    hidden".
- **§13**, a new entry: **Whether a reset trigger's button may sit beside the
  component it resets.** A Blades sheet wants **Clear stress** by its Stress
  track, and Draw Steel's respite sits by what it restores. The header serves
  both as a menu away, not as a button beside the thing. Two shapes were tried
  and dropped on 2026-12-16: a Trigger buttons block on the grid (the shape was
  wrong) and buttons on a Group's or Passport's head (set aside for the header).
  Whatever answers this should start from why each was dropped
  (`docs/features/placed-trigger-buttons.md`).
- §12's paragraph on reset triggers, which says the layer added "the buttons on
  the sheet", is history and stays as written.

## Considered and dropped

- **A standalone Trigger buttons block on the grid.** Built and rejected by the
  owner, 2026-12-16: the shape was wrong. A rest became a box among the boxes
  that hold values.
- **Buttons on a component's head** (a `triggerButtons` key on Group and
  Passport), with the header as an index. Written and set aside by the owner on
  the same day, in favour of the header alone.
- **The same entries in More options.** In the draft, removed by the owner at
  approval: one place.
- **The bar above the grid as a fallback.** Retired. The header lists every
  trigger, so a fallback has nothing left to catch.
- **One header action per trigger.** There is no icon vocabulary for freely
  named triggers, and identical icons are unreadable on touch (§ The header
  action).

## Deliberately not doing

- **Anything a trigger does once pressed**: plan, confirmation, apply, undo,
  reach counts, `where`, `column`.
- **A per-layout icon, or a per-trigger icon.** One icon for every layout, as the
  owner set it.
- **Placing a trigger beside the component it resets.** The Blades case is not
  served, and that is the new §13 entry, not an oversight.
- **A trigger that counts as well as resets, a round counter, turn-based
  triggers.** Deferred to the 0.14.0 DM screen.
- **A door for a sheet with no header**, such as a command. The regression it
  would answer is named under § Where the header has no room. Built since as
  the **Start a reset trigger** command (`docs/features/reset-triggers-command.md`).
- **A fake view header on the layout editor's canvas.** The trigger list's
  description says where triggers appear.
- **Propagating a trigger rename** to bindings. Already reported, unchanged.
- **The `store-list.ts` tidy of `config-panel.ts`.** It was made for the
  triggers field and goes with it. A later refactor may bring it back on its own
  merits.
- **The `holdsChildren`/`hasSection` split**, until a component stores nothing
  and is not a container. When one arrives, the build that adds it starts from
  this sorting, made and checked in the rejected build:

  | Asks "does it have a section?" → `hasSection` | Asks "does it hold components?" → `isContainer` |
  | --- | --- |
  | `section-adoption.ts` (`sectionLabels`), `standalone/sections.ts`, `view/read-components.ts`, `editor/sample-read.ts`, `view/compare-plan.ts` (both sites), `editor/tree.ts` (`removalSentence`), `site/generate/blocks.ts`, `id-rename-report.ts`, and the section reads in the tests listed under § Removed entirely | `components/index.ts` (`undrawableMessage` and the second site), `editor/canvas.ts`, `editor/accepts-children.ts`, `editor/reparent.ts`, `editor/config-panel.ts` (the depth sentence), `editor/component-preview.ts` |

  Its pixel run: 22 of 741 shots changed bytes, all pixel-identical. Re-shooting
  the unchanged tree changes bytes on 18 of the 22, so the owner held it as
  pixel identity rather than byte identity.
