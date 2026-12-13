# Snapshot compare

Status: shipped (the full design, approved by the owner on 2026-12-10, with the four open points settled and the parts compare cannot draw named in the strip; landed on `release/0.13.0` after vault:check passed 16 of 16)
Board card: Compare a character snapshot with the current sheet, on the live sheet itself.

Builds on character snapshots (`docs/features/character-snapshots.md`,
shipped on `release/0.13.0`, merge b6052b7). The model question was settled by
the owner on 2026-12-10, before this spec was written. It is recorded below
and not reopened. Where the design met the code and a point would not hold as
written, it was put to the owner with the obstacle and the smallest
alternative rather than redesigned silently. Every such point is now settled.

Revised 2026-12-10 (owner, and the dev's findings against the first draft). The
owner approved the full design, not the smallest version. Open points 1 and 3
were decided and moved into the Design: § Which config a matched component
draws with, § Parts added since, and § The snapshot's own form tints. Points
2 and 4 followed the same day: the placeholder at the component's own size
with the dashed outline, and the derived-card popover. **The gap was accepted
but not left silent**: a component whose settings changed since, and which
cannot draw parts added since, is named in the strip. The phone line is
measured in the app, not estimated. The dev's findings are folded in: the
sticky line sits outside the banner, the config tree is rebuilt, containers
are exempt from "added since", compare has its own posture, the popover's Esc
stops, only the grid is frozen, records get a name marker, and there is no
harness compare.

## Model question

**SPEC §13, "Comparing a snapshot with the current sheet".** It asked three
things, and the owner answered all three (2026-12-10). §13 records the answer as
a `Resolved:` entry, written when this landed.

1. **Which layout draws the snapshot's values when the layout has changed
   since?** **Today's layout draws, and the snapshot's frozen layout
   computes.** Components match by `id` only (§3: the stable identity, never
   label or position). The frozen layout maps an id to its label, and the label
   to the snapshot's section. A matched id whose `type` differs is one component
   removed and one added. **Every derived number is the one the sheet showed
   that day**, computed by the frozen layout from the snapshot's values.
   Reading old values through today's formulas is rejected: it gives numbers
   that never existed, which is the "values kept, meaning not" failure §13's
   snapshot entry was settled against. A component the frozen layout never had
   is drawn empty and dimmed. A component removed since, and a formula changed
   since, are named in a **Layout changed since** strip under the banner. That
   lets the comparison say which kind of difference a number shows.
2. **How is editing prevented?** Through the snapshot view's read-only pass
   (`view/freeze-controls.ts`), unchanged, plus a guard on the sheet's save
   path so nothing can save while comparing. No trigger bar and no
   promoted-field write while comparing. Leaving redraws from the note and
   writes nothing. A change to the note from outside (sync, another device)
   redraws the compare against the new now, and still nothing saves.
3. **Do differences mean stored values, derived numbers, or both?** **Stored
   values only.** A derived number shows the snapshot's value with no mark, so
   one level change marks only the Level card and its dependants show their old
   numbers unmarked. A Pathfinder 2e sheet, where level feeds everything, gets
   one mark rather than a sheet painted over. A derived card's press still opens
   the popover with its current value, so the other side of every difference is
   one step away.

**The contract grows by one optional member, `compare`, as a decision.** §4.1's
rule admits a member "only where the alternative is code outside the component
knowing that component's data shape". Marking one card of a Card set, pairing
Record set records by name heading, and drawing a record that exists only now,
all need that shape: a Card set's `values` map, a Record set's `###` blocks. So
`compare` passes the rule on `applyReset`'s grounds. A component without it is
compared whole, by its section text (§ Data and file model). The member and
the one stamp it needs are in § How a component takes part.

**What it publishes:** nothing. Compare adds no name to any formula.
**What it stores:** nothing. No note format changes: not the character
(Constraint 3 holds, since nothing writes), and not the snapshot (§3.3 holds).
**Existing notes:** untouched (Constraint 4). Compare reads two notes and writes
neither.

**Record identity.** SPEC §2 identifies a record by its position among the
`###` blocks. Compare pairs records by **name heading** instead, with duplicate
names paired in order. That is a reading rule local to compare and changes
nothing about how a record is identified for editing. Position cannot pair
across time: a record deleted above another shifts every record under it.

## What it does

On a character's sheet, the **Snapshots** window's rows now put the live sheet
into compare. Every value shows what the snapshot held, and every derived
number shows what the sheet showed that day. A stored value that differs from
now has its card tinted, with a tag reading *Now 7*. Records added since are
struck through and muted, and records deleted since are tagged *Now
removed*. A banner names the
snapshot, counts the marked places and steps through them. **Back to now**
returns the sheet, untouched.

## Smallest version

Compare with now. Entered from a window row, left by **Back to now**. Today's layout draws and the frozen layout computes, the sheet is read-only, and the save guard is in. Stored-value changes are marked **per component** with the tint and a *Changed* tag, and records added since are struck and those deleted since tagged *Now removed*. The banner has the label, the date, *Comparing* and **Back to now**.
It gives up: per-card and per-record marks (so no contract member), *Now 7* and every popover, the count and **Previous** and **Next**, **Hide marks**, the **Layout changed since** strip (a formula changed since goes unnamed), the accent history icon and Esc, and the phone fold beyond plain wrapping.

The cuts are listed one by one at the end, under § The smallest version, item by item. **The owner chose the full design (2026-12-10)**, and the list stays only as a record.

## Design

### Entering compare

- **The snapshots window opened from a character's sheet** (`snapshot-modal.ts`,
  `SnapshotsOpening.from === 'sheet'`): **pressing a row closes the window and
  puts that sheet into compare** with the row's snapshot. The row's chevron
  stays as its affordance.
- **Opening the snapshot as its own note becomes a secondary row action**: an
  icon button between the row's main area and its delete, `external-link`,
  named *Open Level 5* (`aria-label` and `title`, as the delete names itself
  *Delete Level 5*). It opens the note in a new tab through today's
  `openSnapshot` and closes the window. It is a 44px target at phone width, with
  `--size-4-2` between it and both neighbours, which is the delete's existing rule.
- **The window opened from a snapshot note keeps today's behaviour**: a row
  opens that snapshot, since there is no live sheet to compare on. It draws no
  secondary action, since the row already does that.
- **Opened while comparing**, from the history icon's twin in **More options**,
  the window marks the compared row as *Comparing* in the row's time slot (the
  way a snapshot's own row reads *This snapshot*). Pressing another row switches
  the compare to it. Pressing the compared row closes the window and changes
  nothing.
- **The snapshot is read before the window closes.** If it cannot be compared
  (no frozen layout, or a frozen layout that does not parse), the window stays
  open and says why under that row, in place (UI.md §10), with the label kept:
  *This snapshot's copy of its layout does not parse, so it cannot be compared.
  Open it to read its sections.* or *This snapshot holds no copy of its layout,
  so it cannot be compared.* The row's secondary action is still there.
- **Entering compare flushes a pending edit first** (`SheetView.flushSave`), so
  a value the reader typed in the two seconds before is written as theirs, and
  is "now" in the comparison. Nothing is held unsaved across compare.
- Entering announces, in the banner's polite live region: *Comparing with
  Level 5: 9 differences.* (or *no differences*).

### What the sheet draws: today's layout draws, the frozen layout computes

The sheet view builds **three things** from two notes and two layouts. None is
written anywhere:

1. **The frozen sheet**: the snapshot's body (`snapshotNote`, `parse/snapshot.ts`)
   read through its frozen layout, and `buildSheet` run over it
   (`formula/sheet.ts`). This is exactly what the snapshot view computes, and
   it gives the environment every drawn number comes from.
2. **The now sheet**: the character's body through today's layout, and
   `buildSheet` over it. **Never drawn.** It answers the popovers' *Now* and
   gives the stored data each component compares against.
3. **The compare plan**, a pure function (`view/compare-plan.ts`, no
   `obsidian`). Walking today's layout (`walkLayout`), each entry is one of these:
   - **matched**: the same id with the same type in the frozen layout. It is
     drawn with the frozen component's config at today's position and under
     today's label (§ Which config a matched component draws with). Where the
     component declares `compare`, the config it draws with is the one its
     `compare` returns: the frozen config with today's parts added since
     merged in, empty (§ Parts added since). Its data is the snapshot's section,
     read under the frozen label. Its now data is the character's section, read
     under today's label.
   - **added since**: a leaf id the frozen layout does not have, or has as
     another type. It is drawn as a placeholder (§ Added and removed
     components). **A container is never "added since"**: a Group or Tab set
     new since stores nothing and has nothing to compare, so it draws normally
     with its children, matched or added, inside it.
   - The plan also lists the **removed** ids (in the frozen layout, not in
     today's, or of another type), and the **formula changes**: for each
     matched id, the formula texts that differ between the frozen and today's
     config (`formulaTexts`, `formula/resolve.ts`). It lists whether the
     layout's `functions` differ, and whether its `modifiers` definitions differ.

**The plan rebuilds today's component tree; it does not only re-walk it.**
`renderGrid` (`view/grid-cells.ts`) finds a container's children by config
identity: `drawInto` maps `config.children` through `read.get(child)`. So a
substituted config that is not the very object in its parent's `children` is
never found. The plan therefore returns a new tree. Every container is
copied, with its `children` replaced by the plan's configs for them (frozen,
merged, or today's for a placeholder), and `walkLayout` runs over that tree.
Today's parsed layout is never mutated.

**A placeholder is a new non-component branch in `drawInto`.** An entry the
plan marks as added since draws its label and the placeholder line, and never
calls `component.render`. It still takes `COMPONENT_ATTRIBUTE`, so the
decoration pass and Hide marks can find it. It is the one change to
`grid-cells.ts`. It names no component, and it is unreachable outside compare,
since no other host builds a placeholder entry.

`drawSheetGrid` (`view/sheet-draw.ts`) stays the one draw both views call. It
gains what compare needs, and the dev chooses its exact shape: the rebuilt
tree to draw, and a separate `layout` and `note` that `buildSheet` computes
from (the frozen pair). **The in-play pass still runs**, over the frozen
sheet's breakdowns, so the snapshot's own form tints are drawn. They step aside
by a class while marks show (§ The snapshot's own form tints).
`formula/sheet.test.ts`'s host scan keeps holding the one-call rule.

**Containers** (Group, Tab set) store nothing and draw their children where
today's layout puts them, so a component moved into a tab since is compared in
that tab.

### Which config a matched component draws with

**The frozen config stands for what was there** (owner, 2026-12-10). The halves
cannot be split inside one component. A component evaluates its derived
numbers itself, from the formula *text* in the config it is handed
(`formulaContext` → `makeFieldResolver`, `formula/resolve.ts`). A Table's
formula column, a Record set's computed field and a Card set's derived entry
each evaluate their own config's expression, in a row scope. Drawn with
today's config over the frozen environment, a formula changed since would give
today's formula over old values. That is the number that never existed, which
the settled answer rejects. So a matched component draws with the frozen config,
at today's position and under today's label, and its derived numbers are
exactly the frozen ones. Today's layout still decides which components exist,
where they sit and what they are called. A non-formula change since, such as
an option renamed, draws as it was that day, **except a part added since**,
which is drawn rather than left out (next section).

### Parts added since

**A part today's config has and the frozen one does not is drawn empty and
dimmed**, like an added component, not silently absent (owner, 2026-12-10).
Examples are a Card set card, a Record set field, and a Table column or
declared row.

- **Where the merge lives: in the component's `compare` member**, so nothing
  outside the component knows what a part is. `compare` is handed both configs,
  and returns `drawConfig`. That is the frozen config with each part only
  today's has merged in at today's position among its siblings, **with its
  formula fields removed**, so it draws as an empty stored part rather than
  evaluating today's formula over the frozen sheet. It also returns one
  `layout-added` mark per such part. The part's value is absent from `then`,
  so it draws empty with no special case.
- **Implemented in this run by Card set** (cards), **Record set** (fields, in
  every record) **and Table** (columns and declared rows). Table gains a
  `compare` member for this, still marking itself whole when any cell differs.
  A component without `compare` draws its frozen config only, so a part added
  since inside it is absent: a Track row, a Roster stat, a Stat block zone, a
  Passport part. **That absence is named in the strip**, never silent
  (§ The **Layout changed since** strip, "Settings changed"). Giving those four
  `compare` is a BACKLOG row. Card and Pool have no parts in their config to
  add. **Track has no `compare` in this run**, so it is compared whole by
  section text and its tag reads *Changed*. A `compare` that marked it whole
  but could not draw its added rows would put it outside the strip's
  detection (below), and the rows would go silent.
- **Dimmed**: the part's box takes `sheetsmith-compare-layout-added`. Its text
  is `--text-muted`, and its box outline is dashed so the mark survives forced
  colors. Its accessible name gains *Added since this snapshot*, put where its
  label sits (the component stamps that place, as for a record name, § Records).
- **Not a marked place and not counted**, consistent with an added component.
  **Not named in the strip**, since it has somewhere to draw.
- **Hide marks**: the part's box is `visibility: hidden`, so a Card set keeps
  its even grid and a Table its columns. Turning marks back on restores it.

### The marks

**Only stored values are marked.** A component compares the snapshot's data
with now's through its `compare` member, or whole by section text where it has
none (§ How a component takes part). The marked box per component:

| Component | Marked as | Tag |
| --- | --- | --- |
| Card | the card | *Now 7*, or *Changed* |
| Card set | each card whose stored value differs | *Now 14*, or *Changed* |
| Pool | the placement, whole | *Now 52* where only the current differs, else *Changed* |
| Track | the placement, whole (no `compare` member in this run, § Parts added since) | *Changed* |
| Rich text | the placement, whole | *Changed* |
| Record set | each record present on both sides whose name, fields or body differ, plus struck records and records removed since (§ Records) | *Changed*; *Now removed* inside the row's end on a record removed since |
| Table | the placement, whole, if any cell differs; no row marks | *Changed* |
| Roster, Stat block, Passport, Image | the placement, whole (no `compare` member in this run) | *Changed* |

**Where a box is marked whole, it is the component's own frame**, exactly
as on a Card: the outline and tint go on the bordered box, and the tag sits
at that box's bottom edge. Never on the cell, which also holds the label
strip (third run: Forms and Inventory outlined only their headings, with the
tag hanging below). A component whose cell holds more than its frame stamps
the frame with `stampFrame` (`components/compare-part.ts`). These are a
Table's scroller, or an open Table's box around it; a Roster's scroller; a
Stat block's, Record set's, Rich text's and Image's placed box; and a
Passport's face. Card, Pool and Track draw their frame first in the cell and
stamp nothing. `placementFrame` (`view/placement-decorations.ts`) reads it,
for the compare pass and the form tint alike.

**A frame that clips keeps its tag outside itself** (`placementTagHost`).
A scroller or a placed box would cut off a tag that straddles its foot. In a
flex parent the tag goes to the parent, which the frame fills to the foot. In
a block parent it goes to a line of no height drawn right after the frame,
because a closed Table's cell can be taller than its rows.

**A changed box takes the form tint in the accent** (`docs/features/form-tint-colour.md`):
the fill mixed 12% from the colour into the box's surface, and the 1px outline
in the edge colour. It is the same treatment, the same custom properties and
the same forced-colors and `prefers-contrast: more` rules as
`.sheetsmith-in-play`. **One colour, neutral in direction**: never green for up
and red for down, since a lower number is not worse (a spent spell slot, a
dropped penalty).

**And a tag in the form tag's slot**, which is the non-colour mark: on a card's
or a placed box's bottom edge at its inline-end corner, exactly where
`applyDecorations` puts a form's tag (`view/placement-decorations.ts`). **On
a Pool the tag sits inside the Pool, at its bottom inline end, just above the
bar, on a frozen sheet only** (owner, the land stop's second ruling, scoped
to frozen sheets by the third). In its top inline-start corner
*Now 52* covered *HIT POINTS*, and hung below the edge it reached 7px into the
next row, because its bar runs along its foot. The rule is the one a removed
record's tag follows: where an edge cannot hold a tag without the tag hitting
something, the tag goes inside the thing it labels. **Placement is the
component's declaration, not a Pool case in either pass**: `stampFrame(el,
'inside')` (`components/compare-part.ts`, `TagPlace`) stamps the frame, and
`placementTagHost` reads it for the compare's tag and the form's alike, naming
no component. The stylesheet's frozen rule for an `inside` frame, scoped to
`.sheetsmith-view:is(.sheetsmith-snapshot, .sheetsmith-comparing)`, puts the
tag at its bottom inline end, `--sheetsmith-tag-inside-end` above its foot, which the
Pool sets to clear its 3px bar by 2px. It lies in the steppers' row, which a
compare keeps in place and unseen (`markWriteOnly(…, 'keep')`), under the
value: measured at every Pool width in the harness snapshot, 238px to 647px, it
overlaps nothing. Not in compare's own rule (`compare-whole.ts`): that is the
compare's mark rule, and the form pass, which has no compare marks, reads the
frame stamp both passes already share. **On a live sheet a form's tag on a Pool
keeps its shipped top inline-start corner** (owner, the third ruling): there
the steppers are drawn in that bottom row, and the inside bottom placement
covered 8px of **Increase**'s foot on a Pool 235px wide. The live rule for an
`inside` frame names only the form's tag, so the stamp still declares the
place and neither pass names a Pool. At that corner a narrow live Pool's tag
still covers its label below about 281px (235px: 23 by 12px;
`form-tint-colour.md`), a known gap in `docs/BACKLOG.md`
§ UI; the vault check asserts the live tag is at the corner and clear of every
stepper. It is drawn at the tag's size and capped at
12ch, in the accent at 85%, with its text colour picked by `pickTagText`. **It
reads *Now 7*** where the component gives a current value of at most 8
characters. Otherwise it reads *Changed*. **A box counts once** however many of
its values changed.

**The tag is a button, marked view-only** (`markViewOnly`,
`interaction/view-only.ts`), so the freeze lets it through. Its press, Enter
or Space opens the shared popover (`showPopover`, `ui/popover.ts`) with the
current value: *Now: 7*. Its `title` carries the same text for a pointer's
hover. Where the component gives no current value as text (a Table, a Rich
text block), the popover reads *Different now. Select Back to now to see it.*
Its accessible name is the tag's text plus the box's label: *Level: now 7*,
*Inventory: changed*. `showPopover` is plain text attached to the body and
holds no control, so opening it from a frozen sheet reaches nothing that
writes. That is why it is safe where the anchored panels the snapshot view
blocks are not.

**A derived card stays unmarked**, with no tint and no tag, and **pressing it
opens the same popover with its current value** (*Now: 16*). Settled by the
owner on 2026-12-10, with the two changes below. Compare cannot find one today, because nothing names an unmodified derived number in the DOM:
`stampModifiedHost` writes `data-sheetsmith-name` only on a value something was
pushed at. So:

- `card-face.ts` stamps **every derived number it draws** with the name it
  publishes, through a new `stampPublishedHost(host, name)` in
  `components/compare-part.ts`, beside the compare's other stamps. It writes a
  new attribute, not `NAME_ATTRIBUTE`, which the tint pass reads as "modified".
  `components/isolation.test.ts` holds its spelling to that module. That
  covers Card and every Card set card.
- `freezeControls` gains an optional `reveal(target: Element): boolean`, asked
  on a click, or on Enter or Space, before the press is cancelled. Compare's
  reveal opens the popover where the target is inside a stamped derived number,
  and answers `true`, so the read-only sentence is not said. The freeze still
  names no component.

A derived number outside a card face (a Pool's ceiling, a Track's run, a
Table's formula column) opens nothing in compare. It is listed under
Deliberately not doing.

**Hide marks off/on** (§ The banner): with marks hidden, changed boxes drop their
tint and their tag.

**The compare classes stay distinct from the in-play ones.** They are
`sheetsmith-compare-changed` on the box and `sheetsmith-compare-mark` on the tag,
never `IN_PLAY_BOX` or `IN_PLAY_MARK`. `applyDecorations` and the in-play pass
key on the in-play classes, and must keep meaning only a form. The shared
declarations are written once in `:is()` lists, and `pickTagText` picks both
tags. The sheet view's `css-change` re-pick (`sheet-view.ts`) and a Hide marks
toggle both re-pick, since an in-play tag becomes visible there.

### The snapshot's own form tints

A snapshot taken with a form in play has that form's tint in it, as the
snapshot view draws it (owner, 2026-12-10):

- **With marks on, real form tints step aside**, so the tint means only
  "changed". The in-play pass still runs. A rule on
  `.sheetsmith-comparing:not(.sheetsmith-marks-hidden)` removes the in-play fill,
  outline and tag (`IN_PLAY_BOX`, `IN_PLAY_PLACEMENT`, `IN_PLAY_MARKED`,
  `IN_PLAY_MARK`, and `IN_PLAY_LANE`'s reserved lane). The number keeps its
  modified underline, which belongs to the push rather than to the form.
- **Hide marks shows the snapshot's own form tints**, in their own colours with
  their own tags, as the sheet looked that day. A box that is both changed and
  in play shows the form there.
- **Turning marks back on hides them again.** Both are one class flip, with
  no redraw.

### Records

A Record set's `compare` pairs the snapshot's records with now's **by name
heading, duplicates in order** (the first *Maneuver* with the first). The
pairing is a pure helper, `parse/record-pairing.ts`, since it is the `###`
format's reading.

- **Present on both sides, different**: tinted and tagged *Changed* on its own,
  like a card.
- **Present now, absent from the snapshot** (a level 6 or 7 feature, compared
  with a level 5 snapshot): **drawn struck through and muted**, as an added
  component's placeholder is muted (third run). The rule applies to the
  record's name and to its field values, **never a field's label** (*Uses*).
  It names each child of a field except the label, because a strike on the
  field itself is drawn through the label too. Its body prose keeps neither and
  stays as its disclosure is. Its accessible name gains *Not in this snapshot*.
  The meaning of the strike is "not there yet, in the past you are looking at"
  (owner). Muted struck text must measure 4.5:1 against its surface in both
  themes, which the vault check measures. If `--text-muted` does not, the dev
  reports it rather than picking a colour.
- **In the snapshot, deleted since**: **drawn exactly as it was, with a tag
  reading *Now removed* inside its row** (owner, fifth and sixth runs). The tag
  is in the *Now 16* style. It sits inside the record's summary row, centred
  on the row, **immediately before the row's reserved delete slot**: its inline
  end is one normal gap (`--size-2-2`) before the slot's inline start. It is
  never on a bottom edge, and never over the slot, which compare keeps
  (unseen) so the row does not move. It is placed by the row's own grid: an
  absolutely positioned item over every track before the delete control's,
  pulled past the control's leading margin. **The record takes
  no outline**: on a record an outline means "different now", and colour would
  then be the only thing telling a removed record from a changed one. It takes
  no tint and no faint text either. The tag is out of flow, so the row keeps its
  size (the no-layout-change tests cover it). Vault check step 4 asserts it
  meets nothing in the row, with no exception for hidden controls. Record set marks
  the row with `stampCompareRow` (`components/compare-part.ts`). The tag is a
  view-only button like any compare tag: its accessible name is
  *Tough: now removed*, and its press and `title` read *No longer on the
  sheet.* **The tag's name carries the meaning**, so no hidden words join the
  record's name. Forced colors keeps the tag, a word, where it drops a colour.
- **Where the hidden words go** (owner, 2026-12-10): Record set stamps the
  element where a record's name sits with `stampCompareName`
  (`components/compare-part.ts`). The decoration pass appends the visually
  hidden *Not in this snapshot* span inside that element, so it is read with
  the name. **Never on the record's expand
  button**, whose name is its disclosure's.
- **Where a record that exists only now is drawn**: records in the snapshot keep
  the snapshot's order. Each record added since is drawn straight after the
  nearest record before it in the current note that is drawn, or first if there
  is none. Under `groupBy` it lands in its own group, since the merged data
  carries its group field.
- **Struck records never count in a derived number.** The frozen sheet is built
  from the snapshot's data alone. The struck ones join only the data the Record
  set draws (`Comparison.draw`). A struck record's own computed fields evaluate
  through the frozen config from its current values. That is a number the sheet
  never showed, on a record that was not there, and it is accepted because the
  strike says so.
- **A swap reads as one struck record and one tagged *Now removed*** (a feat traded for another).
  This is accepted and said here: pairing a swap needs a record identity beyond
  the name heading, which is a note-format change, out of scope.
- **Hide marks**: records added since are **not drawn at all** (`display: none`),
  a removed record loses its tag, and changed records drop the tint and tag. Turning marks back on
  restores them, with no redraw.
- A Stat block, which stores records the same way, is compared whole in this
  run (Deliberately not doing).

### Added and removed components

- **Added since** (a leaf only; containers are exempt, § What the sheet
  draws): **a placeholder at the component's own grid size**, its placement's
  columns and rows from today's layout, so the sheet's shape is today's (owner,
  2026-12-10). It holds its label and one line, *Added since this snapshot*,
  muted, drawn by the new placeholder branch in `drawInto`. **It wears the same
  dashed outline as a part added since** (`sheetsmith-compare-layout-added`,
  one rule for both), so "added since" reads the same at both levels. The
  component's own draw is not called, since its formulas would read names the
  frozen sheet does not have and draw *?*. Its label is in `--text-muted`. It
  is not tinted and not a marked place, and it is not counted. With **Hide marks** on, its
  placement is `visibility: hidden`, so the grid does not move.
- **Removed since**: listed in the strip (below). It draws nothing, since today's
  layout has no place for it.

### The **Layout changed since** strip

*Superseded in part by `docs/features/snapshot-banner.md`*: the strip is no longer drawn under the banner, and its cap, **+N more** and **Show fewer** are gone; its lines are the Changes list's layout section. The content rules below still hold, as the source.

Under the banner, drawn only where the plan lists something. It holds one line
per entry, in today's grid reading order, and removed entries in the frozen
layout's order after them:

- *Armor class: formula changed* (today's label)
- *Speed: removed* (the frozen label)
- *Spell slots: settings changed, shown as they were* (today's label)
- *Functions changed*, once, where the layout's function library differs
- *Modifier definitions changed*, once, where `modifiers` differs

**It lists only what has nowhere to draw, and changed formulas**: removed
components, formula changes, components whose changed settings compare could
not draw, and the functions and modifier definitions entries. A component
added since and a part added since are drawn dimmed on the sheet, so the strip
does not name them.

**"Settings changed" is detected generically, with no new member**, because
that is the cheapest route that keeps every component's shape out of view
code. For a matched component **that does not declare `compare`**, the plan
compares the frozen config with today's for that id. It sets aside what the
plugin already owns and reads as shared config: `id`, `type`, `label`, `short`,
`position`, `children`, `reset` (§4.1). It also sets aside every formula field,
which is already reported as *formula changed*, read through the component's
own `formulaFields` (`formulaTexts`). What is left is compared as plain JSON
values, deep-equal, key order ignored. Any difference gives one line.

**The copy says only what that can know.** The plan cannot tell a Track row
added from one renamed or an option flipped, so the line reads *<label>:
settings changed, shown as they were*. It never says "rows added". It is
honest for every case it catches. A component with `compare` is left out,
because it draws its own added parts (dimmed). Its other setting changes
draw as they were and go unnamed, which is § Which config a matched component
draws with's rule. A tiny optional member (`unshownParts`) was considered and
refused. It would let the line say "rows added since not shown", but it would
be a sixth optional member whose only reader is one strip line, for four
components that should gain `compare` instead (the BACKLOG row).

A heading reads *Layout changed since this snapshot*. A formula-changed card on
the sheet shows the old number, unmarked. The strip is what says the
difference is the formula's, not the value's.

**Capped at three entries**, with a *+N more* button that expands the rest in
place and becomes *Show fewer*. The button carries `aria-expanded` and is
view-only. At every width the strip is a list (`ul`), and each entry is one
line that wraps.

### The banner

*Superseded in part by `docs/features/snapshot-banner.md`*: the banner is a panel with a chip and the name at the note title's rank, the meta is the date alone, the key and **Hide marks** are gone (**Marked | Clean** in its place), the count is the **Changes** button and its list, and the steppers are named *Previous change* and *Next change*.

**The snapshot view's banner shape** (`SnapshotView.drawBanner`), because that
view already settled how this plugin says "you are looking at the past".

**Four siblings, each a direct child of `contentEl`**, in this order before the
grid, where `renderSheet` draws the trigger bar on a live sheet: the banner
(label and meta), the controls line, the key, and the strip. **The controls
line cannot be inside the banner**: `position: sticky` never leaves its
containing block, so a sticky line inside the banner would scroll away with
it. Made a child of `contentEl`, the view's scroller, it sticks for the whole
sheet.

- The label at a component label's rank (`.sheetsmith-component-label
  .sheetsmith-snapshot-label`), falling back to the file name, on the
  banner's heading line (`.sheetsmith-snapshot-heading`), which on a phone also
  holds **Back to now** (§ Phone width).
- The muted meta line, each part after the first held to its ` · ` as the
  snapshot view holds it: *December 7, 2026, 2:32 PM · Comparing*.
- **The controls line**: **Previous**, the count, **Next**, **Hide marks**, **Back
  to now**, in that order, in the DOM and on screen at every width (owner,
  design judgement 5). The stepper is one group, the count between its two
  chevrons at the line's own gap, and **Hide marks** takes the free room before
  it, so it and **Back to now** sit at the line's end.
  - **The count** reads *9 differences* (*1 difference*, *No differences*) until
    the reader steps. After that it reads *3 of 9*, with the accessible text
    *Difference 3 of 9*, announced politely.
  - **Previous** and **Next**: `clickable-icon` buttons, `chevron-up` and
    `chevron-down`, named *Previous difference* and *Next difference*. Each one
    scrolls the next marked place, in reading order, into view (`block:
    'center'`, no smooth scroll under `prefers-reduced-motion`) and focuses it.
    A marked box takes `tabindex="-1"` for that. Both wrap around at the ends.
    With no marked places both are `aria-disabled`.
  - **A marked place inside something closed is opened first**: a tab that is
    not active, a collapsed Record set group, a closed record disclosure. The
    controlling view-only control is found through `aria-controls`, which the
    tab, the record disclosure and the group toggle all carry, and is clicked. The
    control is looked for inside the sheet's own view, never the document: a
    second sheet on the same layout repeats the region ids.
    So the reader's posture moves exactly as a press would move it.
  - **Hide marks**: a toggle button with `aria-pressed`, text *Hide marks*. The
    text stays the same in both states, and the pressed state is drawn as Obsidian
    draws an active `clickable-icon`/toggle. It flips one class on the view's
    root and redraws nothing. While marks are hidden the count reads *Marks
    hidden*, and **Previous** and **Next** are `aria-disabled`.
  - **Back to now**: a plain button with its words, last in the controls line
    at full width, and at the end of the banner's heading line on a phone
    (owner, 2026-12-10, after the 380px measurement showed the line wrapping).
    **Two buttons, one drawn per width**: `.sheetsmith-compare-back-line` and
    `.sheetsmith-compare-back-banner`, both calling the same leave, each
    `display: none` where the other is drawn, which takes the hidden one out of
    the tab order and the accessibility tree. One node cannot do it: the
    controls line must stay a direct child of `contentEl` for `position:
    sticky`, the heading line is the banner's, and joining them with `display:
    contents` would make the whole view a grid on every sheet. An earlier
    draft refused two buttons on the cost of keeping them in step; that cost is
    one shared `backButton` helper and a test that only one is ever drawn.
- **A one-line key** under the controls, muted, `--font-ui-smaller`: *Tinted:
  different now · Struck: not in this snapshot · Now removed: no longer on
  the sheet*. It is drawn only where the sheet holds that kind of mark, so a compare
  with no records reads *Tinted: different now* alone. It is hidden while marks
  are hidden, as `visibility: hidden` so it keeps its line: under `display: none`
  the sheet below rose by its height, about 24px, the moment the reader
  pressed **Hide marks** (owner, design judgement 3). The struck records are the
  one thing Hide marks takes out of the flow.
- The polite live region, as the snapshot view has it.

*Superseded in part by `docs/features/snapshot-banner.md` § Owner amendment,
2026-12-13*: stuck, the line draws no lower rule; it is a card of its own, the
panel's fill, edges and radius, on a strip of the page's background.

**The controls line is sticky** at the top of `contentEl`, on the view's
background, so **Next** and **Back to now** stay under the reader's hand on a
long sheet. **It sits flush with the scroller's visible top** (sixth run).
Chrome sticks a `top: 0` line inside the scroller's block-start padding,
which is Obsidian's `.workspace-leaf-content .view-content` padding,
`var(--size-4-3)`. That measured 12px low on desktop and phone, with the sheet
showing through above the line. So it takes `top: calc(-1 * var(--size-4-3))`.
It also spans the view's width on its opaque background, with the sheet's width
cap as its inline padding, so nothing shows beside it either. Before any scroll
it sits where it flows, under the banner. **Stuck, it draws a 1px
`--background-modifier-border` rule along its lower edge** (owner, design
judgement 4), so the sheet passing under it has an edge to pass under. The
rule is an inset `box-shadow`, transparent at rest, so sticking changes one
colour and no size: nothing jumps. The view marks the line `is-stuck` on its
scroll when the line's top meets the scroller's visible top after a scroll
(`markStuck`, `compare-chrome.ts`), and again after each draw. The banner, the key and the strip scroll away. The snapshot view's banner is not
sticky because it has nothing to step through.

**The history icon carries the accent while comparing**. The header action
`addAction('history', …)` returns the element. It takes `is-active` and
`color: var(--interactive-accent)`, and its name becomes *Back to now* while
comparing (its `aria-label`, so the app's tooltip says it too). **Pressing it
leaves compare.** **More options** gains **Back to now** at the top of its pane
section while comparing, and keeps **Snapshots**, which opens the window to
switch.

**Esc leaves compare**, through the view's `scope`, registered on entering and
removed on leaving, where focus is in this view. `freezeControls` already lets
Escape through. **An Esc that closes a popover goes no further.** Today
`showPopover`'s Esc handler dismisses without stopping the event
(`ui/popover.ts`, `onKey`), so the same key would also reach the view's scope
and leave compare. **`onKey` gains `event.stopPropagation()`** (and
`preventDefault`) when it dismisses. That is a small change to a shared module
that is right on its own: an Esc spent closing a bubble should do nothing else
anywhere. Compare's handler also checks that no anchored panel is open, as a
backstop.

### Phone width

*Superseded in part by `docs/features/snapshot-banner.md`*: the footer's phone row is **Changes**, **Previous**, **Next** and the two modes as icons, and the count no longer drops to *3/9*. **Back to now** on the heading line stands.

Where the view is narrower than the controls need (a container query on
`contentEl`, at the sheet's narrow regime, `docs/UI.md` §4), the parts that
cannot share one line fold like this:

1. The banner's heading line, one row: the label, truncating with an
   ellipsis, then **Back to now** with its words, at least 44px, at the line's
   end. However long the label, the button stays on the line. Then the meta
   line, date · *Comparing*, wrapping before a dot.
2. **The sticky line**, one row: **Previous**, the count, **Next** and **Hide
   marks**, which goes to the line's end. **Hide marks** becomes an `eye-off`
   icon button, still named *Hide marks*. The count drops to *3/9*, keeping its
   accessible text *Difference 3 of 9*. The order is the DOM's, the same as at
   full width, with no `order` anywhere, so reading order is screen order at
   every width. Every target is 44px with
   `--size-4-2` between them (UI.md §7). **Whether both lines fit at 380px is
   measured in the app, not estimated** (vault check, step 8). If either is
   wider than the room it has, the run stops and goes to the owner.
3. The key, wrapping.
4. The strip, capped at three entries as at any width.

The history icon and **More options → Back to now** are both reachable, since
a phone may not show header actions.

### Read-only, and the save guard

- **The read-only pass is the snapshot view's**: `freezeControls(grid,
  onBlocked, reveal)`, **over the grid element alone**, not `contentEl`. Text fields go `readonly`, other
  controls `disabled` and undimmed, buttons `aria-disabled` except view-only
  ones, and write-only controls `inert` and hidden, keeping their space where
  marked `keep`. **Why only the grid:** the banner, the controls line, the key
  and the strip are compare's own chrome. None of it writes, and frozen whole,
  every one of its buttons would be `aria-disabled`. Marking each view-only
  instead would make the freeze scan, then excuse, controls that were never
  the sheet's. A control added there later would be blocked silently until
  someone remembered the mark. The grid is exactly what the components drew,
  which is what the freeze exists for. The tags drawn inside the grid are
  `markViewOnly`. The sheet view's root takes `sheetsmith-comparing`. The
  undimming rules and the write-only hiding rules in `src/styles/sheet.css`,
  today scoped to `.sheetsmith-view.sheetsmith-snapshot`, are widened to
  `:is(.sheetsmith-snapshot, .sheetsmith-comparing)` rather than copied.
- **A blocked press says why, once per render**: *Comparing with a snapshot, so
  nothing on the sheet changes. Select Back to now to edit.*
- **A read field shows no edit box, focused or not** (owner, the design
  wave's phone shot, where Rations' *Qty* drew as a black box). The freeze
  keeps a text field focusable so a reader can select and copy, and a tap
  focuses it and leaves it hovered. Three rules then drew the edit box: the
  field roster's `:focus` and `:hover` (a border on four sides on
  `--background-primary`, black in the dark theme), Obsidian's
  `input[type=text]:focus` and `:active` ring, and a card's or a pool's accent
  ring and its pill's `:focus-within`. In a snapshot or a compare, a read-only
  grid field under `:hover`, `:focus` or `:active` is held to its rest: a
  transparent fill and border, no shadow. Measured on the harness snapshot,
  that is every grid field's rest, except a Passport value, which keeps its tag
  surface, and a Table cell under a coarse pointer, which keeps its bottom
  rule. A card's and a pool's pill keep their `--background-primary` surface
  and border. `outline` is untouched, because the focus rules' transparent
  outline is the one focus indicator forced colors has. A live sheet keeps
  its edit box.
- **The save guard.** While comparing:
  - `commit` refuses, and `save` returns early;
  - `writePromotedProperties`, the grant bookkeeping (`grantEndEdits`) and
    `repointLayout` do not run;
  - the trigger bar is not drawn (the banner sits where it sits);
  - no `promote` callback is handed to the draw, so no form offers **Save to
    the layout**.
  Every `onChange` handed to a component is a no-op, the freeze's backstop.
- **A change to the character note from outside** (the base class's `onModify`
  → `setViewData`) **redraws the compare against the new now**. It writes
  nothing, and the note's bytes are whatever the outside change wrote.
- **A change to the snapshot note** (Obsidian's link updating, a hand edit)
  redraws the compare. The view registers its own `vault.on('modify')`,
  `on('delete')` and `on('rename')` for the snapshot file with
  `this.registerEvent`, and each handler does nothing unless compare is on
  and the file is the compared one. **BACKLOG's row "The sheet leans on the
  base class's vault event without owning one"**: this follows that row's
  direction and does not deepen it. Events about the snapshot are the view's
  own, explicit and testable. Events about the character still come through the
  base class's `onModify` → `setViewData` path, unchanged, and compare adds no
  new code that leans on it beyond drawing what `setViewData` hands it. The row
  stays as it is. **The snapshot being deleted leaves compare**, saying
  *The snapshot was deleted, so the sheet is back to now.* in the live region and
  in a `Notice`. **The snapshot renamed** keeps the compare, following the
  `TFile`.
- **A layout edit while comparing** (the editor pane's save, which redraws every
  open sheet) **redraws the compare** with the new today's layout.

### Leaving compare

**Back to now**, the history icon, Esc, **More options → Back to now**,
switching the leaf to Markdown, opening another file in the leaf, closing the
leaf and reloading the app all return to now. **Compare is transient and per
open sheet**: it is not in `getState`, so a restored workspace opens on now. A
second leaf on the same character is not in compare. Leaving redraws from the
text the view holds, writes nothing and closes any open popover. Focus
returns to the history icon where the reader left by it, and otherwise to the
view.

### Nothing assumes a level

The label is free text, display only. Matching uses component ids and record
name headings, never the label, so a snapshot labelled *Session 12* or
*Chapter 3* compares exactly as *Level 5* does.

### How a component takes part

One optional §4.1 member and one stamp:

```ts
/** What compare draws and marks for one component (docs/features/snapshot-compare.md). */
interface Comparison<TConfig, TData> {
	/** The config to draw with: the frozen one, plus each part only today's has, empty. */
	drawConfig: TConfig;
	/** The data to draw: `then`, plus anything only `now` has that is drawn struck. */
	draw: TData;
	marks: CompareMark[];
}
interface CompareMark {
	/** The part's key as `stampComparePart` wrote it; null is the whole component. */
	part: string | null;
	/**
	 * changed: a stored value differs. added: a record only now has (struck).
	 * removed: a record only the snapshot has (tagged Now removed). layout-added: a part only
	 * today's config has (dimmed, never counted).
	 */
	kind: 'changed' | 'added' | 'removed' | 'layout-added';
	/** The current value as text, for the tag and the popover; null where there is none to show. */
	now: string | null;
}
// on ComponentDefinition<TConfig, TData>:
compare?(then: TData, now: TData, frozen: TConfig, today: TConfig): Comparison<TConfig, TData>;
```

`then` is read through `frozen` and `now` through `today`. **Implemented in this
run by Card, Card set, Pool, Record set and Table.** A component without it is compared by its section's
text, snapshot against now, after normalising trailing whitespace and line
endings. A difference marks the whole placement with `now: null`. With no
section on either side it is unchanged, and with a section on one side only it
is changed.

**Its place in the declaration order**: directly after `endGrants`, before
`hasBuffer`, in `MEMBER_ORDER` (`components/contract.test.ts`) and in PATTERNS
§3's list alike. It is the data path's last step, data in and data out, like
`endGrants` beside it, and it comes before the declarations that condition
behaviour. The order test gains `compare` at `endGrants + 1`.

`components/compare-part.ts` exports `COMPARE_PART_ATTRIBUTE` with
`stampComparePart(el, part)`, and `COMPARE_NAME_ATTRIBUTE` with
`stampCompareName(el)`, the place a part's or a record's name sits, and
`PUBLISHED_ATTRIBUTE` with `stampPublishedHost`. The parts-added-since merge,
`mergeAddedParts`, is a pure list rule and sits apart in
`components/compare-merge.ts`. Each component spells a part's key once and
uses it for both the mark and the stamp. Card set
stamps each card with its fenced key. Record set stamps each record block with
its position in the data it was handed, each field with `field:<key>`, and
each record's name element. Table stamps each column's cells and header with
`column:<key>`, and each declared row with `row:<label>`, trimmed and
lowercased, since a declared row's `key` is optional and its label is what
names it. The stamp is written on the live sheet too, where nothing reads it.
The registry contract (`components/contract.test.ts`) gains one check: a
component declaring `compare` has a test showing that `compare(x, x)` marks
nothing and that `draw` equals `then` where `now` adds nothing.

`view/compare-decorations.ts` (DOM over a root, no `obsidian`, no component
named) finds each mark's box: by part inside the cell carrying
`COMPONENT_ATTRIBUTE`, or the cell itself. It paints the tint, draws the tags,
applies the struck class, tags a removed record *Now removed*, and returns the ordered list of marked
places the banner steps through. It imports nothing from `obsidian`, like the
other passes, though compare has no outside render (§ No harness compare).

### What it reuses

| Need | Reused |
| --- | --- |
| Drawing the grid | `drawSheetGrid` (`view/sheet-draw.ts`), `buildSheet` (`formula/sheet.ts`), `walkLayout`, `renderGrid` (`view/grid-cells.ts`), `readComponents` |
| Reading the snapshot | `readSnapshot`, `readSnapshotFields`, `snapshotNote` (`parse/snapshot.ts`); `parseLayout`; `snapshotsOf`, `snapshotCharacter` (`snapshot-scan.ts`); `readableTime` (`snapshot-time.ts`) |
| Read-only | `freezeControls` (`view/freeze-controls.ts`), `markViewOnly` / `VIEW_ONLY_ATTRIBUTE`, `markWriteOnly`; the undim and write-only rules in `src/styles/sheet.css` |
| The tint and tag | `.sheetsmith-in-play`'s fill, outline, forced-colors and contrast-more rules and `--sheetsmith-tint`, `--sheetsmith-in-play-mark-room`; the tag's geometry (`.sheetsmith-in-play-mark`); `TINT_ATTRIBUTE` set to `accent`. Shared declarations go in `:is()` selector lists, never copies. The compare classes stay distinct (§ The marks). `pickTagText` picks both, on `css-change` and on a Hide marks toggle |
| The popover | `showPopover` / `closePopover` (`ui/popover.ts`), with its Esc made to stop (§ The banner) |
| The banner | `SnapshotView.drawBanner`'s structure and classes (`.sheetsmith-snapshot-banner`, `-label`, `-meta`, `-meta-part`); factored into a shared builder rather than copied, since there are now two callers |
| The window | `SnapshotsModal` (`snapshot-modal.ts`): rows, month groups, delete, the in-place error pattern of its entry |
| Posture | **A `ReaderPosture` of compare's own** (`view/reader-posture.ts`), made on entering and dropped on leaving, so tabs and disclosures opened while comparing stay open across a compare redraw. **Not the sheet's**: record posture is a `Set<number>` of positions, and struck records inserted into the drawn data shift those positions. A shared posture would open the wrong records on both sides of **Back to now**. The sheet's posture is untouched by compare |
| The session | `SheetCompare` (`view/compare-session.ts`): entering and leaving, the draw, stepping, Hide marks, Esc, the compared snapshot's file events and the stuck line's scroll, moved out of `view/sheet-view.ts` (`docs/PATTERNS.md` §8). The view keeps the save and commit guards, the render branch that hands it the note and today's layout, and the `history` action, and registers the session's listeners through its own `registerEvent` and `registerDomEvent`, so unloading it removes them |
| Icons | `history`, `chevron-up`, `chevron-down`, `eye-off`, `external-link` |

It adds no new gesture. Every press is a button, a menu item or a key, and the
popover is the existing door.

### Error states

- **The snapshot cannot be compared** (no frozen layout, or a frozen layout that
  does not parse): refused in the window, in place (§ Entering compare).
- **The compared snapshot becomes unreadable while comparing** (an edit takes
  its frozen layout away or breaks it): the sheet leaves compare, as for a
  deletion, and says the window's refusal followed by *The sheet is back to
  now.*, in the view's live region and a notice. For example: *This snapshot
  holds no copy of its layout, so it cannot be compared. The sheet is back to
  now.*
- **A component whose snapshot section it cannot read**: its own error in its
  own cell, exactly as the snapshot view draws it, and it is not compared.
- **A component whose now section it cannot read**: it draws the snapshot's
  value, unmarked, and the strip gains *<label>: cannot be compared now*.
- **Today's layout missing or not parsing**: the sheet shows its ordinary
  missing-layout or error message, and compare is not offered. The window's
  rows open the snapshot note instead, as from a snapshot view.
- **No differences**: the banner reads *No differences*, the key is not drawn,
  and **Previous** and **Next** are `aria-disabled`. The sheet is the snapshot's,
  read-only, all the same.
- **The character link of the snapshot does not resolve back**: not possible
  here, since compare is entered from that character's own window.

### No harness compare

**Compare is not built into the harness copy of the draw** (`standalone/draw.ts`)
(owner, 2026-12-10). That copy is already a second draw, recorded in
BACKLOG. Teaching it compare would add a third set of compare decisions to keep
in step, for a surface that only exists in the real app's `SheetView`. Compare
has **no outside-render shots**. The design review works from the real-app
shots `vault:check` takes, as the snapshots window's did. The harness copy and
its BACKLOG row stay as they are.

### Mobile

Every door has a finger route: a window row, **More options → Snapshots**,
**More options → Back to now**, the banner's buttons at 44px. Nothing is
hover-only: the tag's `title` is extra, and its press opens the popover. A
derived card's press opens it too. The freeze handles `pointerdown` and
`click`, which is what a tap raises.

## Config fields

None. Compare is not a component, and no layout key is added.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

- **Nothing is written.** Not the character note, not the snapshot note, not the
  layout, not `data.json`. Compare state lives in the open `SheetView` only.
- **No format changes.** §3.1 (character) and §3.3 (snapshot) are unchanged.
  Compare reads the snapshot's body and frozen layout exactly as the snapshot
  view does.
- **Constraint 3** holds trivially: nothing serialises. A test proves the
  character note byte-identical across enter, a blocked edit, Hide marks, Next,
  an external modify and leave. The vault check proves it by hash.
- **Constraint 4** holds: no section of either note is touched. A section the
  snapshot holds for a component removed since is named in the strip and stays
  in the snapshot note.
- **Section-text fallback**: two sections are equal where their bodies are equal
  after `\r\n` → `\n` and trailing whitespace is stripped per line and at the
  end. This is a read-only comparison and decides only whether a mark is drawn.

## Acceptance criteria

**The model** (vitest, `view/compare-plan.test.ts`):

- [x] A component with the same id and type in both layouts is matched, drawn
      with the frozen config at today's position and label, and fed the
      snapshot section read under the frozen label.
- [x] A component renamed since (same id, new label) is matched, and its
      snapshot section is found under the old label.
- [x] A component whose id is new is *added*. One whose id is gone is
      *removed*. One whose id matches with another type is both.
- [x] A matched component whose formula text differs lists *formula changed*.
      A changed `functions` and a changed `modifiers` list one entry each.
- [x] A derived number drawn in compare equals the snapshot view's number for
      the same snapshot, including under a formula changed since (the frozen
      formula's value, never today's over old values).
- [x] Matching never reads `sheet-snapshot-label`: the same snapshot under the
      label *Session 12* yields the identical plan.
- [x] The plan returns a rebuilt tree: a matched child inside a Tab set is drawn
      with its substituted config (`renderGrid` finds it through
      `config.children`), and today's parsed layout is unchanged afterwards.
- [x] A container new since is not *added*: it draws normally, with its
      matched children compared inside it.
- [x] `drawInto`'s placeholder branch (`view/grid-cells.test.ts`) draws the label
      and *Added since this snapshot*, stamps `COMPONENT_ATTRIBUTE`, takes its
      placement's columns and rows from today's layout, carries
      `sheetsmith-compare-layout-added` (the class a part added since carries),
      and never calls the component's `render`.
- [x] **Settings changed**: a matched component without `compare` whose
      config differs only in a non-formula key outside the shared keys (a Track
      gaining a row) gives *<label>: settings changed, shown as they were*. A
      difference only in `label`, `position`, `children`, `reset` or a formula
      field gives no such line. A component with `compare` never gives it. The
      plan reads no component's config key by name.

**The members** (each component's own test file):

- [x] `compare(x, x, c, c)` marks nothing, `draw` equals `then` and
      `drawConfig` equals `c`, for Card, Card set, Pool, Record set and
      Table. The contract test runs this for every component declaring
      `compare`.
- [x] `MEMBER_ORDER` holds `compare` at `endGrants + 1`, and PATTERNS §3's list
      matches.
- [x] **Parts added since**: Card set merges a card only today's config has
      into `drawConfig` at today's position, with its formula removed, and marks
      it `layout-added`. Record set does the same for a field, and Table for a
      column and for a declared row. None of them is marked `changed`.
- [x] Card set marks only the cards whose stored value differs, keyed by fenced
      key. A derived entry is never marked.
- [x] Pool gives *Now 52* where only the current differs, and `now: null` where
      the temporary points differ too.
- [x] Record set (`parse/record-pairing.test.ts` and `record-set.test.ts`) pairs
      by name heading and pairs duplicates in order. A record only in now is
      `added` and placed after its nearest drawn predecessor, or first if
      there is none. A record only in the snapshot is `removed`. A renamed
      record is one of each.
- [x] A component with no `compare` is marked whole when its section text
      differs. It is unmarked when the sections differ only in trailing
      whitespace or line endings.
- [x] A derived value aggregating a Record set (`sum`/`count` over it) uses the
      snapshot's records alone: a struck record changes no number.

**The view** (vitest, `view/snapshot-compare.test.ts`, on the stub):

- [x] A window row on a sheet enters compare. The `external-link` row action
      opens the note in a new tab. A window opened from a snapshot view still
      opens the snapshot.
- [x] An unreadable snapshot is refused in the window, under its row, and the
      window stays open.
- [x] While comparing: every text field is `readonly`, every other control
      `disabled` or `aria-disabled`, except tags, tabs, disclosures, group
      toggles, the strip's *+N more* and the banner's controls. Write-only
      controls are `inert`. No trigger bar is drawn.
- [x] Typing, Enter, a stepper press, a ring press, paste and blur leave
      `requestSave` uncalled. `save()` called directly writes nothing. The note
      text is byte-identical after leaving.
- [x] `writePromotedProperties` is not called while comparing, and a layout
      with promoted fields leaves the frontmatter as it was.
- [x] An external `modify` of the character redraws the compare against the
      new text (the tag reads the new value) and writes nothing.
- [x] Deleting the snapshot leaves compare and says so. Renaming it keeps the
      compare.
- [x] A layout save while comparing redraws the compare.
- [x] Back to now, the history icon, Esc (with no popover open), switching to
      Markdown and opening another file each leave compare. `getState` carries
      no compare.
- [x] Esc with a popover open closes the popover only, and compare stays.
      `ui/popover.test.ts`: the popover's Esc stops propagation, so a
      listener on an ancestor does not see it.
- [x] Compare's posture is its own: a record opened while comparing is closed
      after **Back to now**, and the records the sheet had open before
      entering are open again, with none shifted by a struck record.
- [x] Only the grid is frozen: the banner's controls, the key and the strip's
      *+N more* carry no `aria-disabled`, and every one answers a press.
- [x] The view's snapshot `modify`, `delete` and `rename` handlers are
      registered with `registerEvent`, and do nothing when compare is off or the
      file is another one.
- [x] The history icon carries `is-active` and the name *Back to now* while
      comparing, and loses both on leaving.

**The marks** (vitest, `view/compare-decorations.test.ts`, DOM only):

- [x] A changed Card takes the compare box class, `TINT_ATTRIBUTE="accent"` and
      one tag reading *Now 7*. A value over 8 characters reads *Changed*.
- [x] One level change on a sheet with ten derived numbers marks exactly one
      box: the Level card.
- [x] A derived card is unmarked, and a press on its number opens the popover
      *Now: 16* without the read-only sentence. `card-face.ts` stamps every
      derived number it draws through `stampPublishedHost`, never with
      `NAME_ATTRIBUTE`. `freezeControls`' `reveal` is asked before the press is
      cancelled, and answering `true` keeps the read-only sentence unsaid
      (`view/freeze-controls.test.ts`).
- [x] A tag's press, Enter and Space open *Now: 7*. Its accessible name is
      *Level: now 7*. Its `title` matches.
- [x] Struck records carry the struck class and the hidden text *Not in this
      snapshot*, and their name and field values are muted. The hidden span
      sits inside the element Record set stamped with `stampCompareName`, never
      inside the record's expand button. A record removed since carries
      `sheetsmith-compare-removed`, no tint, no hidden words, and a tag reading
      *Now removed* named *Tough: now removed*, whose press opens *No longer on
      the sheet.*
- [x] **No compare mark changes layout.** No rule whose subject is a marked
      box sets a border, padding or margin width (`styles.test.ts`), and under
      the real stylesheet a changed, struck or removed record has the box edges
      an unmarked one has (`view/compare-decorations.test.ts`).
- [x] A `layout-added` part takes `sheetsmith-compare-layout-added`, carries the
      hidden *Added since this snapshot* at its name, is not in the places list,
      is not named in the strip, and is `visibility: hidden` under Hide marks.
- [x] **Form tints step aside**: on a snapshot with a form in play, with marks
      on, the in-play classes are present but the box shows no in-play fill,
      outline or tag. Hide marks shows them in the form's colour with its tag,
      and turning marks back on hides them again, with no redraw.
- [x] The compare classes are never the in-play ones. `pickTagText` picks
      compare tags, and runs on `css-change` and on each Hide marks toggle.
- [x] The places list is in reading order and counts a Card set card once
      however many values changed. It counts every changed box, struck record and
      record removed since, and no added component.
- [x] Next on a place in an inactive tab activates that tab, and on a record in
      a collapsed group expands it, then focuses the place. Both wrap.
- [x] Hide marks: struck records are `display: none`, a removed record loses
      its tag like every other, tags and tints are gone, an added
      component's placement is `visibility: hidden`. Off restores every one
      without a redraw. The key is `visibility: hidden` too, so the Level
      card's and the strip heading's tops are the same, within 1px, before
      Hide marks, under it, and after it is off; a styles test holds that only
      the struck records use `display: none`.
- [x] The strip shows three entries and *+2 more*, which expands to five and
      reads *Show fewer*.

**Appearance** (the real app, through vault:check; compare has no
outside-render shots, § No harness compare):

- [x] Muted struck record text measures at least 4.5:1 in both themes. A tag's text
      measures at least 4.5:1 on its fill (`pickTagText` holds it, as for a form).
- [x] At 380px under the app's mobile emulation (vault check, step 8), the
      measured controls line fits its room: `scrollWidth` ≤ `clientWidth`, one
      row, every target at least 44px. The banner's heading line is one row,
      with a long label truncated by an ellipsis and **Back to now**'s inline
      end inside the content box, at least 44px, and only one **Back to now**
      drawn. Both lines' numbers are logged. Not fitting stops the run for the
      owner.
- [x] The controls line is a direct child of `contentEl`. After the element
      that really scrolls is scrolled to the sheet's foot, on desktop and at
      380px, the line's top equals that scroller's visible top and nothing
      covers it. The scroller is found at run time, not assumed: the nearest
      ancestor whose `overflow-y` scrolls and whose content is taller than it.
      It is logged with the line's sticky container, the nearest ancestor that
      clips. A unit test on the line's place in the page does not prove this.
- [x] Stuck at the sheet's foot, the line's lower edge is a 1px
      `--background-modifier-border` rule (an inset shadow); at the scroll's
      top it has none, and the line is the same height in both.
- [x] At full width, **Previous**, the count and **Next** are one group: each
      gap between them is at most the line's `column-gap` plus 1px, and the
      line's reading order is its screen order. A unit test holds the DOM
      order, a styles test that nothing sets `order`.
- [x] Shot `compare-phone-heading`, at the scroll's top under the mobile
      emulation, frames the banner's heading line clear of the app's header,
      with the truncated label and **Back to now** inside the clip.
- [x] At 380px, after a press on Rations' *Qty* leaves it focused and hovered,
      every read-only grid field paints its fill, shadow and drawn borders as
      it did unfocused. A styles test holds the rule's declarations, its
      frozen scope and its weight over every field's own hover and focus rule
      and the app's.
- [x] In forced colors a changed box keeps its `Highlight` outline, a struck
      record its line-through, and a removed record its *Now removed* tag.

**Vault check** (`npm run vault:check -- snapshot-compare`), on the fixture
below, every shot from the real app:

- [x] All checks below pass, and the runner's hashes prove every file back
      byte-identical.

**Gates:** `npm test`, `npm run lint`, `npm run build`, `npm run docs:build`,
`npm run docs:shot`.

### The vault fixture

The throwaway vault (`SHEETSMITH_TEST_VAULT`). The check derives every path from
one `NAME` constant, `Mira`.

- **`Sheetsmith layouts/Compare variations.sheetsmith`**, today's layout,
  twelve columns:
  - Card `level`, *Level*, stored.
  - Card set `abilities`, *Abilities*: `STR`, `DEX`, `CON`, `WIS`, stored.
    `WIS` is **a part added since**.
  - Card `prof`, *Proficiency bonus*: derived `2 + floor((level - 1) / 4)`.
  - Card set `saves`, *Saving throws*: `STR`, `DEX`, `CON`, storing a
    training value each (STR 0, DEX 0, CON 1, the same in Mira and in both
    snapshots), derived `value * prof + level`. These are deliberately
    level-fed, so one level change moves every one of them, the Pathfinder
    shape. **Not `floor((abilities.<KEY> - 10) / 2) + prof + level`**, which
    this list first said: a Card set's `derived` formula sees only its own
    entry's `value`, so it cannot name `abilities.<KEY>` per key. Stored
    training values that never differ keep every save unmarked and level-fed,
    and the DEX save still publishes a derived number for step 2's press.
  - Card `armour_class`, *Armor class*: derived `12 + floor((abilities.DEX - 10) / 2)`.
  - Card `initiative`, *Initiative*: derived `floor((abilities.DEX - 10) / 2) + level + mod.self`.
  - Stat block `shapes`, *Forms*, `exclusive`, one record *Bear* whose change
    is `initiative += 2`, with `tint: green`, so a form in play can be told
    from the compare accent.
  - Pool `hp`, *Hit points*: max `level * 8 + floor((abilities.CON - 10) / 2) * level`.
  - Card `inspiration`, *Inspiration*: stored. **Added since.**
  - Tab set `book`, two tabs: *Gear*, holding a Table `inventory`, *Inventory*
    (columns `Qty` number and `Weight` number, `openRows`). And *Features*,
    holding a Record set `features`, *Class features*, with a `Uses` number
    field.
  - Rich text `notes`, *Notes*.
  - Track `slots`, *Spell slots*, with rows *1st*, *2nd* and *3rd*. *3rd* is
    **a row added since**.
  - `functions`: `mod(x) = floor((x - 10) / 2)`. The frozen copy below spells
    it `floor(x / 2) - 5`, which gives the same numbers but differs as text.
- **`Characters/Mira.md`**, `sheet-layout: Compare variations`, now: Level 7,
  STR 10 DEX 16 CON 14 WIS 12, Hit points 52, Inspiration 1, no form in play. Spell slots: 1st 4, 2nd 3, 3rd 2. Inventory: Rope 2, Rations
  5. Features in this order: *Second wind* (body edited since), *Action surge*,
  *Extra attack*, *Maneuver*, *Maneuver*, *Indomitable*. Notes holds
  `[[Sunblade]]`.
- **`Sheetsmith snapshots/Mira/Mira - Level 5.md`**: `sheet-snapshot:
  "[[Mira]]"`, label *Level 5*, taken 2026-11-20T19:00. Its body: Level 5, STR 10
  DEX 14 CON 14 (no WIS), Hit points 30, *Bear* in play. Spell slots: 1st 4, 2nd 2. Inventory: Rope 1, Rations 5. Features: *Second
  wind* (old body), *Action surge*, *Extra attack*, *Tough*, *Maneuver*. Its *Notes* section holds a Card's
  fence (`value: Buy rope`), since its Notes was a Card. **Its frozen layout** is today's with these differences: no
  `inspiration`; `abilities` without `WIS`; `slots` with rows *1st* and *2nd* only; a Card `speed`, *Speed*, stored, which is *removed since*;
  `armour_class` derived `10 + floor((abilities.DEX - 10) / 2)`, *formula
  changed*; and `notes` of type Card rather than Rich text, so *removed + added*
  under one id. Its `functions` spell `mod(x)` as above, so the strip has a fourth entry and shows its cap. Expected: marked Level (*Now 7*), Abilities DEX (*Now 16*), Hit
  points (*Now 52*), Forms (*Changed*: the form is no longer in play), Spell
  slots (*Changed*), Inventory
  (*Changed*), Second wind (*Changed*), struck *Indomitable* and the second
  *Maneuver*, and *Tough* tagged *Now removed*: **10 differences**. Abilities WIS is drawn empty
  and dimmed, not counted and not in the strip. Unmarked old numbers:
  Proficiency bonus 3, every save, Armor class 12 (the old formula), Initiative
  9 (with Bear's +2). Its green in-play tint is hidden while marks show. The strip reads *Armor class: formula changed*,
  *Spell slots: settings changed, shown as they were*, *Speed: removed*, and
  *+2 more*, which expands to *Notes: removed* and *Functions changed*. Inspiration and Notes are drawn as added since.
- **`Sheetsmith snapshots/Mira/Mira - Session 12.md`**: label *Session 12*,
  taken under today's layout with Mira's current body: **No differences**.
- `Sunblade.md` at the vault root already exists. It is not recreated.

The fixture files are written by hand into the throwaway vault once. A clone
rebuilds them from this list. The check only reads them and puts back what it
changes.

### What to press

Each check stands alone: the runner restores the vault after every check, as
`character-snapshots` does. Preconditions: `document.hidden` is false, and the
window holds one Sheetsmith stylesheet.

1. Open `Mira`. Press the `history` action. The window lists *Session 12* and
   *Level 5*. Press *Level 5*: the window closes, and the banner reads *Level 5*
   over *November 20, 2026, 7:00 PM · Comparing* and *10 differences*. The
   history icon is accent and named *Back to now*. Level reads 5 with tag *Now 7*.
   *Forms* and *Inventory*, each marked whole, carry the outline on their own
   frame (the Stat block's placed box, the open Table's box), never on the
   label strip, and each tag straddles its frame's bottom edge, both logged.
   **Shots `compare-whole-marks-forms`, `compare-whole-marks-inventory`**, each
   framed to the whole frame and its tag, and asserted to hold the tag. Then,
   on desktop, the sheet's real scroller (found at run time, logged with the
   line's sticky container) is scrolled to its foot, and the controls line's
   top equals the scroller's visible top, uncovered, with a 1px
   `--background-modifier-border` rule along its lower edge that it lacked at
   the top, and the same height. Step 8 does the same at 380px. The desktop
   reading runs in a viewport fixed at 700px tall (window width kept, set by
   `Emulation.setDeviceMetricsOverride` and cleared in a `finally`), and both
   readings first check the scroller's overflow passes the line's offset from
   its visible top by 16px, failing "not enough room to scroll" otherwise
   (vault run 8: a taller window left 33px). Before that,
   **Previous**, the count and **Next** are measured as one group: each gap at
   most the line's `column-gap` plus 1px, and reading order is screen order.
   **Shot `compare-light`, `compare-dark`** (body theme class swapped, as
   `character-snapshots.mjs` does).
2. **Level change, many derived numbers**: the saves, Proficiency bonus and
   Initiative read their Level 5 numbers with no tint and no tag. Press the
   *Saving throws* DEX card: the popover reads *Now: <its current value>*.
   Press Esc: the popover closes and the sheet is still comparing. Initiative
   reads 9 with no tint and no tag. **Shot `compare-derived`.**
3. **Layout changed since**: Armor class reads 12, unmarked. Spell slots draws
   two rows, *1st* and *2nd*, as they were, with no *3rd*. The strip shows three
   entries, including *Spell slots: settings changed, shown as they were*, and
   *+2 more*. Press it: five, *Show fewer*. Inspiration and
   Notes read *Added since this snapshot*, each at its placement's size with the
   dashed outline. The Abilities strip has a
   fourth card, *WIS*, empty and dimmed, and the strip does not name it.
   **Shot `compare-layout`.**
4. **Records**: press **Next** until the Features tab opens by itself, which
   is the sixth press (Level, Abilities DEX, Hit points, Forms, Inventory, then
   *Second wind*). The focused place is a record on the runner's own sheet,
   *Second wind*, and *Indomitable* and the second *Maneuver* are
   struck, with accessible names ending *Not in this snapshot*. *Tough* is
   drawn as it was, with no outline and no hidden words, and tagged *Now
   removed* inside its row: the tag lies within the row, centred on it, with its
   inline end one column gap before the row's delete slot (within 1px). It meets
   nothing in the row: no field value, not the name, and no control, the
   unseen delete slot included (rects logged). The tag is
   named *Tough: now removed*. *Second wind* is tagged
   *Changed*, and no other record is tagged. Every record has the same
   border, padding and margin, logged. In each theme the muted struck name
   measures at least 4.5:1, and *Second wind*'s and *Tough*'s tags at least
   4.5:1 on their fill, all six numbers logged. **Shots `compare-records` and
   `compare-records-foot`**: the Record set's placed box scrolls its seven
   records inside the Book's three rows, so it is shot at its top and again
   scrolled to its foot. Each record must be whole in one of the two, and both
   tags in one. Every shot here is framed by `drive.frameShot`: the frame and
   what hangs off it, scrolled into the real scroller's visible area, with the
   status bar hidden for the capture.
   Then **tags and forced colors**: Level's tag measures at least 4.5:1 on its
   fill in each theme. Under `Emulation.setEmulatedMedia` with `forced-colors:
   active` (cleared in a `finally`), Level's changed box keeps an outline whose
   computed colour equals a throwaway reference element's `Highlight` (both
   logged, no colour spelt), a
   struck record's name its line-through, and *Tough* its *Now removed* tag,
   read off computed styles and logged. **Shot
   `compare-forced-colors`.**
5. **Hide marks** on: *Indomitable* and the second *Maneuver* are gone, *Tough*
   loses its tag, there is no compare tint and no compare tag, *WIS* is
   hidden with its space kept, and the count reads *Marks hidden*. The key
   is hidden with its line kept: the Level card's and the strip heading's
   tops are where they were before, within 1px, and again after Off. **The
   snapshot's form tint shows**: Initiative is tinted green, with the tag
   *Bear*. **Shot `compare-marks-hidden`.** Off: the compare marks are back and
   Initiative's green tint and tag are gone again. **Shot
   `compare-marks-shown`.**
6. **Read-only**: click Level, type *9*, Enter. Level still reads 5 and the live
   region says the compare sentence. The Hit points steppers are hidden in an
   `inert` ancestor. There is no trigger bar. The note's bytes are unchanged
   after `settle`.
7. **External change**: the check writes Mira's Level as 8 through
   `vault.modify`. The compare redraws with Level tagged *Now 8*. After `settle`
   the note's bytes are exactly what the check wrote.
8. **Phone width, measured under Obsidian's mobile emulation.** The check
   drives the app as every check does, through raw CDP over the CLI's `dev:cdp`
   (`ctx.send`, `ctx.evaluate`, `vault-check/drive.mjs`). It does three things:
   - `ctx.evaluate('app.emulateMobile(true)')` puts the app in its mobile
     layout. **That reloads the app**, and while it reloads the CLI's
     `dev:cdp` is not registered. The check polls until `dev:cdp` answers
     again, with the reload seen, the workspace ready and Sheetsmith loaded,
     within 45 seconds, or fails saying what it last saw. It then reopens Mira
     and re-enters compare.
   - `ctx.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 800,
     deviceScaleFactor: 3, mobile: true })` gives a 380px viewport.
   - Afterwards it calls `Emulation.clearDeviceMetricsOverride` and
     `app.emulateMobile(false)` whether the measurement passed or threw, and
     waits for `dev:cdp` the same way before the step ends, so the next step
     starts on a running app.
   Before switching, it writes a long label into `Mira - Level 5`'s
   `sheet-snapshot-label` (*Level 5, the night before the siege of the old
   mill, after a long rest at the inn*), so the heading line has to truncate.
   The file is a fixture, so the runner restores its bytes after the check. It
   then **measures both lines**: the controls line's `scrollWidth` against its
   `clientWidth`, one row, every target at least 44px; and the heading line,
   one row, the label truncated with an ellipsis, **Back to now**'s inline end
   inside the line's content box, at least 44px, and one **Back to now** drawn.
   It logs both, *controls line 312px in 356px of room* and *label line …
   Back to now ends at 368, the content box at 368* for example. **If either
   line overflows or wraps, the check fails and the run stops for the
   owner.** Read every read-only grid field's fill, shadow and drawn borders,
   press Rations' *Qty* (it reads *5*, read-only, and the press leaves it
   focused and hovered, as a tap does), and read them again: none changed.
   Scroll the real scroller to the sheet's foot, as step 1 does on
   desktop: the line's top is the scroller's visible top, uncovered, logged
   with the scroller, the sticky container and the ancestor chain, and its
   lower edge is the 1px border rule it lacked at the top. **Shot
   `compare-phone`.** Then scroll back to the top and **shoot
   `compare-phone-heading`**, the heading line framed clear of the app's
   header, with the truncated label and **Back to now** inside the clip. If `emulateMobile` is not reachable on the installed app,
   the step fails. **No 380px viewport alone** (owner, 2026-12-10): it does not
   apply Obsidian's mobile styles, so it measures a line no phone draws.
9. **Leaving with the note byte-identical**: hash `Characters/Mira.md` before
   entering. Enter compare, press **Next** twice, toggle Hide marks twice, then
   **Back to now**. Level reads 7, the history icon is plain, and the hash is
   equal. Repeat, leaving by Esc and then by the history icon. **Shot
   `compare-left`**, and the log line *hash before = hash after*.
10. **No differences**: compare with *Session 12*. It reads *No differences*,
    and **Previous** and **Next** are disabled.
11. **Secondary action and the snapshot's own window**: the row's
    `external-link` opens `Mira - Level 5` in a new tab, in the snapshot view.
    There, **More options → Snapshots** lists both, and a row opens a snapshot,
    not a compare.
12. **Snapshot deleted while comparing**: delete `Mira - Level 5` through
    `fileManager.trashFile`. The sheet is back to now, with the notice. The
    runner restores the file.
13. **Layout edit while comparing**: the check renames *Inventory* to *Pack* in
    today's layout through the layout editor's save. The compare redraws, and
    the Table's label reads *Pack*.
14. **A live form tag on a Pool**: Hit points' `max` reads no modifier in
    the fixture, so the check first appends `+ mod.self` to it in today's
    layout, then writes Mira's note so *Bear* is in play with a typed
    `hp.max += 10`. It confirms Forms reads *Bear*, then the ceiling's modified
    mark, then the tag, failing on whichever did not hold. On the live sheet, Hit points'
    tag is the Pool's child at its top inline-start corner (within 12px of
    each edge), over no stepper, with every rect logged. Measured at the
    desktop Pool's drawn width, and at 380px under mobile emulation unless
    the desktop Pool is already 300px or narrower. A label overlap is logged,
    not failed (`docs/BACKLOG.md` § UI). The runner restores both files.

## Commit boundaries

**One fix to shared code comes first**, as a `fix:` commit of its own, as the
snapshots feature did. It is right without compare.

A. `fix: Stop the Escape that closes a popover`. `ui/popover.ts`'s `onKey`
   stops propagation, and cancels the default, when it dismisses, with its test
   in `ui/popover.test.ts`.

1. `refactor: Share the snapshot banner between two views`. This pulls
   `SnapshotView.drawBanner`'s label and meta line into a builder both views
   call. No behaviour change.
2. `feat: Let a pass open a popover through the read-only freeze`. It adds
   `freezeControls`' `reveal`, and `stampPublishedHost` in
   `components/compare-part.ts`, called from `card-face.ts`, with tests. Nothing calls `reveal` yet.
3. `feat: Pair a snapshot's components and records with now's`. It adds
   `view/compare-plan.ts`, `parse/record-pairing.ts`, the `compare` member in
   `types.ts` (with `drawConfig` and `layout-added`), `components/compare-part.ts`
   (part and name stamps), `components/compare-merge.ts`, `compare` on Card, Card set, Pool, Record set
   and Table, including the parts-added-since merge, their stamps, the
   section-text fallback, the generic "settings changed" detection,
   `MEMBER_ORDER` and the contract test's check, the
   PATTERNS §3 order line, and their tests. SPEC §4.1's member entry is `/land-it`'s.
4. `feat: Compare a snapshot with the sheet`. It adds the sheet view's compare
   state and its own `ReaderPosture`, the plan's rebuilt tree,
   `drawSheetGrid`'s compute/draw split, `drawInto`'s placeholder branch in
   `view/grid-cells.ts`, the freeze over the grid alone, the save guard, the
   snapshot file's own vault events, `view/compare-decorations.ts` (with the
   record name marker's hidden text and `pickTagText` over compare tags), the
   banner and the four siblings, the strip, the sticky line,
   the phone fold, the history icon state, Esc, **More options → Back to now**,
   the window's row change and secondary action and its in-place refusal, the
   styles in `src/styles/` (the widened undim and write-only scopes, the compare
   tint and tag through the in-play rules, the form tints' step-aside rule,
   struck, added, layout-added, the tag anchor), the `en.ts`
   strings, and the view and decoration tests.
5. `test: Check compare in the vault`. It adds
   `vault-check/checks/snapshot-compare.mjs` with its shots. No harness change
   (§ No harness compare).
6. `docs: Explain comparing a snapshot in the guide`. It adds a *Compare with
   now* section in `site/guide/snapshots.md`, its `docs:shot`, the README's
   snapshot paragraph, and the UI.md §9 row for the compare mark.

Applied once by `/land-it` when the owner says the work is settled, not as the
work goes (`CLAUDE.md` § When to commit). SPEC §4.1 (the `compare` member),
§8 (a compare bullet after the snapshot view's) and §13's `Resolved:` entry
are `/land-it`'s.

## Deliberately not doing

- **Restore.** It stays a §13 entry of its own. Compare writes nothing, and its
  id matching is now the precedent a restore would reuse.
- **Comparing two snapshots.** Deferred, in §13. Compare is with now only.
- **A banner snapshot switcher.** Deferred by the owner to its own route, since
  specified in `docs/features/snapshot-switcher.md`.
- **Table row marks.** A Table is marked whole when any cell differs. A row is
  identified by its position, so an inserted row would mark every row under it
  as changed. Open in §13.
- **Pairing a swap.** A feat traded for another reads as one struck record
  and one tagged *Now removed*. Pairing needs a record identity beyond the name heading, which
  is a note-format change.
- **Marking derived values.** A derived number shows the snapshot's value,
  unmarked, by the settled answer. Only a card face's derived number opens a
  popover. A Pool's ceiling, a Track's run and a Table's formula column open
  nothing in compare.
- **Any note-format change.** §3.1 and §3.3 are untouched.
- **Per-record marks on a Stat block, per-stat marks on a Roster, per-part marks
  on a Passport.** Each is compared whole. Each can gain `compare` later
  without touching anything else.
- **Showing a removed component's old value.** The strip names it. The snapshot
  note, opened from the window, shows it.
- **Arithmetic accounts while comparing.** The `info` doors and every anchored
  panel stay blocked, as in the snapshot view.
- **Drawing parts added since inside a component with no `compare`.** A Track
  row, a Roster stat, a Stat block zone or a Passport part added since is not
  drawn while comparing, since that component draws its frozen config whole.
  The strip names the component (*settings changed, shown as they were*), so
  the gap is not silent. Giving the four `compare` is a BACKLOG row.
- **Compare in the harness** (`standalone/draw.ts`). The copy and its BACKLOG
  row stay as they are, and the design review uses the vault:check shots.
- **Showing a form tint and a compare mark at once.** While marks show, form
  tints step aside. Hide marks shows the forms.
- **Direction colours.** No green for up and no red for down.
- **Compare from a markdown view of a character**, and compare surviving a
  reload. Compare is transient and per open sheet.
- **A command for compare.** The window is the door. **Show snapshots** already
  opens it.

### The smallest version, item by item

What the design above could lose while still delivering compare-with-now:

1. The `compare` member and `compare-part` stamps. Every component is marked
   whole by section text, so one changed DEX tints the whole Abilities strip,
   and Record set records are not marked one by one. Struck and removed records
   still need Record set's pairing, so that half stays.
2. *Now 7*, the tag's popover and the derived-card popover, with
   `stampPublishedHost` and `reveal`. The tag reads *Changed*.
   (Kept by the owner.)
3. The count, **Previous** and **Next**, and the opening of closed tabs and
   groups.
4. **Hide marks**.
5. The **Layout changed since** strip. A formula changed since still shows the
   old number, but nothing says why.
6. The accent history icon, the *Back to now* naming, Esc and **More options →
   Back to now**. **Back to now** in the banner is the one exit.
7. The sticky controls line and the phone fold. The banner wraps as the
   snapshot view's does.
8. The window's *Comparing* row marker, and switching compare from the window.
