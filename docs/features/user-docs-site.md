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
  dot-directories. eslint covers both. `obsidianmd/no-nodejs-modules` is off for
  `site/.vitepress/config.ts` only, which needs `node:url` for the alias path.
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
whatever the layout editor says and is changed there, not here. Track's are the
case in point: four of them read as notes to a developer, which a
`docs/BACKLOG.md` row holds as due before 0.13.0 ships. Words come from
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
