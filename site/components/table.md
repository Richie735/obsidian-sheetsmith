<!--@include: ../.generated/table/title.md-->

<LiveExample sample="table" />

## In the layout

<!--@include: ../.generated/table/table.layout.md-->

## In the character note

<!--@include: ../.generated/table/table.note.md-->

The note holds a markdown table, one line per row, so a cell can hold a wikilink that Obsidian indexes. The note has no Load column: a computed column is worked out on the sheet and never written to the note, not even its heading.

## How it works

- **Characters may add rows** is a setting, and it is on here. Every row in this inventory is the character's own, and the layout declares none. A layout can also declare rows every character has, such as a list of skills, and turn this off.
- **Add a row** with **Add row** under the table. Type its name and its values; the row is written to the note once it holds something.
- **Type** into a cell to change it, and select a toggle to flip it. A row the character added can be renamed by typing over its name.
- **Delete a row** with its trash button: the first press arms it and the second deletes. Only a row the character added can be deleted.
- **A computed column** is a [formula](/guide/formulas) over the row's own cells by column key, as Load reads `Qty * Weight`. It also reads a declared row's values by name, and anything else on the sheet by component ID.
- **A total** under a column adds up what the note stores in it, as Qty's 7 does here.
- **Other cards read the rows** with `sum()` and `count()`. Carried load is `sum(inventory, Load, Carried)`, the Load of every carried row, and Things carried is `count(inventory, Carried)`. Add a row with a Qty and a Weight, mark it carried, and all three move. A blank Weight counts as 0, so a row with only a Qty moves the Qty total and leaves Carried load where it was.

## Names other cards can read

<!--@include: ../.generated/table/names.md-->

A row a character added has no name a formula can read, because the layout cannot know it is there. Formulas reach those rows through `sum()` and `count()` instead, and through a column's total. A row the layout declares can carry a key, and with a column that publishes per row, a formula reads that row's value by it: the Roster page shows the same thing working.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/table/settings.md-->

</div>
