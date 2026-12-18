# Sorted Table and Record set entries

Status: shipped (approved by the owner, 2026-12-18)
Scope: A Table and a Record set draw their entries in an order sorted by one or
more chosen columns (Table) or fields (Record set): spells by level then name,
inventory by weight, a roster by a number column, prepared or equipped entries
first. Display only. The note's order never changes, and a row's or record's
identity stays its position in the file. On a Record set with `groupBy` the sort
applies within each group, and group order stays as
`docs/features/record-set-groups.md` § Order settled it. Added by the owner on
approval: the documentation site's Table and Record set pages describe the sort
button and panel, and a recipe on the site shows the PF2e Bulk order through a
`level` column named `—`, `L`, `1`, `2`, … (D5).

## Model question

**It touches one §13 question, and the owner settled it on 2026-12-18.** The entry
is `docs/SPEC.md` §13, "Who chooses the order a Table's rows or a Record set's
records are drawn in, and where that choice is kept". It records the options, the
reversal of `docs/features/open-rows-for-table.md` § Deliberately not doing, and
the decision: **(b) with persistence (3).** The reader chooses the sort, as view
state that never touches the note or the layout file. The choice is kept per
layout and per component on this device through `app.saveLocalStorage` and
`app.loadLocalStorage`, survives closing the tab and a reload, and applies to
every character on that layout. Nothing is resolved until it is built, so the
`Resolved:` line is `/land-it`'s.

The entry carries the owner's three points, and this spec agrees with each:

1. A sort lasts per layout on this device and a group collapse lasts for one open
   sheet, on purpose. A collapse is how you are reading one character right now.
   A sort is how you like to read every character on that layout.
2. A renamed layout file and a renamed component id each lose the stored sort,
   and the sheet falls back to the note's order. **This spec does not follow an
   id rename** (D13), and the entry says so.
3. (c), an author's default, is deferred and not refused. Its trigger is a layout
   that must open sorted for every reader, and a later turn-order feature is the
   likely first case. The stored shape here is the one a default would use, and
   **Clear sort** stores an empty list rather than deleting the entry, so that
   feature can add (c) on top of (b) without changing it.

The rest of step 1:

- **The contract does not grow.** Each component draws its own control from its
  own columns or fields, so nothing outside it learns what a column is. What grows
  is `RenderContext`: a **fourth reader-posture pair**, `sortKeys` and `onSort`,
  beside `activeTab`, `openRecords` and `collapsedGroups`. It is a fourth pair
  and not a reading of the other three, on `types.ts`'s own rule that the posture
  category shares where the state lives and not its shape. It differs from the
  other three in one way only: the view persists it instead of clearing it on a
  file change. The view stores the keys opaquely. It validates their shape and
  never reads them against a column. The feature's second pair, `heldEntry` and
  `onHoldEntry`, holds a just-added entry last (D11), and its third,
  `placementNotice` and `onPlacementNotice`, carries the placement sentence
  across the rebuild that moved the entry (D10). Both are ordinary per-note
  posture, cleared on a file change like the others.
- **It publishes nothing.** Totals, `scopeRows`, `scopeModifiers`, every
  aggregate, every modifier and every reset read the note's rows and ignore the
  drawn order. `sum(spells, Level)` is the same sorted or not.
- **It stores nothing in a vault file.** The note and the layout are untouched, so
  Constraint 3 holds by construction. Constraint 4: nothing is deleted. A stored
  key the layout no longer supports is ignored when drawing and never rewritten
  by a render.
- **Two §13 questions stay open:** "Whether Table gains a `select` column type"
  and "Whether compare can mark a Table's rows rather than the whole Table".
  Neither is reached here.

## What it does

A small sort button on every Table and Record set opens a panel where the reader
picks one or more columns, each with its own direction: Level from low to high,
then Name from A to Z. The list redraws in that order on every character that
uses the layout, on this device, until the reader changes it or presses **Clear
sort**. The note is never reordered, and every edit, delete and add still lands
on the row the reader pressed. A row the reader has just added stays at the
foot while they fill it in. It takes its sorted place, announced, as soon as
they press or tab out of it.

## Smallest version

One control per component (a glyph button and an anchored panel), several keys
each with its own direction, the per-type order and the tail rule below, a stable
tiebreak on the unsorted order, focus that follows a moved row by its stored
identity, a new row held last until the interaction that takes focus out of it
has finished (a press's click, or the key that moved focus), and the per-layout
store on this device. What it gives up: sorting by pressing a column heading, sorting
in compare, in a snapshot or on the canvas, following an id rename, a custom
order for text cells (PF2e Bulk in a text column), and any author default.

## Design

### At a glance

```
INVENTORY
+--------------------------------------------------------------+
| Item  [⇅]    | Qty  | Weight ↓1 | Bulk | Worn ↑2 |  (bin)    |  <- name heading holds the button;
| Shield       | 1    | 6         | 1    |  ●      |  (bin)    |     sorted columns carry an arrow
| Hempen rope  | 1    | 10        | 1    |  ○      |  (bin)    |     and, past one key, their rank
| Dagger       | 2    | 1         | L    |  ●      |  (bin)    |
| ...                                                          |
| TOTAL        | 12   |                                       |
|                         Add row                              |
+--------------------------------------------------------------+

SPELLBOOK
+--------------------------------------------------------------+
| Sorted by Level, low to high, then by Name, A to Z           |  <- only while sorted, scrolls
|  >  Light                 Level 0   ○                (bin)   |     with the list
|  >  Mage Hand             Level 0   ●                (bin)   |
|  >  Magic Missile         Level 1   ●                (bin)   |
|                    Add spell                          [⇅]   |  <- the button, in the foot
+--------------------------------------------------------------+
```

The panel, opened from either button:

```
Sort Inventory
  Sort by  [Weight    v] [High to low v]  (x)
  Then by  [Worn      v] [On first    v]  (x)
  [Add sort]                        [Clear sort]
```

Unsorted, it holds one sentence and one button:

```
Sort Inventory
  Not sorted. Rows keep the order of the layout and the note.
  [Add sort]
```

### D1. What a reader's sort is

**An ordered list of keys, each naming one column or field and a direction.** The
first key orders the list, the second orders entries the first calls equal, and
so on. A Table's name column and a Record set's record name are keys like any
other. **Each sortable column appears at most once**, and there is no other cap:
the list cannot be longer than the component's sortable columns, and a number
here would be one to defend. Each key has its own direction, which is the
convergent shape across Bases, Dataview, Notion, Airtable, Sheets, Excel,
TanStack and AG Grid, and is what "level then name" needs.

**Sortable:** the name, `text`, `number`, `level`, `toggle` and `computed`, on both
components. **Not sortable: `modifier`.** A modifier cell holds a list of parts
with no order a reader could predict, and is never offered. A column whose heading
is hidden (`hideHeading`) is offered by its `name`, or its `key` where it has no
name, like any other.

**The value read is the stored one, never one a modifier adjusted**, which is
`record-set-groups.md`'s rule for a group key and for its reason: a level ring a
modifier set still sorts by what the note holds. A `computed` column sorts by what
it computed, since a computed value has nothing stored and its formula already
reads its modifier slot.

### D2. What each type sorts by

The readings are the ones the formulas already use, so **a sort and a `sum()`
never disagree about what an entry is worth** (`record-set-groups.md` § Order).

| Key | Sorts by | Directions, as the panel words them | Added as |
| --- | --- | --- | --- |
| Name | its displayed text: a wikilink by its alias, else its link text (`parse/wikilink.ts`), trimmed, through the collator | A to Z, Z to A | A to Z |
| `text` | the same as the name | A to Z, Z to A | A to Z |
| `number` | `typedValue`: a blank is 0, and anything `Number()` accepts is that number, `05` and `5e0` included. On a Record set, the value half of `Uses: 2 / 3` | Low to high, High to low | Low to high |
| `level` | `typedValue`: the level's index, held to the list as a formula reads it, a blank being the first level | `<first name> to <last name>` and back (`Untrained to Legendary`), or Low to high and High to low where the levels have no names | first to last |
| `toggle` | on or off, `isFlagSet` | On first, Off first | On first |
| `computed` | the number it resolved to, a boolean as 1 or 0 | Low to high, High to low | Low to high |

Underneath the words, every direction is ascending or descending. On first is
descending, because on is 1. **The collator is the record-groups one:
`Intl.Collator(locale, { numeric: true })`**, so `Tier 2` sorts before `Tier 10`
and `Level 2` before `Level 10`. It moves into the new `parse/entry-order.ts`,
and `parse/record-groups.ts` imports it from there. That is a policy, which climbs
in one step (`docs/PATTERNS.md` §1). Tests pin the locale to `en`.

A level whose stored index is outside the list sorts as the level a formula reads,
the nearest end. That differs from grouping, which sends it to **Other**, on
purpose: a group is a place a record sits, and a sort is a reading of a value,
which follows the arithmetic.

### D3. Where a value with no place goes

**After every entry that has a value, in both directions, and the direction does
not reverse them.** This is Excel's rule, and it is chosen over Airtable's, AG
Grid's, TanStack's, Dataview's and dnd5e's for three reasons:

1. **It is the rule this repository already ships.** **Other** is always the last
   group, "whatever the number's size" (`record-set-groups.md`).
2. **A reader who sorts wants the entries that have the value.** A pile of blanks
   at the top in one of the two directions pushes the real entries down a box
   that scrolls.
3. **Direction reverses values, not presence.** "High to low" puts blanks first
   in two of the surveyed tools, and nobody choosing it meant "blanks first".

Four things count as having no value: an empty name or `text` cell; a `number`
cell holding text that is not a number (`L`, `—`, `heavy`); a `computed` cell
that did not resolve (`?`) or has no formula; and, at every field key, a record
whose fence will not read (its name still reads, so a name key orders it). A
blank `number`, `level` or `toggle` is not one of them, because the layout
declared the type and a blank already reads as 0, the first level or off. That is
§4.2's rule for a blank number cell, and the column total adds it up the same way.

**The owner confirmed this rule as written on approval (2026-12-18).** A blank
number is 0. Non-numeric text, an unresolved `?` and empty text have no value,
and they go last in both directions.

**At each key, two entries compare as follows.** Both have values: the direction
decides. One has none: the one with a value comes first. Neither has one: they are
equal at this key, and the next key decides. So the entries with no value are
ordered among themselves by the later keys, then by D4.

### D4. Ties

**When every key calls two entries equal, the list's unsorted order decides.** On
a Table that is declared rows in declared order, then the character's rows in note
order. On a Record set it is file order. That makes the comparison a total order,
so nothing can swap between renders. This is trap 4: `localeCompare` is not a
total order in every engine, and with `numeric: true` the strings `05` and `5`
compare equal in all three. Collator-equal text is a tie at its key and goes on to
the next key, then to this. Game rules break ties in other ways (5e by agreement,
Savage Worlds by suit, PF2e Delay by moving a creature without changing its
number), and none of those is "keep the stored order". So the fallback is stated
here as the rule, and turn order is a later feature's to decide.

### D5. PF2e Bulk

One PF2e column holds an integer, `L` (a tenth: ten L make 1 Bulk) or `—`
(negligible), and its right order is `—`, then `L`, then `1`.

- **In a `number` column**, `L` and `—` are text that is not a number, so they
  have no value and go after every number in both directions (D3). Ascending:
  `1, 2, 3, —, L`, with `—` and `L` in the list's unsorted order between
  themselves.
- **In a `text` column**, the collator puts punctuation before digits and digits
  before letters, so ascending gives `—, 1, 2, 10, L`. That is closer, and still
  wrong.
- **Bulk's order is reachable without inventing anything**, with what a layout
  can already say. **A `level` column whose names are the ladder**,
  `["—", "L", "1", "2", "3", ...]` with `input: 'select'`, sorts by index, which
  is exactly `—, L, 1, 2`. A `computed` column beside it,
  `if(Bulk <= 1, Bulk * 0.1, Bulk - 1)`, gives the total its arithmetic.
- **So Bulk, drawn as Bulk, sorts correctly only through a `level` column.** The
  owner accepted this on approval. A `number` column that stores `0.1` for L puts
  the numbers in order, but it draws `0.1` and not `L`, so it is not Bulk's
  column any more. Every column that draws `L` and `—` as typed sorts them wrong,
  as the two bullets above show.
- **What is refused**: a per-column custom order for text. It would be a mapping
  from words to positions declared in the layout, which is a `level` column under
  another name.
- **The documentation site shows it.** A new **PF2e Bulk** recipe on the recipes
  page (`site/guide/recipes.md`, with its example in `site/samples/recipes.ts`
  under `pf2e-bulk`) lays out an open inventory Table with a `Bulk` `level`
  column named `—`, `L`, `1`, `2`, `3`, `input: 'select'`, a `Load` computed
  column holding the formula above, and a `Total Bulk` Computed card,
  `sum(inventory, Load)`, since a computed column cannot carry a `total`
  (§4.2; `table.ts` refuses it). Its live example is
  drawn sorted by Bulk, from `—` to the highest level, so the order is visible on
  the page. The recipe's text says why a text or number column cannot draw this
  order (§ Documentation site).

### D6. Which entries a sort orders

- **A Table sorts its declared rows and the character's rows as one list.** The
  declared-first rule is the *unsorted* order, the layout's list the author
  designed, and **Clear sort** returns to it. A reader sorting a Blades load list
  by load, or a skill list by bonus, wants one order and not two blocks.
- **The Add row draft is drawn last, as today**, whatever the sort. A draft is not
  a row (`table-add-row-draft.md`), so nothing sorts it.
- **A Record set with `groupBy` sorts the records inside each group**, and the
  groups keep `record-set-groups.md`'s order. A sort key that is the group key
  orders nothing inside a group, and that is allowed.
- **The drawn order is the DOM order**, never CSS `order`, so reading order and
  tab order follow what is drawn. That matches § Order in `record-set-groups.md`:
  the reading order and the tab order are the drawn order, and identity is not.

### D7. The control and the panel

**One control per component: a glyph button that opens an anchored panel.** The
panel is `ui/anchored-panel.ts`, the vocabulary row "A form anchored to the control
that opened it", so it is not a fourth kind of panel. It survives the sheet's
rebuild by its key, the way the modifier form does. **One control on purpose.** A
pressable column heading is the other convention (the APG's sortable table), and
it is deferred (§ Deliberately not doing). It has no touch route to a second key,
it adds a second way to do one thing, and a Record set has no headings to press.

**Where the button sits** is the one strip each component always draws, whatever
its label and its config:

- **Table: inside the name column's heading cell, after the heading text.** Every
  Table draws that heading. It is pinned while the table scrolls sideways, so the
  button never scrolls out of reach, and it sits where the APG puts a sort: in the
  heading row, before the rows in tab order. The button lives inside the `<th>`,
  which is the APG's shape.
- **Record set: in the foot, at the trailing end of the add control's row.** Every
  Record set draws that foot, and it never scrolls. The strip over the fields is
  opt-in and `aria-hidden`, and the label may be hidden or drawn by a tab, so
  neither is always there. The room the button takes is a margin at the trailing
  end of the add control, so the control's box and its hover stop 8px before the
  button's target. The **Add** label stays centred on the box wherever it fits,
  through a spacer the room's width at the leading end. In a list too narrow for
  both, the spacer gives way first and the label slides towards the leading end,
  and past that it ends in an ellipsis, never under the button.

**The button.** Obsidian's `arrow-up-down` icon while unsorted and
`arrow-down-wide-narrow` while sorted, drawn through `setIcon`. That is two
shapes, which is the channel that does not depend on colour. It is muted at rest
and at full contrast on hover, on focus and **while sorted**. Muted is the theme's
`--text-muted`, and the glyph is held to **3:1**, not 4.5:1: it is non-text, so
WCAG 1.4.11 applies, not 1.4.3. It is named by
`aria-label` `Sort <component label>`, so it joins the controls `docs/UI.md` §6
lets keep Obsidian's tooltip. It is described by the sort's summary (D8) through
`aria-describedby`. Its hit target is the delete glyph's, with the same
coarse-pointer sizing. In a Table's heading that sizing grows the heading row on a
coarse pointer, as it grows a row holding the delete glyph. On a fine pointer the
row keeps its height.

**The panel**, labelled `Sort <component label>`:

- **Sorted:** one line per key. The first line starts **Sort by**, the rest **Then
  by**. Each line is a native `<select>` of the sortable columns (the column's
  `name` or `key`, the Table's `rowHeader` for the name, **Name** for a record's
  name), offering the ones no other line uses plus its own. Then a `<select>` of
  the two directions in D2's words. Then an `x` glyph button named
  `Remove sort by <column>`. Removing a sort line loses nothing, so it takes no
  arming, and the mark that means remove or clear is the right word here. The
  trash icon stays the mark for a delete that cannot be undone. Under the lines
  sit **Add sort** and **Clear sort**.
- **Unsorted:** `Not sorted. Rows keep the order of the layout and the note.`
  (Table) or `Not sorted. Records keep the note's order.` (Record set), then
  **Add sort**.
- **Add sort** appends a line naming the first column no line uses, in display
  order, with that type's default direction (D2). On an unsorted list that is the
  name, A to Z. It applies at once. It is disabled once every sortable column is
  in use (`aria-disabled`, `docs/features/disabled-controls.md`).
- **Every change applies as it is made**, as a modifier form's fields commit one
  at a time. There is no Apply.
- **Focus in the panel.** **Add sort** moves focus to the new line's column
  select. Removing a line moves it to the next line's remove button, or to **Add
  sort** after the last one. **Clear sort** moves it to **Add sort**. Escape and a
  press outside close the panel and put focus back on the sort button, which is
  the anchored panel's own regime.
- **Opening the panel changes nothing.** Only a change inside it sorts, so a
  reader can look at what is held without moving the list.

### D8. What shows that a list is sorted

- **Table:** each sorted column's heading cell draws an arrow, `arrow-up` for
  ascending and `arrow-down` for descending, and, where there is more than one
  key, the key's rank after it (`↓1`, `↑2`). The arrow is drawn even in a cell
  whose heading text is hidden for assistive tech only, since that cell stays in
  flow (§4.2's `hideHeading`). The marks are `aria-hidden`. **`aria-sort` goes on
  the first key's heading cell only**, `ascending` or `descending`, because ARIA
  has no form for a sort on several keys (Adrian Roselli), and one header at a time
  is what the attribute means. The full sentence is a `.sheetsmith-sr-only` span
  the button's `aria-describedby` names.
- **Record set:** a line at the top of the scrolling list, before the first record
  or group, drawn only while sorted: `Sorted by Level, low to high, then by Name, A
  to Z`. It is in the shared secondary text (`.sheetsmith-card-abbreviation`'s
  clothes), and it sits in the scroller like the **Group by** problem line, so it
  never grows the box. It is readable, not `aria-hidden`, and it is the same
  element the button's `aria-describedby` names, so there is one copy. Where a
  **Group by** problem line is drawn as well, the problem line comes first.
- **The sentence** is built once, in `components/sort-control.ts`. Directions are
  lower-case inside it, and every key after the first is introduced by `then by`.
  The same sentence is the panel's announcement (D9).
- **Both buttons** wear the sorted glyph at full contrast while a sort is on
  (D7), so a sort is visible on a Table whose sorted column is scrolled out of
  view.

### D9. A change in the panel

**The component reorders its drawn entries in place, then reports.** It moves the
existing row or record elements into the new order, inside each group on a grouped
list, and rebuilds none of them. Then it calls `onSort`. This is the collapse's
rule (`record-set-groups.md` § Collapse, `docs/PATTERNS.md` §5's optimistic paint):
nothing reaches the note, so no write means no rebuild, and a control that waited
for one would never answer the press. A draft keeps its typed text, an open record
stays open, and focus stays in the panel. Moving an element that holds focus would
drop that focus, so focus is restored if it was there.

**Announced** through the component's own polite status region: the D8 sentence,
or `Sort cleared. Rows keep the order of the layout and the note.` (Table) or
`Sort cleared. Records keep the note's order.` (Record set). Not every screen
reader announces a re-sort on its own, and the panel's controls do not say the
list moved.

**Another sheet open on the same layout** takes the new sort at its next render.
It is not pushed.

### D10. An edit that re-sorts

**Nothing moves until a commit.** That is the record-set-groups precedent and
trap 2's answer: the order is computed at render from the note, and a render
follows a commit. While a value is typed, its computed cells and totals move with
the draft as today (§4.2, "a cell reads the draft"), and the rows stay where they
are.

**After the commit's render, focus follows the control it was on by stored
identity, not by drawn index.** The view restores focus by a control's index among
its cell's controls (`view/cell-focus.ts`), and a re-sort makes that index name
another row. So on a sorted list:

- Each drawn row or record element carries `data-sheetsmith-focus-key`: `row:<at>`
  for a row the note holds, `declared:<index>` for a declared row (whether or not
  the note has its line yet), `record:<at>` for a record. The draft carries the
  key of the row its first write will become, which is the position its write
  lands at.
- `captureFocus` also records the nearest keyed ancestor inside the cell and the
  control's index within it. `restoreFocus` tries that key first and falls back to
  today's index where no keyed element matches. **The key is stamped only while a
  sort is on**, so an unsorted list's markup and focus behaviour are exactly
  today's.
- That one rule covers every route by which focus can be in a list at a render:
  Enter on the edited control, Tab to the next control in the row, a press on
  another row, a ring press, and a commit in another component while focus is in
  this one. Record set's `awaitingKeyEdit` landing for a key edit that regroups a
  record is left as it is, and it still releases focus first, so the view has
  nothing to restore.
- **A control restored by key is brought into view vertically**, after the sheet's
  own `scrollTop` is put back (`view/sheet-posture.ts`). It scrolls nothing when
  the control is already visible. This is WCAG 2.2's Focus Not Obscured: restoring
  with `preventScroll` could leave focus on a row that moved off screen. The
  sideways offset stays `table-scroll-across-rebuild.md`'s.

**Announced where the row the commit came from moved:** `Moved to row 3 of 9`
(Table) or `Moved to record 3 of 9` (Record set), counted over the whole drawn
list. The component remembers, at the commit, the row's key and its drawn index,
and announces after the render through its status region. The notice is kept in
the view's posture as a third `RenderContext` pair, `placementNotice` and
`onPlacementNotice` (`interaction/placement-notice.ts`). The next render reads it
once and clears it. It is kept in the view for `heldEntry`'s reason (D11): two
sheets on one layout share every component id, so a notice kept in module state
by id could be said, or swallowed, by the other sheet's render. A row that did
not move says nothing new.

**A `computed` key that changes because another value on the sheet changed**
re-sorts at the render that the other value's commit caused, like any value. Focus
is wherever that commit left it, and it follows by key if it is in this list.
Nothing is announced for a move the reader did not make in this list, since the
reader is not here. A reset trigger that writes a sort key moves rows the same way.

### D11. A new row or record

**A row or record added on this sheet is held last until the interaction that
takes focus out of it has finished.** This is trap 3: without the hold, the first
commit into a new row would move it away from the **Add row** control, out of
view, while the reader is still filling it in. The owner settled the release on
approval (2026-12-18). It happens when the interaction finishes, not at the next
commit, so a reader who leaves the row sees it go to its place straight away and
never at some unrelated moment later.

- **Table:** from the draft's first write, the row stays drawn last, where the
  draft was, through every commit into it, as long as focus stays inside the row.
- **Record set:** **Add** writes a named record and lands focus in its name
  (§4.2). That record stays drawn last, last in its group on a grouped list, while
  focus stays inside it.
- **The release is armed when focus leaves the entry** (a `focusout` whose new
  target is outside it) and fires when the interaction that moved focus has
  finished. Two routes:
  - **Pointer.** A press is in progress when focus leaves: a `pointerdown` was
    seen and no `click` or `pointercancel` has followed it. The release then
    fires **after that press's `click` has completed**, once every click handler
    has run, so the control the reader pressed answers the press it received. A
    press focuses on `pointerdown` and commits on `click` (`docs/PATTERNS.md` §6),
    so moving rows at `focusout` would shift rows under the pointer between the
    two halves. A press that slides off and fires no `click` releases one task
    after its `pointerup`, and a `pointercancel` releases at once. The press is watched on
    the document in the capture phase, so a press a control swallows still counts.
    That is the outside-press rule in `interaction/arm-to-confirm.ts`. Which
    listeners watch it, and when they go, is the per-window bullet below.
  - **Keyboard.** Focus left with no press in progress: Tab, Shift+Tab, or any key
    route that moves focus out of the entry. The release fires **at once, one
    task after the `focusout`**, and focus stays on the control the reader moved
    to. It cannot run synchronously inside `focusout`: there the document still
    reports the body as `activeElement`, so the control focus is going to can be
    neither checked against the entry nor found again after the move. One task
    later it has landed. That is no delay a reader can perceive. Where that control is inside
    this list, it is found again after the move by its keyed ancestor and its index
    within it, exactly as D10 restores. Where it is outside the list, nothing
    touches it.
- **Every render that holds an entry also checks once**, one task after it
  draws: armed as if focus had just left, and turned away by the rule below
  where focus is back in the entry. A rebuild draws the held entry before the
  view puts focus back, so a reader who left during the commit whose rebuild this
  is has no `focusout` left to arm the release with. While a press is in
  progress, the check waits for that press to end, as the pointer route does.
- **A release fires only if focus is still outside the entry when it fires.** The
  entry is found by its key in the current DOM. That rule turns away the three
  focus losses that are not the reader leaving: the window losing focus, since
  `activeElement` stays in the entry; a rebuild replacing the entry's controls,
  since the hold redraws it and D10 puts focus back in it; and a press that ends
  back inside the entry.
- **At the release the entry takes its sorted place, through D9's path, in
  place.** The component moves the entry's element to its sorted position and
  clears the hold. Nothing is rebuilt and nothing is reported to the view, because
  the stored sort did not change. **Not a redraw by the view**, for three reasons.
  No write happens, so there is no rebuild to ride on, and the collapse precedent
  says a reader's posture change paints itself. A redraw of the whole sheet to
  move one element costs every component a render. And a redraw would discard an
  open draft with nothing typed in it (`table-add-row-draft.md`: any rebuild its
  own commit did not cause discards one), which is exactly what a reader who
  leaves the held row by pressing **Add row** again has just opened.
- **The placement is announced once**, through the component's status region:
  `Moved to row 3 of 9` (Table) or `Moved to record 3 of 9` (Record set), counted
  over the whole drawn list as in D10. A release whose sorted place is still last
  moves nothing and says nothing. Where a commit on the way out writes and its
  rebuild replaces the status region before the sentence is spoken, the sentence
  is carried to the rebuilt region on the view's notice that D10 uses, and it is
  never set in both. So it is said once, not twice and not never. That rebuild
  draws the entry where the release put it, because the hold is already cleared.
- **Held by the view, not the module**: a `heldEntry` and `onHoldEntry` pair in
  `ReaderPosture`, keyed by component id. `heldNotice` is the precedent, and its
  argument applies word for word: "the view is one note and the module is every
  note on the layout". A hold kept in module state would make another note on the
  same layout draw its own `row:8` last. The pair is cleared with the rest of the
  posture when the leaf moves to another file. The component sets it at the
  draft's first write or at **Add**, and clears it at the release, or when a render
  finds no entry under the key (the entry was deleted). The pointer watch is **one
  set of document listeners per window**, shared by every hold in it, added with
  the first hold and removed when the last one ends. **A watch belongs to its
  entry element, not to a component id**, for the same reason the hold is the
  view's: a render of another sheet on the layout must not end this one's watch.
  So no render ends a watch by name. A rebuild detaches the entry a watch was
  on, and a watch whose entry is detached is pruned at the next hold or the next
  press in that window. A new hold joins its window before the prune, so a press
  in progress is not forgotten when the watch it replaces was the window's only
  one. **Unsorted, the hold changes nothing**, since a new entry is last anyway,
  and no listener is added.
- In the file, a new row still appends at the end (§4.2) and a record at the end
  of the section. The hold is drawing only.

### D12. Every action finds its row by stored position

This is trap 1, and the scope's main risk. Handsontable needed `toPhysicalRow`,
and Retool's row index referred to the unsorted list. In Table and Record set
today, every handler, focus restore, draft, delete, open-record state, modifier
panel key and compare match is already keyed by file position (`rowView.at`, the
record's `at`, `${config.id}:${at}:${column.key}`). Sorting must change none of
that. **The sort is applied to the list of drawn views after it is built**, so
every view carries the position it was built with, and no code indexes the drawn
order to find a row. A test drives each action on a sorted list (§ Acceptance
criteria). `write` already drops a removal that lands on a claimed row, and that
stays as it is.

### D13. Where the choice is kept

- **One `localStorage` entry per layout**, through the vault-scoped
  `app.saveLocalStorage` and `app.loadLocalStorage` (public since 1.8.7, and the
  manifest's `minAppVersion` is 1.9.0). The key is `sheetsmith-sort:<layout
  name>`, where the layout name is the resolved layout file's basename, the
  layout's name in §3.2.
- **The value:**

  ```json
  { "version": 1, "components": { "spells": [ { "by": "Level", "dir": "asc" }, { "by": "", "dir": "asc" } ] } }
  ```

  `by` is the column's or field's `key`, matched exactly, and the empty string
  names the name column or the record name. No `key` can be empty, so the empty
  string is free for that. `dir` is `asc` or `desc`. An empty list means the
  reader chose the unsorted order (**Clear sort**). An absent component means the
  reader never chose. Both draw unsorted today, and the difference is kept for
  (c).
- **One entry per layout rather than one per component**, so a write can prune.
  Every write drops the components the current layout no longer has. Without
  that, the store would gain an entry per removed component forever, and no API
  enumerates a vault's keys to clean them up later. An entry left under a layout's
  old name after a rename is the one thing that stays, a few bytes, and it is
  accepted (§13 point 2). **The cost of pruning, accepted by the owner on
  approval:** a component removed from the layout and later put back, by undo or
  by hand, has lost its sort if any sort was written in between, and it draws the
  note's order until the reader sorts it again.
- **Reading:** a value that is not this shape, a `by` naming no sortable column or
  field of the component, a `dir` that is neither value, and a second key naming a
  column already named, are each **ignored when drawing**. The remaining keys
  apply in their order. A render never rewrites the entry. The reader's next
  change writes only valid keys.
- **A component id rename is not followed**, and neither is a layout rename or a
  column key rename (the `groupBy` precedent: a config key is not rewritten for a
  sibling). The reason is in the §13 entry: the entry lives on each device
  separately, so following a rename on the device that made it leaves every other
  device on the old id. A `label` rename keeps the sort, since nothing is keyed on
  the label.
- **The view keeps a copy for the session and writes it through.** Where
  `saveLocalStorage` throws, a storage quota for example, the copy stands until
  Obsidian quits and nothing is reported. A view preference that does not persist
  costs the reader one re-choice, and no data. Failure is a value
  (`docs/PATTERNS.md` §4).
- **It lives in `view/sort-store.ts`**, beside `reader-posture.ts`, and supplies
  the pair through the sheet view's own per-component context. `ReaderPosture.clear()`
  does not touch it.

### D14. Where no sort is drawn

**A component draws a sort, and its button, only where its context carries
`onSort`.** The sheet view supplies the pair outside compare, and nothing else
does:

- **In compare**, every list draws its unsorted order and no button. Compare draws
  a snapshot's rows plus today's struck ones, through the frozen layout's numbers,
  and matches them by stored position (`snapshot-compare.md`). A sort over that
  mixed set would interleave rows from two times by values from two layouts, and a
  change made there would store a preference from a drawing that is not the
  character. The stored sort is untouched and comes back when compare ends. The
  cost: a sorted list reorders to the note's order when compare opens, and back
  when it closes. **Closing compare puts back the sorted order and the reader's
  scroll**: the sheet's own `scrollTop`, which is where a Table's rows scroll, and
  each Table's sideways offset (`table-scroll-across-rebuild.md`), as they stood
  when compare closed. That goes through `sheet-posture.ts`, the path every
  rebuild takes. If the exit from compare does not take that path today, this
  feature makes it. **A Record set's own list scroller is not carried across any
  rebuild today** (`docs/BACKLOG.md` § UI, a component's own vertical scroller),
  and this feature leaves that row as it is. Its list comes back sorted and
  scrolled to the top, exactly as after any commit.
- **In a snapshot's view**, the same. A frozen layout has no name on this device
  for a stored sort to key on, and a sort kept per open snapshot would be a third
  lifetime the owner did not choose.
- The owner confirmed both on approval (2026-12-18): compare and snapshots draw
  the note's order.
- **On the layout editor's canvas and in the component picker's preview**, no pair
  is passed, so no button is drawn. They draw sample values for an author and hold
  no reader posture.
- **The harness, and the documentation site's examples that show sorting**, pass
  an in-memory store, so the button works there and nothing persists. Those
  examples are the Table and Record set pages' and the PF2e Bulk recipe's
  (§ Documentation site). Every other example on the site passes none.

### Empty and error states

- **No rows or records:** the button is drawn, and a sort chosen now applies to the
  entries added later. The panel is the same. The "No rows yet." line and the
  empty list are unchanged.
- **One entry:** the button is drawn, since the sort is per layout and the next
  character may have forty.
- **Every stored key ignored** (its columns gone or no longer sortable): drawn
  unsorted, unsorted glyph, no arrow, no line, and the panel says "Not sorted".
  The entry is untouched until the reader's next change.
- **A component that fails its config check or its read** draws its error as
  today, and no button. The stored sort waits.
- **A Record set record whose fence will not read** goes in the tail (D3) and stays
  drawn as today.
- **No sortable column besides the name** (every column is a modifier): the name
  is still offered, so the button is drawn.

### Where the code goes

- `parse/entry-order.ts`: the generic order. It takes entries, keys and a reading
  per entry and key, `{ value: number | string } | null`, and returns the drawn
  order. It holds the collator, the tail rule, the direction and the tiebreak. It
  imports nothing from a component or `obsidian`, like `record-groups.ts`, which
  takes its collator from it. Tests pin `en`.
- `components/sort-reading.ts`: what a cell or field is worth to a sort, by type
  (D2). It is a policy shared by Table and Record set, on `typed-value.ts`'s
  precedent, and it joins the sibling allowlist. `column-types.ts` gains
  `SORTABLE_TYPES` beside its other typed-column vocabulary.
- `components/sort-control.ts`: the button, the panel, the direction words, the
  sentence. It is one copy for two components, because its words and the key
  shape are policy (`docs/PATTERNS.md` §1, the `arm-to-confirm.ts` and add-control
  precedents). The class names it uses are passed in by each caller.
- `types.ts`: `SortKey`, `PlacementNotice`, and the `RenderContext` pairs
  `sortKeys`/`onSort`, `heldEntry`/`onHoldEntry` and
  `placementNotice`/`onPlacementNotice`, whose comments extend the posture
  category's.
- `interaction/entry-hold.ts` (the hold's watch, D11),
  `interaction/placement-notice.ts` (the notice carried across a rebuild, D10 and
  D11) and `ui/move-keeping-focus.ts` (reordering drawn entries without dropping
  focus). Each is one copy shared by Table and Record set. `parse/entry-order.ts`
  also draws a held entry last (`withHeldLast`).
- `view/sort-store.ts`, `view/reader-posture.ts` (the hold and the notice, D10,
  D11; `sortedEntriesFor` hands the harness and the site those pairs alone),
  `view/sheet-view.ts` (the wiring, and the compare exit's posture), and
  `view/cell-focus.ts` and `view/sheet-posture.ts` (D10).
- The documentation site's files, named in § Documentation site.
- `src/test/obsidian-stub.ts` gains the `arrow-up-down`,
  `arrow-down-wide-narrow` and `x` icons.
- `src/styles/sheet.css`: the button in the name heading and in the foot, the
  heading marks, the sort line, and the `prefers-contrast: more` and forced-colors
  answers.
- `harness/harness.ts`: an in-memory store, sample lists with a sort held, and the
  shots below.

### Documentation site

The owner added this to the scope on approval. The site's pages draw components
through the plugin's own code (`docs/features/user-docs-site.md`), so they build
under `npm run docs:build`, which is a land gate.

- **`site/components/table.md` and `site/components/record-set.md`** gain a bullet
  under **How it works**, in the pages' own reader voice, American English and
  bold UI labels. It says where the sort button is (the name column's heading on a
  Table, the foot beside **Add** on a Record set). It says what the panel holds
  (**Sort by**, **Then by**, a direction per key, **Add sort**, **Clear sort**).
  It says that a sort changes the order the sheet draws and never the note, that
  it is kept for every character on that layout on this device, and that another
  device starts from the note's order. The Record set page adds that a grouped
  list sorts inside each group.
- **Their live examples can be sorted.** `site/samples/example.ts`'s `Example`
  gains an optional `sort`, held keys by component id, which the page's live
  example starts from. `site/.vitepress/theme/demo/mount.ts`, which already keeps
  the site's copies of the posture maps, supplies an in-memory `sortKeys`/`onSort`
  pair and the hold pair, so the button and the panel work on the page and nothing
  persists. `site/samples/table.ts` and `site/samples/record-set.ts` leave their
  primary examples unsorted, so the page opens on the note's order and the reader
  presses the button to see it change.
- **A new recipe, PF2e Bulk**, in `site/guide/recipes.md`, after **Level history**,
  with its example under `pf2e-bulk` in `site/samples/recipes.ts` and its printed
  blocks generated like every recipe's (`site/.generated/guide/recipes/pf2e-bulk.layout.md`
  and `.note.md`). The layout is an open inventory Table: `Bulk` is a `level`
  column named `—`, `L`, `1`, `2`, `3` with `input: 'select'`, and `Load` is a
  `computed` column, `if(Bulk <= 1, Bulk * 0.1, Bulk - 1)`. A `Total Bulk`
  Computed card adds the column up, `sum(inventory, Load)`: a `total` on a
  computed column is a configuration error (§4.2), because a total adds up stored
  cells and a computed column stores none.
  The note holds five or so items across the ladder, out of order. The example's
  `sort` is Bulk from `—` up, so the page shows `—`, `L`, `1`, `2` in that order. The
  text says three things. A text column puts `L` after every digit, and a number
  column cannot hold `L` at all, so a ladder of names is what a `level` column is
  for. Its names sort in the order they are written. The computed column is what
  turns them back into arithmetic, so the total reads `0.1` for each L. The recipe
  names no other tool.

## Config fields

None. The reader chooses (the §13 entry), and the layout gains no key. An author
switch to withhold the button is listed under § Deliberately not doing, with its
trigger.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

**No change to the character note or the layout file.** No key, section, line or
byte changes, and no note or layout test changes. `read`, `write`, `sample`,
`scopeRows`, `scopeModifiers`, `applyReset`, `compare` and every aggregate do not
know a sort exists. Constraint 2 is not reached, since nothing is stored in a
file. Constraint 3 holds by construction. Constraint 4: nothing is deleted, and a
layout edit that removes a sorted column leaves the stored key to be ignored.

**One new store, outside the vault's files**: `localStorage`, vault-scoped, one
entry per layout (D13). It does not sync, by the owner's choice, so another device
starts from the note's order. Removing the plugin leaves the entries in
`localStorage`. They are a few bytes per layout, which is accepted.

**Existing notes** draw exactly as today until a reader sorts. An unsorted list's
markup is today's, with one addition: the button. On a Record set, the box that holds
it is also stamped `sheetsmith-record-set-sortable`. It positions the button in the
foot and reserves room for it beside **Add**. That is a stamped class rather than a
rule keyed on the button's presence, because `docs/PATTERNS.md` refuses every
`:has()`.

## Acceptance criteria

### Held by tests

- [x] `entry-order.test.ts`: keys apply in precedence, each with its own
      direction; `05` and `5`, and two collator-equal names, keep their unsorted
      order across 50 shuffled inputs; a value with no place goes after every
      value in both directions, and the later keys order those among themselves;
      `Level 2` sorts before `Level 10` under `en`; an empty key list returns the
      unsorted order.
- [x] `record-groups.test.ts` passes unchanged with the collator imported from
      `entry-order.ts`.
- [x] `sort-reading.test.ts`, per type: a blank number reads 0 and `0x10` reads 16,
      `L` has no value; a level reads its clamped index, a blank its first level; a
      toggle reads on or off; a computed reads its number, a boolean as 1 or 0, and
      `?` has no value; a name and a text cell read their displayed text
      (`[[Rope|Hempen rope]]` reads `Hempen rope`), and an empty one has no value;
      a modifier column is not sortable.
- [x] `sort-store.test.ts`: the key is `sheetsmith-sort:<layout name>`; a write
      prunes components the layout lacks; **Clear sort** stores `[]`; a malformed
      value, an unknown `by`, a bad `dir` and a duplicate key are ignored when read
      and not rewritten; a throwing `saveLocalStorage` leaves the session copy in
      force; `ReaderPosture.clear()` leaves the store untouched.
- [x] `cell-focus.test.ts`: a control inside an element whose
      `data-sheetsmith-focus-key` moved is restored by key with its caret; with no
      keyed match the index is used as today; a key-restored control is scrolled
      into view only when outside the scroller.
- [x] `table.test.ts`, **on a sorted table, each of these writes the row it was
      drawn for, not the row at its drawn index**: a text cell, a number cell, the
      name, a toggle press, a level press, a modifier form save, a delete (arm and
      commit), and a draft's first commit. One test per action, each with the
      drawn order differing from the note order at that row.
- [x] `table.test.ts`: declared and character rows sort as one list; the draft is
      drawn last; the DOM order of `tbody` rows is the drawn order; `aria-sort` is
      on the first key's heading only; the heading marks show the rank only where
      there are two keys or more; a key naming no column is ignored and the rest
      apply; a modifier column is not offered in the panel; **an unsorted table
      draws today's markup plus the button and no `data-sheetsmith-focus-key`**;
      no button is drawn where the context carries no `onSort`.
- [x] `table.test.ts`: a change in the panel reorders rows in place (the same
      elements, a draft's typed text kept), calls `onSort` once, writes nothing
      and announces the D8 sentence; **Clear sort** reports `[]` and announces the
      cleared sentence.
- [x] `table.test.ts`: an edit that moves its row announces `Moved to row N of M`
      after the render, and one that does not move it announces nothing new; a row
      added by the draft is drawn last through two commits and their renders while
      focus is inside it.
- [x] `table.test.ts`, **the hold's pointer release**: with a held row, a
      `pointerdown` on another row's cell moves focus there and the held row stays
      last through the `pointerdown` and the `focusout`. After that press's
      `click` has completed, the row is in its sorted place, the elements were
      moved and not rebuilt, `onSort` was not called, and `Moved to row N of M` was
      set in the status region **exactly once**. A press that slides off (no
      `click`) releases one task after its `pointerup`.
- [x] `table.test.ts`, **the hold's keyboard release**: with a held row, a
      Shift+Tab from its name moves focus to the row above's last control. The held
      row takes its sorted place at once (one task after the `focusout`, D11),
      focus is still on that same control
      (found by key, the element not replaced), and the announcement fires
      **exactly once**. A later rebuild of the sheet draws the row in its sorted
      place and announces nothing more.
- [x] `table.test.ts`: a release is turned away while focus is still or again in
      the held row (window blur, a rebuild that replaced the row's controls); and a
      release whose sorted place is last moves nothing and announces nothing. When
      a commit on the way out rebuilds before the sentence is spoken, the sentence
      appears once, in the rebuilt status region.
- [x] `reader-posture.test.ts`: the hold and the placement notice are held per
      component id and cleared on `clear()`, so another note on the same layout
      draws no row last and hears no sentence.
- [x] `record-set.test.ts`: the same actions as the Table list (name, number,
      ceiling, toggle, level, text, modifier, delete, open state, **Add**'s
      landing) on a sorted list each reach the record drawn; a grouped list sorts
      inside each group and keeps the group order; the sort line is drawn only
      while sorted, after a **Group by** problem line, and is what the button's
      `aria-describedby` names; an unreadable record goes in the tail; an added
      record is held last in its group while focus is inside it, and is released
      by a pointer press after its `click` and by a key at once, each test
      asserting the announcement `Moved to record N of M` fires exactly once and,
      for the key route, that focus stays on the control moved to; a key edit that
      regroups on a sorted list still lands focus through `awaitingKeyEdit`.
- [x] A view test: the sheet view passes the pair outside compare and not inside
      it, and the snapshot view never passes it.
- [x] A view test, **closing compare restores the sort and the scroll**: a sheet
      with a sorted Table scrolled down and scrolled sideways, and a sorted Record
      set, opens compare (both lists draw in the note's order, no button) and closes
      it. Afterwards both lists are in the sorted order again, the sheet's
      `scrollTop` and the Table's `scrollLeft` are what they were when compare
      closed, and the stored entry is byte-identical throughout.
- [x] `stub-icons.test.ts` (or its equivalent) knows the three new icons.

### Held by looking (`npm run harness`, then `npm run harness:shot`, then `/design-review`)

- [x] `sheet-sorted-light` and `-dark`: a Table sorted by two keys (arrows and
      ranks in the headings, one under a hidden-heading ring column) beside the same
      Table unsorted, and a Record set sorted, with its line, beside a grouped one
      sorted inside its groups.
- [x] `sheet-sorted-panel` and `-panel-dark`: the panel open over a Table with two
      keys, and over a Record set unsorted.
- [x] `sheet-sorted-narrow` at 380: the name heading's button does not push the
      heading text out, and the panel takes the phone regime.
- [x] `sheet-sorted-forced-colors` and `sheet-sorted-contrast-more`: the button, the
      marks and the line stay legible. The button at rest takes the theme's
      `--text-muted`, held to 3:1 as a non-text glyph (WCAG 1.4.11, D7).
- [x] Every existing shot with a Table or a Record set changes by the button alone
      on a fine pointer. On a coarse pointer a Table's heading row also grows to the
      button's coarse size (D7), and the rows below it move down by that much. The
      design review confirms that nothing else moved, and that the add control's
      label is still centred in a Record set's foot wherever it fits.

### By running it (`npm run vault:check -- sorted-entries`)

`vault-check/checks/sorted-entries.mjs`. It reads the value of
`sheetsmith-sort:Table variations` and `sheetsmith-sort:Record variations` before
it starts and puts each back after it ends, `null` where there was none, so it
leaves this device's state as it found it, as the runner does for files by hash.
Each check starts from the fixture as written below: a check that wrote restores
the files before the next one runs, and the counts below assume that.

1. **Reading writes nothing.** Sort, change a direction, remove a key and clear,
   on Sorted gear and Sorted spells. After each, the settle window passes with
   every fixture file's hash unchanged.
2. **It lasts.** Sort Sorted gear by Weight, high to low, then Item. Close the tab
   and reopen the note: same order. Reload the plugin: same order. Open
   `Characters/Tables 2.md`: its Sorted gear is in the same sort. The entry holds
   exactly the two keys.
3. **Each action reaches its row.** On the sorted Sorted gear: edit the drawn first
   row's Qty, then press the drawn third row's Worn. Each changes exactly the note
   line of the item drawn there. Arm and delete the drawn second row, and the note
   loses exactly that item's line.
4. **An edit re-sorts and focus follows.** Change Dagger's Weight from 1 to 20 and
   press Tab. Dagger is drawn first, focus is in Dagger's Bulk cell, and the status
   region reads `Moved to row 1 of 8`.
5. **A new row is held, and released by either route.** Sorted gear is sorted by
   Weight, high to low, then Item (check 2's sort, which `localStorage` keeps).
   - *Keyboard.* Press **Add row**, type `Anvil`, press Tab twice, past Qty to
     Weight, type `50`, press Tab.
     Anvil is still drawn last, with focus in its Bulk cell. Press Shift+Tab three
     times, through Weight and Qty to the name, and Anvil is still last. Press
     Shift+Tab once more, which takes focus out of the row. Anvil is at once drawn
     first, focus is on the control that Shift+Tab reached (the last control of the
     row that was above Anvil), and the status region has said
     `Moved to row 1 of 9` once.
   - *Pointer.* Press **Add row**, type `Bellows`, press Tab twice, type `30`, press
     Enter. Bellows is drawn last. Press another row's Qty cell with the pointer.
     Read between the `pointerdown` and the `click`: Bellows is still last. After
     the click: Bellows is drawn second, focus is in the Qty pressed, and the status
     region has said `Moved to row 2 of 10` once.
   - The note gained exactly the two lines `Anvil` and `Bellows`, at its end.
6. **Records.** Sort Sorted spells by Level, then Name. Light, Mage Hand, Magic
   Missile, Shield, Counter and Fireball come first in that order, then Broken
   (whose fence will not read, so it has no Level and sorts by its name) and Wish
   (`nine`). Sort `grouped_spells` by Name, and each
   group's records are alphabetical while the groups keep their order. Press
   **Add spell**, type `Aid` and press Enter: the record stays last while focus is
   inside it. Press Tab until focus passes its last control onto **Add spell**:
   Aid is at once drawn first, focus is still on **Add spell**, and the status
   region has said `Moved to record 1 of 9` once.
7. **A gone key is ignored.** Write an entry for Sorted gear whose first key is
   `Nope` and whose second is Weight, descending, through `app.saveLocalStorage`.
   Reopen the note: it is sorted by Weight, and the entry is byte-identical.
8. **Shots in the theme matrix** (`vault-check/theme-matrix.mjs`, the default theme
   and ITS Theme, light and dark): Sorted gear sorted, with the panel open; Sorted
   spells sorted; and the foot's button on Sorted spells at rest and focused. The
   muted button at rest is read for contrast in all four combinations, against
   3:1 (WCAG 1.4.11, D7).

### The documentation site (`npm run docs:build`, then the built pages)

- [x] `npm run docs:build` passes with the new recipe and the changed pages.
- [x] `site/components/table.md` and `site/components/record-set.md` each carry
      the sort bullet under **How it works**, and their live examples draw the
      button. A page test (`site/samples/samples.test.ts` or `draw.test.ts`, where
      the page examples are drawn) holds that each example draws the button and
      opens unsorted.
- [x] `site/guide/recipes.md` has a **PF2e Bulk** section with its live example and
      its two generated blocks. `site/samples/recipes.test.ts` holds two things.
      The example draws its rows in the order `—`, `L`, `1`, `2`, whatever their
      order in the note. `Total Bulk` equals the ladder's arithmetic (an L counts
      as 0.1). `site/guide/guide.test.ts` holds that the recipe's text
      names the `level` column and the computed column.
- [x] Looked at in the built site, light and dark: the button sits where the page
      says, the panel opens on a page example, and nothing persists across a reload
      of the page.

### By hand, for the owner (no review ticks these)

- [ ] VoiceOver: the button's name and description, the panel's announcement, and
      `Moved to row N of M` after the edit in check 4.
- [ ] Open a snapshot compare on `Characters/Tables.md` while Sorted gear is
      sorted, with the sheet scrolled down and Sorted gear scrolled sideways. The
      list draws in the note's order with no button. When compare ends, the sort is
      back and so is the scroll, down and sideways. Open the snapshot note itself:
      no button.
- [ ] VoiceOver hears `Moved to row N of M` once for each release in check 5, and
      not again at the rebuild that follows.
- [ ] On a second device, or after clearing the app's local storage, the same
      character opens unsorted.
- [ ] Rename `Table variations` in the file explorer, then rename it back. Under the
      new name Sorted gear is unsorted, and under the old name the sort returns.

### The throwaway vault fixture

The vault is outside the repository, so its recipe lives here (`AGENTS.md`). The
work goes in the Table and Record set fixtures, since sorting is a capability of
each and not a component of its own.

**`Sheetsmith layouts/Table variations.sheetsmith`** gains two components below the
existing two, which stay unchanged:

- `sorted_gear` ("Sorted gear"), 12 wide, 5 tall: `rowHeader: "Item"`,
  `openRows: true`, one declared row `Rations`. Columns: `Qty` (`number`,
  `total: true`), `Weight` (`number`), `Bulk` (`text`), `Worn` (`toggle`,
  `hideHeading: true`), `Load` (`level`, levels `Light`, `Normal`, `Heavy`,
  `input: 'select'`), `Value` (`computed`, `Qty * Weight`), and `Mods`
  (`modifier`, `hideHeading: true`), the column that must not be offered.
- `sorted_skills` ("Sorted skills"), 12 wide, 4 tall: closed, declared rows
  `Athletics`, `Acrobatics`, `Stealth` and `Arcana`; columns `Training` (`level`,
  `Untrained`, `Proficient`, `Expertise`, `hideHeading: true`) and `Bonus`
  (`computed`, `Training * 2`).

**`Characters/Tables.md`** gains:

```markdown
## Sorted gear

| Item | Qty | Weight | Bulk | Worn | Load | Mods |
| --- | --- | --- | --- | --- | --- | --- |
| Rations | 5 | 0.5 | L | no | 0 |  |
| [[Rope|Hempen rope]] | 1 | 10 | 1 | no | 1 |  |
| Dagger | 2 | 1 | L | yes | 0 |  |
| dagger | 1 | 1 | — | no | 0 |  |
| Arrows 05 | 20 | 0.05 | — | yes | 0 |  |
| Arrows 5 | 20 | 0.05 | — | no | 0 |  |
| Mystery box | 1 | heavy | 2 | no | 2 |  |
|  | 1 | 2 |  | no | 0 |  |

## Sorted skills

| Skill | Training |
| --- | --- |
| Stealth | 2 |
| Athletics | 1 |
```

The blank-named last row, the non-numeric `heavy`, the case pair and the `05`/`5`
pair are deliberate: they exercise the tail and the tiebreak. The `Mods` column is in
the header, empty, because the Table writes every stored column: a header without
it gains it at the first write, which would change two lines no check edited. Acrobatics and Arcana
have no line, so they are declared rows the note does not hold yet.

**`Characters/Tables 2.md`** is a second character on `Table variations` holding
only `## Sorted gear`, with the same header, `Mods` included, and three rows
(`Lantern | 1 | 2 | 1 | yes | 0 |`, `Chalk | 3 | 0 | — | no | 0 |`,
`Crowbar | 1 | 5 | 1 | no | 1 |`, each with an empty `Mods` cell), to show that one
sort applies to every character on the layout.

**`Sheetsmith layouts/Record variations.sheetsmith`** gains `sorted_spells`
("Sorted spells"), 6 wide, 4 tall: `recordName: "Spell"`, fields `Level`
(`number`), `Prepared` (`toggle`), `School` (`text`), `Uses` (`number`, `max: 3`).
The existing `grouped_spells` is the grouped case.

**`Characters/Records.md`** gains `## Sorted spells`, with eight records in this
file order: `Fireball` (Level 3, Prepared yes, School Evocation), `Shield` (1,
yes, Abjuration), `Mage Hand` (0), `Light` with no fence, `Magic Missile` (1, yes),
`Wish` (Level `nine`), `Broken`, whose fence holds `Level 3` with no colon so it
will not read, and `[[Counterspell|Counter]]` (3).

Before the first run, the build checks the pairs with `parseLayout`, and with
`parseCharacter` / `serialiseCharacter` for a byte-identical round trip.

## Commit boundaries

A plan for `/land-it`, applied once at the end and not while building.

1. `feat: Order a list's entries by keys with a stable tiebreak`. `parse/entry-order.ts`
   and its test, `record-groups.ts` taking the collator from it,
   `components/sort-reading.ts` and its test, and `SORTABLE_TYPES` in
   `column-types.ts`. No surface yet.
2. `feat: Keep a reader's sort per layout on this device`. `SortKey`,
   `PlacementNotice` and the three `RenderContext` pairs in `types.ts`,
   `view/sort-store.ts` and its test, the hold and the notice in
   `view/reader-posture.ts` and its test, and the sheet view's wiring
   (passed outside compare, never by the snapshot view, and the compare exit taking
   `sheet-posture.ts`'s path) with the view tests. No component consumes the pairs
   yet, so nothing draws differently.
3. `feat: Restore focus by an entry's stored identity across a rebuild`.
   `view/cell-focus.ts` and `view/sheet-posture.ts` with their tests. It is inert
   until something stamps a key.
4. `feat: Sort a Table's rows from its name heading`. `components/sort-control.ts`
   and its test, `interaction/entry-hold.ts`, `interaction/placement-notice.ts`,
   `ui/move-keeping-focus.ts` and their tests, `table.ts`, the stub's icons,
   `sheet.css`, and the Table tests.
5. `feat: Sort a Record set's records from its foot`. `record-set.ts`, `sheet.css`,
   and the Record set tests.
6. `test: Draw sorted lists in the harness`. The in-memory store in
   `harness/harness.ts`, its samples, and the new shots.
7. `test: Check sorted entries in the vault`. `vault-check/checks/sorted-entries.mjs`
   and any helper it adds to `drive.mjs`.
8. `docs: Record sorted entries`. `docs/SPEC.md`: §4.2's Table entry ("Declared
   rows render first…" gains "unless the reader sorts", and the sheet-view bullet
   names the button) and Record set entry (the sheet view and *Groups* bullets),
   a §8 bullet on reader sorting and where none is drawn, and the §13 `Resolved:`
   line. `docs/UI.md`: a §9 vocabulary row for "A sort a reader chose"
   (`components/sort-control.ts`, the button, marks and line, Table and Record
   set), and the button added to §6's list of controls that keep Obsidian's
   tooltip. This doc's status changes.
9. `docs: Describe sorting on the Table and Record set pages, and add a PF2e Bulk
   recipe`. Its own boundary, because it is reader documentation with tests of its
   own and builds under `npm run docs:build` separately from the spec record:
   `site/components/table.md`, `site/components/record-set.md`,
   `site/guide/recipes.md`, `site/samples/example.ts` (the optional `sort`),
   `site/samples/recipes.ts` (`pf2e-bulk`), `site/.vitepress/theme/demo/mount.ts`
   (the in-memory pairs), and the tests in `site/samples/` and `site/guide/` named
   above.

## Deliberately not doing

- **A current-turn marker and Next turn on a Table, an Acted flag per row, and
  triggers that fire on one row's turn.** A later turn-order feature builds on this
  sort, and its likely first need is (c), an author's default on top of this (§13
  point 3). The key shape and the empty-list-means-chosen rule are kept for it.
  Nothing else is designed for it.
- **Drag to reorder, or any write that changes the note's order.** The note is the
  order, and Obsidian's editor moves a line.
- **A `select` column on Table** (§13 stays open) and **compare marking a Table's
  rows rather than the whole Table** (§13 stays open).
- **Sorting Card set, Roster or Stat block.**
- **Pressing a column heading to sort.** Deferred, not refused. It has no touch
  route to a second key, and it would be a second way to do one thing. A Record set
  has no headings to press. Trigger: readers asking for a one-press sort on a
  Table, once the panel has shipped.
- **An author switch to withhold the button.** Trigger: a layout where the button
  is clutter on many small Tables, seen in the 5e starter after this ships.
- **A sort in compare, in a snapshot's view, on the canvas or in the picker's
  preview** (D14), and **a persisted sort on the documentation site**, whose
  examples keep theirs in memory.
- **Following a component id rename, a layout rename or a column key rename** (D13,
  §13 point 2).
- **Keeping the sort of a component removed and restored** when a write prunes it
  in between (D13). Accepted by the owner.
- **A custom order for text cells**, such as PF2e Bulk in a text column. Bulk, drawn
  as Bulk, sorts correctly only through a `level` column (D5), which the owner
  accepted.
- **Carrying a Record set's own list scroll across compare**, or across any
  rebuild. That is `docs/BACKLOG.md`'s existing row, unchanged here (D14).
- **Sorting by a `modifier` column, or by a value a modifier adjusted** (D1).
- **Live re-sorting while a value is typed** (D10).
- **A hint on a held row** saying it will move. It is drawn last while focus is
  inside it, and it moves, announced, as soon as the press or the key that took
  focus out of it has finished (D11). That is the whole of the hold.
- **Syncing a sort between devices**, which is persistence (4), not taken.
- **Cleaning up a renamed layout's old entry.** It is a few bytes, and no API lists
  the vault's keys.
- **An ARIA form for a sort on several keys.** None exists. `aria-sort` stays on the
  first key, and the sentence carries the rest.
