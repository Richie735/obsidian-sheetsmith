// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';
import { App } from 'obsidian';
import type { GameNames } from '../parse/compendium-modifier';
import { suggested, suggestedSaid } from '../test/compendium-editor-tab';
import { suggestNames, suggestVariables } from './compendium-name-suggest';

const NAMES = ['armor', 'armor_dexterity', 'might'];
const GAME: GameNames = {
	values: ['armor', 'armor_class', 'hp.max', 'mod.might', 'tide'],
	variables: [
		{ id: 'armor_class', name: 'Armor class', also: ['AC'] },
		{ id: 'armor', name: 'Armor', also: [] },
		{ id: 'might', name: 'Might', also: ['Força bruta'] },
		{ id: 'hp', name: 'Health', also: [] },
		{ id: '@saves', name: 'All saves', also: [] },
	],
	unlisted: ['tide'],
	bonusTypes: [],
};

beforeEach(() => document.body.replaceChildren());

interface Typed {
	box: HTMLTextAreaElement;
	heard: string[];
	type: (text: string, caret?: number) => void;
}

function boxed(suggest: (box: HTMLTextAreaElement) => void): Typed {
	const box = document.createElement('textarea');
	document.body.append(box);
	box.focus();
	const heard: string[] = [];
	box.addEventListener('input', () => heard.push(box.value));
	suggest(box);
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

const named = (): Typed => boxed((box) => suggestNames(new App(), box, () => NAMES));

function formula(names = GAME): Typed & { asked: unknown[] } {
	const asked: unknown[] = [];
	return { asked, ...boxed((box) => suggestVariables(new App(), box, () => names, (fresh) => asked.push(fresh))) };
}

it('offers the names that hold what is typed, and none that is the name already', () => {
	const { type } = named();
	expect(suggested()).toEqual([]);
	type('Arm');
	expect(suggestedSaid()).toEqual(['armor', 'armor_dexterity']);
	type('armor');
	expect(suggestedSaid()).toEqual(['armor_dexterity']);
	type('');
	expect(suggested()).toEqual([]);
});

it('takes the whole box where a name is all it holds, and is heard as typing', () => {
	const { box, heard, type } = named();
	type(' mig');
	suggested()[0]?.click();
	expect(box.value).toBe('might');
	expect(heard).toEqual([' mig', 'might']);
	// Taking one does not open the list over it.
	expect(suggested()).toEqual([]);
});

it('takes the name at the caret in a formula, and leaves the rest', () => {
	const { box, type } = formula();
	type('2 + mig + 1', 7);
	expect(suggestedSaid()).toEqual(['Might | might', 'Add "mig" as a variable']);
	suggested()[0]?.click();
	expect(box.value).toBe('2 + might + 1');
	expect(box.selectionStart).toBe('2 + might'.length);
	type('2 + ');
	expect(suggested()).toEqual([]);
});

it('takes the place of every word of a name, the longest that one answers to', () => {
	for (const [typed, caret, after] of [
		['2 + armor cl', undefined, '2 + armor_class'],
		['2 + Armor  cl + 1', 13, '2 + armor_class + 1'],
		['2 + ac', undefined, '2 + armor_class'],
		['mod.armor cl', undefined, 'mod.armor_class'],
		['hp + força br', undefined, 'hp + might'],
		['forca', undefined, 'might'],
	] as const) {
		const { box, type } = formula();
		type(typed, caret);
		suggested()[0]?.click();
		expect(box.value).toBe(after);
		document.body.replaceChildren();
	}
});

it('keeps mod. in front, and offers no group and nothing twice', () => {
	const { box, type } = formula();
	type('mod.mi');
	expect(suggestedSaid()).toEqual(['Might | might', 'Add "mi" as a variable']);
	suggested()[0]?.click();
	expect(box.value).toBe('mod.might');
	type('saves');
	expect(suggestedSaid()).toEqual(['Add "saves" as a variable']);
	type('mod.');
	expect(suggested()).toEqual([]);
});

it('offers what other modifiers use after the variables, and says which is not listed', () => {
	const { type } = formula();
	type('ti');
	expect(suggestedSaid()).toEqual(['tide | Not listed', 'Add "ti" as a variable']);
	type('hp.m');
	expect(suggestedSaid()).toEqual(['hp.max', 'Add "hp.m" as a variable']);
});

it('offers to add a name alone, which changes no text by itself', () => {
	const { box, asked, type } = formula();
	type('1 + mod.dex');
	suggested().at(-1)?.click();
	expect(box.value).toBe('1 + mod.dex');
	expect(asked).toEqual([{ start: 4, before: 'mod.', id: 'dex' }]);
	for (const [typed, caret] of [['might', undefined], ['10', undefined], ['floor(2)', 5], ['half (2)', 4], ['floor', undefined], ['when', undefined]] as const) {
		type(typed, caret);
		expect(suggestedSaid().filter((said) => said.startsWith('Add '))).toEqual([]);
	}
});

it('opens on typing and not as the box is entered', () => {
	const { box } = formula();
	box.value = 'mig';
	box.blur();
	box.focus();
	expect(suggested()).toEqual([]);
});
