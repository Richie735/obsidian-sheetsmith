<!--@include: ../.generated/image/title.md-->

<LiveExample sample="image" />

## In the layout

<!--@include: ../.generated/image/image.layout.md-->

## In the character note

<!--@include: ../.generated/image/image.note.md-->

The note stores an embed, the same one you would type to show the picture in any note. So renaming the file in the vault updates the note, and the sheet keeps working.

## How it works

- **Select** the picture to change it. A field opens holding the embed, and typing another one, such as `![[Crest.png]]`, shows that file. A bare path, a web address or a markdown image such as `![](Crest.png)` is saved but not drawn, and the frame says why.
- **In Obsidian**, focusing that field suggests files from the vault, and picking one writes its embed while Obsidian's **Use [[Wikilinks]]** setting is on. With it off, picking a file writes a markdown image, which the frame refuses to draw, so type the embed instead. The example on this page has no vault, so it suggests nothing.
- **The box is the placement.** The picture fills the grid cells the layout gives it, whatever the file's own size.
- **Fit** decides what the picture does inside the box. **Fitted** (`contain`) shows all of it, **Cropped** (`cover`) fills the box and crops what does not fit, centered, and **Stretched** (`stretch`) fills it exactly, distorting the picture where the shapes differ.

## Names other cards can read

None. An Image publishes nothing, so no [formula](/guide/formulas) can read it.

## Settings

An Image has no settings beyond how it looks: the picture is the character's, and the layout only places and fits it.

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/image/settings.md-->

</div>
