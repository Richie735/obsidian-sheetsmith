/*
 * Dataview's inline queries in a compendium entry's text, stopped by a backslash
 * (`docs/features/safe-entry-text.md`, **Dataview's inline queries**).
 *
 * Dataview takes every `code` element, trims it, and runs it where it starts with
 * `$=` or `=`. So the backslash goes wherever code could start: after a run of
 * backticks, at the start of a block, and four columns in. In doubt it is added,
 * since outside code it does not show.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { afterLine, endsInProse, OUTSIDE, opensBlock } from './open-fence';
import { Count } from './safe-text-changes';
import { LINE_START, QUERY } from './text-marks';
import { spliceText } from './text-splice';

const ONLY_RUN = new RegExp(`^${LINE_START}(?:\`{3,}|~{3,})\\s*$`);
const STARTS_WITH_QUERY = new RegExp(`^(${LINE_START})(${QUERY})`);
/** The first text after a place, where it is a query's start. */
const QUERY_NEXT = new RegExp(`[\\s>]*(${QUERY})`, 'y');
/** A heading's underline, which no query starts with. */
const UNDERLINE = /={2,}[ \t]*(?:\n|$)/y;
/** What may hide a backtick from one reader and not from another. */
const HIDES = /[\\<$%|[]/;

/** Whether every reader closes on this line each piece of inline code it opens there. */
function closesItsOwn(line: string, runs: readonly RegExpExecArray[]): boolean {
	return runs.length % 2 === 0 && runs.every(([run]) => run.length === runs[0]?.[0].length) && !HIDES.test(line);
}

/** The place of a query straight after `from`, or null. In a block nothing underlines a heading. */
function queryAfter(text: string, from: number, block = false): { at: number; script: boolean } | null {
	QUERY_NEXT.lastIndex = from;
	const sign = QUERY_NEXT.exec(text)?.[1];
	if (sign === undefined) return null;
	const at = QUERY_NEXT.lastIndex - sign.length;
	UNDERLINE.lastIndex = at;
	const alone = !block && text.slice(from, at).includes('\n') && UNDERLINE.test(text);
	return alone ? null : { at, script: sign.length === 2 };
}

/**
 * Text with no inline query in it. `lines` is false for a name, which is one line
 * of a heading and so holds no block.
 */
export function plainQueries(text: string, count: Count, lines: boolean): string {
	if (!text.includes('=')) return text;
	const places = new Set<number>();
	let state = OUTSIDE;
	let start = 0;
	/** Whether every piece of inline code since the last blank line is closed, to every reader. */
	let certain = true;
	let blankAbove = true;
	for (const line of text.split('\n')) {
		// Of spaces and tabs alone, since any other space keeps a paragraph going.
		const blank = /^[ \t]*$/.test(line);
		const runs = [...line.matchAll(/`+/g)];
		certain = blank || (certain && closesItsOwn(line, runs));
		const opens = lines && opensBlock(state, line);
		if (lines && ONLY_RUN.test(line)) {
			const query = queryAfter(text, start + line.trimEnd().length, opens);
			if (query !== null) {
				places.add(query.at);
				if (opens) count('blocks');
			}
		} else {
			runs.forEach(({ index, 0: run }, at) => {
				const query = queryAfter(text, start + index + run.length);
				const second = at % 2 === 1;
				if (query === null || (second && certain) || places.has(query.at)) return;
				places.add(query.at);
				// After a second run it is most likely text, where the backslash does not show.
				if (!second) count(query.script ? 'scripts' : 'queries');
			});
		}
		const [, before = '', sign = ''] = (lines ? STARTS_WITH_QUERY.exec(line) : null) ?? [];
		const indented = / {4}|\t/.test(before.slice(before.trimEnd().length));
		const at = start + before.length;
		if ((sign === '$=' || (sign !== '' && indented)) && !places.has(at)) {
			places.add(at);
			if (indented && blankAbove && state.open === null && !endsInProse(state, line)) count('blocks');
		}
		state = lines ? afterLine(state, line) : state;
		blankAbove = /^[\s>]*$/.test(line);
		start += line.length + 1;
	}
	return spliceText(text, [...places].map((at) => ({ start: at, end: at, replacement: '\\' })));
}
