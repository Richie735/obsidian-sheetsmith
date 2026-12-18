// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { moveKeepingFocus } from './move-keeping-focus';

describe('moveKeepingFocus', () => {
	it('puts focus back on the element a move dropped it from', () => {
		const list = document.body.createDiv();
		const first = list.createDiv();
		const second = list.createDiv();
		const field = second.createEl('input');
		field.focus();
		moveKeepingFocus(document, () => list.insertBefore(second, first));
		expect(document.activeElement).toBe(field);
		expect(list.firstElementChild).toBe(second);
		document.body.replaceChildren();
	});

	it('leaves focus where it is when the element is gone', () => {
		const field = document.body.createEl('input');
		field.focus();
		moveKeepingFocus(document, () => field.remove());
		expect(document.activeElement).not.toBe(field);
		document.body.replaceChildren();
	});
});
