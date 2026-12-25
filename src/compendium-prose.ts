/*
 * An entry's long text as the app draws markdown, with its links inert: in the
 * picker's preview and in the compendium editor's **Preview**
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * Inert because following one would leave the picker with everything chosen in
 * it, or the form with everything typed in it, for a press meant to read.
 */

import { App, Component, MarkdownRenderer } from 'obsidian';

/** Draw `text` into `into`, or as written where it cannot be drawn. */
export async function drawInertProse(
	app: App,
	text: string,
	into: HTMLElement,
	owner: Component,
): Promise<void> {
	into.addEventListener('click', (event) => {
		if ((event.target as HTMLElement).closest('a.internal-link') !== null) event.preventDefault();
	});
	try {
		await MarkdownRenderer.render(app, text, into, '', owner);
	} catch {
		into.setText(text);
	}
}
