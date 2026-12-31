import { ESLint } from 'eslint';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

/** `src/`, for the one check here that is a scan rather than an eslint case. */
const SRC = fileURLToPath(new URL('..', import.meta.url));

/*
 * The rules about what a component may import, driven through eslint itself.
 *
 * Two of them: no sibling component, and only `setIcon` from `obsidian`.
 *
 * docs/PATTERNS.md §1 marks "no component imports a sibling component" as
 * [checked], and CLAUDE.md tells every session that eslint enforces it. This is
 * the test that makes those two statements true, and it exists because they
 * were not: the rule restricted the pattern './*' only, so
 * `import { pool } from '../components/pool'` passed clean. That is not an
 * exotic spelling — it is how src/editor/ and the tests name this folder, so it
 * is what arrives on a copy-paste.
 *
 * Worse, `.` and `../components` both resolve to the registry, and reaching the
 * registry is the strongest form of the violation: `getComponent('pool')` hands
 * back every sibling at once.
 *
 * A rule that half-holds is the case a review is told never to leave standing,
 * and the reason it stood is instructive: when the rule was added it was
 * verified — with one import, in one spelling, which passed. Enumerating the
 * spellings is the only way this stays honest, so they are enumerated here
 * rather than in a comment.
 */

const RULE = 'no-restricted-imports';

/** Both resolved from this file, so the test does not depend on the cwd. */
const REPO = fileURLToPath(new URL('../../', import.meta.url));
const AS_COMPONENT = fileURLToPath(new URL('./pool.ts', import.meta.url));

/**
 * One instance for the whole file, rather than one per call.
 *
 * What it saves is the flat config, resolved once per file instead of once per
 * lint: a warm case drops from 25ms to 16ms. Stated per case on purpose — the
 * rosters below grow, and a total derived from how many cases there are today
 * is a number that goes stale without anybody touching this line. Worth
 * having, and not what the flake was.
 *
 * What it does **not** save is the type-aware program, which is worth recording
 * because it is the obvious reading of the same line.
 * `parserOptions.projectService` looks per-instance and is not: typescript-eslint
 * holds the service in its own module state, so the per-call instances shared
 * one already. Measured, the cold first lint costs the same either way — which
 * is why the hook below exists as well.
 */
const eslint = new ESLint({ cwd: REPO });

/**
 * Lint a snippet as though it were a component.
 *
 * The path has to be a file the TypeScript project already knows, because the
 * shared config resolves types through `projectService` and a made-up path
 * fails to parse. `pool.ts` stands in for any component; the rule is scoped to
 * the folder, not to the file.
 */
async function lintAsComponent(source: string): Promise<string[]> {
	const [result] = await eslint.lintText(`${source}\n`, {
		filePath: AS_COMPONENT,
	});
	const parseErrors = (result?.messages ?? []).filter((m) => m.ruleId === null);
	// Otherwise an unparseable snippet reports no restricted imports and the
	// assertion below reads as "allowed" when nothing was examined at all.
	expect(parseErrors.map((m) => m.message)).toEqual([]);
	return (result?.messages ?? [])
		.filter((m) => m.ruleId === RULE)
		.map((m) => m.message);
}

/** Every spelling that reaches a sibling, or the registry that holds them all. */
const FORBIDDEN = [
	"import { pool } from './pool';",
	"import { pool } from '../components/pool';",
	"import { getComponent } from './index';",
	"import { getComponent } from '../components/index';",
	"import { getComponent } from '.';",
	"import * as registry from '../components';",
];

/** Shared modules a component is meant to reach, in both spellings. */
const ALLOWED = [
	"import { paintLevelRing } from './level-ring';",
	"import { TOTALLED_TYPES } from './column-types';",
	"import { isFlagSet } from './stored-flag';",
	"import { isFlagSet } from '../components/stored-flag';",
	"import { TOTALLED_TYPES } from '../components/column-types';",
	"import { formatDerived } from './card-face';",
	"import { paintLinkedText } from './linked-text';",
	"import { modifierBreakdown } from './modifier-breakdown';",
	// The form a modifier glyph opens: a shared component-layer surface, in no
	// registry and declaring no component. Added to the allowlist deliberately,
	// which is what that tier means.
	"import { renderModifierForm } from './modifier-form';",
	// The reading a value pill shows once modifiers are applied: four policies
	// Card and Card set had a copy of each, extracted on the second consumer
	// because drift between two copies of a policy is the whole risk (§1).
	"import { effectiveReading } from './effective-value';",
	"import { effectiveReading } from '../components/effective-value';",
	// The filler a sample fills a config with: a number sequence, a spelling and
	// two rules about them, shared so the canvas reads as one system rather than
	// as six authors' idea of a placeholder (§1's one-step tier).
	"import { sampleNumber } from './sample-values';",
	"import { sampleNumber } from '../components/sample-values';",
	// What a typed value stored as text means before any formula runs: three
	// policies Table and Record set had a copy of each, and the first of them
	// decides what an aggregate over either is adding up (§1's one-step tier).
	"import { typedValue } from './typed-value';",
	"import { typedValue } from '../components/typed-value';",
	// What a component may accept as a picture, and why a body cannot be one:
	// one predicate and two refusal sentences, shared by Image and Passport.
	// A policy, so §1's one-step tier extracts it on the second consumer — and
	// the thing that would drift is a *sentence*, which is what the refusal-clause
	// scan below already exists to catch.
	"import { embedRefusal } from './embed-rule';",
	"import { embedRefusal } from '../components/embed-rule';",
	// The one sentence a fenced component says about a wikilink, shared by
	// Record set and Passport. A sentence is a policy, so §1's one-step tier
	// extracts it on the second consumer — and this is the class the clause scan
	// below exists for, so leaving it duplicated would have been the finding.
	"import { fencedLinkRefusal } from './fenced-link';",
	"import { fencedLinkRefusal } from '../components/fenced-link';",
	// A picture in a box, the field that changes it, and every reason there is
	// none. `embed-rule.ts` shared the predicate; this shares its application,
	// which is the half §1 says drifts (`roundSum`).
	"import { renderPictureFrame } from './picture-frame';",
	"import { renderPictureFrame } from '../components/picture-frame';",
	// How wide a Record set's summary line is before it fits: Record set's private
	// half, on `modifier-form.ts`'s atomicity terms at one consumer (PATTERNS §2).
	// A width model with measured constants and unit tests is a second job in
	// `record-set.ts`, and kept pure so it is tested without a DOM.
	"import { fitTier } from './record-line-fit';",
	// What a compendium entry becomes in a list of records, and the sentence for
	// each thing left out: shared by Record set and the layout editor, whose
	// reports and worked example read the rules a pick is written by.
	"import { pickRecord } from './picked-record';",
	// What is set up wrongly for a whole list that picks, and the counts the layout
	// editor's report shares, so both say one sentence (`docs/features/compendium.md`).
	"import { setupOf } from './picked-setup';",
	"import { fitTier } from '../components/record-line-fit';",
	// Which declared names a row gives no value, and why no condition reads one: the
	// four components with rows owe the engine one answer in one wording (§1's policy tier).
	"import { unreadNames } from './unread-names';",
	"import { unreadNames } from '../components/unread-names';",
	// A fenced record's typed fields as data, and the controls that edit one:
	// Record set's, moved out when Stat block became the second consumer, on
	// §1's two-consumer rung rather than copied (`docs/features/character-forms.md`).
	"import { recordEntries } from './record-fields';",
	"import { recordEntries } from '../components/record-fields';",
	"import { drawRecordBody } from './record-controls';",
	"import { drawRecordBody } from '../components/record-controls';",
	// A stat block form's body zones, drawn: Stat block's private half, on
	// `modifier-form.ts`'s atomicity terms at one consumer (PATTERNS §2).
	"import { drawZone } from './stat-block-zones';",
	"import { drawZone } from '../components/stat-block-zones';",
	// A Stat block's briefs on In play: Stat block's private half, on the same
	// atomicity terms at one consumer (`docs/features/stat-block-in-play-polish.md`).
	"import { drawBriefs } from './stat-block-briefs';",
	"import { drawBriefs } from '../components/stat-block-briefs';",
	// What a Stat block zone's key, heading and columns may be: one predicate
	// each, phrased by the configuration check and the zone editor alike.
	"import { zoneKeyFault } from './zone-rules';",
	"import { zoneKeyFault } from '../components/zone-rules';",
	// A painted level ring, made into a control: its ARIA, its tooltip, its touch
	// route and its presses. Added deliberately, and at four consumers rather
	// than two — Table, Track, Record set and Roster — which is one past where
	// §1's ladder stops arguing. The painter stays beside it rather than absorbing
	// this, because it has a consumer whose two states are a fact about the
	// *layout* — the editor's sample says whether a level shows a mark — where
	// every state here is a fact about a character's level.
	"import { bindRingControl } from './ring-control';",
	"import { bindRingControl } from '../components/ring-control';",
	// The mark on a value something has noted, shared by Card, Table and Roster:
	// three consumers, which is §1's extraction line met exactly.
	"import { renderNoteMark } from './note-mark';",
	"import { renderNoteMark } from '../components/note-mark';",
	// A door onto a value's read-only account, shared by the note mark, a ring's
	// state door and a dropdown's door: three consumers, §1's extraction line.
	"import { renderAccountDoor } from './account-door';",
	"import { renderAccountDoor } from '../components/account-door';",
	// A ring a modifier set, shared by Table, Roster and Track: three consumers,
	// §1's extraction line met exactly (`docs/features/non-number-modifiers.md`).
	"import { stateRing } from './state-ring';",
	"import { stateRing } from '../components/state-ring';",
	// A row's levels and flags, shared by Table and Roster on §1's one-step tier.
	"import { overlayRowStates } from './row-states';",
	"import { overlayRowStates } from '../components/row-states';",
	// Which modifier groups a value is in, shared by Card, Card set, Table and
	// Roster on §1's one-step tier for a policy
	// (`docs/features/table-row-modifier-target.md` D4).
	"import { rowGroups } from './member-groups';",
	"import { rowGroups } from '../components/member-groups';",
	// The chip list a group target is chosen in, shared by the sheet's form and
	// the layout editor, so the two cannot disagree (D11, D12).
	"import { renderGroupChips } from './group-chips';",
	"import { renderGroupChips } from '../components/group-chips';",
	// The three stamps a snapshot compare finds a part, its name and a derived
	// number by: an attribute and one writer each, shared by Card set, Record
	// set, Table and the card face.
	"import { stampComparePart } from './compare-part';",
	"import { stampComparePart } from '../components/compare-part';",
	// The merge of parts added since into a frozen list, shared by the same
	// three components' `compare`.
	"import { mergeAddedParts } from './compare-merge';",
	"import { mergeAddedParts } from '../components/compare-merge';",
	// The mark on a box marked whole, shared by Card's and Pool's `compare`.
	"import { wholeMark } from './compare-whole';",
	"import { wholeMark } from '../components/compare-whole';",
	// What a cell or a field is worth to a sort, and the sort button with its
	// panel and its words: both shared by Table and Record set, a policy each,
	// so §1's one-step tier (`docs/features/sorted-entries.md` D2, D7).
	"import { storedReading } from './sort-reading';",
	"import { storedReading } from '../components/sort-reading';",
	"import { drawSortControl } from './sort-control';",
	"import { drawSortControl } from '../components/sort-control';",
	"import { MODIFIED_CLASS } from '../components/modifier-breakdown';",
	"import { paintLinkedText } from '../components/linked-text';",
	"import { paintLevelRing } from '../components/level-ring';",
	"import { bindEditable } from '../interaction/editable';",
	"import { showPopover } from '../ui/popover';",
	"import { ComponentDefinition } from '../types';",
];

/** What a component may take from the app, and what it may not. */
const FROM_OBSIDIAN = {
	allowed: ["import { setIcon } from 'obsidian';"],
	refused: [
		// An App is the route to the vault, and a component is handed its data.
		"import { App } from 'obsidian';",
		// The shared confirmation. A component has no App to open one into, which
		// is the reason the delete gesture arms instead (UI.md §9).
		"import { Modal } from 'obsidian';",
		"import { Notice } from 'obsidian';",
		"import { TFile } from 'obsidian';",
		// Even alongside the allowed one: the allowlist is per name, not per file.
		"import { setIcon, Modal } from 'obsidian';",
		"import * as obsidian from 'obsidian';",
	],
};

/*
 * Build the type-aware program before any case is timed.
 *
 * The first lint in the process parses tsconfig and every file it references,
 * and that cost is the whole of why this file used to go red about one
 * full-suite run in three. Measured: 1.3s with the file running alone, ~2.5s
 * inside a full suite on an idle machine, and 5.6-6.3s with the machine loaded
 * — past vitest's 5s default, which is the failure. Every later call reuses the
 * warm program and returns in about 16ms.
 *
 * It used to land on whichever case happened to lint first, and the file was
 * green only because that one case carried a 20s timeout of its own — a green
 * that renaming, reordering or `.only`-ing a case takes away, since every other
 * case here runs on the default. So the guard that makes §1's no-sibling-import
 * rule [checked] was one edit away from going red for a reason with nothing to
 * do with what it asserts. A hook charges the cost once, where it is paid, and
 * leaves every case warm: under the load that reds the 5s default, the slowest
 * case measures 144ms.
 *
 * The cost of a hook is that it runs for any case in the file, so a run
 * filtered to the source scans below pays for a program they do not use. That
 * is ~1.3s once, against a case timing out on a machine that was merely busy.
 */
beforeAll(async () => {
	// Any snippet warms it, and this one names no import at all, so the only
	// thing it can go red on is the program failing to build.
	await lintAsComponent('export const warm = 1;');
}, 60_000);

describe('a component cannot import a sibling', () => {
	it.each(FORBIDDEN)('refuses %s', async (source) => {
		expect(await lintAsComponent(source)).not.toEqual([]);
	});
});

describe('a component can still import what it is meant to', () => {
	it.each(ALLOWED)('allows %s', async (source) => {
		expect(await lintAsComponent(source)).toEqual([]);
	});
});

/**
 * Every `.ts` file under `dir`, and which of them `matches`.
 *
 * **It returns the count as well as the hits, and every caller asserts a floor on
 * it.** §10's rule is that a test which could pass vacuously must assert it is
 * testing something, and an absence scan is the shape most exposed to it: the
 * whole assertion is `toEqual([])`, which an empty walk satisfies perfectly. A
 * missing directory throws, so the realistic failure is *narrowing* rather than
 * zeroing — this file moving one level down would silently scan a subtree and go
 * on reporting green over whatever it no longer reads, while `PATTERNS.md` §2
 * cites it as the thing making a rule [checked].
 *
 * `skipTests` because two of the three callers are about what *shipping* code
 * reaches for, and a test file standing in for another layer is entitled to
 * spellings the layer it doubles owns.
 */
function scan(
	dir: string,
	matches: (source: string) => boolean,
	skipTests = false,
): { files: number; hits: string[] } {
	let files = 0;
	const hits: string[] = [];
	for (const name of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, name.name);
		if (name.isDirectory()) {
			const inner = scan(path, matches, skipTests);
			files += inner.files;
			hits.push(...inner.hits);
			continue;
		}
		if (!name.name.endsWith('.ts')) continue;
		if (skipTests && name.name.endsWith('.test.ts')) continue;
		files += 1;
		if (matches(readFileSync(path, 'utf8'))) hits.push(name.name);
	}
	return { files, hits };
}

describe('the app\'s own menu is imported in the files src names', () => {
	/*
	 * **The `Menu` import was gone from `src/` entirely, and it is back in exactly
	 * the files named here**; this test holds that list. The layout editor's tree
	 * opens the app's own menu from each row (`docs/features/layout-editor-tree.md` §5), and
	 * that is the job the menu is for: a list of commands, each a title, an icon
	 * and a click, with nothing to fill in. What the paragraph below rules out is
	 * a *form* in a menu, and the tree's is not one. So the scan names the files
	 * admitted rather than dropping the check: a further import is still a
	 * decision somebody has to make here, and the next floating form on a sheet
	 * still goes red.
	 *
	 * **What it said before the tree, which still governs everything else.**
	 * It lived in `ui/check-menu.ts`, which was the only shape available while the
	 * modifier cell's popup was Obsidian's own menu: `Menu` closes on selection and
	 * `MenuItem` takes a title, an icon and a click, so it hosts no controls at all
	 * — and the cell now opens a *form* with six labelled controls in it.
	 * `ui/anchored-panel.ts` is plain DOM, so nothing imports it any more.
	 *
	 * A source scan rather than an eslint case, because what is being checked is an
	 * *absence across a folder* and not a rule about one file: eslint can refuse an
	 * import in `components/`, and `src/ui/` sits outside that restriction on
	 * purpose. This is the check that would go red if the next floating surface
	 * reached for the menu again.
	 */
	/*
	 * **And the sheet's Reset triggers menu, a second admission.** The header
	 * action opens a list of trigger names, each a title and a click
	 * (`docs/features/placed-trigger-buttons.md` § The menu): the job the menu is
	 * for, as the tree's is, and no form.
	 *
	 * **And the compendium editor's `[...]`, a third**, which starts a game or an
	 * import and opens the game's settings: commands again, with nothing to fill in
	 * (`docs/features/compendium-editor-layout.md`, **The left side**).
	 *
	 * **And the `[...]` of a book and of an entry in that editor, a fourth**, with
	 * **New entry** of an empty book, which one module draws: a new entry of each kind
	 * the book has none of, and **Allow editing** (the same document, **A book's page**,
	 * **A read-only entry's page**). Commands too.
	 */
	it('imports Menu and MenuItem in no file under src but the tree\'s row moves, the trigger menu and the compendium editor\'s game bar and lists of commands', () => {
		// The import statement, never the word: `Menu` appears in prose in several
		// headers arguing why it is *not* used, and a scan that matched those could
		// never go green.
		const imported = (source: string): boolean => {
			for (const match of source.matchAll(
				/^import\s*\{([^}]*)\}\s*from\s*'obsidian';/gm,
			)) {
				const names = (match[1] ?? '').split(',').map((one) => one.trim());
				if (names.includes('Menu') || names.includes('MenuItem')) return true;
			}
			return false;
		};
		const { files, hits } = scan(SRC, imported);
		// The floor is the breadth: `src/` holds well over a hundred `.ts` files, so
		// a walk that read a subtree instead would fail here rather than reporting
		// green over whatever it stopped reading.
		expect(files).toBeGreaterThan(100);
		expect(hits).toEqual(['compendium-game-bar.ts', 'compendium-more.ts', 'tree-moves.ts', 'trigger-menu.ts']);
	});
});

describe('a ResizeObserver is made only in the view\'s fit modules', () => {
	/*
	 * `docs/PATTERNS.md` §5, "A `ResizeObserver` belongs to the view": one per
	 * view per job, owned by the view, observing what a render stamped or drew.
	 * A component that made its own would leave one observer per card per render
	 * with nothing to disconnect it, since a rebuild replaces its DOM without
	 * telling it. The lifecycles are held in `view/headline-fit.test.ts` and
	 * `view/switch-fit.test.ts`; this is what holds that there are no others.
	 *
	 * Code only, comments stripped: the word appears in prose where the view and
	 * the fit module say why they are shaped this way. Shipping code only, since a
	 * test stubbing the constructor is entitled to name it.
	 */
	it('names ResizeObserver in code in no file under src but view/headline-fit.ts and view/switch-fit.ts', () => {
		const named = (source: string): boolean =>
			/\bResizeObserver\b/.test(source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''));
		const { files, hits } = scan(SRC, named, true);
		expect(files).toBeGreaterThan(100);
		expect(hits).toEqual(['headline-fit.ts', 'switch-fit.ts']);
		// The scan reports a file's name, and `ui/` holds a `headline-fit.ts` too:
		// the one hit is the view's.
		expect(named(readFileSync(join(SRC, 'view', 'headline-fit.ts'), 'utf8'))).toBe(true);
		expect(named(readFileSync(join(SRC, 'ui', 'headline-fit.ts'), 'utf8'))).toBe(false);
	});
});

describe('a cell part is parsed in one place, on the formula side of the seam', () => {
	/*
	 * **Two readings of one part's text is the one way this design could have the
	 * form and the number disagree**, so the rule is that a component *spells* a
	 * part and never *reads* one: `spellTypedEffect` because Table writes the cell,
	 * and every field the form draws off `ModifierContext.outcomes`, which the
	 * formula layer has already resolved.
	 *
	 * A scan and not an eslint case, for the `Menu` check's reason one paragraph up:
	 * what is checked is an *absence across a folder*, and the module being reached
	 * for is one a component is otherwise entitled to import — `parse/modifier-cell.ts`
	 * is where the separator, the join and the spelling live, and Table needs all
	 * three.
	 *
	 * **Test files are outside it, and that is a decision rather than an oversight.**
	 * `table.test.ts` calls `parseModifierPart` to build a stand-in for
	 * `sheetModifiers` — it is playing the formula layer, which is the one caller
	 * entitled to parse. What holds the real agreement is the round trip over
	 * `spellTypedEffect` then `parseModifierPart` and `vault-fixture.test.ts` driving
	 * the real context.
	 */
	const parses = (source: string) => source.includes('parseModifierPart');

	it('is named in exactly three files under src, and they are the right three', () => {
		/*
		 * The third is the reader of a compendium's files: an entry's change is
		 * spelled as a cell spells one, and it is parsed there once, so everything
		 * after it takes the effect (`docs/features/compendium.md`).
		 *
		 * **Over all of `src/` rather than over `components/`**, which is wider than
		 * the criterion's own wording and costs nothing: only the file that *defines*
		 * the parse and the one layer entitled to call it name it at all, so the
		 * allowlist is three entries and every other folder is covered for free. Scoped
		 * to `components/` it would have missed a second parse landing in `editor/`,
		 * `view/` or `ui/` — none of which is entitled to one either, and each of
		 * which is somewhere a future surface could plausibly put it.
		 *
		 * An exact list rather than an emptiness check, so the *positive* half is
		 * asserted too: a scan that stopped finding `formula/modifier-definitions.ts`
		 * would mean the parse had moved, and reporting green for that is the vacuous
		 * pass §10 forbids.
		 */
		const { files, hits } = scan(SRC, parses, true);
		expect(files).toBeGreaterThan(60);
		expect(hits.sort()).toEqual(['compendium.ts', 'modifier-cell.ts', 'modifier-definitions.ts']);
	});
});

describe('a refusal sentence is written in one place', () => {
	/*
	 * **The predicates were extracted and the sentences were not**, which is §1's
	 * named trap and the shape it already records happening once with
	 * `--sheetsmith-grid-row` "in the same diff that cited this rule". Three files
	 * held verbatim copies of two refusals, and all three headers claimed that could
	 * not happen — "reused verbatim, so a reader who meets the rule twice meets one
	 * sentence", which a comment cannot make true.
	 *
	 * The failure a scan catches and a test cannot: a design pass softens the
	 * wording in one file, the layout editor's report shows the new sentence and the
	 * panel where the reader is typing the name shows the old one, and nothing goes
	 * red because every copy still matches its own assertion.
	 *
	 * Written against the distinctive clause of each sentence rather than the whole
	 * of it, so a reworded copy is caught as surely as a duplicated one.
	 */
	const CLAUSES = [
		'separates the modifiers it applies with a semicolon',
		'spells its own modifiers that way',
		'Give it a name to reuse it by',
		'already has a modifier called',
		/*
		 * **The two an armed control says**, and the largest instance this scan was
		 * blind to: `Select again to confirm.` was in three files and
		 * `Delete canceled` in two across four sites, all of them accessible names
		 * or announcements. The mark on an armed control deliberately does not
		 * change — the column is as wide as its content, so relabelling in place
		 * would move the table under the finger already resting on it — so these
		 * sentences are the *whole* of what says a press is about to be
		 * irreversible, and a design pass softening one copy leaves the others
		 * saying the old thing. `interaction/arm-to-confirm.ts` holds both.
		 */
		'Select again to confirm.',
		'Delete canceled',
		/*
		 * **The two a refused picture says.** `embed-rule.ts` exists because two
		 * components ask the same question, and its header's claim is that "a
		 * refusal message stays one string in one place" — which a header cannot
		 * make true. The failure is the one this scan was written for: a design pass
		 * softens the remote refusal where Image draws it, and a Passport goes on
		 * sending the reader to a different component in the older words.
		 */
		'is a web address, and a picture has to be a file in this vault',
		'Write the picture as an embed',
		/*
		 * **The two a resolved reference says**, and they were the pair this scan
		 * could not see: `embed-rule.ts` shared the predicate and left its
		 * application in both components, so these two were written twice while the
		 * two clauses above — one string in one module — could not diverge at all.
		 * The roster had been extended for the safe pair and not for the exposed
		 * one. `picture-frame.ts` holds both now, and this is what says so.
		 */
		'No file in this vault is called',
		'is not a picture.',
		/*
		 * **What a `sheet` fence does to a wikilink**, which two components now
		 * refuse at the commit. `record-set.ts`'s own comment says the sentence "is
		 * the whole of what the reader is told and two copies of it is one design
		 * pass away from saying two things — which is the drift
		 * `components/isolation.test.ts` scans for by clause", and this is that
		 * clause. Only the shared half is scanned: each component supplies its own
		 * advice for where the link should go instead, because a record has a name
		 * and a body to move one into and a passport has neither.
		 *
		 * **The clause is longer than it looks like it needs to be, and that is the
		 * narrowness this scan owes.** "Obsidian indexes no link inside one" alone
		 * appears in three *comments* — Record set's, Passport's and
		 * `editable.ts`'s `refuse` — each arguing the constraint in its own words,
		 * which is what §9 asks them to do. A scan that reported those would be a
		 * guard whose false positives are the paragraphs explaining the guard. What
		 * is unique to the copy the reader meets is the whole verb phrase.
		 */
		'are stored in a code block and Obsidian indexes no link inside one',
	] as const;

	it.each(CLAUSES)('writes "%s" once in src', (clause) => {
		const { files, hits } = scan(SRC, (source) => source.includes(clause), true);
		expect(files).toBeGreaterThan(50);
		expect(hits).toHaveLength(1);
	});
});

describe('a component takes only what it is allowed from obsidian', () => {
	/*
	 * An allowlist rather than a convention, because the cost of the first such
	 * import was invisible until it was paid: the stub is the whole of `obsidian`
	 * under vitest, it installed DOM helpers on load, and three node-environment
	 * test files broke on import the moment a component reached it. A named
	 * exception is a decision; a precedent is not.
	 */
	it.each(FROM_OBSIDIAN.allowed)('allows %s', async (source) => {
		expect(await lintAsComponent(source)).toEqual([]);
	});

	it.each(FROM_OBSIDIAN.refused)('refuses %s', async (source) => {
		expect(await lintAsComponent(source)).not.toEqual([]);
	});
});

describe("a field's placement is spelled in one place", () => {
	/*
	 * `components/column-types.ts`'s fifth policy: the editor writes the id and a
	 * Record set reads it, neither can import the other's copy, and the default
	 * is written as absence on both sides — so a literal on either would drift in
	 * silence and move a field without a word
	 * (`docs/features/record-set-body-fields.md`). Tests are outside the scan,
	 * since a fixture spelling `placement: 'body'` is a note an author wrote.
	 */
	/**
	 * A field's `placement` compared with, or assigned, a quoted literal.
	 *
	 * **Narrow on purpose: the member access, never the word.** "Placement" is also
	 * a component's grid position throughout `types.ts` and the sheet, so a scan on
	 * the bare word would fail the build on a `placement: 'below'` option or a doc
	 * comment for a reason that has nothing to do with this vocabulary. What it
	 * does not reach is a literal passed as an argument — the editor's
	 * `checkField(…, BODY_PLACEMENT)` — which the import case below holds instead.
	 */
	const comparesLiteral = (source: string) =>
		/\.placement\s*(===|!==|=(?!=))\s*['"]|['"]\s*(===|!==)\s*[\w.]*\.placement\b/.test(
			source,
		);

	it('reports a literal compared with or written into a field placement, and nothing else', () => {
		// The spellings it exists for, so a green scan below is a scan that could
		// have gone red.
		expect(comparesLiteral("return field.placement === 'body';")).toBe(true);
		expect(comparesLiteral("if (field.placement !== 'summary') {")).toBe(true);
		expect(comparesLiteral("column.placement = 'body';")).toBe(true);
		expect(comparesLiteral("if ('body' === field.placement) {")).toBe(true);
		// And the ones it must leave alone: the shared name, and the other meaning
		// of the word.
		expect(comparesLiteral('return field.placement === BODY_PLACEMENT;')).toBe(false);
		expect(comparesLiteral("showPanel({ placement: 'below' });")).toBe(false);
		expect(comparesLiteral(' * a placement: "grid rows tall" whatever is in it')).toBe(false);
	});

	it('compares or writes no placement literal outside the vocabulary', () => {
		const { files, hits } = scan(SRC, comparesLiteral, true);
		expect(files).toBeGreaterThan(60);
		expect(hits).toEqual([]);
	});

	it('is imported by the component that reads it and the field that writes it', () => {
		const importsBody = (source: string) =>
			/import\s*\{[^}]*\bBODY_PLACEMENT\b[^}]*\}\s*from\s*'[./]*(components\/)?column-types'/.test(
				source,
			);
		const { hits } = scan(SRC, importsBody, true);
		expect(hits.sort()).toEqual(['list-fields.ts', 'record-set.ts']);
	});
});

describe("a compare's stamps are spelled in one file", () => {
	/*
	 * The view's compare pass finds a part, its name and a derived number by
	 * these attributes alone, so one spelled anywhere else is a place it cannot
	 * find (`docs/features/snapshot-compare.md` § How a component takes part).
	 */
	it('spells the part, name, published and frame attributes in compare-part.ts alone', () => {
		const spelled = (source: string): boolean =>
			/['"]data-sheetsmith-(compare-part|compare-name|compare-row|published|frame)['"]/.test(source);
		const { files, hits } = scan(SRC, spelled, true);
		expect(files).toBeGreaterThan(100);
		expect(hits).toEqual(['compare-part.ts']);
	});
});

describe('a modified value is marked through one helper, which also names it', () => {
	/*
	 * **The tint finds a value by the name stamped beside its mark**
	 * (`docs/features/character-forms.md`), so a mark written any other way is a
	 * value a form changed that the tint cannot find. Card, Card set, Table and
	 * Roster all mark through `stampModifiedHost`; this holds every other spelling
	 * of the mark, and of the attribute, to none.
	 */
	it('adds the modified class, the name attribute and the box and tag-box attributes in no file but the helper', () => {
		const spelled = (source: string): boolean =>
			/classList\.add\(\s*MODIFIED_CLASS\s*\)/.test(source) ||
			/['"]data-sheetsmith-(name|box|tag-box)['"]/.test(source);
		const { files, hits } = scan(SRC, spelled, true);
		expect(files).toBeGreaterThan(100);
		expect(hits).toEqual(['modifier-breakdown.ts']);
	});

	it('is called where each of the four components marks a value', () => {
		const calling = (source: string): boolean => source.includes('stampModifiedHost(');
		const { hits } = scan(join(SRC, 'components'), calling, true);
		expect(hits.sort()).toEqual(['card-face.ts', 'modifier-breakdown.ts', 'roster.ts', 'table.ts']);
	});
});
