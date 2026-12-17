/*
 * What a drawn note's links do: resolve, open, preview, and the URL of a file
 * a component embeds — the vault half of a rendered wikilink, for the two views
 * that draw a character's grid (`docs/features/character-snapshots.md`).
 *
 * Out of `SheetView` on its second consumer, the snapshot view, because what is
 * shared is a policy (`docs/PATTERNS.md` §1's one-step tier): both resolve
 * against the drawn note's own path, so a relative link means what it would
 * mean written in that note's body, and the modifier that opens a new tab is
 * the app's to define. Two copies of that could only be tested for still
 * agreeing.
 */

import { App, HoverParent, Keymap } from 'obsidian';
import { LinkContext } from '../types';
import { linkDestination, resolvesLink } from './link-resolution';

/**
 * A component's link context for a note at `sourcePath`, previewing through
 * Page preview with `hoverParent` as the popover's owner and `hoverSource` as
 * the source Page preview knows the view by.
 */
export function noteLinkContext(
	app: App,
	sourcePath: string,
	hoverParent: HoverParent,
	hoverSource: string,
): LinkContext {
	return {
		resolves: (target) => resolvesLink(app, target, sourcePath),
		open: (target, event) => {
			// The modifier that means "new tab" is the app's to define, not a
			// component's — which is half the reason this is passed in.
			void app.workspace.openLinkText(target, sourcePath, Keymap.isModEvent(event));
		},
		preview: (target, anchor, event) => {
			// The Page preview plugin listens for this and owns the popover,
			// including whether the user asked for it on hover at all.
			app.workspace.trigger('hover-link', {
				event,
				source: hoverSource,
				hoverParent,
				targetEl: anchor,
				linktext: target,
				sourcePath,
			});
		},
	};
}

/**
 * A URL for a file a component names, or null where the vault holds no such
 * file. Through `linkDestination`, the lookup `resolves` asks too, and against
 * the same source path. **No extension list, deliberately** — the app answers
 * whether the file exists and the browser answers whether it can draw it, and a
 * plugin holding its own idea of which formats count is how webp stopped
 * rendering inside one while working one line outside it.
 */
export function noteResourceUrl(app: App, target: string, sourcePath: string): string | null {
	const file = linkDestination(app, target, sourcePath);
	return file ? app.vault.getResourcePath(file) : null;
}
