<!--@include: ../.generated/card-set/title.md-->

<LiveExample sample="card-set" />

## In the layout

<!--@include: ../.generated/card-set/card-set.layout.md-->

## In the character note

<!--@include: ../.generated/card-set/card-set.note.md-->

The note holds one entry per card, under its key. The modifiers are never stored: the layout owns the one [formula](/guide/formulas) every card shares.

## How it works

- **Type** a value into a card to set it. Up and Down step it.
- **One formula serves every card.** **Derived** reads each card's own stored value as `value`, so `floor((value - 10) / 2)` turns six scores into six modifiers.
- **Effective value** is what each stored value shows once modifiers apply, such as `value + mod.self`: the small field under the derived number, or the large number where there is no **Derived**. Focusing a field shows the stored number again, so typing always changes what is stored.
- **Card sizing** set to **Fill** spreads the cards across the width. **Fixed** gives each card one grid column, or 110px in a vertical set, and **Alignment** gathers them at the start, center or end, leaving the rest of the width empty. The set's name follows that alignment while **Label position** is **Auto**.
- **Each card is a name** other cards can read. Armor class reads `abilities.DEX`, so typing 18 into DEX moves it from 12 to 14.
- **The keys are the note's.** Each key is the entry's name in the note, and renaming one moves that entry in every note on the layout. On its card the key is the small abbreviation where the entry has a **Full name** other than its key, and the card's title where it has none.

## Names other cards can read

<!--@include: ../.generated/card-set/names.md-->

Each card is read by its key, as `abilities.DEX`. The bare name is the number in large type, here the derived modifier, and `.value` is the stored number behind it.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/card-set/settings.md-->

</div>
