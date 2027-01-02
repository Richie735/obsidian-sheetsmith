# Pick from a compendium

A compendium is a folder of spells, feats or items for the game you play, written once and kept in your vault. A Record set on a sheet can then offer them: the player searches, chooses, and each choice becomes a record of the character's.

Sheetsmith ships no compendium. You write the entries yourself, or use files you were given, and you decide what goes in. Everything on this page comes from an invented game called Emberfall.

**A picked record is a copy.** It belongs to the character from then on. Rename it, rewrite it or delete it like one typed by hand. Changing the compendium later, or deleting it, changes no character.

## Start a game

Run **Open compendium editor** from the command palette. It opens in a tab of its own, on a phone too. Once you have several games, it opens the one you used last.

1. Select **New game** and give it a name. Under the name is the file it will be saved in, such as `Emberfall/system.sheetbook`. Select **Save**.
2. Select **Add kind**. A kind is one sort of thing the game has, such as a spell or an item. Name it for one of them: Spell, not Spells.
3. Select **Add field** for each thing an entry of that kind says, such as its level or its range. The name is always there, so it needs no field.
4. Select **Save**. Then select **Write the first spell**, or add the next kind.
5. If entries of your game change numbers on a sheet, such as a ward that adds 2 to armor, select **Variables**, above the kinds, and list those numbers. [List the game's variables](#list-the-game-s-variables) says how. You can also do this later.

Once you have a game, **New game** and **Import** are under the three dots beside the game's name.

Each field has three parts:

- **Field name** is what a reader sees.
- **Holds** is **Text**, **Number**, **Yes or no**, **List** (several short texts) or **Long text** (markdown of any length, links included).
- **Show as a column and filter** gives the field a column in the editor's table of entries, and a button of checkboxes over that table and when someone picks from the compendium. The first three such fields, leaving out the one the list is grouped by, also have a column in the list a player picks from.

### Find your way around

The game is at the top. Under it is **Variables**, with how many the game lists, and then its **Kinds** and its **Books**, each with how many entries it has. **Add kind** is below the kinds, and **Import a book** below the books. Select a kind to see its entries in a table, or a book to see everything in it. On a narrow screen the lists and the table take turns, and the arrow beside the search leads back.

- **Select a heading** to sort by it, and again to turn it round. Where a field has no heading, **Sort by** has it. The line above the table then says what it is sorted by, such as `400 creatures, by Level`.
- **Find an entry** with **Search** and the buttons beside or under it, one for each filter field and one for the book. Each opens a list of checkboxes, and you can tick several: tick 1 and 2 under **Level** to list the entries of both levels. The button then says how many are ticked, **Level (2)**. Rest the mouse on it to read which. **Clear filters** empties the search and the buttons. With more than four buttons, the first three are there and the rest are behind **More**, with **Sort by** where that is needed. **More (2)** says that two of those behind it are set. On a narrow screen the buttons and **Sort by** are behind **Filter**.
- **A value too long for its column is cut**, and ends in `…`. Rest the mouse on it to read all of it, or open the entry.
- **The search and the ticked books stay** while you go through the kinds. Selecting the game's file in the file explorer clears them. A book has a search and buttons of its own.
- **Edit fields**, above the table, opens the kind itself: its name and its fields.
- **Replaced entries are hidden and counted**, such as `4 spells · 3 replaced hidden`. Select **Show** to see them.
- **The three dots beside the game's name** hold **Game settings**, where the game's name is, and what you deleted lately.
- **Unsaved** and **Problems** are there only when there is something to list. Select one to open it.

**A book opens to its own page.** Its name is at the top, with whether it is read-only, the file it was imported from and how many entries it holds. Under that is a tab for each kind it has entries of. A book shows every entry in it. One that something else replaces is there too, and says by what, such as `Replaced by My table`. The number beside a book counts those, and the number beside a kind does not. The left and right arrow keys move along the tabs. An entry you open from a book leads back to the same place in that book. Selecting a book's file in the file explorer opens the same page.

**Select the heading Books** for a table of all of them: their files, how many entries of each kind each holds, what it replaces in other books, and whether you can edit it. Up to six books are listed under the kinds. With more, the heading says how many there are, such as **See all 12**, and the book you have open is always one of the six.

**From the layout editor**, **New game** is beside the **Compendium** menu when you have no game yet, and **Edit compendium** once you have one. **Edit this kind** is beside **Pick from compendium**, on a Record set that names a kind.

### Change a kind later

**A name can change whenever you like.** Entries and layouts refer to a kind and its fields by an id, which the editor makes once from the first name and never changes. It is shown under the name, such as `In files and layouts, range`.

**Removing a field, or changing what it holds, never touches your entries.** Before you save, the page counts the ones it affects, such as `41 entries hold a Casting time. It stays in their files and is no longer shown.` Add the field again under the same name and the values are back. If its id was spelled differently, select it under **Use a field already in the entries**.

## List the game's variables

A variable is a value on a sheet that this game's entries can change or read, such as an armor value or an ability. Listing them gives each a name people know and one spelling for everybody to use, so the editor can tell you when a modifier names something else by mistake. A game works without a list too.

Select **Variables**, above the kinds. If entries use names already, a box at the top has them: select one to list it, or **Add all** for every one. To add your own, select **Add variable**, or **Add several** to type one name a line.

- **Name** is what a reader sees, such as Armor class. You can change it whenever you like.
- **In formulas** is how modifiers spell it, such as `armor_class`. It follows the name until you type your own. Capitals count: `Armor` and `armor` are two variables. For a group of values, write `@` and the group, such as `@saves`.
- **Also called** takes other names for it, one a line. Modifiers can be written by any of these names, and the search on this page finds it by them.
- **Heading** puts variables with the same heading together in the list.

**Once an entry uses a spelling, it cannot change here**, since those entries would no longer mean this variable. The page says how many use it. Renaming or deleting a variable never changes an entry or a character. While entries still use a deleted one, its name is back in the box, unless another file of the game lists it too. Then that one is used instead.

**A name used only in conditions stands apart in the box**, since it may be a field of the record, such as Worn, and not a variable. Leave such a name there.

Each layout says which of its own values a variable is. [Let an entry change a number](#let-an-entry-change-a-number) shows where.

## Import a file

If somebody has already typed up the spells or monsters of your game as a JSON file, the editor can turn it into a book. Finding such a file, and whether you may use it, is up to you. Sheetsmith downloads nothing: it reads the file you choose, on your device, and sends it nowhere.

**What kind of file works.** A `.json` file that is mostly one or more lists of entries, each entry with a name. A file for each entry, or a file that keeps its entries in some other way, is refused with the reason, and nothing is written.

1. Select **Import**, beside **New game**, or run **Import compendium entries from a file** from the command palette. Select **Choose a file**.
2. Where the file holds several lists, choose one under **List**. Each list becomes a book of its own.
3. Check the names of the book, the game and the kind. For a new game, type its name.
4. Look at the example. Each row shows one thing the file says: its name **In the file**, an **Example** of what will be written, and what it **Goes to**, which is one of the kind's fields, a new field, or **Leave out**. A narrow screen has no headings over them. **Next** shows another entry.
5. Select **Import**, which counts the entries, such as **Import 319 entries**.

The page after it says what was left out and why, and beside it are the kinds of the game the entries went into. In a game of your own the new kind and its fields go into the game's own file, `system.sheetbook`. In any other they go into the imported book. **Show the entries** opens the book.

### Change an imported entry

An imported book is read-only, since a newer copy of the file replaces what it holds. Open an entry and select **Edit a copy**, and your copy goes into a book of your own.

### Update it later

When a newer copy of the file comes out, open the book and select **Update from a file**. It uses the same match as last time, and says first how many entries are new, changed and not in the file.

- **What you added to an entry stays**, such as its modifiers. Names, and the fields the import fills, are replaced.
- **Entries the new file does not have are kept**, unless you turn on the switch above their names, such as **Remove the 2 entries that are not in this file**.
- **If the book was changed since the last import**, or you allowed editing it, it asks first.
- **Undo**, on the page after it, puts the book back as it was. It lasts until you leave that page.
- **A field the file has gained** is named and left out. Choose where it goes in its row.

If the new file is laid out differently, the page says so and starts a new book instead. The button beside that, such as **Update Emberfall spells anyway**, updates the old one all the same.

### Import a newer edition

Two editions of the same rules are two books, and an entry in both would show twice. Import the older one first. When you import the newer one into the same kind, **Newer version of** offers the older book. Choose it, and the picker shows the newer of each entry and keeps the older one behind **Show replaced entries**.

- **If the page opens on the older book**, with **Book** on an option such as **Update Emberfall spells**, choose **New book** under **Book** to keep both editions. A newer edition with the same ids and the same layout starts that way.
- **If the two files give the same entry different ids**, such as `old_ember-lash` and `new_ember-lash`, **Newer version of** is not there, and every shared entry shows twice. Open **Recognized by**, the line under the name that says what was chosen, such as **Recognized by index**. Choose the field that holds the name, usually **name**, in both imports. Do this from the first import, because it cannot be changed later.

### Take an import back

Sheetsmith never deletes a file, so the page after an import names what to delete in the file explorer: the book's file, such as `imported/emberfall-spells.sheetbook`, or the game's folder where the import made it. If only the match was wrong, delete nothing. Update the book from the same file and correct the rows.

### Send it to a friend

The book alone is enough where the game is not yours. In a game of your own, the kinds, fields and variables are in `system.sheetbook`, so send that too, or the whole folder. Without it your friend sees no entries, or entries with fields missing.

## Write an entry

1. In the compendium editor, choose the game at the top, and select the kind, such as Spells.
2. Select **New spell**. The button is named for the kind.
3. Fill in the name and whatever fields you want. Only the name is required. A **List** field takes one item a line.
4. Read where it will go at the end of the form, such as `Saves to a new book, Homebrew (homebrew/homebrew.sheetbook)`. **Change** offers your other books, or a name for the new one.
5. Select **Save**. The line under the title then says where the entry went, such as `Saved in homebrew/homebrew.sheetbook`.

The first entry you save makes a book for it, called **Homebrew** unless you name it otherwise. Later entries go into the book you used last.

**From a book's page**, **New spell** saves into that book. The button is named for the open tab. For a kind the book has no entries of yet, select the three dots on its page, and then the kind, such as **New relic**. Both are there only for a book you can edit. For any other, choose **Allow editing** under the three dots first.

**To make a book first**, select the heading **Books**, then **New book**, and give it a name. It is empty at first. Select **New entry** on its page to write the first one.

**From a sheet**, open **From compendium** and select **Write a new spell** under the list. **Open in compendium editor**, in an entry's preview, opens that entry. The sheet's tab stays as it was, and a **Back to** button at the top of the editor, named for the character, returns to it.

**Nothing is written until you save.** Saving changes that one thing in its file and leaves the rest of the file exactly as it was. No save or delete in the editor changes a character or a layout.

## Change an entry that is read-only

A book you were given is read and never changed, so a newer copy of its file can replace it without losing anything of yours. Its entries say **Read-only** under the name, and **Details**, at the end of the page, says why. Open one and choose:

- **Edit a copy** copies the entry into a book of your own, for you to change. The picker then offers yours in place of the original, and **Show replaced entries** brings the original back.
- **Allow editing**, under the three dots beside that, lets you change the book itself. [Allow editing a book or a game](#allow-editing-a-book-or-a-game) says when.

Where your copy differs from the original, the form says what the original says now, such as `Core rules says 10 paces`, with **Use this** to take it. So when a book is corrected, open your copy to see what changed.

## Add to a game that is read-only

A game you were given works the same way. Its `system.sheetbook` is never changed, so a newer copy can replace it, and what you add goes into a book of your own instead.

Its kinds say **Fields are read-only**, since you can still add entries to them. Select the kind, then **Edit fields**, then **Add field**. **Add kind** does the same for a whole new kind. The end of the page says where it will go, such as `Saves to a new book, Homebrew (homebrew/homebrew.sheetbook)`, and **Change** offers another book. You cannot rename, change or remove what came with the game.

**A variable you add goes into a book of yours too.** The **Variables** page says which before you add one, and **Change** offers another.

**Someone you send a book to needs what it uses.** If an entry uses a kind or a field from another book of yours, the form says so: `Vessel is declared in My table. Anyone you send Homebrew to needs My table too.`

## Allow editing a book or a game

You can always edit a game you made in the editor. One whose `system.sheetbook` you wrote by hand is read-only until you select **Allow editing** on any of its kinds or variables, or in **Game settings**. Its name, kinds, fields and variables are then saved in its `system.sheetbook`.

You can always edit a book the editor made for you, too. For one whose file you wrote by hand:

- open one of its entries, select the three dots beside its name, and choose **Allow editing**,
- choose **Allow editing** and the book's name under **Change** when you write a new entry, which offers it for a book in a folder called `homebrew`, or
- open the book, select the three dots on its page, and choose **Allow editing**.

To take it back, choose **Allow editing** again under the three dots on the book's page.

**Allow it only for what you write.** Saving then changes the file, and if someone sends you a newer copy of that file, replacing it loses what you changed.

This is one of Sheetsmith's settings, not part of the file. For a friend you send the file to, it is read-only. Another device of yours can edit it only if both share Sheetsmith's settings. Where they do not, allow it again there.

## Write a modifier

A modifier changes a number on the sheet, such as a ward that adds 2 to armor. First [list the values it can change](#list-the-game-s-variables) under **Variables**, so that every entry spells them the same way. Then select **Add modifier** at the end of the entry's form, and fill in:

- **Changes**: select **Choose a variable** and search for it by any of its names. Names that other modifiers use and nobody listed are there too, marked **Not listed**.
- **How** and **Amount**: **Adds to**, **Sets** or **At least**, and a number or a formula. As you type a formula, it suggests variables by any of their names, and puts in the spelling.
- **Bonus type (optional)** and **Only when (optional)**: leave either empty if there is none.
- **Applies**: **Always** applies as long as the record is there. **While on** applies only while the record is switched on.

**For something that works only while it is worn or active, choose While on**, and not a condition such as `worn` in **Only when**. The layout says which field of the record switches it on.

**If a variable is missing, you can add it without leaving the entry.** Type its name in **Changes**, **Amount** or **Only when**, and select **Add "dex" as a variable** at the end of the list. It is saved at once, in the file the window names. What you typed in the entry stays as it is, still to be saved. To use a name without listing it, select **Use "dex" as typed** in **Changes**. That is also how one modifier changes several groups: type `@saves, @skills`.

In a game that lists its variables, a name that is not one of them gets a hint, and you can still save it.

Select **Done** when the modifier is finished. It then reads as a sentence, such as "Adds 2 to Armor (ward)", with **Edit** and **Remove** beside it. One that is unfinished or wrong has no **Done** and stays open.

While it is open, a line at its foot shows the modifier as the file holds it, such as `armor += 2 as ward`. What a layout needs for modifiers to work is under [Let an entry change a number](#let-an-entry-change-a-number).

## Delete something, and take it back

**Delete** is at the foot of an entry in a book of yours, and of a kind or a variable you can change. It does not ask. Select **Undo** in the notice to put it back.

**Deleting a kind keeps its entries.** They stay in their files and are no longer listed. The line beside **Delete** counts them.

Later, select the three dots beside the game's name, and then **Deleted lately**. It holds the last 20 things you deleted on this device, each with **Put back**. A character who picked an entry keeps it either way.

To delete a whole book or game, find its file or folder in Obsidian's file explorer, open its menu and select **Delete**. A character who picked from it keeps every record.

## Keep a backup

Before a big change, copy the book's file, or the game's whole folder, in the file explorer: open its menu and select **Make a copy**, or **Duplicate** on a Mac.

**The copy is not used while the original is there.** Everything you change or add goes into the original, and the copy stays as it was. **Problems** in the compendium editor names it, so you know it is there.

To go back to the copy, delete the original. The copy is used from then on. Obsidian names a copy by adding a number, such as `my-table 1.sheetbook`, and Sheetsmith recognizes it by that, so keep that name and leave it in the same folder. Once the copy is the one you use, take the number off its name, so that it is not taken for a copy of your next backup.

For the same reason, a second part of a book cannot have a name that ends in a space and a number. `my-table 2.sheetbook` is taken for a copy of `my-table.sheetbook` and left out. Call it `my-table-2.sheetbook`, and both are read.

Keep the original's name too while the copy is there. Under another name, its copy is told only by the entries the two still share. In a small book, or after you delete many entries, that may not be enough, and an entry you deleted can come back from the copy.

For a game's folder, Sheetsmith takes the one named for the game as the original, such as `Emberfall`. It gives a new game's folder that name, and the copy can have any other, such as `Backup`. If you made the original's folder yourself, or renamed the folder or the game, the copy may be used instead. Then move the copy out of the compendium folder. **Problems** says which folder is used and which is left out. When you go back to a copy, give its folder the original's name.

## Leave without saving

What you typed is kept when you open something else, close the tab or close Obsidian. It is listed under **Unsaved**, below the books, whatever you are looking at. Select it to go on, then **Save**, or select **Discard** to drop it. A new game that is not saved is in the menu of games.

Unsaved text and what you deleted stay on this device. They are never synced, and clearing Obsidian's data removes them.

If the same entry, kind or variable changed in its file while you had unsaved text in it, the form shows what the file says now and asks which to keep. **Save my changes** writes what you typed and keeps the rest as the file has it. **Discard my changes** drops what you typed, and **Undo** in the notice brings it back.

## Use it in a layout

A new kind's page has a button for this, **Use it in a layout**. It opens the layout editor and changes nothing.

In the layout editor, open the layout's own settings, the top row of the tree, and choose the game under **Compendium**. Then select a Record set and fill in three things:

1. **Pick from compendium**: the kind this list offers, such as Spell. The list gains a **From compendium** button. Choosing a kind also fills each empty **Filled from** where the kind has a field of the same name that fits, and never changes one that is set. A line under the menu lists what was not matched, such as `Not filled: Prepared. Spell also has Paths, which no field here takes.` There is no line once nothing is left over. An entry's value that **Text of a picked record** names is not left over.
2. **Filled from**, on each field: which of the entry's fields fills it. Set the ones that were not matched, or leave them blank. A field you add later is not filled by itself, and the line under the menu says when it can be. A line under this menu shows a real entry where its value reads differently, such as `Ember lash: 0 becomes Spark.` Check that line on a **Level** field, since a list of names that starts one too high or too low puts every spell on the wrong level.
3. **Text of a picked record**: the markdown under the fields. A name in braces is replaced by the entry's value, so `{text}` is the entry's text. A line whose value is missing is left out.

## Pick

Select **From compendium** at the foot of the list. Tick what you want, then select **Add**, which counts what you chose, such as **Add 3 spells**. Select a row to read the record as it will be written.

**Find an entry** with **Search**, which reads names, and with the buttons under it. Each button opens a list of checkboxes, and you can tick several: **Level: 1st, 2nd** lists the spells of both levels. The count beside them, such as **104 of 320**, says how many are left, and **Clear** empties the search and the buttons. On a phone the buttons are behind **Filter**.

**The list is in the order of your sheet.** Where the Record set has a **Group by** that the compendium fills, the entries are under the same headings the records will be, such as **1st** and **2nd**. On the sheet, each of those headings has a **+** that opens the list with that level already ticked. **Other** has none.

**Check what you chose** with **Review**, at the foot of the window. It lists those alone, whatever you have searched for since, and **Show all** goes back.

- An entry already in the list says **On the sheet**. You can still add it again, for something a character may take more than once. Ticking it changes the label to **Adds another**, and the foot of the window counts it: **2 chosen, 1 already on the sheet**.
- **Same name on the sheet** means a record you typed by hand has that entry's name. It is only a hint: the record stays as you wrote it, and adding the entry makes a second one. On a phone it reads **Same name**.
- A warning on a row says what that entry would lose or change here, such as **Range left blank**. Where there is more than one thing, it counts the rest: **Cost left blank and 1 more**. Select the row to read them all.
- A line above the list says what is set up wrongly for the whole list, such as a field that takes a number while most of the entries hold text. **Open layout editor** goes to that list, where you put it right.
- An opened row says each modifier in words, such as **While active: adds 3 to Armor class (ward)**. **Also in the compendium** lists what the entry says that no field of your list takes.
- An opened record ends with a line saying where it came from. Select it to open that entry in the compendium editor, and **Back to**, at the top there, to return to the record. A line whose entry is no longer in the compendium is only text. In the note that is the `Compendium entry` line in the record's block. Delete the line and the record keeps everything else.

## Let an entry change a number

An entry's modifiers add to the values on the sheet, written as they are in a modifier field: `armor += 2 as ward`. In the file they are the entry's `modifiers`, and **`applies`** says when:

- **`"always"`** applies as long as the record is there.
- **`"while on"`** applies only while the record is switched on. Tick **Turns picked modifiers on** on one **Yes or no** field of the list, such as Active. Turning that field on for a record turns its picked modifiers on.

The list needs a **Modifier** field to hold them. Without one, or without a field that turns picked modifiers on where a modifier needs it, the modifier is left out and the picker says so. It is never applied all the time instead.

A modifier is also left out if any part of it names something the sheet does not have, or reads the value it changes, even in a part that is not used today.

**Match the names.** A compendium says `armor`, and your layout may call it `armor_class`. Under **Compendium** in the layout's settings, **Names** takes one line for each. On the left is the spelling the game's **Variables** page shows under **In formulas**, and on the right your layout's own name:

```
armor = armor_class
might = abilities.MIG
```

**You can rename the field that turns picked modifiers on.** Use only letters, digits and underscores, and the new name is carried into the modifiers of every character on the layout. Removing the field, or making it text, stops those modifiers. Each value they changed then shows its own number and a mark that says why. Some other changes of type alter what counts as on. The layout editor asks before it removes this field or changes its type.

## Write the files by hand

The editor writes the same files you can write yourself. Use whichever suits you: the editor shows a change made in a text editor without being reopened.

### Make the folder

Each game is one folder inside `Sheetsmith compendiums`. To keep them somewhere else, change **Settings → Sheetsmith → Compendium folder**.

```
Sheetsmith compendiums/
  Emberfall/
    system.sheetbook
    core-rules.sheetbook
    homebrew/
      my-table.sheetbook
```

`system.sheetbook` describes the game. Every other `.sheetbook` file under the folder, at any depth, holds entries of one book. The files are plain text and hold JSON, so write them in any text or code editor. A code editor may not treat `.sheetbook` as JSON until you tell it to. Set that in the editor, or write the file as `.json` and run **Convert JSON compendium files** afterwards.

**A file may end in `.json` instead**, `system.json` included. Sheetsmith reads both endings, in one game too, and saves each file under the ending it has.

**Files ending in `.sheetbook` show in the file explorer.** Select one to open it in the compendium editor. A `.json` file is read the same, but it stays hidden, and you open it from the compendium editor. Run **Convert JSON compendium files** to rename yours. To only see them in the file explorer, turn on **Settings → Files and links → Show all file types**. Older versions of Obsidian call it **Detect all file extensions**.

**Two files with one name are never mixed.** If `core-rules.json` and `core-rules.sheetbook` are in the same folder, the `.sheetbook` file is used and the other is left out, whichever is newer. The list of problems names the one left out. Delete the one you do not want, or rename it if it is a different book.

### Describe the game

`system.sheetbook` names the game and the kinds of thing it has. Each kind lists the fields its entries fill.

```json
{
	"system": { "id": "emberfall", "name": "Emberfall" },
	"kinds": [
		{
			"id": "spell",
			"name": "Spell",
			"fields": [
				{ "id": "level", "name": "Level", "type": "number", "filter": true },
				{ "id": "casting", "name": "Casting time", "type": "text", "filter": true },
				{ "id": "range", "name": "Range", "type": "text" },
				{ "id": "paths", "name": "Paths", "type": "list", "filter": true },
				{ "id": "text", "name": "Text", "type": "prose" }
			]
		}
	],
	"variables": [
		{ "id": "armor", "name": "Armor", "also": ["AC"], "heading": "Defense" },
		{ "id": "might", "name": "Might" }
	]
}
```

- **`id`** is the name the files and the layout use for it. Choose it once and keep it: the ids are what a character remembers. **`name`** is what a reader sees, and you can change it whenever you like.
- **`type`** is one of `text`, `number`, `toggle` (`true` or `false`), `list` (several short texts) and `prose` (markdown of any length, links included).
- **`"filter": true`** gives the field a button of checkboxes in the picker, and a column in the editor's table. The first three, in the order the file has them and leaving out the one the list is grouped by, also have a column in the picker.

- **`variables`** lists the values that modifiers change or read. Here **`id`** is the spelling in a formula, capitals included, and may be a group such as `@saves`. **`also`** and **`heading`** are optional, and so is the whole list.

### A book and its entries

A book has an id and a name of its own, then its entries. Each entry has an id, its kind, a name and its fields.

```json
{
	"book": { "id": "core-rules", "name": "Core rules" },
	"entries": [
		{
			"id": "ember-lash",
			"kind": "spell",
			"name": "Ember lash",
			"fields": {
				"level": 0,
				"casting": "1 action",
				"range": "Near",
				"paths": ["Ash"],
				"text": "A whip of sparks strikes one foe you can see."
			}
		},
		{
			"id": "lantern-ward",
			"kind": "spell",
			"name": "Lantern ward",
			"fields": {
				"level": 1,
				"casting": "1 action",
				"range": "Self",
				"paths": ["Ash", "Tide"],
				"text": "A pane of warm light hangs between you and harm."
			},
			"modifiers": [{ "change": "armor += 2 as ward", "applies": "while on" }]
		}
	]
}
```

Leave out any field an entry has nothing for. A book may be split over several files, as long as each names the same book `id`.

**A mistake costs only itself.** A file that cannot be read is left out, a wrong value is left blank, and the rest is offered as usual. The picker names each problem, with the file it is in. The layout editor names a folder it cannot use as a compendium, and why.

**An entry's text is made safer before you see it.** Code blocks are shown as plain code and do not run. Pictures, videos and pages from the web become links, and load only if you open them. An embed that is neither from the web nor in your vault is shown as text. Pictures in your vault still show, apart from a few whose description holds a link to a note, or a mark such as a backtick or `<`, which become links. Templater commands do not run. In a formula, put a space after `<`, as in `$a < b$`, or the formula shows an error. The preview says what was changed, and a character gets exactly what the preview shows. The compendium's own file is never changed.

**This is not full protection, so still prefer files from people you trust.** Some things are left as they are:

- **Inline code**, unless it holds a web picture or something else named above, so a dice plugin can still use it. Only Dataview's inline queries and inline JavaScript, which start with `=` and `$=`, are stopped. If you changed either prefix in Dataview's settings, yours is not stopped.
- **Links stay as written.** Pressing one can open a website or another app, or make another plugin act, so look at where a link goes before you press it.
- **A picture you typed yourself by name**, such as `![map]`, with its address elsewhere in the note. A picked entry can give that name an address on the web, and the picture loads from there when you open the note as Markdown.
- **Ordinary text and links that another plugin acts on by itself**, such as a plugin that fetches an icon for each link.
- **What you type on a sheet yourself**, and anything picked before this version.

### Homebrew

Homebrew is a book like any other. Give it a file of its own, so it stays apart from the books you were given. For one in a folder called `homebrew`, which may be your own, **Details** on an entry's page says to allow editing if it is.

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
	"entries": [
		{
			"id": "slow-ember-lash",
			"kind": "spell",
			"name": "Ember lash, the slow way",
			"replaces": "core-rules/ember-lash",
			"fields": {
				"level": 0,
				"casting": "1 minute",
				"range": "Far",
				"paths": ["Ash"],
				"text": "A whip of sparks waits in the dark until someone walks by."
			}
		}
	]
}
```

**`replaces` puts your entry in place of another**, named by its book's id and its own. The picker then offers yours, and **Show replaced entries** brings the old one back. Leave the line out to offer both.

**`kinds` adds to the game.** It sits beside `entries` and is spelled as in `system.sheetbook`. A kind the game already has gains the fields you list, so here every spell can have a **Mishap**. Any other is a new kind, such as **Vessel**. Leave `kinds` out if your book adds none.

**`variables` may be in a book too**, spelled the same way. Where two files list one spelling, the first is used: the game's own, and then the books in the order of their paths.

Where two files list the same field, the game's own is used, or else the one in the first file by path.

**A revised book replaces the old one entry by entry.** Write `"updates": "core-rules"` beside the revised book's name, and each of its entries replaces the one with the same id. Where an entry's id changed, use `replaces`.

A character who already has the old entry keeps it as it is. The picker marks the new one **On the sheet as Ember lash**, so you can see what it would take the place of.

## Sync it to your other devices

Obsidian Sync may leave compendium files behind until you say otherwise. Turn on **Settings → Sync → Sync all other types** on every device. Without the files, a character still opens and keeps everything it picked. Only **From compendium** has nothing to offer.
