# Starter 5e: the launch review

Status: shipped (approved by the owner on 2026-12-17: the full design, with
five rulings folded in: `training` relabeled in this pass, `languages` kept
and moved, no harness state, point 2 confirmed in the vault, and the compact
Card face split off)
Board card: one pass over the 5e starter (`src/starters/5e.json`) answering a
reader's review of the README screenshots on the r/ObsidianMD launch thread.
Lands on `release/0.13.0`. The PF2e and Forged in the Dark starters are not
touched.

## Model question

None. Every change below is a position or a parent container, and every
mechanism it uses has shipped. Three of the eight points ask for something the
config cannot express. Each one is named below as its own future feature, and
none is built here.

The rule is the precedent's (`starter-5e-paper-layout.md`): **every component
keeps its `id`, `type` and `label`**. A note written against the old starter
then reads the same values under the same headings, and every formula and
modifier reference still resolves. **Two stated exceptions, by owner ruling.**
`training` keeps its `id` and `type`, and its label changes from "Proficiencies
and languages" to "Proficiencies" (point 8 gives the argument). No formula or
modifier reads `training`, and an id is what they would read, so no reference
moves. `proficiency` keeps its `id` and `type`, and its label changes from
"Proficiency" to "Proficiency bonus" (point 4 gives the argument). It stores
nothing in the note, so no heading can be orphaned.

## What it does

The header gets tighter: a narrower Passport, Hit points at half its width, and
the small trackers moved up beside it. Proficiency becomes a small card in the
margin, labeled "Proficiency bonus", instead of a wide box above the saves.
Combat reads attacks first. The front page gives proficiencies and languages a
box each, "Proficiencies" and "Languages", both shorter than the one tall box
they share today. For skills, saves on the ability cards, and attack column
widths, the spec says why config cannot do them and names the component change
that would.

## Smallest version

Positions only, with no component changing container. Hit points goes to
`7,2,2,1` and Hit dice to `9,2,2,1`. Proficiency moves up into the header at
`11,2,2,1`, Saving throws to `3,3,3,3` and Skills to `3,6,3,7`. Combat is
reordered as point 6 describes. That answers points 5 and 6 and part of point 4,
and leaves the right column as it is. It gives up point 1, since the Passport
stays six columns wide, and point 8, since the tall box stays.

## The eight points

Each point says first whether config can express it. Every "today" claim in the
brief was checked against `5e.json` and the component code. All of them hold
except one, the claim under point 2.

### 1. Shrink the player card, or fold AC, Speed and HP into it: **shrink, by config**

The Passport goes from 6 columns to 4, `1,1,4,2`. In both README shots, the right
45% of the card is empty beside the chips. Folding is declined, because it means
storing Armor class, Speed and Hit points in the Passport's section. That changes
the `type` of `armour_class` (card) and `hp` (pool), and a Pool's controls and
temporary points have no Passport equivalent.

At 4 columns the header has eight two-column slots to the Passport's right. Five
come from the components already there, and the other three take Inspiration,
Death saves and Exhaustion from the right column. **This is where points 1 and 8
pull against each other.** The right column (rows 3–12) has to end in a
stretcher on row 12, so every card that leaves it makes `training` taller. With
three cards gone, the box would grow from 7 rows to 9. Point 8 resolves this by
moving a second box into that column.

**Recorded by the build: the 4-column Passport stacks.** Under a 400px face,
`@container sheetsmith-passport (max-width: 400px)` draws the portrait above
the name instead of beside it (`src/styles/sheet.css:7907`). At 4 columns the
face crosses 400px below a sheet about 1215px wide, so from there down the
header grows: at a 1164px sheet it is 361px tall where it was 292px. The
6-column Passport kept its header at 292px at every width down to 1000px. The
four columns stay in this pass, and the stacking width is a follow-up: **a
narrower Passport stacking width**, so a card that has room for its portrait
beside the name keeps it there.

### 2. Ability short name to the left in the skills card: **needs a component change**

**The brief's premise is half wrong, and the wrong half matters.**
`namePosition: 2` already draws the columns as Training, Ability, Skill, Total,
so the abbreviation already sits left of the skill name. Two other things are
what the reader actually saw:

- **The gap.** Ability is the table's only text column. A table's slack goes to
  its prose column (`docs/UI.md` §4; `.sheetsmith-table-text` takes
  `width: 100%` and `.sheetsmith-table-has-text` drops the name to `auto`). So
  "DEX" sits against the ring and the skill name is pushed right, next to Total.
- **The value is typed per character, and a new character has none.** Ability
  is a plain text column. The starter declares no cell for it, and no Table
  column has a default. The skill's ability is in the row's `values.ability`,
  which is a formula and is never drawn. Mireth's `DEX`, `WIS` and so on were
  typed into her note. A fresh character shows an empty field, and the layout
  editor samples it as "Ability 1".

Config cannot close either gap. `namePosition: 1` moves the abbreviation to the
right of the name, which is the opposite of the ask. Putting Ability first puts
it before the ring. Dropping `secondary` changes the weight, not the width. A
computed column cannot yield "DEX", because the language has no strings (§13,
"What a string type… would unlock"). **This pass leaves Skills as it is.**
Follow-up: **a declared row gloss** (the per-row short name). The layout would
state each row's qualifier (`DEX`), drawn in the name cell beside the name at
its own width, so no character has to type it.

**Confirmed in the vault before point 2 is closed** (owner ruling). The reading
above comes from the code and the README shots, not the app. So the build
creates a new character on the new starter in the throwaway vault and records
two things: where the Ability column draws relative to the skill name, and
whether its field is empty. If it is empty, as the code says, that gap belongs
to the row gloss follow-up and not to this pass, and the build says so. If it
holds a value, the build stops and reports, because this section's reasoning is
then wrong.

**Recorded by the build (2026-12-17), on the empty character, with the sheet
1300px wide.** `npm run vault:check -- starter-5e-launch-review`, the check
named for a new character's Ability column, read it in the real app. The
headings read Training, Ability, Skill, Total in the DOM; Training and Ability
set `hideHeading`, so only Skill and Total show. On the Acrobatics row, measured
from the table's left edge, the ring is at 0–37px, Ability at 37–135px, the
name at 135–260px and Total at 260–317px. So Ability already draws left of the
skill name, and its 98px is what pushes the name right. All 18 Ability fields
are empty. The code reading holds, so the gap goes to the declared row gloss
follow-up and is not fixed in this pass. The check asserts both readings on
every run, and its shot of the Skills table shows the empty column.

### 3. Saves on the ability cards, Saving throws table optional: **needs a component change**

A Card set entry carries exactly one derived reading (`derived`, plus
`effective` for the value pill). It has no second line and no per-entry stored
ring, so a save total on each ability card is not expressible in layout JSON.
Nothing in a layout marks a component optional either. The closest thing today
is a reader deleting the component from their own copy of the layout, and §10
keeps the section.

**The 2024 printed sheet does put the saving throw inside each ability box,**
with its proficiency mark, and puts that ability's skills under it in the same
box. Sources: [Wargamer](https://www.wargamer.com/dnd/redesigned-character-sheet-2024),
[GamesRadar](https://gamesradar.com/tabletop-gaming/new-dandd-character-sheet-makes-understanding-skills-easier-and-also-somehow-much-harder).
**That settles where a save belongs, and not how to put it there.** It goes
further than the reader asked by moving the skills in too, at the cost of their
alphabetical order, which is the sheet's most-cited criticism. It also needs
what a Card set lacks: a stored proficiency mark and a computed total for each
entry.

**This pass keeps the Saving throws table placed**, moved up a row to `3,3,3,3`
where Proficiency was. Follow-up: **a second reading on a Card set entry.** The
first use would be reading the total the Saving throws table already publishes
(`saves.STR`), so the proficiency ring stays on the table. "Optional" is a
second question that only becomes worth asking once the cards show the number.
The table would then exist only to set the ring, so the two belong in one
feature, not in this one.

### 4. A quieter Proficiency card: **by config, as far as placement goes**

A Card's headline size is the same on every Card, and nothing in config makes
one quieter. What config can change is where it sits and how wide it is.
Proficiency leaves the 3-column box heading the saves column, where it reads at
the same weight as an ability, and becomes a 2-column card at the top of the
right margin, `11,3,2,1`. Putting it in the header was considered and rejected:
there it would stand beside Armor class and Initiative, the most-read numbers on
the sheet, which promotes it. Follow-up: **a compact Card face**, with label and
number on one line at body size. That would make a card quiet by its face, not
only by where it sits. It is split off as its own feature, like the others.

**`proficiency` is relabeled "Proficiency bonus" in this pass** (owner ruling),
the second exception to the keep-the-label rule. Its `id` and `type` stay the
same. In the margin, a card reading only "Proficiency" sits directly above a box
titled "Proficiencies" and reads as its heading, so the label names what the
number is. The rename costs nothing, because the card writes nothing to the
note. Its value is derived and hidden (`hideValue`), so `valueShown` is false
(`src/components/card.ts:215`) and the value commit never runs (`:734`). Its
note is hidden (`hideNote`), so the note commit never runs either (`:763`). A
Card has no reset of its own. No `## Proficiency` section can exist in a note,
so no heading is orphaned, and formulas read the `id`.

### 5. Hit points at half width: **by config**

`hp` goes from `7,2,4,1` to `5,2,2,1`, the same width as Hit dice. Hit dice
already draws its value, its ceiling and three controls at two columns. Hit
points adds the Temp pill and the fill bar, so its fit is an acceptance
criterion and not an assumption.

### 6. Combat ordered attacks, conditions, defenses: **by config**

Inside `tab_combat`: Attacks `1,1,5,5`, Conditions `1,6,5,3`, Defenses
`1,9,5,2`. That answers the order. It does not close the band's foot: Defenses
is a Rich text, but it does not fill the foot of the Pages tab set. `docs/UI.md`
§4 gives the reason: a tab set is a sound foot only with a box at the foot of
every tab, "nor even then, since every panel is as tall as its tallest sibling
tab". The design review measured the void under the Combat tab at a 1300px
sheet: 262px before this pass, 282px as first built, and 251px with the final
placements of Abilities and Senses. On a phone it is 405px under the tab's last
box both before this pass (Attacks) and after it (Defenses). No config reaches
it, so this pass leaves it, and `docs/BACKLOG.md` § UI records the phone band.

### 7. Narrower Damage and Range columns in Attacks: **needs a component change**

Damage, Range and Notes are all text columns, and every text column is
`width: 100%` with an `8em` floor, so they split the slack between them. No
Table column has a width key. `secondary` on Range is declined:
`starter-layouts-follow-up.md` ruled that `secondary` is a type rank for a gloss
and not a width rule, and Range is read at the moment of attacking. **This pass
leaves Attacks' columns as they are.** Follow-up: **a short text column**, sized
to its content the way a declared name is, for a cell that holds a token
(`1d4+2`, `20/60`) and not prose.

### 8. Proficiencies and languages should not read as an empty field: **partly by config, plus one label**

The look is Rich text's placed box. It is `height` rows tall whatever it holds,
wears field chrome, and is fixed by the component: `PLACEHOLDER` and the box are
not configurable. Two lines of text in a 7-row box read as an empty input, and
no config changes that. The part config can reach is the box's size and what
the box is for.

**The overlap.** `training` ("Proficiencies and languages", right column) and
`languages` ("Languages", in the Features and traits tab) both shipped in the
first starter, so languages has had two homes since launch. **Decided: one job
each, both on the front page.** `training` holds equipment training and
proficiencies (armor, weapons, tools). `languages` holds languages. The 2024
sheet makes the same split, an "Equipment training & proficiencies" box apart
from a separate Languages box. As far as could be checked, that Languages box
is on its second page; this was not confirmed from the PDF itself. So
`languages` moves from `tab_features` to the right column, which also resolves
point 1's height problem:

- right column: `proficiency` `11,3,2,1`, `training` `11,4,2,5`, `languages`
  `11,9,2,4`. Two boxes of 5 and 4 rows replace one box of 7.
- Features and traits: `species_traits` grows into the space, `9,3,4,4`.

**`training` is relabeled "Proficiencies" in this pass** (owner ruling). Its
`id` and `type` stay the same. This is the first exception to the keep-the-label
rule, and unlike the second (point 4), `training` does hold a note section, so
the argument is about who can be affected. Starters are copied into
the vault on install, and an installed layout is never rewritten
(`starter-layouts-refresh.md`), so every existing layout and every character on
it is untouched. The only exposure is a reader who reinstalls the starter over
old characters. Even then §10 keeps the `## Proficiencies and languages`
section in the note: it stops being drawn, and nothing is deleted. That is a
narrow, recoverable case, and the alternative is a front page showing
"Proficiencies and languages" directly above "Languages". No formula or
modifier reads `training`.

The follow-up for the box itself is **Rich text at rest drawn as prose**: field
chrome only on hover or focus, so a filled box reads as text and not as an empty
input. The same follow-up owns Languages reading as an empty field on a new
character: this pass gives it its own box and leaves the box's look alone.

## The arrangement

Every placement that changes. Anything not listed keeps its current position.

| id | today | becomes |
| --- | --- | --- |
| `passport` | `1,1,6,2` | `1,1,4,2` |
| `armour_class` | `7,1,2,1` | `5,1,2,1` |
| `initiative` | `9,1,2,1` | `7,1,2,1` |
| `speed` | `11,1,2,1` | `9,1,2,1` |
| `inspiration` | `11,3,2,1` | `11,1,2,1` |
| `hp` | `7,2,4,1` | `5,2,2,1` |
| `hit_dice` | `11,2,2,1` | `7,2,2,1` |
| `death_saves` | `11,4,2,1` | `9,2,2,1` |
| `exhaustion` | `11,5,2,1` | `11,2,2,1` |
| `abilities` | `1,3,2,7` | `1,3,2,8` |
| `proficiency` | `3,3,3,1`, "Proficiency" | `11,3,2,1`, "Proficiency bonus" |
| `saves` | `3,4,3,3` | `3,3,3,3` |
| `skills` | `3,7,3,6` | `3,6,3,7` |
| `senses` | `1,10,2,3` | `1,11,2,2` |
| `training` | `11,6,2,7`, "Proficiencies and languages" | `11,4,2,5`, "Proficiencies" |
| `languages` | in `tab_features`, `9,5,4,2` | top level, `11,9,2,4` |
| `species_traits` | `9,3,4,2` | `9,3,4,4` |
| `attacks` | `1,6,5,5` | `1,1,5,5` |
| `conditions` | `1,3,5,3` | `1,6,5,3` |
| `defences` | `1,1,5,2` | `1,9,5,2` |

The four body bands keep their widths `[2, 3, 5, 2]` and their feet (table,
table, tab set, Rich text), and all end on row 12. The header stays two rows.
The new placements are prototyped in the throwaway vault first, as the
precedent was. A placement the prototype shows clipping is reported to the
owner before it is changed.

**Abilities and Senses, by owner ruling at the land stop.** As first built,
Abilities kept `1,3,2,7` and Senses `1,10,2,3`, and a gap opened under Saving
throws: at a 1300px sheet, 0px beyond the row gap before this pass and 94px as
first built. With Abilities spanning eight rows and Senses one fewer, the build
measures it at 24px beyond the row gap. Senses still ends on row 12 with the band, and the
phone order does not change, because Senses at row 11 still follows Languages
at row 9.

**Reading order is grid order.** `walkComponents` sorts by row, then column, and
that order decides Tab order and the order cards stack in on a phone. The header
reads Passport, Armor class, Initiative, Speed, Inspiration, then Hit points,
Hit dice, Death saves, Exhaustion, so Inspiration comes before Hit points. The
right column interleaves with the other bands: Proficiency bonus comes after the
Pages tab set, Proficiencies before Skills, and Languages after Skills. Today's
order is already interleaved, so nothing that worked stops working. Nor did the
old order keep Skills beside Saving throws on a phone: on `release/0.13.0`,
Death saves, Exhaustion, and Proficiencies and languages stacked between them.

## Config fields

None added or changed.

## Data and file model

Nothing is stored differently. An installed starter is never rewritten
(`starter-layouts-refresh.md`), so this reaches new installs only. A note that
does meet the new starter reads every value under the same heading, with one
exception: `training`, whose old section stays in the note undrawn (point 8).
The other relabeled component, `proficiency`, stores no section (point 4).
`languages` reads as before, because a section keys on its label and not on its
parent container. The precedent relied on the same thing when it moved Armor
class and Initiative out of Combat.

## Verification

- `src/starters/index.test.ts`: `PINNED` is regenerated from the built layout,
  with 55 walked components and 18 at the top level (was 17, since `languages`
  rises). The four-column case and "ends all three columns on the same grid
  row" stay green unchanged. Otherwise only comments change, and each is named
  in the landing. Two comments go false and are rewritten: the `HEADER_ROWS`
  docstring ("identity beside armor class, initiative, speed, hit points and
  hit dice"), and the four-column case's comment ("topped by proficiency"; the
  right column as "inspiration, death saves, exhaustion").
- `npm run vault:check -- starter-5e-launch-review`: a check script under
  `vault-check/checks/`. It opens the fixture character, asserts the criteria
  below in the real app, and restores every file byte-identical. **Fixture**,
  recorded so a clone can rebuild it:
  - **A scratch layout file kept in the vault as a fixture**, under a name that
    cannot collide with an installed "Starter 5e" (for example
    `Starter 5e launch review`). The check overwrites it with the bundled
    `5e.json` bytes, with only `name` changed to match, and the runner restores
    it byte-identical afterwards. So the fixture note opens cleanly outside a
    run, too. It is kept as a file and not created by the check because the
    runner refuses a `created` path that already exists.
  - **One character note** naming that layout, holding all six Passport fields
    and a portrait embed, Hit points `18/25` with Temp `0`, Hit dice `3/4`, two
    attacks, three lines in Proficiencies, and one line in Languages.
  - **A second, empty character note** on the same layout, for point 2's check
    of the Ability field on a new character.
- Shots: desktop and phone width, light and dark, taken from a scratchpad page
  on the real renderer and kept out of the repository, with no new harness
  state. The page is a script bundled with esbuild. It imports `parseLayout`,
  `parseCharacter`, `getComponent`, `buildSheet` and `renderGrid`, with
  `obsidian` aliased to `src/test/obsidian-stub.ts`, and it links `styles.css`,
  `src/standalone/theme.css` and `harness/obsidian.generated.css`, the three
  `harness/index.html` loads. The screenshots are taken with headless Chrome the
  way `harness/shot.mjs` does.
- Gates: `npm run lint`, `npm test`, `npm run build`, `npm run docs:build`.

## Acceptance criteria

- [x] Every component in `5e.json` has the `id` and `type` it has on
      `release/0.13.0` today, and the same `label` except `training`, which
      reads "Proficiencies", and `proficiency`, which reads "Proficiency
      bonus". Walked count 55, top level 18.
- [x] Placements match the arrangement table, and `PINNED` agrees.
- [x] With the sheet itself 1300px wide (set by emulation in the vault check,
      not by the window width), Hit points at two columns draws its value, its
      ceiling, Temp, and all three controls inside its box, with nothing
      clipped, in both themes.
- [x] At the same 1300px sheet width, the four-column Passport draws the name
      and all six chips with none clipped.
- [x] At phone width, the sheet stacks in grid order: Passport, Armor class,
      Initiative, Speed, Inspiration, Hit points, Hit dice, Death saves,
      Exhaustion, Abilities, Saving throws, Pages, Proficiency bonus,
      Proficiencies, Skills, Languages, Senses, Details. Nothing in the header scrolls
      sideways.
- [x] The Combat tab reads Attacks, Conditions, Defenses from the top.
- [x] The right column reads Proficiency bonus, Proficiencies, Languages, and
      ends on row 12 level with the other bands.
- [x] Point 2 is confirmed in the vault before it is closed. On the empty
      character, the build records where the Ability column draws relative to
      the skill name and whether its field is empty. An empty field is assigned
      to the declared row gloss follow-up and is not fixed in this pass.
- [x] The Features and traits tab holds no Languages box, and Species traits
      fills the space.
- [x] Skills, Saving throws and Attacks keep their columns exactly as they are.
- [x] PF2e and Forged in the Dark sources are byte-identical.
- [x] The vault check passes and restores every file, and all four gates pass.

## Commit boundaries

1. `feat: Answer the launch review on the 5e starter`. Contains `5e.json`, the
   regenerated `PINNED`, the two corrected test comments, the vault check
   (`vault-check/checks/starter-5e-launch-review.mjs`), and
   `vault-check/drive.mjs`, which now exports `sizeSheet`, `ROOT` and `LABELS`
   for it.
2. `docs: Record the 5e starter launch review`. Contains this file with
   `Status` flipped; the `docs/PATTERNS.md` §2 sentence that `drive.mjs` exports
   the selectors it owns as well as its helpers; and the `docs/BACKLOG.md` rows
   this pass opened: in § Patterns, moving the two older checks onto `sizeSheet`
   and a scan refusing a check that redeclares a `drive.mjs` constant; in § UI,
   the phone band under the Combat tab, Exhaustion clipping "Rested", and Hit
   points wrapping at a 500px sheet. SPEC needs no edit: the starter's
   arrangement is not in it, and no §13 question is settled.

## README images

Served from `main`, retaken at release time and not in this pass:

- **Stale:** `images/character-sheet.png` and `images/character-sheet-light.png`
  (header, Proficiency bonus, Combat order, right column) and `images/layout-editor.png`
  (the same canvas, plus the panel's Position reading `7,1,2,1` for Armor class).
- **Not stale:** `images/markdown-note.png`. It shows note text, which this pass
  does not change, and a note's section order is the order its sections were
  first written, not layout order.

## Deliberately not doing

- **Six follow-up features, each split off as its own spec:**
  - a narrower Passport stacking width (point 1);
  - a declared row gloss on a Table, the per-row short name (point 2);
  - a second reading on a Card set entry, with "optional" decided alongside it
    (point 3);
  - a compact Card face (point 4);
  - a short text column on a Table (point 7);
  - Rich text at rest drawn as prose (point 8).
- Folding Armor class, Speed and Hit points into the Passport. It changes two
  components' `type`.
- Retiring `languages`. The owner kept it, and moved it to the right column to
  give it the job described under point 8.
- A harness state for starters. The harness renders its own samples, so the
  shots come from a scratchpad page instead (owner ruling).
- Grouping skills under their abilities, as the 2024 sheet does. Nobody asked
  for it, and it costs the alphabetical order.
- Any change to the PF2e or Forged in the Dark starters, to a layout already
  installed in a vault, or to the README images themselves.
- Rules text of any kind (SPEC §11). The 2024 sheet is cited for its
  arrangement only.
