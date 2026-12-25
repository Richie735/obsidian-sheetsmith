// @vitest-environment happy-dom
/*
 * What is typed in several entries at once, in one tab or two.
 *
 * `compendium-entry-sequences.test.ts` plays every way back on two entries, one
 * field and one tab. This one plays none, and more of the rest: two fields of an
 * entry, a second tab on the same store, entries that are new and take their id
 * at the save, a file changed outside, and a restart. **Every value typed is its
 * own, so it is found wherever it is**: until something is typed over it, it is in
 * a draft, in a deleted entry or in the file. And no two entries have one id.
 *
 * `TABS=2000` in front of `npx vitest run src/editor/compendium-entry-tabs.test.ts`
 * plays as many as it is told, and `FROM=5000` starts at that seed.
 */
import { env } from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import { chances } from '../test/chances';
import { EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { settled } from '../test/emberfall-vault';
import { Notice, WorkspaceLeaf } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';

const MINE = 'homebrew/my-table.json';
const FIELDS = ['field-range', 'field-text'] as const;
const STEPS = 30;

interface Written {
	id: string;
	fields?: Record<string, unknown>;
}

class Table {
	readonly steps: string[] = [];
	/** What was typed last in each box, and by nobody over it since. */
	private readonly live = new Set<string>();
	private readonly waiting: ((error?: Error) => void)[] = [];
	private next: 'at once' | 'slowly' | 'failing' = 'at once';
	private other: EditorTab | null = null;
	private count = 0;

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
	}

	static async start(seed: number): Promise<Table> {
		Notice.instances = [];
		Notice.messages = [];
		const entries = ['near', 'far'].map((id) => ({ id, kind: 'spell', name: id, fields: { range: `range of ${id}`, text: `text of ${id}` } }));
		return new Table(await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries } } }), chances(seed));
	}

	private one<T>(of: readonly T[]): T {
		return of[Math.floor(this.chance() * of.length)] as T;
	}

	private get drafts(): CompendiumDrafts {
		return this.tab.plugin.compendiumDrafts;
	}

	private async entries(): Promise<Written[]> {
		return (JSON.parse(await this.tab.text(MINE)) as { entries: Written[] }).entries;
	}

	private async land(): Promise<void> {
		const [land] = this.waiting.splice(Math.floor(this.chance() * this.waiting.length), 1);
		const fails = this.chance() < 0.5;
		this.steps.push(fails ? 'a write fails' : 'a write lands');
		land?.(fails ? new Error('EACCES') : undefined);
		await settled();
	}

	private async landAll(): Promise<void> {
		while (this.waiting.length > 0) await this.land();
	}

	private async restart(): Promise<void> {
		await this.landAll();
		this.steps.push('restart');
		await this.closeOther();
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
		const { app } = this.tab;
		const plugin = fakePlugin(app);
		plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(app));
		this.tab = await openEditorTab({ app, files: null, plugin });
	}

	private async closeOther(): Promise<void> {
		await (this.other?.view.leaf as unknown as WorkspaceLeaf | undefined)?.detach();
		this.other = null;
	}

	private async changeOutside(): Promise<void> {
		const book = JSON.parse(await this.tab.text(MINE)) as { entries: Written[] };
		// Over nothing that was typed, or it would be gone for a good reason.
		const free = book.entries.filter((entry) => ![...this.live].some((value) => JSON.stringify(entry).includes(value)));
		if (free.length === 0) return;
		const entry = this.one(free);
		this.steps.push(`${entry.id} is changed outside`);
		entry.fields = { ...entry.fields, range: `outside ${++this.count}` };
		await this.tab.app.vault.modify(this.tab.file(MINE), JSON.stringify(book));
		await settled();
	}

	async step(): Promise<void> {
		const tab = this.other !== null && this.chance() < 0.4 ? this.other : this.tab;
		const where = tab === this.other ? ', in the second tab' : '';
		const press = async (words: string): Promise<void> => {
			this.next = this.one(['at once', 'at once', 'slowly', 'failing'] as const);
			this.steps.push(`${words}, ${this.next}${where}`);
			await tab.press(words);
			this.next = 'at once';
			await settled();
		};
		const may: [weight: number, act: () => Promise<void>][] = [
			[1, async () => {
				const entries = await this.entries();
				if (entries.length === 0) return;
				const { id } = this.one(entries);
				this.steps.push(`open ${id}${where}`);
				await tab.open({ entry: `my-table/${id}` });
			}],
			[0.4, async () => {
				const name = this.one(['Same', `New ${++this.count}`]);
				this.steps.push(`a new entry, "${name}"${where}`);
				await tab.open({ write: { kind: 'spell', name } });
			}],
			[0.2, async () => {
				this.steps.push(this.other === null ? 'open a second tab' : 'close the second tab');
				if (this.other !== null) await this.closeOther();
				else this.other = await openEditorTab({ app: this.tab.app, files: null, plugin: this.tab.plugin });
			}],
			[0.15, () => this.restart()],
			[0.25, () => this.changeOutside()],
		];
		if (this.waiting.length > 0) may.push([0.4, () => this.land()]);
		if (this.drafts.deletedIn('emberfall').length > 0) {
			may.push([0.25, async () => {
				tab.el.querySelector<HTMLElement>('[data-key="game"]')?.click();
				await settled();
				if (tab.has('Put back')) await press('Put back');
			}]);
		}
		if (tab.has('Save')) {
			may.push([2, async () => {
				const field = this.one(FIELDS);
				const value = `typed ${++this.count}.`;
				this.steps.push(`type "${value}" in ${field}${where}`);
				this.live.delete(tab.control(field).value);
				tab.type(field, value);
				this.live.add(value);
				await settled();
			}]);
			const saves = ['Save', 'Save my changes', 'Save it again'].filter((words) => tab.has(words));
			may.push([1.5, () => press(this.one(saves))]);
			if (tab.has('Delete')) may.push([0.5, () => press('Delete')]);
		}
		let at = this.chance() * may.reduce((sum, [weight]) => sum + weight, 0);
		await (may.find(([weight]) => (at -= weight) < 0) ?? may[0])?.[1]();
	}

	async check(): Promise<void> {
		const all = JSON.stringify([this.drafts.of('emberfall'), this.drafts.deletedIn('emberfall'), await this.entries()]);
		for (const value of this.live) if (!all.includes(value)) throw new Error(`"${value}" is nowhere`);
		const ids = (await this.entries()).map(({ id }) => id.toLowerCase());
		if (new Set(ids).size !== ids.length) throw new Error(`two entries have one id: ${ids.join(', ')}`);
	}

	async end(): Promise<void> {
		await this.landAll();
		await this.check();
		const still = this.drafts.of('emberfall').filter(({ tag }) => this.drafts.isWriting(tag));
		if (still.length > 0) throw new Error('an entry is said to be written for ever');
		await this.closeOther();
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
	}
}

afterEach(() => document.body.replaceChildren());

const RUNS = Number(env.TABS ?? 25);
const FROM = Number(env.FROM ?? 1);

describe('what was typed in several entries', () => {
	it('is never lost, and no two entries share an id, in any order', { timeout: 60_000 + RUNS * 2000 }, async () => {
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
