// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import '../test/obsidian-stub';
import { FormField } from './compendium-form-field';

function field(): { field: FormField; control: HTMLTextAreaElement; said: () => string[] } {
	const into = document.createElement('div');
	document.body.replaceChildren(into);
	const made = new FormField(into, 'Range', 'range');
	const control = made.body.createEl('textarea');
	made.attach(control);
	return {
		field: made,
		control,
		said: () =>
			(control.getAttribute('aria-describedby') ?? '')
				.split(' ')
				.filter((id) => id !== '')
				.map((id) => document.getElementById(id)?.textContent ?? `nothing at ${id}`),
	};
}

it('names the control, and describes it with what is said, the error first', () => {
	const { field: made, control, said } = field();
	expect(control.labels?.[0]?.textContent).toBe('Range');
	expect(said()).toEqual([]);
	made.say('original', { text: 'Core rules says something else.', quoted: '60 feet' });
	made.say('hint', 'As the book writes it.');
	made.fail('Type a number.');
	expect(said()).toEqual(['Type a number.', 'As the book writes it.', 'Core rules says something else.']);
	expect(control.getAttribute('aria-invalid')).toBe('true');
	expect(made.failed).toBe(true);
	made.fail(null);
	made.say('hint', null);
	expect(said()).toEqual(['Core rules says something else.']);
	expect(control.hasAttribute('aria-invalid')).toBe(false);
	expect(made.failed).toBe(false);
});

it('gives a line that has a button more room, and no other line', () => {
	const { field: made } = field();
	const roomy = (): string[] => Array.from(made.el.querySelectorAll('.sheetsmith-compendium-editor-offers'), (one) => one.textContent ?? '');
	made.say('hint', 'One a line.');
	made.say('original', { text: 'Core rules says 60 feet', button: { text: 'Use this', press: () => undefined } });
	expect(roomy()).toEqual(['Core rules says 60 feetUse this']);
	made.say('original', { text: 'Core rules says nothing' });
	expect(roomy()).toEqual([]);
});

it('keeps whoever is on a line’s button on it, or on the control once the line goes', () => {
	const { field: made, control } = field();
	const press = vi.fn();
	const line = { text: 'The file says 60 feet now.', button: { text: 'Use this', name: 'Use this for Range', press } };
	made.say('now', line);
	const button = (): HTMLButtonElement | null => made.el.querySelector('button');
	button()?.focus();
	made.say('now', line);
	expect(document.activeElement).toBe(button());
	expect(button()?.getAttribute('aria-label')).toBe('Use this for Range');
	button()?.click();
	expect(press).toHaveBeenCalledOnce();
	made.say('now', null);
	expect(document.activeElement).toBe(control);
});
