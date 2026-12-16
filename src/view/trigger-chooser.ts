/*
 * The **Start a reset trigger** command's chooser
 * (`docs/features/reset-triggers-command.md` § Design 4): the active sheet's
 * declared triggers, in the layout's order, as Obsidian's own suggestion list.
 * It is the header menu's second door, for where the app draws no header: a
 * sheet docked in a sidebar, in the phone's drawer, or with **Show tab title
 * bar** off.
 *
 * Beside `trigger-menu.ts`, whose `runTrigger` and `unboundReason` it reads,
 * so a row chosen here does exactly what the same item chosen there does.
 *
 * **No styling of ours.** Only the app's `suggestion-title` and
 * `suggestion-note`, as `starters/picker.ts` draws its rows, so the chooser is
 * app chrome and nothing under `src/styles/` reaches it. The cost, accepted in
 * the spec: an unbound trigger's name is not muted as the menu's is, and the
 * reason under it is what sets the row apart.
 */

import { App, SuggestModal } from 'obsidian';
import { TriggerContext } from './trigger-context';
import { runTrigger, unboundReason } from './trigger-menu';

/**
 * The declared triggers of the render that was on screen when it opened.
 *
 * **The context is the one held at the open**, as the menu holds the one held
 * when it opened: its `press` is the view's, closed over that render's reads,
 * so the confirmation is planned from what the reader was looking at.
 */
class TriggerModal extends SuggestModal<string> {
	constructor(
		app: App,
		private readonly context: TriggerContext,
	) {
		super(app);
		this.setPlaceholder('Choose a reset trigger');
	}

	/**
	 * Over the name only, as `LayoutModal` filters. The reason is the same
	 * sentence on every unbound row, so searching it would tell the rows apart
	 * by nothing: "sheet" would match every unbound row and no bound one.
	 */
	getSuggestions(query: string): string[] {
		const wanted = query.trim().toLowerCase();
		if (wanted === '') return [...this.context.declared];
		return this.context.declared.filter((name) => name.toLowerCase().includes(wanted));
	}

	renderSuggestion(name: string, el: HTMLElement): void {
		el.createDiv({ cls: 'suggestion-title', text: name });
		if (!this.context.binds(name)) {
			el.createEl('small', { cls: 'suggestion-note', text: unboundReason(name) });
		}
	}

	onChooseSuggestion(name: string): void {
		runTrigger(this.context, name);
	}
}

/**
 * Open the chooser over `context`'s triggers.
 *
 * **It hands back the modal it opened**, which nothing in the plugin reads and
 * a test does: the app calls the choice handler, so what choosing a row does is
 * reachable only through the instance (`layout-picker.ts` `pickLayout`).
 *
 * Escape closes it and runs nothing, which is `SuggestModal`'s own behaviour.
 */
export function chooseTrigger(app: App, context: TriggerContext): TriggerModal {
	const modal = new TriggerModal(app, context);
	modal.open();
	return modal;
}

/** The modal itself, for the cases that drive its list rather than a command. */
export { TriggerModal };
