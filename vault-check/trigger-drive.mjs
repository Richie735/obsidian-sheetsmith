/*
 * **Pressing a reset trigger on the runner's sheet and reading what it wrote**,
 * whichever door started it: the header's **Reset triggers** menu
 * (`checks/placed-trigger-buttons.mjs`) or the **Start a reset trigger**
 * command (`checks/reset-triggers-command.mjs`). Shared so the confirmation,
 * **Apply**, the undo notice and its **Undo**, and the fixture's four trigger
 * names are one copy, on `compare-drive.mjs`'s precedent.
 *
 * Both checks run on the same fixture, `Characters/Ilse.md` on `Trigger buttons
 * variations`, whose recipe is in `checks/placed-trigger-buttons.mjs`. The note
 * read and written is the runner's own, `ctx.note`.
 */

import { clickAt, noteBytes, OPEN_BOUND_MS, until, WRITE_BOUND_MS } from './drive.mjs';

/** The fixture layout's triggers, in its order. */
export const TRIGGERS = ['Long rest', 'Clear stress', 'Downtime', 'Unbound'];
/** What choosing *Unbound* says, from either door (`view/trigger-menu.ts` `unboundReason`). */
export const REASON = 'Nothing on this sheet resets on Unbound.';

/** The open confirmation. */
export const MODAL = `document.querySelector('.modal-container')`;
/** The confirmation's **Apply**. */
export const APPLY = `${MODAL}?.querySelector('.mod-warning')`;
/** Every notice offering to undo an applied trigger. */
export const UNDO = `[...document.querySelectorAll('.notice')].filter((el) => el.textContent.includes('applied.'))`;

/** The open confirmation's text, once one is open. */
export const confirmation = (ctx) =>
	until(() => ctx.evaluate(`${MODAL}?.textContent ?? null`), OPEN_BOUND_MS, 'No confirmation opened.');

/** A fenced value in the note on disk, by section label and key. */
export function stored(ctx, label, key) {
	const text = noteBytes(ctx, ctx.note).toString('utf8');
	const section = text.split(`## ${label}\n`)[1]?.split('\n## ')[0] ?? '';
	return section.match(new RegExp(`^${key}: (.*)$`, 'm'))?.[1] ?? null;
}

/** Press **Apply**, and wait for the note on disk to change. */
export async function apply(ctx) {
	const before = noteBytes(ctx, ctx.note);
	await clickAt(ctx, APPLY, 'Apply');
	await until(() => !noteBytes(ctx, ctx.note).equals(before), WRITE_BOUND_MS, 'Apply wrote nothing.');
}

/** Press the latest **Undo** for real, and wait for the note to be back as the run found it. */
export async function undo(ctx) {
	await clickAt(ctx, `${UNDO}.at(-1)?.querySelector('a.sheetsmith-notice-action')`, 'Undo');
	await until(() => noteBytes(ctx, ctx.note).equals(ctx.original), WRITE_BOUND_MS, 'Undo did not put the note back.');
}
