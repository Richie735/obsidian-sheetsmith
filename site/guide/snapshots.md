# Keep a character as it was

A snapshot keeps a character as it stood at one moment: the sheet as it was, read through the layout as it was. Take one at each level, at the end of a chapter or after a session, and open it later to see exactly what the sheet showed then.

## Take a snapshot

Open the character as a sheet and select **Snapshots** in its header, or **More options → Snapshots**. In the snapshots window, select **New snapshot**, type a label and select **Take snapshot**, or press Enter. The window closes and a notice says the snapshot was taken. **Take a snapshot** in the command palette opens the window with the label field ready, and so does a character with no snapshots yet.

The label is what the snapshot marks: a level, a chapter, a session. Sheetsmith never works it out for you, because many systems have no level and a story may be tracked by chapter instead. The date and time are kept beside it.

Taking a snapshot only reads the character. It writes one new note and changes nothing else: not the character, not its layout, not its properties.

## Where it goes

A snapshot is an ordinary note in `Sheetsmith snapshots/<character>/`, named after the character and the label, such as `Aramil - Level 5`. A second snapshot of a character goes in the folder its newest snapshot is in, so the history of a character you have renamed stays together.

The note holds the character's sections as they were, and at its end, under **Layout as it stood**, a copy of the layout. That copy is why an old snapshot still shows the numbers it showed: change a formula in the layout later, and the snapshot keeps working its numbers out the old way.

## Open one

Select the notice's **Open** once it is taken, or the arrow button on its row in the snapshots window, or open the note from the file explorer. From the notice or the snapshots window it opens in a new tab; from the file explorer it opens like any other note. It is drawn like a sheet, with a panel across the top that says it is a **Read-only** snapshot and how long ago it was taken, then its name, the date, and the character it was taken of.

Nothing on a snapshot can be changed. You can select a field's text and copy it, which is also how to read the whole of a value too long for its field. Buttons that only change values are hidden or do nothing. Tabs and records still open, so you can read every part of it, and its links still go where they went. Select the character's name to go back to the live sheet. To see the note's text, select **Open as Markdown**.

## Compare with now

On the live sheet, open the snapshots window and select a snapshot: the sheet shows the character as that snapshot held it, and marks what is different now. Every value reads what it was, and every number worked out from them reads what the sheet showed that day.

- A value that is different now is tinted, with a tag such as **Now 7**. Select the tag to see the current value. Select a number the sheet works out to see what it is now.
- A record added since is struck through and muted, and one deleted since is tagged **Now removed**.
- A part of the layout added since is drawn empty and dimmed. What changed in the layout and cannot be drawn, such as a formula that changed, a component removed, or settings shown as they were, is listed under **Changes**.

Only the values you enter are marked. Change Level and only Level is marked, while the numbers that come from it show their old values unmarked.

The panel at the top counts the changes. Select **Changes** to list every one, and select a row to go to it. Select **Next change** and **Previous change** to step through them, which opens a tab or a record when one is closed. Choose **Clean** to see the sheet exactly as it looked, including a form that was in play, and **Marked** to show the marks again.

To compare with another snapshot, select the snapshot's name at the top of the sheet and choose one from the list. The sheet stays in compare, and keeps **Clean** or **Marked** and the open tab as they were.

Nothing on the sheet can be changed while it compares. Select **Back to now**, the **Snapshots** button in the header, or press Escape to return to the live sheet, untouched. To open the snapshot as its own note instead, select the arrow button on its row.

## Find and delete them

The snapshots window lists the character's snapshots newest first, grouped by the month they were taken in, each with the time it was taken. Run **Show snapshots** to open it from the command palette. On a snapshot, **More options → Snapshots** lists its character's others, and the one you are reading says **This snapshot**.

To delete one, select the trash button on its row, which names the snapshot it deletes, or open it and select **More options → Delete snapshot**. Either way Obsidian asks before it deletes, and the file goes wherever your trash setting sends deleted files.

## Links and pictures

A snapshot's links are its character's, written so that they still open the same notes from the snapshot's folder. Where a link was spelled relative to the character's folder, the snapshot spells it from its own.

Pictures are not copied. An embedded portrait shows the picture as the vault has it now, so replace the file and every snapshot shows the new one.

Because a snapshot's links are real links, the notes it links to list it among their backlinks, and the graph draws it as a note of its own. To keep snapshots out of the way:

- In search, add `-path:"Sheetsmith snapshots"` to a query.
- In the graph, type the same filter into the graph's **Filters → Search files**.
- To hide them from search, the graph and unlinked mentions everywhere at once, add `Sheetsmith snapshots` under **Settings → Files and links → Excluded files**. The snapshots window still lists them.

## Snapshots and a party Base

A snapshot does not carry `sheet-layout`, so it is never mistaken for a character. A Base or a Dataview query that lists characters by `sheet-layout` leaves snapshots out. One that lists every note in a folder only leaves them out because they are not in that folder, so filter a party Base on `sheet-layout` to be sure.

## A copy is not a snapshot

Obsidian's **Make a copy** makes a second character, not a snapshot. The copy keeps `sheet-layout`, so it opens as a live sheet, its reset triggers work, its properties change with it, and a party Base lists it. That is right for a second character built from the first, and wrong for a record of the first: take a snapshot for that.
