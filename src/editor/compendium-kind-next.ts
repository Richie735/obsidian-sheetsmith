/*
 * What a kind that has no entries offers next: its first entry
 * (`docs/features/compendium-editor-layout.md`, **The table**).
 */

import type { CompendiumKind } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';

/** `Write the first spell`, where a kind has none. */
export const writeTheFirst = (kind: CompendiumKind): string => `Write the first ${nounInSentence(kind.name)}`;
