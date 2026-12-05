<!--@include: ../.generated/rich-text/title.md-->

<LiveExample sample="rich-text" />

In Obsidian the block renders its markdown, with headings, lists, emphasis and embeds. This example shows paragraphs and links only.

## In the layout

<!--@include: ../.generated/rich-text/rich-text.layout.md-->

## In the character note

<!--@include: ../.generated/rich-text/rich-text.note.md-->

The note stores the markdown as written, with no fence around it, so Obsidian indexes its links and they show up in backlinks and the graph.

## How it works

- **Select** the text to edit it. The block turns into the markdown it stores, and leaving it draws the rendered text again. A drag that selects text does not start editing, so you can copy without changing anything.
- **Two things are refused**, and the block says so rather than saving: a line starting `## `, which would start a new section in the note, so use `### ` or deeper; and a code block named `sheet`, which would read as a component's data.
- **The box is the placement.** The block fills the grid cells the layout gives it, and text longer than the box scrolls inside it.
- **Links** are ordinary wikilinks. Select one to open the note it names. In this example a link goes nowhere.

## Names other cards can read

None. A Rich text block publishes nothing, because the [formula language](/guide/formulas) has no text to work with: a backstory cannot be added to or compared with anything.

## Settings

A Rich text block has no settings beyond how it looks: its content is the character's, and the layout only places it.

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/rich-text/settings.md-->

</div>
