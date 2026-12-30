/*
 * The arrow keys of a strip of tabs: Left and Right open the next one and take
 * focus to it, going round at the ends (`docs/UI.md` §9).
 *
 * **One copy for both strips**, the sheet's (`components/tab-set.ts`) and that over
 * a book of the compendium editor, which cannot import a component. Enter and Space
 * are a button's own, and each tab is a Tab stop, so there is no roving index here.
 */

/** Hear the arrows on `tab`, the one at `index` of `count`. */
export function onTabArrows(tab: HTMLElement, index: number, count: number, open: (index: number) => void): void {
	tab.addEventListener('keydown', (event: KeyboardEvent) => {
		const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (step === 0) return;
		event.preventDefault();
		open((index + step + count) % count);
	});
}
