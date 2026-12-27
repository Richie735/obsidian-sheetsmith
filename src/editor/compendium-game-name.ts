/*
 * A game's name in its box, on its own page and on a new game's
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 */

import type { GameSession } from './compendium-game-session';
import { drawNameBox, NameBox } from './compendium-name-box';

export const NAME_THE_GAME = 'Give the game a name.';

/** That a new game takes a folder that is there already. */
export function folderIsThere(folder: string): string {
	return `The folder "${folder}" is already there. Its files become this game's.`;
}

export function drawGameName(session: GameSession, into: HTMLElement): NameBox {
	return drawNameBox(into, {
		name: () => session.nameHeld,
		typed: () => session.draft.typed.name !== undefined,
		needed: () => true,
		none: NAME_THE_GAME,
		onName: (name) => session.type({ name }),
	});
}
