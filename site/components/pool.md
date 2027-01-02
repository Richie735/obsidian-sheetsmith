<!--@include: ../.generated/pool/title.md-->

<LiveExample sample="pool" />

## In the layout

<!--@include: ../.generated/pool/pool.layout.md-->

## In the character note

<!--@include: ../.generated/pool/pool.note.md-->

The note holds the current points and the temporary points. It never holds the max while the max is a [formula](/guide/formulas): the layout owns that, so every character on the layout gets the same rule.

## How it works

- **Press** the minus or plus button to step the value by one. Hold it to repeat, and hold Shift to step by ten.
- **Drag** sideways across the number with a mouse or a pen to move it further in one gesture. A finger's sideways drag does not change it, so you can swipe and scroll across a pool safely.
- **On a touch screen**, a button steps when your tap ends, and repeats once you hold it still for a moment.
- **Type** a number into the value to set it, or arithmetic such as `43-7` to work it out. Arrow keys step a focused value.
- **Spend or restore an amount** with the adjust button under the value: type the amount, and the pool shows what it will become before you apply it.
- **Temporary points** take damage first. Spending from the pool uses them up before the current points move, and restoring never adds to them.
- **The max** in this example reads the Level card, so selecting Level's number and changing it moves it. A pool with no max has no ceiling and no fill bar, and it still steps down as well as up.
- **A reset**, such as a long rest, is a trigger the layout declares, and the sheet offers it under **Reset triggers** in its header and **Start a reset trigger** in the command palette. It can fill the pool, empty it, or set it to a formula, and it leaves the temporary points alone unless **Also clear temporary points** is on in that reset's settings.

## Names other cards can read

<!--@include: ../.generated/pool/names.md-->

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/pool/settings.md-->

</div>
