/*
 * An invented entry with modifiers open in the compendium editor, and the few presses
 * the tests of its form share (`docs/features/compendium-variables.md`, **The modifier
 * form**).
 */

import { EditorTab, openEditorTab } from './compendium-editor-tab';
import { bookWith, gameWith, LISTED, using } from './compendium-variables';

/** What is said under a field on one of its lines, or null where nothing is. */
export const line = (tab: EditorTab, key: string, which: string): string | null => {
	const el = tab.field(key).querySelector<HTMLElement>(`.sheetsmith-compendium-editor-${which}`);
	return el === null || el.hidden ? null : el.textContent;
};

/** The button of what a modifier changes. */
export const changes = (tab: EditorTab, at = 0): HTMLButtonElement => {
	const found = tab.field(`modifier-${at}-target`).querySelector('button');
	if (found === null) throw new Error('no button to choose by');
	return found;
};
/** The button's parts, told apart. */
export const chosen = (tab: EditorTab, at = 0): string[] => Array.from(changes(tab, at).children, (one) => one.textContent ?? '');

export const LANTERN_MINE = 'homebrew/my-lantern.sheetbook';

/** The user's Ember ward of Lanternreach, with these changes. */
export async function ward(changesMade: readonly string[], game: string | undefined = gameWith([...LISTED, { id: 'pace', name: 'Pace', also: ['Carry speed'] }]), more: Parameters<typeof openEditorTab>[0] = {}): Promise<EditorTab> {
	const tab = await openEditorTab({
		files: {
			'system.sheetbook': game,
			'core-rules.sheetbook': bookWith('core-rules', 'Core rules', [using('Tall tale', 'renown += 1'), using('Bell of calm', '@skills += 1')]),
			[LANTERN_MINE]: bookWith('my-lantern', 'My lantern', [using('Ember ward', ...changesMade)]),
		},
		own: ['emberfall/my-lantern'],
		games: ['emberfall'],
		...more,
	});
	await tab.open({ entry: 'my-lantern/ember-ward' });
	return tab;
}

/** Type at the end of a box, as the list under it hears it. */
export const typing = (tab: EditorTab, key: string, text: string): void => {
	const box = tab.control(key) as HTMLTextAreaElement;
	box.focus();
	box.value = text;
	box.setSelectionRange(text.length, text.length);
	box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
};
