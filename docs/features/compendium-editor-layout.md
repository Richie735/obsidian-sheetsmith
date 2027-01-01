# Compendium editor layout

Status: shipped, bar the owner's own checks, which are open: **Checked by the owner**, **What to press** for both
example games, and the last ones under **By the owner** in the two runs at the end. The editor and the filling of a
layout's fields landed on `release/0.15.0` on 2026-12-29. **The book pages, marked [B], were agreed and built** on
2026-12-30. **The entry page and the filter buttons, marked [C], were agreed on 2026-12-30 and built** by 2026-12-31. The
owner approved them that day. **The filters behind More, one line per cell and the smaller items with them, marked [D],
were agreed on 2026-12-31 and built** that day, and the owner approved them (**More, one line per cell, and smaller
items**)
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
3. **With no field marked "Show as a column and filter", the table has Name and Book**, and one line says how to get columns.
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
7. **The rest of the old game's page is one page, Game settings**, opened from the `[...]` menu. It holds the game's
   name, its ownership and **Deleted lately**. **Replaced in part by [B]:** as shipped it held the books too, and the
   **Books** line opened it. Books now have pages of their own (**A book's page**, **The page of all books**).
8. **On a narrow tab the entries' back arrow is in the search row**, which stays in view: `[<] [Search spells]
   [Filter]`. The cost: the search box is about 50px narrower there.

**Nine smaller choices**, which the owner made the same day after seeing it built. Each is written where it applies:

1. A book in a homebrew folder has a read-only sentence of its own (**Read-only, said once**).
2. The line above the table names the sort where its heading is not there (**The table**).
3. **Save** with nothing to save is faded less (**A new entry, and Save**).
4. A kind with a field from a read-only game says **Fields are read-only** (**Read-only, said once**).
5. The search names the kind, as **Search spells** (**The table**).
6. The search row has a line under it (**The table**). **Changed by [B]:** only while rows are scrolled behind it.
7. A game's file and **Edit compendium** clear an old search and old filters (**Ways in, and what each lands on**).
   A book's file did too, and with **[B]** opens the book's page, which has a search of its own.
8. An import moves the left side to whichever game it went into (decision 6).
9. A new tab opens on the game used last (**Ways in, and what each lands on**).

**Two landings, the editor first** (**Two landings**). What belongs to the second is marked **[2]**.

**A third run gives books pages of their own**, and what it changes is marked **[B]**. The design is written where it
applies, in place of what it replaces. What only that run needs is together under **The book pages**: what the owner
decided, its smallest version, its criteria, its fixture, its docs edits, its commits and what it leaves out. A
shipped criterion that it changes says so and keeps its words.

**A fourth run puts the entry first on its page, and gives each filter a button that takes several values.** What it
changes is marked **[C]**, in the same way: the design is under **Filter buttons** and **A read-only entry's page**, the
form's part is in `docs/features/compendium-entry-editor.md`, **The editor**, and the rest is under **The entry page and
the filter buttons**.

**A fifth run puts the filters past the third behind More, and keeps each row of the table to one line.** What it changes
is marked **[D]**, in the same way. The import page's part is in `docs/features/compendium-import.md`, **The page**. What
only this run needs, with what the owner decided, is under **More, one line per cell, and smaller items**.

## What it looks like

A wide tab, with a game open:

```
[Emberfall v]  [...] | Spells                       [Edit fields] [New spell]
                     | [Search spells                         ]  [Filter]
Kinds                | 4 spells · 3 replaced hidden  [Show]
> Spells          4  |-------------------------------------------------------
  Knacks          3  | Name ^         Level  Casting time  Paths      Book
  + Add kind         | Cinder lash    0      1 action      Ash        Core rules, revised
                     | Lantern ward   1      1 reaction    Ash, Tide  Core rules, revised
Books     See all >  | Tide step      2      1 action      Tide       Core rules, revised
  Core rules,        | Tide step, the long way
    revised   (L) 3  |   Not saved    2      1 action      Tide       My table
  Core rules  (L) 5  |
  My table        2  |
  + Import a book    |
Unsaved           1  |
```

`(L)` is a lock. **[B]** With a book open, here one that is read-only and was not imported:

```
[Emberfall v]  [...] | Core rules                                      [...]
                     | (L) Read-only · 5 entries
Kinds                | Spells 3   Knacks 2
  Spells          4  | --------
  Knacks          3  | [Search spells                         ]  [Filter]
  + Add kind         |
                     | Name ^                       Level  Casting time  Paths
Books     See all >  |-------------------------------------------------------
  Core rules,        | Ember lash                   0      1 action      Ash
    revised   (L) 3  |   Replaced by Core rules, revised
> Core rules  (L) 5  | ...
```

An imported book has **Update from a file** before its `[...]`, and one that may be edited has **New spell** there.
**[B]** The page of all books:

```
                     | Books                       [New book] [Import a book]
                     | 3 books in Emberfall
                     |
> Books   See all >  | Name          Holds                    Replaces      Editing
  Core rules,        | Core rules,   3 spells                 3 in          (L) Read-only
    revised   (L) 3  |   revised                              Core rules
  Core rules  (L) 5  | core-revi...
  ...                | Core rules    3 spells ·               Nothing       (L) Read-only
                     | core-rules... 2 knacks
                     | My table      1 spell · 1 knack        1 in          Allowed
                     | homebrew/...                           Core rules
```

The same tab with an entry open. The left side does not change:

```
[Emberfall v]  [...] | < Spells
                     | Cinder lash                         [Discard] [Save]
Kinds                | Read-only  [Edit a copy] [Allow editing]
> Spells          4  | ...
```

**Superseded in part by [C]:** on a wide tab each `[Filter]` above is a button for each filter, and the box that starts
`Read-only` is gone. The right side is then, over a table and with a read-only entry open:

```
Spells                                       [Edit fields] [New spell]
[Search spells                ] [Level] [Casting time] [Paths] [Book]
4 spells · 3 replaced hidden  [Show]

< Back to spells
----------------------------------------------------------------------
Cinder lash                                      [Edit a copy]  [...]
Spell · Core rules · (L) Read-only
Replaced by Cinder lash, by hand (My table)
----------------------------------------------------------------------
Level         Casting time   Range          Paths          Lasts
0             1 action       10 paces       Ash            An hour
----------------------------------------------------------------------
The first long text, with no heading.

Mishaps
The next one, under its name.

> Details
```

A narrow tab or a phone shows one screen at a time: the kinds, then a kind's entries, then an entry. **[B]** The first
screen lists the books too, and a book's page or the page of all books takes the second place.

```
 kinds               entries                         entry
+----------------+  +----------------------------+  +-------------------------+
| [Emberfall v]  |  | Spells                     |  | <  Lantern ward  [Save] |
| [...]          |  | [Edit fields][New spell]   |  | Saved in ...  [Discard] |
| Kinds          |  | [<][Search spells][Filter] |  | Name                    |
|  Spells      4 |  | 4 spells, by Level · 3     |  | [Lantern ward         ] |
|  Knacks      3 |  | replaced hidden  [Show]    |  | Level                   |
|  + Add kind    |  | Cinder lash                |  | [1                    ] |
| Books  See all |  |  Level 0 · 1 action ·      |  | ...                     |
| Unsaved      1 |  |  Ash · Core rules, ...     |  | Saves to ...            |
+----------------+  +----------------------------+  +-------------------------+
```

The search row, with its back arrow, and an entry's head stay in view as the rest scrolls.

Three things differ from the picture the owner was shown:

- **The line about hidden entries is above the table, not below it.** A kind with 342 entries shows 100 at a
  time, and nobody would see a line under the hundredth.
- **Knacks is 3 and the table has a fourth spell.** That is what the example files hold.
- **A book's files are on the right**, on the page of all books, and not in the left side, since they do not fit a column
  200 to 236px wide.

## Model question

None of the open questions in `docs/SPEC.md` §13. The editor's part changes what is drawn and said, not what
is stored. The layout's part writes a key a layout file already has, `from` on a field, by the same path as
choosing it by hand. The component contract does not grow, nothing new is published to formulas, no note is
read or written, and every hard constraint in `CLAUDE.md` holds as before.

**[B]** None here either. The one compendium line still open in §13 is the picker that once listed nothing on a phone,
which this does not touch. **New book** writes a file the format already allows (**Data and file model**), and when the
plugin writes is a rule of §3.4, whose words gain one case.

## What it does

The compendium editor always shows a game's kinds, how many entries each has, and **Add kind**. A kind's
entries are a table with the columns its author marked "Show as a column and filter". What is hidden, unsaved or
read-only is said once, where it applies. **[2]** In the layout editor, choosing a kind fills the fields whose
names match and says which it left.

**[B]** A book opens as a kind does: a page with a tab for each kind it holds and a table of everything in it. One more
page lists every book, with what each holds and replaces and whether it may be edited.

## Smallest version

Of the first run. Not chosen. Kept for the record.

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
| **This book is mine**, **This game is mine**, **Mine** | **Allow editing** | An entry, a kind, **Game settings**, a refusal. **[B]** A book's menu |
| `This book is mine: My table…` in a menu | `Allow editing My table…` | The menu behind **Change** |
| `Mark Core rules as yours? …` with **Mark as mine** | `Allow editing Core rules? …` with **Allow editing** | The confirmation. The rest of its text and **Cancel** stay |
| `… is not marked as yours, so it is not changed.` | **Read-only** and one sentence. In a refused save, `Core rules is read-only, so it is not changed.` | Each page, once |
| **Yours** on a row | Nothing | The table names the book. **[B]** The left side and the page of all books say which are read-only |
| The **Kind** menu | The **Kinds** list | The left side |
| `Emberfall: kinds and books` | **Game settings**, and **Books** | `[...]`, and the left side. **[B]** Two pages, not one |
| **Not saved**, as a heading | **Unsaved** | The left side. A row still says **Not saved** |
| **Add to**, and `Will be saved in …` | `Saves to My table` with **Change** | The end of a form |
| **Back to the list** | **Back to spells**, or **Back to kinds**. **[B]** Also **Back to Core rules** and **Back to books** | An entry, or the entries on a narrow tab |

**Show replaced entries**, **New game**, **Import**, **Add kind**, **Edit compendium** and **Edit this kind**
stay as they are.

**[B]** New names: **Books** with **See all**, **Import a book**, **New book**, **New entry**, and **Replaced by …** on
a row of a book's page. The menu's **Import** keeps its name, since it can also make a game.

**[D]** The switch on a field was **Offer as a filter**, which did not say that it makes a column. It is **Show as a column
and filter**, and this document uses that name throughout. The words that follow from it change too:

| Before | Now | Where |
| --- | --- | --- |
| `Level · Number · Offered as a filter` | `Level · Number · Column and filter` | A field that cannot be changed |
| `Cost, a number, offered as a filter` | `Cost, a number, shown as a column and filter` | What the file now says of a field |
| `A field offered as a filter is also a column in the table of entries.` | `The table has room for up to five columns. The rest are under the name.` | Under **Fields**, since the switch now says the first half itself |

New names: **More**, for the filters past the third.

### The left side

From top to bottom:

- **The game menu**, and a `[...]` button named "More options for Emberfall". It opens Obsidian's own menu, as
  a row of the layout editor's tree does: **New game**, **Import**, a line, **Game settings**, and **Deleted
  lately** where something was deleted. The last two open one page, the second at that heading. So
  `compendium-game-bar.ts` joins the files that may import `Menu` (`src/components/isolation.test.ts`), for the
  reason the two there have: it is a list of commands, with nothing to fill in.
- **Variables** and its count, a row of its own over the kinds that does not scroll with them. It came later:
  `docs/features/compendium-variables.md`, **The row on the left**.
- **Kinds**, one row each: the kind's name in the plural, and its count. The row of the open kind has
  `aria-current`, a fill and an edge, so forced colors keeps it. Its accessible name is `Spells, 4 entries`.
- **Add kind**, under them. **[B]** Muted, with a plus sign that starts where the names do and its words right after it. The
  sign is a letter and not an icon, and is not read out.
- **[B] Books**, a heading like **Kinds** and one button as wide as the side, with **See all** and an arrow at its end.
  It is 24px high on a desktop, lower than a row, and 44px under a finger. The arrow is a letter, as the plus sign is.
  It opens the page of all books. With more than six books it says `See all 12`. Its accessible name is what is seen:
  `Books, see all` or `Books, see all 12`. While that page is shown it has `aria-current`, the fill and the edge, and the
  normal text color in place of the muted one. It is
  there with no books too, since **New book** is behind it. *It was a line with a count, and opened **Game settings**.*
- **[B] The books**, one row each: the name, a lock where it is read-only, and its count of entries. The row opens the
  book's page, and has `aria-current` while that page or anything opened from it is shown. No kind's row has it then.
  The lock is an icon and is not read out. The row's accessible name says it: `Core rules, read-only, 5 entries`, and
  `My table, 2 entries` for one that may be edited. A long name wraps. Of two books with one name, each has its id after
  it, as in the menu behind **Change**.
- **[B] Import a book**, under them, drawn as **Add kind** is. It is the menu's **Import** for the game that is open, and goes on with an import
  that was begun.
- **Unsaved** and its count, absent at none. It opens in place and lists each text by name, as today.
- **Problems** and its count, absent at none. It opens in place, with today's sentences.

**[B] Up to six books are listed**, in the order the game's files are read, which is by path. So a book in `homebrew`
comes before one in `imported`. With more, the first six are, and an open book that is not one of them takes the sixth
place while it is open. The rest are one more press away, under **See all 12**.

**Add kind is always in sight.** Only the list of kinds scrolls when it is too tall. What is above and below it
stays. Where fewer than three would fit, as with very large text, the whole side scrolls instead.

**[B] The books take room from the kinds.** In a column 618px high with twelve books, one of
them with a name on three lines, at least five kinds are whole and the next one shows under the fade. *It was six, until the
row for **Variables** took the room of one (`docs/features/compendium-variables.md`).* The list scrolls to
the last kind, and **Add kind** is in sight without scrolling. On a phone's 44px rows the two do not fit at all. So **on
a narrow tab the list of kinds keeps eight rows, or all it has**, before it scrolls in itself, and the side scrolls under it. A game with eight kinds or fewer has no list
that scrolls inside another there. **Add kind** is in the first screen as it opens, and the last books may be a scroll
below. The vault check reads both: in that column, how many kinds are whole, the fade, the scroll and **Add kind**, and on
a phone that **Add kind** is in the first screen as it opens.

**What a count counts.** A kind's count is its saved entries that nothing replaces, in the whole game. The
search, the filters and **Show** never change it. Unsaved entries are counted under **Unsaved** and not here.
An entry the files hold and the reader leaves out is under **Problems**.

**[B] A book's count is every entry in it, replaced ones too**, since it says what is in the book. So it can differ from
a kind's:

| Where | It counts |
| --- | --- |
| A kind on the left | The game's entries of that kind that nothing replaces |
| A book on the left, and the line under its name | Every entry of the book. It is the sum of its tabs |
| A tab of a book | The book's entries of that kind, replaced ones too |
| **Holds**, on the page of all books | The same, for each kind. It does not say how many are replaced: the line under the book's name says where all are |
| **Replaces**, there | The entries that this book's own replace themselves, each once, by the book they are in. Not what those replaced in turn, and not one whose book the game does not have |
| `See all 12`, and `12 books in …` | Every book, read-only and empty ones too |

None counts unsaved text or what is under **Problems**, and no search or filter changes one. A book in several files is
one book, with one row and one count.

**An unsaved new game is in the game menu**, as `Salt road (not saved)`, and no longer under every game's
unsaved text. Choosing it opens its form, with nothing under the menu until it is saved. Discarding it returns
to the game that was open before. Where the folder holds no game there is no menu, so it is listed in the empty
tab, as today. An unsaved change to the *name* of a game that exists is under that game's **Unsaved**.

**Text that could not be read back** keeps its sentence, `1 unsaved text could not be read. …`, always in sight
under the **Unsaved** line.

### The table

This is a kind's table. **[B]** A book's page has the same one, but for what **A book's page** says.

**It is a real `<table>`**, named for the kind, with a header cell for each column. The name is the row's
header and holds the one button of the row. A press anywhere on the row opens it.

- **Columns:** Name, then the kind's fields marked "Show as a column and filter" in the kind's order, then
  Book.
- **How many fit** goes by the table's own width, in container queries. Name and Book show from 440px with one
  field, and each further 110px shows one more, up to five. Below 440px only Name is a column.
  - **[D] With all of its columns, from 880px, a column of numbers gives Book some of its width.** It has 8% of the table and Book
    16.7%, where each of the two had 12.3%. Name and the others keep theirs. It is the first number field among the columns whose
    name has five characters or fewer, such as Level, so that its heading stays on one line beside the arrow. A name counts where
    it is in Latin, Greek or Cyrillic, since the letters of some other scripts are twice as wide. Where there is none,
    with fewer than five fields, and in a book's table, nothing changes. Decided by the owner on 2026-12-31, after the pictures.
- **What has no column goes on a second line under the name**, as in the picker: `Level 1 · 1 reaction`. Each
  value is in both places and one is `display: none`, so a screen reader hears it once.
- **A row also says** **Not saved** where text is waiting for it, and **Replaced** where it is.
- **A value is shown as the picker shows it**, but in the file's own words, since no layout is involved: a list
  joined with commas, and **Yes** or **No** in a column. A missing value is an empty cell.
- **[D] A value in a column takes one line.** One that does not fit is cut with an ellipsis, **Book** included. Resting the
  mouse on it shows all of it, and only where it is cut (`src/ui/truncation.ts`). This is so of a table of entries alone: the
  page of all books has the same look and wraps, since nothing there shows a cut value whole.
  - **Without a mouse, the entry has it.** A press anywhere on the row, or Enter on its name, opens the entry, which has
    each value in full and names its book. A screen reader hears the whole value in the table, since only the look is cut.
    The line under the name does not have it, since a value is there only while it has no column.
  - **On a phone nothing is cut**, since only Name is a column there.
  - **Headings still wrap.** A heading says what its column is and is the button that sorts it.
  - **The name wraps, and so does the line under it.** So a row is higher than one line in three cases: a long name, a value
    with no column at this width, and **Not saved**, **Replaced** or `Replaced by …`.
- **The name is what stands out.** The other cells are muted, as what goes under a name is, and the first line of each
  is level with that of the name. **Not saved** and **Replaced** keep the normal color. **[B]** A row of one line is about
  32px high on a desktop, and a row with more under its name, or a longer name, grows as it needs. Under a finger each is at least 44px.
- **100 rows at a time**, as now, with `Showing 100 of 342` and **Show 100 more** under them.

**Sorting.** Each heading is a button. The first press sorts upward and the next downward. It starts by name.
The sorted heading has an arrow and `aria-sort`, in the color of the others, and the live region says `Sorted by Level, highest first.`
Numbers go by size, text as the sheet's own sort does (`parse/entry-order.ts`), No before Yes, and an entry
with no value goes last both ways. Ties go by name, then book. Each kind keeps its sort while the tab is open.
**Filter** also holds a **Sort by** menu, which is how a narrow table sorts by a field that has no heading. **[C]** It
is in sight on a wide tab too, where a heading is missing (**Filter buttons**).

**Where that heading is not there, the line above the table names the sort**, after its count: `400 creatures, by
Level`, and downward `400 creatures, by Level, highest first`, in the words of the live region. It goes by the widths
that move a column under the name, so it is there on a phone, and at every width for a sixth field. By name it says
nothing, since that heading is always there. The live region and `aria-sort` say the sort already, so the line's own
live region leaves it out.

**This is not the sheet's sort.** `docs/features/sorted-entries.md` put off sorting by headings, because a
Record set has none and a second key had no touch route. Here there is always a table and one key.

**Search and Filter.** **Filter** opens a row of menus under the search: **Book**, one for each filter field as
in the picker, **Sort by**, and **Show replaced entries**. Closed with something set, it reads `Filter (2)`.
Another kind clears the field menus and keeps the search and the book, as today. **Superseded by [C]** but for the last
sentence (**Filter buttons**).

**The search names the kind**, `Search spells`, in the box and as its accessible name, by the shared plural rule. The
picker's stays `Search by name`: it is of one kind, which its button names.

**The search row stays in view while the table scrolls**, on every width. **[B]** It has a line under it only while rows are
scrolled behind it, so that they go under an edge. At rest there is nothing to part it from. The line has its room either
way, so nothing moves as it comes. *It was there always, as under the head of a page.* On a narrow tab the row starts with the back
arrow, a button named **Back to kinds** and 44px on a coarse pointer. A wide tab shows no arrow there, since the kinds
are beside it. The row is drawn for a kind with no entries too, so the arrow is always there.

**The line above the table** says what is shown:

| Case | It says |
| --- | --- |
| Nothing set | `4 spells`, and `3 replaced hidden` with **Show** |
| A search or a filter | `1 of 4 spells match`, with **Clear filters** |
| Sorted by what has no heading at this width | The count, then `, by Level` or `, by Level, highest first` |
| Replaced ones shown | `7 spells, 3 of them replaced`, with **Hide replaced** |
| No field is a filter, and the user may change one | Also `To add columns, turn on "Show as a column and filter" for a field.` with **Edit fields** |

The hidden ones it counts are those the search and the filters would otherwise show. **Show** is the same
setting as **Show replaced entries**. A live region says the line after a change.

**Edit fields** opens the kind's page, and is there for a read-only game too, since a field can be added to
any kind. **New spell** starts an entry, with the searched name where nothing had it.

### Filter buttons

**[C]** Over a kind's table and a book's, in place of the menus that **Filter** opened. The rules and the words are the
picker's (`docs/features/compendium.md`, **The filters**). This says what is the same and what is not.

- **One button for each field shown as a filter**, in the kind's order, then **Book** on a kind's table only. A kind with no
  such field has **Book** alone, and a book's table then has none.
- **[D] On a wide tab, up to four are in a row. With five or more, the first three are, and More holds the rest**
  (**More**, below). *All of them were in the row, however many.*
- **A button opens a list of checkboxes**, one for each value the table's entries hold, in the order the menus had. **Book**
  has every book of the game, as its menu did and in its order, which is that of the left side: by the path of its file. So
  a book with none of the kind can be asked for.
- **An entry stays** if it has **any** ticked value of a filter, and it must match **every** filter that is set. An entry
  with no value has no box of its own and matches no set filter.
- **Each tick filters at once and the list stays open.** One list is open at a time.
- **The words, in the row on a wide tab:** `Level`, and `Level (2)` with two values ticked. Its name has them all, `Level: 2, 7`
  (**A set filter counts its values in the row**, below).
- **The words, where a button has a line of its own**, which is in **More**, on a narrow tab and on a phone: `Level`, `Level: 1`,
  `Level: 1, 2`, `Level: 1, 2 and 3 more`. **While its list is open it counts them**, `Level (2)`, and is called by all of them, as in
  the row (**An open filter is one card**). A yes or no is in lower case, `Attuned: yes`, as in the menus, though its column
  says **Yes**.
- A set button also has an accent border, which only helps the eye.
  The words of a button, the values of its list and **Show replaced entries** are the normal color, as the picker's are.
- **A button is an outline**: a thin border and no fill, so that it is told from the buttons that do something
  (**The buttons over the table are two groups**). The accent border is only on one that is set, or on **Filter** while it is
  open. The picker's keep their fill.
- **In the row on a wide tab it has no arrow. Where its list opens in place it is one card with that list, and has one**
  (**An open filter is one card**, below). *None had an arrow.*
- **A long list scrolls** inside the room left under its button. It has no search and no limit. There is no count beside
  a value.
- **Book** ticks books by their id. Two books of one name show it as the left side does, `Homebrew (homebrew-2)`.
- **A ticked value that no entry holds any more**, or a book that is gone, is let go, as a menu's was. A filter with
  nothing left is not set.
- **If the files change while a list is open**, it closes with focus on its button, and what was ticked stays.
- **A field that no entry has a value of keeps its button**, and its list is empty, as in the picker (the owner,
  2026-12-30).

**On a wide tab** the buttons are at the right of Search, on its line, and Search takes the room that is left. **Where they
do not all fit beside a Search of 200px**, Search has a line of its own and the buttons start at the left of the next,
on as many lines as they need. It is all of them or none. **More** counts as one, and so does **Sort by** where it is in the
row. The count and **Clear filters** stay in the
line above the table.

**On a wide tab an open list stays under its own button, and no tick moves anything over the table** (the owner,
2026-12-30, in place of a list that stayed where it opened while its button went away). While a list is open:

- **Every button keeps its place and its size**, and so does Search, as they do once it closes: each is as wide from the start
  as the most it can say.
- **A tick takes the table to its top and no further**: to where Search has just come to the top of the tab. The head over
  it stays scrolled away, since bringing it back would push the list down. With the head in sight, nothing scrolls.
  The table keeps at least the height of the tab under it until the list closes, so that few rows let nothing go.
- **The scrollbar has its room always**, where the system draws one that takes any, so its coming and going moves nothing.
- **A press that closes the list lands on what was pressed.** The list goes at once, and the room that is held under it when the
  press is over: a row, **Clear filters**, a heading, **Sort by**. A press on **Sort by** is over when something is chosen or it is left.
  A press on another filter's button opens that one's list.
- **If the tab is resized**, the list goes under its button. If the tab goes from wide to narrow or back, the list closes and
  the buttons say what they do at that width. Focus that was in it goes to its button, or to **Filter** where that button is then
  out of sight. In another window that the tab is moved to, a press closes the list as before.
- A list that would pass the right edge of the tab ends there, and so starts to the left of its button.

#### More

**[D]** On a wide tab only.

```
[Search charters              ] [Route] [Season] [Tonnage] [More (2)]
                                                  +------------------+
                                                  | +--------------+ |
                                                  | | Cargo (1)  ^ | |
                                                  | | [x] Oil      | |
                                                  | | [ ] Salt     | |
                                                  | +--------------+ |
                                                  |                  |
                                                  | [Sealed      v ] |
                                                  |                  |
                                                  | [Book        v ] |
                                                  | Sort by [Name v] |
                                                  +------------------+
```

- **It is there from five filters on, counting Book**, and goes by that number alone, never by the width or by what is set.
  So no button moves in or out of **More** as the tab is resized, a value is ticked or the files change. A field that no
  entry has a value of has its button and is counted too, and may be one of the first three. A kind of four such fields is
  the first to have **More**, with the fourth and **Book** in it. A book has no **Book**, so it takes five fields there.
- **It holds the rest in the kind's order, with Book last.** So there are always at least two in it.
- **It opens a panel under itself**, over the table: a card for each filter, as wide as the panel, with its name at the top and its
  checkboxes under that once it is pressed. That is how the filters lie on a narrow tab. One list is open at a time.
- **Sort by is in the panel, after the filters, whenever More is there.** It keeps its own rule: it is there only while a
  column has no heading. With four filters or fewer it stays at the end of the row.
- **It reads `More`, and `More (2)` with two of its filters set**, with the accent border of a set button. It counts filters
  and not ticks, as **Filter** does. **A sort is not counted**: the heading or the line above the table says it.
- **It is as wide with a count as without**, by room kept for the largest it can show, as every button in the row is. So the
  first tick behind it moves no button and does not send the row under Search. **Its words are in the middle of that**, with a count and without, as decided by
  the owner on 2026-12-31 after the pictures.
- **The panel** ends inside the tab as a list does, at its right edge and above its foot, and scrolls in itself. A list in it
  has no scroll of its own. **More** says whether it is open. While it is open on a wide tab it is a group named `More
  filters`. It has that role and that name at no other time, so a narrow tab is heard as before.
- **A tick filters at once**, as in the row: the table goes to its top and no further, and keeps its height until the panel
  closes. The panel and the list stay open. **The open button counts what is ticked and keeps its height**, so the ticked box does not
  move. Closed it says its values, on a second line where they need it.
- **Focus.** Enter, Space or a press on **More** opens the panel with focus on its first button. In a list the keys are those
  of any other. **Escape closes the list, with focus on its button. A second Escape closes the panel, with focus on More.**
  Tab goes through the panel, and past its last control closes it. A list in it stays open as Tab leaves it, as on a narrow
  tab, since closing it would move what comes next.
- **A press outside the panel closes it and any list in it, and does what was pressed.** A press on **More** closes it too.
  Of the panel and the lists of the first three, one is open at a time. A press elsewhere *in* the panel closes no list, or
  the panel would move from under the pointer.
- **What closes it by itself.** A tick draws only the rows and their line again, so it stays. Files that change, another kind
  and opening an entry draw or leave all of it, so it closes. Where the table is still there, focus that was in the panel goes
  to **More**, as that of a list goes to its button. What was ticked stays, as in **What is kept**. That the panel was open is
  not kept.
- **Clear filters closes it too, and puts focus in Search**, as **What is kept** says and as it does today.
- **If the tab is resized** and stays wide, the panel goes under **More** where that is now. If the tab turns narrow, it
  closes, and focus that was in it or on **More** goes to **Filter**. If a tab turns wide with a list open whose button is now
  in **More**, the list closes and its focus goes to **More**. **So does focus on a closed button that is now in More, or on
  Sort by**, which would else be on something out of sight. The stylesheet hides that before the plugin hears of the new size,
  so the browser may have let go of the focus by then. It is told from focus that was let go of in sight, which nothing takes.
  Today nothing is done on a resize while no list is open.
- **Under a finger** **More**, each button, each value and **Sort by** are at least 44px high.

**On a narrow tab** there is no **More** (**[D]**), and only their look changes: all are behind **Filter**, which opens them under the search row as it opened the menus, full width, each list in place in the card of its filter. **Filter**
keeps its words: `Filter (2)` when closed with two filters set. It counts filters, not ticks, and neither the sort nor
**Show replaced entries**. There is one set of them, and the stylesheet decides where it lies, so resizing draws nothing
again.

**What stays in view differs by width.** On a wide tab Search and the buttons beside or under it do, together, however many lines they
take. On a narrow one only the search row does, with the way back and **Filter**, and the open filters scroll away under it.
Search must stay for the whole length of the table at both, and what has focus stays clear of whatever sticks. This is
checked in the app, since no test here lays anything out. How it is done is the builder's to choose, without `display:
contents`, which `styles.test.ts` refuses.

**An open list may lie over the count and Clear filters** (the owner, 2026-12-31). Their line stays above the table. The live
region says the count at each tick, and the line is in sight again once the list closes.

**That line is as high without a button as with one**, by a mouse and under a finger, where it is 44px. So the first tick,
which brings **Clear filters**, and the last untick, which takes it away, move no row (the owner, 2026-12-31). That is
where the line is there before the tick, as it is over a kind, and stays one line. Over a book in the order of its file it
says nothing until something is ticked, and is not there.

**[D] Under a finger on a narrow tab, as on a phone, the first tick moved the rows over a kind with replaced entries hidden,
and no longer does.** The words and **Show** filled the line, so **Clear filters** went under them: its 44px and a gap of 4px.
**Now, on a narrow tab, the words wrap beside the buttons and no button goes under them.** While the filters are in sight
there, **Show** and **Hide replaced** are not in the line, since **Show replaced entries** is right above it. **The text there
has a tighter line height, so that two lines of it fit in the 44px.** At the 15px it has on a phone and the app's usual 1.5,
two lines are 45px. At the app's tight 1.3 they are 39px.

**Over a kind it can still move the rows in three cases.** None is new:

- **With a mouse on a narrow tab, where the words take a second line.** The line is 30px there and two lines of its text are
  about 34px, by arithmetic. Keeping room for two would leave a gap over every table on a narrow tab.
- Under a finger, where the words need a third line, as with very large text.
- On a wide tab, where a count, a sort and two buttons do not fit on one line.

**Two things differ on a narrow tab, since a list there pushes the table down.** A press outside the list does not close
it, or the rows would move from under the finger. Its button, another filter's button and Escape do. And a tick does not
scroll: the table goes to its top at a tick only on a wide tab. **[D]** No button grows as it is ticked, *as it did*: it
counts its values while its list is open (**An open filter is one card**). The table keeps its height until the list closes, as on a wide tab, so that few rows let nothing
go under the finger. The owner agreed to that on 2026-12-30.

**Sort by** comes after the filters, **[D]** in **More** where that is. On a wide tab it is there only while a column has no heading at the table's width,
by the queries that show the columns. That is not only a sixth field: beside the kinds, a tab of 720px leaves the table
under 490px, where one field has a heading. The queries are the same in **More**. On a narrow tab it is always behind **Filter**, as it was. Those queries reach
only the line above the table and the rows today, so what holds the filters has to be a container of the same name too.

**Show replaced entries** is a checkbox behind **Filter** on a narrow tab only. On a wide one, **Show** and **Hide
replaced** in the line above the table are the way, and they are the same setting.

**What is kept:**

| When | Search | Book | Field filters | Sort, **Show** |
| --- | --- | --- | --- | --- |
| An entry is opened and left again | Kept | Kept | Kept. An open list is closed | Kept |
| Another kind | Kept | Kept | Cleared | The kind's own sort. **Show** kept |
| Another tab of a book | Kept | None there | Cleared | The kind's own sort |
| Another book | Starts with none | None there | Starts with none | The kind's own sort |
| **Clear filters** | Cleared, with focus in it | Cleared | Cleared | Kept |
| A restart | Cleared | Kept, all that were ticked | Cleared | Starts over |

So the rule for a book's tabs stands. The fields of one kind mean nothing to another, and one of the same name often has
other values.

**What is heard:** a button says what it is set to and whether its list is open. The list is a group with the filter's name. At
each tick the live region says the line above the table, as now: `2 of 4 spells match`.

**Keyboard.** Enter or Space on a button opens its list, with focus on the first ticked box, or else the first box. Up
and Down move between the boxes, and Space ticks. Escape closes the list and returns to its button. Tab past the last box
goes on, and on a wide tab closes the list. What **More** adds is under **More**.

### A book's page

**[B]** It is where the table is, and an entry opens over it and goes back to it as over a kind's. From the top:

- **Its name**, as a kind's name is over its table. The buttons are beside it where they fit, and under the line
  below where they do not, at every width.
- **One line**, `Read-only · from emberfall-spells.json · 319 entries`. The lock and **Read-only** are there only where
  that is so, and the file only where an import made the book and says its name. Where every entry is replaced it ends
  `2 entries, all replaced`. There is no **Read-only** block, since this line says it and the menu has the way on.
- **Update from a file**, on a book that an import made. This is the one place it is.
- **New spell**, on a book that may be edited, named for the open tab. The entry it starts is saved in this book,
  whichever was saved to last, and **Change** at the end of the form can still send it elsewhere. It takes the searched
  name where nothing had it, as over a kind. An imported book that may be edited has both buttons. **New spell** is the main
  one of the page (**The buttons over the table are two groups**).
- **`[...]`**, named `More options for Core rules`. It opens the app's own menu:
  - **A new entry of each kind the book has no tab for**, in the game's order, such as **New feats**, then a line. They
    are there only where the book may be edited and lacks a kind. Each starts an entry that is saved in this book, as
    **New spell** does, with **Change** at the end of the form. It takes no searched name, since that search was of
    another kind.
  - **Allow editing**, ticked where it is on, and the only item for a read-only book. Choosing it asks first, with
    `Allow editing Core rules? …`. Choosing it ticked takes the permission back and asks nothing. Focus returns to the button either
    way.
- **The tabs**, one for each kind the book has an entry of, in the game's order: `Spells 3`. A book with one kind has
  one tab. They wrap on to more lines and never scroll sideways.
- **The search row**, which stays in view and on a narrow tab starts with the way back, and **the table**.

**The tabs** have the roles and keys of the sheet's own (`src/components/tab-set.ts`). The strip is a `tablist` named
`Kinds in Core rules`. Each tab is a button with `role="tab"`, `aria-selected`, and the accessible name `Spells, 3
entries`. **Every one is a Tab stop**, and Left and Right also move to the next and open it, going round at the ends.
Focus stays on the tab. There is one `tabpanel`, named by the open tab, which holds the search row and the table: unlike
the sheet's, nothing here depends on a hidden one keeping its height. The look is close to the sheet's strip, from classes
of the editor's own, since the sheet's are scoped to a sheet. The open tab has a line under it and the normal color, and is
not bolder than the rest.

**Its measures**, in the default theme on a desktop, middle to middle, as the owner's picture has them: 27px from the name to the
line under it, 39px from there to the tabs, and 37px from the search row to the headings with nothing between them. A tab
has 11px at each side of its words. The page of all books has the first of these, and 35px from that line to its headings.
The left side is up to 236px wide. The lines between rows are fainter than the one under the headings.

**The table differs from a kind's in four ways:**

- **There is no Book column**, no **Book** under the name, and no **Book** menu under **Filter**, **[C]** or button. A kind sorted by Book is
  sorted by name here.
- **Replaced entries are always shown.** Each says by which book, after its name and on its line where they fit:
  `Replaced by My table`. Name and note are both muted. The button's accessible name has all of it, `Replaced by Foam step,
  with boots (My table)`, as the entry's own page does. It is the one that stands there in the end, where one replaced
  another. Of several books each is named once, two of one name too, since the note is to be short. There is no **Show**, no **Hide replaced** and no **Show replaced entries**, so
  `Filter (1)` counts the field menus alone.
- **The line above the table is not there at rest.** How many there are and how many are replaced is said by the tab, the
  rows and the line under the name. It is there for three things, and the first two say those numbers too:
  - **What a search or a filter left**, and how many of those shown are replaced: `1 of 3 spells match, 1 of them
    replaced`, with **Clear filters**.
  - **The sort, where its heading is not there**, as on a phone or a narrow tab: `3 spells, 1 of them replaced, by Level`.
    Where every entry of the tab is replaced it says `3 spells, all replaced, by Level`.
  - **How to get columns**, with nothing about how many.

  The live region says the numbers at rest too, `6 spells, 2 of them replaced`, and leaves out the sort.
- **It has a search and filters of its own**, apart from the kinds'. Opening a book starts with none set, on its first
  tab, so all of it is there. What was set over the kinds is there again after. Between its tabs the search stays and
  the field menus are cleared, as between kinds. Pressing the row of the book that is open keeps all of it, as a kind's
  row does. **A sort is the kind's**, here and over the kind's own table.

**What becomes of an open book's page**, whether the change is made here or on disk:

| What happens | The page |
| --- | --- |
| Its file is renamed, or moved within the game | Stays. A book is known by its id |
| Its name changes in the file | The name changes, here and on the left |
| It is in no file any more: deleted, moved out, or given another id | `Core rules is no longer in Emberfall.` with **See all books**, and on a narrow tab the way back. If the book comes back, so does its page |
| Its only file cannot be read | The same, and `Something may be missing. See Problems.` |
| It is updated by an import | Drawn again on the same tab, with the search as it was |
| The last entry of the open tab goes | The tab goes, and the one that took its place opens, or the last. Whoever was in the table is on that tab. With no tab left it is an empty book, with focus on its name |
| It gains its first entry of a kind | That tab comes in its place in the order, and the kind leaves the `[...]` menu. The open tab stays open, unless the entry was saved from a form opened here: then its tab is the one gone back to |
| A kind is deleted | Its entries are not listed any more, so the tab goes and the counts fall |
| Editing is allowed or taken back | The line, the lock and the buttons change. The tab, the search and the rows stay |

An unsaved entry adds no tab and no row. It is under **Unsaved**, and a saved one with text waiting says **Not saved**
on its row, as in a kind's table.

### The page of all books

**[B]** Its title is **Books**, over `12 books in Undertow library`. **New book** and **Import a book** are at the top,
the second as the one that leads. Under them is a table with a row for each book, in the left side's order:

| Column | It says |
| --- | --- |
| **Name** | The book, which is the row's one way in. Under it, muted, each of its files by its path in the game's folder, such as `homebrew/house-rules.sheetbook`. The file one was imported from is on the book's own page |
| **Holds** | A kind at a time, in the game's order: `3 spells · 2 knacks`, or `No entries yet`. Replaced entries count, and nothing here says that they are |
| **Replaces** | `2 in Core rules`, or `1 in Core rules · 1 in Gull relics`, or **Nothing** |
| **Editing** | A lock and **Read-only**, or **Allowed** |

- **A row only says what a book is.** **Allow editing** and **Update from a file** are on the book's own page, one press
  away. The owner took both off the rows after seeing them there.
- **A press anywhere on a row opens the book.**
- **Holds is the widest column**, 36%, and Name has 26%.
- **It is a real `<table>`** whose row header holds the name, and its headings are text: it does not sort. Up and Down
  move between the names, as between the rows of entries. A row has one Tab stop, its name.
- **It looks as the table of entries does**: muted cells, each first line level with that of the name.
- **From 620px of its own width the four are columns.** Below that they are one, in the same order under the name, with
  `Replaces 2 in Core rules` and `Editing allowed` in words, and nothing where it replaces nothing. The cells are what
  moves, and they keep their roles, which a changed `display` would drop. Nothing scrolls sideways. The page is as
  wide as the table of entries and not held to a form's 680px.
- **The head stays in view on a narrow tab**, with the way back and the title. The two buttons are on a line under it
  there and scroll away, so what stays is one line at any width. A wide tab has them beside the title and shows no way
  back, as over a table of entries.
- **With no books** it says `No books yet. Saving an entry makes one too.`

### A new book

**[B] New book** opens a small window: **Name**, the line `Saves to homebrew/house-rules.sheetbook`, **Cancel** and
**Save**. Enter saves. Nothing is made before **Save**, and nothing on **Cancel** or Escape. While the book is being
written the window stays: **Cancel** is disabled, and Escape and a press outside do nothing, since the write is not
called back.

- **A window and not a page.** It holds one short name, and it cannot be left for something else with text in it, so
  there is nothing to keep under **Unsaved**. A page would be a fourth kind of unsaved text, in the store, its reader,
  its rows and its forms, for one name. **New layout** asks for its name in a window too.
- **Save** writes the empty book (**Data and file model**), allows editing it, and opens its page, with focus on **New
  entry**. It is then the book saved to last, so a new entry begun from a kind starts in it.
- **No name:** `Give the book a name.`, with focus on the box. **A name another book has** is not refused: the window says
  which id this one is saved under, in the sentence the form of an entry uses. **A write that fails** says why in the
  window, which stays open with the name in it, and the permission is taken back.
- **Unsaved entries that wait for a new book of that name** go into it, as they do when the first of them makes it.

### Every state

| State | What it shows |
| --- | --- |
| No game | **[D]** `You have no games yet. A game holds the spells, items and other entries your sheets pick from.` *It was `No game is in "Sheetsmith compendiums" yet.`* Then what is wrong with a file there, **New game**, **Import**, unsaved new games and what could not be read. No left side |
| The game's folder is gone | Today's sentence. Unsaved text of it is still listed |
| A game with no kinds | On the right, or on a narrow tab's kinds screen, `Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.` with **Add kind**. On a wide tab **Add kind** is on the left too |
| A kind with no entries | `Emberfall has no spells yet.` with **Write the first spell** and **Edit fields** |
| **[D]** The same, where the kind has no fields either | The same sentence with **Add field**, which leads, and **Write the first spell**. **Edit fields** is over the table as always. **Add field** opens the kind's page with a new field begun and focus on its name, as the button there does. Where such a field already waits unsaved, it goes to that one and begins no other |
| A book with none of the kind | `Homebrew has no spells yet.` with **New spell** and **Clear filters**. **[C]** Of several ticked: `Blank pages and Homebrew have no spells yet.`, and past two `Blank pages, Homebrew and 2 more have no spells yet.` They are in the order of the **Book** list, whichever was ticked first |
| Only replaced entries are left | `All 3 spells in Core rules are replaced by other entries.` with **Show replaced entries** and **New spell**. Of one: `The only spell in Core rules is replaced by another entry.` With a search, or a filter other than **Book**: `3 spells match, and all are replaced.` **[C]** Several ticked books are named in the same way as in the row above |
| Nothing matches | `No spells match.` with **Clear filters** and **New spell** |
| Any of these four, where the game has problems | Also `Something may be missing. See Problems.` On a narrow tab that list is a screen away |
| The files cannot be read at all | Today's sentence and reason |
| **[B]** A book with no entries that may be edited | `House rules has no entries yet.` with **New entry**, which opens the app's menu of the kinds the book has no tab for, here all of them: **New spell**, **New knack**. They are the same items as in `[...]`, from one list, without **Allow editing**. After the first save **New entry** goes, and `[...]` has the rest. In a game of one kind the button is that kind's. There are no tabs, no search and no table. On a narrow tab the row that stays in view has only the way back |
| **[B]** The same, read-only | `Blank pages has no entries yet.`, with **Allow editing** alone in `[...]` |
| **[B]** A book that may be edited, with a tab for some kinds | **New spell** for the open tab, and in `[...]` a new entry of each other kind. With a tab for every kind, `[...]` has **Allow editing** alone |
| **[B]** The same, where the game has no kinds | The sentence and **Add kind** of a game with no kinds |
| **[B]** A book whose entries are all replaced | Its rows, each saying by what, and `2 entries, all replaced` under its name |
| **[B]** Nothing in a book's tab matches | `No spells match.` with **Clear filters**, and **New spell** where the book may be edited |
| **[B]** A book that is gone, or has a file that cannot be read | **A book's page** |

**A book with none of the kind** and **Only replaced entries are left** are now only of a kind's table, by its **Book**
menu. **[C]** By its **Book** button.

### Ways in, and what each lands on

| From | Lands on |
| --- | --- |
| The command | The tab that is open, as it is. A new one opens the game used last, on its first kind. A narrow tab shows the kinds |
| A game's own file in the explorer | The same, for that game. *Was the game's page* |
| A book's file | **[B]** The book's page, on its first tab with nothing set. A narrow tab shows it too. One of a book in several files opens the whole book. *Was the first kind it had, with **Book** set and **Filter** open* |
| A book's file with no entries, or in a game with no kinds | **[B]** The book's page, saying so. *Was the game's first kind with **Book** set, or the game* |
| A book on the left, or a row of the page of all books | **[B]** The book's page, the same |
| **Books** on the left | **[B]** The page of all books. *Was **Game settings*** |
| **Show the entries**, after an import or an update | **[B]** The book's page on the tab of the kind that was imported, with focus on the first row. *Was that kind with **Book** set* |
| A file that is not used | Today's page with its reason, beside its game's left side |
| The picker, **Open in compendium editor** | The entry. Back leads to its kind with no filters, on its row |
| The picker, **Write a new spell** | A new entry with the searched name |
| The layout editor, **Edit compendium** | The game on its first kind. *Was the game's page* |
| The layout editor, **Edit this kind** and **New game** | The kind's page, and the new game's form, as now |

**A game's file and Edit compendium clear an old search and old filters**, so nothing set for something else keeps an
entry out. **Show** and each kind's sort stay as they are, and so do all of them on every other way in but an entry's,
which clears them for its row. **[B]** A way in to a book leaves what is set over the kinds alone, since a book has its
own.

**The game used last** is kept on the device, by its id. It is the one something was last done in: a kind, an entry or
a page opened, a file selected, a game chosen, made or imported into. A tab that only comes back after a restart
counts for nothing until then. A tab with a game of its own opens that one, and so does a way in that names one. Where
the kept one is gone, or none was kept, the first is opened. A game that is not saved is never kept. Of two folders
with one id, the original opens, as for the tab's own state (`docs/features/compendium-file-type.md`, **Q7**).

**Back to Aramil** stays above everything while the tab was opened from a sheet. Selecting a file in the
explorer still leaves focus there.

**After a restart** the tab restores its game, page, kind and book, as now, and on a narrow tab whether the
entries or the kinds were showing. The search, the other filters, the sort, the scroll and what was open start
over. Unsaved text comes back as now. **[B]** It also restores the open book and its tab, behind an entry too, and the
page of all books. Where that kind is not in the book any more it opens the first tab, and a book that is gone says so.
A tab last saved with **Game settings** at its books opens the page of all books. **[C]** Every ticked **Book** comes back,
and a tab saved with one opens with that one ticked.

### Going back, and where focus goes

- **Opening an entry moves focus to its title**, on every width.
- **Choosing a kind** keeps focus on its row on a wide tab. On a narrow one it moves to the heading over the
  entries, and **Back to kinds** in the search row returns it to the kind's row. **[B]** A book on the left and the
  **Books** heading do the same, with the book's name or **Books** as the heading.
- **Back** is by place, not history. An entry and a kind's page lead to the kind's table. Everything else leads
  to the kinds on a narrow tab and to the table on a wide one, **[B]** or to the book's page or the page of all books
  where one of those is behind. In a game with no kinds it leads to that game's empty state, and is named **Back to
  Emberfall**.
- **[B] What is opened from a book's page goes back to that book**, and is named for it, **Back to Core rules**. That is
  an entry, a new one, **Edit fields** in the line about columns, and an import begun by **Update from a file**. So is
  what is opened from those in turn: **Edit a copy** of an entry of Core rules goes back to Core rules, on the row of the
  original. An entry of the book that is open goes back to it from **Unsaved** and from **Undo** in a notice too, on the
  tab of its kind. Any other entry from there, and every one opened from outside the tab, goes to its kind as before.
- **[B] An entry of a kind the book had no tab for**, begun from `[...]` or **New entry**, goes back once it is saved to its
  own new tab, on its row. A search that would hide the row is cleared, as for an entry opened from the picker. Left
  unsaved, or saved in another book by **Change**, it goes back to the tab that was open, with focus on `[...]`, or on
  **New entry** in a book that is still empty.
- **[B] An import begun on the page of all books goes back to it**, when it is done, canceled or left.
- **[B] On a narrow tab a book leads back to where it was opened from:** to the page of all books, as **Back to books**
  with focus on the book's row there, where it was opened from that page. Else to the first screen, as **Back to kinds**
  with focus on the book's row, which is always listed while the book is open. This is the one step that goes by history.
  Without it, whoever reads through twelve books on a phone would press **See all 12** after each. After a restart it
  leads to the first screen. The page of all books always does, to its heading. The first screen keeps its one name,
  **Kinds**, though it lists books too.
- **It returns to the same row, scroll, sort, search, filters and number of rows**, **[B]** and in a book to the same
  tab, with focus on the row. If the row is gone, focus goes to the one that took its place, or else to the search.
  The scroll is saved and put back, since a hidden element loses it.
- **After an entry is deleted**, the table returns by the same rule, and the notice has **Undo**, which opens
  the entry again.
- **Discard** on something saved keeps the page and shows the saved text, with focus on the title. On something
  new it goes back, with focus on **New spell** or **Add kind**, **[B]** or on what
  began it: `[...]`, on the tab that was open, or **New entry** in a book that has none.
  **Undo** in the notice opens the form again.
- **A question or a refusal** is still brought into view above the form and focused.
- **After a new game is saved** it opens with no kinds, and focus on **Add kind**.
- **[B] A row of the page of all books** opens the book with focus on its name, on every width, since the row is gone.
  **Cancel** in the window of a new book returns focus to **New book**.
- **When an import finishes**, the left side moves to the game it went into, where that is not the one there. The page
  after the import, its **Undo** and the focus stay as they are. One that failed, was canceled or is not finished moves
  nothing.

**Keyboard.** The order is the left side, then the right, as drawn. Over the table that is **Edit fields**, **New
spell**, the back arrow on a narrow tab, the search, **Filter**, then the line above the table and the headings. Down
from the search goes to the first row, the arrows move between rows, and Up from the first returns to the search.
Enter opens. Headings are ordinary tab stops. **[B]** On a book's page the order is its buttons, `[...]`, the tabs, then
the same from the search on. Nothing needs hovering or dragging, and what stays at the top never covers focus. **[C]** On a
wide tab the filters' buttons, and **Sort by** where it is there, take the place of **Filter** in both. On a narrow one they
follow it while it is open. **[D]** **More** is the last of them, and what is in its panel follows it while that is open.

**Touch.** Rows, headings, menus and buttons are at least 44px high on a coarse pointer. **[B]** So are the tabs, the
books on the left, the **Books** heading, and each row and button on the page of all books. **[C]** So are the filters'
buttons and each checkbox with its words, and on an entry's page its buttons, `[...]` and **Details**.

### Read-only, said once

A page whose book or game may not be edited has one block under its title: the label **Read-only**, one
sentence and the buttons. A kind whose fields are all the user's own has none, new or saved: what it says instead is
at its end (**A kind's page**).

**[C]** An entry's page has no such block any more (**A read-only entry's page**). Its two sentences below keep their words
and are in **Details**. The buttons that the first two rows name moved, and **Edit a copy** comes first in both.

- **An entry:** `Core rules is not changed here, since a newer copy of it would replace what you wrote. Your own
  copy is offered in its place when you pick.` with **Edit a copy** and **Allow editing**.
- **An entry of a book in a homebrew folder**, which nobody sends a newer copy of where it is the user's own: `Allow
  editing if My table is your book. If it is not, your own copy of this entry is offered in its place when you pick.`
  with **Allow editing** first, as that folder already had it.
- **A kind with a field that is locked:** `Fields from Emberfall cannot be changed here. What you add is saved in a book of yours.` with
  **Allow editing**. Its label is **Fields are read-only**, since an entry can still be added to it.
- **Game settings:** the same for the name.
- **[B] A book:** the line under its name, with **Allow editing** in its menu. The page of all books says it too, and
  changes nothing. Allowing asks first, taking it back does not, and neither writes a file.
- **A file of the user's own that cannot be written** keeps its reason and has no label, since allowing it would
  not help.

### A read-only entry's page

**[C]** From the top:

1. **The way back**, on a line of its own with a rule under it. It is a filled button, the same as on the form.
2. **The entry's name**, where focus lands. **Edit a copy** is at the right of it, or **Open my copy** where the user has
   one. It comes first in every folder and is a plain button, not an accent one.
3. **`[...]`** after that, named `More options for Cinder lash`. It is the app's own menu and holds **Allow editing** alone,
   never ticked here. It asks as it does now. After a yes the page is the form, with focus on the name, and after
   **Cancel** focus is on `[...]`.
4. **One line**, `Spell · Core rules · Read-only`, with the lock before **Read-only**, drawn by the code of a book's line.
   Where the game has no such kind it says the kind's id, as now.
5. **What needs action or changes what the picker offers**, under that line and only where it is so: that the file cannot
   be written, in a box with a border, and `Replaced by Foam step, with boots (My table)`, a plain line.
6. **A rule, the short fields** side by side, **and another rule**.
7. **The long texts**, then **Modifiers**.
8. **Details**, closed: one small muted line at the end.

The keyboard goes the way the page is read: the way back, **Edit a copy**, `[...]`, links in the long texts, **Details**.

**Widths.** The head and the short fields take the full width of the pane, however wide. The long texts, **Modifiers** and
**Details** keep to 680px, where text reads well. The form keeps to 680px as a whole.

**What stays in view is the way back's line, with its rule.** Today the name stays too. It no longer does, since the name,
its buttons and the line under it would take that room from every long text. **On a phone** the way back shows its words
beside the arrow, since it has the line to itself. The buttons go under the name where it does not fit on one line beside
them, at any width, and stay above the line with the lock.

**Short and long go by the field's type, never by its text.** Long text is long. Text, Number, Yes or no and List are
short. A short field that holds a long sentence stays in its place, its text wraps, and its row is as high as it needs.
By the text, a field would move from one entry to the next and in the form while someone types. Within each group the order
is the kind's.

- **A short field** is its name, small and muted, with its value under it. They are one list of names and values for a
  screen reader. Columns are equal and at least 150px, as many as fit, and the last row keeps them. There is one column
  below 560px of the tab, so on every phone.
- **A long value or list in a column** wraps and makes its row higher. It never widens its column, and a word longer than
  the column breaks.
- **The kind's first Long text field shows no heading.** Its name is a heading that only a screen reader hears. Every
  other long text has its name as a heading that is seen, also when the first is empty and not drawn. **Modifiers** has
  one too. All are one level under the entry's name. A heading that is seen is as large as the text and bold, with 24px
  over it and 8px under it, so it goes with what follows. A paragraph has 16px.
- **A field with no value is not drawn**, as now, and leaves no gap. A value of the wrong type counts as none, as now.
- **Two rules never meet.** With no short field there is one rule. With no long text and no Modifiers, the second is left
  out, and **Details** follows the short fields.
- **A list** is its items with commas between them. **Modifiers** is one a line. Yes or no is
  **Yes** or **No**, as in the table's column. The rest is as now.
- **Pictures and links** are only ever in long text, and are drawn as now: made safe, links to notes inert, web links open.
  What was made safe is still said over the text.
- **What the kind does not declare** is not said here, as now. The form says it.

**Details** is the browser's own disclosure. It holds the sentence of **Read-only, said once** for that folder, then
`Spell in Core rules, as core-rules/cinder-lash` with the id to copy, as now. It is closed each time a page opens, and
stays as it is, with its focus, when the same page is drawn again.

**Every state, and where what the box said and did is now.** Nothing is dropped:

| State | The line | Beside the name | Above the fields | In **Details** |
| --- | --- | --- | --- | --- |
| A book that may not be edited | `Spell · Core rules · Read-only` | **Edit a copy**, `[...]` | | Its sentence, the id |
| The same, in a homebrew folder. *Allow editing led* | The same | The same | | The homebrew sentence, the id |
| The user has a saved copy of it | The same | **Open my copy**, `[...]` | `Replaced by …` | As above |
| Their copy is not saved yet | The same | **Edit a copy**, which opens that copy, as now | | As above |
| Another book replaces it | The same | **Edit a copy**, `[...]` | `Replaced by …` | As above |
| A book that may be edited, whose file cannot be read or written | `Spell · My table` | Nothing, as now, since neither would help | The reason, and `Replaced by …` where so | The id |

**These do not come to this page**, and stay as they are: an entry with unsaved text opens as its form, in a read-only
book too, where **Save** is refused with **Allow editing** beside the reason. An entry that is gone, left out or discarded
when it is opened is a page of one sentence. **The game's own permission never makes an entry read-only**. Only its
book's or its file does. The way in, from a kind, a book, a sheet, **Unsaved** or an import, changes only where the
way back leads.

**Allow editing** is ticked only on the book's own page, which is still where it is taken back.

### A kind's page

- **Fields that cannot be changed are one box for each source**, with where they come from said once and a line
  for each field: `Level · Number · Column and filter`. This settles the first backlog row, which measured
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
- **Under Fields:** `The table has room for up to five columns. The rest are under the name.`
- **A saved kind with no entries offers the next step**, above its fields: **Write the first spell**, and
  **Use it in a layout** with `To pick spells on a sheet, choose Emberfall under Compendium in the layout editor.
  Then choose Spell under "Pick from compendium" on a Record set.` The button opens the layout editor as its
  command does, and changes no layout.
- **[D] Where that kind has no fields, the two are under Fields and not above it.** So the first thing to do is **Add field**,
  after `No fields yet. An entry of this kind has only a name.`, and no page has two buttons of that name. It goes by the
  saved kind, so nothing moves while a first field is typed. Once that is saved they are above the fields.
- **[D] A kind in a read-only game leads with Add field too.** A field can be added to any kind, and goes into a book of the
  user's own, as the end of the page says. Where that file cannot be written, the save is refused
  with the reason, as now.

### A new entry, and Save

- **[C]** The kind's fields are the short ones, then the long ones (`compendium-entry-editor.md`, **The editor**).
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

The old game's page without its kinds: the name, whether the game may be edited, and **Deleted lately**.

**[B] The books left it.** What their list said is on the page of all books, and what it did is on each book's own. There is no line here that points there,
since **Books** is on the left beside it, or one step back on a narrow tab.

### Plurals

`pluralInSentence` gains three rules, by the end of the word: `ss`, `x`, `z`, `ch` and `sh` add "es", any other
"s" adds nothing, and a consonant and "y" becomes "ies". So Species, Feats, Classes, Abilities, Spells and NPCs.
It is English only, as before. A kind named "Feats" still reads **New feats** for one entry, so the name's field
on a kind's page gains `Name one of them, such as Spell or Feat.`

### The line a picked record came from

**[D]** An opened record that was picked ends with `From Lantern ward (Core rules)`. **That line is now a button that opens the
entry in the compendium editor.** Its words do not change.

- **Only for an entry that is found**, one that another replaces included, since it is still in its book and its page says
  what replaces it. An entry that is gone, a game that is not there and a file that could not be read stay plain text.
- **It looks like the line it was**: small and muted, with an underline that is always there, since a finger has no hover. Its
  hint is `Open in compendium editor`, the words the picker has. It is at least 44px high under a finger.
- **By keyboard** it is a Tab stop, the last in the opened record. Enter or Space opens the entry.
- **It opens as the picker's own button does**: in the one editor tab, which keeps what was unsaved there, with **Back to
  Aramil** over it.
- **The way back puts focus on the line of the record that was pressed.** Two records can come from one entry, so it is found
  by its place in the note's list as well as by its tie. If the record at that place has another tie or no such line, focus
  goes to the first line with that tie, and if there is none to **From compendium**, as from the picker. Without that, focus
  would be at the foot of the list, out of sight.
- **Where nothing can open the editor it stays text.** A snapshot and a compare draw no such line at all, as now.
- **The answer can be old.** The line is asked for as the record opens. If the entry went after that, the editor says that it
  is gone, as for any other way in.
- **Focus survives an edit.** An edit draws the sheet again and puts focus back at once, by counting the controls of a list.
  The answer about the entry comes later. So three things must hold, and how is the builder's to choose:
  - Focus on this line is on it again after an edit. So something there can take focus before the answer comes: a button that
    is out of sight but not `hidden`, or the line drawn at once from the last answer.
  - Focus on a control of a later record is on that same control, whether the answer has come or not and whatever it is. So
    the answer changes nothing in the count.
  - Once the answer is plain text, no Tab stop that cannot be seen is left. Focus that was on it goes to the button that opens
    and closes the record.

  `.sheetsmith-record-source:empty` hides the line until it has words, and no longer matches once a button is in it. That rule
  changes too, so that a line with no words yet takes no room.

A component may not know the editor. So what it is given to ask the compendium with, `CompendiumContext`, gains one optional
member that opens an entry by its tie. The sheet's view gives it, from the `edit` it already gives the picker.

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

**[B]** replaces in the same three: the books of the game's page (`compendium-entry-editor.md`, **Q1**, **The editor**),
what a book's file opens (`compendium-file-type.md`, **Q2**), and where **Update from a file** is and what **Show the
entries** opens (`compendium-import.md`).

**[C]** replaces, in `compendium-entry-editor.md`, **Which button leads** under **Q1** and the form's order in **The
editor**. The first is still how the sentence is chosen, and how **Change** picks the books it offers to allow.

**[D]** replaces, in the same file, the text with no game (**The editor**) and the name **Offer as a filter**, and in
`docs/features/compendium.md`, **Q2**, what the line of a picked record does where the entry is found (**The line a picked
record came from**). The import's part is in its own document.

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
- **[B] A new book** is a file in the game's `homebrew` folder, named for its id, and the format does not change:

  ```json
  {
    "book": {
      "id": "house-rules",
      "name": "House rules"
    },
    "entries": []
  }
  ```

  The reader takes that text today with no problem to report, and the editor's own writer adds an entry to it. Both were
  tried with the code as it is. The fixture's Blank pages is such a book, and a book the editor makes for a new kind has
  the same empty list beside its `kinds`. What is new is only when one is written: **Save** in **New book**. The id and
  the file's name are chosen as for any new book, so neither is one that is there, and `ownBooks` gains it as it does now.
- **[B] The tab's saved state** gains one more optional key, for the open book and its tab. `book` stays the kinds' **Book**
  menu. An older state opens as before.
- **[C] In that state, `book`** is a list where more than one is ticked. One is still the plain text it was, so either
  opens as before. Nothing else here is stored: no file, note or setting changes.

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

**[B]** The names of new files are the builder's to change.

| Module | Job |
| --- | --- |
| `src/editor/compendium-book-facts.ts` | New. What a book comes to: how many entries it has of each kind, replaced ones too, which kinds it has none of, how many of all of them are replaced, and how many its own replace in each book. Also which six are listed, and the words for all of these. Taken from `compendium-game-form.ts` in part. Imports nothing from `obsidian`, and every place that says a number asks it |
| `src/editor/compendium-open-book.ts` | New. The book that is open: its tab, its settings, whether it was opened from the page of all books, what led away from it, and which tab opens where the open one goes |
| `src/editor/compendium-book-head.ts` | New. What is over a book's table: its name, the line, the buttons, `[...]` and the tabs. The fourth file that may import `Menu`, for a list of commands with nothing to fill in. One list of the kinds the book has no tab for fills both `[...]` and **New entry** |
| `src/editor/compendium-books-page.ts` | New. The page of all books |
| `src/editor/compendium-new-book.ts` | New. The window that asks for a name |
| `src/editor/compendium-entry-table.ts` | Of a kind or of a book. A book has a `TableSettings` of its own, which `compendium-open-book.ts` holds, so nothing set over the kinds is touched. The book that is open is no `Shown`, so an entry opens over it and goes back to it by the code there is |
| `src/editor/compendium-kinds.ts` | Also the books, their heading and **Import a book** |
| `src/editor/compendium-page.ts` | `Shown` gains the page of all books. `GamePart` keeps only `deleted` |
| `src/editor/compendium-game-form.ts` | Loses the books |
| `src/editor/covered-top.ts` | Also marks the row that stays in view while something is behind it, for its line |
| `src/editor/compendium-editor.ts` | Which place is behind a page, what the way back is called, and `showEntries` and a book's file landing on its page |
| `src/interaction/tab-keys.ts` | New. The arrow keys of a strip of tabs, for a book's and the sheet's. Taken from `components/tab-set.ts`, which the editor cannot import |
| `src/interaction/row-keys.ts` | New. The arrow keys between the rows of a table, for the entries' and that of all books. Taken from `compendium-entry-table.ts` |
| `src/compendium-file-place.ts` | A book's file is a book, in a game with no kinds and with no entries too. It chooses no kind any more |
| `src/compendium-writer.ts`, `src/parse/compendium-edit.ts` | Make an empty book, by the way every new book is made |
| `src/view/compendium-editor-view.ts` | The new key of the saved state, and the old state of **Game settings** at its books |

**[C]** The names of new files are the builder's to change.

| Module | Job |
| --- | --- |
| `src/compendium-filters.ts` | New. The filters the picker and the editor share: a button for each with its words, its checkboxes, one list open at a time, the arrow keys, what closes a list, and whether an entry matches. Taken from `compendium-picker-filters.ts`. Whoever uses it gives where the buttons go, the elements a list is laid from and must stay inside, what scrolls with it, the start of its class names and of its ids, whether a button has an arrow, whether a press outside closes a list, whether an open one holds its button, and what to call at a tick and as a list opens or closes. A value has words of its own beside it, so **Book** can go by id |
| `src/compendium-picker-filters.ts` | Keeps what is the window's: **Filter** and what takes the list's place, the count, **Clear**, the way back, and Escape, which needs the window's `Scope`. The same class names, words and keys as before |
| `src/editor/compendium-table-filters.ts` | New. The table's row of them, **Filter**, **Sort by** and **Show replaced entries**, taken from `compendium-entry-table.ts`. Escape is heard on the row itself, since a tab has no window to close |
| `src/editor/compendium-entry-table.ts` | Its settings hold several values for each field, and several books |
| `src/editor/compendium-more.ts` | New. A button that opens a list of commands: the `[...]` of a book and of an entry, and **New entry** of an empty book. Both menus of `compendium-book-head.ts` move here, so it imports `Menu` in that file's place and there are still four, for that file's reason: commands with nothing to fill in |
| `src/editor/compendium-entry-page.ts` | The page above, with no box. `compendium-read-only.ts` stays for a kind and for **Game settings** |
| `src/editor/compendium-entry-details.ts` | New. **Details**, for the page and the form |
| `src/editor/compendium-entry-form.ts`, `-entry-notes.ts` | The form's order, and its notes in two places: above the fields and after them |
| `src/editor/covered-top.ts` | Measures what sticks at the width, as **Filter buttons** says, and marks it while something is behind it |
| `src/editor/compendium-editor.ts` | Every refresh builds the page of a read-only entry anew. Where it is the same entry, it hands the new page whether **Details** was open, before it puts focus back. Also gives the tab's state one book or several |
| `src/view/compendium-editor-view.ts` | Reads one book or several |

The sort uses `orderEntries` as it is. The left side reuses the editor's rows and the disclosure the problems
use.

**[D]** The names of new files are the builder's to change.

| Module | Job |
| --- | --- |
| `src/compendium-filters.ts` | A filter may be drawn somewhere else than the rest, with its list in place there. One list is open at a time over all of them, and what is ticked keeps one order. It counts values or names them, by what its place answers for its width. The picker asks for none of it |
| `src/editor/compendium-table-filters.ts` | Which filters are behind **More**, its button and count, the panel, and where **Sort by** goes. There is still one set of them: on a narrow tab the stylesheet shows the panel's content in place, and hides **More**. The panel's role and name come and go as it opens and closes. A resize moves focus also where no list is open. The key `more`, by which focus is put back, is already that of **Show 100 more** |
| `src/editor/compendium-entry-table.ts` | One line per cell with `revealWhenTruncated`, **Add field** in an empty kind |
| `src/editor/compendium-kind-next.ts`, `-kind-form.ts` | Where the next steps go in a kind with no fields, and a page that opens with a field begun |
| `src/editor/compendium-editor.ts` | The words with no game |
| `src/types.ts`, `src/view/compendium-context.ts`, `src/view/sheet-view.ts` | The new member of `CompendiumContext` |
| `src/components/record-set.ts`, `src/styles/sheet.css` | The line as a button that keeps focus and the count of controls, and the `:empty` rule. `sourceLine` in `picked-record.ts` keeps its words |
| `src/styles/compendium-editor.css` | The panel, one line per cell, and the line over the table on a narrow tab, with its line height |
| `src/view/compendium-editor-view.ts` | The way back to that line, by the record's place and its tie. It is not kept past a restart |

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
      says `3 spells, all replaced · 2 knacks`. **Superseded by [B]:** the file opens the book's page, which shows them,
      and the line under its name says that all are replaced. The page of all books says only how many there are.
- [x] Each row of **Every state** and of **Ways in** has a test with its words or its landing place. **Superseded by [B]**
      for a book's file and **Show the entries**. Its new rows are under **The book pages**.
- [x] Opening an entry and going back restores the row, scroll, sort, search, filters and number of rows. With the
      row gone, focus is on the next one.
- [x] An unsaved new game is in the game menu and under no game's **Unsaved**. Every other unsaved text is listed by
      name whatever the filters say.
- [x] A read-only page says so once. Emberfall's Spell page says where its fields come from once, not seven times.
- [x] A new entry's first control after its name is the kind's first field, and the file is named at the end.
      **Superseded by [C]:** its first short field, where it has one.
- [x] **Save** is `aria-disabled` in each case with nothing to save, and not for a copy, a searched name or a
      converted value. Focus stays on it after a save. Pressed on a new thing with nothing typed, it marks the name.
- [x] Every page has the way back in its head, the four that are no form included. Focus on it survives a redraw.
- [x] On a narrow tab the search row starts with a button named **Back to kinds**, for a kind with no entries too, and
      pressing it returns focus to the kind's row. On a wide tab it is not shown.
- [x] After an import into another game, new or there already, and after an update, the left side shows that game's kinds
      and counts with the import's page still open and focus on its title. A failed, canceled or unfinished import moves
      nothing.
- [x] A game's file, a book's file and **Edit compendium** leave the search and the filters empty but for a book file's
      **Book**, the table at its top, and **Show** and the sort as they were. **Superseded by [B]** for a book's file only.
- [x] A tab with no game opens the one used last, after a restart too, and the first where that is gone. A restored tab
      and a way in that names a game open their own. Restoring keeps nothing, and neither does a game not saved yet.
- [x] The line above the table names the sort after its count, marked for the widths where that column is under the
      name, and never for Name. The stylesheet hides it by the queries that show the column.
- [x] The search is called `Search spells`, `Search species` and `Search NPCs`, by its placeholder and its accessible
      name alike.
- [x] An entry of a book in a homebrew folder says to allow editing if the book is the user's, and any other keeps its
      sentence. **Superseded by [C]** for where it says so, which is in **Details**.
      A kind with a field from a read-only game says **Fields are read-only**. One that is all the user's own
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
      **Superseded by [B]** for the left side and **Game settings**, which the vault check now shows.
- [x] A table at 480, 720, 1000 and 1400 never scrolls sideways, and each value shows once.
- [x] A kind with seven filter fields shows five columns and the rest under the name.
- [x] At 380 with text at 1.5, **Add kind** is in sight, and a long entry scrolled to its end still has its back
      arrow and **Save**. **Superseded by [B]** for **Add kind**, which it holds there at the default text size.
      A long read-only entry, and a long page after an import, still have the back arrow.
- [x] At 380, with a table of 100 rows scrolled to its end, the search row's back arrow is in view and 44px each way.
- [x] Forced colors shows the open kind, the sorted heading, the focus, and **Problems** open.
- [x] At 380, a table sorted by Level, highest first, says so above its rows. At 1200 the heading does, and the line does
      not.
- [x] The search row has one line under it, with the menus closed and open, and at a scroll. What comes next is clear of
      it: 6px to the count, or 8px to the menus. **Superseded by [B]:** the line is there only at a scroll.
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
- [ ] In Emberfall workshop, **allow editing** on each book in **Game settings**, then the two rank changes. **Superseded by
      [B]:** it is in the `[...]` menu of each book's own page.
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

| Kind | Columns and filters | Other fields | Count | Replaced |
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
entries and **Edit a copy** on the others'. **Superseded by [C]:** **Edit a copy** comes first on all of them. The run also adds
one kind and one book (**Its additions to Tidewater archive**), and **[D]** one more kind (**Its addition to Tidewater archive**).

**[B]** The vault check of this name reads these files now, so build them again after changing one by hand. Rows below
that the book pages change have the new words, and what was there after *Was*.

**What to press**, in this order. A search, **Book** and **Show** stay on from one kind to the next, so a row says when
to clear them. The game's own file selected in the explorer clears the first two by itself. Run **Open compendium editor** and
choose Tidewater archive.

| Press | Expect |
| --- | --- |
| Nothing | Spells 4, Species 3, Feats 4, Rumors 4, Relics 5, Creatures 400, Vows 0, and **Add kind** under them. **Books** with **See all**, then Bestiary 400, Core rules, revised 4, Core rules 18, Blank pages 0 and My table 2, each with a lock, **Import a book**, and no **Problems**. *Was **Books** 5* |
| **Spells**, then **Show** | `4 spells` and `4 replaced hidden`. Then 8 rows, four of them saying **Replaced**. Press **Hide replaced** to go on |
| `core-rules.sheetbook` in the file explorer | The page of Core rules: `Read-only · 18 entries`, five tabs, and on Spells three rows that say by which book, with no line over them. *Was the spells with **Filter** open on Core rules* |
| `blank-pages.sheetbook` there | `Blank pages has no entries yet.` *Was `Blank pages has no spells yet.`* |
| **Spells**, search for `gull`, then `system.sheetbook` there | `4 spells` again, with nothing in the search and **Book** on **All** |
| "Foam step, with boots", then the way back | `Allow editing if My table is your book.` and the rest of that sentence, with **Allow editing** first. **Superseded by [C]:** that sentence is in **Details**, and **Edit a copy** is beside the name |
| **Edit fields**, then the way back | **Fields are read-only**, and `Fields from Tidewater archive cannot be changed here.` |
| **Species**, then **Feats** | Those words, with no second "s". The buttons say **New species** and **New feats** |
| **Rumors** | Name and Book only. The line about columns comes once **Allow editing** is on for the game |
| **Relics**, then drag the tab narrower | Five fields as columns on a wide tab, and Charges and Tags under the name. More move there as the table narrows, and nothing scrolls sideways. Under 720px the kinds leave and the table takes their room, so a column may come back |
| **Creatures**, then **Level** twice | 100 rows and `Showing 100 of 400`. Ashen ibis first, then with every row shown, the 40 with no level last |
| Search for `heron`, open the third, go back | `20 of 400 creatures match`. The same row has focus, with the search still set |
| Clear the search, and make the tab as narrow as a phone, about 400px | The line above the rows says `400 creatures, by Level, highest first`. Any wider than about 470px, the heading says it and the line does not |
| Scroll to the end there | The back arrow is in view beside **Search creatures**, with a line under them. It leads to the kinds, on **Creatures** |
| Make it wide again, then **Vows** | `Tidewater archive has no vows yet.` and **Write the first vow**. The form ends with `Saves to a new book, Homebrew` |
| **Books** | The page of all books. Core rules holds `3 spells` and then its other kinds. Blank pages says `No entries yet`. Core rules, revised replaces `3 in Core rules`, and My table `1 in Core rules, revised`. *Was in **Game settings*** |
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

## What the first brief says that the code does not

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

The rest of that brief's list was found in the code as described. **Not verified:** the 428px in a 618px column, which
needs the running app. Widths and heights here that are not measured, such as 13 kinds and 220px, are arithmetic for
the harness to confirm.

## The book pages

**[B]** The third run, agreed and built on 2026-12-30. The design is in the sections above, where each part is marked. This is what only this run
needs.

### What the owner decided on the book pages

On 2026-12-30 the owner approved the full design with these four decisions, and made one change to it, the fifth.

**1. Many books: list six, always with the open one, and say `See all 12` on the heading.** A
second list that scrolls beside the kinds' would let every book be there, but on a phone it is a list that scrolls in a
side that scrolls. The cost is one more press for the seventh book on, and a sixth row that changes with what is open.
Six rows also take room from the kinds on a wide tab (**The left side**).

**2. Replaced entries: a book always shows them, says by what, and counts them.** The page answers
what is in the book, and a book with every entry replaced would else open to an empty table. The numbers in the owner's
picture count this way too. The cost is that one table follows two rules, and the numbers of a kind and its books do not
add up. **The left side** says what each counts. **Holds** said how many are replaced, until the owner had it say only
how many there are.

**3. A book's file in the explorer opens the book's page.** It is what the file is, and the kind
filtered to a book was the nearest thing there was. **Show the entries** after an import goes the same way, since it is
the same code and the same question. The cost is that two sets of checks change, not one: `compendium-editor-ways.test.ts`
and the vault check `compendium-file-type`.

**4. New book asks for a name and writes an empty book on Save, never before, in a small window and not on a page.**
A page would need a fourth kind of unsaved text, which is far more than one name is worth.
It is not only a second way to make a book: saving a first kind or field, and an import, make one now. The cost is a
book that can stay empty, and no **Undo**. It is deleted in the file explorer, as any book is.

**5. The `[...]` menu of a book that may be edited offers a new entry of each kind the book has no tab for.** The design
had left this out. An empty book offered every kind under **New entry**, and that choice was gone after the first save.

### Its smallest version

A row for each book under **Kinds**, and a book's page with its line, its tabs and the table without **Book**. An entry
goes back to it. **Books** and Game settings stay as shipped.
**It gives up** the page of all books and what it says of replacing, **New book**, **Import a book**, the limit of six, and
**Update from a file** and **Allow editing** on the page itself. It is less than the brief asks, so it was not chosen.

### Its acceptance criteria

`npm test`, `npm run lint`, `npm run build`, `npm run docs:build` and `npm run harness` pass. The last only builds: no
criterion here is held by the harness and no picture comes from it.

Held by tests:

- [x] The left side lists the kinds, **Add kind**, the **Books** heading, a row for each book with its count and lock, and
      **Import a book**, in that order. A book's accessible name says read-only and its count.
- [x] With twelve books, six are listed and the heading is `Books, see all 12`. Opening the twelfth lists it sixth. With
      six it is `Books, see all`, and with none the heading and **Import a book** are there.
- [x] One press on a listed book opens its page. The row alone has `aria-current`, with an entry of it open too.
- [x] A book's count is the sum of its tabs and includes replaced entries. A kind's count is as before. A book in two
      files has one row, one page and one count.
- [x] A replaced entry's row says only the book that replaces it, once where two have one name. Its button's accessible name
      says the entry too.
- [x] The search row is marked while something is scrolled behind it, and not at rest.
- [x] The line under a book's name has each part only where it applies: read-only, the file, the count, all replaced.
- [x] Each kind the book holds has a tab, in the game's order, with the roles, names and keys in **A book's page**. A book
      of one kind has one tab.
- [x] A book's table has no **Book** column, menu or detail, and no **Show**. Each replaced entry is a row that names what
      replaces it.
- [x] A search and a filter set in a book are not set over a kind, nor the other way. Another tab keeps the search and
      clears the field menus. Another book starts with none.
- [x] **New spell** in a book saves into that book, where another was saved to last. A read-only book has none, and neither
      does its `No spells match.`
- [x] From a book that holds only spells, an entry of another kind can be started from the book's page, is saved into that
      book, and its tab appears. Going back is on that tab, on the entry's row, with a search that would hide it cleared.
- [x] `[...]` offers a new entry of each kind the book has no tab for, in the game's order, and **New entry** in an empty
      book offers the same. A read-only book's has **Allow editing** alone. **Discard** returns focus to what began it.
- [x] **Allow editing** in the menu asks, and taking it back does not. Neither writes a file. The page keeps its tab,
      search and rows.
- [x] An entry opened from a book goes back to the same tab, row, scroll, sort, search, filters and number of rows. So do
      a copy made from it, a kind's page and an import opened there.
- [x] The page of all books says each book's files, what it holds, what it replaces and where, and whether
      it may be edited. A row has one control, its name, and opens its book.
- [x] **Replaces** counts what is replaced by `replaces` and by `updates`, each entry once and by its book, and not a book
      that is absent.
- [x] Game settings has the name, its permission and **Deleted lately**, and no book.
- [x] **New book** writes nothing before **Save**. **Save** writes the bytes in **Data and file model**, marks the book as
      the user's and opens it on **New entry**. An empty name, a taken one and a failed write each say so in the window.
- [x] A new book takes in an unsaved entry that waits for a new book of its name.
- [x] Each new row of **Every state** and of **Ways in**, and each row of the table of what becomes of an open book, has a
      test with its words or its landing place.
- [x] A restart restores the open book and its tab, and the page of all books. A state saved before this run opens as it
      did, and one with Game settings at its books opens the page of all books.
- [x] Every shipped test about what a save, a delete, an undo and an import write passes with the same bytes.
- [x] The new fixture's test reads its files as the plugin does, and finds the counts, the order and the replaced entries
      in its recipe, with no problems, and the same files on every run.

Held by `npm run vault:check -- compendium-editor-layout`, a new check over both fixtures, on desktop and in phone mode:

- [x] Tidewater archive: a listed book opens in one press, and each tab of Core rules shows as many rows as its count.
- [x] Bestiary: sort by Level, search, show more rows, scroll, open a row far down, and go back to the same row and scroll,
      with focus on it.
- [x] By keyboard alone: from the left side to a book, along its tabs, to an entry and back, then to the page of all
      books and a book from there, whose **Allow editing** is allowed and taken back.
- [x] Undertow library: `See all 12`, an open book beyond the sixth, and an update of Gull spells that asks first, says one
      new and one changed, and comes back to the book.
- [x] **New book**, its first entry, and the file's bytes after each. The check puts back the folder and the settings.
- [x] From a book that holds only spells, Bell songs with editing allowed, an entry of another kind can be started from the
      book's page, is saved into that book, and its tab appears.
- [x] On a phone: one screen at a time, and the way back from an entry, a book and the page of all books, with focus where
      **Going back** says. **Allow editing** and **Update from a file** are pressed on a book's page. Every row, tab and
      button is at least 44px high. Nothing scrolls sideways.
- [x] On a phone, **Add kind** is in the first screen of Undertow library as it opens. On desktop, with eight
      kinds and twelve books, one of them with a name on three lines, in a column 618px high: at least six kinds are
      whole (five since `docs/features/compendium-variables.md`), the next one
      shows under the fade, the list scrolls to the last kind, and **Add kind** is in sight without
      scrolling.
- [x] Pictures of the left side, the page of all books, a book, an imported book, an empty book and one all replaced, on
      desktop and phone, in the four theme combinations of `docs/WORKFLOW.md` § Gates.
- [x] Two more pictures, which the owner asked to see at the land stop: the left side on desktop with twelve books and
      eight kinds in a column 618px high, to judge whether six books leave the kinds enough room, and the **Editing**
      column of the page of all books, with a book that may be edited and a read-only one.
- [x] In the tables of a kind, of a book and of all books, muted text reads at least 4.5:1 in the four theme
      combinations. The first line of each cell is level with that of the name within 1px, also in the row of a
      book that was imported, in one with a replaced entry, and with a name that wraps.
- [x] On a desktop in the default theme, the measures of **A book's page** over a book's table, and the first of them on the
      page of all books, hold within 2px. The 35px to that page's headings and the 236px of the left side were measured, at
      35.4 and 236, and no check holds them. A row of one line is 31 to 34px
      high in a book's table and a kind's, **Holds** is 36% and Name 26% within 1%, and the plus signs start within 1px of the
      names over them. The search row's line is there with rows behind it and gone at rest, and nothing moves as it comes.

Also in the vault:

- [x] `compendium-entry-editor`, `compendium-file-type`, `compendium-import`, `compendium` and `safe-entry-text` pass.
      `compendium-file-type` and `compendium-import` press **Update from a file** on the book's page, and the first finds
      that a book's file opens that page.

By the owner, on the pictures and in the vault:

- [x] The arrangement is that of the two pictures given.
- [ ] Each line of **What to press**, here and for Tidewater archive, gives what it says.

### Its vault fixture

**Undertow library**, a game with twelve books, only in the throwaway vault. `node vault-check/compendium-books-fixture.mjs`
builds it from this recipe, through `buildFixture`, so it writes nothing over a file that is there and into no vault but
the one `SHEETSMITH_TEST_VAULT` names. It is there for what Tidewater archive has none of: more than six books, an
imported one, one in two files, and one replaced as a whole by another. Its name sorts last, so it is opened first only
once it was used last. Every name is invented.

In `Sheetsmith compendiums/Undertow library/`, `system.sheetbook` has the id `undertow-library`, the name "Undertow
library" and eight kinds, in this order. Each also has "Text", long text with one sentence in each entry:

| Kind | Columns and filters | Count | Replaced |
| --- | --- | --- | --- |
| Spell | Level (number), Paths (list) | 18 | 4 |
| Relic | Slot (text) | 8 | 1 |
| Feats | Tier (number) | 0 | 0 |
| Species | Size (text) | 0 | 0 |
| Rumor | None | 3 | 0 |
| Creature | Level (number) | 0 | 0 |
| Boat | Crew (number) | 0 | 0 |
| Vow | Rank (number) | 0 | 0 |

The books, in the order they are read and listed. An id is the name by the editor's own rule unless the row gives one:

| File | Book | Holds | Count |
| --- | --- | --- | --- |
| `almanac.sheetbook` | Almanac | Spells: Dawn ledger (level 0), Moon tally (1). Rumor: Two tides in one day | 3 |
| `bell-songs.sheetbook` | Bell songs | Spells: First peal (1), Last peal (3) | 2 |
| `core-rules.sheetbook` | Core rules | Spells: Slow lantern (1), Rope of tide (2), Gull shade (0), Ink veil (3), Low bell (1), Salt door (2). Relics: Brass plumb, Reed compass. Rumor: The ninth wharf moved | 9 |
| `deep-charts.sheetbook` | "Deep charts of the outer banks, with soundings", id `deep-charts` | Relics: Long lead, Wax chart | 2 |
| `homebrew/empty-shelf.sheetbook` | Empty shelf | Nothing | 0 |
| `homebrew/house-rules.sheetbook` | House rules | Spells: "Slow lantern, by hand" (1), which replaces `core-rules/slow-lantern`, and "Gull call, twice" (2), which replaces `gull-spells/gull-call`. Relic: Kitchen sextant | 3 |
| `homebrew/night-notes.sheetbook` and `homebrew/night-notes-more.sheetbook` | Night notes, one book | Spell: Candle hush (0), in the first. Rumor: Someone reads the lamp log, in the second | 2 |
| `imported/gull-relics.sheetbook` | Gull relics, imported from `gull-relics.json` | Relics: Feather pin, Cracked egg, Wind spoon | 3 |
| `imported/gull-spells.sheetbook` | Gull spells, imported from `gull-spells.json` | Spells: Gull call (1), Gull eye (2), Gull step (0), Gull wake (1), Gull wing (3) | 5 |
| `imported/old-spells.sheetbook` | Old spells, with no `import` key | Spells: Eel light (1), Kelp knot (2) | 2 |
| `imported/tide-spells.sheetbook` | Tide spells, with `"updates": "old-spells"` | The same two, by the same ids: Eel light (2), Kelp knot (3) | 2 |
| `wreck-list.sheetbook` | Wreck list | Relic: "Brass plumb, raised", which replaces `core-rules/brass-plumb` | 1 |

- **Paths** goes round Tide, Bell and "Tide, Bell" as a list of two, and **Slot** round hand, belt and pack, in the order of
  the table.
- **The two `import` keys are written in full** by the script: `list` is the root, `name` and `id` are of those names, and
  each field comes from a key of its own id. They leave out `left`, so the book counts as changed since and an update asks
  first.
- **`Undertow sources/gull-spells.json`**, outside the compendium folder, is a list with the same five spells but for Gull
  wing at level 4, and a sixth, Gull hour (2).
- **Every book and the game are read-only as built.**

**What to press.** Run **Open compendium editor** and choose Undertow library.

| Press | Expect |
| --- | --- |
| Nothing | Eight kinds, with Spells 18, Relics 8 and Rumors 3. **Books** with `See all 12`, then Almanac 3, Bell songs 2, Core rules 9, Deep charts… 2, Empty shelf 0 and House rules 3, each with a lock, then **Import a book**. The long name wraps |
| **Core rules** | `Read-only · 9 entries`. Tabs Spells 6, Relics 2, Rumors 1. Slow lantern is muted and says `Replaced by House rules` |
| Right, twice, on the open tab | Relics, then Rumors, which has Name alone. Once more goes round to Spells |
| **Empty shelf** | `Empty shelf has no entries yet.` and no button. With **Allow editing** from `[...]`, which asks, **New entry** comes. It offers all eight kinds, and `[...]` the same eight over **Allow editing**. Choosing that again takes it back at once |
| `See all 12` | `12 books in Undertow library`. House rules replaces `1 in Core rules · 1 in Gull spells`, Tide spells `2 in Old spells`, and Wreck list `1 in Core rules`. Night notes has two files. None says what it was imported from. Each row ends in **Read-only** |
| **Old spells** there | `Read-only · 2 entries, all replaced`, and two rows that say `Replaced by Tide spells`. On the left it is the sixth book, and House rules is not listed |
| **See all 12**, then **Gull spells** | `Read-only · from gull-spells.json · 5 entries`, with **Update from a file** |
| **Update from a file**, with `Undertow sources/gull-spells.json` | It asks first, since the book counts as changed. Then 1 new and 1 changed. **Undo** on the page after it puts the file back, and is there only until that page is left. Update it the same way again, and **Show the entries** gives six rows |
| **Night notes** from there, **Allow editing** from its `[...]`, then **New spell** | The form ends with Night notes, whichever book was saved to last |
| **Bell songs**, **Allow editing** from its `[...]`, then `[...]` again | **New relic**, **New feats**, **New species**, **New rumor**, **New creature**, **New boat** and **New vow**, a line, and **Allow editing**, ticked. No **New spell** there, since the tab's button has it |
| **New relic** there, a name, **Save**, then the way back | It is saved in Bell songs. The book has a second tab, Relics 1, which is open with focus on the row, and `[...]` has no **New relic** |
| **New book**, "Harbor talk" | The window says `homebrew/harbor-talk.sheetbook`. After **Save** the book is open with **New entry**, and thirteen are counted |
| A narrow tab: `See all 13`, **Wreck list**, its entry, then back three times | The entry, the book, the page of all books on Wreck list, and the first screen on **Books** |
| `homebrew/night-notes-more.sheetbook` in the file explorer | The page of Night notes, with both tabs. Focus stays in the explorer |

To start again, delete the game's folder in the test vault and run the script.

### Its docs edits

- `docs/SPEC.md` §3.4: what an explicit save writes gains a new book with nothing in it. `README.md` says it too, where it
  lists when the plugin writes.
- `docs/UI.md` §9: **A tab in two halves, or one screen at a time** gains the book, the page of all books and where back
  leads from each. The table of entries gains the book's form of it and the page of all books. The strip of tabs gains its
  second place, with roles and keys shared and classes not. **Allow editing** is a checkbox only for a game now.
- `docs/PATTERNS.md`: in §2, the shared arrow keys in `interaction/`, how the check runner keeps the window drawing, and
  `compendium-book-head.ts` as the fourth file that imports `Menu`. In §5, that `covered-top.ts` also marks the search row.
- `site/guide/compendium.md`: finding your way (**Books**, a book's page, and that a book's file no longer clears a search),
  **Update from a file**, **Show the entries**, making a book first, and **Allow editing**, all on a book's page. `site/guide/guide.test.ts` follows its names.
- `docs/features/compendium-entry-editor.md`, `compendium-file-type.md` and `compendium-import.md`: a line at the top of each
  part named under **What this replaces**.
- `docs/features/vault-check.md`: how a run keeps the window drawing, which this run's checks needed. `docs/BACKLOG.md`
  loses the row about a hidden window, which that settles.
- `vault-check/compendium-editor-layout-fixture.mjs`: its header said that no check reads it. It changed with the check.

### Its commit boundaries

The plan had the book's page, the page of all books and **New book** as three. They are one, since they were built and
checked together and share most of their files. The harness's code is in it, as what it presses moved.

1. `test: Keep a vault check going when its window is covered`. The check runner, and `vault-check.md`.
2. `refactor: Share the arrow keys of a tab strip`. Taken out of the sheet's tab set, with no change there.
3. `feat: Open a book to its entries, by kind`. A book's page, the page of all books and **New book**. The checks of the
   next commit press what this one moves, so `compendium-file-type` and `compendium-import` fail in the app between them.
4. `test: Check the book pages in the vault`. The new fixture and check, and the three checks that change:
   `compendium-entry-editor`, `compendium-file-type` and `compendium-import`.
5. `docs: Describe the pages of books`. The guide, `README.md`, `SPEC.md`, `UI.md`, `PATTERNS.md`, this file and the three
   older ones.

### Deliberately not in it

- **The entry page's design, a next and a previous entry, and new filters.** The brief leaves them out. The filter buttons
  in the picture are not built. **Superseded by [C]** for the page and the filters.
- **Importing several kinds into one book**, and **Use it in a layout** on a book.
- **Sorting or searching the page of all books.** Trigger: a game with several dozen.
- **Renaming or deleting a book.** Both are done to its file, as now. The brief does not ask.
- **Choosing which six books are listed**, or listing those used last. A list that moves is harder to learn than one more
  press.
- **Undo for a new book.** It is one file with nothing in it.
- **An older count kept beside the new one.** The left side no longer says how many books there are until there are more
  than six. The page does.

### What its brief says that the code does not

- **"Tidewater archive suits this."** It has no imported book, and nothing in it may be edited as built. So it cannot show
  **Update from a file**, `from …` or **New spell** in a book. Undertow library has the first two, and the checks allow
  editing for the third.
- **"Today a book is made by saving its first entry."** Also by saving a first kind or a field, and by an import. The first
  two write a book with an empty list of entries already.
- **"Held by `compendium-editor-ways.test.ts`."** The vault check `compendium-file-type` holds what a book's file opens too.
- **"The same table"**, with "its settings already hold a book". That setting is a filter, and it shares its search with
  the kinds. A book needs settings of its own, or opening one would change what is set over a kind.
- **The picture's Editing column** has no switch, and its rows no **Update from a file**. The text asked for both. They were
  built there, and the owner then chose the picture: both are on the book's own page. So is `From <file>`, which was a third line
  under the name and is not in the picture.
- **"Add kind always in sight"** does not hold on a phone with six books and many kinds, unless the kinds scroll in a box of
  three rows. **The left side** gives them eight.

**Measured in the app**, on a tab of 1190 by 656 in the default dark theme: a side of 236px, 27px from the middle of the
title to that of the line under it, 39px from there to the tabs, 37px from the search row to the headings, and rows of
32px. The page of all books has columns of 26, 36, 19 and 19%. In a column 618px high Undertow library has six whole kinds
and most of the seventh, with a list 209px high for rows of 30px. On a phone of 380 by 800 nothing scrolls sideways, and no
button or field is under 44px, on that page and on a book's.

## The entry page and the filter buttons

**[C]** The fourth run, agreed by the owner on 2026-12-30, built, and approved on 2026-12-31. The design is in **Filter buttons**, **A
read-only entry's page** and `docs/features/compendium-entry-editor.md`, **The editor**. This is what only this run needs. No model
question is open: nothing is stored differently but the tab's own state.

### The owner's five questions

**The owner chose the full design and all five answers on 2026-12-30**, and gave the arrangement, which is in the sections
above. **The height of the filter buttons was settled**: on the pictures of a kind with seven filters, the owner kept them as
they are on a tab of 720px, so nothing is folded behind **Filter** on a wide one. **Superseded by [D]:** from five on, all but
three are behind **More**.

**What the owner settled later that day**, each written where it belongs above:

- A file that cannot be written is said in a box with a border, and `Replaced by …` is a plain line.
- The way back is a filled button, the same as on the form.
- After **Stop replacing it**, focus is on the form's title.
- A yes or no is **Yes** or **No** on the page to read, and stays in lower case in the filters.
- A field with no values keeps its filter button.
- An open list stays under its button on a wide tab, and no tick moves anything over the table. On a narrow one the table
  keeps its height while a list is open.
- An open list may lie over the count and **Clear filters**, and their line stays above the table (2026-12-31).
- Under a finger the first tick and the last untick move the table no more than they do by a mouse. The phone part of
  `compendium-editor-layout` checks it (2026-12-31).

**1. Where does the read-only sentence go? Into Details, and Edit a copy comes first everywhere.** The line under the name says
that the entry is read-only, and the sentence is about why. *Against:* a user who meets their own homebrew book on a second
device, where it is not allowed yet, is offered a copy they do not want. *Cost:* small. A copy writes nothing before
**Save**, its form says `Replaces … (My table)`, and **Allow editing** is one press away. *The other way:* keep the
homebrew sentence alone above the fields.

**2. What stays above the fields? What needs action, or changes what the picker offers.** On this page: a file that cannot
be written, and `Replaced by …`. On the form: its messages, the lines about replacing, and **Stop replacing it**.
*Against:* those entries keep a line or two there. Two of the form's notes do neither and move to its end, still in sight:
what another person needs to use the book, and what no field shows. *Cost:* whoever stops at the last field may miss them.

**3. Does the form put short fields side by side too? Yes, in wider columns than the page's.** A form that kept one column
would put the same field in another place once a book is allowed. *Against:* a message under one box makes its row taller
than the boxes beside it need. They stay level at the top, so nothing shifts sideways. *Cost:* a new entry's fields are not
in the kind's order where a long text is between short ones.

**4. Where do Sort by and Show replaced entries go on a wide tab? Headings sort, and the line above the table keeps
Show**, as suggested. *One change:* **Sort by** stays at the end of the filters wherever a column has no heading. The brief
names a sixth field, but on the narrowest wide tab the second field already has none. *Cost:* **Sort by** comes and goes as
the tab is resized.

**5. Share the picker's filter code or copy it? Share the button, its words, its checkboxes and the matching.** What is tied
to a window stays with the picker. The rule for one list that opens and closes is long, and a copy would drift from it at the
first fix. *Against:* the shared part has to be told where it stands and what differs there, a dozen things in all
(**Modules**), and the picker's code moves though nothing changes for its users. *Cost:* one picker test read the source of
that file for the events it listens to, and has to ask the filters themselves.

### Its smallest version

Not chosen. The read-only entry with its one line, **Edit a copy**, `[...]` and **Details**, and its short fields side by
side. The form's id line at its end. The table's menus become checkboxes that take several values, and stay behind **Filter** at
every width.
**It gives up** the buttons beside Search, the form's fields side by side, and any change to **Sort by** and **Show
replaced entries**. It meets every line of the brief's scope but the fifth, and that one in part.

### Its acceptance criteria

`npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass. No picture and no criterion comes from the
harness. Its code still has to build.

Held by tests:

- [x] On a read-only entry, the parts before the first field are, in order, the way back, the name, **Edit a copy** or
      **Open my copy**, `[...]` and the line, whose lock is before **Read-only**. Then only the reason about a file and
      `Replaced by …`, where those are so. There is no `-read-only` box.
- [x] Each row of the states of **A read-only entry's page** has a test with its line, its buttons, what is above the fields
      and what is in **Details**.
- [x] **Edit a copy** is the first button for a book in a homebrew folder too. No button of the page is an accent one. Both
      sentences keep their words.
- [x] The kind's first Long text field has a heading that is only heard. Every other has one that is seen, also in an entry
      with nothing in the first, and so does **Modifiers**. Each is one level under the name.
- [x] A kind with no short field, an entry with no long text and no modifiers, and one with neither, have the rules that
      **A read-only entry's page** gives them.
- [x] `[...]` has **Allow editing** alone, without a tick. A yes opens the form with focus on the name. **Cancel** puts
      focus back on the button. Neither writes a file.
- [x] The page and the form have the short fields first and the long ones after, each in the kind's order, for a kind that
      mixes them. A Text field with a long sentence stays among the short ones.
- [x] A field with no value, or one of the wrong type, is not on the page. The form has every field.
- [x] **Details** is closed when a page opens, is the last thing on the page, and keeps open, with its focus, when the files
      change under it. A new entry has none.
- [x] On the form, the lines about replacing and **Stop replacing it** are above the fields. The two notes and **Details**
      are after them, and **Delete** or `Saves to …` keeps its place after those. After **Stop replacing it** focus is on
      the title.
- [x] **Save** with two things wrong goes to the one that is first on the page. Only the name, a number, a modifier and the
      book can be wrong, so no test can tell this from the kind's own order.
- [x] A kind's table has a button for each filter field in the kind's order, then **Book**. A book's has the same without
      **Book**. **Superseded by [D]** from five on.
- [x] Two ticked values of one filter list the entries of both, and two filters leave only what matches both, in a kind and
      in a book. An entry with no value goes once that filter is set.
- [x] A button's words with none, one, two and five ticked. It has no arrow, and the picker's still has one.
      **Superseded by [D]**: in the row it counts them (**A set filter counts its values in the row**), and where its list opens in
      place it has an arrow (**An open filter is one card**).
- [x] Going back from an entry keeps every tick, in a kind and in a book. Each row of **What is kept** has a test.
- [x] Two books of one name are two boxes with their ids, and each filters its own.
- [x] A ticked value that goes from the files is let go, and one still there stays ticked.
- [x] A tick keeps the list open and focus on its box, and the live region says the new count.
- [x] On a wide tab a button keeps its size while its list is open, says its name alone where its values do not fit, and has
      all of them in its accessible name. A press outside lets it go only once that press is over. On a narrow tab, and in
      the picker, no button is held. **Superseded by [D]**: every button of the editor has one size while its list is open, and counts its values.
- [x] Once a list has closed, by a press outside, a redraw or the tab's own close, nothing it listened with is left on the
      document or the window. With the tab in another window, a press there closes the list.
- [x] Where a wide tab turns narrow with focus in an open list, focus is on **Filter**.
- [x] Enter opens, the arrows move, Escape returns to the button, and one list is open at a time. A press outside closes it,
      unless the tab is narrow.
- [x] With **Book** on two books that have none of the kind, the sentence names both.
- [x] `Filter (2)` counts two set filters, and neither ticks, the sort nor **Show replaced entries**.
- [x] A tab saved with one book, in the old form, opens with it ticked. One saved with two opens with both.
- [x] The picker's own tests pass with no change but the one named below.
- [x] Every test about what a save, a delete, an undo, a copy and an import write passes with the same bytes.
- [x] The fixture's test finds the new kind, its book and its counts, and the other counts as they were.

Held by `npm run vault:check -- compendium-editor-layout`, on desktop and in phone mode:

- [x] Voyages: tick two values of Crew, and see the entries of both. Open one, go back, and find both ticked with focus on
      the row. The same on the book's page.
- [x] By keyboard alone: from Search to a filter's button, tick two, Escape, on to a row, open it, and back. Escape leaves
      the tab as it was.
- [x] On desktop the buttons are at the right of Search and end where the table does. They stay in view with it at a scroll.
      An open list ends inside the tab and scrolls to its last value. That nothing focused is behind them is held by
      `compendium-entry-editor`, which goes back with Shift+Tab from the last row of a kind to its first filter.
- [x] Search is at least 200px wide wherever it shares its line. Where the buttons do not all fit beside that, it has the
      whole line and none is beside it. Both are measured, at a width where they just fit and one where they do not, and
      again with one set. **[D]** *Ticked values made the difference there.*
- [x] Over the kind and over the book, on a tab where the buttons just fit: with Crew open, tick 2, 4 and 7 one by one. After
      each, the list's left and top are at its button, the ticked box has moved by no more than 1px, no button has moved or
      grown, and none is over another, cut off or past the edge. Then Escape, **[D]** and they stay beside Search. *They wrapped.* The same from nothing
      set, with the list closed by a press on **Escorted**, on **Clear filters** and on a row: each does what was pressed.
      Pictured with the third value ticked, on both.
- [x] Far down 400 creatures, a tick takes the table to its top, and the open list and its box stay where they were.
- [x] The count and **Clear filters** are in the line above the table, at both of those widths.
- [x] On a phone the search row, with the way back and **Filter**, is in view with the table scrolled to its end and the
      filters open.
- [x] Relics, with its seven filters and **Book**, on a tab of 720px, the narrowest wide one: how high the part that stays
      in view is, and how much of the tab that leaves for the table, is measured and pictured, with nothing set and with
      every filter set. Wrapped buttons take that room from the table. The owner has seen the two pictures and keeps the
      buttons as they are. **Superseded by [D]:** three of them and **More**.
- [x] **Sort by** is there where a column has no heading and not where all have one, at three widths of the tab.
- [x] On a phone the table's top is the same before the first tick, after it and after the last untick, to under 1px, with
      the list open and with it closed. **Clear filters** is there after the tick alone, and is 44px high.
- [x] On a phone the filters are behind **Filter**. After a tick low in a list, that box is still where it was. A press on a
      row with a list open opens that row.
- [x] A read-only voyage on desktop, at two widths of the tab: the head and the short fields are as wide as the pane. Each
      column is at least 150px, all are equal, and one more would not fit. Its long texts and **Details** are 680px at the
      most, and so is **Modifiers** of Lantern ward in Emberfall workshop. The whole form is too, with more than one short
      field to a row.
- [x] Each name of a short field is above its value, smaller and muted. The long sentence of Terms makes its row higher and
      its column no wider.
- [x] The way back is on a line above the name, with a rule under it, and is in view with the page scrolled to its end. The
      name is not. There is a rule over and one under the short fields, and **Edit a copy** and `[...]` end at the right
      edge of the pane.
- [x] On a phone there is one short field to a row, on the page and on its form, and the way back shows its words. For
      Slow boat to Reedmouth the buttons are under the name and above the line. Nothing scrolls sideways.
- [x] On a phone every button, each checkbox with its words, `[...]` and **Details** is at least 44px high.
- [x] The line, the names of the short fields and **Details** are the theme's own muted color on the page's own ground, in the
      four theme combinations. That pair reads 4.54:1 at the least (`docs/UI.md` §6). The words of a filter's button and of
      each value in its open list are the normal color, there too, and so is **Show replaced entries** on a phone.
- [ ] In forced colors a set filter is told by its words, which the step reads. That a box, its tick and the focus can be
      seen is judged by eye, on the picture the step takes.
- [x] Pictures of a read-only voyage, its form, the table with a list open over a kind and a book, and **Details** open, on
      desktop and phone, in the four theme combinations.

Also in the vault:

- [x] `compendium` passes with no change, which is the picker's proof. `compendium-entry-editor`, `compendium-file-type`,
      `compendium-import` and `safe-entry-text` pass with only the changes named below.

By the owner:

- [x] The two pictures of Relics, before the reviews: whether the filter buttons take too much height at 720px. They do not,
      and stay as they are.
- [ ] The arrangement is that of the pictures given, seen side by side, in light and dark, on desktop and phone. **Duplicate**
      and the links to the entries before and after are not in it.
- [ ] Each line of **What to press** below gives what it says.

### The tests and checks that change

Everything not named here passes as it is.

| File | What it pins today | What it becomes |
| --- | --- | --- |
| `compendium-entry-form.test.ts`, **an entry that is read-only** | The box's text, and **Allow editing** as the main button in a homebrew folder | The line, the sentence in **Details**, **Edit a copy** as the first button in both, and no accent button |
| `compendium-entry-form.test.ts`, **a saved entry's kind** | `Charm in My table, as` in the notes above the fields | The same words in **Details** |
| `compendium-entry-sequences.test.ts` | Which form is open, read from the id in those notes | Read from **Details** |
| `compendium-editor.test.ts`, which button leads | Two buttons, and their order by folder | One button in every folder, with **Allow editing** in `[...]`. The folders now choose only the sentence |
| `compendium-editor.test.ts`, asks once, then the page is a form | A press on **Allow editing** | The same item chosen in `[...]` |
| `compendium-editor.test.ts`, **the table** | The **Book** menu set to one book | One box ticked, and unticked |
| `compendium-entry-table.test.ts`, **Filter** | The menus, their order with **Book** first, `aria-expanded` and `Filter (n)` | The buttons, **Book** last, and the same two on a narrow tab. The cases of **Sort by** and of **Show replaced entries** keep what they expect |
| `compendium-editor-ways.test.ts`, `compendium-open-book.test.ts`, `compendium-kinds.test.ts` | A menu set by its key, `menu level` and the like | A box ticked. What each expects of the rows, the search and the counts stays |
| `compendium-writer.test.ts`, **the tab over it** | That setting menus and pressing **Allow editing** asks for no write | The same with boxes ticked and `[...]`. It finds the menus by their place, so left alone it would test nothing |
| `compendium-editor-view.test.ts` | | Gains the two forms of `book` |
| `compendium-picker-filters.test.ts`, its last case | The list of events in the source of `compendium-picker-filters.ts` | What the picker's filters listen to, with a list open and at a press outside it. The files of a row and of the preview are still read. A new case says that a button has its arrow. `filterWords` is imported from where it now is |
| `compendium-editor-layout-fixture.test.mjs` | The kinds, the books, the counts and the one missing value | The same, with Voyage, Voyages and the two values left out there |
| `isolation.test.ts` | The four files that import `Menu` | `compendium-more.ts` for `compendium-book-head.ts`, both of whose menus move. Still four |
| `compendium-import-page.test.ts`, the book that was imported | **Edit a copy** as the accent button | That it is there |
| `covered-top.test.ts` | The search row alone | Gains the filters, beside the row, under it and scrolling away |
| `src/compendium-filters.test.ts` | | New. The shared filters on their own: their words, one list at a time, the keys, what closes a list, a button that is held, and what is listened for |
| `compendium-entry-page.test.ts` | | New. What an entry's page and its form show, and in what order: the head, the rules, the short and the long fields, **Details** |
| `compendium-form-field.test.ts` | | Gains the class of a line that has a button |
| `styles.test.ts` | | Gains five cases: no rule for the bare name of a line under a box, since the line over a table has such a name too. The height of a held button under a finger. The color of the values. The size of a heading and the room over it. The height of the line over the table, by a mouse and under a finger |
| `src/test/compendium-editor-tab.ts` | | Gains one helper that ticks a filter's box |
| `src/test/obsidian-stub.ts` | | Gains `onWindowMigrated`, and a way to move an element to another window |
| `src/test/listeners.ts` | | New. What is still listened for on a document or a window |
| `harness/compendium-editor-pane.ts` | Two states set the menus | They tick boxes, so that it runs. No picture is made of it |

| Vault check | What it reads today | What it becomes |
| --- | --- | --- |
| `compendium-entry-editor`, focus is never behind what stays at the top | Opens **Filter** on desktop and goes back to it with Shift+Tab | Goes back to the first filter's button. Its phone step stays |
| `compendium-entry-editor`, the same step | Whether what has focus is clear of the search row, in a table 200px high | Whether it is clear of the row and the filters, and whole where it is one of them. The table is as high as leaves its first row out of sight, however many lines the buttons take |
| `compendium-entry-editor`, the four themes | The id's contrast above the fields, and **Filter** open on desktop | Opens **Details** first, and one filter's list |
| `compendium-file-type`, what a file opens | The words of the **Book** menu, `All` | The words of its button, `Book`. On a book's page there is still none |
| `compendium-editor-layout` | The search row, its line and the measures over a table | The same measures with the buttons in the row, and the new steps above |

Two helpers are new in the checks. `linesOver`, in `compendium-editor-drive.mjs`, finds a line under a box that lies over
another field, and `expectApart`, in `compendium-editor-layout`, brings such lines out on the form of a voyage and asks
that none does. `vault-check/page-code.test.mjs` is new too, and runs with `npm test`: it parses the code each check sends to the
page, so that a mistake in it is found before a run in the app.

`safe-entry-text` finds an entry's fields by a class, and reads the long texts and what was made safe inside it. That class
stays, on what holds the short fields and the long ones.

### Its additions to Tidewater archive

One kind after Vow and one book, in the same script. Every name is invented. Undertow library does not change.

**Voyage** mixes ten short fields and two long ones, so that grouping them shows. In the kind's order:

| Field | Type | Column and filter |
| --- | --- | --- |
| Season | Text | Yes |
| Log | Long text | |
| Crew | Number | Yes |
| Ports | List | Yes |
| Escorted | Yes or no | Yes |
| Captain | Text | |
| Cargo | Text | |
| Days | Number | |
| Hull | Text | |
| Terms | Text, one long sentence | |
| Flag | Text | |
| Aftermath | Long text | |

`voyages.sheetbook`, Voyages, holds six. **It is the sixth book**, and the last by its path, so all are still listed
and the heading is still **See all**:

| Entry | Season | Crew | Ports | Escorted |
| --- | --- | --- | --- | --- |
| Slow boat to Reedmouth | Autumn | 4 | Reedmouth, Gull point | yes |
| The lantern run | Winter | 2 | Gull point | no |
| Nine days of fog | Autumn | 4 | Reedmouth | |
| A load of bells | Spring | 7 | Bellwick, Reedmouth | yes |
| The long way home | Summer | 11 | Bellwick, Gull point, Reedmouth | no |
| Back before supper | Spring | 2 | Gull point | no |

- **Terms** of Slow boat to Reedmouth: "The crew is paid in salt and lamp oil on the first dry morning after landing, unless
  the captain has sung on deck, in which case nobody is paid and nobody complains."
- **Log** and **Aftermath** are three short paragraphs in that entry, the first with a list and a link to a note, and one
  sentence in the others.
- Every field has a value but two: **Flag** of The lantern run, and **Escorted** of Nine days of fog.

**What to press**, after building the files again. The first row replaces that of the table above:

| Press | Expect |
| --- | --- |
| Nothing | As above, with Voyages 6 after Vows, and Voyages 6 last under **Books**, after My table |
| **Voyages**, then **Crew**, and tick 2 and 4 | **[D]** `Crew (2)`, and `Crew: 2, 4` with the mouse resting on it, `4 of 6 voyages match`, and the list still open |
| **Season**, and tick Autumn | The first list closes. Slow boat to Reedmouth and Nine days of fog are left |
| **Escorted**, and tick yes. **[D]** It is behind **More** | `Escorted: yes`, **[D]** `More (1)`, and Slow boat to Reedmouth alone |
| Open it | `Voyage · Voyages · Read-only`, with **Edit a copy** and `[...]`. Nothing else is above Season. The ten short fields are together between two rules, Terms on several lines. Then Log with no heading, and Aftermath under its name |
| **Details** | Why it is read-only, and the id |
| The way back | All three filters are as they were, with focus on the row |
| **Clear filters**, then **Voyages** under **Books**, and **Crew** | No tick. This is the book's own, and it has no **Book** button |
| **Spells**, **Book**, and tick Voyages, then Blank pages | `Blank pages and Voyages have no spells yet.` |
| **Allow editing** from the `[...]` of a voyage | It asks. Then the form, with the same grouping, and **Details** near its end |
| A tab as narrow as a phone | One field to a row, and the filters behind **Filter** |

### Its docs edits

The guide and `guide.test.ts` are written with the feature. `/land-it` writes the rest.

- `docs/UI.md` §9: **A filter that takes several values** gains its second place, what differs on a tab, and the shared
  module. **A table of entries to open one from** says filters beside the search, not menus. **A tab in two halves, or one
  screen at a time** says what stays in view with the search. **A checkbox a list or a form draws itself** gains the
  filters' boxes. A new row for an entry to read: what stays in view, short fields side by side by type with the name over
  the value, the widths, which long text has no heading, **Details** last.
- `docs/PATTERNS.md`: in §2, `compendium-filters.ts`, and `compendium-more.ts` in the place of `compendium-book-head.ts`
  among the files that import `Menu`. In §5, that `covered-top.ts` measures whichever row sticks.
- `docs/features/compendium.md`, **The filters**: a line that the editor follows these rules, and where its own are.
- `docs/features/compendium-entry-editor.md`, **Q1**, **Which button leads**: a line that it is replaced.
- `site/guide/compendium.md`: what **Show as a column and filter** (then **Offer as a filter**) gives, the first two points of **Find your way around**, **Change
  an entry that is read-only**, the first way of **Allow editing a book or a game**, which becomes the three dots on an
  entry's page, and the last sentence about a `homebrew` folder. `site/guide/guide.test.ts` follows.
- Comments in `compendium-own.ts` and the fixture's header. `docs/SPEC.md` and `README.md` say nothing that changes.

### Its commit boundaries

1. `refactor: Share the picker's filters`. The shared module and the picker on it, with no change for its users.
2. `feat: Open an entry on the entry itself`. The page, the form's order, **Details** and the shared menu button. Its message
   says that two checks in the app fail until commit 4: `compendium-entry-editor` from this commit, and
   `compendium-file-type` from the next.
3. `feat: Filter the editor's table by several values`. The buttons, the tab's saved state and what stays in view.
4. `test: Check the entry page and the filters in the vault`. The fixture and the checks, and `page-code.test.mjs`, which
   reads them. Both pass again.
5. `docs: Describe the entry page and the filter buttons`. The guide, `UI.md`, `PATTERNS.md` and the four feature specs.

### Not in this run

- **Duplicate, and a next and a previous entry**, though the pictures show them. **Reordering fields.** The brief says so.
- **Modifiers in words, the boxes of a kind and of Game settings, the import page, any file format.** The same.
- **`Replaces …` on a read-only entry, and `Replaced by …` on a form.** Neither is said there today. Trigger: a user
  asking which of two entries the picker offers.
- **What a read-only entry holds that no field shows.** It is not said today either.
- **A count beside each value, a search inside a long list, and filters kept after a restart.** The picker has none of them.
- **A way to filter by no value.** The menus had none.

### What this brief says that the code does not

- **An entry is never read-only because of its game**, only because of its book or its file.
- **"Replaces"** is only ever on the form, and **"Replaced by"** only on the page to read. The brief lists both for both.
- **"A filter field past the fifth column has no heading."** On a tab of 720px, so does the second.
- **`compendium-picker-filters.test.ts` cannot stay whole.** One case lists the events in one file's source.
- **Five more test files set the menus** than the brief names. They are in the table above.

## More, one line per cell, and smaller items

**[D]** The fifth run, agreed by the owner on 2026-12-31 and built that day. The design is in **The table**, **Filter buttons**, **Every
state**, **A kind's page** and **The line a picked record came from**, and in `docs/features/compendium-import.md`, **The
page**. This is what only this run needs. No model question is open: nothing is stored differently, no file format changes and
nothing new is published to formulas.

**The owner's picture** is of the game Lamplight in the test vault: the kind Spells, with five filter fields (Level, School,
Casting time, Components and Classes) and **Book**, on a tab 1178px wide. All six have a column there. `Lamplighter's guide`,
`Ferryman, Lamplighter` and `Voice, Hand, Token` wrap, so most rows are two lines high. `vault-check/compendium-scale-fixture.mjs`
builds that game.

### What the owner decided

**The owner approved the full design on 2026-12-31**, with the first answer to questions 1 to 5. Also agreed that day:

- **No line over a book before the first tick** (question 6). It stays as agreed on 2026-12-30.
- The buttons go under Search together where they do not fit beside it, the four of a kind with **More** as well.
- The import page's headings are under **Name** and **Recognized by**, and there are none below 560px.
- Three more texts change with the switch's name (**The names**).
- After **Clear filters** focus is in Search, as before.

**1. What does More open? A panel with a button for each filter, its checkboxes under it, as on a narrow tab. Escape closes
the list, then the panel.** The lists are already drawn in place like that on a narrow tab, each button says what it is set
to, and a panel of three closed buttons stays short. *Against:* two presses to reach a value, where the first three filters
take one. *The other way:* every list open at once under its filter's name. It takes one press, but a kind with 12 books and
long lists is then a panel to scroll through each time.

**2. Are the name and the line under it cut too? No, both wrap.** The name is what people look for, and the line is the only
place a phone shows those values. The picker does not cut a name either. *Against:* rows on narrower tabs stay taller than one
line. With five fields all of them have a column only from 880px of the table's own width, which is less than the tab's by the
left side. Below that each row has a second line. *The other way:* cut the name alone, which leaves a phone no way to read the
end of it in the table.

**3. When is "Recognized by" open? When it warns.** Few people have to think about it. *Against:* a wrong guess is easier to
miss, and it cannot be changed at a later update. So the closed line says what was guessed: `Recognized by index`. The brief
said "or needs a choice", and it never does: it falls back to the name. It warns in one case, ids that are only numbers, and
those are never guessed, only chosen. So it is closed in nearly every import. The design is in `compendium-import.md`.

**4. Which "From" lines open something? Only an entry that is found. The others stay text.** They have nothing to open. Where an
entry is gone and others replaced it, the line names those, and they could be opened. But several names in one sentence would
each need a button of 44px, so they stay text.

**5. What is said with no game? `You have no games yet. A game holds the spells, items and other entries your sheets pick
from.`** It says what a game is for, to somebody who has never made one. *Against:* it no longer names the folder. That matters to
whoever has games, and whose **Compendium folder** setting names another folder: they read that they have none. The setting
itself and the layout editor's `No compendium is in "…" yet.` still name it, and a `system.sheetbook` in the folder that cannot be
read is still listed under the words.

**6. What stands over a book's table before the first tick? Nothing, as agreed on 2026-12-30.** The line comes with the first
tick, the search or the sort, and the rows go down by it then. *Not chosen:* a line that is always there and says how many
there are.

### The buttons over the table are two groups

**Decided by the owner on 2026-12-31**, from a drawing, after the pictures of the six checks. **Edit fields** and **New spell**
looked the same as the filters under them. All were gray boxes, so what does something and what narrows the table read as one
group of six or more.

- **What does something is filled. What filters is an outline.** The filters, **More**, those inside it, and **Filter** on a
  narrow tab have a 1px border in the theme's border color, no fill and no shadow. Their words are the normal color. With
  a mouse on one it has a light tint, 8% of the text color, and no other state gives it any. A press by a finger is answered by the list that opens.
- **New spell is the main button**, over a kind and over a book that may be edited, as **Import a book** is on the page of all
  books. **Edit fields** stays gray, and so do **Show**, **Clear filters** and **Update from a file**. The picker on the sheet does not change.
- **One main button at the most is in sight in the tab.** Where what is drawn under the head has one of its own, the one over the
  table is gray. This is read from what was drawn, each time the rows are, so there is no second list of the cases and it
  follows every change. Only a class changes on the button, so focus stays on it.
- **Nothing moves.** The border was there before, with no color. **Filter** had none until it was open, so at rest it is 2px wider
  than it was, and it is as wide open as closed. Search gives those.
- **A filter that is set has its border in the accent**, and so have **More** and **Filter** with any set. The words say it too. **The
  ring of the keyboard focus** is twice as wide and outside the border, so both are seen on a set filter, and on one that is
  not the border under the ring is still gray. On a card it is inside the border (**An open filter is one card**).
- **With more contrast asked for** the border is the muted text color, since it is the only edge (`docs/UI.md` §6). **One that is set has a
  second line inside its accent border**, in the normal text color, and no more room for it. In the accent alone it could look weaker
  than one that is not set: ITS Theme's is a dark red, and two lines of that are weak too.
- **In forced colors a filter is dashed and a set one is a line in the highlight color.** The fill of a button may be the page's own
  color there, so without it **Edit fields** and a filter would look alike. **Edit fields** keeps the app's own solid line.
- **In ITS Theme** the plain buttons get their fill and their shadow through the app's own rules and that theme's colors, so the same rule
  takes both away. **The tint is not the theme's hover color**, which is a red there: in the dark it is the main button's own, and
  the border of a set filter is lost in it.
- **Nothing cuts the ring of the first filter.** What hides the rows in the gap between Search and the filters was painted over the ring's
  left side. It is under what the filters hold, and still over the rows.

| What is in sight | The main button |
| --- | --- |
| A kind with entries, in the user's game or a read-only one, also where a search, a filter or hidden replaced entries leave no row | **New spell** over the table |
| A kind with entries, and only one book ticked in **Book** that has none of them | **New spell** over the table. The one under it is gray |
| A kind with no entries | **Write the first spell** |
| A kind with no entries and no fields | **Add field** |
| A book that may be edited | **New spell**, by the open tab |
| The same with no entries | **New entry**, or **New spell** in a game of one kind |
| A read-only book, with entries or without, and a book that is gone | None, as before. It has only `[...]`, and a gray **Update from a file** where it was imported |
| No kinds | **Add kind** |
| No games | **New game** |
| The page of all books | **Import a book** |
| The **Variables** page | By what is listed: `docs/features/compendium-variables.md`, **The main button** |
| A form, or the page after an import | Its own, such as **Save**. A page replaces the table, so what is over that is not in sight |

### A set filter counts its values in the row

**Decided by the owner on 2026-12-31**, from a second drawing. A set filter named its values and grew. With three set they took most
of the row, and Search was left with a quarter of it.

- **In the row on a wide tab a set filter says how many values are ticked:** `Level (2)`, as **More** does, and `Level (1)` with
  one. This applies to every kind, also with four filters or fewer.
- **Each button is as wide from the start as its largest count**, which is every value it offers, with its words in the middle. So
  no tick and no closing of a list changes the size of a button or of Search, and none of them moves.
- **The mouse resting on a set filter shows all its values**, `Level: 2, 7`, with no "and 1 more". That is its name, which Obsidian
  shows after a second, so a screen reader hears the same. A long one wraps at 300px. A filter that is not set has no such text.
  **While its list is open nothing is shown**, since the ticked boxes are in sight under it. Its name stays whole. **More** has no
  such text, open or closed: its words are its name.
- **Where a button has a line of its own it names its values as before, once its list is closed**: in the panel of **More**, on a narrow tab and on a phone.
  The words are there already, so no name and no hover text repeats them. With its list open it counts them (**An open filter is one
  card**). The picker on the sheet does not change.
- **One place decides it.** The stylesheet's container query at 720px says whether the tab is wide. The room for the count is in that
  query, and the code asks the same one for the words and the name. *Not chosen:* the words from the stylesheet, since the name of a
  button can only come from the code, and the two could then differ. **A tab behind another one keeps what it was**, since it has no
  width then and the query would say narrow. It is asked again as it comes back.
- **The buttons are wider at rest**, so they go under Search on a somewhat wider tab than before: by about 65 to 85px. The owner's
  Spells had them beside Search from about 795px. Now they go under it below about 888px in the default theme and about 906px in ITS
  Theme.
- **What held the size of an open button in the row is gone**, since nothing there grows. So is what held the height of one in the panel of
  **More** and what scrolled a narrow tab after one that grew, since an open one counts its values there too.
- *What it costs:* the words on the button are not in its name to the letter, `Level (2)` and `Level: 2, 7`. Both begin with the
  name of the filter, which is what somebody says to press it by voice.

### An open filter is one card

**Decided by the owner on 2026-12-31**, from a third drawing. In the panel of **More** the values of an open filter were in a box of
their own under its button. That box looked like the filters around it, so the values did not seem to be those of the one opened.

- **An open filter is one card**: one border round its name and its values, with no line and no gap between them. The name is the
  top of it, and a press on that closes the list. A closed one is the same card with the name alone.
- **Cards are 8px apart**, *6px before*, and a name and its values not at all.
- **Each has a small arrow at its right end**, down, and up while its list is open, in the muted color. It turns at once, with no
  movement. A screen reader is not told of it, since the button says itself whether it is open. No words go under it.
- **Set, the accent border is round the whole card**, open or closed. So is the second line with more contrast. In forced colors a
  card is dashed, and a line in the highlight color once set.
- **The ring of the keyboard focus is inside the name's part of the card**, 2px wide and 1px from its edge, on whichever part has the
  focus. Outside it would lie on the border and on the first value. In the row it is outside, as before. **A value reached by the arrow
  keys at the end of a panel or list that scrolls** comes 8px clear of its edge, which cut the ring of the last one.
- **The mouse on the name tints that part alone**, with the card's own round corners. On a value it tints nothing.
- **It holds wherever a list opens in place**: in the panel of **More**, on a narrow tab and on a phone. The row on a wide tab keeps
  its look, has no arrow, and its lists are still over the table. The picker on the sheet does not change.
- **One place decides it.** A card is what a filter is, and the container query at 720px takes that back for what is in the row. So
  the border, the arrow, the ring and the place of the list cannot differ about it.
- **A closed one is as high as it was on a desktop**, 30px. Under a finger the name's part is 44px high, so with its border the card is
  46px. A phone's buttons are pills. A card has the round corners of one that is a line high, however long its list.
- **An open one says its name and how many values are ticked**, `Classes (2)`, and `Classes` with none. They are ticked right under it,
  so naming them says nothing more. A screen reader hears them all, `Classes: Bellringer, Ferryman`. **Closed it names them**, on two
  lines where they need them. Decided by the owner on 2026-12-31, after a vault run in which `Classes: Bellringer, Ferryman` was 1px
  too wide in ITS Theme, and took two lines. *Not chosen:* a panel wider than 260px.
- **A tick still moves no box.** An open name has room from the start for its largest count, as a button in the row has, so it is one
  height whatever is ticked: also with a long name or very large text, where `Casting time` is on one line and `Casting time (1)` on
  two. Nothing measures or holds a height, and nothing is scrolled back. The name changes its height as its list opens and closes
  alone, before the focus goes to a value.
- **Opening one while another is open closes that one**, as before, so what is under it comes up. The name that was pressed
  is brought into sight, below the search row on a narrow tab. Then the focus goes to its first value, or to its first ticked one, which
  is brought into sight even where the name then is not.

### Its smallest version

Not chosen. **More** with its panel, one line for each value, and the line over a book. The words: the new name of the switch and the text
with no game. **It gives up** the phone's half of the first tick, the import page's headings and fold, **Add field** first, and
the line of a picked record. It meets items 1, 2, 4 and 8 of the brief and half of 3.

### Its acceptance criteria

`npm run lint`, `npm test`, `npm run build` and `npm run docs:build` pass. No picture and no criterion comes from the harness.
Its code is kept and still has to build. **The owner is asked before each vault run.**

Held by tests:

- [x] A kind with three filter fields has three buttons and **Book**, and no **More**. One with four has three buttons and
      **More**, which holds the fourth and **Book**. A book with four fields has no **More**, and with five it has.
- [x] With seven fields and **Book**, **More** holds the last four in the kind's order and then **Book**. A field that no entry
      has a value of is counted, and has its button in its place.
- [x] The words of **More** and of each button in the row are centered in the width they keep, and their digits are all as wide.
- [x] In the row on a wide tab a set filter says how many values are ticked, `Level (1)` with one, and is called by all of them
      in their order and own words, thirty of them too. One that is not set has its words for a name. The most it can say is
      every value it offers, and follows a file that adds or takes away one.
- [x] In **More** and on a narrow tab it says its values and has no other name while its list is closed. Open, it counts them, with
      none, one, two, three and more, and is called by all of them. It says them again as another opens, before the focus goes
      there. As one tab turns narrow and wide again, with
      nothing open, with a list open and with **More** open, the words and the name follow each time, and nothing is held.
- [x] **A filter whose list opens in place has one edge**, on the card and not on the button, and in the row on a wide tab on the button
      and not on the card. Its list has no edge, fill or margin there. The card has the accent once set, open and closed, and
      the second line with more contrast. The ring is inside it. The tint is on the name alone. An arrow is drawn there and
      nowhere else, is hidden from a screen reader, and is turned by `aria-expanded` (`compendium-filter-look.test.ts`).
- [x] No rule holds the width or the height of a button, and no code sets one. An open one in a card has the room of its largest count.
      What keeps room for it in the row is in the one container query that the code asks too.
- [x] The picker's buttons are byte for byte what they were, ticked and not.
- [x] The app's tooltip is off over a list and in the panel of **More** and over a button whose list is open, and on for the others
      in the row.
- [x] A tab behind another one keeps its words and names through a resize and a changed file, and its open list stays where it was. In
      sight again at the other width it says what it does there. One drawn before it was ever in sight counts until then.
- [x] With five columns and **Book**, the first number column with a name of five characters or fewer is 8% wide, in Latin, Greek or Cyrillic, and **Book** takes what
      it gives. Nothing gives with no such column, with fewer columns, in a book's table or under 880px.
- [x] `More`, then `More (1)` and `More (2)` with one and two of its filters set, and still `(1)` with several values of one.
      A sort, **Show replaced entries** and a filter of the first three do not change it.
- [x] **Sort by** is in the panel whenever **More** is there, after the filters, with the class that hides it where every
      column has a heading. With four filters it is at the end of the row.
- [x] A tick behind **More** filters at once and leaves the panel, the list and the focus as they are. The live region says the
      count. It is still ticked after an entry was opened and left, over a kind and over a book.
- [x] Two filters, one of them behind **More**, leave only what matches both. Each filter reads its own field.
- [x] Enter on **More** puts focus on the first button in the panel. Escape in an open list closes it with focus on its button,
      a second closes the panel with focus on **More**, and a third does nothing. Tab past the last control closes the panel.
- [x] A press outside closes the panel and its list. One on a button of the first three closes it and opens that list. One on
      **Sort by** or between the buttons in the panel closes nothing.
- [x] With the panel open and focus in it, a changed file leaves focus on **More**, and a tab that turns narrow leaves it on
      **Filter**, as it does with focus on **More** and the panel closed. A tab that turns wide leaves it on **More** from a
      list whose button is now in there, from such a button with its list closed, and from **Sort by**. The same where the
      browser let go of the focus first, and not where a press on nothing did. Focus on one of the first three buttons stays
      as the tab turns wide. Once the panel is closed nothing it listened with is left on the document or the window.
- [x] **Clear filters** with the panel open closes it, clears what is behind **More** too, and leaves focus in Search.
- [x] A press outside closes the panel and a list alike, and what it holds is let go once that press is over. One that is
      opened again before then waits for nothing.
- [x] Under **Fields** a kind's page says how many columns the table has room for, which is as many as it has, and each field's
      switch says **Show as a column and filter**.
- [x] On a narrow tab the buttons, their order, `Filter (2)`, **Sort by** and **Show replaced entries** are as before, and
      **More** is not shown. Nothing there has the role or the name of the group `More filters`, and nor has anything on a wide
      tab while the panel is closed.
- [x] Each value in a column has the hover text only where it is cut, with faked widths as in `truncation.test.ts`. A cell
      holds the whole value for a screen reader. No heading and no name has it.
- [x] No rule that holds a value to one line, and no width of a column of entries, matches anything on the page of all books.
      The test matches the stylesheet's own selectors against that page as it is drawn (`compendium-books-page.test.ts`).
- [x] `styles.test.ts` holds that on a narrow tab the buttons of the line over the table do not wrap, that its text has the tight
      line height, and that **Show** is not in it while the filters are in sight.
- [x] No text a user reads holds "Offer as a filter" or "offered as a filter". The hint over a table names the switch by its
      label in `src/en.ts`.
- [x] An empty kind with no fields leads with **Add field**, in the user's own game and in a read-only one. It opens the kind's
      page on a new field with focus on its name, writes nothing, and begins no second one where one waits. With one field the
      table and the kind's page are as before. On that page there is one button named **Add field**, before **Write the first
      …** until a field is saved.
- [x] `sourceLine` gives the same five sentences. The found one is a button, and the other four and a failed read are text. A
      press asks for the entry by its tie. Without the new member of the context it is text.
- [x] After an edit, focus that was on the line of a found entry is on it again, before and after the answer came. With a
      picked record open above it, focus on a field of a later record is on the same field too, for a found entry, for one
      that is gone and for a failed read.
- [x] Once the answer is plain text the line has no Tab stop, and focus that was on it is on the button that opens the record.
      A line with no words yet takes no room, which `styles.test.ts` holds.
- [x] With two records from one entry, **Back to Aramil** puts focus on the line of the one that was pressed, the second
      included, also in a sorted list. Where the record at that place is another by then, focus is on the first line with that
      tie, and on **From compendium** where there is none.
- [x] In each state of the table under **The buttons over the table are two groups**, the tab has the main button named there and no
      other (`compendium-entry-table.test.ts`, **the main button**). The same after the first entry is written, after the last
      is deleted, on another tab of a book, after editing is allowed and taken back, and after a file changes on disk. Focus on **New spell**
      stays through the change.
- [x] A filter, **More**, a filter inside it and **Filter** have a border, no fill and no shadow, by rules that weigh more than all of
      the app's for a button. A set one has the accent, with the mouse on it and with focus too. No rule of that look reaches
      **Edit fields**, **New spell**, **Show**, **Hide replaced**, **Clear filters** or the way back, and none of the editor's reaches
      the picker. With more contrast a set one has a second line inside the first, with the mouse on it and with focus too, and the
      others have none. The test matches the stylesheet's own selectors against what is drawn (`compendium-filter-look.test.ts`).
- [x] A press on nothing with a list left open on a narrow tab leaves focus nowhere, also once the tab turns wide.
- [x] The text with no game, in the editor's test, with **New game** and **Import** after it.
- [x] The fixture's test finds the new kind and its counts, and the others as they were but for Core rules, revised.
- [x] `compendium-picker-filters.test.ts` and the picker's other tests pass with no change but the title of one case. `isolation.test.ts` passes with no
      change.
- [x] The criteria of `docs/features/compendium-import.md`, **The headings and the fold**.

Held by `npm run vault:check -- compendium-editor-layout`, on desktop and in phone mode:

- [x] Charters, with six filters, on a tab of 1190px: Route, Season, Tonnage and **More** are on one line beside Search, which is at
      least 200px. Every row is 31 to 34px high.
- [x] There, a **Book** and a **Route** that are cut have their whole value as hover text after the mouse is moved over them, and
      one that fits has none.
- [x] **The owner's own table:** Spells of Lamplight on a tab of 1178px. **Level**, **School**, **Casting time** and **More** are on
      one line beside Search, all six columns have a heading, and every row drawn is 31 to 34px high. `Lamplighter's guide`,
      `Ferryman, Lamplighter` or `Voice, Hand, Token`, where it is cut, has its whole value as hover text after the mouse is moved
      over it. A picture is taken after. The one before is the owner's.
- [x] There, `Lamplighter's guide` fits **Book** in the default theme, and it is logged whether it does in ITS Theme. Each heading is
      one line high inside its column in both, sorted by Name and by Level. Every value that is still cut is logged, and has its
      whole value as hover text. It is pictured sorted by Level in both themes.
- [x] Relics on a tab of 720px: four buttons, **Rank**, **Slot**, **Weight** and **More**. How many lines they take and what stays in
      view are measured and pictured, with nothing set and with every filter set, and the open panel, which has **Sort by**, is
      pictured. This replaces the step with eight buttons.
- [x] Relics on a tab that goes from 800px to 640px and back: focus on **More** goes to **Filter**, and focus on **Sort by** and
      on **Attuned** goes to **More**. Focus on **Slot** stays both ways.
- [x] A kind with no entries and no fields, which the check adds to Tidewater archive's own file and the runner takes out: **Add
      field** leads in its table, and its page has one button of that name, before **Write the first omen**. Pictured, on desktop
      and on a phone.
- [x] Over Charters with the panel open: tick a value of Cargo, one of Sealed and one of **Book**. After each, the ticked box has
      moved by no more than 1px, the list is under its button, no button in the row or Search has moved or grown, and **More**
      has the new count. The panel ends inside the tab and scrolls to the last value of **Book**, also with the table scrolled,
      on a tab low enough for that, which is pictured.
- [x] By keyboard alone: from Search to **More**, Cargo, two ticks, Escape twice, on to a row, open it, and back. `More (1)` is
      still there. Pictured with the focus on the first button of the panel and on a value.
- [x] Voyages, over the kind and over the book, keep the steps they have, with **Escorted** reached through **More** over the
      kind. Over the book it is in the row, so both cases stay measured.
      At the least width where all the buttons fit beside Search, they stay there with values ticked and the list closed.
- [x] On a phone, over Spells of Tidewater archive, whose four replaced entries are hidden, the table's top is the same before
      the first tick, after it and after the last untick, to under 1px, with the list open and closed. The line is 44px high,
      also where its words take two lines, which they do on one of the three widths at least. With a mouse on a narrow tab nothing is claimed for a second line of words.
- [x] On a phone and on a wide tab under a finger, **More**, what is in its panel and **Clear filters** are at least 44px high.
- [x] The page with no games, on desktop and on a phone, in the default theme light and dark: its words, then **New game** and
      **Import**, and nothing is pressed. The check sets the compendium folder to one that does not exist, in memory alone, and
      makes no folder. After it the setting and its file are as they were, and the games are listed again.
- [x] **The two groups**, over Spells of Lamplight at 1178px, in the four theme combinations: each filter and **More** have no
      fill, no shadow and a 1px border in the theme's color, and in the accent where set. **Edit fields** has a fill and does not
      look as they do. The same for what is inside **More**, and on a phone for **Filter**, closed and open, and what it opens.
- [x] There, in the default theme, each of the four buttons has room for its largest count, to 1px of what was measured, and is 30px
      high. With the mouse on **Level** nothing moves. **Filter** is as wide open as closed.
- [x] **There, Search and the four buttons keep their left, width and height, to 0.5px**, with nothing set, with the list of each of
      the first three open and one value ticked, once that is closed, and with three values ticked in each of them and as many in
      **Classes** and **Book** behind **More**, with each list open and closed. With all five set the same in the four theme
      combinations. Each open list stays under its button and no ticked box moves.
- [x] There, the words are `Level (3)`, `School (3)`, `Casting time (3)` and `More (2)`, and each name has all the values. The app's own
      tooltip shows that name with the mouse resting on **Level**, in the four combinations and inside the window. There is none
      with nothing set, with its own list open, in the panel of **More** or on a tab of 640px.
- [x] There, with **Level** set and its list open, the tab goes to 640px and back to 1178px: the words, the name and focus follow each
      time, and at the end every button has the size it had at first.
- [x] There, with more contrast emulated, a set filter has a second line inside its border and the others have none, and nothing has
      another size.
- [x] There, in the four theme combinations, the mouse on **Level** gives it the tint, which differs from the color of **New spell** by
      at least 40 levels of 255 in one of red, green and blue. Its border still says whether it is set. Pictured both ways.
- [x] There, with the keyboard focus on **Level**, the ring is 2px and 1px outside a border that still says whether it is set. In
      forced colors a set filter, one that is not, and **Edit fields** each have a border of their own. The ring is one color on all
      four sides, also with rows scrolled behind it, and no row shows in the gap beside it, in the four combinations and in forced colors.
- [x] **An open filter is one card**, over Spells of Lamplight, in the panel of **More** at 1178px, on a tab of 600px and on a phone:
      each has one border of 1px, and its name and its values have none and touch. Cards are 8px apart. The arrow is down, and up
      on the open one, with at least 4px between it and the words. The accent is round the set one, open and closed. A name and a value are at
      least 44px high under a finger. The mouse on the name tints that alone, and on a value nothing.
      The open name counts two and three values on one line in the four combinations, and is called by all of them. Closed it names two. No filter in the row has an arrow.
- [x] There, the ring on the name of an open card is one color on all four sides, inside the card, in the four combinations. With more
      contrast the second line is round the whole card. In forced colors a set card is a line and the others are dashes.
- [x] There, a ticked box moves by no more than 0.5px, and nor does one that is unticked, the last one too: in the panel, also where
      it scrolls, on a tab 260px high, on a phone, after a name that took two lines closed, and over Charters on a tab of 400px. The open name is as high before and
      after, also on a phone with its text at 30 to 54px, where a count takes a line more at some of them. The name closes
      its list, and a press on another name opens that one instead. On a phone
      that name is then in sight below the search row, with the long list of **Level** closed over it.
- [x] One main button is in sight over that table, over Charms with no entries, over Omen with no fields, over Charters on a phone,
      and on each page of a book that is pictured, with none over a read-only one.
- [x] Pictures in the four theme combinations: that table with nothing set and with **Level** set, Charms, the book Bell songs,
      which may be edited, and Charters on a phone with **Filter** open and Cargo set. Also that table with five filters set, two of them behind **More**, the
      same with the mouse resting on **Level**, and Omen with no entries and no fields. **More** with **Classes** open, with nothing ticked and
      with two and with three values ticked, and closed with two, and a phone with **Level** open and set.
- [x] Pictures of Charters with nothing set, with the panel open and with a list open in it, and of the same on a phone, in
      the four theme combinations.

Held by `npm run vault:check -- compendium`:

- [x] The line of a found entry opens it in the editor, by mouse and by keyboard, and **Back to …** returns to the line of
      that record. The note is byte-identical. After its book is gone the line is text with the sentence it has today.
- [x] On a phone the line of a found entry is at least 44px high, and that of an entry that is gone is text. Both are pictured,
      and so is the focus on a line on desktop.

Also in the vault: `compendium-entry-editor`, `compendium-file-type`, `compendium-import` and `safe-entry-text` pass.

By the owner:

- [ ] In the table of the owner's own screenshot, every row is one line high and a cut value can be read by hovering. *The owner
      approved the pictures of it. The check measured the hover text, and they have not said that they tried it.*
- [ ] Each line of **What to press** below gives what it says.
- [x] Over a table the actions and the filters read as two groups, in the default theme and in ITS Theme, light and dark.

### The tests and checks that change with it

Everything not named here passes as it is.

| File | What it pins today | What it becomes |
| --- | --- | --- |
| `compendium-entry-table.test.ts`, **the filters** | Eight buttons in a row over Relics | Three and **More**, and what is in it. The new cases above |
| `compendium-entry-table.test.ts`, **Sort by** and **the columns** | Its place, and the hint's words | In the panel over Relics. The new name of the switch |
| `compendium-entry-table.test.ts`, **with no row to show** | A kind with none offers its first and its fields | The same, and a case with no fields |
| `compendium-filters.test.ts` | One place for all the buttons | A second place too, and one list open over both |
| The same, `compendium-editor-ways.test.ts`, `compendium-open-book.test.ts`, `compendium-editor-view.test.ts` | A button in the row that names its values, and a held width | The count, and the values in its name. No width is held |
| `compendium-kind-next.test.ts` | The next steps above the fields, `Offered as a filter` | A case with no fields. `Column and filter` |
| `compendium-kind-form.test.ts` | `Offered as a filter`, `, offered as a filter` | The new words |
| `compendium-editor.test.ts` | `No game is in "Sheetsmith compendiums" yet.`, twice | The new words |
| `picked-record.test.ts` | `sourceLine` | Nothing changes |
| `record-set.test.ts`, `compendium-context.test.ts`, `compendium-editor-view.test.ts` | The line as text, what the context gives, the way back to the pick button | The button, the new member, the way back to the line |
| `compendium-import-page.test.ts` | **Recognized by** as a row in sight | `compendium-import.md` |
| `compendium-filter-look.test.ts` | | New. The look of what filters, in the row and as a card, and what that does not reach. `src/test/css-rules.ts` reads the stylesheet for it |
| `compendium-entry-table.test.ts`, **the main button** | | New. Which one there is in each state, and through each change |
| `styles.test.ts` | The height of the line over the table | Also its shape and line height on a narrow tab, and the line of a picked record before it has words |
| `src/test/compendium-editor-tab.ts` | Ticks a filter's box | The same for one behind **More** |
| `compendium-books-page.test.ts` | What the page of all books says and does | Also that nothing made for a table of entries reaches it |
| `compendium-editor-layout-fixture.test.mjs` | Eight kinds, and the counts | Nine, and Core rules, revised at 9 |
| `site/guide/guide.test.ts` | The guide against what it describes | Whatever of it the new words touch |

| Vault check | What it reads today | What it becomes |
| --- | --- | --- |
| `compendium-editor-layout`, seven filters and **Book** at 720px | Eight buttons, all there | Three and **More** |
| The same, two ticks kept, and an open list under its button | **Escorted** and **Book** in the row over the kind | Through **More** over the kind |
| The same, wherever a set filter in the row is read | `Crew: 2, 4`, and buttons that wrap once a list closes | `Crew (2)`, the values in its name, and buttons that stay |
| The same, the table stays under a finger | **Clear filters** after the tick alone, over Voyages | Also over a kind with replaced entries hidden |
| The same | How the filters are drawn, by their words alone | Also their border and fill, the main button of each page that is pictured, and an open filter as one card |
| The same | Two games | Also the game of `compendium-scale-fixture.mjs`, for the owner's own table. Its files join those the check reads as built, and its header names that script |
| `compendium` | The words of the line where an entry is gone | Also the found one, pressed |
| `compendium-import` | | A picture of the headings and of the fold, open and closed |

A helper that finds a filter's button and opens **More** first where it is behind it belongs in
`compendium-editor-drive.mjs`. `compendium-file-type` and `compendium-entry-editor` save a field before they press **Write the
first spell**, so both still find it.

### Its addition to Tidewater archive

One kind after Voyage, in the same script, and no new book: a seventh would change **See all** to `See all 7`. Every name is
invented. Undertow library does not change.

**Charter** has five filter fields, so six filters with **Book**: Route (text), Season (text), Tonnage (number), Cargo (list) and
Sealed (yes or no). It has "Text" too, one sentence in each entry. Its five entries are in `core-revised.sheetbook`, whose name
should not fit its column at 1190px, by arithmetic and to be measured. That book then has 9 entries and two tabs.

| Entry | Route | Season | Tonnage | Cargo | Sealed |
| --- | --- | --- | --- | --- | --- |
| Herring run | Reedmouth to Gull point | Autumn | 40 | Herring, Salt | yes |
| Bell haul | Bellwick to Reedmouth | Spring | 12 | Bells | no |
| Lamp round | Gull point, round the outer bank, to Bellwick | Winter | 8 | Oil, Wicks, Salt | yes |
| Salt loop | Reedmouth | Summer | 40 | Salt | no |
| Fog passage | Bellwick to Gull point | Autumn | 12 | Oil | yes |

**The owner is asked before Tidewater archive is deleted or built again in the vault.** The script writes over nothing, so the
new kind is there only once the game's folder is gone and the script has run.

With it the game has nine kinds. On a narrow tab the list of kinds keeps eight rows, so there it scrolls in itself.

**What to press**, after building the files again. The first row adds to those above:

| Press | Expect |
| --- | --- |
| Nothing | As above, with Charters 5 last under **Kinds**, and Core rules, revised 9 |
| **Charters**, on a tab wide enough for five fields | **Route**, **Season**, **Tonnage** and **More** beside Search. Five rows of one line. **Core rules, revised** and the longer routes end in an ellipsis |
| Rest the mouse on each of those, then on a short one | The whole value, and nothing for the short one |
| Tick Autumn and Winter under **Season**, close it, and rest the mouse on it | `Season (2)`, and after a second `Season: Autumn, Winter`. No button and no edge of Search moved. **Clear filters** then |
| Look at the buttons over the table | **New charter** is in the accent and **Edit fields** is gray. The four under them are outlines |
| Rest the mouse on **Season**, then go to it by Tab from Search | A light tint, then a ring outside its gray border |
| **More**, **Cargo**, and tick Oil and Salt | A panel with **Cargo**, **Sealed** and **Book**, each with an arrow. **Cargo** and its values are in one border, which turns to the accent, and its arrow is up. `More (1)`, and `4 of 5 charters match`. The panel is still open |
| Rest the mouse on the name **Cargo**, then on Oil | The name's part has a light tint, then nothing has |
| **Sealed** there, and tick yes | The first list closes. `More (2)`, and Herring run, Lamp round and Fog passage are left |
| Escape, twice | The list closes, then the panel, with focus on **More** |
| Lamp round, then the way back | The page has the whole route. Then `More (2)` as before, with focus on the row |
| Drag the tab narrower, but not to a phone's width | More fields go under the names, **Sort by** comes into **More**, and the three buttons stay the same three |
| As narrow as a phone | No **More**. All six are behind `Filter (2)`, and there **Cargo** and **Sealed** say their values. Open **Cargo**: `Cargo (2)`. Close it: `Cargo: Oil, Salt` |
| **Spells** there, **Filter**, **Level**, and tick 2 | The rows do not move. **Clear filters** is at the end of the line over them. **Show replaced entries** is with the filters, and no **Show** is in that line |
| **Add kind**, "Omen", **Save**, after **Allow editing** or into a book of yours | **Fields**, `No fields yet. …` and **Add field**, then **Write the first omen**. In its table **Add field** leads, and **New omen** over it is gray |
| Write that omen, after a field is saved, then delete it | **New omen** over the table is in the accent once it is there, and gray again after |
| A book of yours, then a read-only one | **New spell** in the accent on the first. No button in the accent on the second |
| On a sheet, open a record picked from Emberfall, and press its `From …` line | The entry in the editor, with **Back to …** over it, which returns to the line of that record |

The text with no game needs a vault with none, so nobody presses for it: the tests hold it, and the check pictures it.

### Its docs edits

The guide and `guide.test.ts` are written with the feature. `/land-it` writes the rest.

- `site/guide/compendium.md`: the switch's new name and what it gives, under **Each field has three parts**. **Find an entry**
  gains **More**, and that a value which is cut can be read by hovering or by opening the entry. **Recognized by** has to be
  opened first, in the paragraph about two files with different ids. The headings, in the step about the example. How a
  picked record leads to its entry.
- `docs/UI.md` §9: **A filter that takes several values** gains **More** and its panel, and that over the editor's table a button is an
  outline where the picker's is filled, with one main button at the most in sight beside it. In a row it counts its values, keeps
  room for the largest count and has them all for its name and the app's tooltip. With a line of its own it names them once its list is
  closed, and counts them while it is open, with all of them in its accessible name. It is one card with its list, with an arrow that says
  whether that is open and the ring of the focus inside it. **A table of entries to open one from**
  says that a value is cut and the name is not. **A checkbox a list or a form draws itself**
  has the new name. **Reveal on hover, only when clipped** gains the table's cells. **What a thing is, and a menu for where it
  goes** gains the headings.
- `docs/features/compendium.md`: **Q2**, that the found line opens the entry, and the new member under **Who asks and who
  answers**.
- `docs/features/compendium-entry-editor.md`: the switch's name under **A kind's page**, and a line at the text with no game
  that it is replaced.
- `docs/SPEC.md` and `README.md` say nothing that changes. Comments that name the switch, in `compendium-values.ts` and in the
  editor's files, are changed with the code.

### Its commit boundaries

1. `feat: Keep three filters in sight and the rest behind More`. The shared filters' second place, the panel, **Sort by**. The counts
   in the row, the room for them and the values in the name, so nothing before it holds a width that this takes away.
   The look of what filters, for the same reason: the outline, the tint, the second line with more contrast, and one card with its
   arrow where a list opens in place.
2. `feat: Show each value of the editor's table on one line`. The cells and their hover text.
3. `fix: Keep the rows still at the first tick on a phone`. The shape of the line over the table on a narrow tab.
4. `feat: Lead a kind with no fields to its first field`. With the switch's new name and the text with no game.
5. `feat: Head the rows of an import and fold what it recognizes by`.
6. `feat: Open a picked record's entry from the sheet`.
7. `feat: Lead each table with one main button`. **New spell** in the accent, and gray where the page has one of its own.
8. `test: Check More and the one-line rows in the vault`. The fixture and the checks.
9. `docs: Describe More and the smaller changes`. The guide, `UI.md` and the feature specs.

### Not in this run

- **Choosing or reordering which filters come first. Duplicate, a next and a previous entry, modifiers in words, any file format
  change.** The brief says so.
- **A line over a book before the first tick.** The first tick there moves the rows by that line, as agreed on 2026-12-30 (question
  6).
- **A cut name, or a cut heading** (question 2).
- **The page of all books.** Its cells wrap as before.
- **The hint over a kind that has entries and no fields.** It still says to turn the switch on for a field. **Edit fields** beside it
  leads to **Add field**.
- **Opening what replaced an entry that is gone** (question 4).
- **Room for a line over the table that takes more than it has** (**Filter buttons**).

### What this brief says that the code does not

- **"In the attached table every row is one line high"** is so at its 1178px, where every field has a column. On a narrower tab
  it is not (question 2).
- **"Headings over the rows" is not true of all of them.** **Name** and **Recognized by** go the other way: the plugin's word is
  first and the file's is in the menu. So the headings are over the rows under those two (`compendium-import.md`).
- **"Or needs a choice."** **Recognized by** never does (question 3).
- **`compendium-context.ts` already has `edit`**, but only for the picker. What a component is given has no such member, so
  `CompendiumContext` in `types.ts` gains one.
- **The first tick over a book cannot be kept still without changing what the owner agreed to on 2026-12-30.** So it is left (question 6).
- **The switch's old name is in three more texts** than the brief lists, in `compendium-kind-form.ts` (**The names**).
- **"The narrow tab does not change"** is so of the filters. The line above the table does change there, for item 3.
- **Voyages has five filters over its kind**, so its checks change too, beside the one with eight buttons.
