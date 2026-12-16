/*
 * Choosing one of a sheet's reset triggers from a list
 * (`docs/features/placed-trigger-buttons.md` § The menu,
 * `docs/features/reset-triggers-command.md` § Design 4). That is three things
 * which are one rule: what an unbound trigger says (`unboundReason`), what
 * choosing any trigger does (`runTrigger`), and the **Reset triggers** header
 * action's menu, which lists every declared trigger in the layout's order and
 * runs that rule on each item. The command's chooser (`trigger-chooser.ts`)
 * draws its own rows but reads the sentence and the choice from here, so a
 * trigger chosen from either list does the same thing. The view owns the
 * action, its visibility and where the menu opens.
 *
 * **Why `runTrigger` and `unboundReason` are not in a module of their own.**
 * Split out, they would be a few lines that the menu imports straight back,
 * since it draws the sentence under an unbound name and runs the choice on
 * every item. And `trigger-menu.test.ts` reads `unboundReason` from here, so
 * this module would re-export it only so that test still finds it. That shim
 * is the same reading split across two files. Revisit if a third list, or a
 * list that is not drawn here, comes to choose triggers.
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
 * Choose `name`: press it where anything on the sheet binds to it, and
 * otherwise say why it does nothing, planning, confirming and writing nothing.
 * The one spelling of "an unbound trigger runs nothing", for the menu's items
 * and the chooser's rows alike.
 */
export function runTrigger(context: TriggerContext, name: string): void {
	if (context.binds(name)) context.press(name);
	else new Notice(unboundReason(name));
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
 *   plans nothing, confirms nothing and writes nothing (`runTrigger`). **Not
 *   `setDisabled`**, which 1.15.1's menu passes over from the keyboard, so the
 *   reason would be out of reach of anyone not using a pointer (the owner's
 *   ruling at the land stop, `docs/features/placed-trigger-buttons.md` § The
 *   menu).
 */
export function triggerMenu(context: TriggerContext): Menu {
	const menu = new Menu();
	menu.setNoIcon();
	menu.setUseNativeMenu(false);
	for (const name of context.declared) {
		menu.addItem((item) => {
			if (context.binds(name)) {
				item.setTitle(name).onClick(() => runTrigger(context, name));
				return;
			}
			item.setTitle(
				createFragment((fragment) => {
					fragment.createSpan({ cls: 'sheetsmith-trigger-name', text: name });
					fragment.createSpan({ cls: 'sheetsmith-trigger-reason', text: unboundReason(name) });
				}),
			).onClick(() => runTrigger(context, name));
		});
	}
	return menu;
}
