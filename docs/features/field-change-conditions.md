# Field changes and the modifiers that read them

Status: shipped (the full design, approved by the owner on 2026-12-28, not the smallest version)
Board card: "changing a field that modifiers read no longer breaks the values they change"
(owner's brief, and `docs/features/compendium.md`, "In a separate run before this ships").

The texts are under [Exact texts](#exact-texts), and the owner's rulings under
[Settled with the owner](#settled-with-the-owner).

## Model question

Settled by the owner before this spec. It touches three rulings already in `docs/SPEC.md`:

- **§13, "Which of a component's names §10's rename promise covers".** The promise stays with
  names that address stored data. A Record set or Stat block field's key is one. It now also
  reaches the modifiers of the same records, because a modifier reads its own record's fields first.
  A modifier elsewhere, a formula ceiling and an id are still not rewritten.
- **§13, a cold `?` asks the reader for data.** It stands. A condition reading a declared value
  that is blank keeps `?`. A condition no data could fix stops its modifier and marks the value.
- **§10, Undo leaves migrated notes alone** (`component-rename-migration.md`). Reversed for field
  keys of these two lists only. Label, zone heading and other key renames keep today's behavior.

**The contract grows by one optional member**: a row may say which of its fields a condition
cannot read, and why (`RowValues.unread`). Nothing new is published. Nothing new is stored.

## What it does

Renaming a field also renames it in the modifiers of that list's records, in every character note on
the layout, and Undo takes it back. Removing a field, or making it a kind no condition can read,
stops the modifiers that read it. The value keeps its own number and carries a mark saying why.
The editor names the notes affected when it did not ask first.

## Smallest version

The rename rewrites conditions and amounts, `no` and `false` read as off, and the switch questions
are reworded. That fixes the commonest case and the silent wrong number.
It gives up the mark (a removed field still turns every value into `?`), Undo in the notes (after
Undo the layout says Active and the notes say Raised), the six layout places, and the notice for a
field that is not the switch. The owner did not take this version.

## Settled with the owner

Approved on 2026-12-28.

1. **A computed field with no formula counts as at fault**, so the modifier stops and the value is
   marked. No character data can fix it.
2. **Two other mistakes no data can fix count as at fault too**: a function given the wrong number of
   arguments, and `sum()` or `count()` over a component that holds no rows. This extends the first
   ruling, which named three faults, and was approved as an extension.
3. **A value of the wrong kind keeps `?`**, such as `if(Active, …)` once Active is a number.
4. **In JSON mode the notes are rewritten, and the six layout places are reported, not rewritten.**
   Apply promises to write the text exactly as typed (`docs/features/layout-json-view.md`).
5. **In JSON mode, going back means Mod+Z and then Apply.** Where that puts back the exact text held
   before the last Apply, it works as an Undo does. Any other Apply is an ordinary rename.
6. **Undo is the same rename in reverse**, run on the notes as they are now, except for what already
   held the new name before the rename. Where it cannot tell, it leaves the place and counts it. This
   replaces the owner's first ruling, that Undo reverses only what the rename changed.
7. **The notice for a field that is not the switch is short** for the changes of type in D, with no
   explanation of what each one does to a comparison or an amount.
8. **The user guide says one thing about changing the switch**, in one paragraph.

Decided by the owner at the land stop on 2026-12-28:

9. **The mark is a triangle**, `alert-triangle`, the glyph the compendium picker already warns with. It
   was built as `circle-alert`, which at this size differs from `info` only in which way up its stroke is.
10. **The visual editor's notice lists the layout places a rename has stopped**, where no formula can
    read the new name (A). JSON mode lists them under its text already, so its notice does not.
11. **The notices after an Undo and a Redo, and all of this feature's in JSON mode, stay 12 seconds**, as
    long as the rename's own notice: one constant, `UNDO_TIMEOUT` (`src/ui/undo-notice.ts`).

## Design

### 1. Which words read as off

- A condition is off when it comes to false, 0, blank, or the text `no` or `false` in any letter
  case. This holds for Tables, Rosters, Record sets, Stat blocks and layout definitions.
- **One list of spellings.** The two sets move from `src/components/stored-flag.ts` to a pure
  module, `src/parse/flag-spelling.ts`, because `src/formula/` may not import `components/`.
  `stored-flag.ts` imports them and keeps its functions.
- **The picked form reads the same way.** `Active && (…)` fails today once Active is a number or a
  level. In a modifier's condition, `&&`, `||` and `!` at the outside of the expression now read
  each side by the rule above. Parentheses do not change that.
- **Only there.** `if()`, function bodies and the conditions inside `sum()` and `count()` stay
  strict, so `count(spells, Active)` still refuses these values. No condition that works today
  changes, except one that comes to the text `no` or `false`.
- The text `0` in a Table's text column still counts as on, as today. A number column's 0 is off.
- **One reader.** The sheet, the modifier form and the compendium picker all ask it. The picker's
  `unworkable` asks the general evaluator today and would refuse a condition that now works.

**Every change to the ticked switch**, on a picked Lantern ward (`armor_class += 2`, base 10). The
result is the same for `when Active` and `when Active && (Level > 0)`.

| Change | On | Turned off | Never set | Marked |
| --- | --- | --- | --- | --- |
| None, or unticking | 12 | 10 | 10 | No |
| Rename, notes rewritten | 12 | 10 | 10 | No |
| Rename that leaves the condition behind | 10 | 10 | 10 | Yes |
| Remove, to text, or to computed with no formula | 10 | 10 | 10 | Yes |
| To computed, formula true / false | 12 / 10 | 12 / 10 | 12 / 10 | No |
| To number or modifier | 12 | 10 | 10 | No |
| To level | 10 | 10 | 10 | No. The editor says it |

### 2. When a condition is at fault

The question is asked only after a condition has failed, and about the one thing the evaluator
stopped at. The error text cannot answer it: a blank Might and a typo both say "unknown name".

**At fault:** it does not parse; or it stopped at a name nothing declares; or it stopped at a field
the record declares and no condition can read. **Everything else keeps `?`.**

- The failure carries the name or call it stopped at, only where that is written in the condition
  itself. A failure inside a function's body or inside another value carries none, so it keeps `?`.
- **Declared** means any of these: a field of the record; a name the sheet publishes now; a name
  the layout would publish if the note were complete, `.value`, `.left` and `mod.` forms included;
  any name under a component that is misconfigured, unreadable or of an unknown type; a function the
  layout has a line for, **even one that does not parse**. The parsed library leaves that line out, so
  the check also reads the name each reported problem starts with. A row the character added to a Table
  publishes no name, so reading it is at fault.
- **A part that is never reached is not judged**, as today. With Active off, `Active && Actve`
  gives 10 and no mark. The mark appears when Active is turned on.
- **Text and computed fields.** Record set and Stat block hand over the reason per field. A Table's
  text column can be read, so it is never at fault.
- **Where the sheet has a value of the same name**, a removed or text field is not at fault: the
  condition reads the sheet's value instead. That is today's behavior and does not change. Nothing
  on the sheet can say so, so the editor does.

| Condition on a modifier of `armor_class` | Today | New |
| --- | --- | --- |
| Blank: `abilities.MIG >= 2`, Might not filled in | `?` | `?` |
| Absent: the same, with no Abilities section | `?` | `?` |
| Circular: `armor_class > 5`, or `mod.armor_class > 0` | `?` | `?` |
| Computed field with a formula reading a blank value, a typo of its own, or one that does not parse | `?` | `?` |
| `half(4) > 1`, where the layout's line for `half` does not parse, has a typo, or calls itself | `?` | `?` |
| `ready`, where the layout's line `ready = Level >` does not parse | `?` | `?` |
| Typo: `Actve` | `?` | 10, marked |
| Removed field: `Active` | `?` | 10, marked |
| Text field: `Range` | `?` | 10, marked |
| Computed field with no formula | `?` | 10, marked (decision 1) |
| Malformed: `Level >` | `?` | 10, marked |
| Unknown function `hlaf(4) > 1`, or `sum(gearr, Qty) > 0` | `?` | 10, marked |
| `floor(1, 2) > 0`, or `count(armor_class, x) > 0` | `?` | 10, marked (decision 2) |
| `if(Active, …)` with Active a number | `?` | `?` (decision 3) |

The Today column was measured on the merged code. Every `?` there comes with a sentence, and most say
only "unknown name". In the three rows about a broken formula or function, the condition is right and
something it reads is not. That thing already reports itself: the field in its own cell, the function
in the layout editor.

A layout definition's condition follows the same rule. **An amount that cannot be worked out keeps
`?`**, whatever the reason, while its condition holds.

### 3. The mark

- **A stopped modifier adds nothing and refuses nothing.** The value is worked out as if it were
  not there. It is listed in the value's account with its reason, once for each member of a group.
- **One door per value.** The place that draws the note mark or the account button today draws it
  for this too. While a stopped modifier is listed, the glyph is `alert-triangle` in place of
  `info` (decision 9): the same size and place, a shape and not a color, in the same muted text
  color. No red: `docs/UI.md` keeps `--text-error` for errors and armed deletes, and the number
  shown is right.
- It is a button: a tab stop, pressed by touch, opening the shared popover. Its accessible
  description is the popover's text, as the note mark's is.
- **The underline still means a number moved.** With only a stopped modifier there is no underline
  and no form tint. **A Pool ceiling's dotted rule and a Card dropdown's follow the same rule**: none
  where nothing listed moved them. The exception is a dropdown whose choices were refused, which
  keeps its rule as before.

| Surface | Today | With a stopped modifier |
| --- | --- | --- |
| Card, Table and Roster values, column totals, band heads | Note mark | The same mark, the triangle |
| Card set | Breakdown on the number, no mark | Gains the mark, for this case only |
| Pool ceiling and temporary points, Track run | Account button | The triangle, and drawn when a stopped modifier is all there is |
| Level and flag rings, Card dropdown | State door | The triangle. The stored level, flag or choice is drawn |
| The record's own modifier popover | `Not applied: …` | The new reason |

- **Values calculated from a marked one carry no mark of their own.** Neither do promoted
  properties or a reset's amount. They use the number shown.
- **The compendium picker still leaves the modifier out.** Its rule says "would put a new `?` on
  the sheet", which stops being true for these. It becomes "would put a new `?` on the sheet, or
  could never apply because its condition is at fault".

### 4. Renaming a field

It runs inside the key rename that exists, for Record set and Stat block fields, in one write per
note. The editor hands the migration the keys of the list's modifier fields, so the migration
still knows no component.

**Per record, in this order:**

1. **The record already holds the new key**, beside the old one or alone. The key and every modifier
   stay, and each modifier that reads the old name is counted. A value already under the new name would
   otherwise start answering.
2. Otherwise the key is renamed if the line is there. A switch never pressed has no line, and its
   modifiers are still rewritten.
3. Each modifier in the cell is judged alone:
   - **It cannot be read** (it does not tokenize): left. Counted if its text holds the old name.
   - **It reads both names**: left, and named in the notice.
   - **It reads only the new name**: left. It is named only where that name already meant something,
     which is where the sheet or the layout declares a value called that, blank ones included
     (section 2's **Declared**, without the record's own fields). It read that value and now reads the
     field. Where nothing else answers to the name, it is neither named nor counted: it was waiting for
     this field, and the rename is what makes it work.
   - **Otherwise** the name is replaced in the condition and the amount only. The target, type,
     option and note text are never touched, and nor is a part naming a layout definition.

**What counts as the name.** A bare `Active`. Not `Active.value`, `mod.Active` or `Active(…)`.
Inside `sum()` and `count()`: rewritten when the call walks this list; left when it walks a list
with a field of that name; otherwise rewritten. The first argument is never the field. A part that
would be captured by a walked list's own field of the new name is left and named.

**A text field is the exception to "the record's own field wins".** Measured: `when Range` never
reads a text field called Range, and reads a component with that id where there is one. So when the
renamed field is text and the sheet has that name, modifiers are left alone. A text field also takes
nothing over, so a modifier that already reads the new name from the sheet still does, and is not named.

**A new name no formula can read** ("Is raised", or a word the language keeps such as `true`): the
key is renamed, the modifiers stay, and the notice says so. So do the layout places that read it in a
formula, which the visual editor's notice names (decision 10). If the field is the ticked switch, the
editor asks first. An ordinary rename no longer asks.

**Going back works.** Active renamed to "Is raised" leaves the conditions on `Active`. Renaming it to
Active again finds them reading only the new name, so they work again and the notice says nothing about
them. The same goes for a field removed, added again and renamed to Active.

**Splicing.** `parse/modifier-cell.ts` reports where each part's amount and condition sit, from the
one parser. Only the name's characters change, so spacing, `;` and quoting stay byte-identical. A
result that does not read back as the same modifier is not written, and is counted as unreadable.

**Snapshots are never rewritten**, by a rename, an Undo or a Redo: they carry no `sheet-layout`.

**Open sheets** use the existing sequence: write the layout, flush, rewrite, one notice, reload.

**A note that cannot be saved** is left as it was, and the other notes carry on. The notice counts it. A
later Undo knows nothing about it, as with a note that could not be read (section 6). This holds for
Undo, Redo and a JSON Apply too. *Added after approval.*

### 5. The six layout places

They are rewritten in the same layout write, so they are one Undo step with the rename.

| Place | Rewritten when |
| --- | --- |
| Stat block **exclusive** | It names the field, trimmed and in any case, as it is read |
| **Group by** | The same |
| Another field's **visibleWhen** | A bare read of the name |
| The list's own computed fields | A bare read of the name |
| The list's own reset bindings: `column`, `where`, `to` | `column` names it. A `where` reads it in the record's scope. So does a `to` whose `column` names a field, on a Stat block as on a Record set (`fieldReset`). A `to` with no `column`, or on the Stat block's own `uses`, is worked out with no record, so it is left |
| A modifier definition's condition and amounts | No other component that can carry modifiers has a field or column of that name, and the sheet has no value of that name. Otherwise left and named |

**A place that already reads the new name** follows the rule for modifiers. One reading both names is
left and named. One reading only the new name is left, and named only where something else answers to
it: the sheet, or for a definition also another list that can carry modifiers. **Group by**,
**exclusive** and `column` can only mean this list's own field, so they are never named. A formula that
does not parse is left: its own field already reports it.

**Group by reverses an earlier decision.** `record-set-groups.md` declined it until "a second config
key naming a field". `exclusive` is that second key. The reader's own sort, kept on each
device, is still not followed.

### 6. Undo and Redo

**Undo puts the layout back, then runs the same rename in reverse on every note on the layout, as it
is now.** Raised becomes Active wherever the rename would find it, except in what already held Raised
before the rename.

| Since the rename, or before it | What Undo does |
| --- | --- |
| A field line or modifier the rename changed, its value changed since or not | Goes back. The value stays |
| A switch that had no line, pressed since | Goes back with its modifier. The switch is still on and its modifier applies, with no mark |
| A modifier edited since that still reads Raised | Goes back |
| A record added or picked since | Goes back, its line and its modifiers |
| A note created since, or moved onto this layout since | Goes back, all of it |
| A record that already held Raised | Stays, with all its modifiers. Not counted |
| A modifier that already read Raised, with or without Active, or mentioned it and could not be read | Stays. Not counted |
| Something that may be one of the last two | Left, and counted |

**The rename's own rules apply in reverse** (section 4):

- A record that holds an Active line now is left with its modifiers, and counted.
- A modifier that reads both names now, because Active was added to it since, is left and named. So
  is one written since that reads only Active, where the sheet has a value called that: it read the
  sheet, and will read the field.
- A text field sharing its name with a value on the sheet leaves the modifiers alone.
- Only the name's characters change.

**What is remembered** is only what held Raised before the rename: per note, the records that held the
key, and the modifiers that read it. Beside each is what finding it again needs:

- **A note** is held as the file, so a move or a rename is followed. A note that was not on the layout
  at the rename held nothing under it, so nothing in it is ever in doubt. A note that could not be read
  or saved at the rename is in doubt as a whole.
- **A record** is found by its name, and by its place among records of that name. It counts as found
  while the note has as many records of that name as it had.
- **A modifier** is found by its place while its cell reads exactly as the rename left it. Once the
  cell was edited, it is found by its exact text.

**When finding fails**, these are left and counted, and nothing else is:

| What happened | What is in doubt |
| --- | --- |
| Records of a remembered record's name were added or removed | Every record of that name |
| A remembered record is gone, renamed or deleted | In that note's list, each record whose name is new or now has more records than it had. It may be the old one renamed |
| A remembered modifier's text is gone from an edited cell | In that cell, each modifier reading Raised whose text is neither remembered nor one the rename wrote |
| An edited cell holds the same text twice, one remembered and one written by the rename | Both |

**New is never doubtful by itself.** With nothing remembered in a note's list, everything there goes
back. With something remembered and still found, everything else goes back too.

**Two things it cannot see.** A remembered record deleted and replaced by another of the same name is
taken for the old one, so it stays. Two records of one name swapped by hand are taken for each other,
so the wrong one stays. No value is lost either way.

- **After "Is raised".** That rename left the conditions on Active, so its Undo puts back the key lines
  and has no modifier to change. The conditions work again at once. None is named, even where the
  sheet has a value called Active.
- **Undo right after a rename restores every note's exact bytes**: each record is found by name and
  place, and each cell reads as it was left.
- **Two renames in a row** are undone last first. Each has its own memory, and undoing the second gives
  back the text the first one left.
- **Redo is a new rename on the notes as they are now, with a new memory.** What Undo left on Raised,
  the doubtful included, now held it before, so a second Undo leaves it and does not count it.
- **A note that moved to another layout, or was deleted,** is not on this layout, so it is not read and
  not counted, as in any rename. A note the rename changed that no longer has the list's section is
  counted. That happens after a label rename was undone, since that Undo leaves the notes' heading.
- **The memory lives on the pane's undo step** and goes when the undo history does: the pane closes,
  reloads or changes file. Then only the layout can be put back, by hand.
- **Order**: the layout is written, open sheets are flushed, the notes are rewritten, one notice, the
  sheets reload. If the layout cannot be saved, nothing is undone and the step stays.
- **The notice has an Undo button.** It does what the pane's Undo does, and refuses with the existing
  sentence once the layout has changed: `Sheetsmith did not undo: this layout has changed since.`
- **Not widened:** undoing a label rename, a zone heading rename or another component's key rename
  still puts back the layout only.

### 7. JSON mode

- Apply rewrites the notes exactly as the editor does. Several renames in one Apply run in the
  order they do today, and each builds on the last. Going back runs them in exact reverse order.
- **A known limit:** an Apply that renames Active to Raised and gives the key Active to another field
  carries neither rename into the notes. The text looks the same as one field added and one removed.
  Two Applies carry both, the first renaming Active.
- **The same limit where the Apply also removes a field above the renamed one.** Fields are paired by
  their place in the list, which the removal has shifted, so the rename of Active is missed and the
  notice says Active was removed. Where the removed field sat directly above, its own line in the notes
  is what takes the new name. Going back restores every note, but the notice is wrong: it speaks of the
  field that was paired, or of Raised being removed. Two Applies carry both.
- The layout places that still read the old name are listed under the text (decision 4).
- Notices are the same, with no Undo button, since JSON mode has none. Going back is decision 5, and follows
  section 6: the same memory, the same exceptions, the same texts.

### 8. What the editor says about a removal or a type change

- **The ticked switch asks first**, whatever the notes hold, as today.
- **Any other field of these lists** changes at once. A notice then names up to five notes whose
  modifiers read it, says what happens to them, and offers Undo. It reads the notes through
  `layoutNoteParts`, as the undeclared modifier report does.
- **Notes it could not read are always counted.** With no reader found and one unreadable note it
  still says so, so it never reads as an all-clear. With neither, it says nothing.
- **It covers a removal and every type change that moves a result**, whatever type the field was:

  | From | To | What changes (measured) |
  | --- | --- | --- |
  | Any type a condition can read | Text, or computed | Nothing reads it, or its formula decides |
  | Number or level | Toggle | `when Charges` with 3 stored: 12 to 10. `Charges == 1` with 1 stored: 12 to 10. `Charges != 1` with 1 stored: 10 to 12. `Charges >= 2` and `+= Charges`: `?` |
  | Number or level | Modifier | `when Charges` with 0 stored: 10 to 12. `==` and `!=` as above. `Charges >= 2` and `+= Charges`: `?` |
  | Number | Level | With five levels, `+= Charges`: 5 counts as 4, 1.5 as 2, -1 as 0. `when Charges` with -1 stored: 12 to 10 |
  | Level | Number | The same values, the other way |
  | Toggle | Level | On counts as off. Inside `if()`: `?` |
  | Toggle | Number or modifier | `Charges == true` with yes stored, and `Charges == false` with no or nothing stored: 12 to 10. The same with `!=`: 10 to 12. Inside `if()`, `sum()` or `count()`: `?`. A read inside one of the layout's own functions counts too, since its body may call `if()`. The notice appears only where a modifier reads it in one of these ways |
  | Computed with a formula | Toggle, number, level or modifier | The formula stops deciding, and a record with nothing stored counts as off: 12 to 10 |

- **The table decides when a notice appears, not what it says.** Most rows share one short sentence (D).
  A toggle made a level keeps its own sentence, and no other, where a modifier also reads it in a call.
- **The ticked switch made a toggle again says nothing**, since that is its fix.
- Table and Roster columns are out: their keys live in a table, not in a record.

### Exact texts

Names used: field **Active** → **Raised**, list **Spells**, other list **Gear**, records **Haste**
and **Shield**, characters **Mira** and **Bran**, definition **Bless**. `[existing]` marks a
sentence that is unchanged.

#### A. The notice after a rename

One notice. The first sentence, then whichever of the others apply, in this order. It carries an
**Undo** button in the visual editor.

**First sentence:**

| Case | Text |
| --- | --- |
| Clean, one note `[existing]` | Renamed "Active" to "Raised" in 1 character note. |
| Clean, several `[existing]` | Renamed "Active" to "Raised" in 3 character notes. |
| One note held both names `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it already has an entry called "Raised", so move it by hand. |
| Several held both `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 2 left as "Active" because they already have an entry called "Raised", so move those by hand. |
| A note partly renamed `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 1 note has a record still under "Active". |
| Several partly renamed `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 2 notes have a record still under "Active". |
| Unreadable notes `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 1 character note could not be read and was left alone. |
| Several unreadable `[existing]` | Renamed "Active" to "Raised" in 3 character notes; 2 character notes could not be read and were left alone. |
| Every note held both, no layout place `[existing]` | Nothing was renamed: 1 character note already has an entry called "Raised", so it keeps "Active" and needs moving by hand. |
| The same, several `[existing]` | Nothing was renamed: 2 character notes already have an entry called "Raised", so each keeps "Active" and needs moving by hand. |
| Every note held both, layout places changed or stopped | Renamed "Active" to "Raised" in this layout only: 1 character note already has an entry called "Raised", so it keeps "Active" and needs moving by hand. |
| The same, several | Renamed "Active" to "Raised" in this layout only: 2 character notes already have an entry called "Raised", so each keeps "Active" and needs moving by hand. |
| Only unreadable notes, no layout place `[existing]` | Nothing was renamed; 1 character note could not be read and was left alone. |
| Only unreadable notes, layout places changed or stopped | Renamed "Active" to "Raised" in this layout only; 1 character note could not be read and was left alone. |
| No note changed, and a sentence below applies | Renamed "Active" to "Raised". |
| No note changed, and nothing below applies | No notice, as today. |
| Back from "Is raised" | Renamed "Is raised" to "Active" in 3 character notes. (Nothing is said about the modifiers that work again.) |

**Then:**

| Case | One | Several |
| --- | --- | --- |
| Notes that could not be saved (added after approval) | 1 character note could not be saved and was left alone. | 2 character notes could not be saved and were left alone. |
| Modifiers rewritten | 1 modifier that read it now reads "Raised". | 4 modifiers that read it now read "Raised". |
| Layout places rewritten | Updated the place in this layout that read it. | Updated the 3 places in this layout that read it. |
| Kept, the record already had the new name | 1 modifier still reads "Active", because its record already has an entry called "Raised". Change it by hand. | 2 modifiers still read "Active", because their records already have an entry called "Raised". Change those by hand. |
| Skipped: reads both names, or read a value of the sheet called that | 1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand. | 2 modifiers were left alone because they already read "Raised": Haste in Mira, Shield in Bran. Check those by hand. |
| The same, more than five | | 7 modifiers were left alone because they already read "Raised", among them Haste in Mira, Shield in Bran, Bless in Bran, Light in Mira and Ward in Mira. Check those by hand. |
| Skipped, cannot be read | 1 modifier that mentions "Active" could not be read and was left alone. | 2 modifiers that mention "Active" could not be read and were left alone. |
| The new name cannot be read ("Is raised") | 1 modifier still reads "Active", because no modifier can read a field called "Is raised". It no longer applies. | 4 modifiers still read "Active", because no modifier can read a field called "Is raised". They no longer apply. |
| The same, for layout places (visual editor only) | Spells (Cost) still reads "Active", because no formula can read a field called "Is raised". It no longer works. | Spells (Cost), Spells (Extra) and the modifier "Bless" still read "Active", because no formula can read a field called "Is raised". They no longer work. |
| The same, more than five | | 7 places in this layout still read "Active", because no formula can read a field called "Is raised", among them Spells (Cost), Spells (Extra), Spells (Range), Spells (Reset) and the modifier "Bless". They no longer work. |
| Definition left, another list has the field | The modifier "Bless" still reads "Active", because Gear also has a field called that. Change it by hand. | The modifiers "Bless" and "Guard" still read "Active", because Gear and Knacks also have a field called that. Change them by hand. |
| Definition left, the sheet has that name | The modifier "Bless" still reads "Active", because the sheet also has a value called that. Change it by hand. | The modifiers "Bless" and "Guard" still read "Active", because the sheet also has a value called that. Change them by hand. |
| Layout place left, for the same two reasons | Spells (Cost) was left alone because it already reads "Raised". Check it by hand. | Spells (Cost) and the modifier "Bless" were left alone because they already read "Raised". Check them by hand. |

"It no longer applies" is left out where the modifier reads the field only in its amount, and
"The value it changes shows ?." (several: "The values they change show ?.") takes its place. Where the sheet has a value called "Active", it is instead: The sheet also has a
value called "Active", so it now follows that value. (Several: so they now follow that value.) That
sentence also takes the place of "It no longer works" and "They no longer work".

**The stopped layout places** are the formulas of section 5's table, each named once. **Group by**,
**exclusive** and a reset's `column` hold a key and move with it, so they are never among them. Nor is a
definition another list's records still answer, since it goes on working for those. Naming the field
Active again, and Undo, say nothing about them.

**A full example:** Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it
already has an entry called "Raised", so move it by hand. 4 modifiers that read it now read "Raised".
Updated the 2 places in this layout that read it. 1 modifier was left alone because it already reads
"Raised": Haste in Mira. Check it by hand.

#### B. The notice after Undo and Redo

One notice: the first sentence, then whichever of the others apply, in this order.

**First sentence:**

| Case | Text |
| --- | --- |
| One note, no modifier | Undone. "Raised" is "Active" again in 1 character note. |
| Several notes, no modifier | Undone. "Raised" is "Active" again in 3 character notes. |
| One note, one modifier | Undone. "Raised" is "Active" again in 1 character note, and 1 modifier reads "Active" again. |
| One note, several modifiers | Undone. "Raised" is "Active" again in 1 character note, and 4 modifiers read "Active" again. |
| Several notes, one modifier | Undone. "Raised" is "Active" again in 3 character notes, and 1 modifier reads "Active" again. |
| Several of both | Undone. "Raised" is "Active" again in 3 character notes, and 4 modifiers read "Active" again. |
| Nothing put back, and a sentence below applies | Undone in this layout only. |
| Nothing put back, and nothing below applies | No notice, as today. |

**Then:**

| Case | One | Several |
| --- | --- | --- |
| In doubt | 1 place was left alone because it may have held "Raised" before the rename. Check it by hand. | 2 places were left alone because they may have held "Raised" before the rename. Check them by hand. |
| The record holds an Active line now | 1 record was left alone because it already has an entry called "Active". Change it by hand. | 2 records were left alone because they already have an entry called "Active". Change them by hand. |
| The modifier reads Active now | 1 modifier was left alone because it already reads "Active": Haste in Mira. Check it by hand. | 2 modifiers were left alone because they already read "Active": Haste in Mira, Shield in Bran. Check those by hand. |
| The same, more than five | | 7 modifiers were left alone because they already read "Active", among them Haste in Mira, Shield in Bran, Bless in Bran, Light in Mira and Ward in Mira. Check those by hand. |
| The modifier cannot be read | 1 modifier that mentions "Raised" could not be read and was left alone. | 2 modifiers that mention "Raised" could not be read and were left alone. |
| The list's section is gone | 1 character note no longer has a section called "Spells", so nothing in it was put back. | 2 character notes no longer have a section called "Spells", so nothing in them was put back. |
| Unreadable notes | 1 character note could not be read and was left alone. | 2 character notes could not be read and were left alone. |
| Notes that could not be saved (added after approval) | 1 character note could not be saved and was left alone. | 2 character notes could not be saved and were left alone. |

A **place** is one field line or one modifier.

**Other cases:**

| Case | Text |
| --- | --- |
| The layout cannot be saved | Not undone, because this layout is not saved yet and its character notes cannot be put back until it saves. |
| The notice's button, after another edit `[existing]` | Sheetsmith did not undo: this layout has changed since. |
| Redone | The notice in A, unchanged. |

**A full example:** Undone. "Raised" is "Active" again in 3 character notes, and 4 modifiers read
"Active" again. 2 places were left alone because they may have held "Raised" before the rename. Check
them by hand.

#### C. The questions before a change to the ticked switch

| Change | Button | Text |
| --- | --- | --- |
| Rename to a readable name | | No question. |
| Rename to "Is raised" | Rename | Rename "Active" to "Is raised"? It turns picked modifiers on, and no modifier can read a name like that. Modifiers already picked stop applying, even where it is on. Each value they change shows its own number and a mark saying why. Naming it "Active" again fixes them. |
| Rename to "Is raised", and the sheet has a value called Active | Rename | Rename "Active" to "Is raised"? It turns picked modifiers on, and no modifier can read a name like that. The sheet also has a value called "Active", so modifiers already picked will follow that value instead, and nothing on the sheet will say so. Naming it "Active" again fixes them. |
| Remove | Remove | Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. Those modifiers stop applying, even where Active is on. Each value they change shows its own number and a mark saying why. Adding a toggle keyed "Active" fixes them. |
| To text | Change type | Make "Active" a text field? It turns picked modifiers on, and no condition can read text. Modifiers already picked stop applying, even where Active is on. Each value they change shows its own number and a mark saying why. Making it a toggle again fixes them. |
| To computed, no formula stored | Change type | Make "Active" a computed field? It turns picked modifiers on. Until it has a formula, modifiers already picked stop applying, and each value they change shows its own number and a mark saying why. After that the formula decides for every record, not the player. |
| To computed, formula stored | Change type | Make "Active" a computed field? It turns picked modifiers on. Its formula will decide for every record, not the player. Making it a toggle again fixes them. |
| To number | Change type | Make "Active" a number field? It turns picked modifiers on. Records already picked keep working: no, 0 and blank count as off, and anything else counts as on. |
| To modifier | Change type | Make "Active" a modifier field? It turns picked modifiers on. Records already picked keep working: no and blank count as off, and anything else counts as on. |
| To level | Change type | Make "Active" a level field? It turns picked modifiers on. Records where Active is on count as off until a level is chosen, and nothing on the sheet will say so. Making it a toggle again fixes them. |
| Remove, and the sheet has a value called Active | Remove | Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. The sheet also has a value called "Active", so those modifiers will follow that value instead, and nothing on the sheet will say so. Adding a toggle keyed "Active" fixes them. |
| To text, and the sheet has that value | Change type | Make "Active" a text field? It turns picked modifiers on, and no condition can read text. The sheet also has a value called "Active", so modifiers already picked will follow that value instead, and nothing on the sheet will say so. Making it a toggle again fixes them. |
| To computed, no formula stored, and the sheet has that value | Change type | Make "Active" a computed field? It turns picked modifiers on. The sheet also has a value called "Active", so until this field has a formula, modifiers already picked will follow that value instead, and nothing on the sheet will say so. After that the formula decides for every record, not the player. |

**Cancel** changes nothing, as today. Changing it back to a toggle does not ask.

#### D. The notice after a change to a field that is not the switch

Each has an **Undo** button in the visual editor. The first sentence, then what follows.

| Change | First sentence |
| --- | --- |
| Removed, one of each | The field "Active" was removed, and 1 modifier in 1 character note reads it: Mira. |
| Removed, several | The field "Active" was removed, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| Removed, more than five notes | The field "Active" was removed, and 9 modifiers in 8 character notes read it, among them Mira, Bran, Corwin, Ilse and Tamsin. |
| To text | "Active" was made a text field, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| To computed | "Active" was made a computed field, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| To level | "Active" was made a level field, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| To toggle | "Charges" was made a toggle field, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| To number | "Charges" was made a number field, and 3 modifiers in 2 character notes read it: Mira, Bran. |
| To modifier | "Charges" was made a modifier field, and 3 modifiers in 2 character notes read it: Mira, Bran. |

| Then | Text |
| --- | --- |
| Removed or text, read in a condition | A modifier that reads it in its condition no longer applies, and the value it changes has a mark saying why. |
| Removed or text, read in an amount | A value changed by an amount that reads it shows ?. |
| Computed with no formula, read in a condition | Until it has a formula, a modifier that reads it in its condition does not apply, and the value it changes has a mark saying why. |
| Computed with no formula, read in an amount | Until it has a formula, a value changed by an amount that reads it shows ?. |
| The sheet has a value of that name, in place of the four above | The sheet also has a value called "Active", so those modifiers now follow that value instead. |
| Computed with a formula | Its formula now decides for every record, not the player. |
| Toggle to level | A record where it was on counts as off until a level is chosen, and nothing on the sheet says so. |
| Number to toggle or level; level to toggle or number; number or level to modifier; a toggle made a number or modifier, and compared by `==` or `!=` or read inside `if()`, `sum()`, `count()` or one of the layout's own functions | They may now give a different result, and the sheet does not always say so. Check them. |
| The same, with exactly one modifier found | It may now give a different result, and the sheet does not always say so. Check it. |
| Computed with a formula, to toggle, number, level or modifier | Its formula no longer decides. A record with nothing stored counts as off until the player fills it in, and nothing on the sheet says so. |
| Fix, removed | Adding the field again fixes them. (One modifier: fixes it.) |
| Fix, type changed | Making it a toggle field again fixes them. (The word is the type it was. One modifier: fixes it.) |
| Unreadable notes | 1 character note could not be read and was not checked. / 2 character notes could not be read and were not checked. |

**No modifier found, but a note could not be read:** The field "Active" was removed. 1 character note
could not be read and was not checked, so a modifier in it may read this field. (Several: 2 character
notes could not be read and were not checked, so a modifier in them may read this field. A type
change starts with its own words: "Active" was made a text field.)

**A full example:** The field "Active" was removed, and 3 modifiers in 2 character notes read it: Mira,
Bran. A modifier that reads it in its condition no longer applies, and the value it changes has a mark
saying why. Adding the field again fixes them.

**Another:** "Charges" was made a toggle field, and 3 modifiers in 2 character notes read it: Mira,
Bran. They may now give a different result, and the sheet does not always say so. Check them. Making it
a number field again fixes them.

#### E. JSON mode

- **How long:** every notice here stays 12 seconds (decision 11).
- **After a rename:** the notice in A, without its Undo button, without "Updated the … places" and
  without the stopped layout places, which are under the text. It counts notes that could not be saved in
  the same words (added after approval).
- **Under the text**, where places still read the old name:
  `Applied. These still read a field by its old name:` then one line each, such as
  `Spells (Group by) reads "Active"` and `the modifier "Bless" reads "Active"`.
- **The ticked switch**, removed, retyped or given a name no modifier can read: the text in C, with
  its question replaced by what was done: `The field "Active" was removed.`,
  `"Active" was made a number field.` or `"Active" was renamed to "Is raised".` For that rename, A's
  sentence about the new name is left out.
- **Any other field:** the notice in D, without Undo.
- **Going back to the exact text before the last Apply:** the notice in B.

#### F. The mark on the sheet

The mark is a triangle, `alert-triangle`, where the same button otherwise draws `info`.

**What a screen reader says for it:**

| Listed | Name |
| --- | --- |
| One stopped | 1 modifier cannot apply |
| Several | 2 modifiers cannot apply |
| With notes | 1 modifier cannot apply, 1 note / 1 modifier cannot apply, 2 notes |
| A Pool or Track button | Modifiers on HP, 1 cannot apply |

**What it opens**, one line per stopped modifier, in the form other lines already use:

| Reason | Line |
| --- | --- |
| Nothing has that name | Lantern ward — ward +2 (not applied: its condition reads "Active", and nothing on this sheet is called that) |
| A text field | Lantern ward — ward +2 (not applied: its condition reads "Active", which is a text field, and no condition can read text) |
| A computed field with no formula | Lantern ward — ward +2 (not applied: its condition reads "Active", which is a computed field with no formula) |
| A computed Table column with no formula | Ring — item +2 (not applied: its condition reads "Worn", which is a computed column with no formula) |
| It does not parse | Lantern ward — ward +2 (not applied: its condition cannot be read: expected a value in formula) |
| Unknown function | Lantern ward — ward +2 (not applied: its condition uses "hlaf()", and this layout has no function called that) |
| Wrong number of arguments | Lantern ward — ward +2 (not applied: its condition cannot be worked out: floor() takes 1 argument) |
| Nothing to count | Lantern ward — ward +2 (not applied: its condition counts the rows of "armor_class", which holds none) |

**After the lines**, a blank line and the fix. `Total` is left out when nothing else is listed.

| Stopped | Fix |
| --- | --- |
| One, typed in a note | To fix it, correct the condition in Lantern ward's modifiers. |
| One, a layout definition | To fix it, correct the condition of "Bless" in the layout. |
| Several | To fix them, correct each condition where it is written. |

**A full example**, on Armor class at 13 with a ring that does apply:

```
Ring — item +3
Lantern ward — ward +2 (not applied: its condition reads "Active", and nothing on this sheet is called that)

Total +3

To fix it, correct the condition in Lantern ward's modifiers.
```

The record's own modifier popover gives the same reason after `Not applied: `.

## Config fields

None added, and no label or description changes.

## Data and file model

- **Nothing new is stored**, in the note or the layout. The undo memory is never written.
- **Constraint 3.** A rename changes the characters of the name and nothing else in the note.
- **Constraint 4.** No line, record or modifier is removed. A record already holding both names keeps
  both.
- `RenameIntent`'s `key` kind gains the list's modifier field keys, the ids of lists sharing the name,
  whether modifiers may be rewritten, and what to leave alone. An Undo is that intent with the names
  swapped. `Snapshot` gains what section 6 remembers.
- `src/formula/` and `src/parse/` still import nothing from `obsidian` or `components/`.
- **Older plugin versions** read a rewritten note correctly. They still show `?` for a stopped
  modifier.

## Acceptance criteria

**Conditions**

- [x] `switch-change.test.ts` runs every row of the switch table through the real sheet, on, off and
      never set, in the plain and the `&&` form.
- [x] `no`, `No`, `false` and `FALSE` read as off in a Record set, a Stat block, a Roster, a Table
      text column and a Table number column. `count(spells, Active)` still refuses them.
- [x] A scan finds the flag spellings in one module.
- [x] A test runs each row of the fault table through the real sheet: blank, absent, typo, removed,
      text, computed with no formula, malformed, circular, and the rest, a library line that does not
      parse and each kind of failing computed field included.
- [x] A definition's condition and a typed one give the same result for each of those.
- [x] An amount that cannot be worked out still gives `?`. A never-reached typo gives no mark.
- [x] Drawing cards in the opposite order changes no result in the fault table.
- [x] A picked modifier whose condition is at fault is still left out, with a sentence. One reading
      a number field in the `&&` form is not.

**The mark**

- [x] Each surface in the mark table draws the triangle, its accessible name and the account text,
      asserted against the texts in F.
- [x] A value with only a stopped modifier has no underline and no tint, and a value calculated from
      it has no mark.
- [x] A promoted property gets the number shown.
- [x] **Shots for the owner before the land stop**: the mark on a Card, a Card set, a Table cell and a
      Pool, each in light and in dark, at desktop and at phone width. One more Card has a stopped modifier,
      an applied one and a note. The narrow cards again under touch, and the sheet in forced colors: the
      triangle clears the label, sits where `info` sits and is told from it at normal size.
- [x] A Pool ceiling and a dropdown with only a stopped modifier draw no dotted rule.

**Renaming**

- [x] Conditions and amounts are rewritten; targets, notes, options, types, `Active.value`,
      `mod.Active`, `Active(…)` and a definition named Active are not.
- [x] A switch never set, a record with both keys, and a record with only a leftover new key each give
      the result in section 4.
- [x] Active to "Is raised" and back to Active: 12 with the switch on, no mark, the notes' first bytes,
      and a second notice that names and counts no modifier.
- [x] A field removed, added again under another key and renamed to Active: the same, with no modifier
      named.
- [x] A modifier reading only Raised is named where a component has that id, its value blank or not,
      and is not named where nothing has it. One reading both names is named in either case.
- [x] A cell of five parts with odd spacing differs only in the replaced names.
- [x] `count(spells, Active)` over this list is rewritten, and over a list with its own Active is not.
- [x] A text field sharing a component's id leaves the modifiers alone.
- [x] A snapshot's bytes are the same after a rename, an Undo and a Redo.
- [x] A value typed on an open sheet just before the rename is kept, and the sheet redraws.
- [x] The same renames through JSON Apply give the same note bytes, a chain made in two Applies included.
- [x] Each text in A is asserted.
- [x] Active to "Is raised" names each formula it stopped once: one, several, more than five, and where
      the sheet has a value called Active. It does so where no note changed. It names no key that moved,
      and no definition another list still answers.

**Layout places**

- [x] Each of the six is rewritten in one layout write, and one Undo restores the file's exact bytes.
- [x] A definition is left and named where Gear has the field, or the sheet has the name.
- [x] A place or definition reading only the new name is silent where nothing else answers to it, and
      named where the sheet does. A definition is also named where another list has that field.
- [x] A reset's `to` is rewritten where its `column` names a field, on a Record set and on a Stat block. It
      is left with no `column`, and on a Stat block's `uses`.
- [x] A formula on another component, a function, a record's maximum and a Table column are unchanged.

**Undo**

- [x] Undo after a clean rename restores every note's exact bytes.
- [x] A switch with no line at the rename, pressed since: after Undo the record holds `Active: yes`, the
      switch is on, armor class is 12, and nothing is marked or counted.
- [x] A value changed since goes back to the old key with the new value.
- [x] A record added since and one picked since go back, line and modifiers, and are not counted. So does
      every record of a note created since, and of one moved onto the layout since.
- [x] A modifier edited since that still reads Raised goes back, and is not counted.
- [x] **What stays, uncounted**, each in its own case: a record that held both keys; one that held only
      Raised, and a modifier added to it since; a modifier that read only Raised; one that read both; one
      that mentioned Raised and could not be read.
- [x] A record holding an Active line now is left and counted. A modifier with Active added since is left
      and named.
- [x] **In doubt, left and counted**, each in its own case: a record added beside a remembered one of the
      same name, and one removed; a remembered record renamed; a remembered modifier edited; two identical
      modifiers in a cell edited since, one of them remembered; a note unreadable at the rename.
- [x] The same two identical modifiers in a cell not edited since: exact bytes back.
- [x] With a remembered record still found, a record with a new name in that list goes back uncounted.
- [x] Undo of a rename to "Is raised": exact bytes, 12 with the switch on, no modifier named.
- [x] A text field sharing a name with a value on the sheet: the modifiers are unchanged by Undo.
- [x] Two renames undone in turn restore the first bytes, and a record added between them ends on Active.
- [x] Redo, then Undo, restores the bytes. A place in doubt at the first Undo is left, uncounted, by the
      second.
- [x] A note moved in the vault is followed. A deleted one and one now on another layout are not counted.
      A note whose section is gone is.
- [x] In JSON mode, Mod+Z and Apply gives the same note bytes and notice as Undo, for a switch pressed
      since and for a record that already held the key.
- [x] One Apply that renames two fields, one of them the modifier field itself, and going back from it
      restores every note's exact bytes.
- [x] The notice's Undo and the pane's Undo do the same, and the button refuses after another edit.
- [x] One note of three that cannot be saved: the other two are changed, that one keeps its bytes, and the
      notice counts it. Tested for a rename, an Undo, a Redo and a JSON Apply. An Undo after the rename
      leaves and counts whatever that note holds under Raised.
- [x] Each text in B is asserted.
- [x] The notices of an Undo and a Redo stay `UNDO_TIMEOUT`, the refusals included.

**The editor**

- [x] `list-fields.test.ts`: each question in C appears with its button before anything is written,
      Cancel changes nothing, and an ordinary rename does not ask.
- [x] Each notice in D, including the one for unreadable notes only. No reader and no unreadable note
      gives none.
- [x] `switch-change.test.ts` runs every row of section 8's table through the real sheet, and
      a notice appears exactly where a result moved. Toggle to number says nothing for a plain
      `when Active`, and gives the notice for `Active == true`.
- [x] A ticked field made a toggle again gives no question and no notice.
- [x] JSON mode gives the texts in E, each for `UNDO_TIMEOUT`. A label renamed alone keeps the app's time.

**In the app** (needs the owner's permission to run, because it takes the test vault's window)

- [x] `npm run vault:check -- field-change-conditions` passes, and every file is put back
      byte-identical. *Run on 2026-12-28: 4 of 4.*

**The vault fixture.** Only in the throwaway vault, built from this recipe:

- `Sheetsmith layouts/Field changes.sheetsmith`: the Emberfall example layout
  (`src/test/compendium-example.ts`) with its name changed and no `compendium`. Spells gains a
  toggle keyed `Charged`, not ticked, and **Group by** set to `Level`.
- `Characters/Mira of the lanterns.md`: Might 3. Spells holds **Lantern ward** (`Active: yes`,
  `Charged: yes`, `Modifiers: armor_class += 2 as ward when Active; armor_class += 1 when Charged`),
  **Haste** (no Active line, `Modifiers: armor_class += 1 when Active && Raised`), **Blink** (no Active
  line, `Modifiers: armor_class += 2 when Active`) and **Shield** (`Active: no` and `Raised: yes`,
  `Modifiers: armor_class += 4 when Active`).
- `Characters/Bran of the lanterns.md`: one record, **Lantern ward**, `Active: no`, the first modifier
  only.
- **What to press**, with Mira's sheet open beside the editor. Armor class reads 13.
  1. Rename Active to Raised. The notice counts two notes and names "Haste in Mira". Press **Undo** in it.
     Both files match their first bytes.
  2. Rename it again. On the sheet, turn Raised on for Blink, then add a spell called Ember lash and turn
     Raised on for it. Press Undo in the editor. Both switches are still on, both records hold
     `Active: yes`, Armor class reads 15 with no mark, and Shield still holds both lines.
  3. Rename `Level` to `Rank`, and Spells stays grouped.
  4. Remove **Charged**. The notice names Mira, and Armor class reads 14 and draws the mark. Open it by
     mouse, by Enter and by touch emulation.

## Commit boundaries

1. `feat: Read no and false as off in a modifier's condition`. The shared spellings, the condition
   reader, the picker and form asking it, and the switch table.
2. `feat: Stop a modifier whose condition is at fault, and mark the value`. The fault rule, the
   stopped lines, the mark on every surface, styles and shots.
3. `feat: Rename a field in the modifiers that read it, and undo it in the notes`. The migration,
   Undo as the rename in reverse with what it remembers, Redo, JSON mode, and the notices in A and B.
4. `feat: Rename a field in the six layout places that name it`. Alone, as the owner asked.
5. `feat: Say what removing or retyping a field does to modifiers`. The texts in C, D and E.
6. `test: Check field changes in the vault`.
7. `docs: Record field changes and the modifiers that read them`. The edits below, the user guide's
   included.

## Docs edits `/land-it` writes

- **SPEC §5**, after "One unreadable amount makes the whole slot publish nothing":

  > **A condition at fault stops its own modifier and nothing else.** At fault means it does not parse, names something neither the record nor the layout declares, or reads a field no condition can read. The value keeps its own number and carries a mark that opens the reason. A condition reading a declared value that is blank keeps `?`, and so does a circular one: that is the sheet asking for data (§13). **Values calculated from a marked one carry no mark of their own.** `no` and `false`, in any letter case, read as off in a modifier's condition, and only there (`docs/features/field-change-conditions.md`).

- **SPEC §10**, the rename bullet: a Record set or Stat block field's key also renames in the
  conditions and amounts of that list's own modifiers, and Undo runs the rename in reverse on the notes
  as they are, leaving what already held the new name and counting what it cannot tell. The notice names the modifiers it skipped, a second departure from "never which notes". "A name read
  inside a note's expression is reported and never migrated" gains this exception.
- **SPEC §13**: a `Resolved:` paragraph under "Which of a component's names §10's rename promise
  covers", and a pointer from the cold `?` entry.
- **`compendium.md`**: Q7's rule on what is left out (section 3), Q8's "Changing the switch field"
  table and texts replaced by a pointer here, and the "In a separate run" item removed.
- **`component-rename-migration.md`**: the two statements that Undo leaves migrated notes alone gain
  this exception.
- **`record-set-groups.md`, `free-text-group-key.md`**: carrying a key rename into Group by is no longer
  declined, with the reason in section 5. **`sorted-entries.md`** stops citing it as precedent and
  keeps its own reason.
- **`docs/UI.md` §9**: done with the build at the land stop. The note mark row, the dropdown's door and
  "Which glyph" have `alert-triangle` for a value with a stopped modifier, and the ceiling's row says its
  rule means moved. So do `docs/SPEC.md` §4.2 and `pool-ceiling-modifier-door.md`.
- **`docs/PATTERNS.md` §2**, the tree: `field-rename-notice.ts` (what a field rename and its Undo say) goes after
  `component-rename-migration.ts`, and `field-readers.ts` (the modifiers in the notes on a layout that
  read one field of a list) after `layout-note-parts.ts`, which becomes "the walk the three report-only
  readers below share". That module's own header says two as well, and is corrected with it.
- **`docs/PATTERNS.md` §10**, the shared-vocabulary paragraph: which spellings of a flag a note may hold,
  and what one is written as, are now `parse/flag-spelling.ts`'s. `components/stored-flag.ts` holds what a
  stored flag means and writes.
- **`docs/BACKLOG.md` § Patterns**, one row:

  | Gap | Where | Fix | Waiting on |
  | --- | --- | --- | --- |
  | A field rename leaves the formulas and functions that read the list on the old name | `editor/list-fields.ts` key commit; formulas elsewhere on the sheet, `functions[]`, other lists' modifiers: `count(spells, Active)` | Rewrite the name inside `sum()` and `count()` calls that walk the list, through `componentReferences`, in the rename's own write. A function body's parameters shadow the name. Left out of `docs/features/field-change-conditions.md` by the owner, with record maximums and Table columns. | an author renaming a field a total reads |

- **`site/guide/compendium.md`**, the paragraph starting "Keep the field that turns picked modifiers on
  once characters use it" becomes the one below. It is the only place the page says it, so nothing is
  added to the "while on" bullet.

  > **You can rename the field that turns picked modifiers on.** Use only letters, digits and underscores, and the new name is carried into the modifiers of every character on the layout. Removing the field, or making it text, stops those modifiers. Each value they changed then shows its own number and a mark that says why. Some other changes of type alter what counts as on. The layout editor asks before it removes this field or changes its type.

- **`site/components/record-set.md`**, "The keys are the note's": "Renaming a field's key in the layout
  editor moves that entry in every record of every note on the layout." becomes:

  > Renaming a field's key in the layout editor moves that entry in every record of every note on the layout, and changes the name in those records' own modifiers.

- **`site/guide/formulas.md`**, the paragraph starting "`mod.level` is 0 because nothing pushes at Level".
  It says a misspelled name fails, which is no longer the whole of it for a modifier's condition. Added
  at its end:

  > In a modifier's condition, a misspelled name stops that modifier and nothing else: the value keeps its own number and shows a mark that says why.

- **`README.md`**, the JSON editing paragraph: "a renamed label is carried into your character notes as
  the layout editor carries it" becomes:

  > a renamed label or field is carried into your character notes as the layout editor carries it

  Every other line of `site/` and `README.md` on renaming, modifiers, `?` and unknown names was read and
  stays true.
- **`docs/WORKFLOW.md`**: tick this work's item.

## Deliberately not doing

- **Formulas elsewhere on the sheet, functions, record maximums and Table columns.** The owner's
  scope. A condition in another list that counts this one, `count(spells, Active)`, is among them, so
  it is marked after a rename.
- **Warning before a removal by searching the notes.** The switch asks without a search, and any other
  field is reported afterwards with Undo.
- **Changing what a condition reads when the sheet has a value of the same name.** The editor says it.
- **Marking values calculated from a marked one.**
- **A notice for a field that was text, or computed with no formula.** No condition could read it before,
  so its values were already marked.
- **A notice for a field that was a modifier field**, other than its removal and a change to text or
  computed. A condition reading a cell of modifiers has no use to protect.
- **Undo that survives closing the pane**, and Undo in the notes for labels, headings and other keys.
- **Recognizing a record by more than its name and place**, and saying in the notice what stayed because it
  already held the new name.
- **Saying in the notice which comparison or amount changed**, and how. The owner asked for one sentence.
- **Renaming an id or a definition in notes.** SPEC §10 stands.
- **Making `if()` or the language accept `no` and `false`.**
