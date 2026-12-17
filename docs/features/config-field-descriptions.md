# Settings help a layout author can act on

Status: shipped
Board card: rewrite the help text every component shows under its settings in
the layout editor, so a layout author can act on it, and make the five that are
wrong true. The docs site prints the same text word for word in each component
page's settings table, generated from `configFields`, so one edit fixes both
surfaces. Due before 0.13.0 ships.

Standard route (`docs/WORKFLOW.md` § Routes), with no spec: the findings were
`docs/BACKLOG.md` rows, each citing the code that makes it true, and every row
was confirmed against that code before its field was rewritten. Branch
`feat/config-field-descriptions`, off `release/0.13.0`.

## What it holds

- **Every config field description** that read as a note to a developer or said
  something the code does not do, on Card, Card set, Image, Passport, Pool,
  Record set, Roster, Stat block, Table and Track. Pool's component line drops
  *buffer*, and Rich text's drops *writes*.
- **The five that were wrong.** Pool's Max (no max is no ceiling and no bar,
  and the value steps both ways, below zero included) and Temporary points (a
  spend takes them first, restoring never refills them). Passport's Name key
  (formulas read it as the ID, a dot and the key). Record set's Group by (a
  blank number or level goes in the 0 group; a number group is headed by the
  field's name and the number) and Fields (only **Restore to full** refills a
  maximum). Stat block's Uses (rings to six, then a count; 0 uses stops nothing)
  and One at a time by (the button is **Edit forms**, named for the records).
  Roster's Stat reading (no `mod()` is built in; `floor((value - 10) / 2)`) and
  Columns (no *target* type exists).
- **Every select's menu says the words its help uses**, where it showed stored
  values: Fit (Fitted, Cropped, Stretched) on Image and Passport, Pool's Max,
  Track's Sense, Card set's Direction, Card sizing, Alignment and Label
  position, and Stat block's Tint (Accent, Red, …, from the sheet's own
  `tintWord`). `ConfigFieldSpec.optionLabels` maps a stored option to the
  word the editor's menu shows; every stored value is unchanged. Fit's words
  live once, in `picture-frame.ts`, which both components already draw through.
  The site's settings table shows both: `` `contain` (Fitted) ``.
- **Four editor sentences beside the field help**: the note under a columns
  list with a modifier column loses its em dashes (`modifierFootnote` in
  `list-fields.ts`), the line under a reset's **Also clear temporary points**
  says *temporary points*, not *buffer* (`TEMP_CLEAR_DESC`), and the line under
  **Resets on** says in plain words to give a component a reset for each rest
  where one covers the other, not that it "binds to both" (`RESETS_ON_DESC`,
  both in `reset-field.ts`), and the note under a Table's **Add row value**
  loses its em dash (`ROW_VALUE_NOTE` in `list-fields.ts`). All are exported
  so the vocabulary test reads them.
  The Label field's line says *on this layout*.
- **Detail the help no longer carries moved to the component's site page**, in
  the prose under "How it works", so no checked fact was lost: Card, Card set,
  Image, Passport, Record set, Roster, Stat block, Table and Track.
- **`docs/features/user-docs-site.md` § Copy** no longer points at the deleted
  Track row; it names this feature as where the help text was rewritten.
- **The site's table samples** write a new table's separator `|---|`, as
  `freshTable` in `parse/table.ts` does, where they wrote `| --- |` (the fifth
  addendum of `user-docs-site.md` left this out deliberately).

## Writing rules held

Written for a layout author; names only what the editor and the sheet show;
one to three sentences; no em dash; none of SPEC's internal terms (*binding*,
*scope*, *publish*, *write*, *run*, *actor*, *buffer*, *filler*, *accessible
name*); American spelling (*upward*, not *upwards*).

- **What it does, and the one thing most likely to go wrong.** Editor help
  stops there. Every further fact lives in the component page's prose on the
  docs site, and was confirmed or added there before it left the help.
- **Short.** No semicolon joining clauses, one idea per sentence, about 25
  words a sentence at most, and four lines in the form at most: 250 characters
  for an ordinary setting, 400 for a list setting, whose help spans the form.
- **Wording.** An example follows *such as*, never *e.g.* or *as in*. A change
  that reaches every note says *on this layout*. A Hide toggle, or any yes or no
  setting, says what it does ("Leaves…", "Shows…"), not what to do. A setting
  name is quoted on its first mention in a description only.

- **Defaults.** Stated where blank has a meaning, as "Defaults to …" or, on
  Card's Key, "or "value" when left blank" (Key, Name
  key, Record name, the row headings, Marks per segment), since the editor
  draws no placeholder for a text or number field and the site's settings
  table is the only other place a default shows.
- **Dependencies.** A setting that does nothing without another says so, as
  "Hide value" does without "Derived".
- **Names in quotes.** Every control, menu option, button or on-sheet word the
  editor or the sheet shows is written in double quotes, such as "Also clear
  temporary points" or "Fitted". The editor draws help as plain text, so an
  unmarked multi-word name reads as part of the sentence. The inherit lines'
  `Turn off "Same groups as the table"` was the precedent. Examples and stored
  text were already quoted, so quotes always mean literal text the author sees
  or types.
- **Editor labels with an internal word.** Where the editor itself labels a
  control with one of those words, "Publish per row" and "Publishes as", the
  description names the control by its label, since that is what an author
  looks for.

## Acceptance criteria

- [x] Every rewritten description is true against the code; the review table
      (component, field, was, now, source) was shown at the land stop.
- [x] `config-help.test.ts`: no description, groups line, inherit line, type
      line, palette line, modifier-column note, row-value note,
      temporary-points reset line or Resets on line holds an em dash, a semicolon or an internal term (whole
      words, the two editor labels excepted), or *e.g.*, *as in* or *using this
      layout*. Each is one to three sentences, and at most 250 characters, or
      400 for an `entries`, `columns`, `rows`, `track-rows`, `zones` or
      `groups` field. No allowlist: a description that needs more moves the
      detail to its site page.
- [x] `contract.test.ts`: a select labels every option or none, and an
      `optionLabels` key is always one of the field's options.
- [x] `config-panel.test.ts`: every labelled select (Fit on Image and Passport,
      Pool's Max, Track's Sense, Card set's four, Stat block's Tint) shows its
      labels over its stored values. Choosing one stores the option, driven on
      both Fits and Pool's Max. A stored word outside the choices still shows as
      itself. This test, not a shot, is the proof of the menu words: an open
      native select is drawn by the system, and no page capture shows it.
- [x] `settings-table.test.ts`: the site's Fit row names each stored word and
      its menu word.
- [x] `samples.test.ts`: every sample note's table header rows, separator
      included, equal the component's own write.
- [x] The BACKLOG help-text rows are deleted; no other row is touched.
- [x] `npm test`, `npm run lint`, `npm run build`, `npm run docs:build`,
      `npm run docs:shot` pass.

## The design wave

The editor forms were checked with harness shots, because `vault:check` cannot
open the layout editor yet: its runner drives a sheet, and `drive.mjs` has no
helper that opens the layout editor or selects a component in its tree.

**Harness.** `npm run harness`, then `npm run harness:shot only=editor-help-`:
`editor-help-{pool,passport,record-set,stat-block,image,card-set,card-set-fixed,track,card,table,roster}`
in light and `-dark` (`card-set-fixed` is the one that draws Alignment),
and `editor-help-passport-phone` at 380px, each framed on the open settings form.

**In the app, by hand.** The fixture is already in the test vault, and nothing
is added to it. What it holds, so a clone can rebuild it:

- `Sheetsmith layouts/Harness populated.sheetsmith`, with its note
  `Characters/Harness populated.md`: Pool **Hit points** (`hit_points`, a
  calculated max), Passport **Passport** (`header`, fields species, class and
  level), **Passport, cover** and **Passport, stretch**, Record set **Spells**
  (`spells`, fields Level, Prepared and School, ungrouped), Image **Portrait** (`portrait`),
  **Cover** and **Stretch**.
- `Sheetsmith layouts/Pool variations.sheetsmith`, with `Characters/Pools.md`:
  Stat block **Forms** (`forms`, One at a time by Active, an HP field whose
  maximum is each record's).

What to press: open each layout with **Open layout editor**, select each
component above in the tree, and read its form; on Image and Passport, open the
**Fit** menu and see Fitted, Cropped and Stretched, and on **Cover** and
**Stretch** see Cropped and Stretched selected. Both themes; one form at phone
width. `npm run vault:check -- config-field-descriptions` passes its preflight
against the test vault and refuses for want of a checks file, which is not
written: the owner chose the harness for this wave.

## Deliberately not doing

- **Behaviour.** Nothing changes but the help text and Fit's menu words: no key,
  kind, default, file format or formula changes.
- **A placeholder mechanism** for text and number fields' defaults. The
  defaults are in the descriptions instead.
- **Editor copy beyond the four sentences above.** The rest of the editor's own
  footnotes and reset copy was not audited.
