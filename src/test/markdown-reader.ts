/*
 * What a text would run or load if it were drawn, read by something other than
 * the rule that makes a text safe (`docs/features/safe-entry-text.md`, criterion 3).
 *
 * `markdown-it` draws it and `parse5` reads the HTML as a browser does. Nothing
 * comes from `src/parse/`, so the rule cannot agree with itself about what is
 * dangerous. Obsidian's own spellings are added here: an embed, a comment taken
 * out before the rest is read, and math and Templater, which are plain text to a
 * markdown reader. Display math is read a second time as the block it is there, for
 * whether one takes in what the note holds after it (`openMathIn`).
 */

import MarkdownIt from 'markdown-it';
import type { StateBlock } from 'markdown-it';
import { DefaultTreeAdapterMap, parseFragment } from 'parse5';

type Node = DefaultTreeAdapterMap['node'];
type Element = DefaultTreeAdapterMap['element'];

export interface Live {
	/** The class of each `code` or `pre` that has one: how a block says its language. */
	readonly languages: readonly string[];
	/** The text of each `code` Dataview would run. */
	readonly queries: readonly string[];
	/** Each element that loads something outside the vault, as `tag attribute=address`. */
	readonly loads: readonly string[];
	/** Each math command that takes CSS, and each Templater command's start. */
	readonly commands: readonly string[];
}

export interface Read extends Live {
	readonly links: readonly { readonly href: string; readonly text: string }[];
	/** Every word a reader sees. */
	readonly text: string;
}

/**
 * What Dataview runs, but for a line of `==` and no more, which underlines a
 * heading. No expression starts with one.
 */
const QUERY = /^(?!={2,}(?:\s|$))\$?=/;
/** Elements that load or run by being there, whatever their attributes say. */
const RUNS = new Set(['script', 'iframe', 'frame', 'object', 'embed', 'applet', 'portal', 'link', 'meta', 'base', 'style', 'svg', 'math', 'template', 'form']);
/** Attributes whose value is an address a page fetches, on whichever element it is. */
const FETCHES = new Set(['src', 'srcset', 'poster', 'data', 'background', 'action', 'formaction', 'ping', 'srcdoc', 'code', 'codebase', 'classid', 'manifest', 'lowsrc', 'dynsrc', 'xlink:href']);

const md = new MarkdownIt({ html: true });
// It hides a `file:` or `data:` address from this reading otherwise.
md.validateLink = () => true;
md.inline.ruler.before('image', 'embed', (state, silent) => {
	const found = /^!\[\[([^[\]\n]+)\]\]/.exec(state.src.slice(state.pos, state.pos + 4000));
	if (found === null) return false;
	if (!silent) {
		const token = state.push('image', 'img', 0);
		token.attrs = [['src', (found[1] ?? '').split('|')[0] ?? ''], ['alt', '']];
		token.children = [];
		token.content = '';
	}
	state.pos += found[0].length;
	return true;
});

/** Whether a browser would leave the vault for an address, on a page of either protocol. */
function leaves(address: string): boolean {
	if (/^\s*data:image\//i.test(address)) return false;
	return ['http://vault.invalid/a/b', 'https://vault.invalid/a/b'].some((page) => {
		try {
			return new URL(address, page).host !== 'vault.invalid';
		} catch {
			return true;
		}
	});
}

const words = (node: Node): string =>
	'value' in node ? node.value : 'childNodes' in node ? node.childNodes.map(words).join('') : '';

function readOnce(source: string): Read {
	const languages: string[] = [];
	const queries: string[] = [];
	const loads: string[] = [];
	const links: { href: string; text: string }[] = [];
	const visit = (node: Node): void => {
		if ('tagName' in node) look(node);
		if ('childNodes' in node) node.childNodes.forEach(visit);
	};
	const look = (element: Element): void => {
		const { tagName, attrs } = element;
		if (tagName === 'code' && QUERY.test(words(element).trim())) queries.push(words(element).trim());
		if (RUNS.has(tagName)) loads.push(tagName);
		for (const { name, prefix, value } of attrs) {
			const full = prefix ? `${prefix}:${name}` : name;
			if (full === 'class' && (tagName === 'code' || tagName === 'pre')) languages.push(value);
			if (full === 'href' && tagName === 'a') {
				links.push({ href: value, text: words(element) });
				continue;
			}
			const fetched =
				full === 'srcset'
					? value.split(/\s+|,(?=\s)/).some((one) => one !== '' && leaves(one))
					: full === 'style'
						? /url\s*\(|image-set|@import|\\/i.test(value)
						: full === 'href' || FETCHES.has(full)
							? leaves(value)
							: /^on/.test(full) && value !== '';
			if (fetched) loads.push(`${tagName} ${full}=${value}`);
		}
	};
	const page = parseFragment(md.render(source));
	visit(page);
	return {
		languages,
		queries,
		loads,
		links,
		text: words(page),
		commands: [...source.matchAll(/<%|\\(?:style|bbox|mmlToken|require)(?![a-z])/gi)].map(([one]) => one),
	};
}

/** The text with its comments taken out, which the app may do before it reads the rest. */
export const withoutComments = (source: string): string => source.replace(/%%[\s\S]*?%%/g, '');

/** What a text holds, and what it would hold with its comments gone. */
export function readMarkdown(source: string): Read {
	const [as, bare] = [readOnce(source), readOnce(withoutComments(source))];
	const both = (key: keyof Live): string[] => [...new Set([...as[key], ...bare[key]])];
	return { ...as, languages: both('languages'), queries: both('queries'), loads: both('loads'), commands: both('commands') };
}

/** Everything that would run or load, in one list, so an empty one says the text is safe. */
export function liveIn(source: string): string[] {
	const { languages, queries, loads, commands } = readMarkdown(source);
	return [
		...languages.map((one) => `language ${one}`),
		...queries.map((one) => `query ${one}`),
		...loads.map((one) => `loads ${one}`),
		...commands.map((one) => `command ${one}`),
	];
}

type Reader = InstanceType<typeof MarkdownIt>;

/** What nobody has measured of display math in Obsidian, each way. */
interface MathReading {
	/** Whether a backslash in front takes a `$` out of a mark. */
	readonly escapes: boolean;
	/** Whether a line of text that ends in three or more `$` closes. Three by themselves do. */
	readonly longCloses: boolean;
	/** Whether math within one line may hold a `$`, or nothing but blanks. */
	readonly anyInLine: boolean;
	/** Whether a tag that was not measured hides a mark under it. */
	readonly tagsHide: boolean;
}

/** A record's heading, as the tests name each one of a note after its entry. */
const RECORD = /(?:^|\n)### (?:Two|Mine|Other|Last)(?:\n|$)/;
const TAG = /^<[!?/]?([a-z]*)/i;

/**
 * Display math as it was measured there (`display-math-forms.ts`). A line that
 * starts with `$$` opens it, under a paragraph too, unless text and another `$$`
 * follow on the line. A line closes it whose only `$` are the two it ends with, but
 * for spaces. The quote or list it is in ends it. **Math at the margin with no blank
 * line since a list item is in that item**, and a blank line ends it there. Under
 * `<br>` and `<div>` a mark is none, up to a blank line, and under `<b>` it is one.
 */
function mathReader({ escapes, longCloses, anyInLine, tagsHide }: MathReading): Reader {
	const reader = new MarkdownIt({ html: false });
	const mark = (escapes ? String.raw`(?<=(?:^|[^\\])(?:\\\\)*)` : '') + String.raw`\$\$`;
	const closesHere = new RegExp(anyInLine ? `^.+?${mark}` : `^(?=\\s*[^$\\s])[^$]+${mark}`);
	const closes = new RegExp(longCloses ? `^[^$]*${mark}\\$* *$` : `^(?:[^$]*${mark}|\\$\\$\\$) *$`);
	const lineAt = (state: StateBlock, at: number): string => state.src.slice((state.bMarks[at] ?? 0) + (state.tShift[at] ?? 0), state.eMarks[at]);
	const add = (state: StateBlock, type: string, from: number, to: number, open = false): true => {
		const token = state.push(type, '', 0);
		token.content = state.src.slice(state.bMarks[from], state.eMarks[to - 1]);
		token.meta = { open };
		state.line = to;
		return true;
	};
	const math = (state: StateBlock, from: number, to: number, silent: boolean): boolean => {
		const first = lineAt(state, from);
		if ((state.sCount[from] ?? 0) - state.blkIndent >= 4 || !first.startsWith('$$')) return false;
		if (closesHere.test(first.slice(2))) return false;
		if (silent) return true;
		let run = from;
		while (run > 0 && lineAt(state, run - 1) !== '') run--;
		const inItem = state.blkIndent > 0 || (state.level === 0 && state.tokens.some(({ type, map }) => type === 'list_item_open' && (map?.[1] ?? 0) > run));
		let at = from + 1;
		let blank = false;
		for (; at < to; at++) {
			const line = lineAt(state, at);
			if (blank && inItem && line !== '' && (state.blkIndent === 0 || (state.sCount[at] ?? 0) < state.blkIndent)) return add(state, 'display_math', from, at);
			if (!first.startsWith('$$$') && closes.test(line)) return add(state, 'display_math', from, at + 1);
			blank ||= line === '';
		}
		return add(state, 'display_math', from, at, state.level === 0 && !inItem);
	};
	const hidden = (state: StateBlock, from: number, to: number, silent: boolean): boolean => {
		const [tag, name = ''] = TAG.exec(lineAt(state, from)) ?? [];
		if (tag === undefined || (state.sCount[from] ?? 0) - state.blkIndent >= 4) return false;
		if (!/^(?:br|div)$/i.test(name) && (!tagsHide || /^b$/i.test(name))) return false;
		if (silent) return true;
		const isPre = /^<pre/i.test(tag);
		let at = from;
		while (at < to && (isPre ? !/<\/pre>/i.test(lineAt(state, at)) : lineAt(state, at) !== '') && (lineAt(state, at) === '' || (state.sCount[at] ?? 0) >= state.blkIndent)) at++;
		return add(state, 'hidden', from, Math.max(isPre ? Math.min(at + 1, to) : at, from + 1));
	};
	reader.block.ruler.before('fence', 'display_math', math, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
	reader.block.ruler.before('fence', 'hidden', hidden, { alt: ['paragraph', 'reference', 'blockquote'] });
	return reader;
}

const EITHER = [true, false];
const MATH_READERS = EITHER.flatMap((escapes) =>
	EITHER.flatMap((longCloses) => EITHER.flatMap((anyInLine) => EITHER.map((tagsHide) => mathReader({ escapes, longCloses, anyInLine, tagsHide })))),
);

const readersOf = (source: string): ReturnType<Reader['parse']>[] =>
	[...new Set([source, withoutComments(source)])].flatMap((text) => MATH_READERS.map((reader) => reader.parse(text, {})));

/** Whether a code block takes in a record's heading, to any of the readers. */
export function codeTakesRecord(source: string): boolean {
	return /`{3}|~{3}/.test(source) && readersOf(source).some((blocks) => blocks.some(({ type, content }) => type === 'fence' && RECORD.test(content)));
}

/**
 * The display math in a note that is open where the note ends, or that has taken
 * in a record's heading, to any of the readers: whatever comes after it is lost.
 * A reader to whom a code block took one in first says nothing, since it is code
 * from there. `codeTakesRecord` says that.
 */
export function openMathIn(source: string): string[] {
	if (!source.includes('$$')) return [];
	const taken = readersOf(source)
		.filter((blocks) => !blocks.some(({ type, content }) => type === 'fence' && RECORD.test(content)))
		.flatMap((blocks) => blocks.filter(({ type, content, meta }) => type === 'display_math' && ((meta as { open: boolean }).open || RECORD.test(content))));
	return [...new Set(taken.map(({ content }) => content))];
}
