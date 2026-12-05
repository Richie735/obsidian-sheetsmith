<!--@include: ../.generated/group/title.md-->

<LiveExample sample="group" />

## In the layout

<!--@include: ../.generated/group/group.layout.md-->

## In the character note

<!--@include: ../.generated/group/group.note.md-->

The note has no section for the group. Armor class and Hit points are stored under their own headings, exactly as they would be outside it.

## How it works

- **A group is a heading over a region.** The components inside sit on a grid of their own, as wide and as tall as the group's placement, so a card inside lines up with the same card outside.
- **Its children are placed inside it.** Each child's position counts from the group's own first column and row, not the sheet's.
- **Every child works as it would at the top level.** Type into Armor class, or step Hit points, as on their own pages.
- **A group hides nothing.** For a region that shows one thing at a time, use a Tab set.
- **Containers nest two deep at most.** A group can hold a group or a tab set, and what that one holds cannot hold components of its own.

## Names other cards can read

None. A group publishes no name, and a component inside it publishes the name it would publish at the top level: Touch defense reads `armor_class`, not `defenses.armor_class`.

## Settings

A group has no settings beyond how it looks: it only arranges what it holds.

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/group/settings.md-->

</div>
