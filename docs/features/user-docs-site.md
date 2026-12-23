# User documentation site

Status: shipped (the full design, approved by the owner on 2026-12-05 with four
amendments folded in: the deploy runs on a published release, a phone draws its
mobile controls, the documentation build gate depends on its measured time, and
the input-styling fix stays in the site's CSS; then the land stop's changes to
the home page, the search box and the Copy rule, recorded below)
Board card: build the first cut of a user documentation site on GitHub Pages:
the site, its deploy, a component page template, and two component pages, Pool
and Track, that prove the template. The remaining components, a formula
reference and recipes follow in later sessions on the same template.

Full route (`docs/WORKFLOW.md` § Routes): a surface nobody has built before.
Stops: the model question (settled by the owner, recorded below), spec
approval, the land stop. Nothing in the plugin changes, so `npm run vault:check`
is not run.

## Model question

None in `SPEC` §13. The site adds no component, so the contract does not grow,
nothing is published to a formula, and no character note is read or written.
The two model-shaped decisions are the owner's, settled before this spec, and
are recorded here so the build is checked against them:

1. **The render code the harness uses moves into a new `src/standalone/`**, and
   both the harness and the site import it. One copy, never a fork.
2. **Samples are owned by each page** under `site/samples/`, in the `Sample`
   shape, and both of a page's code blocks are drawn from the same object the
   live render draws. A test holds each one to Constraint 3.

Constraint 3 is the one hard constraint the site touches, and only in the
direction that protects it: every sample body it shows has to read back and
write byte for byte, or the page would teach a spelling the plugin rewrites.
Constraint 4 does not apply, since no vault exists here.

## What it does

A tabletop player who uses Obsidian gets a site, `https://richie735.github.io/obsidian-sheetsmith/`,
where each component has a page. The page opens with the component drawn live
by the plugin's own code, so a reader can step a Pool or fill a Track, then
shows the layout entry that makes it and what the character note holds. After
that come the rules, and a settings table generated from the same field list
the layout editor draws. This session ships the home page, Pool and Track. Every
other component is listed in the navigation as coming.

## Smallest version

A home page, a Pool page and a Track page, each with its generated settings
table, its static layout and note blocks, and **one** live example: Pool's
primary sample and Track's primary run. Track's checkbox and runs with `.left`
become code blocks with no live example, and there is no "Names other cards can
read" section, no live note under the example, no README link and no committed
shot script. The shots come from a scratchpad script instead. It gives up the
proof that the template carries variations, and the `.left` example a reader can
press.

Everything below is the full version. Each part the smallest version drops is
marked **(full only)**.

## Design

### Where things live

```
src/standalone/    drawing a sheet's sections outside the app, from bodies held
                   in memory, for the harness and the site. Imports nothing from
                   obsidian and nothing from src/test/. Nothing main.ts can reach
                   imports it [checked]
  sections.ts      read every section (the harness's `prepare`), and apply one
                   edit by write, re-read and report (its `applyEdit`)
  draw.ts          the sheet environment through `buildSheet` (`sheetEnv`), and
                   the base of the grid's context builder and the passes around
                   `renderGrid` (`renderSheet`'s body)
  sample.ts        the `Sample` interface, moved from harness/samples.ts
  theme.css        moved from harness/theme.css, unchanged but for paths in its
                   comments
site/              the user documentation, built by VitePress, never bundled
                   into main.js
  index.md         home: hero and four feature cards, no example
  public/images/   the README's two screenshots, copied for the hero
  components/      pool.md, track.md
  samples/         the page-owned samples, one module per page, plus their type
  generate/        TypeScript run at build time: the settings tables, the
                   layout and note blocks, as markdown fragments
  generate.mjs     bundles generate/ with esbuild under the obsidian alias, runs
                   it, and writes site/.generated/ (gitignored)
  shot.mjs         the land stop's PNGs, over CDP (full only)
  .vitepress/
    config.ts      base path, nav, sidebar, local search, the obsidian alias
    sidebar.ts     the component list as plain data, which a test reads
    theme/         the default theme extended: the live example component, the
                   demo mount (client only), the demo's frame CSS, and
                   page.css for the site's own pages (settings tables on a
                   phone, code tab width, the nav search box, the hero image)
```

The file split inside `src/standalone/` is the build's to settle under
`docs/PATTERNS.md` §1. The table names the jobs, which must not share a file
with anything else.

### The reshape of the harness

What moves out of `harness/harness.ts` is the joining code: `prepare`,
`sheetEnv`, `applyEdit`, and the part of `renderSheet` that every host needs.
That part is `closePopover`, the grid root with `--sheetsmith-columns`,
`renderGrid` over `walkLayout` with a context built from `formulaContext` plus
`onChange` and `modifiers`, then `applyDecorations`, `headlineFit.watch` and
`dropDetachedAnchoredPanel`. The `Live` interface goes with it.

The harness passes its extras in: the link context and its log, `resource` and
the pictures, `renderMarkdown` through its passes, the
`activeTab`/`collapsedGroups`/`openRecords`/`heldNotices` state and their
handlers, the `promote` callback `buildSheet` takes, and the redraw it runs
after an edit. Standalone takes them as a partial context merged over the base
per entry, plus a redraw callback. The harness keeps the stand-in renderer,
`window.sheetsmithRefitHeadlines`, its state names and its note-bodies panel.
`harness/samples.ts` imports `Sample` from `src/standalone/sample.ts`.
`harness/index.html` and `harness/theme.test.ts` re-point at
`src/standalone/theme.css`. Beyond that move the harness is not touched. Its
checks, `shot.mjs` and its measure scripts are out of scope.

**The eslint boundary.** A new `no-restricted-imports` pattern refuses
`**/standalone/**` from every `src/**/*.ts` that is not in `src/standalone/` and
is not a test. Flat config replaces a rule's options per matched file rather
than merging them. So the pattern has to be **added to each existing
`no-restricted-imports` block that matches `src/` files**: the parse/formula
block and the components block. A separate block would silently lose to
whichever of those comes later for the files they cover. A second rule on
`src/standalone/**` refuses `obsidian` and `**/test/**`. A test in the style
of `components/isolation.test.ts` drives eslint over one refused import from
`src/view/` and one from `src/standalone/`.

### The page template

One component page, in this order, because examples come first and rules after:

1. **Title and one line.** The display name the editor shows
   (`componentDisplayName`), and the type's own `description`, which is the line
   the component picker shows. Both are generated, so the page and the picker
   cannot disagree.
2. **Live example.** The primary sample drawn live (below). Under it is one
   fixed line, part of the example component and identical on every page:
   *"Drawn by the plugin's own code, with an approximation of Obsidian's default
   theme. Colors, fonts and text fields follow this site, not your theme, and a
   tablet gets the desktop controls. Nothing you change here is saved."* Under
   that is a closed **What the note holds now** disclosure showing the live note text as presses change it (full only).
3. **In the layout.** The sample's layout file as a `json` code block, with the
   documented component's entry highlighted. Then a fixed sentence explains
   `id`, `label` and `position`, which every entry carries and the settings
   table leaves out. Then one line: *"To try it, copy this block, select **New
   layout** in the layout editor, and paste it."* The control names are the
   editor's own, `NEW_LAYOUT_LABEL` and the paste source's words. The builder
   checks the wording against `src/editor/new-layout.ts`.
4. **In the character note.** The note as the example starts, as a `markdown`
   block: frontmatter naming the layout, then one `##` section per component
   that stores anything.
5. **Variations** (full only). Each one is an `h3`, one sentence, its own live
   example, and its own two blocks.
6. **How it works.** Hand-written prose, short, covering what a press, a drag,
   the keyboard and the reset do. These are the rules the samples showed.
7. **Names other cards can read** (full only). A table of the names this
   component publishes, each with what it is worth on the sample, which a test
   resolves (Acceptance).
8. **Settings.** The generated table (below).

A component page's `.md` holds the prose and three include lines per sample, one
each for the layout block, the note block and the settings fragment. It holds
no JSON and no table by hand.

### The settings table

It is generated from `configFields` at build time. The model is the TTRPG UI
Toolkit's four columns, **Setting · Type · Default · Description**, one table per
`group`: fields with no group first, then one `h3` per group (Pool's and
Track's **Appearance**), as the editor draws them.

- **Setting** is the field's `label` in bold, with its layout key under it in
  code (`max`). A reader may know the field from the editor or from the file,
  so the cell gives both.
- **Type** is a reader's name for `kind`, from a `Record` keyed on the whole
  `kind` union, so a new kind fails the type check until it is named. `text`
  is *Text*, `number` is *Number*, `boolean` is *On or off*, `formula` is
  *Number or formula*, `select` is *One of* followed by each option in code,
  `text-list` is *Comma-separated names*, and the six list kinds are *List of
  rows*, *List of entries*, *List of columns*, *List of zones* and *List of
  groups*. `track-rows` and `rows` are both *List of rows*.
- **Default** comes from the spec where the spec carries one. A boolean's
  `default` is written *Off* or *On*, and a select's first option, which the
  spec defines as its default, is written in code. Elsewhere the spec carries
  none (the list below).
- **Description** is the field's `description` verbatim, so the site and the
  editor say one thing. A `visibleWhen` is appended as a sentence built from the
  controlling field's label and the value: *"Shown when **Max** is
  `calculated`."* For a boolean controller this reads *is on* or *is off*.
- **A list field's per-row properties** follow its description as *Each row:*
  and the key and heading of every column. The first two come from
  `entryColumns`, which are generated. For `track-rows` the editor adds three
  more, *Length* (`maxSource`), *Segments* (`count`) and *Sense* (`sense`),
  which no spec carries. They live in a constant in `site/generate/` keyed on
  the kind. A test holds every property the page's samples write on a row to
  appearing in that list, which is the drift that would mislead a reader.

**Defaults the specs do not carry.** `ConfigFieldSpec.default` is typed for
booleans, and a select's default is its first option. Every other kind has
none, and that is right for most of them: the honest default is "none", and the
description already says what absence does. For the two pages:

| Field | Written as | Source |
| --- | --- | --- |
| Pool `max` | None | The description: "leave it empty for a pool that only counts up" |
| Track `count` | None | Absence is the empty state, which the description implies |
| Track `rows`, `levels` | None | A plain run, unnamed steps |
| Track `marks` | `1` | Only the description ("Defaults to 1") and `markSize` in `track.ts` |

"None" is the generator's answer wherever no default is derivable. **`marks` is
the one real value the spec does not carry**, so the page supplies it through a
`defaults` map on the page's sample module. A test holds every entry of that map
to two things. Its key has no derivable default, so it cannot contradict the
spec. And the component's `sample` for the sample config with and without the
key set to that value is identical, so the plugin really treats absence as that
value. Giving `ConfigFieldSpec` a `default` for numbers would retire the map. It
is a contract change and is not taken here (`docs/BACKLOG.md` row, below).

### How the tables and blocks are generated, and why not a data loader

**The obvious route fails, but not for the reason the brief expected.** The
brief worried that importing a component in Node would run the stub's DOM
patches. It does not. `src/test/obsidian-stub.ts` installs its helpers only
where `HTMLElement` and `DocumentFragment` exist, and the registry contract
already imports every component in vitest's default Node environment.

What actually fails is the import itself. VitePress loads a `*.data.ts` loader,
and its own `config.ts`, through Vite's `loadConfigFromFile`, which bundles
relative imports and leaves bare imports external. **It does not apply
`resolve.alias`.** That was read in VitePress 1.6.4's `staticDataPlugin`. So
`pool.ts`'s `import { setIcon } from 'obsidian'` goes to the real `obsidian`
package, whose `package.json` has an empty `main` and no runtime at all, and
the load fails.

So generation is **a Node step before VitePress**, on `harness/build.mjs`'s own
precedent. `site/generate.mjs` bundles `site/generate/index.ts` with esbuild
(`platform: 'node'`, alias `obsidian` to the stub, `write: false`), imports the
result and writes markdown fragments under `site/.generated/<page>/`. No DOM is
needed: `configFields`, `description`, `sample`, `read`/`write`,
`serialiseLayout` and the character-note writers are all pure. Pages pull the
fragments in with VitePress's `<!--@include: -->`.

That route buys three things a data loader feeding Vue components would not:

- the blocks are real markdown fences, so Shiki colors them, VitePress gives them
  its copy button, and the highlight range is written into the fence
  (`json{3-14}`), computed from where the documented entry falls in the
  serialised file;
- the tables are real markdown tables, so they are server-rendered and the
  local search indexes every description;
- every line of site code is TypeScript in `.ts` files, with no `.vue` and no
  `<script setup>` in markdown, so tsc and eslint cover all of it.

The cost is that `docs:dev` does not regenerate when `src/components/` changes.
`docs:dev` runs the generator once, and a rerun picks changes up.

The note block's fence is one backtick longer than the longest backtick run
inside it, because a fenced section holds a ` ```sheet ` fence. The generator
computes it rather than hard-coding four. `site/.generated/` is in VitePress's
`srcExclude`, so a fragment is never a page.

### The samples

Samples are page-owned modules under `site/samples/`, typed by one interface:
the layout's name, its `columns`, an optional `functions` list, the `Sample[]`,
the `id` of the documented component, the published names the page lists
(full only), and the `defaults` map above. **A sample may be a small layout of
several components**, and when it is, the layout block shows the **whole small
layout file**. That is what a reader can paste through **New layout** and have
work, and an excerpt of one entry would read a name the excerpt does not
define. The highlight is what keeps the documented entry the subject.

**Pool**, primary: *Pool example*, two components.
- A Card `level`, labeled **Level**, at `value: 3`.
- A Pool `hit_points`, labeled **Hit points**, with `max: "10 + 6 * (level - 1)"`
  and `hasTemp: true`, storing `current: 18`, `temp: 4`.

The max starts at 22, and typing 5 into Level moves it to 34. That keeps the
owner's condition: a formula working, reading a value on the same page. No
function library. One formula reading one card says what it needs to, and
functions belong to the formula reference session.

**Track**, primary: a Track `stress`, labeled **Stress**, `count: 6`,
`sense: "harm"`, at `value: 2`. Two variations (full only):
- **Checkbox.** A Track `inspiration` with `count: 1`, the palette entry, whose
  note stores `yes` or `no`.
- **Several runs.** A Track `spell_slots`, labeled **Spell slots**, with rows
  `L1` (4), `L2` (3) and `L3` (2), and a Computed Card reading
  `spell_slots.L1.left`, so pressing a first-level slot moves the number beside
  it. That is `.left` working.

Placement mirrors a plausible sheet row rather than spanning the page. The
documented card is no wider than half the content column at desktop width, which
the sample's `columns` and `width` set.

### The live example

A `LiveExample` Vue component, written with `defineComponent` and a render
function in a `.ts` file and registered globally in the theme, takes a sample
name. On the server and before hydration it renders the frame holding *"The live
example needs JavaScript."* On mount it does `import('./demo/mount')` and hands
over its element, the sample and VitePress's `isDark`.

That dynamic import is the **client-only chunk**, and everything the plugin
needs comes in with it:

- `import 'obsidian'` first. Under the site's Vite alias this is the stub, and
  importing it installs the DOM helpers. It is spelled out rather than left to
  `pool.ts` reaching `setIcon`, the same rule `vitest.config.ts` states for its
  setup file.
- `src/standalone/theme.css`, then `styles.css`, in the harness's order. Vite
  loads an async chunk's CSS before resolving the import, so nothing draws
  unstyled.
- The sample module and `src/standalone/`.

The example holds the bodies in a `Map` for the page's life. An edit goes
through standalone's write, re-read and redraw, and **writes nothing anywhere**.
No vault exists, nothing persists to storage, and a reload or leaving the page
puts the sample back. Two examples on one page are independent instances.

`closePopover` and `dropDetachedAnchoredPanel` are page-global. A redraw of one
example therefore closes a popover another one has open. That is accepted: one
example is being pressed at a time.

**Following light and dark.** VitePress puts `dark` on `<html>`. The example
watches `isDark` and sets `theme-light` or `theme-dark` on `document.body`,
which is what `src/standalone/theme.css`'s palette blocks key on, unchanged.
Body rather than the frame, because a popover and the anchored panel hang off
`document.body` and need the variables too. VitePress names every variable it
uses `--vp-*`, so Obsidian's names on `body` collide with nothing.

**How `theme.css` is kept off the site's own page.** It needs no rewrite, because
of its own cascade design. Every rule approximating Obsidian sits in
`@layer harness-fallback`, and VitePress's `base.css` is unlayered. An unlayered
rule beats a layered one at any specificity, so VitePress keeps every property
it sets:

- the fallback's `body { font-family; font-size; color; background-color;
  margin }` loses on each property;
- `* { box-sizing: border-box }` duplicates VitePress's own rule (1.6.4
  `base.css`, line 18), so it changes nothing;
- the unlayered harness chrome (`.harness-*`, the settings card, the workspace
  pane, the scoped `mod-cta`) matches no element the site draws.

**One sheet on every page, and the one rule that is not chrome.** VitePress
builds with `cssCodeSplit: false`, so the chunk's CSS is not confined to a page
that shows an example: `theme.css` and `styles.css` land in the site's single
stylesheet and apply to every page. `styles.css` is all `.sheetsmith-*` and
meets nothing else. `theme.css` has one unlayered rule that does: a bare
`a { color; text-decoration; cursor }`, the harness's link color, which would
paint every site link in Obsidian's accent with an underline. The chunk's own
`demo.css` comes after it in the sheet and undoes it, at the same specificity,
everywhere outside an example frame:
`a:where(:not(.sheetsmith-docs-frame a)) { color: inherit; text-decoration: inherit }`.
VitePress's own link rules are more specific and win over both. `docs:shot`
checks the result rather than trusting the order: with an example mounted, a
bare link on `body` has to inherit its parent's color and carry no underline,
and with the override removed that check was seen to fail.

**And the doc typography is kept off the example.** VitePress styles markdown
content through `.vp-doc` descendant rules, which reach into anything rendered
inside a page, the example's cards included. The frame carries `vp-raw`, and
the site's Vite config runs VitePress's `postcssIsolateStyles` with
`includeFiles: [/vp-doc\.css/]`, which rewrites every `vp-doc.css` selector to
skip a `.vp-raw` subtree. Its default covers `base.css` alone, which is not the
sheet that reaches the cards, so the class without the plugin does nothing.

This argument rests on VitePress's base sheet staying unlayered and keeping
`border-box`. That is why the dependency is pinned exactly (below). The frame
sets the theme's font stack and `--background-primary` on itself, so the card
sits on an Obsidian-colored pane rather than the site's page color.

**Where it falls short of Obsidian, and the page says so** in the fixed line
above:
- **Colors** are `theme.css`'s approximation of the default theme, not a
  community theme. `obsidian.generated.css` is Obsidian's own CSS and is never
  published.
- **Fonts.** The frame uses the approximation's system stack. A popover on
  `body` inherits VitePress's Inter.
- **Form fields.** VitePress's unlayered reset of `input`, `button` and `select`
  beats the fallback's control chrome. A control `styles.css` paints itself, at
  (0,2,0) and above under `.sheetsmith-view`, is unaffected, while one that
  relies on the app's own input styling draws borderless. Pool's and Track's
  samples avoid the anchored panel: no `openRows`, no character-owned rows. If
  a shot shows a control that no longer reads as one, the fix is an unlayered
  rule in the site's demo CSS under the frame's class, never in `styles.css`.
- **Platform.** A phone gets the phone controls (next section). A tablet, and
  a narrow desktop window, get the desktop controls.

### On a phone

A phone draws what Obsidian draws on a phone. Obsidian marks a phone with
`is-mobile is-phone` on `body` and sets `Platform.isMobile`. The example stages
the same marks, so a reader holding a phone presses the controls they will meet
in the app.

**On `body`, not on the frame.** Obsidian puts them there. `styles.css`'s
`.is-mobile` rules are ancestor selectors, so they match either way. What
decides it is everything that hangs off `document.body`: a popover, the
anchored panel, and the theme classes already on `body`. Classes on the frame
would leave each of those drawn as desktop beside a phone card. VitePress uses
neither class, and `styles.css`'s three `.is-mobile` rules are all scoped under
`.sheetsmith-*`, so they touch nothing else on the page.

**What counts as a phone.** It is decided once, when the first example on a page
mounts, by `matchMedia('(pointer: coarse)').matches` and
`Math.min(screen.width, screen.height) < 600`. That is a coarse pointer on a
device whose short side is phone-sized. It is read from the screen, not the
viewport, and it is **not re-evaluated on change**. Obsidian's platform is a
fact about the device and does not flip when a phone rotates, and a sheet that
swapped its controls mid-press on rotation would be a behavior the app does not
have. A narrow desktop window is not a phone, because its pointer is fine. A
tablet is not a phone, because its short side is over 600: the app's
`is-tablet` treatment is not staged, which is why the fixed line names tablets.

**`Platform`.** `Platform.isMobile` is set to the same answer, through the alias
onto the stub, before the first draw. The harness does the same, from the body
class. No component reads `Platform` today: the only readers are in
`src/editor/`. But the stub's `Platform` is what the app's would be, and a
component that starts reading it should not draw desktop under a phone's
classes. The stub has no `isPhone`, nothing in `src/` reads one, so none is
added. Adding one to the stub is a stub change for a reader that does not exist
yet.

The classes and the flag are removed when the last example on a page unmounts,
so navigating away leaves `body` as the site found it. The flag lives in a
module and persists until the next mount decides again, which is harmless,
because only an example reads it.

### The stub in a reader's browser

These are what `src/test/obsidian-stub.ts` patches when the demo chunk loads:

- `HTMLElement.prototype`: `createEl`, `createDiv`, `createSpan`, `appendText`,
  `addClass`, `removeClass`, `toggleClass`, `setCssStyles`, `isActiveElement`,
  `show`, `hide`, `toggleVisibility`, `setText`, `empty`, and a `win` getter
  only where none exists.
- `Element.prototype.instanceOf`.
- `DocumentFragment.prototype`: `createEl`, `createDiv`, `createSpan`,
  `appendText`.
- Globals `createEl`, `createDiv`, `createSpan`, `createFragment`.
- Its exported `Platform` object, which is the stub's own and not a global.

None of these names is a platform member, so nothing native is replaced. The
one near-miss is `show`: `HTMLDialogElement.prototype.show` is an own member,
so it shadows the patch on every dialog. Vue never iterates an element's
properties, and the patched members are assignments, so enumerable, which only
a `for…in` over an element could see. VitePress's default theme and its local
search call none of these names. **The risk is low, and the stub loads only
inside the client-only chunk anyway**, so a page without an example, the home
page among them, never sees it until a reader has opened one.

It cannot be uninstalled. After a reader leaves a component page, the patches
stay for the rest of the session, so the acceptance check is made after a demo
has mounted: navigate home and run a search.

### Navigation and the home page

The **top nav** has *Home*, *Components* and a GitHub icon link. The
**sidebar** lists every registered component under four headings: *Values*
(Card, Card set, Pool, Track, Table, Roster), *Text and pictures* (Rich text,
Image, Passport), *Records* (Record set, Stat block) and *Containers* (Group, Tab
set). Pool and Track are links. Every other component is an unlinked line
reading *"Card, coming"*. The names are `componentDisplayName`'s. Local search
is on (`search: { provider: 'local' }`).

**The nav's search box takes its free space.** From 768px, where VitePress
first draws search as a box, the box grows to fill the nav between the title and
the links on the right, with VitePress's key hint pushed to its right end. A
hairline in VitePress's divider color gives it an edge, which its fill alone
barely does in dark. Below 768px VitePress's search icon stays. Site CSS only,
in `page.css`.

The **home page** uses VitePress's `home` layout, with two parts and no live
example:
- **Hero.** The name, *Character sheets for Obsidian*, and the tagline *Design a
  sheet once. Keep every character as a plain note.* Two actions: *Components*
  to Pool, and *GitHub*. Its image is the README's screenshot of a sheet,
  `images/character-sheet-light.png` or `images/character-sheet.png` following
  the site's appearance. They are copied byte for byte into
  `site/public/images/`, which a test holds equal to the originals, so the site
  links nothing in the repository. VitePress sizes a hero image as a logo, in a
  fixed square of up to 320px. The screenshot is there to show the plugin as a
  picture of a whole sheet, not as a sheet to read, which it is not at any size
  a hero allows; the component pages' examples are the readable ones. At a
  logo's size it
  did not even read as a sheet, so `page.css` lets it fill its column: above
  the heading on a narrow screen, and beside it from 960px, where the text takes
  45% of the row.
- **Four feature cards**, VitePress's `features` block, each one sentence and
  one link to something that exists:
  - *Build a layout on a grid*, to Pool's *In the layout*;
  - *Connect cards with formulas*, to the Pool page, *See it on the Pool page*,
    whose example is Level and a max that reads it;
  - *Keep characters as plain notes*, to Pool's *In the character note*;
  - *Play any game system*, to the Track page.
  A test holds every link to an existing page and heading.

The earlier *What it is*, *Install* and *Features* sections are gone. What it is
said nothing the cards do not, and Install and Features are the README's. A
*Try it* section drawing Pool's example was tried on the home page and removed
by the owner: the page is the hero and the cards, and the live examples live on
the component pages. With
the include gone, the README's `<!-- #region install -->` markers went too,
since nothing else read them.

The README keeps a *documentation* link to the site (full only), which lands on
main with the workflow, so the link and the site arrive in the same release.

### The deploy

`.github/workflows/docs.yml`, in `release.yml`'s style.

**Triggers.**
- `release: types: [published]`. The build checks out
  `github.event.release.tag_name`.
- `workflow_dispatch`, with one optional input, `site_ref`. The build resolves
  the latest published release's tag (`gh release view --json tagName -q
  .tagName`, which skips drafts and pre-releases) and checks that tag out. If
  `site_ref` is given, it then replaces only `site/` from that ref (`git fetch`,
  then `git checkout <site_ref> -- site/`).

Not `push` to `main`.

**The rest of the workflow.**
- **Permissions**: `contents: read`, `pages: write`, `id-token: write`.
- **Concurrency**: `group: pages`, no cancel.
- **A `build` job.** `actions/checkout@v6` with `fetch-depth: 0`, so tags and
  `site_ref` are reachable. `actions/setup-node@v6` on Node 24 with the npm
  cache. Then `npm ci`, then `npm run docs:build`, then
  `actions/configure-pages` and `actions/upload-pages-artifact` with
  `path: site/.vitepress/dist`.
- **A `deploy` job** in the `github-pages` environment, running
  `actions/deploy-pages`.
- **Action versions.** The Pages actions take their current major at build
  time, which the builder confirms from each action's README rather than
  copying from here.

**Why this fires when it should.** `release.yml` runs on a tag push and creates
the release with `gh release create … --draft` under `GITHUB_TOKEN`. The owner
then publishes it by hand. Publishing a draft is what GitHub reports as the
`published` activity of the `release` event, and that is the moment the version
becomes installable. So the site changes when the plugin list does, not before.

GitHub does not start a workflow from an event `GITHUB_TOKEN` caused. That is
why the draft's creation never triggers `docs.yml`. It also means that if
publishing ever moves into a workflow under `GITHUB_TOKEN`, this trigger goes
silent. The spec records that here, and a `docs/BACKLOG.md` row records it
beside the release-publishing note.

For a `release` event GitHub runs the workflow file as it stands in the tagged
commit. So the first deploy is the publish of the first release whose tag
contains `docs.yml`, which is 0.13.0.

**The doc-fix path between releases, and what it does not do.** The plain
dispatch rebuilds the latest release exactly. That covers a failed deploy or a
Pages setting changed, but not a prose fix, because the fix is not in the tag.

`site_ref` is the fix path. A correction is committed to the open `release/*`
branch like any other work, through `/land-it`, and the owner dispatches with
`site_ref` set to that branch. Only `site/` comes from it. `src/`, `styles.css`
and the README stay the release's, so the following still describe what is
installable:
- every generated settings table, title line and code block;
- every live example, since `site/generate/` and the demo draw from `src/`.

What can still drift is the hand-written prose that the dispatch brings in. That
is the same risk as any prose edit, held by the same reading. A `site/` that
needs something the tag's `src/` lacks fails the build, so nothing is published.

That is the safe failure: a new page in `site/` whose component, sample or
`src/standalone/` export is not yet in the release cannot publish early by this
route.

**What it costs:**
- **This session's pages are not public until 0.13.0 is published.** The Reddit
  questions the site answers stay unanswered until then.
- **A forgotten publish is a site that does not move.** A release left as a
  draft deploys nothing. The site cannot get ahead of the plugin, only behind
  it, which is the safe direction.
- **A prose fix between releases is a dispatch the owner remembers to make.**
  It does not happen on its own when the fix lands on the version branch.
- **Writing `site_ref` is trusted input.** It can name any ref in the
  repository. Only someone who can dispatch workflows can set it, and those
  people can already push.

Rejected:
- **Building on `push` to `main`**, the earlier draft of this spec. `/release`
  pushes main before the hand publish, so the site described a version the
  plugin list did not offer yet. A doc fix also had no path short of a release.
- **Building from the open `release/*` branch.** It would describe features
  nobody can install.
- **Building on the tag push.** It is the same moment as main, and it is ahead
  of the publish.

**The owner's by-hand steps**, none of which the spec automates:
1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Environments → `github-pages` → Deployment branches and tags.**
   Add a **tag** rule admitting the release tags, for example the pattern `*.*.*`,
   since tags here carry no `v`. A `release` event runs on `refs/tags/<version>`,
   and the default rule Pages creates admits only the default branch, so without
   this the first deploy is refused. Keep `main` admitted, because a dispatch runs
   on the ref it is started from.
3. Optionally, set **Settings → General → About → Website** to the site URL.
4. After publishing the first release that carries this, check that **Actions →
   Deploy documentation site** succeeded and that the URL serves.
5. To fix prose between releases, go to **Actions → Deploy documentation site →
   Run workflow** and set **site_ref** to the version branch holding the fix.

### Keeping the site in step with a release

**What generation already covers.** It covers every settings table, its labels,
kinds, options, defaults where the spec has them, visibility and descriptions,
plus each page's title line and both code blocks. A field added, renamed or
reworded in a component appears on its page at the next build, unprompted. A
sample that goes stale against the schema fails the build's tests rather than
publishing.

**What it does not cover is prose and coverage**, and three checks catch the
parts that can be checked:

1. **Coverage.** Every type `listComponentTypes()` returns has exactly one
   sidebar entry, a page link or a *coming* line. No sidebar entry names an
   unregistered type, and each entry's text is `componentDisplayName`'s. A
   linked entry's page file exists. A component added to the registry fails
   `npm test` until it is placed in the nav.
2. **Samples hold.** Each sample's layout parses and re-serialises byte for
   byte. Each section body reads ok and writes back byte for byte. Each sample
   draws under happy-dom through `src/standalone/` with no configuration error
   mark. The documented formula resolves: `hit_points.max` is 22 on Pool's
   sample.
3. **Published names hold** (full only). Every name a page lists under *Names
   other cards can read* resolves on that page's own sample to the value the
   page states.

**The prose stays a release step** in `/release`, after the gates. It lists the
component files changed since the last tag (`git diff --stat <last tag>..HEAD --
src/components/`) and reads the page of each changed component that has one. It
is a step, not a check, and it says so.

### Gates and dependency

- **`docs:build`** is `node site/generate.mjs && vitepress build site`. Two more
  scripts: `docs:dev`, which runs the generator then `vitepress dev site`, and
  `docs:preview`.
- **`npm run docs:build` joins the gates** beside `npm test`, `npm run lint` and
  `npm run build`: in `docs/WORKFLOW.md` § Gates, and in the gate blocks of
  `.claude/skills/land-it`, `orchestrate` and `release`. Beside it, `/release`
  gains the step that diffs `src/components/` since the last tag against the
  site's pages. `lint.yml` is not changed.
- **That gate is conditional on what it costs.** The land stop reports
  `docs:build`'s wall time, measured cold, meaning `site/.vitepress/cache` and
  `dist` removed first, on the land tree. If it adds more than 30 seconds to a
  land, it becomes a release-only gate. It then stays in `release`'s gate block
  and WORKFLOW names it there, while the land-it and orchestrate blocks keep
  their three gates as they were. The `/release` diff step stays either way.
- **`site/**/*.ts` and `site/.vitepress/**/*.ts` join `tsconfig.json`'s
  `include`.** The second is spelled out, because a `**` include skips
  dot-directories. eslint covers both, and only the site's tests have rules
  switched off. `site/.vitepress/config.ts` builds the alias path from
  `import.meta.dirname` rather than `node:url`, because Obsidian's plugin review
  reports the import whatever `eslint.config.mts` says (its review of 0.13.0).
  `site/*.mjs` joins the ignore list beside `harness/*.mjs`, on the same
  BACKLOG row. So do `site/.vitepress/dist`, `site/.vitepress/cache`,
  `site/.generated` and `site/shots`, which also join `.gitignore`.
- **Dependency.** `vitepress` **1.6.4, pinned exactly**, as `esbuild` is,
  because the scoping argument above reads its `base.css`. It is measured in a
  scratch copy with `npm ci --ignore-scripts`, then `npm install -D
  vitepress@1.6.4`:

  | | Before | After |
  | --- | --- | --- |
  | `node_modules` | 193 MB | 291 MB (+98 MB) |
  | Lockfile packages | 411 | 576 (+165) |
  | `package-lock.json` lines | 6,375 | 8,808 (+2,433) |

  It brings `vite` 5.4.21 and `vue` 3.5.47, beside vitest's own `vite` 8.2.1.
  **`vue` is a devDependency of its own too, pinned exactly to that version.**
  The theme imports it, and Obsidian's plugin review of 0.13.0 reported an
  import `package.json` does not list. The cost is a second version to keep in
  step, so `site/vue-version.test.ts` fails when the pin and the version
  VitePress resolves differ.
  `npm audit` gains two moderate advisories, `esbuild` ≤ 0.24.2 (via Vite 5)
  and `vitepress` (via that `vite`). Both concern the dev server and neither
  reaches the built site.
- **`main.js` is byte-identical.** A production `npm run build` on this tree is
  hashed against the baseline the PM recorded on `release/0.13.0` HEAD. Nothing
  `main.ts` reaches imports `src/standalone/` or `site/`, and the eslint rule
  keeps it that way.

### The land stop's PNGs

`npm run docs:shot` (`site/shot.mjs`, full only) renders, and never builds, as
`harness:shot` does: run `npm run docs:build` first. It serves
`site/.vitepress/dist` under the base path from a dependency-free `node:http`
server on port 0. It launches Chrome through `harness/cdp.mjs`'s `launch`, and
for each page, theme and width it:
- sets the viewport with `Emulation.setDeviceMetricsOverride` (1280 and 390);
- sets `prefers-color-scheme` with `Emulation.setEmulatedMedia`, which VitePress's
  default `auto` appearance follows in a fresh profile;
- waits until `.sheetsmith-view` exists inside the example frame;
- writes a full-page PNG to `site/shots/<page>-<theme>-<width>.png`.

Those 390 shots are a narrow desktop window: a fine pointer, so no phone
classes, which is what a reader resizing a desktop browser sees.

Then come two more shots:
- **The stepper.** On Pool, light, 1280, it presses the Pool's increment button,
  found by its accessible name from `pool.ts`, waits a frame, and writes
  `pool-stepped-light-1280.png`.
- **The phone.** On Pool, light, 390, it turns on
  `Emulation.setTouchEmulationEnabled`, which makes the pointer coarse, and sets
  the screen to 390 × 844 through `setDeviceMetricsOverride`'s `screenWidth`
  and `screenHeight`. It loads the page, then asserts with `checkPlatform` from
  `harness/cdp.mjs` that `body` carries `is-mobile` and `is-phone`, and writes
  `pool-phone-light-390.png`. It deliberately does not use `stagePlatform`,
  which would add the classes itself. The shot exists to prove the example's
  own detection, so a detection that silently failed throws rather than drawing
  a plausible desktop card.

Then the home page, light and dark at 1280 and light at 390, as
`home-<theme>-<width>.png`, and `nav-search-light-1280.png`, the nav bar alone at
1280 to show the search box. That is fourteen PNGs.

Then the checks a picture cannot make, each printed as one `PASS` or `FAIL`
line, with a non-zero exit if any fails:
- **Search after an example mounted.** On Pool, it follows the nav's Home link,
  waits for the home page to draw, opens the local search and types
  *temporary*. A result has to link to `components/pool`. The home page draws
  no example, so it is the Pool page's that installs the stub first.
- **The theme toggle.** Pressing the site's appearance switch flips `dark` on
  `<html>`.
- **Nothing leaves the site.** The page's Resource Timing entries, which survive
  the client-side navigation above, name nothing outside the page's origin.
- **Two edits, in one load.** On a fresh Pool page, it types 5 into Level with
  real input and Enter, and the max has to go from 22 to 34. Then it presses
  Increase Hit points, and the current points have to go from 18 to 19.
- **The edits keep nothing.** `localStorage` and `sessionStorage` hold exactly
  what they held before the edits, and Resource Timing still names nothing
  outside the origin.
- **A reload resets.** It shows Level 3, max 22 and current 18 again.
- **Site links keep the site's color.** With an example mounted, a bare link
  on `body` inherits its parent's color and has no underline (above).

The base path and the page list are read off the build, not restated: the base
from the site data VitePress writes into `index.html`, and the pages from
`dist/components/*.html`.

It imports `launch` and `checkPlatform` from `harness/cdp.mjs` and touches
nothing else of the harness. A `docs/BACKLOG.md` row records that retiring the harness has to move
those two into `cdp/` first. In the smallest version the same script lives in the
scratchpad.

The harness's own shot pass runs twice: `npm run harness && npm run
harness:shot` before the reshape, into a scratch folder, and again after. Every
pair is compared with `cmp`. A file that differs is looked at, not explained
away.

### Copy

All hand-written copy is American English and sentence case, per `AGENTS.md`:
the page prose, the home page, the captions and the generator's own sentences.
A generated settings description is not hand-written. It is the field's
`description` from `configFields`, the editor's words verbatim, so it says
whatever the layout editor says and is changed there, not here. Track's were the
case in point: four of them read as notes to a developer, and every component's
were rewritten for a layout author before 0.13.0 shipped
(`docs/features/config-field-descriptions.md`). Words come from
the layout editor where the editor has one: *Pool*, *Track*, *Checkbox*, *Max
formula*, *Segments*, *Temporary points*. SPEC's internal terms do not appear in it:
the pages say *a row of segments*, not *run*, and *rows*, not *row set*.
"Settings" heads the table because the editor's form is the component's
settings. A component's `label` in a sample follows the starter rule: a label is
user-facing, and an `id` or a row `key` keeps its formula spelling.

An interaction is *select*, per `AGENTS.md`, with one exception. Where a How it
works line describes a physical gesture that select cannot carry, it names the
gesture. Pool's line is the case: *Press* the minus or plus button, then *Hold*
it to repeat, which is a press and a hold rather than a choice. *Drag* and
*Type* are gestures in the same sense. Track's segments are simply chosen, so
its line says *Select*.

## Config fields

None. The site adds no component and no setting. The settings table's mapping
from `ConfigFieldSpec` is in Design.

## Data and file model

Nothing is stored. The site reads no vault and writes nothing. A press changes
the page's copy in memory. Existing character notes and layouts are untouched,
and so is `main.js`. The sample bodies and layouts a page shows are held to
Constraint 3 by test, because a page is the one place a reader copies a spelling
from.

## Acceptance criteria

**Reshape**
- [x] `src/standalone/` holds the reading of sections, the edit round trip, the
      sheet environment and the base draw. `harness/harness.ts` has no function
      named `prepare`, `sheetEnv` or `applyEdit` and calls standalone's instead.
      `Sample` and `theme.css` live in `src/standalone/`, and
      `harness/index.html` and `harness/theme.test.ts` point there.
- [x] Every harness PNG from the shot pass after the reshape is identical by
      `cmp` to the one from before, or the difference is shown at the land stop
      with its cause.
- [x] eslint refuses an import of `src/standalone/` from `src/view/` and refuses
      `obsidian` and `src/test/` in `src/standalone/`. A test drives both through
      eslint, and the rule is present in every `no-restricted-imports` block
      covering `src/`.
- [x] The production `main.js` hash equals the recorded baseline.

**Generation**
- [x] A test asserts that every `configFields` entry of Pool and Track appears
      in its generated table, by label and by key.
- [x] Pool's table reads *"Shown when **Max** is `calculated`."* under **Max
      formula**, and *Default* `calculated` on **Max**.
- [x] Track's **Rows** row lists *Key*, *Name*, *Length*, *Segments* and
      *Sense*. A test holds every row property in Track's samples to that list.
- [x] Track's **Marks per segment** shows default `1`. The `defaults` test
      passes for it and would fail for a key whose spec carries a default.
- [x] `Record<kind, string>` covers the whole `kind` union, so tsc fails on a
      new kind.
- [x] Each layout block is the sample's `serialiseLayout` output with the
      documented entry's lines highlighted. Each note block is built through
      `parse/character.ts`'s writers, and its outer fence is longer than any
      backtick run inside it.

**Samples and the live example**
- [x] Each sample layout parses and re-serialises byte for byte, and every
      section body reads ok and writes back byte for byte.
- [x] Each sample draws under happy-dom through `src/standalone/` with no error
      mark, and Pool's `hit_points.max` resolves to 22.
- [x] On the built site, pressing Pool's increment raises current by one, and
      typing 5 into Level moves the max to 34. Reloading puts both back. No
      request leaves the page for it, and no `localStorage` or
      `sessionStorage` key is written.
- [x] (full only) Pressing a first-level slot on **Spell slots** changes the
      Computed card reading `spell_slots.L1.left`. **What the note holds now**
      shows the edited section after a press.
- [x] (full only) Every name a page lists under *Names other cards can read*
      resolves on its sample to the stated value (test).
- [x] The fixed line under every example states the theme approximation, the
      fonts and fields, and that nothing is saved.
- [x] Switching the site to dark mode redraws an example in the dark palette
      without a reload.
- [x] On a coarse pointer with a screen whose short side is under 600, `body`
      carries `is-mobile` and `is-phone` and `Platform.isMobile` is true before
      the first draw. Neither changes on resize or rotation. On a fine pointer
      at 390 wide, neither class is present. Both classes are gone after
      navigating to a page with no example.

**Navigation, home, site**
- [x] The coverage test passes: every registered type has one sidebar entry,
      with linked pages existing and names equal to `componentDisplayName`.
- [x] The home page shows the hero with the README's screenshot following the
      site's appearance, four feature cards whose links all reach an existing
      page or heading, and no live example. It has no Install or Features
      section, and the README has no region markers.
- [x] From 768px the nav's search box fills the space between the title and
      the right-hand links. Below 768px it is VitePress's icon.
- [x] After a demo has mounted, going home and searching "temporary" finds the
      Pool page. Search and theme toggle both still work.
- [x] `npm run docs:build` passes, and it is listed in WORKFLOW § Gates and in
      the land-it, orchestrate and release gate blocks. `/release` carries the
      step that diffs `src/components/` since the last tag against the site's
      pages.
- [x] The land stop reports `docs:build`'s cold wall time on the land tree. If
      it is over 30 seconds, the land-it and orchestrate gate blocks and
      WORKFLOW's land gates stay as they were, and `docs:build` is a gate in
      `release` alone. If it is 30 seconds or under, it is a gate at all three.
- [x] `docs/PATTERNS.md` §2's tree carries `standalone/` and a `site/` entry.

**Deploy and the land stop**
- [x] `.github/workflows/docs.yml` runs on `release: published`, checking out
      the release's tag, and on `workflow_dispatch`, checking out the latest
      published release's tag and, where `site_ref` is given, `site/` alone from
      that ref. It publishes `site/.vitepress/dist` and has no `push` trigger. It
      has not run, since nothing is pushed. The land stop's report lists the
      owner's five by-hand steps, the tag rule on `github-pages` among them.
- [x] The land stop shows fourteen PNGs:
      - Pool and Track × light and dark × 1280 and 390;
      - the home page, light and dark at 1280 and light at 390;
      - `nav-search-light-1280.png`, the nav bar with its search box;
      - `pool-stepped-light-1280.png`, showing current one higher than
        `pool-light-1280.png`;
      - `pool-phone-light-390.png`, drawn under the example's own phone classes,
        which the script asserted.
- [x] At 1280 the documented card is no wider than half the content column, and
      at 390 nothing in the example overflows its frame horizontally.

## Commit boundaries

As landed. The plan this section first held put the sidebar, the home page and
the pages' tests ahead of the pages they check, so it was re-derived from what
was built, keeping every commit green. No `Co-Authored-By` trailer.

1. `refactor: Draw a sheet's sections outside the app from src/standalone`.
   The read, edit, environment and base draw, `Sample` and `theme.css` moved;
   the harness, its page and its theme test re-pointed; the host scans moved to
   `standalone/draw.ts`; the eslint boundary and its test; `sections.test.ts`;
   `standalone/` in PATTERNS §2 and the `theme.css` path in the docs.
2. `build: Add VitePress for the documentation site`. The pinned
   devDependency, the lockfile, the `docs:build`, `docs:dev` and `docs:preview`
   scripts, `.gitignore`, and the tsconfig and eslint coverage of `site/`.
3. `docs: Generate each component page's settings and code blocks`. The
   samples, `site/generate/`, `site/generate.mjs`, and their tests: kind names,
   `visibleWhen`, per-row properties, defaults, the fence length, the round
   trip and the draw.
4. `docs: Draw a live component on a documentation page`. The `LiveExample`
   component, the demo mount and its test, the theme class following `isDark`,
   the phone detection, the frame CSS and `page.css`, and the host scans
   holding the mount to `drawSheet`.
5. `docs: Add the documentation site's pages and navigation`. The VitePress
   config, the sidebar and its coverage test, the home page and its images,
   the Pool and Track pages, the README's link, and `site/` in PATTERNS §2.
   `docs:build` passes from here.
6. `ci: Publish the documentation site when a release is published`.
   `docs.yml`.
7. `chore: Gate on the documentation build`. The WORKFLOW gates, the skills'
   gate blocks, the `/release` diff step, `site/shot.mjs` and its script, and
   the `docs/BACKLOG.md` rows it raised.
8. `docs: Record the user documentation site`. This spec, SPEC §12, and the
   land stop's three BACKLOG rows.

## Deliberately not doing

- **Any component page beyond Pool and Track, the formula reference, and
  recipes.** These are the next sessions'. The other eleven components are
  *coming* lines.
- **Any change to a component, a formula message or `styles.css`.** If the
  example exposes a look problem, the fix goes in the site's demo CSS.
- **The harness's checks, `shot.mjs` and measure scripts.** Only the move
  touches the harness. Splitting `theme.css`'s harness chrome out of
  `src/standalone/` is not done: the owner moved the file whole, and the chrome
  matches nothing on the site.
- **A `default` on `ConfigFieldSpec` for numbers.** That is a contract change,
  recorded as a BACKLOG row. The page-owned `defaults` map is the stand-in.
- **Reset triggers and their buttons in the examples.** The reset bar is the
  view's, not standalone's. Pages describe resets in prose only.
- **Tablet staging (`is-tablet`), `Platform.isPhone`, community themes, and
  Obsidian's calibrated CSS on the site.** The calibrated CSS is not ours to
  publish, so a phone gets the phone *controls* and not the app's phone input
  chrome.
- **Persistence of any kind**: no storage, no shareable state in the URL.
- **A check that prose matches behavior.** It is a `/release` step, named as a
  step. A test of every code span on a page against config keys was considered
  and dropped: the false positives would train people to ignore it.
- **Brand colors, a custom domain, versioned docs, and i18n.**
- **`lint.yml` and any GitHub setting.** The settings are the owner's by-hand
  steps.
- **The site as a review instrument.** Design review still reads the harness and
  the app, not these pages.

---

# Addendum: seven more component pages

Status: shipped (the design version, approved by the owner on 2026-12-05, landed
after the spec, structural, design and owner reviews). The
Rich text approach is accepted as written: a sample faithful to the fallback,
the sentence under it, and no renderer this session. Moving the stand-in and a
real renderer stay later owner decisions, recorded only in *Rich text has no
renderer here*. The coordinator's three corrections (the heading check in
`list-fields.ts`, the `hideLabel` skip, where the `namePosition` paragraph
sits) are accepted as made.
Board card: add seven component pages on the template the Pool and Track pages
set: Card, Card set, Table, Roster, Rich text, Image and Passport. Record set,
Stat block, Group and Tab set are a later session's, and the getting-started
page, formula reference and recipes a later one still.

Standard route (`docs/WORKFLOW.md` § Routes). The template, the generation, the
live example, the deploy and the Copy rule above all carry over unchanged. This
addendum names only what these seven add or bend. Branch
`feat/user-docs-component-pages`, off `release/0.13.0`.

## Model question

None. Nothing under `src/` changes, so no component, contract, published name
or note is touched, and `main.js` stays byte-identical to `release/0.13.0` HEAD.
Every change is in `site/` and `docs/`.

## Smallest version

Seven pages, each with one example, its two blocks, its prose, its names and its
generated table. Card's dropdown joins its primary example instead of being a
variation. The row-properties change below is cut to Passport's `list` flag
alone, so Table and Roster print no *Each row* line, and their prose names the
column properties the sample writes. There are no scripted interactions beyond
Table's added row. That gives up the generated column list a Table reader needs
most, and three of the four interaction checks.

## The samples

Each sample is page-owned and self-contained, as Pool's is. Where a formula reads
another card, the sample carries that card. Every row and column below was read
and written back byte for byte, and every name resolved to the value stated, in
a scratch run against `src/standalone/` before this was written.

**Card** (`site/samples/card.ts`), primary *Card example*, 6 columns:
- A Card `dexterity`, **Dexterity**, `derived: "floor((value - 10) / 2)"`, at
  `value: 14` with `note: Light armor`, 2 wide. It shows the typed number, the
  derived +2 above it and the note line.
- A Computed card `initiative`, **Initiative**, `derived: "dexterity"`,
  `hideValue` and `hideNote` on, 2 wide. It is the **Computed** palette entry, and
  typing 18 into Dexterity moves both to +4.

Variation **Dropdown**: a Card `training`, **Training**, with `options` `0`
*Untrained*, `1` *Proficient* and `2` *Expertise*, at `value: 1`. Beside it a
Computed card `stealth`, **Stealth**, `derived: "3 + 2 * training"`, reads +5.
Choosing *Expertise* moves it to +7. That is SPEC §5's rule shown rather than
told: the formula reads the option's value, 1, never the word *Proficient*.

Names: `dexterity` 2, `dexterity.value` 14. Defaults map: `key` `value`.

**Card set** (`card-set.ts`), *Card set example*, 8 columns:
- A Card set `abilities`, **Abilities**, with the six entries `STR` … `CHA`, each
  with its full name, and `derived: "floor((value - 10) / 2)"`. It stores
  10, 14, 13, 12, 15 and 8, and is 5 wide.
- A Computed card `armor_class`, **Armor class**, `derived:
  "10 + abilities.DEX"`, `signed` off, 3 wide. It reads 12, and typing 18 into
  DEX moves it to 14.

Names: `abilities.DEX` 2, `abilities.DEX.value` 14, `abilities.STR` 0. The prose
says the bare name is the number in large type and `.value` the stored number
behind it.

**Table** (`table.ts`), *Inventory example*, 8 columns:
- A Table `inventory`, **Inventory**, with `rowHeader: "Item"`, `openRows: true`
  and no declared rows. Its columns are `Qty` (number, `total: true`), `Weight`
  (number), `Load` (computed, `formula: "Qty * Weight"`) and `Carried`
  (toggle). The note holds Rope 1 × 10 carried, Torch 5 × 1 carried, and Tent
  1 × 20 not carried. It is 6 wide and 2 tall, so Carried draws whole and
  nothing scrolls sideways at 1280.
- A Computed card `carried_load`, **Carried load**,
  `sum(inventory, Load, Carried)`, which reads 15. 2 wide, row 1.
- A Computed card `things_carried`, **Things carried**,
  `count(inventory, Carried)`, which reads 2. 2 wide, row 2.

So the one example shows a character's own rows, a computed column, a column
total (Qty 7) and both aggregates. Adding a row with a Qty and a Weight and
marking it carried moves all three. A blank Weight reads as 0
(`typed-value.ts`), so a row with a Qty alone moves the total and leaves Carried
load at 15, and the page says so. The How it works prose answers the launch
thread's question in its first line: **Characters may add rows** is a setting,
and it is on here.

Names: `inventory.Qty` 7, the column's total. The prose says why a character's
row has no name a formula can read, and that `sum()` and `count()` reach those
rows instead. Defaults map: `rowHeader` `Name`.

**Roster** (`roster.ts`), *Roster example*, 6 columns: the case it was built
for. A Roster `abilities`, **Abilities**, with `cardLayout: true`, so there is one
card per stat with its rows hanging off it:
- stats `STR`, `DEX` and `WIS`, storing 16, 14 and 12, with
  `derived: "floor((value - 10) / 2)"` and `signed` on;
- rows Athletics (STR), Acrobatics and Stealth (DEX), and Insight and Perception
  (WIS), each keyed by its lowercase name;
- columns `Prof` (number) and `Bonus` (computed, `"stat + Prof * 2"`,
  `publish: true`).

It is 6 wide and 3 tall. Typing 18 into STR moves STR from +3 to +4 and
Athletics from 5 to 6.

Names: `abilities.STR` 3, `abilities.STR.value` 16, `abilities.athletics` 5.
Defaults map: `rowHeader` `Name`.

**Table's and Roster's `namePosition` gets no default.** Both descriptions
(`table.ts`, `roster.ts`) imply that absence means first, but neither
component's `sample` reads the key, because the note always keeps the name
first. So the defaults test would pass whatever value it was given, and the
table writes *None*.

**Rich text** (`rich-text.ts`), *Rich text example*: a Rich text `backstory`,
**Backstory**, 4 wide and 2 tall, holding two paragraphs, the second opening on
`[[The Lantern Guild]]`, so the link is on screen in the note block at 1280 and
inside the box at 390. Plain paragraphs and one wikilink, for the reason
under *Rich text has no renderer here* below. The prose says the note stores the
markdown as written, with no fence, and that the box is the placement: text
longer than the box scrolls inside it. Names: none.

**Image** (`image.ts`), *Image example*: an Image `portrait`, **Portrait**, 2
wide and 3 tall, whose note holds `![[Portrait.png]]`. The prose says the note
stores an embed, so renaming the file in the vault keeps the sheet working, that
the box is the placement, and that **Fit** decides what the picture does inside
it. Names: none.

**Passport** (`passport.ts`), *Passport example*, 6 columns: a Passport
`character`, **Character**, `hideLabel` on, 6 wide and 2 tall. Its fields are
`class` (**Class**, `list: true`), `species` (**Species**) and `level`
(**Level**). The note holds `![[Portrait.png]]`, then a fence with
`name: Mira Thornwood`, `class: Fighter 1; Wizard 4`, `species: Half-elf` and
`level: 5`. The class draws as two chips, which is a field with several values.

Names: `character.name` *Mira Thornwood*, `character.class`
*Fighter 1; Wizard 4*, `character.species` *Half-elf*, `character.level` 5. The
prose says a text name can be shown but not added to, the same rule as a Card
dropdown whose stored values are words, and that a field whose key the note
cannot hold, or repeats another's, publishes nothing. Defaults map:
`nameKey` `name`.

**The picture.** Image and Passport share one file,
`site/public/images/samples/portrait.svg`. It is an original flat SVG drawn for
the site: a hooded traveler's silhouette against a dusk sky, no text, no real
person and no existing character. It declares `width="300" height="400"` as well
as a `viewBox`, so it has an intrinsic size and is not square, on
`harness/harness.ts`'s own lesson that a sizeless SVG stretches to any box and
hides how **Fit** behaves. The note names `Portrait.png`, the spelling a reader's
vault would hold, and the example's own map turns that name into the site file
(below).

## Where a page departs from the template

1. **Rich text and Image have no *Names other cards can read* table.** They
   publish nothing (SPEC §4.2: no strings in the language). In its place each
   page has one hand-written sentence saying so and why. `draw.test.ts`'s "lists
   names that resolve" stops requiring a non-empty list. Instead a page's list
   is empty **exactly when** its component declares no `scopeValues`.
2. **Image and Passport draw a picture.** `Example` gains an optional
   `pictures` map, from the note's target to a path under `site/public/`.
   `mount.ts` passes standalone's existing `extras` a `resource` that answers
   from that map through VitePress's `withBase`, and null for any other target.
   Same origin, so no request leaves the site. This is site code on a seam
   `src/standalone/draw.ts` already has, not a `src/` change.
3. **Passport's names are text.** `PublishedName.value` widens to
   `number | boolean | string`, and `names.md` writes a string in code.
4. **Card set, Table and Roster are wider than half the content column.** The
   half-width rule was Pool's and Track's. Six abilities or a five-column table
   placed at half width is not a plausible sheet. They take a plausible row
   instead, as the template's placement sentence already allows. Card set is 5
   of 8 columns, where its six cards wrap to two rows of three at 1280 with
   every name whole; at 6 wide they wrapped four and two and clipped
   *Constitution* and *Intelligence*.
5. **The defaults test skips a page whose map is empty.** It throws today when a
   component has no `sample`, before it reads the map, and Image declares none
   (on purpose, `image.ts` header). Image's map is empty, so the check has
   nothing to hold.
6. **The sidebar test's coming-line example** moves from *Card, coming* to
   *Record set, coming*, since Card becomes a link.
7. **A sample with `hideLabel` on draws no label text.** Passport's does, so
   `draw.test.ts`'s "draws every component with no error mark" skips the
   `textContent` check on the label for any sample whose config has `hideLabel`
   on. It checks the component's own text instead: Passport's name,
   *Mira Thornwood*, has to be drawn. The skip is chosen over checking the
   accessible name because whether a hidden label still names the component to
   assistive tech is the component's rule, and it differs between components.
   Image's announces it and Passport's face names itself. That is a component
   test's business, not the site's.

**Table is the first sample with character-owned rows**, which the Pool and Track
samples avoided (Design, *Form fields*). Its **Add row** draft draws a name
input, and a character's row opens the anchored panel. If a shot shows a field
that no longer reads as one, the fix is an unlayered rule in `demo.css` under the
frame's class, never `styles.css`, as already written above.

**A wide example on a phone.** If Card set, Table or Roster overflows its frame
at 390, the frame scrolls sideways (site CSS). The land stop says which pages
needed it.

### Every list field's row properties

The settings table prints *Each row:* only from `entryColumns` and from
`EXTRA_ROW_PROPERTIES['track-rows']`. So it says nothing about a Table's or a
Roster's rows and columns, the fields a Table reader needs most, and nothing
about Passport's per-entry `list` checkbox. The "names every property the samples
write on a row" test passes today only because it skips any field whose list is
empty, and these samples write `label`, `stat`, `key`, `type`, `formula`,
`total`, `publish` and `list`.

`rowProperties` grows, in `site/generate/settings-table.ts` only:
- A field's `entryFlag` or `rowFlag` adds `{ key, heading: label }`, giving
  Passport's **Several values** (`list`) and Roster's **Divider after**
  (`dividerAfter`).
- `rows` gets the rows editor's headings: **Row name** (`label`), then **Stat**
  (`stat`) only where the field declares `statsField`, then **Publishes as**
  (`key`).
- `columns` gets the columns editor's grid: **Key** (`key`), the field's
  `columnOptions.heading` or **Heading** (`name`), and **Holds** (`type`). Then
  come the detail line's **Formula** (`formula`), **Show a total** (`total`),
  **Publish per row** (`publish`) and **Hide heading** (`hideHeading`), in the
  editor's order, each flag unless `columnOptions` refuses it. Roster refuses
  `total`.
- For `columns` the line reads *Each column:*.

The test that holds Track's three headings to `src/editor/list-fields.ts` widens
to the headings the editor hard-codes: **Row name**, **Stat**, **Publishes as**,
**Key**, **Heading**, **Holds**, **Formula**, **Show a total**, **Publish per
row** and **Hide heading**, in that order, which a second test reads off the
calls that draw them. Each must appear there as a string literal, and the scan
accepts the `?? 'Heading'` fallback form (`list-fields.ts`, around line 1223) as
well as a `createSpan`, `labelled` or `checkField` argument. Headings the
generator reads off the field spec are exempt, as `entryColumns` already is: an
`entryFlag` or `rowFlag` label (**Several values**, **Divider after**) and a
`columnOptions.heading`. They cannot drift from the editor, because the editor
reads the same spec. A type-specific setting such as **Level names** is not
listed, and the column description already says a type adds its own. The
existing test then covers the new samples with no change.

### Rich text has no renderer here

**`src/standalone/` has no markdown renderer.** The site passes no
`renderMarkdown`, so Rich text draws its own fallback, `paintParagraphs` in
`rich-text.ts`: paragraphs, with wikilinks as links, and **no other markdown**.
`*italic*` keeps its asterisks, and a list is drawn as its source lines. The
harness's stand-in (`harness/stand-in-markdown.ts`) is not in standalone and
does not stand alone either. It installs over the stub's `MarkdownRenderer` and
runs through `view/markdown-pass.ts` with a fake app, and even then it draws only
lists and emphasis.

No renderer is designed here. The page does this instead:
- The live example draws the fallback, with a sample written in what the
  fallback draws faithfully: paragraphs and one wikilink. Nothing on screen is
  wrong; it is a subset of what the app draws.
- Under the example the page says plainly that Obsidian renders the block's
  markdown (headings, lists, emphasis, embeds), and that this example shows
  paragraphs and links only. The note block shows the markdown as stored.
- A wikilink press is already harmless: `followLink` calls `preventDefault`
  whether or not a link context exists, so it navigates nowhere.

Two later options are the owner's call, not this session's. One is to move the
stand-in into `src/standalone/`, which does not reach `main.js`. The other is a
real renderer for the site. Either is its own spec.

## Description audit

Every `configFields` label and description these seven pages publish was read
as a layout author meets it on a page with no editor around it. Labels all read
well. These descriptions do not:

| Component, field | What reads as a developer note |
| --- | --- |
| Card, Card set: **Effective value** | `value + mod.self` as the example, and "the small value pill" |
| Roster: **Stat value after modifiers** | `value + mod.self`, and a sentence explaining why the field reverts on focus |
| Roster: **Stat reading** | Cites `mod(value)`, which is not a built-in (`floor`, `ceil`, `round`, `abs`, `min`, `max`). It fails on a layout with no `mod` function |
| Table: **Rows**, **Columns**; Table, Roster: **Row groups** | "published value", "published per row", "named expressions": *publish* is SPEC's word |
| Table: **Characters may add rows** | "aggregate over the rows", where a reader needs `sum()` or `count()` |
| Roster: **Columns** | "Text, modifier and target columns are not offered". No column type is called *target* |
| Image, Passport: **Fit** | Names *Fitted*, *Cropped*, *Stretched*. The editor's menu, and the page's Type column, show `contain`, `cover`, `stretch` |
| Card: **Key**; Passport: **Name key** | "the component id above", which is above in the editor but not on a page. Passport's also gives an implementation reason ("two controls cannot write one entry") |

None is reworded here (Copy rule). The `docs/BACKLOG.md` row that holds Track's
four is joined by four more rows, five in all, split so each stays under
`src/backlog.test.ts`'s 600-character ceiling: Roster's **Stat reading** on a row
of its own, marked wrong rather than unclear, since an author following it on a
layout with no `mod` function gets a failing card; then Effective value; then
Table's and Roster's *publish* wording; then Fit, Key and Name key. Those edits
are made on this branch, and they land with the addendum. Each stays due before
0.13.0 ships, since these pages go public with 0.13.0. Rich text's and the rest of Card's, Card set's and Passport's
descriptions read to a layout author already.

## The owner's corrections at the land stop

The owner checked every page's prose against `src/` claim by claim. The fixes
are in the pages; three reach past them:
- **The caption under every example** now reads *"Drawn by the plugin's own
  code, in an approximation of Obsidian's default theme rather than yours, and
  only light or dark follows this site. Text fields are drawn without the app's
  own field styling, and a tablet gets the desktop controls. Nothing you change
  here is saved."* The earlier wording, quoted in the template above, said
  colors and fonts follow the site. The frame sets the approximation's own font
  stack (`example.css`, as `theme.css` does), and in the built site a card's
  field computes no border and a transparent background, the site's reset of
  inputs, which is what the text-fields sentence states.
- **Pool's and Track's pages** are corrected too: a pool with no max has no
  ceiling and no fill bar and still steps down, a harm run deepens through the
  accent from about half to full rather than turning a warning color, and a drag past either end holds
  there while leaving the row vertically cancels.
- **Left as they are, on the owner's call:** Armor class filling both rows
  beside Card set, and Passport's wrapped names cell.

## SPEC and code disagreements

The code is what ships. Each of these is for `/land-it` or the owner, not this
build:
1. **Roster's §4.2 *Config* line omits `cardLayout` and `hideColumnHeadings`.**
   Both ship as settings, and `cardLayout` is the shape this page leads with.
2. **Roster's Columns description names a *target* column.** §4.2 says the set is
   Table's minus `text` and `modifier`, and the code offers no type of that name.
3. **Roster's Stat reading description cites `mod(value)`.** No built-in has that
   name, and §5's built-ins do not include it.
4. **The Fit description and the editor disagree on the option words.** The
   description uses *Fitted*, *Cropped* and *Stretched*. SPEC and the editor's
   menu use `contain`, `cover` and `stretch`.
5. **Table's §4.2 *Config* line gives a row as "a `label` plus optional
   `values`".** The code and the field description also carry a row `key`, the
   name a formula reads the row by, and `short`.

## Acceptance criteria

- [x] The sidebar links Card, Card set, Table, Roster, Rich text, Image and
      Passport. Record set, Stat block, Group and Tab set stay *coming* lines.
      The coverage test, `site/.vitepress/sidebar.test.ts`, passes.
- [x] `draw.test.ts` checks a sample's label text only where `hideLabel` is
      off, and checks Passport's drawn name, *Mira Thornwood*, instead.
- [x] `site/samples/samples.test.ts` round-trips every new sample's layout and
      section bodies byte for byte. `site/samples/draw.test.ts` draws each with
      no error mark and resolves every listed name to its stated value, text
      included.
- [x] `draw.test.ts` holds four moves, each on its sample. Training set to 2
      moves `stealth` from 5 to 7. DEX set to 18 moves `armor_class` from 12 to
      14. A carried row added with a Qty of 2 and a Weight of 3 moves
      `inventory.Qty` from 7 to 9, `carried_load` from 15 to 21 and
      `things_carried` from 2 to 3, and one with a Qty and no Weight leaves
      `carried_load` at 15. STR set to 18 moves `abilities.athletics` from 5
      to 6.
- [x] `draw.test.ts` reads every name the documented component publishes off
      its own `scopeValues`, with `.value` and `.left` where an entry carries
      them, and fails on one that is neither in the page's table nor in
      `UNLISTED`, the test's commented list of names left out on purpose. It
      failed on `character.species` before Passport's table listed it.
- [x] Rich text's and Image's published lists are empty, and the test ties
      that to the component declaring no `scopeValues`.
- [x] `site/generate/settings-table.test.ts` lists every field of all nine pages
      by label and key. Table's **Columns** reads *Each column:* with Key,
      Heading, Holds, Formula, Show a total, Publish per row and Hide heading,
      in the editor's order, which a test reads off `list-fields.ts`.
      Roster's has no Show a total. Passport's **Fields** ends with **Several
      values** (`list`). Every heading is a literal in `list-fields.ts`, and
      every row property the samples write is named.
- [x] The defaults maps hold: Card `key` `value`, Table and Roster `rowHeader`
      `Name`, Passport `nameKey` `name`. Image's empty map no longer throws.
- [x] Image and Passport draw `portrait.svg` from the site's own origin.
      `mount.test.ts` holds `resource` to answering a mapped target and null
      otherwise. A test holds every embed target in a sample to its example's
      `pictures`, and every mapped file to existing under `site/public/`.
- [x] Rich text's page says the example shows paragraphs and links only and
      that Obsidian renders the block's markdown. Rich text's and Image's pages
      carry one sentence under Settings saying they have appearance settings
      only.
- [x] `npm run docs:shot` passes and writes, per new page, the four shots the
      page loop already makes, plus `card-chosen-light-1280.png`,
      `card-set-changed-light-1280.png`, `table-added-light-1280.png` and
      `roster-changed-light-1280.png`. Each of those four also prints a `PASS`
      line for the number moving: Stealth +5 to +7, Armor class 12 to 14, the
      Qty total, Carried load and Things carried from 7, 15, 2 to 9, 21, 3,
      Athletics 5 to 6. Rich text, Image and Passport have no
      scripted interaction. Their edits write text that moves nothing else, so a
      before and after would prove nothing `draw.test.ts` does not.
- [x] *Nothing leaves the site* also runs on the Image and Passport pages.
- [x] The land stop shows each new page light at 1280, dark at 1280 and light at
      390, plus the four interaction shots. At 390 no example overflows its frame
      unless the frame scrolls, and the land stop names which pages needed that.
- [x] Gates: `npm test`, `npm run lint`, `npm run build` and
      `npm run docs:build`. The production `main.js` hash equals
      `release/0.13.0` HEAD's, and `git diff release/0.13.0 -- src/` is empty.
- [x] The `docs/BACKLOG.md` description rows, Track's and the four beside it,
      together name every row of the audit table, each under the 600-character
      ceiling, with Roster's **Stat reading** marked wrong. Beside them: Pool's
      Max description, Table's em dash, `theme.css`'s light-only tag colors,
      Roster's heading rank, and the site's lost Qty.
- [x] `docs/PATTERNS.md` §10 says its data-only exception reaches
      `site/samples/*.ts`.

## Commit boundaries

A plan for `/land-it`. No `Co-Authored-By` trailer.

1. `docs: Generate the row properties of every list field`. `rowProperties` with
   flags, rows and columns, *Each column:*, and the widened heading test.
2. `docs: Draw a sample's pictures from the site's own files`. `Example.pictures`,
   `resource` in `mount.ts`, `portrait.svg`, text published values, the empty
   names rule, the defaults test's skip, the `hideLabel` skip in the draw
   test, and their tests.
3. `docs: Add the Card, Card set, Table and Roster pages`. Their samples, pages,
   `PAGES` and sidebar entries, the sidebar test's example line, and the three
   moves in `draw.test.ts`.
4. `docs: Add the Rich text, Image and Passport pages`. The same for these
   three, the dark tag colors in `demo.css`, the published-names coverage test
   with `UNLISTED`, the PATTERNS §10 line, and the owner's prose corrections to
   the Pool and Track pages and the example caption.
5. `chore: Check the new pages' interactions in the documentation shots`.
   `site/shot.mjs`: the four interactions and *Nothing leaves the site* on
   Image and Passport.
6. `docs: Record the seven component pages`. This addendum, the four BACKLOG
   description rows beside Track's, and the five rows the land stop raised.

## Deliberately not doing

- **Record set, Stat block, Group, Tab set, the getting-started page, the formula
  reference and recipes.** These are later sessions'.
- **Rewording any description in `src/components/`.** That is the BACKLOG row.
- **Fixing the SPEC disagreements above.** They are listed for the owner.
- **A markdown renderer for the site**, or moving the harness's stand-in.
- **A Table variation with declared, keyed rows.** Roster's example shows keyed
  rows publishing, and Table's openness is the question the page answers.
- **An Image variation per Fit value.** The table describes them, and a picture
  per value is a review instrument, not a page.

---

# Addendum: the last four component pages

Status: shipped (the design version, approved by the owner on 2026-12-05 with
the amendments folded in: the rest-button sentence on the Record set page, and
two BACKLOG rows, one on modifiers aimed at a card that does not read
`mod.self` and one on folding the posture maps into `src/standalone/`; landed
after the structural, design and claim-check reviews, with the owner's
land-stop corrections recorded below in point 2, point 8, the `prof` card and
the truncation row)
Board card: add the last four component pages on the template the nine existing
pages share: Record set, Stat block, Group and Tab set. After this the sidebar
has no "coming" component. The getting-started page, formula reference and
recipes are the next session's.

Standard route (`docs/WORKFLOW.md` § Routes). The template, the generation, the
live example, the deploy, the Copy rule and the first addendum's changes all
carry over. This addendum names only what these four add or bend. Branch
`feat/user-docs-record-and-container-pages`, off `release/0.13.0`.

## Model question

None. Nothing under `src/` changes: `git diff release/0.13.0 -- src/` is empty
and `main.js` stays byte-identical to `release/0.13.0` HEAD. Every change is in
`site/` and `docs/`.

## Smallest version

Four pages, each with one example, its two blocks, its prose, its names (or the
sentence saying there are none) and its generated table. No posture in the live
example, so opening a record and then editing it closes the record. No
generated field properties, so the Record set table says nothing about
**Maximum from**, **Inside the opened record** or **Shown when**, the three
things its page leads with. No scripted interactions. It gives up the one
gesture a Record set exists for, and the proof that a tab switch moves nothing.

## The samples

Page-owned and self-contained. Every body below was read and written back byte
for byte, every layout parsed and serialised identically, and every name and
worked result resolved as stated, in a scratch run against `src/standalone/`
(`readSections`, `applyEdit`, `sheetEnv`, and `planTrigger` for the resets)
before this was written, and each was drawn at 688 and 310 pixels in both themes.
No record body copies rules text: each is one or two sentences written for this
page.

**Record set** (`site/samples/record-set.ts`), *Record set example*, 8 columns,
`triggers: ["Short rest", "Long rest"]`:
- A Record set `features`, **Features**, `recordName: "Feature"`,
  `groupBy: "Origin"`, 5 wide and 5 tall. Its fields, in order:
  `Timing` (text, on the summary line); `Uses` (number,
  `maxSource: "record"`, `visibleWhen: "Recharge != 0"`); `Recharge` (level,
  `input: "select"`, levels *None*, *Short rest*, *Long rest*,
  `placement: "body"`); `Origin` (text, `placement: "body"`, the group key).
  Two resets, keys in the parser's order (`trigger`, `column`, `where`,
  `action`): Short rest fills `Uses` where `Recharge == 1`, Long rest where
  `Recharge != 0`.
- The note holds three records: *Steady Breath* (`Timing: Bonus action`,
  `Uses: 0 / 1`, `Recharge: 1`, `Origin: Training`), *Rallying Call*
  (`Action`, `Uses: 2 / prof`, `Recharge: 2`, `Training`) and *Night Eyes*
  (`Always`, `Recharge: 0`, `Heritage`, and no `Uses` entry). Each fence is
  followed by one sentence of body.
- A Card `prof`, **Proficiency bonus**, `value: 3`, `hideNote` on, 3 wide, so it
  matches Ready to use in height.
- A Computed card `ready`, **Ready to use**, `count(features, Uses > 0)`, which
  reads 1. 3 wide, row 2.

So one example shows two groups (*Heritage* 1, *Training* 2), a text field that
is the group key and one that is not, a per-record ceiling typed (`/ 1`) and one
that is a formula (`/ prof`, drawn `/ 3`), a field hidden by a condition (Night
Eyes draws no Uses), two fields only inside the opened record, and `count()`.
Verified: setting Steady Breath's Uses to 1 moves Ready to use from 1 to 2.
Short rest reaches 1 of 3 records and writes Steady Breath `1 / 1`. Long rest
reaches 2 of 3 and writes Steady Breath `1 / 1` and Rallying Call `3 / prof`.
`features` and `features.Uses` do not resolve. Names: none. Defaults map:
`recordName` `Record`.

**Stat block** (`stat-block.ts`), *Stat block example*, 8 columns: **Wild
shape**, not a familiar, because only a block with **One at a time by** has a
picker, a form in play, a tint and `<id>.active`, and the brief asks for all
four. A familiar is one sentence in the prose: leave **One at a time by** blank
and every record is listed and applies.
- A Stat block `wild_shape`, **Wild shape**, `recordName: "Form"`, 6 wide and 6
  tall at column 1. Fields `Active` (toggle), `HP` (number,
  `maxSource: "record"`) and `Modifiers` (modifier). `exclusive: "Active"`,
  `uses: 2`, `spendOnPick: true`, `tint: "green"`. Zones: `vitals`, `changes`,
  a table zone `attacks` (**Attacks**, columns `Attack` and `Bonus` number) and
  a text zone `traits` (**Traits**).
- The note's preamble fence holds `uses: 1`. Then *Wolf* (`Active: yes`,
  `HP: 11 / 11`, `Modifiers: armor_class = 13; speed = 40`, an Attacks row
  *Bite* 4, Traits *Keen nose. Runs with the pack.*) and *Hawk* (`Active: no`,
  `HP: 4 / 4`, `armor_class = 12; speed = 10`, *Talons* 5, *Sharp eyes. Flies
  high above the trees.*).
- Cards `armor_class`, **Armor class**, `value: 11`, and `speed`, **Speed**,
  `value: 30`, each `derived: "value + mod.self"`, `signed: false`, 2 wide at
  column 7, rows 1 and 2. Placed right of the block so at 390 the block stacks
  first and the cards it changes follow it.

At rest the Wolf is in play: Armor class and Speed read 13 and 40, tinted green
with a *Wolf* tag, while their pills keep 11 and 30. Choosing *Hawk* in the
picker gives 12 and 10, spends the last use (1 to 0), and leaves 11 and 30 in
the note. Choosing *None* gives 11 and 30 and `wild_shape.active` false. The
`mod.self` is the claim the page has to make plainly: without it both cards drew
*"does not take modifiers"*, which the scratch run showed. The page says that a
card a form changes needs `derived: "value + mod.self"`, and the sample shows it.
That an author learns this only from the card's own line is a new
`docs/BACKLOG.md` plugin row (Acceptance criteria), not this branch's to fix.

Names: `wild_shape.active` *true*, `wild_shape.uses` 1. `UNLISTED`:
`wild_shape.active.value`, the same reading. Defaults map: `recordName`
`Record`.

**Group** (`group.ts`), *Group example*, 8 columns: a Group `defenses`,
**Defenses**, 6 wide and 1 tall, holding a Card `armor_class` (**Armor class**,
`value: 15`, 2 wide) and a Pool `hit_points` (**Hit points**, `max: "22"`,
`current: 18`, 4 wide). Beside it a Computed card `touch`, **Touch defense**,
`armor_class - 4`, reads 11. The note holds `## Armor class` and
`## Hit points` and no section for the group. `defenses.armor_class` does not
resolve. Names: none.

**Tab set** (`tab-set.ts`), *Tab set example*, 8 columns: a Tab set `pages`,
**Pages**, 8 wide and 2 tall, with two tabs. **Combat** is a Group (a region)
holding Armor class (`value: 15`, 2 wide), Hit points (`max: "22"`,
`current: 18`, 4 wide) and Speed (`value: 30`, 2 wide). **Notes** is one Rich
text (a single card): *Owes the ferryman two silver.*, then *Meet [[Old Tomas]]
at the mill before the new moon.* Pressing **Notes** leaves the tab set's height
unchanged (219px both, measured) and the note text unchanged. `hit_points`
resolves to 18 whichever tab is open. Names: none.

## Where a page departs from the template

1. **The live example holds the reader's place.** `mount.ts` passes no posture
   today, so every redraw starts over: opening Steady Breath and committing a
   Uses closes the record (measured: `false,true,false` to `false,false,false`).
   It would also put a Tab set back on its first tab and a Stat block back on
   **In play**. `mountExample` gains three maps for the page's life, one per
   member pair the harness already passes: `activeTab` with `onActivateTab`,
   `openRecords` with `onToggleRecord`, and `collapsedGroups` with
   `onToggleGroup`, keyed by component id, merged into `extras` beside
   `resource`. With them the record stays open (`false,true,false` both
   sides). Nothing is stored, and a reload starts over. This duplicates the
   harness's own maps, accepted as a site copy for now. A new `docs/BACKLOG.md`
   row asks for the two copies to be folded into one in `src/standalone/` when
   the harness's checks are retired.
2. **Record set, Group and Tab set have no names table.** Each has one
   hand-written sentence instead, as Rich text and Image do. Record set's gives
   the reason in the code's own words (`record-set.ts`, its header's "It
   publishes no names at all"): the records are the character's, so the layout
   cannot know which ones a note holds. It then says `count()` and `sum()` reach
   the records instead, as Ready to use does. Group's and Tab set's say a
   component inside publishes the name it would publish at the top level: on
   Group's page as Touch defense reading `armor_class` shows, and on Tab set's
   as `hit_points`, not `pages.hit_points`, since Touch defense is Group's
   sample. The owner accepted both wordings at the land stop.
3. **`Example` gains optional `triggers`**, which `layoutOf` copies into the
   layout, so the layout block prints the two Record set resets it binds. There
   is no reset button in the example: the trigger bar is drawn by the sheet
   view, not by `src/standalone/`, and a bar drawn by the site would not be the
   plugin's own code. The prose says what each rest reaches, and `draw.test.ts`
   holds it through `planTrigger`. The Record set page's How it works says in
   one sentence that in Obsidian the rest buttons sit at the top of the note,
   and that this page does not draw them.
4. **A Record set's and a Stat block's fields get their own properties line.**
   In `site/generate/settings-table.ts` only:
   - The line opens *Each field:* where `columnOptions.unit` is `field`, and
     *Each column:* elsewhere.
   - **Formula** (`formula`) is listed only where `columnOptions.types` offers
     `computed`, so Stat block's line drops it.
   - Three are added from `columnOptions`, in the editor's order: **Maximum
     from** (`maxSource`) where `holderMax`, **Inside the opened record**
     (`placement`) where `placement`, and **Shown when** (`visibleWhen`) where
     `visibleWhen`. The heading test holds **Maximum from** and **Shown when**
     to `list-fields.ts` literals. **Inside the opened record** is built there
     from `columnOptions.holder`, so it is exempt on the same terms as
     `columnOptions.heading`.
   - A type's own settings stay unlisted, as the first addendum decided. The
     "names every property the samples write" test gains a commented
     `TYPE_SETTINGS` exemption holding `levels` and `input`, the two Recharge
     writes.
   - Zones get no line. Their editor is not `list-fields.ts`, and the Zones
     description already names the three types.
5. **No *coming* line is left.** `componentSidebar` takes its groups as an
   argument, defaulting to `COMPONENT_GROUPS`. The sidebar test checks the
   coming branch on a synthetic entry, and checks that every real entry is now a
   link.
6. **Wide placements.** Record set 5 of 8, Stat block 6 of 8, Group 6 of 8 and
   Tab set 8 of 8, on the first addendum's plausible-row rule. At 390 each
   stacks into one column. Touch defense fills the group's row height beside it,
   as Armor class did beside Card set.
7. **Two blocks draw without a markdown renderer.** The Stat block's Traits and
   the Tab set's Notes are written in what the fallback draws, plain sentences
   and one wikilink. The Rich text page's sentence about this already covers it,
   and the Stat block page says text zones render as markdown in Obsidian.
8. **Group's and Tab set's pages carry one sentence above the settings table**,
   saying each has no settings beyond how it looks, as Rich text's and Image's
   do. Kept by the owner at the land stop.

## Description audit

Labels and descriptions these four pages publish, read as a layout author meets
them on a page with no editor around them. Group's and Tab set's one field each,
and Record set's **Group by** and **Field names over the list**, read well.
These do not. None is wrong.

| Component, field | What reads as a developer note |
| --- | --- |
| Record set: **Record name** | "the accessible name of a record's name field", "the filler the layout editor previews with" |
| Record set: **Fields** | Over 1,300 characters, and it gives "Tick 'Inside the opened record'" twice with two different reasons |
| Stat block: **One at a time by** | "as a companion block, read until Edit is pressed". *Companion block* is SPEC's term |
| Stat block: **Uses** | "drawn as dots": the counter draws rings, and numerals past six |
| Stat block: **Brief zone** | "each form's brief", a word nothing on the page or in the editor defines |

Stat block's **Hide label** beside Record set's **Hide the heading** is not a
developer note: the catalog spells that label three ways (**Hide label**,
**Hide the label**, **Hide the heading**), and that is a pass of its own.

None is reworded here (Copy rule). Each is added to the existing
`docs/BACKLOG.md` description rows where the 600-character ceiling allows, and
otherwise to a new row beside them in the same shape, due before 0.13.0 ships.

## SPEC and code disagreements

1. **Stat block's Uses description says the counter is drawn as dots.** SPEC
   §4.2 says *uses rings*, and `drawUses` draws up to six `level-ring` marks
   (`MAX_RINGS`), then numerals.

Nothing else on these four pages contradicts SPEC §2, §3.1 or §4.2. The scratch
run checked the parser refusing a container three deep, with the sentence
"a container may hold containers only one level deep".

## Acceptance criteria

- [x] The sidebar links all thirteen components and draws no *coming* line.
      `sidebar.test.ts` checks the coming branch on a synthetic entry.
- [x] `samples.test.ts` round-trips the four new samples' layouts, `triggers`
      included, and every section body byte for byte.
- [x] `draw.test.ts` draws each with no error mark and holds these results:
      Ready to use 1, and 2 after Steady Breath's Uses is set to 1. Short rest
      reaches 1 of 3 records and Long rest 2 of 3, through `planTrigger`, Long
      rest writing Rallying Call `3 / prof`. `features` does not resolve.
      `armor_class` and `speed` 13 and 40, then 12 and 10 and
      `wild_shape.uses` 0 after the switch to Hawk, then 11 and 30 and
      `wild_shape.active` false with none. `touch` 11, and
      `defenses.armor_class` does not resolve.
- [x] Stat block's names resolve (`wild_shape.active` true, `wild_shape.uses`
      1) and the coverage test passes with `wild_shape.active.value` in
      `UNLISTED`. Record set's, Group's and Tab set's lists are empty, tied to no
      `scopeValues`.
- [x] `mount.test.ts`: after a record is opened and an edit committed, the
      record is still open; after a tab is chosen and a redraw runs, that tab is
      still active.
- [x] `settings-table.test.ts`: Record set's **Fields** reads *Each field:*
      with **Maximum from**, **Inside the opened record** and **Shown when**.
      Stat block's has **Maximum from** and no **Formula**. Table's and Roster's
      lines are unchanged. The defaults maps hold `recordName` `Record` for
      Record set and Stat block.
- [x] `npm run docs:shot` writes each new page light 1280, dark 1280 and light
      390, plus three interaction shots, each with `PASS` lines:
      `record-set-opened-light-1280.png` (Steady Breath opened, Uses set to 1,
      Ready to use 1 to 2, the record still open);
      `stat-block-switched-light-1280.png` (Hawk chosen: Armor class 13 to 12,
      Speed 40 to 10, the tags read *Hawk*, uses 1 to 0);
      `tab-set-switched-light-1280.png` (Notes shown, Combat's panel `inert`,
      the tab set's height unchanged, the note text unchanged). Group has no
      scripted interaction: its children's gestures are their own pages'.
- [x] *Nothing leaves the site* passes on all four pages.
- [x] **The claim check**, after the reviews and before the land stop: every
      hand-written sentence on the four pages checked against `src/` (gestures,
      what the note stores and its exact format, defaults, published names and
      values, every worked result), as a list of page:line, verdict and the
      source line that shows it. Everything it finds is fixed before the land
      stop, which shows the list.
- [x] Gates: `npm test`, `npm run lint`, `npm run build`, `npm run docs:build`.
      The production `main.js` hash equals `release/0.13.0` HEAD's, and
      `git diff release/0.13.0 -- src/` is empty.
- [x] The BACKLOG description rows name all five audit entries, each under the
      ceiling.
- [x] Two new `docs/BACKLOG.md` rows, each under the ceiling. **A modifier aimed
      at a card that does not read `mod.self` changes nothing**: a Stat block
      form, or any modifier, aimed at such a card leaves the sheet as it was,
      and the author learns why only from the card's *"does not take
      modifiers"* line. The layout editor could say so where the form's change
      is written. Owner decision later. **The live example's posture maps
      duplicate the harness's**: fold the two copies into one in
      `src/standalone/` when the harness's checks are retired.
- [x] The Record set page says in one sentence that the rest buttons sit at the
      top of the note in Obsidian and are not drawn on the page.
- [x] A `docs/BACKLOG.md` row, under the ceiling, in § UI: the Stat block's form
      picker and the Record set's level select truncate their chosen name at
      narrow widths ("Ha…", "Short r…"). Component drawing in `src/`, an owner
      decision later.

## Commit boundaries

A plan for `/land-it`. No `Co-Authored-By` trailer.

1. `docs: Hold the reader's place in a live example`. The posture maps in
   `mount.ts` and their test.
2. `docs: Generate a record's field properties`. *Each field:*, the three
   added properties, **Formula** gated on `computed`, `TYPE_SETTINGS`, and the
   widened heading test.
3. `docs: Add the Record set and Stat block pages`. Their samples and pages,
   `Example.triggers` in `layoutOf`, `PAGES`, sidebar entries, the draw-test
   results and the `UNLISTED` line.
4. `docs: Add the Group and Tab set pages`. The same for these two, and the
   sidebar's synthetic coming-line test.
5. `chore: Check the last pages' interactions in the documentation shots`.
   `site/shot.mjs`: the three interactions and *Nothing leaves the site* on the
   four pages.
6. `docs: Record the last four component pages`. This addendum, the BACKLOG
   description rows, and the three new rows: modifiers aimed at a card that does
   not read `mod.self`, folding the posture maps into `src/standalone/`, and the
   truncated names in the form picker and the level select.

## Deliberately not doing

- **The getting-started page, the formula reference and recipes.** The next
  session's.
- **A reset button in the example.** Point 3 above.
- **A familiar example on the Stat block page.** One sentence covers it.
- **A picture on a Stat block form.** Passport and Image already show pictures.
- **A zones properties line**, and a Group variation nesting a group.
- **Moving the posture maps into `src/standalone/`.** A BACKLOG row, for when
  the harness's checks are retired.
- **Telling an author in the layout editor that a target card ignores
  modifiers.** A BACKLOG row, for an owner decision later.
- **Rewording any description in `src/`, and the file picker's link-format
  bug.** BACKLOG rows and owner calls.

---

# Addendum: getting started, formulas and recipes

Status: shipped (the full design, approved by the owner on 2026-12-05 with
four amendments folded in: the circles recipe stops at the honest answer, with
no CSS snippet or class name anywhere on the site; the formula reference tells
the reader that two cards each showing `?` with an unknown name for the other
are a loop, not a typo; the four disagreements, the touch-screen row, thirteen
component pages, the Guide link in the top nav and the unique-name test
accepted as proposed; and `docs:shot` re-run after the last prose fix; landed
after the structural, design and claim-check reviews, with the owner's
land-stop corrections: the home's brand button darkened to reach 4.5:1 in both
themes, SPEC §5's sentence naming all four components an aggregate walks, the
Level step on Getting started and Pool saying how the field opens, the formula
link on the Image, Rich text and Tab set pages, and a BACKLOG row on a Table's
text column heading)
Board card: finish the user documentation site with its last three parts: a
getting-started page, a formula reference, and recipes. The site, its deploy,
the component page template and all thirteen component pages already ship on
`release/0.13.0`.

Standard route (`docs/WORKFLOW.md` § Routes): every mechanism these pages need
exists (samples, the generator, the live example, the shot script, the claim
check). Stops: spec approval, the land stop. Branch
`feat/user-docs-guide-pages`, off `release/0.13.0`. Nothing in the plugin
changes, so `npm run vault:check` is not run.

## Model question

None. Nothing under `src/` changes: `git diff release/0.13.0 -- src/` is empty
and the production `main.js` hashes to
`ce51d203db835543405c0be3fc9ba95ebf29034bf6ffc1d9770c23f58c4c15bb`, as on
`release/0.13.0`. Every change is in `site/` and `docs/`. A plugin problem these
pages reveal becomes a `docs/BACKLOG.md` row, never a fix.

## Why these pages, and where each question is answered

Readers asked about four things that already ship. The docs are where they got
lost, so each one gets a named place:

| What readers asked about | Answered on | Section |
| --- | --- | --- |
| `if()` | Formulas | *Comparisons and if()* |
| A Track drawn as filled circles | Recipes | *Circles that fill* |
| Rows a character adds | Formulas, then Recipes | *Adding up rows*, then *Level history* |
| Formulas updating live | Getting started, then Formulas | *See it move*, then *Where a formula goes* |

The circles answer is not the one the reader hoped for: no setting draws
circles today, and the page says so and stops there (*Circles that fill*,
below).

## Smallest version

The three pages and their sidebar section, with **no live example on any of
them**. Getting started points at the Pool page's example instead of drawing
its own. The formula reference shows its sample sheet as code blocks only.
Every recipe is code blocks and prose. The formula examples test, the
round-trip tests and the draw-test results all stay, so nothing a page states
goes unchecked. It gives up pressing anything on these pages: the reader
cannot fill a death save, cannot flip Mage Armor and watch
Armor class move, and cannot add a level row and watch Level and Hit points
follow. No interaction shots.

Everything below is the full version.

**One land, not two.** The three pages fit one session, and splitting the
recipes off would leave two of the four questions (circles, level history)
unanswered for a whole session. Every new mechanism is small and sits on one
that exists: a second example registry beside `PAGES`, one test file running
formulas through the evaluator, generated tables, and rest notes generated
through `planTrigger`. The real cost is the claim check over about three times
the prose of the last addendum. The commit boundaries keep the recipes in a
commit of their own, so if the owner prefers to split, the recipes move to a
following session as they stand, with nothing to rework.

## Where things live

```
site/guide/
  getting-started.md
  formulas.md
  recipes.md
site/samples/
  guide.ts           GUIDE_EXAMPLES: the getting-started example and the
                     recipes' examples, by name. exampleNamed() searches PAGES,
                     then this, then the formula sheet, so names stay unique
                     across the site (a test holds that).
  formulas.ts        The formula reference: its sample sheet, a ring example,
                     and every example formula with what it gives.
  formulas.test.ts   Runs every example through the real evaluator.
  recipes.test.ts    The recipes' results and the rest notes.
site/generate/       Gains the guide fragments (below).
site/.vitepress/
  sidebar.ts         Gains GUIDE_SECTION and siteSidebar().
  config.ts          Sidebar from siteSidebar(); a Guide link in the top nav.
```

Generated fragments go under `site/.generated/guide/`:
`getting-started/<name>.layout.md` and `.note.md`; `formulas/<section>.md` (one
example table per section) and `formulas/sheet.layout.md` and `.note.md`;
`recipes/<name>.layout.md` and `.note.md`; and `recipes/rests.after-short-rest.note.md`
and `recipes/rests.after-long-rest.note.md`. Same builders as the component
pages (`layoutBlock`, `noteBlock`).

## Navigation and the home page

- **Sidebar.** A *Guide* section first, above *Values*: **Getting started**,
  **Formulas**, **Recipes**, linking `/guide/getting-started`, `/guide/formulas`,
  `/guide/recipes`. `GUIDE_SECTION` is plain data in `sidebar.ts`, and
  `siteSidebar()` returns it followed by `componentSidebar()`. `config.ts` uses
  `siteSidebar()`. `sidebar.test.ts` keeps every existing test on
  `COMPONENT_GROUPS` unchanged, so the component list is still held to the
  registry. It adds two: the Guide section comes first, and every Guide link
  names an existing page.
- **Top nav.** *Home*, *Guide* (to getting started, `activeMatch: '/guide/'`),
  *Components*, GitHub.
- **Home page: the primary action becomes *Get started*,** linking
  `/guide/getting-started`. *Components* stays as the second action, now
  `alt`, and GitHub third. **Why:** a reader arriving from a link has no plugin,
  no layout and no note. The Pool page assumes all three exist and starts with
  a Pool's settings. Getting started is the one page that starts from nothing
  and ends at the component pages, so it is the right first press. The
  *Connect cards with formulas* card links to `/guide/formulas` instead of the
  Pool page, with the link text *Read the formula reference*. `home.test.ts`'s
  `pageExists` learns `/guide/<slug>`, and a new test holds the hero's actions
  (the six-space `link:` lines) to existing pages, with *Get started* first.

## Getting started

Sections, in order:

1. **`# Getting started`**, then one line: install the plugin, build a
   two-card layout, make a character from it, and watch a formula follow a
   value.
2. **Install.** Steps 1 and 2 from README § Install, word for word in
   substance: Obsidian 1.9.0 or newer, **Settings → Community plugins**,
   **Browse**, search, install, **Enable**. The README's advice to try a new
   vault first. One sentence on the fast path: **Sheetsmith: Add a starter
   layout** then **Sheetsmith: Create a character** gives a full sheet at once,
   and this page builds a small one so each part is visible.
3. **Make a layout.**
   - Run **Sheetsmith: Open layout editor** from the command palette.
   - Select **New layout**, leave **Start from** on **A blank grid**, type a
     **Name**, and select **Create**. The file is a `.sheetsmith` file in the
     layout folder, **Sheetsmith layouts** by default (README § Layout files).
   - Beside **Add component**, select **Choose**, choose **Card**, and select
     **Add Card**. In its
     form set **Label** to *Level* and **ID** to `level`. One sentence: the ID
     is the name formulas use, and the label is the heading.
   - Add a **Pool** the same way, labeled *Hit points*, and set **Max formula**
     to `10 + 6 * (level - 1)`.
   - The shortcut: copy the layout block below, select **New layout**, choose
     **Pasted JSON** under **Start from**, and paste, as the component pages
     say.
   - Then the layout block (`json`, Pool entry highlighted).
4. **Make a character.** Run **Sheetsmith: Create a character** and choose the
   layout. The note opens as a sheet. It holds only the frontmatter line naming
   the layout until a value is set (`newCharacterNote`). Then the note block as
   the example starts, and one line: **Open as Markdown** in the note's
   **More options** menu shows this text, and **Open as sheet** goes back.
5. **See it move.** The live example, then: select Level's number, change
   the 3 to 5 and press Enter, and the max moves from 22 to 34. A press on a
   computer places a caret and a tap selects the number
   (`interaction/editable.ts` `selectNumberOnFocus`); Enter or leaving the
   field commits. `docs:shot` does it by hand on this page and on Pool's. The note never stores the max while it is a formula, so
   every character on the layout follows the same rule, and a change shows the
   moment it is made, with nothing to refresh.
6. **Where next.** The component pages (the sidebar's other sections), the
   formula reference, and the recipes, each a link.

**The sample** (`site/samples/guide.ts`, `getting-started`): layout *My first
sheet*, 6 columns. A Card `level`, **Level**, `value: 3`. A Pool `hit_points`,
**Hit points**, `max: "10 + 6 * (level - 1)"`, `current: 18`. No temporary
points: the page builds what the steps say and nothing more. Max 22, and 34
after Level is 5 (`draw.test.ts`).

## Formulas

### The sample sheet

Every example on the page reads one sheet, drawn live at the top of the page
under one sentence (*Every example on this page reads this sheet, as it
starts*), and printed as layout and note blocks in the last section. It is
`FORMULA_SHEET` in `site/samples/formulas.ts`, layout *Formula examples*, 8
columns:

- Functions: `mod(score) = floor((score - 10) / 2)`,
  `prof = ceil(level / 4) + 1`, and `# Lines starting with # are notes`.
- A Card `level`, **Level**, `value: 5`.
- A Card set `abilities`, **Abilities**, STR 8, DEX 16, CON 14,
  `derived: "floor((value - 10) / 2)"`.
- A Computed card `armor_class`, **Armor class**,
  `derived: "10 + abilities.DEX + mod.self"`.
- A Table `effects`, **Effects**, `rowHeader: "Effect"`, `openRows: true`,
  columns `Active` (toggle) and `Modifiers` (modifier). One row:
  `| Shield of Faith | yes | armor_class += 2 when Active |`.
- A Table `inventory`, **Inventory**, the Table page's columns (`Qty` with a
  total, `Weight`, `Load` computed `Qty * Weight`, `Carried` toggle) and rows
  (Rope 1 × 10 carried, Torch 5 × 1 carried, Tent 1 × 20 not).
- A Track `spell_slots`, **Spell slots**, rows `L1` (4) and `L2` (3), storing
  `L1: 1`, `L2: 0`.

### Every example is run, not trusted

An example is a `FormulaExample`: `formula`, and `gives`, a number, `true`,
`false`, or `{ error: '<sentence>' }`. Optional members say where it runs:

- **`on`**, a component id: the example is that component's own formula. The
  test asserts the component's formula field holds exactly `formula`, then
  reads the name off the sheet. This is how `value`, `mod.self` and row names
  are shown in the place they mean something.
- **`scope`**, values layered over the sheet the way a component's own data
  is, for an example stated *"on a card holding 3"*.
- **`library`**, function lines to use instead of the sheet's, for the
  library's own failures.
- **`sheet: 'new'`**, the same layout with every body empty, for *"on a new
  character"*.

`formulas.test.ts` builds the sheet through `readSections` and `sheetEnv`, and
evaluates each example with `evaluate(formula, scope, callsFrom(env))` from
`src/formula/`. That is the evaluator and the function environment a card uses.
A number or a boolean must equal `gives`. An error must throw a `FormulaError`
whose message equals the stated sentence. Library lines are checked through
`parseFunctions` and its `problems`. The ring example is two cards whose
explanations are read through `makeFieldExplainer`.

**The page holds no example by hand.** Each section's examples reach it as a
generated table, `| Formula | Gives |`: the formula in code, the result in code,
or `?` followed by the sentence in italics. `formulas.test.ts` also asserts that
`formulas.md` contains no code fence and no table row of its own, and that it
includes every section's fragment exactly once. The prose may name a function
or a name in code (`if()`, `.left`). It never states a result that is not in
the module, and the claim check enforces that.

Every result below was run against the real evaluator in a scratch build of
this sheet before this was written.

### Sections, in order

1. **`# Formulas`**, one line: *A formula works a number out from other values
   on the sheet.*
2. **Where a formula goes.** The live sample sheet. Any setting whose type
   column on a component page reads *Number or formula* takes one, such as a
   Pool's **Max formula**, a Track's **Segments** and a Card's **Derived**; so
   does a Table's computed column, under **Columns**. A value a formula works out is read-only on the sheet. It is
   worked out again whenever a value it reads changes, so it is never out of
   date and not stored in the note, except that a reset writes the number its
   formula works out into the note when it applies (the rest recipe's Hit dice
   1 to 3). Change DEX above and Armor class follows
   at once. (This answers *updating live*.)
3. **Numbers and operators.** `2 + 3 * 4` 14; `(2 + 3) * 4` 20; `7 / 2` 3.5;
   `7 % 2` 1; `-level` -5; `0.5 * 3` 1.5. Errors: `.5 + 1` *Unexpected character
   "." in formula.* (write the leading 0); `2 ^ 3` *Unexpected character "^" in
   formula.* (there is no power operator); `level / 0` *Division by zero.* A
   formula cannot hold words: there are no quoted strings.
4. **Comparisons and if().** `<`, `<=`, `>` and `>=` compare numbers; `==`
   and `!=` compare any two values; `!` flips true and false. `level >= 5` true; `level == 5` true; `level != 5`
   false; `level > 3 && level < 10` true; `!(level > 3)` false;
   `if(level >= 5, 3, 2)` 3; `if(abilities.DEX >= 3, prof * 2, prof)` 6;
   `if(level > 0, 10 / level, 1 / 0)` 2 (only the branch taken is worked out).
   Errors: `if(level >= 5, 3)` *if() takes a condition and two results.*;
   `if(level, 1, 0)` *if() condition needs true or false, got "5".*;
   `1 < 2 < 3` *"<" needs a number, got "true".* (comparisons do not chain:
   join two with `&&`). A sentence: a checkbox, a toggle cell and a flag are
   true or false to a formula, so `if()` takes them as they are.
   (This answers *if()*.)
5. **Standard helpers.** `floor(7 / 2)` 3; `ceil(7 / 2)` 4; `round(2.5)` 3;
   `min(level, 3)` 3; `max(1, level, 3)` 5; `abs(-4)` 4. Errors: `floor(1, 2)`
   *floor() takes 1 argument.*; `max()` *max() needs at least one argument.*
   (`min()` and `max()` take one or more.) A layout cannot redefine any of these, nor `if`, `sum` or `count`.
   `round()` of a negative half is not shown: it rounds toward the larger
   number (`round(-2.5)` is -2), which is the language's own behavior but not
   worth teaching on this page.
6. **Names.** A formula reads another component by its **ID**, never its label,
   so renaming a label breaks nothing. An ID is letters, digits and
   underscores, not starting with a digit, and a hyphen in one is rewritten to
   an underscore when the layout loads. `level` 5. **A bare name gives what the
   card shows, not what the note stores:** `abilities.DEX` 3, the modifier in
   large type, and `abilities.DEX.value` 16, the stored score. A Card set, or
   a Track with rows, is read through its members (`abilities.DEX`,
   `spell_slots.L1`), and its bare ID names nothing: `abilities` *Unknown name
   "abilities".* `.left` is the segments still empty in a Track row:
   `spell_slots.L1` 1, `spell_slots.L1.left` 3. A name the sheet does not
   publish fails rather than reading zero: `armour_class` *Unknown name
   "armour_class".* Where to find a name: the layout editor suggests names as
   you type in a formula field, and the top of a component's form lists every
   name it publishes, each one copyable. Each component page's *Names other
   cards can read* lists them too.
7. **Adding up rows: sum() and count().** `sum(<component>, <per row>,
   [<condition>])` and `count(<component>, [<condition>])`. The first argument
   names a Table, a Record set, a Roster or a Stat block. The rest are worked
   out once per row, reading
   that row's columns by key first, then the sheet. `sum(inventory, Weight)`
   31; `sum(inventory, Qty * Weight)` 35; `sum(inventory, Load, Carried)` 15;
   `count(inventory)` 3; `count(inventory, Carried)` 2;
   `count(inventory, Qty > 1)` 1; on a new character `count(inventory)` 0 (an
   empty table is 0, not an error). **Rows a character adds are counted like
   any other**, and this is how a formula reaches them at all, since those rows
   have no name of their own; the Level history recipe is built on it. Errors:
   `sum(inventory, Carried)` *Row "Rope": sum() adds numbers up and this is yes
   or no. Count the rows it holds for instead, with count(inventory,
   <condition>).*; `sum(inventory, Wieght)` *Row "Rope": unknown name
   "Wieght".* (one bad row fails the whole sum, and names the row);
   `count(spell_slots)` with its sentence (a Track has no rows to walk).
   A column total is also a name: `inventory.Qty` 7.
   (This answers *rows a character adds*.)
8. **Modifiers: mod.self and mod.<name>.** A modifier on a row pushes a change
   at a name, and a formula reads what was pushed through `mod.`. The target's
   own formula reads its own slot as `mod.self`: Armor class is
   `10 + abilities.DEX + mod.self`, which gives 15 with Shield of Faith on
   (`on: armor_class`). Anywhere else, `mod.<name>`: `mod.armor_class` 2.
   `mod.level` 0, because nothing pushes at Level. `mod.armour_class` *Unknown
   name "mod.armour_class".*, because a typo must not read as zero. A card
   whose formula reads no `mod.self` takes no modifiers: the layout editor
   reports a modifier aimed at one, and that modifier's cell on the sheet says
   it changes nothing. Sets and At least are in the Mage Armor recipe, linked.
9. **The layout's function library.** In the layout editor's **Function
   library**, one definition per line: `name(a, b) = expression`, or
   `name = expression` for a named value. Lines starting with `#` are notes.
   `mod(abilities.DEX.value)` 3; `prof` 3; `prof()` 3 (both spellings work).
   **A function sees its own parameters and the sheet, never the card that
   called it:** on a card holding 3, `value + 1` 4, but with
   `bonus = value + 1` in the library, `bonus` *Unknown name "value".*
   (`scope` and `library`). Calling it wrong: `mod(1, 2)` *mod() takes 1
   argument, got 2.*; `mod` *"mod" is a function the layout defines; call it as
   mod(score).* **A line that does not parse is reported, not fatal:** the
   editor names it under the field and leaves it out of the library, and every
   other line still works. `half(x) = x /` is reported as *Expected a value in
   formula.*, and a formula calling it fails on its own card with
   `half(4)` *Unknown function "half".* `floor(x) = x` is reported as
   *"floor" is built in and cannot be redefined by a layout.* A function defined
   in terms of itself fails where it is called: with `loop = loop + 1`,
   `loop` *Function "loop" is defined in terms of itself.*
10. **When a formula fails.** The card shows `?` where its number would be,
    and on a computer holding the pointer over the `?` shows the sentence this
    page quotes. That component fails, and so does any formula that reads it;
    every other card on the sheet keeps working. **A ring of formulas** (two cards each reading the other) leaves
    both showing `?`, and each card's sentence names the other card as an
    unknown name, here *Unknown name "ring_b".* One sentence tells the reader
    how to recognize it: two cards both showing `?` with *Unknown name*, where
    each reads the other, are a loop and not a typo, and breaking either
    formula fixes both. The page says plainly that nothing catches a loop when
    the layout is saved: the runtime guards stop it on the sheet, where it
    shows as two `?`s and every other card keeps working. The ring example, `RING` in `formulas.ts`, is a two-card layout
    the test reads and the page does not draw.
11. **The sample sheet.** Its layout block and note block.

## Recipes

One page, five `##` recipes, each opening with one sentence on what it builds.
Each has the whole small layout file and the note, generated, so it can be
pasted through **New layout** as the component pages say. A recipe is
live-rendered where pressing it shows the point. Samples in
`site/samples/guide.ts`; results held by `recipes.test.ts` and `draw.test.ts`.
Every layout and body below was round-tripped byte for byte, and every result
reached, in the scratch build.

### Circles that fill (live)

**The honest answer first:** a Track draws its segments as rounded squares,
and no setting draws them as circles. A one-segment Track is a ring (the
Checkbox), and a Track whose rows are all one segment long is a checklist of
rings, each its own yes or no rather than a run that fills in order. The
recipe says that and stops there: no CSS snippet and no class name appears
anywhere on the site.

- **The sample**, *Death saves recipe*, 6 columns: a Track `death_saves`,
  **Death saves**, rows `successes` (**Successes**, 3) and `failures`
  (**Failures**, 3, `sense: "harm"`), storing `successes: 1`, `failures: 2`.
  `death_saves.successes` 1 and `death_saves.failures.left` 1.
- **Live**, the Track as the plugin draws it: select a segment to fill a
  row, select the last filled one to empty it. Live because a reader asking
  about the shape should see the shape the plugin actually draws, and fill and
  empty it.
- A `docs/BACKLOG.md` row records the request (below).

### Mage Armor (live)

A spell the character turns on, which changes Armor class. It shows the two
operators that replace a number rather than add to it.

- **The sample**, *Mage Armor recipe*, 8 columns. Layout `modifiers`:
  *Mage Armor* (`target: armor_class`, `operator: override`,
  `amount: "13 + dexterity"`, `when: "Active"`); *Barkskin* (`operator:
  upgrade`, `amount: "16"`, `when: "Active"`); *Shield of Faith*
  (`amount: "2"`, `when: "Active"`). A Card `dexterity`, **Dexterity**,
  `derived: "floor((value - 10) / 2)"`, `value: 16`. A Computed card
  `armor_class`, **Armor class**, `derived: "10 + dexterity + mod.self"`. A
  Table `effects`, **Effects**, `rowHeader: "Effect"`, declared rows *Mage
  Armor*, *Barkskin*, *Shield of Faith*, columns `Active` (toggle) and
  `Modifiers` (modifier). The note's rows: Mage Armor `no`, Barkskin `no`,
  Shield of Faith `yes`, each `Modifiers` cell naming its definition.
- **Results:** at rest 15 (13 plus Shield of Faith's 2). Mage Armor on: 18.
  **Sets** replaces what the formula came to with 13 + DEX and adds the other
  bonuses on top, which is how the spell reads. Barkskin on instead: 16.
  **At least** keeps the higher of the formula's result, 15, and 16, so Shield
  of Faith's 2 does not lift it past 16. Both on: 18.
- The page says why `mod.self` has to be in Armor class's formula, linking the
  Formulas section, and that the editor's words for the operators are **Adds
  to**, **Sets** and **At least**.
- Live because flipping a toggle and watching Armor class move is the point.
  The interaction shot presses Mage Armor's **Active**.

### Wild Shape (live, reusing the Stat block sample)

The Stat block page's sample is exactly this recipe: forms that each change
Armor class and Speed, one in play at a time, spending a use on a switch. The
recipe reuses it rather than copying it: `<LiveExample sample="stat-block" />`
and the Stat block page's generated blocks. The prose is a recipe's: what
**One at a time by**, **Uses** and the Modifiers field each do, the
`value + mod.self` the cards need, and a link to the Stat block page for the
rest. Results as that page holds them: Wolf in play 13 and 40; Hawk chosen 12
and 10 with a use spent. Live because the switch is the point. The interaction
shot chooses Hawk.

### Rest buttons (not live)

Two triggers and the bindings that answer them, including `where`.

- **The sample**, *Rest recipe*, 8 columns, `triggers: ["Short rest", "Long
  rest"]`:
  - A Card `level`, **Level**, `value: 4`.
  - A Pool `hit_points`, **Hit points**, `max: "8 * level"`, `hasTemp: true`,
    current 9, temp 3, bound to Long rest with `action: "full"` and
    `buffer: "clear"`.
  - A Pool `hit_dice`, **Hit dice**, `max: "level"`, current 1, bound to Long
    rest with `action: "formula"` and
    `to: "min(hit_dice.max, hit_dice + max(1, floor(level / 2)))"`.
  - A Track `spell_slots`, **Spell slots**, rows `L1` (4) and `L2` (2), storing
    `L1: 3`, `L2: 2` (filled segments are slots spent), bound to Long rest with
    `action: "empty"`.
  - A Record set `features`, **Features**, fields `Uses` (number,
    `maxSource: "record"`) and `Recharge` (level, select, *None*, *Short
    rest*, *Long rest*). Records *Second Wind* (`Uses: 0 / 1`, `Recharge: 1`)
    and *Action Surge* (`Uses: 0 / 1`, `Recharge: 2`). Bindings: Short rest
    fills `Uses` where `Recharge == 1`; Long rest fills it where
    `Recharge != 0`.
- **Results**, through `planTrigger`: Short rest reaches 1 of 2 features and
  gives Second Wind its use back, touching nothing else. Long rest fills Hit
  points to 32 and clears the temporary points, brings Hit dice from 1 to 3,
  empties both spell slot rows, and refills both features.
- **The note after each rest is generated**, not written: the generator runs
  `planTrigger` on the sample, writes its edits through each component's own
  `write`, and prints the result as `rests.after-short-rest.note.md` and
  `rests.after-long-rest.note.md`. So the page cannot show a rest the plugin
  would not perform.
- The page says: a layout declares its triggers under **Reset triggers**, each
  component binds in its own settings, a component may bind to several
  triggers (which is how a long rest also covers a short one), `where` reaches
  only the records it admits (Record set only), and in Obsidian the buttons sit
  at the top of the sheet and ask before they apply, with an undo.
- **Not live**, because the rest buttons are drawn by the sheet view and not
  by `src/standalone/` (third addendum, point 3). A bar drawn by the site would
  not be the plugin's own code. The before and after notes stand in for it.

### Level history (live)

**What it is built from today:** a Table with **Characters may add rows** on,
one row per level gained, plus `count()` and `sum()`. Nothing else is needed,
so it stays, and it is the recipe that shows rows a character adds feeding
formulas.

- **The sample**, *Level history recipe*, 8 columns, functions
  `mod(score) = floor((score - 10) / 2)`. A Card `con`, **Constitution**,
  `derived: "mod(value)"`, `value: 14`. A Table `level_history`, **Level
  history**, `rowHeader: "Level"`, `openRows: true`, columns `Class` (text) and
  `HP` (number, total). Rows `1` Fighter 10, `2` Fighter 6, `3` Wizard 4, all
  the character's own. A Computed card `level`, **Level**,
  `count(level_history)`. A Pool `hit_points`, **Hit points**,
  `max: "sum(level_history, HP) + level * con"`, current 20.
- **Results:** Level 3, max 26 (20 + 3 × 2). Adding row `4` Wizard 3 makes
  Level 4 and max 31.
- The page says how to count the levels of one class: a formula holds no
  words, but `count(level_history, Class == chosen_class)` compares the Class
  column with a Card whose options store class names, 1 with Wizard chosen
  (held in `recipes.test.ts`).
- Live because adding a row and watching two cards follow is the point. The
  interaction shot adds row 4 with **Add row**.

## SPEC and code disagreements

The pages follow the code.

1. **SPEC §5 says circular references are caught when the layout is saved.**
   Nothing in `src/` checks for one at save: there is no cycle detection in
   `src/parse/` or `src/editor/`, and `parseFunctions` does not look for
   functions calling each other (§5 itself says this last part elsewhere). Only
   the runtime guards exist (`buildSheetScope`'s `active` set in
   `formula/sheet.ts`, the row walk's guard in `formula/rows.ts`, `callDefined`
   in `formula/expression.ts`). And a two-card ring does not say it is a ring:
   the guard answers nothing, so each card reads *Unknown name "<the other>".*
   The page says what happens. A BACKLOG row records both.
2. **The aggregate's refusal says only a table has rows.** `formula/rows.ts`
   line 140: *"Only a table does"*. Table, Record set, Roster and Stat block
   all declare `scopeRows`, and `count()` over each works (the Record set
   page's `count(features, Uses > 0)`). The page quotes the sentence as it is,
   on a Track, where it is true. A BACKLOG row. SPEC §5 was wrong here too: its
   aggregate paragraph said `scopeRows` is what "Table and Record set both
   declare", while its own §4.2 has Roster and Stat block publishing it.
   **Fixed in SPEC**: that sentence now names all four, as the page does.
3. **`vocabulary.ts`'s header calls SPEC §5's rows sentence stale.** SPEC has
   since been corrected, so the comment is the stale one. A comment only, not
   on any page, recorded and not fixed.
4. **SPEC §5 lists the helpers and never the operators.** The code has `%`
   (`Modulo by zero.`), `!`, `&&` and `||`, and no `^`. The page lists what the
   code accepts. Not a contradiction, an omission, recorded so SPEC can gain a
   sentence when someone next edits §5.

## Acceptance criteria

**Pages and navigation**
- [x] `site/guide/getting-started.md`, `formulas.md` and `recipes.md` exist,
      with the sections above, and each of the four reader questions is
      answered in the section the table above names.
- [x] The sidebar opens with *Guide* (Getting started, Formulas, Recipes)
      above *Values*. `sidebar.test.ts` still holds every component to the
      registry, and holds the Guide section first with every link existing.
- [x] The top nav has *Guide*. The home page's first action is *Get started*
      to `/guide/getting-started`, *Components* is second and `alt`, and the
      formulas card links `/guide/formulas`. `home.test.ts` holds the hero's
      actions and every card link to existing pages.
- [x] Every component page that mentions a formula gains one link to the
      formula reference, and no other change: Card, Card set, Pool, Track,
      Table, Roster, Record set and Stat block, and at the land stop Image,
      Rich text and Tab set. A diff of `site/components/` shows only those
      links and the Pool page's one sentence on changing Level.

**Formulas**
- [x] `formulas.test.ts` runs every `FormulaExample` through `evaluate` with
      `callsFrom` and passes: each number and boolean equal, each error's
      message equal, each `on` example's formula equal to the component's own
      field, each library problem equal to `parseFunctions`' message, and the
      ring's two explanations equal to *Unknown name "ring_b".* and *Unknown
      name "ring_a".*
- [x] `formulas.md` has no code fence and no table row of its own, and includes
      each section's fragment exactly once (test).
- [x] The sample sheet and the ring example round-trip byte for byte
      (`samples.test.ts` walks them) and the sheet draws with no error mark.

**Recipes and getting started**
- [x] Every guide example's layout and bodies round-trip byte for byte, and
      draws with no error mark (`samples.test.ts`, `draw.test.ts`).
- [x] `draw.test.ts` holds: getting started max 22, then 34 at Level 5; death
      saves `death_saves.successes` 1 and `death_saves.failures.left` 1; Mage
      Armor 15 at rest, 18 with Mage Armor on, 16 with Barkskin on instead, 18
      with both; level history Level 3 and max 26, then 4 and 31 after row 4 is
      added.
- [x] `recipes.test.ts` holds Short rest reaching 1 of 2 features and Long rest
      writing Hit points 32 with temp 0, Hit dice 3, both slot rows 0 and both
      features `1 / 1`, through `planTrigger`. The two after-rest note
      fragments equal the notes those edits write.
- [x] Example names are unique across `PAGES`, the getting started and recipe
      examples and the formula sheet (`namedExamples()`, test).

**The claim check, before the land stop**
- [x] Every hand-written sentence on the three pages checked against `src/`:
      every control name, command name and menu path, every gesture, every
      stated result, every error sentence, what the note stores. Shown at the
      land stop as two tables: **sentences fixed** (`page:line`, was, now,
      source) and **claims checked true** (`page:line`, claim, source). Nothing
      it finds is left unfixed at the land stop.

**Rows, gates and shots**
- [x] New `docs/BACKLOG.md` rows, each under the ceiling and with a waiting-on
      cell: **a formula ring reads as a typo, and nothing catches one at save**
      (`formula/sheet.ts`, `editor/`; a ring sentence from the guard, or a
      save-time report; owner decision); **the aggregate's refusal says only a
      table has rows** (`formula/rows.ts`; reword; changes `main.js`; next pass
      over `src/formula/`); **readers ask for filled circles for a Track's
      segments, and no setting draws them** (`components/track.ts`,
      `styles/sheet.css`; a supported shape setting for a Track's segments,
      then the recipe shows it; owner decision); and **a
      Card's `?` explains itself only in a `title`**, which a touch screen
      cannot raise (`components/card-face.ts`; owner decision); and, at the
      land stop, **a Table's text column heading is centred over left-aligned
      cells** (`styles/sheet.css`; owner decision).
- [x] Gates: `npm test`, `npm run lint`, `npm run build`, `npm run docs:build`,
      `npm run docs:shot`. `main.js` hashes to `ce51d203…c58c4c15bb` and
      `git diff release/0.13.0 -- src/` is empty.
- [x] `docs:shot` reads the guide pages off `dist/guide/` as it reads
      `dist/components/`, and the land stop shows each new page light and dark
      at 1280 and light at 390 (`getting-started-*`, `formulas-*`,
      `recipes-*`), plus four interaction shots with `PASS` lines:
      `recipes-circles-light-1280.png` (a death save pressed, one more segment
      filled);
      `recipes-mage-armor-light-1280.png` (Mage Armor on, Armor class 15 to
      18); `recipes-wild-shape-light-1280.png` (Hawk chosen, 13 and 40 to 12
      and 10); `recipes-level-history-light-1280.png` (row 4 added, Level 3 to
      4, max 26 to 31). *Nothing leaves the site* passes on all three pages.
- [x] `npm run docs:shot` is re-run after the last prose fix, including the
      claim check's, so the land stop's PNGs show the final prose.

## Commit boundaries

Re-derived at the land from what was built. The three pages share one
generator (`site/generate/guide.ts`), one example index and the tests that walk
it, so a commit per page would not build alone; they land as one. No
`Co-Authored-By` trailer on any of them.

1. `docs: Add the getting started page, the formula reference and the
   recipes`. `getting-started.ts`, `formulas.ts`, `recipes.ts` and their tests,
   `namedExamples()`, `computed()`, the guide fragments and their frame in the
   generator with `BLANK_SOURCE_LABEL`, the three pages and
   `site/guide/guide.test.ts`, the Guide sidebar section and top nav, the home
   page's actions and card, the formula table rule in `page.css`, the Pool
   page's sentence on changing Level, and their tests.
2. `docs: Link the formula reference from the component pages`. One link on
   each of eleven pages.
3. `fix: Darken the documentation site's brand button`. The `page.css` rule.
4. `chore: Shoot the guide pages and their interactions`. `site/shot.mjs`.
5. `docs: Name every component an aggregate walks`. The one sentence in
   `docs/SPEC.md` §5.
6. `docs: Record the guide pages`. This addendum, the PATTERNS §10 sentence,
   and the five BACKLOG rows.

## Deliberately not doing

- **Anything under `src/`.** No fix to the ring's message, the aggregate's
  sentence, the Card's touch explanation or a circle shape for segments:
  BACKLOG rows.
- **A CSS snippet or any class name on the site.** Circles wait for a
  supported setting.
- **The `configFields` descriptions.** Their rewrite is separate work, already
  in `docs/BACKLOG.md`.
- **The component pages beyond one formula link each**, and the Pool page's
  one sentence on changing Level.
- **The deploy workflow**, and `npm run vault:check`.
- **A rest button on the site.** The sheet view draws it, not
  `src/standalone/`.
- **One page per recipe.** Five sections on one page; the sidebar has one
  Recipes entry.
- **A class-count card on the Level history sample.** The page gives the
  formula and `recipes.test.ts` holds it; the sample sheet stays three cards.
- **Teaching `self` and `stat`** (Roster's row-scope names), `visibleWhen`, and
  a record's ceiling formula on the formula page. Each is on its component's
  page already; the formula page links the Roster and Record set pages in one
  sentence.
- **Explaining bonus types and modifier groups.** The Mage Armor recipe uses
  untyped modifiers only.

# Addendum: a correctness pass over the site

Status: shipped (landed after the structural review, with the owner's land-stop corrections: finding 26 taken, so every sample opens on the blank line the plugin writes; acceptance criteria below; PATTERNS §2 naming what `site/` may import; a Stat block zone's properties generated; a BACKLOG row for a guard over `site/`)
Board card: a full claim check of the site against `src/` found errors in what
the site itself writes. Fix those, and record every one that lives in `src/` as
a `docs/BACKLOG.md` row.

Short route (`docs/WORKFLOW.md` § Routes): a chore with no new surface. Branch
`chore/user-docs-correctness-pass`, off `release/0.13.0`. One stop, the land
stop. Nothing in the plugin changes, so `npm run vault:check` is not run.

## Model question

None. `git diff release/0.13.0 -- src/` is empty and the production `main.js`
hashes to `ce51d203db835543405c0be3fc9ba95ebf29034bf6ffc1d9770c23f58c4c15bb`.
Every change is in `site/`, `README.md` and `docs/`.

## What changed

Each finding was confirmed against the code it cites before it was fixed.

- **Getting started.** A new character's Level is blank, so the max shows `?`
  until Level holds a number (`formula/sheet.ts` `clean`), and the page now says
  so and has the reader type it. The Pool step sets **ID** to `hit_points`,
  since an insert names it `pool` (`uniqueId`). The picker stays open after an
  insert and its button reads **Done**, so the second component is chosen in
  the same list. An insert lands at the left edge, on the next free row, two
  columns wide (`nextFreeRow`), so a new step arranges the two, and the layout
  block is introduced as the layout once arranged. The install step names
  **Turn on community plugins**, here and in `README.md` § Install.
- **Formulas.** A promoted field copies a result into frontmatter, beside the
  reset. A Card with **Options** shows a label and a formula reads the value.
  *Unknown name* also means a value still blank. `%` keeps the left side's sign
  and fails on zero; decimals are not rounded; `round()` takes a half up; `==`
  is strict; precedence and `!`'s reach; `true` and `false` as literals; `mod`
  and `self` are reserved IDs; and *Only a table does* means any of the four.
  Eleven new examples, each run by `formulas.test.ts` like every other.
- **Recipes and Stat block.** Uses do not limit switching: at 0 a form still
  goes into play and nothing is spent. Past six uses the rings become a count.
- **Component prose.** Pool's reset names **Also clear temporary points**.
  Track's drag is suspended off the row and resumed on return, and a row stops
  at its last segment in either sense. Card set's key is the abbreviation only
  with a **Full name**. Image and Passport say a pick writes an embed only with
  **Use [[Wikilinks]]** on. Passport's trash shows while its part has focus.
  Rich text and Image give the true reason for publishing no names. Record set's
  rest buttons sit above the grid. The home page's formula card says the link
  runs one way.
- **Computed columns in the samples.** Table, Roster and the formula sheet's
  notes no longer carry the computed column: the plugin never writes it, not
  even its heading (`storedColumns`). `samples.test.ts` holds every sample
  note's table header rows to the component's own `write` of the same data.
- **Generated text.** The sentence under a layout block is read off the
  documented component through the assembly the layout editor's published-name
  inventory reads (`vocabularySource`, `publishedEntries`, `publishesAnything`):
  its `id` is the whole name, the first half of its names, the first argument
  of the aggregates (from `AGGREGATE_NAMES`), or nothing a formula reads; its
  `label` heads a note section only where it is not a container
  (`isContainer`), and the sheet unless the entry hides it. A settings table's
  properties line calls an entries list's entries by its own label (*Each
  stat:*), adds **Short**, the modifier groups and a Table or Roster row's row
  values, says what each column type adds (`typeProperties`), and lists a Stat
  block zone's properties and what its type adds, from `zones-field.ts`. Every
  literal restated from `list-fields.ts` and `zones-field.ts` is held to it by
  `settings-table.test.ts`.
- **Blank line after a heading (finding 26, taken at the land stop).** The
  plugin opens every section it creates on a blank line: a fence (`freshBody`
  in `parse/fenced.ts`), a table (`freshTable` in `parse/table.ts`) and prose
  (`writeBodyText` in `parse/markdown-body.ts`). The finding's premise, "as
  the other samples do", held only for the prose samples, so the owner chose to
  bring every sample to what the plugin writes: `sheetFence` now opens on the
  blank line (`fenceBlock` is the bare fence a record or a Stat block's own
  uses inside its body), every table sample and Tab set's Notes open on one,
  and `samples.test.ts` holds each sample's leading lines to the component's
  own write into a section that does not exist yet. A new table's separator is
  `|---|` where the samples write `| --- |`; that is not part of the finding
  and is left as it is, since both read and round-trip alike.

## BACKLOG rows

New or extended rows under § UI: Pool's Max, Temporary points and description;
Roster's Hide each stat's stored value, into its Stat reading row; Fit's raw
menu values, into the Fit row; Passport's Name key, Fields and Fit; Card's and
Card set's Hide value and Effective value; Card set's fixed sizing; Track's
Sense, Segments, Level names and Rows; Table's Columns, declared rows and
groups; Record set's Group by and restoring; Stat block's 0 uses and its Edit
button. The aggregate sentence's row already existed and is unchanged. Under §
Patterns: the fixed-text row names the site's new copies, and a new row asks
for a guard test that keeps `site/` from working out what a component
publishes on its own.

## Acceptance criteria

**Nothing in the plugin**
- [x] `git diff release/0.13.0 -- src/` is empty, and the production `main.js`
      hashes to `ce51d203…c58c4c15bb`.

**The site's own text**
- [x] Every finding the brief lists was confirmed against the code it cites
      before it was fixed, and the claim check's table (page:line, was, now,
      source) was shown at the land stop.
- [x] Getting started has the reader set the Pool's **ID**, choose the Pool in
      the open picker, arrange the two components and type a Level, and the
      install step names **Turn on community plugins**, as `README.md` does.
- [x] Every new formula reference example is run through the evaluator by
      `formulas.test.ts` and gives what the page prints.
- [x] No sample note carries a computed column, and `samples.test.ts` holds
      every sample note's table header rows to the component's own `write`.
- [x] Every sample section opens on the blank line the component writes after
      a new heading, held by `samples.test.ts`.

**Generated text**
- [x] The sentence under each layout block says what that component's `id`
      and `label` are, from the editor's own published-name assembly, and
      `blocks.test.ts` holds Rich text, Image, Group and Tab set to publishing
      nothing, Group and Tab set to having no section, and Passport's `id` to
      the first half of its names.
- [x] Roster's Stats read *Each stat:*; every list field's properties line
      names **Short**, modifier groups, row values and what each column type
      adds; a Stat block's Zones line names a zone's properties and what its
      type adds. `settings-table.test.ts` holds every restated literal to
      `list-fields.ts` or `zones-field.ts`, in the editor's order.

**Rows and docs**
- [x] The BACKLOG rows above, each under the ceiling with a waiting-on cell;
      `backlog.test.ts` passes.
- [x] `docs/PATTERNS.md` §2's `site/` entry names the `src/` modules the site
      may import and why: the stub alias in `generate.mjs` and the VitePress
      config.

**Gates and shots**
- [x] `npm test`, `npm run lint`, `npm run build`, `npm run docs:build` and
      `npm run docs:shot` pass on the final tree.

## Deliberately not doing

- **Anything under `src/`.** Every fix there is a row.
- **A new table's separator spelling** in the samples (above).
