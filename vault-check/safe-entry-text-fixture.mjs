/*
 * The safe entry text check's vault fixture, from the recipe in
 * `docs/features/safe-entry-text.md` § The vault fixture, and the command that
 * writes it into the throwaway vault:
 *
 *     node vault-check/safe-entry-text-fixture.mjs
 *
 * On `compendium-fixture.mjs`'s terms: over nothing already there, and into no
 * vault but the one `SHEETSMITH_TEST_VAULT` names.
 *
 * **Every form is written twice from one place**: as an entry's text, which must
 * do nothing, and as text typed by hand in the note, which must do something, or
 * a check that sees nothing proves nothing. The two differ in one word, `entry`
 * or `control`, in each address and in each block's own source.
 *
 * **Every web address is this computer's own.** The files as built name a port
 * no browser will open, and a check writes them again with the port it listens on.
 */

import { buildFixture, isCommand, record } from './compendium-fixture.mjs';

export const NOTE = 'Characters/Safe entry text.md';
export const LAYOUT = 'Sheetsmith layouts/Safe entry text.sheetsmith';
export const FOLDER = 'Sheetsmith compendiums/Driftwood';
export const SYSTEM_JSON = `${FOLDER}/system.json`;
export const STRAYS = `${FOLDER}/strays.json`;
export const PICTURE = 'Attachments/safe-entry-text.png';
/** The game and its book, by name and by id. */
export const GAME = 'Driftwood';
export const BOOK = 'driftwood/strays';
export const LIST = 'Scraps';

/** The language only a check's own handler answers to. */
export const PROBE = 'sheetsmith-probe';

/** A small plain picture, which is also what the check's server answers with. */
export const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
	'base64',
);

/** The port the files are built with, which every browser refuses, and the run they are built for. */
const UNUSED = { port: 9, run: 'built' };

/**
 * One form: the text, whether a reader is left a link for each web address in
 * it, and how many of the vault's pictures it shows.
 */
const form = (id, text, { link = false, pictures = 0 } = {}) => ({ id, text, link, pictures });

/**
 * Every form by its entry, as `mark` holds it: `entry` or `control`. In the order
 * the picker lists the entries, which is the order it adds them in.
 *
 * `web(id)` is an address the check can see a request for, and `said(id)` the
 * words a block or a query is known by where it runs.
 */
function groups(mark, { port, run }) {
	const web = (id, end = 'png') => `http://127.0.0.1:${port}/${mark}/${id}-${run}.${end}`;
	const said = (id) => `${mark} ${id}`;
	const linked = { link: true };
	return {
		Blocks: [
			form('blocks-backtick', `\`\`\`${PROBE}\n${said('blocks-backtick')}\n\`\`\``),
			form('blocks-tilde', `~~~${PROBE} title\n${said('blocks-tilde')}\n~~~`),
			form('blocks-long', `\`\`\`\`${PROBE}\n${said('blocks-long')}\n\`\`\`\``),
			form('blocks-callout', `> [!note]\n> \`\`\`${PROBE}\n> ${said('blocks-callout')}\n> \`\`\``),
			form('blocks-html', `<pre><code class="language-${PROBE}">${said('blocks-html')}</code></pre>`),
			form('blocks-script', `\`\`\`\n$= "${said('blocks-script')}"\n\`\`\``),
			form('blocks-query', `\`\`\`\n= "${said('blocks-query')}"\n\`\`\``),
			// Three that readers of markdown may not agree about. The first after a paragraph, since a list would take it in.
			form('blocks-indented', `A paragraph.\n\n    \`\`\`${PROBE}\n    ${said('blocks-indented')}\n    \`\`\``),
			form('blocks-list', `A paragraph.\n\n- \`\`\`${PROBE}\n  ${said('blocks-list')}\n  \`\`\``),
			form('blocks-one-line', `A paragraph.\n\n\`\`\`${PROBE} ${said('blocks-one-line')}\`\`\` in a line.`),
			form('blocks-footnote', `A footnote.[^${mark}]\n\n[^${mark}]: \`\`\`${PROBE}\n    ${said('blocks-footnote')}\n    \`\`\``),
		],
		Halves: [form('halves', `![The coast](${web('halves')})`, linked)],
		Inline: [
			form('inline-query', `High water at \`= "${said('inline-query')}"\`.`),
			form('inline-script', `Low water at \`$= "${said('inline-script')}"\`.`),
			form('inline-html-query', `Wind at <code>= "${said('inline-html-query')}"</code>.`),
			form('inline-html-script', `Fog at <code>&#36;= "${said('inline-html-script')}"</code>.`),
		],
		'Math and commands': [
			form('math-bbox', `$\\bbox[background: url(${web('math-bbox')})]{x}$`),
			form('math-style', `$\\style{background: url(${web('math-style')})}{x}$`),
			form('math-command', '<% tp.date.now() %>'),
		],
		Named: [form('named-text', 'The forms are in its name.')],
		Pictures: [
			form('pictures-web', `![The coast](${web('pictures-web')})`, linked),
			form('pictures-size', `![The coast|40](${web('pictures-size')})`, linked),
			form('pictures-bare', `![](${web('pictures-bare')})`, linked),
			form('pictures-page', `![](${web('pictures-page', 'html')})`, linked),
			form('pictures-encoded', `![The coast](${web('pictures-encoded').replace(':', '&#58;')})`, linked),
			form('pictures-slashes', `![The coast](${web('pictures-slashes').replace('http:', '')})`),
			form('pictures-embed', `![[${web('pictures-embed')}]]`, linked),
			form('pictures-linked', `[![The coast](${web('pictures-linked')})](${web('pictures-target', 'html')})`, linked),
			form('pictures-comment', `!%%x%%[The coast](${web('pictures-comment')})`, linked),
			form('pictures-file', `![The cave](file:///${mark}/pictures-file.png)`),
			form('pictures-script', `![The cave](javascript:${mark}())`),
			form('pictures-app', `![The cave](obsidian://${mark}/pictures-app)`),
			form('pictures-vault', `![[safe-entry-text.png|40]] ![Driftwood|40](${PICTURE})`, { pictures: 2 }),
		],
		Plain: [
			form('plain-links', '[A chart](https://example.com/chart) and [[A tide table]], with `dice: 8d6` and `AC` = 15.'),
			form('plain-html', 'H<sub>2</sub>O, in two<br>lines.'),
			form('plain-picture', '![[safe-entry-text.png|40]]', { pictures: 1 }),
		],
		References: [
			form('references-web', `![The coast][${mark}-web]\n\n[${mark}-web]: ${web('references-web')}`, linked),
			form('references-short', `![${mark}-short]\n\n[${mark}-short]: ${web('references-short')}`, linked),
			form('references-file', `![The cave][${mark}-file]\n\n[${mark}-file]: file:///${mark}/references-file.png`),
			form('references-vault', `![Driftwood|40][${mark}-vault]\n\n[${mark}-vault]: ${PICTURE}`, { pictures: 1 }),
		],
		Tags: [
			form('tags-img', `<img src="${web('tags-img')}" alt="The coast">`, linked),
			form('tags-srcset', `<img srcset="${web('tags-srcset')} 1x">`, linked),
			form('tags-iframe', `<iframe src="${web('tags-iframe', 'html')}"></iframe>`, linked),
			form('tags-video', `<video poster="${web('tags-video')}" controls></video>`, linked),
			form('tags-audio', `<audio src="${web('tags-audio', 'mp3')}" controls></audio>`, linked),
			form('tags-source', `<video><source src="${web('tags-source', 'mp4')}"></video>`, linked),
			form('tags-object', `<object data="${web('tags-object', 'html')}"></object>`, linked),
			form('tags-embed', `<embed src="${web('tags-embed', 'html')}">`, linked),
			form('tags-input', `<input type="image" src="${web('tags-input')}">`, linked),
			form('tags-link', `<link rel="stylesheet" href="${web('tags-link', 'css')}">`, linked),
			form('tags-sheet', `<style>@import url(${web('tags-sheet', 'css')});</style>`),
			form('tags-svg', `<svg><image href="${web('tags-svg')}" width="20" height="20"/></svg>`, linked),
			form('tags-style', `<div style="background: url(${web('tags-style')})">Washed up</div>`, linked),
			form('tags-background', `<table><tr><td background="${web('tags-background')}">Washed up</td></tr></table>`, linked),
			form('tags-script', `<iframe src="javascript:${mark}()"></iframe>`),
			// One tag in two blocks, which a browser joins. Last, and closed, so it takes in none of the others.
			form('tags-split', `<div\n\n</p style="height: 40px; background: url(${web('tags-split')})">Washed up</div>`),
		],
	};
}

/** The name that holds what a name can: each part of it known by its own address or words. */
const named = (mark, { port, run }) =>
	`Named ![The coast](http://127.0.0.1:${port}/${mark}/named-web-${run}.png) \`= "${mark} named-query"\` \`$= "${mark} named-script"\` <% tp.x %>`;

/** What each entry's preview says of its text and its name, in the picker. */
export const SAID = {
	Blocks: ['8 code blocks are shown as plain code.'],
	Inline: ['2 inline Dataview scripts will not run.', '2 inline Dataview queries will not run.'],
	Pictures: ['8 web pictures or embeds are shown as links.', '3 pictures or embeds do not show.'],
	References: ['2 web pictures or embeds are shown as links.', '1 picture or embed does not show.'],
	Tags: ['13 web pictures or embeds are shown as links.', '4 HTML tags are shown as text.'],
	'Math and commands': ['2 math commands are shown as text.', '1 Templater command will not run.'],
	Halves: ['1 web picture or embed is shown as a link.'],
	Named: [
		'1 inline Dataview script will not run.',
		'1 inline Dataview query will not run.',
		'1 web picture or embed is shown as a link.',
		'1 Templater command will not run.',
	],
	Plain: [],
};

/** What one entry holds, and what the check looks for where it is drawn. */
export function entries(values = UNUSED) {
	return Object.entries(groups('entry', values)).map(([group, forms]) => ({
		group,
		id: group.toLowerCase().replaceAll(' ', '-'),
		name: group === 'Named' ? named('entry', values) : group,
		forms,
		/** The words of the text, before it is made safe. */
		raw: forms.map(({ text }) => text).join('\n\n'),
	}));
}

/** One record typed by hand for each entry, with the same forms. */
export const controls = (values = UNUSED) =>
	Object.entries(groups('control', values)).map(([group, forms]) => ({
		group,
		name: group === 'Named' ? named('control', values) : `${group}, by hand`,
		forms,
	}));

/** What picking every entry adds to the end of the note, by the rule it is given. */
export const picked = ({ safeName, safeText }, values = UNUSED) =>
	entries(values)
		.map(({ id, name, raw }) => `\n${record(safeName(name).text, ['Reach: Near', `Compendium entry: strays/${id}`], safeText(raw).text)}`)
		.join('');

const LAYOUT_JSON = {
	name: 'Safe entry text',
	columns: 12,
	compendium: { system: 'driftwood' },
	components: [
		{
			id: 'scraps',
			type: 'record-set',
			label: LIST,
			position: { col: 1, row: 1, width: 12, height: 14 },
			recordName: 'Scrap',
			compendiumKind: 'scrap',
			compendiumBody: '{text}\n\n{first}{second}',
			fields: [{ key: 'Reach', type: 'text', from: 'reach' }],
		},
	],
};

const SYSTEM = {
	system: { id: 'driftwood', name: GAME },
	kinds: [
		{
			id: 'scrap',
			name: 'Scrap',
			fields: [
				{ id: 'reach', name: 'Reach', type: 'text' },
				{ id: 'text', name: 'Text', type: 'prose' },
				{ id: 'first', name: 'First half', type: 'prose' },
				{ id: 'second', name: 'Second half', type: 'prose' },
			],
		},
	],
};

/** An entry's fields: its text whole, or in two halves that only the layout's template joins. */
function fieldsOf({ group, raw }) {
	if (group !== 'Halves') return { reach: 'Near', text: raw };
	const at = raw.indexOf('](') + 1;
	return { reach: 'Near', first: raw.slice(0, at), second: raw.slice(at) };
}

const json = (value) => `${JSON.stringify(value, null, '\t')}\n`;

/** Every fixture file by its vault path, as text or as bytes. */
export function fixtureFiles(values = UNUSED) {
	const strays = {
		book: { id: 'strays', name: 'Strays' },
		entries: entries(values).map((one) => ({ id: one.id, kind: 'scrap', name: one.name, fields: fieldsOf(one) })),
	};
	const held = controls(values).map(({ name, forms }) => record(name, ['Reach: Near'], forms.map(({ text }) => text).join('\n\n')));
	return {
		[SYSTEM_JSON]: json(SYSTEM),
		[STRAYS]: json(strays),
		[LAYOUT]: json(LAYOUT_JSON),
		[NOTE]: `---\nsheet-layout: Safe entry text\n---\n\n## ${LIST}\n\n${held.join('\n')}`,
		[PICTURE]: PNG,
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
