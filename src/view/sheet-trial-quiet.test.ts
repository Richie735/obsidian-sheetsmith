// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	brokenSamples,
	companionSamples,
	effectiveSamples,
	formsSamples,
	markdownSamples,
	recordGroupSamples,
	SAMPLES,
	sortedSamples,
} from '../../harness/samples';
import { harnessLayout } from '../../harness/stub-app';
import { listComponentTypes } from '../components';
import { serialiseLayout } from '../parse/layout';
import type { Sample } from '../standalone/sample';
import { App, MarkdownRenderer } from '../test/obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from '../test/plugin';
import { openView, showFile } from '../test/workspace';
import { FOCUS_KEY_ATTRIBUTE } from '../ui/focus-key';
import { closeAnchoredPanel, openAnchoredPanelKey } from '../ui/anchored-panel';
import type { SheetTrial } from '../types';
import { walkLayout } from './grid-cells';
import type { DrawnSheet, PreparedComponent, SheetDrawOptions } from './sheet-draw';
import { sheetTrial } from './sheet-trial';
import { SheetView } from './sheet-view';
import { sortStoreFor } from './sort-store';

/*
 * A trial does nothing but answer (`docs/features/compendium.md`, **Q7**), over
 * the harness's own sheets: between them every registered component, with a
 * picture that loads and one that is remote, an embed and a code block in a Rich
 * text, and lists grouped, sorted and collapsed. The live sheet is the real view.
 *
 * Its own file for the module mock, and beside `sheet-trial.test.ts`, which
 * holds what a trial answers.
 */

/** Every draw, the live ones among them, with what each asked of the sheet's values and in what order. */
const draws: { options: SheetDrawOptions; drawn: DrawnSheet; asked: readonly string[] }[] = [];
const log = vi.hoisted(() => ({ asked: [] as string[] }));

vi.mock('../formula/sheet', async (original) => {
	const real = await original<typeof import('../formula/sheet')>();
	return {
		...real,
		buildSheet: (...args: Parameters<typeof real.buildSheet>) => {
			const built = real.buildSheet(...args);
			const { sheet } = built.env;
			built.env.sheet = (name) => {
				log.asked.push(name);
				return sheet(name);
			};
			return built;
		},
	};
});

vi.mock('./sheet-draw', async (original) => {
	const real = await original<typeof import('./sheet-draw')>();
	return {
		...real,
		drawSheetGrid: (root: HTMLElement, options: SheetDrawOptions) => {
			log.asked = [];
			const drawn = real.drawSheetGrid(root, options);
			draws.push({ options, drawn, asked: log.asked });
			log.asked = [];
			return drawn;
		},
	};
});

afterEach(() => {
	closeAnchoredPanel();
	draws.length = 0;
	document.body.replaceChildren();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

const last = () => {
	const found = draws.at(-1);
	if (found === undefined) throw new Error('nothing was drawn');
	return found;
};

/** The remote picture and the prose the populated sheet does not hold. */
const EXTRA: readonly Sample[] = [
	{
		config: { id: 'remote_picture', type: 'image', label: 'Remote picture', position: { col: 1, row: 90, width: 4, height: 3 } },
		body: '\n![[https://example.com/portrait.png]]\n',
	},
	{
		config: { id: 'embedding', type: 'rich-text', label: 'Embedding', position: { col: 5, row: 90, width: 4, height: 3 } },
		body: '\n![[Sildar Hallwinter.png]]\n\n![](https://example.com/portrait.png)\n\n```dataview\nLIST\n```\n',
	},
];

interface Live {
	app: App;
	view: SheetView;
	layoutName: string;
	/** Draw the sheet again from its file, as any edit does. */
	redraw: () => Promise<void>;
}

/** The real view opened on a harness sheet, its pictures in the vault. */
async function open(samples: readonly Sample[]): Promise<Live> {
	const layout = harnessLayout(samples);
	const text = `---\nsheet-layout: ${layout.name}\n---\n\n${samples
		.flatMap((sample) =>
			walkLayout([sample.config]).map(({ config }) => {
				const body = config === sample.config ? sample.body : (sample.children?.[config.id] ?? null);
				return body === null ? '' : `## ${config.label}\n${body}\n`;
			}),
		)
		.join('\n')}`;
	const app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/${layout.name}.sheetsmith`, serialiseLayout(layout));
	(app.vault as unknown as { getResourcePath: unknown }).getResourcePath = ({ path }: { path: string }) => `app://local/${path}`;
	for (const picture of ['Sildar Hallwinter.png', 'Crest.png']) await app.vault.create(picture, '');
	await app.vault.create('Aramil.md', text);
	const view = await openView(app, document.body, SheetView, fakePlugin(app));
	await showFile(view, 'Aramil.md');
	await new Promise((resolve) => window.setTimeout(resolve, 0));
	return {
		app,
		view,
		layoutName: layout.name,
		redraw: async () => {
			view.setViewData(view.getViewData(), false);
			await new Promise((resolve) => window.setTimeout(resolve, 0));
		},
	};
}

/** The component a trial is made for: the sheet's list, or the first it has. */
function targetOf(prepared: readonly PreparedComponent[]): PreparedComponent {
	const target =
		prepared.find(({ config }) => config.type === 'record-set') ?? prepared.find(({ component }) => component !== undefined);
	if (target === undefined) throw new Error('nothing to try');
	return target;
}

/** Everything a trial is asked: the sheet drawn twice again, and once more where the data it cannot use broke something. */
function askAll(trial: SheetTrial, data: unknown): void {
	trial.holding(data).stoppedBy(null, data);
	trial.worked(data).resolveExpression?.('1 + 1', {});
}

const SHEETS: readonly (readonly [string, () => readonly Sample[]])[] = [
	['the populated sheet', () => [...SAMPLES, ...EXTRA]],
	['grouped lists', recordGroupSamples],
	['sorted lists', sortedSamples],
	['modifiers in effect', effectiveSamples],
	['a form in play', () => formsSamples('tint-pool')],
	['a companion with a picture', () => companionSamples('picture')],
	['prose', markdownSamples],
	['sections in error', brokenSamples],
];

/** The object on `one`'s own chain that holds this method, which is where a spy sees every call. */
function ownerOf<T extends object>(one: T, key: string): T {
	for (let at: object | null = one; at !== null; at = Object.getPrototypeOf(at) as object | null) {
		if (Object.prototype.hasOwnProperty.call(at, key)) return at as T;
	}
	throw new Error(`nothing here has ${key}`);
}

/** Everything a draw could reach for outside its own elements, counted by name. */
function listen(app: App): { heard: () => string[] } {
	const heard: string[] = [];
	const on = (owner: object, key: string, name = key): void => {
		const real = (owner as Record<string, unknown>)[key];
		if (typeof real !== 'function') return;
		vi.spyOn(owner as Record<string, () => unknown>, key).mockImplementation(function (this: unknown, ...args: unknown[]) {
			heard.push(`${name} ${typeof args[0] === 'string' ? args[0] : ''}`.trim());
			return (real as (...all: unknown[]) => unknown).apply(this, args);
		});
	};
	for (const key of ['setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'fetch', 'open']) {
		on(window, key, `window.${key}`);
	}
	// The copy is attached to nothing, so a node in no document is its own and any other target is not.
	const elsewhere = (target: unknown): boolean => !(target instanceof Node) || target.isConnected;
	const targets = [window, document, document.body, window.matchMedia('all')].map((one) => ownerOf(one, 'addEventListener'));
	for (const owner of new Set(targets)) {
		const real = (owner as unknown as Record<string, (...all: unknown[]) => void>)['addEventListener'];
		vi.spyOn(owner, 'addEventListener').mockImplementation(function (this: unknown, ...args: unknown[]) {
			if (elsewhere(this)) heard.push(`listener ${String(args[0])} on ${(this as object).constructor.name}`);
			real?.apply(this, args);
		});
	}
	// Whole, since a double's methods sit where no spy reaches them.
	vi.stubGlobal(
		'localStorage',
		new Proxy(window.localStorage, {
			get: (store, key) => {
				heard.push(`localStorage.${String(key)}`);
				const found: unknown = Reflect.get(store, key, store);
				return typeof found === 'function' ? (found as (...all: unknown[]) => unknown).bind(store) : found;
			},
		}),
	);
	on(HTMLElement.prototype, 'focus');
	on(HTMLElement.prototype, 'scrollIntoView');
	on(MarkdownRenderer, 'render', 'MarkdownRenderer.render');
	for (const key of ['saveLocalStorage', 'loadLocalStorage']) on(app, key);
	for (const key of ['read', 'cachedRead', 'modify', 'process', 'create', 'getResourcePath', 'getFiles', 'getFileByPath', 'getAbstractFileByPath']) {
		on(app.vault, key, `vault.${key}`);
	}
	for (const key of ['getFirstLinkpathDest', 'getFileCache']) on(app.metadataCache, key, `metadataCache.${key}`);
	for (const key of ['ResizeObserver', 'IntersectionObserver', 'MutationObserver']) {
		vi.stubGlobal(
			key,
			class {
				constructor() {
					heard.push(key);
				}
				observe(): void {}
				unobserve(): void {}
				disconnect(): void {}
			},
		);
	}
	const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
	vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, url: string) {
		heard.push(`img ${url}`);
		src?.set?.call(this, url);
	});
	return { heard: () => heard };
}

/** What a drawn copy would fetch, by the attributes that make a browser do it. */
function fetching(grid: HTMLElement): readonly string[] {
	return Array.from(grid.querySelectorAll('*')).flatMap((el) =>
		Array.from(el.attributes)
			.filter(({ name, value }) => ['src', 'srcset', 'poster'].includes(name) || (name === 'style' && value.includes('url(')))
			.map(({ name, value }) => `${el.tagName} ${name}=${value}`),
	);
}

/** Let everything already promised settle, and one timer after it. */
const tick = (wait: typeof window.setTimeout): Promise<void> => new Promise((resolve) => void wait(resolve, 0));

describe('a trial of a sheet', () => {
	it('between these, draws every component there is', () => {
		const types = new Set(SHEETS.flatMap(([, samples]) => samples().flatMap(({ config }) => walkLayout([config]).map((one) => one.config.type))));
		expect([...types].sort()).toEqual([...listComponentTypes()].sort());
	});

	/*
	 * One open sheet for all a sheet is asked, and what a trial is asked in two
	 * parts: opening and drawing are most of the time this takes, and the
	 * populated sheet in one test came near the limit on a busy machine.
	 */
	describe.each(SHEETS)('of %s', (name, samples) => {
		let live: Live;
		let options: SheetDrawOptions;
		let drawn: DrawnSheet;
		let body: ChildNode[];
		let made: SheetTrial | null = null;

		beforeAll(async () => {
			live = await open(samples());
			({ options, drawn } = last());
			body = Array.from(document.body.childNodes);
		});
		// The file's own cleanup empties the page after every test.
		beforeEach(() => document.body.replaceChildren(...body));

		it('draws what the sheet draws, no component failing for what it is not given', () => {
			const errors = (grid: HTMLElement): string[] =>
				Array.from(grid.querySelectorAll('.sheetsmith-error'))
					.map((el) => el.textContent ?? '')
					// The one error that takes asking the vault, which a trial does not.
					.filter((said) => !said.startsWith('No file in this vault'));
			const marks = (grid: HTMLElement): number =>
				Array.from(grid.querySelectorAll('*')).filter((el) => el.childElementCount === 0 && el.textContent === '?').length;
			const [id] = drawn.prepared.filter(({ component }) => component !== undefined).map(({ config }) => config.id);
			sheetTrial(options, id ?? '');
			const copy = last().drawn;
			expect(copy.grid).not.toBe(drawn.grid);
			expect(errors(copy.grid)).toEqual(errors(drawn.grid));
			expect(marks(copy.grid)).toBe(marks(drawn.grid));
			// Its rows and records can be told apart, sorted or not, and the sheet's only where it is sorted.
			const lists = drawn.prepared.filter(({ config, error }) => error === null && ['record-set', 'table'].includes(config.type));
			const keys = (grid: HTMLElement): readonly (string | null)[] =>
				lists
					.flatMap(({ config }) => {
						const list = grid.querySelector(`[data-sheetsmith-component="${config.id}"]`);
						return Array.from(list?.querySelectorAll('.sheetsmith-record, tbody > tr') ?? []);
					})
					.filter((el) => el.querySelector('.sheetsmith-table-empty') === null)
					.map((el) => el.getAttribute(FOCUS_KEY_ATTRIBUTE));
			expect(keys(copy.grid)).not.toContain(null);
			if (name !== 'sorted lists') expect(keys(drawn.grid).filter((key) => key !== null)).toEqual([]);
		});

		it.each([
			['made', (trial: SheetTrial) => void trial.resolveExpression?.('1 + 1', {})],
			['asked what a record would do', askAll],
		] as const)('reaches for nothing, leaves nothing behind and says nothing: a trial %s', async (_what, ask) => {
			const { app, view } = live;
			// The check has something to miss: the live sheet does load its picture.
			if (name === 'the populated sheet') {
				expect(fetching(drawn.grid)).not.toEqual([]);
				expect(drawn.grid.querySelector('.dataview, pre, .internal-embed, .sheetsmith-prose, [class*="rich-text"]')).not.toBeNull();
			}
			// And what the reader's last edit leaves for the next draw: a row held last, a move to announce.
			for (const { config } of drawn.prepared) {
				const posture = options.posture.contextFor(config.id);
				posture.onHoldEntry?.(config.type === 'table' ? 'row:0' : 'record:0');
				posture.onPlacementNotice?.({ said: 'Moved to 1 of 3.' });
			}
			const before = { body: document.body.innerHTML, text: view.getViewData(), focus: document.activeElement };
			const timer = window.setTimeout.bind(window);
			const { heard } = listen(app);

			made ??= sheetTrial(options, targetOf(drawn.prepared).config.id);
			ask(made, targetOf(drawn.prepared).data);

			// What a draw starts from a promise is started after it returns.
			await tick(timer);
			expect([...new Set(heard())]).toEqual([]);
			expect(draws.length).toBeGreaterThan(0);
			expect(draws.flatMap((copy) => fetching(copy.drawn.grid))).toEqual([]);
			vi.restoreAllMocks();
			vi.unstubAllGlobals();
			await new Promise((resolve) => window.setTimeout(resolve, 20));
			expect(document.body.innerHTML).toBe(before.body);
			expect(view.getViewData()).toBe(before.text);
			expect(document.activeElement).toBe(before.focus);
		});
	});
});

/** A list whose records each read a value of their own, so the order they are drawn in is the order those are asked in. */
const ownValues = (): readonly Sample[] => {
	const names = ['ash', 'elm', 'fir', 'oak'];
	return [
		{
			config: {
				id: 'trees',
				type: 'record-set',
				label: 'Trees',
				position: { col: 1, row: 1, width: 12, height: 6 },
				groupBy: 'Kind',
				fields: [
					{ key: 'Kind', type: 'level', levels: ['Hard', 'Soft'] },
					{ key: 'Uses', type: 'number', maxSource: 'record' },
				],
			} as Sample['config'],
			body: names.map((name, at) => `\n### ${name}\n\n\`\`\`sheet\nKind: ${at % 2}\nUses: 1 / ${name}\n\`\`\`\n`).join(''),
		},
		...names.map((name, at) => ({
			config: { id: name, type: 'card', label: name, position: { col: 1 + at * 3, row: 8, width: 3, height: 2 }, derived: `${at} + 2` } as Sample['config'],
			body: '',
		})),
	];
};

describe('what a module keeps waiting for the next draw', () => {
	it.each([
		['a list being sorted', sortedSamples, '.sheetsmith-record-sort'],
		['a table being sorted', sortedSamples, '.sheetsmith-table-sort'],
		["a row's modifiers", effectiveSamples, '.sheetsmith-table-modifier-button'],
		["a record's modifiers", effectiveSamples, '.sheetsmith-record-modifier-glyph'],
	] as const)('is not handed to a trial: the open panel of %s', async (_what, samples, selector) => {
		const { view } = await open(samples());
		const live = last();
		const found = view.contentEl.querySelector<HTMLElement>(selector);
		const button = found?.closest('button') ?? found;
		if (button == null) throw new Error(`nothing matches ${selector}`);
		button.click();
		const key = openAnchoredPanelKey();
		expect(key).not.toBeNull();
		const body = document.querySelector('.sheetsmith-panel-body');
		const [held] = Array.from(body?.children ?? []);

		const { config, data } = targetOf(live.drawn.prepared);
		sheetTrial(live.options, config.id).holding(data);

		// Not filled again for the copy's button, and still the live one's to close.
		expect(body?.children[0]).toBe(held);
		expect(last().drawn.grid.querySelector('[aria-expanded="true"][aria-haspopup]')).toBeNull();
		expect(openAnchoredPanelKey()).toBe(key);
		button.click();
		expect(openAnchoredPanelKey()).toBeNull();
	});

	const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'components');
	const modules = readdirSync(folder)
		.filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
		.map((file) => ({ file, source: readFileSync(join(folder, file), 'utf8') }));

	it('is guarded in every component that keeps something, and what else a module may change is a counter', () => {
		const waiting: string[] = [];
		for (const { file, source } of modules) {
			for (const [, name = '', rest = ''] of source.matchAll(/^(?:export )?let (\w+)(.*)$/gm)) {
				if (/^ = 0;$/.test(rest)) {
					// Only ever counted up, for an id: one that is set or compared is something kept.
					const uses = [...source.matchAll(new RegExp(`(\\+\\+)?(?<![\\w.])${name}\\b(?= |\\}|\\)|;)`, 'g'))]
						.filter(({ index }) => !/^\s*(\/?\*|\/\/)/.test(source.slice(source.lastIndexOf('\n', index) + 1, index + 1)))
						.map(([, up]) => up);
					expect(uses.slice(1).every((up) => up === '++'), `${file} ${name} is only counted up`).toBe(true);
					expect(uses.length, `${file} ${name}`).toBeGreaterThan(1);
					continue;
				}
				waiting.push(`${file} ${name}`);
				const reads = [...source.matchAll(new RegExp(`\\b${name}(\\?\\.id)? === `, 'g'))];
				expect(reads.length, `${file} ${name}`).toBeGreaterThan(0);
				for (const { index } of reads) {
					expect(source.slice(Math.max(0, index - 60), index), `${file} ${name}`).toContain('context.unseen !== true');
				}
			}
		}
		expect(waiting.sort()).toEqual([
			'record-set.ts awaitingAdd',
			'record-set.ts awaitingKeyEdit',
			'stat-block.ts awaitingAdd',
			'stat-block.ts awaitingPick',
			'track.ts awaitingAdd',
		]);
	});

	/*
	 * A collection or an object a module holds is as good a place to keep something,
	 * and no declaration says whether a draw takes from it. So each is listed with
	 * why it takes nothing, and a new one is decided on here.
	 */
	it('is in no collection or object a component module holds, but the ones known to be harmless', () => {
		const held = modules.flatMap(({ file, source }) =>
			[...source.matchAll(/^(?:export )?const (\w+)(?:: ([^=]+(?:=>[^=]+)*))? =\s*(?:new (?:Weak)?(?:Map|Set)\b|[{[])/gm)]
				.filter(([, , type = '']) => !/^(?:Readonly|readonly |ComponentDefinition<)/.test(type.trim()))
				.filter(({ index }) => !/^[^;]*?\n?[\]}] as const;/.test(source.slice(index)))
				.map(([, name = '']) => `${file} ${name}`),
		);
		expect(held.sort()).toEqual([
			// The component types, filled once as the plugin loads.
			'index.ts registry',
			// Elements already given their link handlers, so a copy's are its own.
			'linked-text.ts wired',
			// Constants, written to by nothing.
			'picked-record.ts NOTHING',
			'record-controls.ts NAME_CLIPPING',
			'roster.ts CELL_CLIPPING',
			// The text zones a reader opened, which a draw reads and leaves.
			'stat-block-zones.ts openZones',
			'stored-flag.ts CLEAR',
			'stored-flag.ts SET',
			'table.ts CELL_CLIPPING',
		]);
	});
});

describe('the order a trial asks in', () => {
	it.each([
		['modifiers in effect', effectiveSamples],
		['a form in play', () => formsSamples('tint-pool')],
		['the populated sheet', () => SAMPLES],
	] as const)("is the sheet's own: %s", async (_name, samples) => {
		await open(samples());
		const live = last();
		expect(live.asked.length).toBeGreaterThan(10);
		sheetTrial(live.options, live.drawn.prepared[0]?.config.id ?? '');
		expect(last().asked).toEqual(live.asked);
	});

	it('follows the reader who sorts the list, collapses a group or opens a record', async () => {
		const { app, view, layoutName, redraw } = await open(ownValues());
		const orders: string[] = [];
		const same = async (): Promise<void> => {
			await redraw();
			const live = last();
			sheetTrial(live.options, 'trees');
			expect(last().asked).toEqual(live.asked);
			orders.push(live.asked.join());
		};
		await same();
		sortStoreFor(app).contextFor(layoutName, 'trees', () => ['trees']).onSort?.([{ by: '', dir: 'desc' }]);
		await same();
		const groups = view.contentEl.querySelectorAll<HTMLElement>('.sheetsmith-record-group [aria-expanded="true"]');
		expect(groups).toHaveLength(2);
		groups[0]?.click();
		await same();
		view.contentEl.querySelector<HTMLElement>('.sheetsmith-record [aria-expanded="false"]')?.click();
		await same();
		// A sort is what moves it. A collapsed group's records are still drawn, and still ask.
		expect(orders).toEqual(['ash,fir,elm,oak', 'fir,ash,oak,elm', 'fir,ash,oak,elm', 'fir,ash,oak,elm']);
	});
});
