// @vitest-environment happy-dom
/*
 * What a user typed of a game and its kinds, over any order of what can happen to it.
 *
 * What `compendium-entry-sequences.test.ts` and `compendium-entry-tabs.test.ts` do
 * for entries, for the two forms that came after: two kinds, new ones, the game's
 * name, the menu behind **Change**, both marks given and taken back, writes that are slow or fail,
 * **Delete**, **Undo**, **Put back**, a restart, a second tab, and files changed
 * outside. **Every value typed is its own, so it is found wherever it is**: until
 * something is typed over it, or it is discarded, it is in a draft, in a deleted
 * kind, behind an Undo on offer or in a file.
 *
 * And after every step: no two kinds of a file and no two fields of a kind have one
 * id, no draft changes nothing, and **a file changes only by a save, a delete or a
 * way back, and only while what it is of is marked**. The layout and the note never
 * do.
 *
 * `KINDS=2000` in front of `npx vitest run src/editor/compendium-kind-sequences.test.ts`
 * plays as many as it is told, and `FROM=5000` starts at that seed.
 */
import { env } from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage, isSaved } from '../compendium-drafts';
import { chances } from '../test/chances';
import { EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM, GAME_FILE, MY_TABLE } from '../test/compendium-example';
import { isCompendiumFile } from '../parse/compendium-file';
import { settled } from '../test/emberfall-vault';
import { pressNoticeLink } from '../test/notice';
import { Notice, TFile, WorkspaceLeaf } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';

const BOOKS = ['homebrew/my-table.json', 'homebrew/other.json'] as const;
const OWNED: Readonly<Record<string, string>> = { 'homebrew/my-table.json': 'my-table', 'homebrew/other.json': 'other' };
const KINDS = ['spell', 'knack'] as const;
const STEPS = 30;

interface Kind {
	id: string;
	name?: string;
	fields?: { id: string; name: string }[];
}

class Table {
	readonly steps: string[] = [];
	/** What was typed last in each box, and nothing over it since. */
	private readonly live = new Set<string>();
	/** What an Undo still on offer brings back. */
	private offers: { notice: Notice; values: readonly string[] }[] = [];
	private waiting: ((error?: Error) => void)[] = [];
	private next: 'at once' | 'slowly' | 'failing' = 'at once';
	private other: EditorTab | null = null;
	private count = 0;
	/** The files a write was made to that was not outside, and whether what each is of was marked then. */
	private wrong: string | null = null;
	private outside = false;

	private constructor(
		private tab: EditorTab,
		private readonly chance: () => number,
	) {
		const { vault } = tab.app;
		const real = vault.process.bind(vault);
		vault.process = async (file, change) => {
			const { next } = this;
			this.next = 'at once';
			if (next === 'slowly') {
				await new Promise<void>((resolve, reject) => {
					this.waiting.push((error) => (error === undefined ? resolve() : reject(error)));
				});
			}
			if (next === 'failing') throw new Error('EACCES');
			return real(file, change);
		};
		const modify = vault.modify.bind(vault);
		vault.modify = async (file: TFile, text: string) => {
			const path = file.path.replace('Sheetsmith compendiums/Emberfall/', '');
			if (!this.outside && !this.marked(path)) this.wrong = `${path} was written with no mark`;
			return modify(file, text);
		};
	}

	static async start(seed: number): Promise<Table> {
		Notice.instances = [];
		Notice.messages = [];
		const part = (id: string, name: string): Kind => ({ id, fields: [{ id: name.toLowerCase(), name, type: 'text' } as { id: string; name: string }] });
		const chance = chances(seed);
		const tab = await openEditorTab({
			files: {
				...EMBERFALL_FILES,
				[BOOKS[0]]: { ...MY_TABLE, kinds: [part('spell', 'Mishap')] },
				[BOOKS[1]]: { book: { id: 'other', name: 'Other' }, ...(chance() < 0.5 ? { kinds: [part('spell', 'Mood'), part('knack', 'Cost')] } : {}), entries: [] },
			},
			own: ['emberfall/my-table', 'emberfall/other'],
			games: chance() < 0.5 ? ['emberfall'] : [],
		});
		await tab.app.vault.create('Emberfall.sheetsmith', 'the layout');
		await tab.app.vault.create('Mira.md', 'the note');
		return new Table(tab, chance);
	}

	private marked(path: string): boolean {
		const { own, app } = { own: this.tab.plugin.ownBooks, app: this.tab.app };
		if (path === GAME_FILE) return own.hasGame('emberfall');
		const text = app.vault.rawContent(`Sheetsmith compendiums/Emberfall/${path}`);
		return own.has('emberfall', OWNED[path] ?? (text === undefined || text === null ? 'homebrew' : (JSON.parse(text) as { book: { id: string } }).book.id));
	}

	private one<T>(of: readonly T[]): T {
		return of[Math.floor(this.chance() * of.length)] as T;
	}

	private get drafts(): CompendiumDrafts {
		return this.tab.plugin.compendiumDrafts;
	}

	/** Every file of the game, as text. */
	private files(): readonly { path: string; text: string }[] {
		const { vault } = this.tab.app;
		return vault
			.getFiles()
			.filter(({ path }) => path.startsWith('Sheetsmith compendiums/') && isCompendiumFile(path))
			.map(({ path }) => ({ path, text: vault.rawContent(path) ?? '' }));
	}

	private async land(): Promise<void> {
		const [land] = this.waiting.splice(Math.floor(this.chance() * this.waiting.length), 1);
		const fails = this.chance() < 0.5;
		this.steps.push(fails ? 'a write fails' : 'a write lands');
		const before = Notice.instances.length;
		land?.(fails ? new Error('EACCES') : undefined);
		await settled();
		this.hear(before, []);
	}

	private async landAll(): Promise<void> {
		while (this.waiting.length > 0) await this.land();
	}

	private async closeOther(): Promise<void> {
		await (this.other?.view.leaf as unknown as WorkspaceLeaf | undefined)?.detach();
		this.other = null;
	}

	private async restart(): Promise<void> {
		await this.landAll();
		this.steps.push('restart');
		await this.closeOther();
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
		const { app, plugin: before } = this.tab;
		const { ownBooks, ownGames } = before.settings;
		// What only a notice held is gone with it, as it said.
		this.offers = [];
		const plugin = fakePlugin(app);
		plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(app));
		this.tab = await openEditorTab({ app, files: null, plugin, own: ownBooks, games: ownGames });
		await this.forget();
	}

	/** Let go of each value that is nowhere, where that is right. */
	private async forget(): Promise<void> {
		const all = this.everywhere();
		for (const value of [...this.live]) if (!all.includes(value)) this.live.delete(value);
	}

	/** Each offer raised since `before`, with what was typed by then and is nowhere else. */
	private hear(before: number, values: readonly string[]): void {
		for (const notice of Notice.instances.slice(before)) {
			if (notice.messageEl.querySelector('.sheetsmith-notice-action') !== null) this.offers.push({ notice, values });
		}
	}

	private async changeOutside(): Promise<void> {
		const { app } = this.tab;
		const path = this.one([GAME_FILE, ...BOOKS]);
		const whole = JSON.parse(await this.tab.text(path)) as { system?: { name: string }; kinds?: Kind[] };
		const said = [...this.live].filter((value) => JSON.stringify(whole).includes(value));
		// Over nothing that was typed, or it would be gone for a good reason.
		const free = (whole.kinds ?? []).filter((kind) => !said.some((value) => JSON.stringify(kind).includes(value)));
		const at = this.chance();
		if (path === GAME_FILE && at < 0.2 && whole.system !== undefined && !said.includes(whole.system.name)) whole.system.name = `Outside ${++this.count}`;
		else if (free.length > 0) {
			const kind = this.one(free);
			if (at < 0.4 && path !== GAME_FILE) whole.kinds = whole.kinds?.filter((one) => one !== kind);
			else if (at < 0.7 && kind.fields?.[0] !== undefined) kind.fields = [{ ...kind.fields[0], name: `Outside ${++this.count}` }, ...kind.fields.slice(1)];
			else kind.fields = [...(kind.fields ?? []), { id: `outside-${++this.count}`, name: `Outside ${this.count}`, type: 'text' } as { id: string; name: string }];
		} else return;
		this.steps.push(`${path} is changed outside`);
		this.outside = true;
		await app.vault.modify(this.tab.file(path), JSON.stringify(whole));
		this.outside = false;
		await settled();
	}

	private async mark(): Promise<void> {
		const { ownBooks: own } = this.tab.plugin;
		const what = this.one(['the game', 'my-table', 'other'] as const);
		const has = what === 'the game' ? own.hasGame('emberfall') : own.has('emberfall', what);
		this.steps.push(`${what} is ${has ? 'mine no more' : 'mine'}`);
		if (what === 'the game') await (has ? own.takeBackGame('emberfall') : own.markGame('emberfall'));
		else await (has ? own.takeBack('emberfall', what) : own.mark('emberfall', what));
		await settled();
	}

	async step(): Promise<void> {
		const tab = this.other !== null && this.chance() < 0.4 ? this.other : this.tab;
		const where = tab === this.other ? ', in the second tab' : '';
		const press = async (words: string, within = tab.page()): Promise<void> => {
			this.next = this.one(['at once', 'at once', 'slowly', 'failing'] as const);
			this.steps.push(`${words}, ${this.next}${where}`);
			const before = Notice.instances.length;
			// What a notice brings back is what these held.
			const shown = this.shown(tab);
			await tab.press(words, within);
			this.next = 'at once';
			await settled();
			this.hear(before, shown);
		};
		const may: [weight: number, act: () => Promise<void>][] = [
			[1, async () => {
				const id = this.one(KINDS);
				this.steps.push(`open ${id}${where}`);
				await tab.open({ kind: id });
			}],
			[0.6, async () => {
				this.steps.push(`open the game${where}`);
				await tab.open({});
				await tab.choose('Game settings');
			}],
			[0.4, async () => {
				this.steps.push(`Add kind${where}`);
				await tab.open({});
				await tab.press('Add kind');
			}],
			[0.25, async () => {
				this.steps.push(this.other === null ? 'open a second tab' : 'close the second tab');
				if (this.other !== null) await this.closeOther();
				else {
					const { settings } = this.tab.plugin;
					this.other = await openEditorTab({ app: this.tab.app, files: null, plugin: this.tab.plugin, own: settings.ownBooks, games: settings.ownGames });
				}
			}],
			[0.2, () => this.restart()],
			[0.4, () => this.changeOutside()],
			[0.4, () => this.mark()],
		];
		if (this.waiting.length > 0) may.push([0.5, () => this.land()]);
		const offer = this.offers[Math.floor(this.chance() * this.offers.length)];
		if (offer !== undefined) {
			may.push([0.8, async () => {
				this.steps.push(`Undo of "${offer.notice.messageEl.textContent}"`);
				this.offers = this.offers.filter((one) => one !== offer);
				const before = Notice.instances.length;
				pressNoticeLink(offer.notice);
				await settled();
				while (this.waiting.length > 0) await this.land();
				this.hear(before, offer.values);
				// Undoing a Discard brings back what it dropped, where nothing newer is in its place.
				if (!this.gaveUp(before)) for (const value of offer.values) if (this.everywhere().includes(value)) this.live.add(value);
			}]);
		}
		const [gone] = this.drafts.everyDeleted('emberfall');
		if (gone !== undefined) {
			may.push([0.4, async () => {
				await tab.open({});
				await tab.choose('Game settings');
				if (tab.has(`Put back ${gone.name}`)) await press(`Put back ${gone.name}`);
			}]);
		}
		const typable = Array.from(tab.page().querySelectorAll<HTMLElement>('[data-field="name"], [data-field^="kind-"][data-field$="-name"]')).filter((one) => one.querySelector('textarea') !== null);
		const [box] = typable.length === 0 ? [] : [this.one(typable)];
		if (box !== undefined) {
			may.push([3, async () => {
				const key = box.dataset.field ?? '';
				const value = `typed ${++this.count}.`;
				this.steps.push(`type "${value}" in ${key}${where}`);
				this.live.delete(tab.control(key).value);
				tab.type(key, value);
				this.live.add(value);
				await settled();
			}]);
		}
		if (tab.has('Add field')) {
			may.push([0.6, async () => {
				const value = `typed ${++this.count}.`;
				this.steps.push(`add the field "${value}"${where}`);
				// Every row, one being removed too, which has no box.
				const keys = (): (string | undefined)[] =>
					Array.from(tab.page().querySelectorAll<HTMLElement>('[data-field^="kind-"][data-field$="-name"]')).map((one) => one.dataset.field);
				const before = new Set(keys());
				await tab.press('Add field');
				const key = keys().find((one) => !before.has(one));
				if (key === undefined) throw new Error('no field was added');
				tab.type(key, value);
				this.live.add(value);
				await settled();
			}]);
			// Where it is saved is behind this until it is asked for.
			tab.page().querySelector<HTMLElement>('[data-key="change-book"]')?.click();
			const menu = tab.page().querySelector<HTMLSelectElement>('[data-field="book"] select');
			const choices = Array.from(menu?.options ?? []).filter(({ textContent }) => textContent?.startsWith('Allow editing') === false);
			if (menu !== null && !menu.disabled && choices.length > 1) {
				may.push([0.7, async () => {
					const choice = this.one(choices);
					this.steps.push(`Add to ${choice.textContent}${where}`);
					tab.type('book', choice.value);
					await settled();
				}]);
			}
		}
		const saves = ['Save', 'Save my changes', 'Save it again'].filter((words) => tab.has(words, tab.page()));
		if (saves.length > 0) {
			may.push([1.6, async () => {
				// What the file says instead is on the page, so saving over it is an answer,
				// which stands for the next save where this one's write fails.
				const over = [...this.live].filter((value) => (tab.page().textContent ?? '').includes(`The file now says ${value}`));
				await press(this.one(saves));
				for (const value of over) this.live.delete(value);
			}]);
		}
		if (tab.has('Delete', tab.page())) may.push([0.4, () => press('Delete')]);
		if (tab.has('Discard', tab.page()) && !tab.button('Discard', tab.page()).hidden) {
			may.push([0.4, async () => {
				const dropped = this.shown(tab);
				await press('Discard');
				for (const value of dropped) if (!this.everywhere().includes(value)) this.live.delete(value);
			}]);
		}
		let at = this.chance() * may.reduce((sum, [weight]) => sum + weight, 0);
		await (may.find(([weight]) => (at -= weight) < 0) ?? may[0])?.[1]();
	}

	/** Whether a way back said that it could not go. */
	private gaveUp(before: number): boolean {
		return Notice.instances.slice(before).some(({ messageEl }) => (messageEl.textContent ?? '').startsWith('Not '));
	}

	/** What is typed in the boxes a tab shows. */
	private shown(tab: EditorTab): readonly string[] {
		return Array.from(tab.page().querySelectorAll('textarea')).map(({ value }) => value).filter((value) => this.live.has(value));
	}

	private everywhere(): string {
		const { drafts } = this;
		return JSON.stringify([
			drafts.every('emberfall'),
			drafts.everyDeleted('emberfall'),
			this.files().map(({ text }) => text),
			this.offers.map(({ values }) => values),
		]);
	}

	async check(): Promise<void> {
		if (this.wrong !== null) throw new Error(this.wrong);
		const { vault } = this.tab.app;
		if (vault.rawContent('Emberfall.sheetsmith') !== 'the layout' || vault.rawContent('Mira.md') !== 'the note') throw new Error('the layout or the note was written');
		const all = this.everywhere();
		for (const value of this.live) if (!all.includes(value)) throw new Error(`"${value}" is nowhere`);
		for (const { path, text } of this.files()) {
			const { kinds = [] } = JSON.parse(text) as { kinds?: Kind[] };
			const twice = (ids: readonly string[]): boolean => new Set(ids).size !== ids.length;
			if (twice(kinds.map(({ id }) => id))) throw new Error(`two kinds of ${path} have one id`);
			for (const { id, fields = [] } of kinds) if (twice(fields.map((field) => field.id))) throw new Error(`two fields of ${id} in ${path} have one id`);
		}
		const system = (await this.tab.plugin.compendiums.openAt('emberfall'))?.system;
		if (system === undefined) throw new Error('the game is gone');
		for (const draft of this.drafts.every('emberfall')) {
			if (draft.id !== null && !this.drafts.isWriting(draft.tag) && isSaved(draft, system)) throw new Error(`${draft.tag} has a draft that changes nothing`);
		}
	}

	async end(): Promise<void> {
		await this.landAll();
		await this.check();
		if (this.drafts.every('emberfall').some(({ tag }) => this.drafts.isWriting(tag))) throw new Error('something is said to be written for ever');
		// The game reads as it did, whatever was done to it.
		const { system } = JSON.parse(await this.tab.text(GAME_FILE)) as typeof EMBERFALL_SYSTEM;
		if (system.id !== 'emberfall') throw new Error('the game has another id');
		await this.closeOther();
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
	}
}

afterEach(() => document.body.replaceChildren());

const RUNS = Number(env.KINDS ?? 25);
const FROM = Number(env.FROM ?? 1);

describe('what was typed of a game and its kinds', () => {
	it('is never lost, and no file is written without its mark, in any order', { timeout: 60_000 + RUNS * 3000 }, async () => {
		for (let seed = FROM; seed < FROM + RUNS; seed++) {
			const table = await Table.start(seed);
			try {
				for (let step = 0; step < STEPS; step++) {
					await table.step();
					await table.check();
				}
				await table.end();
			} catch (error) {
				expect.fail(`seed ${seed}: ${String(error)}\n${table.steps.map((step, at) => `${at + 1}. ${step}`).join('\n')}`);
			}
			document.body.replaceChildren();
		}
	});
});
