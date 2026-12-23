# Snapshot banner

Status: shipped (landed into `release/0.13.0`, 2026-12-13). Approved 2026-12-11 (the full design, with the owner's rulings below); amended by the owner 2026-12-12 (§ Owner amendment: one, two or three rows) and 2026-12-13 (§ Owner amendment: three rows at every desktop width, which supersedes the one-row and two-row wrap)
Board card: The compare banner reads as debug chrome, not a heading (`docs/BACKLOG.md` § UI). The row closes when this lands.

Redesigns the banner a snapshot draws above the sheet, in both places it
appears: compare (`docs/features/snapshot-compare.md` § The banner, § The
**Layout changed since** strip, § Phone width) and the snapshot view
(`docs/features/character-snapshots.md` § The snapshot view). Where this spec
and those sections disagree, this spec wins. The parts it does not mention
stand: the switch and its amendment (`docs/features/snapshot-switcher.md`), the
marks on the sheet, read-only, the save guard, and every way to leave.

**The direction is the owner's pick of three, shot in the real app
(2026-12-11).** It is direction C, *the title and the change list*, with three
changes from the owner:

1. C's content sits inside direction A's panel: a bordered box with its own
   fill. Together with C's *Snapshot · 21 days ago* chip, that box is the
   signal that this is the past.
2. B's two-state segmented control, **Marked | Clean**, replaces C's *Marks*
   dropdown. Both states are visible, one press flips them, and the state can
   be read without opening anything.
3. There is no second *Snapshot* label before the Changes button. On a phone
   the button reads *10 changes*, not *10 ˅*, and the history icon before it
   goes to make room.

**C's Changes list is the one place that lists differences and layout
changes.** It names each entry's category in words, and a press on an entry
jumps to it.

**The owner's rulings on the draft (2026-12-11).** The full design was
approved with these:

1. **Refused: Back to now beside the name on desktop.** On desktop it stays in
   the pinned line, at the end of the stepping group, so the worded exit is one
   press away at any scroll position. On a phone it stays on the heading line,
   as decided. One button is reachable per width, as today (§ Back to now).
2. **Accepted:** *changes* everywhere. Compare has not shipped (it is on
   `release/0.13.0`, unreleased), so no released wording changes.
3. **Accepted:** the legend goes.
4. **Accepted:** a native radio group named *Marks*.
5. **Accepted:** the Escape fix in `ui/anchored-panel.ts` is its own fix
   commit. Its test covers every caller of the shared panel, and the land
   summary names it as a fix outside the banner.

## Owner amendment (2026-12-13): three rows at every desktop width

**The owner reviewed the real app and redrew the desktop panel.** This section
wins over every section below, the 2026-12-12 amendment included: its one-row
and two-row wrap is retired, and with it the 818px question (one row at 1280px
needed the sidebars closed). The phone keeps its decided three rows, with the
new arrows. The snapshot view's panel is unchanged.

```
Level 5 ⌄                                   ↺ Snapshot · 21 days ago
November 20, 2026, 7:00 PM
[10 changes · layout changed ⌄] ← →           [Marked | Clean] [Back to now]
```

**Desktop, every width, three rows:**

1. **The name and the chip.** The name and its chevron at the start, the
   heading one column on desktop (owner, design re-check N1: the phone's
   Back to now column was empty there, 8px of dead room before the chip); the chip
   at the panel's top-right corner, its top and end edges on the panel's
   content box. The banner is a two-column grid, `minmax(0, 1fr) auto`, the
   heading in the first column and the chip in the second, `align-items:
   start`.
2. **The date under the name.** In the switch it is the block's second grid
   row (`grid-column: 1 / -1`, `justify-self: start`), over the name's track,
   the chevron's, and a third, `minmax(0, 1fr)`, that takes only the date's
   width past the other two, so the date never widens the chevron's column
   and starves a cut name (design re-check N1); without a switch, the
   banner's own meta in the banner's second row. **The name, the date and the
   chevron stay one press target for the switch**, the select stretched over
   the whole block; every fixed switch decision holds
   (`docs/features/snapshot-switcher.md`). The chip stays outside it.
3. **The controls line.** **Changes**, then **Previous** and **Next** directly
   after it, at the start; **Marked | Clean**, then **Back to now**, at the end
   (`margin-inline-start: auto` on the modes). Back to now stays last. The
   DOM order is the screen order, so no `order` is needed.

**Previous and Next are arrows**, `arrow-left` and `arrow-right`, named
*Previous change* and *Next change*. The phone takes the same arrows and
otherwise keeps its three rows (§ Phone width as amended 2026-12-12).

**The count's reserved width is inside the button.** The slot holds the button
and two hidden copies in one grid cell, as before; the button now stretches
across the slot (`justify-self: stretch`), its words at its start and its
chevron at its end, an empty flexible `::before` between them (`order: 1`,
the chevron's `::after` `order: 2`). So no gap opens between the count and the
arrows, and the arrows never move on a step or a pick. *No changes* as plain
text holds the same reserved width, since the copies size the slot whichever
child is drawn.

**How the reserve holds across picks.** The copies no longer read this
compare's total. They read the count's two forms at **999**, *999 changes ·
layout changed* and *999 of 999 · layout changed*, suffix always on
(`RESERVED_TOTAL`, `view/compare-changes.ts`). The reserve is then the same
for every compare whose total is 999 or less, whatever its total and whether
its layout changed, so a pick between any two such snapshots moves neither
the count nor the arrows. **It moves only when a compare has 1,000 changes or
more**: the copies then read that total, the slot widens by the extra digits,
and the arrows move by that much, on that compare alone. The cost is room: at
two digits the button is a few digits and a suffix wider than its words,
which the flexible gap before the chevron takes. At a narrow desktop the slot
still gives way by the suffix, the copies with it.

**Stuck, the line is a card.** The controls line keeps the panel's look when
it sticks: the panel's corner radius, its border, its fill and its side
insets, never a flat full-width band. How:

- **The line's own box is a strip of the page.** It spans the view's whole
  width on `--background-primary`, opaque, with the sheet's cap in its inline
  padding. Stuck, flush at the scroller's top, it covers the scroller's top
  across its whole width, so the sheet never shows beside the card or through
  its rounded corners.
- **The card is the line's `::before`**, absolutely placed at the cap's inset,
  the banner's width, `z-index: -1` and no pointer. At rest it is the panel's
  footer: side and lower edges and lower corners, no top edge, under the
  banner. `.is-stuck` adds the top edge and the two top corners, so stuck it
  is a whole card. Every stuck change is paint on that absolute box, so
  sticking moves nothing and the line stays 44px.
- **In forced colors** the card's edges are real borders, which the mode
  repaints in `CanvasText`; no stand-in edge is drawn.

**The line is 44px at every width, at rest and stuck**: `--size-2-3` above and
`--size-4-2` below its 30px controls on desktop, its 44px targets with no
padding on a phone.

**Removed, and why:**

- **`markOneRow`, `ONE_ROW_CLASS` and `ROW_HEIGHT`** (`view/switch-fit.ts`),
  and `.sheetsmith-compare-one-row` with `--sheetsmith-compare-row-height`.
  They read which wrapped line the controls landed on and wrote the row's
  height for the paint. There is no wrap now, so there is nothing to read.
  `fitBanner` keeps only the switch-fit, and the session's leave no longer
  clears the class.
- **The view-level wrap** (the compare view's `display: flex; flex-wrap:
  wrap` and its children's flex sizes). The view stacks as any sheet does.
- **The stuck one-row band** and the `::before` reaching back `100cqi`, which
  painted the panel's colour edge to edge. The card and the page strip
  replace it.
- **The line's inset `box-shadow`**, the stuck lower rule. The card's own
  lower edge is it now, at rest and stuck.
- **The forced-colors stuck `::after`**: it stood in for the shadow, which
  forced colors drops. Real borders need no stand-in.
- **The `100cqi` cap token**, back to `100%`. It was needed only because the
  one-row line's `::before` was not the sheet's width. The line is the view's
  full width again, so `100%` reads against the right box.

**Kept:** the switch-fit (`fitSwitchName`, `createSwitchFit`), which still
ends the name's column at the ellipsis so the chevron follows it, wherever
the name is cut: a long name at a narrow desktop and on a phone. The
`ResizeObserver` on the view that runs it. The page strip's `top: calc(-1 *
var(--size-4-3))` and `.is-stuck` from `markStuck`.

**Supersedes:** in § Owner amendment (2026-12-12), the three layouts' wide and
medium rows, § What decides it, § Which row the line landed on, § The one-row
sticky, the 44px rule's one-row centring, § At rest and § Stuck as one box,
§ Where the switch-fit's room comes from on one row, the switch's three-column
grid (now the name and the chevron, then a third track that takes only
the date's width past them, the date the second row across all three), the count's slot copies
reading this compare's total, the `100cqi` token, the stuck lower edge fix,
and rules 2, 3 and 5 of § Rules this bends. § Stuck below (the lower rule).
§ Back to now's "one `--size-4-2` gap after the modes, not pushed to the far
end" and § The footer's "Nothing is pushed to the far end": the modes and
Back to now now sit at the line's end.
Rule 1 (the phone's date outside the press target) and the phone's rows
stand.

## Owner amendment (2026-12-12): one, two or three rows

*Superseded in large part by § Owner amendment (2026-12-13), above*: the
desktop panel is three rows at every width, and nothing below about one row,
two rows, `markOneRow` or the `100cqi` token holds. The phone's three rows,
the 44px line and the count as one phrase stand.

**Vertical space is Sheetsmith's scarcest resource** (owner, after the real-app
review). The compare panel spent four rows (chip, name, date, controls) where
the horizontal space was mostly empty. It now takes as few rows as its width
allows. This section wins where the sections below disagree; each place it
supersedes is listed at its end. The snapshot view's panel is unchanged.

**The three layouts:**

- **Wide, one row, where the whole line fits.** The chip, the name with its
  chevron, the date inline after the name in `--text-muted` on the name's
  baseline, and, at the row's end, the controls: **Changes**, **Previous**,
  **Next**, **Marked | Clean**, **Back to now**.
- **Medium, two rows.** The chip, the name and the date on one line; the
  controls line under it.
- **Phone, three rows** (the `sheetsmith-sheet` container at 480px or less, as
  before). The chip and the date merge into one line, the history icon, the
  age and the date (*⟲ 21 days ago · November 20, 2026, 7:00 PM*); then the
  name with **Back to now**; then the controls line. *Snapshot ·* leaves the
  chip's sight there and stays in what is read, and the meta line is not
  drawn, so the date is drawn and read once.

**What decides it: the wrap is the fit.** In compare the view, which is the
scroller, lays out its children as a wrapping flex row (`flex-wrap: wrap`,
`align-content: flex-start`). The banner's base size is its whole one-line
content: chip, whole name, chevron, date. The controls line's is its
controls. The grid's is 100%, so it always takes a line of its own. The line
therefore sits beside the banner exactly when both fit whole in the sheet's
width, and wraps under it when they do not. That is the banner's own width
deciding, never the window's, and the count's digits, the locale's date, the
name's length and a snippet's cap all count, with no threshold to tune.

- **One row means every part whole, the name included.** A long name puts the
  panel on two rows even at a width where a cut name would have fitted beside
  the controls. That is deliberate: no CSS gives an item a base size smaller
  than its content and lets it grow back to it, and a fixed name floor would be
  a guess at a theme's font.
- **At 1280px with the left sidebar open, the panel is two rows.** The sheet
  is then 818px (measured in the vault run), and the whole line against
  *Level 5* needs about 1,050px. One row needs the sidebars closed, or a wider
  window. The vault check closes them to measure one row at 1280.

**Which row the line landed on is read, not guessed.** CSS cannot ask which
line a wrapped item is on, and the panel's paint depends on it. So
`markOneRow` (`view/switch-fit.ts`) compares the line's and the banner's boxes
across the inline axis, which sticking never moves: beside the banner, the
line starts where the banner ends. It sets `.sheetsmith-compare-one-row` on the
view. **The class changes paint, the block axis and the line's own alignment,
never an inline size the wrap reads**, so it cannot move the line back:

- the banner gives up its end border, and its 1px goes to its end padding;
- it regains its lower edge and lower start corner, and its lower padding
  becomes `--size-4-3`;
- the line's content moves to its end, and its block padding is split evenly
  so its controls sit at its middle (the same 44px);
- the line's `::before` reaches up and down to the row's full height, read
  from `--sheetsmith-compare-row-height`, which `markOneRow` writes as the
  banner's height. That property is a paint input only.

It runs on every compare draw and on every resize of the view, through the
view's second `ResizeObserver`, which now watches the view rather than the
heading line. The observer is the same one that refits the switch's name.

**The one-row sticky (the hard part).** The controls line stays a direct
child of the scroller, so `position: sticky` holds against the whole view as
before. The banner and the line are sibling flex items **pulled onto one visual
row by the wrap**, not nested.

**The 44px rule** (owner ruling, 2026-12-12, refusing a 57px line). The pinned
line is 44px on one row as on two, and nothing changes height when it sticks.
**The row's height comes from the banner.** The line is centred in it
(`align-self: center`, at every width, so a two-row line is the same box) and
is never stretched to it. Centring holds: measured in Chrome against the real
stylesheet, the line is 44px at rest on one row, centred in the banner's 57px
row, and 44px stuck. The vault check asserts 44px stuck on one row and on two.
**At 380 too** (owner ruling, 2026-12-12, on a 62px phone line): the phone's
line is its targets' height, 44px. The line has no block padding there, and
the **Marked | Clean** track no frame: the two segments are themselves the
44px targets, so the track is 44px and the line is. The vault check asserts
44px at 380 at rest and stuck, with each mode still a 44 by 44 target named
*Marked* and *Clean*.

- **At rest the panel reads as one box.** The banner paints the panel's start:
  its top, start and lower edges, and its start corners. **The line's
  `::before` paints the end, at the row's full height**: it reaches past the
  44px line, up and down by half the difference
  (`inset-block: calc((100% - var(--sheetsmith-compare-row-height)) / 2)`). It
  draws the top, end and lower edges and the end corners, with no start edge.
  The row's height is the banner's, written by `markOneRow` as a paint input,
  since no CSS lets a pseudo-element read a sibling's height. Both use the same
  fill and meet with no gap, so the seam cannot be seen. The banner was not
  made to paint it: it sits above the line in paint order (below), so a paint
  of its own reaching under the controls would cover them.
- **Stuck, it reads as one box too.** The line sticks flush with the
  scroller's visible top (`top: calc(-1 * var(--size-4-3))`, as landed) while
  the banner scrolls away beside it. Its `::before` then reaches back to the
  sheet's start edge (`inset-inline-start: calc(100% - 100cqi)`, the sheet's
  width before the line's end). It draws:
  - the panel's fill across the cap;
  - the page's colour in the gutters either side, as two inset shadows a
    gutter wide;
  - the lower edge under all of it.

  The pinned band is the panel's colour from edge to edge, as the two-row
  line's is. The banner sits above the line in paint order
  (`position: relative; z-index: 4`). So while it scrolls away, the band shows
  only below it, and no card ever shows beside the stuck controls. The band
  takes the pointer: a press beside the controls lands on the line, never on a
  card hidden under it.
- **The sticking is the landed mechanism**: `markStuck` sets `.is-stuck`, and
  every stuck change is paint on the `::before` or a box-shadow, so sticking
  changes no size.

**Where the switch-fit's room comes from on one row.** The name shares the
row with the chip, the date and the controls. The banner's width is the row
less the line's base size (the line grows only into what the banner leaves).
The name's column is that width less the chip, the chevron and the date. On one
row the name is always whole, by the rule above, so the fit sets no width
there. It cuts on two rows, where the name shares its line with the chip and
the date at narrow desktop widths, and on a phone, beside **Back to now**.

**The switch's grid.** The block is one row of three columns:
`minmax(0, max-content) auto auto`, holding the name, the chevron and the
date, the date `white-space: nowrap`, `--size-2-2` after the chevron. On a
phone the date column goes. The select is still stretched over the whole
block, so on wide and medium widths **the whole heading (name, date and
chevron) is one press target**. The chip stays outside it. The block's
`max-width` is its column plus the `--size-4-2` its negative start margin hands
back: at a plain 100% the box came out that much narrower than its content
where the column is the name's own width, as on one row, and cut a name that
fitted.

**Kept, unchanged.** These all hold at every one of the three layouts:

- the chip as the past-signal;
- the stretched native select, kept across picks, focus staying on it, named
  *Compare with* with the name as its value, and the date ordinary text in the
  accessibility tree;
- the forced-colors opt-out;
- Back to now last on the pinned line on desktop, and on the phone's name line
  with its own presses;
- the chevron within 8px of the name's ink;
- no layout shift between any states (hover, focus, step, Clean, list open,
  stuck).

**The count reads as one phrase** (owner fix). Before this, the count's cell
was as wide as its wider form, so after a step there was a gap inside the
button: *1 of 10* then empty cell, then *· layout changed*. Now the button
holds only what it says, and **the place is held by a slot, not the button**
(`.sheetsmith-compare-changes-slot`). The button and two hidden copies of it
share the slot's one grid cell. The copies are `visibility: hidden`, `inert`,
`aria-hidden` and out of the tab order, and they read the count's two forms
at this total, suffix and chevron included. The slot is as wide as the wider
from the first draw, so a step never moves **Previous** or **Next**. The space
between Changes and Previous is what changes.

| | Before the first step | After a step |
| --- | --- | --- |
| Layout changed | *10 changes · layout changed* | *1 of 10 · layout changed* |
| Layout unchanged | *10 changes* | *1 of 10* |
| No marked places | *Layout changed*, or *No changes* | (no steps) |

The count never truncates. At a narrow desktop width the slot is what gives
way, by the suffix, its copies with it. On a phone the suffix is not drawn and
stays in the name (*Changes, 1 of 10, layout changed*).

**The cap's default is now `100cqi`, not `100%`.** On one row the line's
`::before` is not the sheet's width, so a percentage there read against the
wrong box. `100cqi` is the sheet's own width wherever the cap is used, since
the view is the container. It is still a length, never `none`.

**Fixed on the way: the stuck lower edge was hidden.** The footer's `::before`
paints over the line's own background, and the inset shadow is part of that
background. So on two rows the stuck line's edge could be seen only in a
snippet's gutters. The stuck `::before` now draws the edge itself.

**Rules this bends**, for the owner:

1. **On a phone the date is outside the switch's press target.** It moved into
   the chip, so a phone's press target is the name and the chevron. The
   whole-heading target holds on wide and medium widths.
2. **One row needs the whole name** (above). A long name gives two rows.
3. **One row at 1280px needs the sidebars closed** (above). The owner's 818px
   sheet at 1280px is two rows. The vault check's report-only step measures
   what one row needs there, part by part (§ Vault check).
4. **A script reads the row**, beside the one that fits the name. The layout is
   CSS. The script only says which layout CSS chose, and the row's height, so
   the paint can follow.
5. **§ Between the phone and the wide layout's "no third regime" is
   replaced**: the wrap makes one and two rows one regime with two outcomes.

**The owner's rulings on these (2026-12-12).** Accepted: rule 1 (the phone's
date outside the press target), rule 2 (one row needs the whole name), the
`100cqi` token, and the second script. **Refused: a 57px pinned line on one
row.** The draft stretched the line to the banner's height. The line now keeps
its 44px, centred in the row (§ The 44px rule, above).

**Supersedes:** § The panel (the banner as the panel's upper part, the 12px
between date and footer, the cap's `100%`); § Stuck (the edge drawn on the
`::before`, and the one-row band); § The heading (the date under the name); §
The footer (the count's sizer cell); § Phone width items 2 to 4 (the chip and
the date are one line, and the heading line has no date); § Between the phone
and the wide layout; § Space (the name-to-date step is gone, and inside a row
the chip, the name and the date sit a gap apart). `docs/UI.md`'s cap bullet
follows the token.

## Model question

None. The work is presentation only. Nothing is stored, no note format
changes, and no SPEC §13 question is touched. The §4.1 contract does not grow:
the name and detail the Changes list needs per marked place come from the
compare's own decoration pass in `view/`, from data that pass already reads (§ Where a
place's name comes from). Constraints 3 and 4 hold trivially, because nothing
writes.

## What it does

A snapshot's banner becomes one contained panel above the sheet. The panel
holds:

- a *Snapshot · 21 days ago* chip;
- the snapshot's name at the note title's size, with its date under it;
- while comparing, a pinned footer with a **Changes** button, **Previous** and
  **Next**, and a **Marked | Clean** control.

The Changes button opens one list of every marked place and every layout change
since the snapshot, each entry in words, and a press on an entry goes to that
place. **Back to now** ends the pinned line on desktop and sits beside the
name on a phone, as today. The snapshot view
draws the same panel with no footer.

## Smallest version

A restyle with no new list. The panel, the chip, the name at title rank,
**Marked | Clean** in place of **Hide marks**, and *Comparing* dropped from the
date line, with the count, the key and the strip kept as they are, inside the
panel.

It gives up the Changes list, so the key stays a dot-separated sentence and the
strip keeps *+N more* growing in place (points 6 and 4 of the owner's review
stay open). It also gives up the change wording. Offered for the owner's choice. The design below is
the full one.

## Design

### What the owner's review named, and where each is answered

1. **No surface.** The panel (§ The panel).
2. **The name was the weakest text.** It is now the note title's rank (§ The
   heading).
3. **Dead space.** There is no key band and no strip in the flow, and the
   gaps form one rhythm (§ Space).
4. **Controls far apart.** The footer is one cluster at its start, with Back
   to now at its end on desktop rather than across the width (§ The footer,
   § Back to now).
5. **Hide marks hid its state.** **Marked | Clean** (§ Marked | Clean).
6. **Legend as a sentence, strip as a dump that pushes the sheet.** Both live
   in the Changes list, which floats over the sheet (§ The Changes list).
7. **Phone: a stranded dot, and a chevron far from the ellipsis.**
   *Comparing* leaves the date line, and the chevron's gap is measured
   (§ Phone width).

### The panel

**The banner is one surface, distinct from the sheet.** It has a
`--background-secondary` fill, a 1px `--background-modifier-border` border and
`--radius-m` corners. It is held to the sheet's width cap
(`--sheetsmith-sheet-max-width`), as the banner always was. Padding is
`--size-4-3` block and `--size-4-4` inline. Below the panel and before the grid
is `--size-4-3`.

**The cap is a length, and its default is `100%`, not `none`** (real-app
finding; the default is `100cqi` since the owner amendment, 2026-12-12). The footer's paint and the controls' inset are `(100% - cap) / 2`,
and `none` there is invalid when computed: the line's padding fell to 0 and
the paint to its 2px of side borders, so the controls started 12px left of the
panel's text and a 1px stub hung under its edge. `100%` means "no cap" wherever
it lands. The vault check asserts the footer's fill is the panel's, its edges
are the panel's, and the first control starts at the panel's content.

**How it says "the past".** It says it two ways, and both carry it without
colour:

- **The box.** A contained region is the plainest "this is not the sheet" cue
  the app already uses (callouts, embeds, the properties block).
- **The chip's words.** *Snapshot* and an age.

**Accent is refused** for the panel and the chip, because on this sheet accent
means "different now" (`docs/UI.md` §9, *A value different now than in a
snapshot*).

**It shares the card's surface tokens**, which a card also uses. The owner
picked it from shots in which it sits beside cards. It reads as the banner, not
a card, because of its width, its chip and its title. A reviewer who finds the
two confused records it for the owner. The surface is not changed silently.

**This reverses `docs/UI.md`'s "a heading, not a warning: no fill, no
border"**, which is written in the §9 row *A drawn note that cannot change* and
in the CSS comment above `.sheetsmith-snapshot-banner`. Both are rewritten
(§ UI.md changes). The banner is still not a warning: it has no error colour,
no icon of alarm, and no accent.

**In compare, the panel is two siblings joined to look like one**, because the
controls line must stay a direct child of the view for `position: sticky`
(`snapshot-compare.md` § The banner):

- **The banner** (`.sheetsmith-snapshot-banner`) is the panel's upper part. It
  has its top and side borders, top radii, and no bottom border or margin.
- **The controls line** (`.sheetsmith-compare-controls`) is the panel's
  footer. It keeps its rule as landed: opaque `--background-primary` across
  the whole scroller, with the sheet's cap as its inline padding. It paints
  the footer with a `::before`, absolutely positioned at the cap's inset,
  `z-index: -1`. The `::before` carries the same fill, the side and bottom
  borders, and the bottom radii.
  - Its content's inline padding is the cap padding plus the panel's
    `--size-4-4`, so its first control lines up with the name.
  - The banner's lower padding is `--size-2-3` and the line's upper padding is
    `--size-2-3`, so the date and the footer sit 12px apart.
  - The `::before` takes no pointer, and it sits at the same width as the
    banner, so the seam between them is invisible.

**In the snapshot view the panel is the banner alone**: all four borders, all
four radii, `--size-4-3` padding at its foot, and no footer. It is not sticky,
because it has nothing to step through. That was the shipped reason, and it
stands.

### Stuck

**The footer stays the panel's colour while it is pinned**, so the past signal
stays on screen while the sheet scrolls under it.

- **At rest** it looks as above.
- **Stuck** (`.is-stuck`, set by `markStuck` as today), the `::before` is a
  card of its own (owner amendment, 2026-12-13, which replaced the dropped
  side borders and the inset lower rule): it adds the top edge and the two
  top corners to the side and lower edges and lower corners it has at rest,
  at the panel's fill, radius and side insets. The line's own box behind it is
  a strip of `--background-primary` across the scroller, so nothing of the
  sheet shows beside the card or through its corners.
- The line stays flush with the scroller's visible top
  (`top: calc(-1 * var(--size-4-3))`), exactly as landed.

Every one of these is paint on an absolutely positioned pseudo-element, so
sticking changes no size.

### The heading

**The order, top to bottom: the chip, the heading line, the date.**

- **The chip** (`.sheetsmith-snapshot-chip`) reads *Snapshot · 21 days ago* in
  compare and *Snapshot · 21 days ago · Read-only* in the snapshot view.
  - Its parts: a `history` icon at `--icon-xs` (`aria-hidden`), then the
    words, in `--font-ui-smaller` and `--text-muted`.
  - Its box: `--background-primary` fill, a 1px `--background-modifier-border`
    edge, `--radius-s` corners, and `--size-2-1` by `--size-2-3` padding. The
    fill lifts it off the panel.
  - `width: fit-content`, with `--size-4-2` below it. It does not wrap at 380px
    for any age moment writes in English.
  - The age is the locale's `moment(taken).fromNow()`, written at each draw.
    It does not tick (§ Deliberately not doing). Where `taken` is missing or
    unreadable, the age part is left out: *Snapshot* or
    *Snapshot · Read-only*.
  - It is plain text, in the accessibility tree, outside the switch's press
    target, and read before it.
- **The heading line** (`.sheetsmith-snapshot-heading`) keeps its two-column
  grid: the name or switch in `minmax(0, 1fr)`, and on a phone **Back to now**
  in `auto` (§ Back to now). On desktop, and in the snapshot view, it is the
  name alone.
- **The name at the note title's rank** (point 2). A new class,
  `.sheetsmith-snapshot-title`, sets the rank:
  - size `--inline-title-size`, weight `--inline-title-weight`, line height
    `--inline-title-line-height` (1.2 where the theme gives none);
  - colour `--text-normal`, no transform, no letter-spacing.

  It replaces `.sheetsmith-component-label` on the plain label
  (`drawPlainLabel`'s class pair) and on the switch's wrapper. The switch block
  keeps everything the amendment fixed: the select stretched over the name,
  the chevron and the date; *Compare with* as its `<label for>`; the name as
  its value; the date as ordinary text after the select; the hover fill; the
  one ring; and the forced-colors opt-out with its `Highlight` ring. The date
  line's own rule, which mirrored the label's inherited half, now resets only
  what the title rank sets on the block (size, weight, line height).
- **The chevron stays the sheet's select chevron** at `--font-ui-small`
  (fixed). It does not grow with the name, and it is centred on the name's
  line.
- **The date line** keeps `--font-ui-small` and `--text-muted`, `--size-2-1`
  under the name.
  - **In compare it is the date alone.** *Comparing* leaves it, because the
    chip and the panel say it, and with one part the line has no separator to
    strand (point 7).
  - **In the snapshot view it is the date · *Snapshot of [[Aramil]]***, the
    link painted as today. *Read-only* moves to the chip.
  - Where the snapshot names no character, the line is the date alone, since
    the chip already says *Snapshot*.
  - `drawMeta` and its part-holding wrap are unchanged.

### Back to now

**One button reachable per width, placed as today** (owner ruling 1):

- **On desktop, last in the pinned line**, at the end of the stepping group
  (§ The footer). The worded exit is one press away at any scroll position. It
  is not also drawn beside the name.
- **On a phone, at the heading line's end**, as decided
  (`snapshot-compare.md` § Phone width). This keeps the pinned line to one row
  of 44px targets.

**The two-button mechanism stays, as landed.** It is not replaced by one node
moved per width, for these reasons:

- One node cannot be moved between the pinned line and the heading by CSS. The
  line must stay a direct child of the view for `sticky`, the heading is the
  banner's, and `display: contents` would make the whole view a grid.
- Moving it by script on a container resize would reorder the DOM under a
  reader's focus.

How it works:

- **Two buttons.** `.sheetsmith-compare-back-line` ends the controls line, and
  `.sheetsmith-compare-back-banner` ends the heading line.
- **One drawn per width.** Each is `display: none` where the other is drawn,
  which takes it out of the tab order and the accessibility tree.
- **One shared leave.** Both are made by one `backButton` helper and call the
  same leave.
- **The test that only one is ever reachable stays.**

**On a phone Back to now keeps its own presses**, as landed:

- It has its own grid column, so the switch's select ends at the column gap
  and never covers it.
- It is at least 44px.
- It is aligned to the name's 44px row (`align-self: start`).

**On desktop it is an ordinary app button at `--input-height`**, `flex: none`.
It sits one `--size-4-2` gap after the modes, not pushed to the far end. Its
look is the app's own button on the footer's fill. Under the stuck line it
stays where it is, so leaving is the same press scrolled or not.

The pane header's accent `history` icon, **More options → Back to now** and Esc
are unchanged.

### The footer

**One cluster at the start of the controls line, in DOM order = screen
order:** **Changes**, **Previous**, **Next**, **Marked | Clean**, then on
desktop **Back to now** (§ Back to now). The gap between them is
`--size-4-2`. Nothing is pushed to the far end, and there is no *Snapshot*
label and no icon before Changes (owner change 3).

- **Changes** (`.sheetsmith-compare-changes`) is an app button at
  `--input-height`, `--font-ui-small`, `tabular-nums`, with the sheet's one
  chevron, pointing down, after its words. The `::after` joins the chevron
  selector list (`docs/UI.md` §9).
  - Its words before a step: *10 changes*, *1 change*, *No changes*. Where the
    strip has entries, *· layout changed* follows them, a space each side of
    the dot (*10 changes · layout changed*): the suffix is `white-space: pre`,
    since as a flex item its leading space was dropped. Where there are no
    marked places but the layout changed: *Layout changed*.
  - After a step: *3 of 10*.
  - **The count never truncates, at any width** (owner ruling). The count is
    its own span, `flex: none`. **What gives way, in order:**
    1. the name, which ellipsises as it always has;
    2. the *· layout changed* suffix, a span with `min-width: 0`,
       `overflow: hidden`, `text-overflow: ellipsis`, which shrinks to
       nothing before anything else on the line does;
    3. below the phone threshold, the suffix is not drawn visually (§ Phone
       width).

    The button, the steppers, the modes and Back to now are each
    `flex: none`. On desktop the fixed part of the line is the count with its
    chevron, two steppers, the modes, Back to now and four gaps: about 435px
    at three digits. That fits the narrowest desktop panel (481px of sheet,
    449px of content), so the line is one row from 481px up. The suffix,
    which is not counted in that figure, is what gives way. The vault check
    asserts this at the narrow width.
  - **Its width never moves the steppers.** A slot holds its place, as wide
    as two hidden copies of the button reading `${total} changes` and
    `${total} of ${total}`, so a first step, a later step and a mode flip
    never shift **Previous** or **Next** under the pointer, and the button
    itself hugs its words (§ Owner amendment, 2026-12-12; this replaced a
    sizer inside the button, which left a gap after *3 of 10*).

  - **Its accessible name is its visible words**, led by a visually hidden
    *Changes,* where the words lack it (after a step: *Changes, 3 of 10*).
    That satisfies WCAG 2.5.3, the label in the name. It also carries
    `aria-haspopup="dialog"`, `aria-expanded`, and, while the list is open,
    `aria-controls`.
  - **With no marked places and no strip, *No changes* is plain text, not a
    button** (design wave, D3, the owner's lean on Session 12). The chevron
    is the one thing saying a word opens a list (`docs/UI.md` §9), and there
    is no list to open. So: no chevron, no button fill, no popup attributes,
    no tab stop. It is a `span` in the button's cell, read in the line's
    reading order before Previous and Next, muted, at the button's inset.
    The button is drawn but `hidden`. The slot's hidden copies still read
    the 999 forms (§ Owner amendment, 2026-12-13), so *No changes* holds the
    same reserved width as any count, and the swap itself moves nothing. *Layout changed* with no marked place
    still opens the list, so it stays a button.
  - **A redraw that turns the button into text sends focus to the switch's
    select**, the control before it, never leaving it on a removed node: the
    view reads whether Changes held focus before it removes the line
    (`SheetCompare.beforeRebuild`), and the draw puts it back on the new
    Changes, or on the select where Changes is text, or on the view where the
    banner has a plain label.
- **Previous** and **Next** keep everything landed: `clickable-icon`,
  wrapping, open-what-is-closed, scroll to
  centre, focus the place, and `aria-disabled` while marks are hidden or
  nothing is marked. They are named *Previous change* and *Next change*, and
  draw `arrow-left` and `arrow-right` (owner amendment, 2026-12-13; they were
  `chevron-up` and `chevron-down`). The
  polite announcement is *Change 3 of 10*, and the arrival announcement is
  *Comparing with Level 5: 10 changes.* One word for one thing (owner ruling
  2): the button says *changes*, so nothing in the banner says
  *differences*. Compare has not shipped, so this is a change to unreleased
  text, not to released wording.
- **Marked | Clean**: below.

### Marked | Clean

**Two named modes, both on screen, the current one raised** (owner change 2,
after Word's *All Markup* / *No Markup*). It replaces **Hide marks**. *Marked*
is today's marks-shown, and *Clean* is today's Hide marks pressed. What a flip
does is unchanged: one class on the view's root, no redraw, the snapshot's
own form tints back under *Clean*, and the struck records out of the flow, as
landed.

**Role and state: a native radio group.**

- A `div` with `role="radiogroup"`, named *Marks* by `aria-labelledby` pointing
  at a visually hidden span.
- Inside it, two `<label>`s (`.sheetsmith-compare-mode`). Each holds a
  visually hidden `<input type="radio">` sharing one per-view `name`, then its
  icon and its word.
- **Why radios and not two `aria-pressed` buttons** (the prototype's B):
  - The modes are mutually exclusive, and a pressed toggle button that cannot
    be unpressed by pressing it is a state the button pattern misdescribes.
  - The platform's radio gives one tab stop, arrow keys moving and choosing,
    Space, the checked state, and the *1 of 2* position. All of it comes with
    no script, as the switch's native select does.
  - Focusing the group reads *Marks, Marked, radio button, checked, 1 of 2*.
- A `change` on the group calls the session's toggle where the chosen mode
  differs from the session's. `setHidden` sets `checked` on the right input.
- The inputs sit outside the grid, so the freeze pass never reaches them,
  as for the rest of the chrome.

**Look.**

- **The track** is a `--background-modifier-hover` fill with 2px padding at
  `--radius-s`, its height `--input-height`.
- **Each mode** is `--font-ui-small`, padding `0 var(--size-4-2)`,
  `--radius-s`.
- **Unchecked:** `--text-muted`, no fill, and a 1px transparent outline at
  `-1px` offset.
- **Checked:** `--background-primary` fill, `--text-normal`, and the outline
  coloured `--background-modifier-border`. **No shadow**: the prototype's
  raised shadow sat beside the focus ring and read as a second ring.
- **Hover** on the unchecked mode: `--text-normal`.
- **Focus** (`.sheetsmith-compare-mode:has(> input:focus-visible)`): the same
  outline property set to 2px `--interactive-accent` at offset 0. Because it
  is the one `outline`, the ring replaces the checked edge rather than
  stacking on it. One ring, no shadow anywhere on the control. The hidden
  input's own app focus style is unseen, since it is clipped.
- Every state changes colour or outline only, so the two modes and the track
  are the same size in every state.
- **One ring across the panel** (design wave, D2, `docs/UI.md` §6). Changes,
  Previous, Next and both Back to now buttons draw the modes' ring, 2px
  `--interactive-accent` at offset 0, with the app's 3px grey `box-shadow`
  ring turned off, so every control on the panel focuses the same way as the
  modes and the switch. In forced colors the ring is `Highlight`.

**Desktop shows the words** *Marked* and *Clean*. Their icons (`highlighter`
and `eye-off`) are drawn but `display: none`.

**A phone shows the icons**, each mode at least 44 by 44. The words stay in the
label as visually hidden text, so the names are unchanged. The vault check
asserts the names *Marked* and *Clean* from the accessibility tree, the icons
drawn and each face 44px, at 380.

**The radios are real and never seen.** `.sheetsmith-sr-only` lost to
Obsidian's `input[type=radio]` rule, which drew a native circle beside each
mode in the real app; the radio's hiding is restated at a weight above the
app's. **In forced colors the unchecked mode has no outline**: the mode
repaints even a transparent one, which drew a ring round both modes, so only
the checked edge and the focus ring are drawn. There is no
`aria-label` and no `title`, because the app draws a tooltip for every
`aria-label`, the reason the switch is named by `<label for>`.

**While Clean**, the Changes button keeps its words (*10 changes*). Previous
and Next and every row of the list are `aria-disabled`, as Previous and Next
are today. The list leads with one muted line, *Choose Marked to step to
these.* The count no longer turns into *Marks hidden*.

**What the live region says.** The polite region says *Marks hidden* when
*Clean* is chosen and *Marks shown* when *Marked* is. The radio's own
announcement names the mode, and this names its consequence.

**Forced colors.**

- The mode repaints the fills, so the state is carried by shape: the checked
  mode's outline is 2px `CanvasText` under `forced-colors: active`.
- The unchecked mode's outline stays transparent, which the mode does not
  paint.
- The focus ring is `Highlight`.
- No `forced-color-adjust: none` is needed, so `docs/UI.md` §6 gains no
  exception. The icons are `currentColor`.

### The Changes list

**One list, floating over the sheet, for every difference and every layout
change** (owner: "the single place for differences and layout changes").

- **It opens in the shared anchored panel** (`ui/anchored-panel.ts`
  `showAnchoredPanel`, key `sheetsmith-compare-changes`), under the button:
  - `role="dialog"`, labelled *Changes*;
  - focus to its first row, with the Tab cycle. **A list with no marked
    places, only the layout section, has no row to take focus**, so the list
    itself takes it (`tabindex="-1"`), which keeps Escape and the reader
    inside the dialog;
  - **a second press on Changes closes it**, as a press on any menu button
    does, and focus stays on Changes;
  - outside press closes it, and a scroll repositions it.
  - **It never moves the sheet**, because it is not in the flow.
  - Its body (`.sheetsmith-compare-list`) is `--font-ui-small`, capped at
    `max-height: min(60vh, 480px)` with its own `overflow-y: auto`, and
    `max-width: min(360px, 100vw - 2 × --size-4-4)`.
- **First, the marked places, in reading order**, the order Previous and Next
  step in. Each is one row, a `<button>` in an `<li>` of a `<ul>`.
  - The name sits at the start in `--text-normal`, the category in words at
    the end in `--text-muted`, `nowrap`.
  - Rows are at least 32px tall, 44 on a phone, with a hover of
    `--background-modifier-hover` at `--radius-s`.
  - **The categories** (the owner's "category in words"):
    - *Changed · now 7*, where the sheet's tag reads *Now 7*;
    - *Changed*, where the tag reads *Changed* (a current value over 8
      characters);
    - *Not in this snapshot*, for a struck record;
    - *Now removed*, for a record deleted since.

    This is the first time a struck record's kind is visible as words. On the
    sheet it was visually hidden text.
  - **The name** is *Level*, or *Abilities · Dexterity*,
    *Class features · Tough*: the component's label, then the part's own name
    where the mark is on a part and the part has one.
  - A row's accessible name is its text, with a visually hidden comma between
    the two spans: *Level, Changed · now 7*.
- **Then *Layout changed since this snapshot***, a heading in `--text-normal`
  semibold, with the strip's entries under it as a plain `ul`.
  - The entries are exactly the strip's content rules
    (`snapshot-compare.md` § The **Layout changed since** strip): what it
    lists, in that order, with that copy, including the line naming each
    component whose parts added since compare cannot draw.
  - **No cap.** *+N more*, *Show fewer*, `STRIP_CAP` and `stripOpen` go,
    because the list scrolls in its own box.
  - These entries are not pressable. They have nowhere on the sheet to go.
- **A press on a row is a step to that place.** The list closes without
  sending focus back to the button. The step runs the same path Previous and
  Next run: open what holds it (a tab, a group, a record disclosure), scroll it
  to the centre, and focus it. The count then reads *n of N*, and the region
  says *Change n of N*. The session's step method takes an index for this.
- **Escape closes the list and goes no further.** Today the panel closes from
  inside the key's dispatch without stopping it, and the compare's own Esc then
  sees no open panel and leaves compare. The prototype had to stop the key
  itself. The fix is in the shared module, as `ui/popover.ts`'s was:
  - `showAnchoredPanel`'s `onKey` calls `event.stopPropagation()` with its
    `preventDefault()` when it spends Escape.
  - An Esc spent closing a form or a list should do nothing else anywhere. That
    is right for every caller (the modifier form, the record menus), not only
    this one.
  - The compare's backstop (`openAnchoredPanelKey()`) stays.
  - Focus returns to the Changes button. A second Esc leaves compare.
- **A redraw while the list is open closes it** (an outside change to the note,
  a layout save). Its rows would be stale. Where focus was inside it, focus
  moves to the redrawn Changes button, which the view places, as it places
  focus after `onSlotLost`.
- **Empty:**
  - With marked places but no strip, there is no layout section.
  - With a strip but no marked places, the button reads *Layout changed* and
    the list is the layout section alone.
  - With neither, *No changes* is plain text, not a button: no list, no
    chevron, no tab stop (design wave, D3; § The footer).

### Where a place's name comes from

**The decoration pass already holds both halves, so no component learns about
the banner.** `view/compare-decorations.ts`'s `applyCompareMarks` builds the
marked places. For each one it already has:

- the component's label, today's label from the plan;
- the part's own name, read by `partLabel` from the element the component
  stamped as that part's name (`stampCompareName`, the contract's existing
  stamp, which the tags' accessible names already use);
- the words the sheet draws for it:
  - for a changed place, *Changed* where the tag reads *Changed*, and
    otherwise *Changed · * followed by the tag's spoken words
    (`tagOf(now).spoken`, *now 7*), so the row reads *Changed · now 7*
    rather than repeating the tag's own capitalised *Now 7*;
  - `REMOVED_TAG.text` for a removed one;
  - *Not in this snapshot* for a struck one.

`ComparePlace` gains two strings:

- `name`: the label, or `label · part` where a part name exists and differs
  from the label;
- `detail`: the category in words, as listed above.

The session hands the chrome a reader of its current places. Nothing outside
`view/` changes, and the strings are the ones the sheet already says, so the
list and the sheet cannot disagree.

### Phone width

At the sheet's narrow regime (`@container sheetsmith-sheet (max-width:
480px)`, as landed):

1. **The panel** runs full width with `--size-4-2` inline padding, on the
   panel and on the footer's content alike.
2. **The chip**, one line.
3. **The heading line, one row**: the name ellipsising, with the chevron
   `--size-2-2` after the ellipsis's ink, and **Back to now** (44px) at the
   end, the phone's one Back to now (§ Back to now).
   - The 20px gap the owner measured comes from the name's column being wider
     than its painted text. The column has to end at the face's ellipsis.
   - **Layout alone cannot end it there** (structural review, measured in
     Chrome at 380px with the title's rank). The column already sizes to the
     name and shrinks (`minmax(0, max-content)`; `flex: 0 1 auto` with
     `min-width: 0` measured the same), so a whole name has the chevron 6px
     after it. A cut name does not: the engine drops whole characters until
     the name and its "…" fit, leaving up to one glyph of empty box after the
     "…", and no CSS sizes a box to its truncated text.

     | Name at 380px | Box after the "…" | Chevron from the ink |
     | --- | --- | --- |
     | *Level 5, the night before the siege…* | 11.4px | 17.4px |
     | *Level 5 Wandering wolves* | 14.3px | 20.3px |
     | *Session 12 at Brindol, before…* | 7.1px | 13.1px |
     | all *M* | 15.8px | 21.8px |
     | mostly *i* | 3.7px | 9.7px |
     | *Level 5*, whole | 0 | 6px |

     **A dead column gap cut the narrow desktop name a character early**
     (`docs/BACKLOG.md` row, closed 2026-12-17). The switch had a 4px column
     gap, a card's gap between the name and the chevron, but a grid's gap
     stands after every track but the last, so a second 4px stood before the
     date's track even where that track is 0px: wherever the date is
     narrower than the name, and on a phone, where it is not drawn. Measured
     at a 520px sheet with the label above, before the fix:

     | | px |
     | --- | --- |
     | The switch's content box (the heading's 307.8, its 8px start margin handed back, less 16px padding) | 299.8 |
     | The name's track | 284.98 |
     | The chevron's track | 6.83 |
     | The two gaps, the second before the date's 0px track | 4 + 4 |
     | *Level 5, the night before…*, kept to the *e*: its end and the "…" | 286.8 |

     So the name was cut at *befor…*, 1.8px short of keeping the *e*, and
     the fit to 274px left 35.6px from the chevron to the chip: the
     banner's 12px gap, 11px of empty box, the switch's 8px end padding,
     0.6px of the chevron's box past the rect the vault check paints it at,
     and the dead 4px. The block now has no column gap and the chevron
     carries a card's gap as its start margin, so the name's track is 4px
     wider where the date's track is empty, and where the date is wider its
     track takes the difference as before, the block the date's width.

     Measured after the fix, the same label at the same 520px sheet (the
     vault check's run, 30 of 30): the switch's column gap is 0, the name's
     track 287px, and the name keeps *before*. 22.569px from the chevron to
     the chip, against a limit of 26.73px:

     | | px |
     | --- | --- |
     | The banner's gap before the chip | 12 |
     | The empty box the fit handed back, under the next character | 1.984 |
     | The switch's end padding | 8 |
     | The chevron's tail, its box past the painted rect | 0.586 |
     | The limit's parts: the gap, the end padding, the next character (a space, 5.133), the tail, and one 1/64px layout unit | 12 + 8 + 5.133 + 0.586 + 0.016 |

     The chevron starts a card's gap after the name's column at every width
     the check reads: 4.001px at 380 (4.0007), at 520 (4.0012) and at 1280
     under a wider date (4.0012), the column not moving while read (a drift
     of 0 in all three).

     The narrow desktop's vault check bounds the room by its parts, each
     read in the step: the banner's gap, the switch's end padding, the next
     character the cut left out, and the chevron's tail (its box past the
     painted rect, read off the mark's computed style rather than the
     tracks, so a date track that takes width again still fails), plus one
     layout unit, 1/64px, Chromium's own rounding of a fractional track. The
     "…" is not a part: it is inside the fitted width, so the room the cut
     could not use is bounded by the next character alone. It also checks
     that those parts, with the empty box measured, make up the whole room,
     so no dead room hides beside them, and at 380, at the narrow desktop
     and at 1280 under a wider date, that the chevron starts exactly a
     card's gap after the name's column.

   - **So a script ends it** (owner ruling): `view/switch-fit.ts` measures
     where the "…" ends and caps the name's stack there, through
     `--sheetsmith-switch-name-width`. At exactly that width the engine cuts
     the same characters, so only the chevron moves; measured, the chevron
     then sits 6.0px to 6.7px after the ink for every name above. It sets a
     width only, never a height, and never touches the select, its value,
     its name or focus. It refits on every update and every pick (the
     switch's own), and on a resize of the heading line, through the view's
     second `ResizeObserver` on `headline-fit.ts`'s lifecycle (`docs/PATTERNS.md`
     §5): made on the first compare draw, disconnected before every rebuild,
     on a file change and on close. The same owner also refits it on the
     workspace's `css-change` (its `refit`, called from the sheet view's one
     listener), since a theme, snippet or font change moves where the "…"
     ends without resizing the view: before it did, ITS Theme at 380px left
     the chevron 19.7px after the "…". A whole name sets no width.
   - The vault check measures the gap from the name's ink end to the
     chevron's painted start: **at most 8px with the name cut at 380px, and
     at most 8px with a short, whole name at 1280px**; with the name cut, at
     380px and at the narrow desktop, in every theme of the matrix, each read
     straight after a live theme switch with the compare open and again after
     a redraw, the two fitted widths equal. The ink end is read per
     character, never by one Range over the face's text, which reports the
     whole untruncated name: the last character whose end leaves room for the
     "…" in the face's box, plus the "…".
4. **The date line**, the date alone, one line.
5. **The footer, one row**, with no Back to now (that is on the heading line):
   - **Changes** reading *10 changes* (owner change 3). The suffix is not
     drawn there, but stays in the button's accessible name: *10 changes,
     layout changed*. The layout section is one press away in the list.
   - **Previous** and **Next**, 44px each.
   - **Marked | Clean** as two 44px icon modes, the segments the targets,
     with no track padding around them, so the line is 44px (§ The 44px rule).
   - At three digits that is about 330px of the 340 the 380px panel gives.
     The steppers and the modes keep their 44px. **The count never truncates**:
     the footer's gaps are `--size-2-2` at this width, always, not
     `--size-4-2` narrowing on overflow. CSS cannot ask whether a row
     overflows, and a narrower container query would be a guess at a theme's
     font, so the regime takes the narrow gap outright (structural review).
   - The vault check sets the count to *999 changes* and measures the row.

### Between the phone and the wide layout

**From 481px of sheet up, the banner is the desktop layout. There is no third
regime.**

- The only things that give way are the name, which ellipsises, and the
  *· layout changed* suffix, which ellipsises to nothing (§ The footer).
- At 481px the footer's fixed part is about 330px of 449px.
- The heading line is the name alone. Back to now ends the footer, as at any
  desktop width.

**The vault check shoots a real narrow-desktop width**, not a window width.
The prototype's "760px" window with both sidebars open put the sheet under
480px, so it shot the phone layout and no narrow desktop:

- The check reads the sheet container's inline size at 1280.
- It sets the window to `target + (1280 − container)` for a target of 520px.
- It asserts that the container measures 500–560px before it shoots.

### Space

There is one rhythm inside the panel, with no reserved band (point 3):

- `--size-4-3` padding at the top;
- `--size-4-2` from the chip to the heading line;
- `--size-2-1` from the name to the date;
- `--size-2-3` plus `--size-2-3` (12px) from the date to the footer's
  controls;
- `--size-4-2` under the controls to the panel's foot;
- `--size-4-3` from the panel to the grid.

**The key is gone.** Its job is done by the list's category words and the
sheet's own tags. So *Clean* has no hidden line to keep. The rule that kept the
key's line (`visibility: hidden` under `.sheetsmith-marks-hidden`) goes with
it.

### No state change moves the sheet

These change no box in the banner, so the grid's top is unchanged within 1px:

- hover and focus on the switch;
- hover and focus on any footer control;
- the first and later steps (the count's sizer);
- a flip of Marked | Clean, outside the struck records' own collapse, which is
  the landed exception;
- opening and closing the list;
- sticking and unsticking.

The panel's own height depends only on the chip, the name and the date, which
no state changes. Checked in the vault (§ Vault check) and, for the modes' box,
in `styles.test.ts`.

### Contrast

The panel's text is measured in the vault run on the real themes, in both
modes: `--text-muted` on `--background-secondary` (the date, unchecked modes on
their track) and on `--background-primary` (the chip). Each must reach 4.5:1.
Obsidian's defaults put the first near 6:1 light and above 7:1 dark. A pair
under 4.5:1 stops the run and goes to the owner. It does not get a colour
picked by hand (UI.md §1).

### Forced colors (summary)

- **The panel and its footer.** The fill becomes `Canvas`, and every border is
  a real `border`, which the mode repaints `CanvasText`, so the box survives.
- **Stuck.** The stuck card's four edges are real borders on its `::before`,
  which the mode repaints `CanvasText` (owner amendment, 2026-12-13). The
  `::after` that stood in for the dropped inset shadow is gone with the
  shadow.
- **The chip's edge** repaints.
- **Marked | Clean** is covered above.
- **The switch** keeps its landed opt-out, `Highlight` ring and all.
- **The list** is the anchored panel's own forced-colors look.
- **Changes, the steppers and Back to now** ring in `Highlight`, as the modes
  do.
- No new §6 exception.

### Where the code goes (`docs/PATTERNS.md` §2, §10)

- **`src/view/snapshot-banner.ts`:** the chip and its age; the title class on
  the plain label. The parts each view hands in change. The banner's `update`
  rewrites the chip with the meta.
- **`src/view/snapshot-switch.ts`:** the wrapper's rank class.
- **`src/view/compare-chrome.ts`:** the footer (Changes, steppers, the modes);
  the line's Back to now after the modes, and the banner's for the phone,
  both kept; the key, the strip, Hide marks and `STRIP_CAP` retired.
- **`src/view/switch-fit.ts`** (new, owner ruling on the structural
  review): the switch's name column ended at its ellipsis, and the view's
  observer that refits it (§ Phone width, item 3). `snapshot-switch.ts` refits
  on update and pick; `sheet-view.ts` owns the observer; `compare-session.ts`
  hands it the switch each draw.
- **`src/view/compare-changes.ts`** (new, by the patterns review): the
  Changes button and its list, the list's key, and the change wording
  (`countWords`, `changeCount`, `stepWords`), moved out of
  `compare-chrome.ts` as its own job, on `ui/modifier-form.ts`'s precedent.
- **`src/view/compare-session.ts`:** a step by index, the places reader, the
  mode announcement, closing the list on redraw, and `stripOpen` removed.
- **`src/view/compare-decorations.ts`:** `ComparePlace.name` and `.detail`.
- **`src/view/snapshot-view.ts`:** its parts: the chip with *Read-only*, and
  the meta's date and link.
- **`src/ui/anchored-panel.ts`:** the Escape stop.
- **`src/styles/sheet.css`:** the panel, the footer paint, the title, the
  chip, the modes, the list, the phone and forced-colors rules; the old
  `-count`, `-hide`, `-key` and `-strip` rules removed. The two Back to now
  rules stay.
- **`src/en.ts`:** new user strings.

Two new modules. `view/compare-changes.ts`: the patterns review judged the
Changes button and its list a second job in `compare-chrome.ts`, and they
moved, with their tests, to `compare-changes.test.ts`. `view/switch-fit.ts`:
the name column's fit (§ Phone width, item 3), with `switch-fit.test.ts`.
Tests grow with their modules.

### UI.md changes, exactly

- **§9 row *A drawn note that cannot change*:** replace "**The banner is a
  heading, not a warning**: … with no fill, no border and no colour of its
  own, held to the grid's own width …" with: "**The banner is a panel, not a
  warning** (`docs/features/snapshot-banner.md`):
  - a `--background-secondary` fill inside a 1px `--background-modifier-border`
    edge at `--radius-m`, held to the grid's own width, with no colour of its
    own and never the accent;
  - a *Snapshot · <age> · Read-only* chip;
  - the label at the note title's rank;
  - a muted `--font-ui-small` line under it, the date then *Snapshot of
    [[Aramil]]*, each ` · ` held to the word before it."

  The rest of the row stands.
- **§9 row *A value different now than in a snapshot*:** "**Hide marks**
  shows them" becomes "**Clean** shows them".
- **§9, a new row, *Two modes side by side*:** `.sheetsmith-compare-modes`,
  `.sheetsmith-compare-mode`, for the compare's **Marked | Clean**. It records:
  - a native radio group, one checked;
  - the checked mode raised by fill and a 1px edge, never a shadow;
  - focus as the same `outline` at 2px accent, so one ring;
  - in forced colors, the checked edge 2px `CanvasText`;
  - icons with hidden words on a phone, never `aria-label`.
- **§9, the chevron paragraph and *A choice from a closed list*:** add the
  Changes button's `::after` to the one chevron's selector list, "a disclosure
  button's, pointing down, after its words".
- **The CSS comments** above `.sheetsmith-snapshot-banner` and the compare
  chrome block say the same as the rewritten row.

### Docs this supersedes

At land:

- `snapshot-compare.md` § The banner, § The **Layout changed since** strip and
  § Phone width each gain a one-line *Superseded in part by
  `docs/features/snapshot-banner.md`* naming the parts. The strip's content
  rules stay there, as the source.
- `character-snapshots.md` § The snapshot view, item 1, gets the same.
- `snapshot-switcher.md` § 2 gets one line: *The strip collapses* no longer
  applies, since there is no strip state.
- SPEC §8's two bullets (the snapshot view's banner, and compare's banner
  sentence) are rewritten by `/land-it`.
- The BACKLOG row is removed.
- `site/guide/snapshots.md`, the user guide's page on snapshots, is
  rewritten to the panel's words: the chip, **Changes** and its list,
  **Previous change** and **Next change**, and **Marked | Clean**.
  `site/guide/guide.test.ts` holds it to them.

## Config fields

None. The banner draws from the snapshot and the compare, not from the layout.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

Nothing is stored and nothing is written. No note's format changes, the
character's and the snapshot's included. Leaving compare still puts the note
back byte-identical, as the vault check proves by hash. Existing notes are
untouched.

## Acceptance criteria

### Unit (`npm test`)

- [x] `snapshot-banner.test.ts`:
  - The chip reads *Snapshot · <fromNow>* with a stamp, and *Snapshot* without
    one or with an unreadable one.
  - The snapshot view's chip ends *· Read-only*.
  - The label carries `sheetsmith-snapshot-title` and not
    `sheetsmith-component-label`.
  - `update` rewrites the chip's age.
- [x] `snapshot-view.test.ts`:
  - The meta reads date · *Snapshot of* link.
  - With no character it reads the date alone.
  - *Read-only* is in the chip, not the meta.
- [x] `compare-chrome.test.ts`:
  - The meta is the date alone, with no *Comparing*.
  - Two Back to now buttons, the line's last in the controls line and the
    banner's at the heading line's end, with only one displayed at each
    width. The landed test stays.
  - The controls line's children in order: Changes, Previous, Next, the
    radiogroup, Back to now.
  - No `.sheetsmith-compare-key`, `-strip` or `-hide` is drawn.
- [x] `compare-changes.test.ts`:
  - The Changes words for 0, 1 and 10 places, with and without strip lines,
    and after a step.
  - The sizer holds the wider form.
  - The accessible name, read off the button's text, leads *Changes,* after
    a step and where only the layout changed.
  - With nothing to list, *No changes* is plain text in the slot and the
    button is hidden, not a disabled button (design wave, D3).
- [x] `compare-chrome.test.ts`:
  - The radiogroup is named *Marks*, with two radios in one `name`, *Marked*
    checked by default.
  - `setHidden(true)` checks *Clean*.
  - A change to the other radio calls the toggle once, and choosing the
    checked one calls nothing.
  - No mode carries `aria-label` or `aria-pressed`.
- [x] `compare-changes.test.ts`, the list:
  - Opening sets `aria-expanded` and `aria-controls`, and its rows are the
    places' names and details in reading order, with the layout heading and
    every strip line, uncapped, after them.
  - No layout section without strip lines.
  - While hidden, rows are `aria-disabled` and the lead line is drawn.
- [x] `compare-decorations.test.ts`:
  - Each place carries `name` and `detail`: *Level* / *Changed · now 7*;
    *Abilities · Dexterity*; a long current value gives *Changed*; a struck
    record gives *Not in this snapshot*; a removed one gives *Now removed*.
  - The name equals the label where the part name is missing or equal to it.
- [x] `compare-session.test.ts`:
  - A row's step opens what holds the place, focuses it, writes *n of N* and
    says *Change n of N*.
  - A flip says *Marks hidden* and *Marks shown*.
  - The count's words keep the total while hidden.
  - A redraw closes an open list and focus lands on the new Changes button.
  - The arrival line says *changes*.
- [x] `anchored-panel.test.ts`: Escape on an open panel closes it, refocuses
  the anchor, and stops propagation, so a document-level listener after it
  hears nothing. **The test covers every caller of the shared panel**:
  - opened through the panel itself;
  - opened through each component that opens one (`table.ts`,
    `track.ts`, `record-controls.ts`), driven through that component's own
    door;
  - opened through the compare's Changes list.

  In each case one Escape closes the panel and nothing else hears the key.
- [x] A compare test: Esc with the list open leaves the session comparing.
- [x] **Owner amendment, 2026-12-13** (supersedes the `markOneRow`, wrap,
  one-row and `100cqi` items of the 2026-12-12 block below):
  - `switch-fit.test.ts`: no `markOneRow`; `fitBanner` fits the switch only,
    and focus on the select survives a pick, the refit and the redraw.
  - `compare-changes.test.ts`: the copies read *999 changes · layout changed*
    and *999 of 999 · layout changed* whatever the compare's total, so the
    reserve is the same across compares up to 999; a total of 1,000 widens
    them; *No changes* keeps the 999 copies.
  - `compare-chrome.test.ts`: Previous and Next draw `arrow-left` and
    `arrow-right`, named *Previous change* and *Next change*.
  - `compare-session.test.ts`: a leave clears no one-row class.
  - `styles.test.ts`: no wrap and no one-row or row-height rule; the banner a
    two-column grid, the chip in row 1 column 2 at its end, the heading in
    row 1 column 1, the date in row 2; the switch's date in its second row;
    the line's insets on `100%`, its own fill `--background-primary`, no
    box-shadow; the stuck `::before` sets exactly the top border style and
    the two top radii, with no `is-stuck::after`; `margin-inline-start: auto`
    on the modes alone; the slot's child stretched and the button's spacer
    `::before` ordered before its chevron; the cap token `100%`; the phone's
    banner a column and its line 44px.
- [x] **Owner amendment, 2026-12-12** (in part superseded, above):
  - `switch-fit.test.ts`: `markOneRow` marks one row where the line starts
    where the banner ends (and in right-to-left, where it ends where the
    banner starts), still marks it with the line stuck and the banner
    scrolled away, and clears it where the line wrapped, where nothing is
    laid out, and where there is no compare chrome. On one row it writes the
    row's height (`--sheetsmith-compare-row-height`) and clears it otherwise.
    The observer watches the view and marks the row on its resize, with or
    without a switch.
  - `compare-changes.test.ts`: the slot holds the button first, then two
    copies reading *10 changes · layout changed* and *10 of 10 · layout
    changed*, each `aria-hidden`, `tabindex="-1"` and `inert`. After a step
    the button holds *1 of 10 · layout changed* and nothing else, and the
    copies are unchanged. With nothing to step through, the copies read what
    the button says.
  - `snapshot-banner.test.ts`: a dated chip carries ` · <time>`, rewritten on
    update and empty without a stamp; *Snapshot ·* is a span of its own only
    where an age follows; the snapshot view's chip has no date.
  - `compare-chrome.test.ts`: the compare chip's date follows its words,
    outside the switch; the controls line's first child is the slot.
  - `compare-session.test.ts`: the compare's observer watches the view, and a
    leave releases it and clears `.sheetsmith-compare-one-row`.
  - `styles.test.ts`: the view wraps (`display: flex`, `flex-wrap: wrap`,
    `align-content: flex-start`), its children a line each and the banner and
    the line on content-based sizes; the date in the switch's third column,
    `nowrap`; no `.sheetsmith-compare-one-row` rule sets an inline size the
    wrap reads, beyond the end edge traded for padding; the stuck one-row
    `::before` reaches back `100cqi`, takes the pointer and draws the lower
    edge, with the banner above it; the line centred in the row
    (`align-self: center`), never stretched and with no height of its own,
    its one-row `::before` reaching the row's height and stuck back to its
    own; the phone's banner a column, its chip date
    shown, its meta hidden and *Snapshot ·* visually hidden; the slot, the
    cell and the hidden copies; no sizer; the cap token is `100cqi`.
- [x] `styles.test.ts`:
  - Every `.sheetsmith-compare-mode` state rule (checked, hover, focus,
    forced colors) sets no `border`, `padding`, `margin`, `width` or
    `height`.
  - The stuck rules touch only the `::before`'s border style, radius and
    colour and the line's `box-shadow`.
  - The removed selectors are gone.
  - No literal colour is added outside the forced-colors block's system
    keywords.

### Vault check (`npm run vault:check -- snapshot-compare`, and `-- character-snapshots`)

**Every existing assertion stays.** Only these are rewritten, because their DOM
is gone:

| Step | What it asserted | Rewritten to |
| --- | --- | --- |
| *a window row enters compare* | the meta reads date · *Comparing*; controls reading order Previous, count, Next, Hide marks, Back to now | the meta is the date alone; the chip reads *Snapshot · … ago*; the panel's computed border and fill are the tokens'; the order is Changes, Previous, Next, radiogroup, Back to now, equal to screen order |
| *the layout changed since* | three strip entries, then *+2 more* opens five | open Changes: the layout section lists the same five lines, in the same order, uncapped; the "does not name WIS" assertion is kept as written |
| *Next opens the Features tab by itself* | step words *3 of 9* style, names *Next difference* | the same steps, the button reading *n of 10*, names *Next change* |
| *Hide marks shows the snapshot as it was* | presses `.sheetsmith-compare-hide`; count reads *Marks hidden*; Level and the strip heading do not move; the key keeps its line, unseen | chooses *Clean*: *Clean* is checked; the count still reads *10 changes*; Level's top and the panel's bottom do not move; the region says *Marks hidden*; no key exists. The Bear-tint assertions are kept |
| *the banner's switch …* | Shift+Tab from Previous lands on the select | Shift+Tab from Changes, now the line's first control, lands on the select; the switch's other assertions are kept as written |
| *a switch from the window keeps Hide marks* | Hide marks still pressed | *Clean* still checked |
| *at 380px under mobile emulation* | the controls line one row (Previous, count, Next, Hide marks icon), all targets 44px; Back to now beside a truncated label | the same row and size assertions over Changes, Previous, Next and the two modes; the Changes text is *10 changes* and is not clipped (`scrollWidth ≤ clientWidth` on the count span); with the count text set to *999 changes* the line is still one row; the chip and the date line each one line box; the name is cut, its column fitted (`--sheetsmith-switch-name-width` set), and the chevron at most 8px after the name's ink, read per character (§ Phone width, item 3), in every theme of the matrix and again straight after each live theme switch with the compare open; Back to now is unchanged |
| *a snapshot of now reads No differences* | count *No differences*, steppers disabled | *No changes* is a `span`, not a button: the Changes button not drawn, no popup, no chevron, the line's first tab stop Previous, and the words read before Previous and Next; the steppers are disabled (design wave, D3) |
| `character-snapshots`: the snapshot view's banner | meta contains ` · Read-only · ` | the chip contains *Read-only*; the meta reads the date · *Snapshot of* the link; the link press is kept as written |

**Rewritten by the owner amendment (2026-12-12)**, each keeping its intent:

| Step | What it assumed | Rewritten to |
| --- | --- | --- |
| *a window row enters compare* | the footer's edges line up with the banner's, the first control at the panel's content | read per row count: on two rows, as before; on one row, the footer starts where the banner ends, the line is centred in the banner's row and its `::before` spans the row's full height, the footer draws the top edge and the banner no end edge, and the last control ends the panel's padding short of its end. The count is read off `.sheetsmith-compare-changes-count` |
| the footer reading (`footer`) and the 380 step's order | Changes is the button, a direct child of the line | Changes is the slot holding it |
| *at 380px under mobile emulation* | the chip one line, the date line one line box under the name, its parts each one line with no line starting on a dot; the count's sizers set to 999 | **three rows**, by bands and as 2 to 3.6 controls lines tall; the line 44px at rest and stuck; the chip and its date one line box, the date drawn there and the meta not, *Snapshot* out of sight and still read, the date read once; the heading line one row, Back to now's height; the 999 count written into the button and the slot's copies (`countAt`); the 44px targets skip the hidden copies |
| *a narrow desktop sheet of about 520px* | the sizers set to 999 | the button and the slot's copies set to 999; every other assertion kept, the name still ellipsising, now on the chip's line; the chevron's 8px after the name's ink read in every theme of the matrix and again straight after each live theme switch with the compare open |

**Rewritten by the design wave (2026-12-12)**, each keeping its intent:

| Step | What it assumed | Rewritten to |
| --- | --- | --- |
| *the banner's switch …* | Shift+Tab from Changes lands on the select | Shift+Tab from the line's first tab stop, which on Session 12 is Previous, *No changes* being text there (D3) |
| *at 380px under mobile emulation* | the Changes list open, shot | also: no row's name overflows its box or meets its category, read per text run (D1) |
| *no state moves the sheet* | *Clean* chosen by a press, then focused by a script for the shot | Marked's ring read when Tab reaches it, 2px and `:focus-visible`; *Clean* chosen by ArrowRight from Marked, checked, focused and `:focus-visible`, its ring Marked's in style, width and colour (D4) |
| *Session 12 at rest at 1280* | shot straight after the pick | the pointer moved onto the chip, and no tooltip left open, before the shots (D5) |

**Rewritten by the owner amendment (2026-12-13)**, each keeping its intent:

| Step | What it assumed | Rewritten to |
| --- | --- | --- |
| *a window row enters compare* | read per row count; the controls one cluster, each a gap from the one before | one shape: the footer's edges the banner's, the first control at the panel's content start and Back to now at its content end; the controls by `expectControlsLine` (the arrows within 8px of the count, the modes and Back to now at the end) |
| `stickyReading` | the stuck lower rule an inset shadow, absent at rest | the card: no top edge and square top corners at rest, the top edge and four equal corners stuck, no shadow either way, 44px at rest and stuck |
| `expectStuckPaint` | the panel's fill, no side or lower border, the line's lower edge | the stuck card and the page strip, hit tests and pixels in the gutters and corners (§ The panel's three rows, below) |
| *a narrow desktop sheet of about 520px* | stuck, shot only | stuck, 44px and the stuck card |
| *a stuck footer at 1280* | the fill and the lower edge | the stuck card, renamed *a stuck line at 1280 …* |
| *forced colors …* | the stuck `::after`, 1px `CanvasText` | the `::before`'s four borders, 1px `CanvasText` |

**New steps:**

- [x] **The panel's three rows** (owner amendment, 2026-12-13; replaces the
  2026-12-12 one-row and two-row step and the report-only 818px
  measurement). At 1280px with the left sidebar open (opened if closed, put
  back after), comparing with *Level 5*, at rest (`expectPanelLayout`):
  - the chip's top-right corner is the panel's content box's, within 1px;
  - the name shares the chip's row, and the date sits under the name and
    starts where it does;
  - the controls line is 44px, one row, in the order Changes, Previous,
    Next, modes, Back to now, screen order equal to reading order
    (`expectControlsLine`);
  - Previous within 8px of the count's button, and Next of Previous (a gap);
    the modes apart from the arrows; Back to now a gap after the modes;
  - after a first step Changes reads *1 of 10 · layout changed* with no gap
    between the count and the suffix, and neither the step nor *Clean* moves
    any control or changes either box's height;
  - picking *Session 12* (*No changes*, plain text) and then *Level 5* again
    moves neither the slot nor the arrows.

  Then scrolled to the foot (`stickyReading`, `expectStuckPaint`):
  - the line's top is the scroller's visible top, nothing covers it, and the
    banner has gone above it;
  - at rest the card has no top edge and square top corners; stuck, its top
    edge is drawn and all four corners are the banner's radius; no shadow on
    the line either way; 44px at rest and stuck;
  - stuck, the card's fill is the panel's, its four edges 1px in the border
    colour, its sides the banner's, and the line's own fill is the page's;
  - hit tests beside the card (the gutters) and in its four corners land on
    the line, never in the grid, and the pixels there, photographed, are the
    page's colour within 3 a channel.

  The same on a 700px sheet, measured: the layout above, the line one row
  and 44px, and the stuck card. Shots: `compare-panel`, `compare-panel-stuck`,
  `compare-panel-700`, light and dark.
- [x] **A short name at 1280.** *Level 5* is whole, no width is fitted, and
  the chevron is at most 8px after the name's ink.

- [x] **The Changes list.** Open it and read every row's name and detail
  against the sheet's marks. Press *Abilities · Dexterity*: the list closes,
  Dexterity's card is focused, and Changes reads *n of 10*. Press a *Class
  features* row: the Features tab opens and the record is focused.
- [x] **Back to now in the stuck line.** At 1280px, scrolled until the line is
  stuck:
  - `.sheetsmith-compare-back-line` is drawn inside the stuck line;
  - a hit test at its centre lands on it, so it takes its own press;
  - pressing it leaves compare, with the note byte-identical by hash.

  At 380px the line holds no Back to now, and the heading's takes its own
  press (the landed assertion, kept).
- [x] **Escape.** With the list open, one Esc closes it, focus is on Changes,
  and the sheet is still comparing. A second Esc leaves.
- [x] **No state moves the sheet.** Level's top is read after each of these,
  within 1px of rest:
  - hover over the switch;
  - focus on each footer control;
  - a first step and a later one;
  - *Clean* and back;
  - the list open and closed.

  Previous's left edge is the same before and after the first step.
- [x] **Stuck.** Scrolled at 1280px and at 380px, the line's top equals the
  scroller's visible top (the landed reading, kept). It is a card: the
  panel's fill, radius, four edges and side insets, on the page's strip, with
  nothing of the sheet beside it or in its corners (`expectStuckPaint`, the
  same reading at 1280, 700, the narrow desktop and 380). The line is 44px at
  rest at 1280, 700 and 380, and stuck at all four widths (owner, land stop:
  the narrow desktop's line is not read at rest, `docs/BACKLOG.md`).
- [x] **Narrow desktop.** At a sheet container of 500–560px, measured, not
  assumed:
  - the controls line is one row and does not overflow;
  - the count span is not clipped;
  - Back to now ends the controls line and the name ellipsises;
  - with *999 changes* the line is still one row, the suffix having given
    way;
  - stuck, the line is 44px and the stuck card holds;
  - the long name is cut, its column fitted, the chevron within 8px of its
    ink and exactly a card's gap after its column, and the room from the
    chevron to the chip made of the banner's gap, the empty box, the
    switch's end padding and the chevron's tail and nothing else, the empty
    box under the next character the cut left out: no more than the gap,
    the end padding, that character and the tail, each measured in the
    step, plus one 1/64px layout unit; not the "…", which is inside the
    fitted width, and no column gap before the date's empty track (§ Phone
    width, the 380px note; the desktop heading has one column, owner, so no
    gap of its own): the name is cut only where it would overrun the chip
    (design re-check N1, which found the date's grid row giving its width
    to the chevron's column).
- [x] **The line's rings by keyboard at 1280** (design re-check N2). Tab from
  the switch reaches Previous, Next and Back to now in the line, each
  `:focus-visible` with a 2px solid `--interactive-accent` outline and no
  focus shadow. Shot: `compare-focus-arrow`, Next focused, light and dark.
- [x] **Contrast.** `--text-muted` on the panel fill and on the chip fill
  reaches 4.5:1, light and dark, as measured from computed colours.
- [x] **Forced colors.**
  - The panel's and the chip's borders are drawn.
  - The checked mode's outline is 2px and the unchecked one's is
    transparent.
  - The stuck card's four edges are 1px `CanvasText` borders.
  - The switch's opt-out shot is kept.

### Shots for the design review

`vault-check/out/shots/`, from the two checks, for the owner's look at the land
stop:

- **Compare, Level 5 against Mira:**
  - 1280px at rest, stuck, list open, Clean, and focus on the switch and on
    each mode;
  - the three rows at 1280px with the left sidebar open, at rest and stuck,
    and on a 700px sheet (`compare-panel`, `compare-panel-stuck`,
    `compare-panel-700`);
  - stuck at 1280 over a tinted card, Level's, passing under the card's
    corners (`compare-stuck-over-mark-light` and `-dark`);
  - the narrow desktop at rest and stuck;
  - 380px at rest, stuck, list open, Clean, and the long label;
  - each in light and dark, plus `compare-banner-forced-colors` at 1280 and
    380.
- **Compare, Session 12** (no differences): at rest at 1280 and 380.
- **Snapshot view:** at rest and scrolled, at 1280, the narrow desktop and 380,
  light and dark, plus its forced-colors shot.

### Hard constraints

- [x] None is touched: no `eval`, no wikilink in a fence, no write, nothing
  in `src/parse/` or `src/formula/`.

## Commit boundaries

1. `fix: Stop the Escape an anchored panel spends`. `ui/anchored-panel.ts`'s
   `onKey` stops propagation on the Escape it spends. Its test covers every
   caller of the shared panel. It is a fix outside the banner, right on its
   own and landed before anything uses it, and the land summary names it as
   such (owner ruling 5).
2. `feat: Name each marked place in words`. `ComparePlace.name` and `.detail`
   in `compare-decorations.ts`, plus its tests. Nothing reads them yet.
3. `feat: Draw the snapshot banner as a panel`. Covers both views:
   - the chip and its age, the title rank, and the snapshot view's parts;
   - the panel and the footer paint, stuck included;
   - the forced-colors edges;
   - the banner, view and switch tests.

   The compare's controls are still today's here, inside the new panel.
4. `feat: Step through changes from one list`. The footer:
   - Changes with its sizer, and the list;
   - the steppers' renaming, a step by index, and the redraw close;
   - **Marked | Clean** and its announcement;
   - the line's Back to now moved after the modes;
   - the key, the strip and Hide marks removed, with their CSS and
     `stripOpen`;
   - `en.ts`, and the chrome, session and styles tests.
5. `test: Check the snapshot banner in the vault`. The rewritten and new steps
   in `snapshot-compare.mjs` and `character-snapshots.mjs`, the narrow desktop
   width, and the shots.
6. `docs: Record the snapshot banner`. The `docs/UI.md` rows, the superseded
   notes in the three feature docs, the BACKLOG row removed, and this spec's
   Status. SPEC §8 is `/land-it`'s.

## Deliberately not doing

- **The light-mode dropdown legibility bug.** It gets its own run. No select
  rule outside the switch is touched.
- **Every other compare BACKLOG row**: parts added since in four components,
  the Table's tint below its rows, repeated region ids, and the narrow Pool's
  tag. The marks on the sheet do not change.
- **A ticking age.** *21 days ago* is written at each draw. A banner left open
  past midnight reads a day young until the next redraw.
- **A pinned heading.** Only the footer pins. The chip and the name scroll
  away, and the pinned footer's panel colour is what stays.
- **A sticky snapshot view.** It has nothing to step through.
- **Filtering the list by kind, or stepping by kind.** The list is in reading
  order. Previous and Next step through it all.
- **Making layout entries pressable.** They have nowhere on the sheet to go.
- **A new chevron or a new select.** The Changes button takes the one chevron,
  and the modes are radios, not a select.
- **A different panel surface from a card's.** The owner chose A's tokens from
  shots. Any confusion is recorded, not redesigned in this run.
- **Moving the switch, its accessible name, its date handling or its
  forced-colors opt-out.** All fixed.
- **Prototype code.** `view/banner-direction.ts`, the `data-sheetsmith-banner`
  key, and `vault-check/checks/snapshot-banner.mjs` are not restored. The build
  starts from the tree, not the prototype diff.
