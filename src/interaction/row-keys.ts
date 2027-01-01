/*
 * The arrow keys of a table whose rows each open something: Up and Down move
 * between the rows' own buttons, and stop at the ends (`docs/UI.md` §9).
 *
 * **One copy for the tables** of the compendium editor: of the entries, of all books
 * and of the variables. Enter and Space are a button's own, and each row is a Tab stop, so
 * there is no roving index here.
 */

/** Hear the arrows in `into` on whatever `rows` finds there. Up out of the first runs `over`, where there is something over them. */
export function onRowArrows(into: HTMLElement, rows: string, over?: () => void): void {
	into.addEventListener('keydown', (event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
		if (step === 0) return;
		const all = Array.from(into.querySelectorAll<HTMLElement>(rows));
		const at = all.indexOf(event.target as HTMLElement);
		if (at === -1) return;
		event.preventDefault();
		if (at + step < 0) over?.();
		else all[at + step]?.focus();
	});
}
