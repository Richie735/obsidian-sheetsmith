/*
 * Drawing a character's grid from its note and its layout: the one sequence the
 * sheet view and the snapshot view both call (`docs/features/character-
 * snapshots.md` § The snapshot view).
 *
 * **Out of `SheetView.renderSheet` so a second view draws through it rather
 * than beside it.** `buildSheet`'s own comment records that a copy of this
 * sequence once dropped the modifier input with the whole suite green, and a
 * snapshot that drew its grid its own way would show a sheet the live one never
 * drew. So everything from the grid element to the headline fit is here, and a
 * host hands in only what differs: the per-component context it owns (the
 * write, the suggesters), and whether a promotion has a layout to write to.
 *
 * **What it does not do** is anything that acts rather than draws: the trigger
 * bar, the promoted-field write, the grant bookkeeping and the posture restore
 * stay with the sheet view, since a snapshot does none of them. It imports
 * nothing a host does not already, and no vault access.
 *
 * The reader's posture it is handed (which tab is open, which records, which
 * groups are collapsed) is `reader-posture.ts`'s, held by each view.
 */

import { FunctionLibrary } from '../formula/expression';
import { parseFunctions } from '../formula/functions';
import { FormulaEnv, formulaContext } from '../formula/resolve';
import { buildSheet } from '../formula/sheet';
import { CharacterNote } from '../parse/character';
import { DEFAULT_COLUMNS, Layout } from '../parse/layout';
import type { ReaderPosture } from './reader-posture';
import {
	ComponentConfig,
	ComponentDefinition,
	LinkContext,
	ModifierContext,
	PromoteResult,
	RenderContext,
	TypedEffect,
} from '../types';
import { revealWhenTruncated } from '../ui/truncation';
import type { GridComponent } from './grid-cells';
import { renderGrid, walkLayout } from './grid-cells';
import { WalkEntry } from '../parse/layout-walk';
import { HeadlineFit } from './headline-fit';
import { RenderMarkdown } from './markdown-pass';
import {
	applyDecorations,
	bufferLinesIn,
	choiceLinesIn,
	inPlayDecorations,
	stateLinesIn,
} from './placement-decorations';
import { readComponents } from './read-components';

/** A component read for this render, with whatever its section gave up. */
export interface PreparedComponent {
	config: ComponentConfig;
	component: ComponentDefinition | undefined;
	error: string | null;
	data: unknown;
}

/** What a host adds to each component's context, beyond what the draw builds. */
export type HostContext = (
	entry: { config: ComponentConfig; component: ComponentDefinition; data: unknown },
	drawn: { walk: readonly WalkEntry[]; library: FunctionLibrary },
) => Pick<RenderContext, 'onChange'> &
	Partial<Omit<RenderContext, 'renderChildren' | 'childRegions'>>;

export interface SheetDrawOptions {
	note: CharacterNote;
	layout: Layout;
	link: LinkContext;
	renderMarkdown: RenderMarkdown;
	headlineFit: Pick<HeadlineFit, 'watch'>;
	posture: Pick<ReaderPosture, 'contextFor'>;
	context: HostContext;
	/**
	 * How the host writes a promoted definition into the layout file (SPEC §8).
	 * Absent where there is no layout to write to — a snapshot reads a frozen
	 * copy — and the modifier form then offers no **Save to the layout**.
	 */
	promote?: (name: string, effect: TypedEffect) => Promise<PromoteResult>;
	/**
	 * What to draw, where it is not what computes: a snapshot compare's rebuilt
	 * tree and the entry each of its configs draws with (`compare-plan.ts`).
	 * `note` and `layout` above are then the snapshot's frozen pair, which every
	 * number is computed from (`docs/features/snapshot-compare.md` § What the
	 * sheet draws). Absent everywhere else, and the grid draws what computes.
	 */
	draw?: { components: ComponentConfig[]; entries: readonly GridComponent[] };
	/**
	 * The components as already read from `note`, one of them holding other data:
	 * a trial's (`sheet-trial.ts`). Absent, they are read here.
	 */
	read?: readonly PreparedComponent[];
}

export interface DrawnSheet {
	grid: HTMLElement;
	walk: readonly WalkEntry[];
	prepared: readonly PreparedComponent[];
	library: FunctionLibrary;
	env: FormulaEnv;
	modifiers: ModifierContext;
}

/**
 * Draw `note` through `layout` into a new grid at the end of `root`, and
 * return what a host acting on the sheet needs from the draw.
 */
export function drawSheetGrid(root: HTMLElement, options: SheetDrawOptions): DrawnSheet {
	const { note, layout, link, renderMarkdown, headlineFit, posture, context, promote, draw, read } = options;

	const grid = root.createDiv('sheetsmith-grid');
	grid.style.setProperty('--sheetsmith-columns', String(layout.columns ?? DEFAULT_COLUMNS));

	// Grid order, not file order, and depth first: a container's children
	// are read where the container sits, before its next neighbour (SPEC
	// §8). Explicit grid-column/row make DOM order invisible while a grid
	// holds, but it decides two things that matter: tab order, and the
	// single-column sequence once the narrow reflow drops the grid and lays
	// cells out in DOM order.
	const walk = walkLayout(layout.components);

	const { prepared, library, env, modifiers, marked } = computeSheet(note, layout, walk, promote, read);

	// A compare draws today's tree over the frozen sheet's numbers; every other
	// draw draws exactly what it computed.
	const drawnWalk = draw === undefined ? walk : walkLayout(draw.components);
	const entries = draw === undefined ? prepared : draw.entries;

	renderGrid(grid, drawnWalk, entries, (entry) => ({
		...formulaContext(entry.component, entry.config, entry.data, env),
		link,
		modifiers,
		renderMarkdown,
		...posture.contextFor(entry.config.id),
		...context(entry, { walk: drawnWalk, library }),
	}));

	// The form tint, after every component has drawn and stamped its values
	// (`placement-decorations.ts`), read off the same breakdowns the numbers'
	// own popovers open.
	applyDecorations(
		grid,
		inPlayDecorations(
			marked,
			(name) => modifiers.breakdown(name),
			// And every ring a modifier set, which needs no slot (D11), and every
			// buffer a form in play's grant is drawing (granted-temporary-points D12).
			[
				...stateLinesIn(grid, modifiers),
				...bufferLinesIn(prepared, modifiers),
				...choiceLinesIn(prepared, modifiers),
			],
		),
		revealWhenTruncated,
	);

	// Every headline a component stamped, measured and watched for a resize
	// (`view/headline-fit.ts`), after every component has drawn.
	headlineFit.watch(grid);

	return { grid, walk: drawnWalk, prepared, library, env, modifiers };
}

/**
 * Compute a sheet without drawing it: every component read, the function
 * library, and `buildSheet` over them. What `drawSheetGrid` draws from, and
 * what a compare's never-drawn now sheet is, so the two cannot compute one note
 * two ways.
 */
export function computeSheet(
	note: CharacterNote,
	layout: Layout,
	walk: readonly WalkEntry[] = walkLayout(layout.components),
	promote?: (name: string, effect: TypedEffect) => Promise<PromoteResult>,
	read: readonly PreparedComponent[] = readComponents(note, walk),
): {
	prepared: readonly PreparedComponent[];
	library: FunctionLibrary;
	env: FormulaEnv;
	modifiers: ModifierContext;
	marked: ReadonlySet<string>;
} {
	// Read everything before rendering anything: a formula may name any
	// component on the sheet, including one that sits later in grid order or
	// inside a container that is closed, so the name table has to be complete
	// before the first card draws. A component that failed to read publishes
	// nothing, which makes formulas depending on it report an unknown name
	// rather than compute from a blank.
	const prepared = read;

	// The layout's own arithmetic (SPEC §5). Definitions that failed to parse
	// are left out and reported in the layout editor, where they can be fixed;
	// a formula calling one fails on its own component.
	const { library } = parseFunctions(layout.functions);

	// **One call rather than the five steps it is made of**, and the reason is
	// that review could not see the five: dropping the modifier input here left
	// the whole suite green while every card read unmodified and every modifier
	// cell still drew `zap`. `buildSheet` holds the sequence, and
	// `formula/sheet.test.ts` scans every host for it.
	const { env, modifiers, marked } = buildSheet(layout, prepared, library, promote);
	return { prepared, library, env, modifiers, marked };
}
