/*
 * The **Reset triggers** header action's menu
 * (`docs/features/placed-trigger-buttons.md` § The menu): one item per
 * declared trigger, in the layout's order. Its one job is turning a render's
 * `TriggerContext` into a `Menu`. The view owns the action, its visibility and
 * where the menu opens.
 */

import { Menu, Notice } from 'obsidian';
import { TriggerContext } from './trigger-context';

/**
 * Why a trigger nothing on the sheet binds to does nothing: the line under its
 * name in the menu, and the notice choosing it raises, one sentence for both.
 */
export function unboundReason(name: string): string {
	return `Nothing on this sheet resets on ${name}.`;
}

/**
 * The menu for one press of the header action.
 *
 * - **`setNoIcon()`**: no item carries an icon, and without it the app keeps
 *   an empty icon slot that indents every name.
 * - **`setUseNativeMenu(false)`**: an unbound item is only legible with its
 *   reason on a line of its own, which an operating system menu flattens into
 *   one line of plain text. On macOS native is the app's default.
 * - **A trigger nothing binds to** is listed, muted, with the reason under its
 *   name, and stays selectable: choosing it says the reason as a notice and
 *   plans nothing, confirms nothing and writes nothing. **Not `setDisabled`**,
 *   which 1.15.1's menu passes over from the keyboard, so the reason would be
 *   out of reach of anyone not using a pointer (the owner's ruling at the land
 *   stop, `docs/features/placed-trigger-buttons.md` § The menu).
 */
export function triggerMenu(context: TriggerContext): Menu {
	const menu = new Menu();
	menu.setNoIcon();
	menu.setUseNativeMenu(false);
	for (const name of context.declared) {
		menu.addItem((item) => {
			if (context.binds(name)) {
				item.setTitle(name).onClick(() => context.press(name));
				return;
			}
			const reason = unboundReason(name);
			item.setTitle(
				createFragment((fragment) => {
					fragment.createSpan({ cls: 'sheetsmith-trigger-name', text: name });
					fragment.createSpan({ cls: 'sheetsmith-trigger-reason', text: reason });
				}),
			).onClick(() => new Notice(reason));
		});
	}
	return menu;
}
