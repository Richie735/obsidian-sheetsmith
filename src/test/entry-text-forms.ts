/*
 * The table of `docs/features/safe-entry-text.md`, **Before and after**, a row
 * each: what an entry holds, what a reader gets, and what is counted for the
 * preview's notes. Read by the rule's own test, by the test that the independent
 * reader is not blind, and by the harness.
 */

import type { TextChanges } from '../types';

export interface EntryTextForm {
	/** The row's own name, which its test finds it by. A row that shows several forms has a case for each. */
	readonly form: string;
	readonly before: string;
	readonly after: string;
	readonly counts?: Partial<TextChanges>;
	/** Whether the raw form runs or loads something where the independent reader can see it. */
	readonly live: boolean;
}

export const WEB = 'https://h.example';

const row = (form: string, before: string, after: string, counts: Partial<TextChanges> = {}, live = true): EntryTextForm => ({
	form,
	before,
	after,
	counts,
	live,
});
/** A form that stays, byte for byte. */
const same = (form: string, text: string): EntryTextForm => row(form, text, text, {}, false);

export const ENTRY_TEXT_FORMS: readonly EntryTextForm[] = [
	row('Backtick block', '```dataviewjs\nrun()\n```', '```\nrun()\n```', { blocks: 1 }),
	row('Tilde block', '~~~js title\nrun()\n~~~', '~~~\nrun()\n~~~', { blocks: 1 }),
	row('Longer fence', '````js\nrun()\n````', '````\nrun()\n````', { blocks: 1 }),
	row('In a quote or callout', '> [!note]\n> ```js\n> run()\n> ```', '> [!note]\n> ```\n> run()\n> ```', { blocks: 1 }),
	row('In a list', '- ```js\n  run()\n  ```', '- ```\n  run()\n  ```', { blocks: 1 }),
	row('Deeper in a list', '1. - > ~~~js\n     > run()\n     > ~~~', '1. - > ~~~\n     > run()\n     > ~~~', { blocks: 1 }),
	row('Inside another block', '````\n```js\n````', '````\n\\```js\n````', {}, false),
	row('Indented four columns, outside a list', 'a\n\n    ```js', 'a\n\n    \\```js', {}, false),
	row('`sheet` block', '```sheet\na: 1\n```', '```\na: 1\n```', { blocks: 1 }),
	same('Block with no language', '```\na\n```'),
	row('Inline code in three backticks at a line start', '```js a``` b', '`js a` b', {}, false),
	row('Plain block that starts with a query', '```\n$= dv.x\n```', '```\n\\$= dv.x\n```', { blocks: 1 }),
	row('Plain block that starts with a query', '```\n= 1 + 1\n```', '```\n\\= 1 + 1\n```', { blocks: 1 }),
	same('Inline code', '`dice: 8d6`'),
	same('Inline code before an equals sign', '`AC` = 15'),
	row('Inline query', '`= 1 + 1`', '`\\= 1 + 1`', { queries: 1 }),
	row('Inline JavaScript', '`$= dv.x`', '`\\$= dv.x`', { scripts: 1 }),
];

/** One text with something for every note a preview can hold, and ordinary text beside it. */
export const STRAY_TEXT = [
	'Salt and driftwood, with `AC` = 15.',
	'![[map.png|40]]',
	'```dataviewjs\nrun()\n```',
	'High water at `$= dv.tide`, low at `= this.tide`.',
].join('\n\n');

export const STRAY_TEXT_SAFE = [
	'Salt and driftwood, with `AC` = 15.',
	'![[map.png|40]]',
	'```\nrun()\n```',
	'High water at `\\$= dv.tide`, low at `\\= this.tide`.',
].join('\n\n');

export const STRAY_NOTES = [
	'1 code block is shown as plain code.',
	'1 inline Dataview script will not run.',
	'1 inline Dataview query will not run.',
];
