# Compendium

Status: shipped (the full design, approved by the owner on 2026-12-23, not the smallest version)
Board card: a player picks spells, feats, items and abilities from a compendium
kept in the vault, instead of typing each record by hand. This is run 1 of 4: the
file format, the field mapping and the picker for Record sets. The four runs ship
in one release, so nothing is released after this one.

The eight questions the brief asks are answered under **Q1** to **Q8** in Design.
Q1 and Q2 come first, because every character note depends on them.

## Model question

**It touches §11, "Bundled rules content", and it adds two §13 entries.** The
owner has settled both, and they are recorded here without being reopened.

- **May the plugin read game content, when §11 bars shipping it? Yes.** §11's
  reasons are the maintenance, licensing and updating of game data. All three
  fall on whoever distributes it, and none applies to files the user supplies.
  The approved wording is in **Docs edits `/land-it` writes**.
- **May the plugin download a compendium when asked?** Not decided. It becomes an
  open §13 entry. This run makes no network request.

The rest of the model question:

- **Does the contract grow?** `ComponentDefinition` (§4.1) gains nothing.
  `RenderContext` gains one optional service, `compendium`, on `suggestText`'s
  terms: a host with no vault passes none, and the component then draws without
  it. It also gains `unseen`, which marks a draw nobody sees (**Who asks and who
  answers**). `ConfigFieldSpec` gains two kinds and `ColumnOptionsSpec` one flag (**Config
  fields**).
- **What does it publish to formulas?** Nothing. A picked record is an ordinary
  record, so `count()`, `sum()`, conditions, modifiers and resets read it as they
  read a typed one.
- **What does it store?** In a note, an ordinary record plus one fence line. In a
  layout, one top-level key and four optional Record set keys (**Data and file
  model**).
- **Existing notes and layouts.** For a layout that names no system, no key is
  written, the sheet draws no new control, and neither the sheet nor its notes read a
  compendium file. The layout editor is the exception: its **Layout** panel reads each
  `system.json` to fill its menu, whatever the open layout names.

## What it does

A user keeps a folder of JSON files describing a game's spells, feats or items,
with homebrew as one more book in it. A layout names that system, and each Record
set says which kind of entry it picks. On the sheet, **From compendium** opens a
searchable list, and each entry chosen becomes an ordinary record that belongs to
the character and remembers where it came from.

## Smallest version

Q1, Q3 to Q5 and Q7 in full, Q2's stored tie, and a picker with search, preview and "Show replaced entries".
The layout editor chooses the system and the kind. Every other new key is typed in JSON mode.
**It misses three of the brief's requirements**, each of which the full design meets:
Q2, since the sheet says nothing when a record's entry or book is gone; and the picker's filters.
Q8, since only a missing system or kind is reported, not a missing field or an unmatched name.

## Design

### Q1. What identifies an entry

**An id its author writes, unique within its book. The full identity is the
book's id and the entry's id, written `book/entry`.** `core-rules/ember-lash` is
the entry `ember-lash` in the book `core-rules`.

- **The name is only for display.** Correcting or translating it breaks no tie.
- **Both ids are required.** They hold letters, digits, `-` and `_`, in any
  alphabet, and start with a letter or digit. So an id can never hold the `/` that
  joins the two, a colon, a line break or a wikilink.
- **The same spelling is used everywhere**: in the note, in `replaces`, and in
  every message. A user can copy one from a note and search the files for it.
- **Two entries with one id in one book:** the first is used, by file path and then
  by position. The second is not offered, and is reported with both file names.
- **A renamed entry is a new entry that names the old one** in `replaces`. The old
  tie still finds the old entry, and the picker knows that the new one replaced it.

What the note looks like in markdown view, in each of the three cases:

**An ordinary pick.** The tie is written after the fields.

````markdown
## Spells

### Lantern ward

```sheet
Level: 1
Casting time: 1 action
Range: Self
Modifiers: armor_class += 2 as ward when Active
Compendium entry: core-rules/lantern-ward
```

A pane of warm light hangs between you and harm.

**Stronger casts.** The light also covers one ally beside you.

*Ash, Tide*
````

**One entry picked three times, each edited differently.** Three records hold one
tie. Nothing links them to each other, so each is edited and deleted alone. The
heavy one gained its modifier after the pick, so that line sits below the tie.

````markdown
## Knacks

### Ward training (light wards)

```sheet
Rank: 1
Compendium entry: core-rules/ward-training
```

You learn to carry light wards.

### Ward training (heavy wards)

```sheet
Rank: 2
Compendium entry: core-rules/ward-training
Modifiers: armor_class += 1
```

I skipped medium wards: the captain drilled me on the heavy ones.

### Ward training

```sheet
Rank: 1
Compendium entry: core-rules/ward-training
```

You learn to carry one more weight of ward. Take this up to three times.
````

**A homebrew entry that replaces an official one.** The tie names the homebrew
book. The note says nothing about the entry it replaced, because that is a fact
about the compendium.

````markdown
## Spells

### Tide step, the long way

```sheet
Level: 2
Casting time: 1 action
Range: 40 paces
Compendium entry: my-table/long-tide-step
```

You step into any water you can see and out of any other.
````

**Rejected for identity:**

- **The name.** Names repeat across books and editions, and correcting one breaks
  the tie.
- **A hash of the content.** The settled inputs bar it: fixing a typo would orphan
  every character.
- **The file path.** The user may split and rename files freely.
- **The system's id in front, `emberfall/core-rules/ember-lash`.** A layout uses
  one system, so it would repeat the same word on every record. The cost: move a
  character to another system that has the same book id and the same entry id, and
  the tie names the wrong entry. Nothing acts on a tie by itself, so the record
  stays correct.
- **The kind in the middle, `core-rules/spell/shield`.** It would let a spell and
  an item in one book share an id, at the price of a longer line in every note. An
  author writes `shield-spell`, and a clash is reported.

### Q2. Where a record stores its tie

**One line in the record's own `sheet` block, `Compendium entry: core-rules/ember-lash`.
A pick writes it after the fields. A field first filled in later lands below it, and
nothing depends on where it sits.**

Ticking Active on the first example shows this. `writeFenced` adds a key the block
does not hold yet just before the closing line, and this leaves that writer alone:

```sheet
Level: 1
Casting time: 1 action
Range: Self
Modifiers: armor_class += 2 as ward when Active
Compendium entry: core-rules/lantern-ward
Active: yes
```

- **It is an undeclared fence entry, which the file format already protects.** A
  record's write touches only declared keys, so editing, resetting or renaming the
  record leaves the line byte for byte. Running today's `editRecords` over the
  first example confirmed it. The one change is that an *append* may write it,
  through `extraKeys`, the parameter Stat block's `Tint` line uses.
- **It cannot collide with a field.** While a Record set names a kind, a field keyed
  `Compendium entry`, in any case, is refused as a configuration error naming the
  fix. That is `Tint`'s rule. A Record set that names no kind may use that key, as
  today. The key holds a space, so no formula can read it either.
- **It is not a wikilink**, so Constraint 2 holds, and its characters cannot spell
  one.
- **It survives hand editing.** Reordering lines, changing case or changing spacing
  keeps it. Deleting the line cuts the tie and nothing else, and a line holding
  anything but `book/entry` is treated as no tie. A second copy of the line is
  today's "Duplicate key" message, on that record only.

**When the entry or its book is gone, the record keeps working in full.** Nothing on
the sheet needs the entry. The opened record ends with one quiet line:

| State | The line |
| --- | --- |
| Found | From Lantern ward (Core rules) |
| Gone, but replaced | From core-rules/ember-lash, which is not in the Emberfall compendium. Cinder lash (Core rules, revised) replaced it. This spell keeps everything it holds. |
| Gone, replaced by several | From core-rules/tide-step, which is not in the Emberfall compendium. Tide step (Core rules, revised) and Tide step, the long way (My table) replaced it. This spell keeps everything it holds. |
| Entry gone | From core-rules/lantern-ward, which is not in the Emberfall compendium. This spell keeps everything it holds. |
| System gone | From core-rules/lantern-ward. The compendium "emberfall" was not found. This spell keeps everything it holds. |
| The layout names no system | No line |

The line is drawn only in an opened record, so a sheet nobody opens a picked record
on reads no compendium file.

**Snapshots and compare.** A snapshot copies the body byte for byte, so it holds the
tie. Neither view draws the source line, since both show the character and not the
compendium. Compare marks no difference in a tie, because it compares declared
fields and the body only. It still pairs records by name, as today, so a renamed
picked record reads as one removed and one added. Pairing by tie would fail on
three records with one tie.

**Rejected places:**

| Place | Markdown view | Live preview | Snapshots and compare | Why not |
| --- | --- | --- | --- | --- |
| A comment in the prose, `%%core-rules/ember-lash%%` | A line of code in the text | Shown, since live preview draws comments | Compare marks it as changed prose | It sits in the field the player edits, so rewriting the text deletes it |
| On the heading, `### Ember lash (core-rules)` | Reads as part of the name | The same | Compare pairs by name, so every pick reads as a different record | Renaming the record would cut the tie |
| A block id after the prose, `^core-rules-ember-lash` | A stray code | Shown faint | Compared as prose | Three picks of one entry make three equal ids in one note, which Obsidian expects to be unique |
| The note's properties | A list far from the records | In the properties panel | Not in a snapshot, which copies the body after the properties | Records have no identity but their position, so nothing says which item belongs to which record |
| A second code block | Two blocks per record | Two boxes | Rides along | A second `sheet` block fails the record's read today. Any other fence is prose to the parser |
| A wikilink in the block | Reads well | Not a link there | Rides along | Constraint 2, and a JSON file is no note to link to |

### The files

One folder per system, inside **Compendium folder** (`Sheetsmith compendiums` by
default). **`system.json` at its root declares the system. Every other `.json` file
under the folder, at any depth, holds entries of one book.** The system file has a
fixed name so that listing the systems reads one small file per folder.

A complete example. All of its content is invented.

`Sheetsmith compendiums/Emberfall/system.json`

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
        { "id": "text", "name": "Text", "type": "prose" },
        { "id": "stronger", "name": "Stronger casts", "type": "prose" }
      ]
    },
    {
      "id": "knack",
      "name": "Knack",
      "fields": [
        { "id": "rank", "name": "Rank", "type": "number", "filter": true },
        { "id": "text", "name": "Text", "type": "prose" }
      ]
    }
  ]
}
```

`Sheetsmith compendiums/Emberfall/core-rules.json`, an official book:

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
        "text": "A pane of warm light hangs between you and harm.",
        "stronger": "The light also covers one ally beside you."
      },
      "modifiers": [{ "change": "armor += 2 as ward", "applies": "while on" }]
    },
    {
      "id": "tide-step",
      "kind": "spell",
      "name": "Tide step",
      "fields": {
        "level": 2,
        "casting": "1 action",
        "range": "10 paces",
        "paths": ["Tide"],
        "text": "You step into water and out of other water nearby."
      }
    },
    {
      "id": "ward-training",
      "kind": "knack",
      "name": "Ward training",
      "fields": {
        "rank": 1,
        "text": "You learn to carry one more weight of ward. Take this up to three times."
      }
    },
    {
      "id": "rooftop-runner",
      "kind": "knack",
      "name": "Rooftop runner",
      "fields": {
        "rank": 1,
        "text": "An example, to rewrite as your own: because I grew up on the tiles, I am hard to follow across them."
      }
    }
  ]
}
```

`Sheetsmith compendiums/Emberfall/core-revised.json`, a book that updates it.
`lantern-ward` and `tide-step` keep their ids, so they replace the older ones. `cinder-lash` was
renamed, so it says what it replaces.

```json
{
  "book": { "id": "core-revised", "name": "Core rules, revised", "updates": "core-rules" },
  "entries": [
    {
      "id": "lantern-ward",
      "kind": "spell",
      "name": "Lantern ward",
      "fields": {
        "level": 1,
        "casting": "1 reaction",
        "range": "Self",
        "paths": ["Ash", "Tide"],
        "text": "Warm light flares as a blow lands."
      },
      "modifiers": [{ "change": "armor += 3 as ward", "applies": "while on" }]
    },
    {
      "id": "cinder-lash",
      "kind": "spell",
      "name": "Cinder lash",
      "replaces": "core-rules/ember-lash",
      "fields": {
        "level": 0,
        "casting": "1 action",
        "range": "Near",
        "paths": ["Ash"],
        "text": "A whip of cinders strikes one foe and clings."
      }
    },
    {
      "id": "tide-step",
      "kind": "spell",
      "name": "Tide step",
      "fields": {
        "level": 2,
        "casting": "1 action",
        "range": "15 paces",
        "paths": ["Tide"],
        "text": "You step into water and out of other water nearby, dry."
      }
    }
  ]
}
```

`Sheetsmith compendiums/Emberfall/homebrew/my-table.json`, a homebrew book:

```json
{
  "book": { "id": "my-table", "name": "My table" },
  "entries": [
    {
      "id": "long-tide-step",
      "kind": "spell",
      "name": "Tide step, the long way",
      "replaces": "core-rules/tide-step",
      "fields": {
        "level": 2,
        "casting": "1 action",
        "range": "40 paces",
        "paths": ["Tide"],
        "text": "You step into any water you can see and out of any other."
      }
    },
    {
      "id": "salt-oath",
      "kind": "knack",
      "name": "Salt oath",
      "fields": { "rank": 2, "text": "You keep a promise made at sea, and it keeps you." },
      "modifiers": [{ "change": "armor += floor(might / 2)", "applies": "always" }]
    }
  ]
}
```

The rules of the format:

- **Field types** are `text`, `number`, `toggle` (`true` or `false`), `list` (an
  array of strings) and `prose` (markdown, any length, line breaks and wikilinks
  allowed). `filter: true` offers the field as a filter in the picker.
- **A book may span files.** Each names the book's `id`. `name` and `updates` may be
  in any one of them. Where two disagree the first by path is used, and it is
  reported. **By path** is folder by folder, without the ending and in any letter case, but
  the file named for the book's id is the first of that book's, and one with a space and a number after that id
  the last (`docs/features/compendium-file-type.md`, **Q7**).
- **A book may declare kinds too**, under `kinds` beside `entries` and spelled as in
  `system.json`. A kind whose id the game has adds its fields after the game's. Any other id is
  a new kind. `system.json` is read first, then books by path. Where two declare one field, the
  first is used, and a later one of another type is reported. A kind takes the first name given
  for it, or its id where none is. Why a book may do this is in
  `docs/features/compendium-entry-editor.md`, **Whose `system.json` it is**.
- **What replaces what.** In a book that `updates` another, an entry with the same
  kind and id replaces the older one. In any book, `replaces` names one entry, of
  the same kind, by `book/entry`. A replaced entry sits behind the picker's switch,
  and in a chain only the last one shows. A loop, or a kind that differs, is reported
  and that link is ignored.
- **Several entries may replace the same one.** `core-revised/tide-step` and
  `my-table/long-tide-step` both replace `core-rules/tide-step`. Neither replaces the
  other, so both show, each with its book, and the old one stays behind the switch. Where
  chains branch, each branch shows its own last entry. If a third book replaced
  `long-tide-step`, that newest one and the revised Tide step would show. Wherever the
  sheet or the picker says what replaced an entry, it names the last entry of *every*
  branch, by name and then by book, and each only once.
- **A book the user does not have is normal.** Someone may keep only the revised book.
  `updates` or `replaces` naming an absent book is not reported, and the link is kept:
  a record tied to the old entry can then say what replaced it, and the picker can mark
  the new one. This covers an entry that kept its id too: `core-rules/lantern-ward`
  leads to `core-revised/lantern-ward` through `updates` alone.
- **A book that is there but lacks the entry is a mistake**, and `replaces` naming one is
  reported. The link is still kept, since it can only match a tie that says the same.
- **A modifier** holds one `change`, spelled exactly as a modifier cell spells a
  typed part (`armor += 2 as ward when might >= 3`), and `applies`, either
  `"always"` or `"while on"`. Reusing that grammar means one parser and no new
  syntax. A `change` that names no value and operator, or holds a `;`, is reported.
- **A name is trimmed and stays on one line**, because it becomes the record's heading. A
  line break would push the rest of the name into the text, and a blank `###` is no
  heading, so that record would vanish.
- **A book an import made says so under `import`**, beside `book`: which file it came from and how its
  fields matched. The reader ignores it. An import can also write `updates`, where the user says that
  the new book is a newer edition of another (`docs/features/compendium-import.md`).
- **Undeclared fields are kept and reported.** They stay in the file, which nothing
  in this run writes, and the preview does not show them. The editor for entries keeps
  them too (`docs/features/compendium-entry-editor.md`).

**A problem stays as small as it can.** Each reads as the file, then the entry, then
the fix:

| Fault | What is lost |
| --- | --- |
| A file is not valid JSON, or names no book | That file |
| A file is read, but reading what it holds fails | That file, or that system where it is `system.json`. No file is known to do this. It is named with a sentence of its own. What was found is kept as any file's is, so it is not tried again on each use, since the same text would fail the same way |
| `system.json` is missing or invalid | That system, which is not listed |
| An entry has no id, no name or one that is only spaces, or a kind that neither the system nor a book declares | That entry |
| A name holds a line break | Nothing. It is read as one space, and reported |
| Prose opens a code block and never closes it | Nothing. A pick closes it, and it is reported |
| A value does not match its field's type | That value |
| A modifier cannot be read, or has no `applies` | That modifier |
| Two systems with one id | The second, by path |

### The layout

The layout keys that use the example. `compendium` is a new top-level key.
`compendiumKind`, `compendiumBody`, and each field's `from` and `whileOn` are new
Record set keys.

```json
{
  "name": "Emberfall",
  "columns": 12,
  "modifierTypes": ["ward"],
  "compendium": {
    "system": "emberfall",
    "names": { "armor": "armor_class", "might": "abilities.MIG" }
  },
  "components": [
    {
      "id": "abilities",
      "type": "card-set",
      "label": "Abilities",
      "position": { "col": 1, "row": 1, "width": 6, "height": 2 },
      "entries": [{ "key": "MIG", "name": "Might" }]
    },
    {
      "id": "armor_class",
      "type": "card",
      "label": "Armor class",
      "position": { "col": 7, "row": 1, "width": 6, "height": 2 },
      "derived": "10 + mod.self"
    },
    {
      "id": "spells",
      "type": "record-set",
      "label": "Spells",
      "position": { "col": 1, "row": 3, "width": 12, "height": 6 },
      "recordName": "Spell",
      "compendiumKind": "spell",
      "compendiumBody": "{text}\n\n**Stronger casts.** {stronger}\n\n*{paths}*",
      "fields": [
        { "key": "Level", "type": "level", "levels": ["Spark", "First", "Second"], "from": "level" },
        { "key": "Casting time", "type": "text", "from": "casting" },
        { "key": "Range", "type": "text", "from": "range" },
        { "key": "Active", "type": "toggle", "whileOn": true },
        { "key": "Modifiers", "type": "modifier" }
      ]
    },
    {
      "id": "knacks",
      "type": "record-set",
      "label": "Knacks",
      "position": { "col": 1, "row": 9, "width": 12, "height": 4 },
      "recordName": "Knack",
      "compendiumKind": "knack",
      "fields": [
        { "key": "Rank", "type": "number", "from": "rank" },
        { "key": "Modifiers", "type": "modifier" }
      ]
    }
  ]
}
```

**The mapping sits on each field, not in a list beside them.** Removing or renaming a
field then takes its mapping with it, which is most of the answer to Q8.

**The body template** is markdown holding `{field}` names of the kind.

- A line is left out when any field it names has no value. The blank lines a
  dropped line leaves become one.
- A `list` is joined with commas. A toggle reads `yes` or `no`.
- Braces around anything that is not a legal field id are ordinary text. A legal id
  the kind does not declare counts as no value, and the layout editor reports it.
- With no template, the body is each `prose` field of the kind, in order.

**The result is made safe before anything is written**, and the preview shows it. In
this order:

1. **Everything that would run or load is made plain** (`docs/features/safe-entry-text.md`), a
   `sheet` block included: a second one would fail the record's read.
2. **A line that would start a section or a record gets a backslash in front**, `\## `
   (`startsSection`, `startsRecord`). It keeps its words and starts nothing. Lines inside
   a code block get one too, since neither split tracks code blocks.
3. **A code block still open at the end is closed** with a line of its own, using
   `parse/open-fence.ts`, which reads fences as a renderer does. `parse/code-fence.ts`
   reads column 0 only, on purpose, for notes that exist. Left open it would lose no data, but everything after it in the
   note, other records included, would draw as code in markdown view.

**This differs from typed prose on purpose.** Typed prose refuses the headings in step 2,
and stores an open code block as typed, with that same effect on the rest of the note. A
player can see and fix their own text. They did not write this text and cannot fix it from
the picker, so the picker changes the line instead of refusing it.

**Names.** An entry's modifiers use the system's names, and `names` maps the ones
this layout spells differently. A mapped name is replaced whole, on a dot boundary,
the longest match first: `might`, `might.value` and `mod.might` become
`abilities.MIG`, `abilities.MIG.value` and `mod.abilities.MIG`. It applies to the
target, the amount and the condition, and to a group written `@saves`. It is not
applied to the per-row arguments of `sum()` and `count()`, which are row names. A
name with no mapping is used as written.

**`rename-names.ts` cannot do this alone.** It renames a component id, which is one
segment, so it leaves `stats.might` untouched. This needs a sibling function on the
same tokenizer primitive, `nameSpans`.

### Q3. How a value converts to the field it lands in

One function decides, and both the preview and the write use it, so what the player
sees is what is stored.

| Field | What is written |
| --- | --- |
| **Level** | A position. The value is matched to the field's level names first, ignoring case, so `"Second"` gives `2`. A number that matches no name is the position itself, so `0` is Spark. |
| **Number** | The number, held to the field's minimum and maximum as a typed one is. |
| **Number whose maximum each record sets** | The value is the *maximum*, and the count starts full: `3` gives `3 / 3`. Text is read as a formula, with its names translated, so where Might is 3, `might` gives `3 / abilities.MIG`. Where it cannot be worked out, only the maximum is written. |
| **Toggle** | `yes` or `no`. Text counts where it is a spelling a note already accepts. |
| **Text** | The text, trimmed. A number is written as digits and a list is joined with commas. |
| **Modifier** | The entry's `modifiers` (Q7). |
| **Computed** | Never. It stores nothing, so it offers no mapping. |

- **A value that does not convert is left out, never guessed**, and the preview names
  it: `"Ninth" is not one of Level's names, so Level is left blank.` The rest of the
  entry is still added.
- **A number held to a bound says so:** `Uses holds at most 5, so 8 was written as 5.`
- **A wikilink or a line break in a value bound for the block is refused** (Constraint
  2). This is the new route into a fence, and it takes the shared sentence in
  `fenced-link.ts`. A `prose` field keeps its links, because the body is ordinary
  markdown.
- **A group name over 40 characters is refused**, as a typed one is.
- **Level numbers can be one off, and nothing can detect it.** If the names start at
  First with no Spark, level 1 is stored as position 1, which is Second. The layout
  editor therefore shows a worked example under the mapping, taken from a real entry:
  `Ember lash: 0 becomes Spark.`

### Q4. Which file extension, and does it sync

**Superseded by `docs/features/compendium-file-type.md`.** A file now ends in `.sheetbook`, which Obsidian lists and
opens in the compendium editor. `.json` is still read and saved in place. What follows is why it was `.json` while no
editor existed. What it says about syncing still holds.

**`.json`.**

- **By hand is the only way to write one in this run**, and any code editor checks
  JSON as it is typed. An extension of our own would get no such help.
- **Our own extension would gain nothing until an editor exists.** Obsidian lists a
  file where some view opens its type (`Plugin.registerExtensions(extensions,
  viewType)`, `obsidian.d.ts`, since 0.9.7). Run 2 brings the first view that could.
  Registering `json` itself would claim every data file in the vault, and it throws
  where another plugin already has it (`src/layouts.ts`). So nothing is registered.
- **It can change later without touching a character**, because a tie holds no path.
- **A compendium is never offered as a layout.** Layouts still accept `.json`, but
  only directly in the layout folder, and a compendium's files sit in a folder of
  their own.

**It does not sync by default, and no other choice would clearly do better.**
Obsidian's help lists images, audio, videos and PDFs as synced by default, and says
"To sync additional file types, toggle the `Sync all other types` option"
([Sync settings](https://help.obsidian.md/sync/settings)). Its
[Accepted file formats](https://help.obsidian.md/file-formats) page lists no JSON.
Whether a plugin's own extension counts as "other" is still unanswered in
`docs/features/visible-layout-files.md`. The same page gives a limit of 5 MB a file
on the Standard plan, which is a reason to split a large book.

The guide page says two things plainly: turn on **Sync all other types** on every
device, and turn on the setting that shows every file type to see the files in
Obsidian. Obsidian's help now calls that setting **Show all file types**. Our README
calls it **Detect all file extensions**. The build checks the name in the app before
writing it.

### Q5. When files are read

| Moment | What is read |
| --- | --- |
| Obsidian starts, or a sheet opens | Nothing |
| A picker opens, or a picked record is opened | The system the layout names |
| The layout editor's **Layout** panel is shown, for any layout | Each folder's `system.json`, for the menu |
| A layout that names a system shows its own reports | That system |

- **The result is kept for one system, the last one used**, until a file changes, the
  folder setting changes or the plugin unloads.
- **What makes it stale:** the vault's `create`, `modify`, `delete` and `rename`
  events for a path under that folder. They are registered in `onLayoutReady`, as
  `layout-file-events.ts` does. The next use re-reads only files whose modified time
  or size changed.
- **An open picker keeps the list it opened with**, so rows never move under a
  finger. An open layout editor re-reads and redraws its reports.
- **`Vault.cachedRead`**, which `obsidian.d.ts` recommends "if you only want to
  display the content to the user".
- `.json` files whose path has a part starting with a dot are not in Obsidian's
  index, so they are never seen.

### Q6. Is the picker fast enough on a phone

**Nothing has been measured on a phone.** What follows ran on this Mac (Apple M5
Pro) with invented entries, in Node 24 and headless Chrome. The last column was measured
on the same computer slowed six times, by Chrome's own CPU slowdown, and not on a phone.

| Step | 1,500 entries, 1.5 MB | 34,000 entries, 46 MB | The larger, computer slowed six times |
| --- | --- | --- | --- |
| Parse, index and sort | 3 to 4 ms | 70 to 92 ms | 424 ms |
| Filter on one letter | under 0.1 ms | 0.7 ms | 4.4 ms |
| Draw 100 rows | 1.5 ms | 1.4 ms | 10 ms |
| Draw every row | 22 ms | 70 ms for 5,000 | 503 ms for 5,000 |
| Memory kept | 2 MB | 57 MB | not measured |

Reading files from a phone's storage was not measured either.

**Saying what is wrong can cost more than the row.** A modifier is checked by drawing a
copy of the sheet with the record on it (Q7), about 9 ms each on the PF2e starter with 60
records, and twice where its condition does not hold today. Its amount and condition are
worked out first on a copy that is not drawn, about 2 ms more. Measured on this Mac in
headless Chrome, with those 60 records and 1,000 entries whose modifiers all read two
values, a third of them with such a condition, for a page of 100 rows never drawn before.
The last column was measured on the same computer slowed six times, not on a phone:

| Step | No modifiers | Every one checked | Checked, computer slowed six times |
| --- | --- | --- | --- |
| Longest wait before a frame, drawn in turns | 5 to 7 ms | 18 to 28 ms | 90 to 130 ms |
| First rows on screen | 7 to 17 ms | 20 to 47 ms | 120 to 265 ms |
| All 100 rows | in the first frame | 1.8 to 1.9 s | 12.3 to 13.1 s |
| The same rows again | in the first frame | in the first frame | in the first frame |

So a page is drawn from the top in turns of one frame, and a keystroke stops it. A row is
never drawn without its mark, so no mark arrives late, moves a row or is taken back.

**Only drawing grows badly, so the design caps it.** The picker draws at most 100
rows, with **Show 100 more** under them. Its speed while typing then does not depend
on the size of the compendium. Parsing is shown rather than hidden: the modal opens
at once with "Reading the compendium…" and yields between files.

### Q7. Modifiers the Record set cannot take

**A modifier is never dropped in silence, and "while on" never becomes "always".**
The reason appears in the preview before the pick, and in the notice after it.

| Case | What is written | What the player is told |
| --- | --- | --- |
| No modifier field | The record without them | Spells has no modifier field, so "armor += 2 as ward" was left out. |
| "While on" and no switch | The record without that one | "armor += 2 as ward" applies while on, and Spells has no field that turns picked modifiers on, so it was left out. |
| The sheet has no such value | The modifier, as a part of the cell | The sheet has no value called "armor", so "armor += 2 as ward" changes nothing. |
| The value exists but takes no modifiers | The modifier, as a part of the cell | Armor class does not take modifiers, so "armor_class += 2 as ward" changes nothing. |
| The amount or condition cannot be worked out here | The record without that one | The formula's own sentence, then "so it was left out". |

- **The third and fourth are written because they are harmless and stay marked.** §5 lets
  such a push change nothing, and the record's own modifier popover already says so. It
  uses one sentence for both cases, "does not take modifiers", which this run leaves
  alone. The modifier starts working if the layout gains the value.
- **The last is left out because writing it would do harm.** An amount that will
  not evaluate turns the target into an error, so one bad entry would take down the
  armor class. An amount that reads what it changes does the same, directly or through any
  value between: `armor += speed`, where Speed reads the armor class, "would leave Armor
  class and Speed with no value".
- **It is left out exactly when the same modifier typed into the record would put a new `?`
  on the sheet.** The check draws a copy of the sheet nobody sees, with the record on it,
  and compares it with a copy without the change. It draws and does not only work values
  out, because whether a value works can depend on which is asked for first, and the order
  a sheet asks in is the order it draws in. The sheet on screen is never asked, so opening
  the picker changes nothing on it, and a `?` another record already causes is not blamed on
  a new one. The copy is drawn as the reader has the sheet, sorted lists included, since a
  sort changes the order values are asked in. Marks are compared by their place in a
  component, so one that appears as another goes away is seen. In a list a mark is
  known by its record or row, since a change can turn a sort round, and a record that opens
  a group moves the ones under it. Three things are
  stricter than that rule:
  - **An amount is judged as if its condition held.** `armor += 10 / might when might > 0` is
    left out while Might is 0, though typed it would work.
  - **Every branch is read**, below, so a modifier that works today is left out where
    another branch could never work.
  - **The change's own amount and condition must work out and suit the value**, even where
    typing it would add no `?`. `armour.heavy += 2` adds to a tick, `hp.temp >= true` is
    no number of points, and a value already at `?` cannot look worse.
- **The amount and the condition are judged with the record on the sheet and without the
  change**, since either may count or total the list the record goes in. Picked into an
  empty list, `armor += 6 / count(spells)` is written, and so it is typed. The full count a
  formula gives a maximum is worked out the same way. This copy is worked out first
  without drawing (Q6), and what it accepts stands. A failure on it only counts when
  a drawn copy fails too.
- **Every branch is read, taken today or not.** `if()`, `&&` and `||` stop early, so
  working a change out today says nothing of the rest. The amount and the condition are
  read whole, and the modifier is left out where any part names a value, a function or a
  list the sheet does not have (`Unknown name "luck"`), or the value it changes
  (`it reads "armor_class", the value it changes`). So is one that calls a function with
  the wrong number of arguments, or uses `mod.self`, which a record's modifier has none of.
  A function the layout defines is read the same way, every branch of its body and every
  function it calls. The sentence is
  the one the sheet would give, whichever branch the mistake is in.
  `armor += if(might >= 99, armor, 1)`
  works today and would turn the armor class into `?` the day Might reaches 99, so it is
  left out. Whether a name exists is the sheet's own lookup to say, so
  `abilities.MIG.value`, `mod.speed`, the record's own fields and a blank card all pass.
- **A change that reads its own target is left out even where that value takes no
  modifiers**, though the fourth row of the table would write any other. `plain += plain`
  could never work, whatever the layout gains.
- **Limits, in a branch or condition not reached today.** Each of these is written, and the
  target shows `?` on the day the branch is taken, until the record is changed or the branch
  is left again. Nothing in the note is lost.
  - **Any value modifiers can move, and any `mod.` total.** Two values that each wait on
    modifiers can fail on one another without either reading the target, and which fails
    depends on the order the sheet draws in.
  - **A division by zero, or a value of the wrong type**, as in `if(might >= 99, Active, 1)`.
  - **A blank card.** `if(might >= 99, shield, 1)` passes while Shield is blank, since it may
    be filled in by then. If it is still blank on that day, the target shows `?`.
  - **A misspelled name inside `sum()` or `count()`.** It may be a field of rows that are not
    there yet, so it is not judged.
  - **The target read inside `sum()`** over a list that is empty today, for the same reason.
- **Entries added at once are judged together, at Add.** Two that each work alone can close a
  loop between them: `speed += swim` and `swim += speed`, where both values take modifiers and
  sit below the list. So each chosen entry is turned into a record in the order it is
  written, on the sheet as the ones before it leave it, which gives what picking them one
  after another gives: the second is written without that modifier, and the notice after the
  pick says so in the preview's words. The row and the preview go on judging each entry
  alone. **Every entry that carries a modifier and has any entry ahead of it is judged
  again**, and so is one with a maximum written as a formula. A record with no modifiers
  moves values too: what `count()` and `sum()` come to, and its own computed fields. The
  first one, and any with neither, keep the record they had, so a single entry, or several
  without modifiers, cost nothing more. Twenty that all carry one took 0.5 s to add, on
  the sheet Q6 measures, and 3.3 s with the computer slowed six times.
- **"While on" becomes the cell's own condition:** `when Active`. Where the entry has
  a condition too, both hold: `when Active && (abilities.MIG >= 3)`.
- **The switch must be a toggle whose key a formula can read.** `In use` holds a
  space, so the layout editor reports it.
- With two modifier fields, the first takes them.

The layout editor reports the first two cases once per Record set, with a count:
`4 spells carry modifiers, and this list has no modifier field. Add a modifier field to keep them.`

### Q8. Layout edits and missing names

- **Renaming a field's key** keeps its mapping. `from` and `whileOn` sit on the field, and
  the existing migration rewrites the key in the notes. The switch is the exception
  (below).
- **Removing a field** removes its mapping. Existing records keep the line, as today.
- **Changing a field's type** keeps `from`, and the new type's conversion applies.
  `whileOn` on anything but a toggle is reported.
- **Renaming a component's id** also rewrites the right-hand side of `names`, in the
  same write and undo step (`editor/id-rename.ts`), as it does a promoted field's
  name.
- **JSON mode** can break any of these, so all of them are reported.

**A name that is missing is reported and never cleared.** The stored value stays in
its menu, marked as missing, so putting the file back repairs the layout.

| Missing | What the layout editor says |
| --- | --- |
| The system | No compendium called "emberfall" is in "Sheetsmith compendiums". Put its folder back, or choose another. |
| The kind | Emberfall has no kind called "spell". Choose one it has. |
| Modifiers with nowhere to go | 1 spell carries modifiers, and this list has no modifier field. Add a modifier field to keep them. |
| "While on" modifiers with no switch | 1 spell carries modifiers that apply while on, and this list has no field that turns them on. Add a toggle and tick "Turns picked modifiers on" to keep them. |
| A mapped field | Spell has no field called "casting", so Casting time stays blank. Choose another, or clear it. |
| A template field | This text names "{stronger}", which Spell does not have, so that line is never written. Correct the name, or take the line out. |
| A name no value answers | Emberfall's modifiers use "ward_bonus", which this layout has no value for. Match it to one under Names. |
| Two switches | Active and Raised both turn picked modifiers on. Only Active is used, so untick Raised. |
| A switch that is not a toggle | Active turns picked modifiers on, but it is not a toggle. Make it one again, or tick another field. |
| No system, while a list still names a kind | This layout names no compendium, so "From compendium" is not drawn. Choose one under Layout, or clear this. |

**On the sheet, From compendium stays when the system or kind is missing**, and the
picker opens on the sentence with its fix. A button that vanished would tell the
player nothing. None of this is a configuration error, so the list itself always
draws.

**A layout that names no system at all is different: nothing is missing, because nothing
is asked for.** A picked record keeps its tie, shows no source line, and reads no
compendium file. The Record set's own keys may still be there:

- **The button** is not drawn, since the host offers no service. **Add spell** is as today.
- **`compendiumKind` stays in the layout**, so naming the system again restores the button.
  The Record set's compendium fields stay visible while it is set, with the report above,
  so an author can clear it.
- **`Compendium entry` stays reserved while `compendiumKind` is set.** The notes may hold
  ties, and a field with that key would draw them as values to type over. Clearing
  `compendiumKind` frees the key.

#### Changing the switch field

A picked "while on" modifier is stored in the note as `when Active`. No layout edit
rewrites that text, so changing the switch can break records already picked. This was run
on the example sheet with the repo's real functions. Armor class should read 12 with
Active on, and 10 with it off or never set.

| Change | Active on | Turned off (`no`) | Never set |
| --- | --- | --- | --- |
| None, or unticking **Turns picked modifiers on** | 12 | 10 | 10 |
| Rename | Error | Error | Error |
| Remove | Error | Error | Error |
| To text | Error | Error | Error |
| To computed, with no formula yet | Error | Error | Error |
| To computed, with a formula | The formula decides | The formula decides | The formula decides |
| To number | 12 | **12** | 10 |
| To modifier | 12 | **12** | 10 |
| To level | **10** | 10 | 10 |

The error is `Row "Lantern ward": unknown name "Active".`, and the target shows `?`. One
record is enough, whether its switch is on or off. The changes to number, modifier and
level are worse in one way: the number is wrong and nothing says so.

**All three gestures ask first**, through the confirmation the editor already uses for a
removal that costs something (`context.confirm`). A notice afterwards would come once the
sheets had changed, and words on the checkbox are far from the key, the bin and the type
menu. It asks whenever the field is ticked, without searching the notes, since a search
that missed one would read as an all-clear.

| Gesture | When it asks | Button | The text |
| --- | --- | --- | --- |
| Rename | The new key commits, after its own checks pass | Rename | Rename "Active" to "Raised"? It turns picked modifiers on, and records already picked look for it by this name. Every value they change will show ? instead of its number, even where Active is off. Naming it "Active" again fixes them. |
| Remove | The bin is pressed | Remove | Remove the field "Active"? It turns picked modifiers on, and records already picked look for it. Every value they change will show ? instead of its number, even where Active is off. Adding a toggle keyed "Active" fixes them. |
| Type to text | The menu changes | Change type | Make "Active" a text field? It turns picked modifiers on, and no condition can read text. Every value that records already picked change will show ? instead of its number, even where Active is off. Making it a toggle again fixes them. |
| Type to computed | The menu changes | Change type | Make "Active" a computed field? It turns picked modifiers on. Until it has a formula, every value that records already picked change will show ? instead of its number. After that the formula decides for every record, not the player. |
| Type to number or modifier | The menu changes | Change type | Make "Active" a number field? It turns picked modifiers on. Records where a player turned Active off will count as on, and nothing on the sheet will say so. Making it a toggle again fixes them. |
| Type to level | The menu changes | Change type | Make "Active" a level field? It turns picked modifiers on. Records where Active is on will count as off, and nothing on the sheet will say so. Making it a toggle again fixes them. |

- **Cancel changes nothing.** The key or the menu goes back to what the layout holds before
  the question opens, as a refused rename does.
- **Changing it back to a toggle does not ask**, since that is the fix.
- **Unticking the box, or ticking another field, does not ask.** Existing records keep
  working. **One gap follows:** a field that used to be the switch is no longer ticked, so
  changing it later gives no warning. The separate run covers it.
- **JSON mode has no gesture to interrupt**, so **Apply** says it afterwards in a notice, as
  it does for reordered levels: the same text, with its question replaced by what was done,
  such as `"Active" was renamed to "Raised".`
- **Undo** in the layout editor takes each of them back, as it does today.

The texts live in one module, `src/editor/switch-change.ts`, which both callers use.

### The picker

**From compendium** sits beside **Add spell** in the list's foot and wears the same
clothes. **Add spell** is unchanged, bytes included. The button is drawn when the
Record set names a kind and the host offers the service. It is a write control, so a
snapshot and compare draw none.

**It opens an Obsidian `Modal`**, on the Snapshots modal's precedent, since a suggest
modal chooses one thing. From the top:

1. The title, **Add spells from Emberfall**. It is **Add spells** until the files are read,
   and where the system is missing.
2. **Search**, over names, ignoring case and accents. Every word must match.
3. **Filters**: a menu for Book, then one per `filter` field, listing the values
   found, in the sheet's words (below). **Chosen only**, disabled until something
   is chosen and drawn from the start, so the first tick moves no row. **Show replaced entries**, off,
   drawn only where some exist.
4. **The list**, by name. A row is a checkbox and a button holding the name, the book
   and the filter fields' values. The book is always there, so two entries with one
   name can be told apart.
5. **The count**, `Showing 100 of 342`, and **Show 100 more**.
6. **A bar that stays in view**: `3 chosen` and **Add 3 spells**. With none chosen they
   read `None chosen` and **Add spells**, which is disabled. Where some of the chosen are on
   the sheet already it says so, `2 chosen, 1 already on the sheet` (below), and the words
   wrap rather than push the button off the line.

**A mapped field uses the layout's words, in the row and in the filter menu.** Where a
filter field fills a field of this list it takes that field's name, and where it fills a
level field its values read as the level's names: the menu lists Spark, First and
Second, in that order, and never 0, 1 and 2. A value that does not convert, and a field
that fills nothing, keep the compendium's own words. **A bare number on a row takes its
field's name**, **Rank 1**, since a 1 alone says nothing. A level that shows its name is
left as it is, and the menu, which has the name over it, lists numbers alone. The host learns the words by asking
the component (`word`, below), once for each different value.

**The preview opens under its row** when the row's button is pressed, and one is open
at a time. It draws the record as it will be written: its name, its fields in the
layout's words, its prose, and every sentence from Q3 and Q7. One arrangement serves
every width, and nothing needs hovering or dragging. Pressing a row scrolls the list as
far as it takes to show the preview while its row stays in view.

**A search brings the results up** past the filters where those leave the list less than
half the room, as they do over a phone's keyboard. Changing a filter goes back to the top.

**Marks on a row**, each in words as well as an icon:

- **On the sheet**, or **On the sheet 3 times**, where records in this list hold its
  tie. It can still be chosen.
- **Same name on the sheet**, where a record of this list with no tie has the entry's name,
  ignoring case and outer spaces, however many do. It is a hint and nothing more: it
  writes no tie and changes no record. Where the entry itself is on the sheet the row says
  only that. A record tied to another entry of the same name is no match, whether or not
  that entry still exists, since its tie says what it is. A `Compendium entry` line that
  names no entry at all is not a tie, here as everywhere.
- **On the sheet as Ember lash (Core rules)**, where they hold the tie of an entry this
  one replaced, directly or through a chain. One entry can replace several: it names each
  one the list holds, once, as in **On the sheet as Cinder lash (Core rules, revised) and
  Ember lash (Core rules)**. Where the list also holds the entry itself, it reads **On the
  sheet, and as Ember lash (Core rules)**. Where the old book is absent its name is
  unknown, so it reads **On the sheet as core-rules/ember-lash**.
- **Replaced by Cinder lash (Core rules, revised)**, on a replaced entry, or **Replaced by
  Tide step (Core rules, revised) and Tide step, the long way (My table)**. Three or more
  read `A, B and C` (`series` in `parse/spelled.ts`). The book is in brackets because names
  and books may hold commas.
- **What is wrong**, where the preview has a sentence to say. It comes from the same list
  of sentences the preview and the notice show, so the three cannot disagree:

  | What the preview reports | On the row |
  | --- | --- |
  | A field left blank | **Range left blank** |
  | A maximum written whose count is left blank | **Uses count left blank** |
  | A number moved to its limit | **Uses moved to its limit of 5** |
  | A modifier left out | **1 modifier left out**, or **2 modifiers left out** |
  | A modifier that changes nothing | **1 modifier changes nothing**, or **2 modifiers change nothing** |

  With more than one, the row names the first and counts the rest: **Range left blank and 1
  more**. The first is the preview's first sentence: fields in the list's order, then
  maximums written as formulas, then modifiers in the entry's order. Modifiers with the
  same outcome are counted together, wherever they come, and the number after "and" is of
  the sentences left.

**Picking again is warned about, never blocked**, since some entries are taken more than
once. There is no question to answer.

| The row says | Its name | Once ticked, with the warning icon and at full contrast | The bar counts it |
| --- | --- | --- | --- |
| On the sheet | Muted | **On the sheet, adds another** | Yes |
| On the sheet 2 times | Muted | **On the sheet 2 times, adds another** | Yes |
| Same name on the sheet | Muted | **Same name on the sheet, adds another** | Yes |
| On the sheet as Ember lash (Core rules) | As usual, since it may be an upgrade | The same words | No |
| On the sheet, and as Ember lash (Core rules) | Muted | **On the sheet, and as Ember lash (Core rules), adds another** | Yes |
| Both "as Ember lash" and "Same name" | Muted | Two lines, each by its own row above | Once |

- **Unticking puts the line back.** The name stays muted while the row is ticked. Muted is
  the theme's muted color, at least 4.5:1, and never the only sign: the line says it.
- **A tick changes no row's height**, at any width, text size or length of name. Each line
  is laid out both ways at once and shows one, so the room for the longer is always there.
  The line runs under the chevron, which sits beside the name alone, so `Same name
  on the sheet, adds another` fits one line at 375 and up, and leaves no blank line under the
  shorter. A longer line, or a narrower screen, can still leave one.
- **The bar counts every chosen row**, those a search or a filter hides included. With none
  on the sheet already it reads `2 chosen`.
- **A screen reader hears one message for a tick**: the warning, then the count, as in `On
  the sheet, adds another. 2 chosen, 1 already on the sheet`. The words in the bar are not
  a live region, so the count is not said twice. The checkbox is described by what the row
  says of the sheet and by what a pick would leave out, with a stop between two lines: `On
  the sheet as Tide step (Core rules). Same name on the sheet`. So both are heard before the
  tick as well, and the words stay the same after it.

**Adding** closes the modal and appends every chosen record in one write, in the
list's order, to the note as it stands then. The first new record takes focus and
scrolls into view, without selecting its name, which is already a real one. The live
region says `3 spells added`. Where anything was left out, a notice lists it by
record.

**What changed while the picker was open** decides whether the pick is written:

| Change | Result |
| --- | --- |
| The note's text, by sync or another pane | Written, after what the note holds now |
| The note renamed or moved | Written, since the sheet still shows that note |
| The sheet now shows another note, or closed | Nothing written, and a notice says the character is no longer open |
| The layout edited, or the note now names another | Nothing written, and a notice says the layout changed, so open the picker again. The preview was made for the old one |
| The compendium's files | Written as the preview showed it |

**Keyboard.** Focus starts in Search where there is a hardware keyboard. Every control
is a tab stop. The down arrow leaves Search for the first row, the arrows move
between rows, Space chooses, Enter opens the preview, Mod+Enter adds from anywhere,
and Escape closes. Focus on a row or a checkbox is a 2px outline in the accent, which
forced colors keep. **Touch:** every row, checkbox and button is at least 44px tall on
a coarse pointer, and the bar stays above the on-screen keyboard.

**Empty and failed states.**

- Nothing matches: `No spells match.` with **Clear filters**.
- The kind has no entries: `Emberfall has no spells yet.`
- The files have faults: `2 problems in this compendium`, a disclosure above the list
  naming each. The good entries are listed as usual.
- The system or kind is missing: the sentence from Q8, and no list. A player has nothing
  there to choose from, so it says where: `Put its folder back, or choose another in the
  layout editor.` and `Choose one it has for this list, in the layout editor.`

### Who asks and who answers

Nothing outside Record set learns that it exists, and Record set never sees a file.

- **Record set calls `context.compendium.pick(request)`.** The request holds the
  kind, the noun, the ties already in this list, the names of its records that have none,
  a `convert` function that turns an
  entry into a record with its sentences, a `word` function that gives a field's or a
  value's name in the layout, and an `add` function that takes the chosen records.
- **`context.compendium.trial(id)`** draws a copy of the sheet for the component with that
  id, made when the button is pressed. `convert` asks it everything, and the sheet on screen
  nothing (Q7). `together` turns the chosen entries into records at Add.
- **A copy answers and does nothing else.** It loads no picture, asks the vault for no file,
  renders no markdown, sets no timer or listener, announces nothing and takes no focus. Its
  components are told that nobody sees the draw (`RenderContext.unseen`), so what a module
  keeps for the live sheet's next draw stays there: the field **Add** lands in, or an open
  panel.
- **The host answers with entries as plain data**: the tie, the name, the values by
  field id, and the modifiers with their names already translated, since `names` is
  the layout's.
- **`context.compendium.source(tie)`** resolves to the source line's facts.
- **`add` calls the component's ordinary `onChange`.** `RecordList.added` widens from
  `{ name }` to `{ name, fields?, body?, tie? }`. Stat block shares that type and
  passes only a name, as today.

| Module | Job |
| --- | --- |
| `src/parse/compendium.ts` | One file's text to a book, entries and problems, and many files to one system. Pure. |
| `src/parse/entry-template.ts` | Fill the body template. Pure. |
| `src/parse/open-fence.ts` | Whether a piece of markdown leaves a code block open. Pure. |
| `src/formula/translate-names.ts` | Replace whole names in an expression. Pure. |
| `src/formula/every-branch.ts` | What a change could never be worked out from, in any branch of it. Pure. |
| `src/view/sheet-trial.ts` | A copy of the sheet to try a record on, drawn where nobody sees it (Q7). |
| `src/compendiums.ts` | Find, read, cache and invalidate. The only module that touches the vault. |
| `src/components/picked-record.ts` | Convert an entry for a list of record fields (Q3, Q7). |
| `src/compendium-picker.ts` | The modal. |
| `src/editor/switch-change.ts` | What a change to the switch field does to records already picked, in words. Pure. |
| `src/editor/compendium-field.ts` | The Layout panel's section, the kind menu and the reports. |

Field ids and names from a file are held in a `Map` or read by own property, so a
field called `constructor` finds nothing inherited.

### Two cases walked through

**Ward training, which may be taken three times and lets the player choose what it
trains.** The player picks it, and later picks it again: the row says **On the
sheet**, and the checkbox still works. Each pick is its own record. They rename one
"Ward training (light wards)", rewrite another's text, and on the heavy one raise
Rank and add `armor_class += 1`, exactly as on a typed record. When it improves at a
later level the player edits the record that improved, and the other two do not move.
The plugin does not ask which ward it was: questions while picking are a later run.
The note is the second example under Q1.

**Rooftop runner, where the printed text is only an example.** The player picks it,
renames it "Nobody follows me home" and replaces the whole text. The tie stays, since
it depends on neither. The source line then reads "From Rooftop runner (Core rules)".
A player who wants no trace deletes that line in the note. One who starts from
nothing uses **Add knack**, as today.

## Config fields

On the Record set. All are hidden until the layout names a system, or while this Record
set still names a kind (Q8). **Pick from compendium comes first and alone**: the body text,
**Filled from** and **Turns picked modifiers on** are drawn once this list names a kind,
since until then there is nothing to fill a field from. One that already holds a value is
drawn all the same, so it can be cleared.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |
| `compendiumKind` | `compendium-kind` (new) | Pick from compendium | What this list's "From compendium" button offers, such as spells. Leave this blank for a list that is only typed by hand. |
| `compendiumBody` | `template` (new) | Text of a picked record | Markdown written under a picked record's fields. A name in braces, such as {text}, is replaced by the entry's value, and a line whose value is missing is left out. Changing this changes no record already picked. |

On each field, through `columnOptions.compendium` (new). The *field* declares it, so
the editor learns nothing about Record sets and a Table offers neither:

| Key | Control | Label | Description |
| --- | --- | --- | --- |
| `from` | Menu of the kind's fields | Filled from | The compendium field that fills this one when a player picks an entry. Leave this blank and it starts empty. |
| `whileOn` | Checkbox, toggles only | Turns picked modifiers on | A picked modifier that says "while on" applies only while this is on. Ticking it here clears it on any other field. |

In the **Layout** panel, a **Compendium** section after the bonus types and groups:

| Key | Control | Label | Description |
| --- | --- | --- | --- |
| `compendium.system` | Menu of the systems found | Compendium | The game this layout's lists can pick entries from. Choosing one adds a setting to each Record set. |
| `compendium.names` | Lines, `armor = armor_class` | Names | One line for each name the compendium spells differently from this layout. Without one, a picked modifier that uses the name changes nothing. |

In the settings tab, a row after **Character folder**:

| Key | Label | Description |
| --- | --- | --- |
| `compendiumFolder` | Compendium folder | Each folder in here is one game's compendium. A layout names a game, so moving this folder without its contents leaves "From compendium" with nothing to offer. Characters keep what they picked. |

## Data and file model

- **The note** gains no new syntax. A picked record is a `###` heading, a `sheet`
  block with the converted fields in the layout's order and then the tie, and the
  body. A field with no value writes no line, and one filled in later goes below the
  tie, as `writeFenced` does today.
- **Constraint 2.** Mapped values, the converted name and modifiers are checked for a
  wikilink before they reach a fence. A name goes in the heading, where a link is
  legal, and keeps it.
- **Constraint 3.** The plain **Add** path passes only a name and produces today's
  bytes. Nothing rewrites an existing record because a compendium exists.
- **Constraint 4.** Clearing `compendiumKind`, changing the system or deleting the
  whole folder changes no note.
- **Constraint 5.** The parser, the template and the name translation import nothing
  from `obsidian`.
- **The layout.** All new keys are optional and written only when set. `compendium`
  follows the other top-level keys: a value that is not an object refuses the layout,
  while what it says is reported. `names` that holds anything but strings is reported.
- **Older versions of the plugin** keep the layout's keys, which they carry verbatim,
  and keep the tie, which is undeclared to them.
- **The plugin never writes a compendium file in this run.** Run 2 does, within limits
  (`docs/features/compendium-entry-editor.md`).

## Acceptance criteria

### Held by tests

- [x] `compendium.test.ts` parses the four example files in this document, extracted
      from it, and finds 10 entries, 3 books and no problem.
- [x] `compendium.test.ts`: one unparseable file, one entry with no id, one wrong value
      and one bad modifier each lose only themselves, and each names its file and fix.
- [x] `compendium.test.ts`: an undeclared field, a duplicate id, a disagreeing book
      name, a `replaces` loop and a `replaces` naming an entry its present book lacks
      are each reported.
- [x] `compendium.test.ts`: the example without `core-rules.json` reports no problem.
      `core-rules/ember-lash` leads to Cinder lash and `core-rules/lantern-ward` to the
      revised Lantern ward.
- [x] `record-set.test.ts` holds each source line, two replacements included, and
      `compendium-picker.test.ts` the mark for an absent book.
- [x] `compendium.test.ts`: `core-revised/lantern-ward` replaces by id, `cinder-lash`
      and `long-tide-step` by `replaces`, a chain shows only its last entry, and two
      unrelated books sharing a name both show.
- [x] `compendium.test.ts`: `core-rules/tide-step` leads to both of its replacements. With a
      third book replacing one of them, it leads to that branch's last entry and the other
      branch's. A chain that parts and meets again names its last entry once.
- [x] `compendium-picker.test.ts`: with two replacements both rows show and the old one is
      behind the switch. "Replaced by" is held for one, two and three. "On the sheet as" is
      held for one entry replacing one, replacing two that are on the sheet, and with the
      entry itself there too.
- [x] `compendium-picker.test.ts`: an entry on the sheet once, or more than once, has its name
      marked as muted and can be chosen. `styles.test.ts` holds the muted color.
- [x] `compendium-picker.test.ts`: ticking each row of the warning table gives its words and
      the warning icon, unticking puts them back, and "as Ember lash" keeps its words and its
      name. `styles.test.ts` holds that both ways of a line share one place.
- [x] `compendium-picker.test.ts`: the bar counts the rows on the sheet and the same-name
      rows, not replaced versions, and counts a chosen row a search hides.
- [x] `compendium-picker.test.ts`: "Same name" ignores case, outer spaces in either file and how
      an accent is encoded, tells an accented letter from a plain one, reads the same for
      two records, gives way to "On the sheet", and is not given by a record tied to another
      entry or to one that is gone. Opening and ticking leave the note's bytes as they were.
- [x] `compendium-picker.test.ts`: each tick writes the one live message once, the warning and
      then the count. The checkbox is described by the same words before and after it, a stop
      between two lines and "1 modifier left out" among them, and no line is said twice.
- [x] `compendium.test.ts`: a name of spaces loses that entry, a name with `\n` or `\r\n`
      reads with a space, and both are reported. The picked record's heading is one line.
- [x] `compendium.test.ts`: ids and fields named `__proto__` and `constructor` resolve
      to nothing inherited.
- [x] `picked-record.test.ts` holds every row of Q3's table, level 0 to the first name
      and a level named by text included, and the sentence for each value left out.
- [x] `picked-record.test.ts`: a wikilink and a line break are refused in every mapped
      field type and in a modifier, and a wikilink in prose is kept.
- [x] `picked-record.test.ts` holds all five rows of Q7, each with its own sentence. "While on" with no switch never
      produces a part without a condition.
- [x] `picked-record.test.ts`: an unknown name, function or list, and the value it changes, are refused
      in either branch of an `if()`, behind `&&` and `||`, and in the condition. `abilities.MIG.value`,
      a `mod.` name, a blank card, the record's own fields, and `sum()` and `count()` over a list
      with its own names are accepted. `every-branch.test.ts` holds the rule itself.
- [x] `picked-record.test.ts`: a wrong number of arguments, `mod.self`, `count(self)`, a function
      read as a value, and a function that reads the target or an unknown name are refused with
      one sentence, whether or not that branch is taken. `every-branch.test.ts`: that sentence
      is the evaluator's own.
- [x] `sheet-trial.test.ts`: a picked modifier is left out exactly when the same one typed adds a
      `?` to the real view, on the 5e and PF2e starters and on two cards above and below the
      list. Asking puts no question to the sheet on screen, and calls none of its callbacks. A
      `?` that appears in a component as another goes away counts as new.
- [x] `sheet-trial.test.ts`: a pair that closes a loop, either way round, and three that do,
      added at once, leave the note and the notice that adding them one after another leaves.
      So does an entry with a modifier after one with none, where the amount counts or totals
      the list or a computed field divides by what it changes. One entry, and any that carry
      no modifier and no formula maximum, draw no copy at Add.
- [x] `sheet-trial.test.ts`: the three things Q7 names as stricter are left out though typing them
      adds no `?`, and the sentence names the values that would go, not their component.
- [x] `sheet-trial.test.ts`: into an empty list, an amount or a condition that divides by
      `count(spells)` or `sum(spells, Level)` is written, as it is typed.
- [x] `sheet-trial.test.ts`: in a sorted Record set and a sorted Table, a change that turns the
      order round is not blamed for a `?` that moved with its entry, and is for a new one. In a
      grouped list that is not sorted, a new record's `?` is seen where another's stood.
- [x] `sheet-trial-quiet.test.ts`: over sheets holding every component, a trial starts no
      picture load, reads nothing from the vault, renders no markdown, leaves no timer,
      observer or listener, announces nothing, writes nothing and takes no focus. It draws the
      errors and the `?` marks the sheet draws, and asks for values in the sheet's own order
      under a sort, a collapsed group and an open record. An open panel stays the live sheet's.
      Each component's own test holds that a landing after **Add** does too. No component
      module holds a collection or an object at its top level that is not listed as harmless.
- [x] `pool.test.ts`: a press on a pool leaves no window listener behind, released or canceled.
- [x] `picked-record.test.ts`: each of the row's five wordings, and the first with a count of the
      rest. `compendium-picker.test.ts`: the row says it, and a bare number takes its field's name.
- [x] `picked-record.test.ts`: a body with a line starting `## ` or `### `, inside a code
      block or not, or opening a `sheet` block, writes one record, and re-reading the note finds the same sections
      and records plus that one.
- [x] `picked-record.test.ts`: prose that opens a code block with backticks or tildes and
      never closes it writes a body that ends outside one, and closed prose gains nothing.
- [x] `entry-template.test.ts`: a line with a missing value goes, no double blank line
      is left, and unknown braces stay as text.
- [x] `translate-names.test.ts`: whole names on a dot boundary, `.value`, `.left`,
      `mod.` and `@group`; `might` never touches `mighty`; per-row arguments and text
      that does not tokenize come back unchanged.
- [x] `record-set.test.ts` writes the three notes shown under Q1 byte for byte, the
      second by three picks and then the renames, new text, Rank and modifier it shows.
- [x] `record-set.test.ts`: ticking Active on the first gives the block shown under Q2,
      and the tie is read wherever its line sits.
- [x] `record-set.test.ts`: every field edit, rename, removal of a sibling and reset
      leaves the tie's line byte-identical.
- [x] `record-set.test.ts`: a field keyed `compendium entry` is refused only while a kind
      is named.
- [x] `record-set.test.ts`: plain **Add** writes today's bytes, with and without a kind.
- [x] A layout with no compendium keys round-trips byte for byte, its sheet's DOM equals
      the one drawn before this feature, and drawing and editing that sheet reads nothing
      in the compendium folder. Run over the three starters.
- [x] `compendium-field.test.ts`: with such a layout open, the **Layout** panel reads the
      `system.json` files and no other compendium file.
- [x] `compare` marks nothing for a record that differs only in its tie, and a snapshot
      draws neither the button nor the source line.
- [x] `compendiums.test.ts`: no read before first use, one read for two uses, and a
      re-read of only the changed file after each of the four vault events.
- [x] `compendium-picker.test.ts`: with 34,000 entries no more than 100 rows are drawn
      before **Show 100 more**, whatever is typed.
- [x] `compendium-picker.test.ts`: search, each filter, both switches, every mark, each
      empty and failed state, and choices surviving a change of filter.
- [x] `compendium-picker.test.ts`: a filter mapped to a level field lists the level's names
      in level order, and its rows say Spark and not 0. An unmapped one is unchanged.
- [x] `compendium-picker.test.ts`: the whole pick is made with keys alone and with clicks
      alone. No handler listens for hover or drag.
- [x] `compendium-picker.test.ts` holds each row of the table of changes while the picker
      is open: which write, to what text, and each notice.
- [x] `compendium-field.test.ts`: each row of Q8's table is reported and clears nothing. The
      new fields are absent where the layout names no system and the list no kind.
- [x] `compendium-context.test.ts`: with the layout's system removed, a
      picked record keeps its bytes through an edit, opening it draws no source line and
      reads no compendium file, and the button is absent.
- [x] `record-set.test.ts`: in that state a field keyed `Compendium entry` is still refused
      while `compendiumKind` is set, and allowed once it is cleared. `compendium-field.test.ts`:
      the fields and their report are drawn, and clearing works.
- [x] `switch-change.test.ts` runs every row of the switch table through the real sheet, on,
      off and never set, so the warnings cannot drift from what happens.
- [x] `list-fields.test.ts`: renaming, removing and each type change of a ticked field asks
      with its exact text before anything is written. Cancel leaves the layout and the
      control as they were. An unticked field, and a change back to toggle, never ask.
- [x] `list-fields.test.ts`: unticking, or ticking another field, does not ask, and
      `switch-change.test.ts` shows a picked record still working after it.
- [x] `json-apply.test.ts`: applying each of the three changes to a ticked field gives its
      notice, and applying anything else gives none.
- [x] `id-rename.test.ts`: `names` follows a renamed component id in one undo step.
      `layout-editor.test.ts` holds the one step.
- [x] `contract.test.ts` covers the two new kinds and the `columnOptions` flag.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass.

### Held by the harness

Each in light and dark, and at phone width (380, `platform: 'phone'`):

- [ ] `compendium-picker`: the list with every mark, two chosen, and the bar in view.
      *Shows four of the five marks. "Same name on the sheet" is in `compendium-picker-again`.*
- [x] `compendium-picker-focused`, in light, dark and forced colors, at desktop width only: the
      keyboard on a ticked row's checkbox, its outline in view.
- [x] `compendium-picker-preview`: Lantern ward open, showing its modifier and a value
      left out.
- [x] `compendium-picker-several`: a row naming the first thing wrong and counting the rest,
      and a bare number under its field's name.
- [ ] `compendium-picker-again`, and in forced colors at desktop width: a muted row, a ticked
      one, a same-name one, one of each other row of the warning table, and the bar's count
      beside its button.
      *At phone width the list ends partway through Tide step, so its lines and the "On the
      sheet, and as…" row are below the fold. The desktop view shows every row.*
- [x] `compendium-picker-empty` and `compendium-picker-problems`.
- [x] `sheet-record-set-compendium`: the foot with both buttons and the sort button, and
      an opened record with each of the source lines. At 380 nothing is clipped.
- [x] `editor-switch-warning`: the rename question over the editor.
- [ ] `editor-compendium`: the Layout panel's section, and a Record set's fields with one
      report of each kind.
      *Neither the report of "while on" modifiers with no switch nor the missing-system report
      is in an editor view. `compendium-field.test.ts` holds the first.*
- [ ] Every shot that existed before is unchanged, apart from the settings tab's new row and
      the editor views that show the Layout panel, where the new section moves down what
      follows it.
      *The Layout row in the editor's tree also changed, and now ends "the modifier groups and
      the compendium", so it shows in the other editor views.*

### Held by `npm run vault:check -- compendium`

- [x] Open the fixture and press **From compendium**. Search "lash", choose Cinder lash,
      choose Lantern ward, then Add. The note gains exactly two records, and the bytes
      before them are unchanged.
- [x] Turn on Active on the picked Lantern ward. Armor class rises by 3. Turn it off, and
      it returns.
- [x] In the layout editor, rename Active on Spells. The question appears. Cancel, and the
      layout file is byte-identical.
- [x] Pick Ward training three times and edit one. The other two keep their bytes.
- [x] Pick an entry, open the picker and tick it again: the words, the icon and the bar
      change, the row's height does not. Type a record with an entry's name through **Add
      spell**, and its row says so. Opening and ticking leave the note byte-identical. The
      same by tapping, under mobile emulation.
- [x] The same pick by keyboard alone, and again under mobile emulation by tapping.
- [x] `core-rules.json` is taken away while the sheet is open. The record tied to
      `core-rules/ember-lash` says Cinder lash replaced it, the one tied to
      `core-rules/tide-step` names both of its replacements, the picker reports no new
      problem, and the note does not change.
- [x] The folder holds a broken file. The good entries are offered and the problem is
      named.
- [x] A screenshot of the picker and an opened record in the four theme combinations.

### Checked by the owner

- [ ] On a real phone: open the picker, search and add. Say whether it feels fast, since
      nothing here measured one.
- [ ] Whether `.json` files reach a second device with **Sync all other types** on.

### The vault fixture

Only in the throwaway vault, built from this recipe. The vault's copy may be tried on by
hand: each check reads the files as built, and the runner puts the copy back.

- `Sheetsmith compendiums/Emberfall/` with the four example files, exactly as above,
  plus `broken.json` holding `{ "book":`.
- `Sheetsmith layouts/Compendium variations.sheetsmith`: the example layout, plus a
  third Record set, **Loose spells**, with kind `spell`, no modifier field and no
  switch.
- `Characters/Compendium.md`: `sheet-layout: Compendium variations`, Might 6, one spell
  typed by hand called "Ember lash", one record tied to `core-rules/ember-lash`, one
  tied to `core-rules/gone`, one tied to `core-rules/tide-step`, and one whose tie sits above its last field.
- **What to press:** Cinder lash says it is on the sheet as Ember lash. With **Show
  replaced entries** on, Ember lash says **On the sheet** and not twice, since the hand-typed
  one has no tie. Tick Ember lash, and its line warns. Lantern ward in **Loose spells** says its modifier was left
  out. The record tied to `gone` says its entry is missing. Salt oath raises Armor
  class by 3.

## Docs edits `/land-it` writes

`docs/features/starter-layouts.md` is left alone.

**SPEC §1.** "Every rule specific to a system lives in the layout the user builds."
becomes "Every rule specific to a system lives in the layout the user builds, or in a
compendium that layout names."

**SPEC §2, Component.** "every rule lives in the layout" becomes "every rule lives in
the layout or in a compendium it names".

**SPEC §2, Record.** "One entry in a Record set: a name…" becomes "The unit of a Record
set: a name…".

**SPEC §2, a new term after Stat block:**

> **Compendium.** Game content the user keeps in their own vault, which a character picks from instead of typing each record by hand (`docs/features/compendium.md`). It covers one **system**, the game, which declares the **kinds** of thing it holds, such as a spell or a feat, and each kind's fields. A **book** is one source within the system, homebrew included. An **entry** is one thing in a book, of one kind. Picking an entry copies it into a Record set as a **Record**, which is the character's from then on. The plugin ships no compendium (§11). *Avoid* **library**, which is the layout's function library. Say "compendium entry" wherever a **Palette entry** or a Card set's entry could be meant.

**SPEC §11, Bundled rules content.** "No spell lists, no item databases, no SRD import."
becomes the text below. The rest of the bullet stays, including the condition on what a
bundled layout may ship.

> The plugin ships no spell lists, no item databases and no SRD. **It may read content the user holds in their own vault**, which is a **compendium** (§2, `docs/features/compendium.md`). The reasons below are about distributing game data, and none applies to files the user supplies.

**SPEC §11, Level-up automation:**

> **Level-up automation.** It means the plugin deciding what a character gains and writing it. A compendium does not change that: the player picks every entry, and a compendium never changes a character by itself.

**SPEC §11, D&D Beyond:**

> **Importing from D&D Beyond** or other external services. This bars connecting to such a service to import from it, not reading a file the user already has.

**SPEC §13, resolved.** The last paragraph carries this document's answers:

> - **Whether the plugin may read game content, when §11 bars shipping it.** §11 barred "spell lists, item databases, SRD import" without saying whose, so it read as barring the user's own files too. **Against reading any:** the file format becomes something the plugin must keep reading, and a second place a system's rules can live beside the layout. **For:** §11's reasons are the maintenance, licensing and updating of game data, and all three fall on whoever distributes it. Without this, a player retypes every spell, and homebrew has nowhere to live but one character's note.
>
>   Resolved: **the plugin ships no game content, and may read content the user holds in their own vault** (`docs/features/compendium.md`). That content is a **compendium**: one folder per game system, holding JSON files, with homebrew as a book like any other. A layout names one system, and a Record set names the kind it picks from. **A picked record is a copy.** It belongs to the character, stays editable in full and remembers which entry it came from, so changing or removing a compendium changes no character. The format's upkeep is the accepted cost. **What stays closed:** bundled content, level-up automation, and importing from external services (§11).
>
>   An entry is identified by its book's id and its own, `core-rules/ember-lash`, both written by the author, so a corrected name breaks no tie. A picked record holds that as a `Compendium entry` line in its `sheet` block, a key no field may take while its Record set names a kind. The files are `.json`, since they are written by hand and shared, and nothing in a note depends on the extension.

**SPEC §13, a new open entry:**

> - **Whether the plugin may download a compendium when the user asks for one.** Open. **For:** content has to be easy to get, or few people will use the feature. **Against:** the README promises no network requests, and Obsidian's developer policies require network use to be disclosed. It is decided with the import and SRD work, not by `docs/features/compendium.md`, which makes no network request.

**`docs/features/record-set.md`, Deliberately not doing:**

> - ~~**Compendium or content-library features.** §11.~~ **Since taken** by `docs/features/compendium.md`: §11 bars shipping game content, not reading the user's own. A picked record is an ordinary record of the character's, so the layout still declares none.

**README, Privacy.** One more bullet in the list of what is read:

> - **The compendium folder**, to offer its entries on a sheet whose layout names a compendium, and to list the games it holds in the layout editor.

**README, the hidden-files setting.** The app has renamed it, so the sentence becomes:

> Without the plugin, layout files stay hidden unless **Settings → Files and links → Show all file types** is on. Older versions of Obsidian call it **Detect all file extensions**.

**Consequences the approval did not list**, for the owner to see here first:

- SPEC §3 gains a short **Compendium files** section. §4.2's Record set entry gains the
  four keys and the reserved line, and §4.3 gains the `compendium` key.
- SPEC §7 and `CLAUDE.md` count the settings tab's preferences as three. They become
  four.
- `docs/UI.md` §9 gains a row for the picker.
- `site/components/record-set.md` gains a **Pick from a compendium** item, and its
  generated settings table gains the new fields.
- `site/guide/compendium.md` is a new page: the folder, `system.json`, a first entry,
  homebrew, replacing an entry, modifiers and names, the layout's settings, and syncing.
  It uses this document's invented example. `site/.vitepress/sidebar.ts` lists it.

## Commit boundaries

Before these, one fix of its own: `fix: Stop a Pool's window listeners outliving its card`.
`src/components/pool.ts` and its test. The live sheet had the leak before this feature.

1. `feat: Read a compendium's files`. `parse/compendium.ts`, `compendiums.ts`, the
   folder setting, and their tests.
2. `feat: Let a layout name a compendium`. The `compendium` key, the Layout panel's
   section, `translate-names.ts` and the id rename.
3. `feat: Fill a record from a compendium entry`. `picked-record.ts`,
   `entry-template.ts`, the wider `added`, the reserved key, and the Record set's config
   fields with their reports.
4. `feat: Pick records from a compendium`. The service, the button, the modal, its
   styles and its harness views.
5. `feat: Say where a picked record came from`. The source line and its harness view.
6. `test: Check the compendium in the vault`. `vault-check/checks/compendium.mjs`.
7. `docs: Record the compendium`. The edits above, the guide page and the Record set
   page.

## Deliberately not doing

**Later runs, by the brief:** an editor for entries (run 2,
`docs/features/compendium-entry-editor.md`), importing a file from elsewhere (run 3), and
an SRD compendium with starters that use one (run 4).

**Later, with no run yet, by the brief:** refreshing a picked record on request, saving a
typed record as an entry, entries that bring other entries, questions while picking,
Tables and Stat blocks, notes as a second source, limiting a character to certain books,
and formulas inside the mapping.

**In a separate run before this ships:** the fix for changing the switch field, covering
typed conditions too. This run warns.

**Not in this run:** the `sheet` code block typed into a record's text, which the sheet
accepts today and which then stops that record from being read.

**Cut here:**

- **Telling the player that a newer version of a picked entry exists**, on the sheet. The
  picker shows it, and a record says it only where its own entry is gone. Offering it on the record belongs with refreshing.
- **Asking before the picker closes with entries chosen**, by the owner's decision. Escape,
  a tap outside, the X, a phone's swipe and going back all close it, and the choices go.
- **A quantity in the picker.** Taking an entry three times is three picks.
- **An undo for a whole pick.** Each record deletes on its own, and the count is on the
  button before it is pressed.
- **A table translating values**, such as `1` to "First". Naming the level is the fix.
- **Translating a modifier's column, option or bonus type.** Only value and group names
  are translated. The others are used as written.
- **Searching an entry's text.** Search reads names.
- **Tying a hand-typed record to the entry whose name it shares.** That is identity by name.
  The picker only says the name is there.
- **Showing the button in the layout editor's preview**, which has no compendium service.
