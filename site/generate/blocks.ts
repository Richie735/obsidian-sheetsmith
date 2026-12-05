/*
 * A page's two code blocks: the example's layout file with the documented
 * entry highlighted, and the character note as the example starts.
 *
 * Real markdown fences rather than data handed to a Vue component, so Shiki
 * colors them, VitePress gives them its copy button, and the highlight range is
 * written into the fence itself (`docs/features/user-docs-site.md`).
 */

import { serialiseLayout } from '../../src/parse/layout';
import { NEW_LAYOUT_LABEL } from '../../src/editor/new-layout';
import type { Example } from '../samples/example';
import { bodiesOf, layoutOf, noteText } from '../samples/files';

/**
 * The words of the paste source in the **New layout** dialog, restated from
 * the literals in `src/editor/new-layout.ts`. Their home is `src/en.ts`, read
 * from both sides, but moving them there changes `main.js`, which this site's
 * branch had to leave byte-identical. So they are copies for now, and
 * `blocks.test.ts` reads that file to hold them equal (`docs/BACKLOG.md`
 * § Patterns, the row on fixed text at two sites).
 */
export const START_FROM_LABEL = 'Start from';
export const PASTE_SOURCE_LABEL = 'Pasted JSON';
/** The blank source in the same dialog, which getting started's steps name. */
export const BLANK_SOURCE_LABEL = 'A blank grid';

/** A fence one backtick longer than the longest run of backticks inside it. */
export function fenceFor(text: string): string {
	const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((run) => run[0].length));
	return '`'.repeat(Math.max(3, longest + 1));
}

/**
 * The 1-based first and last lines of the documented entry in the serialised
 * layout: the entry's opening brace in the `components` list, to its closing
 * one. Read off the text, so the range is wherever `serialiseLayout` put it.
 */
export function entryLines(serialised: string, id: string): [number, number] {
	const lines = serialised.split('\n');
	const idLine = lines.findIndex((line) => line.trim() === `"id": ${JSON.stringify(id)},`);
	if (idLine < 0) throw new Error(`No component "${id}" in the serialised layout.`);
	const indent = /^\t*/.exec(lines[idLine] ?? '')?.[0].length ?? 0;
	const brace = '\t'.repeat(indent - 1);
	let start = idLine;
	while (start > 0 && lines[start] !== `${brace}{`) start--;
	let end = idLine;
	while (end < lines.length && lines[end] !== `${brace}}` && lines[end] !== `${brace}},`) end++;
	if (lines[start] !== `${brace}{` || end >= lines.length) {
		throw new Error(`Could not find where "${id}" begins and ends in the layout.`);
	}
	return [start + 1, end + 1];
}

/**
 * The example's layout file as a `json` fence, with the documented entry's lines
 * highlighted where the example names one. A guide recipe names none: its
 * subject is the whole small layout.
 */
export function layoutFence(example: Example): string {
	const serialised = serialiseLayout(layoutOf(example));
	const fence = fenceFor(serialised);
	const range =
		example.documented === undefined ? '' : `{${entryLines(serialised, example.documented).join('-')}}`;
	return [`${fence}json${range}`, serialised.replace(/\n$/, ''), fence, ''].join('\n');
}

/** How to paste a layout block into the editor, in the **New layout** dialog's own words. */
export const TRY_IT = `To try it, copy this block, select **${NEW_LAYOUT_LABEL}** in the layout editor, set **${START_FROM_LABEL}** to **${PASTE_SOURCE_LABEL}**, and paste it.`;

/** The layout block, then the sentences that say how to read it and use it. */
export function layoutBlock(example: Example): string {
	return [
		layoutFence(example),
		'Every entry also carries an `id`, the name formulas use for it; a `label`, the heading on the sheet and in the note; and a `position` on the grid. The settings table below leaves those three out.',
		'',
		TRY_IT,
		'',
	].join('\n');
}

/** A note's text in a `markdown` fence long enough to hold its own fences. */
export function noteFence(text: string): string {
	const fence = fenceFor(text);
	return [`${fence}markdown`, text.replace(/\n$/, ''), fence, ''].join('\n');
}

/** The note as the example starts, in a fence long enough to hold its own fences. */
export function noteBlock(example: Example): string {
	return noteFence(noteText(example, bodiesOf(example)));
}
