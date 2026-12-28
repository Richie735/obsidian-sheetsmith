# Formulas

A formula works a number out from other values on the sheet.

Every example on this page reads this sheet, as it starts:

<LiveExample sample="formulas" />

## Where a formula goes

Any setting whose Type on a component page reads *Number or formula* takes one, such as a Pool's **Max formula**, a Track's **Segments** and a Card's **Derived**. So does a Table's computed column, under **Columns**.

A value a formula works out is read-only on the sheet. It is worked out again whenever a value it reads changes, so it is never out of date, and it is not stored in the note's sections. Two things do write a result into the note. A reset, when it applies, writes the number its formula works out, as the [Rest buttons](/guide/recipes#rest-buttons) recipe shows. And a value the layout lists under **Promoted fields** is copied into the note's frontmatter as a property, so other plugins can read it, and the sheet keeps that copy up to date. Change DEX in the sheet above, and Armor class follows at once.

## Numbers and operators

`+`, `-`, `*` and `/` work as in arithmetic, with multiplication and division first, and parentheses to group. `%` is the remainder after a division, and it keeps the sign of the number on its left. Dividing by zero, or taking a remainder by zero, fails.

Decimals are worked out the way a computer stores them, and a card's result is not rounded for you, so adding two decimals can show a long tail. Wrap the result in `round()`, or multiply, round and divide to keep one decimal place.

<!--@include: ../.generated/guide/formulas/numbers.md-->

A formula cannot hold words: there are no quoted strings.

## Comparisons and if()

`<`, `<=`, `>` and `>=` compare two numbers, and `==` and `!=` compare any two values; each gives true or false. `==` is strict: a value equals only a value of the same kind, so `true` never equals `1`. `&&` is and, `||` is or, and `!` turns true into false and false into true. `true` and `false` can be written into a formula as they are. `if(condition, then, otherwise)` gives its second argument where the condition is true, and its third where it is false.

Arithmetic is worked out first, then comparisons, then `&&`, then `||`. `!` applies only to the value right after it, so write `!(level > 3)` with parentheses: `!level > 3` applies `!` to Level alone, and fails.

<!--@include: ../.generated/guide/formulas/comparisons.md-->

A checkbox, a toggle cell and a flag are true or false to a formula, so `if()` takes them as they are, with no comparison. Test one as it is, not with `== 1`, which is always false. True and false are not numbers, so adding one to a number fails; `if()` turns one into 1 or 0. There is no `? :` either: `if()` is the one way to choose.

<!--@include: ../.generated/guide/formulas/checkboxes.md-->

## Standard helpers

`floor()` rounds down, `ceil()` rounds up, and `round()` rounds to the nearest whole number, taking a half up, toward the larger number, so `round(-2.5)` is -2. `min()` and `max()` take one or more arguments, and `abs()` drops a minus sign.

<!--@include: ../.generated/guide/formulas/helpers.md-->

A layout cannot redefine any of these, nor `if`, `sum` or `count`.

## Names

A formula reads another component by its **ID**, never its label, so renaming a label breaks nothing. An ID is letters, digits and underscores, and does not start with a digit. A hyphen in one is rewritten to an underscore when the layout loads. `mod` and `self` are reserved: the layout editor refuses either as an ID, and a layout that already uses one has it renamed with a number when it loads, such as `mod_2`.

**A bare name gives what the card shows, not what the note stores.** On a Card set whose entries derive a modifier, `abilities.DEX` is the modifier in large type, and `abilities.DEX.value` is the score behind it. A Card set, or a Track with rows, is read through its members, as `abilities.DEX` or `spell_slots.L1`, and its bare ID names nothing. In a Track row, `.left` is the segments still empty. The one exception is a Card with **Options**: it shows the chosen option's label, and a formula reads the option's value, which is what the note stores.

<!--@include: ../.generated/guide/formulas/names.md-->

A name the sheet does not publish fails rather than reading as zero, so a typo shows at once. So does a value that is still blank, such as Level on a new character: the formula fails with *Unknown name* until the value holds something.

To find a name, start typing in a formula field in the layout editor, which suggests the names on the sheet. The top of a component's form lists every name it publishes, each one copyable, and each component page lists them under *Names other cards can read*. A [Roster](/components/roster) row and a [Record set](/components/record-set) record have names of their own inside them, which their pages explain.

## Adding up rows: sum() and count()

`sum(table, per row, condition)` adds up a value worked out once per row, and `count(table, condition)` counts rows. The first argument names a Table, a Record set, a Roster or a Stat block, and the condition is optional. The rest is worked out once for each row, reading that row's columns by key first, then the sheet.

<!--@include: ../.generated/guide/formulas/rows.md-->

**Rows a character adds are counted like any other.** That is how a formula reaches them at all, since those rows have no name of their own, and the [Level history](/guide/recipes#level-history) recipe is built on it. An empty table counts as 0, not as an error. One bad row fails the whole sum, and the sentence names the row.

A column with a total is also a name: `inventory.Qty` is the Qty column's total.

## Modifiers: mod.self and mod.name

A modifier on a row pushes a change at a name, and a formula reads what was pushed through `mod.`. In the sample sheet, the Effects table's Shield of Faith row pushes 2 at Armor class while its Active toggle is on.

The component a change is aimed at reads it in its own formula as `mod.self`, as Armor class does. Anywhere else, `mod.` followed by the name reads it.

<!--@include: ../.generated/guide/formulas/modifiers.md-->

`mod.level` is 0 because nothing pushes at Level, while a misspelled name fails, because a typo must not read as zero. A card whose formula reads no `mod.self` takes no modifiers. The layout editor reports a modifier aimed at one, and on the sheet that modifier's cell says it changes nothing. A modifier can also set a number or put a floor under it rather than add to it: the [Mage Armor](/guide/recipes#mage-armor) recipe shows both. In a modifier's condition, a misspelled name stops that modifier and nothing else: the value keeps its own number and shows a mark that says why.

## The layout's function library

In the layout editor's **Function library**, write one definition per line: `name(a, b) = expression`, or `name = expression` for a named value. Lines starting with `#` are notes. The sample sheet's library defines `mod(score)` and `prof`, and a named value can be called with or without parentheses.

**A function sees its own parameters and the sheet, never the card that called it.** On a card, `value` is the card's own value, but a function in the library cannot read it.

**A line that does not parse is reported, not fatal.** The editor names it under the field and leaves it out of the library, and every other line still works. A formula calling a function left out fails on its own card.

<!--@include: ../.generated/guide/formulas/library.md-->

## When a formula fails

The card shows `?` where its number would be. On a computer, holding the pointer over the `?` shows the sentence this page quotes. That component fails, and so does any formula that reads it; every other card on the sheet keeps working.

**Two cards that each read the other are a loop.** Both show `?`, and each one's sentence names the other as an unknown name:

<!--@include: ../.generated/guide/formulas/ring.md-->

So two cards both showing `?` with *Unknown name*, where each reads the other, are a loop and not a typo or a value still blank, and changing either formula so it no longer reads the other fixes both. Nothing catches a loop when the layout is saved. The sheet stops it where it is drawn, as two `?`s, and every other card keeps working.

## The sample sheet

The layout every example on this page reads:

<!--@include: ../.generated/guide/formulas/sheet.layout.md-->

And the character note, as it starts:

<!--@include: ../.generated/guide/formulas/sheet.note.md-->
