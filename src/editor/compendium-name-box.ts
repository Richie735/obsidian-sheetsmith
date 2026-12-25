/*
 * The box a name is typed in: an entry's, a kind's, a field's, a game's and a new
 * book's (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * A name is one line wherever it is read, so one with a line break in it says how
 * it is read, each time it is drawn and not only as it is typed, and offers to
 * put it on one line. What else is said of a name is whoever draws it's.
 */

import { nameOnOneLine } from '../parse/compendium';
import { FormField } from './compendium-form-field';
import { drawTextBox, holdsBreak } from './compendium-text-field';

export interface NameOptions {
	/** What the box is called, **Name** unless told. */
	label?: string;
	/** What finds it again, `name` unless told. */
	key?: string;
	/** The name as it is held now. */
	name: () => string;
	/** Whether it is the user's to correct, and not only what a file says. */
	typed: () => boolean;
	/** Why a save needs one. Not asked for where the file has none and nobody typed. */
	none: string;
	/** Whether a save needs one though nobody typed. */
	needed?: () => boolean;
	onName: (name: string) => void;
}

export interface NameBox {
	field: FormField;
	/** Mark a name that cannot be saved, and answer its field. */
	check: () => FormField | null;
}

export function drawNameBox(into: HTMLElement, { label = 'Name', key = 'name', name, typed, none, needed = typed, onName }: NameOptions): NameBox {
	const field = new FormField(into, label, key);
	const sayBreak = (now: string): void =>
		field.say(
			'break',
			holdsBreak(now.trim())
				? { text: `A name is one line. It is read as "${nameOnOneLine(now)}".`, button: { text: 'Put it on one line', press: oneLine } }
				: null,
		);
	const changed = (now: string): void => {
		field.fail(null);
		sayBreak(now);
		onName(now);
	};
	const { el, set } = drawTextBox(field.body, name(), changed);
	field.attach(el);
	function oneLine(): void {
		const now = nameOnOneLine(el.value);
		set(now);
		changed(now);
		field.focus();
	}
	sayBreak(name());
	return {
		field,
		check: () => {
			const now = name().trim();
			if (now === '' && (typed() || needed())) field.fail(none);
			else if (typed() && holdsBreak(now)) field.fail('Put the name on one line.');
			return field.failed ? field : null;
		},
	};
}
