<!--@include: ../.generated/card/title.md-->

<LiveExample sample="card" />

## In the layout

<!--@include: ../.generated/card/card.layout.md-->

## In the character note

<!--@include: ../.generated/card/card.note.md-->

The note holds the typed value and the note line. The derived number is never stored: the layout owns its formula, so every character on the layout gets the same rule. Initiative stores nothing at all, so it has no section.

## Variations

### Dropdown

A Card with options draws its value as a dropdown. Each option stores a value and shows a label, so Training stores `1` and shows *Proficient*, and Stealth beside it reads the number.

<LiveExample sample="card-dropdown" />

<!--@include: ../.generated/card/card-dropdown.layout.md-->

<!--@include: ../.generated/card/card-dropdown.note.md-->

Choosing *Expertise* moves Stealth from +5 to +7. A formula reads the option's value, never its label: `training` is 1 here, not *Proficient*. So a choice worth arithmetic stores the number and shows the word.

## How it works

- **Type** a value into the card to set it. Up and Down step a value that is a number.
- **The note line** under the value holds a few words the number cannot carry, such as the armor that gives a score. Hide it with **Hide note**.
- **Derived** is a [formula](/guide/formulas) over the stored value, which it reads as `value`. The card shows its result in large type, with the typed value in a small pill beneath it, as Dexterity does here.
- **A Computed card** is a Card with **Hide value** and **Hide note** on: only the derived number shows, and nothing is typed. The **Computed** entry in the component picker sets those two, turns **Signed** off and starts the formula at `0`. Initiative here is set up by hand, reading Dexterity with **Signed** left on, so typing 18 into Dexterity moves both to +4.
- **Options** turn the value into a dropdown. Select a choice to store it. Nothing is chosen until the reader selects one, and a stored value the layout later removes from the options stays in the note and is still shown.
- **Effective value** is what the stored value shows once modifiers apply, such as `value + mod.self`. It is the small pill under the derived number, or the large number on a card with no **Derived**. Focusing the field shows the stored number again, so typing always changes what is stored. A card with **Options** ignores it.

## Names other cards can read

<!--@include: ../.generated/card/names.md-->

A Card publishes under its own `id`, never its **Key**. The bare name is the number in large type, the derived one where there is a formula, and `.value` is the typed value behind it.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/card/settings.md-->

</div>
