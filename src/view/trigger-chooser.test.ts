// @vitest-environment happy-dom
/*
 * The **Start a reset trigger** chooser (`docs/features/reset-triggers-command.md`
 * § Design 4), read without standing up a sheet view or a plugin.
 *
 * Driven through `getSuggestions`, `renderSuggestion` and `onChooseSuggestion`,
 * the app's own public surface, typed by the real `obsidian` declarations: the
 * position `layout-picker.test.ts` takes. What the command offers and what a
 * choice writes into a note is `reset-trigger-command.test.ts`'s.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App, Notice } from '../test/obsidian-stub';
import { chooseTrigger, TriggerModal } from './trigger-chooser';
import { TriggerContext } from './trigger-context';
import { unboundReason } from './trigger-menu';

const DECLARED = ['Short rest', 'Long rest', 'Dawn', 'Unbound'];
const BOUND = ['Short rest', 'Long rest', 'Dawn'];

let pressed: string[];

function context(declared = DECLARED, bound = BOUND): TriggerContext {
	return {
		declared,
		binds: (name) => bound.includes(name),
		press: (name) => void pressed.push(name),
	};
}

const open = (given = context()): TriggerModal => chooseTrigger(new App() as never, given);

/** One row as the app would draw it into its suggestion list. */
function row(modal: TriggerModal, name: string): HTMLElement {
	const el = document.createElement('div');
	modal.renderSuggestion(name, el);
	return el;
}

beforeEach(() => {
	pressed = [];
	Notice.messages = [];
});

afterEach(() => {
	document.body.replaceChildren();
});

describe('the trigger chooser', () => {
	it('opens, with its placeholder, as the modal it hands back', () => {
		const modal = open();
		expect(document.body.contains(modal.containerEl)).toBe(true);
		expect(modal.inputEl.placeholder).toBe('Choose a reset trigger');
	});

	it('lists every declared trigger in the layout’s order on an empty query', () => {
		expect(open().getSuggestions('')).toEqual(DECLARED);
		expect(open().getSuggestions('   ')).toEqual(DECLARED);
	});

	it('filters by name, case-insensitively, and never by the reason’s words', () => {
		const modal = open();
		expect(modal.getSuggestions('REST')).toEqual(['Short rest', 'Long rest']);
		expect(modal.getSuggestions(' dawn ')).toEqual(['Dawn']);
		// Words only the unbound row's reason holds.
		expect(modal.getSuggestions('sheet')).toEqual([]);
		expect(modal.getSuggestions('nothing')).toEqual([]);
	});

	it('draws a bound row as its name alone and an unbound one with its reason, in the app’s classes only', () => {
		const modal = open();
		const bound = row(modal, 'Long rest');
		expect(Array.from(bound.children).map((child) => [child.tagName, child.className, child.textContent])).toEqual([
			['DIV', 'suggestion-title', 'Long rest'],
		]);
		const unbound = row(modal, 'Unbound');
		expect(Array.from(unbound.children).map((child) => [child.tagName, child.className, child.textContent])).toEqual([
			['DIV', 'suggestion-title', 'Unbound'],
			['SMALL', 'suggestion-note', unboundReason('Unbound')],
		]);
		for (const el of [bound, unbound]) {
			const classes = Array.from(el.querySelectorAll('*')).flatMap((child) => Array.from(child.classList));
			expect(classes.length).toBeGreaterThan(0);
			expect(classes.filter((name) => name.startsWith('sheetsmith-'))).toEqual([]);
		}
	});

	it('presses a bound trigger by its name, and says an unbound one’s reason without pressing', () => {
		const modal = open();
		modal.onChooseSuggestion('Unbound');
		expect(pressed).toEqual([]);
		expect(Notice.messages).toEqual(['Nothing on this sheet resets on Unbound.']);
		modal.onChooseSuggestion('Long rest');
		expect(pressed).toEqual(['Long rest']);
		expect(Notice.messages).toHaveLength(1);
	});
});
