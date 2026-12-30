/*
 * How much of a scroller's top its sticky row covers, for the stylesheet
 * (`docs/UI.md` §4, a control focused behind a sticky row is scrolled clear of it).
 *
 * A control focused with the keyboard is scrolled into the scroller, whose top a
 * sticky row covers, so without this it can land behind that row. The room to
 * leave is the row's own height, which no fixed number is: the compendium
 * editor's head takes a line more with a question waiting, and twice its height
 * at a large text size. So it is measured, and the stylesheet reads it.
 *
 * **And whether anything is behind that row**, which is when it needs an edge: at rest
 * nothing is, and a line under it would only part it from what it is of. The class says
 * so, and the stylesheet draws the line in room that is always there.
 *
 * It writes one custom property and that class, which change the size of nothing it
 * watches, so an observer calling it cannot loop. **One for the editor**, over the
 * table's row and the page's: whoever draws a row says which it is, and the editor
 * closes it (`docs/PATTERNS.md` §5).
 */

import { resizeObserverOf } from '../view/headline-fit';

export interface CoveredTop {
	/** Watch the row `scroller` was drawn with last, or none where nothing sticks to its top. */
	watch: (scroller: HTMLElement, row: HTMLElement | null) => void;
	stop: () => void;
}

/** On the row while it is stuck, with what scrolled up behind it. */
export const STUCK = 'is-stuck';

export function createCoveredTop(root: HTMLElement): CoveredTop {
	const rows = new Map<HTMLElement, HTMLElement>();
	const mark = (scroller: HTMLElement): void => {
		const row = rows.get(scroller);
		row?.toggleClass(STUCK, scroller.scrollTop > 0 && row.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 0.5);
	};
	const heard = new Map<HTMLElement, () => void>();
	const measure = (scroller: HTMLElement): void => {
		const row = rows.get(scroller);
		const height = row === undefined ? 0 : Math.ceil(row.getBoundingClientRect().height);
		scroller.style.setProperty('--sheetsmith-covered-top', `${height}px`);
		mark(scroller);
	};
	const Observer = resizeObserverOf(root);
	const observer = Observer === undefined ? null : new Observer(() => {
		for (const scroller of rows.keys()) measure(scroller);
	});
	return {
		watch(scroller, row) {
			const before = rows.get(scroller);
			if (before !== undefined && before !== row) observer?.unobserve(before);
			if (row === null) rows.delete(scroller);
			else rows.set(scroller, row);
			if (!heard.has(scroller)) {
				const onScroll = (): void => mark(scroller);
				heard.set(scroller, onScroll);
				scroller.addEventListener('scroll', onScroll, { passive: true });
			}
			// At once as well: what was drawn may take focus before an observer is told.
			measure(scroller);
			if (row !== null && row !== before) observer?.observe(row);
		},
		stop() {
			observer?.disconnect();
			for (const [scroller, onScroll] of heard) scroller.removeEventListener('scroll', onScroll);
			heard.clear();
			rows.clear();
		},
	};
}
