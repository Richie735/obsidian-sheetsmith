<!--@include: ../.generated/record-set/title.md-->

<LiveExample sample="record-set" />

## In the layout

<!--@include: ../.generated/record-set/record-set.layout.md-->

## In the character note

<!--@include: ../.generated/record-set/record-set.note.md-->

Each record is a `###` heading holding its name, a fenced block holding its fields, and its prose under the fence, as ordinary markdown. A field a record has no value for, such as Night Eyes' Uses, has no line in its fence.

## How it works

- **Select** a record's arrow to open it. Recharge and Origin are set to show only inside the opened record, so a closed record shows only its name, its Timing and its Uses.
- **Type** into a field to change it. Uses is a counter with a ceiling each record sets for itself: Steady Breath's is `1`, and Rallying Call's is the [formula](/guide/formulas) `prof`, drawn as 3 because it reads the Proficiency bonus card.
- **Shown when** hides a field on the records where its condition does not hold. Uses is shown only where `Recharge != 0`, so Night Eyes, which never recharges, draws no Uses. A hidden field keeps its value.
- **Group by** draws the records under one heading per value of a field, here Origin. Select a heading to collapse its group. Typing a new Origin into a record moves it to that group.
- **Add a record** with **Add feature** under the list, and delete one with its trash button: the first press arms it and the second deletes.
- **Other cards read the records** with `count()` and `sum()`. Ready to use is `count(features, Uses > 0)`, so giving Steady Breath its use back moves it from 1 to 2.
- **The resets** refill Uses. Short rest reaches the records whose Recharge is Short rest, here Steady Breath alone, and Long rest reaches every record that recharges at all, so it also brings Rallying Call back to 3. In Obsidian the rest buttons sit above the sheet's grid; this page does not draw them.

## Names other cards can read

None. No record publishes a name, because the records are the character's and the layout cannot know which ones a note holds. Formulas reach them through `count()` and `sum()` instead, as Ready to use does.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/record-set/settings.md-->

</div>
