<!--@include: ../.generated/track/title.md-->

<LiveExample sample="track" />

## In the layout

<!--@include: ../.generated/track/track.layout.md-->

## In the character note

<!--@include: ../.generated/track/track.note.md-->

The note holds the marks, one per filled segment here. The length and which end is the bad end are the layout's.

## Variations

### Checkbox

One segment is a checkbox: one ring, stored in the note as `yes` or `no`. It is the **Checkbox** entry in the component picker.

<LiveExample sample="track-checkbox" />

<!--@include: ../.generated/track/track-checkbox.layout.md-->

<!--@include: ../.generated/track/track-checkbox.note.md-->

### Several rows

A Track can hold several rows of segments under one heading, each stored under its own key. Here the Computed card reads `spell_slots.L1.left`, so selecting a first-level slot moves the number beside it.

<LiveExample sample="track-rows" />

<!--@include: ../.generated/track/track-rows.layout.md-->

<!--@include: ../.generated/track/track-rows.note.md-->

## How it works

- **Select** a segment to fill the row up to it. Select the last filled segment again to clear it.
- **Drag** along a row with a mouse or a pen to fill or clear several segments in one gesture. Dragging past either end holds the row empty or full, and releasing commits that. Leaving the row up or down suspends the drag, and coming back resumes it; only releasing off the row commits nothing. A finger's drag does not change the row, so you can swipe and scroll across it safely: tap the segment you want instead.
- **The keyboard** steps a focused row: Right and Left add or remove a segment, Space fills the next one, and Home and End empty or fill the row. Up and Down move between rows.
- **Sense** says which end is the bad end. Pointed at harm, each filled segment takes a deeper share of the accent than the one before it, from about half to the full color, so the row deepens toward its bad end, as stress does here. A progress row takes the accent whole. In either sense a row stops at its last segment: Sense changes only the colors.
- **Segment shape** draws the segments square or **Round**. A round segment is a circle, or a pill where a segment holds more than one mark, and it is the same size as the square it replaces, so a row is as long either way. It applies to every row on the card, and a one-segment checkbox is a ring either way.
- **Segments** is a number or a [formula](/guide/formulas), such as `2 + if(abilities.PHY >= 3, 2, 1)`. **Level names** win over it when set, and in a Track with rows it is the length of any row that sets none. Segments a modifier adds through `mod.self` are drawn apart from the rest, filled last, and never stored in the note.
- **Level names** name each step from none upward. A name may end in a colon and one symbol, such as `Exhaustion 6:☠`, and its segment shows the symbol. On a two-name checkbox, the checked mark is the second name's symbol, or its first letter.
- **Rows** put several rows under one heading, such as spell slots of five first-level, three second-level and one third-level. Each row's key names its entry in the note, and renaming one moves it in every note on the layout. Rows of one segment each make a checklist.
- **Characters may add rows** lets a player name a row of their own and set its length, for a counter only that character keeps. An added row can be renamed and removed. Turning the setting off hides added rows without deleting them, and turning it back on shows them again.
- **A reset**, such as a long rest, is a trigger the layout declares, and the sheet offers it under **Reset triggers** in its header and **Start a reset trigger** in the command palette. It can fill the row, empty it, or set it to a [formula](/guide/formulas).

## Names other cards can read

<!--@include: ../.generated/track/names.md-->

A row in a Track with rows is read by its key, as `spell_slots.L1`, and `spell_slots.L1.left` is the segments still empty in it.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/track/settings.md-->

</div>
