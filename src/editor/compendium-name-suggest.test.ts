// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';
import { App } from 'obsidian';
import { suggestNames, SuggestMode } from './compendium-name-suggest';

const NAMES = ['armor', 'armor_dexterity', 'might'];

beforeEach(() => document.body.replaceChildren());

function boxed(mode: SuggestMode): { box: HTMLTextAreaElement; heard: string[]; type: (text: string, caret?: number) => void } {
	const box = document.createElement('textarea');
	document.body.append(box);
	box.focus();
	const heard: string[] = [];
	box.addEventListener('input', () => heard.push(box.value));
	suggestNames(new App(), box, () => NAMES, mode);
	return {
		box,
		heard,
		type: (text, caret = text.length) => {
			box.value = text;
			box.setSelectionRange(caret, caret);
			box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
		},
	};
}

const offered = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.suggestion-item'));

it('offers the names that hold what is typed, and none that is the name already', () => {
	const { type } = boxed('whole');
	expect(offered()).toEqual([]);
	type('Arm');
	expect(offered().map((el) => el.textContent)).toEqual(['armor', 'armor_dexterity']);
	type('armor');
	expect(offered().map((el) => el.textContent)).toEqual(['armor_dexterity']);
	type('');
	expect(offered()).toEqual([]);
});

it('takes the whole box where a name is all it holds, and is heard as typing', () => {
	const { box, heard, type } = boxed('whole');
	type(' mig');
	offered()[0]?.click();
	expect(box.value).toBe('might');
	expect(heard).toEqual([' mig', 'might']);
	// Taking one does not open the list over it.
	expect(offered()).toEqual([]);
});

it('takes the name at the caret in a formula, and leaves the rest', () => {
	const { box, type } = boxed('formula');
	type('2 + mig + 1', 7);
	offered()[0]?.click();
	expect(box.value).toBe('2 + might + 1');
	expect(box.selectionStart).toBe('2 + might'.length);
	type('2 + ');
	expect(offered()).toEqual([]);
});
