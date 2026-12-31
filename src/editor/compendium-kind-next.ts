/*
 * What a saved kind that has no entries offers next: its first entry, and picking
 * its entries on a sheet. Where it stands on the page is the form's to say (`docs/features/compendium-editor-layout.md`, **A kind's
 * page**).
 *
 * It writes nothing. The layout editor opens as its command opens it, since which
 * list of which layout is to use the kind is not known here.
 */

import type { CompendiumSystem } from '../parse/compendium';
import type { CompendiumKind } from '../types';
import { nounInSentence, pluralInSentence } from '../ui/noun-in-sentence';
import { drawButton, PageHost } from './compendium-page';

/** `Write the first spell`, where a kind has none. */
export const writeTheFirst = (kind: CompendiumKind): string => `Write the first ${nounInSentence(kind.name)}`;

export function drawKindNext(into: HTMLElement, host: Pick<PageHost, 'write' | 'openLayoutEditor'>, { name: game, entries }: CompendiumSystem, kind: CompendiumKind): void {
	if (entries.some((entry) => entry.kind === kind.id)) return;
	const el = into.createDiv('sheetsmith-compendium-editor-next');
	const buttons = el.createDiv('sheetsmith-compendium-editor-buttons');
	drawButton(buttons, writeTheFirst(kind), () => host.write(kind.id, '')).dataset.key = 'write-first';
	drawButton(buttons, 'Use it in a layout', () => host.openLayoutEditor()).dataset.key = 'use-in-layout';
	el.createEl('p', {
		cls: 'sheetsmith-compendium-editor-note',
		text: `To pick ${pluralInSentence(kind.name)} on a sheet, choose ${game} under Compendium in the layout editor. Then choose ${kind.name} under "Pick from compendium" on a Record set.`,
	});
}
