/*
 * One field of a kind as a box in an entry's form: the control its type gets, and
 * what is typed in it (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * A control shows a value and never decides one: what an emptied box means, and
 * what a half-typed number is, are `parse/compendium-typed.ts`'s.
 */

import { Component, debounce } from 'obsidian';
import { changeNotes, drawInertProse, drawSaid } from '../compendium-prose';
import { canWrite, emptyValue, typedFrom, TypedValue, valueOf } from '../parse/compendium-typed';
import { safeText } from '../parse/safe-text';
import { KindField } from '../types';
import type { EntrySession } from './compendium-entry-session';
import { offerPart } from './compendium-entry-undo';
import { FormField } from './compendium-form-field';
import { BREAK_SAID, drawMenu } from './compendium-modifier-form';
import { drawListBox, drawTextBox, holdsBreak } from './compendium-text-field';

export interface ValueField {
	field: FormField;
	/** Mark what is wrong in it, and answer the field where something is. */
	check?: () => FormField | null;
	/** Let go of what it drew, before it is drawn again or its form closes. */
	close?: () => void;
}

export function drawValueField(session: EntrySession, into: HTMLElement, field: KindField): ValueField {
	const made = new FormField(into, field.name, `field-${field.id}`);
	const { typed, base } = session.draft;
	const read = valueOf(base, field);
	const held = typed.fields?.[field.id];
	const value =
		held !== undefined && held.type === field.type
			? held
			: read.value === undefined
				? (session.convertedIn(field) ?? emptyValue(field.type))
				: typedFrom(field.type, read.value);
	const type = (next: TypedValue): void => {
		made.fail(null);
		session.typeField(field.id, next);
	};
	const text = (part: { type: 'text' | 'prose' | 'number'; value: string }, lines = false): HTMLTextAreaElement => {
		const paint = (said: string): void => {
			if (!lines) made.say('break', holdsBreak(said) ? BREAK_SAID : null);
		};
		const { el } = drawTextBox(made.body, part.value, (now) => {
			paint(now);
			type({ type: part.type, value: now });
		}, { lines });
		made.attach(el);
		paint(part.value);
		return el;
	};
	switch (value.type) {
		case 'text':
			text(value);
			return { field: made };
		case 'prose':
			text(value, true);
			made.el.addClass('sheetsmith-compendium-editor-long');
			return { field: made, close: drawPreview(session, made, field) };
		case 'number': {
			const box = text(value);
			// Not a number pad: a phone's has no minus, and a value may be negative.
			box.setAttribute('inputmode', 'text');
			const check = (): FormField | null => {
				const now = session.draft.typed.fields?.[field.id];
				if (now !== undefined && !canWrite(now)) made.fail(`${field.name} is a number, such as 2 or 1.5. Correct it, or leave it empty.`);
				return made.failed ? made : null;
			};
			box.addEventListener('blur', check);
			return { field: made, check };
		}
		case 'toggle':
			drawMenu(
				made,
				[['', 'Not set'], ['yes', 'Yes'], ['no', 'No']],
				value.value === null ? '' : value.value ? 'yes' : 'no',
				(chosen) => type({ type: 'toggle', value: chosen === '' ? null : chosen === 'yes' }),
			);
			if (held !== undefined && held.type !== 'toggle') waitFor(session, made, field, held);
			return { field: made };
		case 'list': {
			const { el, boxed } = drawListBox(made.body, value.value, field.name, (items) => type({ type: 'list', value: items }));
			made.attach(el);
			made.say('break', boxed ? 'An item here holds a line break, so each item has a box of its own.' : null);
			if (!boxed) made.say('hint', 'One a line.');
			return { field: made };
		}
	}
}

/**
 * Text typed while the field held text, which yes or no has no place for: the menu
 * waits until it is let go of, or choosing would drop it without a word.
 */
function waitFor(session: EntrySession, made: FormField, field: KindField, held: TypedValue): void {
	const { value } = held;
	const menu = made.body.querySelector('select');
	if (menu !== null) menu.disabled = true;
	made.say('hint', {
		text: 'You typed this before it became yes or no. Saving keeps it in the file.',
		quoted: typeof value === 'object' && value !== null ? value.join('\n') : String(value),
		button: {
			text: 'Discard it',
			name: `Discard it, ${field.name}`,
			press: () => {
				const before = session.draft;
				session.untype(field.id);
				session.view.draw();
				offerPart(session, `Discarded what you typed in ${field.name}.`, field, `${field.name} was`, before);
			},
		},
	});
}

/** Long text as a sheet draws it, under its box, following what is typed. Answers the way to let it go. */
function drawPreview(session: EntrySession, made: FormField, field: KindField): () => void {
	const shown = made.el.createDiv({ cls: 'sheetsmith-compendium-editor-preview', attr: { hidden: '' } });
	let owner: Component | null = null;
	const render = (): void => {
		owner?.unload();
		owner = new Component();
		owner.load();
		shown.empty();
		const now = session.current(field);
		const safe = safeText(typeof now === 'string' ? now : '');
		drawSaid(shown, changeNotes(safe.changes));
		void drawInertProse(session.host.app, safe, shown.createDiv(), owner);
	};
	const later = debounce(render, 300, true);
	const button = made.beside('Preview', () => {
		shown.hidden = !shown.hidden;
		button.setAttribute('aria-pressed', String(!shown.hidden));
		if (!shown.hidden) render();
	});
	button.setAttribute('aria-pressed', 'false');
	button.setAttribute('aria-label', `Preview ${field.name}`);
	made.body.addEventListener('input', () => {
		if (!shown.hidden) later();
	});
	return () => {
		owner?.unload();
		owner = null;
	};
}
