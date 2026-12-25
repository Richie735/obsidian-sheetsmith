/*
 * How a list of compendium entries is searched and paged, for the two that show
 * one: the picker (`compendium-picker.ts`) and the compendium editor
 * (`docs/features/compendium-entry-editor.md`, **The editor**). A search that
 * finds an entry in one finds it in the other.
 */

import { countOf } from './ui/noun-in-sentence';

/** How many rows are drawn at first, and how many **Show more** adds. */
export const PAGE = 100;

/** A name with its case and accents folded, so neither decides a match. */
export function folded(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** What a search asks for: every word of it, folded. */
export function searchWords(search: string): readonly string[] {
	return folded(search).split(/\s+/).filter((word) => word !== '');
}

/** Whether a folded name holds every word of a search, in any order. */
export function answersSearch(name: string, words: readonly string[]): boolean {
	return words.every((word) => name.includes(word));
}

/** `2 problems in this compendium`, over the list of them. */
export function problemsSummary(count: number): string {
	return `${countOf(count, 'problem')} in this compendium`;
}
