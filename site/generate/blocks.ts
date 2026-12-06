/*
 * A page's two code blocks: the example's layout file with the documented
 * entry highlighted, and the character note as the example starts. Under the
 * layout block go the sentences on what every entry carries and on what this
 * component's `id` and `label` are, read off the component itself, and the one
 * on how to paste the block into the editor.
 *
 * Real markdown fences rather than data handed to a Vue component, so Shiki
 * colors them, VitePress gives them its copy button, and the highlight range is
 * written into the fence itself (`docs/features/user-docs-site.md`).
 */

import { serialiseLayout } from '../../src/parse/layout';
import { NEW_LAYOUT_LABEL } from '../../src/editor/new-layout';
import { componentDisplayName } from '../../src/editor/component-name';
import { publishesAnything } from '../../src/editor/published-names';
import { getComponent } from '../../src/components';
import { AGGREGATE_NAMES } from '../../src/formula/expression';
import { publishedEntries } from '../../src/formula/modifier-targets';
import { vocabularySource } from '../../src/formula/vocabulary';
import { isContainer } from '../../src/types';
import { walkLayout } from '../../src/view/grid-cells';
import type { Example } from '../samples/example';
import { bodiesOf, layoutOf, noteText } from '../samples/files';
import { listed } from './settings-table';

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

/** What every entry carries and the settings table leaves out, true of any component. */
export const ENTRY_KEYS = 'Every entry also carries an `id`, a `label` and a `position` on the grid, which the settings table below leaves out.';

/**
 * A display name with its article: *a Pool*, *an Image*. The same rule as
 * `aType` in `src/editor/paste.ts`, which is not exported and which this branch
 * may not change; `blocks.test.ts` holds the two spellings equal.
 */
export function withArticle(name: string): string {
	return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}

/** The aggregates as prose names them, from the evaluator's own list: *`sum()` and `count()`*. */
function aggregates(): string {
	return listed(AGGREGATE_NAMES.map((name) => `\`${name}()\``));
}

/**
 * What the documented entry's `id` and `label` are, read off the component
 * rather than said once for all of them (`docs/features/user-docs-site.md`, the
 * fifth addendum). The `id` half reads the assembly the layout editor's own
 * published-name inventory reads (`vocabularySource`, `publishedEntries`,
 * `publishesAnything`), so the page and the editor cannot disagree about what
 * a component publishes: the whole name where it publishes one under its bare
 * id, the first half where it publishes only `<id>.<member>` names, the first
 * argument of an aggregate where it has rows, and nothing a formula reads where
 * it has none of these. The `label` is a heading in the note only where the
 * component is not a container, and on the sheet unless the entry hides it.
 */
export function entrySentences(example: Example): string {
	const id = example.documented;
	if (id === undefined) return ENTRY_KEYS;
	const config = walkLayout(layoutOf(example).components).find((one) => one.config.id === id)?.config;
	const component = config === undefined ? undefined : getComponent(config.type);
	if (config === undefined || component === undefined) throw new Error(`No component "${id}" to describe.`);
	const name = componentDisplayName(config.type);
	const label = config.label;

	const source = vocabularySource(config, component);
	const names = publishedEntries(source);
	const members = names.filter((one) => one.key !== undefined);
	let said: string;
	if (!publishesAnything(source)) {
		said = `Here \`${id}\` names ${label} in the layout only: ${withArticle(name)} publishes nothing, so no formula reads it.`;
	} else if (names.some((one) => one.key === undefined)) {
		said = `Here \`${id}\` is the name formulas read ${label} by.`;
	} else if (members.length > 0) {
		const first = `\`${members[0]?.name ?? ''}\``;
		said = source.rows
			? `Here \`${id}\` is the first half of every name ${label} publishes, as ${first}, and the first argument ${aggregates()} take to read its rows.`
			: `Here \`${id}\` is the first half of every name ${label} publishes, as ${first}.`;
	} else {
		said = `Here \`${id}\` is the first argument ${aggregates()} take to read the rows of ${label}.`;
	}

	// The control's own label, read off the spec; no clause where the spec has none.
	const hider = component.configFields.find((field) => field.key === 'hideLabel')?.label;
	const hidden = (config as { hideLabel?: boolean }).hideLabel === true && hider !== undefined;
	let heading: string;
	if (isContainer(component)) {
		heading = hidden
			? `Its \`label\`, ${label}, would head it on the sheet, but **${hider}** is on here, and ${withArticle(name)} has no section in the note.`
			: `Its \`label\`, ${label}, is its heading on the sheet, and ${withArticle(name)} has no section in the note.`;
	} else {
		heading = hidden
			? `Its \`label\`, ${label}, is its heading in the note, and **${hider}** keeps it off the sheet here.`
			: `Its \`label\`, ${label}, is its heading on the sheet and in the note.`;
	}
	return [ENTRY_KEYS, said, heading].join(' ');
}

/** The layout block, then the sentences that say how to read it and use it. */
export function layoutBlock(example: Example): string {
	return [layoutFence(example), entrySentences(example), '', TRY_IT, ''].join('\n');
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
