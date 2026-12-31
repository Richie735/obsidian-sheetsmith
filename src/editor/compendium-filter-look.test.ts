// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { Modal } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import { PickerFilters } from '../compendium-picker-filters';
import { EditorTab, openEditorTab, tick } from '../test/compendium-editor-tab';
import { heavier, Rule, rules, selectorList, specificity } from '../test/css-rules';
import { settled } from '../test/emberfall-vault';
import { App } from '../test/obsidian-stub';
import { WIDE_FILES } from '../test/wide-compendium';

/*
 * How the filters over the compendium editor's table are told from what does something
 * there (`docs/features/compendium-editor-layout.md`, **The buttons over the table are
 * two groups**): the stylesheet's own selectors, against the page as it is drawn. What
 * the app and a theme then make of it is read in the vault.
 */

type Weight = ReturnType<typeof specificity>;
interface Drawn {
	value: string;
	weight: Weight;
}

const RULES: readonly Rule[] = rules(readFileSync('styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' '));
/** The heaviest the app gives a button that is no icon: one that was tapped, and any on a tablet. */
const APP: readonly Weight[] = ['button:not(.clickable-icon).mobile-tap', '.is-tablet button:not(.clickable-icon, .stepper-button)'].map(specificity);
const STATES = ['hover', 'focus-visible'] as const;
type State = (typeof STATES)[number];

/** Whether an element answers to a selector. This DOM reads no combinator inside `:is()`, which none of the rules looked at here has. */
function answers(el: Element, selector: string): boolean {
	try {
		return el.matches(selector);
	} catch (error) {
		if (/filter-(?:button|toggle)/.test(selector)) throw error;
		return false;
	}
}

type Look = Record<'fill' | 'shadow' | 'edge' | 'ring', Drawn | null>;
const KEYS: Readonly<Record<string, string>> = { background: 'fill', 'background-color': 'fill', 'box-shadow': 'shadow', border: 'edge', 'border-color': 'edge', 'outline-offset': 'ring' };

/** Whether what a rule is inside of holds: of the queries of the tab's width, only those for a wide one or a narrow one. */
const holds = (context: readonly string[], media: readonly string[], wide: boolean): boolean =>
	context.every((one) => (/sheetsmith-compendium-editor \((min|max)-width/.test(one) ? one.includes('min-width') === wide : one.startsWith('@container') || media.some((name) => one.includes(name))));

/** What this stylesheet alone sets of these, by its weight and then its order, in the states, the media and the width that are named. What a filter says for its own edge is read through. */
function drawn(el: Element, states: readonly State[] = [], media: readonly string[] = ['hover: hover'], wide = true): Look {
	const won: Record<string, Drawn> = {};
	for (const { context, selector, body } of RULES) {
		if (!holds(context, media, wide)) continue;
		for (const one of selectorList(selector)) {
			const said = STATES.filter((state) => one.includes(`:${state}`));
			if (one.includes('::') || said.some((state) => !states.includes(state))) continue;
			if (!answers(el, said.reduce((text, state) => text.replaceAll(`:${state}`, ''), one))) continue;
			const weight = specificity(one);
			for (const [, name = '', value = ''] of body.matchAll(/(?:^|;)\s*(background-color|background|box-shadow|border|border-color|outline-offset|--sheetsmith-filter-(?:edge|inner))\s*:\s*([^;]+)/g)) {
				const key = KEYS[name] ?? name;
				const had = won[key];
				if (had === undefined || !heavier(had.weight, weight)) won[key] = { value: value.trim(), weight };
			}
		}
	}
	const of = (key: string): Drawn | null => {
		const its = won[key];
		if (its === undefined) return null;
		const name = /^var\((--sheetsmith-filter-(?:edge|inner))\)$/.exec(its.value)?.[1];
		if (name === undefined) return its;
		const owner = el.closest('.sheetsmith-compendium-editor-filter');
		const value = won[name]?.value ?? (owner === null || owner === el ? '' : said(owner, name, media, wide));
		return { ...its, value };
	};
	return { fill: of('fill'), shadow: of('shadow'), edge: of('edge'), ring: of('ring') };
}

/** What a filter says for its own edge, or the line inside it. */
function said(owner: Element, name: string, media: readonly string[], wide: boolean): string {
	let won: Drawn | null = null;
	for (const { context, selector, body } of RULES) {
		const value = new RegExp(`${name}\\s*:\\s*([^;]+)`).exec(body)?.[1]?.trim();
		if (value === undefined || !holds(context, media, wide)) continue;
		for (const one of selectorList(selector)) {
			if (answers(owner, one) && (won === null || !heavier(won.weight, specificity(one)))) won = { value, weight: specificity(one) };
		}
	}
	return won?.value ?? '';
}

/** Whether a filter's list opens in place: on a narrow tab, and in the panel of **More**. */
const inPlace = (el: Element, wide: boolean): boolean => el.matches('.sheetsmith-compendium-editor-filter-button') && (!wide || el.closest('.sheetsmith-compendium-editor-more-panel') !== null);
/** What has the edge of a filter: its card where the list is in place, or else the button. */
const edgeOf = (el: Element, wide: boolean): Element => (inPlace(el, wide) ? el.closest('.sheetsmith-compendium-editor-filter')! : el);

const all = (tab: EditorTab, selector: string): HTMLElement[] => Array.from(tab.el.querySelectorAll<HTMLElement>(`.sheetsmith-compendium-editor-entries ${selector}`));
const keyed = (tab: EditorTab, key: string): HTMLElement => {
	const [found] = all(tab, `[data-key="${key}"]`);
	if (found === undefined) throw new Error(`nothing is "${key}"`);
	return found;
};
/** Relics: three filters in the row, five behind **More**, and **Filter**, which a narrow tab shows. */
async function relics(): Promise<{ tab: EditorTab; every: HTMLElement[] }> {
	const tab = await openEditorTab({ files: WIDE_FILES });
	tab.el.querySelector<HTMLElement>('[data-key="kind relic"]')?.click();
	await settled();
	return { tab, every: [...all(tab, '.sheetsmith-compendium-editor-filter-button'), keyed(tab, 'filter')] };
}
const NORMAL = 'var(--background-modifier-border)';
const ACCENT = '1px solid var(--interactive-accent)';
const MUTED = '1px solid var(--text-muted)';
const INNER = 'inset 0 0 0 1px var(--text-normal)';
const WIDTHS = [true, false] as const;
/** By the text's own color: a theme's hover color can be its accent, which is the main button's. */
const TINT = 'color-mix(in srgb, var(--text-normal) 8%, transparent)';

afterEach(() => document.body.replaceChildren());

describe('the filters over the table', () => {
	it('have one edge and no fill or shadow, in the row, behind More and on a narrow tab, over all that the app gives a button', async () => {
		const { every } = await relics();
		expect(every).toHaveLength(10);
		for (const wide of WIDTHS) {
			expect(every.filter((el) => inPlace(el, wide))).toHaveLength(wide ? 5 : 9);
			for (const el of every) {
				for (const states of [[], ['focus-visible']] as const) {
					const owner = edgeOf(el, wide);
					const [its, button] = [drawn(owner, states, [], wide), drawn(el, states, [], wide)];
					expect([el.dataset.key, wide, its.edge?.value, its.shadow?.value, button.fill?.value]).toEqual([el.dataset.key, wide, `1px solid ${NORMAL}`, 'none', 'transparent']);
					// And no other: the card has it, or the button.
					const other = owner === el ? el.closest('.sheetsmith-compendium-editor-filter') : el;
					if (other !== null) expect([drawn(other, states, [], wide).edge?.value, drawn(other, states, [], wide).shadow?.value]).toEqual(['0', 'none']);
					for (const app of APP) for (const one of [button.fill, button.edge]) expect(heavier(one!.weight, app)).toBe(true);
				}
				// The ring's own rule has no more than the app's focus to win over.
				expect(heavier(drawn(el, ['focus-visible'], [], wide).shadow!.weight, specificity('button:focus-visible'))).toBe(true);
			}
		}
	});

	it('hold their values in that one card, with no edge, ground or room between the two', async () => {
		const { every } = await relics();
		for (const wide of WIDTHS) {
			for (const el of every.filter((one) => one.dataset.key?.startsWith('filter ') === true)) {
				const list = el.parentElement!.querySelector('.sheetsmith-compendium-editor-options')!;
				const { fill, edge, shadow } = drawn(list, [], [], wide);
				if (inPlace(el, wide)) expect([el.dataset.key, fill, edge, shadow]).toEqual([el.dataset.key, null, null, null]);
				else expect([el.dataset.key, edge?.value]).toEqual([el.dataset.key, '1px solid var(--background-modifier-border-hover)']);
			}
		}
		const margins = RULES.filter(({ selector, body }) => selector.includes('editor-options') && /margin/.test(body));
		expect(margins.map(({ context, selector }) => [context.join(' '), selector.trim()])).toEqual([['@container sheetsmith-compendium-editor (min-width: 720px)', '.sheetsmith-compendium-editor-filters > .sheetsmith-compendium-editor-filter > .sheetsmith-compendium-editor-options']]);
	});

	it('have an arrow where the list opens in place alone, which is no word and turns as that opens', async () => {
		const { every } = await relics();
		const shown = (arrow: Element, wide: boolean): boolean => !RULES.some(({ context, selector, body }) => /display: none/.test(body) && holds(context, [], wide) && selectorList(selector).some((one) => one.includes('filter-arrow') && answers(arrow, one)));
		for (const wide of WIDTHS) {
			for (const el of every) {
				const arrow = el.querySelector('.sheetsmith-compendium-editor-filter-arrow');
				expect([el.dataset.key, wide, arrow !== null && shown(arrow, wide)]).toEqual([el.dataset.key, wide, inPlace(el, wide) && el.dataset.key !== 'more-filters']);
				if (arrow !== null) expect([arrow.getAttribute('aria-hidden'), arrow.textContent]).toEqual(['true', '']);
			}
		}
		const turns = RULES.filter(({ body }) => body.includes('rotate(180deg)')).filter(({ selector }) => selector.includes('editor-filter-arrow'));
		expect(turns.map(({ selector }) => selector.trim())).toEqual([".sheetsmith-compendium-editor-filter-button[aria-expanded='true'] > .sheetsmith-compendium-editor-filter-arrow"]);
	});

	it('are filled lightly under a mouse that rests on the name alone, and keep their edge and no shadow', async () => {
		const { every } = await relics();
		for (const wide of WIDTHS) {
			for (const el of every) {
				const { fill } = drawn(el, ['hover'], ['hover: hover'], wide);
				const { edge, shadow } = drawn(edgeOf(el, wide), ['hover'], ['hover: hover'], wide);
				expect([fill?.value, shadow?.value, edge?.value]).toEqual([TINT, 'none', `1px solid ${NORMAL}`]);
				expect(drawn(el, ['hover'], [], wide).fill?.value).toBe('transparent');
				// The mouse is on the card over a value too.
				const card = el.closest('.sheetsmith-compendium-editor-filter');
				if (card !== null) expect(drawn(card, ['hover'], ['hover: hover'], wide).fill).toBeNull();
			}
		}
	});

	it('have the accent for an edge while one is set, whatever is on it, open or closed, and so have More and Filter', async () => {
		const { tab, every } = await relics();
		tick(tab, 'rank', '2');
		tick(tab, 'charges', '3');
		const set = ['filter rank', 'filter charges', 'more-filters', 'filter'];
		const check = (): void => {
			for (const wide of WIDTHS) {
				for (const el of every) {
					const its = set.includes(el.dataset.key ?? '') ? ACCENT : `1px solid ${NORMAL}`;
					for (const states of [[], ['hover'], ['focus-visible'], ['hover', 'focus-visible']] as const) expect([el.dataset.key, wide, drawn(edgeOf(el, wide), states, ['hover: hover'], wide).edge?.value]).toEqual([el.dataset.key, wide, its]);
				}
			}
		};
		expect(keyed(tab, 'filter charges').getAttribute('aria-expanded')).toBe('true');
		check();
		keyed(tab, 'filter charges').click();
		check();
		await tab.press('Clear filters');
		expect(drawn(keyed(tab, 'filter')).edge?.value).toBe(`1px solid ${NORMAL}`);
		keyed(tab, 'filter').click();
		expect(drawn(keyed(tab, 'filter')).edge?.value).toBe(ACCENT);
	});

	it('have a second line inside the first while one is set with more contrast, whatever is on it, and no more room for it', async () => {
		const { tab, every } = await relics();
		tick(tab, 'rank', '2');
		tick(tab, 'charges', '3');
		const set = ['filter rank', 'filter charges', 'more-filters', 'filter'];
		for (const wide of WIDTHS) {
			for (const el of every) {
				const is = set.includes(el.dataset.key ?? '');
				for (const states of [[], ['hover'], ['focus-visible'], ['hover', 'focus-visible']] as const) {
					const { shadow, edge } = drawn(edgeOf(el, wide), states, ['hover: hover', 'prefers-contrast: more'], wide);
					expect([el.dataset.key, shadow?.value, edge?.value]).toEqual([el.dataset.key, ...(is ? [INNER, ACCENT] : ['none', MUTED])]);
				}
			}
		}
	});

	it('are told apart with more contrast and in forced colors, set or not', async () => {
		const { tab } = await relics();
		tick(tab, 'rank', '2');
		for (const wide of WIDTHS) {
			const edges = (media: string): (string | undefined)[] => ['filter rank', 'filter slot'].map((key) => drawn(edgeOf(keyed(tab, key), wide), [], [media], wide).edge?.value);
			expect(edges('prefers-contrast: more')).toEqual([ACCENT, MUTED]);
			expect(edges('forced-colors: active')).toEqual(['1px solid Highlight', '1px dashed ButtonBorder']);
		}
	});

	it('have the ring inside the card, and round the button in the row', async () => {
		const { every } = await relics();
		for (const wide of WIDTHS) for (const el of every) expect([el.dataset.key, drawn(el, ['focus-visible'], [], wide).ring?.value]).toEqual([el.dataset.key, inPlace(el, wide) ? '-3px' : '1px']);
	});

	it('have that look alone: not Edit fields, New spell, Show, Hide replaced, Clear filters or the way back', async () => {
		const tab = await openEditorTab();
		tick(tab, 'level', '1');
		const says = (el: HTMLElement): unknown => {
			const { fill, shadow, edge } = drawn(el, ['hover']);
			return [el.dataset.key, fill, shadow, edge];
		};
		for (const key of ['edit-fields', 'new', 'show-replaced', 'clear']) expect(says(keyed(tab, key))).toEqual([key, null, null, null]);
		await tab.press('Show replaced entries');
		expect(says(keyed(tab, 'show-replaced'))).toEqual(['show-replaced', null, null, null]);
		const selectors = RULES.filter(({ selector }) => selector.includes('filter-toggle')).flatMap(({ selector }) => selectorList(selector));
		expect(selectors.length).toBeGreaterThan(0);
		for (const key of ['back', 'edit-fields', 'new', 'show-replaced', 'clear']) expect(selectors.filter((one) => keyed(tab, key).matches(one.replaceAll(':hover', '')))).toEqual([]);
	});

	it('are not the picker\'s, which no rule of the editor reaches', () => {
		const modal = new Modal(new App() as never);
		modal.modalEl.addClass('sheetsmith-compendium-picker-modal');
		const into = modal.contentEl;
		document.body.append(modal.modalEl);
		const made = new PickerFilters({ modal, head: into, into, id: 'p', noun: 'Spell', changed: () => undefined, clear: () => undefined }, [{ label: 'Rank', options: ['Low', 'High'] }]);
		const every = Array.from(made.el.querySelectorAll('*'));
		const ours = RULES.flatMap(({ selector }) => selectorList(selector)).filter((one) => one.includes('compendium-editor'));
		expect(every.filter((el) => el.matches('button')).length).toBeGreaterThan(0);
		expect(ours.filter((one) => !one.includes('::') && every.some((el) => answers(el, one)))).toEqual([]);
		expect(every.filter((el) => el.className.includes('compendium-editor'))).toEqual([]);
	});
});
