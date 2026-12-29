/*
 * That a page is of something that is not to be changed here, said once under its
 * title: a label, one sentence, and the ways on
 * (`docs/features/compendium-editor-layout.md`, **Read-only, said once**).
 *
 * What the sentence is and which button leads is the page's to say, and so is a label
 * that says less than all of it is read-only.
 */

import { TEXT } from '../en';
import { drawButton } from './compendium-page';

/** One way on. The key finds it again after the page is redrawn. */
export interface ReadOnlyWay {
	words: string;
	key: string;
	press: () => void;
	leads?: true;
}

export function drawReadOnly(into: HTMLElement, said: string, ways: readonly ReadOnlyWay[], label: string = TEXT.readOnly): HTMLElement {
	const el = into.createDiv('sheetsmith-compendium-editor-read-only');
	el.createDiv({ cls: 'sheetsmith-compendium-editor-read-only-label', text: label });
	el.createDiv({ text: said });
	const buttons = el.createDiv('sheetsmith-compendium-editor-buttons');
	for (const { words, key, press, leads } of ways) drawButton(buttons, words, press, leads === true ? 'mod-cta' : '').dataset.key = key;
	return el;
}
