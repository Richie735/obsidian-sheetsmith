// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import '../test/obsidian-stub';
import { drawEntryCheck } from './entry-check';

it('puts the checkbox in the label the forced-colors mark is scoped to', () => {
	const into = document.createElement('div');
	const { el, box } = drawEntryCheck(into, 'sheetsmith-some-switch');
	expect(el.tagName).toBe('LABEL');
	expect(el.className).toBe('sheetsmith-entry-check sheetsmith-some-switch');
	expect(box.type).toBe('checkbox');
	expect(box.parentElement).toBe(el);
	el.click();
	expect(box.checked).toBe(true);
});
