<!--@include: ../.generated/stat-block/title.md-->

<LiveExample sample="stat-block" />

In Obsidian a text zone, such as Traits here, renders its markdown. This example shows plain sentences only.

## In the layout

<!--@include: ../.generated/stat-block/stat-block.layout.md-->

## In the character note

<!--@include: ../.generated/stat-block/stat-block.note.md-->

The note opens with a fenced block holding the uses left, stored once for the whole list. Then each form is a `###` heading with its fields in a fence, and each zone of its body under a `####` heading: Attacks as a markdown table, Traits as prose. Which form is in play is its Active field, so the note never stores the choice anywhere else.

## How it works

- **Select** a form in the picker to put it in play. Only that form's modifiers apply: here the Wolf sets Armor class to 13 and Speed to 40, and the cards it changes are tinted with a tag naming it. Selecting Hawk sets them to 12 and 10.
- **A card a form changes has to read `mod.self`.** Armor class and Speed are `value + mod.self`, which is what lets a form change them. A card without it takes no modifiers: the form's change says so, and changes nothing on it.
- **The note keeps the cards' own values.** Armor class still stores 11 and Speed 30 while a form is in play, and selecting **None**, or **Revert**, puts them back.
- **Uses** is the row of rings beside the picker, one per use, filled for each left. Past six uses the rings give way to a count. With **Choosing spends a use** on, putting a form in play spends one, and taking it out spends nothing. At 0 uses a form still goes into play, and nothing is spent. Select a ring to set the count there; selecting the last filled ring spends that use.
- **Every form** lists every record under its own line, to edit, add or delete them, and **Back to play** returns to the form in play.
- **Leave One at a time by blank** for a familiar or a companion: every record is listed, and every record's modifiers apply. The records are then read-only until the edit button for them, such as **Edit forms**, is selected.
- **Tint** is the color a form in play gives the values it changes, and its tag. **Accent** is the theme's accent, and the rest are the theme's named colors, which it sets for light and dark. Only a record in play tints, so a block without **One at a time by** shows no tint. With **Tint per record** on, each record keeps its own choice as a Tint line in its block. Turned off, a Tint line already in a note is kept and ignored.
- **Zones** make up each record's body, each under a heading the note stores. Removing a zone from the layout keeps its text in every note, shown as not in this layout. A collapsed text zone starts closed while the sheet is read and open while a record is edited.
- **Brief zone** puts one table on each card the block offers while no form is in play, so the forms can be compared by it. Only a table zone can be named. Every row of it is drawn, and a record whose table is empty keeps its changes line instead.

## Names other cards can read

<!--@include: ../.generated/stat-block/names.md-->

A form has no name of its own. Its changes reach other cards as modifiers, which each card takes through [`mod.self`](/guide/formulas#modifiers-mod-self-and-mod-name).

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/stat-block/settings.md-->

</div>
