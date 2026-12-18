# Recipes

Whole small layouts, each solving one thing. Every recipe prints its layout file and the character note beside it, so you can paste the layout through **New layout** and try it, or paste it over an existing layout's text with **Edit as JSON** and select **Apply**.

## Circles that fill

Death saves on a Track with two rows, drawn as circles.

A Track draws its segments as rounded squares unless its **Segment shape** is **Round**, which draws each segment as a circle, or as a pill where a segment holds more than one mark. A Track with one segment is a ring whatever its shape: the **Checkbox** in the component picker. A Track whose rows are each one segment long is a checklist of rings, each its own yes or no, rather than a row that fills in order.

So death saves are a Track with a row of successes and a row of failures, with **Segment shape** set to **Round**:

<LiveExample sample="death-saves" />

Select a segment to fill its row up to it, and select the last filled segment again to empty it. Failures point at harm, so that row deepens toward its bad end. A formula reads each row by its key: `death_saves.successes` is the successes filled, and `death_saves.failures.left` is the failures still to come.

<!--@include: ../.generated/guide/recipes/death-saves.layout.md-->

<!--@include: ../.generated/guide/recipes/death-saves.note.md-->

## Mage Armor

A spell the character turns on, which changes Armor class. It shows the two kinds of modifier that replace a number rather than add to it.

<LiveExample sample="mage-armor" />

The layout defines three modifiers, and each row of the Effects table names one in its Modifiers cell. A modifier applies while its row's Active toggle is on.

- **Shield of Faith** adds 2. It is on as the example starts, so Armor class is 15: 10, plus Dexterity's 3, plus 2.
- **Mage Armor** sets Armor class to 13 plus Dexterity, and the bonuses that add land on top. Turn it on and Armor class is 18: 13 plus 3, plus Shield of Faith's 2. That is how the spell reads.
- **Barkskin** puts a floor of 16 under Armor class. Turn it on instead of Mage Armor and Armor class is 16: the higher of 16 and what the formula and the bonuses come to, 15. Shield of Faith's 2 does not lift it past 16.
- **Both on** gives 18, because Mage Armor's 18 is already over Barkskin's floor.

In the layout editor's **Modifiers** list, these are the **Operator** choices **Adds to**, **Sets** and **At least**. Armor class reads `mod.self` in its formula, `10 + dexterity + mod.self`, which is what lets a modifier change it at all. [Formulas](/guide/formulas#modifiers-mod-self-and-mod-name) explains why.

<!--@include: ../.generated/guide/recipes/mage-armor.layout.md-->

<!--@include: ../.generated/guide/recipes/mage-armor.note.md-->

## Wild Shape

Forms a character turns into, each changing Armor class and Speed, one in play at a time, and spending a use on a switch.

<LiveExample sample="stat-block" />

It is a Stat block, the same example as the [Stat block page](/components/stat-block):

- **One at a time by** names the toggle that says which form is in play, here Active. Choosing a form in the picker turns it on and the others off.
- **Uses** counts the character's switches, drawn as rings beside the picker, and **Choosing spends a use** spends one each time a form is put in play. Uses do not limit switching: at 0 a form can still be chosen, and nothing is spent.
- **Modifiers** is the field where each form writes what it changes, such as `armor_class = 13; speed = 40` for the Wolf.
- **The cards a form changes read `mod.self`.** Armor class and Speed are `value + mod.self`. Without it, a card takes no modifiers.

The Wolf is in play as the example starts, so Armor class is 13 and Speed is 40. Choose Hawk, and they become 12 and 10, and a use is spent.

<!--@include: ../.generated/guide/recipes/wild-shape.layout.md-->

<!--@include: ../.generated/guide/recipes/wild-shape.note.md-->

## Rest buttons

A short rest and a long rest, and what each one restores.

The layout declares its triggers under **Reset triggers**, and each component says in its own settings, under **Resets on**, which triggers restore it and to what. A component may answer several triggers, which is how a long rest can also cover what a short rest does. A Record set's binding can carry **Only where**, a condition that admits some records and not others. A sheet lists them, in this order, under **Reset triggers** in its header. Where the header is hidden, **Start a reset trigger** in the command palette offers the same list.

<!--@include: ../.generated/guide/recipes/rests.layout.md-->

The note as the recipe starts:

<!--@include: ../.generated/guide/recipes/rests.note.md-->

**After a short rest.** It reaches only the features whose Recharge is Short rest, so Second Wind gets its use back. Nothing else changes.

<!--@include: ../.generated/guide/recipes/rests.after-short-rest.note.md-->

**After a long rest.** Hit points fill to 32, the max, and the temporary points clear. Hit dice go from 1 to 3, back up by half the level. Both rows of spell slots empty, since a filled segment here is a slot spent. And every feature that recharges at all gets its use back.

<!--@include: ../.generated/guide/recipes/rests.after-long-rest.note.md-->

In Obsidian a sheet offers its triggers from **Reset triggers**, the flame-and-kindling icon in its header, and from **Start a reset trigger** in the command palette. Each one asks before it applies, and can be undone afterwards. This page does not draw them, so it prints the notes instead, worked out by the plugin's own code.

## Level history

One row per level gained, and two cards that follow the rows: Level counts them, and Hit points' max adds up their HP.

<LiveExample sample="level-history" />

It is a Table with **Characters may add rows** on, and every row is the character's own. Level is `count(level_history)`, so it is 3, and Hit points' max is `sum(level_history, HP) + level * con`, so it is 26: 20 from the rows, plus 3 levels times Constitution's 2. Add a row named 4, with Wizard and an HP of 3, and Level becomes 4 and the max 31.

A formula holds no words, so it cannot name a class itself, but it can compare the Class column with a Card whose options store class names. With such a Card, `chosen_class`, set to Wizard, `count(level_history, Class == chosen_class)` is 1.

A row per level keeps what each level added. To keep the whole sheet as it stood at each level instead, take a [snapshot](/guide/snapshots) when the character levels up.

<!--@include: ../.generated/guide/recipes/level-history.layout.md-->

<!--@include: ../.generated/guide/recipes/level-history.note.md-->

## PF2e Bulk

An inventory whose Bulk reads `—`, `L`, `1`, `2`, and sorts in that order.

<LiveExample sample="pf2e-bulk" />

A text column would sort `L` after every digit, and a number column cannot hold `L` at all. A ladder of names is what a **Level** column is for: Bulk is one, with the names `—`, `L`, `1`, `2` and `3`, shown as a dropdown. A level's names sort in the order they are written, so the example, sorted by Bulk with the arrows button in the Item heading, shows the ladder from `—` up, whatever order the note holds the items in.

The note stores a level by its position, from 0 for `—`, which is not the arithmetic Bulk follows. The **Computed** column Load turns it back: `if(Bulk <= 1, Bulk * 0.1, Bulk - 1)` makes `—` 0, each `L` 0.1, and each digit itself. Total Bulk is `sum(inventory, Load)`, so it is 3.2 here: 2 for the chain mail, 1 for the longsword, and 0.1 for each of the rope and the torch. Set the signet ring to `L` and it becomes 3.3.

<!--@include: ../.generated/guide/recipes/pf2e-bulk.layout.md-->

<!--@include: ../.generated/guide/recipes/pf2e-bulk.note.md-->
