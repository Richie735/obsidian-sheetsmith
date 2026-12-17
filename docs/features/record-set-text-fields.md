# Text fields on a Record set record

Status: shipped (landed 2026-12-03 on release/0.13.0; approved by the owner, 2026-12-03, with the body widening as its own commit)
Board card: GitHub issue #5: let a Record set record hold one or more `text`
fields without grouping by them. The reporter's cases are spell components,
duration and skill specialties. The issue stays open until a release carries this.

## Model question

**It touches one settled §13 entry and amends it: "Free-text group key"**
(`docs/SPEC.md` §13, the last-but-one item of the final group, Resolved). The
owner settled the amendment before this document was written. It is recorded
here as settled, not reopened. **Nothing is resolved until it is built**, so
SPEC is not edited here. `/land-it` makes the corrections listed at the end of
this section.

### The settled answer

**Yes. A Record set record may hold any number of `text` fields, grouped or not,
as short attributes the player types.** This lifts the narrowing that
`docs/features/free-text-group-key.md` recorded when it landed on 2026-10-01:
"`text` is legal for exactly one field of a Record set: the one `groupBy`
names".

**Why the narrowing's reason fails.** It said a second text field "has no
consumer (nothing reads it, nothing draws it differently from a body
paragraph)". That holds for formulas and fails for the reader. A summary-line
field is visible while its record is closed, and a body paragraph is not. Take
a spell list: "1 minute" beside each closed spell's name can be read down the
column. The same words in each body need every record opened. The reader is
the consumer.

**What stands, unchanged.** §5 still has no strings, and
`free-text-group-key.md`'s "What a text field does not do" applies to every
text field:

- A text field publishes nothing. `storedLayer` already skips every `text`
  field by type, so none is in `scopeRows`' row values, a computed field's
  scope, a `visibleWhen` condition or a reset's `where`.
- It enters no aggregate. `columnOptions.total` and `publish` are already
  `false`.
- It takes no reset. `restorable` is `number` or `toggle`.
- No modifier reads it. `scopeModifiers` enrols only `modifier` fields.

So the §13 entry "What a string type in the expression language would unlock"
stays deferred, untouched.

**The reporter's three cases, weighed:**

- **Duration** is the strongest. It is short, and it is read down a list.
  Casting time and range have the same shape.
- **Skill specialties** are strong: one short word per record.
- **Spell components** are the weakest. V, S and M are toggles today. The
  material description is closer to prose, so at most it is a body-placed text
  field (**Design, Where it draws**).

### The rest of the model question

- **Does the contract grow?** No. `ComponentDefinition` (§4.1), `RecordSetConfig`,
  `RenderContext` and `ColumnOptionsSpec` gain nothing. `suggestText` exists and
  stays the group key's.
- **What does it store, and does it round-trip?** One fence entry per text field
  per record, `Duration: 1 minute`, beside the record's other values. That is the
  storage the group key already uses, so Constraint 3 holds by the same
  construction (**Data and file model**).
- **Existing notes (Constraint 4).** No note changes. Some layouts change how
  they render: a layout that holds a non-key `text` field, or a field with no
  type, in a Record set drew a configuration error and now draws a working list.
  Entries already in the note for that key now show in a text input. The owner
  accepts that rendering change as the point of the feature.
- **Constraint 2.** A typed wikilink is refused at the commit on every text
  field, by `fenced-link.ts`' shared sentence.

### Corrections `/land-it` makes

Where these say `⌊T/2⌋`, `/land-it` writes `⌈T/2⌉` instead if the build raised
the weighting (**Design, The heading strip**).

- **SPEC §4.2, Record set, *Config*.** Replace "**A `text` field is legal for
  exactly one field, the one `groupBy` names** (`docs/features/free-text-group-key.md`);
  any other text or untyped field is a configuration error naming Group by and
  the body as the way out." with: "**A record may hold any number of `text`
  fields**, each a short phrase the player types (`Duration: 1 minute`). The one
  `groupBy` names also keys its group (`docs/features/free-text-group-key.md`,
  `docs/features/record-set-text-fields.md`)."
- **The same paragraph, its refusal sentence.** Replace "A wikilink typed into it
  is refused at the commit (Constraint 2), and so is a line break or a name over
  40 code points" with: "A wikilink or a line break typed into any text field is
  refused at the commit (Constraint 2, and the fence's one entry per line). The
  group key alone is held to 40 code points and offers the type-ahead."
- **SPEC §4.2, *Data, the two constraints*.** Replace "The offered types are
  `number`, `toggle`, `level`, `computed` and `modifier`, and `text` is refused"
  with "The offered types are `number`, `toggle`, `level`, `computed`, `modifier`
  and `text`". This sentence was already stale after the group key landed.
- **SPEC §4.2, *Sheet view*.** Replace "a threshold of `232px + 96px × N` for N
  *summary* fields, measured" with: "a threshold of `232px + 96px × (N + ⌊T/2⌋)`
  for N *summary* fields of which T are text, measured. A text field's 14ch track
  is about 37px wider than the step was measured on (`docs/features/record-set-text-fields.md`)".
- **SPEC, the body-field paragraph (the one beginning "**A body field has no
  column at all.**").** "the N in `232px + 96px × N`" becomes "the N in
  `232px + 96px × (N + ⌊T/2⌋)`".
- **SPEC §13, the heading strip's Resolved entry.** After "`232px + 96px × N`"
  add "(since `232px + 96px × (N + ⌊T/2⌋)` for T text fields among them,
  `docs/features/record-set-text-fields.md`)". The entry is a record of what
  was decided then, so the formula it states is kept and pointed on, not
  rewritten.
- **SPEC §13, the Record set model question's "What stays closed" list.** Strike
  "a `text` field, refused with a message" and add "— reopened: see Free-text
  group key, amended".
- **SPEC §13, "Free-text group key".**
  - Strike its Resolved line's sentence "Any other text field is a configuration
    error that names Group by."
  - Append this paragraph after the Resolved paragraph, dated with the land date:

  > Amended (`docs/features/record-set-text-fields.md`): **the narrowing is
  > lifted.** A Record set may hold any number of `text` fields, grouped or not,
  > as short attributes a player types, such as a spell's duration or a skill's
  > specialty. The narrowing recorded when this entry was resolved on 2026-10-01
  > argued that a second text field had no consumer, because it drew no
  > differently from a body paragraph. That fails on the reader: a summary-line
  > field is visible while its record is closed, and a body paragraph is not.
  > Everything else stands. §5 still has no strings, and a text field still
  > publishes nothing, enters no aggregate, takes no reset, and is read by no
  > condition or modifier. The wikilink and line-break refusals are the file
  > format's, so they apply to every text field. The 40-code-point cap and the
  > suggestion list stay the group key's. A plain text field has no cap, because
  > the fence holds one entry per line whatever its length. The heading strip
  > prices a text field at one and a half fields (`⌊T/2⌋` extra steps). A
  > summary line wider than 1600px takes the top fit tier by design.
  > **Deferred: suggestions on a non-key text field** (`docs/BACKLOG.md` § UI).

- **`docs/UI.md` §9.**
  - **Row "A word a player types to name a group".** Rename it "A word a player
    types on a record". Replace "legal only as the field Group by names" with "any
    number per record; the one Group by names also keys its group". Add: "the
    type-ahead and the 40-code-point cap are the group key's only", and "in the
    opened record the field grows to the body's width".
  - **Row "A record's summary line".** The strip threshold becomes
    `232px + 96px × (N + ⌊T/2⌋)`.
- **`docs/features/free-text-group-key.md`.** Add one line under "Scope of the
  reversal: only as the group key": "*Since widened to any number of text fields:
  `docs/features/record-set-text-fields.md`.*" Add the same pointer on the
  "Deliberately not doing" bullet "Text anywhere else in a Record set".
- **`docs/features/record-set.md`.** Two places, lines ~164 and ~989: "refused …
  unless it is the field Group by names" gains "(since lifted:
  `docs/features/record-set-text-fields.md`)".
- **`docs/BACKLOG.md` § UI.** Add the row given under **Commit boundaries**.

## What it does

An author adds `Duration`, `Range` and `Casting time` to a spell list as text
fields, and each closed spell shows `1 minute`, `60 feet` and `1 action` beside
its name. The player types them on each record. A skill list can carry a
`Specialty` the same way. The list can still be grouped by any level, number or
text field. None of these words reach a formula.

## Smallest version

Lift `configError`'s text clause. Keep the link and line-break refusals on every
text field, and the cap, suggestions and regroup on the group key only. Give a
plain text field a `sampleText` sample. Price text fields in the strip threshold.

It gives up the body-placed text field's widening (**Design, Where it draws**).
A long body value is then clipped at 14ch and revealed on hover, as the group
key in the body is today. The widening is its own commit, so the owner can take
this cut by dropping it.

## Design

### At a glance

```
Spells                                                                 <- label
+--------------------------------------------------------------------------+
| [v] Level 1  2                                                            |
|  >  Bless       Level 1  1 action   30 feet   1 minute      (o)    (bin)  |
|  >  Shield      Level 1  1 reaction Self      1 round       ( )    (bin)  |
| [v] Level 3  1                                                            |
|  >  Fireball    Level 3  1 action   150 feet  Instantaneous ( )    (bin)  |
|  + Add spell                                                              |
+--------------------------------------------------------------------------+
     the three text fields are the same control the group key is; unheaded,
     each wears its name beside it ("Casting time 1 action"), omitted above
```

Grouped by a number field. None of the three text fields is the key.

### The field

**One control, the existing one.** Every text field is drawn by `drawText`
(`record-set.ts`), so it gets the same things the group key has:

- `.sheetsmith-record-input.sheetsmith-record-input-text`, which puts it in the
  shared hover and focus lists;
- at most 14ch on the summary line, and compressible to 5ch;
- left-aligned, spellcheck off, `—` as its empty state;
- the `<Field> <record>` accessible name and the same announcements;
- `editable.ts`' gesture, and the hover reveal (`ui/truncation.ts`) for a
  clipped value;
- an ellipsis on a clipped value while it is not focused, in both placements,
  as a clipped menu value has one (`1387b5c`). An input takes `text-overflow` on
  every engine, so no face is drawn for it; the rule is scoped to Record set's
  `.sheetsmith-record-field-text` box, which the stat block's text vital does not
  wear. **The mark waits for one pixel of overflow**, the headline's
  `OVERFLOW_SLACK` (`b1b6f21`), taken from the input's end padding: `1 hour: see
  below` passes a 14ch box by 0.66px at 13px (`scrollWidth` equals
  `clientWidth`), and drew `1 hour: see bel…` beside free space. With the end
  padding 1px less it fits whole (0.34px to spare) at every text size; Arcane
  Lock's Duration, 397.6px over, is marked. Held by `measure-groups.mjs` check
  11e at 1400 at all three sizes.

What differs is decided by one fact: whether this field is the one Group by
names (`groupField?.index === index`, which `namesKey` already decides):

| | Group key | Any other text field |
| --- | --- | --- |
| Link refusal | shared sentence | shared sentence |
| Line-break refusal | `A group name is one line…` | `Duration is one line…`, from the same builder |
| 40-code-point cap | yes | **no cap** |
| `suggestText` type-ahead | yes | **no** (deferred, BACKLOG row) |
| Commit moves the record between groups | yes (`regroup`) | no |
| Sample | `Fighter` / `Wizard` / `Cleric` cycle | `sampleText`: `Duration 1`, `Duration 2` |

`drawText` therefore takes the refusal function and an `isKey` flag. When the
flag is false it skips the `suggestText` call. The `commit` closure already calls
`regroup` only for the key's index.

**One line-break builder, parameterised by its subject.** The group key's
sentence and the plain field's are one function in `record-set.ts`, where every
Record set refusal is: `Not saved. ${subject} is one line, because the sheet
block holds one entry per line. Remove the line break.` The key passes `A group
name`; a plain field passes its label. It is the existing shape, so no third
wording is coined. The builder has one site, so its template stays a literal
there and is not added to `src/en.ts` (its header: text with one site stays a
literal there). **Stat block's own sentence is left alone**
(`stat-block.ts` ~:2522, `A field is one line, …`): it is another component's,
and this feature does not touch it.

### What a plain text field refuses at the commit

Shape as today: `refuse` on the binding, the draft kept, the standing notice
under the record through `refusalNotice`, the status region, `Not saved.` first.

| Reason | Message |
| --- | --- |
| A wikilink | `refusal(text)`: `fenced-link.ts`' shared sentence with the record's words. It is the same builder the number field and the group key use, so the three cannot drift. |
| A line break | `Not saved. Duration is one line, because the sheet block holds one entry per line. Remove the line break.` The group key's sentence with the field's own name (`fieldLabel`) as the subject, from the same builder, because a list may hold several text fields and the notice sits under the record, not the field. It must not say "group name": the field names no group. Unreachable by typing (an `<input>` strips line breaks), so it is held by a test only. |

**No length cap, and why.** The group key's 40 exists because its value becomes
a header's accessible name, read aloud once per group, on a single line in a
card as narrow as four columns. A plain field's value heads nothing. The file
format needs no cap either: `writeFenced` writes `key: value` on one line whatever
its length, and `readFenced` reads it back whole. PATTERNS §7 says to validate
what the file format requires, not what looks tidy. A cap would guard nothing in
the format. A long value on the summary line is clipped to its box, marked with
an ellipsis while it is not focused, and revealed on hover. That cost is visible and the author can fix it, with `placement:
'body'`.

**Not refused**, on `free-text-group-key.md`'s reading of `parse/fenced.ts`, which
holds for any text value:

- a colon, since the entry splits at the line's first;
- a slash, which is split only for a `number`;
- a semicolon;
- spaces at either end, which the commit trims;
- the reserved line starts, since a value never starts a line;
- empty, which writes `Duration: `.

### Where it draws

- **The summary line by default**, where every summary field draws.
- **`placement: 'body'`**, the existing per-field key, draws it in the opened
  record's field block above the prose. **The spec recommends body placement for
  a long value** (a material description), in the `fields` description, and does
  **not** refuse a summary-placed text field of any length. Placement is the
  author's call.
- **The body widens a text field.** In the body block today a text field is
  capped at 14ch, like the summary line, so "a diamond worth at least 300 gp"
  would be clipped even in the place this spec sends it. In
  `.sheetsmith-record-body-fields`:
  - the text field's pair takes `flex: 1 1 auto`;
  - its input's cap is lifted (`max-width: 100%`), so the value reads whole up
    to the body's width.
  - It still shrinks to its 5ch floor in a narrow body, and the hover reveal
    still holds past the edge.

  This applies to every text field in the body, the group key included.
  `Homebrew in the body`'s shot changes accordingly. It is one rule in
  `sheet.css` with a `styles.test.ts` assertion, and it is the droppable commit
  of **Smallest version**.
- **A condition, a hidden field, a body block whose every field is hidden** all
  behave as for any field. Nothing here is type-specific.

### The summary-line fit past 1600px

`record-line-fit.ts` already sizes a `text` field: its name at 6.73px a
character plus `TEXT_PX` 116.6. `lineFieldOf` already maps every text field to
that kind. **Nothing in the estimate changes.** What changes is the premise of
`MAX_FIT_TIER`'s comment (record-line-fit.ts ~105-109): "a list holds one text
field at most (the group key), so only long names reach past this; such a line
takes this tier, which is a residue and not a case".

**The arithmetic** (`lineFitPx = 96 + ΣF + 20 × (n − 1) + 96`):

| Line | Fields | Fit | Tier |
| --- | --- | --- | --- |
| Level `/ 9`, Casting time, Range, Duration, Prepared, Concentration, Ritual | 7 | 989.7 | 62 |
| The same plus V, S, M toggles and a `Uses` with a typed ceiling | 11 | 1232.8 | 78 |
| Plus `Material` as text | 12 | 1423.3 | 89 |
| Plus `School` as text (five text fields) | 13 | **1600.3** | 101 → 100 |
| Three text (Casting time, Range, Duration) and seven typed counters | 10 | 1595.1 | 100 |
| Three four-letter text fields and eight typed counters | 11 | **1628.3** | 102 → 100 |

The brief's guess that three text fields and counters pass 1600 is about half
right. A realistic three-text spell line lands at 990 to 1233px. Passing 1600
takes five text fields, or three beside eight counters: 11 to 13 summary fields.

**Ruling: such a line takes the top tier by design, and the table does not
grow.**

- A tier-100 line stacks up to 1600px. Past that it draws plain.
- Its only failure is in the band between 1600px and its own fit. There the
  name narrows under its six-em floor, clipped and revealed on hover
  (`record-summary-fields-first.md`). Fields leave the box only past a 96px
  shortfall, which means a fit above 1696px.
- That band needs a Record set container over 1600px wide, which is a
  full-width placement on a pane wider than most displays give a note.
- The line itself has eleven or more summary fields. Such a line is not
  scannable as one row anyway, and the spec's own advice (body placement for
  what is read rarely) is the author's remedy.
- Growing the table costs one container query per 16px: 25 entries per 400px
  in `styles.css` and the `styles.test.ts` run, for layouts no shipped starter
  holds.

**Reopens when:** a shipped starter, or a reported layout, has a summary line
estimated past 1600px. Then extend `MAX_FIT_TIER`, and the table follows it
(`styles.test.ts` already derives the table from the constant).

The build rewrites `MAX_FIT_TIER`'s comment to say this, with the five-text
line's figure.

### The heading strip turns on before two text fields fit under it

**Checked, and it does.** The strip's threshold, `232px + 96px × N`, was measured
with every field the widest number there is: a typed ceiling, 88px of track with
its margins (sheet.css, the strip block's header). The measured floor where the
name holds 96px is `188 + 92N` from two fields up. Under the strip a text field:

- has its name hidden, like every summary field there;
- is its input alone: 14ch is 112.6px (`TEXT_PX` less the field's
  `--size-2-1` gap), plus the 6px margin on each side. That is a **124.6px
  track, 36.6px more than the step was priced at**;
- has a track that can shrink toward its 5ch floor, or its heading's width if
  that is wider;
- grows its auto track toward 14ch in the grid's "maximize" step, at the same
  rate as the name track grows toward its 13em.

So, for T text fields among N, the strip needs about `188 + 92N + 36.6T` before
every text field is at 14ch with the name at 96px:

| Summary fields | Strip comes in at | Needs | Result at the threshold |
| --- | --- | --- | --- |
| 1 text (Class) | 328 | 316.6 | fits (as measured when the group key shipped) |
| 1 text and 1 counter (Homebrew strip) | 424 | 408.6 | fits |
| **2 text** | **424** | **445** | **name about 75px with both at 14ch, under its 96px floor** |
| **3 text** | **520** | **574** | **about 54px short: the name and the text fields share the shortfall** |
| 3 text and 1 toggle | 616 | 602 | fits by 14px |

Two or more text fields break the strip's own measured constraint ("no width at
which the strip is drawn and … the name's track is under six ems"). This is not
only a clipped value.

**The fix: a text field counts as one and a half fields toward the threshold.**
The component stamps `-fields-<N + ⌊T/2⌋>`, clamped to `MAX_TABULATED_FIELDS`, in
place of `-fields-<N>`. The threshold becomes `232 + 96 × (N + ⌊T/2⌋)`.

- **No CSS table changes.** The class and the track count are already
  separate: `--sheetsmith-record-fields` carries the true count for the shared
  tracks, and the class is "only the clamped one the threshold table is keyed
  on" (`record-set.ts` ~1106-1131).
- **The margin, checked for every T.** Against the typed-ceiling worst case, the
  threshold clears the need by `44 + 4N + 96⌊T/2⌋ − 36.6T`. That is at least
  `7.4 + 4N` for one text field, which is today's measured-good case and is
  unchanged. It is at least 30 for three, and positive for every T, since
  `96⌊T/2⌋ ≥ 48(T − 1)`.
- **⌊T/2⌋, not ⌈T/2⌉**, so a list with one text field (every shipped text-keyed
  list, and `homebrew_strip`) keeps its threshold to the pixel.
- **The new thresholds:** two text fields at 520, three at 616, and three with a
  toggle at 712.
- **Above 8.** A list whose effective count passes 8 takes the 1000px entry, as
  a nine-field list does today. That residue exists already, and this widens it
  by ⌊T/2⌋: weighting makes it reachable with fewer real fields (seven fields,
  four of them text). It is recorded in the `lineCount` comment and a
  `docs/BACKLOG.md` row (**Commit boundaries**, commit 5), not fixed.

**Measured, not trusted.** The figures above are derived from measured
constants, not measured on these lists. The build runs a harness sweep:
`measure-groups.mjs`, a new check over the `text-fields` state.

- **What it checks:** at every width where a list's strip is drawn, every
  summary text input is at its 14ch, the name's track is at least 96px, and no
  field leaves the delete glyph behind.
- **Widths:** from 150 to 1300px in half pixels, at the default text size and
  at `text=20` and `text=24`.
- **If a case fails:** the build raises the weighting to `⌈T/2⌉` without
  asking, re-runs the sweep, and corrects the figures and stamp tests here.
- **If `⌈T/2⌉` also fails:** the build stops and brings the failing lists,
  container widths and text sizes to the land stop. It tries no third weighting
  unasked.
- **Result (build, 2026-12-03):** `⌊T/2⌋` held. `node harness/measure-groups.mjs
  text-fields` exits 0 with no FAIL at the default size, `text=20` and `text=24`.
  Check 7g measured every summary text input under a drawn strip at its 14ch:
  "Spells, headed" draws its strip from 712px, "Two headed" from 520px (stacked
  to 519.5px). "Spells", "Skills" and "Material components" have no strip. The
  text-groups, record-groups and pinned-add states still pass every check.

### Layout editor surface

**No control changes.**

- **Holds** already offers **Text** last for a Record set, and **Add field**
  still writes `type: 'number'`.
- Choosing **Text** on any field now gives a working field, with no error on the
  canvas.
- **Group by** and `groupingOf` are unchanged.
- The editor draws Key, Heading, Holds, **Inside the opened record** and
  **Shown when** on a text field, as it does for the key.

The canvas draws a plain text field's sample (`Duration 1`, `Duration 2`) and no
type-ahead, as it already draws none for the key.

### Regimes, mobile and empty states

- **Unheaded, wide:** each text field at 14ch with its name beside it, the line
  tiered by its fit.
- **Stacked** (below its tier): the fields wrap under the name as whole pairs, as
  every stacked line does. A text input shrinks no further than its 5ch floor.
- **Headed:** under the strip at the new threshold, each text column's heading
  left-aligned over its first letter (`.sheetsmith-record-strip-text`, which
  already applies to every text field).
- **Mobile:** the existing input rules. Obsidian's phone input width and the
  plain line are an existing by-hand item (`record-summary-fields-first.md`).
- **Empty list:** unchanged. **A blank value:** `—`. **A list whose every field
  is text and blank:** a line of `—`s, each beside its name.
- **Error state:** none new. The refusal notices above, and the configuration
  errors that remain (a blank key, a colon in a key, duplicates, `total`,
  `publish`, levels, bounds), unchanged.

## Config fields

No key is added. One description changes:

| Key | Kind | Label | Description |
| --- | --- | --- | --- |
| `fields` | columns | Fields | The `Text is offered for one job …` sentences are replaced by: "A text field holds a short phrase the player types on each record, such as a duration or a specialty, shown beside the record's name while it is closed. It publishes nothing and no formula, condition or reset can read it. Tick \"Inside the opened record\" for a long value, and write prose with links in the record's body." The rest of the description is unchanged. |
| `groupBy` | text | Group by | Unchanged. Its "A text field lets a player invent a group…" sentence still holds for the text field it names. |

## Data and file model

- **One fence entry per text field per record**, `Duration: 1 minute`, in the
  record's `sheet` fence. There is no quoting, escaping or cap. The fence's
  grammar needs none for a value: `readFenced` splits at the first colon and
  trims, and `writeFenced` rewrites a line only where the value differs after
  trimming.
- **Hand-edited values are carried until committed.** A value such as
  `Range:   Self  `, `Duration: 1 hour: see below`, `Range: [[Self]]`, or a
  200-character line is read without correction. It stays on disk byte for byte
  until that field is committed to something different.
- **Constraint 3** holds by construction, as for the group key, and a test holds
  it over a note with several text fields (**Acceptance criteria**).
- **Constraint 2:** a typed link is refused at the commit, and one already
  present is carried.
- **Constraint 4.** Retyping a field to or from `text` keeps every entry: `2`
  read as text is `"2"`, and text read as a number is the existing non-numeric
  rule. Removing a field, or moving it to the body, keeps its entries. Renaming
  its key migrates them through the existing rename migration.
- **A layout that was an error now renders.** Opening such a layout writes
  nothing. A render commits nothing, and the first write to the note is the
  reader's first commit.
- **The layout gains no key.** A text field is a `fields[]` entry with `type`
  absent, or `"text"` if hand-written.

## Acceptance criteria

### Held by tests

- [ ] `record-set.test.ts`, configuration:
  - A non-key `{ key: 'Notes', type: 'text' }` renders a list with a text input
    per record and no error. So does a typeless non-key field.
  - Two and three text fields with no `groupBy` render.
  - A group key plus a plain text field renders, and is grouped by the key.
  - The "holds text, which a list can hold only…" sentence exists nowhere in
    `src/`. Checked by a grep at review, not by a test: a test scanning for a
    sentence this change deletes matches nothing from the day it lands and
    passes on any rewording (`docs/PATTERNS.md` §10). The removal itself is
    held by the three render cases above, which draw no error.
  - The two refusal tests at ~:581 and ~:609 flip to these assertions.
- [ ] `record-set.test.ts`, the scan "refuses every offered field type that
  cannot hold a value in a fence" (~:587):
  - It asserts that no offered type is refused (`refused` is `[]`), and keeps
    its `COLUMN_TYPES.length > 4` floor.
  - Its comment says why: every offered type is now storable.
  - "fails read, publishes nothing…" and "draws its error into its own
    container" (~:647, ~:654) move to a refusal that still exists (`total:
    true`).
- [ ] `record-set.test.ts`, the free-text-group-key block (~:7184-7205):
  - "refuses a second text field and a typeless field that is not the key"
    flips: both render, and the key still groups.
  - "publishes nothing from a list it refuses" and "shows the configuration
    error in place" move to the `total` refusal, or are deleted where another
    test already holds that.
  - Group-key-only cases stay pinned: the 40-code-point cap, the 41- and
    40-character pair, the emoji count, and `suggestText`.
- [ ] `sheet-view.test.ts` ~:390 and `editor/canvas.test.ts` ~:716 ("draws the
  configuration error in place when the text field is not the key") flip. On the
  sheet and on the canvas, with and without samples, a list whose text field is
  not the key draws its records and no `.sheetsmith-error`.
- [ ] Refusals on a plain text field:
  - `[[Self]]` is refused with `refusal`'s shared sentence, and the draft is
    kept.
  - A value with a line break is refused with exactly `Not saved. Duration is
    one line, because the sheet block holds one entry per line. Remove the line
    break.`, which names the field and not a group.
  - Values of 41, 90 and 200 code points are saved.
  - In the same list, the group key still refuses 41.
  - A colon, a slash, a semicolon and inner spaces are stored as typed; end
    spaces are trimmed; Escape after a refusal restores.
- [ ] Group-key-only behaviour:
  - In a list with a key and two plain text fields, a fake `suggestText` is
    called once per record, for the key's input only.
  - In a list with no `groupBy`, it is never called.
  - Committing a plain text field moves no record, opens no group and keeps
    focus where it was.
- [ ] Inert paths for a plain text field:
  - `scopeRows`' row values do not contain its key.
  - A computed field's formula or a `visibleWhen` naming it reports an unknown
    name.
  - `resetColumns` does not offer it, and `applyReset` with a binding naming it
    by hand writes nothing.
  - `scopeModifiers` is unchanged.
- [ ] `sample` for a list with a key and a plain text field:
  - The key gives `Fighter`, `Wizard`; the plain field gives `Duration 1`,
    `Duration 2` (`sampleText`).
  - Both round-trip through the component's own read and write.
- [ ] Round trip, Constraint 3:
  - The note's records hold: `Casting time: 1 action`; `Range:   Self  `;
    `Duration: 1 hour: see below`; `Range: [[Self]]`; a 200-character value; a
    blank `Duration: `.
  - It parses and serialises byte-identically.
  - A `write` to one text field changes that line only, and every odd line keeps
    its bytes.
- [ ] Constraint 4:
  - A layout with a typeless non-key field, over a note already holding entries
    for that key, `read`s ok and draws each entry in its input.
  - Rendering it calls no `onChange`.
- [ ] `record-line-fit.test.ts`:
  - The five-text spell line (Level `/ 9`, Casting time, Range, Duration,
    Material, School, six toggles, `Uses` typed) has `lineFitPx` over 1600 and
    `fitTier` equal to `MAX_FIT_TIER`.
  - So does the three-text, eight-counter line (1628.3).
  - The three-text realistic line (11 fields) is tier 78.
- [ ] `record-set.test.ts`, strip stamp:
  - Two text fields, headed, wear `-fields-3`, and `--sheetsmith-record-fields`
    is `2`.
  - Three text fields wear `-fields-4`; three and a toggle wear `-fields-5`.
  - One text field and a counter still wear `-fields-2`.
  - Seven fields of which four are text clamp to `-fields-8`.
- [ ] `styles.test.ts`:
  - A body-placed text field's rule lifts the 14ch cap inside
    `.sheetsmith-record-body-fields` only. The summary rule is unchanged, and
    `TEXT_PX` is still held to 14ch.
  - `styles.css` agrees with its sources.
- [ ] `list-fields.test.ts`, unchanged and passing: **Text** is last in a Record
  set's **Holds**, and **Add field** writes `type: 'number'`.

### Held by looking (`npm run harness`, `npm run harness:shot`, then `/design-review`)

The harness gains a state `text-fields` (`harness/samples.ts`, wired in
`harness.ts`), with five lists. Each is a different case:

1. **Spells.** Grouped by a `number` Level with `max: 9`. Three plain text
   fields (Casting time, Range, Duration) and a Concentration toggle. Its seven
   records include a blank Duration, a hand-edited `Range: [[Self]]`, a
   90-character Duration and `Duration: 1 hour: see below`.
2. **Spells, headed.** `fieldHeadings: true`, with the same three text fields
   and Prepared.
3. **Two headed.** `fieldHeadings: true` with only Range and Duration. This is
   the list that broke at 424.
4. **Skills.** A `level` Rank ring and a `Specialty` text field, four columns
   wide.
5. **Material components.** V, S, M toggles on the line and `Material` as text
   with `placement: 'body'`. One record is open, holding a long material.

The existing `text-groups` samples `bad_text_plain` and `bad_text_second` now
render. Their labels are retitled to what they show ("Text, ungrouped", "A key
and a second text field"). The `editor-text-groups` shot's comment drops "the
configuration error in place".

- [ ] `sheet-text-fields` and `-dark` at 1400: every case above. Each text
  field is sized for a short phrase with `—` when blank. A clipped value is
  revealed on hover (measured). The two headed lists draw their strip with each
  text heading over its column's first letter.
  - Measured by `measure-groups.mjs` check 11b, at 1400 and at 380: a pointer
    on Arcane Lock's 90-character Duration, clipped to 114.6px, sets `title` to
    the whole value. No still shows a native `title`, so this is a measurement
    rather than a hover shot.
- [ ] **A narrow sheet**, `sheet-text-fields-narrow` at `width=380`: every list
  stacks, and text pairs wrap whole under the name. No input is under 5ch, and
  nothing scrolls sideways (`scrollWidth` equals `clientWidth` on each list).
  - Measured for the 5ch floor (40.9px) by check 11d on the sheet as drawn:
    the narrowest text input is 114.6px at 380, at the default size, `text=20`
    and `text=24`, and at 1400. Check 7h holds it across the whole sweep, 150 to
    1300px at all three sizes, in every regime: the narrowest met is 54.4px
    (50.5px in Skills).
  - Measured by check 11a: every list and list box reads 344/344
    (`scrollWidth`/`clientWidth`) at 380, and at 1400 each is at its own width
    (1364, 677, 448 and 906px), none scrolling.
- [ ] **The largest text size**, `sheet-text-fields-text-24` at `text=24`:
  - Spells and Skills draw at their tier, plain or stacked, with no field wrapped
    inside its track.
  - The strip lists keep their thresholds, which are px.
- [ ] **`fieldHeadings` on with two or more text fields**, two framed shots of
  "Two headed":
  - One at a container just under its new 520px threshold: the strip is
    withheld, and the plain or stacked line is drawn.
  - One just over it: the strip is on, both inputs at 14ch, the name at 96px or
    more.
  - The container widths are recorded in this document.
  - Recorded: sheet `width=1080` gives "Two headed" a 519px block (strip
    withheld), and `width=1084` a 521px block (strip on). Measured off the
    `.sheetsmith-record-set` block, which is the container the strip's
    queries read. Shot as `sheet-text-fields-two-headed-under-520` and
    `-over-520`, framed on the list's cell.
- [ ] Material components: the opened record's `Material` fills the body's line
  and shows the long value whole at 1400. At 380 it shrinks to the body's width
  and reveals on hover. `Homebrew in the body`'s key is re-shot and judged under
  the same rule.
  - Measured by check 11c: the 57-character Material is 810.8px and unclipped,
    with no `title`, at 1400. At 380 it is 248.8px, clipped, and a pointer on it
    sets `title` to the whole value.
- [ ] `node harness/measure-groups.mjs text-fields` passes:
  - checks 7a, 7b and 7c, for every list;
  - the new strip check above, at the default size, `text=20` and `text=24`,
    under `⌊T/2⌋`, or under `⌈T/2⌉` if the build raised it. Either way the
    weighting used is recorded here. A failure under both is brought to the
    land stop instead of ticked.
  - The text-groups and populated states still pass every check.
- [ ] The editor canvas (`surface=both&state=text-fields&open=…`) draws
  `Duration 1` and `Duration 2` for a plain text field and two sample groups for
  a key, with no configuration error.

### By hand, for the owner (no review ticks these)

- [ ] In Obsidian, on the vault fixture below, desktop and a phone emulation:
  - Type a duration and press Enter; the note's line reads `Duration: 1 minute`.
  - Paste `[[Self]]` into Range; it is refused with the draft kept, and Escape
    restores it.
  - Typing in a plain field opens no suggestion popup; typing in the key does.
- [ ] Widen the pane across Spells headed's threshold; the strip comes in with
  every text field whole and the name readable, at Obsidian's 15/16 offset.
- [ ] Close and reopen the note; its bytes are unchanged by opening, by
  collapsing a group, and by focusing a field and leaving it unchanged.
- [ ] **WebKit** (Safari, or the iOS app): a clipped text value ends in an
  ellipsis at rest, on the summary line and in the opened record (Arcane Lock's
  Duration, Revivify's Material at a phone width). Focusing it drops the mark
  and the value scrolls under the caret. The harness shots are Chromium's, and
  WebKit is the engine that ignored `text-overflow` on a select (`1387b5c`).

`npm run vault:check -- record-set-text-fields` now runs the desktop half of the
first three items in the real app: the duration commit, the refused link and its
Escape, the key's suggestions against a plain field's none, the strip on either
side of "Range and duration"'s 520px, and the three ways of reading the note
without writing it (`docs/features/vault-check.md`). The phone emulation and
WebKit items stay by hand.

### The throwaway vault fixture

The vault is outside the repository, so its recipe lives here (`AGENTS.md`).
Work goes in the vault `SHEETSMITH_TEST_VAULT` names, in the Record fixtures and
not in Aramil, which stays plain.

**`Sheetsmith layouts/Record variations.sheetsmith`** gains these components.
Every existing one is an unchanged control.

- `spell_details` ("Spell details"), eight columns wide, four rows tall. Fields:
  - `Level`, a `number` with `max: 9`;
  - `Casting time`, `Range` and `Duration`, each with no `type`;
  - `Concentration`, a toggle.

  `groupBy: Level`.
- `spell_details_headed` ("Spell details headed"): `fieldHeadings: true`, with
  `Casting time`, `Range`, `Duration` and `Prepared` (a toggle).
- `range_duration_headed` ("Range and duration"): `fieldHeadings: true`, `Range`
  and `Duration` only, six columns wide, so its threshold can be crossed by
  resizing the pane.
- `skill_specialties` ("Skills with specialties"), four columns wide: `Rank`, a
  `level` with `levels: ["Untrained", "Trained", "Expert"]`, and `Specialty`.
- `material_components` ("Material components"): `V`, `S` and `M` toggles and
  `Material` with `placement: 'body'`.

**`Characters/Records.md`** gains a section for each:

- `## Spell details`: Bless (`1 action`, `30 feet`, `1 minute`, Concentration
  on), Shield (`1 reaction`, `Self`, `1 round`), Fireball (Level 3, `1 action`,
  `150 feet`, and a blank `Duration: `), Mage Armor with `Range: [[Self]]`, one
  with a 90-character Duration, and Hex with `Duration: 1 hour: see below`.
  Fireball's Duration is blank on purpose: the vault check types into it.
- `## Spell details headed` and `## Range and duration`: the first four of
  those.
- `## Skills with specialties`: five records, such as Athletics / `Climbing`
  and Performance / `Lute`. `Rank` is a `level`, which stores a position and
  not a name, so the records store `Rank: 1` (Athletics, Trained),
  `Rank: 2` (Performance, Expert), `Rank: 1` (Arcana, Trained), `Rank: 0`
  (Stealth, Untrained) and `Rank: 1` (Survival, Trained). A name stored there
  draws every ring as Untrained.
- `## Material components`: three records, one with `Material: a diamond worth
  at least 300 gp, which the spell consumes`.

The existing `## Text with no Group by` and `## Two text fields` sections were
drawn as configuration errors. They now render the entries they already hold:
the Constraint 4 check, with no note edit.

**Press**: the by-hand list above.

## Commit boundaries

These are a plan for `/land-it`, not a schedule. The tree stays uncommitted
through implementation and every round of findings.

1. **`feat: Let a Record set record hold text fields beside its group key`.**
   - `configError`'s text clause removed.
   - `drawText`'s `isKey` and split refusal, with the plain line-break sentence;
     `suggestText` gated on the key.
   - `sampleField`'s `sampleText` branch for a non-key text field.
   - The amended comments:
     - the `columnOptions` block and the `fields` description in
       `record-set.ts`;
     - `storedLayer`'s "a text field is a group key";
     - `types.ts`' `columnOptions` note;
     - `column-types.ts`' third policy ("holds a `text` field only as the one
       its list is grouped by");
     - `list-fields.ts` ~:1501 and ~:2181 ("as a group key").
   - The file header at `record-set.ts` ~:29.
   - The flipped and added tests in `record-set.test.ts`, `sheet-view.test.ts`
     and `canvas.test.ts`.
2. **`feat: Hold a Record set's heading strip back until its text fields fit`.**
   - `stripPricedFields`' `N + ⌊T/2⌋` (`record-line-fit.ts`), with its comment and its test, and `lineCount` reading it.
   - The strip block's header in `sheet.css` (the threshold formula and why a
     text field is priced).
   - `MAX_FIT_TIER`'s rewritten comment.
   - The `record-line-fit.test.ts` cases and the `record-set.test.ts` stamp
     cases; the regenerated `styles.css`.
3. **`feat: Let a text field inside an opened record use the body's width`.**
   - The body rule in `sheet.css`, its `styles.test.ts` assertion and the
     regenerated `styles.css`.
   - Droppable alone: dropping it is the smallest version.
4. **`test: Photograph and measure Record set text fields`.**
   - The `text-fields` harness state and its shots.
   - The retitled `text-groups` samples and the `editor-text-groups` comment.
   - `measure-groups.mjs`' strip check, with the figures recorded here.
5. **`docs: Record text fields on a Record set`.**
   - The SPEC §4.2 and §13 corrections listed under **Model question**, with
     the amendment's date.
   - `docs/UI.md` §9's two rows, and the pointers in `free-text-group-key.md`
     and `record-set.md`.
   - This document's status.
   - Two `docs/BACKLOG.md` § UI rows. BACKLOG has no row for the strip's clamp
     (checked 2026-12-03), so the second is new. First, 535 characters:

   | A Record set text field that is not the group key offers no suggestions | `components/record-set.ts` `drawText`, `view/text-suggest.ts` | Hand a non-key text field the values its own field already holds on this character through `suggestText`, so a Duration typed once is one pick on the next spell. Deferred by `docs/features/record-set-text-fields.md`: the key's list is group names, and a plain field's would be every value typed in it | A reported mistyped value, or a shipped starter with a non-key text field such as Duration |

   Second, 465 characters:

   | A headed Record set past eight effective fields takes the 1000px strip threshold | `components/record-set.ts` `lineCount`, `styles/sheet.css` strip entries | The threshold table stops at eight, so N + ⌊T/2⌋ over eight is clamped and the strip comes in at 1000px however wide the fields are. Text weighting makes it reachable with seven real fields. Tabulate past eight, or withhold the strip there | A shipped or reported headed list past eight effective fields |

## Deliberately not doing

- **Table's text column.** Out of scope; Table already holds text in markdown
  cells.
- **Strings in §5.** The §13 entry "What a string type in the expression language
  would unlock" stays deferred. No formula, condition, aggregate, reset or
  modifier reads a text field.
- **Sorting records by a field.** Separate planned work.
- **Starter layouts.** No text field is added to the 5e or PF2e spellbooks, or
  to any palette entry (Spellbook, Features). A starter pass is planned
  separately.
- **Suggestions on a non-key text field.** Deferred, with the BACKLOG row above
  naming Duration as the case.
- **A cap on a plain text field**, or refusing a long value on the summary line.
  Placement is the author's choice, and the format needs no cap.
- **Growing the fit tier table past 1600px.** Top tier by design, with the
  trigger above.
- **The strip's clamp at eight effective fields.** An existing residue, widened
  by ⌊T/2⌋. Recorded at `lineCount`, where the clamp is, and in the new
  `docs/BACKLOG.md` § UI row (commit 5).
- **The height of a stacked list at a phone width.** At a 380 sheet a spell with
  three text fields and a toggle stacks to 166px, so a four-row list (253px)
  shows about one and a half. The wrapped fields' row gap is the 20px
  hit-target gap across (`.sheetsmith-record-fields`), and that gap belongs to
  every Record set's stacking tiers, not to text fields. No change here: the
  `docs/BACKLOG.md` § UI row "A stacked Record set at a 380 sheet is tall"
  holds it.
- **A wider text field on the summary line, or one per field width setting.**
  The 14ch box and the hover reveal stand.
- **The GitHub issue.** It is not touched, and stays open until a release
  carries this.
