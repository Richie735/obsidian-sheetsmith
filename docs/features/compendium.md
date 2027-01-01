# Compendium

Status: shipped (the full design, approved by the owner on 2026-12-23, not the smallest version)
Amendment, the picker for hundreds of entries: shipped (the full design, approved by the owner on 2026-12-29, not the smallest version)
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

## Smallest version of the picker amendment

*For the amendment alone, and not what was built: the owner took the full design.*
Filters that take several values, in one row; groups with counts; one-line rows with the label, bar and band; the title.
It meets the rows in view, Levels 1 to 3 together, and telling entries on the sheet apart.
**It gives up** the + on a sheet's heading, modifiers in words, the line for the whole list, and Review, so **Chosen only** stays.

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

**The found line opens the entry** in the compendium editor, and the way back there returns to that record's line. The others
are text. Added on 2026-12-31 (`docs/features/compendium-editor-layout.md`, **The line a picked record came from**).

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
- **The game's own file and a book may also list `variables`**, the values that modifiers change or
  read. This came later: `docs/features/compendium-variables.md`, **Data and file model**.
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
| Two systems with one id | All but one. The folder named for the game is used, or the first by path where the names tell nothing (`docs/features/compendium-file-type.md`, **Q7**) |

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

**Names.** An entry's modifiers use the system's names, which a game may list as its variables
(`docs/features/compendium-variables.md`), and `names` maps the ones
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
on the size of the compendium. *The amendment adds two passes when the picker opens: the group of
each different value, and the check of the list's setup. Both are measured on the 34,000 entries,
slowed as above, and recorded below.* Parsing is shown rather than hidden: the modal opens
at once with "Reading the compendium…" and yields between files.

**The two passes, measured** on this Mac in headless Chrome, the middle of five fresh openings,
with a third of the entries carrying two modifiers. The last column was measured on the same
computer slowed six times, not on a phone:

| Step | 1,500 entries | The same, slowed six times | 34,000 entries | The same, slowed six times |
| --- | --- | --- | --- | --- |
| The group of each different value | 0.2 ms | 1.4 ms | 2.3 ms | 20 ms |
| The check of the list's setup | 0.8 ms | 8 ms | 26 ms | 238 ms |
| The check, where every entry's Range and Cost differ | not measured | not measured | 51 ms | 326 ms |

**The check of the list's setup runs whole, before the first rows**, while the window says it is
reading. That is the owner's decision. It is within a frame at 1,500 entries and longer than one at
34,000, and it still comes first: it decides whether there are headings, and which faults the rows leave
out. Run after the first rows, it would move them and take marks back.

### Q7. Modifiers the Record set cannot take

**A modifier is never dropped in silence, and "while on" never becomes "always".**
The reason appears in the preview before the pick, and in the notice after it.

| Case | What is written | What the player is told |
| --- | --- | --- |
| No modifier field | The record without them | Adds 2 to Armor class (ward). Left out, since Spells has no modifier field. |
| "While on" and no switch | The record without that one | While on: adds 2 to Armor class (ward). Left out, since Spells has no field that turns picked modifiers on. |
| The sheet has no such value | The modifier, as a part of the cell | Adds 2 to "armor" (ward). This changes nothing, since the sheet has no value called "armor". |
| The value exists but takes no modifiers | The modifier, as a part of the cell | Adds 2 to Armor class (ward). This changes nothing, since Armor class does not take modifiers. |
| The amount or condition cannot be worked out here | The record without that one | The change in words, then "Left out:" and the formula's own sentence |

*These sentences are the amendment's. What shipped quotes the change as it is written in the
note, `"armor += 2 as ward" was left out`. The cases, and what is written, do not change.* How
each change is said is under **The preview**, below.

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
  on the sheet, or could never apply because its condition is at fault**
  (`docs/features/field-change-conditions.md`, section 2). The check draws a copy of the sheet nobody sees, with the record on it,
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

A picked "while on" modifier is stored in the note as `when Active`. When this shipped, no
layout edit rewrote that text, and the editor only warned. **What a change to the switch does,
what the editor asks and says, and the texts are now
`docs/features/field-change-conditions.md`'s**: a rename carries into the modifiers, and a
removal or a change to text stops them and marks the values they change. The rows measured
here and the first texts are in this file's history.

### The picker

*Amended for a compendium of hundreds of entries. Text that says
**drawn** follows the owner's two pictures, which show a desktop in the dark theme.*

**From compendium** sits beside **Add spell** in the list's foot and wears the same
clothes. **Add spell** is unchanged, bytes included. The button is drawn when the
Record set names a kind and the host offers the service. It is a write control, so a
snapshot and compare draw none. A grouped list has a second way in, the **+** on a group's
heading (below).

**It opens an Obsidian `Modal`**, on the Snapshots modal's precedent, since a suggest
modal chooses one thing. From the top:

1. **The title**, **Add spells**, with a small muted **from Emberfall** after it on the same
   line. It is **Add spells** alone until the files are read, and where the system is missing.
   The window is named by both. The line keeps clear of the close button at every width and
   wraps before it would run under it.
2. **Search**, which says **Search spells**. It reads names, ignoring case and accents, and
   every word must match.
3. **The filters**, one row of small buttons, then the count and **Clear** at the row's end.
4. **The list**, in groups, the only part that scrolls. Search, the filters and the bar stay.
   Above the first group, and scrolling away with it, are the lines that not every compendium
   has: what is set up wrongly for the whole list, **Show replaced entries**, and the problems
   in the files.
5. **The foot of the list**: `Showing 100 of 320` and **Show 100 more** while there are more,
   and **Write a new spell** always.
6. **The bar**: `4 chosen` and their names, **Review**, and **Add 4 spells**.

**One arrangement for a wide window and one for a narrow one.** The window is 800px wide where
the app has room. The narrow arrangement starts where the window itself is under 600px, so a
split desktop window gets it too and nothing asks which device it is. A wide window is at most
720px tall, as today. On a phone it takes all the height the app gives it.

#### The filters

One button for each `filter` field in the kind's order, then **Book**, as drawn. A field the
list is grouped by has one too, whether or not the kind offers it as a filter. The + on a
sheet's heading needs it (below).

The compendium editor's tables follow these rules, with the same code. What differs there is in
`docs/features/compendium-editor-layout.md`, **Filter buttons**.

- **A button opens a list of checkboxes under it**, each value the entries hold, in the sheet's
  words (below). An entry matches a filter that has *any* of the ticked values, and is listed
  when it matches *every* filter that is set. An entry with no value matches no set filter.
- **Each tick filters at once**, and the list of checkboxes stays open. One is open at a time.
  It stays where it opened while its button's words change, and scrolls where it is long.
- **A set filter shows its values** and has an accent border, as drawn: **Level: 1st, 2nd**.
  Past two it counts the rest: **Level: 1st, 2nd and 3 more**. The words are the sign. The
  border only helps the eye.
- **The row wraps** where set filters make it too long. Nothing in it is hidden.
- **The count** reads `320 spells` with nothing set, and `104 of 320` once a search or a filter
  leaves something out, as drawn. The second number is what the list holds with nothing set, so
  replaced entries count in it only while they are shown.
- **Clear** is there while a search or a filter is set. It empties both and puts focus in
  Search. **Show replaced entries** stays as it was, as today.

**In a narrow window they fold behind Filter**, a button beside Search, on the compendium
editor's precedent (`editor/compendium-entry-table.ts`). It says how many are set, **Filter
(2)**. Pressed, the filters take the place of the list and the bar: a full-width button for
each, whose checkboxes open in place under it, then **Clear** and **Show 104 spells**, which
stay at the foot. That button counts as the boxes are ticked, and goes back to the list. There
is one set of filters in the window, and the stylesheet decides where it lies.

#### The groups

**Entries are listed as the sheet would list them: by the list's Group by, then by name, then
by book.** The heading is where the record would land, since one function decides both
(`groupReading` in `record-set.ts`). So an entry with no level goes under the first level, and
one with no text value under **Other**, which is last.

- **A heading** is the group's name and a muted count, across the full width of the list, as
  drawn. It stays at the top of the list until the next one takes its place. A long name is cut
  with an ellipsis and shown whole on hover. The row under it reads the same. Its band, and the
  ground of a preview, are the window's own fill a little toward the text: the theme's second
  surface is that same fill on a phone in the default dark theme, where neither could be seen.
- **The count is every entry the filters leave in the group**, drawn or not, so `50` stays `50`
  while the page ends inside the group. **Show 100 more** goes on under the same heading and
  draws no second one. A page is still 100 rows. Headings are not counted in it.
- **A group with no entries left has no heading.**
- **There are no headings, and the list is by name and then book**, in each of these cases:

  | Group by | Why |
  | --- | --- |
  | Not set, or naming a field that cannot group | The sheet draws no groups either |
  | A field no compendium field fills, or one the kind does not have | Every entry would land in one group |
  | A field whose values do not fit it (below) | The same, and the line above the list says so |

- **Adding writes in the list's order**, so in a grouped list that is now by group and then by
  name.

#### A row

A row is a checkbox and a button holding everything else. **In a wide window it is one line**,
in columns that line up down the list: the name, the label where it has one, up to three
filter fields, the book, and an arrow that points right while closed and down while open.

- **The three fields are the first three filter fields in the kind's order**, leaving out the
  grouped one. The owner took this rule knowing that it departs from the drawing, which shows
  School, Casting time and Classes and skips Components. No rule about the data gives that, and
  this one gives School, Casting time and Components. Moving Components below Classes in the
  game's file gives the drawing, and gives the compendium editor's table the same columns. That
  move is by hand today (`docs/features/compendium-entry-editor.md`, its cuts).
- **There are no column headings**, as drawn. So a bare number and a yes or no still take their
  field's name, **Rank 1**.
- **A long value is cut with an ellipsis**, as drawn, and the preview says it whole. **A name is
  never cut.** It wraps, since two entries may differ only at the end of their names.
- **The book is always there**, so two entries with one name can be told apart.

**In a narrow window a row is the name and one short line under it**: the same fields and the
book with a dot between, on every row and across all of it. The fields are cut first and the book
keeps its room.

- **The label is at the right of the name's line**, as in a wide window. Where the name leaves it
  no room it has a line of its own, between the two. At 380 wide each label stands beside an
  ordinary name. At 320 wide most take the line of their own.
- **Same name on the sheet reads Same name**, so that it has that room. The window's own width
  decides, as for everything here, and never the device. What a screen reader hears keeps the full
  words at every width: the description of the checkbox and of the button, and the message for a tick.
- **The label is never broken inside itself at 380**, and a name that fits one line stays on one.

**A mapped field uses the layout's words, in the row and in the filter.** Where a filter field
fills a field of this list it takes that field's name, and where it fills a level field its
values read as the level's names: the filter lists Spark, First and Second, in that order, and
never 0, 1 and 2. A value that does not convert, and a field that fills nothing, keep the
compendium's own words. The host learns the words by asking the component (`word`, below),
once for each different value.

**The room this leaves**, worked out from the pictures before it was built. In the app 12 whole
rows are in view at 1280 by 800, and 8 on a phone at 380 by 800:

| | Wide, 720px tall | Phone, 380 by 800 |
| --- | --- | --- |
| Title, Search, filters | 132px | 110px |
| The bar | 53px | 96px |
| One heading | 28px | 28px |
| A row | 35px | 52px |
| **Whole rows in view** | about 14 | about 9, with the phone's own bars taken off |

#### Entries on the sheet

**One label a row, in one column of a wide window.** It sits at the right of the name, before
the first field. With it come an edge bar at the row's start and a light band, as drawn.

| The row | Label | Its name | Once ticked |
| --- | --- | --- | --- |
| Its tie is in this list | A check, **On the sheet**, or **On the sheet 3 times** | Muted | A plus, **Adds another** |
| A record with no tie has its name | An equals sign, **Same name on the sheet**, or **Same name** in a narrow window | Muted | A plus, **Adds another** |
| Neither | None | As usual | None |

- **On the sheet, the bar, band and label are green. Ticked, the bar and label are amber**, over
  the accent band every ticked row has. A ticked row that is not on the sheet has the accent
  band and no bar. The words, the icon and the bar carry the meaning without the color.
- **The colors are the theme's `--text-success` and `--text-warning`**, which Obsidian's default
  theme sets to its green and its orange. The plugin already uses the second in this preview,
  though UI.md §1 does not list it. So *named* colors stay the form tint's alone, and §1 gains
  these two among its state colors, for these marks.
- **They are mixed as §1 has it**: the band and the label's fill toward `--background-primary`,
  and the bar and the label's text toward `--text-normal`, as the tint's edge is. The bar must
  reach 3:1 and the text 4.5:1, on the band and on a ticked row, in the default theme and ITS
  Theme, light and dark. The shares come out of that measurement and are recorded in §1.
  *Turned down:* the accent and neutral grounds. They need no measuring and leave §1 alone, but
  then only the label tells the two marks apart in a quick skim.
- **Same name** means what it did: a hint, ignoring case and outer spaces, that writes no tie
  and changes no record. Where the entry itself is on the sheet the row says only that. A record
  tied to another entry of the same name is no match, whether or not that entry still exists. A
  `Compendium entry` line that names no entry at all is not a tie, here as everywhere.
- **Picking again is warned about, never blocked**, since some entries are taken more than once.

**Everything longer goes on a line of its own under the row's line**, with its icon, at every
width. Few entries have one:

| Line | When | Once ticked |
| --- | --- | --- |
| **On the sheet as Ember lash (Core rules)** | The list holds the tie of an entry this one replaced, directly or through a chain. It names each once: **as Cinder lash (Core rules, revised) and Ember lash (Core rules)**. Where the old book is absent it gives the tie: **as core-rules/ember-lash** | The warning icon and full contrast |
| **Replaced by Cinder lash (Core rules, revised)** | A replaced entry. Several read `A, B and C` (`series` in `parse/spelled.ts`). The book is in brackets because names and books may hold commas | The same |
| **What is wrong with it**, below | The preview has a sentence to say that is not said above the list | The same |

- **"As Ember lash" alone gives no label, bar, band or muted name**, and the count of those
  already on the sheet leaves it out. The entry may be an upgrade.
- **Several can sit on one row.** The label comes first and each line follows in this order.
  What was one line, **On the sheet, and as Ember lash (Core rules)**, is now the label **On
  the sheet** and the line **On the sheet as Ember lash (Core rules)**.
- **A tick changes no row's height**, at any width, text size or length of name. The label is
  laid out both ways in one place and shows one, so the room for the longer is always there. So
  is the first line of the table above.
- **Muted is the theme's muted color**, raised on the band as UI.md §1 has it. It is never the
  only sign.
- **In forced colors** the band goes and every color is the system's. The bar is a border, so it
  stays, and it is drawn on these rows alone: a transparent border on the others would show
  there. The label has a border too. A ticked row is told by its box and **Adds another**.

**What is wrong**, for a single entry. It comes from the same list of sentences the preview and
the notice show, so the three cannot disagree:

| What the preview reports | On the row |
| --- | --- |
| A field left blank | **Range left blank** |
| A maximum written whose count is left blank | **Uses count left blank** |
| A number moved to its limit | **Uses moved to its limit of 5** |
| A modifier left out | **1 modifier left out**, or **2 modifiers left out** |
| A modifier that changes nothing | **1 modifier changes nothing**, or **2 modifiers change nothing** |

With more than one, the row names the first and counts the rest: **Range left blank and 1
more**. The first is the preview's first sentence: fields in the list's order, then maximums
written as formulas, then modifiers in the entry's order. Modifiers with the same outcome are
counted together, wherever they come, and the number after "and" is of the sentences left.

#### What is set up wrongly for the whole list

**A fault of the layout is said once, above the first group**, with an
**Open layout editor** button. The rows then leave it out, and count only what else is wrong
with them. The preview and the notice after Add still say it for each entry, except a field the
kind lost, which is no entry's and which the line above the list says.

| Fault | The line |
| --- | --- |
| A field's values do not fit it | Range takes a number, and 312 of the 320 spells that have one hold something else. It is left blank on those. |
| None of its values fits it | Range takes a number, and all 320 spells that have one hold something else. It is left blank on those. |
| It fills from a field the kind lost | Q8's own sentence: Spell has no field called "casting", so Casting time stays blank. |
| No modifier field | Q8's own: 41 spells carry modifiers, and this list has no modifier field. |
| No switch for "while on" | Q8's own: 12 spells carry modifiers that apply while on, and this list has no field that turns them on. |
| A name no value answers | 34 spells change "armor", which this sheet has no value for, so those modifiers change nothing. |

- **It is judged without converting an entry.** Each different value of a mapped field is tried
  once in the function that converts it, `convertPlain`, which needs no sheet. Modifiers are
  counted from what the file says, and each different name they change is looked up once. So the
  test *converts no more entries of a large compendium than it draws* stands as it is.
- **A field does not fit when more than half of the entries that have a value for it would be
  left blank.** An import calls a match wrong at the same half
  (`docs/features/compendium-import.md`). At half or under, the field is right and some values
  are odd, so each of those stays on its row.
- *Turned down:* **judging the types alone.** It needs no pass over the values, but it calls a text
  field into a number wrong where every text is `30`, and misses the likeliest fault, level names
  that do not match. **Counting on the drawn rows** says it late, with a number that grows by the page.
- **From two entries up.** One affected entry is a single entry, and stays on its row.
- **Not judged here**: a maximum written as a formula, a number moved to its limit, and a
  modifier that does not work out. Each needs the sheet, or is right for the field. Level names
  that are one off still cannot be detected (Q3).
- **Open layout editor** closes the picker and opens this layout with this list selected. It
  reuses a tab already on this layout, and otherwise opens a new one, in the visual editor even
  where that layout was last left as JSON, since only there can the list be selected. Where the
  layout's file is gone it says so, and the picker stays with its choices. With entries chosen it
  asks first, as **Open in compendium editor** does: `Open the layout editor? The 2 spells you
  chose are not added.`

#### The preview

**It opens under its row** when the row's button is pressed, and one is open at a time. From
the top, as drawn:

1. The sentences for what is left out or changed, from Q3 and Q7.
2. **The record's fields**, side by side, each name over its value, in the layout's words. The
   grouped field is left out, since its heading says it. **Book** comes last. *This gives the
   drawing: Level is the group, and School and Classes are not fields of that list.*
3. **What the entry says beyond the record's fields**, on one muted line: `Also in the
   compendium: School Abjuration · Classes Cleric, Wizard`. It holds the filter fields that fill
   nothing here. *Not drawn.* A row cuts these values short, and without the line a finger has
   no way to read the rest (UI.md §7).
4. Each modifier that will work, in words, with an accent rule at its start. One that is left
   out or changes nothing is in the first list, with its reason.
5. The prose, and **Open in compendium editor** as quiet text. On a phone that button keeps its
   edge, since there it reads as a line of text.

**Modifiers in words.** One function says a change, for the preview, for the sentences of Q7 and
for the notice. It sits beside `outcomeWords` in `components/modifier-breakdown.ts`, which
already says what a modifier *came to* and has no sentence for what one *will do*. The words
for a level, an option and a grant are the ones that module uses.

| The change | In words |
| --- | --- |
| `armor_class += 3 as ward when Active` | While active: adds 3 to Armor class (ward) |
| `armor_class += 3` | Adds 3 to Armor class |
| `speed += -2` | Takes 2 from Speed |
| `armor_class = 18` | Sets Armor class to 18 |
| `armor_class >= 15` | Raises Armor class to at least 15 |
| A level, a flag or an option | Sets Stealth to Expert |
| Temporary points | Grants 5 temporary points to Hit points |
| A group, `@saves += 1` | Adds 1 to Saving throws |
| On the result and not the value | Adds 2 to Armor class, to the derived number |
| With a note | Adds 1 to Stealth and notes "in dim light" |
| A note alone | Notes "in dim light" on Stealth |
| A formula | Adds floor(abilities.MIG / 2) to Armor class |
| Its own condition, then both | When abilities.MIG >= 3: adds…, and While active, when abilities.MIG >= 3: adds… |
| A name the sheet does not have | Adds 2 to "armor" |

- **A value is called what the sheet calls it**, its published label. The switch is its field's
  label in a sentence, so **Active** gives "While active".
- **A formula and a condition stay formulas**, in the sheet's names. Putting one in words could
  say something it does not do.
- **The note is written as before**, `armor_class += 3 as ward when Active`. Only what is said
  changes.

**Pressing a row scrolls the list** as far as it takes to show the preview while its row stays
in view, below the heading that covers the top of the list. **A search brings the results up**
past the lines above the first group where those leave the list less than half the room.
Changing a filter goes back to the top.

#### The bar, and Review

**The bar counts what is chosen and names it**, in the list's order, as drawn: `4 chosen · Bless,
Lantern ward, Shield, Aid`. **Where some of them are on the sheet already it says so**: `4 chosen, 1
already on the sheet · Bless, Lantern ward, …`. *The drawing shows `1 chosen · Fire Bolt` for such
an entry, and the owner kept the count.* The second count is of
the rows whose label was **On the sheet** or **Same name on the sheet** before the tick.

- **The names are cut first, and the counts never.** The names have what room the counts leave on
  their line, and end in an ellipsis. Review has them whole.
- **It counts every chosen row**, those a search or a filter hides included. With none it reads
  `None chosen`, **Review** is disabled and so is **Add spells**.
- **In a narrow window the words have a line of their own** over the two buttons. At 320 wide the
  longer count leaves room for a few letters of a name, or for none.
- **No tick moves a row**, neither the first nor the one that brings the second count. The line is
  there from the start, and it never grows. Behind the words the longest counts this list could
  reach are laid out unseen, every entry chosen and every one on the sheet already, across the whole
  line. The names do not wrap and take no part in the height. So where a narrow window or large
  text puts those counts on two lines, the room for two is there before anything is ticked. This is
  the label's own way of keeping its room, and it holds in a wide window too.

**Review shows only what is chosen**, whatever the search and the filters say, a replaced entry
included. It replaces **Chosen only**.

- **Search and the filters give way to one line**: `4 chosen, 1 already on the sheet`. The
  groups, rows, labels and previews are as in the list, with the counts of what is chosen.
- **The button then reads Show all**, and focus stays on it. Pressed again, the list is as it
  was left: its search, filters, pages and place.
- **Unticking a row there leaves it in its place** until **Show all**, so a slip can be taken
  back and nothing moves under a finger. **Show all** is never disabled, so with nothing left
  ticked there is still a way back.

**Adding** closes the modal and appends every chosen record in one write, in the list's order,
to the note as it stands then. The first new record takes focus and scrolls into view, without
selecting its name, which is already a real one. The live region says `3 spells added`. Where
anything was left out, a notice lists it by record.

**What changed while the picker was open** decides whether the pick is written:

| Change | Result |
| --- | --- |
| The note's text, by sync or another pane | Written, after what the note holds now |
| The note renamed or moved | Written, since the sheet still shows that note |
| The sheet now shows another note, or closed | Nothing written, and a notice says the character is no longer open |
| The layout edited, or the note now names another | Nothing written, and a notice says the layout changed, so open the picker again. The preview was made for the old one |
| The compendium's files | Written as the preview showed it |

#### The + on a sheet's group heading

**It opens the picker filtered to that group**: from **2nd**, Level is set to 2nd. It sits at
the end of the heading, after the count, as drawn. Its name is **Add 2nd spells from
compendium**.

- **It is a write control on From compendium's own terms**: drawn where that is, and in no
  snapshot or compare. It is a button beside the heading and not in it. A press on the heading
  folds the group, a snapshot lets that press through, and a heading's name is all the text in
  it.
- **There is none on Other, and none where no compendium field fills the grouped field.** A + there
  would promise a group it cannot give. Whether the kind *offers* that field as a filter cannot be asked here: a
  sheet reads no compendium file when it opens (Q5). It does not need to be, since the picker
  always has a filter for the grouped field.
- **Other keeps the room of a + empty where another heading of the list has one**, so its count lines up
  with theirs. The room is padding: nothing there can be pressed, reached or heard. A list with no +
  keeps none.
- **The filter ticks every value that lands in the group**, so a group typed as `Fighter` takes
  the entries that say `fighter` too. Where none does, the group's own name is ticked and the
  list says `No spells match.`
- **It is a start, not a limit.** **Clear** shows everything. The title does not change.
- A folded group has it too, and opens when a record is added to it. Closing the picker returns
  focus to the + that opened it.

#### Keyboard, touch and a screen reader

**Focus starts in Search** where there is a hardware keyboard. The order is what is drawn, from
the top.

| Key | What it does |
| --- | --- |
| Down arrow in Search | The first row |
| Up and down on a row | The next row, past any heading. From the first row, Search. From the last, **Show 100 more** |
| Space on a row | Chooses it |
| Enter on a row | Opens the preview |
| Enter or Space on a filter | Opens its checkboxes, with focus on the first ticked one, or the first |
| Up and down in the checkboxes | The next one. Space ticks it. Tab past the last closes them |
| Mod+Enter | Adds, from anywhere |
| Escape | Closes one thing: the checkboxes, then a narrow window's filters, then the picker |

- **The rows are one stop for Tab**, or two: the checkbox and the button of the row last used.
  Each row was two stops of its own, so a hundred rows put **Review** two hundred presses away.
  Headings are not stops, since nothing on them can be pressed.
- **Focus goes back to what opened a thing**: a filter's checkboxes to its button, the narrow
  filters to **Filter**. A press outside the checkboxes closes them and keeps its own focus.
- **Escape needs a keymap scope of its own** while something is open. The app's keymap hears a
  key on the window before any listener here (SPEC §13), and its own Escape would close the
  picker. `app.keymap.pushScope` is the public way,
  and the stub the tests use gains it. So the checkboxes are drawn in the window
  and are not `ui/anchored-panel.ts`, whose Escape listens on the document.
- **Focus is a 2px outline, the accent mixed half and half with the text's color**, which forced colors
  keep, on a row's checkbox or on its button, as drawn. The accent alone is under 3:1 on a ticked row
  in the default light theme and in ITS Theme's dark one.
- **Touch:** every row, checkbox, filter and button is at least 44px tall on a coarse pointer,
  the + 44px wide, and the bar stays above the on-screen keyboard.

**A screen reader hears one message for a tick**, the same as today: the warning, then the
count, as in `On the sheet, adds another. 2 chosen, 1 already on the sheet`. It is fuller than
the label, which has the row beside it. The bar shows the same two counts and is not a live
region, so they are not said twice. The checkbox is described by what the row says of the sheet and by what a pick
would leave out, with a stop between two, and those words stay the same after the tick.

- **A filter's tick is one message**, the count: `104 of 320 spells`.
- **A filter button** says whether it is open, and its name is what it shows, values included.
  Its checkboxes are a group with the field's name.
- **A heading** is a heading, with the count after it as `50 spells`. The rows under it are a
  list named by it.
- **A row's name** is the entry's, then its fields and its book.

#### Empty and failed states

| State | What is shown |
| --- | --- |
| Reading | The title without its game, Search, and `Reading the compendium…` |
| The files could not be read | One sentence with the reason, and no list |
| The system or kind is missing | The sentence from Q8, and no list. It says where to fix it: `Put its folder back, or choose another in the layout editor.` and `Choose one it has for this list, in the layout editor.` |
| The kind has no entries | `Emberfall has no spells yet.` and **Write a new spell** |
| Nothing matches | `No spells match.` with **Clear filters**, and **Write a new spell** |
| The files have faults | `2 problems in this compendium`, opening to a line for each. The good entries are listed as usual |
| **Show replaced entries** | A checkbox above the first group, off, drawn only where some exist |

### Who asks and who answers

Nothing outside Record set learns that it exists, and Record set never sees a file.

- **Record set calls `context.compendium.pick(request)`.** The request holds the
  kind, the noun, the ties already in this list, the names of its records that have none,
  a `convert` function that turns an
  entry into a record with its sentences, a `word` function that gives a field's or a
  value's name in the layout, and an `add` function that takes the chosen records.
- **The amendment adds two optional members to the request, and the picker still never learns
  what a Record set is.** `group` names the compendium field that groups the list, turns one of
  its values into a group's key, name and place, and says which group to start on. It is absent
  where the list cannot be grouped. `check` takes each mapped field's different values with their
  counts, and the modifiers' names, and returns the lines for above the list. What it covered is
  passed to `convert`, which leaves it out of the row's words.
- **The + on a heading makes the same request**, with the group to start on. Nothing between
  the component and the picker changes for it.
- **The host gains one optional function that opens the layout editor on a component**, beside
  the one that opens an entry. `view/open-layout-editor.ts` takes the layout and the component to
  select. Without it the line above the list has no button.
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
- **`context.compendium.open(tie, at)`** opens that entry in the compendium editor, from the found line. `at` is the record's
  place in the list, which the way back finds it by, since two records may hold one tie. It is optional: without it the line
  is text.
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
| `src/compendium-picker-filters.ts` | The filter buttons, their checkboxes and the narrow arrangement. *Amendment.* |
| `src/compendium-picker-groups.ts` | The order entries are listed in, and the group each is under. *Amendment.* |
| `src/compendium-picker-marks.ts` | What the list already holds of an entry, as a row shows it and as it is heard. *Amendment.* |
| `src/compendium-picker-row.ts` | One row. *Amendment.* |
| `src/compendium-picker-preview.ts` | What opens under a row. *Amendment.* |
| `src/compendium-tally.ts` | What the entries hold between them, counted once from the file. *Amendment.* |
| `src/components/picked-setup.ts` | What is set up wrongly for the whole list, in words. Pure. The counts the layout editor reports move here, so both say one sentence. *Amendment.* |
| `src/components/modifier-breakdown.ts` | Gains the sentence for what a modifier will do. *Amendment.* |
| `src/editor/switch-change.ts` | What a change to the switch field does to records already picked, in words. Pure. Its texts are `docs/features/field-change-conditions.md`'s now. |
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
| `compendiumKind` | `compendium-kind` (new) | Pick from compendium | What this list's "From compendium" button offers, such as spells. Leave this blank for a list that is only typed by hand. Choosing one also fills each empty "Filled from" whose name and type match. |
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

**The amendment adds no key.** The groups come from the list's **Group by**, and the filters and
columns from the kind's own `filter` fields.

## Data and file model

- **The note** gains no new syntax. A picked record is a `###` heading, a `sheet`
  block with the converted fields in the layout's order and then the tie, and the
  body. A field with no value writes no line, and one filled in later goes below the
  tie, as `writeFenced` does today.
- **The amendment changes no byte of a record.** It changes the order several are written in, which
  is now the picker's: by group and then by name where the list is grouped.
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

*The amendment redraws the picker, so each criterion it changes was unticked and proved again. Its own
criteria are in the last list, **The picker amendment**. What was checked in the app was checked in one
full run of `vault:check -- compendium` on 2026-12-30, which passed whole and put every file back.*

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
- [x] `compendium-picker.test.ts`: ticking each row of the label table gives **Adds another** and
      its icon, unticking puts the label back, and "as Ember lash" keeps its words and its
      name. `styles.test.ts` holds that both ways of a label share one place.
- [x] `compendium-picker.test.ts`: the bar, a tick's message and the top of Review count the rows
      on the sheet and the same-name rows, not replaced versions, and count a chosen row a search
      hides.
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
- [x] `compendium-picker.test.ts`: search, each filter, Review, **Show replaced entries**, every
      mark, each empty and failed state, and choices surviving a change of filter.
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
      off and never set, so the warnings cannot drift from what happens. *The table has moved to
      `docs/features/field-change-conditions.md`, with new results.*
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

Each in light and dark, and at phone width (380, `platform: 'phone'`).

**The picker's views and the sheet's are not here.** For the amendment the owner chose the real app
over the harness, on 2026-12-29. What they held is under **The picker amendment**, below, in
`vault:check`. The harness keeps the code that drew them, and its pictures of the picker prove
nothing here.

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
- [x] In the layout editor, rename Active on Spells to "Is raised". The question appears. Cancel, and the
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
      nothing here measured one, and whether the bar stays above the keyboard.
- [ ] Whether `.json` files reach a second device with **Sync all other types** on.

### The picker amendment

By tests, in `compendium-picker.test.ts` unless another file is named:

- [x] Levels 1 to 3 ticked together list the entries of all three. A second filter narrows them, and
      an entry with no value matches no set filter.
- [x] A filter's button shows none, one, two, and two and a count. The count reads `320 spells` and
      `104 of 320`, and **Clear** empties the search and the filters and not **Show replaced entries**.
- [x] Entries are in the sheet's own group order and then by name, no level goes under the first level,
      and no text goes under Other. Each row of the "no headings" table lists by name.
- [x] A heading counts what the filters leave, before and after **Show 100 more**, and a group cut by
      a page has one heading. No more than 100 rows are drawn.
- [x] A row has the first three filter fields without the grouped one, then the book, with none, one, two
      and five filter fields.
- [x] Every row of both mark tables, and a row with the label and all three lines, in that order.
- [x] The bar reads `4 chosen · ` and the names, in the list's order, with none on the sheet already, and
      `4 chosen, 1 already on the sheet · ` and the names with one. Unticking that one takes the second
      count away.
- [x] Review shows every chosen entry, whatever is filtered or replaced, keeps an unticked one, and **Show all** brings back the filters, pages and place.
- [x] `picked-setup.test.ts`: each fault gives one line with its counts for 2, 7 and 320 entries. A field
      that fits none of them says **all**, for 2 as for 320, and one that fits some says how many. One
      entry gives none, and exactly half unfit gives none. The rows then say only what else is wrong, and
      the preview and the notice still say it.
- [x] *converts no more entries of a large compendium than it draws* passes unchanged, with a group
      and a wrong mapping.
- [x] `modifier-breakdown.test.ts` holds every row of the words table, and a value named as the sheet does.
      `picked-record.test.ts` holds that the note's bytes are as before.
- [x] `record-set.test.ts`: the + is on each heading but Other, on none where nothing fills the grouped
      field, and in no snapshot, compare or trial. Other keeps its room only beside a heading that has one,
      with no control or name in it. From 2nd it asks for 2nd, folds nothing, and a
      heading's name is unchanged.
- [x] Every row of the keys table. Escape closes one thing at a time, and focus goes back to what opened it.
- [x] One live message for a tick, and one for a filter.
- [x] **Open layout editor** selects the list, asks first where entries are chosen, and is absent where
      the host does not offer it.
- [x] `styles.test.ts`: the label's two ways share one place, the name on the sheet is muted, a name
      wraps, and the edge bar is a border on the marked rows alone. In the bar at the foot the counts
      are never cut, the names are, and the unseen longest counts share the line's place. A narrow window
      alone leaves out the end of **Same name on the sheet**, and `compendium-picker-row.test.ts` holds that
      it is described whole.

By `npm run vault:check -- compendium`, in the real app. **Nothing here is checked or pictured in the
harness**, and what the app cannot show is listed after these as not run. Its pictures,
in `vault-check/out/shots/`, are the ones for the design review and for the owner. *Desktop* is a
window emulated at 1280 by 800. *Phone* is the app's own phone mode at 380 by 800 with touch on
(`onPhone`), and 320 where it says so. *In the four themes* is the default theme and ITS Theme, light
and dark (`withThemeMatrix`). **A** is the first fixture below and **B** the second.

What it does:

- [x] B: tick 1st, 2nd and 3rd under Level. The count is right and three headings are there. Add two, and
      the note gains exactly those, in the list's order.
- [x] B, on desktop and phone: press + on **2nd**. The picker opens with Level set to 2nd. Close it, and
      focus is on that +.
- [x] B, its second list: the fault is said once, and **Open layout editor** opens on that list.
- [x] B: at least 10 whole rows are in view on desktop and 8 on a phone, counted by the check from their
      boxes and not by eye. The app's phone mode already leaves 93px of that screen for a notch and a home
      bar (59 and 34), so 8 rows at 380 by 800 allow for them.
- [x] B, on desktop and on a phone at 380 and 320: the bar's height, and every drawn row's place and
      height, are the same before the first tick, after it, after the tick that brings
      `1 already on the sheet`, and after one on a row of the same name.
- [x] B, on a phone at 380 and 320, with one of the chosen on the sheet: the two counts are whole, the
      names end in an ellipsis or are gone, and both buttons are in view.
- [x] B, on desktop and on a phone at 380 and 320, with a long game name put into its `system.json` for
      the step: no word of the title is under the close button.
- [x] B, in the four themes: the label's text reads at least 4.5:1 and the edge bar at least 3:1, on the
      band and on a ticked row. So does the muted text of a heading and of a preview, at 4.5:1, on a
      ground that is not the window's own fill.
- [x] B, in the four themes on desktop and phone: the label is on one line, and so is a name of ordinary
      length. On desktop and on a phone at 380 every label is beside its name. On a phone **Same name on
      the sheet** reads **Same name**, its description keeps the full words, and the book is whole. At 320
      a label beside its name or under it is whole too. **Filter** is 8px clear of the close button.
- [x] B, the grouped sheet, in the four themes on desktop and phone: the count on **Other** lines up with
      the other headings' counts.

What it pictures, in the four themes on desktop and phone unless it says otherwise:

- [x] B, the list as it opens, with a heading, and one row each of on the sheet, same name, and ticked.
- [x] B, every row of both mark tables, with **Show replaced entries** on and four ticked. A search
      brings them together, since their names share a word. At rest and ticked can be told apart.
- [x] B, a filter's checkboxes open, and then two filters set. On a phone, the filters in place of the
      list.
- [x] B, Review with four chosen and one of them on the sheet.
- [x] B, a preview with a modifier in words and the `Also in the compendium` line, and again on a ticked
      row with the keyboard on its button.
- [x] B, its second list: the line above the list, and a row with a bare number under its field's
      name, **Level 1**. Then its first list: a row naming the first thing wrong and counting the
      rest, **Cost left blank and 1 more**.
- [x] A, with Range made a number in the layout for the step: Lantern ward open, with its modifier in
      words and Range left out.
- [x] A, nothing matches: search "moonrise". A, the problems list open: `broken.json` is its one problem.
      B, its third list: a kind with no entries.
- [x] A, with `core-rules.json` taken away for the step: the sheet's foot with both buttons and the sort
      button, and an opened record with each source line. On a phone nothing is clipped.
- [x] B, the grouped sheet with the + on its headings, and scrolled to **Other**, which has none.
- [x] B, the end of the first page: `Showing 100 of 320` and **Show 100 more**. And, at 320 wide, the bar
      with four chosen and one of them on the sheet.
- [x] B, on desktop only: the keyboard on a ticked row's checkbox, its outline in view, in the four
      themes and in forced colors. The outline of a row's box and of its button reads at least 3:1 on a
      plain, a marked and a ticked row.
- [x] B, the marked rows in forced colors, on desktop and phone: on the sheet, same name and ticked can
      be told apart, only marked rows have an edge bar, and the label and Search keep a border. Forced colors
      is emulated (`Emulation.setEmulatedMedia`, as `snapshot-compare.mjs` does), once, in the theme
      the vault has, since the mode takes the colors over.

**Not run, and why.** None of these falls back to the harness:

- **A real system's own contrast colors**, such as a Windows contrast theme. The emulation draws one
  set of system colors, on this Mac.
- **The bar above a phone's on-screen keyboard.** Phone mode opens none. The owner sees it on a real
  phone (**Checked by the owner**).
- **Safari's engine, a real notch and home bar.** Phone mode is Chromium. It leaves the room they take,
  and shows neither.

By reading:

- [ ] `site/guide/compendium.md` describes this window. The page has no pictures of it.

**Checks that exist and change**, so a reviewer can tell a change from a loss:

| Where | Which | Why |
| --- | --- | --- |
| `compendium-picker.test.ts`, and its helpers `rows`, `row`, `menu`, `filter` and `marks` | "names the noun and the compendium…", "says more than one of them as its noun is made plural" | The title |
| | "filters by book and by each filter field…", "keeps the compendium's own words…", "says when nothing matches…" | Checkboxes for menus |
| | "never draws more than a page…" | The count's words |
| | "warns once ticked and stops once unticked", "counts every chosen row that is there…" | The label, and the names after the bar's counts |
| | "keeps choices through every filter, and shows them alone when asked", "shows a chosen replaced entry among the chosen…" | Review |
| | "brings the results up after a search…" | The filters no longer scroll |
| | "opens one entry at a time…", "lists by record what was left out" | The preview, and Q7's words |
| | "is made with keys alone" | One stop for the rows |
| `picked-record.test.ts`, `sheet-trial.test.ts` | Each that quotes a modifier in a sentence | Q7's words |
| `styles.test.ts` | "a compendium mark that has to be seen" | The label in place of the line, with the same rules held |
| `vault-check/checks/compendium.mjs` | The tick's words, the three picks, the broken file, the phone pick and the four themes | The label and its icon, the names after the bar's counts, and the row |
| `vault-check/compendium-drive.mjs` | `row(name, book)`, which finds a book at the start of a row's details | The book is now last. `safe-entry-text.mjs` and `compendium-entry-editor.mjs` use it too, and must still pass |
| `vault-check/compendium-drive.mjs` | `onPhone`, which is 380 wide | It takes a width, for 320 |
| `harness/compendium-pane.ts` | None | Nothing is added or deleted. It is changed only where it would stop compiling, so its picker states may show less than they did |

**These must pass as they are**: "converts no more entries of a large compendium than it draws", "is
drawn from the top in turns…", "says the warning and the count aloud in one message…" and "listens for
no hover and no drag".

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

**A second fixture, for the amendment**, called B above. The first, A, stays small and has no Group by,
so it also checks the list by name. B is made by a script beside the first
(`vault-check/compendium-scale-fixture.mjs`), so nothing is typed by hand and no real game's text is
used. Its counts are fixed, so a check can name them. The one feature's checks open both characters,
as `muted-text-contrast.mjs` opens three.

- **An invented game** with 320 spells in two books, those replaced not counted. 24 are cantrips, 50 are
  1st and 54 are 2nd. Its fields are Level, School, Casting time, Components and Classes, all filters,
  then Cost, Range and text. Cost is text and holds a number in every spell but one.
- **That one spell** costs `varies`, and has a modifier that reads a name the sheet does not have. Both
  faults are its alone, so they stay on its row.
- **A second kind, Charm, with no entries.**
- **A layout of its own** with three lists. **Spells** is grouped by Level, whose names are Cantrip and
  1st to 9th, and its Cost is a number. **Spells set up wrongly** has no Group by, nothing filling
  Level, and a Range that is a number. **Charms** picks charms.
- **A character** holding, for the marks: a spell picked once, one picked twice, one typed by hand under
  a spell's name, one tied to an entry the second book replaces, one tied to both an entry and the one
  it replaced, and one typed under the name of a spell whose older version is held. The spells they
  mark share a word in their names, so one search shows them all. Then one record with a level no name
  stands for, so the sheet has an **Other**.

**What a step changes for itself** and the runner puts back: Range as a number in A's layout, A's
`core-rules.json` taken away, and a long name in B's `system.json`.

## Docs edits `/land-it` writes

**For the amendment:**

- `docs/UI.md` §1 gains `--text-success` and `--text-warning` with their measured shares, the 6%
  ground and the half and half focus outline. §9's row for the picker is rewritten, and gains the
  multi-value filter and the + on a group's heading.
- `docs/PATTERNS.md` §2 gains the new modules. SPEC §4.1 lists neither modules nor the members of a
  request, so it is as it was, and §4.2's Record set entry says where a + is.
- `docs/features/record-set-groups.md` says a heading may hold a +, and where.
- `docs/BACKLOG.md`: the row on text kept at two sites loses **Open layout editor**, which is in `en.ts`.
- `site/guide/compendium.md`, its **Pick** section and what it says a filter field gives: a button with
  checkboxes and a column, not a menu. `site/components/record-set.md` gains the +.

**For the feature as it shipped:**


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

**The amendment's**, after those. It was planned as nine and landed as four. The filters, the groups,
the marks, the words and Review were built as one rework of the window, and splitting it afterwards
would have meant versions of the code that nobody had run:

1. `feat: Pick from hundreds of compendium entries`. The window, the sentences for a modifier,
   `picked-setup.ts` and the way to the layout editor.
2. `feat: Add from a group's heading`. The +.
3. `test: Check the picker with 320 entries in the vault`. The second fixture, `onPhone`'s width, and
   the checks and pictures. No harness views.
4. `docs: Describe the new picker`. The edits above, and this document.

## Deliberately not doing

**Later runs, by the brief:** an editor for entries (run 2,
`docs/features/compendium-entry-editor.md`), importing a file from elsewhere (run 3), and
an SRD compendium with starters that use one (run 4).

**Later, with no run yet, by the brief:** refreshing a picked record on request, saving a
typed record as an entry, entries that bring other entries, questions while picking,
Tables and Stat blocks, notes as a second source, limiting a character to certain books,
and formulas inside the mapping.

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

**Cut from the amendment:**

- **Choosing the columns for one list.** They follow the kind's own order. A setting for them would be a
  new key.
- **A search inside a filter's checkboxes, and a count beside each value.**
- **Column headings, and sorting by a column.** The list has one order, the sheet's.
- **Folding a group in the picker.** The Level filter does that job.
- **Putting a formula or a condition in words.**
- **Remembering filters for the next time.** Each opening starts clear, or on the heading's group.
