/*
 * The type-ahead of the compendium editor, over whatever names it is given: on a
 * modifier's fields those this game's modifiers use and its variables
 * (`docs/features/compendium-entry-editor.md`, **Q6**), and on a variable's
 * **Heading** the headings in use.
 *
 * `editor/formula-suggest.ts` offers a layout's own names, and there is no layout
 * here. What is shared with it is the rule for when a list may open
 * (`ui/arm-on-typing.ts`) and which fragment a caret is in
 * (`formula/completion.ts`).
 *
 * **It is bound to a text area**, since both show a line break.
 * The app's class reads and writes one as if it were a `div`, so the two members
 * that do are overridden.
 */

import { AbstractInputSuggest, App } from 'obsidian';
import { completionAt } from '../formula/completion';
import { Armed, armOnTyping } from '../ui/arm-on-typing';

/** Whether a name takes the whole box, or the one the caret is in. */
export type SuggestMode = 'whole' | 'formula';

class CompendiumNameSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		private readonly box: HTMLTextAreaElement,
		private readonly names: () => readonly string[],
		private readonly mode: SuggestMode,
		private readonly state: Armed & { accepting: boolean },
	) {
		super(app, box as unknown as HTMLInputElement);
	}

	getValue(): string {
		return this.box.value;
	}

	setValue(value: string): void {
		this.box.value = value;
	}

	/** What is typed so far of the name at the caret, and where it sits. */
	private fragment(): { start: number; end: number; text: string } | null {
		const { value } = this.box;
		if (this.mode === 'whole') return { start: 0, end: value.length, text: value.trim() };
		const found = completionAt(value, this.box.selectionStart);
		return found === null ? null : { ...found, text: value.slice(found.start, found.end) };
	}

	protected getSuggestions(): string[] {
		if (!this.state.armed || this.state.accepting) return [];
		const typed = this.fragment()?.text.toLowerCase() ?? '';
		if (typed === '') return [];
		return this.names().filter((name) => name.toLowerCase() !== typed && name.toLowerCase().includes(typed));
	}

	renderSuggestion(name: string, el: HTMLElement): void {
		el.createSpan({ text: name });
	}

	selectSuggestion(name: string): void {
		const at = this.fragment();
		this.state.armed = false;
		if (at !== null) {
			const { value } = this.box;
			this.box.value = value.slice(0, at.start) + name + value.slice(at.end);
			this.box.setSelectionRange(at.start + name.length, at.start + name.length);
			// The form hears it as typing, and the list does not open again over it.
			this.state.accepting = true;
			this.box.dispatchEvent(new Event('input', { bubbles: true }));
			this.state.accepting = false;
		}
		this.close();
	}
}

/** Offer `names` as someone types in `box`. */
export function suggestNames(
	app: App,
	box: HTMLTextAreaElement,
	names: () => readonly string[],
	mode: SuggestMode,
): void {
	const state = { armed: false, accepting: false };
	const bound = armOnTyping(box, state, () => state.accepting);
	bound(new CompendiumNameSuggest(app, box, names, mode, state));
	box.setAttribute('aria-autocomplete', 'list');
}
