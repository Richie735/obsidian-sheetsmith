# Track segment shape

Status: shipped (approved by the owner, 2026-12-06, with the option named Round rather than Circle)
Board card: Give Track a setting that draws its segments as circles instead of
rounded squares. Readers asked for filled circles (death saves, inspiration,
spell slots drawn as pips), and today no setting does it. Ships in 0.13.0.

Standard route (`docs/WORKFLOW.md` § Routes): a select field on a component that
already has one (`sense`), and a drawing that changes one property of a box the
run already draws. Stops: spec approval, the land stop. There are pixels, so the
design wave runs.

## Model question

None. The owner settled it before this spec: shape is layout config on Track
only, and nothing is written into a character note. It touches no `SPEC` §13
question, publishes nothing, and grows no contract member.

## What it does

A Track gains **Segment shape**, a menu holding **Square** and **Round**.
Square is today's drawing and the default, so every existing layout draws
exactly as it does now. Round draws each segment as a round pip, the shape
death saves and spell slots have on paper, in every state a square segment has:
a circle where a segment holds one mark, a pill where it holds more.

**Why "Round" and not "Circle"** (the owner's call at approval): with more than
one mark per segment the sheet draws a pill, so "Circle" would promise a shape
the sheet does not draw. "Round" is true of both, and the stored value is the
menu's own word, so the JSON view reads what the menu says.

## Smallest version

The field, and the one class on the run that swaps the segment's corner radius
for a round one, carried through the granted ring, the slash's clip and the
`+N` box. It gives up nothing a reader asked for. What it does not do is a clock
(a pie filled by wedge), which is a different control, not a shape (§ Deliberately
not doing).

## Design

### The rule: the corner radius is half the height

A round segment is the square segment's own box with its corners rounded to
half its height. Nothing else about the box moves: the same `1.15em` square, the
same `1.5em` under a coarse pointer, the same 1.5px `--text-faint` border, the
same gap. So a round run is exactly as long as the square run it replaces, wraps
at the same width, and moves nothing else on the sheet.

It is built as one custom property, `--sheetsmith-track-segment-radius`, read
everywhere the segment's corner is drawn today with `var(--radius-s)` as its
fallback: the segment, the granted ring's `::after`, the over count and its
`::after`. The run carries `sheetsmith-track-round` only where `shape` is
`round`, and that class sets the property to a pill radius (`999px`, not `50%`,
which on a box wider than tall draws an ellipse). A square run carries no new
class and its segments resolve the fallback, so the default draws the DOM and
the pixels it draws today. Edit `src/styles/sheet.css`; `styles.css` is rebuilt.

**Kin to the ring, not a third shape.** The flag's ring (`.sheetsmith-level-ring`)
is a circle with the same 1.5px `--text-faint` border, and a round segment uses
the same stroke and colour. It stays smaller than the ring (1.15em against
1.6em) because it is one target of several on a run whose hit area is the run,
where the ring is a whole control. A run of pips beside a checkbox reads as one
family at two sizes.

**Per Track only, not per row.** A row has its own `sense` because a death-save
card means progress on one row and harm on the other: that is what the row
*means*, and the data cannot say it. Shape means nothing. It is appearance, and
a card drawing round segments on one row and squares on the next looks broken rather
than expressive. It also keeps the rows editor (`track-rows`) at its present
columns.

### The seven states

1. **Marks per segment above 1.** Today a segment holding several marks is
   drawn wider, per mark (`.sheetsmith-track-marked`), so each mark stays a
   target a finger can place. A round segment keeps that width and becomes a **pill**,
   its ends round at half its height: the same radius rule, so it is the circle
   stretched, not a new figure. The fill and the ghost are the same
   left-anchored widths as today, clipped by the segment's `overflow: hidden`
   to the pill, so a partly marked pill shows a filled left part with a round
   start and a straight edge at the mark boundary, the faint ghost past it. The
   dividers are where they are. The first divider sits 0.8em in, past the 0.575em
   end cap, so no divider is cut by the curve. Shrinking the marks to fit a
   circle's diameter would give a four-mark segment about 4px targets, which is
   what the per-mark width exists to stop.
2. **Granted.** The dashed ring is the `::after` overlay, and it takes the
   segment's radius, so a granted round segment is a dashed circle (over the fill when
   lit). **Nothing joins round segments, and nothing joins squares either**: segments
   never touch. The join is a wider *gap* before the first granted segment,
   carried by its `margin-inline-start`, and the `granted + granted` rule resets
   that margin so a tail of three has one join. Both rules are about spacing,
   not edges, and carry over unchanged.
3. **Blocked and over.** The slash is a rotated bar longer than the box, clipped
   by the segment's `overflow: hidden`. In a round segment the clip is the circle, so
   the bar becomes a diameter at -45°: an empty blocked circle reads as the
   familiar "not allowed" sign, and an over one is that sign on a filled pip.
   **The over count** (`+147`, past `MAX_SEGMENTS`) takes the pill radius in a
   round run, so it reads as one of the run's pips holding a number rather than
   the square box beside round ones.
4. **A Level names symbol.** A circle's inner diameter at fine pointer is about
   12px, and a capital letter's corners sit at about 6px from the centre, so a
   glyph at today's `--font-ui-small` touches the ring. In a round run the
   glyph is drawn at `max(10px, calc(var(--font-ui-smaller) * 0.85))`, the step
   line's own size held at the 10px type floor (`legibility.md` §4), 10.2px at
   the app's defaults. Under a coarse pointer it clears with room to spare, but
   the size stays on for both, so a run does not change type size when a
   pointer changes. **Measured at 2x, fine pointer** (the
   `sheet-round-tracks-fine-2x` view; ink is the pixels that change when the
   glyph's text is emptied, against the border's inner edge at 11.94 device
   px): the `E` clears the ring by 3.2 device px (0.9 at `--font-ui-smaller`).
   The colour `☠` the app draws, from its `Apple Color Emoji` fallback, keeps
   its solid ink inside the ring (0.5 device px clear, counting pixels more than
   48 levels off the card), and its antialiased crossbone tips reach the edge
   (−0.05 at 24 levels, −0.5 at 8). Nothing at or above the 10px floor clears
   it by a whole device pixel: the emoji's ink barely shrinks between 12px and
   8px, and clears by 2.9 only at 6px. **The owner accepted the colour emoji's
   tips touching the ring at 10.2px**: its solid ink clears the ring and only
   antialiasing reaches it, and a whole device pixel of clearance would take
   the symbol under the 10px type floor. The harness draws `☠` from Menlo, a
   text glyph, which clears by 3.0.
5. **Harm.** The grade is the fill's colour, mixed per segment from
   `--sheetsmith-track-grade`, and has nothing to do with the corner. It
   deepens toward the last circle exactly as it does toward the last square.
6. **Wide segments.** No run fills its placement today: a run is centred,
   wraps, and every segment is a fixed size (`SPEC` §8's "fills its placement"
   is the card, not the run). The only thing that widens a segment is
   `--sheetsmith-track-segment-width`, set by more than one mark per segment
   (state 1) or by a reader's own CSS snippet. Either way a round segment becomes a
   pill of that width rather than a circle that refuses it. So a round segment keeps
   width = height wherever a square does, and no run on any existing layout
   changes length.
7. **Touch target.** Unchanged, and it cannot regress: the run is the hit area,
   the coarse-pointer rule sizes the segment class to 1.5em whatever its shape,
   and the hit test reads each segment's bounding rectangle, which the radius
   does not change. A press in the corner outside a circle but inside its box
   lands on that segment, as it should.

### What else stays

- **The flag.** A one-segment, one-mark card already draws the level ring, and
  Segment shape changes nothing about it. The field is still offered (it applies
  the moment the count goes above one), and its help says so.
- **Forced colors and more contrast.** Border radius survives both modes, the
  fill keeps `SelectedItem` and the ring and slash keep their system colours, so
  the existing blocks need no new branch. A shot in forced colors is in the
  criteria to prove it.
- **Focus.** The run's own outline keeps `--radius-s`: it rings the run, not a
  segment.
- **A hand-edited unknown value** (`shape: "hexagon"`) draws a square, the
  fallback `sense` already uses for a value it does not know.

### Empty and error states

An empty round run is a row of empty rings. A `count` that does not resolve
draws `?` as today, with no segments to shape. A blocked-out run is a row of
slashed circles.

### User docs

- `site/guide/recipes.md`, **Circles that fill** (the title stays, since its
  sample holds one mark per segment and so draws circles): the paragraph saying
  no setting draws circles is replaced by one naming **Segment shape** →
  **Round**, and the line on the one-segment ring stays, since a checkbox is still how a
  single inspiration flag is drawn.
- `site/samples/recipes.ts`: the `death-saves` sample gains `shape: 'round'`,
  so the recipe's example is the round sample, converted rather than a new one
  added, and its printed layout shows the
  key. Its comment says so.
- `site/components/track.md`: one bullet beside **Sense** naming **Segment shape** → **Round**.
  The settings table is generated from `configFields` and needs nothing.
- `npm run docs:build` and `npm run docs:shot` regenerate the site and its
  shots.

## Config fields

| Key | Kind | Label | Description |
| --- | --- | --- | --- |
| `shape` | `select`, options `square`, `round`, `optionLabels` `{ square: 'Square', round: 'Round' }`, `group: 'Appearance'` | Segment shape | Draws each segment square or round, such as round pips for death saves or spell slots. A round segment is a circle when "Marks per segment" is 1 and a pill when it is more. A checkbox is a ring either way. |

Declared in the **Appearance** group, just before **Hide label**. The first option
is the default and is omitted from the layout when chosen (`types.ts`), so
picking **Square** writes nothing.

## Data and file model

Layout only: `shape: "round"` on a Track's config, absent for square. Nothing
in a character note changes, so Constraints 3 and 4 are untouched: no note is
read or written differently. A layout without the key, which is every layout
today, draws as it does now. `SPEC` §4.2's Track entry gains `shape` in its
config list and one sentence (written at land).

## Acceptance criteria

### Held by tests

- [x] `track.test.ts`: a layout with `shape: 'round'` parses, survives a
  layout parse and serialise unchanged, and its run carries
  `sheetsmith-track-round`. A layout without the key, and one with
  `shape: 'square'`, draw runs whose class lists are exactly today's (no
  `sheetsmith-track-round`, no other new class). An unknown value draws a
  square.
- [x] `track.test.ts`: a round row set puts the class on every row's run, and
  a flag card draws its ring whatever `shape` says.
- [x] `contract.test.ts`'s existing select test passes with `shape` labelling
  both options; `config-help.test.ts` passes on the new description.
- [x] `src/styles.test.ts`:
  the segment, the granted `::after`, the over count and its `::after` read
  `--sheetsmith-track-segment-radius` with `var(--radius-s)` as fallback, and
  only `.sheetsmith-track-round` sets it.
- [x] `site/samples/recipes.test.ts` passes with the round sample.

### Held by the gates

- [x] `npm test`, `npm run lint`, `npm run build` pass. `styles.css` is
  rebuilt from `src/styles/`, and `main.js` changes.
- [x] `docs/BACKLOG.md` § UI no longer holds the row "Readers ask for a Track
  drawn as filled circles, and no setting draws them".
- [x] `npm run docs:build` and `npm run docs:shot` pass and the recipe's shot
  shows circles.

### Held by eye

Harness shots at phone width (`size=380,…`, `platform=phone`), light and dark,
of a sample card holding one round run per state, and the same card in
forced colors:

- [x] Empty, partly filled and full circles; a pill with two of four marks lit
  and a pending ghost past it (state 1).
- [x] A granted tail of two dashed round segments after a wider join, one lit (state 2).
- [x] A slashed empty round segment, a slashed filled one, and a `+N` pill (state 3).
- [x] A named run whose levels carry `E` and `☠`: the solid ink stays inside
  the ring's inner edge at fine pointer, measured at 2x, the colour `☠`'s
  antialiased tips reaching the edge as the owner accepted (state 4 gives the
  numbers).
- [x] A harm run deepening toward its last circle (state 5).
- [x] A round run and a square run of the same count are the same length at
  the same width; the two-mark pill is the two-mark square's width (state 6).
- [x] At phone width the round segments are 1.5em, as the squares are (state 7).
- [x] A square card beside it is pixel-identical to its shot before the change.

### Held in the real app

- [x] A fixture pair in the throwaway vault: `Sheetsmith layouts/Track
  variations.sheetsmith` and `Characters/Tracks.md` (whose `sheet-layout` is
  `Track variations`). The layout holds, all with `shape: "round"`: a plain run
  of five at value 2; a run of four segments of four marks at value 6; a run
  `count: "3 + mod.self"` with a modifier granting two, value 4; a run whose
  penalty blocks two of five holding 4 marks (one over); a `count: 3` run
  holding 5; a named run, levels `Rested, Tired:E, Spent, Dead:☠`, at level 3;
  a harm run of six at value 4; a death-saves row set (successes progress,
  failures harm); and one square run of five beside them for comparison. The
  note holds the values named. As built, the cards are labelled **Round**,
  **Square**, **Round pills**, **Round granted**, **Round shackled**,
  **Round over**, **Round named**, **Round harm** and **Death saves**, in that
  order on a 12-column grid, four columns each, and the grant and the penalty
  come from a **Worn items** table (`rowHeader: "Worn"`, `openRows`, one
  hidden-heading `modifier` column) whose two rows read
  `Talisman of Endurance | round_granted.count += 2` and
  `Shackles | round_shackled.count += -2`.
- [ ] `npm run vault:check -- track-segment-shape` opens `Tracks.md` as a
  sheet, saves a screenshot of each card, presses a round run and steps it with
  the arrow keys (the value lands, and the note changes only in that card's
  fence), prints `PASS` for each, and prints matching before and after
  manifest digests. If it refuses, the build stops and reports rather than
  working around it.

## Commit boundaries

A plan for `/land-it`, not a schedule. Nothing commits before the land stop.

1. `feat: Draw a track's segments round`. `shape` on `TrackConfig` and in
   `configFields`, the class on the run, the radius property and the round
   rules in `src/styles/sheet.css`, the rebuilt `styles.css`, and the
   `track.test.ts` and stylesheet cases.
2. `test: Render round tracks in the harness and check them in the vault`.
   The harness sample and `vault-check/checks/track-segment-shape.mjs`.
3. `docs: Name segment shape in the recipe and the track page`.
   `site/guide/recipes.md`, `site/samples/recipes.ts`, `site/components/track.md`,
   the regenerated shots, this doc, and the `SPEC` §4.2 Track line. `docs/UI.md`
   §9's granted and blocked rows gain one clause each saying the ring and the
   slash follow the segment's shape. The `docs/BACKLOG.md` § UI row "Readers ask
   for a Track drawn as filled circles, and no setting draws them" is removed,
   since this feature closes it.

## Deliberately not doing

- **A clock.** A pie filled wedge by wedge (Blades in the Dark) needs an angular
  hit test and a `conic-gradient` fill that forced colors strips. That is a new
  control, not a shape.
- **Shape per row**, for the reason in § Design.
- **Other shapes** (diamonds, hexagons). Two were asked for. The radius property
  leaves room, but a third shape is its own request.
- **A larger circle** to match the ring's 1.6em. It would lengthen every round
  run and change wrapping on existing placements the moment a layout switched.
- **Hiding the field on a flag card.** Whether a card is a flag depends on
  `count` and `levels` together, and the help text says a checkbox is a ring
  either way.
