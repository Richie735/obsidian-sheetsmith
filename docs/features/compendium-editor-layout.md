# Compendium editor layout

Status: shipped, bar the owner's own checks, which are open: **Checked by the owner**, and **What to press** for both
example games. The editor and the filling of a layout's fields landed on `release/0.15.0` on 2026-12-29. **The book
pages, marked [B], were agreed and built** on 2026-12-30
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
entries are a table with the columns its author marked "Offer as a filter". What is hidden, unsaved or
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

### The left side

From top to bottom:

- **The game menu**, and a `[...]` button named "More options for Emberfall". It opens Obsidian's own menu, as
  a row of the layout editor's tree does: **New game**, **Import**, a line, **Game settings**, and **Deleted
  lately** where something was deleted. The last two open one page, the second at that heading. So
  `compendium-game-bar.ts` joins the files that may import `Menu` (`src/components/isolation.test.ts`), for the
  reason the two there have: it is a list of commands, with nothing to fill in.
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
them with a name on three lines, at least six kinds are whole and the next one shows under the fade. The list scrolls to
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

- **Columns:** Name, then the kind's fields marked "Offer as a filter" in the kind's order, then Book.
- **How many fit** goes by the table's own width, in container queries. Name and Book show from 440px with one
  field, and each further 110px shows one more, up to five. Below 440px only Name is a column.
- **What has no column goes on a second line under the name**, as in the picker: `Level 1 · 1 reaction`. Each
  value is in both places and one is `display: none`, so a screen reader hears it once.
- **A row also says** **Not saved** where text is waiting for it, and **Replaced** where it is.
- **A value is shown as the picker shows it**, but in the file's own words, since no layout is involved: a list
  joined with commas, and **Yes** or **No** in a column. A missing value is an empty cell.
- **The name is what stands out.** The other cells are muted, as what goes under a name is, and the first line of each
  is level with that of the name. **Not saved** and **Replaced** keep the normal color. **[B]** A row of one line is about
  32px high on a desktop, and a row with more grows as it needs. Under a finger each is at least 44px.
- **100 rows at a time**, as now, with `Showing 100 of 342` and **Show 100 more** under them.

**Sorting.** Each heading is a button. The first press sorts upward and the next downward. It starts by name.
The sorted heading has an arrow and `aria-sort`, in the color of the others, and the live region says `Sorted by Level, highest first.`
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
| No field is a filter, and the user may change one | Also `To add columns, turn on "Offer as a filter" for a field.` with **Edit fields** |

The hidden ones it counts are those the search and the filters would otherwise show. **Show** is the same
setting as **Show replaced entries**. A live region says the line after a change.

**Edit fields** opens the kind's page, and is there for a read-only game too, since a field can be added to
any kind. **New spell** starts an entry, with the searched name where nothing had it.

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
  name where nothing had it, as over a kind. An imported book that may be edited has both buttons.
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

- **There is no Book column**, no **Book** under the name, and no **Book** menu under **Filter**. A kind sorted by Book is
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
| No game | Today's text, **New game**, **Import**, unsaved new games and what could not be read. No left side |
| The game's folder is gone | Today's sentence. Unsaved text of it is still listed |
| A game with no kinds | On the right, or on a narrow tab's kinds screen, `Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.` with **Add kind**. On a wide tab **Add kind** is on the left too |
| A kind with no entries | `Emberfall has no spells yet.` with **Write the first spell** and **Edit fields** |
| A book with none of the kind | `Homebrew has no spells yet.` with **New spell** and **Clear filters** |
| Only replaced entries are left | `All 3 spells in Core rules are replaced by other entries.` with **Show replaced entries** and **New spell**. Of one: `The only spell in Core rules is replaced by another entry.` With a search, or a filter other than **Book**: `3 spells match, and all are replaced.` |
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
menu.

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
A tab last saved with **Game settings** at its books opens the page of all books.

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
the same from the search on. Nothing needs hovering or dragging, and what stays at the top never covers focus.

**Touch.** Rows, headings, menus and buttons are at least 44px high on a coarse pointer. **[B]** So are the tabs, the
books on the left, the **Books** heading, and each row and button on the page of all books.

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
- **Game settings:** the same for the name.
- **[B] A book:** the line under its name, with **Allow editing** in its menu. The page of all books says it too, and
  changes nothing. Allowing asks first, taking it back does not, and neither writes a file.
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

The old game's page without its kinds: the name, whether the game may be edited, and **Deleted lately**.

**[B] The books left it.** What their list said is on the page of all books, and what it did is on each book's own. There is no line here that points there,
since **Books** is on the left beside it, or one step back on a narrow tab.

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

**[B]** replaces in the same three: the books of the game's page (`compendium-entry-editor.md`, **Q1**, **The editor**),
what a book's file opens (`compendium-file-type.md`, **Q2**), and where **Update from a file** is and what **Show the
entries** opens (`compendium-import.md`).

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
      whole, the next one shows under the fade, the list scrolls to the last kind, and **Add kind** is in sight without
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

| Kind | Offered as a filter | Count | Replaced |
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
  in the picture are not built.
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
