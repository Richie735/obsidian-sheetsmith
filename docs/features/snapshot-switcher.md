# Snapshot switcher

Status: shipped (release/0.13.0, 2026-12-11; approved by the owner the same
day, full design with three changes: one keep-and-reset rule for both doors,
the select kept across a redraw, and the vault check asserting the list's
order, groups and choice)
Board card: Compare cannot switch snapshots without leaving it (`docs/BACKLOG.md` § UI).

An amendment to `docs/features/snapshot-compare.md` (shipped on
`release/0.13.0`), which deferred it as "a banner snapshot switcher". Everything
that spec settled stands. Only the banner's name changes. Route: standard.

## Model question

None. Compare's §13 entry is Resolved and is not reopened. The switcher reads
the snapshot list the window already reads, writes nothing, and changes no note
format.

## What it does

While a sheet compares with a snapshot, the snapshot's name in the banner is a
dropdown of this character's snapshots, newest first. Picking one redraws the
compare in place against it. Focus stays on the dropdown, so a reader can step
through the character's history from one control.

## Smallest version

The banner's label becomes a native `<select>` over `snapshotsOf`. A pick calls
the compare's existing `enter`, which already switches when a compare is on.
The redraw keeps the banner and its select, and updates them in place, so focus
never leaves the select. A full-size version would add a
switch from the snapshot view's own banner, which this one leaves out
(question 5).

## Design

### The control

- **Where it is.** It goes in the label's place on the banner's heading line
  (`.sheetsmith-snapshot-heading`), drawn at the label's rank and in its face:
  the label's text and a chevron after it, with no box at rest. Hover takes
  `--background-modifier-hover`. Keyboard focus draws an `outline` ring on the
  wrapper that holds both the name and the chevron, not on the select, so the
  ring and the chevron read as one control (owner, at the land stop). The
  wrapper is marked while the select is `:focus-visible` (no `:has()`), and
  the select's own ring is taken off. Moving the chevron inside the select's
  box instead is deferred (`docs/BACKLOG.md` § UI). Obsidian's bare `select` rule (height, background, shadow) is reset under
  `.sheetsmith-view` (UI.md §2). The chevron joins UI.md §9's "one chevron"
  selector list rather than adding a second mark.
- **Width.** At full width it is as wide as its chosen text, with
  `max-width: 100%`, so a short label does not stretch a box across the banner.
- **Truncation.** The chosen value is drawn through `ui/select-face.ts`'s
  `drawSelectFace`. A select clips its own text, and WebKit clips it
  mid-letter, so the face is what lets it truncate with an ellipsis on every
  engine, the way the plain label truncates today.
- **On a phone** it sits on the label line beside **Back to now**, as the label
  does now. It has `min-width: 0` and takes the free room, and **Back to now**
  keeps its 44px and its words at the line's end. It is a 44px target with
  `--size-4-2` before **Back to now** (UI.md §7). The heading line is already
  44px tall for **Back to now**, so the line does not grow. The sticky controls
  line does not change.
- **Options.** One `<option>` per snapshot, its text the snapshot's label (the
  `FoundSnapshot.label` the window shows), grouped in an `<optgroup>` per month
  (`monthOf`, the window's grouping), newest first. Where two snapshots in one
  month share a label, each of those options adds ` · <short time>`
  (`readableTime(taken, 'short')`), so the list never shows two identical
  entries. *Alternative: always label · time. It is longer on every row, and the
  meta line already shows the time of the one chosen.*
- **One snapshot.** Where the character has only the compared snapshot, the
  plain label is drawn as today, because a menu with one entry offers nothing.
  *Alternative: a one-option select, which is consistent but has nothing to do.*
- **The compared snapshot is always an option.** If `snapshotsOf` no longer
  returns it (its `sheet-snapshot` link edited away mid-compare), it is added
  first, so the select never shows the wrong snapshot as chosen.

### 1. Native select, not the app's menu

**Recommendation: a native `<select>`.** UI.md §9 names it as the plugin's
control for "a choice from a closed list" (a Card's dropdown, a Table cell's
menu, the modifier form). A long list stays usable for three reasons:

- `<optgroup>` gives the window's month headings in the list itself, announced
  as groups.
- The platform draws the list. It opens scrolled to the chosen option, scrolls
  any length, and on desktop supports type-ahead by first letter. On a phone it
  is the system picker, sized to the screen.
- Nothing is capped. A character with eighty snapshots has eighty options.

*Alternative: Obsidian's `Menu`. It has no group headings a screen reader
announces, no type-ahead, and a phone draws it as a sheet the reader has to
dismiss. Its only advantage, styled rows, is something a name list does not
need.*

### 2. What carries across a switch

The rule applies only where a compare is already on. Entering fresh keeps every
reset it has today.

- **Hide marks carries.** A reader who hid marks to see the sheet as it looked
  is flipping through days as they looked. The count reads *Marks hidden* and
  the key stays hidden. *Alternative: reset to marks showing, as a fresh
  enter does.*
- **The Prev/Next position resets.** The step goes to null, so the count reads
  the new snapshot's total (*9 differences*) and **Next** starts from the first
  difference. The marked places are a different list, so "3 of 9" would point
  at nothing.
- **Scroll is kept.** `restorePosture` already puts `scrollTop` back after a
  compare draw. Nothing new is needed.
- **Open tabs and collapsed groups carry, and open records reset.** Compare's
  `ReaderPosture` keys tabs and groups by component id, which means the same
  thing in every snapshot. It keys records by position, and a struck record
  shifts those positions, which is why compare has its own posture at all.
  `ReaderPosture` gains `forgetRecords()`. *Alternative: a fresh posture, as
  today. That is simpler, but a reader on the Features tab is thrown back to
  the first tab on every pick.*
- **The strip collapses** (`stripOpen` false), since its lines are the new
  snapshot's.

#### The window's switch follows the same rule (owner decision)

Switching while comparing is one act, whichever control starts it. So a press
on another row of the snapshots window, opened while comparing, follows the
rule above too. This is a **deliberate change to the window's switch**, decided
by the owner on 2026-12-11, and not a side effect of sharing code. Until now
that press reset everything, as a fresh enter does: marks showing, the first
tab, every record closed. After this change it keeps Hide marks, open tabs,
collapsed groups and scroll, and it resets the step, open records and the
strip. Both doors call `SheetCompare.enter`, and `enter` applies the rule
wherever a session is already held. The rule lives in that one place, so the
two doors cannot drift apart.

### 3. Picking the snapshot already compared

**A no-op, by construction.** A native select fires no `change` when the chosen
option is chosen again. The window's own rule for this case is the same: it
closes and changes nothing.

### 4. The list changing underneath

- **The compared snapshot deleted elsewhere**: unchanged. The compare leaves,
  says *The snapshot was deleted, so the sheet is back to now.*, and shows a
  `Notice`.
- **The compared snapshot renamed**: unchanged. The compare follows the
  `TFile` and redraws. The redraw updates the select in place (§ The select is
  kept), so a label-less snapshot's option reads its new name.
- **The list is read when the chrome draws**: `snapshotsOf` runs on every compare
  draw, a cache read per note and no body read, as the window costs. A snapshot
  of this character taken, deleted or relabelled elsewhere shows up at the next
  draw (any outside change, a pick, a layout save). This is the window's rule:
  it shows up "the next time it opens". No new vault listener is added.
- **An outside redraw also updates in place.** Every compare draw goes through
  the one path below, whatever started it: a pick, a change to the character
  from outside, the compared snapshot edited or renamed, or a layout save. So
  the select keeps focus across all of them.
- **While the dropdown is open**, the options are rewritten only where the
  list has actually changed (the same files, labels and months, in the same
  order, means nothing is touched). A redraw that leaves the list as it was
  therefore leaves an open list alone. A redraw that changes it rewrites the
  options under the open list, and the platform may close it. That needs a
  snapshot of this character taken or deleted while the reader's list is
  open, and it is accepted.
- **A pick of a snapshot deleted since the draw**: `enter` checks that the file
  is still in the vault before reading it. If it is gone, the compare stays on
  the current snapshot. The select's value goes back to it, and the gone option
  is removed in place. *That snapshot no longer exists.* is said in the
  banner's live region and in a `Notice`. Focus never moved, so it is still on
  the select.
- **A pick that cannot be compared** (no frozen layout, or one that does not
  parse): `enter` already returns `readComparable`'s sentence. The compare
  stays on the current snapshot, and the select's value goes back to it, with
  the face's `refresh`. The sentence is said in the banner's live region and in
  a `Notice`. Nothing is redrawn, and focus is still on the select. This is
  the window's in-place refusal, moved to the only place the banner has to say
  it.

### 5. The snapshot view keeps the plain name

The banner is shared (`snapshot-banner.ts`), and the snapshot view does not
take the control. A snapshot opened as a note is a file in its own tab, so
switching it would mean navigating to another file. Its **More options →
Snapshots** window already does that, and marks *This snapshot*.
`drawSnapshotBanner` gains an optional `drawLabel(into, text)` that draws in the
label's place, and without it draws today's plain label. Only
`compare-chrome.ts` passes one. *Alternative: the same control in the snapshot
view, opening the pick in place of the current note. It is its own small
route if wanted.*

### 6. Accessible name, and what a pick says

- **Name.** A visually hidden `<label for>`, *Compare with*, a literal at its
  one site (`docs/PATTERNS.md` §1: `src/en.ts` holds text read at two or
  more). A screen reader hears *Compare with, Level 5, pop-up button*. The name is not
  given by `aria-label`, because the app draws a tooltip for every
  `aria-label`, and the window's rows were moved off it for that reason. The
  visible text is the value, so WCAG 2.5.3 holds.
- **On a pick** focus does not move, because the select is never removed (§ The
  select is kept). The screen reader hears the select's new value as it is
  chosen. The banner's polite live region, which is kept too, then says the
  entering sentence, unchanged: *Comparing with Session 12: no differences.*

### The select is kept across a redraw

**The select element is never replaced while a compare is on. The redraw
updates its options and its value in place.** Two things follow from that.
Nothing is ever removed from under an open iOS picker, and focus stays on the
select because it never leaves.

- **Only removing the element would drop focus**, so no re-parenting trick
  works. The redraw has to leave the element where it is. Today
  `SheetView.renderSheet` empties the whole view (`root.empty()`). While
  comparing, it instead empties everything except the compare's banner: the
  session's `kept()` returns the banner, and the view removes every other
  child of the root. A live sheet still empties the whole view.
- **The banner is updated in place.** `drawSnapshotBanner` returns an
  `update(snapshot, parts)` that rewrites the label slot's value and the meta
  line, and keeps the heading line, the phone **Back to now** and the live
  region. `snapshot-switch.ts` returns an `update(list, compared)` that
  rewrites the options only where the list changed, sets the value, and calls
  the face's `refresh`. The snapshot view never calls either `update`, so it
  draws as today.
- **The rest of the chrome redraws after the banner**: the controls line, the
  key and the strip are re-created as siblings after it, then the grid. That
  is the order and position they have today.
- **The label slot changes kind only when it must.** If the character goes from
  one snapshot to two, or from two to one, the slot swaps between the plain
  label and the select. Focus cannot be on a plain label. Where the select had
  focus and is replaced by the plain label, focus goes to the view, as
  **Back to now** leaves it.
- **A fresh enter draws a new banner**, and leaving removes it with everything
  else, as today.

### Where the code goes (`docs/PATTERNS.md` §2, §10)

- `src/view/snapshot-switch.ts`, new: it draws the select from a
  `FoundSnapshot[]` and the compared file (months, duplicate times, the hidden
  label, the face) and reports a pick. It has its own
  `src/view/snapshot-switch.test.ts`.
- `src/view/snapshot-banner.ts`: the `drawLabel` hook and `update`.
  `compare-chrome.ts`: passes the hook, with a new `onSwitch` option, and
  draws its other siblings after a kept banner. `compare-session.ts`: reads
  `snapshotsOf(app, character)` per draw (the host gains the character's
  `TFile`). It handles the carry rules, the kept banner (`kept()`), and the two
  refusals. `sheet-view.ts`: while comparing, empties all but `kept()`.
  `reader-posture.ts`: `forgetRecords()`. Each existing test file grows with
  its module.
- **No extraction is needed.** The list is already shared: `snapshotsOf` in
  `src/snapshot-scan.ts` is what `SnapshotsModal` calls. Its header's caller
  list gains the compare.
- Styles in the `src/styles/` part that holds the compare chrome, never
  `styles.css` by hand.

## Config fields

None.

## Data and file model

Nothing is stored and nothing is written. The switch reads snapshot notes as
compare already does. Character notes and snapshot notes are byte-identical
after any number of picks (Constraints 3 and 4).

## Acceptance criteria

- [x] While comparing, the banner's name is a select named *Compare with*
      listing this character's snapshots newest first, in one `<optgroup>` per
      month, the compared one chosen. Test: `snapshot-switch.test.ts`.
- [x] Two same-label snapshots in one month read `label · time`, and others
      read the label alone. Test.
- [x] With one snapshot the plain label is drawn and no select. Test.
- [x] The snapshot view's banner draws the plain label, never a select. Test:
      `snapshot-banner.test.ts` or `snapshot-view.test.ts`.
- [x] A pick redraws the compare against the picked snapshot: the label, meta,
      count, marks and strip are all the new snapshot's. Test:
      `compare-session.test.ts`.
- [x] **The select is the same element before and after a pick, with focus
      still on it** (`===` on the node, and `document.activeElement`). It is
      also the same element after an outside redraw: a change to the character
      note, and the compared snapshot modified. Test:
      `compare-session.test.ts`.
- [x] A redraw whose list is unchanged does not touch the options (the same
      `<option>` nodes). Test: `snapshot-switch.test.ts`.
- [x] Across a pick, Hide marks carries, the step resets, the active tab is
      kept, open records close, and the strip collapses. Test.
- [x] **A press on another row of the window while comparing follows the same
      rule**: Hide marks kept, the step reset, the active tab kept, open
      records closed, the strip collapsed. Test: `compare-session.test.ts`,
      driven through `enter` as the window calls it, so a change that drifts
      the doors apart fails.
- [x] A pick that cannot be compared, or of a file deleted since the draw,
      leaves the compare on the current snapshot. The kept select's value goes
      back to it (the deleted file's option removed), the sentence is in the
      live region and a `Notice`, and focus is on the select. Tests.
- [x] The live region says *Comparing with <label>: <n differences>.* after a
      pick. Test.
- [x] `npm test`, `npm run lint`, `npm run build`, `npm run docs:build` and
      `npm run docs:shot` pass.
- [x] `npm run vault:check -- snapshot-compare` passes, including the new and
      the extended steps below, and ends with the same open tabs it started
      with.

### Vault check

Added to `vault-check/checks/snapshot-compare.mjs`:

- **Switch from the banner.** Enter compare with *Level 5* through the window.
  First, the list, read from the select:
  - the `<optgroup>` labels in order are *December 2026*, then *November
    2026*;
  - the options in order are *Session 12* (in *December 2026*), then *Level 5*
    (in *November 2026*);
  - the selected option is *Level 5*.

  Then tag the select node (a property set on it through `evaluate`) and pick
  *Session 12*. Assert:
  - the label reads *Session 12* and the count reads *No differences*;
  - no `.sheetsmith-compare-changed` mark is left;
  - the selected option is *Session 12*;
  - the select still carries the tag, so it is the same element;
  - `document.activeElement` is that select.

  Pick *Level 5* back. Assert that *Level* is tagged *Now 7* again, that the
  count reads *10 differences*, and that the tagged select is still the focused
  element. Both notes are byte-identical after the step.
  **How the pick is driven:** the select is focused through `evaluate`, and the
  value is set directly with a dispatched `change`, as **More options** is
  driven through `paneMenu`. On macOS the select's list is a native menu that
  CDP cannot press, and a real click would open it and block the run. The
  check's header names this gap. The focused shot reaches the select by a
  real CDP Shift+Tab from **Previous**, and asserts that the focused element is
  the banner's tagged snapshot select and `:focus-visible`, that the wrapper's
  outline is solid and the select's is none, and that the ring's box holds the
  chevron's painted box, before shooting.
- **The window's switch keeps the same posture.** While comparing with
  *Level 5*, press **Next** until the *Features* tab is open, then press
  **Hide marks** (Next is disabled while marks are hidden, so the order is
  that one). Open the window from **More options → Snapshots**, since while
  comparing the `history` action is **Back to now**, and press the
  *Session 12* row. Assert that Hide marks is still pressed, that the count
  reads *Marks hidden*, and that the *Features* tab is still the active one.
- **The phone step, re-measured.** The existing 380px step, under
  `app.emulateMobile` with the long *Level 5* label, now asserts that the
  heading line holds the select and **Back to now** on one row, that the
  select's face is ellipsised (`scrollWidth > clientWidth`), that both are at
  least 44px tall, and that the sticky controls line is still one row.

**Fixture.** No new file. The fixture in `snapshot-compare.md` § The vault
fixture already holds the two snapshots a switch needs, and they differ:
`Sheetsmith snapshots/Mira/Mira - Level 5.md` (taken `2026-11-20T19:00`, 10
differences from Mira now) and `Sheetsmith snapshots/Mira/Mira - Session 12.md`
(taken `2026-12-08T20:00`, none). Those two months are the two groups the list
assertion reads. A clone that rebuilt that fixture has what this check presses,
as long as Session 12 keeps that stamp. `snapshot-compare.md` does not record
the stamp, so this spec does.

### Shots for the design review

From the real app through the vault check, never the harness, which has no
compare: the banner with the select at rest and focused, in both themes, at
full width, and the 380px phone heading line with the long label truncated
beside **Back to now**.

## Commit boundaries

For `/land-it`, applied once at the end. There are no `Co-Authored-By` trailers.

1. `feat: Switch the compared snapshot from the banner`. Adds
   `snapshot-switch.ts` and its test, the banner's `drawLabel` hook and
   `update`, the chrome's `onSwitch` and its kept banner, the view emptying
   all but the kept banner while comparing, the session's switch handling
   (one carry rule for both doors, both refusals),
   `ReaderPosture.forgetRecords`, the styles, the
   regenerated `styles.css`, and the unit tests.
2. `test: Check switching snapshot in the vault`. Adds the banner switch step
   (with the list's order, groups and choice), the window-switch posture step
   and the re-measured phone step to
   `vault-check/checks/snapshot-compare.mjs`.
3. `docs: Record the snapshot switcher in the spec`. Updates SPEC §8's compare
   bullet. "A banner holds the label" becomes the label as a switcher of the
   character's snapshots, and the bullet gains one clause: switching while
   comparing, from the window or the banner, keeps Hide marks, open tabs and
   scroll, and starts the step and the records afresh. It updates the guide's
   *Compare with now* in `site/guide/snapshots.md` (select the snapshot's name
   to compare with another; a switch keeps Hide marks and the open tab), the BACKLOG § UI row *Compare cannot switch
   snapshots without leaving it*, which is removed, `snapshot-compare.md`'s
   deferred line, which points here, and this spec's status.

## Deliberately not doing

- **The switcher in the snapshot view** (question 5).
- **Keeping focus on the other chrome controls across a redraw.** Only the
  banner is kept, so only the select keeps focus. **Next**, **Hide marks** and
  the rest are re-created, as today.
- **A live list.** The list is read at each draw, not on every vault event.
- **Comparing two snapshots.** It stays in §13, and compare is with now only.
- **Every other compare row in `docs/BACKLOG.md`**, untouched: Table row marks,
  the changed Table's tint showing only below its rows, compare support for
  Track, Roster, Stat block and Passport, unique tab-panel ids across two open
  sheets, and the Record set example for the registry test.
- **Compare in the harness.** It is still absent, and the shots come from the
  vault check.
- **A command or hotkey to switch.** The select and the window are the doors.

## Checked on a device at the land stop

On iOS the system picker may fire `change` before it closes. Because the select
is kept and updated in place (§ The select is kept across a redraw), a pick
replaces nothing under the open picker. The fix is built up front, not held in
reserve. Mobile emulation cannot show an iOS picker, so the owner still tries
one pick on a real phone at the land stop.
