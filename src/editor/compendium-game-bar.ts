/*
 * The top of the compendium editor's left side: which game, and what else can be
 * done with games (`docs/features/compendium-editor-layout.md`, **The left side**).
 *
 * **It opens the app's own `Menu`**, as one of the files that
 * `components/isolation.test.ts` lets. It is a list of commands, each a title
 * and a press with nothing to fill in, which is the job that menu is for
 * (`tree-moves.ts` has the reason in full).
 *
 * **A new game that is not saved is one of the games**, since it is of none of the
 * others, whose own unsaved text is listed under each.
 */

import { Menu, setIcon } from 'obsidian';
import type { Draft } from '../compendium-drafts';
import type { SystemList } from '../compendiums';
import { TEXT } from '../en';
import { tieKey } from '../parse/compendium';
import { showMenuFrom } from '../ui/menu-under-button';
import { drawSelectFace } from '../ui/select-face';
import { focusedKey, focusKey, GamePart } from './compendium-page';
import { draftName } from './compendium-unsaved';

export interface GameBarHost {
	choose: (game: string) => void;
	/** Open the form on a new game, by its draft's tag. */
	openNew: (tag: string) => void;
	newGame: () => void;
	startImport: () => void;
	settings: (at?: GamePart) => void;
}

/** What the bar says. */
export interface GameBarSays {
	games: SystemList['systems'];
	/** The game that is open, or was asked for and is not there. */
	game: string | null;
	/** What it is called, where it can be read. */
	name: string | null;
	/** Each new game that is not saved. */
	fresh: readonly Draft[];
	/** The one of those whose form is shown. */
	shown: string | null;
	/** Whether anything of the game was deleted lately. */
	deleted: boolean;
}

/** What a new game's choice starts with. No id holds a space. */
const FRESH = 'new ';

export class GameBar {
	private drew = '';

	constructor(
		private readonly host: GameBarHost,
		private readonly into: HTMLElement,
	) {}

	/** Draw it, where it says anything else than it did. */
	draw(says: GameBarSays): void {
		const { games, game, name, fresh, shown, deleted } = says;
		const known = games.find((one) => game !== null && tieKey(one.id) === tieKey(game));
		const options: [string, string][] = [
			...games.map(({ id, name: called }): [string, string] => [id, called]),
			...(known === undefined && game !== null ? [[game, game] as [string, string]] : []),
			...fresh.map((draft): [string, string] => [FRESH + draft.tag, `${draftName(draft, 'Game')} (not saved)`]),
		];
		const chosen = shown === null ? (known?.id ?? game ?? '') : FRESH + shown;
		const now = JSON.stringify([options, chosen, name, deleted]);
		if (now === this.drew) return;
		this.drew = now;

		const { into, host } = this;
		const had = focusedKey(into);
		into.empty();
		const select = into.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Game', 'data-key': 'games' } });
		for (const [value, text] of options) select.createEl('option', { value, text });
		select.value = chosen;
		drawSelectFace(select);
		select.addEventListener('change', () => {
			if (select.value.startsWith(FRESH)) host.openNew(select.value.slice(FRESH.length));
			else host.choose(select.value);
		});
		const called = known?.name ?? name ?? game;
		const more = into.createEl('button', {
			cls: 'clickable-icon',
			attr: { type: 'button', 'aria-label': shown === null && called !== null ? `More options for ${called}` : 'More options', 'aria-haspopup': 'menu', 'data-key': 'more-options' },
		});
		setIcon(more, 'ellipsis');
		more.addEventListener('click', (event) => this.openMenu(event, more, shown === null && name !== null, deleted));
		if (had !== null) focusKey(into, had);
	}

	/** Focus what has a key, where it is here. */
	focusKey(key: string): boolean {
		return focusKey(this.into, key);
	}

	private openMenu(event: MouseEvent, button: HTMLElement, opened: boolean, deleted: boolean): void {
		const { host } = this;
		const menu = new Menu();
		const add = (title: string, icon: string, press: () => void): void => {
			menu.addItem((item) => item.setTitle(title).setIcon(icon).onClick(press));
		};
		add(TEXT.newGame, 'plus', () => host.newGame());
		add(TEXT.importFile, 'file-input', () => host.startImport());
		if (opened) {
			menu.addSeparator();
			add(TEXT.gameSettings, 'settings', () => host.settings());
			if (deleted) add(TEXT.deletedLately, 'history', () => host.settings('deleted'));
		}
		showMenuFrom(menu, event, button);
	}
}
