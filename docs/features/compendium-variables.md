# Compendium variables

Status: shipped. Build 1 landed 2027-01-01 and build 2, the modifier form, 2027-01-02. Both were agreed 2026-12-31.
Brief: a game lists its variables, and an entry's modifiers pick from them. A modifier names a value by hand
today, such as `armor`. The form only suggests names that other modifiers already use, so a new game suggests
nothing and a typo gets only a hint.

**One spec, two builds.** Each has its own review and its own `/land-it`. Build 1 is the list and its page. It is
useful without build 2. Build 2 is the modifier form. A mark says which one a line belongs to: **[1]** or **[2]**.

A line that starts with **My choice** was not decided by the owner. It has its reason beside it.

## What the owner decided

1. **"Variables" is a row of its own on the left, above Kinds, with a count.** There is no "Sheet" heading.
2. A variable has a name (Armor class), its spelling in formulas (`armor_class`) and other names for it (AC). The
   table also says how many entries use it.
3. Names that entries use and the list lacks are shown on top, with one button that adds them all. **Each can also
   be added on its own.**
4. In a modifier, **Changes** is chosen from the list. **Amount** and **Only when** suggest variables by any of their
   names, insert the formula spelling, and can add a missing one.
5. The optional text that groups the table is called **Heading**. "Group" already means `@saves`.
6. **Add several** stays: one name a line, with the spelling suggested from the name.
7. A finished modifier reads as a sentence with **Edit** and **Remove**. An unfinished or faulty one stays open.
8. **Forms (A).** `might.value` and `mod.might` count as `might`. A listed `hp.max` counts as itself. Otherwise it
   counts under a listed `hp`. With neither listed, it is reported as `hp.max`.
9. **Groups (B).** `@saves` is a variable of its own, separate from `saves`. It is offered in **Changes** only, since a
   formula cannot read a group. A change that names several groups counts for each of them.
10. **Used by (C)** counts every entry the plugin can read, replaced ones included, each once. When a file of the game,
    or a modifier in it, cannot be read, that is said where the spelling is changed, and the file is named. The change
    is not refused for it.
11. **A record's own field.** A condition can read a field such as Worn, and nothing tells it from a variable. This
    limit is accepted. For a name used only in conditions, the page says that it may be a field of the record.

On 2026-12-31 the owner approved the full version of both builds, and decided these too:

12. **Five whole kinds are enough** in a column 618px high with twelve books, where it was six. The new row takes the
    room of one.
13. **Changes opens Obsidian's own search window**, and a game with no list has the same control.
14. **A finished modifier uses the picker's words**, which say nothing for **Always**.
15. **Pictures come from the vault check only**, and the owner is asked before each run.
16. **A variable from a read-only book is locked**, in a game of the user's too.
17. **A wide tab has no "Back to kinds"** on the Variables page. A narrow one has it.
18. **With nothing listed, the main button is the one that lists something** (**The main button**).
19. **The page's first sentence** is for somebody who has never used a modifier (**The hint**).
20. **One spelling in two files is no problem to report.** The first is used, and the variable's page says who else lists
    it. Only two inside one file go to **Problems**.

## Model question

**May a game list the values its modifiers use, while a modifier still stores only the plain formula spelling?**
No open question of `docs/SPEC.md` §13 blocks it. It builds on a settled one: a compendium uses names of its own, and
each layout matches them.

**Yes.** The list only helps to write and to check. A modifier is stored as it is today, the grammar of a change does
not change, and picking never reads the list. So a game with no list, or with a broken one, picks as before.

What follows from it:

- **Renaming a variable changes no entry**, since no entry holds its name.
- **The formula spelling can change only while no entry uses it.** Changing it for the entries too would mean writing
  many files at once, some of them not the user's. A layout that matched the old spelling keeps a leftover line under
  **Names**, which does no harm.
- **An unlisted name never stops a save.** It gets a hint. Existing entries stay valid.
- **The word is Variables.** "Names" stays in the layout editor, so one hint connects the two (**The hint**).

**The component contract does not grow.** No component publishes, stores or reads anything new. No character note and
no layout file changes (Constraint 4).

## What it does

A game gets a **Variables** page. It lists the values the game's modifiers use, each with a name, its spelling in
formulas and other names for it. One press lists every name that entries already use. In build 2, a modifier is written
by choosing from that list, and a finished one reads as a sentence.

## Smallest version

Not chosen. Kept for the record.

**Build 1.** The row on the left, the list in the game's file, a page with a table, **Add variable**, a variable's own
page, and the not-listed box. **It gives up:** headings, search, **Add several**, and adding to a game that is not the
user's, which would be read-only with no way to add.

**Build 2.** Today's three boxes stay as boxes. Their suggestions show the name beside the spelling and match any of a
variable's names. **It gives up:** the chooser for **Changes**, adding a missing variable from the form, and the
finished sentence.

## Design

The game in the drawings is invented, and so are its numbers.

### The Variables page, with a list [1]

```
Emberfall  v   [...]       Variables                       [Add several]  [[Add variable]]
                           The values on a sheet that this game's entries can change or read. Each
Variables          14      layout matches them to its own under Compendium, Names, in the layout
                           editor.
Kinds                      +---------------------------------------------------------------------+
Spell             120      | Entries use 3 names that are not listed here.           [Add all 3] |
Gear               64      | [+ might_mod]  [+ @skills]                                          |
Creature           31      | Used only in conditions, so it may be a field of the record and     |
[Add kind]                 | not a variable:  [+ worn]                                           |
Books                      +---------------------------------------------------------------------+
All books           3      [ Search variables                                   ]   14 variables
                           Name                 In formulas      Also called      Used by
                           Health               hp               HP, Life         12 entries
                           DEFENSE
                           Armor class          armor_class      AC               9 entries
                           Ward                 ward                              Not used
                           SAVES
                           All saves            @saves           Every save       4 entries
```

`[[ ]]` is the main button, in the accent. `[ ]` is a gray one.

- **The page is built like the page of all books**: a real table, the same head, the same row press, the same arrow
  keys. A row opens the variable.
- **Order. My choice: the file's own order, with no sorting by column.** The author's order means something, and
  headings and sorting would fight. Variables with no heading come first. Then each heading, where it first appears in
  the list. Two headings that differ only in capitals are one, spelled as the first.
- **Search. My choice:** it reads the name, the spelling, the other names and the heading, by the search rule of the
  entries' table. A heading with no result is hidden. The count beside it reads `3 of 14 variables`. With no result:
  `No variable matches "xyz".` with **Clear search**.
- **A spelling is in the code font wherever these pages show one**, as in **Add several**: in the **In formulas** column,
  on the buttons of names that are not listed, and on a variable's page, as text and in its box. What stands in its
  place, such as `Not used` or `Already listed`, is in the normal font, and so are whole sentences that name one.
- **More than 100** are drawn a page at a time, as entries are.
- **Used by** reads `9 entries`, `1 entry` or `Not used`. It is text and not a link.
- **The way back.** A wide tab has none on this page, as over a table of entries and on the page of all books, since the
  kinds are beside it. A narrow tab has **Back to kinds**, which leads to the **Variables** row. A variable's own page
  has **Back to variables** at every width, to the same row, scroll and search.

### No list yet [1]

Entries use names already:

```
Variables                                                [Add several]  [Add variable]
The values on a sheet that this game's entries can change or read. Each layout matches
them to its own under Compendium, Names, in the layout editor.
+-------------------------------------------------------------------------------+
| Entries use 2 names that are not listed here.                   [[Add all 2]] |
| [+ armor]  [+ might]                                                          |
+-------------------------------------------------------------------------------+
No variables yet. Add the values that spells, gear and other entries can change,
such as an armor value or an ability.
```

A new game, with nothing to add:

```
Variables                                                [Add several]  [Add variable]
The values on a sheet that this game's entries can change or read. Each layout matches
them to its own under Compendium, Names, in the layout editor.
No variables yet. Add the values that spells, gear and other entries can change,
such as an armor value or an ability.
[[Add the first variable]]
```

- **No variables** means that no file of the game lists one, books included.
- **Add the first variable** opens the same form as **Add variable**.
- **My choice: the sentence names no value of a real game.** The plugin ships no game content, so it suggests no
  variables of its own.
- The search, the count and the table's head are not drawn.
- A game with no list is not changed by opening this page. Its files change when the user adds the first one.

### The main button [1]

It follows **One main button at the most is in sight** in `docs/features/compendium-editor-layout.md` (**The buttons over
the table are two groups**).

| What is in sight | The main button |
| --- | --- |
| At least one variable, also where a search leaves no row | **Add variable** at the top. The box stays gray |
| No variables, and two or more names to add | **Add all** in the box |
| No variables, and one name to add | That name's own button |
| No variables, and nothing to add, also where the box holds only names that cannot be listed | **Add the first variable** |
| A variable's page | **Save**. A locked one has none |

- **It is read from what was drawn**, each time the page is, as over a table of entries. Only a class changes on **Add
  variable**, so focus stays on it.
- **The width changes nothing.** On a narrow tab the way back and the title stay in view. **Add several** and **Add
  variable** are on a line under them and scroll away, as on the page of all books. So **Add all** can be in sight without
  them, and is never beside a second main button.

### In a game I may not edit [1]

```
Variables                                              [Add several]  [[Add variable]]
The values on a sheet that this game's entries can change or read. Each layout matches
them to its own under Compendium, Names, in the layout editor.
Variables from Emberfall cannot be changed here. What you add is saved in a book of yours.
+-------------------------------------------------------------------------------+
| Entries use 1 name that is not listed here.                                   |
| [+ renown]                                                                    |
| Saves to My table (homebrew/my-table.sheetbook)  [Change]                     |
+-------------------------------------------------------------------------------+
Name                 In formulas      Also called      Used by
Armor class          armor_class      AC               9 entries
Tide                 tide                              2 entries      My table
```

- **Adding works, and the game's own file is never written.** The third sentence is the one a kind's page has.
- A variable from a book says the book's name on its row, only in a game that is not the user's.
- A variable of the game opens as text to read (**A variable's page**).
- **My choice: no "Edit a copy".** The game's own list is read first and the first spelling is used, so a copy in the
  user's book would be ignored.

### On a phone [1]

```
< Back to kinds
Variables
[Add several]   [[Add variable]]
The values on a sheet that this game's
entries can change or read. Each layout
matches them to its own under
Compendium, Names, in the layout
editor.
+-------------------------------------+
| Entries use 2 names     [Add all 2] |
| that are not listed here.           |
| [+ might_mod]   [+ @skills]         |
+-------------------------------------+
[ Search variables                    ]
14 variables
Health
hp · HP, Life · 12 entries
DEFENSE
Armor class
armor_class · AC · 9 entries
Ward
ward · Not used
```

The other columns stand under the name, by the page's own width and not the window's, as on the page of all books. No
text is cut and nothing scrolls sideways. Every button is at least the size `docs/UI.md` asks for on touch.

### The row on the left [1]

- **Variables** stands above the **Kinds** heading and does not scroll with the kinds. It has the count of listed
  variables, `0` included, and is read out as "Variables, 14". It is drawn like a kind's row and marked the same way
  while one of its pages is open.
- It is there in a game with no kinds too, and on the first screen of a phone.
- **My choice: the count is of listed ones only.** Names that are not listed are said on the page.
- **Focus must be fixed with it.** `Kinds.focus` falls back to the first button on the left, which would become
  **Variables**. It has to fall back to the first kind, and then to **Add kind**.

### The names that are not listed [1]

- **Each name is a small gray button with a plus**, read out as "Add might_mod as a variable". **Add all** is one gray
  button with the count, on the first line, at the right of the sentence, which wraps beside it on a phone. It comes
  before the names by keyboard too. With one name there is no **Add all**. With no variables listed, one of them is the
  main button (**The main button**).
- **Names used only in conditions stand apart**, under: `Used only in conditions, so it may be a field of the record and
  not a variable:` (or `they may be fields of the record and not variables:`). A name used in any target or amount is
  not one of them.
- **My choice: Add all adds these too.** The owner asked for one button that adds them all. Its count includes them,
  and **Undo** takes them back.
- **One that is a field stays in the box**, since nothing tells it from a variable. This is the accepted limit.
- **Capitals.** A name that differs from a listed one only by capitals says so: `Armor differs from armor only in
  capitals. Formulas tell them apart, so this may be a typo.` This stands right under the row of buttons that has the
  name, so for a name of the first row it comes before the sentence on conditions.
- **More than 12 names** show the first 12, with **Show all 31** at the end of the box. **Add all** still means all.
- **What a press adds.** The spelling, and a name made from it: `armor_class` gives Armor class, `hp.max` gives Hp max,
  `@saves` gives All saves. The user can rename it at any time.
- **A name that cannot be listed**, such as a target called `sum`, has no button and is not in the count. The box says
  why, with the sentence from **What a spelling may be**.
- **It saves at once**, in one write to one file. A notice says `Added 3 variables to Emberfall.` with **Undo**.
  **Undo** puts the file's old text back, only if nothing changed it since. Otherwise it says so and does nothing.
- **Where that write had to make a new book, there is no Undo**, since the plugin never deletes a file. The variables
  can be deleted one by one.
- In a game that is not the user's, a line under the names says where they go (**Where it is saved**).

### A variable's page [1]

**My choice: a page of its own, with Save**, and not cells to type in. It reuses the editor's form, and with it
unsaved text, the questions about a changed file, **Undo** and **Deleted lately**. A row that saved on its own would be
a second way of saving in one editor.

```
< Back to variables
Armor class                                                      [Discard]  [[Save]]
Name           [ Armor class                    ]
In formulas    armor_class
               9 entries use this spelling, so it cannot change: Ember ward, Hide coat,
               Tide step and 6 more.
Also called    [ AC                             ]
               [                                ]
               One a line. Search finds it by these too.
Heading        [ Defense                        ]
               Variables with the same heading are listed together.
Saves to Emberfall (system.sheetbook)
Delete
```

- **Name** is asked for. **In formulas** follows it on a new variable until the user types in it. **Also called** and
  **Heading** are optional. **Heading** suggests headings in use.
- **In formulas while an entry uses it** is plain text, with the count and the first three entries.
- **In formulas while no entry uses it** is a box. Under it, only what applies:
  - `A layout that matches ward keeps that line under Names. It does no harm.` This is said once the spelling is changed.
  - `core-rules-2.sheetbook could not be read, so entries in it may use ward. They would not change.`
  - `A modifier of Cracked charm in core-rules.sheetbook could not be read, so it may use ward. It would not change.`
  - `Unsaved text in Tide step uses ward.`
  - Three files or entries are named. More are counted: `and 4 more`.
- **The save checks again.** If an entry began to use the spelling meanwhile, the save is refused: `1 entry now uses
  ward: Tide step. Put the spelling back to save.` What was typed stays.
- **A spelling that unsaved text waits under is refused.** A variable that left its file may still have unsaved text. A
  new variable with its spelling, or one changed to it, is refused on Save: `Not saved. Unsaved text for ward is waiting,
  from when a file listed it. Save or discard that first.` Unsaved text is kept by spelling, so saving could otherwise
  overwrite what waits.
- **My choice: unsaved text in an entry does not lock the spelling.** It is no entry yet, so it is said and not counted.
- **Unsaved text** stays on the device. The row in **Unsaved** reads `New variable in Emberfall` or its name, and its
  row in the table says **Not saved**.
- **Another file lists the same spelling.** A line under **In formulas** says `My table lists it too. This one is used.`
  Of two: `My table and Tide rules list it too. This one is used.` Of more: `My table, Tide rules and 2 more list it too.
  This one is used.` Where it is another file of the same book, the file is named instead. Nothing of the other one is
  used: not its name, its other names or its heading. It is no fault, so it is in neither **Problems** nor the table.
- **Delete. My choice: a used one can be deleted.** No entry breaks. It does not ask. The notice has **Undo**, and
  **Deleted lately** has **Put back**. The line beside it says what comes of it:
  - `9 entries use it. They keep working, and armor_class is shown as a name that is not listed.`
  - Where another file lists the spelling: `9 entries use it. They keep working, and the one in My table is used instead.`
    Unused, only `The one in My table is used instead.` That one is then in the table, where its own file and heading
    put it, and the name does not come back to the box. The notice says it too:
    `Deleted Armor class. The one in My table is used now.`
  - Where its own file lists it twice, the second one there is used, and the line says `The other one in system.sheetbook
    is used instead.`
- **Undo and Put back work while another one is listed**, and the one put back is used again where its file is read
  first. They are refused only where its own file gained that spelling since: `armor_class was added to system.sheetbook
  since. Delete that one first.`
- **One that is locked** is text to read, with no **Save** and no **Delete**. It says where it comes from, and has
  **Allow editing** under it, for that book or for the game, which asks as it does today:
  - `Read-only. This variable comes from Tide rules and cannot be changed here.`
  - A variable is locked where its file is not the user's: the game's own in a read-only game, or a read-only book in any
    game, the user's own included.
- **Two that share a name or another name** are allowed: `Ward is also called Armor. Both are offered.` The form says it
  as a hint. Where it is the name itself: `armor is called Armor too. Both are offered.`
- **A file changed outside** asks the same question as a kind does.

### What a spelling may be [1]

One rule for the file and the form. The form says the sentence under **In formulas** when the box is left, and on Save.

| What is there | What is said |
| --- | --- |
| Nothing | `Give it a spelling.` |
| Not a name | `"armor-class" is not a name a formula can read. Use letters, digits and _, with a dot between parts, such as armor_class or hp.max.` |
| A built-in word or function, or `self` | `"sum" already means something in a formula. Choose another, such as sum_value.` |
| `mod.might` | `List might instead. mod.might is what modifiers add to it.` |
| `might.value` | `List might instead. might.value counts as might.` |
| `as`, `in`, `to` or `when` | `"when" is a word of the modifier itself. Choose another, such as when_value.` |
| `@` alone, or several groups | `Write one group after @, such as @saves.` |
| `;`, or a line break | The sentence for "Not a name" |
| A spelling that is listed already (form only) | `Armor class already uses armor_class. Choose another.` |

- **Capitals count.** With `might` listed, `Might` is allowed, and the hint says `might is listed too. Formulas tell
  capitals apart, so these are two.`
- **My choice: the form refuses a spelling that is listed**, in any file of the game. The second would be ignored or would
  push the first aside. It asks only of a new variable or a changed spelling. So a variable that another file lists too
  can still be saved.
- **The suggested spelling** is the name in lower case, without accents, with `_` for everything else. A digit in front
  gets a `_` before it. A word that is taken by formulas gets `_value`. Where nothing is left, the box stays empty.

### Add several [1]

```
+-- Add several variables ------------------------------------------+
| One name a line.                                                  |
| [ Armor class            ]   armor_class                          |
| [ Might                  ]   might                                |
| [ Ward                   ]   Already listed                       |
| [ 光                      ]   Needs a spelling. Add it on its own. |
| Saves to Emberfall (system.sheetbook)                             |
|                                          [Cancel]  [[Add 2]]      |
+-------------------------------------------------------------------+
```

- **My choice: a window**, as **New book** is. It is short work that ends in one write.
- It is one text box. The spellings are listed beside it, or under it on a phone, a line for each.
- A line that cannot be added says why and is skipped. The button counts those that can. A name repeated in the box
  counts once.
- **Cancel** and Escape keep the text while the tab is open, so a slip loses nothing. It is not kept on the device.
- It has the same notice and **Undo** as the box of names that are not listed.
- **In a game that is not the user's**, it says where it saves, with **Change**.

### Where it is saved [1]

- **In a game of the user's: the game's own file.** A variable that is in one of its books stays in that book.
- **A variable from a read-only book is locked, in a game of the user's too.** It opens as text to read, says which book it
  comes from, and is never written. **Allow editing** of that book unlocks it.
- **In any other game: a book of the user's**, by the rules a new field of a kind has: books that list variables
  already come before the others, and of those the one last saved to. With no book of theirs, a new one called Homebrew.
  **Change** chooses another.
- **One press writes one file.** The name of that file is said before the press wherever it is not the game's own.
- **A file whose `variables` is not a list** takes no variable: `The "variables" of system.sheetbook is not a list. Make
  it a list, then add this.` Its kinds and entries still save.

### The hint [1]

**These are the exact words that connect "Variables" to "Names".** They stand above an entry's modifiers and replace
today's text (`NAMES_SAID`):

> Use the game's variables. Each layout matches them to its own values under Compendium, Names, in the layout editor.

The Variables page says the same thing from its side:

> The values on a sheet that this game's entries can change or read. Each layout matches them to its own under Compendium, Names, in the layout editor.

**My choice: one text for every state**, a game with no list included. The row it names is in sight on the left.

**The hint on a name that is not listed**, in build 1 too:

| The game | What is said |
| --- | --- |
| Has no list | Today's words, unchanged |
| Has a list | `"armour" is not one of Emberfall's variables. Check the spelling, or add it under Variables.` |
| Has a list, and the name cannot be listed | `"sum" is not one of Emberfall's variables. Check the spelling.` |
| Has it with other capitals | `"Armor" is not one of Emberfall's variables, but armor is. Formulas tell capitals apart.` |
| Has a list, and the name is in **Only when** | The first, then `It may also be a field of the record.` |

A name is judged as it is counted (**How a use is counted**), so `might.value` needs no hint where `might` is listed. In a
game with a list, a group that is not listed gets the hint too, which it never does today.

Like today, it speaks only of a modifier that was changed in the form. In build 1 the boxes that suggest names today
also offer listed spellings. They match by spelling only. Build 2 adds the names.

### The modifier form [2]

```
Modifiers
Use the game's variables. Each layout matches them to its own values under Compendium,
Names, in the layout editor.
+----------------------------------------------------------------------------------+
| Adds 1 to All saves                                          [Edit]  [Remove]    |
+----------------------------------------------------------------------------------+
+----------------------------------------------------------------------------------+
| Changes                        How              Amount                           |
| [ Armor class  armor_class v]  [ Adds to v ]    [ dex|                        ]  |
|                                                 +------------------------------+ |
|                                                 | Dexterity modifier   dex_mod | |
|                                                 | Dexterity save      dex_save | |
|                                                 |------------------------------| |
|                                                 | Add "dex" as a variable      | |
|                                                 +------------------------------+ |
| Bonus type (optional)          Only when (optional)  Applies                     |
| [ ward                      ]  [                  ]  [ While on v ]              |
|                                                              [Done]  [Remove]    |
+----------------------------------------------------------------------------------+
[Add modifier]
```

And **Changes** when it is pressed:

```
+-- Search variables -----------------------------+
| [ ac|                                         ] |
|  Armor class     armor_class     AC             |
|  Pace            pace            Acceleration   |
|-------------------------------------------------|
|  Add "ac" as a variable                         |
|  Use "ac" as typed                              |
+-------------------------------------------------+
```

**Changes is a button that looks like a menu and opens Obsidian's own suggestion window**, the one the starter
picker uses. A plain menu cannot be searched by other names or add one. That window already works by keyboard and on
touch.

- The button shows the name and the spelling. With nothing chosen it says `Choose a variable`.
- It lists variables first, groups included. Then names that other modifiers use, marked **Not listed**.
- `might.value` and `mod.might` find Might, and **Add** lists the name without them, as a use is counted.
- **An unlisted value is shown as it is**, with **Not listed**. It is kept until another is chosen.
- **Several groups** are shown together: `All saves, All skills`. Choosing replaces them all. The window says so on top:
  `This changes 2 groups. Choosing one replaces both.` To write several, choose **Use "@saves, @skills" as typed**.
- **A game with no list has the same control.** It then offers the names other modifiers use, **Add** and
  **Use as typed**. Two controls for one field would be two things to learn, and the file is the same.
- A group today makes the whole modifier one line of text (`fitsFields` refuses `@`). That changes: a change that names
  only groups gets fields. `@` alone, or groups mixed with names, stays a line of text.

**Amount and Only when. My choice: the boxes and their suggestions stay as they are**, since a formula is typed.

- A suggestion shows the name and the spelling, and a press puts in the spelling.
- Both boxes are in the theme's code font, as is **In formulas** of the small window.
- **Bonus type** and **Only when** say `(optional)` after their labels. A gray placeholder would say what the row does not
  say at full contrast (`docs/UI.md` §6), and nothing is written for an empty one.
- It matches any of a variable's names, one of several words too: with `armor cl` before the caret, Armor class is
  offered and replaces both words. The longest match before the caret is used.
- `mod.mi` offers `mod.might`. Groups are never offered.
- The last row is `Add "dex" as a variable`, where the word at the caret could be a spelling and is not one already.
- The list opens on typing only, as today. A press on a suggestion moves no focus, so a phone's keyboard stays up.

**Adding a missing one. My choice: a small window, saved at once and apart from the entry.**

```
+-- Add a variable ---------------------------------+
| Name          [ Dexterity                      ]  |
| In formulas   [ dex                            ]  |
| Saves to Emberfall (system.sheetbook)             |
|                                [Cancel]  [[Add]]  |
+---------------------------------------------------+
```

- One Save writes one file, and the entry may be in another. So the variable is written by itself, and **the entry's
  text stays typed, unsaved and unchanged**, even where both are in one file.
- Then the spelling goes in the field, and focus returns there. **Cancel** changes nothing.
- It opens with **Name** focused where there is a physical keyboard, which is the app's own rule. On a phone nothing has
  focus until a box is tapped. **Nothing in the entry behind a window has focus**, so typing never goes there.
- The notice has **Undo**. It takes the variable out and leaves the spelling in the field, now with the hint.
- If the write is refused, the window stays open and says why.
- The file may change while either window is open. A choice goes to the same modifier, wherever it is by then, and the
  rest of it stays as the file has it. Where that modifier changes something else by then, or is gone, nothing is put
  anywhere, and a notice says: `The modifier changed or was closed meanwhile, so nothing was put in it.`
- If it makes the book Homebrew, and the unsaved entry was going to make it too, the entry goes into that book.
- The new variable is offered at once in every other modifier of the form. The form is not drawn again, so nothing
  typed or focused is lost.

**A finished modifier is a sentence.**

- The words are the picker's own (`changeSentence`), so the editor and the sheet say the same: `Adds 1 to All saves`,
  `While on: adds 2 to Armor class (ward)`, `When might >= 3: adds dex_mod to Armor class`. Formulas stay as written.
- A name that is not listed is in quotes: `Adds 2 to "armour"`. Its hint, where it has one, stands under the sentence.
  A part of a listed variable, such as `hp.max`, has no name of its own, so it is in quotes too, and has no hint.
- **Edit** opens the fields and focuses **Changes**. **Done** closes them and focuses **Edit**. They are read out with
  the sentence: "Edit, adds 1 to All saves".
- **My choice: nothing closes by itself.** A modifier that becomes complete while it is typed stays open until **Done**,
  or until the entry is opened again. The form would jump under the caret.
- **One that has a fault, is unfinished or cannot be read stays open**, and has no **Done** until it is right. So Save
  always has a field to go to.
- **Remove** stays as it is, with its **Undo**. The bin becomes the word.
- The line of code under an open modifier stays. It shows what the file will hold.
- An entry that is read-only shows the sentences without buttons.

**A box with an error has a red edge**, with focus and without, beside the ring of focus. This is one rule for every
text box of the editor, in its small windows and on the page of an import too. On a phone the app gives a text box no
border, so the edge is drawn inside the box there. *Seen in the real app on **Amount** and on **Changes**, a button with the
same edge. In the small windows and on the page of an import it has not been seen there yet.*

### Every error state

| What is wrong | What happens |
| --- | --- |
| `variables` is not a list | None is read. **Problems** and the page say `Its "variables" is not a list, so it lists none. Make it a list.` The game opens, saves entries and picks |
| One item is not an object, or has no usable `id` | That one is left out, and **Problems** says which, by its place and name |
| `name` is missing or not text | The spelling is shown as the name. Reported if it is not text |
| `also` or `heading` is of the wrong type | That part is left out and reported. The variable stays |
| Two of one spelling in one file | The first is used. **Problems** says `armor_class is listed twice in system.sheetbook. The first is used. Take the other out.` It says so for a file that is not read first too |
| One spelling in two files, the game's and a book's or two books' | No problem. The first is used, and its page says who else lists it. This follows a kind's field declared twice, which is reported only where the two disagree on what an entry holds. Two variables of one spelling never do |
| Two that share a name | Allowed. Said on the variable's page |
| A file of the game cannot be read | The page works from the rest. It is said where the spelling is changed |
| A save is refused | As for a kind: the reason, the file and the fix, and the text stays |

### Keyboard, focus and reading aloud

- The table has the keys of the page of all books: Tab to the first row, arrows between rows, Enter to open.
- After **Add** on one name, focus goes to the next name, then to **Add variable**. After **Add all**, to the first row
  of the table. The first variable makes **Add variable** the main button, and focus does not follow that.
- After **Discard** on a new variable, focus goes to what began it: **Add variable** or **Add the first variable**.
- After Delete, focus goes to the next row, and after the last one to the main button there is then. After **Back to
  variables**, to the row that was open.
- Each write says once what it did. A hint is tied to its box and is not repeated on each key.
- Only existing colors and variables are used, so the four themes follow.

### What it reuses

The page of all books' table and head, `FormSession` and its frame, `drawNameBox`, `drawListBox`, `drawTextBox`,
`drawBookField`, `offerUndo`, the drafts store, `suggestNames`, `changeSentence`, and Obsidian's `Modal` and
`SuggestModal`. No new gesture.

## Config fields

None. No component gains a config field, and neither does a layout. A variable's own fields:

| Key | Kind | Label | Description |
| --- | --- | --- | --- |
| `name` | text | Name | None |
| `id` | text | In formulas | What applies, from **A variable's page** |
| `also` | list of text | Also called | **[1]** One a line. Search finds it by these too. **[2]** One a line. Modifiers can be written by any of these names. |
| `heading` | text | Heading | Variables with the same heading are listed together. |

The text under **Also called** changes in build 2, since a modifier cannot use those names before it.

## Data and file model

An optional list beside `kinds` in the game's own file, and with the same key in a book:

```json
"variables": [
	{ "id": "armor_class", "name": "Armor class", "also": ["AC"], "heading": "Defense" },
	{ "id": "@saves", "name": "All saves" }
]
```

- **My choice: the spelling is `id`.** Every other list of the format has it, and the code that changes one item, cuts
  it and puts it back finds an item by it. It is compared exactly, capitals included. Other ids are not.
- **Read order:** the game's own file, then its books in the order they are read today. The first of a spelling is used,
  whole, and nothing of a second is mixed in. The others are kept beside it, by book and file, for the variable's page.
- **A save writes only what changed**, through the same splice as a kind. The rest stays byte for byte: keys the plugin
  does not know, on a variable too, number spellings, line endings and a byte order mark. An emptied optional part
  loses its key. A variable with no `also` is not given one.
- **The first variable adds the key** at the end of the file's object. Deleting the last leaves `[]`, as kinds do.
- **An older version ignores the key** and keeps it.
- **An import** never writes variables. An update of an import keeps the list and its numbers. It rewrites the file's
  spacing, as it does today, so only the content is held to be the same. Adding a variable to an imported book counts
  as a change to it, so the next update asks first.
- **Convert JSON compendium files** renames and writes no bytes.
- **Notes and layouts:** nothing changes. A picked record keeps its modifiers as written.

**How a use is counted.** Every name in a modifier's target, amount and condition, once an entry, over every entry read:

1. A group counts as `@name`. Several groups count for each.
2. `mod.` in front is left off.
3. A name that is listed counts as itself.
4. Otherwise the longest listed part that ends at a dot: `hp.max` under `hp`.
5. Otherwise a final `.value` is left off, and the name is not listed.

**What could not be read is held as data, and not only as a sentence**: the file, and the entry where there is one. It
covers a file, an entry that was left out, a modifier, and an amount or condition that is no formula. A copy that is
left out on purpose is not one of them.

**A known point for the later run that matches a layout to variables.** Under a layout's **Names**, `@saves` and
`saves` are matched by one line, `saves`, since `translateChange` looks a group up by its own name. The box refuses
`@saves = x`. The layout's report still says `Match it to one under Names` for `"@saves"`, which reads as if that could
be written. This run changes neither. As variables they are two, and that run has to decide what one line means for both.

### Modules

| Module | What it does |
| --- | --- |
| `src/parse/compendium-variables.ts` [1] | Reads the list, the rule for a spelling, a spelling from a name and a name from a spelling. Pure |
| `src/parse/compendium-variable-uses.ts` [1] | Who uses what, what is not listed, and what could not be read. Pure, worked out once for each state of a game |
| `src/parse/compendium-typed-variable.ts` [1] | What was typed, and the item it makes. Pure |
| `src/compendium-variable-writer.ts` [1] | Decides a save, a delete and several at once, as the kind's writer does |
| `src/editor/compendium-variables-page.ts`, `-variables-unlisted.ts`, `-variable-form.ts`, `-variable-session.ts`, `-add-several.ts` [1] | The page, the box, the form and the window |
| `src/editor/compendium-variable-said.ts`, `-variable-place.ts`, `-add-variables.ts` [1] | What is said of who uses one, where one goes, and several in one write with **Undo** |
| `src/editor/compendium-change-picker.ts`, `-add-variable.ts`, `-modifier-line.ts` [2] | The window for **Changes**, the small window, and the sentence |
| `src/editor/compendium-add-window.ts` [2] | What the small window and **Add several** share |
| `src/editor/compendium-variable-offers.ts` [2] | Which variables a typed text could mean, in the window and at a caret, and how one is shown in a list |

Changed in build 1: `compendium.ts`, `compendium-edit.ts`, `compendium-kind-home.ts`, `compendium-drafts.ts`, the
editor's `Shown` and routes, `compendium-editor-view.ts` (a saved tab reopens on both pages), `compendium-kinds.ts`,
`compendium-unsaved.ts`, `compendium-put-back.ts`, `modifierHints`, and the sentences that list what cannot be changed
or what **Allow editing** covers (`The name, kinds and fields of…` gains `variables`). Changed in build 2:
`compendium-typed.ts` (`fitsFields`), `compendium-modifier.ts`, `compendium-variables.ts` and `modifier-cell.ts` of
`src/parse/`; `compendium-modifier-form.ts`, `compendium-name-suggest.ts`, `compendium-entry-form.ts`,
`compendium-entry-page.ts`, `compendium-variable-form.ts`, `compendium-variables-page.ts`, `compendium-add-several.ts`
and `compendium-add-variables.ts` of `src/editor/`; the names a sentence is said by in
`src/components/modifier-breakdown.ts`; `src/en.ts` and `src/styles/compendium-editor.css`.

## Acceptance criteria

No picture and no criterion comes from the harness, as in the latest runs. Its code still has to build. For each build:

- [x] `npm run lint`, `npm test`, `npm run build` and `npm run docs:build` pass. *Build 1, 2027-01-01. Build 2, 2027-01-02, each commit by itself too, with `docs:build` on the last.*

### Build 1, held by tests

- [x] A game with no `variables` reads, lists, saves and picks as before. Opening its Variables page writes nothing.
- [x] Each row of **Every error state** has a test, and the game still opens in each.
- [x] Each row of **What a spelling may be** has a test, in the file and in the form, with its sentence.
- [x] `Might` and `might` are two variables.
- [x] Two of one spelling in one file give the first and one problem, in the game's file and in a book.
- [x] One spelling in the game's file and in a book, in two books, and in two files of one book gives the first and no
      problem. Its page says who else lists it, for one, two and four others. It can be saved.
- [x] Deleting one that another file lists shows the other in the table, with the same count, and lists no missing name. The
      line and the notice name the book. **Undo** and **Put back** each give the old bytes and the first one again. One
      listed twice in its own file loses only the first.
- [x] Uses: `might.value`, `mod.might` and `might` count as one; `hp.max` counts under itself, under `hp`, and as not
      listed, by what is listed; `@saves` and `saves` are apart; `@saves, @skills` counts for both; an entry that uses a
      name three times counts once; a replaced entry counts.
- [x] A name used only in conditions is told apart. One that is in an amount too is not.
- [x] An unreadable file, entry, modifier and amount are each named with their file, and the spelling still saves.
- [x] A spelling in use is not a box. One that comes into use before the write is refused, with the text kept.
- [x] Adding, changing, deleting and putting back change that item's bytes and no others, with unknown keys on the file
      and on a variable, `2.50`, Windows line endings and a byte order mark.
- [x] The first variable in a file adds the key and nothing else.
- [x] Renaming a variable changes no entry's bytes.
- [x] In a game that is not the user's, every way to add writes to their book, and the game's file is never written.
- [x] In a game of the user's, a variable from a read-only book opens as text, names the book, has no **Save** and no
      **Delete**, and no way to add or save writes that book. After **Allow editing** it can be saved.
- [x] Each row of **The main button** has a test, and no other button there has the accent. The same after the first is
      added, after the last is deleted, and after an entry gains or loses an unlisted name. Focus stays where it was.
- [x] A game whose only variable is in a book has **Add variable** as the main button.
- [x] The Variables page has no **Back to kinds** on a wide tab and has it on a narrow one. A variable's page has **Back
      to variables** on both.
- [x] The page's first sentence is word for word the one in **The hint**.
- [x] **Add all** and **Add several** are one write each. **Undo** gives the old bytes. After a change from outside it
      does nothing and says so. After a new book it is not offered.
- [x] An update of an import keeps `variables`, unknown keys and `2.50`, and asks first once a variable was added to it.
- [x] A first import into a game with a list, one that declares a kind in the game's own file, and one that makes a
      game, each keep any list that was there.
- [x] **Convert JSON compendium files** keeps every byte of a file with a list.
- [x] Unsaved text comes back after a reload, is listed under **Unsaved**, and survives a crash between the write and
      the end of the save, with a changed spelling too.
- [x] The left side's fallback focus is the first kind, not **Variables**.
- [x] The hint is word for word the one in **The hint**. Each row of its table has a test.
- [x] `src/parse/` and `src/formula/` import nothing from `obsidian`.

### Build 1, held by `npm run vault:check -- compendium-variables`

The owner is asked before each run.

- [x] In Bare Skerry, **Add the first variable** is the main button, and **Add variable** is once one is saved.
- [x] In Quiet Harbor, **Add all** is the main button. One press on it lists every missing name. Only
      `system.sheetbook` changes.
- [x] In Lanternreach, the counts, headings and the box are those of the fixture's table.
- [x] Lull opens as text and names Core rules. `core-rules.sheetbook` is byte-identical at the end.
- [x] Might says that My lantern lists it too. Delete it: Brawn is listed with the same 2 entries. **Undo** gives the
      file's old bytes.
- [x] Rename Armor and save. No entry's file changes. Its spelling is text.
- [x] Change the spelling of Echo, which nothing uses. The page names `broken.sheetbook` and Cracked charm, and saves.
- [x] In Far Orchard, add one name and one variable. The game's file is byte-identical. Both are in the user's book.
- [x] Delete, **Undo**, delete, reload, **Put back**: the file is byte-identical, `2.50` included.
- [x] All of it by keyboard alone, and by tapping under mobile emulation, at 380 wide with nothing cut or scrolling
      sideways.
- [x] In a column 618 high with twelve books, the number of kinds that are whole is measured again. It is five at
      least.
- [x] Screenshots of the page with a list, with none in both its states and read-only, and of a variable in use and one
      that nothing uses, each at full width and at 380, in Obsidian's default theme and ITS, light and dark.
- [x] The earlier compendium checks pass. *On the final code of build 2: `compendium-entry-editor` 23 of 23, `compendium-import`
      9, `compendium` 30 and `compendium-editor-layout` 35. `compendium-file-type`, 6 of 6, ran on the final code of build 1 only.*

### Build 2, held by tests

- [x] Choosing by name, by another name and by spelling writes the spelling, byte for byte what typing it writes today.
- [x] A modifier nobody touched keeps its bytes, whether it was opened with **Edit** or not.
- [x] An unlisted value and several groups are shown, kept, and replaced only by a choice.
- [x] A change that names only groups gets fields. `@` alone and a mix stay text.
- [x] Amount and Only when match a name of several words, keep `mod.`, offer no group, and put in the spelling at the
      caret with the rest of the formula unchanged.
- [x] Adding a missing one writes the variable alone. The entry's typed text is the same before and after, in one file
      and in two, and saving it then asks nothing.
- [x] **Undo** and a refused write each leave the entry's text alone.
- [x] Each finished modifier says what `changeSentence` says for it in the picker, with the variable's name.
- [x] A faulty, unfinished or unreadable modifier is open and has no **Done**. Save focuses its field.
- [x] Nothing closes while it is typed in.
- [x] In a game with no list, a modifier can be written, and its bytes are those of today.

### Build 2, held by `npm run vault:check -- compendium-variables`

The owner is asked before each run.

- [x] In a new game, list two variables and write a modifier without typing a spelling. Pick the entry on a sheet that
      matches them under **Names**. The number changes.
- [x] Add a missing variable from **Amount** while the entry has unsaved text. The text stays, and then saves.
- [x] On a phone, with that window open from **Amount** and from **Changes**, a typed letter goes nowhere in the entry.
- [x] The same by keyboard alone, and by tapping under mobile emulation. One button is pressed by key there: the app's
      floating bar covers **From compendium** of the last list of a sheet.
- [x] An **Amount** that is wrong has one red edge, at full width and at 380, and so has **Changes** with nothing chosen.
- [x] Bell of calm shows both its groups and keeps its bytes after another field is saved.
- [x] Screenshots of an open modifier with its suggestions, the window for **Changes** and finished sentences, at full
      width and at 380, in the four themes.

### Checked by the owner

- [ ] **[1]** Say whether the page explains itself to someone who has never written a formula. *For the owner.*
- [ ] **[1]** On a real phone: add a variable, leave the app and come back. The text is there. *For the owner.*
- [ ] **[2]** On a real phone: write a modifier from nothing, and say whether the lists are comfortable with the
      keyboard up.
- [ ] **[2]** With a screen reader: choose in **Changes**, and hear a finished modifier with its two buttons.

### The vault fixture

Built by `vault-check/compendium-variables-fixture.mjs` through `buildFixture`, in the throwaway vault only. All of it is
invented. It writes four folders under `Sheetsmith compendiums`, one layout and one character, and touches no other.

**Lanternreach**, which the user may edit. Kinds: Charm, and Gear with a **Yes or no** field Worn.

Core rules is read-only and My lantern is the user's. The check of build 2 allows editing Core rules for the steps that change
its entries, and takes that back after.

| Variable, in this order | Rest of it | Used by |
| --- | --- | --- |
| `hp`, Health | also Life | 1: Stone draught (`hp.max += 5`) |
| `armor`, Armor | also AR; heading Defense | 3: both Ember wards, Hide coat |
| `echo`, Echo | heading Defense; an unknown `"weight": 2.50` | Not used |
| `might`, Might | heading Abilities | 2: Ox belt (`might.value`), Hide coat (`mod.might` in the amount) |
| `@saves`, All saves | heading defense, in small letters | 1: Bell of calm (`@saves, @skills += 1`) |
| `armor`, Second armor | A second one of that spelling in the same file | In Problems, not in the table |
| `cold ward`, Cold ward | A spelling that is no name | In Problems, not in the table |
| `lull`, Lull | In `core-rules.sheetbook`, so it is locked | Not used |
| `might`, Brawn | In `homebrew/my-lantern.sheetbook`, a second file with that spelling | Not in the table and not in Problems |

All but the last two are in `system.sheetbook`. The table shows six: Health and Lull, then Armor, Echo and All saves under
Defense, then Might under Abilities.

- `system.sheetbook` also has an unknown key at its root.
- `core-rules.sheetbook`: the entries above. Hide coat has `when worn`. Tall tale has `Armor += 1` and `renown += 1`.
  Cracked charm has the change `armor plus 2`, which cannot be read.
- `homebrew/my-lantern.sheetbook`, the user's: its own Ember ward, which replaces the first.
- `broken.sheetbook`: JSON that is cut off.
- **Not listed:** `@skills`, `Armor` (with the sentence about capitals), `renown`, and `worn` as used only in
  conditions. **Add all 4.**

**Quiet Harbor**, which the user may edit. No list. Three entries that use `tide`, `keel` and `@crew`.

**Far Orchard**, which the user may not edit. Two variables, `bloom` and `root`, and one entry that uses `sap`. Its book
`homebrew/my-orchard.sheetbook` is the user's.

**Bare Skerry**, which the user may edit. One kind, no entries and no list. The check of build 2 lists two variables here,
writes an entry, which makes `homebrew/homebrew.sheetbook`, and points the layout at this game to pick it. It puts the
layout back and takes that book away.

**The layout** Lantern workshop has Armor, Might and Health, a list of charms, and **Names** lines for `armor` and
`might`. **The character** is Wick.

| What to press | What happens |
| --- | --- |
| Lanternreach, **Variables** | Six rows, `6` on the left, four names in the box, all gray. **Problems** has the second Armor and Cold ward, and not Brawn |
| Echo, change the spelling | The two sentences about what could not be read. It saves |
| Armor | Its spelling is text, with 3 entries |
| Lull | Text to read. It comes from Core rules, with **Allow editing** |
| Might | `My lantern lists it too. This one is used.` |
| Might, **Delete**, then **Undo** | Brawn with 2 entries, and nothing new in the box. Then Might again |
| **+ renown**, then **Undo** | Listed, then gone. The file is as before |
| Quiet Harbor, **Add all 3**, the main button | Three variables: Tide, Keel, All crew. **Add variable** is now the main one |
| Bare Skerry, **Add the first variable** | A new variable's form |
| Far Orchard, **+ sap** | Saved in My orchard |
| **[2]** **Allow editing** on Core rules, then Hide coat, **Edit**, type `life` in **Amount** | Health is offered, and puts in `hp` |
| **[2]** Bell of calm | Two groups in one sentence, `@skills` in quotes. With Core rules allowed, **Edit** shows both in **Changes** |

## Docs edits `/land-it` writes

**Build 1**

- `docs/SPEC.md` §3.4: the `variables` list, where it is read and written. §13: a new Resolved entry, **May a game list
  the values its modifiers use?**, with the answer above and the known point about `@saves`.
- `docs/PATTERNS.md`: the new modules in its list. `docs/UI.md` §9: the new page on the row for tables, and the box.
- `docs/features/compendium.md`, `compendium-entry-editor.md` (**Q6**) and `compendium-editor-layout.md` (**The left
  side**, its measure of six kinds, and the table of main buttons): a pointer here, where a text is replaced.
- `docs/features/compendium-entry-editor.md` **Q1**: it still quotes the old **Allow editing** question for a book. It is
  now `Saving an entry, a kind, a field or a variable then changes its file.`
- `docs/BACKLOG.md`: two entries of one name among those that use a spelling, and the new places of three known gaps: the
  faint focus ring, the missing red border on a phone, and the focus lost after **Undo**.
- `README.md`: variables in the sentence about what a save writes.
- `site/guide/compendium.md`: a new section **List the game's variables**; **Start a game** and **Find your way
  around** name the row; the read-only section says where an added one goes; **Write a modifier** says to list values
  first, and **to use While on for something that works only while it is worn or active, not a condition such as
  `worn`**; **Match the names** says that these are the variables' spellings; **Write the files by hand** shows the
  list. `site/guide/guide.test.ts` follows.

**Build 2**

- `docs/UI.md` §9: the finished modifier, the window for **Changes**, and the red edge of a box with an error.
  `docs/PATTERNS.md`: the new modules. `docs/SPEC.md` §3.4: that the form chooses and adds.
- `docs/features/vault-check.md`: how a check waits for the page to come to rest.
- `docs/features/compendium-entry-editor.md` **Q6**: a pointer here for the form.
- `site/guide/compendium.md`: **Write a modifier** is rewritten for choosing, adding a missing one, and **Edit**,
  **Remove** and **Done**.

## Commit boundaries

A plan for `/land-it`, once for each build. Each commit builds and passes.

**Build 1**

1. `feat: Read a game's variables and who uses them`. The three pure modules, the reader and their tests.
2. `feat: Write a variable without touching the rest of its file`. The writer, its places, and the tests for imports and
   conversion.
3. `feat: Give a game a page for its variables`. The row, the page, the box, the form, **Add several**, unsaved text, delete,
   **Undo**, and the focus fix.
4. `feat: Check a modifier's names against the variables`. The hint and the suggestions.
5. `test: Check variables in the vault`. The fixture and the check.
6. `docs: Describe a game's variables`.

**Build 2**

1. `refactor: Share what the windows that add variables do`.
2. `feat: Read a change of groups as fields`. The pure modules, and the names a sentence is said by.
3. `feat: Choose a modifier's variables from the list`. The suggestions, the window, adding a missing one and the
   sentence. They are one commit, since all four are in the form of a modifier and its tests.
4. `test: Wait for the page to come to rest in a vault check`. The wait, how a box is measured and named, and their use in the
   checks that were there. They serve every check, so they are apart from the next.
5. `test: Check the modifier form in the vault`.
6. `docs: Describe writing a modifier from the list`.

## Deliberately not doing

- **The layout's Names box, and matching a layout to variables.** A later run. The box works with the same spellings.
- **Cards that say what they stand for.** A later run.
- **Duplicate**, and **Save and write another**. Later runs.
- Changing a spelling in the entries that use it.
- Telling a record's own field from a variable, or hiding a name from the box for good.
- Sorting by a column, moving a variable by hand, links from **Used by**, and a list of variables the plugin suggests.
- Removing from the editor a variable that is not used because an earlier file lists its spelling. The page of the one in
  use names its book, and it can be taken out of that file by hand.

## What the brief says that the code does not

- **A group could not be chosen in fields at all.** `fitsFields` refuses every `@`, so such a modifier is one line of
  text today. Build 2 changes that.
- **`gameNames` skips groups, and lists `might` and `might.value` as two.** It drops only `mod.`. The counting here is
  new code, not that function.
- **What could not be read is only a sentence today.** Naming the file where a spelling is changed needs it as data.
- **An update of an import is not byte for byte.** It keeps content and number spellings, and rewrites spacing.
- **The first idea for the modifier form left out Applies**, which the form has and keeps. It also ended a finished
  sentence in "always". The picker's words, which are reused, say nothing for always and start with `While on:` otherwise.
- **The layout's report tells the user to match `"@saves"`** in a box that refuses `@` (**A known point**).
