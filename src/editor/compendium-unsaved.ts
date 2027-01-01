/*
 * What is typed and not saved, a row for each by name: an entry, a kind, a
 * variable, a game's name (`docs/features/compendium-editor-layout.md`, **The left side**).
 *
 * **Whatever the filters say.** An entry whose kind or book is gone has no other
 * row, and no text may be out of reach. Text that could not be read back has no row
 * at all, and is said in its place.
 */

import type { CompendiumDrafts, Draft } from '../compendium-drafts';
import type { OpenSystem } from '../compendiums';
import { kindIn, nameOnOneLine } from '../parse/compendium';
import { SYSTEM_FILE } from '../parse/compendium-file';
import { nounInSentence } from '../ui/noun-in-sentence';
import { keyOf, Shown, shownOf } from './compendium-page';

/** What something unsaved is called. */
export function draftName(draft: Draft, noun: string): string {
	const name = draft.typed.name ?? draft.base.name;
	const said = typeof name === 'string' ? nameOnOneLine(name) : '';
	return said === '' ? `Unnamed ${nounInSentence(noun)}` : said;
}

/** What an unsaved thing is, and where: its name, and the rest of its row. */
function saidOf(draft: Draft, opened: OpenSystem | null): { name: string; detail: string } {
	const fresh = draft.id === null;
	if (draft.what === 'game') return { name: draftName(draft, 'Game'), detail: fresh ? 'New game' : 'Name of the game' };
	const into = draft.book?.name ?? opened?.system.file ?? draft.file ?? SYSTEM_FILE;
	if (draft.what === 'variable') {
		// By the game where it goes into the game's own file.
		const place = draft.book?.name ?? opened?.system.name ?? into;
		return { name: draftName(draft, 'Variable'), detail: `${fresh ? 'New variable' : 'Variable'} in ${place}` };
	}
	const known = opened === null ? null : kindIn(opened.system, draft.what === 'kind' ? (draft.id ?? '') : draft.kind);
	if (draft.what === 'kind') {
		// A book's part of a kind may give no name, which another file does.
		const named = draft.typed.name === undefined && draft.base.name === undefined ? (known?.name ?? draft.id) : null;
		return { name: named ?? draftName(draft, 'Kind'), detail: `${fresh ? 'New kind' : 'Kind'} in ${into}` };
	}
	const kind = known?.name ?? draft.kind;
	return { name: draftName(draft, kind), detail: `${fresh ? `New ${nounInSentence(kind)}` : kind} in ${into}` };
}

/** All that the rows say, so that a key typed elsewhere draws nothing again that it did not change. */
export function unsavedSaid(drafts: readonly Draft[], opened: OpenSystem | null): string {
	return JSON.stringify(drafts.map((draft) => [draft.tag, saidOf(draft, opened)]));
}

/** A row for each. `name` is what the list is called. */
export function drawUnsaved(into: HTMLElement, drafts: readonly Draft[], opened: OpenSystem | null, name: string, open: (shown: Shown) => void): void {
	const list = into.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows', attr: { 'aria-label': name } });
	for (const draft of drafts) {
		const shown = shownOf(draft);
		const said = saidOf(draft, opened);
		const row = list.createEl('li').createEl('button', { cls: 'sheetsmith-compendium-editor-row', attr: { type: 'button' } });
		// Its entry has a row of its own in the table.
		row.dataset.key = `unsaved ${keyOf(shown)}`;
		row.createSpan({ cls: 'sheetsmith-compendium-editor-row-name', text: said.name });
		row.createSpan({ cls: 'sheetsmith-compendium-editor-row-detail', text: said.detail });
		row.addEventListener('click', () => open(shown));
	}
}

/** What the device holds and could not be read back, always in sight. Nothing where all of it could. */
export function drawLost(into: HTMLElement, { lost }: Pick<CompendiumDrafts, 'lost'>): void {
	if (lost === 0) return;
	into.createEl('p', {
		cls: 'sheetsmith-compendium-editor-note',
		text: `${lost === 1 ? '1 unsaved text' : `${lost} unsaved texts`} could not be read. What is there is left on this device.`,
	});
}
