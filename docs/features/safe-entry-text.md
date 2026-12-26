# Safe entry text

Status: shipped (the full design, approved by the owner on 2026-12-25)
Board card: the owner's brief: a compendium entry's text runs no code and loads nothing from
the web. It lands before the JSON importer, which is when files from strangers start to arrive.

Standard route. Stops: spec approval, the test vault session, the land stop.

## Model question

None. It adds no file format, no stored key and no contract member, and §13 holds no open
question about it. What it settles, that a stranger's text is made safe when shown and when
picked and never in its file, is recorded in §13 when it lands (**Docs**).

## What it does

A compendium entry's text runs no code block and loads nothing from the web, in the picker's
preview, in the compendium editor and in the character's note once picked. Code blocks are
shown as plain code, and web pictures become links. The preview says what changed.

**Fixed by the owner:** it covers every entry, the user's own books included. Inline code stays,
`dice: 8d6` included, apart from Dataview's inline queries, which start with `=` or `$=`, and the
unsafe forms in **Settled by the owner**, 3. Vault pictures still show. The compendium file is never
changed. The preview shows exactly what the character gets.

## Settled by the owner

1. **Templater's `<% %>` is stopped** (**Math and Templater**).
2. **Dataview's inline `=` queries are stopped**, as `$=` is. The brief named `$=` alone, and this
   extends it (**Dataview's inline queries**).
3. **Inline code holding a web picture, a loading tag, one of the math commands or a Templater command
   may change.** So may the few harmless forms criterion 6 lists. All other inline code stays (**Two
   ideas**).
4. **A vault picture written by reference, `![Map][m]`, may be rewritten as `![Map](map.png)`**
   (**Pictures and web content in markdown**).
5. **The `<` of a tag that never ends, a closing one too, is always written `&lt;`**, with no condition, so `HP <half` is
   written `HP &lt;half`. It reads the same in prose, and shows in inline code (**HTML**).

## Smallest version

Drop the `!` from web pictures, drop the language from code blocks, break `=` and `$=`,
and show every HTML tag that is not on a short harmless list as text. One note, "Some of this text was
changed." It gives up: a pressable link for `<img>` and `<iframe>` (their address would be
text), the counted notes, the math and Templater rows, and the special case for a picture
inside a link. It is as safe for everything else. **Not recommended:** it misses decision 3 for
HTML, and `<iframe>` is how Obsidian's own help says to embed a web page.

## Design

### Where the rule lives

- **`src/parse/safe-text.ts`**, new and pure, takes over `safeBody` from `entry-template.ts`:

  ```ts
  interface TextChanges { blocks: number; scripts: number; queries: number; web: number; pictures: number; tags: number; math: number; commands: number }
  interface SafeText { text: string; changes: TextChanges }
  function safeText(text: string): SafeText;   // a body
  function safeName(name: string): SafeText;   // one line, for the record's heading
  ```

  Reading a tag and judging an address are separate jobs. Give each a module of its own in
  `parse/` if the file would otherwise do three things (`docs/PATTERNS.md` §1).
- **`entryBody` returns `safeText` of the filled text.** So the layout's own template goes
  through the rule too, and so does anything two fields make only once they are joined.
- **`drawInertProse` takes a `SafeText`, not a string.** Raw text then does not compile, and a
  fourth caller cannot forget the rule. `compendium-entry-page.ts` and
  `compendium-value-field.ts` pass `safeText(value)`.
- **One string serves the preview and the note.** `pickRecord` makes `body` once. The picker
  already keeps that record, draws its `body` and writes the same one. `PickedRecord` gains
  `changed: TextChanges`, the name's and the body's added together.

### What an entry puts outside the `sheet` block

Read from the code at 85a2366:

| Part | Where it goes | Covered |
| --- | --- | --- |
| Name | `### <name>` in the note (`appendRecord`, `parse/records.ts`). Obsidian draws that heading as markdown in the note's own view. The sheet draws it as text with wikilinks | **Yes, `safeName`** |
| Prose fields | The body | Yes |
| Text, number, list and toggle fields named by the template | The body | Yes, as part of the filled text |
| The same fields mapped to a record's field | The `sheet` block, one line each after a key (`refusedText` refuses a line break). Drawn as text or an input, never as markdown | Not needed for code or the web. Templater reads them, below |
| Modifiers, with their labels and notes | The `sheet` block, through the same gate. Drawn as text | The same |
| `Compendium entry` | The `sheet` block. An id, checked when read | Not needed |

Everything else an entry shows (rows, filters, notices, facts) is set as text. The only
`MarkdownRenderer` calls that see an entry are `drawInertProse` and the sheet's own pass over
the stored body.

Where `safeName` changes a name, the preview lists it first among the fields, as **Name**,
since the row above still shows the file's spelling.

### Two ideas that hold the rule up

1. **What is dangerous is changed wherever it stands, inside code too.** Whether a line is
   inside a code block depends on the reader, and Obsidian's differs from CommonMark in ways
   nobody has written down. If the rule skipped "code", every disagreement would be a way
   through. `safeBody` already escapes headings inside a block for this reason. The reading of
   blocks (`open-fence.ts`) only chooses between two safe spellings.
2. **Read whole and make a link, or escape.** Where a form can be read without doubt it becomes
   a link. Where it cannot, its first character is escaped, which is safe under any reader and
   keeps every word.

The cost of the first: a web picture or loading tag *shown as an example* inside code is
changed too. Inline code that holds none of these, and is not a Dataview query, reads and acts as it
did.

**The rule is not to grow.** Where the build or a review finds a form that is hard to turn into a link
safely, it is shown as text, with its note, and gets no special case of its own. If that changes a row
of **Before and after**, the row is corrected here and the owner is told at the land stop.

**The rule repeats until nothing changes**, so twice is the same as once by construction, and
anything the rewriting itself creates is caught. Each step removes an opener (`![`, a loading tag, a
language, the start of a query), and what it writes itself holds none: `!`, `` ` ``, `~`, `$`, `<`,
`|` and brackets are percent-encoded in an address it spells out, and written as numeric entities in
an `<a>`'s text.

**It always ends, and never grows without limit.** After ten times, a text that still changes comes
out as its own words, with every mark markdown acts on written as an entity: safe, and the same a
second time. No text of any test needs more than three. What is written out again is limited too:

- **An address that holds `![` is never written out**, since each time would make a new picture.
- **Pictures by reference may add at most four times the text's length, and 1,000 characters.** Past
  that they are escaped, or shown as text without their address.
- **A tag with more than ten addresses is shown as text**, since each link repeats the tag's words.

### Code blocks

**What may stand before a line's text** is spelled once (`src/parse/text-marks.ts`), for fences,
queries and definitions alike: blank space, and any number of `>`, list markers (`-`, `+`, `*`, `1.`,
`1)`), a task's box (`[ ]`, `[x]` or any one character) and a footnote's `[^1]:`. Blank space is all
that JavaScript's `trim` removes, a non-breaking space included, since a plugin trims code before it
reads it.

`<run>` is three or more backticks or tildes. A **fence line** is any line that, after those, holds
a run followed by something. After a backtick run, that something holds no backtick.

- **Where `open-fence.ts` says the line opens a block**, at any depth, it becomes its prefix and
  its run. The language and anything after it go. The app never showed them as text.
  `open-fence.ts` gains a way to ask this inside a quote or list, which its state already knows.
- **Anywhere else** (inside another block, indented four columns, or behind a task's box), the run gets a backslash
  in front, as a `sheet` line inside a block does today. A bare run there would close the
  outer block.
- **So no fence line keeps a language, wherever it is.** A block Obsidian sees and we do not
  still has none. A block we see and Obsidian does not has nothing live in it.
- **A line that starts with inline code in three or more backticks**, such as ```` ```js a``` b ````, is
  inline code to CommonMark, and might open a block in Obsidian. Its runs are shortened to one
  backtick, or to two where the code holds one: `` `js a` b ``. The code element and its text are
  the same, and a plugin reads the same thing, but no reader can take it for a fence. Where neither
  length is free, or the run is not closed on that line, the run gets a backslash.
- **HTML code.** A `<code>` or `<pre>` with attributes becomes `<code>` or `<pre>`, as a fence loses its
  language, since `class="language-x"` may be all a code block handler looks for. A `<pre>` and the
  `<code>` in it count as one block. One that holds an address outside the vault, or that markdown
  would not read as a tag, goes by the rule for any other tag. One left open is shown as text, since a
  browser starts an open `<code>` again in every block after it, and an open `<pre>` takes in the next
  entry of the note.
- **A block's first text must not be a Dataview query.** Dataview reads inline queries in whole code
  blocks by default (`inlineQueriesInCodeblocks: true` in its `settings.ts`), so a *plain* block
  that starts with `$=` or `=` still runs. The first line with text after a line that is only a run,
  and a line indented four columns, get a backslash before a leading `=` or `$=`.

### Dataview's inline queries

Dataview takes every `code` element, trims it, and runs it if it starts with `$=` (JavaScript) or
`=` (a query, on by default). A query draws its answer as markdown, so one can build a web picture
from pieces: `` `= "!" + "[](https://…)"` ``. Each gets a backslash, `\$=` or `\=`, in these places:

- **After a backtick run**, with only spaces, line breaks and `>` between.
  **Not after a run that closes inline code**, or `` `AC` = 15 `` would change. A run counts as closing only
  where every reader must agree. From the last blank line to the end of its own line, each line holds
  an even number of runs, all of one length, and none of `\`, `<`, `$`, `%`, `|` or `[`, and the run is
  an even one on its line. In doubt the backslash is added. After a closing run it does not show,
  and it is not counted where the run is an even one on its line. So `` see [[A]], `AC` = 15 `` is
  written `` see [[A]], `AC` \= 15 `` and reads as it did.
- **At the start of a block**, as above, and for `$=` at the start of any line, after whatever may stand
  there.
- **In HTML, straight after a `<code>` tag**, as `&#92;`, which every reader draws as a backslash. A plain
  one would not do: outside an HTML block markdown takes it away, and Dataview would then see the
  query. It is added only where the element's own first words, decoded, start a query. Where a query
  could come first some other way, after a tag or a mark of markdown's, the `<code>` is
  shown as text. **So is one whose end may be hidden from some reader**, since it would then stay open over
  the lines after it: **one that does not end on its own line**, harmless or not, or that holds a backtick,
  `$`, `](`, `][` or `[[`, a backslash at its end, or any tag but a word's own style with no attribute. A
  backslash already there is not added twice.

A line that starts with two or more `=` is left alone outside a block: it underlines a heading, and no
query starts so. Code then
shows `\$= …` or `\= …`. Outside code the backslash does not show.

### Pictures and web content in markdown

**Every address is one of three kinds**, judged after decoding entities and backslash escapes,
removing spaces and control characters, and again after percent-decoding:

| Kind | Which | A picture, embed or loading tag with one |
| --- | --- | --- |
| **Vault** | No scheme and no leading `//` or `\\`. Also `data:image/…`, which holds the picture itself and asks nobody for it | Stays |
| **Web** | `http:`, `https:`, or two leading slashes in either direction, written as `https://` | Becomes a link |
| **Other** | Any other scheme: `javascript:`, `obsidian:`, `file:`, `data:text/html`. Also an address with a named entity the rule does not know | Shown as text, **never a link** |

A link is an invitation to press. Pressing `javascript:` or `obsidian:` could run something, and
`file:` can reach another computer on Windows, so the rule writes none. No file in a vault can hold
`:`, so no vault picture is caught.

- **Inline, web**, `![alt](address "title")`. The `!` goes. An address that already starts with
  `http://` or `https://` is otherwise left byte for byte. Any other spelling is written out decoded,
  so the link works.
- **Inline, other.** The `!`, both square brackets and the address's `:` each get a backslash:
  `\!\[Map\](file\://…)`. It reads as it was typed. Escaping the `!` alone would leave a live link, and
  leaving the `]` bare would let a `[` before it make one. The `:` stops a bare address from being
  turned into a link.
- **No alt text, or only a size:** the address is the text. A size after `|` goes.
- **`!` before it**, as in `Look!![a](…)`: that `!` gets a backslash, or it would make a new
  picture. Right after a `]`, the picture's own `!` gets one instead of going, or the two brackets
  would make a reference link.
- **A web picture inside a link**, `[![alt](picture)](page)`: two links, `[alt](page)` and then the
  picture's address. Links do not nest. In any other nesting the picture only loses its `!`. A picture that holds
  another picture or a link has its `!` escaped.
- **In a wikilink embed**, `![[https://…]]`: a link. With another scheme, every bracket is escaped, as
  above.
- **Reference-style**, `![alt][x]`, `![x][]`, `![x]`: always written inline, then treated as above:
  a picture for the vault, a link for the web, text for the rest. The definition stays where it is.
  If the text defines `x` more than once, the worst wins: other, then web. If it does not define
  `x`, the `!` is escaped, and the text reads the same. A footnote's label, `![^1]`, only has its `!`
  escaped, unless its definition leads out of the vault. **This is the one place a vault picture's
  spelling changes**: the whole note is one page in Obsidian's own view, so another picked entry
  could define the same label with a web address.
- **Doubt** means an alt text holding a backtick, `<`, `$`, `[[` or brackets that do not balance, or a
  second label holding a bracket, as in `![m][a[b]]`. Which address is the picture's cannot be told
  then, so **the `!` is always escaped, a picture in the vault included**: it shows as a link, and is
  counted. Where any `](…)` before the next blank line, or any definition in the text, is of another
  scheme, every bracket and colon from the picture to that blank line is escaped, which reads as it was
  typed.
- **Obsidian's comments.** `!%%x%%[a](https://…)` is a picture if the app takes comments out before
  it reads the rest, and nobody has written down whether it does. So the text is also read with its
  `%%…%%` comments removed. If the rule finds anything there, headings aside, every comment's marks
  are escaped, `\%\%x\%\%`, and the comments show as text. Both marks are escaped, since the closing
  one alone would open a comment over what follows. For the same reason a `%%` with no other to close
  it is escaped, and shows.

A vault picture, a wikilink, an address in angle brackets, a reference link and any link the author
wrote, whatever its scheme, are not touched.

### HTML

Obsidian says it sanitizes HTML and draws no markdown inside it, but not what it removes. The
rule relies on neither. It looks at every `<` followed by a letter, inside another tag's
quotes too, and reads a tag as a browser does: either case, with `/` as a space, and values quoted,
unquoted or encoded.

**A tag that does not end on its own line is shown as text**, whatever it holds. In a quote or a list the
marks of its next line are part of it to a browser and not to markdown, and either may end before the tag
does. **Nor is a blank line its end**: markdown starts another block there, which may be a closing tag or a
comment holding a `style`, and a browser joins the two into one tag. So its `<` always becomes `&lt;`,
whatever follows, and `HP <half` is written `HP &lt;half`. **So does the `<` of a closing tag that does not
end**, such as `</div title="`: a browser would take in the next record's heading, up to a quote mark, and
the quotes of what the player typed after it would pair differently. A tag with another `<` outside its quotes, or with
more than 50 attributes, is taken for one that does not end.

It is counted where markdown would have read a tag with a value in it. Where it would not, as in `HP <half`,
it reads the same and is not. Nor is one with no value, such as `<br` with its `>` on the next line, since
`HP <half` above a quote looks the same.

**A tag stays as it is when all of this holds:**

- its name is not one of `iframe`, `frame`, `frameset`, `object`, `embed`, `applet`, `portal`,
  `link`, `meta`, `base`, `style`, `script`, `noscript`, `template`, `svg`, `math`, `form`,
  `textarea`, `title`, `xmp`, `plaintext`, `noembed`, `noframes`;
- every attribute **with a value** is one of `class`, `id`, `title`, `alt`, `lang`, `dir`, `role`,
  `align`, `valign`, `width`, `height`, `colspan`, `rowspan`, `scope`, `span`, `start`, `value`,
  `type`, `name`, `size`, `color`, `face`, `border`, `cellpadding`, `cellspacing`, `bgcolor`,
  `datetime`, `open`, `checked`, `disabled`, `controls`, `loop`, `muted`, `rel`, `target`,
  `data-*` or `aria-*`; or `href` on an `a`; or `src`, `srcset` or `poster` with only vault
  addresses; or a `style` whose only functions are `rgb`, `rgba`, `hsl`, `hsla`, `calc`,
  `min`, `max`, `clamp` and `var`, with no backslash, `@` or comment;
- it is not a `<video>` or `<audio>` with no `src` of its own. A browser shows nothing of what is in
  one, so the link its `<source>` becomes could not be seen.

So `<br>`, `<sub>`, `<span style="color: red">` and `AC < 15` stay. A list of what is allowed is
used for attributes, not of what is banned, so `background`, `ping`, `srcdoc`, `xlink:href` and
one nobody thought of are all caught.

**A tag that does not stay becomes:**

- **one link for each address in it, where all of them are web**,
  `<a href="address">text</a>`. The text is its `alt`, else `title` or `aria-label`,
  else the address. It is HTML and not markdown because Obsidian draws no markdown inside an HTML block. A `srcset` or a `style` may give several. An `a`
  that cannot stay counts its own `href`;
- **its own source as text, where one is of another scheme or there is none**. The `<` becomes `&lt;`,
  since a backslash does nothing inside an HTML block. Within the tag, the other characters markdown
  acts on, and the `:` of another scheme, become entities too, so a link written inside an attribute
  does not come alive. A tag that is hard to make a link from is shown as text too: one with
  `/` for a space, with an unquoted value holding `=`, or with both a web and a vault address.

**A `<` behind a backslash is text to markdown already.** Where the tag may not stay, the two become
`&lt;`, so every word still shows, and nothing is noted. **A `<pre>` with no end, and a comment (`<!--`, or a `<!` with a letter after it) that does not end on its
own line, are shown as text**, since either could take in the rest of the note: a comment's `-->` is only
text once the quote, list or block it started in is over. An address in angle brackets is a link and no
tag, unless a browser would read a `style` or an event in it. One of those can start after a slash, or after
a quote that ends a value, so an address that holds a quote goes by the rule for tags.
`<https://h.example/Baldur's_Gate>` stays by that rule too, and one with a value, `<https://h.example/?q=it's>`,
is shown as text.

Closing tags that end on their line stay. Without an opening one they draw nothing. What was between the tags stays, so
an `<iframe>`'s or `<video>`'s own words now show, and `<style>` shows its rules as text.

### Math and Templater

**Math.** MathJax's `\style` and `\bbox` take any CSS by its own documentation, so
`$\bbox[background: url(https://…)]{x}$` may load a picture. `\mmlToken` sets attributes and
`\require` loads extensions. Each of the four gets a space after its backslash, which leaves it
unknown to MathJax. The pattern does not ask whether it is in math, so a path such as `C:\style` gets
one too. In the test vault neither `\style` nor `\bbox` loaded one (P4). The rule is one
pattern, and is kept.

**Math left open.** In Obsidian a line that starts with `$$` opens display math, under a line of text too,
unless some text and another `$$` follow on that line. A later line closes it only where **it has no `$` before
its final `$$`, and nothing but plain spaces after**, or is `$$$`. So `$$x$$`, `a $x$ b $$`, `\$5 $$`, and `$$`
with a tab or a no-break space after it, close nothing, and nor does a heading, a code block or a `$$` with text
after it. One that is not closed takes in every record after it. A list, a quote or a table that holds the math
ends it. In a list item, or straight under one with no blank line between, a blank line ends it too. All of this
was measured there (`src/test/display-math-forms.ts` holds each text).

- **All of a text's math stays, or none does.** Marks pair, so one that Obsidian reads otherwise changes what
  every mark after it is, and escaping only the last could open one that was closed. Unless every block surely
  ends, each `$$` that starts a line is shown as text, one in closed math or a code block included. Math in an
  entry is rare (9 of 58,870 sections of real notes hold a `$$`), so the rule is kept short and not exact.
- **Every `$` of a mark gets a backslash**, `\$\$`, and the text reads as it was typed. With one
  backslash the second `$` could pair with a later one. No note says it, as for a `%%` left open.
- **It is never closed for the author.** Where the guess is wrong, a `$$` added at the end would itself
  open math over the rest of the note, and a backslash only shows a mark.
- **In doubt**, beside math with no end: an opening mark of three or more `$`; another `$$` on the opening line, or
  a `$` between two on one line; a line that ends in `$$$` or in a `$$` straight after a backslash, before the end.
- **A tag or a list item, up to the next blank line.** Math under one has to end before that line. HTML hides a
  `$$` in it, as measured for `<br>` and `<div>` and not for `<b>Note</b>`, and the rule has no list of which tags
  do. A list, a quote or a code block that a tag stands above or starts, with no blank line between, puts all of
  the text's math in doubt, and so does a `<pre>` anywhere.
- **Math in a list item with a line under it that is not indented to the item**, since Obsidian reads that line
  as more of the math. The text of that kind in criterion 6 was drawn there as the rule leaves it: the note after
  it is safe, and the item draws odd math.
- `open-fence.ts` knows display math, so a fence in it neither opens nor closes a block. It also takes a line of
  nothing but a no-break space, or any other that is not a space or a tab, for a paragraph and no blank line, as
  CommonMark does: whether `2.` under it starts a list turns on that.
- A name is a heading, which ends its math, so `safeName` leaves it.

**Templater.** `<%` becomes `<\%`, which reads as `<%`.

- **Why.** Commands run when the user runs Templater or a folder trigger does, and in one more way.
  Its **Trigger Templater on new file creation** runs every command
  in a *new file's content*, and its documentation warns of "unknown / unsafe content". **Taking
  a snapshot creates a new file holding everything the character has** (`vault.create`,
  `src/snapshots.ts`). So with that setting on, pick then snapshot runs a stranger's command,
  with access to the whole vault and possibly the system.
- **What it takes.** Templater reads the raw note, the `sheet` block included. So `refusedText`,
  the one gate into the block, also refuses `<%`: `Range holds a Templater command, so Range is
  left blank.` and `A modifier holds a Templater command, so it was left out.`

### Order

1. `\r\n` and a lone `\r` become `\n`. A lone one is a line end in CommonMark, and today's split
   misses it. A NUL, which some readers drop and others show, becomes the `\ufffd` those show, in a name too.
   From here a line ends at `\n` and nothing else.
2. Tags, pictures, math left open, queries, math commands and Templater, over the whole text. Math left
   open comes before whatever reads code blocks, since it would take them in.
3. Line by line: fence lines, then `## ` and `### ` as today.
4. Outer blank space is trimmed, and an open block is closed, as today.
5. Again from 2 until nothing changes. Then, where the text holds `%%`, the reading without comments,
   and once more from 2 if that escaped any.

**Text with none of `!`, `<`, `` ` ``, `~~~`, `$=`, `=` at the start of a line's text, `\`, `$$` or `%%` skips
step 2.**
Every scan is linear, with nothing searched again from each opener.

### Before and after

`…` is `https://h.example`. "Same" means byte for byte.

| Form | Before | After |
| --- | --- | --- |
| Backtick block | ```` ```dataviewjs ```` | ```` ``` ```` |
| Tilde block | `~~~js title` | `~~~` |
| Longer fence | ````` ````js ````` | ````` ```` ````` |
| In a quote or callout | ```` > ```js ```` | ```` > ``` ```` |
| In a list | ```` - ```js ```` | ```` - ``` ```` |
| Deeper in a list | ```` 1. - > ~~~js ```` | ```` 1. - > ~~~ ```` |
| Inside another block | ```` ```js ```` | ```` \```js ```` |
| Indented four columns, outside a list | ```` ····```js ```` | ```` ····\```js ```` |
| `sheet` block | ```` ```sheet ```` | ```` ``` ```` |
| Block with no language | ```` ``` ```` | Same |
| Inline code in three backticks at a line start | ```` ```js a``` b ```` | `` `js a` b `` |
| HTML code block | `<pre><code class="language-js">` | `<pre><code>` |
| HTML code block that starts with a query | `<pre><code>= 1 + 1</code></pre>` | `<pre><code>&#92;= 1 + 1</code></pre>` |
| Plain block that starts with a query | `$= dv.x` or `= 1 + 1` | `\$= dv.x` or `\= 1 + 1` |
| Inline code | `` `dice: 8d6` `` | Same |
| Inline code before an equals sign | `` `AC` = 15 `` | Same |
| Inline query | `` `= 1 + 1` `` | `` `\= 1 + 1` `` |
| Inline JavaScript | `` `$= dv.x` `` | `` `\$= dv.x` `` |
| The same in HTML | `<code>&#36;= x</code>`, `<code>= 1 + 1</code>` | `<code>&#92;&#36;= x</code>`, `<code>&#92;= 1 + 1</code>` |
| Web picture | `![Map](…/m.png)` | `[Map](…/m.png)` |
| With a size | `![Map\|200](…/m.png)` | `[Map](…/m.png)` |
| No text | `![](…/m.png)` | `[…/m.png](…/m.png)` |
| Page or video | `![](https://www.youtube.com/watch?v=x)` | `[https://www.youtube.com/watch?v=x](https://www.youtube.com/watch?v=x)` |
| Starts with `//` | `![Map](//h.example/m.png)` | `[Map](…/m.png)` |
| Encoded | `![Map](https&#58;//h.example/m.png)` | `[Map](…/m.png)` |
| `file:`, in any case | `![Map](FILE://h.example/m.png)` | `\!\[Map\](FILE\://h.example/m.png)` |
| `javascript:` | `![x](javascript:run())` | `\!\[x\](javascript\:run())` |
| `obsidian:` | `![x](obsidian://open?vault=v)` | `\!\[x\](obsidian\://open?vault=v)` |
| Another scheme in an embed | `![[obsidian://open]]` | `\!\[\[obsidian\://open\]\]` |
| Reference, web | `![Map][m]` with `[m]: …/m.png` | `[Map](…/m.png)`, definition the same |
| Reference, another scheme | `![Map][m]` with `[m]: file:///m.png` | `\!\[Map\](file\:///m.png)`, definition the same |
| Reference, vault | `![Map][m]` with `[m]: map.png` | `![Map](map.png)`, definition the same |
| Reference, undefined | `Hurrah![sic]` | `Hurrah\![sic]`, which reads the same |
| Picture inside a link | `[![Map](…/m.png)](…/page)` | `[Map](…/page) […/m.png](…/m.png)` |
| Another scheme inside a link | `[![x](javascript:run())](…/page)` | `[\!\[x\](javascript\:run())](…/page)` |
| Picture inside a picture | `![![a](…/1.png)](…/2.png)` | `\![[a](…/1.png)](…/2.png)` |
| Web address in an embed | `![[…/m.png]]` | `[…/m.png](…/m.png)` |
| Split by a comment | `!%%x%%[Map](…/m.png)` | `!\%\%x\%\%[Map](…/m.png)` |
| `!` in front | `Look!![Map](…/m.png)` | `Look\![Map](…/m.png)` |
| Vault pictures and embeds | `![[map.png\|200]]`, `![Map](art/map.png)` | Same |
| `<img>` | `<img src="…/m.png" alt="Map">` | `<a href="…/m.png">Map</a>` |
| `<img>` in the vault | `<img src="art/map.png">` | Same |
| `srcset` | `<img srcset="…/1.png 1x, …/2.png 2x">` | `<a href="…/1.png">…/1.png</a> <a href="…/2.png">…/2.png</a>` |
| `<iframe>`, `<embed>`, `<object>` | `<iframe src="…/p"></iframe>` | `<a href="…/p">…/p</a></iframe>` |
| The same with another scheme | `<iframe src="javascript:run()"></iframe>` | `&lt;iframe src="javascript&#58;run()"></iframe>` |
| `<video>`, `<audio>`, `<source>`, `<track>` | `<video poster="…/p.png" controls>` | `<a href="…/p.png">…/p.png</a>` |
| `<input type="image">` | `<input type="image" src="…/b.png">` | `<a href="…/b.png">…/b.png</a>` |
| `<link>` | `<link rel="stylesheet" href="…/s.css">` | `<a href="…/s.css">…/s.css</a>` |
| `<style>` | `<style>@import url(…/s.css);` | `&lt;style>@import url(…/s.css);` |
| `<svg>` | `<svg><image href="…/m.svg"/></svg>` | `&lt;svg><a href="…/m.svg">…/m.svg</a></svg>` |
| `style` attribute | `<div style="background:url(…/b.png)">Hi</div>` | `<a href="…/b.png">…/b.png</a>Hi</div>` |
| `background` | `<td background="…/b.png">` | `<a href="…/b.png">…/b.png</a>` |
| Tag finished past a blank line | `<div`, a blank line, then `</div style="height:40px;background:url(…/b.png)">` | `&lt;div`, and the rest the same |
| Tag that reads as an address | `<xx:y/a="b"onclick=run()>` | `&lt;xx&#58;y/a="b"onclick=run()>` |
| Closing tag that never ends | `</div title="` | `&lt;/div title="` |
| A `<` before a word | `HP <half` | `HP &lt;half`, which reads the same |
| Harmless HTML | `H<sub>2</sub>O<br>`, `<span style="color: red">` | Same |
| Math that takes CSS | `$\bbox[…]{x}$` | `$\ bbox[…]{x}$` |
| Math left open | `$$x+1`, with no line after it that ends in `$$` | `\$\$x+1` |
| Math left open after some that ends | `$$`, `a`, `$$`, a blank line, `$$`, `b` | The same with `\$\$` for each mark |
| Math that ends | `$$x+1$$` | Same |
| Templater | `<% tp.x %>` | `<\% tp.x %>` |

`····` stands for four spaces.

### The notes

Counted from what the rule changed, in this order, each left out at none:

| Change | One | More |
| --- | --- | --- |
| Block with a language, or one starting with a query | `1 code block is shown as plain code.` | `3 code blocks are shown as plain code.` |
| `$=` in inline code | `1 inline Dataview script will not run.` | `2 inline Dataview scripts will not run.` |
| `=` in inline code | `1 inline Dataview query will not run.` | `2 inline Dataview queries will not run.` |
| Web address, one for each | `1 web picture or embed is shown as a link.` | `2 web pictures or embeds are shown as links.` |
| Picture or embed of another scheme, or in the vault and in doubt | `1 picture or embed does not show.` | `2 pictures or embeds do not show.` |
| Tag shown as text | `1 HTML tag is shown as text.` | `2 HTML tags are shown as text.` |
| Math | `1 math command is shown as text.` | `2 math commands are shown as text.` |
| Templater | `1 Templater command will not run.` | `2 Templater commands will not run.` |

Each says what a reader finds in its place. A block may never have run, and a math command runs nothing, so
those two say how they are shown. An inline script or query names Dataview, since other inline code stays. A
picture or embed "does not show", since one of another scheme becomes text and one in the vault and in doubt
becomes a link.

A query that starts a block is counted as the block, once. HTML code in doubt is counted as a tag shown
as text.
Not noted: a backslash or a shorter run of backticks that changes nothing a reader sees, a comment
shown by the rule above, since only text built to get past it reaches that, math left open, which reads as it was typed, and the heading escape
and the closing of a block, as today.

- **They live in `src/compendium-prose.ts`**, as `changeNotes(changes): string[]` beside
  `drawInertProse`. They hold a number, so `src/en.ts` cannot (`docs/PATTERNS.md` §1).
- **The picker** adds them to the end of the list that opens the preview, after `record.said`.
- **The editor** shows them above the drawn text of each long field, on an entry that is only to
  be read and under **Preview** in the form, where they follow what is typed. They wear the
  picker's list style. The editor shows one field at a time. What two fields make together
  shows only in the picker, where they are joined.
- **They are not a row's warning, and not in the notice after a pick.** Those say what a player
  must put right. Here nothing is missing, and a book with a picture in every entry would warn
  on every row.

Nothing else is new to look at. There is no new control or gesture, an entry with nothing to
change looks as it does today, and where the text cannot be drawn the safe text is shown as
written.

### What is still not covered

- **Other plugins that act on inline code**, such as a dice roller, by decision.
- **A picture the player typed by reference**, `![m]` or `![Map][m]`, in the same note, or in a record
  picked before this version. An entry may define `[m]: https://…` for a link of its own, and where it
  comes first in the note, that picture is then loaded from the web. It happens only in Obsidian's own
  view of the note, since the sheet draws each text by itself, and it runs no code. Closing it would
  mean rewriting every reference *link* in an entry, and ordinary links are to stay as they are.
- An inline query prefix, `=` or `$=`, that the user changed in Dataview's settings.
- Plugins that act on ordinary text, on every code block whatever its language, or on links, such
  as one that fetches an icon or a preview for each.
- **Links.** They stay as written, whatever their scheme, and pressing one can open a website or another
  app, or make another plugin act.
- What the user's own note holds when an entry embeds it.
- **A code block under a tag, or in a list item that starts with one.** Where the tag starts HTML, that may hide
  one end of the block and not the other, and the one left opens a block over what follows, a `$$` in it
  included. `open-fence.ts` does not tell HTML apart. **Most of these were so before math was read, and some
  were safe until then**: math that had taken in such a fence is in doubt, and as text it leaves the fence bare, as
  in `<div>`, a fence, a blank line, `$$ b`, a fence and `a $$`. That one was measured in Obsidian, and the limit is
  **accepted by the owner**: a text with both a tag and a code block may still leave the block open. But for the
  next limit, none was found without both. `<br>`, `$$`, `- $$`, an indented fence, a blank line and `x` is not one
  of them: drawn in Obsidian as the rule leaves it, it takes in nothing.
- **Math in a list item together with a code block at the margin under it**: `- $$`, a fence, a blank line and `- x`.
  Obsidian may read the fence as part of the math, which the blank line ends, so the closing fence that is added
  opens a block over what follows. It was so before math was read. Found at random, and not measured in Obsidian.
- **`$` between two `$$` on one line**, as in `$$\text{if $y$}$$`, was not measured. It is in doubt, so it shows as
  text, which is safe either way.
- Text typed on the sheet, and records picked before this version.

## Config fields

None.

## Data and file model

Nothing new is stored. A picked record's text is ordinary markdown and round-trips as any other
(Constraint 3). Notes, records already picked and compendium files are not read for this or
rewritten (Constraint 4). Saving in the compendium editor writes what was typed, not the safe
text. Nothing is evaluated (Constraint 1).

## What only the app can say

**No answer changes the rule**, so nothing has to be asked of the app before it is written, and one
session of the test vault is enough. The check prints what the app does with each **raw** form, from
the records typed by hand in its fixture. The answers are from the test vault, on 2026-12-26.

| | Question | Why either answer is safe | What the app does |
| --- | --- | --- | --- |
| P1 | Does a code block handler run on HTML `<code class="language-x">`? | The class goes | Yes, it runs |
| P2 | Does Obsidian open a block where our reader sees none (four spaces, `[^1]:`), or the reverse? | No fence line keeps a language | A block in a footnote opens. One indented four columns does not |
| P3 | Does a line such as ```` ```js a``` b ```` open a block? | No line starts with three backticks and a word | No |
| P4 | Do `\style` and `\bbox` load a `url()`? | Both are broken | Neither loads |
| P5 | Does a comment join the text on either side of it? | The text is read both ways | No, it does not join |
| P6 | Can the `<a href>` the rule writes be pressed? | If not, the address still loads nothing. The finding goes to the owner | Yes |

## Acceptance criteria

### Held by tests

- [x] 1. Every row of **Before and after** is a case in `safe-text.test.ts`, with its change count.
      Each case carries its row's name, and is held to the row's own code, so a row edited, added or taken
      out fails. So are upper case, tags over several lines, tags finished past a blank line, `/` for a space, single, missing and unclosed
      quotes, a tag inside another tag's quotes, encoded and backslashed addresses, each other
      scheme in each form, a `[` left open before one, a link inside an attribute, `\r` alone, and
      two fields that make a form only once joined.
- [x] 2. The layout's own template goes through the rule: a template holding a `js` block and a web
      picture gives neither.
- [x] 3. **Read by something else.** `src/test/markdown-reader.ts` reads a text with `markdown-it`,
      renders it, and reads the HTML with `parse5`. It lists each block with a language, each `code`
      whose trimmed text starts with `=` or `$=`, inline or in a block, each link with its address,
      and each element or attribute that loads an address outside the vault. It imports nothing from
      `src/parse/`.
- [x] 4. **The reader is not blind:** given each raw form in the table, it reports it.
- [x] 5. **At random**, from 300 fixed seeds through `src/test/chances.ts`, with more by an environment
      variable as `compendium-edit-random.test.ts` does. A text is joined from fragments of every
      form, tags left unfinished before a blank line with what would finish them, tags that read as an address, quote and list markers, stray delimiters, display math open and closed, and plain words. For each: the reader finds
      nothing in the output; a second pass changes nothing and counts nothing; every plain word is
      still there; no line matches a loose pattern for a fence or an indented query that ignores where it
      is; an entry after it in the note still shows; it has not grown past twelve times its length. **No `a[href]` the rule
      wrote has a scheme but `http` or `https`:** loading fragments carry a marker in their address that the
      author's own links do not, and no link with another scheme holds it. The reader also finds nothing
      in the output with its comments removed, or in one note, in either order, that holds two outputs
      and what a player typed between and after them. There every heading and the player's words still show, and
      the player's text would load something if an output changed where its quotes pair. **No display math is open
      at the end of an entry, or takes in the heading after it**, alone or in that note. `openMathIn` in the reader
      says so, with the rules measured in Obsidian and none of the rule's own code, and reads what was not measured both ways. It says nothing
      where a code block took the heading in first. That is counted by itself, where the text as written lost
      nothing: each such text has to hold a fence, with a tag or with math in a list item, and no more than one in 50 may be so
      (**What is still not covered**). An author is told of a code block left open exactly where a pick closes one,
      **but for a text with a tag the rule rewrites**, such as a `<pre>` with no end, since the report reads the text
      as it was written. There the report alone may be wrong, new with math: it may name a block that is not open,
      or, more seldom, leave out one that a pick closes.
- [x] 6. **Ordinary text is the same, byte for byte:** every prose value of the example compendium
      and the starters, and a page holding links of each kind, vault pictures, tables, callouts,
      footnotes, math, harmless HTML, `` `dice: 8d6` ``, `` `AC` = 15 `` twice on a line and after
      inline code on the line above, a heading underlined with `===` that ends in inline code,
      `AC < 15` and `$5 = 5 sp`. **The exceptions, each a case of its own:** a reference-style
      picture or an undefined `![label]`; a line that starts with `$=`, or with `=` after four
      spaces or a code block, or `=` after inline code in doubt (all read the same outside code); a
      line that starts with inline code in three or more backticks (the code's own text is the
      same); a `<` straight before a letter that starts no tag ending on its line, such as `HP <half` or
      `a<b`, or before a `/` and a letter, such as `</b` with its `>` on the next line, which reads the same in prose, but whose `&lt;` shows in inline code and in a code block, and
      in math, inline or in a `$$` block, draws an error ("Misplaced &") in place of the formula, as in `$a<b$`,
      while `$a < b$` is unchanged; a tag, an HTML comment or a `<code>` over several lines, however harmless, and a `<code>` whose
      end may be hidden, which show as text; a vault picture in doubt, which shows as a link; an example of a form above inside code; a `$$` that starts a line, as in `$$ is the
      price tier.` or a table's row with no `|` in front, which reads the same; closed math in doubt, in the second table below;
      a heading escaped, line ends and outer blank
      space trimmed, all as today. **And six that are harmless and still change**, since telling them from
      the harmful ones would take a rule of its own (**The rule is not to grow**):

      | Written | A reader sees |
      | --- | --- |
      | `` `vec![1, 2]` `` | `vec\![1, 2]` |
      | `` `100%%` `` | `100\%\%` |
      | `` `if x<y && z="q"` `` | `if x&lt;y && z="q"` |
      | `<https://a.b/c![x]>` | the same address with `\` before the `!`, which leads elsewhere |
      | `<https://a.b/?q=it's>` | the same as text, with the note of an HTML tag |
      | `$$` open between `<div>` lines | `\$\$`, since HTML shows a backslash |

      **Math that ends, and shows as text**, each line starting where `/` stands. **Every `$$` that starts a line of
      the text becomes `\$\$`**: math within one line too, as in `$$a$$ b`, other math that ends, and one in a code
      block or after four spaces, where the backslashes show.

      | Written | In doubt since |
      | --- | --- |
      | `$$ / a / $$ /  / $$ / b`, the first two marks | other math in the text is left open |
      | `<b>Note</b> / $$ / x /  / y / $$` | a blank line in it may end the HTML it is in |
      | `<br> / - a /  / $$ / x / $$`, and the same with `> a` or a code block for `- a` | what the tag stands above may be HTML |
      | `- <b>Fire</b> deals: /  / $$ / x / $$`, the math in the item or after the list | the item starts with a tag |
      | `- Fire / <b>Note</b> text /  / $$ / x / $$` | the list may end at the tag under it |
      | `$$ / x / $$ /  / <pre>q</pre>` | a `<pre>` in the text |
      | `- $$ / x / $$ /  / Then /  / $$ / y / $$` | math in a list item goes on in a line not indented to it |
      | `$$$ / x`, `$$ / a / $$$`, `$$a$$$` | three signs |
      | `$$ / a \$$ / $$` | a backslash in front of an end |
      | `$$ $$`, `$$\text{if $y$}$$` | nothing between the two, or a `$` |

      **Comments that show**, a note meant to be hidden included, since the text is not safe with them taken out:

      | Written | A reader sees |
      | --- | --- |
      | `%%a%% $$ x` | `%%a%% $$ x`, since the mark would then start the line |
      | `$$ / x %%b%% / $$ /  / %%c%%`, a comment in the math and one after it | both comments, and the math, with `\%\%b\%\%` in it |
      | `<b>N</b> / $$ / x / %%c%% / $$` | the math, with `\%\%c\%\%` in it |
- [x] 7. An entry whose name holds a web picture, `$=`, `=` in inline code and `<%` gets a safe
      heading, and the preview lists **Name**. An ordinary name is the same and lists none.
- [x] 8. The picker, the read-only page and the form's **Preview** each hand the renderer the safe
      text and show the notes. The picker's is the very string written to the note.
- [x] 9. `changeNotes` gives each sentence above for one and for two, in order, and none for none.
- [x] 10. The notes change no row's mark and no notice after a pick.
- [x] 11. A body typed on the sheet holding every raw form is stored as typed. A record already in a
      note keeps its bytes when another is picked beside it.
- [x] 12. Previewing, picking and saving leave the compendium file's text as it was, apart from what a
      save was asked to write.
- [x] 13. Text of 1 MB made of one opener repeated (`![`, `<a `, `` ` ``, `>`, `<code>`, `[`, `%%`, `$$`, and `$$` on every line, with text after it and without) takes
      at most 24 times what an eighth of it does, where a linear cost is 8 and a square one is 64. So
      does 200 KB of each other opener, of blank space before a query, line separators and a `style` of one
      word included, of tags that end together, of
      nested pictures and labels, of math that ends after a long line, and of many pictures by one long address, and a name of line separators.
- [x] 24. **Display math:** each text measured in Obsidian is a case. Those that took in the rest of the note
      have each `$$` that starts a line as text, and the harmless ones are unchanged but for those in criterion 6.
      Each is the same a second time. A chain of a thousand open marks is still words, and not entities.
- [x] 14. Opening the picker on 1,000 entries converts no more entries than it draws.

**Why these two packages.** `node_modules` holds no markdown parser that can be imported. VitePress
carries its own inside its bundle, and there are only the types and some helpers of others.
`markdown-it` is one package, follows CommonMark, adds tables, which split a line before inline code
is read, and gives a block's language and a picture's address as data. Its `validateLink` must be
set to accept everything, or it hides `file:` and `data:` addresses from the test. `commonmark`, the
reference reader, has no tables. `parse5` reads HTML as a browser does, which happy-dom does not
claim to. Both are development dependencies, MIT, approved by the owner, and pinned to an exact version
as the CodeMirror packages are.

- [x] 23. **Neither reaches `main.js`.** A test bundles `src/main.ts` in memory with esbuild, with the
      `external` list of `esbuild.config.mjs` and `metafile` on, and finds no input under
      `node_modules/markdown-it` or `node_modules/parse5`, nor `src/test/markdown-reader.ts`. The size of
      `main.js` before and after is given at the land stop.

### Speed

- [x] 15. Measured as `docs/features/compendium.md` Q6 was: headless Chrome, the real modal over the
      stub vault, 34,000 invented entries of about 46 MB, one in ten holding a block, a web picture
      and HTML. Before is 85a2366 in a separate worktree, after is this tree, 15 runs each, in turn.
      Medians for: open to first rows, all 100 rows, one letter typed to rows drawn, and the longest
      wait before a frame. **Pass:** each is within 10% or 1 ms of before, whichever is more, and
      making 100 rows' texts safe takes under 5 ms. The numbers go in this section.

**Passed**, on this Mac (Apple M5 Pro). 34,000 entries in 40 books, 44 MB, 15 runs each, in turn, each in
a Chrome of its own. All 100 rows came with the first ones every time. Medians, with the least and the
most in brackets:

| Step | Before | After |
| --- | --- | --- |
| Open to all 100 rows, files read for the first time | 233.5 ms (230.9 to 278.7) | 236.1 ms (233.2 to 302.6) |
| Longest wait before a frame, the same | 147.3 ms (136.6 to 172.2) | 147.2 ms (134.8 to 192.3) |
| Open to all 100 rows, files already read | 70.5 ms (63.9 to 80.3) | 72.3 ms (63.9 to 83.8) |
| Longest wait before a frame, the same | 71.8 ms (65.3 to 81.5) | 73.6 ms (65.3 to 85.2) |
| One letter typed to 100 rows | 8.6 ms (7.8 to 10.6) | 9.0 ms (8.6 to 10.7) |
| Longest wait before a frame, the same | 17.6 ms (16.8 to 34.0) | 17.3 ms (16.7 to 34.2) |

Making the texts of 100 rows safe took 0.9 ms, 1.3 at most, with one in ten holding the forms. Where
all 100 hold them it took 3.6 ms.

### Held by the harness

- [x] 16. The picker's preview, the read-only page and the form's **Preview**, each with all eight notes,
      at desktop width and 380, in both themes. The stub draws markdown as its source, which shows
      the safe text itself.

### Held by `npm run vault:check -- safe-entry-text`

- [x] 17. **Controls first.** The records typed by hand call the probe handler, reach the server and
      are seen by the query probe, once for `=` and once for `$=`. If any does not, the check fails,
      since a later zero would mean nothing.
- [x] 18. Every entry is previewed in the picker, opened in the compendium editor to be read, and drawn
      by the form's **Preview**. Then every entry is picked, each record is opened on the sheet, and the
      note is shown in Obsidian's reading view. No probe is called with an entry's text, and nothing
      from an entry reaches the server.
- [x] 19. In each place, no `img`, `iframe`, `video`, `audio`, `source`, `object`, `embed` or `link`
      under the drawn text has an address outside the vault, `performance.getEntriesByType('resource')`
      names none from an entry, each web form left an `a[href]`, no other
      scheme did, and the vault picture is drawn.
- [x] 20. The note's new records hold exactly the safe text, and each reads on the sheet as its preview
      did. The compendium files, and the records typed by hand, keep their bytes.
- [x] 21. Screenshots of the preview, the editor and a picked record in the four theme combinations.

**Passed in the test vault on 2026-12-26**, all six steps, with no button pressed twice. The tag finished past
a blank line made its request where it was typed by hand, and nothing from an entry did.

**Once, Preview of Tags did not open**, in the first run, on 2026-12-25. The cause is unknown, and it was
not seen in the later runs.

**How it watches.**

- **Two marks, `entry` and `control`,** stand in every address and in every block's own source, so what
  ran says whose it was.
- **Code.** Through `app.plugins.plugins.sheetsmith`, the check registers a handler for the language
  `sheetsmith-probe` that only records its source, and a post processor that records any `code`
  whose trimmed text starts with `=` or `$=`, which is Dataview's own test. The plugin is reloaded at the
  end, whatever happened, which removes both.
- **Requests.** The check starts a `node:http` server on `127.0.0.1` and writes its port into the
  fixture, so every web address in it is `http://127.0.0.1:<port>/entry/<form>-<run>.png`, or
  `/control/…` for the records typed by hand. A request is seen where it arrives, and nothing leaves
  the computer. The CLI answers one call at a time and cannot stream CDP's network events. An
  address starting with `//` takes the app's own scheme and never reaches the server, so criterion
  19's reading of the page covers it.

**One session, just before the land stop:** `safe-entry-text`, `compendium` and `compendium-entry-editor`,
with the owner asked to open the test vault first. A fix a failure calls for is made and re-run in
that same session.

### The vault fixture

Built by `node vault-check/safe-entry-text-fixture.mjs`, on `compendium-fixture.mjs`'s terms: only in
the throwaway vault, and over nothing already there. Its addresses name port 9, which no browser opens.
The check writes the files again with the port it listens on, and the runner puts them back. So a copy built
from an older script needs nothing for the check. To press through a form added since, delete the five files
and build them again.

- `Sheetsmith compendiums/Driftwood/system.json`: system `driftwood`, one kind `scrap` with `reach`
  (text), and `text`, `first` and `second` (prose).
- `Sheetsmith compendiums/Driftwood/strays.json`: book `strays`, marked as the user's only by the check
  of the form's **Preview**, which unmarks it after. One entry for each group: **Blocks**, **Halves**
  (`first` is `![The coast]`, `second` is `(http://…)`, joined by the template), **Inline**, **Math and
  commands**, **Named** (the forms in its name), **Pictures**, **Plain** (links, a vault picture,
  `` `dice: 8d6` ``, `` `AC` = 15 `` and harmless HTML), **References** and **Tags**, whose last form is a
  tag finished past a blank line. Every block's language is `sheetsmith-probe`.
- `Sheetsmith layouts/Safe entry text.sheetsmith`: one Record set, **Scraps**, of kind `scrap`, `Reach`
  from `reach`, body `{text}`, then `{first}{second}` in a paragraph of its own.
- `Characters/Safe entry text.md`: that layout, and one record typed by hand for each group, with the
  same raw forms at `/control/…`.
- `Attachments/safe-entry-text.png`: a small plain picture.
- **What to press:** **From compendium** in Scraps, then the row of **Blocks**: the preview opens with
  `8 code blocks are shown as plain code.` **Plain** says nothing and shows its picture. In **Pictures**, a link opens the browser only when pressed.

### At the land stop

- [x] 22. The owner sees the text before and after for each form, the screenshots, the table of what
      the app does with each raw form, the speed numbers, any row of **Before and after** the build
      changed, and every new sentence.

`npm test`, `npm run lint`, `npm run build` and `npm run docs:build` pass.

## Docs `/land-it` writes

**`docs/SPEC.md` §13**, after "Whether the plugin may write compendium files":

> - **Whether a compendium entry's text is trusted as the user's own is.** Obsidian draws it, so a stranger's file could run another plugin's code block or load a picture that reveals the reader's address, on a preview alone. **For trusting it:** it is ordinary markdown, and a dice or Dataview block in it can be useful. **Against:** the reader did not write it and cannot see what it holds before it is drawn.
>
>   Resolved: **no, for any book, the user's own included** (`docs/features/safe-entry-text.md`). Code blocks are shown as plain code. Pictures and other content from the web become links, and any other address outside the vault is shown as text. Inline code stays, a dice roll included, except Dataview's inline queries, which start with `=` or `$=`, and code that holds one of the forms above. Templater commands are broken too, since taking a snapshot can run them. The text changes when it is shown and when it is picked, never in the compendium's file, and one function makes both, so a preview is what the character gets. **It is not full protection:** other plugins that act on inline code, on ordinary text or on a link still do.

**`docs/SPEC.md` §3.4**, one sentence at the end of the paragraph on how an entry is identified:

> An entry's text is made safe when it is shown or picked: it runs no code block and loads nothing from the web (§13).

**`docs/features/compendium.md`**, "The result is made safe": step 1 becomes "**Everything that would
run or load is made plain** (`docs/features/safe-entry-text.md`), a `sheet` block included: a second
one would fail the record's read." The three steps stay three. "Prose opens a code block" in the
problems table is unchanged.

**`docs/features/compendium-entry-editor.md`**, the **Long text** row: "drawn as the picker draws
prose, made safe. Its links to notes in the vault do nothing there, and a link to the web opens when
pressed".

**`site/guide/compendium.md`**, in place of "Use only files you trust":

> **An entry's text is made safer before you see it.** Code blocks are shown as plain code and do not run. Pictures, videos and pages from the web become links, and load only if you open them. An embed that is neither from the web nor in your vault is shown as text. Pictures in your vault still show, apart from a few whose description holds a link to a note, or a mark such as a backtick or `<`, which become links. Templater commands do not run. In a formula, put a space after `<`, as in `$a < b$`, or the formula shows an error. The preview says what was changed, and a character gets exactly what the preview shows. The compendium's own file is never changed.
>
> **This is not full protection, so still prefer files from people you trust.** Some things are left as they are:
>
> - **Inline code**, unless it holds a web picture or something else named above, so a dice plugin can still use it. Only Dataview's inline queries and inline JavaScript, which start with `=` and `$=`, are stopped. If you changed either prefix in Dataview's settings, yours is not stopped.
> - **Links stay as written.** Pressing one can open a website or another app, or make another plugin act, so look at where a link goes before you press it.
> - **A picture you typed yourself by name**, such as `![map]`, with its address elsewhere in the note. A picked entry can give that name an address on the web, and the picture loads from there when you open the note as Markdown.
> - **Ordinary text and links that another plugin acts on by itself**, such as a plugin that fetches an icon for each link.
> - **What you type on a sheet yourself**, and anything picked before this version.

**`docs/BACKLOG.md`**, one row, plus whatever the build finds:

- A `$$` left open in an entry garbles the rest of the note in Obsidian's own view, as an open code
  block did. No data is lost and the sheet is not affected. Waiting for: a report, or the importer.
  (`%%` and `<!--` were in this row until the build, which shows them as text when left open.)
  **Fixed since**, and the row is gone (**Math left open**).

**`docs/PATTERNS.md` §2**, the line for `compendium-prose.ts`: it draws text made safe, and says what
was changed in it.

## Commit boundaries

1. `feat: Show a compendium entry's code blocks as plain code`. `safe-text.ts` with `safeBody` moved
   into it, the fence rule, Dataview's queries, `open-fence.ts`'s question, `SafeText` through
   `drawInertProse` and its three callers, `safeName`, the notes, and the tests with the two
   development packages.
2. `feat: Turn web content in a compendium entry into links`. Addresses, pictures, tags and math, with
   their rows of the table and the random test's fragments.
3. `feat: Keep a compendium entry's Templater commands from running`.
4. `test: Check safe entry text in the vault`. The check, its fixture and the harness views.
5. `docs: Record what a compendium entry's text may do`.

## Deliberately not doing

- **Changing the compendium file**, or offering to clean one.
- **A setting to turn it off**, or an exception for the user's own books. Decided.
- **A list of allowed block languages**, dice included. Decided.
- **Making text typed on the sheet safe**, or going back over records already picked.
- **Judging where a link leads**, or asking before one opens.
- **Loading a web picture on request**, or copying one into the vault.
- **The importer, dice rolling (§11), a `sheet` block typed by hand into a record's text, and the
  reader crash in the backlog.** Out of scope by the brief.
