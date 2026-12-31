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
 * **A second part may stick with that row**, as the table's filters do beside the search
 * or under it. Whether it does and where it lies are the stylesheet's, so both are read
 * off what is drawn: under the row, it sticks that much lower, and only the lower of the
 * two has the edge.
 *
 * It writes custom properties and classes that change the size of nothing it watches, so
 * an observer calling it cannot loop. **One for the editor**, over the
 * table's row and the page's: whoever draws a row says which it is, and the editor
 * closes it (`docs/PATTERNS.md` §5).
 */

import { resizeObserverOf } from '../view/headline-fit';

export interface CoveredTop {
	/**
	 * Watch the row `scroller` was drawn with last, or none where nothing sticks to its
	 * top, and what may stick with it. Answers how much is covered. Only the row is
	 * observed, whose width changes with the scroller's: whoever changes the size of the
	 * other says so by calling this again.
	 */
	watch: (scroller: HTMLElement, row: HTMLElement | null, other?: HTMLElement | null) => number;
	stop: () => void;
}

/** On the row while it is stuck, with what scrolled up behind it. */
export const STUCK = 'is-stuck';
/** On what sticks with the row, where it is on its line. */
export const BESIDE = 'is-beside';

/** What is over one scroller, as it was last measured. */
interface Top {
	row: HTMLElement;
	other: HTMLElement | null;
	/** Whether the other sticks at this width, and whether that is under the row. */
	sticks: boolean;
	under: boolean;
}

export function createCoveredTop(root: HTMLElement): CoveredTop {
	const tops = new Map<HTMLElement, Top>();
	const mark = (scroller: HTMLElement): void => {
		const top = tops.get(scroller);
		if (top === undefined) return;
		const { row, other, sticks, under } = top;
		const stuck = scroller.scrollTop > 0 && row.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 0.5;
		row.toggleClass(STUCK, stuck && !under);
		other?.toggleClass(STUCK, stuck && sticks);
	};
	const heard = new Map<HTMLElement, () => void>();
	const measure = (scroller: HTMLElement): number => {
		const top = tops.get(scroller);
		const height = top === undefined ? 0 : Math.ceil(heightOf(top));
		scroller.style.setProperty('--sheetsmith-covered-top', `${height}px`);
		mark(scroller);
		return height;
	};
	const Observer = resizeObserverOf(root);
	const observer = Observer === undefined ? null : new Observer(() => {
		for (const scroller of tops.keys()) measure(scroller);
	});
	return {
		watch(scroller, row, other = null) {
			const before = tops.get(scroller)?.row;
			if (before !== undefined && before !== row) observer?.unobserve(before);
			if (row === null) tops.delete(scroller);
			else tops.set(scroller, { row, other, sticks: false, under: false });
			if (!heard.has(scroller)) {
				const onScroll = (): void => mark(scroller);
				heard.set(scroller, onScroll);
				scroller.addEventListener('scroll', onScroll, { passive: true });
			}
			// At once as well: what was drawn may take focus before an observer is told.
			const height = measure(scroller);
			if (row !== null && row !== before) observer?.observe(row);
			return height;
		},
		stop() {
			observer?.disconnect();
			for (const [scroller, onScroll] of heard) scroller.removeEventListener('scroll', onScroll);
			heard.clear();
			tops.clear();
		},
	};
}

/** How much the two cover, with the other told how far down it sticks. */
function heightOf(top: Top): number {
	const { row, other } = top;
	const first = row.getBoundingClientRect();
	top.sticks = other !== null && other.win.getComputedStyle(other).position === 'sticky';
	const its = other?.getBoundingClientRect();
	top.under = top.sticks && its !== undefined && its.width > 0 && its.left < first.right - 0.5 && its.right > first.left + 0.5;
	other?.toggleClass(BESIDE, top.sticks && !top.under);
	// Over the row by the part of a pixel, where a row behind both would show between them.
	other?.style.setProperty('--sheetsmith-sticks-at', `${top.under ? Math.floor(first.height) : 0}px`);
	return first.height + (top.under ? (its?.height ?? 0) : 0);
}
