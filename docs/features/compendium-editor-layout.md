# Compendium editor layout

Status: shipped on `release/0.15.0`, 2026-12-29, in two landings: the editor, then filling a layout's fields. The
owner's own checks are open (**Checked by the owner**)
Brief: rework the compendium editor's layout and wording before 0.15.0 ships and anyone learns the
current names. The owner tried it and could not tell which entries exist, or find where to add a kind
such as Species or Feats. This revises an approved spec, `docs/features/compendium-entry-editor.md`,
and names each section it replaces (**What this replaces**).

## What the owner decided

On 2026-12-28 the owner approved the full design, with these eight decisions, the test vault game (**The vault
fixture**) and `npm run docs:build` as a required check. The first three were the brief's questions. The others came
from checking it against the code.

1. **An entry replaces the table.** The kinds stay on the left. Going back returns to the same row, scroll, sort,
   search and filters. The cost: the arrow keys no longer walk the list with an entry open beside it.
2. **The names are those in **The names**, below.** Two needed a sentence beside them. A copy made with **Edit a
   copy** takes the original's place in the picker, which "copy" does not say. **Allow editing** is remembered by
   the plugin and changes no file.
3. **With no field marked "Offer as a filter", the table has Name and Book**, and one line says how to get columns.
   **With too many, it shows as many as fit**, in the kind's own order and never more than five. The rest go on a
   second line under the name, so no value is lost and nothing scrolls sideways.
4. **Hidden entries are "replaced", not "older versions".** A user's own copy also replaces an entry, and what it
   replaces is not older. The picker already said **Show replaced entries**.
5. **The shared plural rule is fixed** (**Plurals**). It added an "s" to any name, so the two kinds the owner looked
   for would have read "Speciess" and "Featss". The cost: words in the picker and on a sheet's Record set change too,
   as "2 abilitys" to "2 abilities".
6. **After an import, the left side moves to the game it went into**, a new one or one that was there. This reversed,
   on 2026-12-28, the owner's choice of 2026-12-27 to leave it on the old one. The left side now shows a game's kinds
   and counts, so beside "Imported 319 entries" it would have shown another game's numbers. It covered only a new game
   at first, and the same is true of any other.
7. **The rest of the old game's page is one page, Game settings**, opened from the `[...]` menu or by the **Books**
   line. It holds the game's name, its ownership, its books and **Deleted lately**.
8. **On a narrow tab the entries' back arrow is in the search row**, which stays in view: `[<] [Search spells]
   [Filter]`. The cost: the search box is about 50px narrower there.

**Nine smaller choices**, which the owner made the same day after seeing it built. Each is written where it applies:

1. A book in a homebrew folder has a read-only sentence of its own (**Read-only, said once**).
2. The line above the table names the sort where its heading is not there (**The table**).
3. **Save** with nothing to save is faded less (**A new entry, and Save**).
4. A kind with a field from a read-only game says **Fields are read-only** (**Read-only, said once**).
5. The search names the kind, as **Search spells** (**The table**).
6. The search row has a line under it (**The table**).
7. A game's or a book's file, and **Edit compendium**, clear an old search and old filters (**Ways in, and what each
   lands on**).
8. An import moves the left side to whichever game it went into (decision 6).
9. A new tab opens on the game used last (**Ways in, and what each lands on**).

**Two landings, the editor first** (**Two landings**). What belongs to the second is marked **[2]**.

## What it looks like

A wide tab, with a game open:

```
[Emberfall v]  [...] | Spells                       [Edit fields] [New spell]
                     | [Search spells                         ]  [Filter]
                     |-------------------------------------------------------
Kinds                | 4 spells · 3 replaced hidden  [Show]
> Spells          4  |-------------------------------------------------------
  Knacks          3  | Name ^         Level  Casting time  Paths      Book
  + Add kind         | Cinder lash    0      1 action      Ash        Core rules, revised
                     | Lantern ward   1      1 reaction    Ash, Tide  Core rules, revised
Books             3  | Tide step      2      1 action      Tide       Core rules, revised
Unsaved           1  | Tide step, the long way
                     |   Not saved    2      1 action      Tide       My table
```

The same tab with an entry open. The left side does not change:

```
[Emberfall v]  [...] | < Spells
                     | Cinder lash                         [Discard] [Save]
Kinds                | Read-only  [Edit a copy] [Allow editing]
> Spells          4  | ...
```

A narrow tab or a phone shows one of three screens: the kinds, then a kind's entries, then an entry.

```
 kinds               entries                         entry
+----------------+  +----------------------------+  +-------------------------+
| [Emberfall v]  |  | Spells                     |  | <  Lantern ward  [Save] |
| [...]          |  | [Edit fields][New spell]   |  | Saved in ...  [Discard] |
| Kinds          |  | [<][Search spells][Filter] |  | Name                    |
|  Spells      4 |  | 4 spells, by Level · 3     |  | [Lantern ward         ] |
|  Knacks      3 |  | replaced hidden  [Show]    |  | Level                   |
|  + Add kind    |  | Cinder lash                |  | [1                    ] |
| Books        3 |  |  Level 0 · 1 action ·      |  | ...                     |
| Unsaved      1 |  |  Ash · Core rules, ...     |  | Saves to ...            |
+----------------+  +----------------------------+  +-------------------------+
```

The search row, with its back arrow, and an entry's head stay in view as the rest scrolls.

Three things differ from the picture the owner was shown:

- **The line about hidden entries is above the table, not below it.** A kind with 342 entries shows 100 at a
  time, and nobody would see a line under the hundredth.
- **Knacks is 3 and the table has a fourth spell.** That is what the example files hold.
- **Books opens on the right**, not in place. A book's row holds its files, a switch and sometimes **Update
  from a file**, which do not fit a column 200 to 260px wide.

## Model question

None of the open questions in `docs/SPEC.md` §13. The editor's part changes what is drawn and said, not what
is stored. The layout's part writes a key a layout file already has, `from` on a field, by the same path as
choosing it by hand. The component contract does not grow, nothing new is published to formulas, no note is
read or written, and every hard constraint in `CLAUDE.md` holds as before.

## What it does

The compendium editor always shows a game's kinds, how many entries each has, and **Add kind**. A kind's
entries are a table with the columns its author marked "Offer as a filter". What is hidden, unsaved or
read-only is said once, where it applies. **[2]** In the layout editor, choosing a kind fills the fields whose
names match and says which it left.

## Smallest version

Not chosen. Kept for the record.

Keep the list and the page side by side. Replace the **Kind** menu with a list of kinds, their counts and
**Add kind**. Show the filter fields' values on each row's second line, as the picker does. Count the hidden
replaced entries, and say who a page belongs to once. **It gives up** the table and sorting, the new names,
the shorter left column, the new entry's order, the next steps after saving a kind, and all of the layout's
part.

## Design

### The names

| Before | Now | Where |
| --- | --- | --- |
| **Make my version** | **Edit a copy** | A read-only entry, the page after an import |
| **Open my version** | **Open my copy** | A read-only entry that already has one |
| **This book is mine**, **This game is mine**, **Mine** | **Allow editing** | An entry, a kind, **Game settings**, a refusal |
| `This book is mine: My table…` in a menu | `Allow editing My table…` | The menu behind **Change** |
| `Mark Core rules as yours? …` with **Mark as mine** | `Allow editing Core rules? …` with **Allow editing** | The confirmation. The rest of its text and **Cancel** stay |
| `… is not marked as yours, so it is not changed.` | **Read-only** and one sentence. In a refused save, `Core rules is read-only, so it is not changed.` | Each page, once |
| **Yours** on a row | Nothing | The table names the book, and **Game settings** says which are read-only |
| The **Kind** menu | The **Kinds** list | The left side |
| `Emberfall: kinds and books` | **Game settings**, and **Books** | `[...]`, and the left side |
| **Not saved**, as a heading | **Unsaved** | The left side. A row still says **Not saved** |
| **Add to**, and `Will be saved in …` | `Saves to My table` with **Change** | The end of a form |
| **Back to the list** | **Back to spells**, or **Back to kinds** | An entry, or the entries on a narrow tab |

**Show replaced entries**, **New game**, **Import**, **Add kind**, **Edit compendium** and **Edit this kind**
stay as they are.

### The left side

From top to bottom:

- **The game menu**, and a `[...]` button named "More options for Emberfall". It opens Obsidian's own menu, as
  a row of the layout editor's tree does: **New game**, **Import**, a line, **Game settings**, and **Deleted
  lately** where something was deleted. The last two open one page, the second at that heading. So
  `compendium-game-bar.ts` joins the files that may import `Menu` (`src/components/isolation.test.ts`), for the
  reason the two there have: it is a list of commands, with nothing to fill in.
- **Kinds**, one row each: the kind's name in the plural, and its count. The row of the open kind has
  `aria-current`, a fill and an edge, so forced colors keeps it. Its accessible name is `Spells, 4 entries`.
- **Add kind**, under them.
- **Books** and its count. It opens **Game settings** at its books.
- **Unsaved** and its count, absent at none. It opens in place and lists each text by name, as today.
- **Problems** and its count, absent at none. It opens in place, with today's sentences.

**Add kind is always in sight.** Only the list of kinds scrolls when it is too tall. What is above and below it
stays. About 13 kinds fit a column 618px high. Where fewer than three would fit, as with very large text, the
whole side scrolls instead.

**What a count counts.** A kind's count is its saved entries that nothing replaces, in the whole game. The
search, the filters and **Show** never change it. Unsaved entries are counted under **Unsaved** and not here.
An entry the files hold and the reader leaves out is under **Problems**. **Books** counts every book, read-only
ones too.

**An unsaved new game is in the game menu**, as `Salt road (not saved)`, and no longer under every game's
unsaved text. Choosing it opens its form, with nothing under the menu until it is saved. Discarding it returns
to the game that was open before. Where the folder holds no game there is no menu, so it is listed in the empty
tab, as today. An unsaved change to the *name* of a game that exists is under that game's **Unsaved**.

**Text that could not be read back** keeps its sentence, `1 unsaved text could not be read. …`, always in sight
under the **Unsaved** line.

### The table

**It is a real `<table>`**, named for the kind, with a header cell for each column. The name is the row's
header and holds the one button of the row. A press anywhere on the row opens it.

- **Columns:** Name, then the kind's fields marked "Offer as a filter" in the kind's order, then Book.
- **How many fit** goes by the table's own width, in container queries. Name and Book show from 440px with one
  field, and each further 110px shows one more, up to five. Below 440px only Name is a column.
- **What has no column goes on a second line under the name**, as in the picker: `Level 1 · 1 reaction`. Each
  value is in both places and one is `display: none`, so a screen reader hears it once.
- **A row also says** **Not saved** where text is waiting for it, and **Replaced** where it is.
- **A value is shown as the picker shows it**, but in the file's own words, since no layout is involved: a list
  joined with commas, and **Yes** or **No** in a column. A missing value is an empty cell.
- **100 rows at a time**, as now, with `Showing 100 of 342` and **Show 100 more** under them.

**Sorting.** Each heading is a button. The first press sorts upward and the next downward. It starts by name.
The sorted heading has an arrow and `aria-sort`, and the live region says `Sorted by Level, highest first.`
Numbers go by size, text as the sheet's own sort does (`parse/entry-order.ts`), No before Yes, and an entry
with no value goes last both ways. Ties go by name, then book. Each kind keeps its sort while the tab is open.
**Filter** also holds a **Sort by** menu, which is how a narrow table sorts by a field that has no heading.

**Where that heading is not there, the line above the table names the sort**, after its count: `400 creatures, by
Level`, and downward `400 creatures, by Level, highest first`, in the words of the live region. It goes by the widths
that move a column under the name, so it is there on a phone, and at every width for a sixth field. By name it says
nothing, since that heading is always there. The live region and `aria-sort` say the sort already, so the line's own
live region leaves it out.

**This is not the sheet's sort.** `docs/features/sorted-entries.md` put off sorting by headings, because a
Record set has none and a second key had no touch route. Here there is always a table and one key.

**Search and Filter.** **Filter** opens a row of menus under the search: **Book**, one for each filter field as
in the picker, **Sort by**, and **Show replaced entries**. Closed with something set, it reads `Filter (2)`.
Another kind clears the field menus and keeps the search and the book, as today.

**The search names the kind**, `Search spells`, in the box and as its accessible name, by the shared plural rule. The
picker's stays `Search by name`: it is of one kind, which its button names.

**The search row stays in view while the table scrolls**, on every width, with a line under it as the head of a page
has, so that the rows go under an edge. On a narrow tab it starts with the back
arrow, a button named **Back to kinds** and 44px on a coarse pointer. A wide tab shows no arrow there, since the kinds
are beside it. The row is drawn for a kind with no entries too, so the arrow is always there.

**The line above the table** says what is shown:

| Case | It says |
| --- | --- |
| Nothing set | `4 spells`, and `3 replaced hidden` with **Show** |
| A search or a filter | `1 of 4 spells match`, with **Clear filters** |
| Sorted by what has no heading at this width | The count, then `, by Level` or `, by Level, highest first` |
| Replaced ones shown | `7 spells, 3 of them replaced`, with **Hide replaced** |
| No field is a filter, and the user may change one | Also `To add columns, turn on "Offer as a filter" for a field.` with **Edit fields** |

The hidden ones it counts are those the search and the filters would otherwise show. **Show** is the same
setting as **Show replaced entries**. A live region says the line after a change.

**Edit fields** opens the kind's page, and is there for a read-only game too, since a field can be added to
any kind. **New spell** starts an entry, with the searched name where nothing had it.

### Every state

| State | What it shows |
| --- | --- |
| No game | Today's text, **New game**, **Import**, unsaved new games and what could not be read. No left side |
| The game's folder is gone | Today's sentence. Unsaved text of it is still listed |
| A game with no kinds | On the right, or on a narrow tab's kinds screen, `Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.` with **Add kind**. On a wide tab **Add kind** is on the left too |
| A kind with no entries | `Emberfall has no spells yet.` with **Write the first spell** and **Edit fields** |
| A book with none of the kind | `Homebrew has no spells yet.` with **New spell** and **Clear filters** |
| Only replaced entries are left | `All 3 spells in Core rules are replaced by other entries.` with **Show replaced entries** and **New spell**. Of one: `The only spell in Core rules is replaced by another entry.` With a search, or a filter other than **Book**: `3 spells match, and all are replaced.` |
| Nothing matches | `No spells match.` with **Clear filters** and **New spell** |
| Any of these four, where the game has problems | Also `Something may be missing. See Problems.` On a narrow tab that list is a screen away |
| The files cannot be read at all | Today's sentence and reason |

### Ways in, and what each lands on

| From | Lands on |
| --- | --- |
| The command | The tab that is open, as it is. A new one opens the game used last, on its first kind. A narrow tab shows the kinds |
| A game's own file in the explorer | The same, for that game. *Was the game's page* |
| A book's file | Its game, the first kind the book has entries of, with **Book** set and **Filter** open so it is seen. A narrow tab shows the entries |
| A book's file with no entries | The game's first kind, with **Book** set, saying the book has none. *Was the game's page* |
| A file that is not used | Today's page with its reason, beside its game's left side |
| The picker, **Open in compendium editor** | The entry. Back leads to its kind with no filters, on its row |
| The picker, **Write a new spell** | A new entry with the searched name |
| The layout editor, **Edit compendium** | The game on its first kind. *Was the game's page* |
| The layout editor, **Edit this kind** and **New game** | The kind's page, and the new game's form, as now |

**A game's file, a book's file and Edit compendium clear an old search and old filters**, so nothing set for something
else keeps an entry out. A book's file then sets **Book**. **Show** and each kind's sort stay as they are, and so do
all of them on every other way in but an entry's, which clears them for its row.

**The game used last** is kept on the device, by its id. It is the one something was last done in: a kind, an entry or
a page opened, a file selected, a game chosen, made or imported into. A tab that only comes back after a restart
counts for nothing until then. A tab with a game of its own opens that one, and so does a way in that names one. Where
the kept one is gone, or none was kept, the first is opened. A game that is not saved is never kept. Of two folders
with one id, the original opens, as for the tab's own state (`docs/features/compendium-file-type.md`, **Q7**).

**Back to Aramil** stays above everything while the tab was opened from a sheet. Selecting a file in the
explorer still leaves focus there.

**After a restart** the tab restores its game, page, kind and book, as now, and on a narrow tab whether the
entries or the kinds were showing. The search, the other filters, the sort, the scroll and what was open start
over. Unsaved text comes back as now.

### Going back, and where focus goes

- **Opening an entry moves focus to its title**, on every width.
- **Choosing a kind** keeps focus on its row on a wide tab. On a narrow one it moves to the heading over the
  entries, and **Back to kinds** in the search row returns it to the kind's row.
- **Back** is by place, not history. An entry and a kind's page lead to the kind's table. Everything else leads
  to the kinds on a narrow tab and to the table on a wide one. In a game with no kinds it leads to that game's
  empty state, and is named **Back to Emberfall**.
- **It returns to the same row, scroll, sort, search, filters and number of rows**, with focus on the row. If
  the row is gone, focus goes to the one that took its place, or else to the search. The scroll is saved and
  put back, since a hidden element loses it.
- **After an entry is deleted**, the table returns by the same rule, and the notice has **Undo**, which opens
  the entry again.
- **Discard** on something saved keeps the page and shows the saved text, with focus on the title. On something
  new it goes back, with focus on **New spell** or **Add kind**. **Undo** in the notice opens the form again.
- **A question or a refusal** is still brought into view above the form and focused.
- **After a new game is saved** it opens with no kinds, and focus on **Add kind**.
- **When an import finishes**, the left side moves to the game it went into, where that is not the one there. The page
  after the import, its **Undo** and the focus stay as they are. One that failed, was canceled or is not finished moves
  nothing.

**Keyboard.** The order is the left side, then the right, as drawn. Over the table that is **Edit fields**, **New
spell**, the back arrow on a narrow tab, the search, **Filter**, then the line above the table and the headings. Down
from the search goes to the first row, the arrows move between rows, and Up from the first returns to the search.
Enter opens. Headings are ordinary tab stops. Nothing needs hovering or dragging, and what stays at the top never
covers focus.

**Touch.** Rows, headings, menus and buttons are at least 44px high on a coarse pointer.

### Read-only, said once

A page whose book or game may not be edited has one block under its title: the label **Read-only**, one
sentence and the buttons. A kind whose fields are all the user's own has none, new or saved: what it says instead is
at its end (**A kind's page**).

- **An entry:** `Core rules is not changed here, since a newer copy of it would replace what you wrote. Your own
  copy is offered in its place when you pick.` with **Edit a copy** and **Allow editing**.
- **An entry of a book in a homebrew folder**, which nobody sends a newer copy of where it is the user's own: `Allow
  editing if My table is your book. If it is not, your own copy of this entry is offered in its place when you pick.`
  with **Allow editing** first, as that folder already had it.
- **A kind with a field that is locked:** `Fields from Emberfall cannot be changed here. What you add is saved in a book of yours.` with
  **Allow editing**. Its label is **Fields are read-only**, since an entry can still be added to it.
- **Game settings:** the same for the name, and a book's row says **Read-only** beside its own **Allow
  editing** switch. Turning the switch off writes no file.
- **A file of the user's own that cannot be written** keeps its reason and has no label, since allowing it would
  not help.

### A kind's page

- **Fields that cannot be changed are one box for each source**, with where they come from said once and a line
  for each field: `Level · Number · Offered as a filter`. This settles the first backlog row, which measured
  516px against about 190px.
- **Fields of another file of the user's** are a box too: `From my-table.sheetbook. To change these, choose that
  file at the end of this page.`
- **A removal that is not saved is named under the title**, `Removed once you save: Mishap.`, for as long as it
  waits. **Keep it** stays on the field's row. This settles the second row.
- **Where it saves is said once.** A saved kind says so in its head, and the `Will be saved in …` line is gone. Once
  something is typed the head says that instead, so `Saves to …` is at the foot for as long as it is not saved.
  A kind the user has no part of yet has it from the start, with **Change**, since that is where a first field goes.
- **A kind that is all the user's own has no block under its title in a read-only game**, whether it is new or saved,
  since its name and its fields can be changed. What the game stands in the way of is where it saves, so `Emberfall
  cannot be changed here. What you add is saved in a book of yours.` and **Allow editing** are at the end, under
  `Saves to …` where that is shown and above **Delete**.
- **Under Fields:** `A field offered as a filter is also a column in the table of entries.`
- **A saved kind with no entries offers the next step**, above its fields: **Write the first spell**, and
  **Use it in a layout** with `To pick spells on a sheet, choose Emberfall under Compendium in the layout editor.
  Then choose Spell under "Pick from compendium" on a Record set.` The button opens the layout editor as its
  command does, and changes no layout.

### A new entry, and Save

- **The order is the name, the kind's fields, Modifiers, then where it saves:** `Saves to My table
  (homebrew/my-table.sheetbook)` with **Change**. **Change** opens today's **Book** menu there, with the new
  book's name. For a user with no book it reads `Saves to a new book, Homebrew (…)`. A refusal about the book
  opens it, and focus is on the refusal above the form, as for any other. A new book's name that cannot be used is
  no refusal: its box is opened and has the focus, as any field with an error.
- **A new kind and an added field** end the same way. In the user's own game there is one place, so there is no
  **Change**.
- **Save is muted while there is nothing to save:** a saved thing with no change, and a new one with nothing
  typed. A copy, a name carried from the search, and a converted value are something to save. It uses
  `aria-disabled` and not `disabled`, so a save does not drop the focus. It is at 0.7 opacity, as the app fades such a
  button, with its label at 2.28:1 in the light theme and 3.41:1 in the dark one, against 3.43:1 and 4.26:1 for an
  active one. Pressing it does what it does now: the fields are checked first, so on something new it marks the missing
  name and goes to it. On something saved with nothing wrong it says `Nothing has changed, so there is nothing to save.`
  in the head, in the state's place.
- **The head of a form has two lines on a narrow tab:** a 44px back arrow, the title and **Save**, then the
  state and **Discard**. By arithmetic the title keeps about 220px at 380, and the way back never scrolls off.
  This settles the third backlog row, and the owner's check on a real phone confirms it.
- **Every page has that sticky head, with the way back in it**, not only a form. The table is not a page, and its way
  back is in the search row. Today the way back is one button outside the pages, and four have no head: a read-only
  entry, a file that is not used, the page after an import, and a page that is only a sentence. Theirs holds the arrow
  and the title, or the arrow alone over a sentence, which still takes the focus. Their other buttons stay in the page.
  A redraw keeps focus on the way back.
- **"Narrow" is no longer read off that button**, which now shows on a wide tab too. The 720px container query sets
  a custom property on the editor, `--sheetsmith-compendium-wide`, and `narrow` is that property being unset. The
  button holds its words for both widths, and the same query shows one, so resizing needs no redraw.
- **The import page shares this head**, so its back arrow and **Cancel** move with it. Its steps, words and
  buttons stay.

### Game settings

The old game's page without its kinds: the name, whether the game may be edited, the books, and **Deleted
lately**. A book's row also says what it holds: `3 spells, all replaced · 2 knacks`, or `No entries yet`. It keeps
its files, `From emberfall-spells.json` and **Update from a file**.

### Plurals

`pluralInSentence` gains three rules, by the end of the word: `ss`, `x`, `z`, `ch` and `sh` add "es", any other
"s" adds nothing, and a consonant and "y" becomes "ies". So Species, Feats, Classes, Abilities, Spells and NPCs.
It is English only, as before. A kind named "Feats" still reads **New feats** for one entry, so the name's field
on a kind's page gains `Name one of them, such as Spell or Feat.`

### [2] The layout: choosing a kind fills the fields

When a kind is chosen under **Pick from compendium**, each field of the list whose **Filled from** is empty is
filled where a field of the kind has the same name and a type that fits.

- **The same name** means equal by the rule that makes ids (`idFromName`): letter case, spaces and punctuation
  do not count, so "Casting time", `casting_time` and `casting-time` are one. The names shown are compared
  first, then either side's key or id. Each field is used once, and one already filling something is not used
  again.
- **The types that fit** follow the conversion a pick already uses (`docs/features/compendium.md`, **Q3**). A single
  value can still fail, such as a level past the last one, and the picker says so, as now:

| The list's field | Takes |
| --- | --- |
| Text | Text, number, yes or no, list |
| Number | Number |
| Number whose maximum each record sets | Number, text (a maximum may be a formula) |
| Level | Number, text |
| Toggle | Yes or no |
| Computed, Modifiers | Nothing, and it is never named as unfilled |

  Text into any other number, or into a toggle, converts for some entries only, so it is said and not filled. Long
  text goes into the record's text, as now.
- **What is already set is never changed**, even where it names a field the new kind lacks. That keeps today's
  sentence, `Spell has no field called "x", so …`. Choosing **None** keeps every **Filled from** too.
- **It is one change.** The kind and what it filled are written together, so one **Undo layout edit** takes both
  back.
- **Only choosing a kind does it.** A field added later is not filled by itself, and the line under the menu says
  that it can be. For a layout that names its kind already, choose **None** and then the kind again.

**What was not matched is listed under the menu**, worked out from the layout as it is, so it stays until it is
no longer true: `Not filled: Prepared. Spell also has Paths, which no field here takes.` A name that matched
with a type that does not adds its reason: `Range is not filled, since Spell holds text there and this field is
a number.` It is muted text and not an error, since a list may leave fields out on purpose, and is a
`role="status"` line like the reports beside it. The menu is described by it, so it is heard with the menu.

**A finished list shows no line at all**, which the owner decided on 2026-12-29 after seeing it built. So three
things are not left over:

- **The toggle with "Turns picked modifiers on" ticked** is not named as not filled, since the player turns it on.
  Any other empty toggle is. Where the kind has a field of its name it is filled like any other, or its reason is
  given where the type does not fit.
- **A field of the kind that "Text of a picked record" names** is not in "also has". The line follows that text as it
  is edited. A list field whose type does not fit is still explained, even where the text names `{range}`.
- **A field that choosing the kind again would fill**, such as one added later, has a sentence of its own: `Level can
  be filled from Spell, under "Filled from".` It is on neither side of the other line.

A kind chosen by mistake keeps what it filled, and nothing is said where every field matched.

## What this replaces

In `docs/features/compendium-entry-editor.md`. **Rules about what is written stay in force everywhere.**

| Section | What is replaced |
| --- | --- |
| **Q1** | The names, the sentence and the confirmation's words, and **Yours** on a row. The rule, and which button leads, stay |
| **Whose `system.json` it is** | Its words, where **Add to** sits, and the sentence on every locked field |
| **Q3** | What the command, a new tab and the layout editor land on |
| **The editor** | The picture, the list, the form's order, the game's page, the narrow tab, focus after opening, and the table of empty states. Field controls and what the head says stay |
| **Q5** | Where the **Book** menu and the file's name are. Which file is chosen stays |
| **Q8** | The button's name where a mark was taken back |
| **Q9** | Where unsaved text is listed. What survives stays |
| **Q10** | The way to **Deleted lately** |
| **Modules** | `compendium-entry-list.ts` |
| **Checked by the owner**, **The vault fixture** | The names and steps, as below |

In `docs/features/compendium-file-type.md`, **Q2**: the first two rows of the table. In
`docs/features/compendium-import.md`: the names, and which game the left side shows after an import.

## Where the wording changes

- **Source:** `src/en.ts`, `compendium-own.ts`, and in `src/editor/`: `compendium-editor.ts`, `-entry-list`,
  `-entry-form`, `-entry-page`, `-game-form`, `-kind-form`, `-book-field`, `-page`, `-import-page`,
  `-import-said`. Their tests, and those of `compendium-writer.ts`, `compendium-kind-writer.ts` and the tab's view.
- **The harness:** `harness/compendium-editor-pane.ts` presses **Back to the list** and the game's row by name.
- **The import page:** `It is marked as yours.` becomes `You allowed editing it.`, `since Emberfall is not marked
  as yours` becomes `since Emberfall is read-only`, and `select Make my version` becomes `select Edit a copy`.
- **The picker:** only its plurals.
- **The site:** `site/guide/compendium.md` (starting a game, changing an imported entry, updating, writing an
  entry, saying a book is yours, deleting, leaving without saving, homebrew, use in a layout), and
  `site/guide/guide.test.ts`, which holds the names.
- **The README:** nothing. It uses none of these words.
- **The vault scripts:** `compendium-editor-drive.mjs`, which finds rows, the **Kind** menu and the game's row,
  and the checks for `compendium-entry-editor`, `compendium-file-type`, `compendium-import`, `compendium`
  **and `safe-entry-text`**, which the brief does not name and which opens entries through the same helpers. A
  native menu cannot be pressed from a script, so `[...]` needs what `explorer-drive.mjs` already does for one.

## Config fields

No component gains a field. **[2]** One description gains a consequence:

| Key | Kind | Label | Description |
| --- | --- | --- | --- |
| `compendiumKind` | compendium-kind | Pick from compendium | Today's text, then: `Choosing one also fills each empty "Filled from" whose name and type match.` |

## Data and file model

- **Compendium files, notes and the plugin's settings:** no change. `ownBooks` and `ownGames` keep their names.
- **The device** keeps one more key, `sheetsmith-compendium-last-game`, with the id of the game used last. It is beside
  the book saved to last, is never synced, and nothing but which game a new tab opens on depends on it.
- **The tab's saved state** gains one optional key, for the screen a narrow tab was on. An older state opens as
  before.
- **[2] A layout** gains `from` on a field when a kind is chosen, and nothing when it is opened.

## Modules

| Module | Job |
| --- | --- |
| `src/compendium-values.ts` | New. What an entry's filter fields say, for a row, a menu and a sort. Taken from the picker, which uses it too. Gets a line in `docs/PATTERNS.md` §2 |
| `src/editor/compendium-game-bar.ts` | New. The game menu and `[...]`. The third file that may import Obsidian's `Menu` |
| `src/editor/compendium-kinds.ts` | New. The kinds, their counts, **Add kind**, and the lines under them |
| `src/editor/compendium-unsaved.ts` | New. The unsaved rows, taken from the list |
| `src/editor/compendium-entry-table.ts` | New. The search, the filters, the line above and the table, with a narrow tab's back arrow in the search row. Replaces `compendium-entry-list.ts` |
| `src/editor/compendium-read-only.ts` | New. The label, its sentence and its buttons |
| `src/editor/compendium-kind-next.ts` | New. What a saved kind with no entries offers |
| `src/editor/compendium-book-field.ts` | Also the `Saves to` line in front of the menu |
| `src/editor/compendium-page-head.ts` | New. The sticky head of every page: the way back and the title. It tells the editor what sticks, so focus stays clear of it |
| `src/editor/compendium-form-frame.ts`, `-form-answers.ts` | Draws that head, and adds the state, **Discard** and **Save**, also with nothing to save |
| `src/editor/compendium-entry-page.ts`, `-file-page.ts`, `-import-done.ts` | Draw that head in place of a bare title. `compendium-import-page.ts` stops clearing what sticks after an import |
| `src/editor/compendium-message-page.ts` | New. The page that is only a sentence, moved out of `compendium-editor.ts`, with that head |
| `src/editor/compendium-editor.ts` | Which of the three is shown, where the way back leads, whether the tab is narrow, the move to the game an import went into, and which game was used last |
| `src/ui/noun-in-sentence.ts` | The plural rule |
| `src/view/open-layout-editor.ts` | New. `openLayoutEditor`, moved, since the layout editor's view already imports the compendium editor's. The view passes it in, because `editor/` knows nothing of a leaf |
| `src/editor/compendium-match.ts` | New, landing 2. Which field fills which, and what was left. Imports nothing from `obsidian` |

`vault-check/compendium-editor-layout-fixture.mjs` and its test are new too (**The vault fixture**).

The sort uses `orderEntries` as it is. The left side reuses the editor's rows and the disclosure the problems
use.

## Two landings

**Landing 1 is the editor, in this run. Landing 2 is the layout, in a run of its own on this spec.** Both must land
before 0.15.0 is released, and `docs/WORKFLOW.md` stops the release without the second. They change different
screens, so either can be reviewed and undone alone. Landing 1 rewrites most of the editor's tests and five vault
checks. Landing 2 is one new module and one field. The names are what must not ship as they are, and they are all in
landing 1.

## Acceptance criteria

### Landing 1, held by tests

- [x] With a game open, every kind and its count is drawn, with **Add kind** after them, and no press is needed.
- [x] A count leaves out replaced and unsaved entries, and no search, filter or **Show** changes it.
- [x] The table's columns are the kind's filter fields in order, between Name and Book. With none, the line about
      columns shows only where the user may change a field.
- [x] A heading sorts up, then down, with `aria-sort` on it alone. Entries with no value are last both ways, and
      ties go by name, then book.
- [x] `3 replaced hidden` counts what the filters would otherwise show, and **Show** and **Show replaced entries**
      are one setting.
- [x] Core rules' file opens on Spell and says all 3 are replaced, with a button that shows them. **Game settings**
      says `3 spells, all replaced · 2 knacks`.
- [x] Each row of **Every state** and of **Ways in** has a test with its words or its landing place.
- [x] Opening an entry and going back restores the row, scroll, sort, search, filters and number of rows. With the
      row gone, focus is on the next one.
- [x] An unsaved new game is in the game menu and under no game's **Unsaved**. Every other unsaved text is listed by
      name whatever the filters say.
- [x] A read-only page says so once. Emberfall's Spell page says where its fields come from once, not seven times.
- [x] A new entry's first control after its name is the kind's first field, and the file is named at the end.
- [x] **Save** is `aria-disabled` in each case with nothing to save, and not for a copy, a searched name or a
      converted value. Focus stays on it after a save. Pressed on a new thing with nothing typed, it marks the name.
- [x] Every page has the way back in its head, the four that are no form included. Focus on it survives a redraw.
- [x] On a narrow tab the search row starts with a button named **Back to kinds**, for a kind with no entries too, and
      pressing it returns focus to the kind's row. On a wide tab it is not shown.
- [x] After an import into another game, new or there already, and after an update, the left side shows that game's kinds
      and counts with the import's page still open and focus on its title. A failed, canceled or unfinished import moves
      nothing.
- [x] A game's file, a book's file and **Edit compendium** leave the search and the filters empty but for a book file's
      **Book**, the table at its top, and **Show** and the sort as they were.
- [x] A tab with no game opens the one used last, after a restart too, and the first where that is gone. A restored tab
      and a way in that names a game open their own. Restoring keeps nothing, and neither does a game not saved yet.
- [x] The line above the table names the sort after its count, marked for the widths where that column is under the
      name, and never for Name. The stylesheet hides it by the queries that show the column.
- [x] The search is called `Search spells`, `Search species` and `Search NPCs`, by its placeholder and its accessible
      name alike.
- [x] An entry of a book in a homebrew folder says to allow editing if the book is the user's, and any other keeps its
      sentence. A kind with a field from a read-only game says **Fields are read-only**. One that is all the user's own
      has no block, before its first save and after it, and says at its end that the game cannot be changed.
- [x] A save refused for the place it was to go opens the menu behind **Change**, with focus on the reason, and choosing
      another place takes the reason away. A kind or a folder that is gone leaves the menu closed and the reason there.
- [x] `vault-check/compendium-editor-layout-fixture.test.mjs` reads **The vault fixture**'s files as the plugin does. It
      finds the counts in its table, no problems, every spell of Core rules replaced, 400 creatures of different
      names, and the same files on every run. The files the other fixtures build are unchanged.
- [x] A saved kind with no entries offers both next steps. **Use it in a layout** writes nothing.
- [x] A removal that comes back with a draft is named under the title.
- [x] Species, Feats, Classes, Abilities, Spells and NPCs read as written here, in the editor and the picker.
- [x] A kind with 400 entries draws 100 rows, and sorts and searches all 400.
- [x] No text a user reads holds "mine", "my version" or "marked as yours".
- [x] Every test about what a save writes, and about an unmarked book not being written, passes with no change to
      the bytes expected or to what is refused.

### Landing 1, held by the harness

- [x] Each state in light and dark at 1200 and at a phone's 380: kinds, table, only replaced, no entries, no kinds,
      filters open, unsaved open, an entry, a read-only entry, a kind, a read-only kind, **Game settings**.
- [x] A table at 480, 720, 1000 and 1400 never scrolls sideways, and each value shows once.
- [x] A kind with seven filter fields shows five columns and the rest under the name.
- [x] At 380 with text at 1.5, **Add kind** is in sight, and a long entry scrolled to its end still has its back
      arrow and **Save**. A long read-only entry, and a long page after an import, still have the back arrow.
- [x] At 380, with a table of 100 rows scrolled to its end, the search row's back arrow is in view and 44px each way.
- [x] Forced colors shows the open kind, the sorted heading, the focus, and **Problems** open.
- [x] At 380, a table sorted by Level, highest first, says so above its rows. At 1200 the heading does, and the line does
      not.
- [x] The search row has one line under it, with the menus closed and open, and at a scroll. What comes next is clear of
      it: 6px to the count, or 8px to the menus.
- [x] **Save** with nothing to save is told from an active one in both themes.
- [x] Twenty kinds scroll in their own list, with **Add kind** and **Unsaved** in sight.

### Landing 1, held by `npm run vault:check`

- [x] `compendium-entry-editor`, `compendium-file-type`, `compendium-import`, `compendium` and `safe-entry-text`
      pass, with the new names and ways.
- [x] On desktop with one unsaved text, the first entry starts within 200px of the top of the editor. The brief
      measured 428px.
- [x] By keyboard alone: choose a kind, sort by Level, open the second row, go back, and be on that row.
- [x] Screenshots of the table, an entry and a kind's page in the four theme combinations.

### Landing 1, tried by hand in the test vault

- [x] With **The vault fixture** built, each line of its **What to press** gives what it says. A script
      pressed the rows, at emulated widths.

### Landing 2, held by tests

- [x] A Record set with Level and Range, given a kind with Level and Range that fit, gets `from` on both in one
      write. One undo takes back the kind and both.
- [x] Each cell of the table of types, by name shown, by key, and with a name in other case and punctuation.
- [x] A `from` already set is never changed: on choosing, on choosing another kind, and on **None**.
- [x] What is unmatched is listed, with its reason where the type does not fit, and goes when it is filled by hand.
- [x] The documented Emberfall list is finished, and shows no line. Its ticked toggle and what its text names are not
      left over. Another empty toggle, and a type that does not fit, are still said.
- [x] Editing "Text of a picked record" changes the line at once.
- [x] A field added later is said to be one that can be filled, in one sentence, and is not named in the other line.
- [x] Opening a layout writes nothing.

### Landing 2, held by `npm run vault:check -- compendium`

- [x] Choose a kind on a list with matching fields, pick an entry, and the note holds both values.

Both landings: `npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass.

### Checked by the owner

These replace the words of the list of the same name in `docs/features/compendium-entry-editor.md`, which
`docs/WORKFLOW.md` makes a condition of 0.15.0. The files and the byte checks in it stay.

- [ ] The first three on a real phone, unchanged. The third also uses the back arrow to the entries.
- [ ] In Emberfall workshop, **allow editing** on each book in **Game settings**, then the two rank changes.
- [ ] On a real phone, say whether the two-line head, and the search row with its arrow, leave enough room over the
      keyboard.
- [ ] With a screen reader: hear a kind's count, sort by a heading, open an entry, make an error and save, each
      said once.

### The vault fixture

A game to try by hand, only in the throwaway vault. It is built by
`node vault-check/compendium-editor-layout-fixture.mjs` from this recipe, through `buildFixture` as the others are, so
it writes nothing over a file that is there and into no vault but the one `SHEETSMITH_TEST_VAULT` names. **It is a game
of its own**, so the other fixtures and the checks that read them stay as they are. Its name sorts after theirs, so it
is not the game the editor opens first until it was used last. It needs no layout and no character. Every name in it is invented.

In `Sheetsmith compendiums/Tidewater archive/`:

| File | Book | Holds |
| --- | --- | --- |
| `system.sheetbook` | | Id `tidewater-archive`, name "Tidewater archive", and the seven kinds below, in that order |
| `core-rules.sheetbook` | Core rules | 3 spells, 3 species, 4 feats, 3 rumors, 5 relics |
| `core-revised.sheetbook` | Core rules, revised | 4 spells, 3 of which replace Core rules' |
| `bestiary.sheetbook` | Bestiary | 400 creatures |
| `homebrew/my-table.sheetbook` | My table | 1 spell, which replaces one of Core rules, revised, and 1 rumor |
| `homebrew/blank-pages.sheetbook` | Blank pages | `"entries": []` |

| Kind | Fields offered as a filter | Other fields | Count | Replaced |
| --- | --- | --- | --- | --- |
| Spell | Level (number), Casting time (text), Paths (list) | Text | 4 | 4 |
| Species | Size (text), Speed (number), Traits (list) | Text | 3 | 0 |
| Feats | Tier (number), Needs (text) | Text | 4 | 0 |
| Rumor | None | Source (text), Text | 4 | 0 |
| Relic | Rank (number), Slot (text), Weight (number), Attuned (yes or no), Origin (text), Charges (number), Tags (list) | Text | 5 | 0 |
| Creature | Level (number), Habitat (text) | Text | 400 | 0 |
| Vow | Rank (number) | Text | 0 | 0 |

"Text" is long text, one sentence in each entry. An entry's id is its name by the editor's own rule, and every filter
field has a value unless it says otherwise.

- **Spells:** Foam step (level 2), Gull cry (0) and Storm glass (1), in Core rules and again in Core rules, revised,
  where each names the first in `replaces`. The revised book also has Undertow (3). My table has "Foam step, with
  boots" (2), which replaces `core-revised/foam-step`.
- **Species:** Tidefolk, Mossback, Lanternkin. **Feats:** Steady hands, Loud whisper, Rope sense, Salt tongue.
- **Rumors:** The bell rings twice, A door under the pier, Nobody saw the lamplighter. In My table, The mayor owns two
  hats.
- **Relics:** Brass tide clock, Moth lantern, Salt compass, Quiet bell, Drowned key. Moth lantern has no Charges.
- **Creatures are made by the script**, the same each time. Number `n`, from 0 to 399, is the first word at `n / 20`,
  rounded down, and the second at the rest: Ashen adder, Ashen badger, and so on.
  - First: Ashen, Brackish, Candlelit, Drifting, Ebbing, Fogbound, Gilded, Hollow, Inkstained, Kelpwound, Lantern,
    Mossy, Ninefold, Oaken, Pale, Quiet, Rustling, Saltworn, Tidal, Umber.
  - Second: adder, badger, crab, dormouse, egret, ferret, grebe, heron, ibis, jackdaw, kestrel, lamprey, marten, newt,
    otter, pike, quail, raven, stoat, toad.
  - Level is the last digit of `n`, and absent where that is 9, so no jackdaw and no toad has one. Habitat goes round
    marsh, reef, loft, quarry, orchard, cellar, dune.

**All five books and the game are read-only as built**, since the permission is kept in the plugin's settings and no
script writes there. My table and Blank pages are in a homebrew folder, so **Allow editing** leads on My table's
entries and **Edit a copy** on the others'.

**What to press**, in this order. A search, **Book** and **Show** stay on from one kind to the next, so a row says when
to clear them. A file selected in the explorer clears the first two by itself. Run **Open compendium editor** and
choose Tidewater archive.

| Press | Expect |
| --- | --- |
| Nothing | Spells 4, Species 3, Feats 4, Rumors 4, Relics 5, Creatures 400, Vows 0, and **Add kind** under them. **Books** 5, and no **Problems** |
| **Spells**, then **Show** | `4 spells` and `4 replaced hidden`. Then 8 rows, four of them saying **Replaced**. Press **Hide replaced** to go on |
| `core-rules.sheetbook` in the file explorer | `All 3 spells in Core rules are replaced by other entries.`, with **Filter** open on Core rules |
| `blank-pages.sheetbook` there | `Blank pages has no spells yet.` |
| Search for `gull`, then `system.sheetbook` there | `4 spells` again, with nothing in the search and **Book** on **All** |
| "Foam step, with boots", then the way back | `Allow editing if My table is your book.` and the rest of that sentence, with **Allow editing** first |
| **Edit fields**, then the way back | **Fields are read-only**, and `Fields from Tidewater archive cannot be changed here.` |
| **Species**, then **Feats** | Those words, with no second "s". The buttons say **New species** and **New feats** |
| **Rumors** | Name and Book only. The line about columns comes once **Allow editing** is on for the game |
| **Relics**, then drag the tab narrower | Five fields as columns on a wide tab, and Charges and Tags under the name. More move there as the table narrows, and nothing scrolls sideways. Under 720px the kinds leave and the table takes their room, so a column may come back |
| **Creatures**, then **Level** twice | 100 rows and `Showing 100 of 400`. Ashen ibis first, then with every row shown, the 40 with no level last |
| Search for `heron`, open the third, go back | `20 of 400 creatures match`. The same row has focus, with the search still set |
| Clear the search, and make the tab as narrow as a phone, about 400px | The line above the rows says `400 creatures, by Level, highest first`. Any wider than about 470px, the heading says it and the line does not |
| Scroll to the end there | The back arrow is in view beside **Search creatures**, with a line under them. It leads to the kinds, on **Creatures** |
| Make it wide again, then **Vows** | `Tidewater archive has no vows yet.` and **Write the first vow**. The form ends with `Saves to a new book, Homebrew` |
| **Books** | Core rules says `3 spells, all replaced` and then its other kinds. Blank pages says `No entries yet` |
| Tidefolk, **Edit a copy**, change its Speed, then leave it | It is under **Unsaved** 1, whichever kind is open |
| Close the tab, and run **Open compendium editor** again | Tidewater archive, on **Spells** |

To start again, delete the game's folder in the test vault and run the script.

## Docs edits `/land-it` writes

- `docs/UI.md` §9: **A tab in two halves, or one at a time** says kinds beside entries, three screens on a narrow
  tab, that an entry replaces the table, and where each way back is. **A checkbox a list or a form draws itself** says
  **Allow editing**. A new row for the table: pressable headings, and columns that move under the name.
- `docs/SPEC.md`: the Record set's `compendiumKind` says what choosing one fills (landing 2). §3.4 and §13 say
  nothing that changes, so they gain a pointer here.
- `docs/PATTERNS.md` §2: `compendium-values.ts`, and `editor/compendium-game-bar.ts` as the third file that imports
  Obsidian's `Menu`, with its reason.
- `docs/features/compendium-entry-editor.md`, `compendium-file-type.md` and `compendium-import.md`: a line at the
  top of each replaced section pointing here, and the owner's checks as above. The import's says that decision 6
  reversed the owner's choice of 2026-12-27.
- `docs/WORKFLOW.md`: landing 2 ticks its own line under **Before 0.15.0 is released**.
- `docs/BACKLOG.md` § UI: the rows for locked fields, for a removal that comes back, and for **Back to the list**
  on a phone leave, and so does the row for the list after an import (decision 6). The row for the import page's tall
  head stays.

## Commit boundaries

Landing 1:

1. `refactor: Read an entry's filter values in one place`. The picker's code moved, with no change in what it shows.
2. `fix: Say the plural of a kind's name`. The shared rule and its tests.
3. `feat: Say read-only once and rename the ways to edit`. The names, the label, the import page's words.
4. `feat: List a game's kinds with their counts`. The left side, **Game settings**, `[...]`, the new game's draft.
5. `feat: Show a kind's entries as a table`. Columns, sorting, filters, hidden entries, ways in, the game used last,
   going back, and the move to the game an import went into.
6. `feat: Lead from a kind to its first entry`. The new entry's order, **Saves to**, **Save**, the head, next steps.
7. `test: Check the compendium editor's layout in the vault`. The helpers, five checks and the new fixture.
8. `docs: Describe the compendium editor as it is laid out now`. The guide, `UI.md`, `SPEC.md`, the backlog.

Landing 2:

1. `feat: Fill a list's fields when its kind is chosen`. The match, the report and the description.
2. `docs: Record what choosing a kind fills`. The guide and `SPEC.md`, with the vault check.

## Deliberately not doing

- **Which of two folders of one game opens** (`docs/SPEC.md` §13). Separate, and settled since.
- **A sort by several fields, or one kept after a restart.** The sheet's sort has both. Finding an entry to edit
  needs neither.
- **Choosing or resizing columns.** The kind's fields decide them.
- **Editing in the table, or several entries at once.** The old spec's list of what is left out still holds.
- **A next and a previous entry on an entry's page.** The way back lands on the row. Trigger: a user editing many in
  a row.
- **Setting up the layout from the editor.** **Use it in a layout** opens it and says what to choose.
- **A button that fills matching fields again.** Trigger: a user adding fields after choosing the kind.
- **A plural the author types.** It would be a new key in the file format.

## What the brief says that the code does not

- **"A row shows an entry's name and book only."** It also says **Yours**, **Replaced** and **Not saved**. The filter
  fields are missing, as the brief says.
- **"A new entry asks for the book, its name and its path before the kind's own fields."** True, but the entry's name
  comes first of all.
- **"The book has three spells, all replaced by core-revised."** All three are, and one of them is replaced by My
  table as well. The book also has two knacks that nothing replaces, so the whole book is not replaced, only its
  spells.
- **"Nothing says so."** **Show replaced entries** is on the screen, but nothing connects it to `No spells match.`
- **"Knacks 2" in the picture** is 3 in the example files, and its table has three rows for a count of 4.
- **"3 older versions hidden"** is not always right (decision 4).

The rest of the brief's list was found in the code as described. **Not verified:** the 428px in a 618px column, which
needs the running app. Widths and heights here that are not measured, such as 13 kinds and 220px, are arithmetic for
the harness to confirm.
