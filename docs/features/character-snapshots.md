# Character snapshots

Status: shipped (the owner approved the full design on 2026-12-07, after one revision: links rewritten at the take, the parser rule reworded for SPEC §3, and form controls disabled, with view-only controls let through by one shared marker)
Amended 2026-12-07, before vault:check (owner): one entry point. The `history` header action and **More options → Snapshots** open one modal that lists the character's snapshots, with a delete button per row, and takes new ones from a label field at its top. It replaces the `camera` action, the separate label prompt and the separate **Show snapshots** list.
Amended 2026-12-08, before the build of the modal (owner, after a design round of three directions): the modal is direction C, a timeline grouped by month. It has a small **New snapshot** at its top right that opens an inline entry, a trailing chevron on each row, and a `--text-muted` delete named for the snapshot's label. Its heading reads *Snapshots* with the character's file name as a muted line under it. `history` is the one icon everywhere, the snapshot view's tab included. § The snapshots modal is rewritten, and the states the directions did not show are specified: opened from a snapshot view, after a delete, a take's error, and a take being written.
Amended 2026-12-09, at the land stop (owner). The read-only dim is lifted, so a snapshot's disabled fields and blocked buttons keep `opacity: 1`. Text-like inputs and textareas take `readonly` instead of `disabled`, so a cut-off value can be scrolled, selected and copied, which also settles D4's phone route. Write-only controls are hidden in a snapshot. The banner reads label, then date, then *Read-only*. A row in the snapshots window keeps `--font-normal` at phone width. No write indicator is accepted. The two fixes to shared code land as `fix:` commits ahead of the feature. The vault fixture's character is renamed to a person's name. § Read-only, the banner, the modal's phone rules, the vault check, Commit boundaries and Deliberately not doing follow.
Board card: let a user keep a character as it was at a moment they choose, and
look back at it later. From the launch thread: a LitRPG writer wants the main
character's sheet kept per level. Today the only route is Obsidian's own **Make a
copy**, since the plugin has no duplicate command, and that makes a second live
character. Ships in 0.13.0.

Full route (`docs/WORKFLOW.md` § Routes): gated on a model question nobody had
asked, and a surface nobody has built, a read-only sheet. Stops: the model
question (already settled by the owner, below), spec approval, the land stop.

## Model question

**SPEC §13, entered by this spec: "What is a snapshot of a character: where does
it live, does it count as a character, and what layout does it read through?"**
The owner settled it before this spec was written. What follows is the answer and
the argument for it. The `Resolved:` entry is `/land-it`'s to write once it is
built.

**The answer.** A snapshot is a separate note that does not carry
`sheet-layout`. It holds the character's body verbatim, a frozen copy of the
layout's text as it stood, a label the user typed, the time it was taken, and a
frontmatter link back to the character. It is not a character anywhere. It opens
in a read-only snapshot view, never the live sheet. It gets no resets and no
promoted fields. It is not in the layout picker, no rename migration walks it,
and no party Base counts it. It reads through its frozen layout copy, so it shows
what the sheet showed, derived numbers included, and it never needs migrating.

**Why a separate note, and not a section or a key in the character.** A section
in the character would put old values in front of every reader that walks
sections. The rename migration (§10) would rewrite them under today's names, the
reset plan would see them, and a layout edit that lands on their label would
adopt them (`section-adoption.ts`). Keeping it out of the character keeps the
format of every character that takes no snapshot exactly as it is (Constraint 3),
and puts nothing in that note for the code that treats it as live to find.

**Why without `sheet-layout`.** That key is the one fact every live-character
path reads, so leaving it out keeps a snapshot off all of them at once, with no
new check at any of those sites. The table under Data and file model cites each
path from the code.

**Why a frozen copy of the layout, and not the live one.** Meaning lives in the
layout. Values are kept and meaning is not, and D&D Beyond's 2014 characters
showing 2024 rules text is the external case. Foundry dnd5e 2.1 shows the
schema-change half: old records were hidden or half-migrated. A snapshot read
through today's layout would show a removed component's value as nothing. It
would show a renamed one's as empty, and a changed formula's derived number as
what it would be now, not what it was. A frozen copy shows what the sheet showed
on the day. It also means a snapshot never needs migrating, which is what lets
the migrations ignore it. **The accepted cost** is the size of one layout's text
per snapshot (see Size and clutter).

**The three questions step 1 asks.**

- *The §4.1 contract:* unchanged. No component learns snapshots exist. The
  read-only view is a pass over the drawn DOM in `view/`, not a new member every
  component must honour. Four component sites gain one shared marker for
  controls that only change what is shown, which a component that omits it
  fails safe on (Design § Read-only).
- *What it publishes:* nothing new. A snapshot's formulas resolve among its own
  components through its own frozen layout, and nothing on a live sheet can read
  a snapshot.
- *Existing notes (Constraint 4):* taking a snapshot reads the character and
  writes nothing to it. No layout edit reaches a snapshot, because nothing walks
  one.

**What it rules out:** compare and restore. Each is its own §13 entry, recorded
by this spec (Deliberately not doing).

## What it does

From a character's sheet, the user takes a snapshot and types what it marks:
*Level 5*, or *End of chapter 12*. The plugin writes a new note holding the
character as it is now and the layout as it is now, and the date. Later the user
opens it from the same list, one press from the sheet, and sees the sheet exactly as it
was, read-only, with its derived numbers as they were. They can delete it like
any note.

## Smallest version

The **Take a snapshot** command and a label field, the snapshot note, and the
read-only snapshot view, opened on arrival as a sheet is. It gives up the sheet's
header action and pane-menu entry, the list of a character's snapshots in the
modal, and both delete gestures. A user finds snapshots through the
character's backlinks (the frontmatter link puts each one there), the file
explorer, or search, and deletes them as any note. It still meets every
not-a-character guarantee, and the not-a-character guarantees are what the owner
settled.

## Design

### Taking a snapshot

**One entry point: the snapshots modal** (§ The snapshots modal, below). Taking
a snapshot, finding one and deleting one all happen there, and it is reached
three ways:

- **A header action** on every sheet: Obsidian's built-in `history` icon, titled
  **Snapshots**, beside the existing **Open as Markdown** action
  (`sheet-view.ts`'s constructor). It is the one snapshot icon: the snapshot
  view's tab and both views' **Snapshots** menu entries use it too
  (§ The snapshot view, Tab icon).
- **More options** on the sheet: one entry, **Snapshots**, with the same icon, in
  `SheetView.onPaneMenu` beside **Open as Markdown**. This is the door a phone
  can read, because "an action's title is a tooltip a finger cannot raise" (SPEC
  §8).
- **Two commands, kept so a hotkey can reach each**, ids unchanged:
  `take-snapshot`, named **Take a snapshot**, opens the modal with the new
  snapshot entry already open and its label field focused; `show-snapshots`,
  named **Show snapshots**, opens it with the newest row focused, or with the
  entry open and its field focused where there is no row. Both use a
  `checkCallback`. `take-snapshot` is offered while a `SheetView` is active,
  because the layout it freezes is the one that sheet loaded. `show-snapshots` is
  offered on a sheet, and on a snapshot view whose `sheet-snapshot` link
  resolves, where it opens the character's modal without **New snapshot** or
  the entry (§ From a snapshot view).

Not offered on a markdown view of a character. Deliberately not doing says why.

**The label is free text and required.** It is never a level, it is never
detected, and nothing runs when a level changes (SPEC §11's level-up automation
non-goal). Many systems have no level: Blades in the Dark, Call of Cthulhu,
Mothership 1e, Ironsworn and Fate. Multiclassing makes "the level" ambiguous
where one does exist, and LitRPG authors track by chapter. Versions people keep
on purpose are named on purpose (Google Docs named versions, Notion bookmarks,
Note Snapshots, Save History). Automatic histories name nothing and expire. A
forced save at level-up was proposed and rejected. A snapshot the user takes was
not objected to.

**What the press does, in order:**

1. **Reads the character text as the sheet shows it, from disk.** The modal took
   focus from the sheet, so any field mid-edit committed through the view's
   ordinary blur commit before the press. The press then flushes the sheet's
   pending save (`await view.save()`), so disk holds the buffer, and reads the
   note from disk. Disk, not `getViewData()`, because the link rewrite (step 4)
   reads link positions from `metadataCache`, and the cache describes the file
   on disk. Where the text read does not equal the view's buffer, the reader
   edited during the flush; the press reads again once, then refuses with *Aramil
   changed while the snapshot was being taken. Take it again.* A Table's
   uncommitted draft row is not in the note, so it is not in the snapshot.
2. **Parses it with `parseCharacter`.** If that throws, the snapshot is refused
   with a `Notice`: *Aramil does not read as a character, so there is nothing to
   snapshot: <parser's sentence>* (the sheet is already showing that sentence).
3. **Reads the layout file's bytes** through the same lookup the sheet used
   (`loadLayout`'s resolution: the layout folder, by name). Refused with a
   `Notice` where the layout is missing: *Layout "X" was not found in "Y", so the
   snapshot would have nothing to read through.* Refused where the bytes do not
   parse under `parseLayout`: *Layout "X" does not parse, so a snapshot taken now
   could not be read. Repair it with Edit as JSON first.* The bytes are copied as
   they are, not re-serialised. This follows `docs/features/layout-import-export.md`'s
   rule that export copies bytes, so a key this version does not know survives. The
   parse only proves the copy will be readable.
4. **Rewrites the body's links so they resolve from the snapshot's path**, in
   one pass over the text (Data and file model § Link rewriting). This is the
   only transform the body goes through.
5. **Writes one new note** with `vault.create`: the frontmatter, body and tail
   described under Data and file model. The snapshot folder is created first
   where missing. A failed write is a `Notice` with the error, and nothing else
   is touched. A folder created just before a failed write may stay behind,
   empty.
6. **Says so as today: the modal closes, and a `Notice` reads *Snapshot
   "Level 5" taken.* with an **Open** link**, in the clickable-notice shape
   `ui/undo-notice.ts` already draws. **Open** opens the snapshot in a new tab.
   Nothing opens by itself: that would take the reader off the live sheet, and
   on a phone that means the whole screen, in the middle of a session. A refusal
   at any step above is drawn under the entry as the modal's error line
   (UI.md §10: failure in place, § The snapshots modal, A take's error), and the
   modal stays open with the label kept in the field.

The character note is never written. vault:check proves it with hashes.

### Where it goes and what it is called

- **Folder: `Sheetsmith snapshots/<character basename>/`, at the vault root.**
  It is a fixed name for this cycle, parallel to `Sheetsmith layouts`.
  **Exception: where this character already has snapshots, a new one goes in
  the folder holding the newest of them**, found by the scan in § The snapshots modal.
  That rule keeps a character's snapshots together after the character is
  renamed.
- **Why not beside the character, the obvious place.** A party Base filtered by
  folder would count them. The test vault's own `Party.base`, built for
  `docs/features/promoted-fields.md`, filters `file.inFolder("Characters")`, and
  a Dataview `FROM "Characters"` does the same. A snapshot in
  `Characters/Aramil snapshots/` would be a row in that Base with every promoted
  column empty. Leaving promoted keys out is not enough on its own, so the
  folder has to be outside the characters too. **What the root folder needs:**
  in a vault whose links use Obsidian's **Relative path to file** format, the
  body's relative links would resolve from the snapshot's folder rather than the
  character's, and break. That is true of any folder other than the character's
  own, so the take rewrites them wherever snapshots live (Data and file model §
  Link rewriting). Approved by the owner with that rewrite.
- **Note name: `<character basename> - <label>.md`.** The label has every
  character Obsidian refuses or links break on (`\ / : * ? " < > | # ^ [ ]`)
  replaced by a space. Runs of spaces collapse, the ends are trimmed, and the
  filename part is cut at 100 characters. Where nothing is left, the time taken
  (`YYYY-MM-DD HHmm`) stands in. A taken name is deduplicated the way
  `characters.ts` does it, with ` 1`, ` 2`, and so on, through `normalizePath`.
  The label itself is kept exactly as typed in frontmatter, so only the filename
  is lossy.
- **When the character is renamed or moved:** the frontmatter link follows
  through Obsidian's own link updating (**Settings → Files and links →
  Automatically update internal links**, on by default), since it is a wikilink
  property. **The folder does not follow**, by decision: renaming a folder the
  user may have reorganised is a write nobody asked for. Nothing depends on the
  folder: the list finds snapshots by link, and the rule above keeps new ones
  beside the old. A move changes nothing, because the folder is not under the
  character's. **With link updating off**, a rename breaks the link. The
  snapshots still render, and the banner says the character was not found
  (§ Error states). Neither this nor anything else rewrites them.

### The snapshots modal

Direction C of the 2026-12-08 design round: a timeline grouped by month. The
round's mockups are in the session scratchpad, not the repository. This section
is what the build reads.

Amended 2026-12-08, from the real app (owner): in Obsidian the rows inherited
the app's default button styles. The label and date were centred, the chevron
wrapped onto its own line, the row height doubled, and the second row looked
dimmed. **The rule now:** a row is left-aligned, with no inherited centring. Its
height comes from its content, not from the app's button height, and the
chevron sits on the same line, at the end. On desktop the label and the date
share one line. On a phone the label sits over the date. **The row's own
tooltip is removed**, since it only repeated the row's text. The delete button's
tooltip and `aria-label` (*Delete <label>*) stay. **From now on, shots of this
window come from the real app through vault:check**, not from the harness
render. The harness shots below may stay as a development aid, but they are not
the evidence.

**An Obsidian `Modal`, not a `SuggestModal`.** A `SuggestModal` is one query
field over a list of choices, and Enter chooses the highlighted one. This modal
needs a field whose Enter takes a snapshot, a button beside that field, and a
second control on every row. A `SuggestModal` has none of those. The list stays
short (one character's snapshots), so filtering by typing is not missed. The
modal's root gets `sheetsmith-snapshots-modal` on `modalEl`, and every rule for
it in `src/styles/` is scoped there (UI.md §2's rule, read for a surface outside
the sheet). `modalEl` gets `aria-labelledby` pointing at the heading and
`aria-describedby` pointing at the file-name line. A screen reader then hears
*Snapshots, Aramil* when the modal opens.

**Top to bottom:**

1. **Heading:** *Snapshots*, in the app's `titleEl`. Under it is one muted line
   (`.sheetsmith-snapshots-character`, `--text-muted`, `--font-ui-small`) with
   the character note's file name, *Aramil*. The file name is the name the
   plugin has. No display name is added to the component contract for this,
   and the note and folder names do not change (§ Where it goes). **The line
   sits tight under the heading**, with no gap beyond the line's own leading, so
   the two read as one block on desktop and on phone. The space that separates
   them from the top bar goes below the line, not between it and the heading.
2. **The top bar** (`.sheetsmith-snapshots-topbar`), one flex line:
   - at the inline start, the count, muted at `--font-ui-small`: *1 snapshot* or
     *3 snapshots*. It is empty where there are none;
   - at the inline end, **New snapshot**, a plain button: neither `mod-cta` nor
     a `clickable-icon`, and small, since the timeline is what the modal is
     for. A press opens the entry (3) at the head of the timeline and focuses
     its field. Where the entry is already open, a press only focuses the
     field. It does not toggle the entry closed, because a half-typed label
     should not vanish under a second press. It carries
     `aria-expanded` (`false` while the entry is closed, `true` once open) and
     `aria-controls` the entry. The entry stays open until the modal closes.
3. **The entry** (`.sheetsmith-snapshots-entry`), the first node on the
   timeline, with its dot in `--interactive-accent` where every row's dot is
   `--text-faint`. Its box is `--background-secondary` with a
   `--background-modifier-border` border at `--radius-m`. Inside it:
   - the label field, a text `input` named **Label** by a visible `<label>`,
     with placeholder *Level 5, or chapter 12*. **The label is required.** The
     placeholder is short so it does not clip at the field's narrowest width;
   - **Take snapshot**, the app's `mod-cta` button, on the same wrapping line
     as the field. It is disabled while the field is blank or whitespace. Enter
     in the field presses it;
   - under the line, muted (`--text-muted`, `--font-ui-small`, tabular
     figures), *Now · Dec 8, 2026, 2:32 PM*: the time a snapshot taken now would
     carry, in `moment`'s locale format (`ll, LT`). It refreshes when the entry
     opens. The time recorded is the time of the press;
   - under that, the description, muted at `--font-ui-smaller`: *Name what this
     moment marks: a level, a chapter, a session.* The modal's error line uses
     the same slot (§ A take's error, below).
4. **The timeline** (`.sheetsmith-snapshots-timeline`), the modal content's
   scroll region. A vertical line runs down its inline start, drawn by a
   `::before` in `--indentation-guide-color` at `--indentation-guide-width`: the
   same line Obsidian draws for indent guides, so it reads as the app's own
   rule and not a new ornament. **The line is drawn only beside rows.** It is
   not drawn beside the empty sentence, and not under the entry when the list
   is empty. With no rows, the timeline draws no line, and the entry's dot
   stands alone. Snapshots are newest first by
   `sheet-snapshot-taken`, with file creation time as the fallback, and are
   grouped by the month they were taken in, in local time.
   - **A month heading** (`.sheetsmith-snapshots-month`): *December 2026*
     (`moment`'s `MMMM YYYY`), muted, `--font-ui-smaller`,
     `--font-semibold`, set on the line. It is a `<div>` with an `id`, followed
     by a `<ul>` that names itself with `aria-labelledby`. A screen reader
     therefore hears *December 2026, list, 3 items* and can move between months.
     A month with no snapshots gets no heading.
   - **A row** is an `<li>` with a dot on the line (decorative: a pseudo-element
     or an `aria-hidden` span, at `--size-2-3`, ringed in `--modal-background`
     so it sits cleanly on the line). It holds two controls:
     - **The open button**, which fills the row. The label sits at
       `--font-ui-medium`, `--text-normal`, and wraps rather than truncating.
       The time follows at the inline end, muted, `--font-ui-smaller`, in
       tabular figures, as `ll, LT` (*Dec 7, 2026, 2:32 PM*). The full date is
       kept under the month heading because it is locale-safe, and a
       day-only format is not. The muted colour is the plugin's own rule on the
       time class, not inherited from a modal class. The earlier list painted
       its time at `--text-normal`, and a design review caught it. The button
       ends with a **trailing chevron** (`chevron-right`, **`--text-muted`**,
       `aria-hidden`). It is not the app's faint `setting-item-chevron` colour,
       which measured 2.30:1 in light, under 3:1 for a mark that carries meaning.
       The chevron is there so the row reads as openable at rest, before any hover.
       A press opens the snapshot's read-only view in a new tab and closes the
       modal. **Its accessible name is its visible text**, given by
       `aria-labelledby` pointing at the label span and the time span, so the
       spoken name contains what is on screen (WCAG 2.5.3). It is not given by
       `aria-label`, because Obsidian draws a tooltip for any `aria-label`, and
       the owner asked for no row tooltip. `aria-labelledby` joins its parts
       with a space, so the name is *Level 5 Dec 7, 2026, 2:32 PM*, with no
       comma after the label.
     - **The delete button**: a `clickable-icon` with the `trash-2` icon, at
       the row's inline end, at **`--text-muted`**, raised from the round's
       `--text-faint` so it can be seen at rest. On hover (`(hover: hover)`
       only) and on `:focus-visible` it turns `--text-error`. **Its tooltip and
       `aria-label` name the snapshot's label**, *Delete Level 9*, set together
       with `setTooltip` or `aria-label` plus `title`. Obsidian's own
       confirmation shows only the file name, so the button is where the reader
       sees which moment they are deleting. A press calls
       `app.fileManager.promptForDeletion(file)`, the app's own confirmation,
       which honours the user's trash preference, exactly as **Delete
       snapshot** does.
   - **Hover and focus.** Under `(hover: hover)` a row takes
     `--background-modifier-hover` at `--radius-s`. The open button's
     `:focus-visible` ring is the app's input focus ring
     (`--background-modifier-border-focus` at `--input-border-width-focus`).
     Nothing is shown only on hover: the chevron and the delete icon are drawn
     at rest. **No focus ring is ever clipped**, not by the timeline's scroll
     region and not by the top bar. That covers the open button's ring, the
     delete button's, **New snapshot**'s, and the field's and **Take
     snapshot**'s in the entry. The scroll region carries inline and block
     padding at least as wide as the ring, so a ring on the first row, the last
     row or either edge draws whole, and scrolling a focused row into view
     leaves its ring visible under the top bar.
5. **Empty:** where the character has no snapshots, **the entry is already open
   when the modal opens**, its field has focus, and **New snapshot** reads
   `aria-expanded="true"`. Under the entry is one muted sentence, *No snapshots
   of Aramil yet.*, with the file name.

**Focus order** follows the DOM: the modal's close button (the app's), **New
snapshot**, then, while the entry is open, its field and **Take snapshot**, then
each row's open button and delete button in turn, newest first. **Initial
focus:** the label field, in an open entry, when the list is empty or the modal
was opened by `take-snapshot`. Otherwise it is the newest row's open button,
with the entry closed. That way a reader who came to look back gets no phone
keyboard over the list, and a reader who came to take one is already in the
field. **Initial focus is placed after the app's own**, in `open()` after
`super.open()`, not in `onOpen`. The app's `Modal.open` focuses the modal's
first focusable element once `onOpen` returns, which would land on **New
snapshot** or the field, whatever `onOpen` chose. The stub's `Modal` does the
same, so the test sees what the app does (Commit boundaries, the second `fix:`).

**A take** closes the modal and raises the *Snapshot "<label>" taken.* notice
with **Open** (§ Taking a snapshot, step 6). Nothing opens by itself.

**While a take is being written** (from the press until the write resolves or
refuses), **Take snapshot** is `disabled`, so two presses take one snapshot,
and Enter in the field does nothing. The entry carries `aria-busy="true"`. The
button keeps its text and draws as the app's disabled CTA: no spinner, since the
write is a local file and usually takes less time than a spinner would need to
be seen. The field stays editable. Closing the modal mid-write (Escape, or the
close button) does not cancel it: the write finishes and the notice still
fires, because the take never depended on the modal staying open.

**A take's error.** A refusal at any step of § Taking a snapshot is drawn in the
description's slot, under the entry's line: the plugin's sentence in
`--text-error`, `--font-ui-small` (`.sheetsmith-snapshots-error`), replacing the
description while it shows. The modal stays open, and the entry stays open with
the label kept in the field. The field gets `aria-invalid="true"` and
`aria-describedby` pointing at the error, focus returns to the field, **Take
snapshot** is enabled again, and the modal's live region speaks the sentence
once. No `Notice` is raised. Editing the field clears the error, and the
description returns. UI.md §10: failure in place, in the plugin's own words.

**After a delete.** Confirmed: the row is removed in place, and nothing else is
redrawn. Its month heading goes with it where that month is now empty, and the
count updates. The live region says *Deleted Level 5.* Focus moves to the open
button of the row that took its place, which is the next older one. Where the
deleted row was last, focus moves to the row above. **Where none is left**, the
empty sentence is drawn and focus moves to **New snapshot**. The entry is not
opened, so a reader who was pruning does not get a keyboard. From a snapshot
view, which has no **New snapshot**, focus moves to the empty sentence instead,
made focusable with `tabindex="-1"`. An entry open at the time of the delete
stays open with its text. Cancelled: the row stays, and focus returns to the
delete button that was pressed. The modal re-focuses after `promptForDeletion`
resolves, because the confirmation is a second modal stacked over this one, and
where focus lands when it closes is up to the app, not something the plugin can
rely on. A snapshot deleted while it is open in a tab closes that tab, as
Obsidian closes any deleted file's leaves.

**Why the list now offers deletion.** The first design kept deletion on the
thing being deleted: **Delete snapshot** in the snapshot view's menu only. The
owner changed that. A writer pruning a character's history after twenty chapters
would have to open every snapshot to delete it, and the list is where the whole
history is in view. The app's own confirmation on every press is the guard that
made the menu-only rule feel safer, so the guard stays, and the button's name
carries the label the confirmation leaves out. **Delete snapshot** stays in the
snapshot view's **More options** too: a reader looking at a snapshot they do not
want should not have to go back to the list.

**From a snapshot view.** `show-snapshots`, and **Snapshots** in the snapshot
view's **More options**, open the same modal for the snapshot's character. The
heading is the same, and the muted line is the character's file name, not the
snapshot's. **There is no New snapshot and no entry**: taking a snapshot of a
snapshot is out, and this view has no sheet to take one from. The top bar holds
only the count. Initial focus is the newest row's open button. The row for the
snapshot already showing reads *This snapshot* in place of its time, keeps its
chevron, and pressing it only closes the modal. Its delete button works as on
any row, and confirming it closes the tab behind the modal. Where the
`sheet-snapshot` link does not resolve, neither door is offered, since there is
no character to list. The snapshot view gets no **Snapshots** header action: the history icon
in a header means "this character's snapshots", and on a snapshot it would read
as this snapshot's history.

**Phone (380px).**

- The modal is the app's, full width on a phone, with the app's own padding. The
  top bar stays one line: the count and **New snapshot** fit at 380px. In the
  entry the field takes the whole first line (`flex: 1 1 100%` below the
  modal's 360px content width, measured in the harness), and **Take snapshot**
  wraps to the second, at the inline end.
- A row is one line of two controls. The open button takes the width, with the
  time stacked under the label, both wrapping rather than truncating, and the
  chevron at its end. The delete button sits beside it, with **`--size-4-2`
  between the open area and delete**, so a press meant to open cannot land on
  delete. Under a coarse pointer the delete button is 44×44px
  (`--touch-size-m`), the open button is at least 44px tall, and **New
  snapshot** is at least 44px tall (UI.md §7's target).
- **A row's weight stays `--font-normal`** at phone width, not the app's
  heavier button weight on a phone (owner, 2026-12-09). The row is a list item
  that happens to be pressable, not a button that happens to hold text.
- **The phone keyboard.** Focusing the field raises the keyboard, which shrinks
  the visual viewport. The heading, the top bar and the entry sit above the
  timeline, and the timeline is the content's only scroll region (the content
  is a column with `overflow: hidden`), so the entry stays in view above the
  keyboard and the rows scroll under it. Initial focus avoids the field
  whenever there is a list to read (above), so the keyboard comes up only when
  the reader came to type.

**The scan:** `app.vault.getMarkdownFiles()` with the cached frontmatter, as
`layoutCandidates` does. A note is one of this character's snapshots where it
carries `sheet-snapshot` and its `frontmatterLinks` entry for that key resolves
(`getFirstLinkpathDest(link, note.path)`) to the character's `TFile`. It costs a
cache read per note, never a body read, and it runs when the modal opens. A
snapshot added or deleted elsewhere while the modal is open shows up the next
time it opens. The modal's own delete updates it in place, and a take closes it.

**Without the plugin's list:** the character's backlinks panel lists every
snapshot, because the frontmatter link is indexed. The folder is in the file
explorer, and search or the quick switcher finds them by name. The file
explorer's own delete works on a snapshot too, and on a phone that is the
long-press menu. Deleting the character deletes no snapshot. Its snapshots stay,
linking to a note that is gone.

**The harness's CTA rule.** `src/standalone/theme.css` (~line 718) paints
`button.mod-cta` only under `:is(.vertical-tab-content, .harness-editor)`, so in
the harness a modal's **Take snapshot** would draw as a plain button. The selector
gains `.modal`, so the shots show what the app shows. It is the harness's
approximation of the app's theme, not plugin CSS.

### The snapshot view

A new `FileView`, `view/snapshot-view.ts`, type `sheetsmith-snapshot`. It is a
`FileView` and not a `TextFileView` **so that it has no save path at all**:
read-only by construction, not by care. It reads the file on load and again on
the vault's `modify` for that file, and renders.

**Arrival.** A note carrying `sheet-snapshot`, and not `sheet-layout`, opens in
the snapshot view on arrival, under exactly auto-open's rules
(`docs/features/auto-open-on-arrival.md`). It is gated by the same
`openInSheetView` setting and the same per-session `markdownOverrides`, so
**Open as Markdown** sticks the same way. The way back from markdown is the
existing **Open as sheet** door, in the action, the pane menu and the command,
routed by which key the note carries. The reader's word for "show me the drawn
version" is one word whichever kind of note it is, so there is no second label
to learn. **A note carrying both keys is a character**: `sheet-layout` wins at
every one of those sites, so a key added by hand cannot make a live character
read-only.

**Tab icon.** `getIcon()` returns `history`. It is the one snapshot icon,
everywhere: the sheet's **Snapshots** header action, both views' **Snapshots**
menu entries, and this tab. A tab marked `history` reads as "a moment in this
character's history", which is what a snapshot is. A second icon would be a
second word for the same thing. The build had `camera` here
(`snapshot-view.ts`'s `getIcon`), and it changes. So does the stub: its `camera`
entry and the comment above it in `src/test/obsidian-stub.ts` go, and the
comment names `history` as the tab icon too. The no-camera guard test in
`snapshot-modal.test.ts` extends to the tab: a snapshot view's `getIcon()` is
`history`, and no `lucide-camera` is drawn anywhere in either view.

**What it draws**, top to bottom, inside a root carrying `sheetsmith-view` and
`sheetsmith-snapshot`, so every rule in
`docs/UI.md` §2 holds:

1. *Superseded in part by `docs/features/snapshot-banner.md`*: the banner is a
   panel, *Read-only* moves to a *Snapshot · <age> · Read-only* chip, the label
   is at the note title's rank, and the meta is the date · *Snapshot of*
   the link.

   **The banner** (`.sheetsmith-snapshot-banner`), where a sheet's trigger bar
   sits. **Its order is the snapshot's label first, then the date, then
   *Read-only*** (owner, 2026-12-09). The first line is the label, at the
   component label's rank. The second is muted and `--font-ui-small`, and it
   opens with the date: *December 7, 2026, 2:32 PM · Read-only · Snapshot of
   [[Aramil]]*. The link to the character follows *Read-only*, since the
   owner's order names the three and leaves the link to come after them. The
   character name is a real internal link, drawn by
   the sheet's own inline link painter (`components/linked-text.ts`'s
   `paintLinkedText`, with the view's link context), so it navigates, previews
   on hover and paints unresolved as a cell's link does. Not the markdown pass:
   its output is a paragraph, which broke the banner's line in two. It is held to the reading width the sheet's own prose holds
   (SPEC §8, `--sheetsmith-sheet-max-width`'s note), and it wraps on a phone,
   each ` · ` held to the word before it so no line is left with *Read-only* alone and none begins with a dot.
   It uses no colour of its own (UI.md §1) and no fill: it is a heading, not a
   warning.
2. **The grid**, drawn from the snapshot's body through its frozen layout by the
   sheet's own sequence. That is `readComponents` over a `CharacterNote` built
   from the body, then `buildSheet`, `renderGrid` and `applyDecorations`, then
   the headline fit and the markdown pass, with links resolved against the
   snapshot's own path, as Obsidian's index resolves them. **No trigger bar, no
   reset buttons, no promoted-field write, and no `promote` callback**, so no
   modifier form can offer **Save to the layout**. Forms that were in play are
   drawn in play, tints included, because that is what the sheet showed.
3. **Nothing after the grid.** The frozen layout's fenced block is file syntax,
   not content, so it is never drawn.

**It goes through the sheet's own draw, never a copy.** `buildSheet`'s comment
in `sheet-view.ts` records that a copy of the sequence once dropped modifiers
with the whole suite green. `standalone/` cannot be borrowed for this either:
PATTERNS §2 checks that "nothing main.ts reaches imports it". So the build lifts
the draw out of `SheetView.renderSheet`, from the grid through the decorations,
into one function in `view/` that both views call. It takes the note, the
layout, the link context and the passes as arguments, and the snapshot view
passes no `promote` callback. `formula/sheet.test.ts`'s host scan is extended to the
snapshot view, so the scan sees a dropped step there too. Whether
`standalone/draw.ts` moves onto the shared function is left to the patterns
review: it is a third consumer, but the move is not this feature.

### Read-only

The view has no write path (above). What remains is that the components draw
live controls: steppers, rings, fields, selects. Each one would paint
optimistically under a press (PATTERNS §5 "Optimistic paint") and then hand an
`onChange` to nowhere.

**One pass over the drawn grid, `view/freeze-controls.ts`.** It is DOM over a
root, imports nothing from `obsidian` and knows no view, like the other passes
PATTERNS §2 puts in `view/`, so the harness imports it rather than copies it. It
runs after the draw:

- **Text fields are `readonly`; every other form control is `disabled`**
  (owner, 2026-12-09, D4).
  - **`readonly`** goes on every text-like `input`: `text`, `number`,
    `search`, `email`, `tel`, `url`, `password`, the date and time types, and
    an `input` with no `type`. It also goes on every `textarea`. A readonly
    field takes focus, and a cut-off value can be scrolled by drag-selecting
    through it, then selected and copied, on a phone as on desktop. A phone
    raises no keyboard for a readonly field. **This settles D4's phone route**
    to a clipped value (scrolled by drag-selecting, then selected and copied),
    which the first build left open. `revealWhenTruncated`'s `title` on hover stays,
    for a pointer.
  - **`disabled`** goes on every `select`, and on every `checkbox`, `radio`,
    `range` and `color` input, since `readonly` does nothing for them. A
    disabled `select` opens no picker on a phone, so a native `select` needs no
    measurement.
  - `contenteditable="false"` goes on any element carrying `contenteditable`.
    None of today's components does; the rule is there for the next.
  - **Editing must not reopen through a readonly field.** `readonly` already
    refuses typing and paste. The capture-phase listener (next bullet) also
    cancels `beforeinput`, `paste`, `cut`, `drop` and `change` on a readonly
    field. On a readonly `input` it cancels `keydown` for Enter, ArrowUp,
    ArrowDown, PageUp and PageDown, since a component may commit on Enter or
    step a number field on an arrow key from its own handler. In a `textarea`
    the arrow and page keys are not cancelled.
    **Typed characters, Backspace and Delete are cancelled too, in every
    readonly field, textareas included, and the read-only sentence is said
    once** (the dev's choice, accepted 2026-12-09). Without the sentence, a
    field that refuses a key would do nothing, silently. Selection, copy (Mod+C,
    Mod+A), Home, End and the caret keys pass. **On a readonly `input`,
    ArrowLeft, ArrowRight and Shift with any arrow pass**: the plugin does not
    cancel them. Only ArrowUp and ArrowDown on their own are cancelled there.
    **The browser does nothing with them, though.** In the app's Chromium a
    readonly text field neither moves its caret nor extends a selection by
    arrow key, Shift+arrow included. A probe on 2026-12-09, on a bare
    `<input readonly>` outside the plugin, showed the same, so this is browser
    behaviour and not the plugin's. **A cut-off value is therefore read by
    selecting it**, with a double-click, a drag or select-all (Mod+A), **and
    copying it** (Mod+C). The plugin claims no caret movement in a snapshot.
  - **Blur is not stopped, and it commits nothing** (the dev's choice, accepted
    2026-12-09). The value cannot change, and the snapshot view's `onChange`
    does nothing. Stopping the blur would leave a Card pill stuck showing its
    stored number (next bullet). Typing, paste, Enter, arrow-key increments and
    blur leave the file byte-identical, and vault:check 2 proves it with the
    file's hash.
  - One display effect follows from the focus. A Card pill shows its stored
    number under a caret, not the effective one (SPEC §4, the pill's focus
    rule), so focusing a modified Card in a snapshot shows the stored value
    until blur. That is what the live sheet does, and it writes nothing.
- **Buttons are blocked, except the view-only ones.** Every `button` and every
  `role="button"` element that does not carry the view-only marker (below)
  gets `aria-disabled="true"`, so it is announced as unavailable, and a
  capture-phase listener on the view's root cancels `pointerdown`, `mousedown`,
  `click`, `dblclick`, `beforeinput`, `change`, `paste`, `drop` and `dragstart`
  on it. It also cancels every `keydown` except Tab, Shift+Tab, Escape and Mod
  chords. Capture on the root runs before any component's own handler, so
  nothing paints optimistically and nothing opens. **Let through:** links (`a`,
  `.internal-link`, `.external-link`), so a snapshot's `[[Sunblade]]` goes to
  Sunblade, and any element inside one carrying the view-only marker, with every
  key, so a tab strip's arrow keys still work.
- **Every `onChange` the snapshot view hands a component is a function that does
  nothing.** That is the backstop the listener should make unreachable, and it
  also catches a view-only control that reports something (below).
- **A blocked press says why it did nothing, once per render**: the banner's
  polite live region announces *This is a snapshot, so nothing on it changes.* A
  sighted reader has the banner's **Read-only** in view.

**The dim is lifted (owner, 2026-12-09).** Obsidian paints a disabled field and
an `aria-disabled` button dimmed, so the first build's snapshot did not look as
the sheet showed it: the values were there, at lower contrast. WCAG exempts
disabled controls from the contrast minimum, but that is a licence rather than
an argument, and UI.md §6 asks for text a reader can read. The banner's
*Read-only* already says nothing can be changed, so the dim said it a second
time at the cost of legibility. **Both rules below apply**, in `sheet.css`
beside the banner: a snapshot's disabled fields and its `aria-disabled` buttons
keep `opacity: 1`. A readonly field is not dimmed by the app at all.
Readonly fields stay in the tab order, so a keyboard reader tabs through the
fields, the view-only controls and the links. A disabled `select`, checkbox or
range leaves the tab order, and its value is read in a screen reader's browse
mode.

**Measured** (`harness/measure-snapshot-contrast.mjs`, over the populated
harness sheet snapshotted, every disabled field that paints its own text, 241
in each theme): **2.17:1 to 3.17:1 in light and 2.87:1 to 4.03:1 in dark.**
Under 3:1 in light: a Card's note, a Pool's ceiling and a Track row's name at
2.17, a Table's text cell and a Record set field at 2.20; in dark the same five
at 2.87 to 2.95. A Card's value, a Pool's current, a Passport's fields and a
record's name read 3.11 to 3.17 light and 3.78 to 4.03 dark. Fields whose own
text is transparent, drawn by a layer over them (a select's face, Rich text's
prose, a link field's anchor), are left out, since what the reader sees there
is not dimmed. **What the lift fixes:** these were the first build's
`disabled` text fields, which are now `readonly`, so the app does not dim them,
and the field rule covers whatever stays disabled.

**Re-measured after the lift** (2026-12-09, the same script, over the readonly
snapshot):

| | Light | Dark |
| --- | --- | --- |
| Fields | 6.19–15.91:1 | 7.03–12.19:1 |
| Blocked modifier glyphs | 6.19:1 or more | 7.03:1 or more |

An unlit level ring's edge, and an unlit Track segment's, stay at 2.12:1 light
and 2.57:1 dark. That is the live sheet's own `--text-faint`, the same there, so
it is not a snapshot problem and the lift does not reach it.

**The blocked buttons, measured the same way** (the script's second half).
The app paints `button[aria-disabled=true]` at `opacity: .7`. A trash,
modifier or account glyph and **Add row**'s label read 3.19 to 3.25:1 light and
4.23 to 4.42:1 dark (6.19 to 7.50 undimmed). A stepper's label reads 5.89 light
and 5.31 dark, a ring's lit edge 2.18 and 2.37 (3.17 and 3.46 undimmed), and an
empty ring's edge 1.66 and 1.93. The empty ring's edge is under 3:1 undimmed
too (2.12, 2.57), as is an empty Track segment's, which the freeze does not dim
(2.12, 2.57): that is the live sheet's own `--text-faint`, so lifting the dim
does not reach it. **What the lift fixes:** the glyphs and **Add row**'s label
go from 3.19–3.25:1 light and 4.23–4.42:1 dark to their undimmed 6.19–7.50, and a
ring's lit edge from 2.18 and 2.37 to 3.17 and 3.46, over 3:1 in both themes. A
stepper's label was already over 4.5:1. The empty ring's edge stays where the
live sheet has it. A control hidden by § Write-only controls, below, drops out of
the measure.

**The rules, decided (owner, 2026-12-09)**, in `sheet.css` beside the banner.
Each outweighs the app's rule it undoes, and keeps the `not-allowed` cursor the
app sets:

```css
/* Fields: the app's `input[type=text]:disabled` and `textarea:disabled`, (0,2,1). A disabled `select` too. */
.sheetsmith-view.sheetsmith-snapshot :is(input, select, textarea):disabled {
	opacity: 1;
}

/* Buttons: the app's `button[aria-disabled=true]`, (0,1,1). The cursor is
   set again because some components set `cursor: pointer` on their buttons,
   which beats the app's own `not-allowed`. */
.sheetsmith-view.sheetsmith-snapshot :is(button, [role='button'])[aria-disabled='true'] {
	opacity: 1;
	cursor: not-allowed;
}
```

**The write-only hiding rules sit at the foot of `sheet.css`**, after every
component's own rules. A component rule that shows a control on focus, such as a
Passport part's remove button revealed while a field inside the part has focus,
therefore cannot bring a hidden control back.

A `clickable-icon` the freeze marks would also take the app's
`.clickable-icon[aria-disabled=true]` (`opacity: .4`, `color: var(--text-muted)`);
none on today's sheet is one, and the second rule's `opacity` covers it, though
not its colour.

**Write-only controls are hidden (owner, 2026-12-09).** A control whose only
job is to change a value has nothing to show in a snapshot, so it is not drawn
there, blocked or otherwise. That covers a stepper and controls like it. The
value it changes stays drawn. **Where removing the control would reflow its
component**, so that a snapshot would look laid out differently from the sheet
it records, its space is kept with `visibility: hidden`. **Otherwise it is
removed** (`display: none`). View-only controls (tabs, disclosures, a group's
toggle) stay, as § The view-only marker sets out.

**The mechanism** is `src/interaction/write-only.ts`, the twin of the view-only
mark: `markWriteOnly(el, 'remove' | 'keep')`. Components set the mark at their
own sites and never import the snapshot view, so the freeze pass still names no
component class. The freeze pass makes each marked element `inert`, so it
leaves the tab order and the accessibility tree whichever mode it carries. In a
snapshot only, `sheet.css` hides `remove` with `display: none` and `keep` with
`visibility: hidden`. On the live sheet the mark does nothing.

The marked controls, from the code:

| Component | Control | Mode |
| --- | --- | --- |
| Pool | the whole controls row: the steppers and the ± amount trigger | keep |
| Table | add row | remove |
| Table | remove row, and discard draft | keep |
| Stat block | steppers | keep |
| Stat block | record remove | keep |
| Stat block zones | remove | keep |
| Stat block zones | add action, and add entry | remove |
| Record set | add | remove |
| Record set | remove | keep |
| Track | the actions row (add and remove) | remove |
| Passport | add | remove |
| Passport | part remove | remove (a live sheet already hides it at rest, so keeping its space would be wrong) |

**Not marked: they stay drawn and blocked, because they show state.**

- Track segments, level rings and checkboxes. A press would write, but what
  they draw is the value.
- The modifier doors on Pool, Table, Record set and Track, which show that a
  change is in play.
- The Stat block's face switches (Every and Edit), which change what is shown.

**The view-only marker.** It is one data attribute,
`data-sheetsmith-view-only`, defined once in `interaction/view-only.ts`, which
exports its name and `markViewOnly(element)`. `interaction/` is the gesture
vocabulary every control shares, and components already import from it, so the
pass in `view/` and the components read one constant and the pass names no
component. A control carries it only where its press changes what is shown and
writes nothing to the note. From the code, every such control today:

| Control | Where | What its press writes |
| --- | --- | --- |
| A Tab set's tabs | `components/tab-set.ts`, the `button` with `role="tab"` (~line 174); its `click` and arrow-key `keydown` call `open()` (~215) | Nothing to the note: `paint()`, then `context.onActivateTab(index)`, which the sheet view holds in its own `activeTab` map (`sheet-view.ts` ~210, ~745), the reader's posture. The snapshot view holds its own map the same way. |
| A record's disclosure, on Record set and Stat block | `bindDisclosure` (`components/record-controls.ts` ~94–140), called by `record-set.ts` ~1596 and `stat-block.ts` ~1699. Marked inside `bindDisclosure`, so every caller gets it | Nothing to the note: it repaints `aria-expanded` and `hidden="until-found"`, then `onToggle`, which reaches `context.onToggleRecord`, the view's `openRecords` map. |
| A Stat block zone's disclosure | `components/stat-block-zones.ts` ~470, through `bindDisclosure` | Nothing to the note: `setZoneOpen`, a module-level `openZones` map (~167). |
| A Record set group's header toggle | `components/record-set.ts` ~1527–1550 (`paintGroup`, `setCollapsed`) | Nothing to the note: `collapsedKeys` and `context.onToggleGroup`, the view's `collapsedGroups` map. |

**Searched and not marked**, with the reason for each:

- **Stat block's Edit and Done** (`stat-block.ts` `setFace`, ~1338): they change
  only `activeTab`, but they lead to Every form, the edit face, where every
  field is frozen here. In play, or the companion block's reading face, shows
  what the sheet showed. Edit is also where **Add** appends a record and writes.
- **Group**: it has no collapse (SPEC §8, a Group cannot collapse), so there is
  nothing to mark.
- **Every control that opens an anchored panel off `document.body`**: the
  modifier form (`record-controls.ts` ~985–1135, `modifier-form.ts` ~776), a
  Table's and a Track's add and remove panels (`table.ts` ~2801–2910, `track.ts`
  ~3448–3525), and the `info` account doors. They stay blocked. The panel is
  drawn outside the view's root (`ui/anchored-panel.ts`), so nothing in it is
  frozen: its fields would be live, the listener on the root does not reach
  them, and a modifier form's **Save to the layout** or a typed part would write.
  The cost is that a snapshot's read-only arithmetic accounts are not reachable
  (Deliberately not doing). A `title` tooltip still shows on hover.
- **A Stat block's form picker and its briefs**: a press is the picker's write.
  Blocked.
- **A Pool's ceiling door** (`pool.ts` ~425): it says in its own comment that it
  is not a disclosure, and it opens an editor. Blocked.

**Adding the marker is a component-side change to four sites**, and it adds no
§4.1 member: a component that forgets it simply has its control blocked in a
snapshot, which fails safe. A contract test would look for a control that both
carries the marker and calls `onChange`. It is deferred: today's four sites are
held by the test below instead.

**Refused: `inert`, the canvas's precedent** (`editor/canvas.ts`,
`editor/component-preview.ts`). It is one attribute, and it removes the whole
sheet from the accessibility tree and blocks every link and every tab. That is
right for an author's preview, and wrong for a view whose whole purpose is to be
read (UI.md §6: accessibility is part of the control). **Refused: a `readOnly`
member on `RenderContext`.** It would grow the §4.1 contract for every component
to fix something one pass over the DOM already fixes. **Refused (the first draft
of this spec): `readOnly` and `aria-disabled` alone, with no `disabled`.** It
kept the look, and it left a native `select` able to open its picker on a phone
before a capture-phase cancel could reach it.

### Error states (view time)

Each failure appears in place, and the banner is drawn above it whatever failed
(UI.md §10):

- **No frozen layout block** (hand-deleted, or the tail mangled): *This snapshot
  holds no copy of its layout, so its sheet cannot be drawn. Open as Markdown
  shows its sections as text.* It is drawn in `.sheetsmith-error`, as the sheet
  draws a layout error.
- **The frozen layout does not parse**: *This snapshot's copy of its layout does
  not parse: <parser's sentence>. Open as Markdown to read its sections, or to
  undo the edit to its copy of the layout.* It names the fix (UI.md §10), since
  the copy is only ever broken by a hand edit.
  The cause is a hand edit to the snapshot. A later plugin version refusing what
  an older one wrote is ruled out by the rule that the parser reads every format
  it has accepted (Data and file model).
- **A section a component cannot read**: that component's own error in its own
  cell, exactly as on the live sheet. A body never fails to split, because
  splitting sections needs no frontmatter.
- **The character link does not resolve** (deleted, or renamed with link
  updating off): the banner shows the link's text unresolved, the way the
  sheet paints any unresolved link, and adds *(note not found)*. The sheet
  is still drawn.
- **A label or time missing from frontmatter**: the banner draws what it has.
  The label falls back to the filename, and the time is left out. Nothing is
  refused.

### What it reuses

`Modal` (the app's), `promptForDeletion`, the `history` and `trash` icons, the
clickable-`Notice` shape of `ui/undo-notice.ts`, the sheet's draw and passes,
the sheet's inline link painter for the banner link, and the **Open as sheet** / **Open as
Markdown** doors and their `markdownOverrides`. It adds one view, one DOM pass, one
shared view-only marker, one banner class and one modal. It adds no new gesture: every press is a menu item, a
button or a link.

### Mobile

Every entry point has a door a finger can reach: **More options → Snapshots** on
the sheet and on the snapshot view, and the command palette. The header action
is extra on a phone, not required. The modal at 380px is set out in § The
snapshots modal: the entry wraps, rows, delete buttons and **New snapshot** are
44px targets with `--size-4-2` between a row's open area and its delete, and the
timeline scrolls under the entry while the keyboard is up. The banner
wraps. The freeze listener handles `pointerdown` and `click`, which is what a tap
raises. Deletion is a row's delete button, the snapshot view's menu, or the file
explorer's long-press. Nothing is hover-only (UI.md §7);
the hover preview on the banner's link is extra.

## Config fields

None. This is not a component, and no layout key is added.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

### The snapshot note

````markdown
---
sheet-snapshot: "[[Aramil]]"
sheet-snapshot-label: Level 5
sheet-snapshot-taken: 2026-12-07T14:32
---
<the character's body, byte for byte: preamble and every ## section>

## Layout as it stood

```sheetsmith-layout
<the layout file's bytes, byte for byte>
```
````

**Frontmatter is written fresh and never copied** (owner's item 1). It holds
exactly three keys:

- `sheet-snapshot`: the wikilink to the character, quoted, as
  `metadataCache.fileToLinktext` spells it from the snapshot's path, so it is
  the shortest unambiguous form. It is the key that marks a note as a snapshot,
  and its presence is the whole test (`carriesSnapshotKey`, beside
  `carriesLayoutKey` in `layout-notes.ts`). It is a wikilink because Obsidian
  indexes wikilinks in properties: that is what gives the backlink, the rename
  update and the scan.
- `sheet-snapshot-label`: the label as typed, YAML-quoted where
  `parse/frontmatter.ts`'s `isPlainScalar` says it must be.
- `sheet-snapshot-taken`: local time as `YYYY-MM-DDTHH:mm`, which Obsidian
  types as **Date & time**.

None of the character's own frontmatter reaches the snapshot: not
`sheet-layout`, not a promoted key, not the user's `tags` or `aliases`. A copied
alias would make the snapshot answer to the character's name. So no Base or
Dataview query filtered on `sheet-layout` or a promoted property lists a
snapshot, and the folder (above) keeps a folder-filtered one clean. Three
vault-global property names are added to a vault that takes a snapshot, all
namespaced under `sheet-`, as `sheet-layout` is.

**The tail: exactly `\n\n## Layout as it stood\n\n` and one fenced block, at the
end of the file.** The reader takes the last line that opens a fence whose info
string is `sheetsmith-layout`, and requires that the fence's closing line be the
file's last line (one trailing newline allowed). It requires the exact heading
and the two blank lines before that, and strips exactly those bytes. Everything
between the frontmatter and that point is the body. The separator is fixed
whether or not the body ends in a newline, so the split is unambiguous: a body
`x` and a body `x\n` give different files, and each reads back as itself.

**Why a heading before the fence.** Without one, a reader without the plugin
sees the JSON as part of the character's last section, under *Backstory* or
whatever sits last. The heading is never read as a section: the tail is stripped
before sections are split, so a component labelled *Layout as it stood* is no
collision.

**Why three backticks are always enough.** A line of JSON begins with
whitespace, a structural character or a quote, never a backtick, so no line of
the layout can close the fence. A test holds this against a layout whose strings
contain backtick runs.

### Constraints

- **Constraint 2 (no wikilinks inside a fence).** The character's link-bearing
  sections are copied as plain markdown outside the fence, so their links are
  indexed in the snapshot exactly as in the character. The fence holds only the
  layout's JSON. A `[[…]]` in it, such as a Table's declared row name, is not
  indexed in a `.sheetsmith` file today either, so the fence changes nothing
  about how it is indexed. Indexing it would be wrong in any case: every snapshot
  would add backlinks for the layout's own strings.
- **Constraint 3 (byte-identical round trip), stated precisely.** Three things
  are byte-identical. **The snapshot's own round trip:** `parse/snapshot.ts`
  reads a snapshot into frontmatter, body and layout text, and
  `serialiseSnapshot` joins them back byte for byte. **The body, where no link
  needed rewriting:** the body read back equals the character's text after its
  frontmatter, byte for byte, which in a vault on shortest-path or absolute-path
  links is every body. **The layout text:** it equals the layout file's bytes.
  Where a link did need rewriting, the body differs from the character's only
  inside the spans of the links rewritten, and **the link rewrite is the only
  transform the body goes through**: no whitespace, line ending, heading or
  section is touched. Tests cover each of these for bodies with and without a
  trailing newline, with CRLF line endings, with a preamble, and with a fence
  left unclosed in the last section. The plugin never rewrites a snapshot after
  the take, and the serialiser is used once, by the writer.
- **Constraint 4 (a layout change never deletes character data).** Nothing
  walks a snapshot, so no layout edit reaches one, and taking one writes nothing
  to the character.
- **Constraint 5.** `parse/snapshot.ts`, and the filename sanitiser beside it,
  import nothing from `obsidian`. `parse/character.ts` gains an exported
  `splitSections(rest)`, the loop `parseCharacter` already runs, so the snapshot
  reader builds a `CharacterNote` without a second copy of the `##` rule
  (PATTERNS §1).

### No path treats a snapshot as a character (owner's item 2, from the code)

Every live-character path reads `sheet-layout`, and a snapshot does not carry it:

| Path | Where | Why a snapshot is skipped |
| --- | --- | --- |
| Auto-open to a sheet | `view/auto-open.ts`, `maybeSwitch`: `if (!carriesLayoutKey(plugin.app, file)) return;` | `carriesLayoutKey` (`layout-notes.ts`) is `frontmatter?.['sheet-layout'] !== undefined`. This feature adds a second branch to the snapshot view, after the layout key's. |
| **Open as sheet**: action, menu, command | `view/open-as-sheet.ts` `reconcile` and `registerOpenAsSheetMenu`, `commands.ts` `open-as-sheet` | The same predicate. The door gains the snapshot route; the sheet route stays behind `carriesLayoutKey`. |
| Rename migration | `component-rename-migration.ts`, `for (const { file, certain } of layoutCandidates(...))` | `layoutCandidates` `continue`s on `declared === undefined`, which is the absent key. |
| Section adoption report, level reorder report | `section-adoption.ts`, `layoutCandidates` | The same. |
| Id rename report | `id-rename-report.ts`, `layoutCandidates` | The same. |
| Layout file renamed or moved count | `view/layout-file-events.ts`, `countNotesNaming` | Through `layoutCandidates`. |
| The sheet view itself, if handed one | `SheetView.renderSheet`: `parseCharacter` throws `NO_LAYOUT_KEY` (`parse/character.ts`, `extractLayoutName`) | It renders the message and returns before the trigger bar, resets or the promoted-field write (`writePromotedProperties`, gated on `layout.promotedFields`) run. |
| Resets | `SheetView`'s trigger bar, built inside `renderSheet` after the layout loads | Only reached by a parsed character. The snapshot view draws no trigger bar. |
| Promoted fields | `SheetView`'s promoted write at the end of `renderSheet` | Only `SheetView` calls it. The snapshot view never does. |
| Layout picker | `layout-picker.ts`, `listLayouts(app, layoutFolder)` | It lists layout files in the layout folder, never notes. |

A test per row puts a snapshot in the stub vault beside a character on the same
layout, and asserts the snapshot is skipped, unchanged and uncounted. The
snapshot note is the plugin's own output, written by `writeSnapshot`, not a
hand-made fixture.

### Links and pictures in the copied body

- **Pictures are not frozen** (owner's item 3, accepted cost). An embed such as
  `![[Aramil portrait.png]]` still points at the live file, so replacing the
  picture changes every snapshot's picture, and deleting it leaves each
  snapshot with the painter's missing-picture sentence. Copying every embedded
  file would multiply the vault's attachments, and choosing which embeds are
  "the character's" is a judgement the plugin cannot make.
- **Links are live too.** Obsidian's link updating rewrites a snapshot's body
  when a linked note is renamed, so a snapshot is read-only to the plugin and
  not immutable on disk. That is the right way round: the link keeps pointing at
  Sunblade. A user who edits the markdown edits the snapshot. The view re-renders
  on `modify` and the plugin does not resist it.
- **Links are rewritten so they resolve from the snapshot** (§ Link
  rewriting, below), so a vault on **Relative path to file** keeps working
  links in its snapshots.
- **Backlinks and the graph gain the snapshots.** Sunblade's backlinks list
  every snapshot that holds it, and the graph shows each snapshot as a node.
  That is the cost of links being real links (Constraint 2's reason, read the
  other way). The guide page names Obsidian's search and graph filters for
  hiding the `Sheetsmith snapshots` folder.

### Link rewriting

**Why.** The body moves from the character's folder to `Sheetsmith snapshots/<character>/`.
A link spelled relative to the character's folder, `[[../Items/Sunblade]]` or
`[Sunblade](../Items/Sunblade.md)`, then resolves from the wrong place. That
happens in any vault on **Relative path to file**, and in any folder other than
the character's own, so it is needed wherever snapshots live.

**How links are found.** From `app.metadataCache.getFileCache(character)`: its
`links` and its `embeds`, each with a `position` (start and end offsets in the
file), `link` (the target with any `#subpath`), `original` (the text as
written) and `displayText`. Not a parser of the plugin's own: the cache is
Obsidian's answer to "what is a link here", and that answer is what backlinks,
the graph and rename updating already act on, so the snapshot's links come out
meaning what Obsidian thought they meant. **The cache describes the file on
disk**, which is why the take flushes and reads disk (§ Taking, step 1). Before
the pass uses any entry, it checks that the text at the entry's `position` equals
its `original`. Where any entry fails the check, the cache is behind the file:
the take waits for `metadataCache`'s `changed` on the character, up to two
seconds, and checks again. If the cache is still behind, it refuses with *Aramil
is still being indexed. Take the snapshot again in a moment.* Positions are
offsets into the whole file. The pass applies them to the file's text and only
then takes the body after the frontmatter, so no offset is shifted by hand.

**Which kinds are covered.** Wikilinks (`[[Sunblade]]`, `[[Sunblade|the
blade]]`, `[[Sunblade#Properties]]`), markdown links to vault files
(`[the blade](Items/Sunblade.md)`), and embeds of either kind
(`![[Aramil portrait.png]]`, `![](portrait.png)`). These are everything the
cache reports in `links` and `embeds`. **Links inside a fence are not links**:
Obsidian does not index them, the cache does not report them, and Constraint 2
is why no character section holds one. So the pass leaves fenced text alone by
construction. External URLs are not in the cache and are untouched.

**What it does to each link, in one pass from the last offset to the first**,
so an earlier offset stays valid:

1. Resolve the target from the character: `getFirstLinkpathDest(path,
   character.path)`, with any `#subpath` split off. **Unresolved:** left
   exactly as written. It resolves to nothing from anywhere, and spelling it
   differently would guess at a note that does not exist.
2. Resolve the same text from the snapshot's path. **Resolves to the same file:**
   left exactly as written. That is every link in a vault on shortest or
   absolute paths, which is why such a body is byte-identical.
3. **Otherwise rewritten**, keeping its kind: a wikilink stays a wikilink and a
   markdown link stays a markdown link, an embed keeps its `!`, and the
   `#subpath` and the alias or link text are kept as written. Only the path
   changes. The path is `metadataCache.fileToLinktext(file, snapshotPath, …)`,
   which spells it in the vault's configured **New link format**. A markdown
   link's path keeps its extension and is URL-encoded as Obsidian writes one
   (spaces as `%20`). A path that was in angle brackets stays in angle
   brackets.

The rewrite lives in `snapshot-links.ts`, beside `snapshots.ts`, because it
reads `metadataCache`. The splice is a pure function that takes the text and a
list of `{ start, end, replacement }` edits, and it goes in
`parse/text-splice.ts` so it can be tested without the stub (Constraint 5).

**Why not `fileManager.generateMarkdownLink`.** It is public and honours the
link format, but it also honours **Use [[Wikilinks]]**, so it would turn a
wikilink into a markdown link, or the reverse, in a body where nothing needed
it. A snapshot's body should differ from the character's only where it has to.

**The stub** (`src/test/obsidian-stub.ts`) gains `fileToLinktext`, relative-path
resolution in `getFirstLinkpathDest`, and `links` and `embeds` with positions in
`getFileCache`. A test can then build a vault on **Relative path to file**.

### Size and clutter

A snapshot is the character's body plus the layout's bytes, plus about 150 bytes
of frontmatter and tail. Measured in the test vault: layouts run from 1.4 KB
(`Pool variations`) through 25.6 KB (the 5e starter) to 45 KB
(`Harness populated`), and the largest character note is 48 KB. So a large
character on a large layout costs about 95 KB a snapshot, and twenty levels cost
about 2 MB. Obsidian indexes the files and a sync service carries them. Nothing
expires them, on purpose: a kept version that expires is the automatic-history
model this feature is not. Deletion is per note (above), and a whole character's
history goes by deleting its folder.

### The parser reads every format it has accepted

A snapshot reads its frozen layout with whatever `parseLayout` the installed
version has, and it never migrates. So, approved by the owner, this goes into
SPEC §3 when this lands, in exactly these words:

> The plugin reads every layout format it has accepted, upgrading it in memory
> where needed, and never rewrites a snapshot's frozen layout.

**What it allows.** The layout format can still change: a later version can
rename a key, restructure a binding or drop a shape for new layouts, provided
its reader still accepts the old shape and upgrades it in memory when it reads
one. The `.json` cycle (§3.2) and `migrateId` already work this way.
**What it forbids.** Refusing a shape that was once written, and any write to a
snapshot's tail. The frozen bytes stay byte-identical for as long as the
snapshot exists. A future change to `parseLayout` that would refuse a shape this
version accepts has to say how it upgrades the old shape instead. A
`parse/layout.test.ts` fixture holding this version's layout as a frozen
snapshot holds it, read through every later parser.

### What stays untouched

The format of a character note that takes no snapshot, and of one that takes
any number: it is only ever read. Layout files: no new key, and the frozen copy
is a copy. The live character's promoted fields: the take reads the note and
writes nothing, so its frontmatter does not move. Settings: no new preference.
`Sheetsmith snapshots` is a fixed name this cycle.

### Make a copy, described honestly

Obsidian's **Make a copy** duplicates the note *with* `sheet-layout`, so the
copy is a second live character. It auto-opens as a sheet, its rest buttons
work, the next rename migration rewrites it, its promoted fields mirror into its
frontmatter, and a party Base lists it. D&D Beyond's copy button and Foundry's
actor duplicate are the same thing. None of the character tools surveyed keeps
history. The guide says this plainly: a copy is right for a second character
built from the first, and wrong for a record of the first. Obsidian's **File
recovery** is no substitute. It keeps seven days by default, never syncs, and is
tied to the note's absolute path.

## Acceptance criteria

The parse and the file (vitest):

- [x] `parse/snapshot.test.ts`: a written snapshot parses and serialises back
      byte for byte. The body read back equals the character's text after its
      frontmatter, byte for byte, for a body ending with and without a newline,
      with CRLF line endings, with a preamble, and with an unclosed fence in its
      last section. The layout text read back equals the layout bytes, including
      a layout holding backtick runs inside strings.
- [x] The frontmatter has exactly `sheet-snapshot`, `sheet-snapshot-label` and
      `sheet-snapshot-taken`, whatever the character's frontmatter held. The
      test uses a character holding `sheet-layout`, two promoted keys, `tags` and
      `aliases`.
- [x] The tail reader refuses a file with no `sheetsmith-layout` fence, and one
      whose fence is not last, and returns the error the view draws. It does not
      throw.
- [x] The filename sanitiser maps every one of `\ / : * ? " < > | # ^ [ ]` to a
      space, collapses and trims, caps at 100 characters, and falls back to the
      time taken where nothing remains. A taken name gets ` 1`.
- [x] `parseCharacter` goes through the new `splitSections`, and every existing
      `character.test.ts` round trip still passes unchanged.
- [x] The splice in `parse/text-splice.ts` (`text-splice.test.ts`) applies `{ start, end, replacement }`
      edits from the last to the first, and with no edits it returns its input
      byte for byte.

Link rewriting (vitest, `snapshot-links.test.ts`, in a stub vault set to
**Relative path to file**):

- [x] A character at `Characters/Aramil.md` whose body holds
      `[[../Items/Sunblade]]`, `[[../Items/Sunblade#Properties|the blade]]`,
      `[blade](../Items/Sunblade.md)`, `[blade](<../Items/Sunblade.md>)`,
      `![[../Art/Aramil portrait.png]]`, `![](../Art/Aramil%20portrait.png)`, an
      unresolved `[[Nowhere]]`, an external `[site](https://example.com)`, and
      `[[../Items/Sunblade]]` inside a fenced block in a Rich text section.
      Snapshotting it into `Sheetsmith snapshots/Aramil/` gives a body where
      every resolved link and embed resolves, through `getFirstLinkpathDest`
      from the snapshot's path, to the same file it resolved to from the
      character's. Each one keeps its kind, its `!`, its subpath, its alias or
      text, and its angle brackets. The unresolved link, the external one and
      the fenced text are byte for byte as written.
- [x] Outside the rewritten spans the body is byte-identical to the
      character's. The test diffs the two and finds only those spans.
- [x] The same character in a stub vault on **Shortest path when possible**,
      with shortest links, gives a body byte-identical to the character's.
- [x] A cache entry whose `position` does not match its `original` makes the
      take wait for `changed` and check again. One still stale after the wait
      refuses with the indexing sentence and writes nothing.

Not a character (vitest, one per row of the table above, against a
`writeSnapshot` output in the stub vault):

- [x] `layoutCandidates` and `countNotesNaming` do not include the snapshot. A
      label rename migrates the character's heading and leaves the snapshot byte
      for byte. The adoption, id-rename and layout-rename reports do not count it.
- [x] Auto-open sends the snapshot to the snapshot view, never the sheet view.
      **Open as sheet** on its markdown view opens the snapshot view. A note
      carrying both keys opens as a sheet.
- [x] The snapshot view draws no trigger bar and calls no promoted write. No
      modifier form in it offers **Save to the layout**.

Taking (vitest):

- [x] Taking flushes the sheet's pending save and then reads disk. The test
      holds a value edited on the sheet and not yet saved, and asserts the
      snapshot holds it. A buffer that changes during the flush is read once
      more, and then refused with its sentence.
- [x] Taking writes the character note zero times. Missing, unparseable and
      unreadable layouts are each refused with their sentence, and an
      unparseable character with the parser's sentence, with no file written.
- [x] A second snapshot of a character that already has one lands in that one's
      folder after the character has been renamed.
- [x] `take-snapshot` and `show-snapshots` are offered on a sheet. Only
      `show-snapshots` is offered on a snapshot view, and only where its link
      resolves. Neither is offered elsewhere.

The snapshots modal (vitest, `snapshot-modal.test.ts`, through the stub's `Modal`):

- [x] The `history` header action, **More options → Snapshots** and
      `show-snapshots` open the modal with the entry closed and the newest
      row's open button focused. `take-snapshot` opens it with the entry open
      and the label field focused. On a character with no snapshots, every door
      opens it with the entry already open, the label field focused, **New
      snapshot** at `aria-expanded="true"`, and the sentence *No snapshots of
      Aramil yet.*
- [x] **One icon.** The sheet has no `camera` action and no separate **Take
      snapshot** or **Show snapshots** menu entries. The header action and both
      views' **Snapshots** menu entries use `history`. A snapshot view's
      `getIcon()` returns `history`, and no `lucide-camera` is drawn in either
      view. The stub has no `camera` entry.
- [x] The heading reads *Snapshots*. The muted line under it holds the
      character's file name, and `modalEl`'s `aria-labelledby` and
      `aria-describedby` point at the two. The count reads *1 snapshot* or
      *N snapshots*, and nothing where there are none.
- [x] **New snapshot** opens the entry, focuses the field and sets
      `aria-expanded="true"`. A second press leaves the entry open, keeps its
      text and focuses the field.
- [x] The timeline groups rows under month headings, newest month first and
      newest row first within each month. Each month's `<ul>` is named by its
      heading through `aria-labelledby`. A month with no rows has no heading.
- [x] Each row holds an open button named by `aria-labelledby` over its label
      and time spans (*Level 5 Dec 7, 2026, 2:32 PM*), with no `aria-label` and
      no tooltip, ending in an `aria-hidden` chevron, and a delete button whose
      `aria-label` and tooltip are *Delete <label>*. The time carries the
      plugin's own muted class, and a computed style reads `--text-muted`. The
      delete icon's computed colour at rest is `--text-muted`.
- [x] **Take snapshot** is disabled while the field is blank or whitespace.
      Enter in the field presses it. A successful take closes the modal and
      raises the *Snapshot "<label>" taken.* `Notice`, whose **Open** opens the
      snapshot in a new tab. No tab opens without it.
- [x] **While a take is being written**, **Take snapshot** is disabled, the
      entry has `aria-busy="true"`, and a second press or Enter writes nothing
      more: one file is created. Closing the modal mid-write still creates the
      file and raises the notice.
- [x] **A take's error**: a refusal replaces the description with the
      sentence in `.sheetsmith-snapshots-error`. The field has
      `aria-invalid="true"` and is described by the error, and it holds focus
      and the label. **Take snapshot** is enabled again. The modal stays open,
      and no `Notice` is raised. Typing in the field clears the error.
- [x] A row's open button opens that snapshot in a new tab and closes the modal.
- [x] A row's delete button calls `promptForDeletion` with that file. Confirmed:
      the row is removed in place, an emptied month loses its heading, the count
      updates, the live region says *Deleted <label>.*, and focus moves to the
      next older row's open button, or to the row above when the deleted row
      was last. Deleting the last row draws the empty sentence and moves focus
      to **New snapshot**, with the entry left as it was. Cancelled: the row
      stays and focus returns to the delete button.
- [x] From a snapshot view the modal has no **New snapshot** and no entry. The
      muted line is the character's file name, the open snapshot's row reads
      *This snapshot*, and pressing that row only closes the modal. On a
      snapshot view, deleting the last row moves focus to the empty sentence.
- [x] The focus order is the close button, **New snapshot**, then the label
      field and **Take snapshot** while the entry is open, then each row's open
      and delete buttons, newest first.

Read-only (vitest over the freeze pass, harness for the look):

- [x] After the freeze pass, every text-like `input` (`text`, `number`,
      `search` and the rest of the list in § Read-only, an `input` with no
      `type` included) and every `textarea` in the populated harness sheet is
      `readOnly` and not `disabled`. Every `select` and every `checkbox`,
      `radio`, `range` and `color` input is `disabled`. Every `button` and
      `role="button"` without the view-only marker or the write-only mark
      carries `aria-disabled="true"`. A control under the write-only mark is
      `inert` instead.
- [x] **A readonly field cannot reopen editing.** On a Card field, a Pool's
      current, a Table text cell, a Record set field, a number field and a
      textarea, the test focuses the field, types, pastes, presses Enter,
      ArrowUp, ArrowDown, PageUp, PageDown, Backspace and Delete, and blurs.
      The read-only sentence is said once. No `onChange` is called, the value is unchanged, and the snapshot file's text is
      byte-identical. The same field can be focused, and its whole value
      selected and copied: the selection covers the value, and the `copy` event
      is not cancelled. On a readonly `input`, ArrowLeft, ArrowRight and
      Shift+Arrow are not prevented, and in a `textarea` the arrow keys are not
      prevented. The test claims no caret movement, which the browser does not
      make in a readonly field (§ Read-only).
- [x] **The dim is lifted.** In a snapshot, a computed style on a disabled
      field and on an `aria-disabled` button reads `opacity: 1`, and the
      `not-allowed` cursor stays. A readonly field reads `opacity: 1` too.
- [x] **Write-only controls are hidden.** Every control on the write-only list
      (§ Read-only's table) is `inert` in a snapshot. A `keep` one has a
      computed `visibility: hidden`, and its component's box measures the same
      as on the live sheet. The box evidence is the vault check's ninth check
      (*a write-only control keeps its space*), measured in the app. The
      fixture has no Table, so Table's `keep` remove is held by the CSS rule
      alone. A `remove` one has a computed `display: none`. On
      the live sheet the same controls are drawn and work. Every view-only
      control (the four sites in the table) is still drawn and still works, and
      every control on the not-marked list is drawn and blocked. The mark is
      set only through `markWriteOnly` in `interaction/write-only.ts`, and
      `freeze-controls.ts` still names no component class.
- [x] A press, a key and a typed character on every blocked control change
      nothing. The test drives a Track segment, a ring, a select, a Table's add row, a modifier door and an `info` door
      through `src/test/` gestures. It asserts no `onChange`, no DOM change, and
      no anchored panel on `document.body`. A link still opens.
- [x] **A snapshot holding a Tab set and a Record set can show its second tab
      and open a record.** Pressing the second tab shows its panel, and so do
      the arrow keys on the strip. Pressing a record's disclosure opens its
      body, and pressing it again closes it. A Record set group's header
      collapses and expands it. A Stat block zone's disclosure opens its zone.
      None of these presses calls `onChange`, and the snapshot file's text is
      unchanged.
- [x] The view-only marker is defined once, in `interaction/view-only.ts`. Each
      of the four sites in the table sets it through `markViewOnly`, and
      `bindDisclosure` sets it for every caller. `freeze-controls.ts` names no
      component class (a test scans its source for `sheetsmith-` class names
      other than the snapshot's own).
- [x] A blocked press announces the read-only sentence once per render. A
      press on a view-only control announces nothing.
- [x] **The banner's order**: its first line is the label. Its muted line reads
      the date, then *Read-only*, then *Snapshot of* and the character link, each
      part after the first held to its ` · `. A missing time leaves the date
      out, and the order of the rest holds.

Vault check (`npm run vault:check -- character-snapshots`), on a fixture a clone
can rebuild (`AGENTS.md` § Testing):

The fixture's character is **Corwin** (owner, 2026-12-09: a person's name,
so the window reads *Snapshots* over *Corwin*). The check derives every path
below from one `NAME` constant.

- `Sheetsmith layouts/Snapshot variations.sheetsmith`: a Card `level`
  labelled *Level*, a Card `con` labelled *Constitution*, a Pool `hp` labelled
  *Hit points* whose max is `level * 6 + con`, one promoted field (`level`), a
  Rich text labelled *Notes*, and a Tab set with two tabs. The first tab, *Gear*,
  holds the Rich text. The second, *Features*, holds a Record set labelled
  *Features* with two records.
- `Sunblade.md` at the vault root: any note. It is already in the vault.
  Not a new `Items/Sunblade.md`: a second Sunblade would make every other
  fixture's `[[Sunblade]]` ambiguous.
- `Characters/Corwin.md`: `sheet-layout: Snapshot variations`, Level 4,
  Constitution 2, Hit points 20, two feature records, and Notes holding
  `[[Sunblade]]` and `[[../Sunblade|relative]]`. The relative one resolves
  from `Characters/` whatever the vault's link format is set to, so it shows the
  rewrite without the check changing the vault's settings.
- `Sheetsmith snapshots/Corwin/Corwin - Level 3.md`: taken at Level 3,
  before the layout's max formula was changed from `level * 5 + con` to its
  current one. Its frozen copy holds the old formula, so its max reads 17 where
  the live formula would give 20.
- `Sheetsmith snapshots/Corwin/Corwin - Level 4.md`: taken at Level 4
  under the current layout, max 26.
- Both snapshots carry `sheet-snapshot: "[[Corwin]]"`.
- `Party.base` already filters `file.inFolder("Characters")`. The check reads
  it, and does not change it.

What to press, in order. **Each check stands alone** (owner-approved,
2026-12-08): the runner resets the vault after every check and removes each
file the check declared it would create, so a snapshot taken in one check never
carries into the next. Every check therefore starts from the fixture's two
snapshots, and its counts are counted from there.

- [x] Open `Corwin - Level 3`: it opens in the snapshot view. The banner
      reads *Level 3*, and its muted line reads the date, then *· Read-only ·*,
      then *Snapshot of Corwin*, with Corwin a link. The max reads **17**, under the formula the
      live layout no longer holds.
- [x] **No editing reopens.** The Hit points steppers are `visibility: hidden`
      inside an `inert` ancestor, so they are not pressed. Then, in order:
      1. Click Level: it takes focus.
      2. The computed `opacity` on the field reads 1. The fixture draws no
         blocked button: its steppers, add and remove are write-only, and its
         tabs and disclosures are view-only. So the check places one temporary
         `aria-disabled` probe button inside the snapshot's grid, reads its
         computed style (`opacity` 1, `cursor: not-allowed`), and removes it.
      3. A real double-click on Level selects its whole value.
      4. Mod+C copies it: the clipboard reads *3*.
      5. Type *9* and press Enter. Level still reads 3, the live region says
         the read-only sentence, and the file is byte-identical.

      There are no caret steps. A probe on 2026-12-09, on a bare
      `<input readonly>` outside the plugin, showed that the app's Chromium
      moves no caret and extends no selection by arrow key in a readonly field
      (§ Read-only).
- [x] Select the *Features* tab: it shows. Open the first record: its body
      opens. The file's hash is unchanged.
- [x] Select the banner's Corwin link: the character opens as a sheet.
- [x] On the sheet, select the `history` header action. The modal lists two
      snapshots, newest first under their month headings, with the newest row
      focused and the snapshot tab's icon the same `history`. Select **New
      snapshot**, type *Level 4 again* in the label field and press Enter. The
      modal closes and the notice *Snapshot "Level 4 again" taken.* appears; no
      tab opens by itself. `Characters/Corwin.md`'s hash is unchanged. Select
      the notice's **Open**: the snapshot opens in a new tab. Both Notes links
      open `Sunblade.md`, and its file holds the relative link rewritten from
      `Sheetsmith snapshots/Corwin/`.
- [x] **More options → Snapshots** lists two; select **New snapshot**, type
      *Chapter 12*, select **Take snapshot**; **More options → Snapshots** lists
      three; hover *Chapter 12*'s delete (tooltip *Delete Chapter 12*), press it
      and confirm: the row is gone, two are listed, focus is on the next row.
      The file is gone, to wherever the vault's trash setting sends it.
      This delete and the next step's need Obsidian's **Confirm file deletion**
      on, or there is nothing to confirm: the check turns it on for each and
      puts it back.
- [x] From the `history` action, select **New snapshot**, type *Level 4 again*,
      press Enter; select the notice's **Open**; **More options → Delete
      snapshot**, confirm: its tab closes and the modal lists two;
      `Party.base` lists the character once and no snapshot.
- [x] Rename `Characters/Corwin.md` to `Characters/Corwin renamed.md`, through
      the app's `fileManager.renameFile`: both fixture snapshots'
      `sheet-snapshot` follow, and the modal opened from the history action
      still lists them.
- [x] **A write-only control keeps its space: the Pool and a record measure
      the same on the sheet and on its snapshot** (the ninth check, the box
      evidence for the write-only criterion).
      1. On the live Corwin sheet, select the *Features* tab and measure four
         boxes: the Hit points cell; its `.sheetsmith-pool-controls` row; the
         first record summary row in the visible tab, which holds the `keep`
         record remove; and the Record set cell.
      2. Open *Corwin - Level 4*, which holds the same data under the same
         layout, in a tab of the same pane so the width matches. Select
         *Features* and measure the same four boxes.
      3. Each snapshot box equals its live one to 0.1px, and the snapshot's
         Pool controls compute `visibility: hidden`.

      The fixture has no Table, so Table's remove is covered only by the CSS
      rule, not by a measure.
- [x] **Shot, from the real app:** the snapshots window with two rows (the
      fixture's Level 3 and Level 4), in light and in dark. The rows are
      left-aligned, one line each with the label, the date and the chevron, and
      neither row looks dimmed. These shots, not the harness's, are the evidence
      for how the window looks. They come from the vault-check helper
      `ctx.shotOf(elementExpr, suffix)`. It switches the theme by the body
      class only, so nothing is written to disk, and it puts the class back
      afterwards.
- [x] The runner puts every file back after every check. Any snapshot a check
      created is removed by exact path, outside the trash, so the hash manifest shows no `added:`.
      **The runner accepts files a check declares it creates.** A check may
      export `created`, the paths it will create. The guard accepts those paths
      (`createdProblem` in `vault-check/vault-guard.mjs`), and the runner
      removes them after every check (`removeCreated`). Any other path added is
      still an `added:` failure. The run also logs every vault create, delete
      and rename with the phase it happened in. `docs/features/vault-check.md`
      documents it.

Harness (`npm run harness:shot`), each in light and dark:

- [x] The snapshot view on the populated sample, desktop width: the banner
      (label, date, *Read-only*, then the link) over the grid, no trigger bar,
      text fields readonly and undimmed, write-only controls hidden with their
      space kept where § Read-only says. The contrast is re-measured and
      recorded (§ Read-only).
- [x] The same at phone width (380px): the banner wraps and nothing scrolls
      sideways.
- [x] A snapshot with its Tab set on the second tab, and one with a record
      open, at desktop and phone width.
- [x] A snapshot taken before a layout edit, still showing its old derived
      number (the fixture's Level 3 max of 17), beside the live sheet's 20.
- [x] A snapshot with a record open at phone width in dark, explicitly.
- [x] **The snapshots modal, direction C** (a development aid since
      2026-12-08; the vault check's real-app shot is the evidence). Each state below is shot in light,
      in dark, and at phone width (380px, coarse pointer) in light and in dark.
      The phone shots show the entry wrapping, the time stacked under the label,
      the `--size-4-2` gap before delete, and 44px targets. In every state
      showing rows, the time lines and the delete icons are `--text-muted`, each
      row ends in its chevron, and the month headings sit on the indent-guide
      line:
  - [x] **Empty**: the entry open, its field focused, the placeholder *Level 5,
        or chapter 12* unclipped, and the empty sentence under it.
  - [x] **One snapshot**: one month heading, one row, the entry closed, and
        *1 snapshot*.
  - [x] **Many**: eight snapshots across three months, with the timeline
        scrolling under the top bar.
  - [x] **A long label**: a label of 100 characters, wrapping in its row, with
        the time and the chevron still in place and nothing clipped.
  - [x] **Hover and focus**: one row under the pointer and another's open
        button with its focus ring (the phone shots show focus only, since a
        phone has no hover).
  - [x] **Create disabled**: the entry opened by **New snapshot** over a
        list, with the field blank and **Take snapshot** disabled, drawn as the
        app's disabled CTA.
  - [x] **A take being written**: a label typed, **Take snapshot** disabled
        while the write is pending (the shot holds the stub's `vault.create`
        open).
  - [x] **A take's error**: the error line in place of the description, the
        label kept, and **Take snapshot** enabled.
  - [x] **After a delete**: the row gone from a three-row list, and focus on
        the next row's open button. Also the last row deleted, with the empty
        sentence and focus on **New snapshot**.
  - [x] **Opened from a snapshot view**: no **New snapshot**, no entry, and the
        open snapshot's row reading *This snapshot*.
  - [x] **The delete confirmation** over the modal, as the app's
        `promptForDeletion` draws it (the stub's stand-in, labelled as one in
        the shot's name).
- [x] **The sheet's header with the `history` action**, desktop width, light
      and dark, beside **Open as Markdown**. In the same harness frame, a
      snapshot view's tab header shows the `history` icon.
- [x] The frozen-layout-does-not-parse state, and the no-layout-block state:
      banner, then the error in `.sheetsmith-error`.
- [x] The unresolved-character banner.
- [x] A forced-colors shot of the snapshot view: the banner and the disabled
      controls keep their system colors. A link-bearing Table cell's raw link
      text in forced colors (`[[Sunblade` in Inventory) is pre-existing on the
      live sheet, not the snapshot's. It is a `docs/BACKLOG.md` UI row ("A
      link-bearing Table cell shows its raw source in forced colors").
- [x] The harness gains `harness/snapshot-pane.ts`, rendering the real
      `SnapshotView` in a stub leaf, after `harness/json-pane.ts`, and the
      snapshots modal through the stub's `Modal`. `src/standalone/theme.css`'s
      CTA selector gains `.modal`.

**The land-stop shots the owner asked for**, all from the lists above: the
snapshots window with two rows from the real app through vault:check, in light
and dark (the evidence for the window's look); every
state of the snapshots modal from the harness, as a development aid (empty, one, many, a long label, hover and focus,
create disabled, a take being written, a take's error, after a delete, opened
from a snapshot view, and the delete confirmation), each in light, dark and
phone width; the sheet header with the `history` action; the snapshot view in light, dark and phone width,
including a second tab shown and a record opened (phone dark among them); and a
snapshot taken before a layout edit still showing its old derived number, 17
against the live 20.

Gates:

- [x] `npm test`, `npm run lint`, `npm run build`, `npm run docs:build` and
      `npm run docs:shot` pass.

Docs:

- [x] `site/guide/snapshots.md`, **Keep a character as it was**, in the sidebar
      after Recipes. It covers taking a snapshot, what the label is for (a
      level, a chapter, a session; never detected), opening one, what it shows
      (the sheet as it was, through the layout as it was), finding and
      deleting, that pictures are not frozen while links are rewritten to
      resolve, and filtering a party Base
      on `sheet-layout`. It says **Make a copy** makes a second live character.
      `guide.test.ts` holds its labels to `en.ts`.
- [x] `README.md` § Features gains one line. `site/guide/recipes.md` § Level
      history gains a sentence pointing to snapshots, for keeping the whole
      sheet per level rather than one row per level.
- [x] `docs/UI.md` §9 gains a row for the snapshot banner and the freeze pass,
      and §10 a sentence on the snapshot view's errors. §6 gains a sentence: a
      snapshot's text fields are `readonly` and undimmed, and its disabled
      controls and blocked buttons keep `opacity: 1`, so no contrast exception
      is taken.

## Commit boundaries

**Three fixes to code shared with the rest of the plugin come first**, as
`fix:` commits of their own, ahead of the feature (owner, 2026-12-09). The
snapshots work found all three, but none is about snapshots, and each would be
a bug on `main` without it.

A. `fix: Switch a slow note to its sheet when the first switch is dropped`.
   This takes the following:
   - `src/view/auto-open.ts`: only the re-arm. After `setViewState`, a leaf
     still showing the same markdown view forgets its `lastShown` entry, so the
     `layout-change` the open fires as it finishes switches it. The fix goes
     onto today's `sheetViewState` path. The snapshot routing
     (`drawnViewState`, `SnapshotView`) is commit 4's.
   - `src/view/auto-open.test.ts`: the dropped-switch test.
   - `src/test/obsidian-stub.ts`: only `WorkspaceLeaf`'s `working` lock, which
     drops a `setViewState` made while one is running, as 1.15.1 does.
   - `src/view/open-as-sheet.test.ts`: only the wait that lets auto-open's own
     request settle before the press.
B. `fix: Focus a new layout's name after the modal's own focus`. This takes the
   following:
   - `src/editor/new-layout.ts`: the Name focus moved from the row builder into
     `open()`, after `super.open()`.
   - `src/test/obsidian-stub.ts`: only `Modal.open`'s focus of the first
     focusable element after `onOpen`, as the app does.

C. `fix: Count a folder as a taken name`. This takes
   `src/parse/available-name.ts` and `src/parse/available-name.test.ts`, which
   are new, and `src/characters.ts`. The name check moves from
   `getFileByPath` to `getAbstractFileByPath`, so a folder with the name counts
   as taken. **New character** gets the same check through `characters.ts`.
   The snapshot take uses it in commit 5. The dev confirms the exact file list,
   and this entry changes if it differs.

Both stub hunks are staged by hunk, since the stub also carries this feature's
own additions, which go in the feature commits below. Each fix is green on its
own: `npm test`, `npm run lint` and `npm run build` pass at each.

1. `refactor: Split a note's sections apart from its frontmatter`. This adds
   `splitSections` in `parse/character.ts`, and `parseCharacter` goes through
   it. No behaviour change.
2. `feat: Read and write a snapshot note`. This adds `parse/snapshot.ts` (the
   reader and the writer), `parse/text-splice.ts` (the splice), the filename
   sanitiser, and their tests.
3. `refactor: Draw a sheet's grid in one place both views can call`. The draw
   comes out of `SheetView.renderSheet`, and `formula/sheet.test.ts`'s host scan
   follows it.
4. `feat: Show a snapshot read-only`. This adds `view/snapshot-view.ts`,
   `view/freeze-controls.ts` (readonly text fields, everything else disabled,
   the write-only hide), `interaction/view-only.ts`,
   `interaction/write-only.ts`, and the view-only and write-only marks at their
   component sites, the undimming rules, `carriesSnapshotKey`, the auto-open and
   **Open as sheet** routing, the banner styles in `src/styles/`, the `en.ts`
   strings, and the not-a-character tests.
5. `feat: Take a snapshot of a character`. This adds `snapshots.ts` (the folder
   rule and the write), `snapshot-links.ts`, the stub's link-format support,
   and the scan.
6. `feat: Keep a character's snapshots in one modal`. This adds the snapshots
   modal (the timeline by month, **New snapshot** and its inline entry,
   per-row delete), the `history` header action and the snapshot view's
   `history` tab icon (with the stub's `camera` entry removed),
   **More options → Snapshots** on the sheet and the snapshot view, the
   `take-snapshot` and `show-snapshots` commands landing in it, and **Delete
   snapshot**.
7. `test: Render snapshots in the harness and check them in the vault`. This
   adds `harness/snapshot-pane.ts`, the shots, and
   `vault-check/checks/character-snapshots.mjs`, with the runner's
   created-paths change where the guard needs it.
8. `docs: Explain snapshots in the guide and the readme`. This adds the guide
   page, the sidebar, the README, the recipes sentence, and UI.md.

Applied once by `/land-it` when the owner says the work is settled, not as the
work goes (`CLAUDE.md` § When to commit). SPEC §3 (a §3.3 Snapshot note,
including the parser rule in the owner's words from § The parser reads every format it has accepted), §8 and §13's `Resolved:` entry are `/land-it`'s.

## Deliberately not doing

- **Compare.** Showing a snapshot's values on the live sheet with the
  differences highlighted is wanted, and comes later, not in this branch (SPEC
  §13, owner 2026-12-08). It builds on the snapshot note this feature writes, and
  the window's row action may later change from opening the note to entering
  compare. Its open questions are in §13: which layout draws the values, how the
  live sheet is kept from being edited, and whether differences mean stored
  values, derived numbers or both.
- **Restore.** A SPEC §13 entry of its own, with its rule (take a snapshot of
  now before anything is written) and its trap (old values are written through
  today's layout).
- **Snapshots from a markdown view of a character.** The take freezes the layout
  the sheet loaded and reads the buffer the sheet holds, and a markdown view has
  neither. A reader there is one **Open as sheet** away.
- **Arithmetic accounts in a snapshot.** The `info` doors and every other
  anchored panel stay blocked, because they draw outside the frozen root
  (§ Read-only). A `title` tooltip still shows on hover.
- **Stat block's Edit face in a snapshot.** Edit and Done are not marked view-only
  (§ Read-only).
- **A contract test for the view-only marker.** The four sites are held by the
  Tab set and Record set test instead.
- **Freezing pictures.** Links are rewritten so they resolve, and their targets
  are not copied.
- **Moving the snapshot folder when the character is renamed.**
- **A setting for the snapshot folder.** It is fixed this cycle. A setting is
  one row in the declarative settings tab if anyone asks, and the newest-folder
  rule already respects a folder the user moved snapshots into.
- **Automatic snapshots**, at level-up or on any trigger, and anything that
  detects a level (SPEC §11). Snapshots never expire and the plugin never prunes
  them.
- **Taking a snapshot of a snapshot.** The modal opened from a snapshot view has
  no **New snapshot** and no entry.
- **A display name for the character.** The modal names the character by its
  file name. No contract member is added, and note and folder names stay as
  they are.
- **A second snapshot icon.** `history` marks the action, the menu entries and
  the snapshot tab alike; `camera` is gone.
- **Closing the entry once it is open.** **New snapshot** opens it and only
  focuses it after that, so a half-typed label is never lost to a second
  press.
- **Filtering the list by typing.** A character's snapshots are a short list.
  The cost of a `Modal` over a `SuggestModal` is accepted (§ The snapshots
  modal).
- **A live list.** A snapshot added or deleted outside the modal while it is
  open appears the next time it opens.
- **A write indicator while a take is being written.** No spinner, no busy
  text and no progress: **Take snapshot** is disabled and the entry is
  `aria-busy`, and that is all. The owner accepted this as is (2026-12-09). The
  write is one local file and is over before an indicator could be seen.
- **Opening a new snapshot automatically.** The notice's **Open** is the way to
  it (§ Taking, step 6).
- **A header action on the snapshot view.** **Snapshots** is in its **More
  options** instead.
- **A code block processor for `sheetsmith-layout`.** Without the plugin the
  fence reads as JSON, which is honest. With it, the snapshot view never draws
  the fence.
- **Moving `standalone/draw.ts` onto the shared draw** (left to the patterns
  review).
