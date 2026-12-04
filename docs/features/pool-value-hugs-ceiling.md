# Pool value hugs its ceiling

Status: shipped
Brief: a Pool whose value is one or two digits draws a visible gap between the
value and its ceiling's slash: the 5e starter's Hit dice reads "3 /" with a
space that is not in the text, in every 5e screenshot, the README's included. A
user on the plugin's launch thread read the input box behind the number as a
space. Make the value sit against the slash the way the text "3 / 5" would,
without changing what the field accepts or how it is edited.

Standard route (`docs/WORKFLOW.md` § Routes). Stops: spec approval, the land
stop. The evidence is the vault check (`docs/features/vault-check.md`), not the
harness, which is being retired: no harness shot, sample or measure script is
added or run.

## Model question

None. A stylesheet change, one state class stamped in `pool.ts`, and one
custom property `pool.ts` writes; it touches no SPEC §13 question, stores
nothing, publishes nothing, and the contract does not grow.

## What it does

Beside a ceiling, a Pool's value field is as wide as its digits and no wider,
so `3/5` reads as one reading with a typographic gap rather than `3   /5`, and
the reading's ink sits on the card's centre line at every digit count, wide
and narrow, at the default and the largest text size. Stepping the value
within a digit count moves nothing; crossing one (`9 → 10`, `99 → 100`) moves
the reading by about half a digit, which is the accepted cost. A Pool with no
ceiling is drawn exactly as today: a `4ch` box, centred.

## Why the design was amended

The first approved design kept a box (`3ch` where field-sizing is supported,
`4ch` elsewhere) and pushed the digits to its end. Built and measured, it did
close the gap (4–5.5px from digit to slash), but the land-stop shots showed
what it cost: the box's empty part moved to the value's start side, so the
one-digit reading sat **17.3px right of the card's centre** at a wide pane
(measured; 27.8px at `text=24`), and on the narrow card the digit sat nearly
against the card's right edge. The owner judged the shots and amended the
design: size the box to its digits, keep the digits centred in it, and accept
that crossing a digit count moves the reading by half a digit. The superseded
design is under § Deliberately not doing.

## Design

### The cause, measured

Measured in the app by the vault check (§ The fixture and the checks), at a
15px sheet where the value draws at 26.3px and `1ch` is **17.3px** (the spec
had derived 17.2), and at `text=24`, where `1ch` is **27.5px**.

`.sheetsmith-view .sheetsmith-pool-current.sheetsmith-pool-current` gives the
field `width: 4ch; min-width: 4ch`, and the base rule draws the text
`text-align: center`. So an `n`-digit value sits in the middle of a
four-character box, and `(4 − n)ch / 2` of empty box lies between its last
digit and the slash, plus the reading's 2px gap. WebKit has no field-sizing,
so the field is pinned at `4ch` there and the gap is the same.

Digit-to-slash ink gap before the change, read off the pixels (measured):

| Value | App default | `text=24` |
| --- | --- | --- |
| 1 digit (Hit dice `3`) | 29.0px | 45.6px |
| 1 digit (Hit points `7`) | 29.5px | 45.6px |

The spec had derived ~30.6 and ~47.5. The reading's ink sat 13.3px right of
the card's centre for one digit (derived 12.9), because the box was centred as
part of the reading and the ceiling hangs off its end.

**A character-owned ceiling's own gap after the slash is larger than a
calculated one's**: 4.5–6px against 3–3.5px (measured). That is out of scope
here and is a `docs/BACKLOG.md` § UI row.

### The fix

Three rules, all scoped to a Pool that draws a ceiling, on every engine:

1. **The box is the value's characters, in `ch`, plus the ring's padding.**
   `pool.ts` writes the field's character count as `--sheetsmith-pool-chars`
   on the field, on render and on every paint (which every typed key, step,
   scrub, Escape and commit goes through), and the stylesheet reads it:
   `width: calc(var(--sheetsmith-pool-chars) * 1ch + 2 * 2px)`, with
   `padding-inline: var(--size-2-1)` and `min-width: 0`. `tabular-nums` makes
   every digit one `ch` wide. An empty field counts two, for the placeholder
   `—`. The width is set in `pool.ts` rather than left to `field-sizing:
   content` so that WebKit, which has no field-sizing, draws the same box.
   **The route is `style.setProperty` on a `--sheetsmith-*` property**, which
   `docs/PATTERNS.md` §5 names for an open-ended value the stylesheet then
   reads: the arithmetic and the padding stay in the stylesheet beside the
   rules they agree with, and the element carries only a count. Not
   `setCssStyles({ width })`, which would put the stylesheet's `ch` arithmetic
   and its padding token into `pool.ts`. `max-width: 100%` from the base rule
   still caps the box at the row.
2. **The digits stay centred in that box** (the base rule's `text-align:
   center`, unchanged). With the box hugging the digits and the reading
   centred as one, the reading's ink sits on the card's centre line.
3. **The focus ring is drawn half inside the field**: `inset 0 0 0 1px` with
   `0 0 0 1px` in `--interactive-accent`, and the forced-colors outline at
   `outline-offset: -1px`, the typed ceiling's ring exactly
   (`qualifier-fit-and-size.md`). With 2px between the value's box and the
   slash's box, a ring wholly outside ended on the slash. Half inside, its
   outer edge stands 1px clear of the slash's box, and its inner edge lies 1px
   inside the box, 1px clear of the digits' advance, so it frames a single
   digit rather than clamping onto it. **On the block axis too**: Obsidian's
   `input[type='text']` pins the field at `--input-height` (30px), shorter than
   the value's 44.1px line at `text=24`, so a ring 1px inside that box was drawn
   over the digit's top and bottom (found in the design wave). Beside a ceiling
   the box is `height: auto` with the same 2px padding all round, so it is its
   line plus 2px above and below, and `margin-block: calc((var(--input-height)
   - 1lh - 2 * 2px) / 2)` hands the extra back: the margin box stays 30px and
   centred where the pinned box was, so the row, the card's height and the
   digits' baseline do not move, and only the ring and the hover fill grow
   around them. The hover fill is the box's background and ends 2px before the
   slash.

**How the stylesheet knows a ceiling is there.** `pool.ts` stamps
`sheetsmith-pool-has-ceiling` on the card on the branch that draws
`.sheetsmith-pool-ceiling` (`maxText !== null`: a calculated ceiling, an
unresolved `?`, and a character's max, empty or not), beside the existing
`sheetsmith-pool-has-door`. This is `docs/PATTERNS.md` §5's **stamped class,
not `:has()`**: the class names why the value is styled, it is stamped by the
statement that draws what it describes, and the comment there records the cost
(a class can go stale where a `:has()` could not) and the test that holds it.
CSS could not do it alone: `:has()` is refused, and
`.sheetsmith-pool-current:not(:last-child)` would also match an uncapped value
while it is cut, because the headline mark (`ui/headline-fit.ts`) is appended
to the reading after it. The selector is
`.sheetsmith-view .sheetsmith-pool-has-ceiling .sheetsmith-pool-current.sheetsmith-pool-current`,
at (0,4,0), so it is past the base width rule, the `@supports` field-sizing
rule and the `@container` narrow rule whatever their order. The focus rule is
`.sheetsmith-view .sheetsmith-pool-has-ceiling .sheetsmith-pool-current:focus`,
(0,4,0), one selector list with the typed ceiling's.

### The narrow card's threshold

The `@container (max-width: calc(6.4em + 14px))` rule ("the slot gives way
first") lowers `.sheetsmith-pool-current.sheetsmith-pool-current`'s floor
from `4ch` to `min(2ch, 100%)`, at (0,3,0). Beside a ceiling the field now
sets its own width and `min-width` at (0,4,0), so **that rule no longer
reaches a capped value at all**: there is no slot left to give way. A capped
reading on a narrow card simply wraps its ceiling where the flex row runs out
of room (`.sheetsmith-pool-reading`'s `flex-wrap`), and its value box is still
capped at the row. The rule now reaches only an uncapped Pool, which stays
exactly as it is, so **the threshold did not move and was not re-derived**. Its
derivation (a `4ch` slot plus the widest three-digit ceiling) describes no pool
it reaches any more: for an uncapped value it is conservative, dropping to
`2ch` earlier than a lone `4ch` field needs. Re-deriving it for the uncapped
case would change the uncapped Pool, which the amendment keeps as it is, so the
stylesheet comment says this instead. The headline shrink
(`--sheetsmith-headline-size`, `52cqi − 2px`) is a separate threshold and does
not read the box.

### Where the reading's ink sits

Ink centre right of the card's content centre, measured by the vault check
(§ Measured results).

### The leading 1, measured and accepted

A value that starts with `1` draws its ink right of the card's centre even
though its box is centred: **3.8px at worst, Hit points `120` at `text=24`**
(0.09em of the value's 42px), 2.3–2.5px at the default size (measured). The
cause is the font, not the layout: a tabular `1`'s ink is narrower than its
slot, which is a full digit wide so that digits do not shift, and so the first
digit's ink starts 3.5–6.4px into the box (0.13–0.16em) where another digit's
starts within 0.08em. The owner accepted it at the land stop. The check holds
the box to 2px and a leading `1`'s ink to 0.15em, so the cost has a ceiling and
a regression past it still fails. Centring the ink instead would mean
measuring each value's drawn width and giving up one `ch` per digit, which is
what keeps a step within a digit count still.

### The cases

- **Calculated ceiling** (5e `hit_dice`, `"max": "level"`, `hideFill`): rules 1
  to 3.
- **Character-owned ceiling** (5e and PF2e `hp`, `maxSource: "character"`,
  `hasTemp`; 5e `class_resource`): rules 1 to 3 on the value. The temp pill is
  untouched.
- **No ceiling**: no class, so nothing changes. The value stays
  `text-align: center` in its `4ch` box on the card's centre.
- **Narrow card, ceiling wrapped under the value**: the value box is its
  digits, centred, so a wrapped one-digit value sits on the card's centre over
  its centred ceiling.
- **Largest text setting** (`text=24`): the width is `ch` and the padding 2px,
  so the box scales with the digits, and its height is its line plus the
  padding, so the ring clears the digit above and below as well as beside it;
  the ring's 1px stays 1px.
- **Stat block vital** (`.sheetsmith-stat-block-vital .sheetsmith-pool-ceiling`):
  it reuses the ceiling, not the value. Its value is a `.sheetsmith-record-input`,
  never under `.sheetsmith-pool-has-ceiling`, so it is unchanged. Its own gap is
  a `docs/BACKLOG.md` § UI row with the measured figure.
- **A stepped value, held**: within a digit count the box does not change, so
  nothing moves. Crossing one grows the box by `1ch`, and the centred reading
  moves its value half a digit left and its slash and ceiling half a digit
  right: the accepted cost.
- **A typed expression** (`31+7`): counted by characters, so an operator or a
  letter narrower than a digit leaves a little room and one wider scrolls
  inside the field while it is typed, as the pinned WebKit box always did. The
  commit shows the answer, which is digits again.

### What does not change

What the field accepts, its keyboard (`inputMode: text`), Enter and Escape,
select-on-focus, the scrub, the steppers, the Adjust control, the headline
shrink and its `⋯` mark, and the placeholder `—`. An uncapped Pool's value,
in every respect.

## Config fields

None.

## Data and file model

Nothing stored, nothing read differently. Existing notes are untouched.

## The fixture and the checks

The vault lives where `SHEETSMITH_TEST_VAULT` says. It is outside the
repository, so no commit carries it, and this section is the recipe. The
playable sheets (`Starter 5e`/Mireth, `5e Druid`/Thorne) are not used, because
they change for other reasons.

**`Sheetsmith layouts/Pool variations.sheetsmith`**, 12 columns:

1. `level`, a Card **Level** (number), `col 1, row 1, width 2`.
2. `hit_dice`, a Pool **Hit dice**, `"max": "level"`, `hideFill: true`,
   `col 3, row 1, width 2`: the 5e starter's.
3. `hp`, a Pool **Hit points**, `maxSource: "character"`, `hasTemp: true`,
   `col 5, row 1, width 4`: the 5e starter's.
4. `luck`, a Pool **Luck**, no `max`, `col 9, row 1, width 2`.
5. `hit_dice_narrow`, a Pool **Narrow hit dice**, `"max": "level"`,
   `col 11, row 1, width 1`: the narrow card whose ceiling wraps at the narrow
   pane.
6. `forms`, a Stat block **Forms**, the 5e starter's `forms` cut down: fields
   `Active` (toggle) and `HP` (number, `maxSource: "record"`),
   `exclusive: "Active"`, zones `vitals` only, `col 1, row 2, width 6,
   height 4`.

Every position has `height: 1` but Forms'.

**`Characters/Pools.md`**: `sheet-layout: Pool variations`, then one section
each: Level `value: 5`; Hit dice `current: 3`; Hit points `current: 7`,
`temp: 0`, `max: 12`; Luck `current: 3`; Narrow hit dice `current: 3`; Forms
with one record `### Wolf`, `Active: yes`, `HP: 7 / 11`.

**`vault-check/checks/pool-value-hugs-ceiling.mjs`** (`note`:
`Characters/Pools.md`; `fixtures`: that note and the layout). **Wide** is the
sidebar at its narrowest. **Narrow** is the widest sidebar at which Narrow hit
dice's ceiling has wrapped while Hit dice and Hit points have not (found by a
survey of sidebar sizes, printed). **Large** sets `style.fontSize = '24px'` on
the sheet's `.sheetsmith-view` and removes it in a `finally`. **Ink is read off
the pixels**: a capture of the card is decoded in the page, and each element's
ink runs from the first to the last pixel column, inside its own box, at least
half as far from the box's background as its darkest ink. A canvas
`measureText` cannot apply `tabular-nums`, so it would place a digit by its
proportional advance. Every shot of a Pool carries a 1px line on the card's
content centre, added to the page for the capture and removed after it, except
the focus ring's (check 6): on a one-digit reading the card's centre falls on
the value box's end, so the line would lie over the ring's edge and the 1px
between it and the slash, which is what that shot is for.

0. **evidence**: Hit dice, Hit points and Luck, wide and narrow, and Hit dice
   wide at `text=24`, photographed with the centre line, and every Pool's
   reading logged. It asserts nothing, so the same check run before the change
   gives the before shots under the same names.
1. **reading writes nothing**: closing and reopening the note leaves it
   byte-identical.
2. **ink on the card centre, against the slash** (one check, so each digit
   count is committed once): Hit dice and Hit points at one, two and three
   digits (`3`, `18`, `120` and `7`, `18`, `120`, with the max typed `12`,
   `27`, `150`), each at wide and narrow, default and `text=24`. Shots of each.
   - **The boxes are centred**: the reading's boxes, the value's start to the
     ceiling's end, centre within **2px** of the card's content centre; where
     the ceiling has wrapped, the value's box and the ceiling's line each do.
   - **The ink is centred**: the reading's ink centre (the value's alone where
     wrapped) is within **2px** of the card's centre for every value whose
     first digit is not `1`, and within **0.15em** of the value's font size for
     one that starts with `1` (§ The leading 1, below).
   - The value's computed `text-align` is `center`.
   - **Against the slash**, wherever the ceiling sits beside the value: the box
     stands 2px before the slash's box; the digit ink to slash ink gap is at
     most **0.25em** of the value's font size, and within **0.12em** of the
     slash-to-ceiling gap.
   - **Side spacing**: each side's distance from the value's content edge to
     its ink is at most **0.08em** (the digit's own side bearing, which grows
     with the size: 1.6–1.9px measured at 42px), except the starting side of a
     value that starts with `1`, held to **0.2em** (measured 3.5–6.4px,
     0.13–0.16em).
3. **box is its digits**: at wide, a capped box is `n·ch + 4px` within 0.5px
   for `n` = 1, 2, 3, and the field is not cut (`scrollWidth` within 1px of
   `clientWidth`); Luck's is `4ch`. At narrow, Hit dice's one-digit box is
   `1ch + 4px` and Luck's is the narrow rule's `2ch`.
4. **steps within a digit count hold still**: Hit points, wide, max `150`.
   From `8`, press `+` four times; from `98`, four more. Within a digit count
   (`8 → 9`, `10 → 11 → 12`, `98 → 99`, `100 → 101 → 102`) the value's box,
   the slash and the ceiling move under 0.5px. Across one (`9 → 10`,
   `99 → 100`) the slash moves right by half a digit, `0.5ch` within 1px, and
   the shift is printed. The `ch` is measured in the field's own family, size
   and weight. Every sequence runs before a failure is reported. Shots at `8`,
   `9` and `10`, with the centre line.
5. **uncapped stays centred**: Luck, wide and narrow. Computed `text-align` is
   `center`, the card carries no `sheetsmith-pool-has-ceiling`, and the
   digit's ink centre is within 0.5px of the card's content centre.
6. **ring clear of the slash**: focus Hit dice's and Hit points' value by a
   click, at default and large. The computed `box-shadow` is the half-inside
   pair with `outline-offset: -1px`. The ring's outer edge (box end + 1px) is
   at least 0.5px before the slash's ink start, and its inner edges (box start
   + 1px, box end − 1px, box top + 1px, box bottom − 1px) are at least 0.25px
   clear of the digit's ink on all four sides. The reading's and the card's
   heights are printed. Hover fills only the box.
7. **stat block vital unchanged**: Forms' HP value is still centred, its box
   and its gap to its slash are printed, and it has no
   `sheetsmith-pool-has-ceiling` ancestor.
8. **the ceilings' own gaps**, printed for the `docs/BACKLOG.md` row:
   slash-to-ceiling for the calculated and the typed ceiling.

**By hand, on an iPhone (WebKit, no field-sizing), at the land stop**, since
the vault check cannot reach a phone. Open `Pools.md`:

- One-digit Hit dice and Hit points read centred on the card, with no gap
  between the digit and the slash: `3/5` and `7/12` sit as the text would,
  and the pair's middle is on the card's middle. On Hit points, look at the
  typed ceiling too: on WebKit its field is pinned at `3ch`, so `12` may carry
  a character of empty box after it and pull the pair left of centre.
- Tap the value: the ring frames the digit with room to spare, does not touch
  the slash, the full keyboard opens, and there is no zoom.
- Type `120` and Enter: no digit clipped, and the reading re-centres.
- Step `8 → 9` on Hit points: nothing moves. `9 → 10`: the slash moves half a
  digit, once.
- Luck is centred, as before.
- On one-digit Hit dice and Hit points, focused and unfocused, watch for any
  vertical shift of the value against the ceiling and against an uncapped
  Pool beside it: the box's negative block margin is computed from `1lh`,
  which WebKit supports from Safari 16.4, and an engine reading it differently
  would move the digits up or down.
- Repeat at the largest text size.
- On the Mac, in the light theme, hover the one-digit Hit dice value and
  confirm the larger hover fill sits clear of the slash and inside the card.

## Measured results

All measured in the app by `npm run vault:check -- pool-value-hugs-ceiling`
on 2026-12-04, Obsidian on macOS, every check `PASS` and the vault's manifest
digests equal before and after. The sheet draws the value at 26.3px (`1ch`
17.3px) and at 42px under `text=24` (`1ch` 27.5px). **Wide** is the sidebar at
its narrowest: Hit dice's card 231.3px, Hit points' 470.7px. **Narrow** is the
sidebar at 920px: Hit dice 78px, Hit points 164px, Narrow hit dice 35px with
its ceiling wrapped.

**Box centre** (the reading's boxes, the value's start to the ceiling's end;
the value's box alone where the ceiling wrapped), right of the card's centre:
**0.0px in all 24 readings**, every digit count, both panes, both sizes, both
Pools.

**Ink centre**, right of the card's centre, in px. Hit dice / Hit points; `w`
where the ceiling wrapped and the value's ink is read alone. A leading `1` is
the accepted cost (§ The leading 1).

| Value | Wide, default | Wide, `text=24` | Narrow, default | Narrow, `text=24` |
| --- | --- | --- | --- | --- |
| 1 digit (`3` / `7`) | 1.5 / 1.3 | 1.5 / 1.8 | 1.5 / 0.8 | 1.3 / 1.3 |
| 2 digits (`18`) | 2.5 / 2.3 | 3.5 / 3.3 | 2.5 / 2.0 | 1.3 `w` / 2.8 |
| 3 digits (`120`) | 2.5 / 2.5 | 3.5 / 3.8 | 1.3 `w` / 2.0 | 1.5 `w` / 3.3 |

Against 13.3px for one digit before the change, and 17.3px under the
superseded end-aligned design.

**Digit ink to slash ink**: 5–5.5px at the default size and 5.5–6.5px at
`text=24`, against 29.0–29.5px and 45.6px before. The box stands 2px before
the slash's box in every reading.

**Stepping**, Hit points at wide, max `150`: `8 → 9` 0.0px; `9 → 10` the slash
and the ceiling move right 8.6px and the value's box start left 8.6px, half of
the 17.3px digit; `10 → 11 → 12` 0.0px. `98 → 99` 0.0px; `99 → 100` 8.6px, the
same; `100 → 101 → 102` 0.0px.

**Box sizes**: a capped box is `n·ch + 4px` (21.3, 38.6, 55.8px), its digits
fit it (`scrollWidth` equals `clientWidth`, never cut). Luck's is `4ch`,
69.1px, at wide and the narrow rule's `2ch`, 34.5px, at narrow.

**The narrow threshold, confirmed**: at the narrow pane Hit dice's 78px card
is under `calc(6.4em + 14px)`, and its one-digit box is 21.3px, its digits and
padding, not the narrow rule's `2ch`; Luck in a 78px card takes the `2ch`. So
the rule reaches only the uncapped Pool, and the threshold did not move.

**Focus ring**: the half-inside pair with `outline-offset: -1px` on both Pools
at both sizes (check 6). Its outer edge stands 1.2px before the slash's ink at
the default size and 0.9–1.7px at `text=24`; its inner edges clear the digit's
ink by 2.3–3px beside it at the default size and 2.8–4.2px at `text=24`, and
above and below it:

| Size | Box height | Ring to ink, above | Ring to ink, below | Reading | Card |
| --- | --- | --- | --- | --- | --- |
| Default | 31.6px | 5.5px | 4.5–5px | 30px | 181.6px |
| `text=24` | 48.1px | 8.3–8.8px | 6.8–7.3px | 36.5px | 191.7px |

Before the block-axis fix the box was Obsidian's 30px at both sizes and, at
`text=24`, the ring's inner band lay over about 1px of the digit at its top
and bottom. The reading's and the card's heights are the same as before the
fix (30 and 181.6px, 36.5 and 191.7px, measured in the app before it), so the
negative margin hands the extra height back exactly; no other figure in this
section moved.

**The ceilings' own gaps**, slash ink to ceiling ink: calculated `/5` 3px
(3.5px at `text=24`), typed `/ 12` 5px (5.5px). Both ceilings' boxes start 2px
after the slash's, so the difference is inside the typed field.
`docs/BACKLOG.md` § UI.

**Stat block vital** (Forms' HP `7 / 11`), unchanged: a 30.3px box, centred,
4px from box to slash box, 12.5px from digit to slash. `docs/BACKLOG.md` § UI.

## Acceptance criteria

### Held by tests

- [x] `pool.test.ts`: the card carries `sheetsmith-pool-has-ceiling` for a
  calculated ceiling, an unresolved one, a character ceiling with a max and one
  without, and does not for a Pool with no `max` and no `maxSource`. The field
  carries `--sheetsmith-pool-chars` for its characters beside a ceiling, two
  when empty, and follows a step, a typed draft and an Escape; an uncapped
  field carries none.
- [x] `styles.test.ts`: the capped rule declares the `ch` width from
  `--sheetsmith-pool-chars`, `min-width: 0`, a 2px `padding` all round, and
  `height: auto` with the `margin-block` that hands the block room back to the
  layout, at a specificity above the base, `@supports` and
  `@container` width rules. The base rule still holds `min-width: 4ch`. No rule
  gives a Pool's value `text-align: end`. The capped `:focus` rule is the
  half-inside ring with `outline-offset: -1px`, on one list with the typed
  ceiling's.

### Held by the gates

- [x] `npm test`, `npm run lint` and `npm run build` pass. `styles.css` is
  rebuilt from `src/styles/`.
- [x] The fixture pair parses, and `Characters/Pools.md` round-trips
  byte-identically (check 1).
- [x] `npm run vault:check -- pool-value-hugs-ceiling` prints `PASS` for every
  check, saves their PNGs, and prints matching before and after manifest
  digests.

### Held by reading and by eye

- [x] § Measured results holds the measured centre offsets, the digit-to-slash
  gaps and the `9 → 10` shift.
- [x] The stylesheet comments on the value's width, the reading's centring and
  the narrow rule say what is built. `docs/UI.md` §9's fixed-box ruling and
  §7's sentence on the ceiling's half-inside ring are amended.
- [x] `docs/BACKLOG.md` § UI holds a row for the Stat block vital's own gap and
  one for the calculated and typed ceilings' differing gaps after the slash,
  each with its measured figure.
- [x] The owner has looked at the before and after shots.
- [x] The iPhone items and the Mac light-theme hover item above, by hand, on
  the owner's word.
- [x] No harness shot, sample or measure script added or run.

## Commit boundaries

A plan for `/land-it`, not a schedule. Nothing commits before the land stop.

1. `fix: Size a pool's value to its digits beside a ceiling`. The class and the
   custom property in `pool.ts`, the rules in `src/styles/sheet.css` and the
   rebuilt `styles.css`, the comments they touch, and the `pool.test.ts` and
   `styles.test.ts` cases.
2. `test: Check the pool value against its slash in the real app`.
   `vault-check/checks/pool-value-hugs-ceiling.mjs`.
3. `docs: Record the pool value hugging its ceiling`. This doc, the
   `docs/UI.md` amendments and the two `docs/BACKLOG.md` rows.

## Deliberately not doing

- **The first approved design: a fixed `3ch` box (`4ch` on WebKit) with the
  digits at its end.** Built and measured, it closed the gap but put the
  one-digit reading's ink 17.3px right of the card's centre at a wide pane
  (27.8px at `text=24`), and on the narrow card the digit sat nearly against
  the card's right edge. The owner amended the design at the land stop after
  looking at those shots. What it bought, a box that never moves while
  stepped, is the cost this design accepts at a digit-count boundary.
- **`field-sizing: content` alone.** It sizes the box in Chromium only, so
  WebKit, Obsidian mobile included, would keep the `4ch` box and the gap.
- **A width set as inline geometry** (`setCssStyles({ width })`), which would
  move the stylesheet's arithmetic into `pool.ts` (§ The fix, rule 1).
- **Re-deriving the narrow threshold.** It no longer reaches a capped value,
  and re-deriving it would change the uncapped Pool.
- **Sizing the typed ceiling's own field the same way.** On WebKit it is
  pinned at `3ch` and its empty part trails after its digits; the iPhone item
  says what to look for. It is the ceiling's box, not the value's.
- **The Stat block vital's and a record's `Uses 1 / 3` gaps**, the gap after
  the slash, the temp pill, the steppers, the Adjust control, any other
  component's headline, and the 5e starter's layout.
- **Harness shots.** The harness is being retired; the vault check's PNGs are
  the evidence.
