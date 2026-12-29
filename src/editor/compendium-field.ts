/*
 * The layout editor's compendium settings: the layout's own section, the two
 * fields a list that picks declares, and what each of its fields is filled from
 * (`docs/features/compendium.md`, **Config fields**).
 *
 * **Every menu keeps the value the layout holds**, marked as not found where the
 * compendium does not have it, with the sentence saying so under it. Nothing here
 * clears a stored name, since the usual reason it is missing is a folder that has
 * not arrived yet.
 *
 * **Choosing a kind also fills what it can** (`compendium-match.ts`), in the one
 * write that stores it, and what was not matched is said under the menu. Nothing
 * is filled at any other time, so opening a layout writes nothing.
 *
 * **It reads and writes the two that are text**: **Names**, whose lines are
 * checked here and kept as the layout's `names`, and the body template.
 *
 * Drawn once and filled as the compendium is read (`compendium-reading.ts`). What
 * the sentences say is `compendium-report.ts`'s; what a missing system or kind is
 * called is the picker's own (`parse/compendium.ts`), so the editor and the sheet
 * name one fault one way.
 *
 * **Two of them open the compendium editor**, on what the menu beside the button
 * holds (`docs/features/compendium-entry-editor.md`, **Q3. Where it opens, and
 * how to get there**). Opening a tab is the view's, so each only asks.
 */

import { ButtonComponent, Setting } from 'obsidian';
import { PickedField } from '../components/picked-record';
import { isName } from '../formula/expression';
import {
	CompendiumEntry,
	CompendiumSystem,
	kindIn,
	missingKind,
	missingSystem,
	problemText,
	tieKey,
} from '../parse/compendium';
import { TEXT } from '../en';
import { compendiumSystem, Layout } from '../parse/layout';
import { CompendiumKind, ComponentConfig, ConfigFieldSpec } from '../types';
import type { EditorTarget } from './compendium-editor';
import { fieldsFilled, unmatchedSaid } from './compendium-match';
import { CompendiumReading } from './compendium-reading';
import {
	filledFields,
	missingTemplateFields,
	modifierCount,
	offeredEntries,
	pickedKind,
	pickedTemplate,
	unansweredNames,
} from './compendium-report';
import { showFieldError } from './field-error';
import { groupHeading } from './form-group';
import { bindFitToContent } from './list-field-height';
import { LineListField, LineProblem, renderLineList } from './line-list-field';

/** What these fields need back from the panel drawing them. */
export interface CompendiumFieldContext {
	persist: () => void;
	redraw: () => void;
	errors: Map<string, string>;
	reading: CompendiumReading;
	/** Show the compendium editor on something, or where it was last left. */
	openCompendium: (target: EditorTarget | null) => void;
}

/** The menus' first option: nothing chosen, which the file holds as no key. */
const NOTHING = 'None';

/** A constant for its component's name, which the sentence-case lint would lowercase. */
const SYSTEM_DESCRIPTION =
	"The game this layout's lists can pick entries from. Choosing one adds a setting to each Record set.";

/** One choice of a menu. */
interface Choice {
	value: string;
	text: string;
}

/**
 * Fill a menu with its choices and select what the layout holds.
 *
 * A stored value outside them is one more option, disabled and selected, so any
 * choice is a change (the rule a select field already follows, `config-panel.ts`).
 * `known` is false while the compendium is still being read, when nothing can be
 * called missing yet.
 */
export function fillMenu(
	select: HTMLSelectElement,
	choices: readonly Choice[],
	stored: string,
	known: boolean,
): void {
	select.empty();
	for (const { value, text } of [{ value: '', text: NOTHING }, ...choices]) {
		select.createEl('option', { value, text });
	}
	if (stored !== '' && !choices.some(({ value }) => value === stored)) {
		const held = select.createEl('option', {
			value: stored,
			text: known ? `${stored} (not found)` : stored,
		});
		held.disabled = true;
	}
	select.value = stored;
}

/** The way to the compendium editor beside a menu, drawn once there is something to open. */
interface EditorButton {
	/** Null while it is not known, or where the menu holds what is not there. */
	offer: (text: string | null, target?: EditorTarget | null) => void;
	attach: (button: ButtonComponent) => void;
}

function editorButton(token: string, context: CompendiumFieldContext): EditorButton {
	let drawn!: ButtonComponent;
	let opens: EditorTarget | null = null;
	return {
		attach: (button) => {
			drawn = button.onClick(() => context.openCompendium(opens));
			drawn.buttonEl.dataset.sheetsmithFocus = token;
			drawn.buttonEl.hidden = true;
		},
		offer: (text, target = null) => {
			opens = target;
			drawn.buttonEl.hidden = text === null;
			if (text !== null) drawn.setButtonText(text);
		},
	};
}

/** A report's lines under a field, said politely when they arrive. */
function reportEl(form: HTMLElement): HTMLElement {
	const report = form.createDiv('sheetsmith-field-problems');
	report.setAttribute('role', 'status');
	return report;
}

/** `cls` is how a line is drawn: as a problem, unless it is only something to know. */
function fillReport(report: HTMLElement, said: readonly string[], cls = 'sheetsmith-field-problem'): void {
	report.empty();
	for (const text of said) report.createDiv({ cls, text });
}

/** Drop `compendium` once it holds nothing, so an untouched layout never grows it. */
function dropEmpty(layout: Layout): void {
	if (layout.compendium !== undefined && Object.keys(layout.compendium).length === 0) {
		delete layout.compendium;
	}
}

/** `names` as the lines a reader types, whatever the file holds in it. */
function nameLines(layout: Layout): readonly string[] {
	const names = layout.compendium?.names;
	if (typeof names !== 'object' || names === null || Array.isArray(names)) return [];
	return Object.entries(names).map(
		([from, to]) => `${from} = ${typeof to === 'string' ? to : JSON.stringify(to)}`,
	);
}

/** A line's two halves: the compendium's name, then this layout's. */
function readNameLine(line: string): [string, string] {
	const at = line.indexOf('=');
	return at === -1 ? [line.trim(), ''] : [line.slice(0, at).trim(), line.slice(at + 1).trim()];
}

/** Whether text is a value's name, dotted or not. */
function isPath(text: string): boolean {
	return text.split('.').every(isName);
}

function readNames(lines: readonly string[]): {
	usable: readonly string[];
	problems: readonly LineProblem[];
} {
	const usable: string[] = [];
	const problems: LineProblem[] = [];
	for (const line of lines) {
		if (line === '') continue;
		const [from, to] = readNameLine(line);
		const fault = !line.includes('=')
			? 'Write the compendium\'s name, an equals sign, then this layout\'s.'
			: !isPath(from) || !isPath(to)
				? 'Each side is one name a formula could read, such as abilities.MIG.'
				: usable.includes(from)
					? `"${from}" is already matched above, so this line is not used.`
					: null;
		if (fault === null) usable.push(from);
		else problems.push({ locator: line, message: fault });
	}
	return { usable, problems };
}

/**
 * Write the lines back as `names`, reporting whether the file changes.
 *
 * Compared as lines, so a value of another type a hand-edited file holds is left
 * as it is until its own line is touched. The first line for a name wins, which
 * is the one reported as used.
 */
function writeNames(layout: Layout, lines: readonly string[]): boolean {
	const pairs = new Map<string, string>();
	for (const line of lines) {
		if (line === '') continue;
		const [from, to] = readNameLine(line);
		if (!pairs.has(from)) pairs.set(from, to);
	}
	const next = [...pairs].map(([from, to]) => `${from} = ${to}`);
	const held = nameLines(layout);
	if (next.length === held.length && next.every((line, index) => line === held[index])) {
		return false;
	}
	if (pairs.size === 0) {
		delete layout.compendium?.names;
		dropEmpty(layout);
	} else {
		layout.compendium = { ...layout.compendium, names: Object.fromEntries(pairs) };
	}
	return true;
}

/**
 * The **Compendium** section of the layout's own settings: which game its lists
 * pick from, and what this layout calls each name that game's modifiers use.
 *
 * Returns the **Names** field, to be read back when the pane lets go of it, or
 * null where it is not drawn: a layout that picks from nothing has no names to
 * match, and one that still holds some keeps the field so they can be cleared.
 */
export function renderCompendiumSettings(
	form: HTMLElement,
	layout: Layout,
	context: CompendiumFieldContext,
): LineListField | null {
	groupHeading(form, 'Compendium');
	const raw = layout.compendium?.system;
	const stored = raw === undefined || typeof raw === 'string' ? compendiumSystem(layout) : JSON.stringify(raw);
	let select!: HTMLSelectElement;
	const editor = editorButton('compendium-edit', context);
	new Setting(form)
		.setName('Compendium')
		.setDesc(SYSTEM_DESCRIPTION)
		.addDropdown((dropdown) => {
			select = dropdown.selectEl;
			select.dataset.sheetsmithFocus = 'compendium-system';
			dropdown.onChange((value) => {
				if (value === '') {
					delete layout.compendium?.system;
					dropEmpty(layout);
				} else layout.compendium = { ...layout.compendium, system: value };
				context.persist();
				context.redraw();
			});
		})
		.addButton(editor.attach);
	const systems = reportEl(form);

	let names: LineListField | null = null;
	const matched = layout.compendium?.names;
	if (stored !== '' || matched !== undefined) {
		names = renderLineList(
			form,
			layout,
			{
				key: 'compendium',
				name: 'Names',
				description:
					'One line for each name the compendium spells differently from this layout. Without one, a picked modifier that uses the name changes nothing.',
				example: 'armor = armor_class',
				placeholder: 'might = abilities.MIG',
				className: 'sheetsmith-compendium-names',
				token: 'compendium-names',
				problemsId: 'sheetsmith-compendium-name-problems',
				noun: 'name',
				stored: { lines: nameLines, save: writeNames },
				read: readNames,
			},
			{
				persist: () => {
					context.persist();
					refill();
				},
				// Only the report below reads the names, and a rebuild would take a
				// line that cannot be stored, and why, out from under its author.
				redraw: () => undefined,
			},
		);
	}
	const unanswered = reportEl(form);
	let refill = (): void => undefined;

	const system = stored === '' ? undefined : stored;
	context.reading.follow(systems, { list: true, system }, (now) => {
		const { list } = now;
		const found = list?.systems ?? [];
		const match = found.find(({ id }) => tieKey(id) === tieKey(stored));
		fillMenu(
			select,
			found.map(({ id, name }) => ({ value: match?.id === id ? stored : id, text: name })),
			stored,
			list !== null,
		);
		const missing = list !== null && stored !== '' && match === undefined;
		showFieldError(select, missing ? missingSystem(stored, now.folder) : null, context.errors);
		if (list !== null && found.length === 0) editor.offer(TEXT.newGame, { game: null });
		else if (match !== undefined) editor.offer(TEXT.editCompendium, { game: match.id });
		else editor.offer(list === null || missing ? null : TEXT.editCompendium);
		// A game that was copied is a backup, and nothing for a layout to choose is missing.
		const copies = (list?.sameGames ?? []).filter(({ isCopy }) => isCopy).map(({ problem }) => problem);
		fillReport(systems, (list?.problems ?? []).filter((one) => !copies.includes(one)).map(problemText));
		if (list !== null && found.length === 0 && stored === '') {
			systems.createDiv({
				cls: 'setting-item-description',
				text: `No compendium is in "${now.folder}" yet.`,
			});
		}
		refill = () => {
			const wrong =
				matched !== undefined && (typeof matched !== 'object' || matched === null || Array.isArray(matched))
					? ['This layout\'s names are not written as pairs, so none is used. Type them again above.']
					: [];
			fillReport(unanswered, [
				...wrong,
				...(now.system == null ? [] : unansweredNames(layout, now.system)),
			]);
		};
		refill();
	});
	return names;
}

/** What a list that picks is read against, once the compendium has been. */
export interface PickingNow {
	/** Undefined while it is not known, null where the compendium has no such kind. */
	kind: CompendiumKind | null | undefined;
	/** The kind's entries, the replaced ones left out. */
	entries: readonly CompendiumEntry[];
}

/** A list whose component picks from a compendium, as its fields' form needs it. */
export interface PickingList {
	/** Whether it names a kind, without which there is nothing to fill a field from. */
	chosen: boolean;
	follow: (el: HTMLElement, fill: (now: PickingNow) => void) => void;
}

/**
 * How a component's fields are filled, or undefined where the layout names no
 * compendium and the component no kind, which is where none of this is drawn.
 */
export function pickingList(
	layout: Layout,
	config: ComponentConfig,
	reading: CompendiumReading,
): PickingList | undefined {
	const id = compendiumSystem(layout);
	const kind = pickedKind(config);
	if (id === '' && kind === '') return undefined;
	return {
		chosen: kind !== '',
		follow: (el, fill) => {
			if (id === '') {
				fill({ kind: undefined, entries: [] });
				return;
			}
			reading.follow(el, { system: id }, ({ system }) => {
				if (system == null) {
					fill({ kind: undefined, entries: [] });
					return;
				}
				fill({
					kind: kindIn(system, kind),
					entries: offeredEntries(system, kind),
				});
			});
		},
	};
}

/** One of the two fields, and the config holding it. */
export interface PickingField {
	layout: Layout;
	config: ComponentConfig;
	field: ConfigFieldSpec;
	token: string;
}

/** Counted, since two panes may show one list. */
let unmatchedReports = 0;

/**
 * **Pick from compendium**: which kind of entry this list's button offers.
 *
 * Returns what works its report out again, for a change to the layout that
 * redraws nothing.
 */
export function renderKindField(
	form: HTMLElement,
	{ layout, config, field, token }: PickingField,
	context: CompendiumFieldContext,
): () => void {
	const record = config as unknown as Record<string, unknown>;
	const id = compendiumSystem(layout);
	const stored = pickedKind(config);
	let select!: HTMLSelectElement;
	/** The layout's game as it was last read, whose kinds the menu lists. */
	let game: CompendiumSystem | null = null;
	const editor = editorButton(`${token}-edit`, context);
	new Setting(form)
		.setName(field.label)
		.setDesc(field.description)
		.addDropdown((dropdown) => {
			select = dropdown.selectEl;
			select.dataset.sheetsmithFocus = token;
			dropdown.onChange((value) => {
				if (value === '') delete record[field.key];
				else {
					record[field.key] = value;
					const kind = game === null ? null : kindIn(game, value);
					const filled = kind === null ? [] : fieldsFilled(kind, filledFields(config));
					for (const [one, from] of filled) one.from = from;
				}
				context.persist();
				context.redraw();
			});
		})
		.addButton(editor.attach);
	const say = (message: string | null): void => showFieldError(select, message, context.errors);
	if (id === '') {
		fillMenu(select, [], stored, false);
		say(
			'This layout names no compendium, so "From compendium" is not drawn. Choose one under Layout, or clear this.',
		);
		return () => undefined;
	}
	const unmatched = reportEl(form);
	unmatched.id = `sheetsmith-compendium-unmatched-${++unmatchedReports}`;
	let said: readonly string[] = [];
	const sayUnmatched = (): void => {
		const kind = game === null ? null : kindIn(game, stored);
		const next = kind === null ? [] : unmatchedSaid(kind, filledFields(config), pickedTemplate(config));
		// Filled again only with other words, or every edit of the form is announced.
		if (next.length === said.length && next.every((text, index) => text === said[index])) return;
		said = next;
		fillReport(unmatched, said, 'setting-item-description');
		// Choosing a kind rebuilds the form, so the report arrives already filled and
		// is not announced: it is heard with the menu, which gets the focus back.
		if (said.length === 0) select.removeAttribute('aria-describedby');
		else select.setAttribute('aria-describedby', unmatched.id);
	};
	// A field's name is written with no rebuild of the form, and the report names it.
	form.addEventListener('change', sayUnmatched);
	context.reading.follow(select, { system: id }, ({ folder, system }) => {
		game = system ?? null;
		sayUnmatched();
		const kinds = system?.kinds ?? [];
		const held = system == null ? null : kindIn(system, stored);
		fillMenu(
			select,
			kinds.map((kind) => ({ value: kind === held ? stored : kind.id, text: kind.name })),
			stored,
			system !== undefined,
		);
		if (system == null || held === null) editor.offer(null);
		else editor.offer(TEXT.editThisKind, { game: system.id, kind: held.id });
		if (system === undefined) say(null);
		else if (system === null) say(missingSystem(id, folder));
		else say(stored !== '' && held === null ? missingKind(system, stored) : null);
	});
	return sayUnmatched;
}

/** A template's text, held so it is read back when the pane lets go of it. */
export interface TemplateField {
	input: HTMLTextAreaElement;
	record: Record<string, unknown>;
	key: string;
	/** Say again what reads the text, once it is in the config, whoever read it back. */
	committed: () => void;
}

/** Read the template back into its config, reporting whether it changed. */
export function commitTemplate(field: TemplateField | null): boolean {
	if (field === null || !field.input.isConnected) return false;
	const { input, record, key } = field;
	const held = typeof record[key] === 'string' ? record[key] : '';
	const next = input.value.trim() === '' ? '' : input.value;
	if (next === held) return false;
	if (next === '') delete record[key];
	else record[key] = next;
	field.committed();
	return true;
}

/** **Text of a picked record**: what goes under its fields. */
export function renderTemplateField(
	form: HTMLElement,
	{ layout, config, field, token }: PickingField,
	context: CompendiumFieldContext,
	/** Whatever else in the form reads the text. */
	committed: () => void,
): TemplateField {
	const record = config as unknown as Record<string, unknown>;
	const held = record[field.key];
	let input!: HTMLTextAreaElement;
	new Setting(form)
		.setName(field.label)
		.setDesc(field.description)
		.setClass('sheetsmith-template-field')
		.addTextArea((area) => {
			input = area.inputEl;
			area.setValue(typeof held === 'string' ? held : '');
			area.setPlaceholder('Every long text of the entry, in order.');
			bindFitToContent(input);
			input.dataset.sheetsmithFocus = token;
		});
	const report = reportEl(form);
	let refill = (): void => undefined;
	const drawn: TemplateField = {
		input,
		record,
		key: field.key,
		committed: () => {
			refill();
			committed();
		},
	};
	input.addEventListener('change', () => {
		if (commitTemplate(drawn)) context.persist();
	});
	pickingList(layout, config, context.reading)?.follow(report, ({ kind }) => {
		refill = () => {
			if (kind == null) {
				report.empty();
				return;
			}
			fillReport(report, missingTemplateFields(kind, input.value));
			report.createDiv({
				cls: 'setting-item-description',
				text: `${kind.name} has ${kind.fields.map(({ id }) => `{${id}}`).join(', ')}.`,
			});
		};
		refill();
	});
	return drawn;
}

/** The count of entries carrying a modifier this list cannot take, under its fields. */
export function followModifierCount(
	into: HTMLElement,
	fields: readonly PickedField[],
	picking: PickingList,
): void {
	const line = into.createDiv();
	picking.follow(line, ({ kind, entries }) => {
		line.empty();
		const said = kind == null ? null : modifierCount(kind, entries, fields);
		if (said !== null) line.createDiv({ cls: 'sheetsmith-field-error', text: said });
	});
}
