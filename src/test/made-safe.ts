/*
 * A text made safe, with what the independent reader still finds in it and
 * whether a second time changes anything: what every case of the rule's tests has
 * to be held to, whatever else it is about (`docs/features/safe-entry-text.md`).
 */

import { expect } from 'vitest';
import { safeText } from '../parse/safe-text';
import { NO_CHANGES } from '../parse/safe-text-changes';
import type { TextChanges } from '../types';
import { liveIn } from './markdown-reader';

/** Hold `before` to `after` and to what is counted, and `after` to being safe. */
export function expectSafe(before: string, after: string, counts: Partial<TextChanges> = {}): void {
	expect(safeText(before)).toEqual({ text: after, changes: { ...NO_CHANGES, ...counts } });
	expect(liveIn(after)).toEqual([]);
	expect(safeText(after)).toEqual({ text: after, changes: NO_CHANGES });
}
