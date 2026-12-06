# Layout JSON view

Status: shipped (in 0.13.0; the full design approved by the owner on 2026-12-06 with five
rulings folded in: the position scanner kept, label swaps refused at Apply, a
reordered level list reported on Apply, a search button in the bar, and the
syntax-colors commit typed `feat:`)
Board card: let an author edit a layout's JSON as text inside Obsidian, on the
same layout file, without creating a second layout. Today the only in-app route
copies the JSON from the **Layout file** row and starts a new layout from it,
which makes a copy; an external editor works because the layout pane reloads on
the vault's `modify`. A user asked for exactly this, and the README says only
"It is plain JSON". Ships in 0.13.0.

Full route (`docs/WORKFLOW.md` § Routes): a surface nobody has built before, and
it puts a new writer on the layout file.

## Model question

**`docs/SPEC.md` §13, "While a layout is edited as text, which side owns the
file, and when does the text reach disk?"**, written with this spec and
**settled with the owner before it**. The argument is in the §13 entry; it is
summarised here because `/land-it` writes the `Resolved:` line from it.

**Answer: (A). The text is a draft, and nothing reaches disk until an explicit
Apply.** The text view holds its own buffer. **Apply** (also Mod+S) parses it
with `parseLayout`. On failure nothing is written and the error shows with its
line, inline and as a CodeMirror diagnostic. On success it is written in one
write. Open sheets only ever read a layout that parses.

- **(B) Autosave whenever the text parses: refused.** A state that parses is not
  a state the author meant. Labels key note sections (SPEC §3.1), so typing the
  label *HP* into *Hit points* passes through *H* and *Hit*. Each of those would
  be written and redraw every sheet against a section no note holds, and the
  rename migration (SPEC §10) cannot run per keystroke.
- **(C) A plain `TextFileView` on Obsidian's ~2s `requestSave` debounce:
  refused.** Every sheet on a layout reads the layout file, so they would get
  JSON that does not parse mid-word. A plugin write landing inside the debounce
  window (the pane's own write, a modifier saved from a sheet) would be
  overwritten when the timer fires.

**The rest of step 1:**

- **Contract.** SPEC §4.1 does not grow. No component changes, and nothing is
  published to formulas. The diff on Apply reads what components already declare
  (`addressesEntry`, `addressesHeading`, `formulaFields` through
  `visitFormulaFields`), so the text view learns nothing component-specific.
- **What it stores.** Nothing new. The layout file format and the `.sheetsmith`
  extension are untouched, and nothing registers `.json`. The one in-memory
  addition is a set of paths remembered as "open as JSON", cleared when the
  plugin unloads.
- **Round trip (Constraint 3).** It applies to character notes, and this feature
  writes notes only through the existing rename migration, which is
  byte-identical outside the renamed line. The layout file is not covered by
  Constraint 3 (`serialiseLayout`'s own comment). Even so, Apply writes the
  author's text exactly as typed. Question 6 below says what the next visual
  write does to it.
- **Existing notes (Constraint 4).** A removed component's section stays in
  every note, as it does for **Remove** in the tree today. A label or key change
  migrates. A label swap, which no migration order can carry, is refused at
  Apply, by the owner's ruling. A reordered level list is reported, as the
  visual editor reports one, so SPEC §10 stands unchanged. See § Data and file
  model.

## What it does

A layout open in the layout editor gets an **Edit as JSON** button in its header
and a command. Either one switches the same tab to a text editor over the same
file. The author edits the JSON with search, undo and an error marker on the
line that will not parse, and presses **Apply** to write it. A label or key they
renamed is carried into every character note, just as the visual editor does
it, and anything their edit left dangling is named. A layout file too broken to
open in the visual editor opens here, which makes this the in-app way to repair
one, and the only way on a phone.

## Smallest version

A JSON view over the same file, reached by the header button and the command.
**Apply** validates with `parseLayout` and writes the text as typed. A
parse-error diagnostic is placed on its line, label and key renames migrate,
dangling ids are named, and the visual pane's "cannot be edited" state gets a
way in. What this gives up: syntax colors (unless `@codemirror/lang-json` fits
the budget), locating a layout-rule error more precisely than its component,
**Discard**, and the visual pane's line saying a JSON draft is kept. Without that
line, a draft kept across a toggle is found only by toggling back. **The owner
approved the full design, not this version**, so this section records only what
could have been cut.

## Design

### 1. Two views, one leaf at a time

**A second view type, `sheetsmith-layout-json`** (`src/view/layout-json-view.ts`),
is a `FileView` like the layout editor pane, with `navigation` `true`,
`canAcceptExtension` true for both layout extensions, the file's basename as its
title and `braces` as its icon. **It is registered for no extension.**
`.sheetsmith` stays the visual pane's (`layout-extension.ts`, unchanged), and
the JSON view is reached only through `leaf.setViewState` with its own type.
That is the Kanban and Excalidraw pattern, minus their core text view: a
`.sheetsmith` file has no core view to fall back to, so this plugin supplies
one over its own extension.

**The toggle switches the leaf it is pressed in** (`src/view/layout-mode.ts`, the
`open-as-sheet.ts` precedent: one function behind the header action and the
command). It calls `leaf.setViewState({ type, state: { file } })` with the other
type. One view per leaf. A visual pane and a JSON view on the same file in two
leaves is legal, and follows the two-pane rule (§3).

**The mode is remembered per file, in memory only.** The plugin holds a
`Set<string>` of paths open as JSON, beside `markdownOverrides`:

- The toggle adds a path or removes it.
- The vault's `rename` moves it, and its `delete` drops it. These are the two
  branches `view/layout-file-events.ts` already has for the unsaved store.
- It is never written to `data.json`, and it is gone on unload.
- When the visual pane loads a file whose path is in the set, it redirects the
  leaf to the JSON view **before drawing anything**. That makes a layout clicked
  in the file explorer, or chosen in the pane's dropdown, open as JSON again for
  the rest of the session.
- A leaf the workspace restores at startup comes back as whichever view type it
  was, as any view does. The memory only decides what a fresh open of the file
  does.

### 2. Entry points

- **Header action, both directions.** On the visual pane: **Edit as JSON**
  (`addAction('braces', …)`), drawn whenever a file is bound, including the two
  states that draw no layout. On the JSON view: **Edit in layout editor**
  (`addAction('pencil-ruler', …)`). Both labels live in `src/en.ts`, since each
  is read at two sites (the action and the command's name logic).
- **Command** `toggle-layout-json`, named **Toggle JSON editing**, as a
  `checkCallback` that is available while either view is active. No default
  hotkey and no plugin prefix in the id, for `commands.ts`'s recorded reasons.
- **Command** `apply-layout-json`, named **Apply layout JSON**, available while
  the JSON view is active and its draft is dirty, so Mod+S can be rebound like
  any command.
- **The repair door.** The visual pane's block `"X" cannot be edited until its
  file is fixed: …` gains an **Edit as JSON** button under its sentence. It is
  an ordinary `<button>`, not `mod-cta`, with focus token `edit-as-json`, and it
  runs the toggle. **The "cannot be read" block does not get one.** That state
  is `vault.read` throwing, and the JSON view reads through the same call, so
  the button would open a second view that fails the same way. Its recovery is
  outside the app (permissions, a file gone mid-read), and the header action
  still reaches the JSON view for an author who wants to try. The JSON view
  draws the same `cannot be read` sentence in its own body when its own read
  fails, with no editor under it.

### 3. Ownership: how each view learns of the other's writes

There is one rule, already in the code, and the JSON view joins it rather than
adding a second: **a view tells its own writes apart by content, and reloads on
anyone else's** (`LayoutEditorView.onModify`, `LayoutEditorSection.holds`).

- **The JSON view keeps `base`**, the bytes the file was last known to hold (what
  it loaded, or what its last Apply wrote), and `inFlight`, the text of an Apply
  not yet landed. Its own `vault.on('modify')` handler reads the file. A match
  with `base` or `inFlight` is its own write and changes nothing. Anything else
  is a foreign write:
  - **Draft clean** (buffer equals `base`): the buffer takes the new bytes in
    one transaction, and `base` moves to them. A clean JSON view is a live view
    of the file, which is what an external editor's author expects.
  - **Draft dirty:** the same reload, plus the sticky notice the visual pane
    already raises, worded for this view: `"X" changed on disk, so the JSON
    view reloaded it. Text not applied here was dropped.` with **Copy layout**
    (`offerLayoutCopy`, duration `0`, since the notice is the only copy). The
    replacement is one CodeMirror transaction kept in history, so Mod+Z inside
    the editor brings the draft back too. Applying it again then overwrites the
    other write on purpose, by an explicit act.
- **The visual pane needs no change to see an Apply.** An Apply's bytes are
  neither its `onDisk` nor in its `inFlight`, so `holds()` is false and it runs
  `reload()`. That drops any pending edit (the 500 ms nudge debounce is
  cancelled, and a panel textarea's uncommitted text is folded into the dropped
  copy) and offers it with **Copy layout**. **This is what makes the Excalidraw
  1.8.13 failure impossible here:** a visual pane holding a pending debounced
  edit when Apply lands never writes that edit over the Apply. `discardPending`
  runs before anything could flush, and the render that follows reads the file.
  A criterion pins it.
- **Apply is a compare-and-swap.** It writes through `vault.process(file,
  current => current === base ? text : current)`, not `modify`. If the file no
  longer holds `base`, because a write landed whose `modify` has not reached this
  view yet, nothing is written and the view runs its foreign-write path at once
  (reload, notice, copy). This is the one place `process` is right where
  `layout-editor.ts`'s comment says it is not: here the callback does decide
  from the current contents.
- **The residual window, and it is not new.** A visual-pane write already in
  flight when Apply is sent can land after it, and last write wins. Two visual
  panes on one file have exactly this window today. The CAS above closes the
  half that is on the JSON view's side. Closing the other half means changing
  the visual pane's write to a CAS too, which is out of scope (§ Deliberately
  not doing).
- **Same-leaf toggles hand over through `release`.** Visual to JSON: the visual
  pane's `onUnloadFile` runs `release(true)` as for any leave, so a pending edit
  is written first and the JSON view loads bytes that include it. JSON to
  visual: the JSON view's unload keeps a dirty draft (§5), and the visual pane
  loads the file.

### 4. The JSON view

Top to bottom, inside `contentEl`:

1. **The bar** (`.sheetsmith-json-bar`), one wrapping row, holding:
   - **The status**, a `role="status"` span that reads one of:
     - `Applied` / `No changes`: muted, while clean.
     - `Not applied`: while dirty and parsing.
     - `Does not parse`: while dirty and not parsing.
   - **Search**, an icon button (`search`, accessible name "Search and
     replace") that calls `openSearchPanel` from `@codemirror/search` on the
     editor, so a phone, which has no chord, can search and replace. It is
     always shown.
   - **Discard**, an ordinary button shown only while dirty. It replaces the
     document with `base` as one transaction, so Mod+Z inside the editor undoes
     a discard. It asks nothing.
   - **Apply**, disabled while clean, and `mod-cta` only while dirty: the app
     paints a disabled button at 0.7 opacity and nothing more, so an accent
     **Apply** on a clean draft read as pressable while doing nothing (found in
     the owner's hand check). Mod+S on a clean draft stays a harmless no-op. Its `aria-keyshortcuts` is
     `Meta+S` on macOS and `Control+S` elsewhere.

   The bar sits **at the top**, not the foot, because a phone's keyboard covers
   the foot. Under a coarse pointer, all three buttons take the 44px floor the
   head's picker already takes (`docs/UI.md` §7).
2. **The message line** (`.sheetsmith-error`, the shared inline error, reused),
   present only while the draft does not parse or the last Apply was refused.
   It reads `Line 12: Expected ',' or '}' after property value.`, or, for a
   layout-rule error, the parser's own sentence with its line where one is
   known (§6). It is a button-free line. The diagnostic is its second channel,
   and the line is the diagnostic's second channel in forced colors, where a
   wavy underline may not draw.
3. **The report** (`.sheetsmith-json-report`), present after an Apply that left
   formulas reading ids the layout no longer has (§7). It is a muted block with
   a heading line and a list, and it stays until the next Apply or reload.
   Unlike a notice, it can be read at leisure and checked against the text
   beside it.
4. **The editor**, a CodeMirror 6 `EditorView` (`src/editor/json-codemirror.ts`)
   built from the `@codemirror/*` modules Obsidian provides at runtime
   (`esbuild.config.mjs` externals). No hosted editor. Its extensions:
   - `history`, with `historyKeymap`.
   - `defaultKeymap` and `indentWithTab`, since the file is tab-indented.
   - `search` with `searchKeymap`, the search-and-replace the surface needs.
   - `lineNumbers`, because errors cite lines.
   - `EditorView.lineWrapping`, because a formula line wider than the pane
     hides an error at its end, and a phone is always narrower than one.
   - `bracketMatching` and `closeBrackets`.
   - `linter(…)`, its marker folded into the number gutter rather than a
     `lintGutter` column: the number of the line holding the problem is drawn
     in `--text-error` and bold, which kept the gutter to about 4ch at a phone's
     width, where the separate column made it 71px (§9).
   - `EditorView.contentAttributes`: `aria-label` "Layout JSON".
   - A theme of Obsidian variables: `--font-monospace`, `--font-text-size`,
     `--text-normal`, `--background-primary`, `--text-selection`,
     `--text-error` for diagnostics, `--text-muted` for the line numbers (the
     message line names a line, so its number is read text, `docs/UI.md` §6).
     The search panel's buttons, fields and match marks take the app's
     `--interactive-*`, form-field and `--text-highlight-bg*` variables, never
     CodeMirror's own light or dark fallbacks.
   - `EditorView.darkTheme` in a compartment that follows `body.theme-dark`,
     reconfigured on the workspace's `css-change`, so what CodeMirror still
     keys to its own idea of the theme reads the app's.
   - `EditorState.phrases` from `en.ts`, so the search panel reads **Next**,
     **Previous**, **All**, **Match case**, **Regular expression**, **Whole
     word**, **Replace**, **Replace all** and **Close** in sentence case.
   - Syntax colors only under the bundle rule (§8).

**Mod+S** is registered on the view's own `scope` (`this.scope =
new Scope(this.app.scope)`, `scope.register(['Mod'], 's', …)`), which is how
Obsidian gives the active view a chord ahead of the global **Save current file**.
The keyboard route to Apply needs no focus in the editor. The dev confirms in the
app that Mod+F inside the editor opens CodeMirror's search panel rather than
something global. If it does not, `searchKeymap` is registered on the view scope
too.

**Live diagnostics.** The linter source runs `parseLayout` on the buffer at
CodeMirror's default delay after typing stops. It drives both the diagnostic and
the status line. The cost is a few milliseconds for a large layout. The formula
field's precedent (report what will not parse, refuse nothing until commit) is
the same idea one level up: the draft may be invalid for as long as the author
likes, and only Apply refuses. **Apply refused** moves focus into the editor,
with the caret on the error's position, and the message line stays.

**Empty and error states.**

- No file bound: "No layout is open.", the visual pane's sentence for a deleted
  file without its "Choose one above.", since this view has no picker.
- An empty file: an empty buffer, status `Does not parse`, and the message
  `Line 1: Layout file is not valid JSON: Unexpected end of JSON input`. That
  last part is the engine's wording and varies.
- A file that does not parse: it opens with its bytes in the buffer, status
  `Does not parse`, and the diagnostic placed. One more muted line under the
  bar: `This file did not parse when it was opened, so applying it moves no
  character data.` It says up front what §7's diff cannot do when there is no
  "before".

### 5. Leaving with text not applied

**`docs/features/unsaveable-layout.md`'s rule, unchanged:** kept in memory by
path, **Copy layout** offered, leaving never blocked. The JSON view joins the
store that rule already built (`src/editor/unsaved-layouts.ts`) rather than
building a second one.

- **`KeptLayout` gains `source: 'pane' | 'json'`.** A `json` entry's `text` is
  the raw buffer, which may not be JSON at all. Its `reason` is `'draft'`, a
  third member of `Unsaved['reason']`, and its `message` is the parse error or
  empty. `base` is the view's `base`.
- **Leaving with a dirty draft** (another file, closing the tab, the toggle)
  calls `store.keep(path, …)` and raises the existing `keptSentence` notice with
  **Copy layout**. **The toggle in the same leaf raises no notice.** The leaf is
  about to show the same file, and the next view states where the edits are, so
  "open it again to get them back" would be wrong. The view marks the leave as a
  toggle before calling `setViewState`, and the dev picks the mechanism.
- **The JSON view puts back both kinds.** On load it calls `store.take(path)`.
  If the entry's `base` equals the bytes read, the buffer becomes the entry's
  `text`, dirty, with `base` set to the bytes read. Otherwise it gets the
  existing `changedWhileClosedSentence` notice with **Copy layout**, and the
  file loads. A `pane` entry is the visual pane's own serialisation of a layout
  it could not save, so toggling visual to JSON with an unsaveable layout lands
  the author on exactly that text with the error placed. **That is the repair
  route for an unsaveable layout too.**
- **The visual pane never restores a `json` entry**, since `restoreHeld` would
  `JSON.parse` text that may not parse. It peeks instead, and where the entry's
  `base` equals the bytes it read, it draws a block in the standing-state slot
  under the **Layout file** row: `"X" has JSON edits not applied. Open it as
  JSON to apply or discard them.` with an **Edit as JSON** button (class
  `sheetsmith-editor-unsaved`, the shared slot, reused, with
  `sheetsmith-editor-kept-draft` for the rows' small muted text and inner
  edge, and no error styling, since nothing has failed). The pane stays live. A
  visual edit then changes the file, so the entry's `base` no longer matches,
  and the JSON view drops it on its next open with the existing
  changed-while-closed notice and copy. **Disk wins, by the existing byte rule;
  nothing new.**
- **The plugin stopping.** `announceUnsavedLayouts` also walks JSON-view leaves
  with a dirty draft, and the store's `json` entries already go through its
  existing loop. Each gets the one `stoppedSentence` notice.
- **A delete** of the file under a dirty JSON view drops the draft with the
  existing `deletedSentence` and copy. Writing it back would recreate the file.

### 6. Where an error is located

**Line and column must not come from the engine's message.** V8 says `at
position 42 (line 3 column 5)`, but WebKit, which is Obsidian on iOS, says
`JSON Parse error: Expected '}'` with no position at all. A line number scraped
from the message would vanish on exactly the phone this is the only repair route
on. **The scanner is therefore not optional, and the owner ruled it stays: it is
the only line number a phone gets.** So:

- **JSON syntax errors** are located by a small pure scanner,
  `src/parse/json-position.ts`, that walks the text to the first offending
  offset. It stays even though `@codemirror/lang-json` is bundled (§8): the
  owner ruled the scanner the position's one source, rather than `@lezer/json`'s
  tree. The message keeps the parser's wording, less V8's trailing ` in JSON at
  position 41 (line 3 column 2)`, which `withoutEnginePosition` drops and ends
  with a full stop. WebKit appends none, so a desktop and an iPhone read the
  same sentence, and the line the message line leads with is not said twice.
  Only the position is the scanner's. **A missing separator is placed where
  the separator belongs**, just after the value it should follow, not on the
  token the walk ran into: a comma left off the end of line 2 is noticed at
  line 3's key, and the message line, the marked line number and the caret
  would all have said line 3. The underline then marks the value's last
  character, since a line break draws none. An object never closed stays at
  the end of the text. The same on every engine, since the engine names no
  position here.
- **Layout-rule errors** (`Duplicate component label "HP"…`, `Component 2
  ("HP") position needs …`) come from `parseLayout` after `JSON.parse`
  succeeded. **`LayoutParseError` gains an optional `path`**: the JSON path of
  the value at fault, at least down to the component (`['components', 1]`, or
  through `children`). The throws inside `parseComponent`, and the duplicate
  checks over the flattened walk, carry it. The view maps a path to the offset
  of that value's opening line, with the same scanner. Where a throw
  carries no path, the diagnostic sits on line 1 and the message line gives no
  line number rather than a wrong one. `parse/` stays free of `obsidian`
  (Constraint 5), and the existing messages are unchanged, which keeps every
  existing test.

### 7. Apply

In order, and nothing is written until step 4:

1. **Parse.** `parseLayout(text)`, then `parseLayout(serialiseLayout(parsed))`.
   The second is what `persist` checks, so a text Apply admits can never put the
   visual pane into the unsaveable state on its next write. On failure: the
   message line, the diagnostic, focus to it. Nothing written.
2. **Plan** (`src/editor/json-apply.ts`, pure, no `obsidian`). `old` is
   `parseLayout(base)`, or none where `base` does not parse (the repair case).
   With an `old`, diff the two **parsed** layouts by component id over
   `walkLayout`. Parsed, so `migrateId`'s hyphen rewrite happens to both sides
   and cannot read as an id change.
   - **Same id, same type, label differs** gives a `label` intent.
   - **Same id, same type, a field declaring `addressesEntry`:**
     - A scalar key (Card's `key`, Passport's `nameKey`, blank read as its
       `whenBlank`) that differs gives a `key` intent, built through `keyRename`
       so `perRecord` comes from the declaration.
     - A list's primary key gives a `key` intent only for **an entry at the same
       index whose key changed, where the old key is absent from the new list
       and the new key absent from the old**. That is the shape of the visual
       editor's in-place rename. A reorder, an insert or a removal infers
       nothing.
   - **Same id, same type, a `zones` field declaring `addressesHeading`:** a zone
     matched **by its `key`** (layout identity) whose `heading` differs gives a
     `heading` intent through `headingRename`.
   - **Type changed on the same id:** no intents. The storage may differ, and a
     guess would rewrite a note into a shape its new reader does not read.
   - **Matched by id only, never by position.** Decided by the owner, who
     declined a build-time proposal to pair a component whose id was typed
     over in place with its predecessor at the same place and type. Pairing by
     position and type turns "delete one component, add another of the same
     type in the same place" into a rename, and moves note sections between
     unrelated components: the same silent data mix the label-swap refusal
     below exists to prevent. So a label and an id changed in one Apply
     migrate nothing; the old id is reported as dangling.
   - **Order.** Within each namespace (section labels, and each section's keys)
     an intent whose `to` is another intent's `from` runs after it, so `A → B,
     B → C` migrates. **A cycle refuses the Apply:** `Not applied, because "HP"
     and "Hit points" swap labels, and character notes cannot be migrated across
     a swap. Rename one to a label neither holds, apply, then rename it again.`
     (keys: the same sentence with "keys" and the section named). **Decided by
     the owner.** Applying it
     anyway would hand each component the other's data in every note. Nothing is
     deleted, but every value would read under the wrong card, and the
     migration's collision rule would refuse every note.
   - **Renaming an id, and its label with it, is two steps too.** Change the
     label and the id in separate Applies, so the label's Apply migrates the
     notes on an unchanged id, or rename the id in the visual editor, which
     migrates the formulas reading it. Apply raises no sentence for this
     case, since nothing is refused: the id change shows only as the dangling
     report, and no note is written for it.
   - **Dangling ids:** every id in `old` and not in the new layout, for each
     formula site in the new layout that reads it. The site walk is
     `id-rename.ts`'s `sitesOf` and `readsOf`, exported on this second consumer
     (`docs/PATTERNS.md` §1), so "which sites read an id" has one answer. **Only
     ids that this Apply removed.** A formula reading a name nothing publishes
     was not an error before (SPEC §5, §7: "a claim about data the character may
     not hold yet"), and this is not the place it becomes one.
   - **New labels:** labels in the new layout that `old` did not hold, from
     added components and renamed labels, for the adoption report.
   - **Reordered level lists, by the owner's ruling.** For each component on
     the same id and type, each level list it holds is compared before and
     after, and `levelReorderNotice` (`src/editor/level-reorder.ts`) decides
     whether it moved or shortened and writes the sentence, with the readers
     and resets the visual editor passes. **No second copy of the detection.**
     Today *which* lists are level lists, and which conditions and resets read
     each one, is worked out inside `list-fields.ts`'s `commitLevels` closure
     (`readersOf`, `resetsReading`, `levelList`) and inline in
     `config-panel.ts` for a Track's level names. That moves into
     `level-reorder.ts` as one exported function over a component config,
     answering each level list's key, its `LevelList`, its readers and its
     resets. Both visual call sites and `json-apply.ts` call it. A list
     renamed in place, or one with no names on either side, says nothing, as
     it says nothing in the visual editor. Reported, never migrated (SPEC §10).
3. **The repair case** (no `old`): no intents, no dangling list, no adoption
   report, because there is no "before" to compare. The muted line in §4 said so
   at open.
4. **Write** `text`, the author's bytes as typed, through the CAS in §3. A
   refusal or a throw writes nothing and runs no migration. A throw draws `Not
   applied, because the file could not be written: <vault's message>.` on the
   message line, and the draft stays dirty.
5. **Notes, where the plan has intents, new labels or a reorder, and the file
   is the one its name resolves to** (`isResolvedLayout`, the rule `persist`
   already keeps, so a file outside the folder or a shadowed `.json` migrates
   nothing). It is **the one bracket `persist` also runs**, `carryRenames` in
   `component-rename-migration.ts`, called once around the whole plan:
   - `flushSheets`.
   - The adoption count for the new labels (`section-adoption.ts`), passing
     over, per label, a note that also holds the label a rename brought it
     from: that note is the migration's collision and is worded there, so a
     note holding both "HP" and "Hit points" is reported once, as the visual
     editor reports it.
   - Each intent in order through `migrateComponentRename`.
   - For each reordered level list, the count of notes holding its
     component's section (`countAdoptions`, the count `persistReorder` takes),
     after the migration so a relabelled list is counted under its new label.
   - **One** `Notice` joining each intent's `migrationMessage`, the adoption
     sentence and each `levelReorderNotice` sentence, so five renames and a
     reorder are one notice and not six stacked ones. It offers no **Undo**,
     unlike the visual editor's reorder notice: Mod+Z in the editor and Apply
     is this view's undo.
   - `reloadSheets` where there were intents, since a note may have been
     rewritten; `refreshSheets` otherwise, so new labels or a reorder alone
     run the flush and the counts, then `refreshSheets`.

   With no intents, no new labels and no reorder it is just `refreshSheets`.
   On a file that is not its name's layout, the reorder sentence still runs
   with a note count of zero, as the visual editor's does. The three hops move
   out of `LayoutEditorView` into `src/view/open-sheets.ts`, which
   `layout-file-events.ts`'s own private copy of `refreshSheets` also takes.
   That makes three consumers.
6. **Report.** The status reads `Applied`. Where the plan named dangling ids,
   the report block (§4) reads `Applied. These formulas read ids this layout no
   longer has:` followed by one line per site: the component's label and the
   field's name, then `reads "str"`. It is the same site naming the id rename's
   refusals use (`siteName`). **Apply is not refused for these.** An id change
   is indistinguishable from a removal plus an addition, and the author may be
   fixing those formulas in the very same edit. That is also why ids are never
   migrated. No character note is written for an id. The id rename's
   notes-reading-the-old-id report is not run, as it is not run for **Remove**
   in the tree.

**Apply writes the author's text, so their formatting survives** until the next
visual write. Undo inside the editor remains, so Apply, then Mod+Z, then Apply
puts the file back. The visual pane's undo stack does not hold an Apply: a pane
in another leaf reloads and clears its stacks, by the existing rule, and a
toggled leaf starts fresh.

### 8. Syntax colors and the bundle rule

`@codemirror/lint` (the diagnostic) is required either way, and Obsidian
provides it. `@codemirror/lang-json` is not provided, so bundling it costs bytes
in `main.js`. **The size check decides whether colors ship, and the measured
size is reported at the land stop. The dev measures it at build time:** `npm run build` with and
without the `json()` language extension, comparing the byte size of `main.js`.
**Under 30 KB (30,720 bytes) added: bundle it.** Colors then come from
`syntaxHighlighting(classHighlighter)` (`@lezer/highlight`, provided), which
emits `tok-*` classes. Those are styled in `src/styles/editor.css` with
Obsidian's code-block variables (`--code-string`, `--code-property`,
`--code-value`, `--code-punctuation`, `--code-normal`), so they follow the theme.
**Except two**, by the owner's rulings at the land stop. Property names take
`--text-normal` in both themes, so the token reads alike in either (15.91:1 on
light `#ffffff`, 12.19:1 on dark `#1c1c1c`), where `--code-property` missed
4.5:1 in light at 2.29:1. Light strings take `--color-blue` (4.95:1), where
`--code-string` measured 2.61:1; the dark green passes as it is (8.44:1).
§6 uses `json-position.ts` either way. **Over: no colors**. The measured figure and the decision are written into this
section by the build, in the form "measured N bytes on <date>".

**Measured 2,227 bytes on 2026-12-06**: `main.js` was 620,476 bytes without
the `json()` extension and 622,703 with it and `syntaxHighlighting(classHighlighter)`
(`@codemirror/lang-json` 6.0.2 and `@lezer/json` 1.0.3 bundled, every other
module external). Under the 30,720-byte budget, so the colors ship. Positions
still come from `json-position.ts`, by the owner's ruling that the scanner stays
whatever the bundle holds.

The `@codemirror/*` modules the view imports
(`state`, `view`, `commands`, `search`, `lint`, `language`, `autocomplete` only
if `closeBrackets` needs it) become devDependencies pinned to the versions
`obsidian`'s own package pulls in, for types and for the harness, which bundles
them. At runtime they stay external.

### 9. Phone width

`isDesktopOnly` stays `false`. The editor is Obsidian's own CodeMirror 6, which
runs on mobile.

- The bar wraps, and status stays first. Under a coarse pointer, **Search**,
  **Discard** and **Apply** are 44px tall.
- Lines wrap, so nothing scrolls sideways. The gutter is line numbers, with
  the lint marker folded into the number, about 4ch.
- Under a coarse pointer the search panel's fields and buttons take the 44px
  floor, and its checkboxes and close glyph 28px (`docs/UI.md` §7).
- The message line wraps in full and is never clipped.
- Mod+S does not exist on a phone, so **Apply** is the route there, and it sits
  at the top, above the keyboard.
- Search has no chord on a phone, so the bar's **Search** button is the route
  there. It opens CodeMirror's own search panel, with replace, at the top of
  the editor.

### 10. Where the code goes

Following `docs/PATTERNS.md` §2:

| File | Job |
| --- | --- |
| `src/view/layout-json-view.ts` | The JSON view: view type, header action, scope, `modify` handling, load and unload, the store hand-off |
| `src/view/layout-mode.ts` | The per-file memory and the toggle the command, both header actions and the repair button share; the redirect on load |
| `src/view/open-sheets.ts` | `refreshSheets`, `flushSheets`, `reloadSheets`, now with three callers |
| `src/view/layout-view-types.ts` | Both views' type names, so `layout-mode.ts` and `layout-editor-view.ts` do not import each other |
| `src/editor/json-editor.ts` | The draft: `base`, `inFlight`, dirty, status, message line, report, and Apply's sequence (§7 steps 4–6). Renders into an element and knows no leaf |
| `src/editor/json-codemirror.ts` | Building the `EditorView` and its extensions, and the linter source |
| `src/editor/json-apply.ts` | Pure: validate, diff, intents in order, cycle refusal, dangling sites, new labels |
| `src/parse/json-position.ts` | Pure: the first syntax error's offset, a JSON path's offset, and the engine's position clause dropped from a message. Kept with lang-json bundled, by the owner's ruling (§6, §8) |
| `src/parse/layout.ts` | `LayoutParseError.path`, and `serialiseChecked`: the one spelling of "this layout saves as it stands", which the pane's write, its canonical reading and Apply's validation all call |
| `src/editor/id-rename.ts` | `sitesOf` and `readsOf` exported |
| `src/editor/level-reorder.ts` | Gains the extracted "each level list a component holds, with its readers and resets", moved out of `list-fields.ts`'s `commitLevels` closure and `config-panel.ts`'s Track branch |
| `src/editor/list-fields.ts`, `src/editor/config-panel.ts` | Call the extracted function instead of working it out themselves; no behaviour change |
| `src/editor/unsaved-layouts.ts` | `source`, `'draft'` |
| `src/component-rename-migration.ts`, `src/section-adoption.ts` | `carryRenames`, the flush, count, migrate, word and reload bracket both editors run (§7 step 5), replacing `reportComponentRename`; `countAdoptions`' `without` per label |
| `src/error-message.ts` | `messageOf`, shared by the JSON view's three modules; the older copies are a `docs/BACKLOG.md` § Patterns row |
| `src/editor/layout-editor.ts` | The repair button, the `json` entry block, and the canonical no-op rule (§ Data and file model, question 6) |
| `src/commands.ts`, `src/main.ts` | Two commands; `registerView` and the memory field |
| `src/en.ts` | The two action labels, and the search panel's words |
| `src/styles/editor.css` | The view's bar, message line, report, editor theme, and token colors if bundled |

## Config fields

None. This adds no component and no layout key.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

**The layout file.** Unchanged in format. Apply writes the author's bytes. The
PM's measurement of what the *next visual write* does to them was re-run for
this spec (a probe through `parseLayout` then `serialiseLayout`, 2026-12-06),
and it holds:

- **Top-level key order survives**, because the parser returns `{ ...raw, name,
  … }`, so an existing key keeps its place. **Component key order survives** in
  the same way (`parseComponent` spreads `value` first). **Unknown keys
  survive** at both levels.
- **`position` is rebuilt** in the order `col, row, width, height`, whatever
  order the author wrote.
- **Indentation becomes tabs**, with a trailing newline (`serialiseLayout`).
- **Hyphenated ids are rewritten** (`hit-points` → `hit_points`, `migrateId`).
  Reserved words are rewritten too (`mod` → `mod_2`).

Probe input `{"zeta":1,"components":[{"label":"HP","type":"pool","id":"hit-points","extra":true,"position":{"height":1,"width":2,"row":1,"col":1},"max":"10"}],"name":"X","columns":6}`
came back with `zeta`, `components`, `name`, `columns` in that order, the
component's keys in their order with `extra` kept, `id` as `hit_points`, and
`position` as `col, row, width, height`.

**Own-write recognition still holds on the author's bytes, and here is why.**
`holds()` compares against `onDisk`, which is set from `vault.read`'s actual
bytes on load (`render`), never from a re-serialisation. A visual pane opened on
an Apply's text holds the author's text as `onDisk`, and recognises its own next
write by `inFlight`. The JSON view compares against its own `base` and
`inFlight` in the same way. Nothing in the comparison assumes canonical bytes.
**One thing does**, and this spec changes it. `writeNow` decides whether a write
"changed a byte" by `serialised !== this.expected`. On a canonical file, a
`persist` that changed nothing in the layout matches and pushes no undo step. On
the author's bytes it would not match, so it would write the canonical form
(reformatting the file) and push a step for nothing. **The visual pane keeps the
canonical form of what it loaded beside `onDisk`, and a `persist` whose
serialisation equals it writes nothing and pushes nothing.** The existing test
`does not write the file for having been opened` gains a hand-formatted fixture,
so the rule is guarded and not just assumed. **It reaches one current path, so
"no current path persists without a change" was too strong**: a field committed
with the value it already holds used to send a write that changed no bytes, and
now sends none. Nothing an author sees moves, since that write pushed no undo
step either. `commands.test.ts`'s `undoes the step before a write in flight that
changed no bytes` was rewritten for it as `undoes the step before a commit that
changed nothing`, which asserts no write goes out. The rule stands aside while a
write is still in flight (`inFlight.length`), since `canonical` has not caught
up yet. So the in-flight case is still reachable, and the original test is
restored beside the rewrite: a value committed twice while the first write is
held, the second write changing no bytes, and the undo going to the step before. An undo after a real visual edit restores the content in
canonical formatting (`restoreSnapshot` parses then serialises). That is
accepted, and recorded below.

**Character notes.**

- **Label, key and heading changes on an unchanged id migrate**, through
  `migrateComponentRename`, with its collision rule, its flush-and-reload
  bracket and its byte-identical rewrite. They run after the layout write has
  landed, and never when it did not (`component-rename-migration.md`
  criterion 9).
- **A removed component's sections stay in every note.** Confirmed from today's
  code: `removeComponent` (`src/editor/tree.ts`) splices the config out of its
  siblings, moves any children to the bottom of the sheet, and calls
  `persistUndoable`. It writes the layout and nothing else, and its sentence is
  `Removed "<label>". Character notes keep its section.` (`removalSentence`).
  SPEC §10 says the same. Apply removes in the same way: it writes the layout
  and touches no note.
- **An id change migrates nothing.** No note is keyed by id (SPEC §3.1), and the
  dangling report names the formulas.
- **A label swap is refused** (§7 step 2), by the owner's ruling. Without the refusal, Constraint 4
  would hold in letter, since no byte is deleted, but every value would read
  under the wrong card.
- **A reordered or shortened level list is reported, never migrated** (§7
  step 2), through the visual editor's own `levelReorderNotice`, so SPEC §10's
  reorder bullet holds for this route too.
- **A label that lands on a retained section** is counted by the adoption report
  (`docs/features/new-component-adopts-retained-section.md`), as an insert, a
  paste and a label commit already are.

**What a sheet sees while the draft is open:** the file as last written. Drafts
never reach disk, so a sheet never reads one.

## Acceptance criteria

Tests (vitest), one file per module beside it:

- [x] `json-apply.test.ts`: a text that `JSON.parse` refuses, and one that
      `parseLayout` refuses, each return an error and no plan.
- [x] `json-apply.test.ts`: a text whose own serialisation would not re-parse is
      refused.
- [x] `json-apply.test.ts`: a label change on an unchanged id gives one label
      intent. An id change with the label kept gives none, and lists each
      formula site still reading the old id.
- [x] `json-apply.test.ts`: a hyphenated id on both sides is not an id change.
- [x] `json-apply.test.ts`: a Card `key` change, a list entry renamed in place,
      and a Stat block zone heading changed under the same zone key each give
      their intent, with `perRecord` from the declaration. A list reordered or
      grown gives none.
- [x] `json-apply.test.ts`: `A → B, B → C` orders `B → C` first. `A ↔ B` refuses
      with the swap sentence.
- [x] `json-apply.test.ts`: a type change on one id gives no intents.
- [x] `json-apply.test.ts`: a formula reading a name that was never an id is not
      listed as dangling.
- [x] `json-apply.test.ts`: with no parseable `old`, the plan has no intents and
      no dangling list.
- [x] `json-apply.test.ts`: a Table level column's names reordered, a Track's
      level names shortened, and a level renamed in place: the first two give
      the sentence `levelReorderNotice` gives for the same commit in the visual
      editor, and the third gives none.
- [x] `level-reorder.test.ts`: the extracted function answers the same lists,
      readers and resets the two visual call sites computed, and the existing
      `list-fields.test.ts` and `config-panel.test.ts` reorder cases pass
      unchanged.
- [x] `layout.test.ts`: `LayoutParseError.path` names the component for an
      error raised inside a component, including a nested one, and every
      existing message is unchanged.
- [x] `json-position.test.ts`: the offset of the
      first syntax error for a missing comma, an unclosed object, a trailing
      comma and an empty text. A path maps to the line of its value. Neither
      reads the engine's message.
- [x] `layout-json-view.test.ts`: Apply writes the buffer's bytes exactly, in
      one write, and an open sheet is refreshed once.
- [x] `layout-json-view.test.ts`: Apply on a text that does not parse writes
      nothing, and focuses the editor at the error.
- [x] `layout-json-view.test.ts`: Apply when the file changed since `base`
      writes nothing, reloads, and raises the dropped-draft notice with **Copy
      layout**.
- [x] `layout-json-view.test.ts`: a foreign write with a clean draft reloads
      silently, and with a dirty draft reloads with the notice.
- [x] `layout-json-view.test.ts`: the view's own Apply coming back through
      `modify` changes nothing.
- [x] `layout-json-view.test.ts`: a label rename applied migrates a character
      note's heading, flushing open sheets first and reloading them after, with
      one notice. The same Apply on a file outside the folder migrates nothing.
- [x] `layout-json-view.test.ts`: an Apply that renames a label and reorders a
      level list raises one notice holding both sentences, with the reorder's
      note count.
- [x] `layout-json-view.test.ts`: **Search** opens CodeMirror's search panel.
- [x] `layout-editor-view.test.ts`: **with a visual pane holding a pending
      nudge and a typed-but-uncommitted textarea, an Apply from a JSON view in
      another leaf lands, and the file afterwards holds the Apply's bytes**. The
      pane raised the dropped-edit notice, and no later write from the pane
      happened (the Excalidraw 1.8.13 case).
- [x] `layout-editor.test.ts`: opening a hand-formatted, non-tab, key-reordered
      layout and selecting each component writes nothing. A real edit then
      writes the canonical form.
- [x] `layout-mode.test.ts`: the toggle switches the same leaf both ways, the
      memory makes a fresh open of that path land in the JSON view, a rename
      moves it and a delete drops it, and nothing is written to plugin data.
- [x] `layout-json-view.test.ts`: leaving with a dirty draft keeps it with the
      kept notice. Toggling keeps it with no notice. Reopening on the same bytes
      restores it dirty, and on different bytes drops it with the
      changed-while-closed notice.
- [x] `layout-json-view.test.ts`: toggling visual to JSON while the visual pane
      holds an unsaveable layout opens the JSON view on that layout's text, dirty.
- [x] `layout-editor.test.ts`: the visual pane with a `json` entry on matching
      bytes draws the "JSON edits not applied" block and does not restore it.
- [x] `layout-editor.test.ts`: the "cannot be edited until its file is fixed"
      block carries **Edit as JSON**, and the "cannot be read" block does not.
- [x] `layout-editor-view.test.ts`: `announceUnsavedLayouts` gives a dirty JSON
      view exactly one stopped notice.

In the app (`npm run vault:check -- layout-json-view`, `docs/features/vault-check.md`):

- [x] The command opens the JSON view in the same tab on the fixture layout. A
      draft set through the view's `EditorView` and **Apply** pressed write those
      bytes. The fixture character's heading is migrated for a label rename.
      Every file is restored byte-identical. If the runner cannot yet open a
      layout file rather than a note, it gains that gesture in this feature, and
      the check script records it.
- [x] Mod+S applies, and Mod+F inside the editor opens CodeMirror's search
      panel. This is checked by hand in the app and recorded here with the
      Obsidian version, since the runner presses no chords. **Recorded
      2026-12-06, Obsidian 1.15.1, by the owner's hand check:** Mod+S applied
      with the migration notice, Mod+F inside the editor opened CodeMirror's
      search panel, one line under the bar, and **Apply** drawn plain while
      unchanged.
- [x] **A label rename applied through the JSON view**, on the fixture: one
      Apply that relabels the Card *HP* to *Hit points* on its unchanged id
      `hp`. Afterwards the layout file holds the typed bytes exactly,
      `Characters/JSON view.md`'s `## HP` section is now `## Hit points` with
      its value and every other byte unchanged, and one notice says so. Every
      file is restored byte-identical afterwards.
- [x] **An id the formulas still name, changed through the JSON view**, as a
      separate case on the fixture: one Apply that changes the Card's id from
      `hp` to `hit_points` and nothing else. The JSON view's report names the
      Pool's formula as reading `"hp"`, and the character note is unchanged:
      nothing is migrated for an id. Every file is restored byte-identical
      afterwards.
- [x] A broken fixture layout shows **Edit as JSON** in the visual pane, opens
      in the JSON view with its error placed, and once fixed and applied opens
      in the visual pane.

The fixture, so a clone can rebuild it (`AGENTS.md` § Testing):

- `Sheetsmith layouts/JSON view.sheetsmith`: a Card `hp` labelled *HP*, a Pool
  reading `hp`, and a Card set.
- `Sheetsmith layouts/JSON view broken.sheetsmith`: the same layout with one
  comma removed.
- `Characters/JSON view.md`: `sheet-layout: JSON view`, with an `## HP` section
  holding a value.

In the harness (`npm run harness:shot`). The list covers, at least: light,
dark, phone width, the parse-error state, the cannot-be-edited state with
**Edit as JSON**, and the kept-draft block. Each view below is shot in light
and dark:

- [x] **The JSON view, clean**, on a starter layout: bar at top, status
      `No changes`, **Apply** disabled, line numbers, wrapped lines, token
      colors if bundled.
- [x] **The JSON view, not parsing**: a dirty draft with a missing comma. The
      status reads `Does not parse`, the message line reads `Line N: …`, and the
      diagnostic's marked line number and underline are on that line.
- [x] **The JSON view after an Apply with dangling ids**: the report block.
- [x] **The JSON view at phone width (380px)**, in the not-parsing state: the
      bar wraps, **Search**, **Discard** and **Apply** are 44px under a coarse
      pointer, nothing scrolls sideways, and the message is unclipped.
- [x] **The JSON view at phone width with the search panel open**, pressed
      through **Search**: the panel and its replace field fit the width.
- [x] **The visual pane in "cannot be edited until its file is fixed"** with
      **Edit as JSON** under the sentence.
- [x] **The visual pane with a kept JSON draft**: the block in the standing
      slot.
- [x] The harness gains a `harness/json-pane.ts` rendering the real
      `LayoutJsonView` in a stub leaf, with the real CodeMirror bundled. The
      stub (`src/test/obsidian-stub.ts`) gains `Scope` with `register` and
      `addAction` on the JSON view's header, and its `vault.process` is the one
      Apply uses. `shot.mjs` gains the six views above, and the pane views take
      an option to plant a broken file and a kept entry.

Gates:

- [x] `npm test`, `npm run lint`, `npm run build`, `npm run docs:build` and
      `npm run docs:shot` all pass.
- [x] The lang-json measurement is recorded in §8.

Docs:

- [x] `README.md` § Layout files names the new route: select **Edit as JSON**
      in the layout editor's header, or run **Toggle JSON editing**, edit the
      text, and select **Apply**. It keeps the external route: "or edit the file
      in any text editor; the layout editor reloads when it changes".
- [x] `site/guide/getting-started.md` § Make a layout gets one sentence after
      the written-out layout, saying the layout can be edited as this JSON with
      **Edit as JSON**. `site/guide/recipes.md`'s opening sentence offers
      pasting a recipe into an existing layout's JSON view, beside **New
      layout**. `site/guide/guide.test.ts` holds both to the `en.ts` labels, as
      it holds the New layout dialog's words.
- [x] `docs/UI.md` §10 gains one sentence: the JSON view's failure appears in its
      own message line under its bar, which is that view's place, as the outline
      is the pane's.

## Commit boundaries

1. `refactor: Share the open-sheet refresh, flush and reload between views`.
   Adds `src/view/open-sheets.ts`; `LayoutEditorView` and
   `layout-file-events.ts` call it. No behaviour change.
2. `feat: Locate a layout parse error by path and offset`. Adds
   `LayoutParseError.path`, plus `src/parse/json-position.ts`, which stays
   with lang-json bundled (§6), and their tests.
3. `refactor: Answer a component's level lists and their readers in one place`.
   Extracts the detection into `level-reorder.ts`; `list-fields.ts` and
   `config-panel.ts` call it. No behaviour change.
4. `feat: Plan what applying a layout's text migrates, reports and leaves
   dangling`. Adds `src/editor/json-apply.ts` and its tests (level reorders
   included), and exports `id-rename.ts`'s site walk.
5. `fix: Keep a hand-formatted layout's bytes through a visual edit that changes
   nothing`. The canonical no-op rule in `layout-editor.ts`, with the extended
   test.
6. `feat: Edit a layout as JSON in the same tab`. The view, the editor,
   CodeMirror, the mode memory and toggle, both commands, both header actions,
   the repair button, the bar's **Search**, the store's `source` and `'draft'`,
   the visual pane's
   kept-draft block, the unload walk, styles and `en.ts`, with their tests and
   the devDependencies.
7. `feat: Color the layout JSON's syntax`. Only if the size check is under
   budget: lang-json, `classHighlighter` and token styles. Positions stay with
   `json-position.ts` (§6). Records the figure in §8, and the figure is reported at the land stop
   either way.
8. `test: Render the JSON view in the harness and check it in the vault`.
   Adds `harness/json-pane.ts`, the stub's `Scope`, the shot views, and
   `vault-check/checks/layout-json-view.mjs`.
9. `docs: Name the JSON view in the README, the guide and UI.md`. The `/land-it`
   SPEC edits (§3.2, §7's editor list, §13 `Resolved:`) ride here.

## Deliberately not doing

- **The file menu and the pane menu.** These are the owner's ruling. The header
  action and the command are the two doors. A third door in a menu is one more
  place for the label to drift.
- **Registering `.json`, or a second extension.** Extension ownership is first
  come. `.sheetsmith` is this plugin's, and claiming `.json` was refused in
  `visible-layout-files.md` for reasons that still hold.
- **Remembering the mode across restarts**, or in `data.json`. It is
  memory-only by ruling. A restored leaf keeps its own type, as any view does.
- **Autosave of any kind** (the model question's B and C).
- **Migrating an id change, or reporting notes whose modifier cells read a
  removed id.** An id change cannot be told from a removal plus an addition, and
  **Remove** in the tree does not run that report either.
- **Closing the visual pane's half of the write race** by making its `persist`
  a CAS. §3 records the window. It is the one two visual panes already share,
  and changing the visual pane's write is beyond what ownership requires.
- **An undo in the visual pane that restores the author's formatting.**
  `restoreSnapshot` re-serialises. After the first visual edit, the formatting
  is canonical, which is what "survives until the next visual write" means.
- **Schema-aware completion or hover help in the JSON.** Learning the format is
  served by reading a real layout with its errors placed, and the visual
  editor's published-name inventory stays the place that teaches names.
- **Formatting on Apply** (pretty-print, sort). Apply writes the text as typed,
  by ruling.
