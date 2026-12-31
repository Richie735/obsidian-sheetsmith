# Compendium import

Status: shipped (the full design, not the smallest version, approved by the owner on 2026-12-26). **The headings over the
rows and the fold of Recognized by, marked [D], were agreed on 2026-12-31 and built** that day (**The headings and the fold**)
Brief: a user picks a JSON file somebody else made, checks how its fields match, and its entries
become a book in their compendium. Run 3 of 4 for the compendium. The four runs ship together in
0.15.0, so nothing here is released before run 4.

The brief's twelve questions are answered under **Q1** to **Q12**, and the owner's five points under
**O1** to **O5**. What the owner confirmed at approval, and what they added, is in **Confirmed by the owner**.

## Model question

**Is an imported book the user's own? No. It stays unmarked.** The owner has settled it:

- An entry is changed through **Make my version**, which goes into the user's own book, so a second
  import cannot erase it.
- **An import writes a new book, or one an earlier import made, and no other.**
- **This book is mine** still works on an imported book. A second import then asks before it writes.
- Missing kinds and fields go into the imported book where the game is not the user's, and into
  `system.json` where it is. A game the import creates is the user's. An import only adds kinds and
  fields, and never changes one that is there.
- "Is this book yours?" is never asked during an import.

It touches §3.4 and §11, adds one §13 entry and closes another (**Docs edits `/land-it` writes**).

- **Does the contract grow?** No. Nothing here reaches a component.
- **What does it publish to formulas?** Nothing.
- **What does it store?** A book in the format of run 1, plus one optional key, `import`
  (**The import key**). Nothing in the plugin's settings and nothing on the device.
- **Constraints 3 and 4:** no note and no layout is read or written.
- **Constraint 5:** reading a file's shape, making ids and comparing are pure, in `src/parse/`.

## What it does

The compendium editor gains **Import**. The user chooses a JSON file, sees one of its entries as it
will be written, corrects the match where it is wrong, and presses **Import 319 entries**. When a
newer copy of the file comes out, **Update from a file** on that book does it again with the same
match, and says first what is new, changed and missing.

## Smallest version

Not chosen. Kept for the record. A file must hold exactly one list. Each field is either taken as the plugin
guessed it or left out. A second import starts only from the book itself.
**It gives up:** files with several lists, sending a field somewhere else or giving it another type,
noticing by itself that a file was imported before, and **Undo**. The first two hurt most: a wrong
guess has no fix, and importing into a game somebody else made works only where the names agree.

## Design

### The import key

An imported book is an ordinary book with one more key:

```json
{
  "book": { "id": "emberfall-spells", "name": "Emberfall spells" },
  "import": {
    "file": "emberfall-spells.json",
    "list": ["results"],
    "kind": "spell",
    "name": ["fields", "name"],
    "id": ["fields", "index"],
    "fields": [
      { "from": ["fields", "level"], "to": "level" },
      { "from": ["fields", "school"], "to": "school" }
    ],
    "keys": [["pk"], ["fields", "index"], ["fields", "name"], ["fields", "level"], ["fields", "school"], ["fields", "url"]],
    "left": "453187-1x9k2m4q7s"
  },
  "kinds": [],
  "entries": []
}
```

- **It is the sign and the saved match in one.** `list`, `name`, `id` and `from` are places in the
  source file, each a list of steps, since a key may hold a dot or a slash. `kinds` is there only where the
  book declares some.
- **`name` also says how the records are wrapped** (Q1). Here they are `{ "pk": 1, "fields": { … } }`, and since the
  name's place is two steps long, its first step is the wrapper. A `name` of one step means there is none. Nothing
  else says it, so nothing can disagree with it.
- **`keys` is every place in the last file imported that held something in some entry**, placed or left out: the
  name's, the id's and one for each row (Q2). A place under another is its own, as `["cost", "unit"]`, and in a
  wrapped record each starts with the wrapper, as `["fields", "level"]`. Every update writes it afresh.
- **`left` is a fingerprint of everything else in the file as the import left it**: the parsed root
  without `import`, printed by `JSON.stringify`, through `fingerprint` in `compendium-edit.ts`.
- **The reader ignores the key.** `readBook` reads the keys it knows, and a book holding it gave no
  problem.
- **A key that lacks `list`, `kind`, `name`, `id` or `fields`, or holds the wrong thing in one, is no
  sign.** A `left` that is missing or wrong only means the book counts as changed.
- **An update of a changed book writes no `left`.** So a book that was changed once counts as changed for
  every later update, on every device (**O1**).

### O1. Whether an imported book was edited is read from the file

**It was edited when its fingerprint no longer matches.** The editor's writer does not change at all.
This is simpler than taking the sign out at the first save, and safer:

| | Take the sign out at the first save | Compare the fingerprint (chosen) |
| --- | --- | --- |
| The writer's promise, one change and every other byte kept | Broken: a save would change two things | Kept |
| Undo or **Put back** of a delete | Would have to put the sign back too | The file is byte for byte what it was, so it counts as untouched again |
| A kind saved into the book, an entry added | Each needs the same extra step | Noticed, with nothing added |
| A change made by hand | Missed | Noticed too |
| After an edit | The book is no import any more, and can never be updated | It is still an import, and asks |

**Once changed, a book stays changed.** Were `left` written afresh by every update, an entry the user wrote
in the book and kept through one update would look like part of the import after it, and a device without the
mark would ask nothing. The prototype showed it. A marked book nobody changed does get a new `left`: there is
nothing of the user's in it, and the device with the mark asks anyway. **Undo** of an update brings back the
file's old bytes, and so whichever state it was in.

- **Reformatting is no edit**, since the comparison is of what the file says. Line endings, spaces and
  a byte order mark do not count. **Known limits:** a tool that sorts keys makes the book count as
  changed, so it asks from then on for nothing. A number respelled by hand, `2.0` to `2`, is not noticed.
- **A book in several files** can come about only by hand. An import writes one file, so it does not
  update such a book, and says so (**What stops an import**).
- **Known limit:** an edit that has not reached this device yet cannot be seen here. The sync service
  then has two versions of one file, as with any other file.

### O2. How the plugin recognizes its own imports

**By a usable `import` key, and by nothing else.** Not by the book's id, its name or its folder. A file
without it is never overwritten: it is not offered under **Book**, and a new book takes another id and
another path (`newBook`, `taken` in `compendium-writer.ts`). That holds for a new game too, where its folder
is there already: the ids of the books in that folder are taken.

**A new book is not the user's, even where a book of its id once was.** Its file may be gone and the mark still in
the settings. The import clears that mark as it makes the book, and never takes another id because of it, since
the same id is what keeps the ties on sheets. If the book cannot be written, the mark is as it was.

### O3. What a second import says before it writes

On the page, above the button, always: `22 new, 317 changed, 2 not in this file.` Then one of:

- `Nobody has changed this book since its last import.`
- `This book was changed after it was imported, in the editor or by hand in its file. Updating loses
  changes to names and to the fields filled below. Modifiers and other fields stay.` Where some entries are
  new, it goes on: `Entries deleted from the book come back if this file has them.`

The second is worded to stay true in every later update, whenever the change was made.

The owner's rule was one fixed warning about changes made by hand. The file now says whether there are
any, so the warning appears only when it is true.

**It then asks in a dialog where the book is marked as the user's, or was changed**: `Update Emberfall
spells? It is marked as yours.` or `Update Emberfall spells? It was changed after it was imported.`,
with the counts and what is lost as lines under it, and **Update** or **Cancel**. An unmarked,
unchanged book has no dialog, as pressing **Update** under those counts is the answer.

### O4. Where an imported book goes

**In `imported/<book id>.json` in the game's folder.** `looksOwn` looks for a folder named `homebrew`,
so **Make my version** leads on its entries, and a new entry's **Book** menu does not offer it. An
existing folder of that name is used in any case, as `newFile` does for `homebrew`.

### O5. What a friend is missing

Where the game is the user's, the book's kinds and fields are in `system.json`. **A friend who gets
only the book:**

- with no such game, sees nothing. A folder without `system.json` is reported as no compendium;
- with a game that lacks the kind, sees none of the entries. Each is named among the problems;
- with a game that has the kind and lacks some fields, sees the entries without those fields.

They need `system.json` too, or the whole folder. **The user is told on the page after every import or update
in a game of their own**, whether or not it added anything: `Emberfall spells uses kinds and fields kept in
system.json. Anyone you send it to needs that file too.` The guide says it as well. Nothing is built for it.

**An imported book in a game that is not the user's needs nothing but that game.** It declares every
kind and field it uses that `system.json` lacks, even where another book declares them too. Run 1 uses
the first and says nothing where the types agree. So deleting one import never empties another.

### Q1. How the list is found

**A list of entries is a list whose items are objects, at least nine in ten of them.** It is looked for at
the root and up to three keys down, through objects only and never inside a list. A name is text that nine in
ten hold under `name`, `title` or `label`, in any capitals. Where every record has at most four keys and one of
them holds its only object, the name is looked for in there too. **Only lists with a name count, unless those hold under half of the file. Then every
list does.**

| Found | What happens |
| --- | --- |
| One, with a name | It is used, and nothing is asked |
| One, with no name found, such as `spell_name` or `nome` | It is used, and **Name** is unset: `Choose which field is the name.` It offers each text that nine in ten entries have. The rows show at once, and **Import** waits |
| Several | **List** is a menu, each with its count: `abilities (1,125)`. Nothing is chosen for the user, and the rest of the page waits. Then as above |
| One, in a file that has a name and an id of its own, such as a creature with a list of its attacks | The same menu, unset, with `This file looks like one entry with a list inside it.` |
| None, or lists that hold under half of the file | **Refused.** Nothing can be written |

**An object is a wrapper only where the entry's name is inside it.** So `{ model, pk, fields: { name, … } }` reads
through `fields`, whose keys are rows like any other: "Level", and not "Fields: level". The user may choose a name in
the one object too, and while **Name** is unset its texts are among the options, as `fields: nome`. The wrapper and
the names of the rows follow what is chosen.

**The last rule keeps a wrong book from being written.** Both Datasworn files hold exactly one list with
names: `authors`, with one person in it. Without the rule each would import as a book of one author. All their
lists together, named or not, hold 4% of the file at most. In the other 17 files tried, lists hold over 99%.
A list with no names in a file that has some with them is not offered, and is named with what is left out.

**What it cannot do:** entries held in objects under their ids, entries inside other entries, and a kind
that comes from each entry's own `type`. Datasworn is all three and is refused:

> starforged.json is not a list of entries, or keeps them in a way Sheetsmith cannot read. Sheetsmith can import a
> file where most of what it holds is one or more lists. Look for another file from the same source, such as one for
> spells or items only. Nothing was written.

**Nor does it take apart an object the name is beside.** In `{ pk, nome, fields: { … } }` the object is a value, read by
Q2 like any other. With neither a name nor a text of its own it gives "Fields: level" and the rest. With a `desc` or a
`name` in it, or more than twelve keys, it is one field: all of it as one text, or only its name. The page shows that before anything
is written, but its values cannot be placed one by one, and none of them can be chosen under **Recognized by**.

Where a guess is wrong, **List** and **Name** correct it. A list that was not found cannot be pointed at.

### Q2. How nested values are offered

**Each field of the file is a row, and the row shows what will be written.** The page shows one entry at
a time, `Example: Lantern ward`, starting with the one that fills the most rows, an empty value filling none,
with **Previous** and **Next**. A row has:

- its name, from the key: `casting_time` reads "Casting time", and a value further down reads "Range:
  distance". A last step of `name`, `value` or `label` is dropped;
- the example's value, as text, cut to three lines;
- how many entries have it, where not all do: `In 90 of 319`;
- **one menu** for where it goes: **Leave out**, the kind's own fields by name, and under **New field**
  the five types as the editor calls them. A field another row fills is disabled.

**The rows come from every record, never the first alone.** All 319 spells of one file were read in
about 4 ms. What each value becomes:

| In the file | As a short value | As long text |
| --- | --- | --- |
| Text, a number, true or false | Itself. True is `yes` | The same |
| An object with a name | The name | The name |
| A list of texts, or of objects with a name | Each one, as a list | A paragraph each |
| A list of objects with a name and a text (`text`, `desc`, `description` or `entries`) | Their names | A paragraph each: `**Ember aura.** Foes near it …` |
| A list of objects with neither, such as `[{ "type": "Kinetic", "val": "3d6+3" }]` | `type: Kinetic, val: 3d6+3`, with `; ` before the next one. In a List field, an item each | A paragraph each |
| Any other object | `quantity: 1, unit: sp` | The same |
| Nested more than eight deep | Does not fit | Does not fit |

- **So nothing reads `[object Object]`.** The two lines above the last are plain, and lose nothing. A row of the
  first of them starts as Text.
- **An object with no name and no text of its own becomes a row for each of its keys**, to three steps
  down, unless its keys are all numbers or are more than twelve. So `cost` gives "Cost: quantity" and
  "Cost: unit", and a table by level stays one row.
- **A row says how it was read where something is not shown**: `Only the name of each` or `Only the name
  and text of each` of a list, and `Only its name` or `Only its name and text` of one thing. That counts what is
  further in too, as a named `result` inside an effect that has no name.
- **While the name is still to be chosen**, each option of its menu has the example's value beside its key, as
  `nome: Ember lash`, and no key that may be the name is named as left out.

**Which rows start on.** For a new kind, all but these: a key that is empty in every entry, one that says
the same in every entry of a list of ten or more, one that holds only web addresses or paths, the one
that gives the id, and any other of Q3's seven keys, beside a wrapper or inside it, since those are for
machines. For a kind the game has, a row starts on the field with the same name or id, where at least half of its
values fit, and otherwise on **Leave out**. **Where the name matched and too few fit, the
row says why:** `Not matched to Level: only 12 of 319 values fit it.` **Every other row that starts on Leave out says
why too:** `Empty in every entry`, `The same in every entry`, `Only web addresses or paths`, `Only tells entries apart`,
`No field of that name in Spell`, or on an update `Left out last time`. One the user leaves out says nothing. `text`, `desc` and `description` count as
one name. No kind is added to unless the user chooses **New field**. **On an update** the saved match decides
instead (Q5).

**The type is decided over every value.** Yes or no and Number need all of them, and `"2.00"` counts as a
number. Long text is for a list of texts and objects, a line break, or more than a tenth over 120
characters, and for a list of texts under `text`, `desc` or `description`, however short, since those are paragraphs.
List needs every value to be one. Everything else is Text, so a key that is true in 302
entries and text in 17 becomes Text.

**On a phone** a row is stacked: name, value, menu. The menu is the phone's own. The button is in the head
of the page, which stays in view, so nobody has to scroll past the rows to import.

### Q3. What gives an entry its id

**The first of `id`, `_id`, `index`, `slug`, `key`, `pk` and `uuid` that every entry has, that no two share and
that is not only whole numbers, and otherwise the name.** **Recognized by**, under the name on the page, shows it
and can change it. **[D]** It is folded, and its closed line says which was chosen (**The page**). Open, it says: `A later import finds each entry by this, so choose something that will not change.`

- A value that is already a legal id is used as it is. Any other goes through `idFromName`, so
  `classic/moves/swear` becomes `classic-moves-swear`.
- **Whole numbers, as numbers or as text, are passed over**, for the next key and at last the name. They are
  often only the entry's place in the list, and one entry added at the top would then move every tie to the
  wrong entry. `1.0` is a whole number too.
  One value that is anything else makes the key usable. Where records are wrapped, each key is
  looked for beside the wrapper and then inside it, so a `pk` of numbers leads on to `uuid`, and then to the
  name inside.
- **The user can still choose such a key**, and the row then says `These are only numbers. If they are just
  positions in the list, a later import mixes the entries up.`
- **It is saved in the key**, so an update uses the same one, whatever the new file has, numbers the user chose
  included. The rule above is for a new book only.
- **Two that come to one id:** where the entries say the same, one is kept and the other counted. Where
  they differ, the later ones get `-2`, `-3`, and the page says `4 share a name with another, and are
  told apart by a number.`
- **On a second import such a group is matched by what each says first**, and only the rest by their
  order. What each says is compared over the fields the last import filled and this one fills too, so giving a new
  field a place moves no id. An entry keeps its number where the one without a number is gone from the book, or is
  of another kind. A number is never taken from an entry that had it. **Known limit:** where two of one name both
  change *and* swap places, each gets the other's id. A picked record is a copy, so it keeps
  everything, and only its line naming the source is wrong.

### Q4. What a second import does

| The entry | What happens |
| --- | --- |
| Changed in the new file | Its name and the fields this import fills are replaced. A value the file dropped goes. **Everything else in it stays** (Q6) |
| New | Added, in the file's order |
| Not in the new file | Removed or kept, by the switch below |

- **`Remove the 2 entries that are not in this file`** is a switch that **always starts off**. Under it are
  their names, the first five and **Show all**, and `Characters who picked them keep them.` In a changed book it
  adds `Some may be entries you wrote in this book.`, since the file cannot tell. With the switch on, the dialog
  counts them as removed.
- **Why off:** a missing entry may be the user's own, or on another page of a longer list, or one whose id came
  from a name that was corrected, and keeping it keeps the tie. **The cost:** entries the source dropped or
  renamed stay in the picker, and are counted at every update, until the switch is used.
- A field that was filled last time and is not in the new file keeps its values, and is named: `Not in
  this file any more, so the book keeps what it has: Subclasses.`
- An entry the user deleted from the book comes back if the file has it, counted as new. O3's warning says so.
- The book's name, its `updates` and every other key of the file stay.
- Where nothing would change, the page says `This file has nothing new for Emberfall spells.` and there is
  nothing to press unless the switch is turned on.

### Q5. Whether the match is saved, and how it is known to fit

**In the book, under `import`**, so it is on every device the book is on.

**It fits when** the list is where it was, every key the old records had still holds something in some record, and
so does every place the match names. The keys are the first step of each place in `keys`, or the first two where
the record is wrapped, so one that only came or went deeper down does not matter. A book whose `keys` is missing
or broken fits nothing. **The saved name decides how the records are wrapped**, in this update and in every later one,
so a `label` that appears beside the wrapper is one new field and nothing else.
**On a fit, the page opens ready to press**, and each row starts where the match has it:

- **A place in `fields`** goes where it went.
- **A place in `keys` and not in `fields` was left out on purpose.** It stays on **Leave out**, among the folded
  rows, even where its name matches a field.
- **A place that is not in `keys` is new**, one under an old key included. It is on **Leave out** too, but its row is
  above the others, under `New in this file, and left out: Subclasses.` The user can give it a place. Its name is
  never matched for them, and the page after the update names it again.
- **The update writes `keys` afresh**, so a new row that was left out is one left out on purpose from then on.
  Where nothing in the book would change there is nothing to press, so it is still new next time.
- A value that changed shape may be read as one row where it was several. That row is new by this rule. **So nothing is
  emptied unsaid:** where one `cost` is `free` and the others are still objects, the page names "Cost" as new and "Cost:
  quantity" as not in this file any more, and the book keeps what it had there, in every entry.

On any other file:

- **Book** is on **New book**, and the match is worked out afresh from the file.
- The page says why, and what each button does: `This file is laid out differently from the last one imported into
  Emberfall spells: it has no fields called "desc" and "subclasses". Import makes a new book. To change Emberfall
  spells instead, select Update Emberfall spells anyway.` with **Update Emberfall spells anyway**. That keeps the places that
  still hold, matches by name only the fields whose place is gone, so `description` can take over from `desc`,
  and treats every other place as above.

**Import finds the book by itself** where exactly one imported book of the game fits and at least half of
its entries are in the file. **Book** then starts on **Update Emberfall spells**, and the button says so.
Two files laid out alike but holding different things, such as two expansions, share no entries, so the
second starts as a new book.

**Measured:** over the 16 files with one list, each against each, every file was recognized as itself, and none as
another. One file was there in two versions, months apart: `damage` had changed shape in the newer one, so
going from old to new asked, and going back did not. With only a level or a weight matched, 5e-bits 2014
was still not taken for 2024, or 2024 for 2014, because of `keys`. Without that check it was, both ways.

### A newer edition of a book that is there

Two editions of one source are two books, and each entry they share would show twice. The format has `updates`
for this. **For a new book, a menu says which book it is a newer version of**, and writes that book's id as
`updates` beside the new book's own.

- **It is offered where at least half of the new book's entries have the kind and the id of an entry in another
  book of the game.** Any book counts, the user's own too. Where none qualifies nothing is shown, so never in a
  new game, with a new kind, or on an update. An update keeps `updates` as it is.
- **Newer version of** starts on **None**. The others are `Core spells, 317 of 339 shared`, the most shared
  first and then by name, with the id after the name where two are called the same. Under it: `Choose a book if
  this file is a newer edition of it. The picker then shows the newer of each shared entry, and keeps the older
  one behind Show replaced entries.`
- **It follows Name, Recognized by, Game, Kind and List**, since those decide the ids and the kind. A choice that
  no longer qualifies goes back to **None**, and the page says so where the menu is or was: `Newer version of is
  None again, since Core spells no longer shares half of these entries.` It does not come back by itself.
- **At the press it is checked again**, also where the change is a moment old and not on the page yet.
  If the chosen book is gone, cannot be read or no longer qualifies, nothing is
  written: `Core spells is no longer in Emberfall, or shares too few entries now. Check Newer version of and press Import
  again.`

**What the reader does with it is unchanged** (`linkReplacements`, `mergeBooks`):

| Case | What shows |
| --- | --- |
| The new book updates one that itself updates another | The newest of each entry, whichever of the three it is in. So a book's own `updates` is no reason to leave it out |
| It updates a book that another book already updates | Both newer ones, since neither replaces the other. Choosing the newer of the two makes one line of them instead |
| Entries only the older book has | They stay |
| The older book is deleted later | Only the newer one is left, and nothing is reported |
| A user's own version of an older entry | It shows beside the newer edition's, by run 1's rule for branches |

- **A loop cannot be made.** A book could already name the new book's id in its `updates`, that book having been
  absent. Such a book, or one whose own line of `updates` leads there, is not offered.
- **Known limits:** an older edition imported after the newer one has no menu that helps, so import the older one
  first. And an entry told apart by a number, `-2`, replaces the older book's `-2`, which may be the other of the
  two.
- **Known limit: two editions that give one entry different ids are not seen as editions.** Open5e's spells are
  `srd_…` in one and `srd-2024_…` in the other: 317 shared names and no shared id, so nothing is offered and each shared
  entry shows twice. With the name chosen under **Recognized by** in both imports the menu offers the older book,
  with 317 shared. **It has to be chosen from the first import**, since a book keeps what it was first recognized by
  (Q3). The guide says so. That the page could notice it by itself is in `docs/BACKLOG.md`.
- **An edition with the same ids and the same layout opens on Update for the older book**, by Q5. **New book** under
  **Book** keeps both, and this menu is then there. The guide says that too.

### Q6. Where modifiers live, so a second import keeps them

**In the entry, as in any other. An import never writes `modifiers`, so it never removes one.** An import
owns an entry's name and the fields it fills. It keeps `modifiers`, `replaces`, fields it does not fill and
keys nobody knows.

- **For a player:** **Make my version**, and the modifiers are in their own book.
- **For whoever prepares run 4's book:** mark the imported book, write modifiers in its entries, and update
  it when the source changes. It asks each time, and the modifiers stay.
- A key called `modifiers` in the source file is a row like any other. It can fill a field and never
  becomes a modifier.

### Q7. What does not fit, and what nobody matched

- **A value that does not fit its field is left out of that entry**, and the rest of the entry is written.
  The row says so before the import: `17 of 319 do not fit and are left out`, and the example shows the
  value as the file has it, `"4th-level" is not a number`. The page after the import names each such field
  with up to three entries.
- **How many values do not fit is said at the top too**, on a first import: `12 entries. 4 values do not fit.` On an
  update the line there is O3's counts, and the rows say it.
- **A row on Leave out is not written.** Those that start there sit under the others in a fold, whose title names
  exactly what is in it: `6 fields are left out: Url, Range …`. A row whose name matched and too few fit stays in sight,
  and so does one the user moved, whether it was given a place or left out. The page after the import names every field
  left out, together where the reason is one: `School and Price are left out: no field of that name in Spell.`
- **An item with nothing under the chosen name** is left out and counted: `2 items have no name and are left out.`
- **An empty value** writes nothing, and is not counted as a loss.
- **A number keeps the characters its file has**, `2.50` or twenty digits, by `Spelling`, as text too.
- **Known limit:** of one key twice in a record, the last is used, as everywhere in the plugin.

### Q8. Markup in the text

**It is left as it is.** `{@damage 8d6}`, `@UUID[…]` and HTML are written as the file has them. Each source
has its own markup, and a rule that half understands one loses words. A pick makes the text safe in any case
(`docs/features/safe-entry-text.md`), and Obsidian draws ordinary HTML. The example on the page shows the raw
text, so nobody is surprised.

### Q9. Several files at once

**Not in this version.** One import is one file, one list, one kind and one book. Three files make three
books, which the picker shows together and can filter by. A file that is a single entry, as Foundry's
Pathfinder 2e and Draw Steel publish them, is refused:

> ember-lash.json holds one entry, not a list. Sheetsmith can import a file that holds a list of them. Look for one
> from the same source.

A file is taken for one entry where its root has a `name`, in any capitals, and Q1 found no list to use.

### Q10. How the file is chosen

**Where Update from a file is, is replaced** by `docs/features/compendium-editor-layout.md` (**A book's page**): it is on the
imported book's own page, and so is the name of the file it came from. **Show the entries**, after an import, opens that
page. **Import a book** is on the left side and on the page of all books too.

**With the device's own file picker, and only that.** It reaches a file inside the vault too on a computer.
Pasted text would mean copying megabytes on a phone, and a menu of vault files would list every other
plugin's data.

- The `<input type="file">` is on the page, since iOS ignores a press on one that is not. A button presses
  it.
- **It has no `accept`**, since a limit to `.json` greyed the files out on Android in another app. A file
  that is not JSON is refused by what it holds.
- The bytes go through `decodeUtf8`, and a byte order mark is set aside.

**Where Import is:** a button beside **New game** at the top of the editor, one in the state with no game
at all, and the command **Import compendium entries from a file**. **Update from a file** is on the game's
page, on each imported book, whose row also says `From emberfall-spells.json`.

### Q11. Undo, and an import that stops halfway

- **An update has Undo**, on the page after it. It puts the book's file back as it was, byte for byte, where
  nothing has changed it since. The old text is held in memory, so it lasts until that page is left, which is
  said beside the button and read out with it: `Undo works only until you leave this page.` Both go once it is
  pressed.
  Kinds and fields added to `system.json` stay, as they change nothing by themselves.
- **A new book has none**, since the plugin never deletes a file. A wrong match needs no deleting: update the book
  from the same file with the match corrected. **To take it back, the page names what to delete:**
  - in a game that was there: `To take this back, delete imported/emberfall-spells.json in the folder Emberfall.`
  - where the import made the game and its folder: `To take this back, delete the folder Emberfall in Sheetsmith
    compendiums. That deletes everything in it, so check it first if you have added anything.`
  - where it made the game in a folder that was already there, which may hold other things: `To take this back,
    delete system.json and imported/emberfall-spells.json in the folder Emberfall. The folder was there before.`
  - The page remembers what it made, so pressing again after a failed second write names the same. Where the user
    then chooses another game, what it names is that game's.
  - **Known limit:** the mark of a deleted game stays in the settings, as it does for any game deleted by hand.
- **There are at most two writes, and each leaves whole files.** First `system.json`, where the game is the
  user's and lacks something. Then the book, all of it in one write. If the second fails: `Not finished.
  imported/emberfall-spells.json could not be written: … Spell was added to system.json, and no entries were
  written. Try again.` The page keeps everything, and pressing **Import** again finishes.
- **Everything is decided again at the press, from the files as they are then.** If the counts are no longer
  those on the page, nothing is written: `Emberfall spells changed just now. Check the numbers and press Update
  again.` Where O3's dialog was shown, its numbers are the ones compared, and there is one dialog at a time.
- **Update from a file keeps to the book and the game it was started on**, so a book of the same id in another game is
  not touched. Pressed again on that row it goes on with what was begun, and begins again where that was since turned to
  another book or game.

### Q12. What the README says

That a file the user chooses is read, that it may be outside the vault, and that it goes nowhere else. The
text is in **Docs edits `/land-it` writes**.

### The page

**Its head and some of its words are replaced** by `docs/features/compendium-editor-layout.md`: the back arrow, `You allowed editing
it.`, **read-only** and **Edit a copy**. Its steps stand. **After an import, the left side moves to the
game it went into**, which reversed on 2026-12-28 the owner's choice of 2026-12-27 to leave it on the old one (decision 6).

```
+-------------------------------------------------------------+
| Import from a file                       [Cancel] [Import   |
| 319 entries. Give the game a name.                 319 ...] |
|-------------------------------------------------------------|
| emberfall-spells.json                 [Choose another file] |
| Book        [New book v]          only where one can be     |
|                                   updated                   |
| Name of the new book   [Emberfall spells]                   |
| Game        [New game... v]   Name of the new game  [     ] |
| Kind        [New kind... v]   Name of the new kind  [Spell] |
| (Newer version of  [None v]   only where a book qualifies)  |
| Will be saved in imported/emberfall-spells.json. Spell and  |
| its 9 fields go into system.json.                           |
|                                                             |
| Example: Lantern ward                    [Previous] [Next]  |
| This is how one entry will be saved. If something is in     |
| the wrong place, change its menu.                           |
| Name           Lantern ward              [name v]           |
| > Recognized by index                                       |
| In the file    Example                   Goes to            |
|-------------------------------------------------------------|
| Level          1                         [New: Number v]    |
| Casting time   1 action                  [New: Text v]      |
| Mishap         In 90 of 319              [New: Long text v] |
| > 1 field is left out: Url                                  |
+-------------------------------------------------------------+
```

- **Before a file is chosen** the page says `Choose a JSON file on this device. It is read here and sent
  nowhere, and nothing is written until you select Import.` with **Choose a file**. From **Update from a file** it says
  `Update` there, and the page is titled `Update Emberfall spells` from the start. Any other is `Import from a file`.
- **The line under the title says the one thing that matters most:** what is missing, `12 entries. Choose which field is
  the name.` or `12 entries. Give the game a name.`; or else an update's counts; or else how many values do not fit; or
  else `Nothing is written yet.` A press with something missing marks every such field, **Name** in the file included,
  says it there as an error, and goes to the first.
- **Book, Game and Kind are each a menu only while they have a second option.** The one that is always there is the new
  one, **New book**, **New game…** or **New kind…**, so without its menu the box under it says everything: `Name of the
  new book`. So a first import in a vault with no game shows three names and no menu. The menu comes and goes with
  what is there, also while the page is open, and whoever was in one that goes is taken to the title.
- **Above the rows** it says `This is how one entry will be saved. If something is in the wrong place, change its
  menu.` On an update **Recognized by** has no menu, and says `By index, as last time.` instead.
- **[D] Previous and Next are 8px apart** from 560px of the tab, as they are from the example's name. They touched. Narrower than
  that, and so on a phone, they are as they were.
- **[D] The rows of what the file holds have headings:** `In the file`, `Example` and `Goes to`. **They are under Name and
  Recognized by**, since those two go the other way: their first word is the plugin's, and the menu names the field of the file.
  They are there only while such a row is in sight, and are not repeated among the fields left out. They are plain text, read
  once, before the rows. Each menu is still named by its own row and described by its example. **Below 560px of the tab, where a
  row is stacked and has no columns, there are none.** The sentence about new fields of an updated file comes before them.
- **[D] Recognized by is folded.** Closed, it is one line that says what was chosen, `Recognized by index`, or on an update
  `Recognized by index, as last time`. Open, it has the row it had. It is the browser's own disclosure, as the one of the fields
  left out is, and 44px high under a finger.
  - **It is open from the start only where it warns**, which is where the ids are only numbers, on an update too.
  - Once the user opens or closes it, it stays so while the page is drawn again, so a choice in its menu keeps the focus there.
    Another file starts afresh. It opens by itself where a choice brings the warning.
  - With **Name** not chosen it is not there, as now.
- **Filled in for the user:** the book's name from the file's name, with `-` and `_` as spaces and, in a file
  of several lists, the list's key after it; the game that is open; and the kind.
  **That is first the one that at least half of the entries are of already**, by
  their ids in one book of the game, so `second-edition.json` starts on Spell and **Newer version of** shows. After
  that it is the game's own kind called as the list's key or the file's last word, without its plural, and where it has
  none a new one of that name. **With a file named for
  what it holds, a new game's name is all a first import needs typed.**
- **Once the user places a row or chooses a kind, the kind stays** until they change **Kind**, **Game**, **List** or
  the file. Before that it follows **Name** and **Recognized by**. Where it changes in any other way, as when it is
  gone from the game, a chosen one too, the rows put in its fields are matched afresh, so none is left out unsaid. So is a row whose
  field alone is gone.
- **A new kind cannot take the name of one that is there.** The field says `Emberfall already has a kind called
  Spell. Choose it under Kind.`
- **On an update, Game and Kind are not menus**: the book says both.
- **Where the kinds go is said on the page**: `… go into the same file, since Emberfall is not marked as
  yours.` in the other case. It asks nothing.
- **A new kind's filters:** up to five fields that at least two thirds of the entries have, with 2 to 25
  different values, fewest first. Yes or no and Long text are never one. In the user's own game the kind's
  page changes it.
- **After it:** the page becomes `Imported 319 entries` or `Updated Emberfall spells`, with the counts, the
  file, what was left out and why, the book it is a newer version of, what to delete after a new book (Q11), O5's
  sentence, `To change one, open it and select Make my version.`, and `To pick them on a sheet, choose Emberfall
  under Compendium in the layout editor.` Its buttons are **Show the
  entries**, **Undo** after an update, and **Import another list** for a file with several.
- **Leaving the page keeps it** while the tab is open, and **Import** comes back to it. **Cancel** drops it.
  It is not kept past the tab, since the file cannot be read again without being chosen.
- **Keyboard, focus and screen readers** follow the editor's pages: focus goes to the title once a file is
  read and once it is written, an error is tied to its field, and `Read 319 entries` is said once. Targets
  are 44px on a coarse pointer (`docs/UI.md` §7).
- **It reuses** the editor's page frame, head, menus, notes and buttons. The row is new.

### What stops an import

Each is said on the page, and nothing is written.

| Case | What it says |
| --- | --- |
| Not JSON | `emberfall-spells.json is not valid JSON at line 12. Ask whoever made it for another copy, or fix it there.` |
| Not UTF-8 | `… is not saved as UTF-8 text (line 12). Save it as UTF-8 in a text editor, then choose it again.` |
| Empty, or over 50 MB | `… is empty. Choose another file.` `… is 80 MB. Sheetsmith can import up to 50 MB.` |
| Nested past what can be read | `… is nested too deeply to be read. Look for another file from the same source.` |
| No list, or one entry | Q1 and Q9 |
| It is a Sheetsmith book or `system.json` already | `… is already a Sheetsmith file. Put it in its game's folder in "Sheetsmith compendiums", and it is read as it is.` |
| A name is missing, or **Name** in the file is not chosen | At the field, as in the editor's forms, and under the title |
| The book to update is in several files | `Emberfall spells is in 2 files, so it cannot be updated. Import this as a new book.` |
| A file that cannot be read may be the book's | The file and its fix, as for a new entry (`unreadInTheWay`) |
| `system.json`, or the book, cannot be written | The editor's own sentence for it, before the press |

One is only said: `This book will be 6 MB. Obsidian Sync's Standard plan leaves out files over 5 MB.`

### Names from the file are not trusted

- Keys are read by own property and kept in a `Map`. Ids come from `idFromName`, so `__proto__` becomes
  `proto`. `constructor` is a legal id, and is written as an own key.
- A file's or a book's name reaches a path only as the book's id: letters, digits, `-` and `_`. An import cuts
  it at 100 characters.
- Paths are compared without case (`taken`), since `vault.create` ignores it.
- Everything is shown as text. Nothing from the file is drawn as markdown on this page.
- A walk stops at a set depth, and a `RangeError` anywhere is the sentence above.

## Config fields

None. No component gains one.

## Data and file model

- **The format gains `import`** beside `book`, optional and ignored by the reader. Nothing is released, so
  no file needs migrating.
- **A new book is written by `newJson`**, two spaces a step. An update prints the whole file again in the same
  way, which no other write here does. It is a file the import made, so its layout is not the user's.
  Numbers it keeps are spelled as they were.
- **Kinds go into `system.json` by the editor's own splice** (`addKind`, `changeKind`), so every other byte
  stays. A field is added after the ones there are.
- **What is missing** is what `system.json` itself lacks. A field another book declares is written again with
  that field's type and name.
- **Existing notes and layouts:** none is read or changed. A record keeps its tie wherever Q3 keeps the id.

**Where the code goes.** Pure, in `src/parse/`: finding lists, reading a value, the rows and their match, the
`import` key with its fit and fingerprint, and the entries with their ids, merge and counts. One module each,
so none does two jobs. `src/compendium-import-writer.ts` decides an import and has it written through
`compendium-writer.ts`, as `compendium-kind-writer.ts` does. Its permission is the sign and not the mark. The
page and its row are in `src/editor/`.

## What was measured

Prototyped outside the repository with this repository's own `parse/` modules, on 19 public files, in Node on
this computer. No downloaded data is in the repository.

| Asked | Found |
| --- | --- |
| Finding the list | 16 of 19 at once. The one with 12 lists offers all 12, and the two Datasworn files are refused |
| The 14 whose root is a list, with `name` respelled `Name`, `spell_name` and `nome` | All read, the first at once and the other two with **Name** to choose. The 12 lists with `nome` are all offered |
| A changed book over three updates | With `left` written each time it counted as unchanged after the first, with the user's entry in it. With none written it stays changed all three times |
| 50 entries, then the next 50, then the first 50 again | Exactly half of the book is in the file. Removing by default would have deleted the other 50. Now all 100 stay |
| Values with no reading | None, in the 17 files that have a list |
| Rows for a first import | 1 to 40 a list. A spell file gives 15 to 27, a monster file 40 |
| The same file again, its entries shuffled | No entry new, changed or gone, in 20 lists of 10 files, every id legal. With repeats told apart by order alone, 6 of 443 in one list counted as changed |
| Lists whose repeats needed a number | 4 of those 20, with 1, 1, 1 and 4 such entries |
| A spell file against its next edition | 22 new, 317 changed, 2 gone |
| Matching one edition into the other's kind | 13 of 15 fields, every value fits. A third source matched 11 of 26 but 150 of 502 values did not fit, hence the rule of half |
| The fingerprint after a save, a delete, an added entry and an added or changed kind | Differs each time, in five spellings of one file: Windows endings, tabs, one line, a byte order mark, and as written |
| After **Undo** of a delete | The same bytes, and the fingerprint matches again |
| The `import` key through all of those | Unchanged, `kinds` added to a book without any included |
| A list a million deep, `__proto__`, `constructor`, `../../x/con` | `JSON.parse` takes the first and an unguarded walk throws a `RangeError`. The rest give legal ids, and nothing leaks |
| Speed | 319 spells, 0.6 MB: 10 ms from text to text. 34,000, 53 MB: about 1.1 s |
| Size | A 0.6 MB source gives a 0.45 MB book, 1.9 KB of it the key |
| Which pairs of the 16 files qualify as editions, all taken for one kind | Only real ones: 5e-bits spells 2024 on 2014 (317 of 339) and back (317 of 319), its two copies of 2014, its equipment (137 of 182, and 137 of 237), and lancer-data's weapons (85 of 85). The nearest other pair shares 10 of 50 |
| The two spell editions in the reader | 658 entries show. With `updates` 341 do: all 339 newer ones and the 2 only the older book has. A third book updating the second still gives 341. One updating the first beside the second gives 641 |
| A loop, and an older book that is gone | The reader reports the loop and drops one link. The missing book is not reported |
| Ids 1 to n, as numbers and as text, then one entry put in front, in 3 files, one of them wrapped with `pk` | The name is chosen, and 1 is new with nothing changed. By the numbers, every tie, 319 of 319, 189 of 189 and 319 of 319, is on another entry |
| An id chosen in the 16 files under the new rule | The same as before in all of them |
| New places in a newer file | lancer-data's weapons: 13, and none at the next update. A key added under `cost` is found, and the match still fits |

## Confirmed by the owner

On 2026-12-26, with the full design:

1. **An edit is noticed by a fingerprint**, not by taking the sign out (O1), so the warning about changes by
   hand appears only when there were some (O3). Once a book was changed, it asks at every later update.
2. **An update keeps modifiers, other fields and unknown keys** (Q6), so less is lost than the owner accepted.
3. **Entries missing from the new file are kept unless the user turns on the switch** (Q4). So what the source
   dropped or renamed stays in the picker until then.
4. **One import is one kind.** A 12-list file is twelve imports and twelve books (Q9).
5. **Every readable field of a new kind starts on**, so a first import can be one press (Q2). Forty rows of a
   monster file become forty fields.
6. **Filters are chosen for a new kind** (**The page**).
7. **A new book has no Undo** (Q11). It would mean deleting a file, which §3.4 forbids.

**Added by the owner at approval:** the menu for a newer edition, no id that is only whole numbers unless the user
chooses it (Q3), naming the fields a newer file gained (Q5), the line for a list of plain objects (Q2), naming the
game's folder as what to delete (Q11), and the note below.

**On 2026-12-27, at the land stop**, the owner accepted the known limits listed in this document and added three
things to the page: what is said beside **Undo**, no menu for **Book**, **Game** or **Kind** while there is nothing to
choose, and the line above the rows.

### For run 4 to decide

**The SRD compendium's book ids have to be final before it is released**, since a picked record remembers
`book/entry`. One kind per import would make one book for each kind. Whether the SRD is several books, or one put
together another way, is decided in run 4. Nothing is built for it here.

## Acceptance criteria

### Held by tests

Every test file is invented content in the shapes above.

- [x] Lists: at the root, under a key, inside a wrapper, twelve in one file. `Name` is found. With `nome` the
      list is offered, **Import** waits for **Name**, and the match saved uses it. A tree of dictionaries whose
      named list is `authors` is refused, and so is a single entry. One with a list inside it chooses nothing. An
      item with no name is counted.
- [x] Rows: a key the first record lacks has one. A key that is true in most and text in some is Text. Each
      line of Q2's table reads as it says, and no value anywhere reads `[object Object]`.
- [x] Rows start off for an empty key, a constant, web addresses and the id's own key. For a kind that is
      there, nothing starts on **New field**, and a name match with under half fitting starts on **Leave out** and
      says why, on the row and after the import. So does every other row that starts there, and one the user left out
      says nothing. A row given a place leaves the fold, keeps the focus, and is no longer in its title.
- [x] A list of short texts under `desc` starts as Long text, and one under another key as List.
- [x] The kind starts on the one half of the ids are of in a book of the game, whatever the file is called, and with
      fewer on the guessed name. Once a row was placed it stays, whatever changes **Name**, **Recognized by** or another
      book, and what was placed is written. Where the kind or only the field is gone, the
      row is matched afresh and says why it is left out, before and after.
- [x] **Import** pressed with no name chosen says it under the title and on that row, and goes there. Values that do
      not fit are counted under the title.
- [x] Ids: from an id key, from a name, from a value with `/`. The same list shuffled gives the same ids,
      repeats included, and so does one with an entry of the same name put in front.
- [x] Ids from 1 to n, as numbers and as text, at the root and as a wrapper's `pk`, are passed over for the name.
      The same list with one entry in front gives one new entry and no other change. Chosen by the user they are
      used, with the warning, and an update goes on using them.
- [x] **Newer version of** shows at exactly half shared, by kind and id, and not under it. It lists every book that
      qualifies, starts on **None** and writes nothing then. Chosen, the new book holds `updates`, the older of each
      shared entry is replaced and the rest stay. A change of **Kind** or **Recognized by** that ends it goes back to
      **None** and says so. A chosen book deleted before the press writes nothing. A book that leads to the new id is
      not offered. An update shows no menu and keeps `updates`.
- [x] On a fit, a place not in `keys` is named as new and left out, one under an old key too, even where its name
      matches. One in `keys` and not in `fields` stays out and is not named as new. Given a place, a new one is
      written. Left out, it is not new at the next update.
- [x] After an import: a new game in a new folder names the folder, one in a folder that was there names the two files,
      and any other names the book's file. A new kind named as one that is there is refused at its field.
- [x] An update keeps `modifiers`, `replaces`, fields it does not fill and unknown keys, drops a value the file
      dropped, and counts new, changed and gone as they are.
- [x] `2.50`, `1.0` and twenty digits keep their characters, from the source and from the book.
- [x] A file wrapped round its names is read alike through three updates, after it gained a `label` or more keys beside
      the wrapper. **Where the name is beside a nested object, that object is read by Q2 like any other**, so one with
      a text or a name of its own becomes one field. Through the same three updates its ids stay, and each change is
      counted and written.
- [x] Updated anyway: with the name under another key, what changed in the object beside it is written, no entry is
      added and `fields` stays as it was. With `fields` called `data`, the page says what is gone and what is new, and
      the values stay.
- [x] A `cost` that is an object in some records, in all of them, or inside a wrapper, and then a text in one: the
      page says so before the press, and every entry keeps its two values. A record that is no object where its
      wrapper was has no name, and its entry stays.
- [x] With **Name** unset, its options include the texts in the one object of each record. The rows are called by
      what is chosen, and a row placed under another name takes no field from these.
- [x] The fingerprint matches after an import and after reformatting, and not after a save, a delete, a kind or
      an entry added by `compendium-writer.ts`. It matches again after **Undo** and **Put back**. The writer's
      own tests are unchanged.
- [x] **A changed book stays changed.** Mark a book, write an entry in it, and update with the switch off. With
      the mark taken away, two more updates each still ask, and the entry is there after both. **Undo** of the
      first gives back the old bytes, still changed. An unchanged book updated is unchanged, and a save in it is
      noticed.
- [x] The switch starts off, whatever the book and the file. Page 1, page 2, then page 1 again keeps both.
- [x] The warning says that deleted entries come back only for a changed book with new entries. The sentence about
      `system.json` shows after a second import that adds nothing to it, and never in a game that is not the user's.
- [x] A book with no `import` key, a broken one, or the same id is never written, whatever is pressed.
- [x] A match does not fit a file whose list moved, whose old keys are gone, or whose matched place is empty.
      **Book** then starts on **New book**. Two files laid out alike with other entries: the same.
- [x] An unmarked, unchanged book is updated with no dialog. A marked or a changed one asks, **Cancel** writes
      nothing, and the mark stays after **Update**.
- [x] Kinds: into `system.json` for the user's game, byte for byte otherwise, and into the book for any other,
      a field another book declares included. Nothing there is changed. A new game is marked, and its book is
      not.
- [x] The book is written after `system.json`. With the second write failing the page keeps all and says
      what was written, and pressing again finishes with nothing twice.
- [x] A book or `system.json` that changes between the page and the press writes nothing and says so.
- [x] **Undo** gives the file back byte for byte, and refuses where it changed since. How long it works is said beside
      it and is part of its description, and goes with it. After a first import neither is there.
- [x] **Book**, **Game** and **Kind** are each absent with one option, and their name boxes are labeled in full and
      described by nothing hidden. A game that appears on disk brings **Game**, and an imported book **Book**, with
      the caret of whoever types a name where it was. A menu that goes under the focus leaves it on the title. A chosen
      kind that is gone, with no other there, gives a new one to name.
- [x] The line above the rows is there once with them, and not before a list is chosen or after the import.
- [x] Two files with other ids for the same entries: no **Newer version of**, and with the name under **Recognized by**
      in both it offers the first book. An edition with the same ids and layout opens on **Update**, and **New book**
      then offers it too.
- [x] `imported/` is used in any case, a taken path gets `-2` in any case, and **Make my version** leads on an
      imported entry.
- [x] `__proto__`, `constructor`, a path as a name and a list a million deep are written safely or refused.
- [x] No request is made: nothing in the new modules names `requestUrl`, `fetch` or `XMLHttpRequest`.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass.

### Held by the harness

Light and dark, at 1200 and at 380:

- [x] `compendium-import-start`, before a file. `compendium-import-new`, a first import in a new game,
      with none of the three menus.
- [x] `compendium-import-lists`, several lists and none chosen. `compendium-import-refused`, no list.
- [x] `compendium-import-update`, counts, the switch with names, and the warning of a changed book with new entries.
- [x] `compendium-import-name`, a list whose name is to be chosen. `compendium-import-differs`, a match
      that does not fit. `compendium-import-unfit`, a row with values that do not, and one that says why it is on
      **Leave out**. `compendium-import-missing`, pressed with no name for the game and none chosen in the file.
      `compendium-import-ask`, what is asked before a changed book is updated.
- [x] `compendium-import-edition`, **Newer version of** showing, on **None**, with its sentence, and all three
      menus.
      `compendium-import-new-fields`, an update with fields the file gained.
- [x] `compendium-import-done`, after an import that made a game, with the folder to delete,
      `compendium-import-updated`, after an update, with **Undo** and how long it works, and `compendium-editor-game` with an imported book's row.
- [x] **Import** fits beside **New game** at 380, no text is clipped, nothing scrolls sideways, and every
      earlier shot is unchanged but for that button. `-phone-large`, at text half as large again, of an update, of a first
      import and of the page after an update.

### Held by `npm run vault:check -- compendium-import`, with the owner's word

- [x] Import the fixture's file into a new game, pick one entry on a sheet, and update from the second file. The
      record keeps its tie, and the note and layout are byte-identical but for the pick.
- [x] Mark the book, give an entry a modifier in the editor, and update. It asks, and the modifier is there.
- [x] Take the mark away by hand from the settings, as another device would have it, and update twice. Both ask.
- [x] **Undo** gives the book's hash back.
- [x] Import the second edition as a new book with **Newer version of** set to the first. The picker shows each shared
      entry once, from the newer book, and the older one behind **Show replaced entries**.

### Checked by the owner

- [ ] On a real iPhone and a real Android phone: **Choose a file** opens the picker, a `.json` file can be
      chosen, and the import works. This is the one thing nothing else here can show.
- [ ] On a phone: import a file of your own choosing with no help, and say where you stopped to think.

### The vault fixture

Built by a script in `vault-check/`, invented, never over a file that is there. Source files, in a folder
outside the compendium folder:

| File | Holds |
| --- | --- |
| `emberfall-spells.json` | A byte order mark, then a root list of 12: `index`, `name`, `level`, `school` with a name, `text` as paragraphs, `price` with a `2.50`, `ritual` that is text once, `url` |
| `emberfall-spells-2.json` | The same with one entry's `name` changed, one new, one gone, two others changed, and a new key `mishap` in some |
| `emberfall-second-edition.json` | The same ids, with `description` as one text in place of `text` |
| `emberfall-all.json` | Three lists of different kinds |
| `emberfall-tree.json` | Entries in dictionaries two to eight deep, and `authors` |

Beside them, in their usual folders, a character and its layout, both called "Import workshop", whose spells
are picked from the game the check makes, `import-workshop`.

**What to press:** **Import**, choose the first, name the game "Import workshop", **Import 12 entries**. Then
**Update from a file** on its book with the second: 1 new, 3 changed, 1 not in this file, and
Mishap named as new. With the third it says the file is laid out differently, and **Newer version of** offers the
first book, with 12 of 12 shared, since the update kept the entry that was gone. The fifth is refused.

### The headings and the fold

**[D]** From the run in `docs/features/compendium-editor-layout.md`, **More, one line per cell, and smaller items**. The design is
in **The page**. That document has the run's other parts and what it leaves out.

**The owner decided on 2026-12-31:** the headings are under **Name** and **Recognized by**, with none below 560px, and
**Recognized by** is open only when it warns. It asks most people nothing, and it stands second on a page they read from the
top. *Against:* a wrong guess is easier to miss, and a later update cannot change it. It never needs a choice, since it falls
back to the name. It warns only of ids that are only numbers, and those are never guessed. So it is closed in nearly every
import, and the closed line has to say what was guessed. **The case where a guess is wrong** is two editions with different ids
for the same entries: there the user has to choose the name, and the guide says so.

Held by tests, in `compendium-import-page.test.ts`:

- [x] The three headings are after **Name** and **Recognized by** and before the first row of the file, once. They are not there
      with no such row in sight, before a list is chosen, or after the import.
- [x] **Recognized by** is closed for ids by a key and by the name, and its line names which. On an update it says `as last
      time`. It is open for ids that are only numbers, in a first import and in an update.
- [x] A choice in its menu keeps it open with focus on the menu. Another file closes it.
- [x] Every shipped case about **Recognized by**, what an import writes and what an update writes passes with the same bytes. The
      cases that read its row find it in the fold.

Held by `npm run vault:check -- compendium-import`, with the owner's word:

- [x] Pictures of the rows with the fold closed and open, on desktop and phone. On desktop each heading starts level with its
      column to within 1px, and **Previous** and **Next**, which the closed picture shows, are 8px apart. On a phone there are no
      headings and nothing scrolls sideways.
- [x] A list whose ids are only numbers, imported by those, and then updated: **Recognized by** is open from the start with its
      warning, and is pictured.

`docs/UI.md` §9 and the guide change as that document says.

## Docs edits `/land-it` writes

**SPEC §3.4**, the first paragraph from "The plugin writes a compendium file only when" to its end. The clause that a
new import clears a mark left from an earlier book of its id was approved by the owner on 2026-12-27:

> The plugin writes a compendium file in two cases only. **One is an explicit save or delete in the compendium editor** (`docs/features/compendium-entry-editor.md`): of a game, a kind with its fields, or an entry, or to put back one deleted there. An entry is saved only in a book that is the user's own. Any other book is read: changing one of its entries saves the user's version in their own book, with `replaces` naming the original. A save changes that one thing and leaves the rest of the file byte for byte, and it keeps whatever that thing holds that the editor does not show, such as undeclared fields and unknown keys. `system.json` is written under the same rules.
>
> **The other is an import** (`docs/features/compendium-import.md`), which turns a JSON file the user chose into a book, when they select **Import** or **Update**, or undoes an update. It writes a new book, or one an earlier import made, which its file says under `import`, and never any other. A new book that shares at least half of its entries with another may be said to be a newer version of it, which writes `updates`. An imported book is not marked as the user's own, and a mark left from an earlier book of its id is cleared. An update replaces the names and the fields it fills and keeps the rest of each entry, modifiers included. It first says how many entries are new, changed and missing, and it asks where the book is marked as the user's or was ever changed after its import, which is read from the file. It removes an entry the new file lacks only when the user says so.
>
> A book may also declare kinds, which add to the game's. **A kind or field added to a game that is not the user's own goes into a book:** the user's own where they add it in the editor, and the imported one where an import does. In the user's own game an import adds it to `system.json`. An import only adds kinds and fields, and never changes one that is there.

In the paragraph after it, "If the file changed since it was read, the save is made" keeps its words, and "no save or
delete here changes a character or a layout" becomes "no save, delete or import here changes a character or a layout".

**SPEC §11**, Bundled rules content: "and write the content they type there" becomes "and write the content they type
there or import from a file on their device".

**SPEC §13**, "Whether the plugin may download a compendium when the user asks for one". "Open." goes, its last
sentence goes, and it gains:

> Resolved: **no, for 0.15.0** (`docs/features/compendium-import.md`). The plugin reads files that are already on the device and downloads nothing, so the README's promise stands. Getting the file is the user's step, and importing it is made easy instead. A download can be added later without changing a file or a note.

**SPEC §13**, a new entry:

> - **Whether an imported book is the user's own.** **For:** the user made it with one press, and would expect to edit it. **Against:** a second import replaces what it holds, so an edit made in it is lost, and that is the reason a book is not theirs unless they say so.
>
>   Resolved: **no, it stays unmarked** (`docs/features/compendium-import.md`, §3.4). Changing an entry goes through the user's own version, which an import never reaches. They may still mark the book, and an update then asks first. The mark may not reach another device, so the file itself says that it is an import and whether it was changed after: it holds the match, and a fingerprint of what the import left, which is not renewed once it stopped matching. A file without that is never overwritten. The import never asks whose the book is.

**README, Privacy.** A bullet after **The compendium folder**:

> - **A JSON file you choose**, when you import one into a compendium. It can be outside your vault. It is read on your device and sent nowhere, and only the entries you import are written, with the file's name and how its fields matched.

"It writes to the compendium folder only when you save or delete a game, a kind or an entry in the compendium
editor, or put back one you deleted there." becomes:

> It writes to the compendium folder only when you save or delete a game, a kind or an entry in the compendium editor, put back one you deleted there, or import a file.

**Other files:**

- `docs/features/compendium.md`: `import` under **The rules of the format**, and that an import
  can write `updates`. `compendium-entry-editor.md`: a pointer here from Q1's "For run 3".
- `docs/PATTERNS.md` §2: the new modules, and `compendium-writer.ts` no longer writes only on a save or delete.
  The headers of `compendiums.ts` and `compendium-writer.ts` say the same thing and change with it.
- `docs/UI.md` §9: the match row.
- `site/guide/compendium.md`: **Import a file** after **Start a game**: where files come from is the user's to
  find, what kind of file works, update it later, import a newer edition (the older one first, and what to do where
  the ids differ or the page opens on an update), change an entry,
  take an import back, and what to send a friend.
- `docs/BACKLOG.md`: five rows under **UI** and **Patterns**, from the land stop.

## Commit boundaries

1. `feat: Read a JSON file's lists and fields for an import`. The pure modules, with their tests.
2. `feat: Write an imported book and update it`. The `import` key and `compendium-import-writer.ts`.
3. `feat: Import a file in the compendium editor`. The page, its row, the ways in, styles and harness views.
4. `test: Check an import in the vault`. The fixture and the checks.
5. `docs: Record the compendium import`. This document, the guide, and the rows in `docs/BACKLOG.md`.

## Deliberately not doing

- **Formats other than JSON, a download, and any SRD content**, by the brief.
- **Several files at once, several kinds in one book, and one file for each entry** (Q9).
- **Entries in dictionaries, or a kind taken from each entry** (Q1). **Pointing at a list that was not found.**
- **Cleaning markup** (Q8). **Splitting `150 feet` into a number and a unit.**
- **Renaming a new field on the page.** In the user's own game the kind's page does it.
- **Choosing filters on the page.**
- **Importing a file that is already a Sheetsmith book.** It says where to put it. On a phone that is awkward,
  and run 4 may want a copy made instead.
- **Carrying a game along with a book for a friend** (O5).
- **Remembering a match apart from its book.** Deleting the book forgets it.
- **Noticing by itself that two editions share names and not ids.** It is in `docs/BACKLOG.md`.
- **Showing what changed in each entry.** The counts are said, and not the differences.

## Not verified

- **The file picker in Obsidian's phone apps**, and whether leaving `accept` out is enough on Android. The
  owner's check settles it. If it is not, pasting text is the way round.
- **That `vault.create` and `vault.process` write a large file whole or not at all** when the app dies in
  between. If one is cut short, the file is not valid JSON, is named among the problems, and is no import any
  more, so it has to be deleted by hand.
- **Speed and memory on a phone.** Only this computer was measured.
- **That the example and the rows are clear to somebody who has never seen JSON.** Only a person can say.
