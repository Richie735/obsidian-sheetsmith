/*
 * A reader's sort on a Table or a Record set: the button, the panel it opens,
 * the words for each direction, and the sentence that says what is held
 * (`docs/features/sorted-entries.md` D7, D8, D9).
 *
 * **One copy for two components**, because its words and the key shape are
 * policy (`docs/PATTERNS.md` §1, the `arm-to-confirm.ts` and add-control
 * precedents): a direction worded one way in a Table's panel and another in a
 * Record set's, or a sentence that read the keys differently, would be two
 * answers to one question. The component hands over what it alone knows —
 * which of its columns are sortable, what each is called, where the button
 * goes and which class it wears — and does the reordering itself, since only it
 * knows its entries. Nothing here knows a row or a record exists.
 *
 * **Every change applies as it is made**, as a modifier form's fields commit
 * one at a time, so there is no Apply: the component reorders in place,
 * reports the keys to the view and announces (D9). **Opening the panel changes
 * nothing**, so a reader can look at what is held without moving the list.
 *
 * **The panel is `ui/anchored-panel.ts`**, the vocabulary row "A form anchored
 * to the control that opened it", so it survives the sheet's rebuild by its key
 * the way the modifier form does, and Escape and a press outside close it and
 * put focus back on the button.
 *
 * Where a moved entry is announced is not here but
 * `interaction/placement-notice.ts`: that is carried across a rebuild in the
 * view's posture, and this module draws.
 */

import { setIcon } from 'obsidian';
import type { SortKey } from '../types';
import { element } from '../ui/element';
import { drawSelectFace } from '../ui/select-face';
import {
	AnchoredPanel,
	openAnchoredPanelKey,
	reanchorAnchoredPanel,
	showAnchoredPanel,
} from '../ui/anchored-panel';
import { levelCount, levelName } from './level-ring';
import { TypedField, typeOf } from './typed-value';

/** One column or field a reader may sort by, as the component offers it. */
export interface SortColumn {
	/**
	 * What a stored key names it by: the column's or field's `key`, matched
	 * exactly, and the empty string for the name column or the record name,
	 * which no `key` can be (D13).
	 */
	by: string;
	/** What the panel and the sentence call it. */
	label: string;
	/** Its declared type and levels, or absent for the name. */
	field?: TypedField;
}

/** The two directions in the panel's words and in the sentence's. */
interface Words {
	asc: string;
	desc: string;
	/** The same, lower-cased where the words are not names, for the sentence. */
	ascSaid: string;
	descSaid: string;
	/** What **Add sort** and a changed column start from (D2's last column). */
	added: SortKey['dir'];
}

/** What a direction is called, by what the column holds (D2). */
function wordsFor(column: SortColumn): Words {
	const type = column.field === undefined ? 'text' : typeOf(column.field);
	if (type === 'text') {
		return { asc: 'A to Z', desc: 'Z to A', ascSaid: 'A to Z', descSaid: 'Z to A', added: 'asc' };
	}
	if (type === 'toggle') {
		// On is 1, so on first is descending.
		return {
			asc: 'Off first',
			desc: 'On first',
			ascSaid: 'off first',
			descSaid: 'on first',
			added: 'desc',
		};
	}
	if (type === 'level' && column.field !== undefined && column.field.levels !== undefined) {
		const first = levelName(column.field, 0);
		const last = levelName(column.field, levelCount(column.field));
		if (first !== '' && last !== '') {
			const up = `${first} to ${last}`;
			const down = `${last} to ${first}`;
			return { asc: up, desc: down, ascSaid: up, descSaid: down, added: 'asc' };
		}
	}
	return {
		asc: 'Low to high',
		desc: 'High to low',
		ascSaid: 'low to high',
		descSaid: 'high to low',
		added: 'asc',
	};
}

/**
 * The keys a component draws by: the stored ones naming a column it offers, in
 * their order (D13, Reading). **The shape is the store's to check**
 * (`view/sort-store.ts`: a bad direction and a repeated column never reach a
 * context), so this answers the one question the store cannot, which columns
 * this component offers now. A render never writes this back; the reader's next
 * change writes only these.
 */
export function validSortKeys(
	keys: readonly SortKey[] | undefined,
	columns: readonly SortColumn[],
): SortKey[] {
	const offered = new Set(columns.map((column) => column.by));
	return (keys ?? []).filter((key) => offered.has(key.by)).map((key) => ({ ...key }));
}

/**
 * `Sorted by Level, low to high, then by Name, A to Z`: the button's
 * description, a Record set's line and the panel's announcement (D8, D9).
 * Empty where nothing is sorted.
 */
export function sortSentence(
	keys: readonly SortKey[],
	columns: readonly SortColumn[],
): string {
	const parts: string[] = [];
	for (const key of keys) {
		const column = columns.find((one) => one.by === key.by);
		if (column === undefined) continue;
		const words = wordsFor(column);
		parts.push(`${column.label}, ${key.dir === 'asc' ? words.ascSaid : words.descSaid}`);
	}
	return parts.length === 0 ? '' : `Sorted by ${parts.join(', then by ')}`;
}

/** Ids for the description and the panel's selects, unique in a window. */
let counter = 0;

/** A fresh id for the element the button's `aria-describedby` names. */
export function sortDescriptionId(): string {
	return `sheetsmith-sort-said-${++counter}`;
}

/** What drawing the control needs from the component. */
export interface SortControlOptions {
	/** Where the button goes. */
	parent: HTMLElement;
	/** The button's class, the component's own (`docs/PATTERNS.md` §1). */
	buttonClass: string;
	/** The component's label, for `Sort <label>`. */
	label: string;
	/** What identifies the panel across a rebuild: the component's id, scoped. */
	panelKey: string;
	/** Every sortable column, in display order: what a line may name. */
	columns: readonly SortColumn[];
	/** The keys drawn now, already through `validSortKeys`. */
	keys: readonly SortKey[];
	/** The panel's sentence while nothing is sorted. */
	unsorted: string;
	/** The draw's own (`RenderContext.unseen`): the open panel stays where it is. */
	unseen: boolean | undefined;
	/**
	 * Apply a change the reader made: reorder in place, report it, announce it.
	 * The control repaints itself after.
	 */
	onChange: (keys: SortKey[]) => void;
}

/** The drawn control, for the component to repaint after a change. */
export interface SortControl {
	button: HTMLButtonElement;
	/**
	 * Repaint for these keys: the glyph, the state class, the description and
	 * an open panel. `described` is the element whose text is the sentence,
	 * which the button's `aria-describedby` names while a sort is on.
	 */
	paint: (keys: readonly SortKey[], described: HTMLElement | null) => void;
}

/** The class a sorted button wears, which the stylesheet takes to full contrast. */
export const SORT_ON_CLASS = 'sheetsmith-sort-on';

/** Which control in the panel takes focus after it is redrawn. */
type PanelFocus = `column:${number}` | `direction:${number}` | `remove:${number}` | 'add' | null;

/** The attribute a panel control is found by after the body is redrawn. */
const FOCUS_ATTRIBUTE = 'data-sheetsmith-sort-focus';

/**
 * Draw the sort button into `options.parent` and wire its panel.
 *
 * **Named by `aria-label`**, `Sort <label>`, so it joins the controls
 * `docs/UI.md` §6 lets keep Obsidian's tooltip, and described by the sentence
 * while a sort is on (D7).
 */
export function drawSortControl(options: SortControlOptions): SortControl {
	const { columns, panelKey } = options;
	let keys: SortKey[] = options.keys.map((key) => ({ ...key }));
	const button = element('button', options.buttonClass, options.parent);
	button.type = 'button';
	const name = `Sort ${options.label}`;
	button.setAttribute('aria-label', name);
	button.setAttribute('aria-haspopup', 'dialog');
	button.setAttribute('aria-expanded', 'false');

	let held: AnchoredPanel<null> | null = null;

	/** Report a change, then repaint the panel with focus where it belongs. */
	const change = (next: SortKey[], focus: PanelFocus): void => {
		keys = next;
		options.onChange(next.map((key) => ({ ...key })));
		if (held !== null) fill(held, focus);
	};

	/** The columns a line may name: its own, and every one no other line uses. */
	const offeredFor = (line: number): SortColumn[] =>
		columns.filter(
			(column) =>
				column.by === keys[line]?.by ||
				!keys.some((key, other) => other !== line && key.by === column.by),
		);

	/** Fill the panel's body for the keys held now, and focus `focus`. */
	const fill = (panel: AnchoredPanel<null>, focus: PanelFocus): void => {
		const body = panel.body;
		body.replaceChildren();
		if (keys.length === 0) {
			element('p', 'sheetsmith-panel-empty', body, options.unsorted);
		} else {
			const lines = element('div', 'sheetsmith-sort-lines', body);
			keys.forEach((key, line) => {
				const column = columns.find((one) => one.by === key.by);
				if (column === undefined) return;
				const row = element('div', 'sheetsmith-sort-line', lines);
				const lead = element(
					'label',
					'sheetsmith-sort-lead',
					row,
					line === 0 ? 'Sort by' : 'Then by',
				);
				const picker = element('select', 'dropdown sheetsmith-panel-select', row);
				picker.id = `sheetsmith-sort-column-${++counter}`;
				lead.htmlFor = picker.id;
				picker.setAttribute(FOCUS_ATTRIBUTE, `column:${line}`);
				for (const offered of offeredFor(line)) {
					const option = element('option', '', picker, offered.label);
					option.value = offered.by;
				}
				picker.value = key.by;
				picker.addEventListener('change', () => {
					const chosen = columns.find((one) => one.by === picker.value);
					if (chosen === undefined) return;
					const next = keys.map((one) => ({ ...one }));
					// A changed column starts from its own type's direction: the
					// words differ by type, and a toggle's "On first" is descending.
					next[line] = { by: chosen.by, dir: wordsFor(chosen).added };
					change(next, `column:${line}`);
				});

				const words = wordsFor(column);
				const direction = element('select', 'dropdown sheetsmith-panel-select', row);
				direction.setAttribute('aria-label', `${column.label} direction`);
				direction.setAttribute(FOCUS_ATTRIBUTE, `direction:${line}`);
				const ordered: SortKey['dir'][] = words.added === 'asc' ? ['asc', 'desc'] : ['desc', 'asc'];
				for (const dir of ordered) {
					const option = element('option', '', direction, dir === 'asc' ? words.asc : words.desc);
					option.value = dir;
				}
				direction.value = key.dir;
				direction.addEventListener('change', () => {
					const dir = direction.value === 'desc' ? 'desc' : 'asc';
					const next = keys.map((one) => ({ ...one }));
					next[line] = { by: key.by, dir };
					change(next, `direction:${line}`);
				});

				// Removing a line loses nothing, so it takes no arming, and the
				// mark for remove is the right one: the trash icon stays the mark
				// for a delete that cannot be undone (D7).
				const remove = element('button', 'sheetsmith-sort-remove', row);
				remove.type = 'button';
				remove.setAttribute('aria-label', `Remove sort by ${column.label}`);
				remove.setAttribute(FOCUS_ATTRIBUTE, `remove:${line}`);
				setIcon(remove, 'x');
				remove.addEventListener('click', () => {
					const next = keys.filter((_, other) => other !== line).map((one) => ({ ...one }));
					// The next line's remove button, which is now at this index, or
					// **Add sort** after the last one.
					change(next, line < next.length ? `remove:${line}` : 'add');
				});
			});
		}

		const actions = element('div', 'sheetsmith-sort-actions', body);
		const add = element('button', 'sheetsmith-sort-action', actions, 'Add sort');
		add.type = 'button';
		add.setAttribute(FOCUS_ATTRIBUTE, 'add');
		const next = columns.find((column) => !keys.some((key) => key.by === column.by));
		// Disabled once every sortable column is in use, announced as such and
		// still focusable (`docs/features/disabled-controls.md`).
		if (next === undefined) add.setAttribute('aria-disabled', 'true');
		add.addEventListener('click', () => {
			if (next === undefined) return;
			const grown = [...keys.map((one) => ({ ...one })), { by: next.by, dir: wordsFor(next).added }];
			change(grown, `column:${grown.length - 1}`);
		});
		if (keys.length > 0) {
			const clear = element('button', 'sheetsmith-sort-action', actions, 'Clear sort');
			clear.type = 'button';
			clear.addEventListener('click', () => change([], 'add'));
		}

		for (const select of Array.from(body.querySelectorAll<HTMLSelectElement>('select.sheetsmith-panel-select'))) {
			drawSelectFace(select);
		}
		panel.place();
		if (focus !== null) {
			body.querySelector<HTMLElement>(`[${FOCUS_ATTRIBUTE}="${focus}"]`)?.focus();
		}
	};

	/*
	 * **Handed back across a rebuild**, which is what keeps it open while
	 * another sheet's write or an unrelated commit redraws this one. A `let`,
	 * for the modifier glyph's reason in `table.ts`: the panel this render is
	 * handed and the one a press opens are one object to the reader.
	 */
	held = options.unseen === true ? null : reanchorAnchoredPanel<null>(panelKey, button);
	if (held !== null) {
		button.setAttribute('aria-expanded', 'true');
		fill(held, null);
	}

	button.addEventListener('click', () => {
		if (openAnchoredPanelKey() === panelKey) {
			held?.close();
			return;
		}
		const panel = showAnchoredPanel<null>(button, name, panelKey, null, () => {
			button.setAttribute('aria-expanded', 'false');
			held = null;
		});
		held = panel;
		button.setAttribute('aria-expanded', 'true');
		// The first control takes focus, the platform's contract for a dialog:
		// **Add sort** on an unsorted list, the first line's column otherwise.
		fill(panel, keys.length === 0 ? 'add' : 'column:0');
	});

	const paint = (now: readonly SortKey[], described: HTMLElement | null): void => {
		keys = now.map((key) => ({ ...key }));
		const sorted = keys.length > 0;
		button.replaceChildren();
		// Two shapes, not two colours (D7). Literal names, so the stub's icon
		// check reads them (`harness/stub-icons.test.ts`).
		setIcon(button, sorted ? 'arrow-down-wide-narrow' : 'arrow-up-down');
		button.classList.toggle(SORT_ON_CLASS, sorted);
		if (sorted && described !== null) button.setAttribute('aria-describedby', described.id);
		else button.removeAttribute('aria-describedby');
	};

	return { button, paint };
}
