<!--@include: ../.generated/tab-set/title.md-->

<LiveExample sample="tab-set" />

## In the layout

<!--@include: ../.generated/tab-set/tab-set.layout.md-->

## In the character note

<!--@include: ../.generated/tab-set/tab-set.note.md-->

The note has no section for the tab set or its tabs. Every component on every tab is stored under its own heading, as it would be outside the set, and Notes holds its text as plain markdown.

## How it works

- **Select** a tab to show it. The Left and Right arrow keys move between tabs too, and show the tab they reach.
- **Each tab is one component**, named by its label. Combat is a group holding two cards and a pool, and Notes is one Rich text block.
- **Every tab is the tab set's whole placement**, so switching tabs moves nothing on the sheet: the set keeps its height whichever tab is open.
- **A closed tab still counts.** Its cards keep their values, their [formulas](/guide/formulas) still work, and a reset still reaches them, so Hit points reads 18 to every other card whichever tab is open.

## Names other cards can read

None. A tab set publishes no name, and a component on a tab publishes the name it would publish at the top level, so another card reads `hit_points`, not `pages.hit_points`.

## Settings

A tab set has no settings beyond how it looks: its tabs are the components it holds.

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/tab-set/settings.md-->

</div>
