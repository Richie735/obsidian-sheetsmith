/*
 * Registering `.sheetbook` as the compendium editor's extension
 * (`docs/features/compendium-file-type.md`, **Q5**).
 *
 * The registration is what lists a compendium file in the file explorer, and what
 * opens it in the editor from anywhere the app opens a file. `layout-extension.ts`
 * does the same for layouts, and says what the app does where another plugin holds
 * an extension. Each has a `try` of its own, so neither can stop the other.
 */

import { Notice, Plugin } from 'obsidian';
import { TEXT } from '../en';
import { COMPENDIUM_EXTENSION } from '../parse/compendium-file';
import { VIEW_TYPE_COMPENDIUM_EDITOR } from './compendium-editor-view';
import { ownerOf } from './layout-extension';

/** What a reader is told when another plugin holds the extension, and the way in that still works. */
export function compendiumExtensionTaken(owner: string | null): string {
	const by = owner === null ? '' : ` (view "${owner}")`;
	return `Another plugin already opens .${COMPENDIUM_EXTENSION} files${by}, so selecting a compendium file will not open the compendium editor. Run "${TEXT.openCompendiumEditor}" instead.`;
}

/** Register the extension for the editor's view, and survive a refusal. */
export function registerCompendiumExtension(plugin: Plugin): void {
	try {
		plugin.registerExtensions([COMPENDIUM_EXTENSION], VIEW_TYPE_COMPENDIUM_EDITOR);
	} catch {
		new Notice(compendiumExtensionTaken(ownerOf(plugin.app, COMPENDIUM_EXTENSION)));
	}
}
