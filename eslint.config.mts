import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

/**
 * The refusal that keeps `src/standalone/` out of the plugin.
 *
 * `standalone/` draws a sheet outside the app for the harness and the
 * documentation site (`docs/features/user-docs-site.md`). Nothing `main.ts`
 * reaches may import it, so the bundle stays byte-identical whatever the site
 * needs. One object, spread into **every** `no-restricted-imports` block that
 * matches a file in `src/`: flat config replaces a rule's options per matched
 * file rather than merging them, so a block of its own would silently lose to
 * whichever of those comes later for the files they cover.
 */
const STANDALONE_REFUSAL = {
	group: ['**/standalone/**', '**/standalone'],
	message:
		'src/standalone/ is for the harness and the documentation site, never the plugin. Nothing main.ts reaches may import it (docs/features/user-docs-site.md).',
};

/**
 * Why a component may not reach the registry.
 *
 * Worse than importing a sibling directly: `getComponent` hands back every
 * component at once, and it makes index.ts import a module that imports it
 * back.
 */
const REGISTRY_MESSAGE =
	'A component must not import the component registry. It is how every other component becomes reachable, and it makes index.ts import a file that imports it back. Nothing outside a component needs to know that component exists.';

/**
 * The severity and options both sentence-case rules run with, set once.
 *
 * Read off `recommended` rather than restated, and applied below to the call-site
 * rule as well as the module rule, so the project's effective setting for both is
 * this one value. **An override goes here**, never as a later `rules` entry for
 * either rule alone: that would leave the other on the old options, and the two
 * would disagree about a CamelCase token or a brand. Throws rather than falling
 * back, because a fallback would be a second copy nothing keeps in step.
 */
const SENTENCE_CASE: unknown = (() => {
	const entry = [...obsidianmd.configs.recommended]
		.map((config) => config.rules?.['obsidianmd/ui/sentence-case'])
		.find((rule) => rule !== undefined);
	if (entry === undefined) {
		throw new Error('obsidianmd recommended no longer sets ui/sentence-case');
	}
	return entry;
})();

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'esbuild.config.mjs',
		// Build scripts, treated like esbuild.config.mjs above.
		'styles.build.mjs',
		'styles.build.d.mts',
		'vitest.config.ts',
		'version-bump.mjs',
		'versions.json',
		'main.js',
		'harness/dist',
		'harness/shots',
		// Node scripts, not plugin source: outside tsconfig's project, which is
		// what the type-aware parser needs, and never bundled into main.js.
		'harness/*.mjs',
		'cdp/*.mjs',
		'vault-check/**/*.mjs',
		'vault-check/out',
		// The documentation site's Node scripts, on the same footing as the
		// harness's above, and what its build and shots write.
		'site/*.mjs',
		'site/.vitepress/dist',
		'site/.vitepress/cache',
		'site/.generated',
		'site/shots',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// Both sentence-case rules from one value (`SENTENCE_CASE` above).
		rules: { 'obsidianmd/ui/sentence-case': SENTENCE_CASE },
	},
	{
		// Text a user reads at more than one site lives in `src/en.ts`, one copy
		// each, because the call-site sentence-case rule reads only a literal
		// written at the call and a shared constant passes it unread
		// (docs/PATTERNS.md §1). This is the plugin's own rule for a module of
		// strings, which it ships in `recommendedWithLocalesEn` rather than
		// `recommended`.
		files: ['src/en.ts'],
		rules: { 'obsidianmd/ui/sentence-case-locale-module': SENTENCE_CASE },
	},
	{
		// Hard constraint (CLAUDE.md): the formula engine must never evaluate
		// an expression as code. Layouts are shareable files, so evaluating one
		// is a code-injection vector, and Obsidian's plugin review rejects it.
		// Formulas go through the parser in src/formula/, always.
		rules: {
			'no-eval': 'error',
			'no-implied-eval': 'error',
			'no-new-func': 'error',
		},
	},
	{
		// The standalone boundary for every other file in `src/` that is not a
		// test. Ahead of the two blocks below that restrict imports too, so that
		// for their files theirs wins, and each of them repeats the refusal.
		files: ['src/**/*.ts'],
		ignores: ['src/standalone/**', 'src/test/**', 'src/**/*.test.ts'],
		rules: {
			'no-restricted-imports': ['error', { patterns: [STANDALONE_REFUSAL] }],
		},
	},
	{
		// And `standalone/` itself takes nothing from the app and nothing from
		// `src/test/`, so which `obsidian` it runs against is its host's choice
		// rather than its own. Both hosts do choose the stub: the harness
		// imports it, and the site aliases `obsidian` to it, because the
		// components it draws need the DOM helpers the stub installs. That is
		// in their configuration, never written into this folder.
		files: ['src/standalone/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: 'obsidian',
							message:
								'src/standalone/ must not import obsidian: it draws a sheet where there is no app.',
						},
					],
					patterns: [
						{
							group: ['**/test/**', '**/test'],
							message:
								'src/standalone/ must not import from src/test/: the documentation site bundles it.',
						},
					],
				},
			],
		},
	},
	{
		// Hard constraint (CLAUDE.md): parsing and formula evaluation stay free
		// of the Obsidian API so they run under vitest without launching the
		// app, and so a parser bug is reproducible in a unit test. Anything
		// needing the vault belongs in a view or service.
		files: ['src/parse/**/*.ts', 'src/formula/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [STANDALONE_REFUSAL],
					paths: [
						{
							name: 'obsidian',
							message:
								'src/parse and src/formula must stay pure so they are testable without Obsidian. Move vault access into a view or service.',
						},
					],
				},
			],
		},
	},
	{
		// **The harness is down to one exemption, and it is the one that is about
		// the harness rather than about the code in it.**
		//
		// `prefer-create-el` is gone because the nine sites it was covering moved
		// onto the *global* `createEl` and `createDiv`, which return an element
		// with no parent — see `src/create-element-sites.test.ts`'s header for
		// why that was available all along and looked as though it was not.
		//
		// `no-unsupported-api` is gone because `settings-panel.ts` now says what
		// it is doing: `requireApiVersion('1.13.0')` around the `update()` call,
		// which is the guard the rule looks for. The old exemption argued the
		// rule was asking a not-shipped file about a constraint it did not live
		// under. True, and it was still the wrong answer — the file was reaching
		// past the declared floor silently, and a reader had to find a comment in
		// this config to learn that it was deliberate.
		//
		// What is left is `no-nodejs-modules`, which is genuinely about the
		// harness being a Node-run instrument and never bundled into main.js.
		files: ['harness/**/*.ts'],
		rules: {
			'obsidianmd/no-nodejs-modules': 'off',
		},
	},
	{
		// Hard constraint (docs/PATTERNS.md §1): nothing outside a component
		// may know that component exists, so a component must never import a
		// sibling. Shared behaviour is extracted to a module named for what it
		// does — the painters and gesture modules on the allowlist below —
		// never reached for through another component.
		//
		// Stated as an allowlist rather than a list of the component files, so
		// a component added tomorrow is restricted without anyone remembering
		// to come back here. A new *shared* module is the deliberate edit.
		files: ['src/components/**/*.ts'],
		ignores: [
			// The registry imports all five to register them. That is its job.
			'src/components/index.ts',
			// A test imports its own subject, and a shared-behaviour test
			// drives two components over the same cases on purpose (§1).
			'src/components/*.test.ts',
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
								/*
							 * What a component may take from the app, as an
							 * allowlist rather than a convention.
							 *
							 * `setIcon` is on it because the delete control draws
							 * Obsidian's trash icon and taking the app's icon beats
							 * copying it. Nothing else is, and the two reasons are
							 * in PATTERNS §2: nothing for vault access, and nothing
							 * that needs a DOM at import time.
							 *
							 * Checked rather than written down, because the cost of
							 * the first import was invisible until it was paid. The
							 * stub is the whole of `obsidian` under vitest and it
							 * installed DOM helpers on load, so three
							 * node-environment test files — the registry contract,
							 * the reset flow, the worked examples — failed on import
							 * the moment a component reached it. Adding a name here
							 * is the decision; inheriting the precedent is not.
							 */
							group: ['obsidian'],
							allowImportNames: ['setIcon'],
							message:
								'A component may take only `setIcon` from obsidian. Anything needing the vault or an App belongs in a view or a service and reaches the component through RenderContext; anything else has to be argued here first, because the stub is what tests import and it needs a DOM (docs/PATTERNS.md §2).',
						},
						{
							// Both spellings of a sibling. `no-restricted-imports`
							// matches the import string literally, so restricting
							// './*' alone left '../components/pool' passing clean —
							// and that is the spelling that arrives by copy-paste
							// out of a test or out of src/editor/, where it is the
							// normal way to name this folder.
							group: [
								'./*',
								'../components/*',
								'!./column-types',
								'!./level-ring',
								'!./card-face',
								'!./linked-text',
								'!./modifier-breakdown',
								/*
								 * **Added deliberately, which is what this tier means.**
								 * `modifier-form.ts` is a shared component-layer surface
								 * and not a component: it is in no registry, declares no
								 * `ComponentDefinition`, imports nothing from `obsidian`
								 * and touches no file — it is the markup of the form a
								 * modifier glyph opens, beside `card-face.ts` and
								 * `linked-text.ts`. Table was its one consumer when it was
								 * added and Record set's `modifier` field is the second, with
								 * the form's options unchanged to admit it — so the entry is
								 * the record of an atomicity argument later vindicated by
								 * reuse, in that order. What forced the split was neither:
								 * `table.ts` was already 2450 lines and the form is a
								 * second job in it (PATTERNS §1).
								 */
								'!./modifier-form',
								/*
								 * **The reading a value pill shows once modifiers are
								 * applied**, shared by Card and Card set. In no registry,
								 * declaring no `ComponentDefinition`, importing nothing
								 * from `obsidian` and touching no file: it turns a stored
								 * value and an `effective` formula into a number or into
								 * nothing. On the list for *reuse* rather than atomicity,
								 * unlike `modifier-form` above — four policies had a copy
								 * in each component, and PATTERNS §1's one-step tier
								 * extracts a policy on the second consumer because a guard
								 * test over two copies could only assert they still agree.
								 */
								'!./effective-value',
								'!./stored-flag',
								/*
								 * **The filler a sample fills a config with**, shared by the
								 * six components that declare a `sample`
								 * (`docs/features/preview-sample-values.md` §2). The same
								 * tier as `column-types.ts` and `stored-flag.ts` directly
								 * above and below it: in no registry, declaring no
								 * `ComponentDefinition`, importing nothing from `obsidian`
								 * and touching no file — it holds a number sequence, a
								 * spelling and two rules about them, which is a policy, and
								 * PATTERNS §1's one-step tier extracts a policy rather than
								 * letting six components each keep their own idea of what a
								 * placeholder looks like.
								 */
								'!./sample-values',
								/*
								 * **What a typed value stored as text means, before any
								 * formula runs**, shared by Table and Record set. Added
								 * deliberately on `effective-value.ts`'s own terms: in no
								 * registry, declaring no `ComponentDefinition`, importing
								 * nothing from `obsidian` and touching no file. Three rules
								 * had a verbatim copy in each component — what a blank
								 * numeric field is worth, what a typed number is clamped to,
								 * and what an unresolved computed value reads as — and
								 * PATTERNS §1's one-step tier extracts a policy on the second
								 * consumer, because the only thing a guard test over two
								 * copies could assert is that they still agree. The drift is
								 * not hypothetical: the first rule decides what
								 * `sum(spells, Level)` and `sum(inventory, Weight)` are
								 * adding up.
								 */
								'!./typed-value',
								/*
								 * **What a component may accept as a picture, and why a
								 * body cannot be one**, shared by Image and Passport.
								 * Added deliberately, on `effective-value.ts`'s terms
								 * rather than `modifier-form.ts`'s: in no registry,
								 * declaring no `ComponentDefinition`, importing nothing
								 * from `obsidian` and touching no file. It is here for
								 * *reuse* at two consumers rather than three, because
								 * what is shared is a policy — a predicate and the two
								 * sentences it refuses with — and PATTERNS §1's one-step
								 * tier extracts one on the second consumer. The drift is
								 * a *sentence*: a design pass softening the remote
								 * refusal in one copy leaves the other sending the reader
								 * somewhere else, which is the failure
								 * `isolation.test.ts` already scans refusal clauses for.
								 */
								'!./embed-rule',
								/*
								 * **What a compendium entry becomes in a list of records**,
								 * shared by Record set and the layout editor, whose reports and
								 * worked example read the rules a pick is written by. In no
								 * registry, declaring no `ComponentDefinition`, importing
								 * nothing from `obsidian` and touching no file: one component
								 * imports it, for a second job in `record-set.ts`.
								 */
								'!./picked-record',
								/*
								 * **What is set up wrongly for a whole list that picks**, on
								 * `picked-record.ts`'s own terms: one component imports it,
								 * and the layout editor says the same sentences.
								 */
								'!./picked-setup',
								/*
								 * **The one sentence a fenced component says about a
								 * wikilink**, shared by Record set and Passport. Added on
								 * `embed-rule.ts`'s own terms and for the same tier: a
								 * *sentence* is a policy, so it extracts on the second
								 * consumer rather than the third, and `record-set.ts`'s own
								 * comment already states the rule — two copies of it is one
								 * design pass away from saying two things, which is what
								 * `isolation.test.ts` scans for by clause. The two words that
								 * differ arrive as arguments, so the module knows neither
								 * that a record nor that a passport exists.
								 */
								'!./fenced-link',
								/*
								 * **A picture in a box, the field that changes it, and every
								 * reason there is no picture**, shared by Image and Passport.
								 * The painter beside `embed-rule.ts` and the reason that one
								 * was not enough: extracting the predicate and leaving its
								 * application duplicated is §1's `roundSum` mistake, and 33
								 * byte-identical lines is what it looked like here. The
								 * two-consumer rung was also unavailable — `image.test.ts`
								 * drives five gesture cases the second copy had no equivalent
								 * for, which is `arm-to-confirm.ts`'s entry verbatim.
								 */
								'!./picture-frame',
								/*
								 * **A painted level ring, made into a control**: its ARIA, its
								 * tooltip, its touch route and its presses. In no registry,
								 * declaring no `ComponentDefinition`, importing nothing from
								 * `obsidian` and touching no file. On the list for *reuse* on
								 * `effective-value.ts`'s terms and at four consumers rather
								 * than two — Table, Track, Record set and Roster — which is
								 * one past the rung PATTERNS §1 stops arguing at. What was
								 * drifting is not hypothetical: one of the four bound its
								 * touch route under a predicate the others did not have, and
								 * three computed a word for an unnamed flag that no branch
								 * could reach. Beside `level-ring.ts` rather than inside it,
								 * because the painter has a consumer whose two states are
								 * about the layout rather than about a character.
								 */
								'!./ring-control',
								/*
								 * **The mark on a value something has noted**, and the
								 * door onto its account, shared by Card (through
								 * `card-face.ts`), Table and Roster
								 * (`docs/features/modifier-notes.md`). In no registry,
								 * declaring no `ComponentDefinition`, touching no file,
								 * and taking only `setIcon` from `obsidian`. On the list
								 * for *reuse* at three consumers, which is PATTERNS §1's
								 * extraction line met exactly: the glyph, the count in the
								 * name and the twin are one control on three surfaces.
								 */
								'!./note-mark',
								/*
								 * **A door onto a value's read-only account**: the `info`
								 * button, its twin and its popover, with the class, the
								 * name and the words the caller's. Shared by the note mark,
								 * a ring's state door and a dropdown's door, three
								 * consumers, which is PATTERNS §1's extraction line met
								 * exactly (`docs/features/text-value-modifiers.md`). In no
								 * registry, declaring no `ComponentDefinition`, touching no
								 * file, and taking only `setIcon` from `obsidian`.
								 */
								'!./account-door',
								/*
								 * **A ring a modifier set**: the drawn mapping, its words
								 * for the stored level, the popover a press that moves
								 * nothing on screen opens, and the door onto the account
								 * (`docs/features/non-number-modifiers.md`). Shared by
								 * Table, Roster and Track, three consumers, which is §1's
								 * extraction line met exactly. In no registry, declaring no
								 * `ComponentDefinition`, touching no file, and taking only
								 * `setIcon` from `obsidian`.
								 */
								'!./state-ring',
								/*
								 * **What a row's levels and flags are once a modifier may
								 * set them**: which columns are states, how a change names
								 * each, and how a row's scope reads them, shared by Table
								 * and Roster on PATTERNS §1's one-step tier for a policy
								 * (`docs/features/non-number-modifiers.md`). In no registry,
								 * declaring no `ComponentDefinition`, importing nothing from
								 * `obsidian` and touching no file.
								 */
								'!./row-states',
								/*
								 * **How wide a Record set's summary line is before it
								 * fits**, estimated from its declared fields
								 * (`docs/features/record-set-stacking-tiers.md`). On
								 * `modifier-form.ts`'s terms, for atomicity at one
								 * consumer: in no registry, declaring no
								 * `ComponentDefinition`, importing nothing at all and
								 * touching no file. It is a width model with its own
								 * measured constants and unit tests, which is a second job
								 * in `record-set.ts` (PATTERNS §1), and it is pure so that
								 * its estimate can be held against the harness's numbers
								 * without a DOM.
								 */
								'!./record-line-fit',
								/*
								 * **A fenced record's typed fields as data, and the
								 * controls that edit one**, shared by Record set and Stat
								 * block (`docs/features/character-forms.md`). Moved out of
								 * `record-set.ts` on PATTERNS §1's two-consumer rung rather
								 * than copied: what a record stores, how its ceiling is
								 * worked out and what a reset writes are rules about the
								 * note's bytes, and the name, number, modifier and body
								 * controls are one gesture each on two surfaces. In no
								 * registry, declaring no `ComponentDefinition`, touching no
								 * file, and taking only `setIcon` from `obsidian`.
								 */
								'!./record-fields',
								'!./record-controls',
								/*
								 * **A stat block form's body zones, drawn**: a table, a list
								 * of features or a block of text under each heading, and
								 * the drift no zone owns (`docs/features/stat-block-zones.md`).
								 * On `modifier-form.ts`'s terms, for atomicity at one
								 * consumer: drawing three kinds of zone on two faces is a
								 * second job in `stat-block.ts`, whose job is a list of
								 * records under a picker. In no registry, declaring no
								 * `ComponentDefinition`, touching no file, and taking only
								 * `setIcon` from `obsidian`.
								 */
								'!./stat-block-zones',
								/*
								 * **A Stat block's briefs**: one pressable card per form on
								 * In play while no form is on
								 * (`docs/features/stat-block-in-play-polish.md` §4). On
								 * `stat-block-zones.ts`'s terms, for atomicity at one
								 * consumer: drawing the brief list, its names and its colour
								 * rules is a second job in `stat-block.ts`. In no registry,
								 * declaring no `ComponentDefinition`, importing nothing from
								 * `obsidian` and touching no file.
								 */
								'!./stat-block-briefs',
								/*
								 * **What a Stat block zone's key, heading and columns may be**,
								 * shared by the component's configuration check and the zone
								 * editor, each phrasing its own sentence around one predicate
								 * (`docs/features/stat-block-zones.md`). On `typed-value.ts`'s
								 * terms: a predicate shared is one copy (PATTERNS §1). In no
								 * registry, declaring no `ComponentDefinition`, importing
								 * nothing from `obsidian` and touching no file.
								 */
								'!./zone-rules',
								/*
								 * **Which modifier groups a value is in**, and how a
								 * component publishes that, shared by Card, Card set,
								 * Table and Roster (`docs/features/table-row-modifier-target.md`
								 * D4). On PATTERNS §1's one-step tier for a policy: a row's
								 * own list adding to its component's default is one rule
								 * four components apply, and four copies could only be
								 * tested for still agreeing. In no registry, declaring no
								 * `ComponentDefinition`, importing nothing from `obsidian`
								 * and touching no file.
								 */
								'!./member-groups',
								/*
								 * **The chip list a group target is chosen in**, shared by
								 * the sheet's modifier form and the layout editor's groups
								 * fields (D11, D12), so the two cannot disagree about how a
								 * group is added or removed. In no registry, declaring no
								 * `ComponentDefinition`, importing nothing from `obsidian`
								 * and touching no file.
								 */
								'!./group-chips',
								/*
								 * **The three stamps a snapshot compare finds a part,
								 * its name and a derived number by**
								 * (`docs/features/snapshot-compare.md` § How a component
								 * takes part): an attribute each and one writer each,
								 * shared by Card set, Record set, Table and the card
								 * face, and read by the view's compare pass. A spelling,
								 * so §1's one-step tier puts it in one place. In no
								 * registry, declaring no `ComponentDefinition`,
								 * importing nothing and touching no file.
								 */
								'!./compare-part',
								/*
								 * **The merge of parts added since into a frozen
								 * list**, the one placement rule Card set, Record set
								 * and Table share for a part only today's layout has.
								 * Pure: no DOM, in no registry, declaring no
								 * `ComponentDefinition`, importing nothing.
								 */
								'!./compare-merge',
								/*
								 * **The mark on a box marked whole**, the one rule
								 * Card and Pool share for when *Now X* is said. Pure:
								 * no DOM, in no registry, declaring no
								 * `ComponentDefinition`, importing only types.
								 */
								'!./compare-whole',
								/*
								 * **What a cell or a field is worth to a sort, by type**,
								 * shared by Table and Record set
								 * (`docs/features/sorted-entries.md` D2). On
								 * `typed-value.ts`'s terms, whose readings it reuses: a
								 * policy shared by two consumers is one copy (PATTERNS §1),
								 * and two copies would let a sort and a `sum()` disagree
								 * about what an entry is worth. In no registry, declaring no
								 * `ComponentDefinition`, importing nothing from `obsidian`
								 * and touching no file.
								 */
								'!./sort-reading',
								/*
								 * **The sort button, its panel, the direction words and the
								 * sentence**, shared by Table and Record set (D7, D8). On
								 * `arm-to-confirm.ts`'s and the add control's terms: its
								 * words and the key shape are policy, so one copy for two
								 * components, with every class name passed in by the
								 * caller. In no registry, declaring no
								 * `ComponentDefinition`, touching no file, and taking only
								 * `setIcon` from `obsidian`.
								 */
								'!./sort-control',
								/*
								 * **The names a row declares and gives no value, and why**,
								 * shared by the four components with rows
								 * (`docs/features/field-change-conditions.md`, 2). A policy
								 * on `stored-flag.ts`'s terms: two copies would let a list
								 * and a table give one fault two reasons. Pure: in no
								 * registry, declaring no `ComponentDefinition`, importing
								 * only types.
								 */
								'!./unread-names',
								'!../components/column-types',
								'!../components/level-ring',
								'!../components/card-face',
								'!../components/linked-text',
								'!../components/modifier-breakdown',
								'!../components/modifier-form',
								'!../components/effective-value',
								'!../components/stored-flag',
								'!../components/sample-values',
								'!../components/typed-value',
								'!../components/embed-rule',
								'!../components/fenced-link',
								'!../components/picture-frame',
								'!../components/ring-control',
								'!../components/note-mark',
								'!../components/account-door',
								'!../components/state-ring',
								'!../components/row-states',
								'!../components/record-line-fit',
								'!../components/record-fields',
								'!../components/record-controls',
								'!../components/stat-block-zones',
								'!../components/stat-block-briefs',
								'!../components/zone-rules',
								'!../components/member-groups',
								'!../components/group-chips',
								'!../components/compare-part',
								'!../components/compare-merge',
								'!../components/compare-whole',
								'!../components/sort-reading',
								'!../components/sort-control',
								'!../components/unread-names',
							],
							message:
								'A component must not import another component. Move the shared behaviour into a module named for what it does — a sibling painter, or src/interaction/ — and import that from both.',
						},
						STANDALONE_REFUSAL,
					],
					// The registry named by its directory rather than its file.
					// './index' and '../components/index' are caught by the
					// patterns above; '.' and '../components' resolve to the same
					// module and are not — and reaching the registry is the worst
					// version of this rule's failure, since `getComponent('pool')`
					// hands back every sibling at once.
					//
					// Under `paths`, which matches an import string exactly,
					// because as a *pattern* a bare '.' matches every relative
					// import in the file and silently cancels the negations that
					// keep the shared painters importable. That was measured, not
					// assumed: with '.' in the group above, './level-ring' and
					// './card-face' were both reported restricted.
					paths: [
						{
							name: '.',
							message: REGISTRY_MESSAGE,
						},
						{
							name: '../components',
							message: REGISTRY_MESSAGE,
						},
					],
				},
			],
		},
	},
	{
		// The one test that renders the settings tab, and it renders it twice on
		// purpose: through `update()`, which is Obsidian 1.13's path, and through
		// `display()`, which is the only path below it and dead code above.
		//
		// So both rules fire for the same reason and neither is about shipped
		// code. `no-unsupported-api` reads `update()` against `minAppVersion`
		// 1.9.0, which is the floor the fallback exists to serve;
		// `no-deprecated` reads the deliberate call to that fallback. A test that
		// covered only the path its own floor allows would leave the other
		// untested, which is the failure this file exists to prevent.
		files: ['src/settings.test.ts'],
		rules: {
			'obsidianmd/no-unsupported-api': 'off',
			'@typescript-eslint/no-deprecated': 'off',
		},
	},
	{
		// `execCommand('insertText')` is deprecated with no replacement, and it
		// is the only write that keeps a textarea's native undo stack: a probe
		// in Chromium showed one `setRangeText` leaves undo able to do nothing
		// at all (docs/features/prose-field-editing.md). A prose field is where
		// a reader expects Cmd-Z to work, so the deprecated call is the right
		// one here. One file and one rule, argued here rather than inline, and
		// one sanctioned call: `ownerDocument.execCommand('insertText', ...)` in
		// `replace`. Any other deprecated member reaching this file is not
		// covered by this argument and should be argued on its own.
		files: ['src/interaction/markdown-typing.ts'],
		rules: {
			'@typescript-eslint/no-deprecated': 'off',
		},
	},
	{
		// Test scaffolding. The obsidian stub exists precisely to implement
		// the helpers these rules ask code to use, so telling it to use them
		// is circular; tests build fixtures with the standard API for the
		// same reason components do.
		files: ['src/test/**/*.ts', 'src/**/*.test.ts', 'site/**/*.test.ts'],
		rules: {
			'obsidianmd/prefer-create-el': 'off',
			'obsidianmd/prefer-instanceof': 'off',
			// Tests run under vitest in Node and are never bundled into
			// main.js, so the mobile-compatibility rule is asking about a
			// constraint they do not live under. Reading a fixture — or
			// styles.css, to assert a cascade the DOM tests cannot see — is
			// exactly what a test is allowed to do.
			'obsidianmd/no-nodejs-modules': 'off',
			// Same circularity as above, one level further in: the stub *is* the
			// Obsidian API these rules police. `Vault.delete` exists because the
			// real one does and `FileManager.trashFile` is implemented in terms
			// of it, and installing `createFragment` is by definition a write to
			// global scope.
			'obsidianmd/prefer-file-manager-trash-file': 'off',
			'obsidianmd/no-global-this': 'off',
			// The same circularity a third time. `require-display` asks every
			// `PluginSettingTab` subclass below a 1.13 floor to implement
			// `display()`, and the subclasses here are fixtures: a case builds a
			// throwaway tab to hand the stub's renderer a definition. The rule is
			// right about the shipped tab, which does implement it, and has no
			// opinion worth having about a class that exists for one assertion.
			'obsidianmd/settings-tab/require-display': 'off',
		},
	},
);
