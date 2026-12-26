/*
 * What a text would run or load if it were drawn, read by something other than
 * the rule that makes a text safe (`docs/features/safe-entry-text.md`, criterion 3).
 *
 * `markdown-it` draws it and `parse5` reads the HTML as a browser does. Nothing
 * comes from `src/parse/`, so the rule cannot agree with itself about what is
 * dangerous. Obsidian's own spellings are added here: an embed, a comment taken
 * out before the rest is read, and math and Templater, which are plain text to a
 * markdown reader.
 */

import MarkdownIt from 'markdown-it';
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
