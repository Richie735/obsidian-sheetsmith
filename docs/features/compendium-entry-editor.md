# Compendium entry editor

Status: shipped, in two landings: entries first, then games and kinds
Brief: a user adds, changes and deletes compendium entries, and creates a game with
its kinds and fields, without opening a JSON file. This is run 2 of 4 for the
compendium. Run 1 (`docs/features/compendium.md`) is merged. The four runs ship in one
release, so nothing here is released before run 4.

The brief's ten questions are answered under **Q1** to **Q10**. **Whose `system.json`
it is** comes right after Q1, because it follows from it.

**The owner has decided three things:**

1. The full design, not the smallest version.
2. **Two landings.** This run builds landing 1, entries. Landing 2, games and kinds, is a later run
   on this same spec. What belongs to it is marked **[2]** or says so.
3. All four additions to the first approved wording (**Additions to the wording, approved**).

## Model question

**It touches §3.4's "The plugin reads these files and never writes one", and adds a §13
entry.** The owner has settled it: the plugin may write compendium files, within limits.
The approved text is in **Docs edits `/land-it` writes**.

- **Does the contract grow?** No. `ComponentDefinition`, `RenderContext` and
  `PickRequest` are unchanged, and no component learns that an editor exists. The picker
  gets one more callback from its host.
- **What does it publish to formulas?** Nothing.
- **What does it store?** Compendium files, in the format of run 1 plus one optional key
  (**Whose `system.json` it is**). Two lists in the plugin's settings (**Q1**). Unsaved
  text on the device (**Q9**).
- **Constraint 3** is about notes, and no note is written. The files get a stricter
  promise: a save leaves every byte outside what it changes as it was (**Writing one
  thing**).
- **Constraint 4** holds because nothing here writes a character or a layout.
- **Constraint 5.** The code that finds and replaces a piece of JSON text is pure and
  lives in `src/parse/`.

## What it does

The compendium editor is a tab that lists a game's entries beside a form. A user writes a
spell, saves it, and it is in the picker. Changing an entry in a book that is not theirs
saves their own version, which takes the original's place. A user with no files at all can
create a game, say what kinds of thing it has, and start writing.

## Smallest version

Not chosen. Kept for the record.

The tab, entries in the user's own books, **Make my version**, **New game**, adding and renaming
kinds and fields in the user's own games, and everything that protects data (Q1, Q4, Q5, Q8 to Q10,
the writer). **It gives up:** adding to somebody else's game, removing or retyping a kind or field,
the modifier form (one checked text line instead), what the original says now, **Preview**, and the
ways in from the picker and the layout editor (a command only).

## Design

### Q1. Which books are the user's own

**The words are replaced** by `docs/features/compendium-editor-layout.md` (**The names**, **Read-only, said once**): the names of the two
buttons, the sentence, the confirmation and **Yours** on a row. The rule, and which button leads, stand. A book is allowed and
taken back in the `[...]` menu of its own page, and no longer on the game's (**A book's page**). The question now says
`Saving an entry, a kind, a field or a variable then changes its file.`, since a book can hold all of them
(`docs/features/compendium-variables.md`).

**A book is the user's own when they say so, or when this editor created it. The mark is
kept in the plugin's settings, not in the file.** An unmarked book is read and never
written.

- **A mark is needed.** Without one, every book would be editable, and the next update to
  an official file would erase the user's changes. Nothing in a file can tell the two
  apart: a hand-written `core-rules.json` looks like a downloaded one.
- **Unmarked means not theirs**, because that mistake is harmless. The user is offered
  **Make my version**, or one press to say the book is theirs. The opposite default would
  lose work without a word.
- **How a user says so.** An entry of an unmarked book opens as a page to read. Under its
  title: `Core rules is not marked as yours, so it is not changed.` with **Make my
  version** and **This book is mine**. **This book is mine** asks once: `Mark Core rules as yours?
  Saving an entry then changes its file. If someone else sends you a newer copy of that
  file, replacing it loses what you changed.` **Mark as mine** or **Cancel**.
- **Which button leads.** *Replaced on 2026-12-30: **Edit a copy** comes first in every folder,
  **Allow editing** is in the `[...]` beside it, and the folder chooses only the sentence in
  **Details** (`docs/features/compendium-editor-layout.md`, **A read-only entry's page**).*
  Plugin settings often differ between a user's devices, for example where
  the phone has its own settings folder, so a user meets their own books unmarked there. Where
  the book is in a homebrew folder, **This book is mine** comes first and is the main button.
  Anywhere else **Make my version** does. Both are always there, and both do the same as ever.
  - **A homebrew folder** is a folder named `homebrew`, in any mix of capitals, anywhere between
    the game's folder and the file: `Emberfall/homebrew/my-table.json` and
    `Emberfall/Homebrew/house/my-table.json`. The game's own folder and those above it do not
    count, and `homebrew-old` is another name.
  - **A book in several files** counts only when every one of them is in such a folder. The mark
    opens all of its files to writing, so one file elsewhere is reason to be careful.
  - **The folder never marks a book.** Nothing is written, and no book is shown as **Yours**,
    until the button is pressed and the question answered.
- **The game's own page lists every book with a Mine toggle**, so a mark can be taken back.
  Taking it back writes no file.
- **A new entry's Book menu can mark one too [2]**, or a device without the mark would offer only a
  new book there. After **New book…** comes one choice for each unmarked book in a homebrew folder,
  by the rule above, every file of it included: `This book is mine: My table…`. The dots say that a
  question follows, as in **New book…**.
  - **Where two books in the menu share a name, each says its id as well**, `This book is mine:
    Homebrew (homebrew-2)…`. That is likely, since **Homebrew** is the name filled in for a new one.
  - **Choosing one asks the question above.** Until it is answered the menu shows what it showed
    before. On **Mark as mine** the book is marked, the entry is to go into it, and everything typed
    stays. On **Cancel** all is as it was, a name typed for a new book included, and focus is back on
    the menu. Neither writes a file.
  - **An unmarked book anywhere else has no choice here.** It is marked from the game's page or from one
    of its entries. Where every book is marked there is none to offer.

**Why the settings and not the file.** Whether a book is mine is a fact about me and the
book, not about the book.

| | In the file | In the settings (chosen) |
| --- | --- | --- |
| Homebrew sent to a friend | Arrives marked as the friend's. They edit it directly, and the author's next copy erases that | Arrives unmarked, so the friend is offered their own version |
| A second device | The mark comes with the file | It comes only if both devices share plugin settings. If not, the user marks it again, and in a homebrew folder that button leads |
| Replacing my file with someone else's of the same id | The mark goes with my file | The mark stays, so the next edit goes into their file. The book shows as **Yours**, and the user made the swap themselves |
| Writing it | One more write to a compendium file | None |

The settings hold `ownBooks` (`emberfall/my-table`) and, from landing 2, `ownGames` (`emberfall`),
compared as ids are today. **A lost mark costs a press and an answer, and never a wrong write.** For
run 3: an importer that writes a book whose id is marked must ask first or clear the mark. **It does
one or the other:** it asks before it updates a marked book, and it clears an old mark when it makes a
new book of that id. It never writes over a book that no import made
(`docs/features/compendium-import.md`, **O2**, **O3**).

**Rejected:** a `homebrew` folder *as the mark*. Run 1 lets files sit anywhere, so a hand-written
`core-rules.json` would have to be moved to be edited, and a friend's book dropped into that folder
would be open to writing with nobody asked. As a hint for which button leads, a wrong guess costs
nothing: the other button is beside it.

### Whose `system.json` it is

**The words, and where they stand, are replaced** by `docs/features/compendium-editor-layout.md` (**A kind's page**, **Game settings**):
**Add to**, and the sentence on every locked field. Which file is written stands.

**The same rule: it is the user's own when this editor created it or they say it is.** The
two cases then differ.

- **The game is theirs.** Its name, kinds and fields are written in `system.json`.
- **It is not theirs.** `system.json` is never written. **A kind or a field the user adds is
  written in their own book**, under a new optional `kinds` key beside `entries`:

```json
{
  "book": { "id": "my-table", "name": "My table" },
  "kinds": [
    { "id": "spell", "fields": [{ "id": "mishap", "name": "Mishap", "type": "prose" }] },
    {
      "id": "vessel",
      "name": "Vessel",
      "fields": [{ "id": "crew", "name": "Crew", "type": "number", "filter": true }]
    }
  ],
  "entries": []
}
```

- **The rule for reading it.** A kind whose id the game has adds its fields after the
  game's. Any other id is a new kind. `system.json` is read first, then books by path. Where
  two declare one field, the first is used. A kind takes the first name given for it, or its
  id where none is.
- **Which book it goes into.** A kind's page has an **Add to** menu of the user's own books in
  this game, and **New book…**. It is the menu a new entry's **Book** is, so it offers `This book is
  mine: My table…` as well (Q1). It starts on the one that already declares something for this
  kind, or else the one saved to last. The fields of the chosen book can be changed; every
  other field is locked and says where it comes from. So one Save writes one file. In a book of
  several files it is the file that already declares this kind, or else any kind, or else the
  first by path.
- **Where two files of one book declare parts of the same kind, each has a choice of its own**, with its
  path in the words: `My table (homebrew/my-table-more.json)`. The other file's fields are locked, as any
  other file's are.
- **In a game that is the user's own, `system.json` takes it and there is no menu**, unless one of
  their books already declares part of the kind. Then the menu holds each place of theirs that declares
  it, `system.json` among them, and starts on the book. Without it the fields in their own
  `system.json` could never be changed. Where only one place of theirs declares it there is no menu, and
  the file is named. **New book…** is not in that menu, and `This book is mine: …` only for a book that
  declares part of the kind, since nothing new goes into a book there.
- **Changing Add to with something typed.** Fields being added go along to the new choice. While
  something the chosen file already holds is changed or removed, a field or the kind's name, the menu is
  disabled and says `You changed what homebrew/my-table.json already holds. Save or discard that
  first.` So no change is dropped, and one Save still writes one file. A field being added stays one in
  a book that already has a field of that name, which is said beside it, so it is still there on the way
  back.
- **Where the chosen book comes to declare the kind while something is being added**, what is added stays.
  It asks only where that part brings a name and another was typed, since a save would replace it.
- **A kind's name can be changed only where the chosen file is the one that gives it**, or where none
  does. Anywhere else it is locked, and says where it comes from, as a field does.
- **With no own book, one is created**, named as in Q5, holding the new kind or field and
  `"entries": []`. It is not an empty book: it holds what was just saved. The empty list is
  written because run 1 reports a book without one.
- **An official update erases nothing**, since what the user added is in a file the update
  does not carry. A book sent to a friend brings the kinds it declares.
- **A book may use a kind another of the user's books declares**, and then a friend needs both.
  With only the one, its entries of that kind are not listed, stay in the file, and are named
  among the problems: `Emberfall has no kind called "vessel", so it is left out. Use a kind it
  has, or add the file that declares this one.` An entry that only uses an added *field* is
  listed without it, and the field is reported the same way. Adding the other book mends both.
  Both sentences replace run 1's, which name only `system.json`. So do two of the form's own: `Put it back
  in system.json or in a book`, of a kind that is gone, and `a kind the game has`, of an entry left out. **The sender is told first**,
  in the form: `Vessel is declared in My table. Anyone you send Homebrew to needs My table too.`
  Each book that declares something the entry uses has a sentence of its own.
- **If the official file later adds a field with the same id**, the official one is used.
  Where the types agree nothing is said, and the user's values show in it. Where they
  differ it is reported: `my-table.json: Spell already has a field called "mishap", as text.
  That one is used, so remove yours.` The user's values stay in the file.
- **If the official file drops the kind**, the user's additions stay and their entries still
  list with those fields. The rest of each entry stays in the file, reported as undeclared.

**Where the user's own game is not marked.** Plugin settings can differ between devices (Q1), and there
a new kind or field would go into a book although the game is the user's. So a kind's page, a new kind's
too, says before Save which file it goes into, under **Add to**: `Will be saved in
homebrew/my-table.json. Emberfall is not marked as yours, so its system.json is not changed.` **This
game is mine** is right beside that sentence.

- **It asks once, as a book does:** `Mark Emberfall as yours? Saving its name, a kind or a field then
  changes its system.json. If someone else sends you a newer copy of that file, replacing it loses what
  you changed.` **Mark as mine** or **Cancel**. Neither writes a file.
- **On Mark as mine nothing typed is lost.** The page is drawn again, says `Will be saved in
  system.json`, and Save writes there. Where one of the user's own books already declares part of the
  kind, that book still takes it, and the page still names that file.
- **Where `system.json` turns out to be one that cannot be written** (**Writing one thing**), the page
  says so with the fix, and the text stays.
- **On Cancel everything is as it was.**
- **The mark can be taken back.** The game's page has a **Mine** switch for the game, as it has for each
  book.

**The cost, said plainly:** in someone else's game the user cannot rename, retype or remove
the kinds and fields that came with it. They can only add. Those rows are drawn with
`Comes with Emberfall, which is not marked as yours.` **This game is mine** is on the page once, under
**Add to**, and not on each of those rows, which would show it a dozen times.

This changes run 1's format while nothing is released. It is landing 2, and approved.
**Rejected:**

- **Writing `system.json` anyway.** An update erases it, which the settled rule forbids.
- **A second system file of the user's**, such as `system.mine.json`. It is a third kind of
  file, and homebrew that was shared would arrive without it.
- **Copying the whole game.** Every official update would then be the user's to merge.

### Q2. When a kind or a field is renamed, removed or changes type

**A name can change freely. An id never changes here**, and entries, layouts and templates
refer to ids. The form shows the id under the name, to copy and not to edit: `In files and layouts,
range`.

What each part refers to: an entry names its kind's id and its fields' ids. A layout's
`compendium.system`, `compendiumKind`, `from` and `compendiumBody` name ids. **A picked
record names none of them**: it holds the layout's own keys, the values, and its
`book/entry`. **`whileOn` names nothing in a compendium.** It marks one of the layout's own
fields, so no change here reaches it.

| Change | Existing entries | Layouts | Picked records |
| --- | --- | --- | --- |
| Rename a game, kind or field | Unchanged | Unchanged. Menus show the new name | Unchanged |
| Add a kind or field | Unchanged. The field is blank | Unchanged until someone chooses it | Unchanged |
| Remove a field | The value stays in the file, not shown, and is reported | `from` and the template line stay stored and are reported. That field starts blank, and that line is left out | Unchanged |
| Change a field's type | A value that does not fit stays in the file, reads as blank, and is reported | `from` stays, and the new type converts as in run 1's Q3 | Unchanged |
| Remove a kind | Its entries stay in their files and are not listed. Each is reported | `compendiumKind` stays stored and is reported. **From compendium** opens on the sentence with the fix | Unchanged. An opened one says its entry is not in the compendium |

- **Putting it back repairs everything.** An id is made from the name (Q4), so adding
  "Casting time" again makes `casting-time`. Where the old id was spelled differently, such
  as `casting`, the form offers it: a field added to a kind whose entries hold undeclared
  fields shows **Use a field already in the entries**, listing them.
- **Text to long text and back fits every value.** Any other change leaves existing values
  that do not fit.
- **The form says the cost before Save**, counted over every entry of the kind, those that
  are replaced included:
  - `41 entries hold a Casting time. It stays in their files and is no longer shown. A
    layout that fills a field from it leaves that field blank.`
  - `41 entries hold a Level that is not text. Each reads as blank until it is saved again.`
- **Opening such an entry makes the repair easy.** The field shows the old value converted
  where nothing is lost (a number to text, `"3"` to a number, text to a list of one), says
  `Was a number. Save to keep it as text.`, and counts as a change. A value that cannot
  convert is shown under the field, with nothing filled in. A number becomes the text its file has for
  it, `2.50` or twenty digits, and not the value printed again.
- **Text typed in a field whose type then changes goes along**, into the box the new type has, to be
  corrected there. A list becomes a text with a line for each item, and a text a list with an item for
  each line. Yes or no has no place for it. There the menu waits, the text is shown with `You typed
  this before it became yes or no. Saving keeps it in the file.`, and **Discard it** lets it go, with
  **Undo**.
- **A type change does not convert the entries.** It would be many changes in many files
  behind one Save, and the approved wording allows one.
- **Removing a kind is a delete**, with Q10's undo, and its page says beside the button how
  many entries it hides. Removing a field is part of the kind's Save.
- **A delete takes out what the chosen file declares, and no more.** Where another file declares the kind
  too, it stays, and the page says so and why, with what the fields that go cost: `Spell stays, since
  system.json has it too.` What becomes of a layout is said once, after all of them. Only fields the file
  declares are counted, and none that is only typed.

### Q3. Where it opens, and how to get there

**What the command and the layout editor land on is replaced** by `docs/features/compendium-editor-layout.md` (**Ways in, and what
each lands on**).

**In a tab of its own, on desktop and on a phone alike**, as the layout editor does. It is
an `ItemView` of a new type, `sheetsmith-compendium-editor`, registered for no extension.

- **Not a modal.** Escape, a tap outside and a phone's swipe all close one, and this holds
  long text.
- **Not a view of one file.** A game is many files. Registering `json` would claim every
  data file in the vault (`docs/features/visible-layout-files.md` §1).
- `obsidian.d.ts` limits only pop-out windows to desktop. The layout editor and the sheet
  already open as tabs in the mobile app.
- An open editor is reused, not opened twice. The tab remembers its game and what it shows,
  so restarting Obsidian brings both back.

| From | How | It lands on |
| --- | --- | --- |
| Anywhere | The command **Open compendium editor**, with no default hotkey | The game last shown, or the only one |
| The picker, an entry's preview | **Open in compendium editor** | That entry |
| The picker, under the list and in its empty states | **Write a new spell** | A new entry of that kind. A search that found nothing becomes its name |
| The layout editor, **Compendium** section | **Edit compendium**, or **New game** where the folder holds none | The game, or a new one |
| The layout editor, **Pick from compendium** | **Edit this kind** | The kind |

The two rows for the layout editor are landing 2.

**From the picker, the editor opens in a tab of its own, and the sheet's tab stays as it was**:
its view mode, how far it is scrolled, the open record, and what was typed. The sheet is never
navigated or drawn again, neither by opening the editor nor by a save in it. Typed text is already
the sheet's by then: a field commits when focus leaves it (SPEC §4.2), and opening the picker took
the focus. An editor that is already open is used, moved to the entry, and what was unsaved in it
is kept.

- **The picker closes first**, since it would otherwise lie over the new tab.
- **With entries chosen it asks before closing**, since the press was not about them: `Open the
  compendium editor? The 2 spells you chose are not added.` with **Open editor** and **Cancel**.
  Cancel leaves the picker as it was, the choices still made. With none chosen nothing is asked.
- **Getting back to the sheet: Back to Aramil**, a button above both halves of the editor, named for
  the note. It is the same on desktop and on a phone, and it shows the sheet's tab again with focus
  on the button the picker was opened from. The sheet's tab can also be chosen as any other, in
  the tab bar on desktop and in Obsidian's tab list on a phone.
- **The button does not close the editor or ask**, as unsaved text is kept (Q9).
- **It is there only when the editor was opened from a picker**, for the last sheet that did so, and
  it survives a restart. If that tab was closed or shows another note, it opens the note in a new
  tab. If the note was renamed the button follows, and if it was deleted the button goes.
- **The picker does not reopen by itself.** Opened again, it reads the new entry.

### The editor

**Replaced** by `docs/features/compendium-editor-layout.md`: the picture, the list, the form's order, the game's page, the narrow
tab, focus after opening, and the empty states. The field controls and what the head says stand. The game's books have left
its page: each has a page of its own, and one more page lists them all (**A book's page**, **The page of all books**).

**What is marked [C] here was agreed on 2026-12-30 and is built.** It is part of the run described in that document under
**The entry page and the filter buttons**, which has its criteria, its tests and what it leaves out.

```
+-- Compendium editor -------------------------------------------------+
| Game [Emberfall v] [New game]    | Tide step, the long way           |
|                                  | Not saved, kept on this device    |
| > Emberfall: kinds and books     |            [Discard] [Save]       |
| [Search by name              ]   |-----------------------------------|
| Kind [Spell v]  Book [All v]     | Name        [Tide step, the ...]  |
| [ ] Show replaced entries        | In my-table/long-tide-step        |
| [New spell]                      | Replaces Tide step (Core rules)   |
|                                  | Level       [2]                   |
| Cinder lash                      |   Core rules says 2               |
|   Core rules, revised · Spark    | Range       [40 paces]            |
| Tide step, the long way          |   Core rules says 10 paces        |
|   My table · Yours · Not saved   | Text        [You step into ...]   |
| Showing 100 of 342 [Show 100]    | ...                               |
+----------------------------------------------------------------------+
```

- **The list** follows the picker: the same search rule, 100 rows at a time, the same
  replaced switch and the same list of problems. A row says its book, **Yours** where it is,
  and **Not saved** where text is waiting. The search rule and the page size move out of
  `compendium-picker.ts` into one module both import.
- **An entry the files hold but the reader leaves out** (no id, no name, an unknown kind, a
  repeated id) has no row. It is named under the problems with its fix, as in the picker,
  and is repaired in a text editor.
- **The form.** Name first, then the kind's fields in order, then **Modifiers**.
- **[C] The form's order**, in place of that and of the picture. Tab goes the same way, and so does **Save** when it looks
  for the first thing that is wrong:
  1. The name, on a line of its own.
  2. What needs action or changes what the picker offers: `Replaces …`, `… also replaces …`, `Once saved, it no longer
     replaces …`, and `… is not in … any more` with **Stop replacing it**, after which focus is on the title. Messages and
     questions stay above the name.
  3. The short fields: Text, Number, Yes or no, and List, in the kind's order. They are side by side in equal columns of at
     least 200px, and in one column below 560px of the tab.
  4. The long texts, as wide as the form, in the kind's order. Then **Modifiers**. Each keeps its visible name, the first
     too, since every box needs one. There are no rules here as there are on the page to read.
  5. What is only good to know: what another person needs to use this book, what no field shows, and the text left from a
     field the kind no longer has, which was at the end already.
  6. For a new entry, `Saves to …` with **Change**. For a saved one, **Details**, closed, then **Delete**. **Details**
     holds the id line, `Spell in My table, as my-table/long-tide-step`, which was under the name. A new entry has no id,
     so it has no **Details**.
- **[C] In a row of short fields** the boxes start level, and each field grows down by itself: a wrapped sentence, a list,
  an error, `Core rules says 2` with **Use this**, which has 8px between it and the box. What comes under one box moves the next row and nothing beside it. A
  field never changes its group or its place while someone types. Every field is drawn, an empty one too.
- **[C] The form keeps its width of 680px and its head**, with the way back, the name, **Discard** and **Save**.

| Field type | Control |
| --- | --- |
| Text | A one-line box that shows a line break where there is one (below) |
| Number | One line, checked when left. `inputMode` is `text`, since a value may be negative (`docs/UI.md` §7) |
| Yes or no | A menu: **Not set**, **Yes**, **No**. A checkbox could not say "not set" |
| List | One item a line, or one box an item where an item holds a line break (below) |
| Long text | A text area that grows, with **Preview**, drawn as the picker draws prose, made safe. Its links to notes in the vault do nothing there, and a link to the web opens when pressed |

- **A line break is never flattened or split out of sight.** Run 1 allows one inside any text
  value or list item, and a browser's one-line field drops it without a word. So:
  - **The name, a text field, and a modifier's fields** use one box: a text area one line high. A
    value with a line break shows on as many lines as it has, and says `This holds a line break.`
    Enter adds none, as in any one-line field. Pasting one keeps it, and the box grows.
  - **A list** is one text area with an item a line. Where any item holds a line break, it is drawn
    as one box an item, with an empty box at the end for the next, so the break is seen inside its
    item. Emptying a box drops the item. The form chooses when it is drawn from a value, and never
    changes over while someone types.
  - **A name must be one line**, as it becomes a heading. Run 1 reads its break as a space, so the
    form says `A name is one line. It is read as "Fog walk".` with **Put it on one line**. Left
    alone it is not written and stops nothing. A name the user changed is refused at Save while it
    holds a break.
  - **What a draft holds is the value**, with a list as separate items, and not the text of the
    control. Restored, it is drawn by these same rules.
  - **An untouched value is not written.** A changed one keeps `\r\n` where that is all it used,
    and otherwise takes `\n`.
- **A field left empty writes no key.** Emptying one removes it. Nothing but the name is
  required.
- **What the form cannot show is said**: `This entry also holds mood and page, which no
  field shows. Saving keeps them.`
- **Save** and **Discard** sit with the title at the top, because a phone's keyboard covers
  the foot. Mod+S saves, and **Save in compendium editor** is a command so it can be
  rebound. Discard offers **Undo** in a notice.
- **Nothing asks before leaving a form.** Its text is kept (Q9), and the row says so.
- **The game's page**, the first row of the list: its name, its kinds with **Add kind**, its
  books with their files and **Mine**, and **Deleted lately** (Q10). **In landing 1** it holds the
  books with **Mine**, and **Deleted lately**. The name is there to read, the kinds are not
  listed, and its row reads `Emberfall: books and deleted entries`.
- **A kind's page**: its name, then each field's name, type and **Show as a column and filter** (first **Offer as a filter**). A type is called
  **Text**, **Number**, **Yes or no**, **List** or **Long text** wherever the page names one alone.
  Inside a sentence the third is in lower case: `system.json has it too, as yes or no, and that one is used.`
- **New game** takes a name. Its folder and `system.json` are created together at Save.
  Where that folder is already there with no `system.json`, the form says `The folder
  "Emberfall" is already there. Its files become this game's.` Where it has one, the name is
  refused.

**On a narrow tab, one half shows at a time.** Below the width where both fit, the list
fills the tab, and pressing a row replaces it with the form and moves focus to its title.
**Back to the list** returns focus to the row. Measured on the tab and not on the device, so
a narrow split on a desktop does the same. The layout editor stacks its halves instead, but
a list of hundreds above a form would bury the form.

**Keyboard.** Search, then the arrows through the rows as in the picker, Enter to open.
Every control is a tab stop, and nothing needs hovering or dragging. **Touch:** rows,
buttons and menus are at least 44px tall on a coarse pointer. **Screen reader:** every field
has a visible label, an error is tied to its field with `aria-describedby`, and one live
region says `Saved in homebrew/my-table.json`. **What answers a press comes to whoever pressed**: a
refusal or a question is above the form, so it is scrolled into view, clear of the head as tall as it is
by then, and focused. The focus is what reads it out, so the live region does not say it too, and what it
said before is cleared. It says what comes with nobody pressing, such as a
file changed elsewhere, and what comes once the form is closed, which a notice shows as well.

**The head stays in view and says how the entry stands**, one of these:

- `Not saved yet`, `Not saved, kept on this device` or `Saved in homebrew/my-table.json`.
- `Not saved yet, a value was converted`, with nothing typed, where opening the entry converted one (Q2).
- `Nothing added yet`, of a kind the chosen book declares nothing of.
- `Not saved, a question needs your answer` or `Not deleted, a question needs your answer`.
- `Not saved, the reason is at the top of the form` or `Not deleted, the reason is at the top of the
  form`, a refused delete with nothing typed included.
- `Not saved, and lost if Obsidian closes:` and why (Q9), before any of the others.

**What stays at the top never hides focus.** The head and the list's search are measured, since a
question or a large text size makes the head taller, and a control reached with the keyboard is scrolled
clear of them. **A search brings its results up under it only where not one of them would be in sight**,
as over a phone's keyboard, and clearing it puts the list back where it was.

**Empty and failed states.**

| State | What it shows |
| --- | --- |
| No game in the folder | `No game is in "Sheetsmith compendiums" yet.` and **New game**. Any `system.json` that could not be read is named under it |
| A game with no kinds | `Emberfall has no kinds yet. Add one, such as a spell or an item, to write entries.` and **Add kind** |
| A kind with no entries | `Emberfall has no spells yet.` and **New spell** |
| Nothing matches | `No spells match.`, **Clear filters** and **New spell** |
| The game's folder is gone | `No compendium called "emberfall" is in "Sheetsmith compendiums".` Unsaved text is still listed |

**The text with no game is replaced** by `docs/features/compendium-editor-layout.md` (**Every state**).

**In landing 1 the first two have no button**, since neither page exists yet, and **New game** is
not drawn beside the menu either. They say what to do instead, as the picker does today:

- **No game:** `No game is in "Sheetsmith compendiums" yet. A game is a folder there with a
  system.json file in it. The Sheetsmith guide has one to copy.` A user with no game at all can do
  nothing more here until landing 2. Dropping a folder in fills the tab without reopening it.
- **No kinds:** `Emberfall has no kinds yet. Add one to "kinds" in Emberfall/system.json, such as
  a spell or an item.`

### Q4. Who picks an entry's id

**The editor does, once, when the entry is first saved. Renaming never changes it.**

- **From the name:** lower case, each run of anything but letters, their combining marks and
  digits becomes `-`. "Tide step, the long way" gives `tide-step-the-long-way`. Letters of
  any alphabet stay, so `霧の歩み` and `हिन्दी` keep their own. A name with no letter or digit
  gives the kind's id. Run on eight names, each result was legal under run 1's rule, or
  empty.
- **Where the book has it already**, in any of its files, `-2` and up is added.
- **Where the book `updates` another**, a new entry also avoids that book's ids. Run 1 reads a
  shared id there as a replacement, so a new spell called "Tide step" would silently replace
  the old one.
- **The id is shown as `my-table/salt-oath`** once saved, with a copy button and no way to
  edit it. A game, book, kind and field get theirs the same way.
- **Make my version keeps the original's id where the user's book has it free**, and adds
  `-2` where it does not. What it replaces is always written in `replaces`, so the id carries no
  meaning and either form works. No entry already there is touched:

| My table holds | **Make my version** of | Result |
| --- | --- | --- |
| No `ember-lash` | `core-rules/ember-lash` | `my-table/ember-lash` |
| An unrelated `tide-step` | `core-rules/tide-step` | `my-table/tide-step-2`, replacing `core-rules/tide-step` |
| `tide-step`, the user's version of `core-rules/tide-step` | `core-revised/tide-step` | `my-table/tide-step-2`, replacing `core-revised/tide-step`. Both are offered, by run 1's rule for branches |
| `tide-step`, the user's version of `core-rules/tide-step` | `core-rules/tide-step` | None. The button is **Open my version** (Q7) |

- **Two entries with one name are two entries.** Their ids and books keep them apart, and
  the form says `My table already has a spell called Ember lash.` without stopping the save.

**If an id does change, by hand in the file, or an entry is deleted**, the character keeps
everything. An opened record then ends with run 1's line: `From my-table/salt-oath, which is
not in the Emberfall compendium. This knack keeps everything it holds.` The picker no longer
says **On the sheet** beside the entry. Changing the id back, or putting a deleted entry
back, restores both.

### Q5. Which file a new entry goes into

**Where the Book menu and the file's name are is replaced** by `docs/features/compendium-editor-layout.md` (**A new entry, and
Save**). Which file is chosen stands.

A file made here ends in `.sheetbook` since `docs/features/compendium-file-type.md`, whose **Q7** also says what
"by path" means and why the first file is the one.

| The user's own books in this game | Where it goes |
| --- | --- |
| One or more | **Book** is a menu of them, set to the one saved to last |
| None, or **New book…** is chosen | A name for the book, filled in as **Homebrew**. The file is `homebrew/<book id>.json` in the game's folder |
| The book spans several files | The first of them that has an entry of the same kind. If there is none, the first. The file named for the book's id comes before the others, which are by path, and one with a space and a number after that id comes last |

- **The form names the file before Save**: `Will be saved in homebrew/my-table.json`, for every new entry
  until its first save, in a book that is already there too.
- **A new book's file is created with the first thing saved in it**, an entry or a kind, in one
  write, so choosing a name and leaving creates nothing.
- **An existing entry stays in the file it is in.** It is added at the end of `entries`, and
  its keys are written in run 1's order: `id`, `kind`, `name`, `replaces`, `fields`,
  `modifiers`.
- **The path must be free.** Where `homebrew/homebrew.json` is taken, the next is
  `homebrew-2.json`. `vault.create` refuses a taken path as well.
- **A new book's id is new among all the game's books**, unmarked ones included, or it would join a
  book the user has not said is theirs. A name that is taken says so: `Emberfall already has a book
  called Homebrew. This one is saved as homebrew-2.`
- **Nor is it the name of any file in the game**, in any folder and any case. A file that cannot be
  read holds a book too, and the editor names a book's file for its id: where `homebrew.json` has a
  comma too many, a second book `homebrew` would take its entries' ids once that is corrected.
- **Nor any id an unreadable file may hold**, for an entry or a book: one that is in its text as a whole
  word, whatever is around it, since a text editor may have turned the quotes curly. That may pass over an id for no reason, which costs nothing. A broken file elsewhere in the game
  stops no save. **Not covered:** a file that cannot be opened at all, whose name is not its book's id.
- **A book none of whose files can be read takes no new entry.** The save is refused, naming the file to
  fix. A second file for the same book would leave out one of two entries once the first is corrected.
  Which book such a file holds is said by the `id` in its `book`, or by its name, and never by the id of
  an entry in it. Where the mistake is in that very part, it may be any book's. **Known limit:** where
  the disk gives nothing of a file, and its name is not its book's id, nothing says whose it is, so a
  new entry makes that book a second file.
- **An entry is not written a second time while a file that cannot be read may hold it**, by **Save it
  again** or by putting it back. That is a file with the entry's id in it that is this book's or may be:
  where it cannot be told, the save is refused and the file named, since a second copy would leave one of
  the two out once the file is fixed. A file that is certainly another book's stops nothing. **Known
  limit:** another book's file broken so badly that it cannot be told, with a second `book` in it for
  one, stops the save where it has the same id in it, until it is fixed.
- **The book saved to last is remembered on the device**, by game, so it outlasts the tab and
  Obsidian. It is a preference of its own and not part of Q9's limit.

### Q6. Writing a modifier

**A game can now list these names as its variables** (`docs/features/compendium-variables.md`, **The hint**). That replaces
the sentence above the rows. In a game with a list, a name that is not in it gets its own hint in place of the one below. In a
game with no list, the hint below stands. **The form is described there too, under The modifier form:** **Changes** is chosen
in a window, **Amount** and **Only when** suggest by any of a variable's names, and a finished modifier is a sentence with
**Edit** and **Remove**. What stops a save, what each field holds and what is written are as below.

**A form, one row per modifier, so the grammar is never needed.** Under it, the change as
the file will hold it: `armor += 2 as ward`.

| Field | Holds |
| --- | --- |
| **Changes** | A value's name in this game, such as `armor`. Typing offers the names this game's modifiers already use |
| **How** | **Adds to**, **Sets**, or **At least**, the words the sheet's form uses |
| **Amount** | A number or a formula, with the same offers |
| **Bonus type** | Optional. Typing offers the types this game already uses |
| **Only when** | Optional. A condition |
| **Applies** | **Always**, or **While on**: `Only while the record is switched on. The layout says which field does that.` |

- **Whose names they are is said above the rows**: `Use this game's own names. Each layout
  matches them to its own under Compendium, Names.`
- **What stops a save, at the field:** no value named, no amount, an amount or condition
  that does not parse (with the parser's own sentence), one that reads the value it changes,
  `mod.self`, or a `;`. Each is wrong on every layout, and the picker would leave it out.
- **What is only said:** a name no other modifier in the game uses: `No other Emberfall
  modifier uses "armour". They use armor and might.` It may be new, or a typo. A function
  the standard set lacks is said the same way, since a layout may define it.
- **What is checked later.** Whether a layout has the value is the layout editor's report,
  and whether it works on a character is the picker's (run 1, Q7 and Q8). Neither can be
  known with no layout in sight.
- **A change the form has no field for** (a level or flag, a dropdown's option, a note, the
  second phase) is shown as one text line and edited as text, with the same checks. A
  modifier the reader cannot read is shown the same way, with what is wrong. It is kept if
  the user leaves it alone.

### Q7. When the replaced entry is itself updated

**The user's version still takes its place, and nothing in their book changes.** A version
is a full copy, so a correction to the original does not reach it.

- **Each field that differs says what the original says now**, `Core rules says 1 reaction`,
  with **Use this**. It is read from the two files as they stand, so nothing is stored and it
  is never out of date. It cannot say *who* changed: a difference may be the user's own.
- **The modifiers are compared as well, as one field.** Where they differ, the form shows what the
  original's say now, one a line, under the user's own: `Core rules says armor += 2 as ward, while
  on`, or `Core rules has no modifiers`. **Use these** puts the original's in place of the user's,
  all of them, whole, keys the form does not show included. Two lists are the same when they
  hold the same changes with the same **Applies**, whatever their order, spacing (inside a formula
  too) or unknown keys. A
  modifier of the original's that cannot be read is shown as it is written, and counts.
- **Use this and Use these change the form and not the file.** Save writes, as for anything typed,
  and a notice offers **Undo**, since they replace what the user had. It brings back that part alone,
  after a save and from another page too, and never over something typed there since: then it says
  `Not undone.` with the reason and changes nothing. A field whose type changed since is compared as
  what was put there reads in the new type, so that is not something typed. Discard's **Undo** follows
  the same rule. Either is offered again in that notice, since a press closes the one before and nothing
  else holds the text.
  **While the file says something else than the form began from**, what an Undo brings back is a change
  even where it is the old value, so it stays in the draft as any old text typed again does (Q9).
- **The notice's Undo is a button that looks like a link**, for every feature that offers an action in a
  notice and not only this one: a reset trigger on a sheet, the layout editor's removals and pastes, its
  **Copy layout**, and a snapshot's **Open**. It was a link no key could reach.
- **Nothing announces an update.** Telling an update from the user's own change would need a
  copy of the original kept with the version. That is the accepted cost.
- **The original is gone from its book:** `core-rules/tide-step is not in Core rules any
  more.` with **Stop replacing it**, which removes `replaces` at the next Save. A missing
  *book* is ordinary (run 1) and offers nothing.
- **A revised book also replaces it:** run 1's rule stands and the picker shows both. The
  form says `Tide step (Core rules, revised) also replaces Tide step (Core rules).`
- **An entry the user already has a version of offers Open my version** in place of **Make
  my version**, so a second is not made by accident.

### Q8. When a file changes on disk while it is open

**The button offered where a mark was taken back is now Allow editing** (`docs/features/compendium-editor-layout.md`).

**The save is made on the file as it is at that moment.** An entry is looked up by its id,
first in its own file and then in the book's others, so a file reordered, reformatted,
renamed or split by hand still takes the save.

"The same entry changed" compares what the entry *says*, not its bytes. A formatter that
moved every line stops nothing.

| What changed | With nothing typed here | With unsaved text |
| --- | --- | --- |
| Another entry, a new entry, the order, the layout of the file | The list follows | The list follows. The save goes ahead |
| The same entry | The form shows the new text | It stops and asks |
| The entry is gone, or its file is | The form says so and closes | It stops and asks |
| The file cannot be read as a compendium file | The form becomes a page to read | The save is refused, with the file, the line and the fix |
| The kind is gone or its fields changed | The form redraws from the kind | The same. Text in a field that went is listed under the form. With the kind gone, the save is refused |
| The mark was taken back in another tab | The form becomes a page to read | The save is refused, with **This book is mine** |

**It asks inside the form, as soon as the change is seen** and again at Save, never in a
modal over what was typed:

- **Changed:** `Tide step changed in homebrew/my-table.json since you opened it.` Under each field
  that differs, the modifiers as one, `The file now says 60 paces`. **Save my changes** writes only
  what the user changed, so a different field changed elsewhere keeps its new value, and only there does
  the line go on: `The file now says 60 paces. Saving keeps that.` **Discard my changes** does what
  **Discard** does, and says the same: `Discarded what you typed in Tide step.`, with **Undo**.
- **Gone:** `Tide step is no longer in homebrew/my-table.json.` **Save it again** adds it
  with the same id, creating the book's file if that went too. **Discard** drops it.
- **Still there, but left out:** an entry whose kind or name was mistyped in the file is not gone. The
  form stays and says `"salt-oath" is in homebrew/my-table.json, but the game leaves it out.` with the
  fix, and nothing is saved or added again until that is made.
- **A field the kind lost is compared too** where something was typed in it, since a save writes it.
  What the file now says is shown beside the text listed under the form.

A delete follows the same rule: an entry that changed since it was read asks before it goes.
So do a game's name and a kind: each is compared on its own, and only its own change asks.

### Q9. What unsaved text survives

**Where unsaved text is listed is replaced** by `docs/features/compendium-editor-layout.md` (**The left side**). What survives stands.

**All of it, on this device, until it is saved or discarded.** It is written half a second
after the last key, and at once when the tab closes or the app goes to the background.

| Event | Survives |
| --- | --- |
| Another entry is opened, or the tab closes | Yes |
| Obsidian closes, or the plugin is turned off or updated | Yes |
| A phone closes the app in the background | Yes, up to the last half second. **Not verified on a phone** |
| Obsidian or the computer crashes | The same |
| Obsidian's data is cleared, or it is reinstalled | No |
| Another device | No. It is never synced |

- **Where:** `app.saveLocalStorage`, **each draft under a key of its own**,
  `sheetsmith-compendium-draft-0` to `-99`, and what was deleted under
  `sheetsmith-compendium-deleted`. So typing writes only the draft being typed. It is per vault
  and per device, public since Obsidian 1.8.7 (`minAppVersion` is 1.9.0), and already
  holds a reader's sort (`src/view/sort-store.ts`). Nothing is added to the vault.
- **How they are found again:** the app offers no list of keys, so the numbers are the list. The
  plugin reads all hundred when the editor first opens, and a new draft takes the first free one.
  **There is no index to fall out of step.** A draft is one write: if the app dies before it, the
  draft is as it was half a second ago, and after it, the next start finds it. None can be written
  and then not found. One that cannot be read is left where it is, its number is not used again,
  and the list says so.
- **Two tabs share one store**, held by the plugin and not by the tab, so they never take the same
  number, and neither can write or drop a draft the other is typing.
- **A form may be closed before its save is over**, and opened again meanwhile. What is typed in the new
  one stays, whatever becomes of the save. While an entry is being written, or its file says something
  else, the old text typed again is a change too, and is kept.
- **The limits:** drafts and deleted entries together hold 1 MB, counted over all the keys, and
  more only for as long as a delete takes (Q10). When full, the oldest deleted entry goes first, and never
  a draft. A hundred and first draft is not stored,
  and its form says `Not saved, and lost if Obsidian closes: 100 unsaved texts are already waiting. Save or
  discard one.`
- **When:** the view's `visibilitychange` and `pagehide`, and its own close. The workspace's
  `quit` event is not relied on: `obsidian.d.ts` says it is "Not guaranteed to actually run".
- **What it holds:** the game, the book, the id, what was typed, and what the entry said when
  it was opened, with the characters of each number that would print differently, such as `2.50`. So on
  the way back Q8 applies: if the entry changed meanwhile, it asks.
  **Nothing typed is ever dropped because a file changed**, unlike a layout's draft.
- **A new entry has no id yet**, so its draft gets a random tag when the first letter is typed. The
  tag is kept inside the draft, stays on the device and is never written to a file. Each press of
  **New spell** is a new draft, so two unsaved entries stay apart even with the same name. An
  untouched new form leaves no draft. **Make my version** opened twice on one original returns to
  the first draft.
- **Coming back:** the text is in its form, and the list starts with **Not saved** and a row for
  each draft: `Fog walk · New spell in My table`, or `Unnamed spell` before it has a name. An
  existing entry also says **Not saved** on its own row. Drafts whose entry or kind is gone are
  listed here too, so no text is out of reach.
- **When a new entry is saved**, the id it is about to get is stored in the draft first. If
  Obsidian closes after the write and before the draft is dropped, the next start finds an entry
  with that id saying the same, and drops the draft. No second copy is offered, of a version whose save
  converted a value either.
- **When its entry is deleted here**, the draft leaves the list and is kept with the deleted text.
  **Undo** or **Put back** returns both, the draft still unsaved. The deleted text is stored before
  the file is written, and its draft's own key is freed after, so an app that dies in between leaves
  a copy too many and never one too few. Deleted from outside, the draft
  stays and Q8 asks.
- **One entry holds one unsaved text.** Where other text was typed or brought back for the entry since it
  was deleted, putting it back is refused and nothing is written: `Not undone. You have typed in Salt
  oath since. Save or discard that first.`, with **Undo** offered again. **Put back** says `Not put
  back.` and stays in its list. So neither text takes the other's place. Where that text came while the
  entry was already going back, the entry is there and the same is said: what is left to put back is the
  text alone, which writes nothing, and comes once the other is saved or discarded. Deleted once more
  meanwhile, it is put back like any other.
- **If the device refuses to store it**, the form says `Not saved, and lost if Obsidian
  closes: there is no room left on this device.` The text stays while the tab is open.
- **Rejected:** memory only, as layouts do, since a phone may close the app at any time. The
  plugin's `data.json`, which may sync, so two devices would overwrite each other's text. A
  file in the vault, which is a write nobody asked for.

### Q10. Deleting

**The way to Deleted lately is replaced** by `docs/features/compendium-editor-layout.md` (**Game settings**).

**A delete can be undone. It does not ask.** People agree to a question out of habit, and a
wrong yes cannot be taken back afterwards. An entry may be an hour's writing with no other
copy.

- **Delete** is at the foot of an entry's or a kind's page, only in a book or game that is
  the user's. It writes at once: `Deleted Salt oath from homebrew/my-table.json.` with
  **Undo**.
- **The way back outlasts the notice.** The deleted text is kept beside the drafts, and the
  game's page lists the last 20 under **Deleted lately**, each with **Put back**. Closing
  Obsidian does not lose it.
- **An older one goes only once the file is written.** Until then all of them are kept, over the 20 and
  over the 1 MB if need be, so a delete that did not happen, or an app that died before it did, has cost
  nothing. With two deletes on their way, none goes before both are over. **Known limit, which the
  owner has accepted:** where the device itself refuses to hold them all at once, the oldest go before the file
  is written, and an app that dies in between loses those. One large delete can push out several.
  **Known limit:** near 1 MB, putting an entry back, or a delete that fails, makes room by size while
  another delete is on its way, so a few of the oldest can go for a delete that then fails too.
- **Where the file has not changed since, putting it back restores it byte for byte.**
  Otherwise it goes back after the entry it followed, or at the end. If its id is in use
  again, it says so and does nothing. A second of the same id that was there all along is no reason
  against it while the file has not changed.
- **Undo and Put back are writes**, and follow every rule of a save: an explicit press, a book
  that is still marked as the user's, and a file that can be read.
- **What is said beside the button:** `Characters who picked it keep it.` Where it replaced
  another, also `Tide step (Core rules) is offered again.`, unless something else replaces that as well.
- **A book emptied of entries keeps its file.** A game and a book cannot be deleted here,
  since that means deleting files. The guide says to delete the folder or the file.

### Writing one thing

**The text of the file is cut and joined, never read and printed again.** The writer finds
the entry's own characters, and inside it the member that changed, and replaces only those.
An entry with one field changed keeps its other fields' exact spelling, `2.0` included.

**What has to be written whole keeps its numbers' characters too**: a version of an entry, an entry or a
kind saved or put back where its file or its list is gone, and a modifier brought back after its removal
was saved. Beside each value read from a file goes how its numbers were spelled, only for those the value
would print differently. It says how a number is written and never which: where the two disagree, the
value is written.

**This was prototyped** outside the repository, over the three example books of `compendium.md` as
they are, with Windows line endings, tabs, four spaces, on one line, with trailing blank space, and
with no last line break. In 231 cases, each entry was renamed, given a new key and deleted.
Everything outside the change was identical, undoing each one gave the file back byte for byte, and
an added entry took the file's own indentation and line endings. A further 40 cases, renaming and
deleting every entry in files that start with a byte order mark, with both kinds of line ending,
kept the mark and also came back byte for byte. On a 5 MB file in Node on this computer, finding and
changing the last of 5,000 entries took about 20 ms.

| In the file | What happens |
| --- | --- |
| Undeclared fields, unknown keys, and their order | Kept, since they are never touched, but for the limits on a modifier's below |
| A field nobody changed in the form | Not written, even where the control shows it differently, such as `\r\n` in a text |
| Two entries with one id | The first is changed, as it is the one the reader uses. The second is reported |
| One key twice in an entry | The last is changed, since `JSON.parse` uses that one. Emptying the field removes both, or the first would come back |
| A number the change does not touch, `2.0` or one of twenty digits | Kept as it is spelled, wherever its item in a list goes and in a copy of its entry too, but for the limits on a modifier's below. Any other save that would print one again is refused, since parsing the result cannot show that |
| Windows line endings, tabs, one long line, trailing space | Kept, and new text follows the file |
| A byte order mark at the start | Kept, and the file is written. Obsidian hides the mark when run 1 reads the file, so such a book is already listed and nothing is wrong with it |
| Not saved as UTF-8 | **Refused.** Such a file reads with `�` for each lost letter and still parses, so writing it back would destroy them all. The prototype showed it |
| A `�` the author typed, in a file that is UTF-8 | Kept, and the file is written |
| Not JSON, names no book, or `entries` is not a list | Refused |
| `system.json` is not JSON, names no system, or its `kinds` is not a list | Refused |
| A book's `kinds` is there and is not a list | Its entries can be saved. Adding a kind or field to it is refused |

**A modifier has no id, so the form says which it is.** Each row holds what it was read as, and rows are
taken out and added but never moved, so a row is found in the file by that and never by what it says now.
One retyped to say what a removed one said keeps its own unknown keys. Where the file or the whole list
changed meanwhile, as after **Use these**, it is found by what it was read as wherever that is, and then
by the keys no field shows.

**What is left:**

- **A save is refused where a row could be either of two in the file as it is then, whose numbers are
  spelled differently**, such as `2.0` and `2`, or two of twenty digits that read as one value: one of two
  that read the same in every key was removed, or the list changed as above and the two have the same
  unknown keys. The form says the file could not be changed without changing something else in it, and
  nothing typed is lost.
- **Of two that read the same and differ only in spacing or in the order of their keys**, the one that
  stays may be the other.
- **Text kept on the device before a number's characters were kept with it** has only the values. What the
  file no longer has is written from those, so `2.50` becomes `2.5`, a number of more than about 16 digits
  is rounded, and one too large to be a number, such as `1e999`, becomes `null`. What the file still has
  keeps its characters, but for a modifier with a `1e999` in it where one was typed in: the form then says
  the entry changed in its file, and **Save my changes** writes that whole modifier from its values.
- **A number more than 200 lists or objects deep** is written from its value where its thing is written whole.
- **Of two that read exactly the same and differ only in how a number no field shows is spelled**, where
  one is removed in the form and the other is changed outside before Save, the save goes through once its
  question is answered with **Save my changes**, and the one kept takes the removed one's number.

`pathOffset` in `parse/json-position.ts` finds the *first* of two equal keys, so it cannot
be used here as it is.

**A refusal names the place and the fix**, and the text stays in the form: `Not saved.
homebrew/latin.json is not saved as UTF-8 text (line 5), so saving here would damage it. Save
it as UTF-8 in a text editor, then try again.`

**How it tells a damaged letter from a real `�`: by the bytes, not the text.** Once decoded, the
two look the same. So the writer reads the file with `vault.readBinary` and decodes it with
`TextDecoder` set to refuse bad bytes and to keep a byte order mark. A `�` the author typed is
three valid bytes and passes. A Latin-1 `É` is not valid and stops it, and decoding line by line
finds the line to name. This was prototyped in Node on seven files: a typed `�`, a Latin-1 letter, a
byte order mark, Windows line endings, a letter cut in half, an emoji with Japanese, and UTF-16. The
Latin-1, cut and UTF-16 files are refused and the others give back their exact bytes. 5.6 MB took 5
ms. Obsidian's desktop app refuses a Latin-1 byte in the same way.

**The order of a save:**

1. Check the form. The first error takes focus, and nothing is written.
2. Read the bytes and decode them, as above. **This is before `vault.process`**, since it is
   asynchronous and the callback cannot wait.
3. `vault.process` hands over the file as it is now. **Its text must equal the text decoded in step
   2.** If not, the file changed in between, so nothing is written and step 2 runs again, three
   times at most, and then: `Not saved. homebrew/my-table.json keeps changing. Try again in a
   moment.` On the desktop the two are always the same, the byte order mark included (below). An app
   that hid the mark or changed line endings here would never match, so the save would be refused and
   no byte lost.
4. Still inside it, **a byte order mark is set aside**, since `JSON.parse` refuses it. Everything from
   here to the end of step 5 works on the text after it, so every position counts from there. Then
   the rest is decided: can the file be read as a compendium file, is the entry there, does it still
   say what it said, and is `system.json` still that of the game that is marked.
5. Make the change, then check it. The result must parse to the old file with that one change
   and nothing else. If not, nothing is written. **The mark is put back in front**, and the whole is
   what the callback returns.
6. Only when the write has finished is the kept text let go. A failure says why, and offers
   **Try again**.

Step 2 also runs when an entry of the user's own opens, so a file that cannot be written shows as a
page to read, with the reason, before anything is typed.

**What `vault.process` promises** in `obsidian.d.ts` is "Atomically read, modify, and save",
with a callback that runs synchronously. **Measured in Obsidian 1.16.2 on macOS**, in the test vault:

| Asked | Found |
| --- | --- |
| Is the text given to the callback exact? | Yes, with `\r\n` and a byte order mark, and what is returned lands on disk exactly. So a file with Windows line endings can be saved |
| Does `readBinary` give exact bytes? | Yes |
| What do `read` and `cachedRead` change? | They hide a byte order mark, and nothing else |
| What happens where the callback throws? | The promise rejects, the bytes and the modified time stay, and a later `process` works |
| And where it returns its input unchanged? | Nothing is written |
| A file that is not UTF-8? | The callback gets altered text, and a change elsewhere in the file damages the bad byte. So the check in step 2 is needed |
| How often does the callback run? | Once, every time. That is what was seen, and not a promise |
| And where the file was deleted meanwhile? | The promise rejects with `ENOENT: no such file or directory, open '…'`, and none is made. The form asks what it asks of any file that is gone, and does not show that sentence, which holds the vault's path on the disk |
| How is the file written? | It is emptied and then filled. Whoever reads it from outside in between gets no bytes or some of them, for under a millisecond on an idle computer and for most of a second on a busy one |

So each run of the callback decides afresh and records its answer outside, and refuses by throwing, as
`appendModifierDefinition` does (`src/layouts.ts`). `obsidian.d.ts` does not say whether a sync
program outside Obsidian can write in between, and promises nothing about power failing midway. The
entry's text is then still kept on the device, but the file may not be.

### Modules

**`compendium-entry-list.ts` is gone.** `docs/features/compendium-editor-layout.md` (**Modules**) names what took its place.

| Module | Job |
| --- | --- |
| `src/parse/json-splice.ts` | Find, replace, add and remove one member or element in JSON text, each number in the characters it is given with. Pure |
| `src/parse/json-spelling.ts` | How a JSON text spells its numbers, which of those a value would not print, and whether a change kept them. Pure |
| `src/parse/compendium-origins.ts` | Which modifier of a file each modifier of a save is. Pure |
| `src/parse/compendium-edit.ts` | A change to one game, kind or entry, as new file text or the reason there is none. Pure |
| `src/parse/compendium-id.ts` | An id from a name. Pure |
| `src/parse/utf8.ts` | Bytes to text, or the first line that is not UTF-8. Pure |
| `src/parse/compendium.ts` | Also: `kinds` in a book, and which file an entry is in |
| `src/parse/compendium-typed-kind.ts` | What was typed in one file's part of a kind, the kind it makes, and what that costs its entries. Pure |
| `src/parse/file-name.ts` | A name as part of a file's or a folder's. Pure |
| `src/compendium-writer.ts` | The only module that writes a compendium file |
| `src/compendium-kind-writer.ts` | What a change to a kind or a game comes to, which the writer writes |
| `src/compendium-write-outcome.ts` | What a write may come to, and what deciding one is handed |
| `src/compendium-kind-home.ts` | Which files a kind may go into, and which it starts on |
| `src/compendium-drafts.ts` | Unsaved text and deleted entries, kept on the device. One store for every tab |
| `src/editor/compendium-held.ts` | What is held of an entry now, for an Undo pressed after its form closed |
| `src/editor/covered-top.ts` | How tall what stays at the top is, so focus is scrolled clear of it. One observer for the tab |
| `src/compendium-list.ts` | The search rule and the page size, taken from the picker |
| `src/view/compendium-editor-view.ts` | The tab: which game, what is shown, Mod+S, closing |
| `src/editor/compendium-editor.ts` | The list and the page beside it |
| `src/editor/compendium-text-field.ts` | The one-line box that shows a line break, and a list's boxes |
| `src/editor/compendium-form-session.ts` | What is held of one thing while its form is open, in step with the store and the file. One order for all three |
| `src/editor/compendium-entry-session.ts`, `compendium-kind-session.ts`, `compendium-game-session.ts` | The same, as far as an entry, a kind or a game's name differs |
| `src/editor/compendium-form-requests.ts` | A save, a delete and a discard, and what comes of each |
| `src/editor/compendium-name-box.ts` | The box a name is typed in: an entry's, a kind's, a field's, a game's and a new book's |
| `src/editor/compendium-form-answers.ts` | What a form says of how its thing stands, and the ways on from a question or a refusal |
| `src/editor/compendium-form-undo.ts`, `compendium-entry-undo.ts` | The way back from what was discarded, and from one part of an entry that a press replaced |
| `src/editor/compendium-put-back.ts` | Putting back what was deleted |
| `src/editor/compendium-kind-costs.ts` | What a change to a kind costs, in words |
| `src/editor/compendium-entry-notes.ts` | What the form says of the original, of the file, and of what no field shows |
| `src/editor/compendium-value-field.ts`, `compendium-book-field.ts` | One field of a kind by its type, and which book something new goes into |
| `src/editor/compendium-form-frame.ts` | A form's head, its questions and refusals, and focus kept over a redraw |
| `src/editor/compendium-entry-form.ts`, `compendium-modifier-form.ts`, `compendium-kind-form.ts`, `compendium-game-form.ts`, `compendium-new-game-form.ts` | One page each, a game's name being drawn by `compendium-game-name.ts` on both of its. The kind's and the new game's are landing 2. The game's starts in landing 1 with books and **Deleted lately**, and gains the rest in landing 2 |

`src/compendiums.ts` stays the reader. After a save it hears the vault's `modify` event and
reads the file again, as for any other change. It draws on `docs/UI.md` §9 for the
disclosure, the inline error, the confirmation, the notice with an action and the field
suggester. The two-halves-or-one tab is new vocabulary and gets a row there. The test stub has
no `readBinary`, and gains one that can hold bytes that are not UTF-8. Its `read` and `cachedRead`
come to hide a byte order mark while its `process` does not, as the app does.

## Config fields

None on a component. The settings tab gains no row. `ownBooks` and `ownGames` are stored
with the preferences and changed only in the editor.

## Data and file model

- **Compendium files.** `kinds` is a new optional key of a book. Everything else is run 1's
  format. A file never edited here keeps its bytes.
- **Creating.** The game's folder, `system.json`, a book's file and `homebrew`. Each missing
  folder is created in turn. Nothing is deleted, renamed or moved.
- **Settings.** `ownBooks` and `ownGames`, lists of ids, empty by default.
- **On the device.** A key for each draft and one for what was deleted, up to 1 MB together (Q9).
- **Notes and layouts.** Never written.
- **Two tabs on one entry** share one draft, and the later typing is the one kept.
- **A draft kept with a deleted entry** counts as part of it, and goes when it goes.

## Two landings

**It is too big for one landing**, so the owner chose two, and this run builds the first. It holds a
writer that must never damage a file, a store that must survive an app kill, a new tab with four
pages, a format addition, and changes to the picker and the layout editor. A reviewer would have to
hold all of it at once.

| Landing | Holds | Useful alone because |
| --- | --- | --- |
| **1. Entries** | The writer, the drafts, the tab, the entry form with modifiers, own books, new books, **Make my version**, delete and undo, the game's page with its books and **Deleted lately**, and the way in from the picker | Anyone with a game's files, written by hand or received, can add, change and delete without opening them |
| **2. Games and kinds** | `compendium-entry-form.ts` split first, **This book is mine** for a new entry, **New game**, the game's name and kinds on its page, the kind's page, `kinds` in a book, own games, what a change costs, and the ways in from the layout editor | A user with no files at all can start |

**In that order**, because landing 2 uses all of landing 1's writer and tab. Run 3's importer
needs both, so it starts after the second. Each landing's docs say only what it has built.
The criteria and commits below are marked **[1]** and **[2]**.

**Two things the owner added to landing 2 when landing 1 was approved:**

- **`compendium-entry-form.ts` is split before anything is added to it.** It draws the form and runs a
  save, a delete and every Undo, in about 1,000 lines. The split changes no behavior.
- **A new entry's Book menu offers This book is mine**, for a device where the user's own book is not
  marked. Plugin settings often differ between devices (Q1), and there **New spell** offers only a new
  book today. It asks the same question as everywhere else, and nothing typed is lost whichever
  way that is answered. Where several books are unmarked, each has a choice with its name in it (Q1).

**A third was settled before landing 2 was built:** on a device where the user's own game is not marked, a
kind's page names the file before Save and offers **This game is mine** beside it (**Whose `system.json`
it is**).

**The smallest version would fit in one landing.** It is about the size of landing 1: it drops the
modifier form, the comparison with the original, **Preview**, the picker's way in and the format
addition, and takes on **New game** and a kind's page that only adds and renames. It is still a
large landing, because the writer, the drafts and Q8 are in it whole. It was not chosen.

## Acceptance criteria

### Held by tests

- [x] **[1]** `json-splice.test.ts` runs the prototype's cases over the seven forms of each
      example book: outside the change every byte is equal, and undoing it gives the file back.
- [x] **[1]** `json-splice.test.ts`: a repeated key, an empty list, an empty object, a value
      holding quotes and line breaks, and a list on one line or several.
- [x] **[1]** `compendium-edit.test.ts`: changing one field keeps `2.0`, an undeclared field,
      an unknown key, the other entries and their order. A modifier's unknown key is kept when
      its amount changes.
- [x] **[1]** `compendium-edit.test.ts`: a file that starts with a byte order mark is changed, added
  to, deleted from and put back, with either line ending. The mark stays, alone and in front, and
  every byte outside the change is equal.
- [x] **[1]** `compendium-edit.test.ts` holds every row of the table under **Writing one
      thing**. Each refusal names the file, the line where there is one, and the fix.
- [x] **[1]** `compendium-edit.test.ts`: a result that differs in anything but the change is
      refused. Driven by a splice made wrong on purpose.
- [x] **[1]** `compendium-id.test.ts`: the names in Q4, `***`, one already taken in another
      file of the book, one differing only in case, one held by a book this one `updates`, and a
      rename that keeps the id.
- [x] **[1]** `utf8.test.ts`: the seven files of the prototype. A Latin-1 letter names its line, and
      a byte order mark is kept in the text.
- [x] **[1]** `compendium-writer.test.ts`: a `process` that hands over other text than the bytes
      held writes nothing and reads again. After three times it says so.
- [x] **[1]** `compendium-writer.test.ts` holds every row of Q8's table, with the file changed
      between opening and Save, and between Save and `vault.process`.
- [x] **[1]** `compendium-writer.test.ts`: a reformatted file takes the save. **Save my
      changes** keeps a field the other write changed and this one did not.
- [x] **[1]** `compendium-writer.test.ts`: a callback run twice writes one change, and a
      rejected write leaves the file, the form and the draft as they were.
- [x] **[1]** `compendium-writer.test.ts`: over a session that opens, searches, filters,
      previews, types, marks a book as mine and closes, the vault gets no write.
- [x] **[1]** `compendium-writer.test.ts`: no call to delete, trash, rename or move exists in
      the module, and it is the only one that writes under the compendium folder.
- [x] **[1]** `compendium-writer.test.ts`: a book with no mark is refused even when asked
      directly.
- [x] **[1]** `compendium-writer.test.ts`: each row of Q5's table, and a new book's file made
      in one write that holds its entry. A new book named as an unmarked one gets an id and a file
      of its own.
- [x] **[1]** `compendium-writer.test.ts`: a book none of whose files can be read is refused by name. An
      id an unreadable file may hold is passed over, and one broken file stops no other save. An entry
      moved into a second file that broke is not written again, nor put back, wherever the mistake is.
- [x] **[1]** `compendium-entry-sequences.test.ts`: over random orders of typing, leaving, returning,
      saving slowly, failing or at once, **Use this**, **Discard**, **Delete**, **Undo** and a restart,
      on two entries, what was typed last is always in the box, the store, the file or behind an
      **Undo** on offer, and no draft changes nothing. No **Undo**, **Put back** or restart costs any
      other unsaved text, and no write is said to be on its way for ever. A failure names its seed.
- [x] **[1]** `compendium-entry-tabs.test.ts`: the same over two fields, two tabs, new entries and
      changes from outside. Each value typed is its own and is always somewhere until it is typed over,
      and no two entries share an id.
- [x] **[1]** `covered-top.test.ts`: the height written is the row's, again when the row changes. One
      observer for the tab, and none once it is closed.
- [x] **[1]** `compendium-drafts.test.ts`: typed text is stored after half a second, and at
      once on `visibilitychange`, `pagehide` and close. A store that throws is said in the form.
- [x] **[1]** `compendium-drafts.test.ts`: a new plugin instance over the same storage shows
      the text, and asks where the entry changed meanwhile.
- [x] **[1]** `compendium-drafts.test.ts`: typing in one of three drafts writes that draft's key and
      no other, the deleted entries' key included.
- [x] **[1]** `compendium-drafts.test.ts`: a new store finds drafts at 0, 7 and 99. With the storage
      stopped after any single write of a save, a delete or a new draft, no text is lost.
- [x] **[1]** `compendium-drafts.test.ts`: two tabs with a new entry each keep both, and saving
      one leaves the other's. A key that cannot be read is kept and not reused.
- [x] **[1]** `compendium-entry-form.test.ts`: discarding one of two new entries leaves the other's,
      whichever tab it is in.
- [x] **[1]** `compendium-drafts.test.ts`: the 1 MB is counted over all the keys. When full, deleted
      entries go before any draft, and none before the file of the next delete is written. A hundred and first draft says it is not stored.
- [x] **[1]** `compendium-drafts.test.ts`: two unsaved new entries with one name stay apart after a
      restart, an untouched form leaves none, and a restart between the write and the drop leaves
      one entry and no draft.
- [x] **[1]** `compendium-drafts.test.ts`: deleting an entry with unsaved text and putting it back
      returns the file's bytes and the unsaved text.
- [x] **[1]** `compendium-editor.test.ts`: **Make my version** writes a copy with the
      original's undeclared fields and `replaces`, with the id in each row of Q4's table.
      `core-rules.json` keeps its bytes.
- [x] **[1]** `compendium-editor.test.ts`: Undo and **Put back** restore the file byte for
      byte, first, middle, last and only entry included. After another change they keep it.
- [x] **[1]** `compendium-editor.test.ts`: **Undo** and **Put back** are refused in a book whose
      mark was taken back, and in a file that cannot be read.
- [x] **[1]** `compendium-editor.test.ts`: each empty and failed state, in landing 1's words.
      Landing 2 changes the two that gain a button.
- [x] **[1]** `compendium-game-form.test.ts`: each book with its files, **Mine** both ways with no
      vault write, and **Deleted lately** after a restart.
- [x] **[1]** `compendium-editor.test.ts`: every entry added, changed and deleted with keys
      alone and with clicks alone. No handler listens for hover or drag.
- [x] **[1]** `compendium-entry-form.test.ts`: each field type read, changed and emptied. An
      untouched text holding `\r\n` is not written.
- [x] **[1]** `compendium-entry-form.test.ts`: every error is tied to its field, and Save with
      two errors moves focus to the first.
- [x] **[1]** `compendium-editor.test.ts`: **This book is mine** leads for a book in `homebrew`, in
      `Homebrew/house`, and in several files all inside. **Make my version** leads for one outside,
      one with a file on each side, one in `homebrew-old`, and a game whose own folder is named
      `homebrew`. In every case both buttons are there, no book is marked, and nothing is written.
- [x] **[1]** `compendium-entry-form.test.ts`: each line of Q7, **Use this**, and its **Undo**.
- [x] **[1]** `compendium-entry-form.test.ts`: the modifiers of an original are shown where they
      differ, where only one side has any, and where one cannot be read. A different order,
      spacing or unknown key shows nothing. **Use these** writes nothing until Save, and then the
      original's whole.
- [x] **[1]** `compendium-text-field.test.ts`: a text, a name, a modifier's field and a list item,
      each holding `\n` and `\r\n`, show the break and are not written when untouched. Enter adds
      none, and a pasted one stays. Changed, a text keeps its `\r\n` and a list keeps its item whole.
- [x] **[1]** `compendium-text-field.test.ts`: the same values restored from a draft come back equal,
      item for item. A changed name with a break is refused at Save.
- [x] **[1]** `compendium-entry-form.test.ts`: a saved entry's kind is text and not a control, and no
      save of one writes `kind`.
- [x] **[1]** `compendium-modifier-form.test.ts`: each field gives the change it should, each
      fault in Q6 stops the save with its sentence, and each hint does not.
- [x] **[1]** `compendium-modifier-form.test.ts`: a modifier with a note, a level or an
      unreadable change is kept byte for byte when another is edited.
- [x] **[1]** `compendium-picker.test.ts`: both ways into the editor, and the question only
      where something is chosen. Cancel keeps the picker and its choices.
- [x] **[1]** `compendium-editor-view.test.ts`: opened from a picker, the sheet's tab gets no new
      view state and its view is not drawn again, then or after a save. **Back to Aramil** shows that
      tab, opens the note where the tab is gone, follows a rename, goes with a deleted note, and
      is not there when the command opened the editor.
- [x] **[2]** `compendium-entry-form.ts` is split with no test changed but for its imports.
- [x] **[2]** `compendium-entry-form.test.ts`: with several books unmarked, a new entry's **Book** menu
      offers `This book is mine: My table…` for each one whose every file is in a homebrew folder, after
      **New book…**, and for no other. Two of one name say their ids. It is not offered where every book
      is marked.
- [x] **[2]** `compendium-entry-form.test.ts`: choosing one asks, and the menu shows what it did until
      that is answered. It marks only on yes, the entry then goes into that book, and what was typed
      stays. Cancel leaves the menu, a typed new book's name and the rest as they were, with focus on the
      menu. No vault write either way.
- [x] **[2]** `compendium.test.ts`: `kinds` in a book adds a field and a kind. A field two
      files declare takes the first. A type that differs is reported. The four example files
      read as before.
- [x] **[2]** `compendium-kind-writer.test.ts`: in a game that is not the user's, a new field and a
      new kind land in their own book, and `system.json` keeps its bytes. With several books, the
      one chosen, and the right file of it. With none, a new file with `kinds` and an empty
      `entries`, which reads with no problem reported.
- [x] **[2]** `compendium.test.ts`: a book using a kind or a field that only an absent book
      declares gives each sentence, and none once that book is added.
- [x] **[2]** `compendium-kind-form.test.ts`: every row of Q2's table, with a layout and a note
      that keep their bytes, each sentence with its count, what is reported after each save, and a
      removed kind's entries not listed. A game's rename is in `compendium-game-form.test.ts`.
- [x] **[2]** `compendium-kind-costs.test.ts`: every sentence of a cost, by its count, for one other
      file and for two.
- [x] **[2]** `compendium-entry-form.test.ts`: text typed in a field that then changes type is in the new
      box, and waits where that is yes or no. A number made text is spelled as its file has it. The head
      says a value was converted.
- [x] **[2]** `compendium-edit-random.test.ts`: random changes to a kind's fields and to modifiers keep
      every number nobody changed as it was spelled. Of modifiers removed, retyped, added and replaced by
      **Use these**, each keeps its own characters by the row it was read from, or the save is refused, in
      a file nobody else changed. A version, an entry or a kind put back where its file or list is gone, and
      a modifier brought back, keep every number too.
- [x] **[2]** `compendium-numbers.test.ts`: `2.50`, `1.0`, `1e3` and one of twenty digits, in a field, in a
      key no field shows and in a modifier, keep their characters through **Make my version**, **Undo**,
      **Put back**, **Save it again**, **Use this** and **Use these**, also after a restart. Text stored
      without those characters still opens, saves and goes back.
- [x] **[2]** `compendium-kind-form.test.ts`: in a game that is not marked, an existing kind and a new
      one each name the file before Save, with **This game is mine** beside it. On yes nothing typed is
      lost, the page names `system.json`, Save writes there and the book keeps its bytes. Where one of the
      user's books declares part of the kind, that book is still named and written. A `system.json` that
      cannot be written is said with its fix, and the text stays. Cancel changes nothing. Neither answer
      writes to the vault.
- [x] **[2]** `compendium-kind-form.test.ts`: **Add to** offers `This book is mine: …` as a new entry's
      **Book** does. In the user's own game there is no menu with only `system.json`, and with a book of
      theirs that declares part of the kind there is one of both and nothing else, starting on the book. Two files of one
      book that declare the kind are two choices with their paths, and the other's fields are locked.
- [x] **[2]** `compendium-kind-form.test.ts`: deleting a kind another file declares too takes out only
      what the chosen file declares. The page says the kind stays, and why, and what the fields cost.
      **Undo** gives the file back byte for byte.
- [x] **[2]** `compendium-kind-form.test.ts`: **This game is mine** is on the page once, however many
      rows came with the game.
- [x] **[2]** `compendium-drafts.test.ts`: drafts and deleted entries as landing 1 stored them are read,
      shown, saved and put back.
- [x] **[2]** `compendium-kind-sequences.test.ts`: the same random orders as an entry's, over two kinds,
      a new one and the game's name: **Add to**, both marks, slow and failing writes, **Delete**,
      **Undo**, a restart, a second tab and changes from outside.
- [x] **[2]** `compendium-kind-form.test.ts`: fields being added follow a new choice in **Add to**. While
      a field or the name the chosen file holds is changed, the menu is disabled and says why. The name is
      locked where another file gives it. Of a book that declares nothing of the kind yet, the head says
      `Nothing added yet`.
- [x] **[2]** `compendium-kind-form.test.ts`: removing a field and adding it back shows the old
      values again.
- [x] **[2]** `compendium-game-form.test.ts`: the game's **Mine** switch both ways, with no vault write.
      Marking asks, and Cancel leaves it off.
- [x] **[2]** `compendium-game-form.test.ts`: a new game, a folder already there with and
      without `system.json`, and a missing compendium folder.
- [x] **[2]** `compendium-field.test.ts`: the layout editor's two ways in.
- [x] `contract.test.ts` is unchanged, and `npm test`, `npm run lint`, `npm run build` and
      `npm run docs:build` pass.

### Held by the harness

A new surface, `compendium-editor`. Each view in light and dark, at 1200 wide and at phone
width (380, `platform: 'phone'`):

- [x] **[1]** `compendium-editor-entry`: the list with **Yours** and **Not saved**, and Tide
      step, the long way open with what Core rules says. At 380, the form alone.
- [x] **[1]** `compendium-editor-list`: the list alone, at 380.
- [x] **[1]** `compendium-editor-read`: an entry of Core rules, **Make my version** leading.
- [x] **[1]** `compendium-editor-read-homebrew`: an entry of an unmarked book in `homebrew`, **This
      book is mine** leading.
- [x] **[1]** `compendium-editor-modifiers`: one row with a hint, one with an error, one as text, and
      what the original's say, with **Use these**.
- [x] **[1]** `compendium-editor-breaks`: a name, a text and a list, each with a line break, and
      **Back to Aramil** above.
- [x] **[1]** `compendium-editor-conflict` and `-gone`: both questions, with what was typed.
- [x] **[1]** `compendium-editor-refused`: a save refused, with the file, line and fix.
- [x] **[1]** `compendium-editor-empty`: no game in the folder, with what to do.
- [x] **[2]** `compendium-editor-empty`: the same, with **New game**.
- [x] **[1]** `compendium-editor-focused`, at desktop width, in forced colors too: Save focused.
- [x] **[1]** `compendium-editor-game`: books with **Mine**, and **Deleted lately**.
- [x] **[2]** `compendium-editor-game`: the same, with the name and the kinds.
- [x] **[2]** `compendium-editor-kind`: a kind with fields that came with the game, one of the
      user's, and the cost of a removed field, in a game that is not marked, with **This game is mine**.
- [x] **[2]** `compendium-editor-kind-add`: the same kind with a first field being added, **Add to**
      enabled, and the file named with **This game is mine** beside it.
- [x] **[2]** `compendium-editor-kind-mine`: a kind of the user's own game, with the cost of a changed
      type and a field being added.
- [x] **[2]** `compendium-editor-new-game`: the name of a new game, and the folder it is saved in.
- [x] No text is clipped and nothing scrolls sideways at 380, or at the harness's larger text
      size.
- [x] Every earlier shot is unchanged, apart from the picker and the layout editor's
      **Compendium** views, which gain their buttons.

### Held by `npm run vault:check -- compendium-entry-editor`

- [x] **[1]** Change Tide step, the long way's range and save. `my-table.json` differs in that
      value's bytes and no others.
- [x] **[1]** The same in `my-table-more.json`, which has Windows line endings. No line ending
      changes.
- [x] **[1]** **Make my version** of Ember lash and save. `core-rules.json` is byte-identical,
      and the picker offers the new one in its place.
- [x] **[1]** Delete Salt oath and press **Undo**. The file is byte-identical. Delete it again,
      reload the plugin and press **Put back**. The same.
- [x] **[1]** Type in a form, change the same entry in the file from outside, and save. It
      asks. Both answers do what they say.
- [x] **[1]** Type in a form and reload the plugin. The text is back.
- [x] **[1]** Save, open another entry while the write is held, come back and type. The write lands and
      the newer text stays.
- [x] **[1]** Delete the file between Save and the write. No file is made, and the form asks once, with
      no path of the disk in it.
- [x] **[1]** With the keyboard, no control of the list or the form is behind what stays at the top. A
      letter searched for moves nothing while a result is in sight, and clearing puts the list back.
- [x] **[1]** A new entry saved into Latin, and into No list, is refused. Each file is
      byte-identical after.
- [x] **[1]** Change Chalk oath's rank from 1 to 2 in `marked.json` and save. The file differs in that
      one byte, and still starts with `EF BB BF`.
- [x] **[1]** Open Glass oath, type, and swap its file's bytes for `broken.json`'s. The save is
      refused, and the swapped bytes stay.
- [x] **[1]** The layout is byte-identical after every check, and so is the character's note, apart
      from the field typed into on the sheet.
- [x] **[1]** Add an entry by keyboard alone, and again by tapping under mobile emulation.
- [x] **[1]** On desktop, and again under mobile emulation: scroll the sheet, open a record, type in
      a field, open the picker and press **Open in compendium editor**. Change the entry, save, and
      press **Back to Compendium workshop**. The sheet has the same view mode, scroll, open record
      and typed text. Then get back by Obsidian's own tabs, with the same result.
- [x] **[1]** The same with one entry chosen: the question, **Cancel** with the choice still made, and
      **Open editor** with nothing added to the note.
- [x] **[2]** Create a game, a kind and an entry, and pick it on a sheet.
- [x] **[2]** Add a field to Spell, in **My table**. The form says which file first, and offers **This
      game is mine**. It lands in `my-table.json`, that book's first file by path, and `system.json` and
      `my-table-more.json` are byte-identical.
- [x] Screenshots of an entry's page and the list in the four theme combinations.

### Checked by the owner

Required before 0.15.0 is released, and not before landing 1 lands (`docs/WORKFLOW.md` § Branches).

- [ ] On a real phone: type in a form, switch away, close the app from the app switcher, and
      open it again. The text is there.
- [ ] On a real phone: write one spell from nothing, and say whether the form is comfortable
      with the keyboard up.
- [ ] On a real phone: open an entry from the picker, change it, and get back to the sheet, by
      **Back to** the note and by Obsidian's own tabs. The sheet is where it was. Use the back arrow
      to the entries too.
- [ ] On a real phone: in Emberfall workshop, turn on **Allow editing** for each book in **Game
      settings**, then change Glass oath's rank from 1 to 2 (Windows line endings) and Chalk oath's
      from 1 to 2 (a byte order mark). Each saves, and each file differs in one byte.
  - **Getting the files there.** On the computer, copy the test vault's folder. In the copy, make
    `.obsidian/plugins/sheetsmith` a real folder with only `main.js`, `manifest.json` and
    `styles.css`, since the link to the repository does not travel. Move the copy to the phone whole
    (AirDrop or a cable) into Obsidian's own folder, and open it as a vault. Do not use git, which may
    change line endings.
  - **Checking the result.** Send `my-table-more.json` and `marked.json` back the same way, and run
    `cmp -l <file in the test vault> <file from the phone>` on each. **Exactly one line**, ending
    `61 62`, is right: one byte went from `1` to `2`. Anything more, or a message about the end of
    the file, means bytes were lost.
- [ ] On a real phone: say whether the head of two lines, and the search row with its arrow, leave
      enough room over the keyboard.
- [ ] With a screen reader: hear a kind's count, sort by a heading, open an entry, make an error and
      save, and hear each said once.

### The vault fixture

**Its files stand.** The names and steps to press are now those of `docs/features/compendium-editor-layout.md`.

Only in the throwaway vault, built by `node vault-check/compendium-editor-fixture.mjs` from
this recipe. It never writes over a file that is there. It is a folder of its own, so
`compendium`'s fixture stays as it is.

In `Sheetsmith compendiums/Emberfall workshop/`:

| File | Holds |
| --- | --- |
| `system.json` | `compendium.md`'s, with id `emberfall-workshop` and name "Emberfall workshop" |
| `core-rules.json`, `core-revised.json` | `compendium.md`'s, unchanged. Not marked as the user's |
| `homebrew/my-table.json` | `compendium.md`'s, except that `long-tide-step` has `"level": 2.0`, an undeclared field `"mood": "grim"` and an unknown key `"page": 12` |
| `homebrew/my-table-more.json` | The same book, `\r\n` endings, tabs, no last line break, one knack: `glass-oath`, "Glass oath", rank 1 |
| `homebrew/latin.json` | Book `latin`, "Latin", one spell named "Éclat", saved as Latin-1 so `É` is the one byte `C9` |
| `homebrew/marked.json` | Book `marked`, "Marked", one knack: `chalk-oath`, "Chalk oath", rank 1. It starts with the bytes `EF BB BF` |
| `homebrew/no-list.json` | Book `no-list`, "No list", with `"entries": {}` |
| `homebrew/broken.json` | `{ "book":` |

- `Sheetsmith layouts/Compendium workshop.sheetsmith`: `compendium.md`'s layout, with that
  name and the system `emberfall-workshop`.
- `Characters/Compendium workshop.md`: Might 6, one spell tied to `my-table/long-tide-step`
  and one knack tied to `my-table/salt-oath`.
- **The checks mark `my-table`, `latin`, `marked` and `no-list` as the user's**, so that what is
  under test is the files. `broken.json` names no book that can be read, so it only appears among
  the problems. The runner's hashes cover neither the plugin's settings nor the device's storage, so
  each check puts back `ownBooks`, `ownGames` and the draft and deleted keys itself, as
  `sorted-entries.mjs` does for a sort. No game is marked when one starts.
- **One check makes a game**, `Lantern court`, with a kind and an entry, and takes its folder away
  again. A folder of that name in `Sheetsmith compendiums` stops the run before anything is touched. To
  pick from it, that check points this layout at the new game and then puts the layout back.
- **What to press:** run **Open compendium editor** and choose Emberfall workshop. The
  problems name `no-list.json`, `broken.json` and the undeclared `mood`, and not `marked.json`. Open Éclat, whose name
  shows `�`: it is a page to read, naming the line that holds the byte. Open
  Tide step, the long way: it says it also holds mood and page, and that Core rules says
  10 paces. Open Ember lash: it is a page to read with two buttons. Change Salt oath's
  rank, close the tab and open it again: the row says **Not saved**.

## Additions to the wording, approved

The first approved wording did not cover four things. The owner has approved all of them, and they
are in the texts below.

1. **A book may declare kinds, and a kind or field added to a game that is not the user's is written
   there.** Landing 2.
2. **Putting back something deleted is a write**, beside a save and a delete.
3. **When a file is not written, in full:** `system.json` that names no system or whose kinds are not
   a list (landing 2), and any file not saved as UTF-8 (landing 1).
4. **The README says what is kept on the device.**

**Some places are narrower than the wording, and need no permission.** A save is also refused, with
nothing typed lost, where:

- the entry's kind is gone, or its book's mark was taken back (Q8);
- the game leaves the entry out, as one whose kind was mistyped in the file, since to call it gone
  would have it written twice;
- the entry is new and none of its book's files can be read, or it is not in the book's other files and
  one that cannot be read may hold it (Q5).

And although the wording allows deleting a game, none is offered, because that means deleting files.

## Docs edits `/land-it` writes

**Each landing writes only what it has built.** Landing 2 replaces landing 1's words on §3.4, §13 and
the README with fuller ones.

### Landing 1

**SPEC §3.4**, replacing "The plugin reads these files and never writes one.":

> The plugin writes a compendium file only when the user explicitly saves or deletes an entry in the compendium editor (`docs/features/compendium-entry-editor.md`), or puts back one they deleted there. **An entry is written only in a book that is the user's own.** Any other book is read and never written: changing one of its entries saves the user's version in their own book, with `replaces` naming the original. **A save changes that one entry and leaves the rest of the file byte for byte**, and it keeps whatever that entry holds that the editor does not show, such as undeclared fields and unknown keys. `system.json` is read and never written.
>
> The plugin may create a book's file and the folder it sits in. It never deletes, renames or moves a file, and never writes to one it cannot read as a compendium file: one that is not valid JSON, names no book, or whose entries are not a list, or one not saved as UTF-8. If the file changed since it was read, the save is made on the file as it is now. It stops and asks only when the same entry changed or is gone. Opening, searching, previewing or picking writes nothing, and no save or delete here changes a character or a layout.

**SPEC §10**, a new bullet:

> - **A compendium entry the user typed is theirs too.** A save that fails, or that stops because the same entry changed, keeps what was typed in the editor and says why. **Deleting an entry can be undone**, and does not ask first: a wrong yes to a question cannot be taken back, and the entry may have no other copy. The deleted text is kept on the device, so the undo outlasts closing Obsidian.

**SPEC §11**, Bundled rules content: "It may read content the user holds in their own vault"
becomes "It may read content the user holds in their own vault, and write the content they
type there."

**SPEC §13**, a new entry, resolved:

> - **Whether the plugin may write compendium files.** Run 1 only read them. **Against:** these files are often somebody else's work, an update to one replaces it whole, and a plugin that rewrites a file it half understands can lose what it did not show. **For:** without it, homebrew means writing JSON by hand, which most players will not do, and cannot easily do on a phone.
>
>   Resolved: **yes, within limits** (`docs/features/compendium-entry-editor.md`, §3.4). Only on an explicit save or delete, or to undo a delete, only in books that are the user's own, one entry at a time with the rest of the file byte for byte, and never deleting a file. **Which books are the user's own is theirs to say**, and the mark lives in the plugin's settings: in the file, it would travel with shared homebrew and mark it as the receiver's. An entry's id is made once from its name and never changes with it, so a picked record keeps its tie.

**`src/compendiums.ts`**, the last line of its header: "It never writes: no part of this
plugin writes a compendium file." becomes "It never writes. `compendium-writer.ts` is the one
module that does, only when the user saves, deletes or puts back something in the compendium
editor (SPEC §3.4)."

**README, Privacy**, after the list:

> It writes to the compendium folder only when you save or delete an entry in the compendium editor, or put back one you deleted there. Text you have not saved there, and the last 20 entries you deleted, are kept on your device, outside the vault.

In that list, **The compendium folder** gains "and to show it in the compendium editor".

**Other files:**

- `docs/features/compendium.md` gains a pointer here from "an editor for entries (run 2)", from
  "nothing in this run writes" and from "never writes a compendium file in this run".
- `docs/PATTERNS.md` §2 gains the new top-level modules. Its line for `compendiums.ts`, "The
  only module that reads one of its files", gains the writer.
- `docs/UI.md` §9 gains a row for the two-halves-or-one tab.
- `site/guide/compendium.md` leads with entries: write one, change one that is not yours, say a book
  is yours, write a modifier, delete and undo, and what is kept when you leave. Starting a game stays
  as it is, by hand in `system.json`. The JSON of an entry stays, under **Write the files by hand**.

### Landing 2

**SPEC §3.4**, both paragraphs again, now for games and kinds too:

> The plugin writes a compendium file only when the user explicitly saves or deletes something in the compendium editor (`docs/features/compendium-entry-editor.md`): a game, a kind with its fields, or an entry, or puts back one they deleted there. **An entry is written only in a book that is the user's own.** Any other book is read and never written: changing one of its entries saves the user's version in their own book, with `replaces` naming the original. **A save changes that one thing and leaves the rest of the file byte for byte**, and it keeps whatever that thing holds that the editor does not show, such as undeclared fields and unknown keys. `system.json` is written under the same rules. A book may also declare kinds, which add to the game's. A kind or field added to a game that is not the user's own is written in their own book.
>
> The plugin may create a game's folder and `system.json`, a book's file, and the folder it sits in. It never deletes, renames or moves a file, and never writes to one it cannot read as a compendium file: one that is not valid JSON, names no book, or whose entries are not a list; for `system.json`, one that names no system or whose kinds are not a list; and any file not saved as UTF-8. If the file changed since it was read, the save is made on the file as it is now. It stops and asks only when the same entry changed or is gone. Opening, searching, previewing or picking writes nothing, and no save or delete here changes a character or a layout.

**SPEC §13**, in the entry above, "only in books that are the user's own, one entry at a time" becomes
"only in books and games that are the user's own, one thing at a time", and "Which books are the user's
own is theirs to say" becomes "Which books and games are the user's own is theirs to say".

**README, Privacy**, the same two sentences again:

> It writes to the compendium folder only when you save or delete a game, a kind or an entry in the compendium editor, or put back one you deleted there. Text you have not saved there, and the last 20 things you deleted, are kept on your device, outside the vault.

**Other files:**

- `docs/features/compendium.md` gains the `kinds` rule under **The rules of the format**.
- `docs/PATTERNS.md` §2 gains the new top-level modules: `compendium-kind-home.ts`,
  `compendium-kind-writer.ts` and `compendium-write-outcome.ts`. Two of its entries from landing 1 are
  then too narrow: `compendium-own.ts` says which games are the user's too, and not only which books,
  and `compendium-drafts.ts` keeps kinds and games' names too, and not only entries.
- `site/guide/compendium.md` starts with making a game and its kinds in the editor, and
  `system.json` joins **Write the files by hand**.

## Commit boundaries

**Landing 1**

1. `refactor: Share the compendium's search rule`. `compendium-list.ts`, used by the picker.
2. `feat: Change one compendium entry in its file`. `json-splice.ts`, `compendium-edit.ts`,
   `compendium-id.ts`, `utf8.ts`, `compendium-writer.ts`, `ownBooks`, the stub's `readBinary`
   and their tests.
3. `feat: Keep unsaved compendium text on the device`. `compendium-drafts.ts`, a key for each draft.
4. `feat: Edit compendium entries in a tab`. The view, the list, the entry form, **Make my
   version**, conflicts, delete and undo, the game's page with **Mine** and **Deleted lately**
   (`compendium-game-form.ts`), the box that shows a line break (`compendium-text-field.ts`), the
   commands, styles and harness views.
5. `feat: Write an entry's modifiers in a form`. `compendium-modifier-form.ts`.
6. `feat: Open the compendium editor from the picker`. The two ways in, the question, and **Back
   to** the sheet.
7. `test: Check the compendium editor in the vault`. The fixture and the checks.
8. `docs: Record the compendium editor`.

**Landing 2**, a later run

1. `refactor: Split the compendium's entry form`. Before anything is added to it.
2. `feat: Mark a book as mine from a new entry`.
3. `feat: Let a book add kinds and fields`. The reader's half of `kinds`.
4. `feat: Create a game and its kinds`. The kind's page, **New game**,
   the name and kinds on the game's page, the writer's half and `ownGames`.
5. `feat: Open the compendium editor from the layout editor`.
6. `test: Check games and kinds in the vault`.
7. `docs: Record games and kinds in the compendium editor`.

## Deliberately not doing

**By the brief:** importing a file, any SRD content, downloading, refreshing a picked record,
saving a typed record as an entry, entries that bring other entries, what an entry's text may
run, the fix for renaming or removing a toggle that modifiers read, and the picker's speed when
every entry has a modifier.

**Cut here:**

- **Renaming a book, or moving an entry between books.** The approved wording lists a game, a
  kind and an entry. An entry's identity holds its book, so moving it would cut its ties.
- **Changing an id.** It would cut ties. A text editor can.
- **Changing an entry's kind.** Another kind has other fields, so its values would fall out of the
  form, its `replaces` would break, since run 1 allows one only within a kind, and a list that picks
  the old kind would lose it. Write a new entry of the right kind and delete this one.
- **Storing only what a version changed.** One changed field would then follow the original's
  other corrections, but the format has no partial entry, and one would reach the reader, the
  picker and every tool that reads these files.
- **Announcing that a replaced entry was updated** (Q7).
- **Converting every entry when a field's type changes** (Q2).
- **Choosing which entry to replace by hand.** **Make my version** sets it.
- **Changing the order of fields.** A new one goes last.
- **Counting or naming the characters who picked an entry.** It would read every character's
  text, which the plugin does not do today, and none of them changes.
- **Repairing entries the reader leaves out.** They are named with their fix.
- **Editing several entries at once.**

## Not verified

- **That stored text survives a phone closing the app.** `obsidian.d.ts` says
  `saveLocalStorage` saves to `localStorage` and no more. The last write before a kill may not
  reach the disk. The owner's check settles it.
- **How much `localStorage` holds**, and what else in the vault shares it. The design assumes
  it can be full.
- **What the phone app's file code does.** `readBinary` and `vault.process` were measured on the
  desktop only, and a phone reads and writes files by other code. If it hides the mark or changes
  line endings, step 3 of a save refuses the file and no byte is lost. The owner's check settles it.
- **That a phone's web view has a `TextDecoder` that refuses bad bytes.** It is a web standard, and was
  tried in Node and in the desktop app.
- **How often `vault.process` may call its callback.** It was once each time, and nothing promises it.
- **How a sync service merges two devices' changes to one JSON file.** If the result is not
  valid JSON, the file is refused and named.
- **Whether plugin settings sync** on a given setup. `obsidian.d.ts` says only that a sync
  service may change `data.json`. Q1 does not depend on it.
- **That a sheet's tab keeps its scroll while another tab is in front**, on a phone above all. The
  vault check settles it under emulation, and the owner's check on a phone. If it does not, the
  sheet must keep and restore it itself.
- **Speed on a phone.** Only this computer was measured.
