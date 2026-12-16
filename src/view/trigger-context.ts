/*
 * What the sheet view holds for its reset triggers between renders
 * (`docs/features/placed-trigger-buttons.md`): the declared names, which of
 * them anything on the sheet binds to, and the press.
 *
 * Pure DOM-free logic over a parsed layout and a render's reads, beside the
 * view it serves rather than in `parse/`, because `boundTo` reads components.
 */

import { Layout } from '../parse/layout';
import { parseTriggers } from '../parse/triggers';
import { boundTo, ResetCandidate } from './reset-plan';

/**
 * A render's reading of the layout's triggers.
 *
 * Built only by the live sheet, the one place that offers triggers: the
 * header's **Reset triggers** menu calls `press`, and a snapshot or a compare
 * builds none, so there is always somewhere for a press to go.
 */
export interface TriggerContext {
	/** The usable trigger names, in declaration order (`parseTriggers`). */
	declared: readonly string[];
	/** Whether anything on this sheet resets on `name` (`boundTo`). */
	binds(name: string): boolean;
	/** Plan `name` and ask before applying it. */
	press: (name: string) => void;
}

/**
 * The trigger context for one render.
 *
 * `binds` reads `boundTo` over the render's own reads, the list the
 * confirmation and the plan are drawn from, so the menu never offers a
 * trigger the confirmation would find empty. `press` is the view's.
 */
export function triggerContext(
	layout: Layout,
	prepared: readonly ResetCandidate[],
	press: (name: string) => void,
): TriggerContext {
	const { names } = parseTriggers(layout);
	return {
		declared: names,
		binds: (name) => boundTo(name, prepared).length > 0,
		press,
	};
}
