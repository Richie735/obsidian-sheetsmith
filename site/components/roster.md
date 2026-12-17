<!--@include: ../.generated/roster/title.md-->

<LiveExample sample="roster" />

## In the layout

<!--@include: ../.generated/roster/roster.layout.md-->

## In the character note

<!--@include: ../.generated/roster/roster.note.md-->

The note holds the stats in a fenced block and the rows in a markdown table under it. The note has no Bonus column: a computed column is worked out on the sheet and never written to the note, not even its heading.

## How it works

- **Each stat heads its own rows.** The layout declares the stats and the rows, and each row names the stat it hangs off, so Athletics sits under Strength and Insight under Wisdom.
- **Card layout** is on here, so each stat is a card with its rows in a small table beneath it. Off, the roster is one table with a band per stat.
- **Type** a stat's value to set it, and type into a row's cells to change them. Up and Down step a number.
- **Effective value** is what a stat's field shows once modifiers apply, such as `value + mod.self`. Left blank, the field shows the stored number. Focusing the field shows the stored number again, so typing or an arrow key always changes what is stored.
- **Stat reading** is one [formula](/guide/formulas) every stat shares, reading its stored value as `value`. Here it makes a score a modifier.
- **A computed column** reads the row's cells by column key and its own stat's reading as `stat`. Bonus is `stat + Prof * 2`, so typing 18 into STR moves STR from +3 to +4 and Athletics from 5 to 6.

## Names other cards can read

<!--@include: ../.generated/roster/names.md-->

A stat is read by its key, as `abilities.STR`, and `.value` is the stored score behind its reading. A row with a key publishes the value of the column marked **Publish per row**, as `abilities.athletics` publishes Athletics's Bonus.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/roster/settings.md-->

</div>
