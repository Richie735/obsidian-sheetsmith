<!--@include: ../.generated/passport/title.md-->

<LiveExample sample="passport" />

## In the layout

<!--@include: ../.generated/passport/passport.layout.md-->

## In the character note

<!--@include: ../.generated/passport/passport.note.md-->

The note holds the picture as an embed, outside the fence so Obsidian indexes it, then the name and the fields in a fenced block. A field with several values is one line, its parts separated by semicolons.

## How it works

- **Type** the name or a field to change it. Each field is drawn as a short value under the name, and an empty one shows its name instead.
- **Several values** on a field draw each part as its own chip, as Class does here with *Fighter 1* and *Wizard 4*. Each chip is its own field: the plus button adds a part, and a part's trash button, shown while that part has focus, deletes it, the first press arming it and the second deleting. An empty field of this kind shows only its plus button.
- **Select** the picture to change its embed. Text that does not start with `![` is refused before saving, and stays in the field with the reason under it. A markdown image such as `![](Crest.png)` or an embed of a web address is saved and then not drawn, and the frame says why, as on an Image. **Hide picture** gives the text the whole face.
- **In Obsidian**, focusing the picture's field suggests files from the vault, and picking one writes its embed while Obsidian's **Use [[Wikilinks]]** setting is on. With it off, picking a file writes a markdown image, which the frame refuses to draw, so type the embed instead. The example on this page has no vault, so it suggests nothing.
- **Fit** decides how the picture fills its frame, which is square beside the name, or wider than tall when the face is narrow. **Fitted** shows all of it, leaving space either side of a tall portrait, **Cropped** fills the frame, centered, and **Stretched** fills it exactly.
- **The keys are the note's.** Renaming the **Name key** or a field's key in the layout editor moves that entry in every note on the layout.
- **Hide label** is on here, since the face names itself.

## Names other cards can read

<!--@include: ../.generated/passport/names.md-->

The name and each field are names other cards can read, under the Passport's `id`, as `character.name` and `character.species`. A field whose key the note cannot hold, or that repeats the name's key or another field's, publishes nothing. A text value can be shown but not added to, the same rule as a Card dropdown whose stored values are words: `character.level` is a number, while `character.class` is text.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/passport/settings.md-->

</div>
