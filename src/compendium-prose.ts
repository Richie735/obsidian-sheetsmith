/*
 * An entry's long text as the app draws markdown, with its links to the vault's
 * own notes inert, and what was made safe in it: in the picker's preview, on an
 * entry to read and in the compendium editor's **Preview**
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * Inert because following one would leave the picker with everything chosen in
 * it, or the form with everything typed in it, for a press meant to read. A link
 * to the web opens, since that leaves neither.
 *
 * **It takes text that was made safe, never a string**, so an entry's own words
 * cannot reach the app's renderer (`docs/features/safe-entry-text.md`).
 */

import { App, Component, MarkdownRenderer } from 'obsidian';
import type { SafeText } from './parse/safe-text';
import type { TextChanges } from './types';

/** Draw `safe` into `into`, or as written where it cannot be drawn. */
export async function drawInertProse(
	app: App,
	{ text }: SafeText,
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

/** What each change is called, for one and for more, in the order a preview says them. */
const NOTES: readonly (readonly [keyof TextChanges, string, string])[] = [
	['blocks', 'code block is shown as plain code', 'code blocks are shown as plain code'],
	['scripts', 'inline Dataview script will not run', 'inline Dataview scripts will not run'],
	['queries', 'inline Dataview query will not run', 'inline Dataview queries will not run'],
	['web', 'web picture or embed is shown as a link', 'web pictures or embeds are shown as links'],
	['pictures', 'picture or embed does not show', 'pictures or embeds do not show'],
	['tags', 'HTML tag is shown as text', 'HTML tags are shown as text'],
	['math', 'math command is shown as text', 'math commands are shown as text'],
	['commands', 'Templater command will not run', 'Templater commands will not run'],
];

/** A sentence for each kind of change made to a text, and none where none was. */
export function changeNotes(changes: TextChanges): string[] {
	return NOTES.filter(([what]) => changes[what] > 0).map(([what, one, more]) => `${changes[what]} ${changes[what] === 1 ? one : more}.`);
}

/** The list a preview opens with, or nothing where there is nothing to say. */
export function drawSaid(into: HTMLElement, sentences: readonly string[]): void {
	if (sentences.length === 0) return;
	const said = into.createEl('ul', 'sheetsmith-compendium-said');
	for (const text of sentences) said.createEl('li', { text });
}
