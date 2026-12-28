/*
 * Sheetsmith harness.
 *
 * Renders the three surfaces the plugin has — the sheet, the layout editor pane,
 * and the settings tab — outside Obsidian, against the real styles.css, so
 * appearance can be reviewed by looking at it rather than by reading CSS.
 * Not shipped: nothing here is imported by src/main.ts.
 *
 * The sheet runs the genuine pipeline (read, publish scope, resolve formulas,
 * render, and on edit write then re-read), so what appears is what a sheet
 * would show and the note body under each card is what would be saved. That
 * makes it a check on Constraint 3 as well as on appearance.
 *
 * The sheet and the editor are joined: saving in the editor re-renders the
 * sheet from the layout it just wrote. Stored values survive that, exactly as
 * they must in the app (Constraint 4).
 *
 * What it cannot tell you: exact theme fidelity (see src/standalone/theme.css), and
 * anything depending on a real vault, since files here are in memory.
 */

import { Layout } from '../src/parse/layout';
import { ComponentConfig, LinkContext } from '../src/types';
import { nameAlreadyDeclared } from '../src/layouts';
import { capturePosture, restorePosture } from '../src/view/sheet-posture';
import { memorySortStorage, seededSortStorage, SortStore } from '../src/view/sort-store';
import { ReaderPosture } from '../src/view/reader-posture';
import { walkLayout } from '../src/view/grid-cells';
import { createHeadlineFit, resizeObserverOf } from '../src/view/headline-fit';
import { drawSheet, Promote, sheetEnv } from '../src/standalone/draw';
import { Live, readSections } from '../src/standalone/sections';
import { boundTo, planTrigger } from '../src/view/reset-plan';
import { openResetConfirmation } from '../src/view/reset-confirmation';
import { App, Platform } from '../src/test/obsidian-stub';
// Through the alias rather than the stub's own module, which the bundle
// resolves to the same classes, so the pass is typed as the plugin's is.
import { App as PassApp, Component } from 'obsidian';
import { MarkdownPasses } from '../src/view/markdown-pass';
import {
	driveDrag,
	drivePicker,
	driveResize,
	driveSuggest,
	driveTree,
	renderEditorPane,
} from './editor-pane';
import {
	brokenSamples,
	effectiveSamples,
	emptySamples,
	Sample,
	SAMPLES,
	threePartSamples,
	unmodifiedSamples,
	pinnedAddSamples,
	recordGroupSamples,
	formsSamples,
	companionSamples,
	markdownSamples,
	textGroupSamples,
	textFieldSamples,
	notesSamples,
	NOTE_DEFINITIONS,
	modifierStatesSamples,
	rosterCardStateSamples,
	STATE_DEFINITIONS,
	RING_END_DEFINITIONS,
	ringEndSamples,
	RING_MARK_DEFINITIONS,
	ringMarkSamples,
	ROSTER_CARD_FORM_ROWS,
	rosterCardDefinitions,
	poolGrantSamples,
	PoolGrantVariant,
	POOL_GRANT_VARIANTS,
	modifierOptionsSamples,
	roundTrackSamples,
	rowFillSamples,
	OPTION_DEFINITIONS,
	GROUP_TARGET_GROUPS,
	groupTargetSamples,
	GroupTargetVariant,
	LONG_VALUE_DEFINITIONS,
	longValueSamples,
	SORTED_KEYS,
	sortedSamples,
} from './samples';
import { STOPPED_DEFINITIONS, stoppedSamples } from '../src/test/stopped-samples';
import { renderJsonPane } from './json-pane';
import { COMPENDIUM_EDITOR_STATES, renderCompendiumEditorPane } from './compendium-editor-pane';
import { COMPENDIUM_STATES, renderCompendiumPane } from './compendium-pane';
import { renderSnapshotPane, SNAPSHOT_MODAL_STATES, SnapshotPaneView } from './snapshot-pane';
import { renderSettings } from './settings-panel';
import { installStandInRenderer } from './stand-in-markdown';
import { harnessLayout } from './stub-app';

type StateName =
	| 'populated'
	| 'empty'
	| 'unmodified'
	| 'effective'
	| 'broken'
	| 'pinned-add'
	| 'record-groups'
	| 'text-groups'
	| 'text-fields'
	| 'notes'
	| 'stopped'
	| 'three-parts'
	| 'long-values'
	| 'forms'
	| 'forms-none'
	| 'forms-none-one'
	| 'forms-none-tint'
	| 'forms-none-zone'
	| 'forms-empty'
	| 'forms-none-long'
	| 'forms-two'
	| 'forms-zero'
	| 'forms-below'
	| 'forms-mook'
	| 'forms-expanded'
	| 'forms-drift'
	| 'forms-error'
	| 'forms-missing'
	| 'forms-tint'
	| 'forms-tint-two'
	| 'forms-tint-error'
	| 'forms-tint-pool'
	| 'forms-tint-track'
	| 'forms-roster-score'
	| 'forms-roster-band'
	| 'forms-roster-band-score'
	| 'forms-tint-corners'
	| 'companion-familiar'
	| 'companion-picture'
	| 'companion-mook'
	| 'companion-npc'
	| 'companion-npc-list'
	| 'companion-empty'
	| 'markdown'
	| 'modifier-states'
	| 'modifier-states-cycle'
	| 'modifier-states-roster-card'
	| 'modifier-states-roster-band'
	| 'modifier-states-roster-card-middle'
	| 'modifier-states-roster-card-two'
	| 'modifier-states-ring-end'
	| 'modifier-states-ring-end-off'
	| 'modifier-set-ring-mark'
	| 'modifier-options'
	| 'round-tracks'
	| 'row-fill'
	| 'sorted'
	| `group-target-${GroupTargetVariant}`
	| `pool-grant-${PoolGrantVariant}`;
type Surface = 'sheet' | 'editor' | 'settings' | 'both' | 'json' | 'snapshot' | 'compendium' | 'compendium-editor';

/** The grant sheets (`poolGrantSamples`), one state per variant, from its one list. */
const POOL_GRANT_STATES: readonly string[] = POOL_GRANT_VARIANTS.map((variant) => `pool-grant-${variant}`);

/** The group-target sheets (`groupTargetSamples`), one state per variant. */
const GROUP_TARGET_STATES: readonly string[] = ['saves', 'stacking', 'frightened', 'errors', 'long', 'inherit-off'].map(
	(variant) => `group-target-${variant}`,
);

/*
 * The platform the page was staged as, read once before anything renders.
 * `platform=phone` and `platform=tablet` (`harness/cdp.mjs`'s `stagePlatform`)
 * put `is-mobile` on `body` before this script runs, and the app sets
 * `Platform.isMobile` on the same devices, so a phone shot draws the controls
 * the app draws there — `addControls`' arrows rather than a desktop's drag
 * handle. Here rather than in the stub, which tests import: a test sets the flag
 * itself, so no body class left over from one case can reach the next.
 */
Platform.isMobile = document.body.classList.contains('is-mobile');

const stage = document.getElementById('stage') as HTMLElement;

let layout: Layout = harnessLayout();
let state: StateName = 'populated';
let surface: Surface = 'sheet';
/** Stored values, keyed by component id, so a layout edit never loses them. */
let bodies = new Map<string, string | null>();
let live: Live[] = [];

function samplesFor(name: StateName): Sample[] {
	if (name === 'empty') return emptySamples();
	if (name === 'unmodified') return unmodifiedSamples();
	if (name === 'effective') return effectiveSamples();
	if (name === 'broken') return brokenSamples();
	if (name === 'pinned-add') return pinnedAddSamples();
	if (name === 'record-groups') return recordGroupSamples();
	if (name === 'text-groups') return textGroupSamples();
	if (name === 'text-fields') return textFieldSamples();
	if (name === 'notes') return notesSamples();
	if (name === 'stopped') return stoppedSamples();
	if (name === 'three-parts') return threePartSamples();
	if (name === 'long-values') return longValueSamples();
	if (name === 'forms') return formsSamples('active');
	if (name === 'forms-none') return formsSamples('none');
	if (name === 'forms-none-one') return formsSamples('none-one');
	if (name === 'forms-none-tint') return formsSamples('none-tint');
	if (name === 'forms-none-zone') return formsSamples('none-zone');
	if (name === 'forms-empty') return formsSamples('empty');
	if (name === 'forms-none-long') return formsSamples('none-long');
	if (name === 'forms-two') return formsSamples('two');
	if (name === 'forms-zero') return formsSamples('zero');
	if (name === 'forms-below') return formsSamples('below');
	if (name === 'forms-mook') return formsSamples('mook');
	if (name === 'forms-expanded') return formsSamples('expanded');
	if (name === 'forms-drift') return formsSamples('drift');
	if (name === 'forms-error') return formsSamples('error');
	if (name === 'forms-missing') return formsSamples('missing');
	if (name === 'forms-tint') return formsSamples('tint');
	if (name === 'forms-tint-two') return formsSamples('tint-two');
	if (name === 'forms-tint-error') return formsSamples('tint-error');
	if (name === 'forms-tint-pool') return formsSamples('tint-pool');
	if (name === 'forms-tint-track') return formsSamples('tint-track');
	if (name === 'forms-roster-score') return formsSamples('roster-score');
	if (name === 'forms-roster-band') return formsSamples('roster-band');
	if (name === 'forms-roster-band-score') return formsSamples('roster-band-score');
	if (name === 'forms-tint-corners') return formsSamples('tint-corners');
	if (name === 'companion-familiar') return companionSamples('familiar');
	if (name === 'companion-picture') return companionSamples('picture');
	if (name === 'companion-mook') return companionSamples('mook');
	if (name === 'companion-npc') return companionSamples('npc');
	if (name === 'companion-npc-list') return companionSamples('npc-list');
	if (name === 'companion-empty') return companionSamples('empty');
	if (name === 'markdown') return markdownSamples();
	if (name === 'modifier-states') return modifierStatesSamples('all');
	if (name === 'modifier-states-cycle') return modifierStatesSamples('cycle');
	if (name === 'modifier-states-roster-card') return rosterCardStateSamples();
	if (name === 'modifier-states-roster-band') return rosterCardStateSamples('band');
	if (name === 'modifier-states-roster-card-middle' || name === 'modifier-states-roster-card-two') {
		return rosterCardStateSamples();
	}
	if (name === 'modifier-states-ring-end') return ringEndSamples(true);
	if (name === 'modifier-states-ring-end-off') return ringEndSamples(false);
	if (name === 'modifier-set-ring-mark') return ringMarkSamples();
	if (name === 'modifier-options') return modifierOptionsSamples();
	if (name === 'round-tracks') return roundTrackSamples();
	if (name === 'row-fill') return rowFillSamples();
	if (name === 'sorted') return sortedSamples();
	if (name.startsWith('group-target-')) {
		return groupTargetSamples(name.slice('group-target-'.length) as GroupTargetVariant);
	}
	if (name.startsWith('pool-grant-')) {
		return poolGrantSamples(name.slice('pool-grant-'.length) as PoolGrantVariant);
	}
	return SAMPLES;
}

/**
 * `&tint=<colour>` — Wild Shape's `tint` on the forms states, so one shot per
 * colour needs no sample of its own (`docs/features/form-tint-colour.md`). Any
 * word is taken, `brown` included, since a layout holding one outside the list
 * is a state the sheet and the editor both report. Read into the layout a state
 * draws rather than patched over the sheet's, because the editor pane builds its
 * file from `layoutFor` and would otherwise show a Tint the sheet is not using.
 */
let formsTint: string | null = null;

/**
 * The layout a state draws: the harness layout over its samples, with the
 * `notes` state's note-bearing definitions ahead of the layout's own, so the
 * editor opens on them (`docs/features/modifier-notes.md`).
 */
function layoutFor(name: StateName): Layout {
	const built = withTint(harnessLayout(samplesFor(name)), formsTint);
	/** The layout with `definitions` ahead of its own, so the editor opens on them. */
	const enrol = (definitions: readonly unknown[]): Layout => ({
		...built,
		modifiers: [...definitions, ...(built.modifiers ?? [])] as Layout['modifiers'],
	});
	// The states sheets enrol in Cat Form, which goes ahead of the layout's own
	// so the editor opens on a change aimed at a level.
	if (name === 'modifier-states' || name === 'modifier-states-cycle') {
		return enrol(STATE_DEFINITIONS);
	}
	// The dropdowns sheet's form enrols in Beast shape, which goes ahead of the
	// layout's own so the editor opens on a change choosing an option.
	if (name === 'modifier-options') {
		return enrol(OPTION_DEFINITIONS);
	}
	// The group-target sheets declare the groups their rows aim at.
	if (name.startsWith('group-target-')) {
		return { ...built, modifierGroups: [...GROUP_TARGET_GROUPS] };
	}
	// The ring-end sheets enrol in Cat Form, whether or not it is in play.
	if (name === 'modifier-states-ring-end' || name === 'modifier-states-ring-end-off') {
		return enrol(RING_END_DEFINITIONS);
	}
	// The ring-mark sheet's form in play raises Nature in both components.
	if (name === 'modifier-set-ring-mark') {
		return enrol(RING_MARK_DEFINITIONS);
	}
	// The long-values sheet's layout enrols a definition whose **Changes**
	// holds the longest label, and promotes the Perception row's stored value,
	// the longest name its **Value** picker offers: published names only, so
	// the label's `· stored` stands where the level's `· Rank` cannot
	// (`docs/features/select-long-value.md`).
	if (name === 'long-values') {
		return {
			...enrol(LONG_VALUE_DEFINITIONS),
			promotedFields: [
				{ name: 'skills.perception.value', property: 'perception' },
				...(built.promotedFields ?? []),
			],
		};
	}
	if (name in ROSTER_CARD_FORM_ROWS) {
		const rows = ROSTER_CARD_FORM_ROWS[name as keyof typeof ROSTER_CARD_FORM_ROWS];
		return enrol(rosterCardDefinitions(rows));
	}
	// Every modifier on the stopped sheet reads a field the layout removed, one
	// of them in a definition's own condition.
	if (name === 'stopped') return enrol(STOPPED_DEFINITIONS);
	if (name !== 'notes') return built;
	return enrol(NOTE_DEFINITIONS);
}

/** The layout with Wild Shape's `tint` set, where the query asks for one. */
function withTint(built: Layout, tint: string | null): Layout {
	if (tint === null) return built;
	return {
		...built,
		components: built.components.map((config) =>
			config.id === 'wild_shape' ? ({ ...config, tint } as ComponentConfig) : config,
		),
	};
}

/** Reset stored values to the chosen state, and take its configs as the layout. */
function loadState(name: StateName): void {
	state = name;
	const samples = samplesFor(name);
	bodies = new Map(
		samples.flatMap((s) =>
			walkLayout([s.config]).map((entry) => [
				entry.config.id,
				entry.config === s.config ? s.body : (s.children?.[entry.config.id] ?? null),
			] as [string, string | null]),
		),
	);
	layout = layoutFor(name);
	// A fresh store for every state, so a sort chosen on one sheet is not
	// carried to the next, and nothing persists past the page (D14).
	sortStore = new SortStore(name === 'sorted' ? seededSortStorage(layout.name, SORTED_KEYS) : memorySortStorage());
	sortedEntries.clear();
	readLive();
}

/**
 * `&place=<id>:<col>,<width>[,<height>]` — move a top-level component to that
 * column and span on its own row, and to that many rows tall where a height is
 * given, so a shot can stage a placement no sample holds.
 *
 * Added for `docs/features/pool-headline-narrow-fit.md`, whose reported case is
 * a one-unit Pool on a wide sheet: the sample's Pools are three and four units
 * wide, and a one-unit Pool in the sample would put a one-unit card in every
 * full-sheet shot. It changes the layout rather than the drawn cell's style, so
 * the placement survives the rebuild a `&type=` commit makes and the grid's own
 * code does the arithmetic. Top level only: no shot needs a child moved yet.
 *
 * The height was added for the placed scroll cue (`sheet.css`, "A placed box
 * that scrolls says more is below"): the forms sample's Stat block is sixteen
 * rows so its library and two-on shots show a whole record, and a cue needs it
 * shorter than what it holds, which is a placement and not a state.
 */
function placeComponent(placing: string): void {
	const match = /^([\w-]+):(\d+),(\d+)(?:,(\d+))?$/.exec(placing);
	if (match === null) return;
	const [, id, col, width, height] = match;
	layout = {
		...layout,
		components: layout.components.map((config) =>
			config.id === id
				? {
						...config,
						position: {
							...config.position,
							col: Number(col),
							width: Number(width),
							...(height === undefined ? {} : { height: Number(height) }),
						},
					}
				: config,
		),
	};
	readLive();
}

/**
 * Read every section before rendering any, through standalone's own reading
 * (`src/standalone/sections.ts`), so the name table is complete.
 */
function readLive(): void {
	live = readSections(layout.components, bodies);
}

/*
 * §8's layout write, faked the only way it can be here: there is no vault,
 * so the definition is appended to the layout this module holds and the sheet
 * is redrawn. That is enough for the surface — the promote row, its refusals
 * and the row converting to a reference are all reviewable — and it is the
 * same *order* the view uses, the layout first and the cell only on success,
 * because the form is what enforces that and the form is the real one.
 */
const promote: Promote = (name, effect) => {
	const held = layout.modifiers ?? [];
	if (held.some((one) => (one.name ?? '').trim() === name)) {
		// The plugin's own sentence, imported rather than copied: an instrument
		// showing a refusal the plugin does not give is the same class of bug
		// the host scan one file over exists to prevent.
		return Promise.resolve({ error: nameAlreadyDeclared(name) });
	}
	// The effect whole, exactly as the view hands it over: a `TypedEffect` is a
	// `ModifierDefinition` minus its name, so spelling the five fields here
	// would be a second place to drop a member the contract added.
	layout.modifiers = [...held, { name, ...effect }];
	return Promise.resolve({ ok: true as const });
};

/**
 * Whether the harness draws prose through a stand-in for the app's renderer,
 * which is the default, or with none, under `renderer=none`.
 *
 * Read once, at boot, because the stand-in is installed where the app's
 * renderer sits and stays for the page's life. With it, both surfaces go
 * through `view/markdown-pass.ts` exactly as the app's do
 * (`stand-in-markdown.ts`). Without it the sheet passes no `renderMarkdown`,
 * so what a component draws where the app cannot help — the fallback a failed
 * render also draws — keeps a shot of its own.
 */
const rendererOn = new URLSearchParams(window.location.search).get('renderer') !== 'none';
if (rendererOn) installStandInRenderer();

/**
 * The sheet surface's markdown passes, as `SheetView` holds its own: one pass
 * per draw, the last one ended by the next. The owner stands for the view.
 */
const passOwner = new Component();
passOwner.load();
const sheetPasses = new MarkdownPasses(passOwner, new PassApp());

/** A note the sample links to that deliberately does not exist. */
const MISSING_NOTE = 'Torch of Revealing';

/**
 * What the last link gesture would have done, so a shot can say so.
 *
 * Written into the line directly rather than through `draw()`. Redrawing on a
 * *hover* rebuilt the sheet under the pointer: the element being hovered was
 * replaced mid-gesture, so a press landed on one anchor and released on its
 * replacement and the click never dispatched at all. The app rebuilds on an edit,
 * never on a preview, so the redraw was the instrument inventing a failure — and
 * an instrument that cannot be hovered cannot be used to review a link.
 */
let linkLog: HTMLElement | null = null;

function sayLink(said: string): void {
	if (linkLog === null) return;
	linkLog.textContent = `${said}. There is no vault here, so nothing opens.`;
}

/**
 * The vault half of a rendered wikilink, faked.
 *
 * The anchor itself needs none of this — a component draws it from the cell's
 * text — so what this adds is the two things only a vault can answer: whether
 * the note exists, and what a press does. Everything resolves except one target,
 * so both link states are on screen at once; a press writes a line instead of
 * navigating, because there is nowhere here to navigate to.
 */
function linkContext(): LinkContext {
	return {
		resolves: (target) => target !== MISSING_NOTE,
		open: (target) => sayLink(`Would open "${target}"`),
		preview: (target) => sayLink(`Would preview "${target}"`),
	};
}

/**
 * A picture the harness can hold without a binary in the repository.
 *
 * An inline SVG, so a real image is on screen and its *fit* inside the box is
 * reviewable — which is the whole of Image's sizing story and the one thing a
 * placeholder rectangle could not show. Deliberately **not square**: a portrait
 * shape in a wide box and the same file in a tall one is how `object-fit:
 * contain` is checked, and a square sample would have looked correct under a
 * stretch as well.
 */
function portrait(width: number, height: number, label: string): string {
	const svg = [
		// **`width` and `height` as well as `viewBox`**, so the file has an
		// *intrinsic size* the way every real one does. Without them an SVG is
		// sizeless and stretches to whatever the box offers — which made every shot
		// show a picture filling its frame edge to edge, the one behaviour a real
		// file will not necessarily produce, on the single property this component is
		// built around. An instrument that can only draw the flattering case is
		// worse than one that omits the case.
		//
		// **`preserveAspectRatio="none"`, found by `fit: 'stretch'`'s own shot.**
		// Chrome maps an `<img>`'s `object-fit: fill` onto its *reported* size
		// correctly — `getBoundingClientRect` on the element was the full box either
		// way — but an SVG resource still applies its own viewport mapping inside
		// that box, and the default `xMidYMid meet` re-imposes the aspect ratio
		// `fill` was asked to break: the picture painted centred and undistorted
		// with the frame's own background showing on two sides, indistinguishable
		// from `contain` in every shot despite `getComputedStyle` correctly
		// reporting `fill`. A raster file has no such second opinion to override,
		// so this is a property of the fixture rather than of the component; unset,
		// it left `stretch` unphotographable and would have read as a defect in
		// `sheetsmith-fit-stretch` to the next reviewer who did not go looking
		// past the computed style.
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`,
		`<rect width="${width}" height="${height}" fill="#8a7fbe"/>`,
		// A circle, because a circle drawn as an ellipse is what a distorted
		// picture looks like and nothing else in the shape would say so.
		`<circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 3}" fill="#f2efff"/>`,
		`<text x="${width / 2}" y="${height - 12}" fill="#f2efff" font-family="sans-serif" font-size="14" text-anchor="middle">${label}</text>`,
		'</svg>',
	].join('');
	return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * The vault half of a drawn picture, faked — `linkContext`'s shape for `<img>`.
 *
 * Three targets for the three states only a vault can put a component into, so
 * all three are on screen at once rather than one at a time:
 *
 * - two that resolve, at different aspect ratios, so the fit is reviewable;
 * - one that resolves to nothing, which is the commonest way a vault reference
 *   goes stale and the state every analogue drew as an empty box;
 * - one that resolves to something the browser cannot draw, which is the failure
 *   a plugin can only report and never predict.
 *
 * A data URI for the last one too, so the load failure is genuine rather than
 * simulated: the browser really does refuse it, and the component really does
 * hear `error`.
 */
const PICTURES: Record<string, string> = {
	'Sildar Hallwinter.png': portrait(300, 420, 'Sildar'),
	'Crest.png': portrait(480, 260, 'Crest'),
	// Deliberately tiny, and the case the sizeless SVGs used to hide: a 48px file
	// in a three-row frame. It draws scaled up to fill, which is the decision
	// `styles/sheet.css` records — and if it ever draws as a speck again, this is
	// the sample that says so.
	//
	// **What it cannot show is what the upscale looks like**, and that is worth
	// knowing before trusting the shot: this is an SVG, so it scales losslessly and
	// draws clean at any size. A real 48px raster in the same box is visibly blocky,
	// which is a review in Obsidian's finding and not something any shot here would
	// have reported. Making it visible means a base64 PNG in this file — no binary
	// asset, but binary content inline — which is a call about what this harness is
	// willing to hold rather than a fix.
	'Tiny sigil.png': portrait(48, 48, ''),
	// A Stat block form's picture, drawn as a thumbnail beside its name in play
	// (`docs/features/stat-block-zones.md`). Wider than tall, so the square's
	// `contain` shows.
	'Brown bear.png': portrait(320, 240, 'Bear'),
	// A companion Stat block's picture, on its open record's line at rest
	// (`docs/features/stat-block-companion-face.md`).
	'Owl.png': portrait(240, 240, 'Owl'),
	// Well-formed text that is not an image, which is what a note is.
	'Notes.md': 'data:text/plain;charset=utf-8,not%20a%20picture',
};

/*
 * Which target is unresolvable is decided by *absence* from the table above,
 * unlike `MISSING_NOTE` below — a link has to be resolved by name to be painted
 * unresolved, while a picture the vault does not hold simply is not in the vault.
 * `samples.ts` names one, and the only thing keeping the two in step is that the
 * name is not a key here.
 */
function resource(target: string): string | null {
	return PICTURES[target] ?? null;
}

/** Which tab the reader has opened where, exactly as the view holds it. */
const activeTab = new Map<string, number>();

/**
 * Which groups the reader has collapsed where, exactly as the view holds them
 * (`types.ts`, `collapsedGroups`): the *collapsed* keys, so an untouched group is
 * open. Empty to begin with — "every group open" is the default a shot should show.
 */
const collapsedGroups = new Map<string, Set<string>>();
/** D8's held sentences, by component, as the view holds them (`types.ts`, `heldNotice`). */
const heldNotices = new Map<string, string>();
/**
 * The reader's sort, in memory as the documentation site keeps it, so the
 * button and the panel work here and nothing persists
 * (`docs/features/sorted-entries.md` D14). Replaced on every state load, which
 * seeds the `sorted` state's keys.
 */
let sortStore = new SortStore(memorySortStorage());
/**
 * A new entry held in place while focus is in it, and what a commit left to
 * say (D10, D11): the views' own copy of those pairs, not a third.
 */
const sortedEntries = new ReaderPosture();

/**
 * Which records the reader has opened where, exactly as the view holds them.
 *
 * **Seeded, which nothing else in this map's shape is, and the reason is what a
 * still can and cannot show.** "Nothing is open on first render" is a claim a
 * unit test holds; "a list of six records with two open reads as one block" is a
 * look criterion, and `harness/shot.mjs` has no browser to press a chevron with.
 * So one list opens with two of its records disclosed and the other opens closed,
 * which puts both dispositions in one shot. A reviewer clicking in the live
 * harness moves either.
 */
const openRecords = new Map<string, Set<number>>([
	['traits', new Set([1, 2])],
	// Second Wind and Aura of Protection open, Darkvision and Rage closed, on all
	// three copies of the conditioned list, so an open body's `Save DC` and a
	// closed record's hidden fields are in one shot.
	['recharging', new Set([0, 1])],
	['recharging_plain', new Set([0, 1])],
	['recharging_broken', new Set([0, 1])],
	// Second Wind open, so its `Save DC` — which the list's bindings name `Uses`
	// to leave alone — is on screen beside the counter the reset is for.
	['rest_features', new Set([0])],
	// Brown Bear open in **Every form**, so the library shot shows a record's
	// whole stat block under its line (`docs/features/character-forms.md`).
	['wild_shape', new Set([0])],
]);

/**
 * The sheet's own root, the element the view's `contentEl` stands for, so
 * `draw` can carry focus and scroll across a rebuild as the view does.
 */
let sheetRoot: HTMLElement | null = null;

/**
 * The sheet's headline fit pass, one for the page as the view owns one
 * (`view/headline-fit.ts`), disconnected before every rebuild.
 */
const headlineFit = createHeadlineFit(resizeObserverOf(document.body));
/*
 * The one door a measuring script has into it. A value injected straight into
 * a capped field or derived resizes nothing an observer sees, as a component's
 * own repaint does not, and the component refits on that paint; a script
 * setting `value` from outside has no paint, so it asks here
 * (`harness/measure-pool-headline.mjs`).
 */
(window as unknown as { sheetsmithRefitHeadlines: () => void }).sheetsmithRefitHeadlines = () =>
	headlineFit.refitAll();

function renderSheet(into: HTMLElement): void {
	// One pass per draw, begun before anything draws, as the view begins its
	// own. Resolved by the harness's own link context, so the one missing note
	// draws faint in rendered prose as it does in a cell.
	const links = linkContext();
	const renderMarkdown = rendererOn
		? sheetPasses.begin('', (target) => links.resolves(target))
		: undefined;

	// The view's own draw, shared with the documentation site
	// (`src/standalone/draw.ts`): the popover close, the walk, the grid, the
	// decorations, the headline fit and the detached panel, in the view's order.
	// What is the harness's own arrives as the extras below.
	sheetRoot = drawSheet(into, {
		layout,
		live,
		bodies,
		headlineFit,
		promote,
		redraw: draw,
		extras: ({ config }) => ({
			link: links,
			// The one member Image needs, on `link`'s own terms.
			resource,
			// Every component's prose through the real pass, over the stand-in
			// renderer, as `SheetView` hands it; absent under `renderer=none`.
			...(renderMarkdown === undefined ? {} : { renderMarkdown }),
			// The view's own answer, so a tab survives an edit here exactly as
			// it does in the app: a re-render is what would otherwise reset it.
			activeTab: activeTab.get(config.id),
			onActivateTab: (index: number) => activeTab.set(config.id, index),
			// The same answer for a record set's disclosure, and held the same
			// way: a record left open has to survive an edit anywhere on the
			// sheet, because a commit re-renders everything.
			collapsedGroups: [...(collapsedGroups.get(config.id) ?? [])],
			onToggleGroup: (key: string, collapsed: boolean) => {
				const held = collapsedGroups.get(config.id) ?? new Set<string>();
				if (collapsed) held.add(key);
				else held.delete(key);
				collapsedGroups.set(config.id, held);
			},
			heldNotice: heldNotices.get(config.id),
			onHoldNotice: (stored: string | null) => {
				if (stored === null) heldNotices.delete(config.id);
				else heldNotices.set(config.id, stored);
			},
			// The view's own sort pair, over the in-memory store above, and the
			// hold the view's posture keeps.
			...sortStore.contextFor(layout.name, config.id, () =>
				walkLayout(layout.components).map((entry) => entry.config.id),
			),
			...sortedEntries.sortedEntriesFor(config.id),
			openRecords: [...(openRecords.get(config.id) ?? [])],
			onToggleRecord: (index: number, open: boolean) => {
				const held = openRecords.get(config.id) ?? new Set<number>();
				if (open) held.add(index);
				else held.delete(index);
				openRecords.set(config.id, held);
			},
		}),
	});

	// Always present, so a link gesture has somewhere to write without a rebuild.
	linkLog = into.createEl('p', {
		cls: 'harness-note',
		text: 'Press or hover a link in a cell.',
	});
	into.appendChild(noteBodies());
}

/** What each section would be saved as, so a write bug is visible. */
function noteBodies(): HTMLElement {
	// The *global* `createEl`, which attaches to nothing: this is returned for
	// its caller to place. Its children take the element's own method, so they
	// attach in the order they are built.
	const wrap = createEl('details', { cls: 'harness-bodies' });
	wrap.createEl('summary', { text: 'Note bodies as they would be written' });
	for (const entry of live) {
		wrap.createEl('pre', {
			text: `## ${entry.config.label}\n${entry.body ?? '(nothing stored)'}`,
		});
	}
	return wrap;
}

/**
 * `&confirm=<trigger>` — open the confirmation a press on that trigger would
 * open (`docs/features/record-set-reset-scope.md`).
 *
 * **Through the view's own plan and the view's own words**: `boundTo` and
 * `planTrigger` over the sheet this module holds, and the sheet's own
 * `openResetConfirmation` against the stub `App`. So what is photographed is
 * the count and the refusals a reader would be shown, not a copy of them, and
 * Apply here does nothing, because there is no note to write into — the trigger
 * bar and the notices after a press stay unphotographed (`docs/BACKLOG.md`).
 */
function openConfirmation(name: string): void {
	const plan = planTrigger(name, boundTo(name, live), sheetEnv(layout, live, promote).env);
	// The double's `App`, which a modal only holds; `never` is this
	// repository's spelling for handing the double where the app is typed.
	openResetConfirmation(new App() as never, name, plan, () => undefined);
}

/**
 * The editor pane is rendered once and kept, rather than rebuilt with the sheet.
 * It owns its own redraw — the editor rebuilds itself on every change and the
 * pane restores the scroll across that — and tearing it down from outside would
 * fight the thing being reviewed.
 */
let editorPane: HTMLElement | null = null;
/**
 * Which state the editor pane was built for. It reads its layout from the stub
 * vault, written once when the pane is built, so a pane kept across a state
 * change would show the populated layout beside a sheet rendering the broken
 * one — and a reviewer would be looking at a form that says the field is fine
 * and a card that says it is not, with nothing but the instrument between them.
 */
let editorState: StateName | null = null;
/** The settings tab, which reads no layout and so needs no state of its own. */
let settingsPane: HTMLElement | null = null;
/**
 * The JSON view (`harness/json-pane.ts`), which opens on a starter layout of
 * its own rather than the sheet's, so it too needs no state.
 */
let jsonPane: HTMLElement | null = null;
/**
 * The snapshot view (`harness/snapshot-pane.ts`), on a snapshot the take
 * writes of the chosen state's sheet, built once.
 */
let snapshotPane: HTMLElement | null = null;
/** The compendium's views (`harness/compendium-pane.ts`), on a vault of their own. */
let compendiumPane: HTMLElement | null = null;
/** The compendium editor's views (`harness/compendium-editor-pane.ts`), on a vault of their own. */
let compendiumEditorPane: HTMLElement | null = null;

async function ensureEditor(): Promise<HTMLElement> {
	if (editorPane && editorState === state) return editorPane;
	// Parentless: the pane is kept across redraws and placed by `draw` below.
	const pane = createDiv('harness-editor');
	editorPane = pane;
	editorState = state;
	// Which of the pane's own controls this view wants driven: a tree row
	// selected, an add-menu option chosen. Both are things a reviewer would click
	// and a still cannot.
	const params = new URLSearchParams(window.location.search);
	// What the layout folder holds. The two states the editor draws instead of a
	// tree — no layouts at all, and one whose file will not parse — are reachable
	// no other way here: the **State** buttons break a component's *config*, and
	// a broken config still parses.
	const file = params.get('layout');
	await renderEditorPane(
		pane,
		{
			onLayoutChange: (next) => {
				// Stored values are keyed by component id and survive, which is
				// Constraint 4 in miniature: a layout change never drops data.
				layout = next;
				readLive();
				draw();
			},
		},
		file === 'none' ||
		file === 'broken' ||
		file === 'canvas-demo' ||
		file === 'outside' ||
		file === 'no-file'
			? file
			: layoutFor(state),
		{
			open: params.get('open') ?? undefined,
			// Only ever off: a pane opens with sample values on, so the state
			// worth asking for is the empty canvas.
			samples: params.get('samples') === 'off' ? false : undefined,
			resize: params.get('resize') ?? undefined,
			suggest: params.get('suggest') ?? undefined,
			treeHover: params.get('treeHover') ?? undefined,
			treeDrop: params.get('treeDrop') ?? undefined,
			collapse: params.get('collapse') ?? undefined,
			unsaved: unsavedParam(params.get('unsaved')),
			keptJson: params.get('kept') === 'json',
			undeclaredNotes: params.get('notes') === 'undeclared',
		},
	);
	return pane;
}

/** `&unsaved=write|write-path|invalid`, or nothing for any other value (`PaneView.unsaved`). */
function unsavedParam(value: string | null): 'write' | 'write-path' | 'invalid' | undefined {
	return value === 'write' || value === 'write-path' || value === 'invalid' ? value : undefined;
}

async function ensureSettings(): Promise<HTMLElement> {
	if (settingsPane) return settingsPane;
	// Parentless, as the editor pane above is, and placed by `draw` below.
	const pane = createDiv('harness-settings');
	settingsPane = pane;
	await renderSettings(pane, harnessLayout());
	return pane;
}

/**
 * `&json=clean|error|dangling` and `&search=open`, the states
 * `JsonPaneView` stages, read once when the pane is built.
 */
async function ensureJson(): Promise<HTMLElement> {
	if (jsonPane) return jsonPane;
	// Parentless, as the editor pane above is, and placed by `draw` below. The
	// editor's class too, so the theme's control rules reach its buttons.
	const pane = createDiv('harness-editor harness-json');
	jsonPane = pane;
	const params = new URLSearchParams(window.location.search);
	const wanted = params.get('json');
	await renderJsonPane(pane, {
		state: wanted === 'error' || wanted === 'dangling' ? wanted : 'clean',
		search: params.get('search') === 'open',
	});
	return pane;
}

/**
 * `&snapshot=populated|tab|record|old|unresolved|no-tail|bad-layout|header`,
 * and `&modal=` one of `SNAPSHOT_MODAL_STATES`, the states
 * `SnapshotPaneView` stages, read once when the pane is built.
 */
async function ensureSnapshot(): Promise<HTMLElement> {
	if (snapshotPane) return snapshotPane;
	const pane = createDiv('harness-snapshot');
	snapshotPane = pane;
	const params = new URLSearchParams(window.location.search);
	const pick = <T extends string>(name: string, allowed: readonly T[]): T | undefined => {
		const value = params.get(name);
		return allowed.find((one) => one === value);
	};
	const view: SnapshotPaneView = {
		state: pick('snapshot', ['populated', 'tab', 'record', 'old', 'unresolved', 'no-tail', 'bad-layout', 'header'] as const),
		modal: pick('modal', SNAPSHOT_MODAL_STATES),
	};
	await renderSnapshotPane(
		pane,
		{ layout, sections: live.map((entry) => [entry.config.label, entry.body] as const) },
		view,
	);
	return pane;
}

/**
 * `&view=` one of `COMPENDIUM_STATES`, read once when the pane is built.
 *
 * **Placed before it is staged**, unlike the panes above: the editor's form fills
 * its compendium fields only while they are in the document, and a pane built
 * detached never asks for them (`editor/compendium-reading.ts`).
 */
async function ensureCompendium(): Promise<HTMLElement> {
	if (compendiumPane) return compendiumPane;
	const wanted = new URLSearchParams(window.location.search).get('view');
	const state = COMPENDIUM_STATES.find((one) => one === wanted) ?? 'picker';
	const editor = state.startsWith('layout') || state.startsWith('list') || state === 'switch';
	const pane = createDiv(editor ? 'harness-editor' : 'harness-snapshot');
	compendiumPane = pane;
	draw();
	await renderCompendiumPane(pane, state);
	return pane;
}

/** `&view=` one of `COMPENDIUM_EDITOR_STATES`, placed before it is staged so a state may measure and focus. */
async function ensureCompendiumEditor(): Promise<HTMLElement> {
	if (compendiumEditorPane) return compendiumEditorPane;
	const wanted = new URLSearchParams(window.location.search).get('view');
	const state = COMPENDIUM_EDITOR_STATES.find((one) => one === wanted) ?? 'entry';
	const pane = createDiv('harness-editor');
	compendiumEditorPane = pane;
	draw();
	// What a shot waits for, and fails on (`shot.mjs`, `staged`).
	const { dataset } = document.documentElement;
	try {
		await renderCompendiumEditorPane(pane, state);
		dataset.staged = '';
	} catch (error) {
		dataset.unstaged = `${state}: ${error instanceof Error ? error.message : String(error)}`;
		throw error;
	}
	return pane;
}

/** Build whatever the chosen surface needs before anything is drawn. */
async function ensureSurface(): Promise<void> {
	if (surface === 'editor' || surface === 'both') await ensureEditor();
	if (surface === 'settings') await ensureSettings();
	if (surface === 'json') await ensureJson();
	if (surface === 'snapshot') await ensureSnapshot();
	if (surface === 'compendium') await ensureCompendium();
	if (surface === 'compendium-editor') await ensureCompendiumEditor();
}

/** One column per surface the choice asks for, in the order they are named. */
function draw(): void {
	// The editor pane is detached and re-attached below, and a detached element
	// loses focus — so every layout write, which calls this, used to drop the
	// author's focus on the body. The app never re-parents the pane on a save,
	// so the harness puts the focus back rather than photographing a loss the
	// plugin does not have: without it the canvas's arrow keys stop after the
	// first write, here and nowhere else.
	const focused = document.activeElement;
	/*
	 * **And the sheet's focus and scroll, through the view's own function and so
	 * in the view's own order** (`src/view/sheet-posture.ts`). A commit here redraws everything, and without them
	 * focus fell to the body on every edit, which the app never does, so a check
	 * of what a commit leaves on screen measured the instrument rather than the
	 * plugin (`docs/features/table-scroll-across-rebuild.md`). Read from the old
	 * sheet before it goes, as `renderSheet` reads `contentEl` before it empties
	 * it. No pixels: every shot draws a fresh state, so there is nothing to carry.
	 */
	const before = sheetRoot?.isConnected === true ? sheetRoot : null;
	const posture = before === null ? null : capturePosture(before);
	stage.replaceChildren();

	const column = (build: (into: HTMLElement) => void): void => {
		const pane = stage.createDiv('harness-pane');
		build(pane);
	};

	if (surface === 'sheet' || surface === 'both') column(renderSheet);
	if ((surface === 'editor' || surface === 'both') && editorPane) {
		column((into) => into.appendChild(editorPane as HTMLElement));
	}
	if (surface === 'settings' && settingsPane) {
		column((into) => into.appendChild(settingsPane as HTMLElement));
	}
	if (surface === 'json' && jsonPane) {
		column((into) => into.appendChild(jsonPane as HTMLElement));
	}
	if (surface === 'snapshot' && snapshotPane) {
		column((into) => into.appendChild(snapshotPane as HTMLElement));
	}
	if (surface === 'compendium' && compendiumPane) {
		column((into) => into.appendChild(compendiumPane as HTMLElement));
	}
	if (surface === 'compendium-editor' && compendiumEditorPane) {
		column((into) => into.appendChild(compendiumEditorPane as HTMLElement));
	}
	if (posture !== null && sheetRoot !== null && sheetRoot !== before) {
		restorePosture(sheetRoot, posture);
	}
	if (
		focused instanceof HTMLElement &&
		focused.isConnected &&
		document.activeElement !== focused
	) {
		focused.focus({ preventScroll: true });
	}
}

/**
 * The base font size the sheet's relative units resolve against. `0` leaves the
 * inherited size alone, which is 16px here against the app's 15.
 *
 * **Not the vault's text-size setting**, which this used to claim. Obsidian
 * 1.14.4 sets `body` to `--font-ui-medium` and nothing on a view, and the
 * setting reaches only `--font-text-size`, which the markdown views read. So the
 * sheet's `em` moves for a theme or a snippet that sets a size on it, and that is
 * what `text=` stands for (UI.md §5).
 *
 * It moves every `em`-relative rule the plugin declares — the card's headline
 * number, the level ring and the delete glyph beside it, the 0.85 secondary
 * sizes — and deliberately not Obsidian's fixed-px `--font-ui-*` tokens, which
 * do not move for the user either. So a shot at 24 shows exactly what UI.md
 * §5's "relative units, so the card scales with whatever sets the sheet's size"
 * is worth, and claims nothing beyond it.
 */
function setText(size: string): void {
	stage.style.fontSize = size === '0' ? '' : `${size}px`;
}

/**
 * A phone's own text size, as the app reads it: every `--font-ui-*` there is a
 * share of `--preferred-text-scale`, which follows the system setting. Nothing on
 * a desktop reads it, so it is only worth asking for with `platform: 'phone'`.
 */
function setTextScale(scale: string | null): void {
	if (scale !== null) document.body.style.setProperty('--preferred-text-scale', scale);
}

/**
 * The theme's `--corner-shape`, or the app's own when `null`.
 *
 * The calibrated stylesheet sets it to `round`, the app's default, so until this
 * existed every shot drew a corner the way a circle draws one and a rule that
 * restated a shape could not be told from one that followed it. A community
 * theme in real use sets `superellipse(1.1)` on `.theme-dark`, and the app's own
 * `button` rule passes it to every `<button>` on a sheet through
 * `--button-corner-shape` (`docs/features/modifier-set-ring-mark.md`).
 *
 * On `body` because that is where the app declares the variables built from it:
 * `--button-corner-shape: var(--corner-shape)` is resolved where it is
 * declared, so a value set lower down would reach nothing that reads the
 * button's. Inline so it wins over the palette blocks on the same element, as a
 * theme's later stylesheet does.
 */
function setCornerShape(shape: string | null): void {
	if (shape === null) document.body.style.removeProperty('--corner-shape');
	else document.body.style.setProperty('--corner-shape', shape);
}

/**
 * Light or dark, without disturbing the other classes body carries.
 *
 * It used to be an assignment to `className`, which was fine while the theme was
 * the only thing written there. `harness-bounded` lives there too now, and an
 * assignment would drop it on the next press of **Dark** — an instrument that
 * silently leaves the mode it was put in is worse than one that never had it.
 */
function setTheme(theme: string): void {
	document.body.classList.toggle('theme-dark', theme === 'dark');
	document.body.classList.toggle('theme-light', theme !== 'dark');
}

/**
 * Whether the surface is held to the window's height or allowed to grow past it.
 *
 * Everything the class does is in `theme.css`; what it means is that the pane
 * scrolls inside itself the way a leaf does, so a shot has a fold in it.
 */
function setBounded(on: boolean): void {
	document.body.classList.toggle('harness-bounded', on);
}

function press(group: string, value: string): void {
	// Array.from rather than iterating the NodeList directly: the plugin's
	// tsconfig omits DOM.Iterable, and the harness must not widen it.
	const buttons = Array.from(
		document.querySelectorAll<HTMLButtonElement>(`[data-${group}]`),
	);
	for (const button of buttons) {
		button.setAttribute('aria-pressed', String(button.dataset[group] === value));
	}
}

document
	.querySelector('.harness-bar')
	?.addEventListener('click', (event) => {
		const button = (event.target as HTMLElement).closest('button');
		if (!button) return;
		const { theme, width, text, state: wanted, surface: pane } = button.dataset;
		if (theme !== undefined) {
			setTheme(theme);
			press('theme', theme);
		}
		if (width !== undefined) {
			stage.style.maxWidth = width === '0' ? 'none' : `${width}px`;
			press('width', width);
		}
		if (text !== undefined) {
			setText(text);
			press('text', text);
		}
		if (wanted !== undefined) {
			loadState(wanted as StateName);
			press('state', wanted);
			// The editor pane reads the state's own layout, so switching state
			// rebuilds it rather than leaving it on the last one.
			void ensureSurface().then(draw);
		}
		if (pane !== undefined) {
			surface = pane as Surface;
			press('surface', pane);
			stage.classList.toggle('harness-split', surface === 'both');
			void ensureSurface().then(draw);
		}
	});

/**
 * Open in a named state:
 * `?surface=editor&theme=dark&width=620&text=24&state=empty`.
 *
 * Two more for the editor pane, whose controls a still cannot press:
 * `&open=<component id>` selects that component, and `::sheet::` selects the
 * layout itself; `&picker=open` opens the component picker, `&pickerQuery=`
 * types into its search, `&pickerActive=<type>` or `<type>:<index>` presses a
 * line so its preview draws, `&pickerInto=<container id>` chooses a
 * destination, and `&pickerAdd` presses **Add** once the rest is done. And
 * `&samples=off` presses the pane's **Sample values** toggle off, which is the
 * only way to photograph the empty canvas now that a pane opens filled.
 *
 * Four for the tree (`docs/features/layout-editor-tree.md` §9): `&collapse=<id>,…`
 * presses each container's chevron in order, `&menu=<id>` opens that row's menu
 * and leaves it open, and `&treeKey=<id>:<ArrowUp|ArrowDown|ArrowRight|ArrowLeft>`
 * focuses that row's name and presses the Alt chord, which shows a completed
 * move or a refused one's line under the row. `&paste=<id>:<fixture>[:config]`
 * pastes onto that row — a copy from `CLIPBOARD_FIXTURES`, or `self` for a copy
 * of the row itself — by Mod+V, or by **Paste configuration** with `:config`.
 *
 * And one for what the layout *folder* holds: `&layout=none` for a vault with no
 * layouts in it, `&layout=broken` for one whose file will not parse, and
 * `&layout=outside` for a valid layout filed outside the folder, which the pane
 * opens with a line saying no character can use it, and `&layout=no-file` for
 * a folder holding a layout with the pane open on none. None is reachable
 * through **State**, which breaks a component's config and leaves the file
 * perfectly parseable where it is.
 *
 * And one for the theme's corner: `&corner=<corner-shape>` sets the theme's
 * `--corner-shape`, `&corner=squircle` or `&corner=superellipse(1.1)`, so a
 * shape the calibrated `round` hides can be photographed (`setCornerShape`).
 *
 * And one for the fold: `&bounded` holds the surface to the window's height, so
 * it scrolls inside itself the way a leaf scrolls inside a workspace. The
 * default is the opposite — the pane grows and a shot captures the whole surface
 * — and that default is right, because a review that has to scroll for its
 * findings misses them. What it costs is that **nothing about scrolling,
 * clipping, or what falls below the fold is visible in a grown shot**, which is
 * how a pane with one scroller for both its columns shipped behind a 4600px
 * capture. It takes no value, because the fold is not a number this page gets to
 * pick: it is the viewport minus the bar, and `theme.css` carries both
 * subtractions and why neither is the number a shot passes as `size=`.
 *
 * A query rather than a pair of buttons in the bar, which is what this was
 * first. The bar at 1400 had no room for a seventh group, so it wrapped to two
 * rows and took 38px off every shot at that width — four of the defaults —
 * for a mode none of them use. Every other control a still cannot press is a
 * query for its own reasons; this one is a query because the bar is not free.
 *
 * And one for focus: `&focus=<css selector>` focuses the first element matching
 * it once the surface has drawn. A still cannot press Tab, so until this existed
 * *no* focus treatment had ever been photographed — every "focus is visible on
 * every interactive element" reading in `docs/UI.md` §11 was taken by hand or
 * taken on trust. The rule the sheet uses is `:focus` rather than
 * `:focus-visible`, so a programmatic focus paints exactly what a tab press
 * would.
 *
 * And one for a press: `&press=<css selector>` clicks the first element matching
 * it once the surface has drawn. Same argument as focus one step on — a still
 * cannot press either, and the modifier breakdown lives behind a press, so until
 * this existed the feature's own differentiator had never been photographed.
 *
 * A screenshot has no way to click, so without this only the default view can
 * ever be captured — and the settings tab, which is most of what needs looking
 * at, would be unreachable to any automated shot or to a link in a review.
 */
function applyQuery(): void {
	const params = new URLSearchParams(window.location.search);
	const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
	setTheme(theme);
	press('theme', theme);

	const width = params.get('width') ?? '0';
	stage.style.maxWidth = width === '0' ? 'none' : `${width}px`;
	press('width', width);

	// Present at all, whatever it is spelled as: `&bounded` alone is the form
	// the shots use, and `&bounded=1` should not mean something else.
	setBounded(params.get('bounded') !== null);

	const text = params.get('text') ?? '0';
	setText(text);
	press('text', text);

	setTextScale(params.get('scale'));

	setCornerShape(params.get('corner'));

	// Before the state loads, since the layout a state draws carries it.
	formsTint = params.get('tint');
	const wanted = params.get('state');
	loadState(
		wanted === 'empty' ||
			wanted === 'unmodified' ||
			wanted === 'effective' ||
			wanted === 'broken' ||
			wanted === 'pinned-add' ||
			wanted === 'record-groups' ||
			wanted === 'text-groups' ||
			wanted === 'text-fields' ||
			wanted === 'notes' ||
			wanted === 'stopped' ||
			wanted === 'three-parts' ||
			wanted === 'long-values' ||
			wanted === 'forms' ||
			wanted === 'forms-none' ||
			wanted === 'forms-none-one' ||
			wanted === 'forms-none-tint' ||
			wanted === 'forms-none-zone' ||
			wanted === 'forms-empty' ||
			wanted === 'forms-none-long' ||
			wanted === 'forms-two' ||
			wanted === 'forms-zero' ||
			wanted === 'forms-below' ||
			wanted === 'forms-mook' ||
			wanted === 'forms-expanded' ||
			wanted === 'forms-drift' ||
			wanted === 'forms-error' ||
			wanted === 'forms-missing' ||
			wanted === 'forms-tint' ||
			wanted === 'forms-tint-two' ||
			wanted === 'forms-tint-error' ||
			wanted === 'forms-tint-pool' ||
			wanted === 'forms-tint-track' ||
			wanted === 'forms-roster-score' ||
			wanted === 'forms-roster-band' ||
			wanted === 'forms-roster-band-score' ||
			wanted === 'forms-tint-corners' ||
			wanted === 'companion-familiar' ||
			wanted === 'companion-picture' ||
			wanted === 'companion-mook' ||
			wanted === 'companion-npc' ||
			wanted === 'companion-npc-list' ||
			wanted === 'companion-empty' ||
			wanted === 'markdown' ||
			wanted === 'modifier-states' ||
			wanted === 'modifier-states-cycle' ||
			wanted === 'modifier-states-roster-card' ||
			wanted === 'modifier-states-roster-band' ||
			wanted === 'modifier-states-roster-card-middle' ||
			wanted === 'modifier-states-roster-card-two' ||
			wanted === 'modifier-states-ring-end' ||
			wanted === 'modifier-states-ring-end-off' ||
			wanted === 'modifier-set-ring-mark' ||
			wanted === 'modifier-options' ||
			wanted === 'round-tracks' ||
			wanted === 'row-fill' ||
			wanted === 'sorted' ||
			GROUP_TARGET_STATES.includes(wanted ?? '') ||
			POOL_GRANT_STATES.includes(wanted ?? '')
			? (wanted as StateName)
			: 'populated',
	);
	press('state', state);
	for (const placing of params.getAll('place')) placeComponent(placing);

	const pane = params.get('surface');
	surface =
		pane === 'editor' ||
		pane === 'settings' ||
		pane === 'both' ||
		pane === 'json' ||
		pane === 'snapshot' ||
		pane === 'compendium' ||
		pane === 'compendium-editor'
			? pane
			: 'sheet';
	press('surface', surface);
	stage.classList.toggle('harness-split', surface === 'both');

	const focus = params.get('focus');
	/** After the surface exists, or there is nothing matching to focus yet. */
	const focusWanted = (): boolean => {
		if (focus === null) return true;
		const target = document.querySelector<HTMLElement>(focus);
		target?.focus();
		return target !== null;
	};

	/*
	 * **`&bar=off` drops the harness's own toolbar**, for a shot whose subject is a
	 * floating surface anchored near the top of the page.
	 *
	 * The bar is sticky chrome the app does not have, and `showPopover` places a
	 * bubble above its anchor wherever `box.top - height - 8 >= 0` — measured against
	 * the *viewport*, which knows nothing about a toolbar sitting in the first 85px.
	 * Armour class is the only card on this sheet whose breakdown draws on two
	 * components, so it is the only one that can show the qualified form, and at nine
	 * contributors its bubble opens at y=76 under a bar whose bottom is 85: nine
	 * pixels of the first contributor's ascenders, sliced.
	 *
	 * Dropping the bar rather than moving the card, because there is no lower card
	 * with two sources; rather than padding the stage, which would shift every sheet
	 * shot by 85px to fix one; and rather than teaching `placeAnchored` about a bar,
	 * which is production code that would then carry the instrument's artefact.
	 */
	if (params.get('bar') === 'off') {
		document.querySelector('.harness-bar')?.remove();
	}

	const pressed = params.getAll('press');
	/**
	 * Press one element once the surface has drawn, so a still can capture what a
	 * press reveals.
	 *
	 * `&focus=`'s sibling and its argument exactly: until that existed no focus
	 * treatment had ever been photographed, and until this existed neither had the
	 * modifier breakdown, in either of its two forms. Five of item modifiers'
	 * surfaces were in none of the twenty default shots and had to be reviewed by
	 * driving a browser, which means the next reviewer is blind to the same
	 * things — and `CLAUDE.md`'s whole method is to review appearance by looking
	 * at it.
	 *
	 * A synthetic `click()` and not a pointer sequence, which is what makes this
	 * five lines rather than a mouse-event harness: every surface worth pressing
	 * here answers a plain `click` — the card's derived and the table's computed
	 * cell both bind one directly. The gestures that genuinely need a pointer are
	 * `bindLongPress` and the pool's scrub, and neither is a second door onto
	 * something a still cannot otherwise reach, so nothing here is waiting on
	 * them.
	 *
	 * A press, unlike a focus, can change what is on screen — which is the point.
	 * It runs after `draw()` so the element exists, and the popover it opens is
	 * fixed to the viewport and dismissed only by a real pointerdown, so it
	 * survives to be captured.
	 */
	/**
	 * `&scroll=<selector>` — scroll that element into view *inside its own
	 * scrollport*, without moving the page.
	 *
	 * `&focus=`'s and `&press=`'s sibling, added for their reason exactly: a
	 * component whose box is a fixed placement with its content scrolling inside
	 * shows only what fits, so every state below the cut is in no shot. A Record
	 * set's list is the first of these — the sample's `traits` holds six records
	 * in a three-row box, and three ceiling states a design review has to rule on
	 * are records four to six.
	 *
	 * **Rather than reshaping the sample so the states land above the cut**, which
	 * would be shaping the subject to the photograph — the clipping is the
	 * component working, and what was missing was a way to point a camera at the
	 * rest of it.
	 *
	 * `scrollTop` on the nearest scrollable ancestor, not `scrollIntoView`: that
	 * scrolls the page as well, and every sheet shot is a full-height capture
	 * whose framing assumes the page is at the top.
	 */
	const scrolled = params.getAll('scroll');
	const scrollWanted = () => {
		for (const selector of scrolled) {
			const target = document.querySelector<HTMLElement>(selector);
			if (target === null) continue;
			for (
				let box = target.parentElement;
				box !== null;
				box = box.parentElement
			) {
				if (box.scrollHeight <= box.clientHeight) continue;
				box.scrollTop =
					target.offsetTop - box.offsetTop - (box.clientHeight - target.offsetHeight) / 2;
				break;
			}
		}
	};

	/**
	 * `&scrollx=<selector>|<left|right>` — scroll that element sideways to one
	 * end, `&scroll=`'s sibling for the other axis. The add control is outside
	 * the table's scroller, so a claim that its label stays in view with the table
	 * scrolled to both ends needs a still of each end.
	 *
	 * `&scrolly=<selector>|<top|bottom>` — the same on the block axis.
	 * `&scroll=` centres a target inside its scrollport, which never lands at
	 * the end, and the placed scroll cue is only gone there, so its claim needs
	 * a still of each end.
	 *
	 * One reading of both, so the two parameters cannot come to parse their
	 * `selector|end` pair differently.
	 */
	const scrolledToEnds = [
		...params.getAll('scrollx').map((wanted) => ({ wanted, far: 'right', axis: 'x' as const })),
		...params.getAll('scrolly').map((wanted) => ({ wanted, far: 'bottom', axis: 'y' as const })),
	];
	const scrollToEndsWanted = () => {
		for (const { wanted, far, axis } of scrolledToEnds) {
			const [selector, end] = wanted.split('|');
			const target = document.querySelector<HTMLElement>(selector ?? '');
			if (target === null) continue;
			if (axis === 'x') target.scrollLeft = end === far ? target.scrollWidth : 0;
			else target.scrollTop = end === far ? target.scrollHeight : 0;
		}
	};

	const pressWanted = () => {
		/*
		 * **Several, in order**, because the form this now opens has a second
		 * disclosure inside it: the panel opens with its list, and a press on a line
		 * opens that part's own six fields. One press could photograph the list or
		 * nothing, and `docs/UI.md` §11's whole argument is against reviewing a
		 * surface by reading its code. Each press runs against the DOM the one
		 * before it left, which is what makes a second selector able to name
		 * something only the first press drew.
		 */
		for (const selector of pressed) {
			document.querySelector<HTMLElement>(selector)?.click();
		}
	};

	/**
	 * `&type=<selector>|<text>` — put `text` in that field and leave it, so a
	 * still can capture what a *commit* reveals.
	 *
	 * `&focus=`'s and `&press=`'s third sibling, added for their reason exactly.
	 * A refusal at the commit is a whole class of surface no shot could reach:
	 * `editable.ts` reports one on blur, so the sentence a reader gets for a
	 * wikilink typed into a fence, a `## ` in a prose block, a record left
	 * nameless, a picture reference that is not an embed, or a note renamed onto
	 * one that already exists is drawn only after somebody types and looks away.
	 * Every one of those was argued in code and photographed nowhere.
	 *
	 * **The rename's collision is the case that forced it.** It is the one refusal
	 * on the sheet whose sentence a component cannot produce at all — the host
	 * answers it, asynchronously — so there is no state a fixture could be written
	 * into that would draw it. The only way to see it is to commit.
	 *
	 * `input` then `blur`, which is the gesture rather than an imitation of it:
	 * the value is set, the draft's own listeners run, and blur is what
	 * `editable.ts` commits on. Split on the *first* `|` only, so a refusal
	 * message containing one is still typeable.
	 */
	const typed = params.getAll('type');
	const typeWanted = () => {
		for (const request of typed) {
			const at = request.indexOf('|');
			const selector = at === -1 ? request : request.slice(0, at);
			const text = at === -1 ? '' : request.slice(at + 1);
			const field = document.querySelector<HTMLInputElement>(selector);
			if (field === null) continue;
			field.focus();
			field.value = text;
			field.dispatchEvent(new Event('input', { bubbles: true }));
			// An editor field commits on `change` (`editor/field-commit.ts`), which
			// a value set from script does not raise on blur; a sheet field commits
			// on the blur itself. Only the editor's controls carry a focus token,
			// so that is what tells the two apart.
			if (field.dataset.sheetsmithFocus !== undefined) {
				field.dispatchEvent(new Event('change', { bubbles: true }));
			}
			field.blur();
		}
	};

	/**
	 * `&resize=<id>:<dx>,<dy>` — drag that component's own resize corner by
	 * `(dx, dy)` pixels and leave the gesture mid-flight, pointer still
	 * captured, so the shot shows a real reflow rather than a static end
	 * state (`docs/features/grid-canvas.md` §3, §7). Driven here rather than
	 * inside `ensureEditor`, after `draw()` has appended the pane: a resize
	 * reads real geometry (`getBoundingClientRect`), and every rect on an
	 * unattached element reads zero, which `open=`/`picker=` never hit
	 * because a synthetic `click`/`change` dispatches correctly either way.
	 */
	const resize = params.get('resize');
	/**
	 * `&drag=<id>:<dx>,<dy>` — the same, on the block itself rather than on its
	 * corner, so a still can catch a component part-way through being moved.
	 *
	 * `&resize=`'s sibling, and added for the reason that one already carries:
	 * the grid a gesture draws behind itself (`grid-guides.ts`) exists only
	 * while a pointer is down and is gone before the release, so the move — the
	 * commoner of the two gestures, and the one where a lifted block sits over
	 * the lattice — was reachable in no shot at all.
	 */
	const drag = params.get('drag');
	/**
	 * `&suggest=<focus token>:<text>` — type into a formula field and leave its
	 * name suggester open over it. Driven here rather than inside `ensureEditor`
	 * for `resize`'s reason one line up: the popup is placed against the field's
	 * real box, and every rect on an unattached element reads zero.
	 */
	const suggest = params.get('suggest');
	const confirm = params.get('confirm');

	void ensureSurface().then(async () => {
		draw();
		// **Every gesture below waits for the prose to land.** Markdown arrives
		// through the pass a task after the draw, as it does in the app, and a
		// reader presses a sheet whose prose is on screen; pressing before it
		// landed photographed states the app never draws, the layout still
		// moving under a press that had already been made. A task rather than a
		// microtask: the stand-in and the pass chain several.
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		// Over the sheet it was planned from, once that sheet is drawn.
		if (confirm !== null) openConfirmation(confirm);
		// Before the presses, as it always was — unless the view also scrolls, in
		// which case it goes after the scroll (below). A programmatic focus scrolls
		// its control into view by the same algorithm a Tab press uses, honouring
		// `scroll-padding`, so "focus a control the scrolled list has put under a
		// sticky strip" is only photographable if the list is scrolled *first*:
		// focused first, the scroll then moved the list out from under a control
		// that had already been brought into view.
		const focusedEarly = scrolled.length === 0 && focusWanted();
		pressWanted();
		// After the presses, and before the scroll: a commit can draw a message,
		// and a message is a thing worth scrolling to.
		typeWanted();
		// **A focus target only a press draws is focused after it**, and after
		// the typing, so a field a view filled is focused holding that text: a
		// Stat block zone's edit box exists only under Every form, and the shot
		// of it growing types a paragraph in first. Tried before the presses
		// first, so every view that focuses something already on screen keeps
		// its order.
		if (scrolled.length === 0 && !focusedEarly) focusWanted();
		// **And again after the presses, where something is to be scrolled**:
		// a press redraws, and a scroll to a box's end taken before the redraw's
		// prose landed measured a box still missing it. Only then, so a view that
		// presses and does not scroll keeps the timing it was photographed at.
		if (scrolled.length > 0 || scrolledToEnds.length > 0) {
			await new Promise((resolve) => window.setTimeout(resolve, 0));
		}
		// After the presses, so a press that draws something can be scrolled to.
		scrollWanted();
		scrollToEndsWanted();
		if (scrolled.length > 0) focusWanted();
		// The component picker, once the pane is on screen: opening it scrolls
		// the search field clear of the pinned bar, which reads real geometry.
		if (editorPane) {
			await drivePicker(editorPane, {
				picker: params.get('picker') === 'open' ? 'open' : undefined,
				pickerQuery: params.get('pickerQuery') ?? undefined,
				pickerActive: params.get('pickerActive') ?? undefined,
				pickerInto: params.get('pickerInto') ?? undefined,
				pickerAdd: params.has('pickerAdd') ? true : undefined,
			});
		}
		if (editorPane) {
			await driveTree(editorPane, {
				menu: params.get('menu') ?? undefined,
				treeKey: params.get('treeKey') ?? undefined,
				paste: params.get('paste') ?? undefined,
			});
		}
		if (resize !== null && editorPane) {
			await driveResize(editorPane, resize);
		}
		if (drag !== null && editorPane) {
			await driveDrag(editorPane, drag);
		}
		if (suggest !== null && editorPane) {
			await driveSuggest(editorPane, suggest);
		}
	});
}

applyQuery();
