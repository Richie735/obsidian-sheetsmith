/*
 * A sheet drawn outside the app: the environment every formula resolves
 * against, and the draw the sheet view makes around `renderGrid`, for the
 * harness and the documentation site (`docs/features/user-docs-site.md`).
 *
 * **Through the view's own modules, never a copy of their steps.** An
 * instrument that published or wired modifiers differently from the plugin
 * would sign off on marks the plugin never draws, and a copy of the sequence is
 * exactly what the harness once had, until three separate mutations of it were
 * measured to leave the suite green. What differs per host arrives as
 * arguments: the harness's link context, pictures, markdown passes and posture
 * maps, and the site's nothing at all.
 */

import { parseFunctions } from '../formula/functions';
import { FormulaEnv, formulaContext } from '../formula/resolve';
import { buildSheet } from '../formula/sheet';
import { Layout } from '../parse/layout';
import { ModifierContext, RenderContext } from '../types';
import { dropDetachedAnchoredPanel } from '../ui/anchored-panel';
import { closePopover } from '../ui/popover';
import { revealWhenTruncated } from '../ui/truncation';
import { renderGrid, walkLayout } from '../view/grid-cells';
import { HeadlineFit } from '../view/headline-fit';
import {
	applyDecorations,
	bufferLinesIn,
	choiceLinesIn,
	inPlayDecorations,
	stateLinesIn,
} from '../view/placement-decorations';
import { applyEdit, Live } from './sections';

/** How a host writes one promoted definition into its layout (`buildSheet`'s own argument). */
export type Promote = NonNullable<Parameters<typeof buildSheet>[3]>;

/** What a host adds to each component's context, over the base every host shares. */
export type ContextExtras = (
	entry: Live,
) => Partial<Omit<RenderContext, 'renderChildren' | 'childRegions'>>;

/**
 * What every formula on the sheet resolves against, built by the view's own
 * `buildSheet`, with the layout's own function library beside it.
 */
export function sheetEnv(
	layout: Layout,
	entries: readonly Live[],
	promote?: Promote,
): { env: FormulaEnv; modifiers: ModifierContext; marked: ReadonlySet<string> } {
	return buildSheet(layout, entries, parseFunctions(layout.functions).library, promote);
}

export interface DrawOptions {
	layout: Layout;
	/** Every section as read, which an edit updates in place. */
	live: Live[];
	/** The note's bodies by component id, which an edit writes into. */
	bodies: Map<string, string | null>;
	/** The host's headline fit pass, one per sheet as the view owns one. */
	headlineFit: HeadlineFit;
	/** Run after an edit has been written and re-read. */
	redraw: () => void;
	extras?: ContextExtras;
	promote?: Promote;
}

/**
 * Draw the sheet into `into` in the view's own order, and return its root, the
 * element the view's `contentEl` stands for.
 */
export function drawSheet(into: HTMLElement, options: DrawOptions): HTMLElement {
	const { layout, live, bodies, headlineFit, redraw, extras, promote } = options;
	/*
	 * The view's own first step on a rebuild (`SheetView.renderSheet`): every
	 * popover is closed, because what it was anchored to is about to be
	 * replaced. Page-global, so a redraw of one sheet closes a popover another
	 * sheet on the same page has open.
	 */
	closePopover();
	headlineFit.disconnect();
	const view = into.createDiv('sheetsmith-view');

	const grid = view.createDiv('sheetsmith-grid');
	grid.style.setProperty('--sheetsmith-columns', String(layout.columns ?? 12));

	const { env, modifiers, marked } = sheetEnv(layout, live, promote);

	// The view's own walk and the view's own descent through it, so no host can
	// order or nest the sheet differently from the thing it is measuring.
	renderGrid(grid, walkLayout(layout.components), live, (entry) => {
		const { config, component, data } = entry;
		return {
			...formulaContext(component, config, data, env),
			// The entry the grid was given, which is this module's own `Live`:
			// the edit writes the re-read section back into it.
			onChange: (edited: unknown) => {
				applyEdit(entry as Live, edited, bodies);
				redraw();
			},
			// The sheet-wide half of modifiers: what accepts one, and what has
			// been pushed at each name.
			modifiers,
			...extras?.(entry as Live),
		};
	});

	// The view's own pass after the grid, the form tint, from the same breakdowns,
	// and every ring a modifier set, every buffer a grant draws, every choice.
	applyDecorations(
		grid,
		inPlayDecorations(
			marked,
			(name) => modifiers.breakdown(name),
			[...stateLinesIn(grid, modifiers), ...bufferLinesIn(live, modifiers), ...choiceLinesIn(live, modifiers)],
		),
		revealWhenTruncated,
	);

	// Every stamped headline fitted and watched for a resize.
	headlineFit.watch(grid);

	/*
	 * The view's own last step: a modifier form the render before this one left
	 * open has been handed to the cell it belongs to during the walk above, and
	 * one that nothing claimed goes rather than floating over a sheet it has
	 * nothing to do with.
	 */
	dropDetachedAnchoredPanel();
	return view;
}
