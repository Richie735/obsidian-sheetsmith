/*
 * List-shaped config fields for the form editor: a Table's rows and columns,
 * and the two-column entry list a Card set, a Card and a Track's rows share.
 *
 * These are the fields a Setting row cannot express, because each entry is
 * several inputs plus reorder and remove controls.
 *
 * The entry list arrived last and had been in `layout-editor.ts` since before
 * this module existed — the same shape, drawn from a class method, already
 * borrowing the chrome here. **The move was decided in the pass that made it**,
 * not inherited from a plan: the header this one replaced recorded only that the
 * shared chrome lives here, and said nothing about where the list belonged. What
 * argued it was §1, applied when the pane slice put the two side by side — the
 * three editors are one responsibility rather than three, being a list of
 * records, one row of inputs each, reorder and remove controls, and an add.
 */

import { Notice, Platform, setIcon } from 'obsidian';
import { keyRename, RenameIntent } from '../component-rename-migration';
import { refusedRename } from './rename-refusal';
import {
	levelCount,
	levelGlyph,
	MAX_LEVELS,
	paintLevelRing,
	parseLevel,
} from '../components/level-ring';
import {
	BODY_PLACEMENT,
	COLUMN_TYPES,
	ColumnType,
	DEFAULT_COLUMN_TYPE,
	DEFAULT_MAX_SOURCE,
	fallbackColumnType,
	HOLDER_MAX_SOURCE,
	MAX_SOURCES,
	MaxSource,
	PUBLISHABLE_TYPES,
	TOTALLED_TYPES,
} from '../components/column-types';
import { renderGroupChips } from '../components/group-chips';
import { ownGroups } from '../components/member-groups';
import { copyableName } from './copyable-name';
import { showFieldError } from './field-error';
import { drawSelectFace } from '../ui/select-face';
import { reasonMessage } from './field-reason';
import { formulaProblem } from './field-formula';
import { isName } from '../formula/expression';
import { conditionReads, heldCondition } from '../formula/field-condition';
import { levelListOf, levelListReaders, levelReorderNotice, LevelList } from './level-reorder';
import { PickedField, takesEntryValue } from '../components/picked-record';
import { missingField } from '../components/picked-setup';
import { fieldType, RecordField } from '../components/record-fields';
import { fillMenu, followModifierCount, PickingList } from './compendium-field';
import { exampleOf, switchProblems } from './compendium-report';
import { FieldChange } from './field-change';
import { ListField } from './field-list';
import { SwitchChange, switchQuestion } from './switch-change';
import { readableName } from '../formula/rename-names';
import { fencedKeyProblem } from '../parse/fenced';
import {
	ColumnOptionsSpec,
	EntryAddress,
	EntryColumnSpec,
	entryUnit,
	MemberGroupsSpec,
	ModifierGroup,
} from '../types';
import { TEXT } from '../en';

/** What a list editor needs from the editor around it. */
export interface ListContext {
	/**
	 * Write the layout.
	 *
	 * `rename` carries a primary entry field's or a column's own key rename,
	 * old and new value both in hand at the moment of commit, for the caller
	 * to run the vault-wide migration once the write lands
	 * (`docs/features/component-rename-migration.md`). Every other commit in
	 * this module omits it.
	 */
	persist: (rename?: RenameIntent) => void;
	/**
	 * Why a commit carrying a rename may not be written now, or null where it
	 * may (`docs/features/unsaveable-layout.md` §2). Optional for
	 * `suggestNames`' reason below: a context with no vault renames freely.
	 */
	renameRefusal?: () => string | null;
	/** Rebuild the pane. */
	redraw: () => void;
	/** Focus this token once the redraw has happened. */
	focusAfterRedraw: (token: string) => void;
	/**
	 * Briefly mark this token once the redraw has happened, for the change
	 * that rebuilds a region rather than editing one: without it the fields
	 * under a control simply become different fields, with nothing tying the
	 * new ones to the choice that produced them.
	 */
	flashAfterRedraw?: (token: string) => void;
	/** Ask before something authored is destroyed, then do it if confirmed. */
	confirm: (message: string, cta: string, onConfirm: () => void) => void;
	/** Inline errors by focus token, so they outlive a rebuild of the pane. */
	errors: Map<string, string>;
	/** Index of the entry being dragged, shared so one list reads its own. */
	drag: { index: number | null };
	/**
	 * Bind the formula-name suggester to a formula cell, for as long as this
	 * render's DOM lives (`docs/features/formula-name-suggestions.md`).
	 *
	 * Optional, because a list editor is drawn by tests and by the harness with
	 * a context assembled for whatever the case is about, and a field that
	 * suggests nothing is a field that behaves exactly as it did. `owner` names
	 * the component whose own rows the expression is evaluated against.
	 */
	suggestNames?: (input: HTMLInputElement, owner?: string) => void;
	/**
	 * Write a commit to a level list, and raise what it rereads once the write
	 * and the pane's count of the notes holding a section under `label` resolve
	 * (`docs/features/level-list-reorder-report.md`). `sentence` is handed that
	 * count, zero where the pane counted nothing, and says null where no level's
	 * meaning moved.
	 *
	 * Optional for `suggestNames`' reason. Where it is absent a level list
	 * commits through `persist` and says only what its conditions and resets
	 * read, which is all a context with no vault can know.
	 */
	persistReorder?: (
		label: string,
		sentence: (notes: number) => string | null,
	) => void;
	/**
	 * Write a field's removal or its change of type, and say afterwards which notes
	 * hold a modifier that reads it (`docs/features/field-change-conditions.md`, 8).
	 * Optional for `suggestNames`' reason, and `persist` stands in for it.
	 */
	persistFieldChange?: (change: FieldChange) => void;
	/**
	 * Whether something on the sheet besides a record's own field answers to a name,
	 * which decides what a modifier reading it does once the field stops answering.
	 * Optional for the same reason, and then nothing does.
	 */
	sheetAnswers?: (name: string) => boolean;
}

export function moveItem<T>(
	list: T[],
	from: number,
	to: number,
	context: ListContext,
): void {
	if (to < 0 || to >= list.length) return;
	const [item] = list.splice(from, 1);
	if (item === undefined) return;
	list.splice(to, 0, item);
	context.persist();
	context.redraw();
}

/** A reorder arrow at its end: out of the tab order, ignoring a press, announced. */
function disableAtEnd(arrow: HTMLButtonElement, atEnd: boolean): void {
	if (!atEnd) return;
	arrow.disabled = true;
	arrow.setAttribute('aria-disabled', 'true');
}

/**
 * An item's up and down arrows, **one spelling for every list that draws
 * them** — the outer lists' touch rows and a nested list whose order is
 * observable (`nested-list-field.ts`) — so the two cannot drift on what an
 * arrow is called, where it disables, or where focus goes (`docs/UI.md` §6).
 *
 * Each arrow names its item, disables at its end, and moves through
 * `moveItem`. **Focus follows the item**: `tokenAt(to)` is the item's token
 * after the move, which an outer list keys by name — the same token, which
 * the pane restores on its own — and a nested list keys by index, which it has
 * to be told. Where the move lands at an end, whose arrow
 * is then disabled, focus goes to the other one — and only where it already
 * stood on the pressed arrow, since a tap that focused nothing must not be
 * given focus.
 */
export function reorderArrows<T>(
	parent: HTMLElement,
	list: T[],
	index: number,
	label: string,
	tokenAt: (index: number) => string,
	context: ListContext,
): void {
	const arrow = (direction: 'up' | 'down', glyph: string): void => {
		const to = direction === 'up' ? index - 1 : index + 1;
		const button = parent.createEl('button', {
			cls: 'clickable-icon',
			attr: { 'aria-label': `Move ${label} ${direction}` },
		});
		setIcon(button, glyph);
		button.dataset.sheetsmithFocus = `${tokenAt(index)}-${direction}`;
		const atEnd = to < 0 || to >= list.length;
		disableAtEnd(button, atEnd);
		if (atEnd) return;
		button.addEventListener('click', () => {
			// Asked only where the pane's own restoration would land it wrong: at
			// an end, or where the item's token moved with its index.
			const landsAtEnd = to === 0 || to === list.length - 1;
			if (button.ownerDocument.activeElement === button && (landsAtEnd || tokenAt(to) !== tokenAt(index))) {
				const other = direction === 'up' ? 'down' : 'up';
				context.focusAfterRedraw(`${tokenAt(to)}-${landsAtEnd ? other : direction}`);
			}
			moveItem(list, index, to, context);
		});
	};
	arrow('up', 'arrow-up');
	arrow('down', 'arrow-down');
}

/**
 * Reorder and remove controls, and the drop target that goes with them —
 * every list field's, named for the item they act on (`docs/UI.md` §6).
 *
 * Every button's focus id is `token` plus its role, and `token` carries the
 * item's own name, so focus follows the item through a reorder. A caller keys
 * its inputs by index instead, so focus holds its position while typing.
 */
export function addControls<T>(
	row: HTMLElement,
	list: T[],
	index: number,
	token: string,
	label: string,
	context: ListContext,
	/**
	 * What removing this entry would destroy, or null where it would destroy
	 * nothing. There is no undo behind any of this — persist() writes the file
	 * on the spot — so the confirmation carries the whole load, and it belongs
	 * on the entry carrying a hand-written formula rather than on the one just
	 * added and still empty.
	 */
	describeRemoval?: () => string | null,
	/**
	 * Whether the entry can be removed at all. False draws no remove control: a
	 * Stat block's built-in zone, which a layout places and never removes.
	 */
	removable = true,
	/**
	 * What else the removal changes or sets off, run after the entry leaves
	 * the list and before the one persist, so a change to the config is in the
	 * same write and undo step: a Stat block zone's `keyReferences`
	 * (`zones-field.ts`). Or work that follows from the removal, started here
	 * and finished asynchronously, after the persist: the Modifiers report's
	 * rescan (`modifier-definitions-field.ts`).
	 */
	onRemoved?: () => void,
	/** Writes the removal, where it owes the author more than the write. */
	commit: () => void = () => context.persist(),
): void {
	row.addEventListener('dragover', (event) => {
		const from = context.drag.index;
		if (from === null) return;
		event.preventDefault();
		// The drop lands the row above the target on upward drags and below it
		// on downward ones; the indicator has to say so, not always point up.
		row.toggleClass('sheetsmith-entry-drop-below', index > from);
		row.toggleClass('sheetsmith-entry-drop', index < from);
	});
	row.addEventListener('dragleave', () => {
		row.removeClass('sheetsmith-entry-drop');
		row.removeClass('sheetsmith-entry-drop-below');
	});
	row.addEventListener('drop', (event) => {
		event.preventDefault();
		row.removeClass('sheetsmith-entry-drop');
		row.removeClass('sheetsmith-entry-drop-below');
		const from = context.drag.index;
		if (from === null || from === index) return;
		context.drag.index = null;
		moveItem(list, from, index, context);
	});

	if (Platform.isMobile) {
		// HTML5 drag-and-drop is inert on touch, and there is no keyboard —
		// reordering needs real buttons there.
		//
		// **Each arrow disables at its end** (`docs/UI.md` §6): `disabled` takes
		// it out of the tab order, and `aria-disabled` is what the app's
		// `.clickable-icon[aria-disabled='true']` paints and the pane's sibling
		// rule keys on, so a button and the tab order's div read alike. No role:
		// a `<button>` has one.
		//
		// **The row is marked for its third button**, so a stacked row keeps
		// its fields two to a line beside the arrows: the touch-row rule in
		// `styles/editor.css` says why. Set here, it reaches every list that
		// draws arrows and none that does not.
		row.addClass('sheetsmith-entry-arrows');
		reorderArrows(row, list, index, label, () => token, context);
	} else {
		const handle = row.createEl('button', {
			cls: 'clickable-icon sheetsmith-entry-handle',
			attr: {
				'aria-label': `Reorder ${label}: drag, or press the arrow keys`,
				draggable: 'true',
			},
		});
		setIcon(handle, 'grip-vertical');
		handle.dataset.sheetsmithFocus = `${token}-handle`;
		handle.addEventListener('dragstart', (event) => {
			context.drag.index = index;
			event.dataTransfer?.setData('text/plain', label);
		});
		handle.addEventListener('dragend', () => {
			context.drag.index = null;
		});
		handle.addEventListener('keydown', (event) => {
			if (event.key === 'ArrowUp') {
				event.preventDefault();
				moveItem(list, index, index - 1, context);
			} else if (event.key === 'ArrowDown') {
				event.preventDefault();
				moveItem(list, index, index + 1, context);
			}
		});
	}

	if (!removable) return;
	const remove = row.createEl('button', {
		cls: 'clickable-icon',
		attr: { 'aria-label': `Remove ${label}` },
	});
	setIcon(remove, 'trash');
	remove.dataset.sheetsmithFocus = `${token}-remove`;
	remove.addEventListener('click', () => {
		const drop = () => {
			list.splice(index, 1);
			onRemoved?.();
			commit();
			context.redraw();
		};
		const cost = describeRemoval?.() ?? null;
		if (cost === null) {
			drop();
			return;
		}
		context.confirm(cost, 'Remove', drop);
	});
}

/**
 * A field in a list row, carrying the label the header gives it while there
 * is a header to give one. Narrow enough and the header goes; the label is
 * already in the DOM to take over, rather than the row becoming a stack of
 * unlabelled boxes.
 */
export function listField(row: HTMLElement, name: string): HTMLElement {
	const field = row.createDiv('sheetsmith-field');
	field.createSpan({ cls: 'sheetsmith-field-name', text: name });
	return field;
}

/**
 * Reserve the header's trailing tracks, one per control `addControls` will
 * render below it.
 *
 * The header and the rows share a grid template whose field tracks are `1fr`,
 * so a control track left empty in the header is a track that costs the rows
 * width the header keeps — and every heading after the first drifts out of
 * line with the input under it. Exactly as many spacers as there are buttons,
 * because reserving a fixed three would leave desktop with a track nothing
 * ever fills.
 *
 * Exported for the list fields in their own modules — the modifier definitions
 * list among them — for the reason `addControls` and `listField` are: every
 * list field shares the geometry and only this file knows how many controls a
 * row draws.
 */
export function addControlSpacers(header: HTMLElement): void {
	// Keep in step with addControls: a handle and a trash on desktop, up,
	// down, and trash where there is no drag and no keyboard.
	const controls = Platform.isMobile ? 3 : 2;
	for (let i = 0; i < controls; i++) {
		header.createSpan({ cls: 'sheetsmith-list-control-space' });
	}
}

interface RowEntry extends Record<string, unknown> {
	label: string;
	key?: string;
	values?: Record<string, string>;
	/** For a field naming a `statsField`: which sibling entry this row hangs off. */
	stat?: string;
}

/** One `'entries'` choice, as a `statsField` list holds it. */
interface StatChoice {
	key: string;
	name?: string;
}

/**
 * A "Stat" column over a sibling `'entries'` list's choices, for a `'rows'`
 * field declaring `statsField`.
 *
 * A native `<select>`, on Card's own reasoning for a closed list: it costs no
 * gesture module and takes the platform's own picker on a phone. A choice the
 * sibling list no longer declares is rendered rather than corrected
 * (Constraint 4) — appended as its own stray option, last, so the layout's
 * own order stays legible and the anomaly is not the first thing the eye
 * meets, exactly as a Card's stray dropdown value is.
 */
function renderStatCell(
	element: HTMLElement,
	row: RowEntry,
	choices: readonly StatChoice[],
	prefix: string,
	context: ListContext,
): void {
	const field = listField(element, 'Stat');
	const select = field.createEl('select', {
		attr: { 'aria-label': `${row.label || 'Row'} stat` },
	});
	select.dataset.sheetsmithFocus = `${prefix}-stat`;
	const stray =
		row.stat !== undefined && row.stat !== '' &&
		!choices.some((choice) => choice.key === row.stat);
	for (const choice of choices) {
		const option = select.createEl('option', {
			text: choice.name ?? choice.key,
		});
		option.value = choice.key;
	}
	if (stray) {
		select.createEl('option', { text: row.stat as string }).value =
			row.stat as string;
	}
	select.value = row.stat ?? '';
	select.addEventListener('change', () => {
		row.stat = select.value;
		context.persist();
	});
	// The value in a face of its own (`ui/select-face.ts`), as every select
	// the pane's lists build by hand draws it. The reset rows' `addDropdown`
	// selects are Obsidian's settings chrome and take none (`docs/BACKLOG.md`
	// § UI).
	drawSelectFace(select);
}

/**
 * The row list of a fixed-row table: one entry per row, plus a column for
 * each named expression the rows define.
 *
 * The value names come from the rows themselves rather than a separate config
 * key, so there is one place a name can be wrong instead of two. An empty
 * expression is kept rather than deleted: the name has to survive being
 * cleared in one row while it is still typed into the next.
 *
 * `statsField` names a sibling `'entries'` field whose choices a row's own
 * "Stat" cell offers — a Roster's `rows` over its own `stats` — and is absent
 * everywhere a `'rows'` field names nothing beyond its own rows.
 */
export function renderRowsEditor(
	listEl: HTMLElement,
	record: Record<string, unknown>,
	key: string,
	prefix: string,
	context: ListContext,
	statsField?: string,
	rowFlag?: { key: string; label: string },
	/** What each row's detail line holds besides its values: its own groups, its short label. */
	detail: ItemDetail = {},
): void {
	const { members } = detail;
	if (!Array.isArray(record[key])) record[key] = [];
	const rows = record[key] as RowEntry[];
	const statChoices: readonly StatChoice[] =
		statsField !== undefined && Array.isArray(record[statsField])
			? (record[statsField] as StatChoice[])
			: [];
	// What a published row answers to, taken from the config rather than from
	// the focus prefix that happens to hold the same string today.
	const componentId = typeof record.id === 'string' ? record.id : '';
	listEl.addClass('sheetsmith-list');
	/** Bound once: every inline error here outlives a rebuild of the pane. */
	const fieldError = (input: HTMLInputElement, message: string | null) =>
		showFieldError(input, message, context.errors);

	/*
	 * The reason alone, split from the "so it was left as" clause that
	 * follows it in the `change` listener below: a stored value that fails
	 * this at render was never typed and nothing was reverted, so the render
	 * call states only what is wrong (`docs/features/field-render-validation.md`).
	 * A duplicate name can't reach a stored value — `names` below is built by
	 * `!names.includes(name)`, so the array is already deduplicated by
	 * construction — which is why this rule alone, and not a duplicate check,
	 * is what a render finds wrong with it.
	 */
	const ROW_VALUE_NAME_REASON =
		'A row value needs a name a formula can read — letters, digits and underscores, not starting with a digit';

	// Union rather than the first row's keys: a name added to one row has to
	// show up as a column on all of them, empty, ready to be filled in.
	const names: string[] = [];
	for (const row of rows) {
		for (const name of Object.keys(row.values ?? {})) {
			if (!names.includes(name)) names.push(name);
		}
	}

	// One track per input, so the grid keeps its columns in step however
	// many row values the layout defines. Two of them are fixed: the row's
	// name and the key it publishes under. A third joins them where a sibling
	// list offers each row a stat to hang off.
	listEl.style.setProperty(
		'--sheetsmith-list-fields',
		String(names.length + 2 + (statsField === undefined ? 0 : 1)),
	);

	// A long list must not bury the sections under it: eighteen skills put
	// eight hundred pixels between this field and the next one, and the add
	// control at the bottom of it is below all of them. The header rides
	// inside the same scroller so the two keep identical widths — a
	// scrollbar on the rows alone would pull them out of line. The cap itself
	// is a measured distance in `styles/editor.css`, floored by one whole entry.
	const scroller = listEl.createDiv('sheetsmith-list-scroll');

	if (rows.length === 0) {
		scroller.createDiv('sheetsmith-entry-empty', (el) =>
			el.setText('No rows yet.'),
		);
	} else {
		const columns = scroller.createDiv('sheetsmith-entry-columns');
		columns.createSpan({ text: 'Row name' });
		if (statsField !== undefined) columns.createSpan({ text: 'Stat' });
		columns.createSpan({ text: 'Publishes as' });
		// No heading text of its own: `checkField` draws the flag's name beside
		// every box it makes, so a heading above the column would repeat it.
		// The track still has to exist, so the header's columns stay in step
		// with the row beneath it (`addControlSpacers`'s own reasoning).
		if (rowFlag !== undefined) columns.createSpan();
		for (const name of names) {
			const heading = columns.createDiv('sheetsmith-list-heading');
			// The heading is an input, because renaming a value name is the
			// only way to fix a typo in one without retyping every row.
			const input = heading.createEl('input', {
				type: 'text',
				attr: { 'aria-label': `Row value name "${name}"` },
			});
			input.value = name;
			input.dataset.sheetsmithFocus = `${prefix}-value-${name}`;
			// Validated as it renders, against whatever the file already
			// holds — the same rule the `change` listener runs, not a second
			// copy of it.
			fieldError(input, isName(name) ? null : `${ROW_VALUE_NAME_REASON}.`);
			input.addEventListener('change', () => {
				const next = input.value.trim();
				// Rejection puts the stored name back. Leaving the typed text
				// in a field whose value was refused makes the field lie about
				// what the file holds the moment focus moves on.
				if (!isName(next)) {
					input.value = name;
					fieldError(
						input,
						`${ROW_VALUE_NAME_REASON} — so it was left as "${name}".`,
					);
					return;
				}
				if (next !== name && names.includes(next)) {
					input.value = name;
					fieldError(
						input,
						`"${next}" is already a row value, so this one was left as "${name}".`,
					);
					return;
				}
				fieldError(input, null);
				if (next === name) return;
				for (const row of rows) {
					// Own-property, not `in`: values comes out of the layout file
					// as an ordinary object, so `in` would report a row value
					// named for anything on Object.prototype as present on every
					// row.
					if (
						!row.values ||
						!Object.hasOwn(row.values, name)
					) {
						continue;
					}
					// Rebuild rather than assign and delete, so the columns
					// keep the order they were in.
					row.values = Object.fromEntries(
						Object.entries(row.values).map(([had, value]) => [
							had === name ? next : had,
							value,
						]),
					);
				}
				context.persist();
				context.redraw();
			});

			const remove = heading.createEl('button', {
				cls: 'clickable-icon',
				attr: { 'aria-label': `Remove row value "${name}"` },
			});
			setIcon(remove, 'trash');
			remove.dataset.sheetsmithFocus = `${prefix}-value-${name}-remove`;
			remove.addEventListener('click', () => {
				const drop = () => {
					for (const row of rows) {
						if (!row.values) continue;
						delete row.values[name];
						// An empty map is not a row value the layout defines.
						if (Object.keys(row.values).length === 0) delete row.values;
					}
					context.persist();
					context.redraw();
				};
				// One click here deletes an expression from every row at once,
				// so it asks — but only when there is something to lose. A name
				// nobody has filled in yet is just a column, and confirming its
				// removal would be a dialogue about nothing.
				const written = rows.filter(
					(row) => (row.values?.[name] ?? '') !== '',
				).length;
				if (written === 0) {
					drop();
					return;
				}
				context.confirm(
					`Remove the row value "${name}"? ${written} ${written === 1 ? 'row has' : 'rows have'} an expression for it, and removing it deletes ${written === 1 ? 'that expression' : 'those expressions'}. Any column formula reading "${name}" will stop resolving.`,
					'Remove row value',
					drop,
				);
			});
		}
		addControlSpacers(columns);
	}

	/*
	 * The row label rule's reason alone, taking the candidate rather than
	 * reading the input, so the same check runs against typed text in the
	 * `change` listener below and against the row's own stored label at
	 * render. No trailing period: both callers compose their own ending, one
	 * a bare sentence and the other a revert clause.
	 */
	const rowLabelReason = (value: string, index: number): string | null => {
		if (value === '') return 'A row name is required';
		if (rows.some((other, i) => i !== index && other.label === value)) {
			return `"${value}" is already used by another row`;
		}
		return null;
	};

	rows.forEach((row, index) => {
		const element = scroller.createDiv('sheetsmith-entry-row');

		const label = listField(element, 'Row name').createEl('input', {
			type: 'text',
			attr: { placeholder: 'Row name', 'aria-label': 'Row name' },
		});
		label.value = row.label ?? '';
		label.dataset.sheetsmithFocus = `${prefix}-row-${index}-label`;
		// Validated as it renders, against whatever the layout already holds.
		fieldError(label, reasonMessage(rowLabelReason(row.label, index)));
		label.addEventListener('change', () => {
			const next = label.value.trim();
			const reason = rowLabelReason(next, index);
			if (reason !== null) {
				label.value = row.label;
				// "it" for a blank name, "this one" for a duplicate: the
				// duplicate reason has already named another row immediately
				// before the revert clause, and "it" there would read as if
				// that other row's name was the one reverted.
				const subject = next === '' ? 'it' : 'this one';
				fieldError(label, `${reason}, so ${subject} was left as "${row.label}".`);
				return;
			}
			fieldError(label, null);
			// Renaming a row does not move character data: the note keeps its
			// old row under the old name, exactly as a renamed entry key
			// does (SPEC §10).
			row.label = next;
			context.persist();
			context.redraw();
		});

		if (statsField !== undefined) {
			renderStatCell(
				element,
				row,
				statChoices,
				`${prefix}-row-${index}`,
				context,
			);
		}

		// One word set across the heading, the placeholder and the announced
		// name, as the row name field beside it already has: a control whose
		// accessible name says a word that is nowhere on screen leaves voice
		// control nothing to match (UI.md §6).
		const publishes = listField(element, 'Publishes as');
		const key = publishes.createEl('input', {
			type: 'text',
			attr: {
				placeholder: 'Publishes as',
				'aria-label': `${row.label} publishes as`,
			},
		});
		key.value = row.key ?? '';
		key.dataset.sheetsmithFocus = `${prefix}-row-${index}-key`;
		/*
		 * The row key rule's reason alone. Empty is the ordinary state — a row
		 * with no key publishes nothing — so it is valid rather than an
		 * error, both here and in the `change` listener below.
		 */
		const rowKeyReason = (value: string): string | null => {
			if (value === '') return null;
			if (!isName(value)) {
				return 'A row key is a name a formula reads — letters, digits and underscores, not starting with a digit';
			}
			const taken = rows.find((other, i) => i !== index && other.key === value);
			if (taken !== undefined) {
				return `"${value}" is already the key of the row "${taken.label}"`;
			}
			return null;
		};
		// Validated as it renders, against whatever the layout already holds.
		fieldError(key, reasonMessage(rowKeyReason(row.key ?? '')));
		key.addEventListener('change', () => {
			const next = key.value.trim();
			// Empty is the ordinary state: a row with no key publishes nothing.
			if (next === '') {
				delete row.key;
				fieldError(key, null);
				context.persist();
				return;
			}
			// Rejection puts the stored key back, on the same rule the row value
			// names follow: a field holding text the file does not have lies
			// about the layout the moment focus moves on. Most rows have no key
			// at all, so what it went back to has to be sayable either way.
			const kept = row.key === undefined ? 'left empty' : `left as "${row.key}"`;
			const reason = rowKeyReason(next);
			if (reason !== null) {
				key.value = row.key ?? '';
				// "it" for a key that is not a name, "this one" for a
				// duplicate: the duplicate reason has already named another
				// row immediately before the revert clause, and "it" there
				// would read as if that other row's key was the one reverted
				// (the row value name field above makes the same distinction,
				// and the entries editor's primary field makes it too).
				const subject = isName(next) ? 'this one' : 'it';
				fieldError(key, `${reason}, so ${subject} was ${kept}.`);
				return;
			}
			fieldError(key, null);
			row.key = next;
			context.persist();
			// The composed name below is what changed; redraw so it says the
			// name the file now holds, as renaming the row beside it does.
			context.redraw();
		});

		// What the key actually publishes as, spelled out rather than left to
		// the reader to assemble from the footnote's pattern — and copyable,
		// because this is the string that gets retyped into the formula that
		// reads this row.
		//
		// Only where it composes to a name a formula can read. The handler
		// above refuses anything else, so this is about a key that arrived
		// from the file: `skills.passive perception` in copyable code type
		// says "paste me into a formula" about a string that cannot be one,
		// beside a card rendering the refusal.
		if (row.key !== undefined && isName(row.key)) {
			copyableName(publishes, `${componentId}.${row.key}`);
		}

		// `checkField` is the sole checkbox factory (PATTERNS §1, `styles.test.ts`'s
		// own guard for it) — a Roster's `dividerAfter` wears the same forced-colors
		// mark as any other flag rather than a lookalike this list draws itself.
		if (rowFlag !== undefined) {
			checkField(element, rowFlag.label, row, rowFlag.key, context);
		}

		for (const name of names) {
			const input = listField(element, name).createEl('input', {
				type: 'text',
				attr: {
					placeholder: 'Expression',
					'aria-label': `${row.label} ${name}`,
				},
			});
			input.value = row.values?.[name] ?? '';
			input.dataset.sheetsmithFocus = `${prefix}-row-${index}-${name}`;
			// A row value is evaluated against the sheet, not against the row it
			// is written into — it is what *makes* the row's names — so it takes
			// the sheet vocabulary and no owner.
			context.suggestNames?.(input);
			// Checked as it renders and again on the commit, on the same terms
			// as every other expression in the pane: an empty cell is the
			// ordinary state, and a broken one is stored and reported rather
			// than refused.
			fieldError(input, formulaProblem(row.values?.[name]));
			input.addEventListener('change', () => {
				const values = row.values ?? {};
				values[name] = input.value.trim();
				row.values = values;
				fieldError(input, formulaProblem(values[name]));
				context.persist();
			});
		}

		addControls(
			element,
			rows,
			index,
			`${prefix}-row-${row.label}`,
			row.label,
			context,
			() => {
				const written = Object.values(row.values ?? {}).filter(
					(value) => value.trim() !== '',
				).length;
				if (written === 0) return null;
				return `Remove the row "${row.label}"? It carries ${written} ${written === 1 ? 'expression' : 'expressions'}, and character notes keep their "${row.label}" data either way.`;
			},
		);
		itemDetailLine(
			scroller,
			row,
			record.groups,
			detail,
			row.label,
			`${prefix}-row-${index}-groups`,
			context,
		);
	});

	const footer = listEl.createDiv('sheetsmith-entry-footer');
	const add = footer.createEl('button', { cls: 'mod-cta', text: 'Add row' });
	add.addEventListener('click', () => {
		const taken = new Set(rows.map((row) => row.label));
		let label = 'New row';
		let counter = 2;
		while (taken.has(label)) label = `New row ${counter++}`;
		// The obvious next action is typing the name; put focus there.
		context.focusAfterRedraw(`${prefix}-row-${rows.length}-label`);
		// A new row starts with the same value names as its siblings, so the
		// column formulas that read them keep working down the whole list.
		const values: Record<string, string> = {};
		for (const name of names) values[name] = '';
		rows.push(names.length > 0 ? { label, values } : { label });
		context.persist();
		context.redraw();
	});

	const addValue = footer.createEl('button', { text: 'Add row value' });
	// The most conceptual control here, and the one that changes every row at
	// once. Adding a row is the common path and reads for itself; this needs
	// its one line of why, or it is a button nobody has a reason to press.
	listEl.createDiv('sheetsmith-entry-footnote', (el) =>
		el.setText(ROW_VALUE_NOTE),
	);
	// Beside the row-value note, under the buttons: a note about every row
	// drawn under the last one read as that row's.
	if (members !== undefined) memberGroupsNote(listEl, members);
	if (detail.short === true) shortLabelNote(listEl, 'row', detail.shortAlso);
	addValue.addEventListener('click', () => {
		let name = 'ability';
		let counter = 2;
		while (names.includes(name)) name = `ability_${counter++}`;
		for (const row of rows) row.values = { ...(row.values ?? {}), [name]: '' };
		context.focusAfterRedraw(`${prefix}-value-${name}`);
		context.persist();
		context.redraw();
	});
}

interface ColumnEntry extends Record<string, unknown> {
	key: string;
	name?: string;
	hideHeading?: boolean;
	type?: string;
	formula?: string;
	min?: number;
	max?: number;
	maxSource?: string;
	placement?: string;
	visibleWhen?: string | boolean;
	levels?: string[];
	input?: string;
	signed?: boolean;
	secondary?: boolean;
	total?: boolean;
	publish?: boolean;
}

/**
 * The note under a rows list's **Add row value**. Exported for the same check
 * as `modifierFootnote` below, which it sits beside.
 */
export const ROW_VALUE_NOTE =
	'A row value is an expression each row defines for itself, so one column formula can serve every row, such as "ability" read as abilities.DEX on one row and abilities.WIS on the next.';

/**
 * The note under a columns list holding a modifier column, in the list's own
 * words for an entry and its holder. A function so the help-text vocabulary
 * check (`components/config-help.test.ts`) reads the sentence an author reads.
 */
export function modifierFootnote(cell: string, holder: string, count: number): string {
	return `A modifier ${cell} holds every modifier its ${holder} applies, separated by a semicolon: each is either one this layout names or one typed on the ${holder}. This layout names ${count} of them, in its own settings, which the top row of the tree opens.`;
}

/**
 * What each column type is called in the editor, against the id stored in the
 * file. The ids are the data model and read like it — "select" as an option
 * inside a select says nothing, and "toggle" beside "level" hides that a
 * one-level column is exactly a toggle.
 *
 * A `Record` over the type rather than a list of its own, so a column type added
 * to the shared vocabulary does not compile until it has a word here. The order
 * comes from there too, because which type is first decides which one is left
 * out of the file.
 */
const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
	text: 'Text',
	number: 'Number',
	level: 'Level',
	toggle: TEXT.yesOrNo,
	computed: 'Computed',
	modifier: 'Modifier',
};

const LEVEL_INPUTS: readonly { id: string; label: string }[] = [
	{ id: 'cycle', label: 'Cycle on click' },
	{ id: 'select', label: 'Dropdown' },
];

/**
 * A control on the detail line, with a label above it. The grid above has a
 * header row to name its columns; this line has none, so a placeholder is the
 * only label a control would get — and a placeholder disappears at the first
 * keystroke, exactly when the label is still wanted.
 */
export function labelled(detail: HTMLElement, text: string): HTMLElement {
	const field = detail.createDiv('sheetsmith-detail-field');
	field.createSpan({ cls: 'sheetsmith-position-label', text });
	return field;
}

/**
 * An opt-in flag on a column's detail line. The label is the whole control: a
 * checkbox that names itself needs no word above it repeating the point at
 * twice the width.
 *
 * A fourth copy of this pattern is what earned it a function (PATTERNS §1);
 * every one of them writes its "on" value or deletes the key, so a column
 * carrying its default reads as a column that never set it.
 */
export function checkField(
	detail: HTMLElement,
	text: string,
	target: Record<string, unknown>,
	key: string,
	context: ListContext,
	/**
	 * For the flag whose value changes which controls the other entries in the
	 * list may show: a focus token so the hand keeps its place across the
	 * rebuild, and the rebuild itself. Left off by a flag that affects only
	 * the entry carrying it, which is most of them.
	 */
	rebuild?: {
		token: string;
		/** The entries that give the flag up when this one takes it, in the same write. */
		clears?: readonly Record<string, unknown>[];
		/** What the flag does, for one whose label cannot say it: the box's title. */
		title?: string;
	},
	/**
	 * What a ticked box writes, for a flag whose "on" is a string id rather than
	 * `true` — a field's `placement`. Anything else the key holds reads as
	 * unticked and survives untouched until the box is pressed.
	 */
	on: unknown = true,
	/**
	 * For a flag whose default is on — a row's **Same groups as the table** —
	 * the other way round: ticked deletes the key and unticked writes `false`,
	 * so a row carrying the default reads as a row that never set it
	 * (`docs/features/table-row-modifier-target.md` D12).
	 */
	defaultOn = false,
): void {
	const label = detail.createEl('label', { cls: 'sheetsmith-entry-check' });
	const input = label.createEl('input', { type: 'checkbox' });
	input.checked = defaultOn ? target[key] !== false : target[key] === on;
	if (rebuild) input.dataset.sheetsmithFocus = rebuild.token;
	if (rebuild?.title !== undefined) {
		// On the label for a pointer over its words, and on the box as its description.
		label.title = rebuild.title;
		input.title = rebuild.title;
	}
	label.createSpan({ text });
	input.addEventListener('change', () => {
		if (defaultOn) {
			if (input.checked) delete target[key];
			else target[key] = false;
		} else if (input.checked) {
			for (const other of rebuild?.clears ?? []) delete other[key];
			target[key] = on;
		} else delete target[key];
		context.persist();
		if (!rebuild) return;
		context.focusAfterRedraw(rebuild.token);
		context.redraw();
	});
}

/**
 * What a `rows` or `entries` field needs to draw each row's or entry's own
 * modifier groups (`docs/features/table-row-modifier-target.md` D12): the
 * field's own words, and the layout's declared groups.
 */
export interface MemberGroupsLine {
	spec: MemberGroupsSpec;
	declared: readonly ModifierGroup[];
}

/**
 * The list's help text for its rows' or entries' own groups, once under the
 * list and its buttons: what a row's own groups do and, where there is a
 * default, what the toggle does (the spec's config-field table). Once rather
 * than per row, so an eighteen-row list does not repeat two sentences eighteen
 * times; below the footer, beside the row-value note, so it reads as the
 * list's and not as the last row's. The words are about rows in general for
 * the same reason.
 */
function memberGroupsNote(listEl: HTMLElement, members: MemberGroupsLine): void {
	if (members.declared.length === 0) return;
	const said = [members.spec.description, members.spec.inherit?.description].filter(
		(line): line is string => line !== undefined,
	);
	listEl.createDiv('sheetsmith-entry-footnote', (el) => el.setText(said.join(' ')));
}

/**
 * What a row's or entry's detail line holds besides the list's own columns,
 * as the field declares it: its own modifier groups (D12), and a **Short**
 * label where its items are published names
 * (`docs/features/published-name-labels.md`). Both absent draws no line.
 */
export interface ItemDetail {
	members?: MemberGroupsLine;
	/** The field's `shortLabel`: each item takes a **Short** input, stored under `short`. */
	short?: boolean;
	/** The field's own sentence after the **Short** footnote, where it declares one. */
	shortAlso?: string;
}

/**
 * The detail line under one row or entry: its **Short** label first, where the
 * field declares one, then the groups it is in. Drawn only where it holds one of
 * them, so a list declaring neither draws exactly as it did.
 */
function itemDetailLine(
	parent: HTMLElement,
	entry: Record<string, unknown>,
	defaults: unknown,
	detail: ItemDetail,
	name: string,
	token: string,
	context: ListContext,
): void {
	const { members } = detail;
	const own = ownGroups(entry.groups);
	const groups = members !== undefined && (members.declared.length > 0 || own.length > 0);
	if (detail.short !== true && !groups) return;
	const line = parent.createDiv('sheetsmith-entry-detail');
	if (detail.short === true) shortLabelField(line, entry, name, `${token}-short`, context);
	if (members !== undefined && groups) memberGroupsLine(line, entry, defaults, members, name, token, context);
}

/**
 * One item's **Short** label: what a tight surface calls it, as typed. Blank is
 * absent, so the commit removes the key rather than storing spaces. Its name
 * holds the visible word and the item's, since the line has no header and a
 * row of these reads alike to a screen reader (`docs/UI.md` §6).
 */
function shortLabelField(
	line: HTMLElement,
	entry: Record<string, unknown>,
	name: string,
	token: string,
	context: ListContext,
): void {
	const field = labelled(line, 'Short');
	field.addClass('sheetsmith-detail-field-short');
	const input = field.createEl('input', {
		type: 'text',
		attr: { 'aria-label': `Short label for ${name}` },
	});
	input.value = typeof entry.short === 'string' ? entry.short : '';
	input.dataset.sheetsmithFocus = token;
	input.addEventListener('change', () => {
		const before = typeof entry.short === 'string' ? entry.short : '';
		setOptional(entry, 'short', input.value);
		const after = typeof entry.short === 'string' ? entry.short : '';
		input.value = after;
		if (after !== before) context.persist();
	});
}

/**
 * The list's one footnote for its items' **Short** labels, under the list and
 * its buttons, on `memberGroupsNote`'s argument: once, not on every row.
 */
function shortLabelNote(listEl: HTMLElement, noun: 'row' | 'entry', also?: string): void {
	const said = `Short is what tight spaces call each ${noun}, such as STR for Strength. Empty uses the full name. Formulas and notes never read it.`;
	listEl.createDiv('sheetsmith-entry-footnote', (el) => el.setText(also === undefined ? said : `${said} ${also}`));
}

/**
 * The groups one row or entry is in, on its detail line: the shared chips, the
 * inherited ones drawn faint beside its own, and **Same groups as the table**
 * where the component has a default to leave.
 *
 * **Drawn only once the layout declares a group, or the entry already names
 * one**, so a layout with none draws every list exactly as it did. Choosing a
 * group writes `groups`; removing the last removes the key; turning the toggle
 * off writes `inheritGroups: false` and hides the inherited chips, and turning
 * it on removes the key.
 */
function memberGroupsLine(
	detail: HTMLElement,
	entry: Record<string, unknown>,
	defaults: unknown,
	members: MemberGroupsLine,
	name: string,
	token: string,
	context: ListContext,
): void {
	const own = ownGroups(entry.groups);
	detail.addClass('sheetsmith-member-groups');
	const field = labelled(detail, TEXT.modifierGroups);
	field.addClass('sheetsmith-detail-field-wide');
	field.dataset.sheetsmithFocus = token;
	const { inherit } = members.spec;
	const leaves = entry.inheritGroups === false;
	const defaultGroups = ownGroups(defaults);
	renderGroupChips(field, {
		chosen: own,
		declared: members.declared,
		inherited: inherit !== undefined && !leaves ? defaultGroups : [],
		...(inherit === undefined ? {} : { inheritedFrom: inherit.from }),
		addLabel: `Add a group to ${name}`,
		icon: setIcon,
		onChange: (next) => {
			if (next.length === 0) delete entry.groups;
			else entry.groups = [...next];
			context.persist();
			context.redraw();
		},
	});
	if (inherit === undefined) return;
	checkField(detail, inherit.label, entry, 'inheritGroups', context, { token: `${token}-inherit` }, true, true);
	/*
	 * **A row leaving a default there is none of** is said, not refused
	 * (`docs/features/table-row-modifier-target.md` D4): harmless, and the
	 * author is told the key does nothing until the component sets row groups.
	 */
	if (leaves && defaultGroups.length === 0) {
		detail.createDiv({
			cls: 'sheetsmith-field-problem sheetsmith-detail-legend',
			text: `${capitalised(inherit.from)} sets no row groups, so this row has nothing to leave.`,
		});
	}
}

/** A phrase with its first letter raised, for one that opens a sentence. */
function capitalised(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Optional string config: an empty field means the key is absent. */
export function setOptional(
	target: Record<string, unknown>,
	key: string,
	raw: string,
): void {
	const value = raw.trim();
	if (value === '') delete target[key];
	else target[key] = value;
}

/**
 * **Filled from**: which of the kind's fields fills this one when a player picks
 * an entry, with a real entry under it showing what its value becomes
 * (`docs/features/compendium.md`, **Q3**).
 *
 * Not drawn on a type that holds no value of its own, whose `from` is kept for
 * when it does again. Its description is its title, since a detail line holds one
 * label and no sentence.
 */
function drawFilledFrom(
	detail: HTMLElement,
	column: ColumnEntry,
	picking: PickingList,
	token: string,
	context: ListContext,
): void {
	const field = column as PickedField;
	if (!takesEntryValue(field) || (!picking.chosen && field.from === undefined)) return;
	const holder = labelled(detail, 'Filled from');
	const select = holder.createEl('select', {
		attr: {
			'aria-label': `${column.key} filled from`,
			title: 'The compendium field that fills this one when a player picks an entry. Leave this blank and it starts empty.',
		},
	});
	select.dataset.sheetsmithFocus = `${token}-from`;
	const refresh = drawSelectFace(select);
	const example = holder.createDiv('sheetsmith-entry-footnote');
	picking.follow(select, ({ kind, entries }) => {
		fillMenu(
			select,
			(kind?.fields ?? []).map(({ id, name }) => ({ value: id, text: name })),
			field.from ?? '',
			kind !== undefined,
		);
		refresh();
		showFieldError(select, kind == null ? null : missingField(kind, field), context.errors);
		const said = exampleOf(entries, field);
		example.setText(said ?? '');
		example.hidden = said === null;
		holder.toggleClass(
			'sheetsmith-detail-field-wide',
			said !== null || select.classList.contains('sheetsmith-input-invalid'),
		);
	});
	select.addEventListener('change', () => {
		if (select.value === '') delete column.from;
		else column.from = select.value;
		context.persist();
		context.focusAfterRedraw(`${token}-from`);
		context.redraw();
	});
}

/** The column list of a table: what each cell holds, and how it is computed. */
export function renderColumnsEditor(
	listEl: HTMLElement,
	record: Record<string, unknown>,
	key: string,
	prefix: string,
	context: ListContext,
	/**
	 * How many usable modifiers this layout declares, for the note under the
	 * list — and for the error where there are none.
	 *
	 * **A count rather than the names, and the names are what it used to be.** The
	 * note enumerated all of them inline, which grew with the layout and restated
	 * the Modifiers list one panel away — `docs/UI.md` §9's two answers to one
	 * question, and the uncapped list the bonus types field had already been
	 * corrected for. What this surface can say that the two sentences cannot is
	 * whether the picker will have anything in it, which is a number.
	 *
	 * A parameter rather than a member of `ListContext`, because it belongs to
	 * one of the three lists this module draws and the other two have no use for
	 * it — the same reason `entryColumns` arrives as an argument rather than
	 * being known here (PATTERNS §1).
	 */
	modifierCount = 0,
	/**
	 * What this field's own component offers, where it holds fewer than every
	 * column type or refuses a flag this form would otherwise show.
	 *
	 * A parameter rather than a member of `ListContext`, on `modifierCount`'s own
	 * argument: it belongs to one of the four lists this module draws and the
	 * other three have no use for it.
	 */
	offers?: ColumnOptionsSpec,
	/**
	 * Where this column's own key addresses a character's stored data, where
	 * it does at all — declared by the component, since the fence shape is
	 * its own fact and not this module's (`types.ts`, `EntryAddress`).
	 * Absent for Table's and Roster's own `columns`, whose key is a
	 * markdown-table header rather than a fence entry.
	 */
	address?: EntryAddress,
	/**
	 * How this list's entries are filled from the layout's compendium, where the
	 * field declares it may be (`types.ts`, `compendium`) and the layout or the
	 * component names one.
	 */
	picking?: PickingList,
): void {
	if (!Array.isArray(record[key])) record[key] = [];
	const columns = record[key] as ColumnEntry[];
	/**
	 * Whose rows a computed cell here is evaluated against, taken from the config
	 * rather than from the focus prefix that happens to hold the same string
	 * today — `renderRowsEditor`'s own reading of the same fact.
	 */
	const ownerId = typeof record.id === 'string' ? record.id : '';
	/**
	 * The types this list offers, filtered against the vocabulary so a layout
	 * or a component naming a type that does not exist cannot empty the select.
	 */
	const offered = ((): readonly string[] => {
		const named = (offers?.types ?? []).filter((id) =>
			COLUMN_TYPES.some((known) => known === id),
		);
		return named.length === 0 ? COLUMN_TYPES : named;
	})();
	/**
	 * What an unset or unrecognised stored type is on screen. A new column is
	 * created as the first *offered* type instead (the Add handler), which is
	 * the same answer for Table and Roster and not for a Record set.
	 *
	 * The *shared* default where this list offers it, so an untyped column is
	 * what `read` takes it for; the first offered type otherwise — which is what
	 * keeps `DEFAULT_COLUMN_TYPE` meaning one thing rather than one thing per
	 * component (`types.ts`, `columnOptions`).
	 */
	const fallback = fallbackColumnType(offers?.types);
	/**
	 * What this list's own entries are called, and what holds one.
	 *
	 * Table's words by default, so nothing about this module knows which
	 * component it is drawing — the field says what its entries are called, the
	 * way it already says which types they may hold.
	 */
	const unit = entryUnit(offers);
	const holder = offers?.holder ?? 'row';
	const cell = offers?.cell ?? 'cell';
	/** The same word leading a sentence, since an accessible name is UI copy. */
	const Unit = unit.charAt(0).toUpperCase() + unit.slice(1);
	const heading = offers?.heading ?? 'Heading';
	// Three tracks, fixed by the column form itself: key, heading, and what
	// the column holds. The count lives in the stylesheet with them.
	listEl.addClass('sheetsmith-list');
	/** Bound once: every inline error here outlives a rebuild of the pane. */
	const fieldError = (input: HTMLInputElement, message: string | null) =>
		showFieldError(input, message, context.errors);
	listEl.addClass('sheetsmith-list-columns');

	const scroller = listEl.createDiv('sheetsmith-list-scroll');
	/** The column publishing per row, if one has taken it. */
	const publisher = columns.find((column) => column.publish === true);

	if (columns.length === 0) {
		scroller.createDiv('sheetsmith-entry-empty', (el) =>
			el.setText(`No ${unit}s yet.`),
		);
	} else {
		const headings = scroller.createDiv('sheetsmith-entry-columns');
		headings.createSpan({ text: 'Key' });
		headings.createSpan({ text: heading });
		headings.createSpan({ text: 'Holds' });
		addControlSpacers(headings);
	}

	/*
	 * The column key rule's reason alone, checked case-insensitively against
	 * every other column: run against typed text below, and against the
	 * column's own stored key at render.
	 */
	const columnKeyReason = (value: string, index: number): string | null => {
		if (value === '') return 'A key is required';
		if (
			columns.some(
				(other, i) => i !== index && other.key?.toLowerCase() === value.toLowerCase(),
			)
		) {
			return `"${value}" is already used by another column`;
		}
		// Only where this column's key addresses a fence entry — Record set's
		// own `fields`. Table's and Roster's columns are markdown-table
		// headers, whose rule is the pipe and is checked by the component.
		const stored = address === undefined ? null : fencedKeyProblem(value);
		if (stored !== null) return `A key ${stored}`;
		return null;
	};

	/**
	 * Whether this list's entries may carry a condition, which only a component
	 * drawing each entry per holder can honour (`types.ts`, `visibleWhen`).
	 */
	const conditioned = offers?.visibleWhen === true;

	/** Whether this list's entries may be filled from a compendium (`types.ts`). */
	const picks = offers?.compendium === true;
	// The controls that fill a field make its entry taller, so the list's cap is.
	listEl.toggleClass('sheetsmith-list-picking', picks && picking?.chosen === true);

	/** Whether the sheet has a value by a field's name, which its modifiers would follow. */
	const answers = (key: string): boolean => context.sheetAnswers?.(key) === true;

	/** Write a change to a field no question was asked about, or just write it. */
	const commitField = (was: ListField, now: FieldChange['now']): void => {
		if (address?.fence !== 'record' || context.persistFieldChange === undefined || was.whileOn) {
			context.persist();
			return;
		}
		context.persistFieldChange({ list: ownerId, was, now });
	};

	/** A column as the notice after a change describes it. */
	const fieldAs = (column: ColumnEntry, type: string): ListField => ({
		key: column.key,
		type,
		...((column.formula ?? '').trim() === '' ? {} : { formula: column.formula }),
		whileOn: isSwitch(column),
	});

	/** Whether picked records read this column to know their modifiers are on. */
	const isSwitch = (column: ColumnEntry): boolean => picks && column.whileOn === true;

	/** Ask before a change to the switch, saying what it does to records already picked. */
	const askSwitch = (change: SwitchChange, then: () => void): void => {
		const { message, cta } = switchQuestion(change, answers(change.key));
		context.confirm(message, cta, then);
	};

	/** A level list as it stands, copied so a later edit cannot reach it. */
	const levelList = (column: ColumnEntry): LevelList => levelListOf(column);

	/** The label heading this component's section in a note, which the pane counts by. */
	const sectionLabel = typeof record.label === 'string' ? record.label : '';

	/**
	 * Write a commit to a level list, and tell the author what it moved: the
	 * conditions and resets on this list reading it, and the notes storing it,
	 * since a level is read by its position (`editor/level-reorder.ts`). After
	 * the fact, as the editor's other reports are; nothing rewrites either.
	 *
	 * The readers are taken now, at the commit, and closed over, so the
	 * sentence the pane raises once its count resolves describes the list the
	 * author committed rather than whatever the form holds by then.
	 */
	const commitLevels = (column: ColumnEntry, before: LevelList): void => {
		const key = column.key;
		const after = levelList(column);
		// What reads the list is `level-reorder.ts`'s answer, the one the JSON
		// view's Apply asks too, never this field's own.
		const { readers, resets } = levelListReaders(record, columns, key, conditioned);
		const sentence = (notes: number): string | null =>
			levelReorderNotice(
				key,
				before,
				after,
				readers,
				resets,
				{ label: sectionLabel, notes },
			);
		if (context.persistReorder !== undefined) {
			context.persistReorder(sectionLabel, sentence);
			return;
		}
		context.persist();
		const said = sentence(0);
		if (said !== null) new Notice(said);
	};

	columns.forEach((column, index) => {
		// A column is two lines — its row, and the options belonging to it —
		// and with every line equally spaced nothing said which pairs went
		// together. One surface per column; common region beats proximity,
		// and it costs a wrapper.
		const entry = scroller.createDiv('sheetsmith-list-entry');
		const element = entry.createDiv('sheetsmith-entry-row');

		const keyInput = listField(element, 'Key').createEl('input', {
			type: 'text',
			attr: { placeholder: 'Key', 'aria-label': `${Unit} key` },
		});
		keyInput.value = column.key ?? '';
		keyInput.dataset.sheetsmithFocus = `${prefix}-col-${index}-key`;
		// Validated as it renders, against whatever the layout already holds.
		fieldError(keyInput, reasonMessage(columnKeyReason(column.key ?? '', index)));
		keyInput.addEventListener('change', () => {
			const next = keyInput.value.trim();
			const reason = columnKeyReason(next, index);
			if (reason !== null) {
				keyInput.value = column.key;
				// "it" for an empty key, "this one" for a duplicate: the
				// duplicate reason has already named another column
				// immediately before the revert clause, and "it" there would
				// read as if that other column's key was the one reverted.
				const subject = next === '' ? 'it' : 'this one';
				fieldError(keyInput, `${reason}, so ${subject} was left as "${column.key}".`);
				return;
			}
			const stored = column.key;
			const intent = keyRename(
				address,
				typeof record.label === 'string' ? record.label : '',
				stored,
				next,
				ownerId,
			);
			if (refusedRename(intent, context.renameRefusal, keyInput, stored, fieldError)) return;
			fieldError(keyInput, null);
			const rename = () => {
				column.key = next;
				context.persist(intent);
				context.redraw();
			};
			// The name is carried into every modifier that reads it, unless none could.
			if (!isSwitch(column) || next === stored || readableName(next)) {
				rename();
				return;
			}
			// Back before the question opens, so **Cancel** has nothing to undo.
			keyInput.value = stored;
			askSwitch({ kind: 'rename', key: stored, to: next }, rename);
		});

		const nameInput = listField(element, heading).createEl('input', {
			type: 'text',
			attr: {
				placeholder: heading,
				'aria-label': `${Unit} ${heading.toLowerCase()}`,
			},
		});
		nameInput.value = column.name ?? '';
		nameInput.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-name`;
		nameInput.addEventListener('change', () => {
			setOptional(column, 'name', nameInput.value);
			context.persist();
		});

		const type = listField(element, 'Holds').createEl('select', {
			attr: { 'aria-label': `What the ${unit} holds` },
		});
		for (const id of offered) {
			type.createEl('option', {
				value: id,
				text: COLUMN_TYPE_LABELS[id as ColumnType],
			});
		}
		const shownType = offered.some((id) => id === column.type)
			? (column.type as string)
			: fallback;
		type.value = shownType;
		type.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-type`;
		type.addEventListener('change', () => {
			const next = type.value;
			const retype = () => {
				// The default is left out of the file, the same rule the select fields
				// in the component form follow — and it is the component's default,
				// not this list's, or a column would be stored as one type and read
				// as another.
				const was = fieldAs(column, shownType);
				if (next === DEFAULT_COLUMN_TYPE) delete column.type;
				else column.type = next;
				commitField(was, { type: next, formula: was.formula !== undefined });
				// The type decides which fields below are worth showing.
				context.flashAfterRedraw?.(`${prefix}-col-${column.key}-detail`);
				context.redraw();
			};
			if (!isSwitch(column) || next === 'toggle' || next === shownType) {
				retype();
				return;
			}
			// Back before the question opens, so **Cancel** has nothing to undo.
			type.value = shownType;
			askSwitch(
				{ kind: 'type', key: column.key, to: next as ColumnType, formula: (column.formula ?? '').trim() !== '' },
				retype,
			);
		});
		drawSelectFace(type);

		addControls(
			element,
			columns,
			index,
			`${prefix}-col-${column.key}`,
			column.key,
			context,
			() => {
				// Ahead of what the column itself loses: this reaches the notes.
				if (isSwitch(column)) {
					return switchQuestion({ kind: 'remove', key: column.key }, answers(column.key)).message;
				}
				if ((column.formula ?? '').trim() !== '') {
					return `Remove the column "${column.key}"? Its formula is lost. Character notes keep any "${column.key}" cells they already hold.`;
				}
				if (column.type === 'level' && (column.levels ?? []).length > 0) {
					return `Remove the column "${column.key}"? Its level names are lost. Character notes keep any "${column.key}" cells they already hold.`;
				}
				return null;
			},
			true,
			undefined,
			() => commitField(fieldAs(column, shownType), null),
		);

		/**
		 * What this column holds, with an unset type resolved through this
		 * list's own `fallback` rather than to a literal spelling of the shared
		 * default. The card asks the same question through `typeOf`, and the two
		 * have to agree about what an untyped column is, or the form offers a
		 * control on one set of columns while the component judges another.
		 *
		 * **`fallback` and not `DEFAULT_COLUMN_TYPE`**, which is the same
		 * agreement read through a field that offers fewer types: the select
		 * shows `fallback` for an unset type, so resolving it to the shared
		 * default here would draw **Number** in the select and a *text* column's
		 * detail line under it — the exact disagreement this comment forbids,
		 * one level in. Reachable from a hand-edited layout only: a list writes
		 * its first offered type out. A Record set now offers text, so for it the
		 * select shows **Text** for an untyped field, which is what `read` has
		 * always meant by one (it used to draw **Number** over a field the
		 * component then refused as text, before any record could hold one).
		 */
		const effective = column.type ?? fallback;

		// A line of its own under each column, holding the fields that only
		// make sense for that kind of column and then the ones every column
		// has. One detail element for both, so the two never disagree about
		// which line they belong on.
		const detail = entry.createDiv('sheetsmith-entry-detail');
		// Changing what a column holds rebuilds this line, through a redraw
		// that gives no sign anything happened. Mark it so the cause of the
		// change is visible where the change landed.
		detail.dataset.sheetsmithFlash = `${prefix}-col-${column.key}-detail`;
		if (effective === 'computed') {
			const formula = labelled(detail, 'Formula').createEl('input', {
				type: 'text',
				attr: {
					placeholder: 'Expression',
					'aria-label': `${column.key} formula`,
				},
			});
			formula.value = column.formula ?? '';
			formula.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-formula`;
			// Evaluated once per row, so this component's own keys come before
			// anything on the sheet.
			context.suggestNames?.(formula, ownerId);
			// Checked as it renders, against whatever the layout already holds,
			// like the two fields below it — so a hand-edited layout says what is
			// wrong with an expression rather than looking clean beside a card
			// drawing "?". Nothing is refused: the text is stored either way.
			fieldError(formula, formulaProblem(column.formula));
			formula.addEventListener('change', () => {
				setOptional(column, 'formula', formula.value);
				// The stored value rather than the input's, so the commit and the
				// next render are provably asking about one string.
				fieldError(formula, formulaProblem(column.formula));
				context.persist();
			});

			checkField(detail, 'Signed', column, 'signed', context);
		} else if (effective === 'level') {
			// Assigned by the sample below, and called by the fields above it
			// that change what the sample shows. A level column with a
			// dropdown draws no rings and so has no sample to repaint.
			let drawSample = () => undefined as void;

			// Naming the levels settles how many there are, so the highest
			// level is only asked for while they have no names.
			const names = labelled(detail, 'Level names').createEl('input', {
				type: 'text',
				attr: {
					placeholder: 'From none upward, comma separated',
					'aria-label': `${column.key} level names`,
				},
			});
			names.value = (column.levels ?? []).join(', ');
			names.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-levels`;
			/*
			 * Self-contained: reused verbatim, called here and at render with
			 * no split, because neither message mentions a previous value.
			 * Empty is valid — a level column with no names yet is ordinary.
			 */
			const levelNamesReason = (levels: string[] | undefined): string | null => {
				if (levels === undefined) return null;
				if (levels.length < 2) {
					return 'At least two names, starting with the one for none.';
				}
				if (levels.some((entry) => parseLevel(entry).name === '')) {
					// A mark stands for the level's name; it does not replace it.
					return 'A level needs a name before its colon.';
				}
				return null;
			};
			// Validated as it renders, against whatever the layout already holds.
			fieldError(names, levelNamesReason(column.levels));
			names.addEventListener('change', () => {
				const parsed = names.value
					.split(',')
					.map((name) => name.trim())
					.filter((name) => name !== '');
				const candidate = parsed.length === 0 ? undefined : parsed;
				const reason = levelNamesReason(candidate);
				if (reason !== null) {
					fieldError(names, reason);
					return;
				}
				fieldError(names, null);
				const before = levelList(column);
				if (candidate === undefined) delete column.levels;
				else column.levels = candidate;
				commitLevels(column, before);
				context.redraw();
			});

			if (column.levels === undefined) {
				const holder = detail.createDiv('sheetsmith-position-field');
				holder.createSpan({ cls: 'sheetsmith-position-label', text: 'Levels' });
				const input = holder.createEl('input', { type: 'number' });
				input.value = column.max === undefined ? '' : String(column.max);
				input.setAttribute('aria-label', `${column.key} highest level`);
				input.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-max`;
				/*
				 * Self-contained: reused verbatim, called here and at render
				 * with no split. Bounded above because the sample draws a
				 * ring per level: a mis-typed 1000000 must be a message, not
				 * a hang.
				 */
				const levelsMaxReason = (value: number | undefined): string | null => {
					if (value === undefined) return null;
					if (!Number.isInteger(value) || value < 1 || value > MAX_LEVELS) {
						return `Whole number, 1 to ${MAX_LEVELS}.`;
					}
					return null;
				};
				// Validated as it renders, against whatever the layout already holds.
				fieldError(input, levelsMaxReason(column.max));
				input.addEventListener('change', () => {
					const raw = input.value.trim();
					if (raw === '') {
						fieldError(input, null);
						const before = levelList(column);
						delete column.max;
						// Cleared is a level count too — one — and the sample
						// has to say so rather than keep showing the old ring.
						drawSample();
						commitLevels(column, before);
						return;
					}
					const parsed = Number(raw);
					const reason = levelsMaxReason(parsed);
					if (reason !== null) {
						fieldError(input, reason);
						return;
					}
					fieldError(input, null);
					const before = levelList(column);
					column.max = parsed;
					// A level more or less is a ring more or less. Repainted in
					// place rather than through a redraw, so the count can be
					// typed without the field being pulled out from under it.
					drawSample();
					commitLevels(column, before);
				});
			}

			const inputStyle = labelled(detail, 'Control').createEl('select', {
				attr: { 'aria-label': `${column.key} control` },
			});
			for (const option of LEVEL_INPUTS) {
				inputStyle.createEl('option', { value: option.id, text: option.label });
			}
			inputStyle.value = column.input === 'select' ? 'select' : 'cycle';
			inputStyle.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-input`;
			inputStyle.addEventListener('change', () => {
				if (inputStyle.value === 'cycle') delete column.input;
				else column.input = inputStyle.value;
				context.persist();
				// The sample belongs to the ring, so it comes and goes with it.
				// The redraw takes the focus with it unless it is asked not to,
				// and the control just used is where the author still is.
				context.focusAfterRedraw(`${prefix}-col-${column.key}-input`);
				context.redraw();
			});
			drawSelectFace(inputStyle);

			if (column.input !== 'select') {
				// Every state the column can be in, drawn by the same painter
				// the sheet uses. The names say what the levels are; this says
				// what they look like, which is the half a name cannot carry —
				// and it is how ":" and ":★" explain themselves, at the moment
				// they are typed rather than in a sentence somewhere else.
				const strip = labelled(detail, 'Shows').createDiv(
					'sheetsmith-view sheetsmith-level-sample',
				);
				// A named level's ring is also the control for the one thing a
				// picture can be asked to change: whether it carries a mark at
				// all. The colon is exact and unguessable; a ring that answers
				// a press is neither, and the two write the same string — the
				// field updates as the rings are pressed, so nothing here is a
				// second place the truth is kept.
				if (column.levels === undefined) {
					// A mark lives inside a level's name, so a column with no
					// names has nowhere to keep one.
					strip.setAttribute(
						'title',
						'Name the levels to choose what each ring shows.',
					);
				}
				/**
				 * Marks of the author's own, turned off here. Pressing a ring
				 * off and on again must give back what it had rather than the
				 * initial: the press is a toggle, and a toggle that loses
				 * something on the way through is a trap. An initial needs no
				 * remembering — an unmarked name is where it comes from.
				 */
				const remembered = new Map<number, string>();
				const setLevel = (level: number, entry: string) => {
					const levels = [...(column.levels ?? [])];
					levels[level] = entry;
					column.levels = levels;
					// The field and the picture are two views of one string and
					// must never disagree, least of all while the author is
					// looking at both of them.
					names.value = levels.join(', ');
					fieldError(names, null);
					drawSample();
					context.persist();
				};
				drawSample = () => {
					strip.empty();
					for (let level = 0; level <= levelCount(column); level++) {
						const entry = column.levels?.[level];
						// None is an empty ring by definition, and an unnamed
						// level has nowhere to keep a mark. Neither is a
						// control, so neither pretends to be one — and neither
						// is announced, since the field beside them already
						// says what the levels are.
						if (entry === undefined || level === 0) {
							const ring = strip.createDiv(
								'sheetsmith-level-ring sheetsmith-level-sample-fixed',
							);
							ring.setAttribute('aria-hidden', 'true');
							paintLevelRing(ring, column, level, true);
							continue;
						}
						const { name, glyph } = parseLevel(entry);
						const ring = strip.createEl('button', {
							cls: 'sheetsmith-level-ring',
							type: 'button',
						});
						paintLevelRing(ring, column, level, true);
						const marked = glyph !== '';
						const says = marked
							? `${name} shows ${levelGlyph(column, level)}`
							: `${name} shows nothing`;
						ring.setAttribute('aria-label', says);
						// Two states, so ARIA has a word for it — and the word
						// is about this ring's mark, not about the level a
						// character is on, which is the sheet's business.
						ring.setAttribute('aria-pressed', String(marked));
						ring.setAttribute('title', says);
						ring.addEventListener('click', () => {
							if (marked) {
								if (glyph !== null) remembered.set(level, glyph);
								setLevel(level, `${name}:`);
								return;
							}
							const mark = remembered.get(level) ?? '';
							setLevel(level, mark === '' ? name : `${name}:${mark}`);
						});
					}
				};
				drawSample();
			}
		} else if (effective === 'number') {
			/**
			 * Whether this list offers a maximum each holder sets for itself, and
			 * whether this entry has taken it.
			 *
			 * Opt-in, unlike the flags below: a per-holder maximum is a second
			 * stored number inside one entry, and a component that does not draw a
			 * field for it, restore to it and clamp against it must not offer the
			 * choice (`types.ts`, `holderMax`).
			 */
			const perHolder = offers?.holderMax === true;
			const holderOwnsMax = perHolder && column.maxSource === HOLDER_MAX_SOURCE;
			/*
			 * Self-contained: reused verbatim, called here and at render with
			 * no split. Empty is valid — a bound with nothing typed is the
			 * ordinary, unset state — so only a value that is there and is
			 * not a real number earns the message.
			 */
			const numberBoundReason = (value: unknown): string | null => {
				if (value === undefined) return null;
				const parsed = typeof value === 'number' ? value : Number(value);
				return Number.isFinite(parsed) ? null : 'This field needs a number.';
			};
			for (const bound of ['min', 'max'] as const) {
				// **Maximum** is the entry's own number, so it is offered only while
				// the entry owns one. The declared value survives in the layout
				// untouched, which is what makes switching back restore the reading,
				// and the picker below says so.
				if (bound === 'max' && holderOwnsMax) continue;
				const box = detail.createDiv('sheetsmith-position-field');
				box.createSpan({
					cls: 'sheetsmith-position-label',
					text: bound === 'min' ? 'Minimum' : 'Maximum',
				});
				const input = box.createEl('input', { type: 'number' });
				input.value = column[bound] === undefined ? '' : String(column[bound]);
				input.setAttribute('aria-label', `${column.key} ${bound}`);
				input.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-${bound}`;
				// Validated as it renders, against whatever the layout already holds.
				fieldError(input, numberBoundReason(column[bound]));
				input.addEventListener('change', () => {
					const raw = input.value.trim();
					if (raw === '') {
						fieldError(input, null);
						delete column[bound];
						context.persist();
						return;
					}
					const parsed = Number(raw);
					const reason = numberBoundReason(parsed);
					if (reason !== null) {
						fieldError(input, reason);
						return;
					}
					fieldError(input, null);
					column[bound] = parsed;
					context.persist();
				});
			}

			/*
			 * **Maximum from**, after the ceiling it governs rather than between the
			 * two numbers. Drawn between them it read as qualifying **Minimum**,
			 * which it does not: a floor is the layout's in both modes, and the only
			 * input it withholds is the one directly above it. Where the holder owns
			 * the maximum that input is gone and this is simply last.
			 */
			if (perHolder) {
				const source = labelled(detail, 'Maximum from').createEl('select', {
					attr: { 'aria-label': `${column.key} maximum from` },
				});
				/*
				 * **A `Record` over the shared union rather than a list of pairs**,
				 * which is §1's own instruction: a third source cannot be added to
				 * `column-types.ts` without a word here, and that is a guard nobody
				 * has to remember to run. The *ids* are the vocabulary's and the
				 * *words* are this field's, which is what makes the boundary claim
				 * on `ColumnOptionsSpec` true — a Table would read "The column" and
				 * "Each row" here and persist the same two ids.
				 */
				const words: Record<MaxSource, string> = {
					field: `The ${unit}`,
					record: `Each ${holder}`,
				};
				for (const id of MAX_SOURCES) {
					source.createEl('option', { value: id, text: words[id] });
				}
				source.value = holderOwnsMax ? HOLDER_MAX_SOURCE : DEFAULT_MAX_SOURCE;
				source.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-maxsource`;
				source.addEventListener('change', () => {
					// The effective default is written out as absence, the form's
					// standing rule — and the component reads a missing key as the
					// entry's own maximum, so the two agree.
					if (source.value === DEFAULT_MAX_SOURCE) delete column.maxSource;
					else column.maxSource = source.value;
					context.persist();
					// It decides whether **Maximum** is offered at all, so the redraw
					// takes a field away under the author's hand: flash the line, and
					// keep the hand on the control that did it.
					context.focusAfterRedraw(`${prefix}-col-${column.key}-maxsource`);
					context.flashAfterRedraw?.(`${prefix}-col-${column.key}-detail`);
					context.redraw();
				});
				drawSelectFace(source);
				// **Maximum** is the entry's own number, so it is offered only while
				// the entry owns one. The declared value survives in the layout
				// untouched, which is what makes switching back restore the reading.
			}
		} else if (effective === 'text') {
			checkField(detail, 'Secondary text', column, 'secondary', context);
		}

		// Offered beside the type, and only where there is something to add up:
		// a total is a published name, so it has to come from a column whose
		// cells are numbers before any formula runs.
		if (offers?.total !== false && TOTALLED_TYPES.has(effective)) {
			checkField(detail, 'Show a total', column, 'total', context);
		}

		// Beside the total, and offered on every type but text: a published row
		// answers to one value, and a text cell holding a link is two.
		//
		// And only while it can be taken. One card publishes one column, so
		// once a column has it the others stop offering it, exactly as a total
		// is not offered on a column with nothing to add up. The component
		// refuses a second either way, and refusing it here would mean an
		// error message on a checkbox — a surface this form has never had, and
		// one that lands inside the label, where pressing the message would
		// toggle the box it is complaining about. The footnote appears at the
		// same moment and says only one column can be published, so the
		// control does not vanish unexplained; unticking brings it back
		// everywhere, which is how the publication moves.
		if (
			offers?.publish !== false &&
			PUBLISHABLE_TYPES.has(effective) &&
			(publisher ?? column) === column
		) {
			checkField(detail, 'Publish per row', column, 'publish', context, {
				token: `${prefix}-col-${column.key}-publish`,
			});
		}

		/*
		 * **The two controls a modifier column used to need are gone**, and their
		 * going keeps a rule of its own: **a column's detail line holds one
		 * message line**. **Modifier** and **Bonus type** put seven controls on
		 * it, the line wrapped, and a four-column table overran the columns
		 * list's cap. An amount and a bonus type are the definition's now, so the
		 * line is one line again. The rule is not the cap's answer and the cap
		 * does not relax it: the cap is a measured distance floored by the
		 * tallest entry (`styles/editor.css`, `.sheetsmith-list-scroll`), and a
		 * second wrapping line is one the author scrolls an entry to read
		 * whatever the cap.
		 */

		// Every column has this one — unless the component draws no heading for it
		// to hide, in which case it is a control that does nothing.
		if (offers?.hideHeading !== false) {
			checkField(detail, 'Hide heading', column, 'hideHeading', context);
		}

		/*
		 * **Last on the line, after everything about the value**, because it is
		 * about the entry as a whole: where its holder draws it. Opt-in on
		 * `holderMax`'s precedent — only a component that draws a body has
		 * somewhere to move an entry to — and offered on every type the list
		 * holds. The label is the holder's own word; the id it writes is the
		 * shared vocabulary's, and unticking writes the default as absence.
		 */
		if (offers?.placement === true) {
			checkField(
				detail,
				`Inside the opened ${holder}`,
				column,
				'placement',
				context,
				undefined,
				BODY_PLACEMENT,
			);
		}

		if (picks && picking !== undefined) {
			drawFilledFrom(detail, column, picking, `${prefix}-col-${column.key}`, context);
			// Offered on a toggle, and wherever it is already ticked, so a tick on a
			// field that is one no longer can be taken off.
			if (
				column.whileOn === true ||
				(picking.chosen && fieldType(column as RecordField) === 'toggle')
			) {
				checkField(detail, 'Turns picked modifiers on', column, 'whileOn', context, {
					token: `${prefix}-col-${column.key}-whileon`,
					clears: columns.filter((other) => other !== column),
					title:
						'A picked modifier that says "while on" applies only while this is on. Ticking it here clears it on any other field.',
				});
			}
		}

		/*
		 * **Shown when, last on the line**, after where the entry is drawn, since
		 * both are about the entry as a whole and this one carries an error and a
		 * legend under it. Opt-in on `placement`'s precedent, offered on every type
		 * the list holds (`docs/features/conditional-field-visibility.md`).
		 */
		if (conditioned) {
			const shownWhen = labelled(detail, 'Shown when');
			/*
			 * **A row of its own only while it holds something**, which `refresh`
			 * decides. With a condition, an error or a legend, it is as long as its
			 * author makes it and taller than its neighbours, so inline it clipped
			 * the condition and dropped the fields beside it. Empty, reading
			 * `Always`, it is one short input, and a full row on every field grew
			 * each entry by half again for nothing — so it stays inline and last on
			 * the line. The first commit moves it to its row; the input is the same
			 * element, and a rebuild restores focus to it by its token.
			 */
			const condition = shownWhen.createEl('input', {
				type: 'text',
				attr: {
					placeholder: 'Always',
					'aria-label': `${column.key} shown when`,
				},
			});
			condition.value =
				column.visibleWhen === undefined ? '' : String(column.visibleWhen);
			condition.dataset.sheetsmithFocus = `${prefix}-col-${column.key}-visiblewhen`;
			// Evaluated per holder, so this component's own keys come first, as a
			// computed entry's formula has them.
			context.suggestNames?.(condition, ownerId);

			let legend: HTMLElement[] = [];
			/**
			 * The field's two reports and its legend, from the stored value, on
			 * render and on commit alike, so the two are provably about one string.
			 */
			const refresh = (): void => {
				const text =
					typeof column.visibleWhen === 'string' ? column.visibleWhen : undefined;
				/*
				 * **The parse error first**, since text that does not parse names
				 * nothing to be refused for; then the refusal of a condition naming
				 * its own entry, which is the component's own predicate
				 * (`formula/field-condition.ts`). Stored either way, as every formula
				 * field's text is: the component shows the entry and does not use it.
				 */
				const selfNamed =
					text !== undefined && conditionReads(text, column.key)
						? `"${column.key}" is shown when its own value says so, and a ${unit} that can hide itself vanishes under the cursor and can only be brought back by a reset. This condition is not used, so "${column.key}" is always shown. Base it on another ${unit}.`
						: null;
				fieldError(condition, formulaProblem(text) ?? selfNamed);
				// Redrawn after the error, so the error stays directly under the
				// input it is about and the legend under that.
				for (const line of legend) line.remove();
				legend = text === undefined ? [] : positionLegend(text, column.key);
				const holds =
					heldCondition(column.visibleWhen) !== null ||
					condition.classList.contains('sheetsmith-input-invalid') ||
					legend.length > 0;
				shownWhen.toggleClass('sheetsmith-detail-field-row', holds);
				shownWhen.toggleClass('sheetsmith-detail-field-wide', !holds);
			};
			/**
			 * One line per level entry the condition names: what each position is
			 * called, since a condition names a level by number. The mitigation of
			 * that number at the one place it is written, and the standing record of
			 * the mapping once a reorder's notice has gone.
			 */
			const positionLegend = (text: string, own: string): HTMLElement[] =>
				columns
					.filter(
						(other) =>
							other.key !== own &&
							(other.type ?? fallback) === 'level' &&
							conditionReads(text, other.key),
					)
					.map((other) => {
						const positions =
							other.levels === undefined
								? `0 … ${levelCount(other)}`
								: other.levels
										.map((entry, at) => `${at} ${parseLevel(entry).name}`)
										.join(' · ');
						return shownWhen.createDiv('sheetsmith-entry-footnote', (el) =>
							el.setText(`${other.key}: ${positions}`),
						);
					});
			refresh();
			condition.addEventListener('change', () => {
				setOptional(column, 'visibleWhen', condition.value);
				context.persist();
				refresh();
			});
		}
	});

	const footer = listEl.createDiv('sheetsmith-entry-footer');
	const add = footer.createEl('button', { text: `Add ${unit}` });
	// Once for the list rather than under every level column, and only where
	// there are rings to press: the sample says what the syntax does, and this
	// says that there is a syntax. A note nobody in this layout can use is
	// noise, and one pointing at rings a dropdown never draws is worse.
	if (
		columns.some(
			(column) => column.type === 'level' && column.input !== 'select',
		)
	) {
		listEl.createDiv('sheetsmith-entry-footnote', (el) =>
			el.setText(
				'Select a ring to turn its letter on or off. A level name can also say it in writing, after a colon: "Proficient:" is a fill with no letter on it, and anything written after the colon, such as ★, is drawn in place of the initial.',
			),
		);
	}
	// Once for the list, and only where a column is totalled: a total is the one
	// thing that turns a column key into a name the rest of the sheet reads, and
	// nothing else on this form would say so. The component refuses the
	// combination, and this is what keeps the author from meeting that refusal by
	// surprise.
	if (columns.some((column) => column.total === true)) {
		listEl.createDiv('sheetsmith-entry-footnote', (el) =>
			el.setText(
				'A total is a name formulas read, so a totalled column\'s key is letters, digits and underscores, where a column without a total may be headed anything.',
			),
		);
	}
	/*
	 * **Where a maximum has moved to the holder, say that the declared one is
	 * kept.** Switching the picker takes the **Maximum** input away with the
	 * author's own number in it, and a box holding a number that simply vanishes
	 * invites retyping it — while the number is in fact left in the layout,
	 * untouched, which is what makes switching back restore the previous reading
	 * exactly.
	 *
	 * A footnote rather than a disabled input, on this form's own rule: a control
	 * that does nothing is what the hide-heading flag was withdrawn for, and a
	 * greyed box saying "not used" is one. Once for the list, on the terms the
	 * total's and the publication's notes already set — and only where a column
	 * has actually taken it, so nobody reads about a state they are not in.
	 */
	if (columns.some((column) => column.maxSource === HOLDER_MAX_SOURCE)) {
		listEl.createDiv('sheetsmith-entry-footnote', (el) =>
			el.setText(
				`Each ${holder} types its own maximum on the sheet, beside the value. A maximum this ${unit} declares is kept in the layout and left unused, so switching back to the ${unit} restores it.`,
			),
		);
	}

	// The same rule as the total's note, and shown on the same terms: a
	// published column is the only thing that turns a row key into a name, and
	// the rows list above is where the key is typed. Nothing else on this form
	// would say where to go next.
	if (columns.some((column) => column.publish === true)) {
		listEl.createDiv('sheetsmith-entry-footnote', (el) =>
			el.setText(
				'A published column gives every row below a name of its own, so a formula elsewhere on the sheet can read that row. Give each row a key in the rows list above. Only one column can be published.',
			),
		);
	}
	/*
	 * What a modifier cell holds, once a table has one. Refused nowhere, because a
	 * half-built table is the ordinary way a table is built and blanking the card
	 * mid-edit would be worse than a sentence — the same call the total's note
	 * makes, rather than the row key's refusal.
	 *
	 * **The empty-layout error is gone, and this is the one report this wave
	 * retires rather than adds.** It said a table with a modifier column on a layout
	 * declaring no definitions had cells nobody could fill, and that was true while
	 * a cell could only *name* one. A row can now type its own effect, so a layout
	 * with no named modifiers is an ordinary layout and the error would be false —
	 * the form's **Modifier** select simply offers the one option that types a new
	 * effect. The note below stays and covers both cases, counting whatever the
	 * layout happens to declare.
	 */
	const modifierColumns = columns.filter((column) => column.type === 'modifier');
	if (modifierColumns.length > 0) {
		/*
		 * **The count is what the retired error leaves behind**, which is why it stays
		 * rather than being dropped with it. A layout naming no modifiers used to be
		 * an error here; it is an ordinary layout now, and the fact an author still
		 * wants — how many the form's **Modifier** select is about to offer — is a
		 * number rather than a refusal. At zero it says the thing the error said,
		 * without claiming anything is wrong.
		 */
		listEl.createDiv('sheetsmith-entry-footnote', (el) =>
			el.setText(modifierFootnote(cell, holder, modifierCount)),
		);
		/*
		 * **A second modifier column, reported and never refused.**
		 *
		 * One is enough now that a cell holds every modifier its row applies, so
		 * every column after the first is redundant — and the sheet keeps drawing
		 * both, keeps pushing from both, and refuses neither. Refusing would take
		 * the table and every modifier its rows apply down with it, which is §10's
		 * worst trade and Constraint 4's (`table.ts`'s `configError` says so where
		 * the refusal would have gone).
		 *
		 * **An error rather than a footnote, which is the one judgement here.** The
		 * footnote above says how a modifier cell works; this says the layout has a
		 * column too many and names the edit. A note nobody reads as a call to act
		 * would leave the two glyphs on a row exactly where this wave found them —
		 * and this is the only place the retired cap is enforced at all, as advice,
		 * which is the honest shape for a rule about how a layout is best written.
		 * It is now the only non-fatal error at this surface: the empty-layout case
		 * that set that precedent has been retired one paragraph up.
		 */
		for (const column of modifierColumns.slice(1)) {
			listEl.createDiv('sheetsmith-field-error', (el) =>
				el.setText(
					`"${column.key}" is a second modifier ${unit}. A modifier ${cell} holds every modifier its ${holder} applies, so one modifier ${unit} is enough. Move this ${unit}'s modifiers into the first and remove it.`,
				),
			);
		}
	}
	if (picks && picking !== undefined) {
		const fields = columns as PickedField[];
		for (const text of switchProblems(fields)) {
			listEl.createDiv({ cls: 'sheetsmith-field-error', text });
		}
		followModifierCount(listEl, fields, picking);
	}
	/*
	 * **A condition on a list that cannot honour one, reported and never
	 * refused**, on the second modifier column's precedent above. The component
	 * draws the column on every holder and carries the key untouched; refusing
	 * would blank it and withdraw every modifier its rows push, which is
	 * `table.ts`'s own "worst trade available here". Composed from this list's
	 * own words, so it names neither a table nor a roster.
	 */
	if (!conditioned) {
		for (const column of columns) {
			if (heldCondition(column.visibleWhen) === null) continue;
			listEl.createDiv('sheetsmith-field-error', (el) =>
				el.setText(
					`"${column.key}" has a condition, and every ${unit} here is drawn on every ${holder}, so the condition does nothing. Remove it, or move this ${unit} to a Record set to show it only on some ${holder}s.`,
				),
			);
		}
	}
	add.addEventListener('click', () => {
		const taken = new Set(columns.map((column) => column.key));
		let next = `New ${unit}`;
		let counter = 2;
		while (taken.has(next)) next = `New ${unit} ${counter++}`;
		context.focusAfterRedraw(`${prefix}-col-${columns.length}-key`);
		// The first *offered* type, written out unless it *is* the shared
		// default. Not `fallback`, which is the shared default wherever it is
		// offered: a Record set offers text last, behind a number, and would
		// otherwise store every new field as "no type" and read it back as a
		// text field, its least common one. For Table the first
		// offered type is the shared default, so it still stores `{ key }`.
		const first = offered[0] as string;
		columns.push(
			first === DEFAULT_COLUMN_TYPE ? { key: next } : { key: next, type: first },
		);
		context.persist();
		context.redraw();
	});
}

/**
 * One row of an 'entries' list, as the editor handles it: two content columns
 * the field spec names, plus the two a track's rows add.
 *
 * The index signature is what lets one editor serve two vocabularies — a Card
 * set's `key` and `name`, a Card's `value` and `label` — without either
 * spelling being written into this module. `count` and `sense` are declared
 * because only one caller has them and they are not both strings.
 */
type EntryRecord = {
	[property: string]: string | number | undefined;
	count?: string | number;
	sense?: string;
	maxSource?: string;
};

/**
 * Ordered two-column list with add, remove, and reorder controls: a
 * required name and an optional second string per entry.
 *
 * The entry table is plain divs on its own grid template, not
 * Setting rows — reusing Setting here meant deleting half its structure
 * and overriding theme-styled internals.
 *
 * **What the two columns are called is the caller's**, not this function's.
 * They were `key` and `name` under "Key" and "Full name" while Card set
 * was the only caller, which made the field unusable for a Card's options
 * — those are a `value` and a `label`, and a Card already has a `key`
 * (SPEC §13). So the vocabulary arrives as an argument, the way a gesture
 * module is handed the class names of the component driving it
 * (`docs/PATTERNS.md` §1), and the heading is the whole of what a column
 * is called: it is the header, the placeholder, the accessible name, and
 * the word the two field errors below name.
 *
 * **Required, with no default**, which is the half of that worked example
 * that is easy to miss: a default holding one caller's words leaves the
 * shared editor still naming a component, and picking between two callers'
 * words with a ternary on `withCount` is the editor asking which caller it
 * is. Every field of this kind declares its own, and `contract.test.ts`
 * holds them to it.
 *
 * `withCount` stays, and the line between it and the words is worth
 * stating: it says whether a row carries a length and a sense, which is a
 * fact about the *kind* this editor serves rather than about who called it.
 * The same goes for the empty line's noun — an entries list has entries and
 * a track's rows have rows.
 *
 * Focus ids use two schemes on purpose: inputs are keyed by index so
 * focus holds its position while typing, buttons by the entry's own name
 * so focus follows the item through a reorder.
 *
 * **Its reorder and remove controls are `addControls`'**, so they name the
 * entry they act on as every list field's do (`docs/UI.md` §6). Removing asks
 * only where it would lose a Segments formula: the rest of an entry is a
 * couple of short words and a select or a checkbox, retyped in seconds, and a
 * character's values under it are kept by the note and come back with it.
 */
export function renderEntriesEditor(
	listEl: HTMLElement,
	record: Record<string, unknown>,
	key: string,
	prefix: string,
	/** Also edit a length and a sense per entry, which is what a track's rows add. */
	withCount: boolean,
	columnSpec: readonly [EntryColumnSpec, EntryColumnSpec],
	context: ListContext,
	/**
	 * A per-entry boolean this field offers as a checkbox — a Passport field's
	 * `list` — drawn exactly as `renderRowsEditor`'s own `rowFlag` is: a
	 * reserved header track with no heading text of its own, since the
	 * checkbox's own label already says what it does.
	 */
	entryFlag?: { key: string; label: string },
	/**
	 * Where this field's primary column addresses a character's stored data,
	 * where it does at all — Card set's, Track's and Roster's `stats`, and,
	 * through `entryFlag`, Passport's `fields`. Absent for Card's own
	 * `options`, which draws through this same function but stores nothing
	 * under either column (`types.ts`, `EntryAddress`).
	 */
	address?: EntryAddress,
	/** What each entry's detail line holds: its own groups, its short label. */
	detail: ItemDetail = {},
): void {
	const { members } = detail;
	// A third content column changes both grids — the header's and the
	// row's — and neither can be inferred from the markup, so the list
	// says so once and the stylesheet reads it.
	listEl.toggleClass('sheetsmith-entry-counted', withCount);
	// A per-entry checkbox is a content column too, on the counted column's own
	// argument: without a reserved track the header's labels would drift off
	// the row's inputs by however wide the checkbox is.
	listEl.toggleClass('sheetsmith-entry-flagged', entryFlag !== undefined);
	const [primary, secondary] = columnSpec;
	// The geometry follows the vocabulary: a list whose first column holds
	// the word rather than an abbreviation says so once and the stylesheet
	// reads it, exactly as the counted list above does.
	listEl.toggleClass('sheetsmith-entry-wide-first', primary.wide === true);
	/*
	 * Held locally where the config has no list yet, and attached by the
	 * add control below. Materialising it here instead wrote `options: []`
	 * into a layout for every Card whose form was merely *opened*, which is
	 * the editor reformatting a file it was only asked to show — the same
	 * promise the undo round-trip in `layout-editor.test.ts` holds it to.
	 * Nothing before the first add needs the config to carry the key.
	 */
	const stored = record[key];
	const list = (Array.isArray(stored) ? stored : []) as EntryRecord[];
	/**
	 * The entry's own name: whatever its first column holds. It is the cell
	 * the row is identified by — the duplicate check, the drag payload and
	 * every button's focus token.
	 */
	const nameOf = (entry: EntryRecord) => String(entry[primary.key] ?? '');
	/*
	 * Bound once, as the two list editors above bind it, and for the reason
	 * the third argument exists: an inline error has to outlive a rebuild of
	 * the pane. It matters more here than anywhere, because a refusal below
	 * writes nothing and redraws nothing — so the typed text stands until some
	 * *other* control rebuilds the pane, and without the map that rebuild puts
	 * the stored name back and drops the message with it. Typed value gone,
	 * nothing said.
	 */
	const fieldError = (input: HTMLInputElement, message: string | null) =>
		showFieldError(input, message, context.errors);

	/*
	 * The primary field's reason alone: non-empty, and unique among the
	 * sibling entries. Run against typed text in the `change` listener below,
	 * and against an entry's own stored name at render.
	 */
	const primaryReason = (value: string, index: number): string | null => {
		if (value === '') return `A ${primary.heading.toLowerCase()} is required`;
		if (list.some((other, i) => i !== index && nameOf(other) === value)) {
			return `"${value}" is already used by another entry`;
		}
		/*
		 * Only where this column addresses a fence entry, and the rule is the
		 * fence's own (`parse/fenced.ts`) rather than a second spelling here.
		 * **Refused at the commit, not only by the component that reads it**:
		 * a committed key is written into every character note by the rename
		 * migration, and a colon there is propagated as an entry `readFenced`
		 * misreads and `renameFencedEntry` can never find again — damage no
		 * later edit in this pane could undo. A Card's `options`, which draws
		 * through this same editor and stores nothing, is correctly exempt.
		 */
		const stored = address === undefined ? null : fencedKeyProblem(value);
		if (stored !== null) return `A ${primary.heading.toLowerCase()} ${stored}`;
		return null;
	};

	if (list.length === 0) {
		listEl.createDiv('sheetsmith-entry-empty', (el) =>
			el.setText(withCount ? 'No rows yet.' : 'No entries yet.'),
		);
	} else {
		const columns = listEl.createDiv('sheetsmith-entry-columns');
		columns.createSpan({ text: primary.heading });
		columns.createSpan({ text: secondary.heading });
		if (withCount) {
			columns.createSpan({ text: 'Length' });
			columns.createSpan({ text: 'Segments' });
			columns.createSpan({ text: 'Sense' });
		}
		if (entryFlag !== undefined) {
			// No heading text of its own: `checkField` draws the flag's own
			// name beside every box it makes, so a heading above the column
			// would repeat it. The track still has to exist, so the header's
			// columns stay in step with the row beneath it.
			columns.createSpan();
		}
		if (withCount || entryFlag !== undefined) {
			/*
			 * The header has to carry the row's control tracks too, or its
			 * last label does not line up with the last input.
			 *
			 * With two content columns this never showed: the second label
			 * is left-aligned at the start of the `1fr` track, and where a
			 * track starts does not depend on how wide it is. A column
			 * after that track does depend on it — the row spends
			 * width on its buttons, its `1fr` is narrower than the
			 * header's, and everything past it slides left.
			 */
			addControlSpacers(columns);
		}
	}

	list.forEach((entry, index) => {
		const row = listEl.createDiv('sheetsmith-entry-row');
		const primaryInput = row.createEl('input', {
			type: 'text',
			// The heading, not "Attribute key": that word was the D&D term
			// for STR/DEX/CON, left behind by the rename that took it out of
			// the config (SPEC §13), and it survived in the one place only a
			// screen reader hears.
			attr: { placeholder: primary.heading, 'aria-label': primary.heading },
		});
		primaryInput.value = nameOf(entry);
		primaryInput.dataset.sheetsmithFocus = `attr-${prefix}-${index}-key`;
		// Validated as it renders, against whatever the layout already holds.
		fieldError(primaryInput, reasonMessage(primaryReason(nameOf(entry), index)));
		primaryInput.addEventListener('change', () => {
			const next = primaryInput.value.trim();
			const stored = nameOf(entry);
			const reason = primaryReason(next, index);
			if (reason !== null) {
				/*
				 * A refusal puts the stored name back, which is the rows editor's
				 * rule and its words: leaving the typed text in a field whose value
				 * was refused makes the field lie about what the file holds the
				 * moment focus moves on. It is also what makes the remembered
				 * message coherent — the copy a rebuild restores sits beside the
				 * stored name, so the message has to say that is what happened.
				 *
				 * The clause is dropped where there is nothing to name, which is an
				 * entry that reached the editor from a hand-edited file with its
				 * first column blank. `left as ""` describes nothing.
				 *
				 * "this one" for the duplicate and "it" for the blank, which is the
				 * siblings' distinction: the duplicate's sentence has already named
				 * the other entry, so "it" would not say which one was left.
				 */
				primaryInput.value = stored;
				// Names the column, because "a key is required" over a
				// column headed Value points at nothing on screen. The
				// duplicate names the *row* instead, and "entry" is what
				// this list calls a row whatever its columns are — which
				// is also what its add control and its empty state say.
				const subject = next === '' ? 'it' : 'this one';
				fieldError(
					primaryInput,
					stored === ''
						? `${reason}.`
						: `${reason}, so ${subject} was left as "${stored}".`,
				);
				return;
			}
			// Both values are already in hand at the moment of commit, which is
			// what the migration asks of every trigger it hooks — an explicit
			// rename, never one inferred later by diffing two saved configs.
			// `stored` empty means there was no fence entry this could have
			// addressed yet, so nothing is migrated from it.
			const intent = keyRename(
				address,
				typeof record.label === 'string' ? record.label : '',
				stored,
				next,
			);
			if (refusedRename(intent, context.renameRefusal, primaryInput, stored, fieldError)) {
				return;
			}
			fieldError(primaryInput, null);
			entry[primary.key] = next;
			context.persist(intent);
			context.redraw();
		});

		const secondaryInput = row.createEl('input', {
			type: 'text',
			attr: {
				placeholder: secondary.heading,
				'aria-label': secondary.heading,
			},
		});
		secondaryInput.value = String(entry[secondary.key] ?? '');
		// Keyed by identity, unlike the first column: a commit here does not
		// redraw, so the only redraw this input lives through is a
		// reorder — where focus should follow the item.
		secondaryInput.dataset.sheetsmithFocus = `attr-${prefix}-${nameOf(entry)}-name`;
		secondaryInput.addEventListener('change', () => {
			const next = secondaryInput.value.trim();
			if (next === '') {
				delete entry[secondary.key];
			} else {
				entry[secondary.key] = next;
			}
			context.persist();
		});

		if (withCount) {
			// Where this row's length comes from: the layout's formula below,
			// or the character's own number typed on the sheet
			// (`docs/features/track-row-length.md`). Ahead of Segments, so a
			// reader picks the source before meeting the field it gates.
			const sourceInput = row.createEl('select', {
				attr: { 'aria-label': `${nameOf(entry)} length source` },
			});
			for (const [value, text] of [
				['', 'Formula'],
				['character', 'Character'],
			] as const) {
				sourceInput.createEl('option', { value, text });
			}
			sourceInput.value = entry.maxSource === 'character' ? 'character' : '';
			sourceInput.dataset.sheetsmithFocus =
				`attr-${prefix}-${nameOf(entry)}-maxSource`;

			// A formula, not a number field: a caster's slots come from a
			// level table, so a row's length is as much an expression as
			// the component's own. Empty falls back to that one, which is
			// why clearing it is a state rather than an error.
			const countInput = row.createEl('input', {
				type: 'text',
				attr: {
					placeholder: 'Segments',
					'aria-label': `${nameOf(entry)} segments`,
				},
			});
			countInput.value =
				entry.count === undefined ? '' : String(entry.count);
			countInput.dataset.sheetsmithFocus = `attr-${prefix}-${nameOf(entry)}-count`;
			context.suggestNames?.(countInput);
			// Checked as it renders and on the commit. A bare number stored as
			// a number has no text to be wrong about, which is the one thing
			// `formulaProblem` knows that the parser does not.
			fieldError(countInput, formulaProblem(entry.count));
			countInput.addEventListener('change', () => {
				const next = countInput.value.trim();
				if (next === '') {
					delete entry.count;
				} else {
					// A bare number is stored as one, so a layout file
					// reads `count: 5` rather than `count: "5"`.
					const parsed = Number(next);
					entry.count = Number.isFinite(parsed) ? parsed : next;
				}
				fieldError(countInput, formulaProblem(entry.count));
				context.persist();
			});

			// Nothing to type a formula into once the character owns the
			// length — Pool's `visibleWhen` withholding its own Maximum
			// field, one row over. `visibility: hidden` rather than
			// `hidden`/`display: none`: this row is a grid of fixed tracks,
			// and a child `display: none` removes takes itself out of grid
			// placement entirely, sliding the Sense select one column left
			// into the track Segments just vacated. `.sheetsmith-detail-
			// field-reserved` already states the same answer for the
			// Modifiers list's own bonus-type field.
			countInput.classList.toggle(
				'sheetsmith-detail-field-reserved',
				entry.maxSource === 'character',
			);

			sourceInput.addEventListener('change', () => {
				if (sourceInput.value === 'character') {
					entry.maxSource = 'character';
					countInput.classList.add('sheetsmith-detail-field-reserved');
				} else {
					// Left exactly as it was rather than cleared: Pool's own
					// rule for a formula a mode switch stops using. Switching
					// back finds it there.
					delete entry.maxSource;
					countInput.classList.remove('sheetsmith-detail-field-reserved');
				}
				context.persist();
			});
			drawSelectFace(sourceInput);

			// Blank is the card's own sense, which is what a set whose
			// rows all mean the same thing leaves it as. Death saves are
			// why it is here: successes and failures are one shape pointed
			// two ways, and a card painting both alike says the wrong
			// thing about one of them.
			const senseInput = row.createEl('select', {
				attr: { 'aria-label': `${nameOf(entry)} sense` },
			});
			for (const [value, text] of [
				['', 'Same as card'],
				['progress', 'Progress'],
				['harm', 'Harm'],
			] as const) {
				senseInput.createEl('option', { value, text });
			}
			senseInput.value = entry.sense ?? '';
			senseInput.dataset.sheetsmithFocus = `attr-${prefix}-${nameOf(entry)}-sense`;
			senseInput.addEventListener('change', () => {
				if (senseInput.value === '') {
					delete entry.sense;
				} else {
					entry.sense = senseInput.value;
				}
				context.persist();
			});
			drawSelectFace(senseInput);
		}

		// `checkField` is the sole checkbox factory (PATTERNS §1, `styles.test.ts`'s
		// own guard for it) — `renderRowsEditor`'s own reading of `rowFlag`, one
		// list kind over.
		if (entryFlag !== undefined) {
			checkField(row, entryFlag.label, entry, entryFlag.key, context);
		}

		const name = nameOf(entry);
		// A blank name only arrives from a hand-edited file, already flagged as
		// required; the list's own noun keeps "Remove " from naming nothing.
		const label = name || (withCount ? 'row' : 'entry');
		addControls(
			row,
			list,
			index,
			`attr-${prefix}-${name}`,
			label,
			context,
			() => {
				// A bare number is stored as a number (the Segments commit above),
				// so a string here is an expression somebody wrote.
				if (typeof entry.count !== 'string' || entry.count.trim() === '') {
					return null;
				}
				// The blank case says "this row" and drops the notes clause: a
				// nameless entry addresses no section, so there is nothing to keep.
				if (name === '') {
					return `Remove this ${label}? Its segments formula is lost.`;
				}
				return `Remove the row "${name}"? Its segments formula is lost. Character notes keep their "${name}" data either way.`;
			},
		);
		itemDetailLine(
			listEl,
			entry,
			record.groups,
			detail,
			label,
			`attr-${prefix}-${index}-groups`,
			context,
		);
	});

	const footer = listEl.createDiv('sheetsmith-entry-footer');
	const add = footer.createEl('button', { text: 'Add entry' });
	add.addEventListener('click', () => {
		const taken = new Set(list.map(nameOf));
		// Same shape as the row and column lists: a new entry is named for
		// what it is, capitalised, and focus lands on it to be renamed.
		let next = 'New entry';
		let counter = 2;
		while (taken.has(next)) next = `New entry ${counter++}`;
		// The obvious next action is typing the first column; put focus
		// there.
		context.focusAfterRedraw(`attr-${prefix}-${list.length}-key`);
		list.push({ [primary.key]: next });
		// Attaches the list on the first add, and is already a no-op on
		// every one after it.
		record[key] = list;
		context.persist();
		context.redraw();
	});
	// Under the footer, where a list-level note belongs, rather than under the
	// last entry, where it read as that entry's.
	if (members !== undefined) memberGroupsNote(listEl, members);
	if (detail.short === true) shortLabelNote(listEl, withCount ? 'row' : 'entry', detail.shortAlso);
}
