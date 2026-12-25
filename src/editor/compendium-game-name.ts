/*
 * A game's name in its box, on its own page and on a new game's
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 */

import type { GameSession } from './compendium-game-session';
import { drawNameBox, NameBox } from './compendium-name-box';

export function drawGameName(session: GameSession, into: HTMLElement): NameBox {
	return drawNameBox(into, {
		name: () => session.nameHeld,
		typed: () => session.draft.typed.name !== undefined,
		needed: () => true,
		none: 'Give the game a name.',
		onName: (name) => session.type({ name }),
	});
}
