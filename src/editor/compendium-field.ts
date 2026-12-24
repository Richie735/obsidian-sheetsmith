/*
 * The layout editor's compendium settings: the layout's own section
 * (`docs/features/compendium.md`, **Config fields**).
 *
 * **Its menu keeps the value the layout holds**, marked as not found where the
 * compendium does not have it, with the sentence saying so under it. Nothing here
 * clears a stored name, since the usual reason it is missing is a folder that has
 * not arrived yet.
 *
 * **It reads and writes the one that is text**: **Names**, whose lines are
 * checked here and kept as the layout's `names`.
 *
 * Drawn once and filled as the compendium is read (`compendium-reading.ts`). What
 * a missing system is called is the picker's own (`parse/compendium.ts`), so the editor and the sheet
 * name one fault one way.
 */

import { Setting } from 'obsidian';
import { isName } from '../formula/expression';
import { missingSystem, problemText, tieKey } from '../parse/compendium';
import { compendiumSystem, Layout } from '../parse/layout';
import { CompendiumReading } from './compendium-reading';
import { showFieldError } from './field-error';
import { groupHeading } from './form-group';
import { LineListField, LineProblem, renderLineList } from './line-list-field';

/** What these fields need back from the panel drawing them. */
export interface CompendiumFieldContext {
	persist: () => void;
	redraw: () => void;
	errors: Map<string, string>;
	reading: CompendiumReading;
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
function fillMenu(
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

/** A report's lines under a field, said politely when they arrive. */
function reportEl(form: HTMLElement): HTMLElement {
	const report = form.createDiv('sheetsmith-field-problems');
	report.setAttribute('role', 'status');
	return report;
}

function fillReport(report: HTMLElement, said: readonly string[]): void {
	report.empty();
	for (const text of said) report.createDiv({ cls: 'sheetsmith-field-problem', text });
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
		});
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
				persist: context.persist,
				// Nothing else in the pane reads the names, and a rebuild would take a
				// line that cannot be stored, and why, out from under its author.
				redraw: () => undefined,
			},
		);
	}
	// Said once, since only typing the names again above can put it right.
	const unread = matched !== undefined && (typeof matched !== 'object' || matched === null || Array.isArray(matched));
	fillReport(reportEl(form), unread ? ['This layout\'s names are not written as pairs, so none is used. Type them again above.'] : []);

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
		fillReport(systems, (list?.problems ?? []).map(problemText));
		if (list !== null && found.length === 0 && stored === '') {
			systems.createDiv({
				cls: 'setting-item-description',
				text: `No compendium is in "${now.folder}" yet.`,
			});
		}
	});
	return names;
}
