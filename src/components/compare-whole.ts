/*
 * The mark a component drawn as one box takes in a snapshot compare
 * (`docs/features/snapshot-compare.md` § The marks).
 *
 * Its own file rather than in `compare-merge.ts` or `compare-part.ts`: those
 * are a list rule for parts added since and the stamps a render writes, and
 * this is the rule for a box with no parts. Shared by Card and Pool, which is
 * the reason it is in one place: a *Now X* that meant one thing on a card and
 * another on a pool would be the drift `docs/PATTERNS.md` §1's one-step tier
 * exists for.
 */

import type { CompareMark } from '../types';

/**
 * The marks on a box marked whole: none where nothing stored moved, otherwise
 * one changed mark on the whole component. It reads *Now X* (`now`) only where
 * the value alone moved, since a *Now 52* over a pool whose temporary points
 * also moved, or a *Now 15* over a card whose note changed, would say the
 * value is the whole difference and hide the rest.
 */
export function wholeMark(valueMoved: boolean, restMoved: boolean, now: string): CompareMark[] {
	if (!valueMoved && !restMoved) return [];
	return [{ part: null, kind: 'changed', now: valueMoved && !restMoved ? now : null }];
}
