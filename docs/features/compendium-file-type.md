# Compendium file type

Status: shipped (the full design, not the smallest version, approved by the owner, with **Q7** added)
Board card: Compendium files show in Obsidian's file explorer by default, and selecting one opens it in
the compendium editor. Needed before the SRD work and before 0.15.0 is released.

## Model question

**Which extension a compendium file has.** `docs/features/compendium.md` Q4 chose `.json` while no editor
existed. The owner has replaced that: **`.sheetbook`, holding the same JSON.** `.json` files are still read and
are saved in place. Registering `.json`, and turning on **Show all file types** for the user, are refused.
SPEC §13 has the entry. The component contract, formulas, notes and layouts are untouched.

**Is `.sheetbook` free?** No Obsidian plugin was found using it. Searched on 2026-12-27:

- The 12,276 entries of `community-plugins.json`: none has the word. That file does not list extensions.
- GitHub code search: `registerExtensions` with `sheetbook`, no result. `"sheetbook" obsidian`, 11 results. The one
  plugin among them (`forma-new`) uses the word as a type name and registers `docx` and `epub`.
- **Not covered:** private code, code GitHub does not index, and a name put together at run time. A clash is
  survivable (**Q5**).
- **Outside Obsidian the name is used.** Soulver, a calculator for Mac, iPhone and iPad, has `.sheetbook` files, so
  with it installed, macOS may offer Soulver for ours in Finder. The owner kept the name.

## What it does

Every compendium file Sheetsmith makes ends in `.sheetbook`, so it is in the file explorer, and selecting it opens
its game or its book. A command renames older `.json` files. Both endings work side by side in one game.

## Smallest version

Register `.sheetbook`, write new files with it, read both endings, and apply the two-files rule (**Q1**), which is
what keeps files safe. Selecting any file opens its game's page. It gives up opening on the book, a page that says
why a file cannot be used, protection for an import in progress, and the convert command, so existing `.json` files
stay hidden until renamed by hand outside Obsidian.

## Design

### Q1. Two files, one name

**A name** is a file's path without its ending, compared in any letter case (`tieKey`). So `Core-Rules.json` and
`core-rules.sheetbook` in one folder share a name, and `homebrew/core-rules.json` does not.

- **`.sheetbook` wins, whatever either file holds.** A broken `.sheetbook` still wins over a `.json` that reads.
  Falling back would save into the older file, and that work would vanish once the other was fixed.
- **The `.json` is left out**: not read, not written, and named in the problems list of the editor and the picker.
- **The same rule covers the game's own file**, `system.sheetbook` over `system.json`. Where only the letter case
  differs (`System.json`, `system.json`), the first by path is used and the other is left out.
- **Files of one book under different names are not this case.** A book may be in several files, so they are read
  together, unless one is a copy of another (**Q7**).

**One resolver, and every read and write goes through it.** It takes a path inside a game's folder and answers with
the file used for that name, under whichever ending. Without it there is a real fault: `CompendiumWriter.find` opens a
draft's remembered path first, so a draft from `core-rules.json` would be saved into that file after
`core-rules.sheetbook` had replaced it.

| Case | What happens |
| --- | --- |
| Unsaved text from `core-rules.json`, and `core-rules.sheetbook` arrives | The text is held against the new file. If the entry differs there, the form asks which to keep, as for any changed file. If it is not there, the form says it is gone and offers to save it again, into the new file |
| The new file is another book | The text stays under **Not saved**. Saving it again makes its own book's file under a free name |
| An update from a file is being filled in | The page works its plan out again, from the file now used. If that was not made by an import, it is refused, as today |
| **Undo** after an update, and the updated file is now left out | Refused, and nothing is written. Undo writes through a file it holds and skips the resolver, so `replace` checks it as well |
| A file arrives between deciding and writing | `replace` asks again inside `vault.process`, and the change is decided afresh |
| A new file of either ending arrives at a game's own file, or at a book that adds kinds | The kinds count as changed (`holdsKinds`), so no save is decided on the old ones |

**A new file is never made where either ending has the name.** `taken`, `newFile`, `againAt`, `newBook`, `booksIn` and
`folderFor` ask about both, and `create` asks again just before `vault.create`. **Put back** makes a missing book again
at its old name with the new ending: `homebrew/my-table.json` comes back as `homebrew/my-table.sheetbook`.

### Q2. Selecting a file

**The first two rows of the table below are replaced** by `docs/features/compendium-editor-layout.md` (**Ways in,
and what each lands on**): the game's own file shows its first kind, and a book's file opens the book's own page, on its
first tab. A book with no entries opens there too, and its page says so.

**How Obsidian does it**, read in the code of 1.16.2 (`openFile` and `recordHistory` are the same in 1.15.0; 1.9.0,
our minimum, was not read):

- `WorkspaceLeaf.openFile` looks up the view type by extension and calls `setViewState({ type, state: { file: path } })`.
  A tab already showing that type keeps its view and gets `setState({ file })`. Any other tab closes its view first.
  So the path arrives in `setState`, whatever class the view is. Links and the Quick Switcher end in the same call.
- **A click uses the active tab if it allows navigation and is not pinned.** If not, it uses the last used visible tab
  that does, or a new one. Cmd/Ctrl-click and middle-click open a new tab.
- An `ItemView` has `navigation` off. A tab taken over by such a view records no history, so Back would not return to
  the note that was there.

**So the editor turns `navigation` on, except while its tab holds an import.** An import's file cannot be read again
without choosing it again, and its **Undo** lasts only while its page is open. During one, a click opens elsewhere.

- **The open editor is reused when it is the active tab.** If a note is active, the file opens over the note, as any
  file does, and Back returns to the note. A second editor tab is fine: both share one store of unsaved text.
  Obsidian has already closed the note's view when the editor hears of the file, so sending the file to another
  editor tab would not bring the note back.
- **New cost:** a note selected while the editor is active opens over the editor, as over a layout. Back returns,
  and pinning the tab prevents it.
- `setState` sets `result.history`, so Back also works between two files opened in one tab. The tab's saved state is
  `game`, `shown`, `back`, and now the list's `kind` and `book`. It holds no `file`, so a restart restores the page.
- The page takes focus only when Obsidian asks (`setEphemeralState({ focus })`), so walking the explorer with the arrow
  keys is not interrupted.

| Selected | Opens |
| --- | --- |
| A game's own file | That game's page |
| A book's file | Its game, with the list filtered to that book and to the first kind it has entries of. A book with no entries opens the game's page |
| A file that cannot be read | A page titled with the file's path inside its game's folder, giving the same reason as the problems list. When the file is fixed it becomes one of the pages above |
| A file outside the compendium folder, or not in a game's folder | The same kind of page, saying where to put it |
| A file whose ending was changed to another one while its page is open | The same kind of page, saying what its name has to end in |
| A file in a folder with no game | The same kind of page, with that folder's reason |
| A file left out (**Q1**) or a copy (**Q7**) | The same kind of page, with its line from the problems list |

**The title tells one file from another of its name**, on a page that may say to delete one of them: the path inside the
game's folder, or inside the compendium folder where no game that opens has it, or else the whole path.

**Unsaved text survives all of them.** Each key typed is already in the drafts store, which outlives the page and the
tab, and closing the tab writes it to the device. This is right today and needs tests.

### Q3. Rename, move and delete

An in-app rename or move keeps Obsidian's `TFile` object and changes its path. One made outside the app arrives as a
delete and a create.

| | A book's file renamed, or moved within its game | A book's file deleted, or moved out | The game's own file renamed, moved or deleted |
| --- | --- | --- | --- |
| **Open page** | Stays: pages are known by `book/entry`. A kind's form is drawn again with what was typed, since it names the file | "… is no longer in …", as today | "No compendium called …", as today |
| **Unsaved text** | Follows by `book/entry` (right today) | The form asks, and can save it again | Kept under **Not saved**, and back when the name is |
| **Deleted lately** | Put back into the book by its id (right today) | **Put back** makes the book again | The game has no page until the name is back, and nothing is lost |
| **Undo after an update** | Works (right today, needs a test) | Refused, nothing written | Not affected |
| **Picked records** | Not affected: a tie holds no path | The record stays, and its source line says the entry is gone | The same |

Four changes are needed:

- **A kind or a name in the game's own file is found by having no book, never by the file's name.** Today
  `kindPlaceOf` compares paths, so unsaved text for a kind would read as gone after `system.json` is converted.
- **Remembered paths are compared by name**, so `my-table.json` and `my-table.sheetbook` match. Otherwise **Put back**
  can refuse with "already has an entry with the id" after a conversion. No listener rewrites stored paths, since a
  rename can happen while Obsidian is closed.
- **A Deleted lately row names the file as it is now**, or only the book where that file is gone.
- **Undo refuses a file moved out of its game's folder**, into another game's as well. Today it would write there. The
  way back remembers the folder, for where the game cannot be read any more.

A page about a file (**Q2**) follows that file when it is renamed. A renamed game file is not searched for: the
folder's reason says which name to give it back.

### Q4. Converting `.json` files

**Convert JSON compendium files** (`convert-json-compendium-files`), a command and nothing else. No notice on load.

- It takes every `.json` file under the compendium folder that reads as a game's own file or a book. Any other is left
  alone and named, since it may be another tool's data.
- It renames with `fileManager.renameFile`, so links follow. No bytes are read back or written.
- A name that `.sheetbook` has is skipped and named. The name is checked again just before each rename, and the
  command waits its turn behind files being made (`CompendiumWriter.making`).

### Q5. A taken extension

As for layouts: registered last in `onload`, in a `try` of its own, so neither registration can stop the other. The
plugin loads, compendiums work, and one notice says how to open the editor.

### Q6. Choosing a `.sheetbook` under Import

Refused by its ending, in any letter case, before it is read. The sentence is today's. A valid one is already refused
by its contents. This adds the broken ones, whose place is also the game's folder, where the problems list names the
line. `src/parse/import-file.ts` says it never decides by the ending, so that comment changes.

### Q7. Copies made in Obsidian

**Make a copy** (**Duplicate** on a Mac) adds a space and a number to the name: `my-table 1.sheetbook`, `my-table 1 1.sheetbook`
for a copy of the copy, `Emberfall 1` for a folder. It then opens a copied file and offers to rename it. After either
copy, every edit, new entry, kind and field goes to the original, and the copy is not written.

**The order puts the original first.** "By path" now means: compare folder by folder, without the ending, in any letter
case, the shorter path first. An original's name is the start of its copy's, so it comes first, whatever the number and
whichever endings the two have. A copy can also be given a name at once, and `backup` comes before `my-table`. So **among
one book's files, the one named for the book's id comes first**, in whatever folder, and the others follow by path. That
decides what is read and what is written, and no other book's files move. A new entry goes into the **first** file
with its kind.

**An original can be renamed too**, which leaves `my-table 1` before `table`. So a file named for the book's id with a
space and a number comes **last** of the book's files, in whatever folder. What was typed after the number does not
count, so `my-table 1-old` is one too.

**The order alone is not enough.** With the copy still read as part of the book:

- an entry, a kind or a field deleted from the original comes back from the copy, and later edits of it are saved there
- an imported book with a copy cannot be updated, because it is "in 2 files"
- **Add to** offers the copy for a kind that both files declare
- unsaved text that remembers the copy's path is saved into the copy, since `find` tries that path first.

**So a copy is recognized, and left out whole**, with one line in the problems list. A file is a copy of another of the
same book in either of two cases:

1. **By its name.** Its path is the other's with only a space and a number added to one or more parts, the endings aside,
   once or more: `my-table 1`, `my-table 1 1`, `homebrew 1/my-table`. What the two hold is not looked at. It would let a
   copy back in as entries were deleted from the original, with every one of them.
2. **By what it holds.** At least three of its ids, and at least half of its entries, have to be in the other. The names
   say only which of the two would be the copy: this one, where something else was added to the other's name
   (`my-table-old`), where the other is named for the book's id and this one is not (`backup`), or where this one has the
   book's id with a number and the other does not (`my-table 1` beside a renamed `table`). It is compared only with files
   that are used, so entries moved from a book into a new part of it are not lost to an old copy that has them still.

**The cost of the first** is that a part of a book somebody writes under such a name is left out, so its line says how to
name it.

**Q1** is settled first, so copies are looked for among the files that won their name. The system carries the list of
copies, and the resolver answers with neither those nor a left-out file. A remembered path to one falls through to the
book's own file, and **Undo** refuses to write there.

| Case | What happens |
| --- | --- |
| Edit, new entry, delete, **Put back**, kind or field, update from a file | The original only |
| Entries, kinds and fields deleted from the original, down to none | They stay gone, whatever the numbered copy holds |
| Several copies, `my-table 10`, `My-Table 1`, or a copied `homebrew 1` folder | Each is a copy, one line each |
| The original is renamed while its numbered copy is there | The original is read first and written, and the copy is left out by what it holds. An original with too little left in common is only first, see below |
| The original is deleted or moved out | The copy is the book from then on, and is written. This is how a backup is restored. Of two numbered copies, the first by path is the book |
| The original cannot be read | Its copy is left out too, in either case above, if the original's text names its book. Its entries are the ids that follow an `id` key in that text, those of its kinds and their fields aside. Otherwise edits would go to the copy and vanish once the original was fixed |
| A copied game's folder, `Emberfall 1` or `Backup` | `Emberfall` opens. The copy is left out for its id, as today, with a line that names both folders, which the editor lists among `Emberfall`'s own problems. The layout editor's **Compendium** section does not show a numbered one, since a backup is no fault in a layout. A folder that is not named as a copy it still names. The copy is also left out while `Emberfall`'s own file cannot be read, if that text gives its id |
| `system 1.sheetbook` | Never used. It gets a line of its own, not "It names no book", and is not in `unread`, where its text could block or renumber ids |

**A game's folder is told by its name.** The plugin names a game's folder for the game, and makes its id from the same
name. The id never changes after that, while the game's name can. So of the folders that share an id, the one named for it
is the original and opens, whatever the others are called: `Emberfall` before `Backup` and `Copy of Emberfall`. In order:

1. The folder is named for both the id and the game's name.
2. It is named for the id. An id that had a number added because it was taken, `emberfall-2`, counts for `Emberfall` too.
3. It is named for the game's name, or for the id with a sign in front. `_Emberfall` may be a backup of `Emberfall`, and
   `🔥 Emberfall` may be the folder that the id was made from.
4. It is named for neither.

The game's name counts only where every folder of the game says the same one, since a copy can be given another name in its
file as well. **Where that name makes the id, it settles what the folder was called**, so nothing else that makes the id
counts: with the name "Emberfall", neither the sign of `⭐ Emberfall` nor, for the id `emberfall-2`, the number of
`Emberfall 2` does. Letter case does not count. **Folders of one place stay by path**, as before, since nothing says which came
first. The others are left out for their id, each with its line. The rule is `src/parse/compendium-folder.ts`.

**A folder is held back while the original's own file cannot be read.** That is where the broken one comes before it in this
order and its text gives the same id as the game's, or where this one has its name with a number added and that text has
the id anywhere. Another game that only has the id as its name holds nothing back.

**What is not recognized.** Both files are then read, and the first is used and written. An entry deleted from the first
comes back from the second, and is saved there from then on.

- A copy under another name, or a numbered one whose original was renamed, **once fewer than three of the copy's entries, or
  less than half of them, are still in the original**. A small book gets there soon: one of three entries after one is
  deleted, one of four after two, one of five after three. One of two entries, or of kinds alone, is there from the start.
  The original is still first, where it is named for the book's id or the copy has the number, so edits and new entries go
  into it.
- A copy moved to another folder under its own name, `backup/my-table`. Both are named for the book, so the first by path is
  used, which may be the copy.
- A copy under another name of an original that is not named for its book's id, unless its name goes on from the original's.
- A numbered copy whose original was renamed, where the original was not named for the book's id either, or where the copy
  is in a copied folder inside the game, `homebrew 1/my-table`: that one is named for the book, so it comes first.
- Two numbered copies whose original is gone. Neither is left out.
- A file deleted by another program in the middle of a save, among three or more related files. The edit can be left in a
  copy.

**Which folder of a game is the original cannot always be told.** One of them opens, the others are left out, and the
problems list names them. The first by path opens, which may be the copy:

- Where none is named for the id or for the game's name: `Backup` before `Zephyr`, `Backup` before a hand-made `DnD` whose
  name is "Dungeons and Dragons" and whose id is `5e`, and `Backup` before an original whose folder was renamed,
  `Old Emberfall`.
- **Numbered or not.** A number that is not the id's own says nothing, since `Emberfall 1` can be a copy, or a backup that
  was gone back to and is the game now. So `Emberfall 1` opens before `Safe`, and also before `Old Emberfall`,
  the original renamed while its copy was there.
- Where two are named equally well: `The Old Sea` before `The-Old-Sea`, and `Emberfall` before `Emberfall 2` for the id
  `emberfall-2`, once the game has another name.
- Where the folders say different names for the game, and none is named for the id.
- Where a broken original is named for neither, or its text does not give its id. The copy then opens, unless it has the
  original's name with a number.

A folder can also come first by its name and still be the copy, beside an original that is named for less:

- The game was given another name, or its folders say different ones. The id is then all there is to go by, and a copy can
  make it by chance: `Emberfall 2` for `emberfall-2`, or `⭐ Emberfall` for `emberfall`.
- The original's folder was renamed or made by hand, and the copy was given the game's name or the original's old one.

**One case is told the wrong way round.** A backup that was gone back to and still has its number, `my-table 1`, is the
book. A copy of it that is then given a name of another kind, `old`, is taken for the original, and `my-table 1` is left out
with its line. Nothing in the two files says which came first. If `old` cannot be read, the book then has no file that is
read until it is fixed or deleted, which the line says. The guide says to take the number off a copy once it is the book.

**The problems list there:** where at least three ids of a file, and at least half of its entries, are already in one
earlier file, one line stands for them all. Anything less is reported entry by entry, as today.

### Wording

| Where | Text |
| --- | --- |
| Left-out book | `core-rules.json: It is left out, because core-rules.sheetbook has the same name and is used instead. Delete the one you do not want, or rename this one if it is a different book. To see it in the file explorer, turn on Show all file types under Settings → Files and links.` The path has the no-break spaces of `src/settings.ts` |
| Left-out game file | The same, without `, or rename this one if it is a different book` |
| Copy of a book's file | `homebrew/my-table 1.sheetbook: It looks like a copy of homebrew/my-table.sheetbook, so it is not used or changed. Keep it as a backup, or delete it. To use it instead, delete the other file.` One told by its name goes on: `If it is another part of the book, give it a name without the number at the end.` It says `its folder` in place of `it` where that is what has the number |
| Copy, and the original cannot be read | `homebrew/my-table 1.sheetbook: It may be a copy of homebrew/my-table.sheetbook, which cannot be read, so it is not used or changed. Fix that file, or delete it to use this one.` |
| Many ids repeated | `homebrew/my-table.sheetbook: 118 of its 120 entries are already in backup/my-table.sheetbook, which is used, so these are left out. If one of the two is a copy, delete it or move it out of the game's folder. If not, give these entries ids of their own.` |
| Copied game's folder | `Emberfall 1/system.sheetbook: Its id "emberfall" is already used by the game in the folder Emberfall, so the folder Emberfall 1 is left out. If it is a copy, keep it as a backup, or delete it. If it is another game, give it an id of its own.` |
| The same, and the original cannot be read | `Emberfall 1/system.sheetbook: It may be a copy of Emberfall/system.sheetbook, which cannot be read, so the folder Emberfall 1 is left out. Fix that file, or delete its folder to use this one.` |
| Copy of the game's own file | `system 1.sheetbook: It describes a game, and only system.sheetbook does that in this folder, so it is not used. If it is a copy, keep it as a backup, or delete it. If it is another game, put it in a folder of its own and name it system.sheetbook.` |
| No game in a folder | `Emberfall: It has no system.sheetbook or system.json, so it is not a compendium. If you renamed that file, change its name back. If not, add one, or move the folder out.` |
| Page: not in a game's folder | `Sheetsmith does not read this file, because it is not in a game's folder in "Sheetsmith compendiums". Move it into its game's folder there.` |
| Page: a game's own file, not in a game's folder | The same first sentence, then `Put it in a folder of its own there, with the game's books.` |
| Page: another ending, in a game's folder | `Sheetsmith does not read this file, because its name does not end in .sheetbook or .json. If it is a compendium file, rename it to end in .sheetbook.` |
| Page: cannot be read | The problem's own sentence, then `Use a text editor. Sheetsmith does not change a file it cannot read.` |
| Page: file deleted | `This file is no longer in the vault.` |
| Undo refused | `Emberfall spells was changed, moved or replaced after the update, so it was left as it is.` |
| Import refused | `core-rules.sheetbook is already a Sheetsmith file. Put it in its game's folder in "Sheetsmith compendiums", and it is read as it is.` |
| Extension taken | `Another plugin already opens .sheetbook files (view "name"), so selecting a compendium file will not open the compendium editor. Run "Open compendium editor" instead.` |
| Converted | `Converted 4 compendium files to .sheetbook.` |
| Skipped | `Skipped 1, because a .sheetbook file already has its name: Emberfall/core-rules.json.` |
| Not ours | `Left 1 that Sheetsmith cannot read as a compendium file: Emberfall/notes.json.` |
| Failed | `Could not convert 1:` and Obsidian's reason |
| Nothing to do | `No .json compendium files in "Sheetsmith compendiums".` |

Up to five files are named, then `and 3 more`. The notice stays until dismissed if anything was not converted.

## Config fields

None. The **Compendium folder** setting's description names no file, so it stays.

## Data and file model

The bytes are the same JSON, and saving never changes an ending. Notes, layouts, marks (kept by id) and the `import`
key are untouched. Constraints 3 and 4 are not in play. The endings, the name rule, the winner, the order and what a copy is
are pure, in a new `src/parse/compendium-file.ts`. The resolver is `Compendiums`'s.

**Letter case.** The case-sensitive comparisons are the three `system.json` lookups in `compendiums.ts`, and `problemIn`.
`files()` looks case-sensitive (`extension === 'json'`) and is not: Obsidian lower-cases `TFile.extension`. Our test stub
does not, and will. All of them move to the one rule.

**Where the ending or `system.json` is used, and what each becomes:**

| Place | Becomes |
| --- | --- |
| `parse/compendium.ts`: `SYSTEM_FILE`, `readSystem`, `kindGone` | A name for new files (`system.sheetbook`), and `file` on the system for the one that is there |
| `compendiums.ts`: `files`, `declared`, `load`, `holdsKinds` | Both endings, left-out files as problems, and the real file |
| `compendium-writer.ts`: `problemIn`, `newBook`, `booksIn`, `inFile`, `newFile`, `againAt`, `taken`, `read`, `replace` | The resolver. New files get the new ending |
| `compendium-kind-writer.ts`, `compendium-import-writer.ts`, `compendium-kind-home.ts`, `compendium-drafts.ts` | The game's real file. A new game gets the new ending. `folderFor` refuses either |
| `parse/compendium-id.ts`: `isFileOf` | Either ending |
| **For Q7:** `byPath` (now `inPathOrder`, and `inBookOrder` over it), `files`, `fileFor`, `find` (entry and kind writers), `assembleSystem`, `declared` | The one order, the first file with the kind, copies left out. `homesOf`, `decideUpdate` and `mergeKinds` then need no change, since a copy is not among the book's files |
| `editor/`: `compendium-editor`, `-game-form`, `-game-session` (a literal), `-kind-session`, `-kind-form`, `-entry-list`, `-page` (a literal), `-import-said` | The real file's name |
| `editor/compendium-new-game-form.ts` | `Saves to Emberfall (Emberfall/system.sheetbook)` |
| `test/compendium-example.ts`, harness panes, vault fixtures | **Stay `.json`**, to prove it is still read. One game with both endings is added beside them |
| `vault-check/`: the files the checks make (`MADE`), and what they expect to read of them | `.sheetbook` |
| `vault-check/`: a recipe's file, where the vault's owner ran the convert command | Read at whichever ending the vault has (`inVault`). The recipe stays `.json` |

**Docs, at landing:**

- **`site/guide/compendium.md`**: `.sheetbook` in the paths the editor shows, the folder example and the hand-written
  section, which says both endings are read. **Obsidian hides these files** becomes: "**Files ending in `.sheetbook` show in
  the file explorer.** Select one to open it in the compendium editor. A `.json` file is read the same, but it stays
  hidden, and you open it from the compendium editor. Run **Convert JSON compendium files** to rename yours. To only see
  them in the file explorer, turn on **Settings → Files and links → Show all file types**. Older versions of Obsidian
  call it **Detect all file extensions**." Deleting a book, a game or an import becomes a step in the file explorer. Add what two files of one name do, and that a copy made in Obsidian is a
  backup: it is not used while the original is there. A second part of a book cannot have a name that ends in a space and
  a number, and `my-table-2` is given as one that can. The hand-written section gains: "A code editor may not treat
  `.sheetbook` as JSON until you tell it to. Set that in the editor, or write the file as `.json` and run **Convert JSON
  compendium files** afterwards." **Sync it to your other devices** keeps its
  advice, and its first sentence becomes "Obsidian Sync may leave compendium files behind until you say otherwise."
  Nothing says the new ending syncs without the setting.
- **README**, "It writes to the compendium folder only when…": add "or run **Convert JSON compendium files**, which
  renames them".
- **SPEC §3.4**: the two endings, the name rule, and "It never deletes, renames or moves a file, except that **Convert JSON
  compendium files** renames `.json` files to `.sheetbook` when the user runs it."
- **SPEC §13**: a new resolved entry, and the older entry's "The files are `.json`…" points to it.
- `docs/features/compendium.md` Q4 points here, and its "by path" is **Q7**'s order. `docs/PATTERNS.md` §2 gains the new modules.
- `docs/features/compendium-entry-editor.md` Q5, the last row of its table becomes: "| The book spans several files | The
  first of them that has an entry of the same kind. If there is none, the first. The file named for the book's id comes
  before the others, which are by path, and one with a space and a number after that id comes last |". Its vault recipe calls
  `my-table-more.json` the book's first file by path. That is now `my-table.json`, so the recipe changes, and any check
  that expects it.

## Acceptance criteria

**Tests**

- [x] `parse/compendium-file.test.ts`: the winner for each pair of endings, in any letter case. Another folder is another name.
      The order: an original before `x 1`, `x 1 1`, `x 10`, `X 1` and `x 1/`, with either ending on either, and the file
      named for a book before its others, with no other book's moved.
- [x] `parse/compendium.test.ts`: each case of **Q7**, met and just missed. A numbered copy stays one with nothing left in
      the original. A copy of a book of 300 entries gives one
      line. An unrecognized one gives one line at three ids and half the file, and entry by entry below either.
- [x] **A copied book**, in the entry, kind and import writers' tests, for `.json`, `.sheetbook` and one of each: an edit, a
      new entry, a delete, a put back, a kind, a field, an update from a file, and a save whose remembered path is the
      copy all go to the original. The copy is byte-identical after each, a deleted entry stays gone, and **Add to** does not
      offer the copy. With the original deleted, the copy is read and written. With it broken, neither is.
- [x] **A renamed original**, in `parse/compendium.test.ts` and the entry writer's tests, for the same endings: its numbered
      copy is read after it and left out whole at three ids and half its entries, and an entry deleted from the original
      stays gone. Below that, for kinds alone and for a split book, it is only read after it. Of two numbered copies with no
      original, one is the book. A broken original leaves its copy out, and one that comes in the middle of a save
      stops the save from going into the copy. A part of the book whose ids are only values, kinds or fields in a broken
      one is read. A file that changed before a save, an update or an Undo stops none of them. One that comes or changes in
      the middle has a save tried again, and stops an update or an Undo once, only where its name could make it the original.
      The game's own file never does.
- [x] **Deletes** in the same tests: every entry one by one down to none, then a new one, then a put back. A field, a kind
      and all of a book of kinds. An update that replaces all entries but one, and its Undo. Nothing deleted comes back, and
      the copy is byte-identical after each.
- [x] **A copy under another name** that sorts first, of a book of 40 entries and of one: edits, new entries and kinds go to
      the original. **A real split book** that shares no id, under each kind of name: the numbered part is left out with its
      line, and the others are read and written.
- [x] **A copied game folder**, in `compendiums.test.ts`, for both endings, called `Emberfall 1`, `Backup` and `Copy of
      Emberfall`: the original opens, every write lands in it, the copy is byte-identical, and one line names both folders.
      The editor lists it under its game and no other, and the layout editor does not list the numbered one. `system 1` is
      one line and blocks no id. No other game or problem moves. Which folder is the original, in `parse/compendium-folder.test.ts`.
- [x] The four tests that expect the old order (`compendium-kind-writer`, `compendium-writer`, `compendium-game-form`,
      `compendium-kind-form`) change only where the order is what changed.
- [x] `compendiums.test.ts`: a game with both endings reads whole. A left-out book and a left-out game file are each
      named once, their entries show nowhere, and a broken `.sheetbook` still wins.
- [x] `compendium-writer.test.ts`: with both files there, every kind of write leaves the `.json` byte-identical, also when
      the `.sheetbook` arrives in the middle of one. Every new file ends in `.sheetbook`, none is made where either
      ending has the name, and a save in a `.json` file stays in it.
- [x] `compendium-editor-view.test.ts`: `setState({ file })` opens each row of the **Q2** table. Text typed before it is still
      under **Not saved** after each. `navigation` is off while the tab holds an import, and on otherwise.
- [x] `compendium-editor.test.ts`: for each column of the **Q3** table, with text typed in an entry, in a kind, in a
      book's part of a kind and in the game's name, the text is still there and can be saved. The same after `system.json`
      is converted.
- [x] `compendium-import-writer.test.ts`: Undo works after a rename, a move within the game and a conversion. It writes
      nothing after a delete, a move out, a move into another game, or when the file is left out.
- [x] `compendium-drafts.test.ts`: something in **Deleted lately** goes back after its file was renamed or converted.
- [x] `compendium-context.test.ts`: a picked record finds its entry after its book's file is renamed, moved within the game
      and converted, and the note is byte-identical.
- [x] `compendium-conversion.test.ts`: converts, skips, leaves and fails, each with its sentence and unchanged bytes, in the
      folder the setting names when the command is run.
- [x] `compendium-extension.test.ts`: with `.sheetbook` taken, the plugin loads, the notice shows, and `.sheetsmith` is still
      registered. The same the other way round.
- [x] `parse/import-file.test.ts`: `.sheetbook` is refused by its ending, valid or broken. `.json` still imports.

**Harness**

- [x] `compendium-editor-file-broken`, `compendium-editor-file-outside`, `compendium-editor-book`,
      `compendium-editor-file-left-out`, `compendium-editor-file-copy` (in a copied folder) and `compendium-editor-copies`
      (the problems list, open on a copied book and a copied game), light and dark, at desktop and
      380. The existing compendium views still pass.

**`npm run vault:check -- compendium-file-type`**, a new check. The build stops and tells the owner before running any
vault check, and converts nothing in the test vault outside this check's own folder.

- [x] `explorer`: with **Show all file types** off, a game made in the editor shows in the explorer, and selecting its two files
      opens the game's page and the list on the book.
- [x] `tabs`: over a note, Back returns to it. In the active editor, the tab is reused and typed text is under **Not
      saved**. With an import open, the file opens in another tab and the import is as it was.
- [x] `ways in`: a link, the Quick Switcher and Cmd/Ctrl-click open the same page, and a restart restores it.
- [x] `moves`: a rename, a move and a delete in the app do what **Q3** says, and Undo works after a rename.
      A book's file and the game's folder are then copied from the explorer's own menu. The copied file opens on its
      page. An edit, a new entry and a kind land in the original, and both copies keep their hashes. The original is then
      renamed with its copy still there: an edit, a new entry and a delete go to it, the deleted entry stays gone, and both
      copies still keep their hashes. The check removes them.
- [x] `convert`: **Convert JSON compendium files** in a folder of the check's own, outside "Sheetsmith compendiums". It
      renames a book and a game's own file with their bytes unchanged, and skips a taken name and leaves another tool's
      `.json`, with the notice saying so. It stops first if a note has a link that one of those files would answer to. The character's entry finds its book before and after. Every file under
      "Sheetsmith compendiums" and the saved settings are byte-identical, and the folder setting is back.
- [x] The existing compendium checks still pass. The four above are also what only the app can confirm of **Q2** and **Q3**.

### The vault fixture

Built by `node vault-check/compendium-file-type-fixture.mjs`, invented, never over a file that is there. **It holds no
compendium.** The check makes its game in the editor, so nothing it copies, renames or deletes was in the vault before.
It stops if the compendium folder already has a `File type workshop`, a `File type workshop 1` or a `Backup`.

| File | Holds |
| --- | --- |
| `Sheetsmith layouts/File type workshop.sheetsmith` | `compendium.md`'s layout without its knacks, on the system `file-type-workshop`. Its spells have one field, **Range**, filled from `range` |
| `Characters/File type workshop.md` | A character on it with one spell, "Paper lantern", range `30 paces`, tied to `homebrew/paper-lantern` |

**What to press:** in the compendium editor make a game called "File type workshop", a kind **Spell** with a text field
**Range**, and a spell "Paper lantern" with range `30 paces`, kept in **Homebrew**. Outside Obsidian, write
`homebrew/by-hand.json` in the game's folder: book `by-hand`, "By hand", with one spell, "Reed whistle". Then:

- **`explorer`**: with **Show all file types** off, the folder lists `system` and `homebrew` with their ending, and not
  `by-hand`. Select each.
- **`tabs`**: select `system` with the character's sheet active, and go back. Type a range in Paper lantern without saving,
  and select `system`. Start an import of any list, rename its book, and select `homebrew`.
- **`ways in`**: press a link to `homebrew.sheetbook` in a note, find it in the Quick Switcher, and select it with
  Cmd/Ctrl held. Then restart Obsidian.
- **`moves`**: outside Obsidian, add four more spells to `homebrew.sheetbook`: Moth lamp, Tin bell, Salt ring and Cork boat.
  Copy that file, then the game's folder, from their menus. Rename that folder's copy to `Backup`, and copy the folder again,
  which gives `File type workshop 1`. Select `system` in `Backup`, which says the folder is left out, and in the original,
  which opens. Change Paper lantern, add a spell and add a kind. All three are in the original, no file of a copy has
  changed, and **Problems** names each copied folder with the original. With a range
  typed and not saved, rename the book to `table` and save. Add a spell and delete Tin bell. Delete the copies. With
  another range typed, move the book up a folder. Rename
  `system` to `system-old` and back. Import a list of three, update it from a changed copy, rename its book and press
  **Undo**. Delete the first book while a range is typed.
- **`convert`**: see below.

Obsidian has to be in English, since the check finds **Duplicate** by its name. A rename, a move and a delete go through the
app's own functions and not its dialogs.

**Convert JSON compendium files takes every game in the compendium folder**, so it is never run on the vault's own. `convert`
writes a game with the id `file-type-workshop` under `File type convert/File type workshop/`: `system.json`,
`homebrew/homebrew.json` with Paper lantern, `homebrew/table.json` beside a `homebrew/table.sheetbook`, and
`homebrew/shopping.json`, which is no compendium file. It sets the **Compendium folder** to `File type convert` in memory,
runs the command and sets it back, all in one call into the app (`vault-check/convert-there.mjs`). The command is run only
if no note has a link that one of these files would answer to, such as `[[system.json]]`, since a rename rewrites links,
and if the plugin was not loaded again and its folder is that one at that moment. It keeps to the folder there was when it
was run. A save made meanwhile keeps the vault's own folder. **If the run is killed**, that call still ends by itself within 20 seconds and
puts the setting back. If the app is closed, the setting goes with it, since it was never saved. Only the files under
`File type convert` can be left, and the next run refuses to start until they are gone. By hand, do it in a copy of the
vault.

## Commit boundaries

1. `feat: Read compendium files ending in .sheetbook`. The name rule, the resolver, the order, copies,
   the write guards, new files, messages.
2. `feat: Open a compendium file from the file explorer`. The registration, the view, its pages, harness views.
3. `feat: Convert JSON compendium files`. The command.
4. `test: Check compendium files in the vault`. The check, its fixture, and the paths the older checks make.
5. `docs: Record the compendium file type`. This document, the guide, the README, SPEC and PATTERNS.

## Deliberately not doing

- **Merging or comparing two files of one name.** The user chooses which to keep.
- **Sending a selected file to an editor in another tab** (**Q2**).
- **Marking the open file in the explorer.** Obsidian does that only for a `FileView`, and the editor is not one.
- **Recognizing every copy of a book's file that was moved or given another name** (**Q7**, **What is not recognized**).
  What the two files share is reported, not guessed at.
- **Making a backup for the user**, or a command to restore one.
- **Editing a compendium file as text in Obsidian**, a load notice, and any sync claim for the new ending.
