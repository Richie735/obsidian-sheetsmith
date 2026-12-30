<!--@include: ../.generated/record-set/title.md-->

<LiveExample sample="record-set" />

## In the layout

<!--@include: ../.generated/record-set/record-set.layout.md-->

## In the character note

<!--@include: ../.generated/record-set/record-set.note.md-->

Each record is a `###` heading holding its name, a fenced block holding its fields, and its prose under the fence, as ordinary markdown. A field a record has no value for, such as Night Eyes' Uses, has no line in its fence.

## How it works

- **Select** a record's arrow to open it. Recharge and Origin are set to show only inside the opened record, where they draw above its prose, so a closed record shows only its name, its Timing and its Uses. A text field such as Timing is a short phrase beside the closed record's name, and no formula, condition or reset can read it.
- **Type** into a field to change it. Uses is a counter with a ceiling each record sets for itself: Steady Breath's is `1`, and Rallying Call's is the [formula](/guide/formulas) `prof`, drawn as 3 because it reads the Proficiency bonus card. A number field's **Maximum from** decides whether the ceiling is the field's, shared by every record, or each record's own, typed on the sheet. A ceiling that is a formula follows the sheet, so a use count tied to proficiency refills to whatever the bonus is.
- **The keys are the note's.** Renaming a field's key in the layout editor moves that entry in every record of every note on the layout, and changes the name in those records' own modifiers. A level field is read by its position, from 0 for the first name, so reordering its names changes what a condition reading it means.
- **Shown when** hides a field on the records where its condition does not hold. Uses is shown only where `Recharge != 0`, so Night Eyes, which never recharges, draws no Uses. A hidden field keeps its value and still counts in every formula, modifier and reset, so a condition reading a hidden toggle still applies.
- **Group by** draws the records under one heading per value of a field, here Origin. Select a heading to collapse its group. Typing a new Origin into a record moves it to that group.
- **How groups are ordered and named.** Levels follow the order of their names, numbers run from lowest up, and text runs alphabetically, matched without regard to case or surrounding spaces and headed by its first spelling in the note. A number group is headed by the field's name and the number, such as Level 3. A blank number or level counts as 0 and joins that group, and a blank text value goes under Other. Grouping changes only how the list is drawn, never the note, and a reset acting on the grouped field moves records between groups.
- **Which field to group by.** A level suits a closed set such as a class, whose names are the layout's, so a new one is added to the field's **Level names**: set it to a dropdown and show it inside the opened record, and name its first level for a record with no choice, such as Unassigned. A text field lets a player start a group on a character without editing the layout. Keep the grouped field shown, since a record hidden from it by a condition still sits in its group.
- **Sort the records** with the arrows button in the list's foot, beside **Add feature**. Its panel holds **Sort by**, a field or the name and a direction, and **Then by** for each key after the first, each with its own direction; **Add sort** adds a key and **Clear sort** goes back to the note's order. A line above the list says what it is sorted by. A grouped list sorts inside each group, and the groups keep their order. A sort changes only the order the sheet draws, never the note. It is kept for every character on that layout on this device, and another device starts from the note's order.
- **Add a record** with **Add feature** under the list, and delete one with its trash button: the first press arms it and the second deletes.
- **Pick from a compendium.** Where the layout names a [compendium](/guide/compendium) and this list names a kind of entry, **From compendium** sits beside **Add feature**. Each entry chosen becomes a record of the character's, to edit like any other. Where **Group by** is a field the compendium fills, each heading but **Other** also has a **+**, which offers the entries of that group alone. In the layout, a field's **Filled from** says which of the entry's values fills it, and **Turns picked modifiers on**, on a toggle, makes that toggle the switch a picked "while on" modifier waits for. A field cannot be keyed `Compendium entry` while the list names a kind, since that is the line a picked record keeps its source in.
- **Other cards read the records** with `count()` and `sum()`. Ready to use is `count(features, Uses > 0)`, so giving Steady Breath its use back moves it from 1 to 2.
- **The resets** refill Uses, and only a reset set to **Restore to full** does. Each record goes back to whichever maximum applies to it, and a record that has none, or whose formula cannot be worked out, is left alone. Short rest reaches the records whose Recharge is Short rest, here Steady Breath alone, and Long rest reaches every record that recharges at all, so it also brings Rallying Call back to 3. In Obsidian a sheet offers them under **Reset triggers** in its header and **Start a reset trigger** in the command palette; this page does not draw them.

## Names other cards can read

None. No record publishes a name, because the records are the character's and the layout cannot know which ones a note holds. Formulas reach them through `count()` and `sum()` instead, as Ready to use does.

## Settings

<div class="sheetsmith-docs-settings">

<!--@include: ../.generated/record-set/settings.md-->

</div>
