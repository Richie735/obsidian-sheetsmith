/*
 * What is held of a game's name while its page is open, or of a new game
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q8**): what every
 * form holds (`compendium-form-session.ts`), of a game.
 */

import { GameDraft, gameTag, settledIn, TypedGame } from '../compendium-drafts';
import type { SavedGame, SaveGameOutcome } from '../compendium-kind-writer';
import { notMarkedSentence } from '../compendium-own';
import type { OpenSystem } from '../compendiums';
import { CompendiumSystem, nameOnOneLine } from '../parse/compendium';
import type { JsonObject } from '../parse/compendium-edit';
import { FormSession, ReadNow, Refusal } from './compendium-form-session';

/** What the vault and the settings say of a game, each time either changes. */
export interface GameStanding {
	/** Null for a new one. */
	opened: OpenSystem | null;
	/** Why its own file cannot be written. */
	problem: string | null;
}

/** Only one thing here can differ. */
export type NameDiffers = 'name';

export class GameSession extends FormSession<GameDraft, GameStanding, NameDiffers, SavedGame> {
	get system(): CompendiumSystem | null {
		return this.now.opened?.system ?? null;
	}

	get noun(): string {
		return 'game';
	}

	get called(): string {
		const { name } = this.draft.base;
		return typeof name === 'string' && name.trim() !== '' ? nameOnOneLine(name) : (this.system?.name ?? 'This game');
	}

	get nameHeld(): string {
		const { typed, base } = this.draft;
		return typed.name ?? (typeof base.name === 'string' ? base.name : (this.system?.name ?? ''));
	}

	/** Whether its name may be typed: it is the user's, or was when this was. */
	get writes(): boolean {
		const { system } = this;
		return system === null || !this.untouched || (this.host.own.hasGame(system.id) && this.now.problem === null);
	}

	protected drawsFrom(): unknown {
		return this.writes;
	}

	protected stands(): Refusal | null {
		const { system, host, now } = this;
		if (system !== null && !host.own.hasGame(system.id)) return { said: notMarkedSentence(system.name), then: 'mark' };
		return now.problem === null ? null : { said: now.problem };
	}

	protected isGone(): boolean {
		return false;
	}

	differs(now: JsonObject): NameDiffers | null {
		return (now.name ?? null) === (this.draft.base.name ?? null) ? null : 'name';
	}

	get nothingDiffers(): NameDiffers {
		return 'name';
	}

	protected inStep({ now }: ReadNow, file: string): GameDraft {
		return { ...this.draft, base: now, file };
	}

	write(asked: GameDraft, _: boolean, reserve: (parts: Partial<GameDraft>) => void): Promise<SaveGameOutcome> {
		const { kinds } = this.host.writer;
		const name = (asked.typed.name ?? '').trim();
		return asked.id === null ? kinds.create(name, (pending) => reserve({ pending })) : kinds.rename(asked.system, asked.base.name, name);
	}

	became(_: GameDraft, { id, file, entry }: SavedGame, typed: TypedGame): GameDraft {
		const now: GameDraft = { what: 'game', tag: gameTag(id), system: id, book: null, file: file.slice(file.lastIndexOf('/') + 1), id, base: entry, typed };
		return { ...now, typed: settledIn(now, entry) };
	}

	leave(): void {
		this.host.leave();
	}
}
