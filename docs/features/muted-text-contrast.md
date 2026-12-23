# Muted text contrast

Status: shipped

The owner approved the full design on 2026-12-19, with four conditions:

1. Name the variable that captures the theme's muted at the root, so the nested reset is defined. This is `--sheetsmith-theme-muted`, under Design.
2. Links keep the theme's colour on composed surfaces too. This is recorded as a named exception in the UI §6 amendment.
3. The land stop carries before-and-after shots of the composed surfaces in the default theme, light and dark. This is under Acceptance criteria.
4. Two more BACKLOG § UI rows, for the ring-part number and the tree row's root name, go in with the chip-name row.
Board card: the three `docs/BACKLOG.md` § UI rows that wait on one ruling: "A theme's `--text-muted` can read under 4.5:1", "The compare view's unchecked mode word misses 4.5:1 in ITS Theme, and no check reads it" and "Link text misses 4.5:1, a record-set link name in every theme". The `--text-error` row is named here only to say how far the ruling reaches.

## Owner rulings

Ruled 2026-12-19. Option (c), split by case. The owner's words:

> Rule (c) as recommended: row 1 trusts the theme and the named exception becomes policy, checked as "muted reads exactly the theme's muted on that surface"; row 2 is guaranteed to the bar you wrote (no lower than the theme pair underneath, 4.5:1 wherever that pair clears it); row 3 trusts the theme and UI §6 says so; --text-error keeps its recorded disposition. The group chip's remove glyph is in scope; its name (2.87) is deferred, so add a docs/BACKLOG.md row for it before the land stop. readColour learning oklch() is part of this run. Record the ruling, then bring me the spec with the surface-or-text choice measured per composed surface.

What each part means here:

1. **The theme's own pair on a theme surface: trust the theme.** Muted text on `--background-primary`, `-primary-alt`, `-secondary` or `-secondary-alt` reads exactly the theme's `--text-muted`. A check asserts that the element's computed colour equals the resolved token, and that its ratio equals what that token reads on that ground. It does not assert a fixed floor. The struck-text named exception (`STRUCK_EXCEPTION` in `vault-check/checks/snapshot-compare.mjs`) becomes this policy.
2. **A surface Sheetsmith composed: guaranteed.** A composed ground is a hover fill, a wash, a tint, a mix, or a theme fill Sheetsmith chose to put muted on. Muted text there reads **no lower than the same text reads on the theme surface underneath, and 4.5:1 (3:1 for large text and for a non-text glyph) wherever that theme pair already clears it.** Muted is not recoloured globally.
3. **Links: trust the theme.** `--link-*` colours are the theme's own, and UI §6 says so. At approval the owner confirmed this holds on composed surfaces too, as a named exception (condition 2).
4. **`--text-error`** keeps its recorded disposition ("nothing, recorded so each surface is a number"). Its colour and its BACKLOG row are left alone. UI §6 may say that row 1's reasoning reaches it.
5. **The group chip's muted remove glyph** comes under row 2. The chip's name, `--text-normal` on `--tag-background` at 2.86:1 in ITS light, is deferred to a new BACKLOG row.
6. **`readColour` learns `oklch()`**, held by `contrast.test.mjs`. Without it a check cannot read the default theme's `--background-modifier-hover`, which computes to `oklch(0 0 none / 0.067)`.

### Rulings at the land stop (2026-12-21)

The owner approved landing, ruling on what the build left open:

1. **The published-name chip passes in ITS light**, at 4.21 against the theme pair's 4.09 on ITS's setting-row fill. The floor there is the pair, not 4.5 (the dispute under "Found while building").
2. **Normal text under two composed layers**: approved.
3. **The raised muted on the anchored panel, the snapshots window and the Reset triggers menu's lines**: approved.
4. **The press as a second hover layer** (row 15): approved.
5. **The pressed tinted box in ITS dark** stays a BACKLOG § UI row, at 4.39.
6. **The chip's name reads 2.86**, the figure measured here; the owner's quote above says 2.87.
7. **Two more BACKLOG § UI rows**, from the design re-check: ITS dark's accent nearly vanishing on two composed surfaces, and older vault checks' hovered shots that may show the rest state. The new rows go from five to seven.
8. **`vault-check/png-crop.mjs`, its test and `screenshotElement`'s `whole` go into commit 6**, without a separate patterns review, which the owner waived.

### The argument the ruling was made on

UI §1 says the plugin has no colours of its own. UI §6 says text a reader reads back meets 4.5:1. ITS Theme light's own `--text-muted` reads 4.23:1 on its own `--background-primary-alt`, so on that surface the two rules cannot both hold without Sheetsmith naming a colour.

Obsidian has the same shortfall: its own status bar reads 4.23 in ITS light, and a setting description 4.54. Holding only Sheetsmith to the bar would mean recolouring a token the theme defines everywhere else.

A composed ground is a different case. There the theme's pair was fine and Sheetsmith's own composition lowered it: ITS's hover token is red at 40%, and Sheetsmith lays it under muted text. Row 2 owes a fix because the shortfall is the plugin's own.

Links fail even in Obsidian's default theme. An unresolved link reads 2.58 default light, and Obsidian's own resolved link on white reads 4.26. That is the theme's choice made everywhere, not a Sheetsmith composition.

### What the measurement found (phase 1, 2026-12-19)

- **Rule count.** 118 rules set a muted text colour: shared 24, sheet 72, editor 22. Of those, 93 are drawn, 19 of them glyph-only or large text. 25 are not drawn by any harness view or vault fixture, and 3 of those have no source that could draw them.
- **Default theme.** Zero failures, light or dark. The lowest reading is 5.33 light and 5.18 dark.
- **ITS light.**
  - 21 text rules fail on a theme surface, all on `--background-primary-alt` (#eef3fd), where muted reads 4.23. That is 14,231 instances.
  - Primary and secondary are both #f8fbff, where muted reads 4.54.
  - 5 more rules fail only on a composed ground.
  - 1 glyph fails: the chip's remove glyph, at 1.09.
- **ITS dark.** 3 text rules fail, all on the hover fill (#642528), at 4.41.

The 21 rules failing on a theme surface are row 1, and they stay as they are. Everything else is row 2, and it is the subject of the design below.

### How the measurements were taken

Every figure was measured in headless Chrome against the built harness and the real `styles.css`. ITS Theme was layered as Obsidian layers it: app CSS, then plugin styles, then the theme's `theme.css` appended last, read from the throwaway vault's `.obsidian/themes/ITS Theme/`. Light and dark were switched by the `theme-light` / `theme-dark` body class, as `vault-check/theme-matrix.mjs` does. Transitions were off, because a scheme switch otherwise reads glyphs mid-transition.

**This route was validated against the app.** 171 of 171 instances drawn by both routes read identically in all four combinations. The app pass itself covered all 23 character notes, the layout editor and the compare view, and the vault ended byte-identical by manifest hash.

Hover and focus states were reached with CDP `CSS.forcePseudoState`:

- for hover, on the element and every ancestor;
- for focus, `focus` and `focus-visible` on the element and `focus-within` on its ancestors.

Each Sheetsmith state-rule base was forced on one drawn element. 130 such bases are drawn across 301 harness views, and all of them are covered by 11 of the views.

Grounds use `contrast.mjs`'s `groundOf`, with two changes:

- `readColour` falls back to the browser's own conversion for `oklch()`, by reading back `color-mix(in srgb, c, c)`.
- A row-end scroll shadow is composited by its colours alone, and that reading is flagged as approximate.

The candidates were computed from token values read in each combination, compositing as CSS does: `color-mix(in srgb, …)` is a premultiplied lerp of the encoded channels. The scripts lived in a session scratchpad and are not part of the tree. A rebuild needs only `harness/cdp.mjs`, the vault's ITS `theme.css` and the steps above.

## Model question

None from `docs/SPEC.md` §13. This is a UI policy, and the owner ruled it above. Nothing is stored, and no component contract changes.

## What it does

Muted text that Sheetsmith lays on a ground of its own reads at least as well as it would on the theme surface beneath. That covers a hover fill, a group band, a form tint, an arming tint, a stat-block header and the tag fill under a chip's glyph. The theme's own muted on the theme's own surfaces is left exactly as the theme draws it.

Two hover surfaces that no text colour can rescue in ITS light change their fill instead. Checks hold both halves of the ruling in all four theme combinations.

## Smallest version

- `readColour` learns `oklch()`.
- The row 1 check replaces the struck-text exception.
- One derived colour, `--sheetsmith-muted-raised`, goes on the four surfaces that lay the raw hover fill under muted at rest: the compare mode word, the published-form chip, the picker's active row and a hovered editor row. That closes BACKLOG row 2.
- UI §6 is amended, and rows 1 and 3 are closed as ruled.

It gives up the tints, band, stat-block header, arming tint, hover states, active-hover surfaces and chip glyph, which keep failing ITS light as measured.

## Design

### The derivation: muted raised toward the theme's text

Two variables, declared together on each root (see **Where they are set** below):

```css
--sheetsmith-theme-muted: var(--text-muted);
--sheetsmith-muted-raised: color-mix(in srgb, var(--sheetsmith-theme-muted) 60%, var(--text-normal));
```

`--sheetsmith-theme-muted` is the theme's own muted, captured before any surface below the root redefines `--text-muted`. Text on a composed ground takes `--sheetsmith-muted-raised`.

This is the tint edge's own move (UI §1): mix toward `--text-normal`, which the theme defines against its surfaces, so the colour moves away from any ground in a light theme and a dark one alike.

**60% is the lightest share that clears every single-layer composed ground in all four combinations**, the same rule that set the tint edge at 70%. The binding ground is the hover fill on `--background-primary` in ITS light, which reads 4.53 against a bar of 4.5. That 0.03 margin is the same kind of margin the edge's 3.04 against 3 is. The check, not the margin, is what holds it.

| | default light | default dark | ITS light | ITS dark |
| --- | --- | --- | --- | --- |
| raised colour | #454545 | #c3c3c3 | #525b64 | #a6b1c5 |
| muted to normal (the rank gap today) | 2.37 | 1.49 | 2.62 | 1.55 |
| raised to normal (the rank gap on a composed ground) | 1.65 | 1.26 | 1.80 | 1.29 |
| how far raised moves from muted | 1.43 | 1.18 | 1.45 | 1.20 |

**Where they are set.** Both variables are declared once, at no specificity, on every root a composed surface sits under:

- `:where(.sheetsmith-view)`, the sheet, a snapshot and the compare view, beside `--sheetsmith-tint-edge`;
- `:where(.sheetsmith-layout-editor-pane)`, the layout editor, including its canvas, tree and published rows;
- `:where(.sheetsmith-picker)`, the component picker;
- off the body, outside every root above (added at build, 2026-12-19, see "Found while building"): `:where(.sheetsmith-panel)`, the anchored panel; `:where(.sheetsmith-snapshots-modal)`, the snapshots window; and `:where(.sheetsmith-trigger-name, .sheetsmith-trigger-reason)`, the **Reset triggers** menu's two lines, each its own root since the menu is the app's.

All seven are one `:where()` list in `tokens.css`, which is the one copy: `contrast.test.mjs` holds `MUTED_ROOTS` to it and `styles.test.ts` reads its roots from it.

Only the outermost root captures: the capture's selector is `:where(<roots>):not(:where(<roots>) *)`, still no specificity. A root nested inside another (the editor's canvas holds a `.sheetsmith-view`, and the picker's line preview draws one inside the active line's hover fill) inherits the capture rather than taking it again, so it can never capture a raised colour as the theme's. The nested root sets `--text-muted: var(--sheetsmith-theme-muted)` on itself, `:where(<roots>) :where(<roots>)`, because its cards and boxes are theme surfaces again. `styles.test.ts` holds that no rule declares `--text-muted` on a root that captures.

**How a surface uses them.** Each composed surface redefines `--text-muted: var(--sheetsmith-muted-raised)` on itself, so every muted descendant follows without a rule per descendant. That includes Obsidian's own `.setting-item-description` on a hovered tree row.

An opaque theme surface nested inside a composed one, such as a record or a field inside a tinted box, resets it with `--text-muted: var(--sheetsmith-theme-muted)`. The reset makes the partition hold: muted ink on a composed ground reads the raised colour, and muted ink on a theme surface reads the theme's muted. The build lists the resets as the row 1 sweep finds them. Struck record text inside a changed box is the known instance.

**Why none of this is cyclic.** A custom property's computed value has its `var()` references already substituted, and that substituted value is what descendants inherit.

- On a root, `--sheetsmith-theme-muted: var(--text-muted)` reads the `--text-muted` the root inherited from the theme, because no Sheetsmith rule declares `--text-muted` on a root element. The build keeps it that way.
- `--sheetsmith-muted-raised` on the same element refers to `--sheetsmith-theme-muted`, not to `--text-muted`. Custom properties on one element resolve by dependency, not by declaration order, so the order of the two lines does not matter.
- Below the root, a surface's `--text-muted: var(--sheetsmith-muted-raised)` and a reset's `--text-muted: var(--sheetsmith-theme-muted)` each refer to a variable the element only inherited. Neither element declares that variable itself, so it holds the root's resolved colour, and no `--text-muted` ever refers to itself.

One property follows from this. A token the theme derived from `--text-muted` at `body`, for example `--icon-color`, does not follow a surface's redefinition, because it was resolved above the view. The row 2 check is what catches a descendant that reads one.

### Per surface: the candidates, measured

The headline cells are ITS light and ITS dark, where every failure is. The bar is the row 2 bar for that ground in that combination.

Candidate columns:

- **now**: muted as built.
- **normal**: the text moves to `--text-normal` there.
- **raised**: the 60% mix above.
- **fill**: the largest scale of the surface's own fill or mix amount that lets plain muted clear. This also stands for mixing toward `--background-primary`, which composites identically to scaling the fill wherever the surface beneath is primary. The arrow shows what that scale does to the signal (the fill against what is beneath it, ITS light).
- **token**: the best non-hover theme token as the fill.

Every default-theme figure today already clears the bar (lowest 4.63 glyph and 4.96 text). Its cost is the colour change given in the derivation table.

| # | Surface (rules) | Bar ITS L / D | now | normal | raised | fill: largest scale, signal | token | Recommend |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Hover fill on primary: compare mode track (sheet 4968), published-form chip at rest (editor 1455), picker active and hovered row (editor 1780, 1784), hovered tree row (editor 356), hovered card and pool (sheet 647, 3031), hovered Track row name (3450) | 4.50 / 4.50 | **3.10** / **4.41** | 8.16 / 6.83 | 4.53 / 5.29 | 2% ITS L, 1.46 to 1.00 | secondary 4.53 but 1.00 in ITS (identical to primary); interactive-hover 4.31 fails | **raised** |
| 2 | Hover fill on primary-alt: hovered record summary (8312), stat-block brief (12572), revert glyph (11546), hovered table row and its pinned name (1527, 1559) | 4.23 / 4.50 | **2.95** / 4.97 | 7.77 / 7.70 | 4.31 / 5.97 | 0% ITS L | none that keeps a hover | **raised** |
| 3 | Hover fill twice on primary: a hovered field in a hovered card or pool: note input (1138), pool max and Temp (3449, 3516) | 4.50 / 4.50 | **2.45** / **3.17** | 6.46 / 4.92 | 3.58 / 3.81 fails | none clears | the field could skip its own fill inside a hovered box: back to #1, field-hover signal 1.34 to 1.16 default light | **normal, under the field's own hover** |
| 4 | Hover fill twice on primary-alt, glyph: Table modifier on a hovered row (2769) | 3.00 / 3.00 | **2.38** / 3.40 | 6.26 / 5.28 | 3.47 / 4.09 | none clears | — | **raised** |
| 5 | Record group band at rest, 60% hover on primary-alt (8368) | 4.23 / 4.50 | **3.41** / 6.13 | 8.98 / 9.51 | 4.98 / 7.37 | 0% ITS L, 1.23 to 1.00 | — | **raised** |
| 6 | Record group heading on hover, `--background-modifier-active-hover` (8398) | 4.23 / 4.50 | **1.12** / 4.52 | **2.95** fails | fails | 0% | `--background-modifier-hover`: raised 4.31 / 5.97, the normal name 7.77 / 7.70 | **surface: the hover token at full strength**, deepening the 60% band |
| 7 | Published-form chip on hover, active-hover (editor 1469) | 4.50 / 4.50 | **1.12** / 4.52; the normal key **2.95** | fails | fails | 0% | a second hover layer: key 6.46 / 4.92, raised forms 3.58 fails | **surface: a second hover layer, and the forms go normal under it** |
| 8 | Stat-block actions header, 50% hover on secondary (11721) | 4.50 / 4.50 | **3.76** / 5.54 | 9.89 / 8.59 | 5.49 / 6.66 | 5% ITS L, 1.20 to 1.00 | — | **raised** |
| 9 | Table, Track and Record arming tint, error 12% toward primary (2402, 5656; the record's, 8633, added at build) | 4.50 / 4.50 (a record's on primary-alt: 4.23 / 4.50) | **3.82** / 5.70; a record's abbreviation **3.83** ITS L | 10.06 / 8.85 | 5.58 / 6.85; an armed record's lowest reading 5.59 ITS L, 6.86 ITS D | 5% ITS L, 1.18 to 1.00 | — | **raised** |
| 10 | Armed panel line, error 25% toward primary, muted glyph (sheet 6074, shared 713) | 3.00 / 3.00 | 3.16 / 4.76 | — | — | — | — | **no change**: clears, recorded so it is a number |
| 11 | Form tints, 12% of any of 9 colours, on primary or secondary (12897, 12914). Also on primary-alt, which is the "washed row end" | 4.50 / 4.50 on primary, 4.23 / 4.50 on alt | **3.82** / 4.82 on primary, **3.58** / 5.80 on alt | 10.06 / 7.47 | 5.58 / 5.79 on primary, 5.23 / 6.97 on alt; the shot instance, a tinted roster row's modifier glyph (harness `forms-roster-band`, Endurance), 5.25 / 8.66, default 8.14 / 7.82 | 0–5% ITS L, 1.08 to 1.00 | — | **raised** |
| 12 | Group chip remove glyph on `--tag-background` (shared 771) | 3.00 / 3.00 | **1.09** / 4.52 | **2.86** fails | fails | 32%, 4.15 to 1.51, which changes the theme's tag | `--tag-color`: 3.58 / 9.73; default 3.83 / 5.58, 3.56 over secondary; hover stays `--text-normal` at 3.50 / 4.98 | **text: `--tag-color`** |
| 13 | A box in play or changed under the pointer, the hover fill over the 12% tint (sheet 12962), found at build | 4.50 / 4.50 | **2.86** / **3.61** (default 5.14 / 5.45) | 7.51 / 5.60 (default 12.23 / 8.17) | **4.18** / **4.32** fails (3.97 on another colour) | — | — | **normal, under the box's own hover**, #3's answer |
| 14 | A hover fill outside every root, found at build: a hovered panel line (shared 297) and compare list row (sheet 5133), a hovered snapshots window row (shared 1204), and the app's selected menu item under the **Reset triggers** menu's unbound name and reason (shared 136) | 4.50 / 4.50 | **3.11** / **4.41** | — | 4.53 / 5.30; the menu's computed by the check | — | — | **raised**, the three containers made roots and the menu's two lines their own |
| 15 | A card or Pool pressed and held, `:active` (sheet 654, 3049), found at the structural review, and a Pool's pressed stepper and adjust trigger (3622, 3918), found fixing it and deferred: all were `--background-modifier-active-hover` | 4.50 / 4.50 | **1.64** / 5.44 raised on active-hover; a tinted box **1.71** / **4.45** (default 8.65 / 8.69) | **2.95** fails on active-hover | fails | — | a second hover layer: normal 6.46 / 4.92, a tinted box (three layers) 6.15 / **4.39**; default 11.82 / 8.21, tinted 7.74 / 6.66. Hover to press steps 1.26 / 1.39 (was 2.76 / 1.03), default 1.16 / 1.23 (was 1.04 / 1.09). A pressed stepper's glyph, at normal, would read 6.46 / 4.92, default 10.96 / 6.98 on the second layer (it reads **2.95** / 7.02, 13.31 / 9.51 on active-hover); deferred by the owner | **a second hover layer, normal under it**, #7's answer; the tinted box in ITS dark stays short, a BACKLOG row |

Rows sharing a fix: 1, 2, 4, 5, 8, 9, 11 and 14 all take the raised colour, 13 takes 3's, and 15 takes 7's. Only 3, 6, 7 and 12 have fixes of their own. Rows 13 and 14, and the record's arming tint in 9, were found at build, and 15 at the structural review; all are measured in the harness with ITS layered (the route under **How the measurements were taken**), and the vault check reads every one of them, 15 on a plain card only (see "Found while building").

### Why the text moves and the surface stays, almost everywhere

In ITS light, muted on `--background-primary` reads 4.54, so a composed ground there may cost at most 0.04 before it fails. Every fill candidate therefore lands at 0–5% of its strength, which is a signal ratio of 1.00: no hover, no band, no tint. A fill change would trade the signal away in exactly the theme it was meant to fix.

The non-hover tokens fail the same way. ITS defines `--background-secondary` equal to `--background-primary`, so hovering on it shows nothing. `--interactive-hover` reads 4.31 under muted.

**Raised rather than `--text-normal`** keeps the rank the surface was drawn with. A label stays quieter than its value at a 1.65 gap in default light, instead of collapsing to one grey. That rank matters most where the surface is a state rather than a pointer: the picker's active row, the compare control's unchecked mode, a changed or in-play box.

**`--text-normal` only where raised cannot clear** (#3, the doubled hover, and #7's forms), and only under the element's own `:hover`. That is Obsidian's own hover idiom: `--nav-item-color-hover` and `--icon-color-hover` raise ink to normal on hover. Three Sheetsmith rules already do the same: the compare face's `:hover`, the record disclosure and the tree disclosure.

**What each change does to the default theme and to the signal:**

- **Raised (#1, 2, 4, 5, 8, 9, 11).** Muted ink on those surfaces darkens from #5c5c5c to #454545 in light, and lightens from #b3b3b3 to #c3c3c3 in dark, in every theme. No fill changes, so hover, selection, "changed" and "in play" keep every signal they have today. The compare control keeps its checked/unchecked rank: normal on the raised face against the page-filled checked face, plus the face's fill and edge.
- **#3, normal under the field's hover.** A hovered note input, pool max or Temp reads at the value's rank while the pointer is on it. Default 11.82 / 8.21.
- **#6, group heading on hover.** It moves from a faint accent wash (signal against the band 1.01 / 1.01 default, 3.04 / 1.35 ITS) to the grey hover token at full strength (1.06 / 1.08 default, 1.15 / 1.23 ITS). In default the hover changes hue to grey, and in ITS it is much quieter. The pointer still finds it.
- **#7, published-form chip on hover.** It moves from active-hover (1.04 / 1.08 default, 2.76 / 1.02 ITS against its rest fill) to a second hover layer (1.15 / 1.22 default, 1.26 / 1.38 ITS). The default hover becomes more visible than today, and ITS light quieter.
- **#12, chip glyph.** It turns from grey to the theme's tag colour (purple in default) at rest, the pair the theme itself defines for that fill: "pick the text variable defined against whatever you mixed into" (UI §1). Its hover is unchanged.

**The compare control's inversion** was measured and not recommended. In the inversion the track loses its fill and the checked face takes it: unchecked muted on primary reads 4.53 ITS light, and checked normal on the hover fill 8.16. It clears, but it redraws the segmented control in every theme, where raising one word changes nothing structural.

**A runtime pick** (measure on `css-change`, set the variable to muted or raised, as `pickTagText` does) would leave the default theme untouched. It is not needed: one static share clears all four combinations. It is also the second piece of runtime colour code, against UI §1's one argued exception. Not recommended. It is the alternative if the owner wants the default theme's greys unchanged.

### The checks

All checks are named for what they assert.

1. **`readColour` reads `oklch()`** (`vault-check/contrast.mjs`). It parses `oklch(L C H / a)`, with L as a number or a percentage and `none` in any channel read as 0, and converts it through OKLab to sRGB. `contrast.test.mjs` gains three cases:
   - "reads the default theme's hover token, oklch(0 0 none / 0.067)", giving [0, 0, 0, 0.067];
   - "reads a chromatic oklch() to the sRGB the browser gives", against a value read once in Chrome and written into the test;
   - "reads a percentage lightness".
2. **Row 1: a shared page helper `readsThemeMuted`** in `contrast.mjs`. For a muted element on a theme surface it returns two things: whether the computed colour equals the theme's muted, and whether its ratio equals that colour on the element's ground.

   **The theme's muted is read from the same source the CSS captures it in.** A probe's `color: var(--sheetsmith-theme-muted)` is placed inside the element's nearest root, so the check and the stylesheet cannot disagree about what "the theme's muted" is. The root's computed `--text-muted` would give the same value today, because no rule declares `--text-muted` on a root. Reading `--sheetsmith-theme-muted` keeps the helper right even if that ever changes.

   These checks change:
   - **`snapshot-compare.mjs`**: `STRUCK_EXCEPTION` and its per-combination branch go. The step asserts "struck record text reads exactly the theme's muted" in all four combinations and logs the ratio: 6.41 / 7.50 / 4.23 / 7.43.
   - **`sorted-entries.mjs`**: it gains "the add label reads exactly the theme's muted", for the reading that until now was only recorded in BACKLOG. The sort glyph keeps its 3:1 assertion, which already passes at 4.23.
   - **`placed-trigger-buttons.mjs`**: its "the name and the reason are both --text-muted" moves onto the helper, with no change in meaning.
3. **Row 2: a new vault check, `vault-check/checks/muted-text-contrast.mjs`**, run in the theme matrix. It holds four checks:
   - **"muted text on a surface Sheetsmith composed reads no lower than on the theme surface beneath it, and 4.5:1 where that clears"**: every composed surface in the table above, opened in a fixture, read at rest and under a real pointer: `hoverAt` in `vault-check/drive.mjs` moves the mouse onto the element over CDP's `Input.dispatchMouseEvent`, so the box under it hovers too, as it does for a reader, and `pointerAway` moves it off. A state is armed by a real press and stood down with Escape. For each muted text or glyph it asserts ratio ≥ min(base, the theme's muted on the nearest theme surface beneath). Each state's log line carries its row number in the table above.
   - **"muted text on a theme surface reads exactly the theme's muted"**: the row 1 sweep over the same fixtures, so a composed-surface redefinition that leaks onto a nested theme surface fails.
   - **"the composed grounds no fixture draws clear the bar, computed from the theme's variables"**: for the rules no fixture reaches, it builds a stand-in with the plugin's own classes inside the root (or the body) the real element hangs from, reads it with the same reader under the real stylesheet in each combination, and removes it. The stand-ins are a drawn group chip cloned with the stray class, the **Reset triggers** menu's unbound item selected and not (Obsidian's menu classes around the plugin's), the snapshots window's now line, and a stat-block action button hovered (#2's revert glyph). **This is a stand-in, not the plugin's own drawing, and the check's log marks each line COMPUTED.**
   - **"the group chip's remove glyph reads 3:1 on the tag fill, at rest and hovered"**.

   **Fixtures, reused read-only. The check creates and writes nothing, and the guard proves it byte-identical:**
   - `Characters/Mira.md` with `Compare variations.sheetsmith` and its two snapshots, for the snapshots window with a row hovered (#14), and the compare view: the mode word, a Changes list row hovered (#14), changed boxes and one hovered (#13), struck records under the Features tab, and under **Clean** *Bear*'s box at rest and hovered (#11, #13).
   - `Characters/Records.md` with `Record variations.sheetsmith`, for the group band, heading hover, record summary hover, and a record armed by its delete glyph once and stood down with Escape (#9).
   - `Characters/Harness populated.md` with `Harness populated.sheetsmith`, for card and Pool hover, a card pressed and held (#15), the doubled field hover (a note field, a ceiling, Temp), a hovered table row and its modifier glyph, a hovered Track row name, an armed Table row, a line of the **Remove** picker hovered (#14), and an armed Track row (*Hit dice*). A delete or **Remove** is pressed once to arm it and Escape disarms it, which writes nothing. (Corrected at build: `Characters/Tracks.md` draws no **Remove**, since none of its rows is character-owned, and `Characters/Pools.md` draws no Temp in play.)
   - `Characters/Thorne - Character Sheet.md` with `5e Druid.sheetsmith`, its *Wild Shape* tab shown, for the *Beast Forms* briefs hovered and, under **Every form** with a form opened, the stat-block actions header (its *Ability Scores* table zone). Mira's compare covers the form tints: under **Clean** the Level 5 snapshot draws *Bear*'s tint. (Corrected at build: `Characters/Mireth.md` is on `Starter 5e`, not `5e Druid`, and no note holds a form in play read-only.)
   - The layout editor on `Compare variations.sheetsmith`, with *Forms* chosen: the published-name chips at rest and hovered, a hovered tree row, and the picker's active and hovered lines.
   - `Starter 5e.sheetsmith` in the layout editor with *Saving throws* chosen, whose `groups` names *save*, for the group chip. (Corrected at build: `Group variations.sheetsmith` names no group on any component, so its forms draw no chips; the harness's `group-target-saves` state is its own layout.)

   Each fixture's recipe is already in its own feature doc. This check adds no fixture.
4. **No harness measure script is added.** The harness cannot draw ITS from inside the tree, because the theme lives in the vault, so the vault check is what holds UI §1's new passage.

### Found while building (2026-12-19)

The build's own sweep (the check's reader run over the harness in all four combinations, then the vault check) and the structural review's audit found what the table above did not name. Each is settled here so the design reads as built, and rows 13 and 14 and the record's line in row 9 now carry their figures.

- **A hovered box in play or changed is two layers**, the hover fill over the 12% tint (row 13). The raised muted reads 4.18:1 on it in ITS light and 4.32 in ITS dark (3.97 on another tint colour). It takes #3's answer: `--text-normal` while the pointer is on it (`:is(.sheetsmith-in-play, .sheetsmith-compare-changed):is(.sheetsmith-card-editable, .sheetsmith-pool):hover`), 7.51 / 5.60. The vault check reads it on Mira's compare, a changed box under **Marked** and *Bear*'s box under **Clean**, both hovered, and the reader reads ink a surface moved to `--text-normal` through `--text-muted` (`follows`), so the labels it moved owe the bar.
- **The Temp pill is a theme surface inside a Pool.** It paints `--background-primary`, so a hovered Pool's raised muted leaked onto *Temp*. It resets to `--sheetsmith-theme-muted`, the first nested reset the row 1 sweep listed. Struck record text needed none: a changed record's box is the tinted one, and its text sits on the tint.
- **A root inside another does not capture again.** The picker's line preview draws a `.sheetsmith-view` inside the active line's hover fill, so a second capture there would read the raised colour as the theme's. The capture is taken on the outermost root only (`:not(:where(<roots>) *)`, still no specificity), and a nested root sets its own muted back to `--sheetsmith-theme-muted`. `styles.test.ts` holds that no rule declares `--text-muted` on a capturing root.
- **Whose fill it is decides composed or theme**, not the colour alone. A fill an element of Sheetsmith's paints is ours unless it is opaque and a theme surface colour. A fill any other element paints is the theme's, **except a theme fill the plugin chose to put muted text on** (`CHOSEN_FILLS` in `vault-check/muted-contrast.mjs`), the ruling's own words.
  - **The app's selected menu item is composed** (row 14). Obsidian pairs that fill with muted only for a glyph (`.menu-item-icon`), never for text, since a label item is never selected, so the **Reset triggers** menu's muted name and reason there are the plugin's choice, as the muted glyph on `--tag-background` is. They read 3.11:1 selected in ITS light before; the two lines now take the raised colour while selected, each line its own root since the menu hangs off the body.
  - **ITS Theme's own setting-row fill stays the theme's.** In the real app the layout editor's rows take ITS's settings fill (#e9eff9 in ITS light, `--setting-item-background-hover` and its alternate-row fill), and ITS writes Obsidian's own muted setting descriptions on it: 137 of them in the editor read 4.09:1 there. A published-name chip on that fill is held to that pair beneath, 4.09, and its forms read 4.21. **Ruled at the land stop: it passes, the floor is the pair.** The review read the ruling's "a theme fill Sheetsmith chose to put muted on" as reaching this fill too, which would hold the chip to 4.5 and need a fix for ITS's hover alone. This build holds that a fill the theme writes its own muted text on is the theme's pair, so the bar is the ruling's "no lower than the theme pair underneath".
- **Three surfaces outside every root were missed** (row 14), found by forcing every hover, tint and arming fill rule's state on a drawn element in the harness, in all four combinations: the anchored panel's hovered line and Changes-list row, and the snapshots window's hovered row, each muted text on the hover fill at 3.11:1 ITS light and 4.41 ITS dark. `--sheetsmith-muted-raised` is not defined outside a root, so the panel and the window became roots, and their hovers raise to 4.53 / 5.30.
- **A record's arming tint was missed** (row 9). The Table's and Track's raised, and the record's did not: its abbreviation read 3.83:1 ITS light against a bar of 4.23. It is raised, and reads 5.59 at its lowest.
- **A pressed card or Pool takes #7's answer** (row 15). Under `:active` the fill was `--background-modifier-active-hover`, on which the raised muted read 1.64:1 in ITS light and `--text-normal` 2.95, as #6 measured. #6's move alone, the hover token, would make a press look like a hover, so the press is #7's instead: a second hover layer over the hover, with muted at `--text-normal` under it. It clears every plain box (lowest 4.92, ITS dark) and stays a step darker than the hover in every combination, a wider step than the old press made in three of them (1.16 to 1.39 against 1.03 to 1.09; ITS light's 2.76 was the accent wash). A tinted box keeps its tint, with the second layer over it, so it is three layers: 6.15 ITS light, 7.74 / 6.66 default, and **4.39 ITS dark**, under the bar even at `--text-normal`, the highest ink the theme offers (the old press read 4.45 there, so this is 0.06 lower and was already short). That one stays a BACKLOG § UI row: only the press's fill could fix it. The vault check presses and holds a plain card (`holdAt`, let go off every control by `releaseAway`) and reads it; a tinted pressed box is harness only, since the sweep would fail on the recorded shortfall.
  - **The Pool's stepper and adjust trigger pressed are the same fill, and are deferred.** Found fixing the card's. Their glyph is `--text-normal` under the pointer, not muted, so the ruling does not reach it, the ring-part and tree-root rows' category. It reads 2.95:1 in ITS light on the accent wash; the second layer would read 6.46 ITS light, 4.92 ITS dark (7.02 now), 10.96 / 6.98 default, read as the app draws them, with the Pool marked `pool-control-pressed`. The build gave them the second layer, and the owner deferred it as a surface this run does not own: their `:active` rules are as they were, `scale(0.9)` give and all, and a BACKLOG § UI row records the figures and that one Pool now has two press fills. The level ring's press keeps its rule too: no text is read on it.
- **No rule reads `--sheetsmith-muted-raised` outside a root.** Every rule that names it is drawn by a module that mounts inside one: the sheet's components inside the view, `editor/tree.ts`, `editor/copyable-name.ts` (through `published-names.ts` and `list-fields.ts`) inside the layout editor pane, `editor/component-picker.ts` inside the picker, and now the panel, the window and the menu's lines, which are roots.

### Docs

**UI §1: a third derivation**, after the edge passage, as it landed. The build added to the approved draft the nested root, two composed layers under the pointer, the press, the three roots off the body and the menu's selected lines (see "Found while building"), and the rule is tagged `[judgement]` with its root half `[checked]`, since `vault:check` does not fail the build:

> **Muted text on a ground Sheetsmith composed is raised toward `--text-normal`** [judgement; held by `vault:check -- muted-text-contrast`]. Each root (the view, the layout editor pane, the picker, and off the body the anchored panel, the snapshots window and the **Reset triggers** menu's unbound name and reason) captures the theme's muted at no specificity, `--sheetsmith-theme-muted: var(--text-muted)`, and beside it `--sheetsmith-muted-raised`, that capture mixed 60% with `--text-normal`. Every composed surface (a hover fill, the record group band, a form tint, an arming tint, the stat-block actions header) redefines `--text-muted` to the raised colour, so its muted descendants follow, and a theme surface nested inside resets it to `--sheetsmith-theme-muted`. The menu's two lines take the raised colour themselves while their item is selected: the app pairs that fill with muted only for a glyph, so muted text on it is the plugin's choice, as the tag fill under a group chip's glyph is. Neither is cyclic, since a custom property inherits its resolved value and no rule declares `--text-muted` on a root [checked: `styles.test.ts`]. A root nested inside another (a sheet drawn in a picker line's preview) inherits the capture rather than taking it again, and sets its own muted back to the theme's. Toward the theme's text for the edge's reason: the theme defines that colour against its surfaces, so the mix moves away from the ground in either scheme. 60% is the lightest share that clears every such ground in Obsidian's default theme and ITS Theme, light and dark; the lowest is 4.53:1, ITS light's hover fill. On any one surface there are still two greys, normal and that surface's muted, so this is not the third grey §6 forbids. **Where two composed layers stack under the pointer**, a hovered field in a hovered card or Pool, a hovered published-name chip, a hovered box in play or changed, a pressed card or Pool, no muted clears both in ITS Theme, so the muted there reads `--text-normal` while the pointer is on it, Obsidian's own idiom for a hovered item. A press is a second hover layer over the hover, never the active-hover token, which is the accent in a wash in ITS Theme light. A surface that the theme fills with its own pair (`--tag-background`) takes the theme's text for that pair (`--tag-color`), not muted.

**UI §6: the amendment**, replacing the passage from "**In ITS Theme light muted text is at or under the bar**" through "fails that check rather than passing unseen.":

> **The bar is held against whose pair it is** (owner ruling 2026-12-19, `docs/features/muted-text-contrast.md`). On a theme surface, `--text-muted` is the theme's own pair and is drawn exactly as the theme defines it, even where that reads under 4.5:1: ITS Theme light's muted reads **4.23:1** on its own `--background-primary-alt` and 4.54 on its primary, as Obsidian's own status bar and setting descriptions do. A check asserts the colour is the theme's muted and the ratio is what that pair reads, never a floor of our own. On a ground Sheetsmith composed, the bar is ours: text reads **no lower than it does on the theme surface beneath, and 4.5:1 (3:1 large or a glyph) wherever that theme pair clears it**, which is what §1's raised muted is for. **Links are a named exception to both halves**: they keep the theme's `--link-*` colours on a theme surface and on a composed one alike, and no check holds them to a bar. An unresolved link reads **2.58:1** on a plain table row in Obsidian's default light theme, and **2.27:1** on the same row hovered, where Sheetsmith's hover fill lies under it. The link colour is the theme's choice everywhere a note is read, and recolouring it on a sheet would make one link look like two. `--text-error` follows the same reasoning on a theme surface and keeps its recorded disposition (`docs/BACKLOG.md`). All four combinations are measured by `vault:check -- muted-text-contrast`, so a palette or a composition that drops text under its bar fails there rather than passing unseen.

The sentence after it ("So a gloss, a secondary column, …") stays.

**BACKLOG § UI, rows 221–223:**

- **"A theme's `--text-muted` can read under 4.5:1": closed.** Out of the table, ruled: row 1 policy, UI §6.
- **"The compare view's unchecked mode word …": closed.** Fixed by the raised muted. The measured figures go into this file, not the backlog.
- **"Link text misses 4.5:1 …": closed.** Ruled: trust the theme, UI §6.

**Seven new rows, added together in the last code commit** (each row under the 600-character ceiling `src/backlog.test.ts` holds). The chip-name row is from the ruling. The ring-part and tree-root rows are owner condition 4. The pressed-tinted-box row was found at the structural review, and the stepper-press row fixing it, deferred by the owner (both row 15). The accent row and the hovered-shots row are from the design re-check, added at the land stop:

| Gap | Where | Fix | Waiting on |
| --- | --- | --- | --- |
| A group chip writes its name in `--text-normal` on the theme's `--tag-background`, 2.86:1 in ITS Theme light | `shared.css` `.sheetsmith-group-chip` and `-stray`; a Passport value, `.sheetsmith-passport-input`, takes the same pair | Measured 2026-12-19 (`docs/features/muted-text-contrast.md`): the name reads 14.31 / 11.00 default and 7.01 ITS dark, 2.86 ITS light, on a solid #c65656; a stray chip's muted name 1.09 (computed, undrawn); a Passport value 2.87, 1.55 hovered. The theme pairs that fill with `--tag-color`, 3.58. | the owner: change what the chip writes in, or what it sits on |
| A lit level ring's part number reads under 4.5:1 on its accent mix in ITS Theme light and default dark | `sheet.css` `.sheetsmith-level-ring-part` on `.sheetsmith-level-ring-on`: `--text-normal` on a mix of the accent | Measured 2026-12-19 (`docs/features/muted-text-contrast.md`) in the harness, ITS layered: the number reads **3.69:1** ITS light (#30353a on #cf7172) and **4.36:1** default dark (#dadada on #6e4cbe), against 11.13 and 11.24 on the box beneath. A composed ground, not muted, so outside that run's check. | a design pass on the ring's lit fill or its number's ink |
| The layout tree's root name, in the accent, reads under its own bar on a hovered row | `editor.css` `.sheetsmith-tree-row:hover` (the hover fill) under `.sheetsmith-tree-name` in `--text-accent` | Measured 2026-12-19 (`docs/features/muted-text-contrast.md`): **2.02:1** ITS light (#5599d0 on #fac5c7) and **3.67:1** default light (#8a5cf5 on #eeeeee), against 2.95 and 4.26 for the accent on the pane's `--background-primary`. Default dark 5.13 and ITS dark 4.83 clear. A composed ground under accent, not muted. | a design pass: the hover's fill or the root name's ink |
| A pressed box in play or changed reads under 4.5:1 in ITS Theme dark, even at `--text-normal` | `sheet.css`, the tinted `:active` rule on `.sheetsmith-card-editable` and `.sheetsmith-pool` | Measured 2026-12-19 (`docs/features/muted-text-contrast.md` #15): a press is a second hover layer, so over a form's or compare's 12% tint it is three; the label reads **4.39:1** ITS dark (4.45 under the old active-hover press), 6.15 ITS light, 7.74 / 6.66 default. No theme ink clears it; only the press's fill could. | the owner: the press fill on a tinted box |
| A Pool's stepper and adjust trigger press onto the active-hover fill, where their glyph reads under 3:1 in ITS Theme light | `sheet.css` `.sheetsmith-pool-step:active`, `.sheetsmith-pool-adjust-trigger:active`, `-direction:active` | Measured 2026-12-19 (`docs/features/muted-text-contrast.md` #15): the glyph, at `--text-normal`, reads **2.95:1** ITS light. The card's press, a second hover layer, would read 6.46 / 4.92 ITS and 10.96 / 6.98 default, but until then one Pool has two press fills. | the owner: the controls' press fill |
| ITS Theme's dark accent nearly vanishes on two composed surfaces | `sheet.css`, the theme accent on a filled pip and the in-play mark rules | Measured 2026-12-21 (`docs/features/muted-text-contrast.md`), ITS dark: a filled pip on an arming tint reads about **1.25:1** (`track-row-armed`, `record-armed`); the "Now 7" tag's fill on a hovered changed box **1.04** fill to fill, 1.30 at rest, its white text still readable. Both predate the feature. An edge or fill of the plugin's own for both. | a design pass on the accent over a composed ground |
| Older vault checks' hovered shots may show the rest state | `vault-check/drive.mjs` `screenshotElement`; every check photographing a hover through it | A clipped `Page.captureScreenshot` takes the hover off before paint (measured 2026-12-21, `docs/features/muted-text-contrast.md`), so a hovered shot looks hovered only while a background transition still eases out. `muted-text-contrast` captures hovered and pressed states whole and crops them (`whole`, `png-crop.mjs`); move the others over and look again. | a pass over the other checks' hovered shots |

## Config fields

None.

| Key | Kind | Label | Description |
| --- | --- | --- | --- |

## Data and file model

Nothing is stored. No note or layout changes, and no existing character is touched.

## Acceptance criteria

- [x] `contrast.test.mjs` passes the three `oklch()` cases, and `readColour('oklch(0 0 none / 0.067)')` is `[0, 0, 0, 0.067]`.
- [x] `snapshot-compare.mjs` no longer contains `STRUCK_EXCEPTION`, and asserts "struck record text reads exactly the theme's muted" in all four combinations.
- [x] `sorted-entries.mjs` asserts "the add label reads exactly the theme's muted" in all four combinations. The sort glyph's 3:1 check is unchanged.
- [x] `npm run vault:check -- muted-text-contrast` passes in all four combinations, and its log lists every composed surface in the table with its ratio and bar, marking the computed ones as computed.
- [x] The theme matrix shows these surfaces clearing the bar. Form tints on primary-alt, 5.23, is a harness figure, recorded in row 11 of the surface table ("5.23 / 6.97 on alt"); no vault log carries it.
  - ITS light, lowest: the hover fill on primary 4.53 (bar 4.50); on primary-alt 4.31 (bar 4.23); group band 4.98; stat-block header 5.49; arming tint 5.58; form tints 5.23 on alt; chip glyph 3.58 (bar 3); a hovered field in a hovered card at normal, 6.46.
  - ITS dark, lowest: the hover fill 5.29 and the doubled hover at normal 4.92.
- [x] No muted text on a theme surface reads anything but the theme's `--text-muted` (the row 1 sweep). In particular, struck record text in a changed box reads 4.23 in ITS light, not the raised colour.
- [x] The record group heading on hover uses `--background-modifier-hover`, not `-active-hover`. The published-form chip on hover lays a second hover layer. Neither names a colour.
- [x] The group chip's remove glyph is `--tag-color` at rest and `--text-normal` on hover.
- [x] A pressed card or Pool lays a second hover layer over the hover, and its muted reads `--text-normal` under it; no rule paints `--background-modifier-active-hover` on either. A tinted box keeps its tint under the second layer.
- [x] `--sheetsmith-muted-raised` is the only new colour expression. It is a mix of two theme tokens, and `src/styles/` names no new literal colour.
- [x] UI §1 carries the raised-muted passage, and UI §6 the amendment above, worded as drafted or as the owner edits it.
- [x] BACKLOG § UI no longer holds the three ruled rows. It holds the chip-name, ring-part, tree-root, pressed-tinted-box, stepper-press, accent and hovered-shots rows, each with its figures. `src/backlog.test.ts` passes.
- [x] UI §6 names links as an exception on composed surfaces too, with 2.27 against 2.58. No rule recolours a link, and no check holds one to a bar.
- [x] **Before and after, default theme, light and dark (owner condition 3).** This is so the owner can judge the darker muted, the grey group-heading hover, the chip's tag-coloured glyph and the second hover layer on the published chip.
  - **The "before" shots are taken first, from the tree as it stands at the start of the build, before any change under `src/styles/`.** Run `npm run build` and `npm run harness`, then shoot. Shots taken later from a stash or a rebuilt old commit do not count.
  - Harness views, each at `theme=light` and `theme=dark`, with hover forced through CDP `CSS.forcePseudoState` where the surface is a hover:
    - `surface=sheet&state=forms` and `surface=sheet&state=forms-tint&tint=brown`: a hovered card and pool label, a hovered note input inside a hovered card, form tints, and the stat-block actions header after `&press=.sheetsmith-stat-block-switch`;
    - `surface=sheet&state=record-groups`: the group band at rest and its heading hovered, and a hovered record summary;
    - `surface=sheet&state=long-values`: a hovered table row with its modifier glyph, and a hovered Track row name;
    - `surface=editor&state=forms-tint&open=wild_shape&tint=brown`: the published-form chip at rest and hovered, and a hovered tree row;
    - `surface=editor&layout=canvas-demo&pickerActive=card%3A1`: the picker's active row;
    - `surface=editor&state=group-target-saves&open=skills`: the group chip.
  - **The vault, for what the harness cannot draw**, at default light and dark: the compare mode control on `Characters/Mira.md` comparing with a snapshot, and an armed Track row on `Characters/Harness populated.md` (*Hit dice*), pressed once to arm and then Escape.
  - The "after" shots repeat the same list from the finished tree. The land stop puts each pair side by side, before and after, with the surface named.
  - **Rows 13, 14 and 15 have no "before".** They were found after the build began (13 and 14 at build, 15 at the structural review), so no shot of them was taken from the tree as it stood at the start, and none is offered in its place. Their "after" shots are in the list below.
- [x] **Land stop PNGs, every changed surface in all four combinations, harness and vault.**
  - Vault: shots from `vault:check -- muted-text-contrast` of the compare mode control, the picker's active row, a hovered tree row, the published-form chip at rest and hovered, a hovered card label, a hovered note input in a hovered card, a hovered record summary, the record group band at rest and hovered, a form-tinted card, the stat-block actions header, an armed Track row and the group chip; and, added at build, a changed box and *Bear*'s box hovered, a Changes list row, a **Remove** line and a snapshots window row hovered, an armed record, and a card pressed and held. **A tinted table row end is harness only**: no vault fixture draws a form in play on a Table row (Mira's Level 5 *Bear* reaches Initiative alone, and no other snapshot or live note holds a form on). A fixture that could is a snapshot of Thorne with a *Wild Shape* form on whose changes reach his skills Table; this run adds no fixture.
  - Harness: the same surfaces at default light and dark from `npm run harness:shot`, with ITS light and dark from the layered harness page described under **How the measurements were taken**. Added at review, in all four: an armed Track row with its panel hidden, an armed Table row, a tinted roster row carrying muted ink (`state=forms-roster-band`, *Endurance*'s modifier glyph, row 11), and a card, a Pool and a tinted card pressed.
- [x] `npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass.

## Commit boundaries

1. `test: Read oklch() colours in the vault check`. `readColour` and its three `contrast.test.mjs` cases.
2. `test: Hold muted text on a theme surface to the theme's own muted`. The `readsThemeMuted` helper, with `contrast.mjs`'s `sameColour`, `isThemeMuted`, `LARGE_RATIO` and `MUTED_ROOTS` and their cases, `snapshot-compare.mjs` without `STRUCK_EXCEPTION`, `sorted-entries.mjs`'s add label, and `placed-trigger-buttons.mjs` onto the helper.
3. `fix: Raise muted text on the surfaces Sheetsmith composes`. `--sheetsmith-muted-raised` on the roots, the three off-body roots included; the redefinitions on #1, 2, 4, 5, 8, 9 (the record's arming tint included), 11 and 14, and the menu's selected lines; the nested-surface resets; #3's normal under the field's own hover and #13's under a tinted box's; UI §1's passage; `styles.test.ts`'s capture test; `styles.css` regenerated.
4. `fix: Give two hover surfaces and a press a fill their text can be read on`. #6, #7 and #15, and `styles.css`.
5. `fix: Draw the group chip's remove glyph in the tag's own colour`. #12, and `styles.css`.
6. `test: Check muted text on composed surfaces in the vault`. `vault-check/checks/muted-text-contrast.mjs` and its reader, `vault-check/muted-contrast.mjs` with its test, `run.mjs`'s `shotOf` options, and `dropdown-contrast.mjs`, whose `openEditor`, `choose`, `closeEditor` and `EDITOR_ROOT` moved into `drive.mjs`; with the `drive.mjs` helpers it adds or shares (`hoverAt`, `holdAt`, `releaseAway`, `openEditor`, `tabOf`, `screenshotElement`'s `pad` and `whole`), and `vault-check/png-crop.mjs` with its test, which `whole` crops with.
7. `docs: Rule whose colour pair the contrast bar holds`. The UI §6 amendment with the link exception, the three ruled rows out of BACKLOG, and the chip-name, ring-part, tree-root, pressed-tinted-box, stepper-press, accent and hovered-shots rows in.
8. `docs: Muted text contrast`. This file, `Status: shipped`.

## Deliberately not doing

- **The group chip's name**, and a stray chip's muted name and a Passport value on the same fill. Deferred by the owner to the new BACKLOG row, with its figures.
- **`--text-error`**: neither its colour nor its BACKLOG row. Also not the Passport's armed remove glyph, which is error on error tint, 2.82 ITS light and 2.91 default light against a bar of 3. It is found and recorded here, and it is the error row's business.
- **`--text-faint`**, settled by `docs/features/text-faint-audit.md`.
- **GitHub issue #6.** Not touched or closed.
- **Recolouring links, on any surface.** Row 3 trusts the theme, and the owner confirmed the exemption reaches composed surfaces. UI §6 names links as an exception: an unresolved link on a hovered table row reads 2.27:1 in default light, against 2.58 on the plain row, and keeps the theme's colour on both. ITS light reads 3.38 hovered and ITS dark 2.85. The new check reads no link.
- **A global muted mix.** Measured, it would need 93% just for ITS light's theme surfaces and 61% for every ground, so it would recolour the theme's pair on its own surfaces, against row 1.
- **The three rules no source draws**: `stat-block-change-none` (sheet 11693), `preview-legend` and `preview-cell` (editor 2188, 2195). Dead CSS is a separate sweep, and the computed check reads them only if a source appears.
- **Non-muted text on composed grounds, found while measuring:**
  - `--text-on-accent` on `--interactive-accent` (a level ring's top, a Track flag, an over count) reads 4.26 in default dark. That is the theme's own pair, read the same on Obsidian's `mod-cta`, so it is row 1 by the ruling's reasoning.
  - The normal ring-part number on its accent mix reads 3.69 ITS light and 4.36 default dark.
  - The accent root name on a hovered tree row reads 2.02 ITS light and 3.67 default light.

  Those two are recorded as BACKLOG § UI rows, with their figures, in the same commit as the chip-name row (drafted under Docs). Their fix is not this run's, and its checks read muted ink only.
- **A pressed box in play or changed in ITS dark** (row 15), 4.39:1 at `--text-normal` under three layers. The plain press is fixed; this one only the press's fill could fix, so it is a BACKLOG § UI row for the owner, added beside the three above.
- **A Pool's stepper and adjust trigger pressed** (row 15), 2.95:1 ITS light for the glyph at `--text-normal` on the active-hover fill. Their ink is not muted, and the owner deferred the second layer to a BACKLOG § UI row, so their `:active` rules are untouched and one Pool keeps two press fills until it is taken up.
- **A runtime colour pick**, measured and not needed (see Design).
- **A harness ITS mode in the tree.** The layered page stays a landing-stop route outside it.
