# Getting started

Install the plugin, build a layout with two cards, make a character from it, and watch a formula follow a value.

## Install

Sheetsmith needs Obsidian 1.9.0 or newer.

1. In **Settings → Community plugins**, select **Turn on community plugins** if the vault is still in Restricted mode. Then select **Browse**, search for **Sheetsmith**, and install it.
2. Select **Enable**.

Try it in a new vault first. The plugin rewrites note bodies, and it has not yet been used in many vaults besides its author's.

For a full sheet at once, run **Sheetsmith: Add a starter layout** and then **Sheetsmith: Create a character** from the command palette. This page builds a small sheet instead, so you can see each part.

## Make a layout

A layout is the sheet's design: which cards it has, where they sit, and what their formulas are. Every character made from it shares it.

1. Run **Sheetsmith: Open layout editor** from the command palette.
2. Select **New layout**, leave **Start from** on **A blank grid**, type a **Name**, and select **Create**. The layout is a `.sheetsmith` file in the layout folder, **Sheetsmith layouts** unless you changed it in the plugin's settings.
3. Beside **Add component**, select **Choose**, choose **Card**, and select **Add Card**. In its form, set **Label** to *Level* and **ID** to `level`. The ID is the name formulas use for the card, and the label is its heading.
4. The list stays open, and its button now reads **Done**. Choose **Pool** in the same list and select **Add Pool**. In its form, set **Label** to *Hit points*, **ID** to `hit_points`, and **Max formula** to `10 + 6 * (level - 1)`.
5. Arrange the two side by side. The editor puts each new component at the left edge, on the next free row, two columns wide. Drag a component on the grid to move it and drag its corner to size it, or type its numbers under **Position**: Level at `col` 1, `row` 1, `width` 1, and Hit points at `col` 2, `row` 1, `width` 3.

The same layout, written out whole, once arranged:

<!--@include: ../.generated/guide/getting-started/getting-started.layout.md-->

To edit a layout as this JSON instead, select **Edit as JSON** in the layout editor's header, change the text, and select **Apply**.

## Make a character

Run **Sheetsmith: Create a character** and choose the layout. The character is an ordinary note, and it opens as a sheet. Until you set a value it holds only the frontmatter line naming its layout.

On a new character Level is blank, so Hit points' max shows `?`. On a computer, holding the pointer over it shows *Unknown name "level".* Select Level's number and type 3: the `?` clears once Level holds a number, and the max reads 22.

With Level and Hit points set, as in the example below, the note holds this:

<!--@include: ../.generated/guide/getting-started/getting-started.note.md-->

To see this text in Obsidian, select **Open as Markdown** in the note's **More options** menu. **Open as sheet** goes back.

## See it move

<LiveExample sample="getting-started" />

Select Level's number, change the 3 to 5, and press Enter: the max moves from 22 to 34. The note never stores the max while it is a formula, so every character on the layout follows the same rule, and the change shows the moment it is made, with nothing to refresh.

## Where next

- **The components.** Each one has a page under the sidebar's other headings, starting with the [Card](/components/card) and the [Pool](/components/pool).
- **[Formulas](/guide/formulas)**, for everything a formula can read and do.
- **[Recipes](/guide/recipes)**, for whole small layouts that solve one thing each, such as a spell that changes Armor class, or rest buttons.
