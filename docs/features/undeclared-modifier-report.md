# Undeclared modifier report

Status: built (the full design, approved by the owner on 2026-12-21, and landed on
`release/0.14.0`. Issue #7 stays open until a release includes it.)
Board card: GitHub issue #7. A Features record in a note on the bundled 5e
starter holds `Modifiers: War Caster`, and the starter declares no modifier of
that name. The sheet does what SPEC §10 says: the record's Modifiers button
draws `zap-off`, its tooltip says "War Caster" is not a modifier this layout
declares and to add it in the layout editor, and the Constitution save gets no
note mark. But the layout editor's Modifiers report reads "5 modifiers
defined." with no problem lines, and "War Caster" appears nowhere. The sheet
sends the author to the editor, and the editor says nothing is wrong. The same
gap opens when a modifier is renamed or removed from a layout that notes already
use. The issue stays open until a release includes the fix.

Standard route (`docs/WORKFLOW.md` § Routes). Precedent files carry most of the
design: `src/id-rename-report.ts` for reading notes report-only, and
`src/editor/modifier-definitions-field.ts` for the report the lines join.

## Model question

None. No SPEC §13 question gates this, and the contract (§4.1) does not grow.
The feature reports what SPEC §10 already rules: "A renamed or deleted modifier
definition leaves every enrolment where it is". The checks the brief asked for
come out as follows:

- **The enrolled names reach the editor through today's contract.**
  `ModifierPush.part` is a cell part's raw text, named and typed alike
  (`src/types.ts`, "Raw text rather than a parsed part, deliberately"). Table,
  Record set and Stat block push every part `cellParts` yields. None of them
  consults the definitions first: the lookup that turns an undeclared name into
  `{ kind: 'unknown' }` is `resolveEnrolments`
  (`src/formula/modifier-definitions.ts:382`), downstream of the push. So a push
  carries `War Caster` exactly as the cell spells it. The scan reads it the way
  `notesReadingId` reads a typed part, through `scopeModifiers` with the inert
  resolver, and never learns a component's storage.
- **One new pure helper, no new member.** `enrolledName(part): string | null`
  goes beside `typedEffectOf` in `src/formula/modifier-definitions.ts`. That file
  holds the codebase's one parse of a cell part, and the helper answers the
  name `parseModifierPart` reads (trimmed), or null for a typed part. The
  report and `resolveEnrolments` then agree on what a cell names.
- **"Declared" is the sheet's own table.** A name counts as declared when it
  is a key of `definitionTable(parseModifierDefinitions(layout, sources).definitions)`,
  the same lookup the sheet makes. A definition with a faulty change is still
  declared, because the parser keeps it. A nameless, unspellable or second
  duplicate definition is not, because the parser drops it. The report and the
  sheet cannot disagree about which names are unknown.
- **It stores nothing and writes nothing.** Not in the layout, not in any note
  (Constraints 3 and 4 untouched). The scan opens no note for writing.

## What it does

When the layout editor opens on a layout, it reads the character notes on that
layout in the background and learns which modifier names their modifier cells
enrol in. The Modifiers report under the definitions list then gains one line
per name the notes use and the layout does not declare. Each line says how many
notes use the name, names up to five of them, and says what fixes it. The line
updates as the author edits the list: rename `Alert` and a line for `Alert`
appears; add a modifier named `War Caster` and its line goes.

## Smallest version

Scan once when the pane opens, and draw the lines from that scan's result
against the definitions as they stand at each render. That means no rescan
after a definition rename or delete, and no flush beyond the one at open. What
it gives up is any enrolment a reader types on a sheet while the pane is open:
it is missing until the pane reopens. The design below adds the rescan on a
rename or a removal, and the flush before it, because that is the moment §10's
flush bullet is about.

## Design

### §1. When the scan runs

- **When the pane opens on a layout file, after first paint.** It never
  delays the pane's first draw. It runs again when the pane is pointed at a
  different file.
- **After a commit that renames or removes a definition.** These are the
  moments the gap in the issue opens, and the moments §10's flush bullet covers
  ("a rename committed seconds after a reader typed must flush those sheets
  before it scans"). An add, a reorder or an edit to a change does not rescan:
  none of them can make a note's name undeclared.
- **Every scan flushes the open sheets first** (`host.flushSheets()`), as
  `renameId` and `persistReorder` do.
- **Gated by `mayAdopt(file)`**, the rename's gate and for its reason: a
  file that is not its name's layout has notes naming its basename that read
  some other file. Gated out, there is no scan and no lines.
- **No on-demand control.** It would be a surface the brief does not ask for,
  and the rescan on rename or removal already covers the moment the report
  matters.

**The cost, weighed.** A scan reads only the notes `layoutCandidates` admits.
That is a metadata-cache string compare per markdown file and one
`vault.read` per note on this layout. An id rename already pays exactly this on
every commit. A stale report would be the issue itself: an all-clear the vault
does not support. One read at open plus one per rename or removal is the
cheapest schedule that keeps the report honest at the moments it is read.

**The scan collects every named enrolment, not only undeclared ones.** Its
result maps each name to the notes holding it, and the report subtracts the
declared names at each render. So a rename, a removal, an add, an undo or a
redo shows its effect on the next paint from the cached result, with no wait.
The rescan after a rename or removal then refreshes the counts against what the
notes hold now.

**A late result repaints the report block only, never the pane.** A full
`redraw` landing while the author types in a field would take the focus and
the text being typed. `renderModifierDefinitions` returns a handle, as
`renderModifierTypes` does, through which the editor refills the report when a
scan lands. A result that lands after the pane has moved to another file, or
after a newer scan started, is dropped (a generation check).

### §2. What a line says

The lines join `.sheetsmith-field-problems` under the definitions list,
after the definitions' own problems and before the count line. One
`.sheetsmith-field-problem` per undeclared name, sorted by name in code-unit
order so a run is stable. A sentence opens with the sheet's own clause, so the
author recognizes the words that sent them here.

**Each line carries a locator of its own, `From character notes`**, in the
definitions' locator span (`.sheetsmith-field-problem-line`), by the owner's
order at the land stop. This replaces the first rule, that these lines carry
no locator because a locator names a definition: with none, the lines sat
straight under the last definition's problem, under its locator, and read as
more of that definition's problems. The words say where a line comes from, so
they cannot be taken for a definition's name. **On every line**, the unreadable
notes' line included, as a definition's name is on every problem it has: the
rows sit close together (a gap left to its own route), so a locator on the
first line alone would leave the rest to read as the problem above. **Hidden
from a screen reader** (`aria-hidden`), so the pane's live region (§6) does not
say it: every sentence already says "character note", and the locator read
before each would only repeat it.

| Case | Line |
| --- | --- |
| one note | `"War Caster" is not a modifier this layout declares, and 1 character note names it in modifier cells: Launch review. Add a modifier with that name, or change that note by hand.` |
| up to five | `"War Caster" is not a modifier this layout declares, and 2 character notes name it in modifier cells: Ilona, Sera. Add a modifier with that name, or change those notes by hand.` |
| more than five | `"War Caster" is not a modifier this layout declares, and 8 character notes name it in modifier cells, among them Ilona, Mira, Ravel, Sera and Thora. Add a modifier with that name, or change those notes by hand.` |
| unreadable notes | one more line, after the names: `unreadableClause`'s own words, `1 character note could not be read and was left alone.` |

- **The naming rule is `idRenameMessage`'s**, applied as written: notes by
  basename in vault-path order, all of them joined by `, ` up to five, and past
  five a count with `among them` naming the first five. One helper,
  `namedOrCounted` in `parse/spelled.ts`, which the rename notice now uses
  too, so the cap and both branches are written once.
- **"In modifier cells" stays**, for the rename notice's reason. The scan does
  not read record ceilings or anything else a note holds, so the line never
  claims more than it read.
- **The report never says a vault is clear.** No line means nothing was found,
  and there is no all-clear sentence: the rename notice holds the same rule.
- **Report only. No control to declare the name.** A name alone is not a
  modifier. The author still has to say what it changes, and **Add modifier**
  plus its **Name** field already does that in two steps. The bonus-type field's
  "not declared" line, the nearest precedent, offers nothing either.
  *Alternative:* a **Declare** button per line that appends `{ "name": "War
  Caster" }` and focuses its Name field. Flagged for approval.
- **Nothing on a line rewrites a note.** "Change that note by hand" is the
  only route the line offers there (SPEC §10).
- **Where the text lives.** Each sentence is interpolated and has one site, so
  it stays a literal in its builder, as `idRenameMessage`'s do. `src/en.ts`
  holds fixed text read at two or more sites, and its own header records that a
  template with an expression passes the locale rule unread (PATTERNS §1). The
  opening clause repeats the sheet's breakdown sentence (`"<name>" is not a
  modifier this layout declares.`) without sharing a constant, because the brief
  keeps the sheet untouched. A test guards the duplicate: it fails if the two
  open differently (PATTERNS §1, "guarded when duplicated").

### §3. Unreadable notes

The rule is `notesReadingId`'s, unchanged. A note whose read or parse throws
counts as unreadable only where `layoutCandidates` admitted it as `certain`,
meaning its frontmatter named this layout as an exact string. A note admitted
as undecidable counts nothing: it might belong to anyone. A note whose parsed
`layoutName` is some other layout is skipped. A section its component refuses
(`read` not `ok`) holds no part to count, as in the rename scan, and the sheet
reports that section itself.

### §4. The count line

**Its words do not change.** It still reads `N modifiers defined.`, which
stays true: it counts what the layout declares, and the lines above it say what
the notes use. **Its show condition widens to any line in the report.** Today
it draws when `usable.length > 0 || problems.length > 0`. With undeclared lines
it also draws when the layout declares nothing, so the lines are never left
without the count that shows `0 modifiers defined.` under them.
*Alternative:* a second clause, `5 modifiers defined, 1 used by notes but not
declared.` Refused here because the lines already say it and a count would say
it twice (UI.md §9). Flagged for approval.

### §5. Module layout

- **`src/layout-note-parts.ts`** (new) holds the note walk both scans share:
  `layoutCandidates`, `parseCharacter`, the `layoutName` re-check, each
  modifier-scoping component's section by label, `read`, then
  `scopeModifiers(inert)`, and the `certain` count. It yields, per note, the
  pushes grouped by `{ config, component }`. `notesReadingId` is rebuilt on it
  with its behavior unchanged. Extracted at the second consumer, not the third,
  because the walk is mostly policy (which notes count, which count as
  unreadable, which sections are skipped), and PATTERNS §1 says a policy climbs
  in one step. Two copies of the `certain` rule would drift.
  *Alternative:* duplicate the walk in the new module, with a guard test that
  runs both scans over one vault. Flagged for approval.
- **`src/undeclared-modifier-report.ts`** (new) holds `notesEnrolling(app,
  layout, layoutName): Promise<NoteEnrolments>`, where `NoteEnrolments` is
  `{ enrolled: ReadonlyMap<string, readonly string[]>; unreadable: number }`
  (name to basenames, in vault-path order). It also holds
  `undeclaredLines(enrolments, declared): string[]`, the sentences of §2. It sits
  outside `src/editor/` and beside `id-rename-report.ts` for that module's
  reason: it reads `app.vault`, which Constraint 5 keeps out of `parse/` and
  `formula/`. It writes nothing.
- **`src/formula/modifier-definitions.ts`** gains `enrolledName`.
- **`src/editor/modifier-definitions-field.ts`**: its context gains
  `enrolments: NoteEnrolments | null` (null means not scanned yet, and draws no
  lines) and a `namesChanged()` callback, which the Name commit and the remove
  control call. The function returns a handle that refills the report.
- **`src/editor/layout-editor.ts`** holds the cached result per file, the
  generation counter, the scan at open and on `namesChanged`, and the flush.
  `config-panel.ts` passes both through.

### §6. Empty, pending and error states

- **No notes on the layout, or no modifier-scoping component:** no lines.
  The report is today's, less its `role="status"` (see the accessibility
  bullet below).
- **Scan pending:** no lines and no "checking" text. A scan takes
  milliseconds on a realistic vault, and a pending line that flickers away
  says nothing.
- **Layout declares no modifiers, notes name some:** the lines draw under
  the empty list, then `0 modifiers defined.` (§4).
- **A scan that throws as a whole** (not one note): it is caught, the
  result stays null, and no lines are drawn. The report is never worse than
  today's.
- **Narrow pane:** lines wrap in the existing problem clothes. At most five
  names, so a line has a bounded length. The count is held to its noun with
  no-break spaces (`2 character notes`, `docs/UI.md` §9's rule), so a line never
  ends on the bare number. A note's name keeps its own spaces: bound whole, a
  long basename would push past a 380px pane, since the problem line sets no
  `overflow-wrap`.
- **Accessibility: the live region stays in place across redraws, and only
  its content changes.** The report was `role="status"`, polite, but
  `renderModifierDefinitions` creates that element fresh on every redraw, and
  the pane empties its whole content on each one (`LayoutEditorView.redraw`).
  A live region inserted with its content already in it is often not announced
  at all. So the live region is the pane's own: one polite node on the view's
  `containerEl`, beside the content the redraw empties, as the sheet view's
  `viewLive` is. It is never taken out of the document. The report hands its
  rows to the pane each time it is drawn or refilled, and **the pane says only
  the rows that are new** compared with what it last drew for this file, a row
  being the same row where its kind and words are. A report that only lost
  rows says its count line, so a removal (declaring a name takes its line
  away) is acknowledged rather than silent. The first draw for a file only
  sets the comparison, so opening the pane says nothing before a note is read.
  So the scan landing says its new lines, a rename's line drawn from the
  cached result is said alone, and a definition's problem after a blur is said
  alone; a redraw that changes nothing says nothing. Re-reading every line on
  each change would read the author the whole report to tell them one line.
  The report's own node is plain text, with no `role`, so nothing is said
  twice.
- **A scan that throws as a whole on a rescan** draws no lines either, rather
  than leaving the last scan's, which could name what the notes no longer
  hold.

## Config fields

None. The feature adds no component and no layout key.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

Nothing is stored and nothing is written. The layout's bytes are untouched by
a scan, so an open pane that only scanned leaves `"modifiers"` absent where it
was absent. No note is opened for writing, so every note keeps its bytes
(Constraints 3 and 4, SPEC §10). The result lives in the editor's memory for as
long as the pane shows that file.

## Acceptance criteria

Reading tests (vitest, against the stub):

- [x] `enrolledName` answers the trimmed name for a named part and null for a
  typed part, including a note-only and an `as`-typed one.
- [x] `notesEnrolling` maps each named part across Table, Record set and Stat
  block modifier cells to the basenames of the notes holding it, in vault-path
  order. A name repeated within one note counts that note once.
- [x] A typed part is never collected, even one whose text looks like a name
  after its `=`.
- [x] `notesEnrolling` skips a note whose parsed `layoutName` is another
  layout, skips a refused section, counts a throwing note as unreadable only
  when `certain`, and calls `vault.modify` / `vault.process` on nothing (a spy).
- [x] `notesReadingId`'s existing tests pass unchanged on the shared walk.
- [x] `undeclaredLines` gives each §2 sentence: one note, up to five, more than
  five, and the unreadable line last. A declared name gives no line, including
  one whose definition has a faulty change, since the parser keeps it.
- [x] A guard test fails if the line's opening clause and the sheet
  breakdown's sentence for the same name open differently.

Pane tests (`modifier-definitions-field.test.ts`, `layout-editor.test.ts`):

- [x] With `enrolments: null` the report is byte-for-byte today's, less its
  `role="status"` (§6).
- [x] The count line keeps its words and draws under undeclared lines when the
  layout declares nothing.
- [x] Renaming a definition draws the old name's line on the next paint, from
  the cached result. Undo removes it.
- [x] A rename or a removal flushes the open sheets, then rescans. An add does
  not rescan.
- [x] A scan landing while a Name field has focus and typed text keeps both.
  Only the report block changes.
- [x] A scan result for a file the pane no longer shows is dropped.
- [x] A file `mayAdopt` refuses is never scanned.
- [x] The pane's live region is the same node, never removed from the
  document, before a scan lands, after it lands, and across a rename's redraw
  and a component's form and back (`===` on the element, and a
  `MutationObserver` that sees no removal). Only its content changes.
- [x] The first paint says nothing; the scan landing says its new lines once,
  not the count line first paint drew; a rename's line from the cache is said
  alone at the paint that draws it, and a rescan finding the same says nothing
  more; an undo that only takes a line away says the count line.
- [x] A whole scan that throws, at open or on a rescan, draws no lines.

Pixels:

- [x] `npm run harness:shot` shows the Layout panel's Modifiers report with
  two undeclared lines (one note, and more than five notes) and the count line,
  each line under its own `From character notes` locator (§2).
  This is in both themes, at the editor pane's default width and at its narrow
  regime, with no clipped text. The harness plants the notes in the stub vault on
  a sample whose component has a modifier column.

In the app (`npm run vault:check -- undeclared-modifier-report`), on the
fixture below:

- [x] Opening the editor on the starter copy shows the `War Caster` line
  naming both fixture notes, and the `Bless` line naming one. `Alert` gives no
  line, and the count line reads `5 modifiers defined.`
- [x] Renaming `Alert` to `Alertness` adds an `Alert` line naming `Undeclared
  modifiers`. Undo removes it.
- [x] A name enrolled in a record's Modifiers on an open sheet and not yet
  saved, followed at once by a rename of that definition in the editor, is
  named after the rename (the flush). The sheet's form offers only declared
  names, so the enrolment is a declared one the rename then makes undeclared.
- [x] Adding a modifier named `War Caster` removes its line, and the sheet's
  record button stops saying "War Caster" is not a modifier this layout
  declares. Its glyph stays `zap-off`, since a definition with a name and
  nothing else changes no value.
- [x] Every fixture file hashes back byte-identical after the run, and the
  layout copy is untouched by the open alone.
- [x] In the running app, the check script holds the pane's live region from
  the moment the editor opens, with an observer on the pane that records every
  removal. It confirms that the same node is still in the document, never
  removed, and holds exactly the new rows when the scan at open lands, after
  the rename in step 2, and after the rescan in step 3, and the count line
  after each undo. A replaced or removed node fails the check.
- [x] A screen reader announces the new lines when the scan at open lands and
  after a rescan (VoiceOver, step 6 below). If it is silent, that is a failure
  to fix before landing, not one to record.

Gates: `npm run lint`, `npm test`, `npm run build`, `npm run docs:build`.

## Vault fixture

The vault is the throwaway test vault `SHEETSMITH_TEST_VAULT` names. **This spec
writes nothing to it.** The build session places the following, and the
check script's header repeats it so a clone can rebuild it.

- **`Sheetsmith layouts/Starter 5e undeclared.sheetsmith`**: the bundled
  `src/starters/5e.json` with only `name` changed to `Starter 5e undeclared`,
  tab-indented as an installed starter is. Its modifiers are `Shield of Faith`,
  `Studded leather`, `Ring of Protection`, `Alert` and `Bark Skin`. The check
  writes the bundled bytes over it first, as `starter-5e-launch-review.mjs`
  does, so a run reads the starter as built.
- **`Characters/Undeclared modifiers.md`**, `sheet-layout: Starter 5e
  undeclared`. A **Features** section with two records: `War Caster` with
  `Modifiers: War Caster`, and `Alert` with `Modifiers: Alert` (declared, so it
  must not be listed).
- **`Characters/Undeclared modifiers 2.md`**, the same `sheet-layout`. A
  **Features** record `Gifts` with `Modifiers: War Caster; Bless; armour_class
  += 1` (two names and one typed part, which must not be counted).
- Each note's preamble carries the walkthrough below under a `###` heading,
  never `##`.

**What to press, in order:**

1. Open `Starter 5e undeclared.sheetsmith` in the layout editor and select the
   layout root. Under Modifiers, the report reads the `Bless` line (1 note:
   Undeclared modifiers 2), then the `War Caster` line (2 notes, in vault path
   order: Undeclared modifiers 2, Undeclared modifiers), then `5 modifiers
   defined.`
2. Rename the `Alert` definition to `Alertness`. An `Alert` line appears naming
   Undeclared modifiers. Run **Undo layout edit**, and the line goes.
3. Open `Undeclared modifiers` as a sheet beside the editor. On the `War
   Caster` record, press its Modifiers button, **Add a modifier**, choose `Bark
   Skin` under **Modifier** and press **Use this modifier**. Within two seconds,
   rename `Bark Skin` to `Barkskin` in the editor. The report gains a `Bark
   Skin` line naming Undeclared modifiers: the sheet's unsaved edit was written
   before the notes were read (the flush). Undo the rename, and the line goes.
   Not `Inspired`, as first written here: the sheet's form offers only the
   names the layout declares, so no press on a sheet can enrol an undeclared
   one.
4. Press **Add modifier** and name it `War Caster`. Its line goes and the count
   line reads `6 modifiers defined.` On the sheet, the record's Modifiers
   tooltip no longer says "War Caster" is not a modifier this layout declares.
   It now says the modifier has no amount, and the glyph stays `zap-off` for
   that reason.
5. The runner restores every file and proves it by hash.
6. **By hand, with VoiceOver on** (Cmd+F5): close the editor pane and reopen it
   on `Starter 5e undeclared.sheetsmith` with the layout root showing (it is
   the default), and listen as it opens. VoiceOver reads the `Bless` and `War
   Caster` lines once the notes are read, and not the count line. Then repeat
   step 2's rename: VoiceOver reads the `Alert` line alone, at once. Undo it:
   VoiceOver reads `5 modifiers defined.` Then repeat the whole of step 3, the
   sheet edit and then the rename: VoiceOver reads the `Bark Skin` line alone
   once the rescan lands. A rename alone would rescan to the same report and
   say nothing, which is why the sheet edit comes first. Silence at any of
   these, or the whole report read again, fails the feature. Undo the rename
   afterwards.

The vitest suite carries the more-than-five and unreadable cases, which would
need throwaway notes in the vault.

## Commit boundaries

1. `refactor: Walk a layout's notes for their modifier parts in one place`.
   Contains `src/layout-note-parts.ts`, with `notesReadingId` rebuilt on it and
   its tests unchanged and passing.
2. `feat: Read which modifier names character notes enrol in`. Contains
   `enrolledName`, `src/undeclared-modifier-report.ts` with `notesEnrolling` and
   `undeclaredLines`, and their tests against the stub, including the guard test.
3. `feat: Name undeclared modifiers in the layout editor's report`. Contains
   the field's context and handle, the count line's show condition, the editor's
   cached result, the scan at open and on rename or removal with its flush, the
   pane tests, the harness planting and shots, and
   `vault-check/checks/undeclared-modifier-report.mjs`.
4. `docs: Record the undeclared modifier report`. Contains SPEC §7's Modifier
   editor bullet (the report also names modifiers notes on this layout use and
   the layout does not declare) and SPEC §10's "renamed or deleted modifier
   definition" bullet (the editor names the notes still holding it, report
   only), plus this doc at `built` with the fixture recipe. It cites issue #7
   and does not close it.

## Deliberately not doing

- **Rewriting or migrating any character note.** SPEC §10 declines it, and
  the line's fix is "by hand".
- **Undeclared bonus types a note's typed cell names in an `as` clause.**
  This is the same shape, and it is deferred. The walk above would carry it (the
  typed effect is in the push), but the bonus-type field's report is the place
  for it, and that is its own change.
- **Record set ceiling expressions (`Uses: 1 / prof`).** These are cut for the
  reason `docs/features/component-id-rename.md` records: no member returns them,
  and the contract will not grow for one reader. "In modifier cells" keeps the
  line honest.
- **Any change to how the sheet reports an unknown modifier.** Its words,
  `zap-off` and tooltip stay as they are. The guard test reads the sheet's
  sentence and changes nothing in it.
- **A control to declare a name** (§2 alternative), **an on-demand rescan**,
  and **a rescan on note edits while the pane is open.** An enrolment typed on
  a sheet with no rename after it is picked up the next time the pane opens.
- **Reading notes whose layout component is gone.** The walk reads only the
  components the layout has now, so cells in a removed component's retained
  section enrol nothing and are not reported.
- **A release, and closing issue #7.**
