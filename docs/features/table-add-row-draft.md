# Table add row draws a draft

Status: shipped (the full design, approved by the owner on 2026-12-03 with the revisions folded in below)
Brief: a Table's **Add row** writes an empty row into the note on the press,
before the reader has typed anything. Pressing it again appends another, and
walking away leaves the empty row in the note for good, drawn with its delete
icon. A user on the launch thread saw rows of trash icons on empty lines of the
5e starter's Attacks table (`openRows: true`, no declared rows,
`src/starters/5e.json` around line 317). Make the press stop writing.

Full route (`docs/WORKFLOW.md` § Routes): it reverses a sentence in SPEC §4.2 and
amends a recorded decision in `table.ts`, so the model question came first.
Stops: the model question (taken in conversation, below), spec approval, the land
stop. **The evidence is the vault check, not the harness**: this feature is the
second pilot of retiring the harness (§ Evidence, below).

## Model question

Yes, and §13 carries no bullet for it. As in
`docs/features/character-added-track-rows.md`, the question was asked and settled
in conversation, and the entry `/land-it` will place is at the end of this
section. **The owner has taken answer A, a draft row, and every sub-answer
below.** What follows records the arguments, so the next reader does not re-derive
them.

**The question.** When does a row a character adds come into existence: on the
press of **Add row**, or on the first value typed into it?

Today it is the press. `table.ts`'s click handler reports
`{ rows: {}, added: [{ name: '', cells: {} }] }`, and its comment calls that "the
one place PATTERNS §5's optimistic paint cannot apply: a new row's identity is
its position in the file, and the component does not know it until the file has
it". The reasoning was right about identity and wrong about when identity is
needed. A row needs a position only once it holds something to address, and an
empty row holds nothing.

### The three answers weighed

- **A, a draft row (taken).** The press draws a row in the sheet only, with
  focus in its name field. Nothing reaches the note until a cell in the row
  commits a non-blank value; then the row is written, appended at the end.
  Escape on the draft removes it, and so does focus leaving the Table. One draft
  at a time: pressing **Add row** while a draft is open focuses that draft. A
  press that is walked away from leaves the note byte-identical, which is the
  whole of the bug.
- **B, focus a trailing empty row.** Keep writing on the press, but never
  write a second: a press with an empty row already last focuses it instead.
  Refused. It caps the leftovers at one per table, and one is still a leftover:
  an empty line with a trash icon on it, in every table anyone ever pressed
  **Add row** on. It also keeps the note changing on a press that typed
  nothing, which is the behaviour the user reported, merely bounded.
- **C, prune on write.** Keep writing on the press, and have `write` drop empty
  character rows as it writes. Refused, and refused hardest. A Row's identity is
  its position (SPEC §2 **Row**), so pruning one shifts every row after it, and
  any address a commit racing the rebuild still holds lands on a different row.
  It also deletes rows the reader made: an empty row a hand-editor put in the
  note, or one the old **Add row** left, is the reader's data by the time it is
  in the file, and a write that removes data nobody asked it to remove is
  Constraint 4 broken on purpose.

### The sub-answers

1. **Blank means every cell, not the name only.** The first non-blank commit
   in *any* cell writes the row. A typed number with no name writes a nameless
   row, which is already allowed: character rows may be nameless, and
   `rowLabel` reads one as "Unnamed row".
2. **"Leaving the draft" means focus leaving the Table, not the row.** Focus
   moving between the draft's own cells, to another row, to the **Add row**
   control, or into a panel the Table anchored (a modifier cell's form, which
   `ui/anchored-panel.ts` hangs off `document.body`) keeps the draft. (A
   popover takes no focus: `ui/popover.ts` draws a `role="tooltip"` with
   nothing focusable in it.)
3. **Every cell type commits.** A typed value, a toggle or ring press, an
   option chosen in a select, and a modifier saved in a modifier cell's form
   each write the row. (`target` is no longer a column type:
   `column-types.ts` reads a column still typed `target` as `text`, so it is
   covered by the typed value.)
4. **The draft is invisible to everything that reads the note.** Totals,
   `sum()`, `count()`, published names and modifiers never see it. It is not in
   the component's data at all, so this holds by construction; a test holds it
   anyway, because the totals row reads live drafts of cells being typed
   (SPEC §4.2, line ~482) and that path is the one that could leak.
5. **A rebuild the draft's own commit did not cause discards the draft.** A
   rest or reset button, another pane's edit, a layout saved in the editor, a
   delete on another row: each rebuilds the sheet, and the draft does not
   survive it.
6. **Record set is out of scope.** Its **Add** writes a named record because a
   nameless `###` heading does not survive a read. That is a different failure
   with a different cause, and it is not reported by anyone.
7. **Empty rows already in notes are left alone.** A render never rewrites a
   note (Constraint 3), and the delete icon on each is the way out.

### How the draft's own commit is told apart from every other rebuild

**It is not told apart, and that is the design.** The draft lives in the DOM of
one render and nowhere else: not in the component's data, not in the view, not
in any state carried across renders. Every rebuild builds the Table from the note
and so draws no draft. The draft's own commit survives its rebuild for one
reason only: that commit wrote the row, so the note the rebuild reads holds a
real row where the draft was. Any other rebuild reads a note with no such row,
and the draft is simply gone. Sub-answer 5 needs no flag, no token and no
"pending add" on the view; it falls out of where the draft is kept.

That makes the risk land on focus, which is the next section.

### Keeping focus in the row through the first commit

The reader types a name in the draft and presses Tab. The blur commits the name,
the row is written, the sheet rebuilds, and **focus must be in the next cell of
the now-real row**, so they can go on typing the attack bonus without noticing a
write happened.

The view already carries focus across a rebuild by index: which cell of the
sheet, and which control inside it (`view/cell-focus.ts`, `FOCUSABLE`). So the
answer is **parity**: the draft is drawn exactly where its written row will be
drawn, with exactly the controls that row will have, in the same order.

- **Where.** A written character row appends at the end of the note's table,
  and `rowViews` draws character rows after the declared ones, in note order, so
  the appended row is drawn last among the rows. The draft is drawn last among
  the rows: after every row, before the totals row and the **Add row** control.
- **The same controls.** The draft is rendered by the same row code as a
  character row, as a `RowView` with `owned: true`, `declared: null`, an empty
  label and no position yet. It therefore draws a name field, every column's
  control, the note door, and **the delete control in the trailing cell**. The
  last is the one a shortcut would drop, and it is needed: Tab out of the
  draft's last value cell lands on the draft's discard control, and after the
  rebuild the same index must be the real row's delete control, not the **Add
  row** control one place later. The draft's control wears the same trash icon
  in the same slot, but **it is labeled for what it does: `Discard new row`, as
  its tooltip and its `aria-label`**, not the real row's `Delete …` wording,
  because it acts at once and writes nothing. It discards the draft with no
  arming. Arming guards an irreversible loss, and discarding a draft loses
  nothing stored. It also cannot be landed on by a focus restore, which is the
  reason `table.ts` gives for arming the real control, because a draft never
  survives a rebuild. Its label differs from the real row's, and that does not
  touch parity, which counts controls, not names.

A test drives it: draft, type a name, Tab, rebuild from the written note, and the
focused control is the new row's second cell. The vault check drives it in the
real app (check 3, below).

**One case where parity fails, accepted.** On a Table with both declared rows and
`openRows`, a draft named exactly as a declared row the note has never held is
written as an appended row and then claimed by `claimRows` as that declared row,
so it is drawn in its declared place rather than last, and focus restores by
index onto whatever is now last. The write is still right; only focus lands
elsewhere. It needs a declared row and the reader typing its name into the draft
rather than into the declared row, and the fixture has no declared rows. The build
records it as a `docs/BACKLOG.md` row (§ Deliberately not doing).

### A second commit before the rebuild

Two commits from the draft can land before the sheet has re-read the file: the
first writes the row, the rebuild is still reading the layout, and a second cell
commits. If the second also reported `added`, the note would gain a twin. A
declared row the note has never held already has this guard, claimed back by
name in `write`; a draft has no name to claim by.

So **the draft knows the position its write will land at**, and after its first
commit it addresses itself there. That position is the note's table's row
count (all rows, drawn or not, from `rowNames(data)`). Where the section holds no
table yet, `write` seeds every declared row first, so the position is the number
of declared rows. A later commit from the same draft reports
`{ rows: { [at]: … } }`, exactly as a real row's would. The same position keys
a modifier panel opened on the draft (`panelKey` is
`` `${config.id}:${at}:${column.key}` ``), so a panel that stays open across the
save's rebuild is handed back to the real row rather than lost. A unit test holds
two commits before a rebuild writing one row.

### The §13 entry to place at land time

Not written into `docs/SPEC.md` here: `/land-it` places it, because nothing is
resolved until it is built. This is the text.

> - **When a row a character adds to a Table comes into existence.** **Add
>   row** wrote an empty row on the press, so a press walked away from left an
>   empty line in the note for good, and pressing twice left two, each drawn with
>   a trash icon.
>
> Resolved: **on the first non-blank commit in any of its cells; until then it is
> a draft drawn in the sheet only** (`docs/features/table-add-row-draft.md`). The
> press draws a draft row last among the rows with focus in its name field, and
> nothing reaches the note until a typed value, a toggle or ring press, a chosen
> option or a saved modifier commits something non-blank; the row is then
> appended at the end, which is where the draft was drawn. Escape removes the
> draft, and so does focus leaving the Table (focus in a panel the Table anchored
> does not count as leaving); a second press focuses the open draft rather than
> drawing another. The draft is kept in the DOM of one render and nowhere else,
> so any rebuild its own commit did not cause discards a draft with nothing typed
> in it, and no total, aggregate, published name or modifier ever sees it. Text
> typed into a draft and not yet committed is committed on the way out, by focus
> leaving or by a rebuild removing the field, as any field's is, and that commit
> writes the row. Focus survives the first
> commit because the draft is drawn where its row will be drawn, with the same
> controls in the same order, and the view restores focus by index. **Two
> answers were refused.** Focusing a trailing empty row instead of writing a
> second caps the leftovers at one and still leaves one. Pruning empty rows on
> write shifts every later row, since a row's identity is its position (§2), and
> deletes rows the reader made, against Constraint 4. Empty rows already in notes
> are left as they are: a render never rewrites a note, and the delete icon is
> the way out. Record set's **Add** still writes a named record, because a
> nameless `###` heading does not survive a read.

### The contract does not grow

Nothing in §4.1 changes. The draft is render-local; its commits travel as the
`TableData` deltas `write` already accepts (`added` for the first, `rows` by
position after); `write`, `read`, `scopeValues`, `scopeRows`, `scopeModifiers` and
`applyReset` are untouched. The view is untouched: no new `context` member, no
state carried across a render.

## What it does

Pressing **Add row** draws a new empty row at the foot of the rows and puts the
cursor in its name. Typing anything into any of its cells, or pressing one of its
toggles, saves the row into the note; walking away, pressing Escape, or pressing
**Add row** again without typing leaves the note exactly as it was. No more empty
lines with trash icons on them from presses nobody followed through.

## Smallest version

Draw the draft, write it on its first non-blank commit, and let every rebuild
discard it. That alone fixes the bug, since nothing reaches the note on a press.
It gives up Escape, the focus-leaving discard and the one-draft rule: a draft
walked away from lingers in the sheet until the next rebuild (never in the note),
and a second press draws a second draft. **Escape, the one-draft rule and
sub-answer 2 are the owner's, so the full design is the one proposed.**

## Design

### What the reader sees

The draft looks exactly like an empty character row: the same height, the same
empty name field, the same blank cells, the same faint trash icon in the trailing
column. No new mark, colour or placeholder. The difference between a draft and a
written empty row only shows when the reader walks away, and then the draft is
gone, which is the point. A visual "unsaved" cue would ask the reader to learn a
state they never need to act on.

A computed column in the draft draws what it draws for a blank row. The totals
row does not move while a draft cell is being typed (sub-answer 4); it moves on
the commit, when the row is real. That is a deliberate difference from a real
row's cell, whose live draft does move the total (SPEC §4.2): a total that moved
and then fell back when the reader walked away would be a number that lied.

### Interactions

All of these reuse gestures the sheet already has (`docs/UI.md` §6, §7); none is
new.

- **Add row, no draft open.** Draws the draft last among the rows and focuses
  its name field, wherever the name column sits (name-first or name-last).
  Nothing is reported through `context.onChange`. The live region says
  `New row`. The old `Row added` is no longer true on the press.
- **Add row, a draft open.** Focuses the open draft's name field, written or
  not: a draft that has committed is a row on its way in until the rebuild
  draws it, and a second draft then would land at the same position. No second
  draft.
- **A commit in a draft cell.** The shared editing rules decide when a commit
  happens (`interaction/editable.ts`: blur and Enter commit, a commit fires only
  when the value changed). A commit whose value is blank, the empty string,
  writes nothing and the draft stays open; this is how choosing a select's empty
  option behaves, and a text field never commits blank from blank anyway. The
  first non-blank commit reports `{ rows: {}, added: [{ name, cells }] }`
  carrying that one cell (the name is `''` unless the commit was the name), and
  the cell's own announcement is the one heard. Nothing is painted
  optimistically: the write always changes the file, so the rebuild always comes
  (PATTERNS §5, "that reason is the test, not the habit"), and the rebuild draws
  the real row where the draft was.
- **Escape in a draft cell.** Removes the draft, with whatever was typed into
  it, and focuses **Add row**. The live region says `New row discarded`. Every
  draft is untouched in the sense that matters, since a draft that committed
  anything is no longer a draft; so there is no "Escape on a touched draft" case
  to rule on. `editable.ts`' own Escape restores and blurs, and the draft's
  handler runs on the same keystroke, so the field's restore and the removal are
  one press, not two.
- **The draft's discard control.** The trash icon in the trailing cell, with
  `Discard new row` as its tooltip and `aria-label`. Removes the draft at once,
  no arming, and focuses **Add row**; the live region says `New row discarded`,
  as Escape does. A press on it takes no focus (`pointerdown` is cancelled, for
  mouse and touch alike), so a field holding typed text is not blurred into a
  commit before the click lands: the draft goes with its typed text, as it does
  on Escape, which stays the keyboard's way to do the same.
- **Focus leaving the Table.** Checked on `focusout` from the component, one
  task later, against where focus went: a target inside the component, or inside
  the anchored panel the component opened, keeps the draft; anything else in the
  document discards it, the body included, silently, since the reader is already
  elsewhere. A press inside the Table that lands on nothing focusable also sends
  focus to the body, and is not leaving, so the build remembers such a press for
  the one check that follows it, and forgets it once the press is released.
  **Focus leaving the window keeps the draft**: switching to a browser to look up
  a weapon's damage is not walking away, and `document.hasFocus()` tells the two
  apart. The field keeps the document's focus while the window is away, so the
  first move elsewhere after coming back is a `focusout` from the Table like any
  other. Every listener sits on the Table's own elements, bar a one-shot wait for
  a press's release, so a rebuild that throws the Table away takes them with it;
  a check still pending when the draft goes is cancelled. A blur that commits on the way out
  writes the row first, and the discard then removes only DOM the rebuild is
  about to replace anyway.
- **Any rebuild.** Discards the draft (sub-answer 5). Where focus was in the
  draft, the view's index restore puts it where that index now falls: with the
  draft's controls gone, that is the **Add row** control in a Table without a
  totals row, and the nearest control otherwise (`restoreFocus` falls back to the
  cell's last control). A draft's typed but uncommitted text across a foreign
  rebuild behaves exactly as any field's uncommitted text across one: this
  feature does not change what the view does with a focused field it removes,
  and the build records in Pilot results what the real app did.

**Intended, settled at the land stop.** Two behaviours the build found are the
design, not gaps:

- Text typed into a draft and not yet committed **is written as a row** when an
  outside edit rebuilds the sheet. The rebuild removes the focused field, the
  app blurs it, and the blur commits, as it would any field's; the draft's first
  commit then appends the row (Pilot results, check 7).
- A press inside the Table on something that cannot take focus, its padding
  say, **keeps the draft**: focus falls to the body, and that press is
  remembered for the one check that follows it. Once the press is released it is
  forgotten, so a later fall to the body from outside still discards.

### What it reuses

The row code (`renderCell`, `renderName`, `renderRemove`, `finishRowDoor`) with a
`RowView` the draft builds, so a draft cannot grow a control a real row lacks.
`bindEditable` and the ring, select and modifier-form bindings unchanged; only the
`commit` closures learn a third address (the declared-row append is already a
second). `anchoredPanelHolding`, which `ui/anchored-panel.ts` gained, for
"focus is still the Table's". The live region the Table already owns (`status`).

### Empty and error states

- **A Table with no rows at all** (the Attacks shape): the press draws the draft
  as the only row. Abandoned, the card goes back to no rows and the note never
  had a table to begin with.
- **A section with no table yet.** The first commit seeds the declared rows and
  appends the draft's row after them, as `write` already does for `added`.
- **A Table whose config will not configure** draws its error and no **Add row**,
  as today.
- **A closed Table** (`openRows` off) draws no **Add row** and so no draft.

### User-facing text

Three strings. Two have one site in PATTERNS §1's sense ("whether renaming one
must rename the other") and stay inline in `table.ts`; the third is read at two,
so it is `TEXT.discardNewRow` in `src/en.ts`:

- `New row`, said by the Table's live region on the press.
- `New row discarded`, said by the same live region on Escape and on the
  discard control. Two triggers, one announcement written once.
- `Discard new row`, the discard control's tooltip and `aria-label`. Two
  attributes of one control, and renaming one renames the other, which is
  PATTERNS §1's test for two sites; a local constant would hold the one copy
  and blind the sentence-case lint, so it went to `en.ts` (patterns review,
  PR-3).

## Config fields

None. No field is added, removed or redescribed.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

Nothing new is stored and nothing stored changes shape. A written row is the row
**Add row** wrote before, appended at the end of the table, with the one value the
first commit carried in its cell instead of every cell empty. `read` and `write`
are unchanged, and so is every round-trip test (Constraint 3).

**Existing notes.** Untouched. An empty row a previous **Add row** left is read,
drawn with its delete icon, and never rewritten or removed (Constraint 4). Opening
and closing a sheet writes nothing (vault check 6).

**SPEC §4.2, the amended sentence** (`/land-it` writes it into line ~508, in place
of "the press writes the row and focus lands in its name field"):

> An **Add row** control sits at the foot of the card, below the rows and any
> totals row, and in a cell taller than the rows at the bottom of the cell; the
> press draws a draft row last among the rows with focus in its name field, and
> nothing reaches the note until a cell in it commits a non-blank value, when the
> row is appended at the end of the table. Escape and the draft's discard
> control remove the draft, typed text and all; focus leaving the Table removes a
> draft with nothing typed in it, and a second press focuses the open one; text typed
> and not yet committed is committed on the way out, as any field's is, and
> writes the row. A draft is not a row: no total, aggregate, published name or
> modifier counts it, and any rebuild its own commit did not cause discards a
> draft with nothing typed in it.

**`table.ts`, the comment that changes.** The click handler's "the one place
PATTERNS §5's optimistic paint cannot apply" is rewritten: a draft has no
position until it commits, the write always changes the file so the rebuild
always comes, and focus survives it by parity, not by the accident the old comment
and its test described. The test "leaves focus in the new row's name field" is
replaced by the draft's focus tests.

## Evidence: the vault check, not the harness

This feature is the second pilot of retiring the harness
(`docs/features/vault-check.md` was the first). **It calls for no
`npm run harness:shot`, no harness measure script, no harness sample and no
harness shot.** Wherever `docs/WORKFLOW.md` would otherwise require them (step 5's
"`npm run harness:shot` fresh", § Gates' "For anything visual …", and the land
stop's harness PNGs) the skip is recorded with this reason: the pilot is measuring
whether the vault check can stand in for the harness, and running both would
measure neither. `/design-review` reads the runner's PNGs in
`vault-check/out/shots/` instead.

### The fixture

The test vault has no Table fixture today, so this feature adds one, by the
vault's naming conventions: `Sheetsmith layouts/Table variations.sheetsmith` and
`Characters/Tables.md`. The playable sheets (`Starter 5e`, `5e Druid`) are not
used: a check must not depend on a sheet that changes for other reasons. The vault
lives where `SHEETSMITH_TEST_VAULT` says. It is a vault edit outside the
repository, so no commit carries it; this section is the recipe, in enough detail
that a clone can rebuild it.

**`Sheetsmith layouts/Table variations.sheetsmith`**, 12 columns, two components:

1. `attacks`, a Table labelled **Attacks**, at `col 1, row 1, width 12, height 4`:
   the starter's Attacks shape, `rowHeader: "Attack"`, `openRows: true`, **no
   `rows`**, columns `Bonus` (`number`), `Damage` (text), `Range` (text) and
   `Notes` (text, `secondary: true`).
2. `gear`, a Table labelled **Gear**, at `col 1, row 5, width 12, height 3`:
   `rowHeader: "Item"`, `openRows: true`, no `rows`, columns `Qty` (`number`,
   `total: true`) and `Worn` (`toggle`).

**`Characters/Tables.md`**:

```markdown
---
sheet-layout: Table variations
---

## Attacks

| Attack | Bonus | Damage | Range | Notes |
| --- | --- | --- | --- | --- |
| Longsword | 5 | 1d8+3 | 5 ft |  |
|  |  |  |  |  |

## Gear
```

The empty second Attacks row is deliberate: it is what the old **Add row** left
behind, and it must still be there, unchanged, after every check. Check 6
(**reading writes nothing**) asserts it is still drawn, and checks 1, 4, 7 and 9
assert the note byte-identical with it in place. **Gear** has a
heading and no table, so its first commit takes the seeding path. The build
checks the pair with `parseLayout`, and with `parseCharacter` /
`serialiseCharacter` for a byte-identical round trip, before the first run.

### `vault-check/checks/table-add-row-draft.mjs`

Exports `note = 'Characters/Tables.md'` and
`fixtures = [note, 'Sheetsmith layouts/Table variations.sheetsmith']`, like
`record-set-text-fields.mjs`. Every name field in a table carries the same
accessible name (the column heading), so the checks find a row's controls by its
position among `.sheetsmith-table` rows through `inComponent`, or through a
helper the build adds to `drive.mjs`, never by `aria-label` alone. Each check
photographs the component it drove.

1. **three presses write nothing.** Press **Add row** on Attacks three times
   with nothing typed. After the settle window the note is byte-identical to the
   original, the card draws exactly one row more than the note holds (one
   draft, not three), and focus is in that draft's name field.
2. **a name and Enter write one row.** Press **Add row**, type `Dagger`, press
   Enter. The note then differs from the original by exactly one added line,
   `| Dagger |  |  |  |  |`, as the last row of the Attacks table, and the
   card draws no draft after the rebuild.
3. **focus stays in the row through the first commit** (the design risk). Press
   **Add row**, type `Dagger`, press Tab, and wait for the write. The focused
   control is the Bonus field of the last row, and that row's name field reads
   `Dagger`. Type `4` and press Enter: the note now holds exactly one added line,
   `| Dagger | 4 |  |  |  |`.
4. **Escape leaves nothing.** Press **Add row**, then Escape. The draft is gone,
   focus is on **Add row**, the status region reads `New row discarded`, and
   after the settle window the note is byte-identical.
5. **delete, then add again.** Press **Add row**, type `Dagger`, press Enter,
   and wait for the write. The new row draws its trash icon. Press it twice
   (arm, then confirm) and wait for the write: the note is byte-identical to the
   original again. Press **Add row** once more, type `Handaxe`, press Enter: one
   added line, `| Handaxe |  |  |  |  |`.
6. **reading writes nothing.** Record the note's hash, close the sheet, reopen
   it, and wait out the settle window: the hash is unchanged, and the empty
   second row is still drawn.
7. **a foreign rebuild discards the draft.** Press **Add row** on Attacks and
   leave focus in the draft's name field with nothing typed. Rebuild the sheet
   from outside the draft with an outside edit to **the same note**: the runner
   calls `app.vault.process` from an evaluate to change a different section,
   adding the row `| Rope | 1 |  |` under the Gear heading (with its header and
   separator lines), while focus stays in the Attacks draft. (A reset button is
   not used: pressing one moves focus out of the Table, which discards the draft
   by a different rule and so would not test this one.) After the rebuild the
   card draws no draft, and after the settle window the note equals the backup
   plus exactly that one change and nothing in the Attacks section. The runner's
   restore puts the note back.
   - **A layout-file variant is a build-time decision.** Appending a newline to
     the layout file is kept as a second half of this check only if the build
     shows it really rebuilds the sheet; either way the finding is recorded in
     Pilot results.
8. **a toggle writes, and the draft is not totalled.** On Gear, press **Add
   row**, type `3` into the draft's Qty without committing: the Qty total still
   reads its original value (blank or 0). Press Escape. Press **Add row** again
   and press the draft's Worn toggle: the note's Gear section now holds a table
   with one row, nameless, Worn set, and the card draws it with its trash icon.
9. **discard with typed text writes nothing.** Press **Add row** on Attacks,
   type `Dag` without committing, and click the draft's `Discard new row`
   control with a real press. The draft is gone, focus is on **Add row**, and
   after the settle window the note is byte-identical to the state before the
   press. Were the control to take focus, the name field would blur and commit
   `Dag` first.

Gates for the land stop: the runner's `PASS` line for each check, the PNGs in
`vault-check/out/shots/`, and the before and after manifest digests, which match.

### Pilot results

Filled in after the build, before the land stop, so the harness-retirement
decision has a second data point beside `vault-check.md`'s.

Measured on 2026-12-03, against the running Obsidian with the test vault open.

- **Time.** `npm run vault:check -- table-add-row-draft` took 61.0s wall clock
  end to end on the final run (`Total: 60.9s`), of which the nine checks took
  48.9s (6.0, 3.0, 5.2, 4.4, 8.0, 5.9, 8.7, 3.3 and 4.4s) and the build and
  reload the rest. The settle windows are most of the checks' time: checks 1, 4,
  6, 7 and 9 each wait one out. Every run's before and after manifest digests matched
  (`5d7dcda3…d987f`).
- **What it could not check.**
  - Anything only a phone shows: the runner drives desktop Chromium, so the
    draft under a finger and the phone's keyboard on the press are unseen.
  - The window losing focus, which keeps the draft: the runner cannot take the
    window's focus away without taking the owner's screen. Held by a unit test
    only.
  - **Switching apps and returning straight onto another component**, which
    must discard the draft: held by hand, since the runner cannot take the
    window's focus away, and there is no unit test either, because happy-dom
    cannot take window focus away and a test would only restate the reasoning.
    By hand: type nothing into a draft, switch to another app, return, click
    straight into another component, and confirm the draft is gone and the note
    unchanged.
  - Focus into the modifier panel the draft anchored, which the fixture has no
    modifier column for. Held by a unit test only.
  - **The uncommitted text across a foreign rebuild, recorded as asked: the
    real app writes it.** A draft holding `Dag`, typed and not committed, with
    an outside edit to the same note: the rebuild removes the focused field,
    the app fires its blur, `editable.ts` commits, and the draft's first commit
    appends `| Dag |  |  |  |  |`. After the rebuild the row is drawn and focus
    is in its name field. That is what any field's uncommitted text does across
    such a rebuild, as this doc said it would be; it does mean sub-answer 5
    holds only for a draft with nothing typed into it. Check 7 logs it and
    asserts only that the outside edit landed.
- **What a harness run would have shown that this did not**: nothing this
  feature needs. It draws no new appearance, and the draft looks like an empty
  row by design. **What this showed that a harness run could not**: the
  write's bytes on disk, focus across a real rebuild (check 3 landed on
  `Dagger Bonus`), the view's own index restore landing on **Add row** after a
  foreign rebuild of an empty draft, and the blur-commit on a removed field
  above, which happy-dom and the harness both skip.
- **What the runner had to gain: two changes to `drive.mjs`, no exclusion.**
  A Table draws its name at the heavier rank it shares with a Card set,
  `.sheetsmith-table-label` and `.sheetsmith-card-set-label`, not the shared
  `.sheetsmith-component-label`, so a sheet of Tables never counted as drawn
  and no Table could be found by its label. `drive.mjs` now finds a component
  by any of the three (`LABELS`) and counts a sheet drawn once it holds a
  `.sheetsmith-cell`, which every component is drawn into. And `until` is
  exported, so the check polls on the runner's own terms. No new helper: a
  draft's controls are found by position through `inComponent`, the trash by
  `clickMatching` on its `Delete Dagger` name, and a rebuild is seen as the
  absence of a mark set on the table.
- **The fixture pair, checked before the first run.** A throwaway vitest
  file, deleted after, read both files out of the vault: `parseLayout` took
  the layout with its two Tables, and `serialiseCharacter(parseCharacter(…))`
  returned `Characters/Tables.md` byte for byte. It passed.
- **A newline appended to the layout file did not rebuild the sheet**: four
  seconds after `app.vault.process` added it, the mark on the table was still
  there and the draft still drawn. So check 7 kept no layout-file half; the
  outside edit to the note is its only rebuild.
- **The skip.** No `npm run harness:shot`, harness sample, shot or measure
  script was run or added (§ Evidence).

## Acceptance criteria

### Held by tests (`src/components/table.test.ts`)

- [x] Pressing **Add row** reports nothing through `onChange` and draws one row
  more than the data holds, with focus in its name field (name-first and
  name-last tables both).
- [x] Pressing **Add row** with a draft open focuses that draft's name field and
  draws no second row.
- [x] A non-blank commit in the draft's name writes one row: `onChange` receives
  `{ rows: {}, added: [{ name, cells: {} }] }`, and `write` of it appends one line
  at the end.
- [x] A non-blank commit in each cell kind writes the row: a typed number, a
  typed text, a level ring press, a toggle press, an option chosen in a select,
  and a modifier saved in a modifier cell's form. One test per kind.
- [x] No gesture that leaves the draft blank reports anything, and the draft
  stays: a select put back on the level the draft already reads, and a name
  typed as spaces. (Restated at the spec review: no cell kind can commit the
  empty string from a draft, which starts blank, so the guard in `commitDraft`
  is a defence no gesture reaches.)
- [x] Two commits from one draft before a rebuild write one row: the second
  addresses the position the first will land at, both where the section holds a
  table and where it holds none (after the seeded declared rows).
- [x] Focus survives the first commit: draft, commit the name, move focus to the
  next cell, capture, rebuild from the written note, restore; the focused control
  is that cell of the new row. The same with focus on the draft's discard control
  lands on the new row's delete control.
- [x] Escape in a draft field removes the draft, focuses **Add row** and sets the
  status to `New row discarded`; nothing is reported.
- [x] The draft's discard control carries `Discard new row` as its `title` and
  `aria-label` (a real row's control keeps its `Delete …` name), removes the
  draft without arming, focuses **Add row** and sets the status to
  `New row discarded`; nothing is reported.
- [x] Pressing the discard control over typed, uncommitted text (`pointerdown`,
  then click) cancels the press, leaves focus where it was, reports nothing and
  removes the draft.
- [x] Focus moving to another row, to **Add row**, or into the Table's anchored
  panel keeps the draft; focus moving to another component, into another
  component's panel, or to the body discards it; the window losing focus keeps
  it.
- [x] Re-rendering the component from unchanged data discards the draft.
- [x] A full redraw into a fresh container, as the view's grid does on every
  rebuild, leaves no listener on the document and writes nothing; a pending
  focus check is cancelled when the draft goes.
- [x] The draft is invisible to readers of the note: with a draft open and a
  number typed but not committed in it, the column total is unchanged, and
  `scopeValues`, `scopeRows` and `scopeModifiers` over the same data return what
  they returned before the press.

### Held by the gates

- [x] `npm test`, `npm run lint` (at `--max-warnings 0`) and `npm run build` pass.
- [x] The fixture pair parses, and `Characters/Tables.md` round-trips
  byte-identically.
- [x] `npm run vault:check -- table-add-row-draft` prints `PASS` for all nine
  checks, saves their PNGs, and prints matching before and after manifest
  digests.

### Held by reading

- [x] SPEC §4.2's sentence and the §13 entry are the texts above, placed by
  `/land-it`.
- [x] The click handler's comment in `table.ts` no longer says the press writes
  the row or that focus landing is an accident.
- [x] Pilot results above are filled in.
- [x] `docs/BACKLOG.md` § UI holds a row for the declared-row name collision: a
  draft named exactly as a declared row the note has never held is drawn in that
  declared row's place, so focus restores by index onto whatever is now last;
  the write is correct. Where: `components/table.ts`, the draft's commit and
  `claimRows`. Waiting on: a reader meeting it.
- [ ] By hand, in the test vault: type nothing into a draft, switch to another
  app, return, click straight into another component, and confirm the draft is
  gone and the note unchanged. No unit test holds it: happy-dom cannot take
  window focus away, so a test would only test the reasoning.
- [x] No harness shot, sample or measure script was added or run for this
  feature, and the skip is recorded (§ Evidence).

## Commit boundaries

A plan for `/land-it`, not a schedule. Nothing commits before the land stop.

1. `fix: Add a table row only when one of its cells commits`. `table.ts` (the
   draft, its commits, Escape, focus leaving, the one-draft rule, the rewritten
   comment), `table.test.ts` (the tests above, the old focus-accident test
   replaced), `en.ts` (`discardNewRow`) and `ui/anchored-panel.ts`
   (`anchoredPanelHolding`).
2. `test: Check the table add row draft in the real app`.
   `vault-check/checks/table-add-row-draft.mjs`, and any `drive.mjs` helper it
   needed with its test.
3. `docs: Record the table add row draft`. This doc with Pilot results filled
   in and Status flipped, SPEC §4.2's sentence and the §13 entry, and the
   `docs/BACKLOG.md` row for the declared-row name collision.

## Deliberately not doing

- **Record set's Add.** It writes a named record because a nameless `###`
  heading does not survive a read: a different failure, not reported, and its
  own question if it ever is.
- **Rewriting empty rows already in notes.** Left as they are (Constraint 3 and
  4); the delete icon removes one.
- **A visual mark for a draft.** It looks like an empty row on purpose.
- **Focus after a draft named after a declared row**, which lands by index on
  whatever is now last (§ Keeping focus in the row). The write is right. Recorded
  as a row in `docs/BACKLOG.md` § UI, which the build adds.
- **Keeping a draft across a rebuild it did not cause.** Sub-answer 5 says it
  goes.
- **The harness, its shots and samples, and the `docs/WORKFLOW.md` gates that
  name them.** Skipped for this pilot, with the reason in § Evidence; changing
  the workflow is the retirement decision's, not this feature's.
- **Any other fix from the launch thread.**
