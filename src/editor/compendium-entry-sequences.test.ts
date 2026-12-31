// @vitest-environment happy-dom
/*
 * What a user typed last, over any order of what can happen to it.
 *
 * Every other test of the form names the order it is about, and each fault found
 * in one was an order nobody had named: a form closed while its save was still on
 * its way, and opened again. So this plays random ones, on two entries at once,
 * and after every step asks for two things only. **Whatever was typed last is in
 * the box, the store, the file, or behind an Undo still on offer. And no draft is
 * kept that changes nothing.**
 *
 * The same seeds each run, so a failure is one anybody can have again: the
 * message names the seed and every step up to it. `SEQUENCES=2000` in front of
 * `npx vitest run src/editor/compendium-entry-sequences.test.ts` plays as many as
 * it is told, and `FROM=5000` starts at that seed.
 */
import { env } from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { CompendiumDrafts, deviceStorage, entryTag } from '../compendium-drafts';
import { isJsonObject, JsonObject } from '../parse/compendium-edit';
import { isUntouched, settled as settledTyped } from '../parse/compendium-typed';
import { chances } from '../test/chances';
import { EditorTab, openEditorTab } from '../test/compendium-editor-tab';
import { EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { settled } from '../test/emberfall-vault';
import { pressNoticeLink } from '../test/notice';
import { Notice, WorkspaceLeaf } from '../test/obsidian-stub';
import { fakePlugin } from '../test/plugin';

const MINE = 'homebrew/my-table.json';
const IDS = ['near-step', 'far-step'] as const;
type Id = (typeof IDS)[number];
const START = '40 paces';
/** What the entry both of them replace says, which **Use this** takes. */
const THEIRS = '10 paces';
const STEPS = 24;

const rangeOf = (entry: unknown): unknown => (isJsonObject(entry) && isJsonObject(entry.fields) ? entry.fields.range : undefined);
/** A notice's action hides it, so one still shown can still be pressed. */
const offers = (notice: Notice): boolean => notice.messageEl.querySelector('.sheetsmith-notice-action') !== null;

/** What an Undo still on offer would bring back. */
interface Offer {
	notice: Notice;
	id: Id;
	value: string;
	how: 'part' | 'text' | 'entry';
}

/** How each one begins. */
const OFFERED: Readonly<Record<Offer['how'], RegExp>> = { part: /^Range is now/, text: /^(Discarded|Not undone)/, entry: /^(Deleted|Not undone)/ };

class Player {
	/** Each step so far, for the message of a failure. */
	readonly steps: string[] = [];
	private readonly last: Record<Id, string> = { 'near-step': START, 'far-step': START };
	private offered: Offer[] = [];
	/** Writes on their way, by the entry each was asked for. */
	private waiting: { id: Id; words: string; land: (error?: Error) => void }[] = [];
	private slow: { id: Id; words: string } | null = null;
	private failing = false;
	private typedSoFar = 0;

	private constructor(
		private tab: EditorTab,
		private readonly chance: () => number,
		/** One entry, whose writes all land at once and which is deleted more, so the ways back meet each other. */
		private readonly narrow: boolean,
	) {
		const { vault } = tab.app;
		const real = vault.process.bind(vault);
		vault.process = async (file, change) => {
			const { slow, failing } = this;
			this.slow = null;
			this.failing = false;
			if (slow !== null) {
				await new Promise<void>((resolve, reject) => {
					const land = (error?: Error): void => (error === undefined ? resolve() : reject(error));
					this.waiting.push({ ...slow, land });
				});
			}
			if (failing) throw new Error('EACCES');
			return real(file, change);
		};
	}

	static async start(seed: number): Promise<Player> {
		Notice.instances = [];
		Notice.messages = [];
		const entries = IDS.map((id) => ({ id, kind: 'spell', name: id, replaces: 'core-rules/tide-step', fields: { range: START } }));
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, [MINE]: { ...MY_TABLE, entries } } });
		return new Player(tab, chances(seed), seed % 2 === 0);
	}

	private one<T>(of: readonly T[]): T {
		return of[Math.floor(this.chance() * of.length)] as T;
	}

	private get drafts(): CompendiumDrafts {
		return this.tab.plugin.compendiumDrafts;
	}

	private async inFile(id: Id): Promise<JsonObject | null> {
		const { entries } = JSON.parse(await this.tab.text(MINE)) as { entries: JsonObject[] };
		return entries.find((one) => one.id === id) ?? null;
	}

	private typedIn(id: Id): string | undefined {
		const held = this.drafts.of('emberfall').find((one) => one.id === id)?.typed.fields?.range;
		return held === undefined ? undefined : String(held.value);
	}

	/** The entry whose form is showing, by the id it says: an Undo may have taken the tab to another. */
	private get open(): Id | null {
		const said = this.tab.page().querySelector('.sheetsmith-compendium-editor-details .sheetsmith-copyable')?.textContent;
		return this.tab.has('Save') ? (IDS.find((id) => said === `my-table/${id}`) ?? null) : null;
	}

	private busy(id: Id): boolean {
		return this.waiting.some((one) => one.id === id);
	}

	/** The offers raised since `before`, told apart from sentences alone. */
	private hear(before: number, offer: Omit<Offer, 'notice'>, says = OFFERED[offer.how]): void {
		for (const notice of Notice.instances.slice(before)) {
			// By what it says, since a write may end while something else is waited for.
			if (offers(notice) && says.test(notice.messageEl.textContent ?? '')) this.offered.push({ notice, ...offer });
		}
	}

	private async land(fails: boolean): Promise<void> {
		const next = this.one(this.waiting);
		this.waiting = this.waiting.filter((one) => one !== next);
		this.steps.push(`the write of ${next.id} ${fails ? 'fails' : 'lands'}`);
		const before = Notice.instances.length;
		next.land(fails ? new Error('EACCES') : undefined);
		await settled();
		// A delete's own Undo comes once it is over.
		this.hear(before, { id: next.id, value: this.last[next.id], how: 'entry' }, /^Deleted/);
		if (!this.busy(next.id) && this.drafts.isWriting(entryTag('emberfall', 'my-table', next.id))) throw new Error(`${next.id} is said to be written for ever`);
	}

	/** Each text of an entry that is in no file: typed, or kept with it when it was deleted. */
	private unsaved(id: Id): readonly string[] {
		const all = this.drafts.deletedIn('emberfall').filter((one) => one.id === id);
		// A delete on its way takes what is typed by the time it lands, and not what it kept to begin with.
		const over = this.waiting.some((one) => one.id === id && one.words === 'Delete') ? all.slice(1) : all;
		const kept = over.map(({ draft }) => draft?.typed.fields?.range?.value);
		return [this.typedIn(id), ...kept].flatMap((value) => (typeof value === 'string' ? [value] : []));
	}

	/** What a way back may replace is what the press it takes back left, and nothing typed since. */
	private async losesNothing(id: Id, had: readonly string[], how: string): Promise<void> {
		for (const text of had) if (!(await this.reached(id, text))) throw new Error(`${how} of ${id} lost "${text}"`);
	}

	/** An entry came back with its unsaved text, while the text typed last is what the file says: the box shows the first now. */
	private async cameBack(id: Id): Promise<void> {
		if (rangeOf(await this.inFile(id)) === this.last[id]) this.last[id] = this.typedIn(id) ?? this.last[id];
	}

	private async show(id: Id): Promise<void> {
		this.steps.push(`open ${id}`);
		await this.tab.open({ entry: `my-table/${id}` });
	}

	private async press(id: Id, words: 'Save' | 'Delete' | 'Save my changes'): Promise<void> {
		const how = this.narrow ? 'at once' : this.one(['at once', 'slowly', 'failing'] as const);
		if (how === 'slowly') this.slow = { id, words };
		this.failing = how === 'failing';
		this.steps.push(`${words} ${id}, ${how}`);
		const before = Notice.instances.length;
		await this.tab.press(words);
		this.slow = null;
		this.failing = false;
		this.hear(before, { id, value: this.last[id], how: 'entry' });
	}

	private async undo(): Promise<void> {
		const offer = this.one(this.offered);
		const { id, value, how, notice } = offer;
		this.offered = this.offered.filter((one) => one !== offer);
		const typed = this.typedIn(id);
		const shows = typed ?? (this.busy(id) ? undefined : rangeOf(await this.inFile(id)));
		this.steps.push(`Undo ${how} of ${id}, which was "${value}"`);
		const had = [...this.unsaved(id), this.last[id]].filter((text) => how !== 'part' || text !== THEIRS);
		const before = Notice.instances.length;
		pressNoticeLink(notice);
		await settled();
		// It waits for a write of the same entry, so that one ends here.
		while (this.busy(id)) await this.land(this.chance() < 0.5);
		const since = Notice.instances.slice(before);
		const refused = since.some(({ messageEl }) => (messageEl.textContent ?? '').startsWith('Not '))
			|| Notice.messages.at(-1)?.startsWith('Not undone') === true && since.length > 0;
		this.hear(before, { id, value, how });
		if (!refused) await this.losesNothing(id, had, `Undo ${how}`);
		if (!refused) {
			if (how === 'entry') await this.cameBack(id);
			else this.last[id] = value;
			return;
		}
		// An entry deleted meanwhile took what was typed with it.
		if (how === 'part' && shows === THEIRS && (await this.inFile(id)) !== null) throw new Error(`refused to undo ${id}, which still shows "${THEIRS}"`);
		if (how !== 'part' && !(await this.reached(id, value))) throw new Error(`"${value}" was refused and is offered no more`);
	}

	async step(): Promise<void> {
		const { open } = this;
		const may: [weight: number, act: () => Promise<void>][] = [[2, () => this.show(this.narrow ? IDS[0] : this.one(IDS))]];
		if (this.waiting.length > 0) may.push([2, () => this.land(this.chance() < 0.5)]);
		if (this.offered.length > 0) may.push([this.narrow ? 5 : 2, () => this.undo()]);
		may.push([0.3, () => this.restart()]);
		if (open !== null) {
			may.push([5, async () => {
				const value = this.one([START, THEIRS, `${++this.typedSoFar} typed`, `${++this.typedSoFar} typed`]);
				this.steps.push(`type "${value}" in ${open}`);
				this.tab.type('field-range', value);
				this.last[open] = value;
				await settled();
			}]);
			may.push([this.narrow ? 1 : 3, () => this.press(open, 'Save')], [this.narrow ? 2 : 0.7, () => this.press(open, 'Delete')]);
			if (this.tab.has('Save my changes')) may.push([3, () => this.press(open, 'Save my changes')]);
			if (this.tab.has('Use this Range of Core rules')) {
				may.push([2, async () => {
					this.steps.push(`Use this in ${open}`);
					const before = Notice.instances.length;
					// What the box shows, which after a Discard is not what was typed last.
					const { value } = this.tab.control('field-range');
					await this.tab.press('Use this Range of Core rules');
					this.hear(before, { id: open, value, how: 'part' });
					this.last[open] = THEIRS;
				}]);
			}
			if (this.typedIn(open) !== undefined && !this.tab.button('Discard').hidden) {
				may.push([1.5, async () => {
					this.steps.push(`Discard ${open}`);
					const before = Notice.instances.length;
					await this.tab.press('Discard');
					this.hear(before, { id: open, value: this.last[open], how: 'text' });
				}]);
			}
		}
		const deleted = this.drafts.deletedIn('emberfall');
		if (deleted.length > 0) {
			may.push([1.5, async () => {
				this.steps.push(`Put back ${deleted[0]?.id}`);
				this.tab.el.querySelector<HTMLElement>('[data-key="game"]')?.click();
				await settled();
				const had = IDS.map((id) => this.unsaved(id));
				if (this.tab.has('Put back')) await this.tab.press('Put back');
				for (const [at, id] of IDS.entries()) await this.losesNothing(id, had[at] ?? [], 'Put back');
				for (const id of IDS) await this.cameBack(id);
			}]);
		}
		let at = this.chance() * may.reduce((sum, [weight]) => sum + weight, 0);
		const chosen = may.find(([weight]) => (at -= weight) < 0);
		await (chosen?.[1] ?? (() => this.show('near-step')))();
	}

	/** The tab closes, and Obsidian starts again: every notice goes with it. */
	private async restart(): Promise<void> {
		while (this.waiting.length > 0) await this.land(this.chance() < 0.5);
		this.steps.push('restart');
		const had = await Promise.all(IDS.map(async (id) => [...this.unsaved(id), rangeOf(await this.inFile(id))]));
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
		this.offered = [];
		const plugin = fakePlugin(this.tab.app);
		plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(this.tab.app));
		this.tab = await openEditorTab({ app: this.tab.app, files: null, plugin });
		for (const [at, id] of IDS.entries()) await this.losesNothing(id, (had[at] ?? []).filter((text) => typeof text === 'string'), 'A restart');
		// What only a notice held is gone, and that was said when it was dropped.
		for (const id of IDS) {
			if (await this.reached(id, this.last[id])) continue;
			const [gone] = this.deleted(id);
			this.last[id] = this.typedIn(id) ?? gone ?? String(rangeOf(await this.inFile(id)));
		}
	}

	/** Whether a value typed in an entry is anywhere it can be had from. */
	private async reached(id: Id, value: string): Promise<boolean> {
		if (this.typedIn(id) === value || rangeOf(await this.inFile(id)) === value) return true;
		if (this.open === id && this.tab.control('field-range').value === value) return true;
		if (this.offered.some((one) => one.id === id && one.value === value)) return true;
		return this.deleted(id).includes(value);
	}

	/** What an entry said when it was deleted, typed and then written, each time it was. */
	private deleted(id: Id): readonly string[] {
		return this.drafts
			.deletedIn('emberfall')
			.filter((one) => one.id === id)
			.flatMap(({ draft, cut }) => [draft?.typed.fields?.range?.value, rangeOf(JSON.parse(cut.element))])
			.flatMap((value) => (typeof value === 'string' ? [value] : []));
	}

	async check(): Promise<void> {
		for (const id of IDS) {
			const entry = await this.inFile(id);
			if (entry === null && !this.drafts.deletedIn('emberfall').some((one) => one.id === id)) throw new Error(`${id} is nowhere`);
			if (!(await this.reached(id, this.last[id]))) throw new Error(`"${this.last[id]}", typed last in ${id}, is nowhere`);
			const draft = this.drafts.of('emberfall').find((one) => one.id === id);
			if (draft === undefined || entry === null || this.busy(id)) continue;
			if (isUntouched(settledTyped(draft.typed, entry))) throw new Error(`${id} has a draft that changes nothing`);
		}
		if (this.drafts.of('emberfall').some(({ id }) => !(IDS as readonly (string | null)[]).includes(id))) throw new Error('a draft of no entry');
	}

	async end(): Promise<void> {
		while (this.waiting.length > 0) await this.land(this.chance() < 0.5);
		await this.check();
		await (this.tab.view.leaf as unknown as WorkspaceLeaf).detach();
	}
}

afterEach(() => document.body.replaceChildren());

const RUNS = Number(env.SEQUENCES ?? 40);
const FROM = Number(env.FROM ?? 1);

describe('what was typed last', () => {
	it('is never lost, and no draft is kept that changes nothing, in any order', { timeout: 60_000 + RUNS * 1000 }, async () => {
		for (let seed = FROM; seed < FROM + RUNS; seed++) {
			const player = await Player.start(seed);
			try {
				for (let step = 0; step < STEPS; step++) {
					await player.step();
					await player.check();
				}
				await player.end();
			} catch (error) {
				expect.fail(`seed ${seed}: ${String(error)}\n${player.steps.map((step, at) => `${at + 1}. ${step}`).join('\n')}`);
			}
			document.body.replaceChildren();
		}
	});
});
