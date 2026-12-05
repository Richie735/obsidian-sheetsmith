# Getting started

Install the plugin, build a layout with two cards, make a character from it, and watch a formula follow a value.

## Install

Sheetsmith needs Obsidian 1.9.0 or newer.

1. In **Settings → Community plugins**, select **Browse**, search for **Sheetsmith**, and install it.
2. Select **Enable**.

Try it in a new vault first. The plugin rewrites note bodies, and it has not yet been used in many vaults besides its author's.

For a full sheet at once, run **Sheetsmith: Add a starter layout** and then **Sheetsmith: Create a character** from the command palette. This page builds a small sheet instead, so you can see each part.

## Make a layout

A layout is the sheet's design: which cards it has, where they sit, and what their formulas are. Every character made from it shares it.

1. Run **Sheetsmith: Open layout editor** from the command palette.
2. Select **New layout**, leave **Start from** on **A blank grid**, type a **Name**, and select **Create**. The layout is a `.sheetsmith` file in the layout folder, **Sheetsmith layouts** unless you changed it in the plugin's settings.
3. Beside **Add component**, select **Choose**, choose **Card**, and select **Add Card**. In its form, set **Label** to *Level* and **ID** to `level`. The ID is the name formulas use for the card, and the label is its heading.
4. Add a **Pool** the same way, labeled *Hit points*, and set its **Max formula** to `10 + 6 * (level - 1)`.

The same layout, written out whole:

<!--@include: ../.generated/guide/getting-started/getting-started.layout.md-->

## Make a character

Run **Sheetsmith: Create a character** and choose the layout. The character is an ordinary note, and it opens as a sheet. Until you set a value it holds only the frontmatter line naming its layout. With Level and Hit points set, as in the example below, it holds this:

<!--@include: ../.generated/guide/getting-started/getting-started.note.md-->

To see this text in Obsidian, select **Open as Markdown** in the note's **More options** menu. **Open as sheet** goes back.

## See it move

<LiveExample sample="getting-started" />

Select Level's number, change the 3 to 5, and press Enter: the max moves from 22 to 34. The note never stores the max while it is a formula, so every character on the layout follows the same rule, and the change shows the moment it is made, with nothing to refresh.

## Where next

- **The components.** Each one has a page under the sidebar's other headings, starting with the [Card](/components/card) and the [Pool](/components/pool).
- **[Formulas](/guide/formulas)**, for everything a formula can read and do.
- **[Recipes](/guide/recipes)**, for whole small layouts that solve one thing each, such as a spell that changes Armor class, or rest buttons.
