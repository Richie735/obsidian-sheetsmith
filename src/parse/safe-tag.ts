/*
 * The HTML in a compendium entry's text, with every tag that could load something
 * made a link or text (`docs/features/safe-entry-text.md`, **HTML**).
 *
 * **What is allowed is listed, not what is banned**, for attributes, so one nobody
 * thought of is caught. Obsidian sanitizes HTML and does not say what it removes,
 * so nothing here relies on it. A tag is read as a browser reads it, wherever it
 * stands, inside code and another tag's quotes too.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { ahead } from './ahead';
import { Count } from './safe-text-changes';
import { isEscaped } from './text-marks';
import { spliceText, TextEdit } from './text-splice';
import { Address, addressOf, spelledSafely, withoutEntities } from './web-address';

/** Elements that load, run or change how the rest is read by being there. */
const NEVER = new Set([
	'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'portal', 'link', 'meta', 'base', 'style', 'script',
	'noscript', 'template', 'svg', 'math', 'form', 'textarea', 'title', 'xmp', 'plaintext', 'noembed', 'noframes',
]);
/** Attributes whose value is words, a size or a name, and never fetched. */
const PLAIN =
	/^(?:class|id|title|alt|lang|dir|role|align|valign|width|height|colspan|rowspan|scope|span|start|value|type|name|size|color|face|border|cellpadding|cellspacing|bgcolor|datetime|open|checked|disabled|controls|loop|muted|rel|target|data-.*|aria-.*)$/;
/** Attributes that may stay with an address in the vault. */
const PICTURES = /^(?:src|srcset|poster)$/;
/** Others that hold an address, so one in the vault is an address too. */
const ADDRESSES = /^(?:href|xlink:href|data|background)$/;
/** A player with no address of its own: a reader sees nothing of what is in it, a link made there included. */
const isEmptyPlayer = ({ name, attributes }: Tag): boolean => /^(?:video|audio)$/.test(name) && !attributes.some((one) => one.name === 'src');
const FUNCTIONS = /^(?:rgba?|hsla?|calc|min|max|clamp|var)$/i;

/**
 * Past this a tag is in doubt, and one an author wrote never comes near it. It keeps
 * a tag with one quote open after another from being read to the end of the line by
 * every `<` in it.
 */
const MOST_ATTRIBUTES = 50;
/** Past this a tag's addresses are not made links, since each repeats the tag's words. */
const MOST_LINKS = 10;

/** Where text acts on markdown, written as entities, since a backslash does nothing inside HTML. */
const ACTIVE = /[`*_[\]!$~\\|]/g;
const entity = (char: string): string => `&#${char.charCodeAt(0)};`;

interface Attribute {
	readonly name: string;
	/** Null where the attribute has none. */
	readonly value: string | null;
}

interface Tag {
	readonly name: string;
	readonly attributes: readonly Attribute[];
	/** Just past its `>`. */
	readonly end: number;
}

/** A tag as markdown reads one, with `space` for the blanks in it. */
const markdownTag = (space: string): RegExp =>
	new RegExp(
		String.raw`<[a-z][a-z\d-]*(?:${space}+[a-z_:][\w.:-]*(?:${space}*=${space}*(?:[^\s"'=<>\x60]+|'[^']*'|"[^"]*"))?){0,${MOST_ATTRIBUTES}}${space}*\/?>`,
		'iy',
	);
/**
 * The one kind made a link. A browser reads more than this as a tag, but markdown
 * shows the rest as text, whose words a link would lose.
 */
const IN_MARKDOWN = markdownTag(' ');
/** One that may go on over lines, in a quote too. */
const OVER_LINES = markdownTag(String.raw`[\s>]`);
const isAt = (pattern: RegExp, text: string, at: number): boolean => {
	pattern.lastIndex = at;
	return pattern.test(text);
};

const NAME = /<\/?([a-z][^\t\n\f\r /<>]*)/iy;
const NAME_AND_VALUE =
	/[\t\f\r /]*(=?[^\t\n\f\r /<>=]+|=)(?:[\t\f\r ]*=[\t\f\r ]*(?:"([^"\n]*)"|'([^'\n]*)'|([^\t\n\f\r <>"'][^\t\n\f\r <>]*)|(?=>)))?/y;
const CLOSE = /[\t\f\r /]*>/y;

/**
 * The tag at a place, one that closes too, or null where it does not end on its own line, or cannot be
 * read. **A tag over several lines is never one here**: in a quote or a list each
 * line's marks are the author's to a reader and part of the tag to a scan, and
 * either may end before the tag does.
 */
function readTag(text: string, at: number): Tag | null {
	NAME.lastIndex = at;
	const name = NAME.exec(text)?.[1];
	if (name === undefined) return null;
	const attributes: Attribute[] = [];
	for (let from = NAME.lastIndex; attributes.length <= MOST_ATTRIBUTES; from = NAME_AND_VALUE.lastIndex) {
		if (isAt(CLOSE, text, from)) return { name: name.toLowerCase(), attributes, end: CLOSE.lastIndex };
		NAME_AND_VALUE.lastIndex = from;
		const [, key, double, single, bare] = NAME_AND_VALUE.exec(text) ?? [];
		// An `=` left over is a value that never closes.
		if (key === undefined || (attributes.length > 0 && key.startsWith('='))) return null;
		attributes.push({ name: key.toLowerCase(), value: double ?? single ?? bare ?? null });
	}
	return null;
}

/** The addresses of a `srcset`, as a browser splits it: each up to a space, or up to a comma it ends with. */
function sources(value: string): string[] {
	const found: string[] = [];
	for (let rest = value; ; ) {
		rest = rest.replace(/^[\s,]+/, '');
		const one = /^\S+/.exec(rest)?.[0];
		if (one === undefined) return found;
		found.push(one.replace(/,+$/, ''));
		rest = rest.slice(one.length);
		if (!one.endsWith(',')) rest = rest.replace(/^[^,]*/, '');
	}
}

/** A `style` as the addresses in it, and whether it is plain enough to stay or to read. */
function styleOf(value: string): { addresses: string[]; stays: boolean; readable: boolean } {
	const readable = !/[\\@]|\/\*/.test(value);
	const parts = value.match(/[\w-]+|[^\s\w-]/g) ?? [];
	return {
		addresses: [...value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s"')]*))/gi)].map((found) => found[1] ?? found[2] ?? found[3] ?? ''),
		stays: readable && parts.every((part, at) => part !== '(' || FUNCTIONS.test(parts[at - 1] ?? '')),
		readable,
	};
}

interface Reading {
	/** Whether it may stay as it is. */
	readonly stays: boolean;
	/** Whether everything in it can be read, so that no address is missed. */
	readonly readable: boolean;
	/** What it would load, and what else in it leads out of the vault. */
	readonly addresses: readonly Address[];
}

function readingOf(tag: Tag): Reading {
	const { name, attributes } = tag;
	let stays = !NEVER.has(name) && !isEmptyPlayer(tag);
	let readable = true;
	const found: Address[] = [];
	for (const { name: key, value } of attributes) {
		if (value === null || PLAIN.test(key)) continue;
		if (key === 'style') {
			const style = styleOf(withoutEntities(value));
			stays &&= style.stays;
			readable &&= style.readable;
			found.push(...style.addresses.map((one) => addressOf(one, false)));
			continue;
		}
		const held = key === 'srcset' ? sources(withoutEntities(value)) : key === 'ping' ? value.trim().split(/\s+/) : [value];
		const addresses = held.map((one) => addressOf(one, false));
		if (PICTURES.test(key)) stays &&= addresses.every(({ kind }) => kind === 'vault');
		else if (key !== 'href' || name !== 'a') stays = false;
		found.push(...addresses.filter(({ kind }) => kind !== 'vault' || PICTURES.test(key) || ADDRESSES.test(key)));
	}
	return { stays, readable, addresses: found };
}

/** A tag's source as a reader sees it, with nothing in it left to act. */
function asText(source: string): string {
	return `&lt;${source
		.slice(1)
		.replace(ACTIVE, entity)
		.replace(/</g, '&lt;')
		.replace(/(https?)?:/gi, (whole, web?: string) => (web === undefined ? entity(':') : whole))}`;
}

function asLinks({ attributes }: Tag, addresses: readonly Address[]): string {
	const said = ['alt', 'title', 'aria-label']
		.map((key) => withoutEntities(attributes.find(({ name }) => name === key)?.value ?? '').replace(/\s+/g, ' ').trim())
		.find((words) => words !== '')
		?.replace(/[&<>%]/g, entity)
		.replace(ACTIVE, entity);
	return addresses
		.map(({ href }) => {
			const address = spelledSafely(href);
			return `<a href="${address}">${said ?? address.replace(/_/g, entity)}</a>`;
		})
		.join(' ');
}

/** Whether Dataview could take a piece of text for a query, past what is no part of its words. */
function startsQuery(text: string): boolean {
	return /^(?:\d{1,9}[.)]\s|&[a-z][a-z\d]*;|[^\p{L}\d=])*=/iu.test(withoutEntities(text));
}

/**
 * What in a `<code>` may hide its end from some reader, which leaves it open over
 * what follows: a line's end, past which the end may be in a block of its own, inline
 * code, math, a link, and any tag but a word's own style with nothing in it.
 */
const HIDES_END = /[\n`$]|\][([]|\[\[|\\$|<(?!\/?(?:b|i|em|strong|br|sub|sup|span|u|s|mark|small) *\/?>)/i;

/**
 * What Dataview could run of a `<code>` that holds `body`. A browser starts the
 * element again after what closes around it, so a query behind a tag or a mark of
 * markdown's counts as one that comes first.
 */
function queryIn(body: string): 'first' | 'later' | null {
	const [first = '', ...later] = body.split(/[>\])*_~|]/);
	if (HIDES_END.test(body) || later.some(startsQuery)) return 'later';
	// One stopped already starts with a backslash to every reader.
	return !first.startsWith('&#92;') && startsQuery(first.replace(/<[^]*$/, '')) ? 'first' : null;
}

/**
 * An address in angle brackets, which is a link and no tag, unless a browser would read
 * a style or an event in it. One starts after a slash, or after a quote that ends a
 * value, so **an address that holds a quote is read as a tag**, which it may stay as.
 */
const ADDRESS = /<[a-z][a-z\d+.-]{1,31}:[^\s<>"']*>/iy;
function isAddress(text: string, at: number): boolean {
	ADDRESS.lastIndex = at;
	const found = ADDRESS.exec(text)?.[0];
	return found !== undefined && !/\/(?:style|on\w+)=/i.test(found);
}

/**
 * What takes in all that follows until it ends: an element whose words are read as
 * they are, which ends wherever its closing tag is, and a comment or its like.
 */
const OPENS = /<(?:(pre|script|style|textarea)\b|(?=(!--|!\[CDATA\[|!(?=[a-z])|\?)))/gi;
const ENDINGS: Readonly<Record<string, RegExp>> = {
	pre: /<\/pre>/gi, script: /<\/script>/gi, style: /<\/style>/gi, textarea: /<\/textarea>/gi,
	'!--': /-->/g, '![cdata[': /\]\]>/g, '!': />/g, '?': /\?>/g,
};

/** A `<` as text. A backslash in front did that alone, and would be shown before an entity. */
function asSign(text: string, at: number): TextEdit {
	return { start: isEscaped(text, at) ? at - 1 : at, end: at + 1, replacement: '&lt;' };
}

/**
 * Each of those left open as text, since it would hide or take in whatever the note
 * holds after it, another entry included. **A comment that goes on past its line is
 * open too**: the quote, list or block around it may end first, and its end would
 * then be text.
 */
function withoutOpenBlocks(text: string, count: Count): string {
	const next = Object.fromEntries(Object.entries(ENDINGS).map(([opener, ending]) => [opener, ahead(text, ending)]));
	const lineEnd = ahead(text, /\n/g);
	const edits: TextEdit[] = [];
	for (const { index: at, 1: element, 2: comment = '' } of text.matchAll(OPENS)) {
		// From the marks it starts with, since an empty comment ends in them.
		const end = next[(element ?? comment).toLowerCase()]?.(at + 2) ?? text.length;
		if (end < (element === undefined ? lineEnd(at) : text.length)) continue;
		if (!isEscaped(text, at)) count('tags');
		edits.push(asSign(text, at));
	}
	return spliceText(text, edits);
}

/** Every tag that does not stay made a link or text, and `code` made plain. */
export function plainTags(source: string, count: Count): string {
	if (!/<[a-z!?/]/i.test(source)) return source;
	const text = withoutOpenBlocks(source, count);
	const codeEnds = ahead(text, /<\/code>/gi);
	const codeStarts = ahead(text, /<code[\s/>]/gi);
	const edits: TextEdit[] = [];
	/** Where the last tag that stayed ends, so one inside its quotes is known. */
	let within = 0;
	/** Where a `<pre>` just ended, and whether it was counted as a block. */
	let pre: { end: number; counted: boolean } | null = null;
	const open = /<\/?[a-z]/gi;
	for (let found = open.exec(text); found !== null; found = open.exec(text)) {
		const at = found.index;
		if (isAddress(text, at)) continue;
		// Text already to a reader of markdown: behind a backslash, or in another tag's quotes.
		const isText = isEscaped(text, at) || at < within;
		const tag = readTag(text, at);
		if (tag === null) {
			// Always, a `<` in front of a word too: whatever follows may finish it. Markdown starts
			// another block after a blank line, and a browser joins the two into one tag.
			edits.push(asSign(text, at));
			// With no value in it, the `>` may as well be a quote's own, under words with a `<` in front.
			if (!isText && isAt(OVER_LINES, text, at) && text.slice(at, OVER_LINES.lastIndex).includes('=')) count('tags');
			continue;
		}
		// One that closes loads nothing, whatever it holds.
		if (text[at + 1] === '/') continue;
		const { end } = tag;
		const { stays, readable, addresses } = readingOf(tag);
		const isCode = tag.name === 'code' || tag.name === 'pre';
		if (isText) {
			if (!stays || isCode) edits.push(asSign(text, at));
			else within = Math.max(within, end);
			continue;
		}
		const written = text.slice(at, end);
		if (isCode && readable && addresses.every(({ kind }) => kind === 'vault')) {
			const closed = codeEnds(end) < Math.min(text.length, codeStarts(end));
			const query = tag.name === 'pre' ? null : closed ? queryIn(text.slice(end, codeEnds(end))) : 'later';
			if (query === 'later' || !isAt(IN_MARKDOWN, text, at)) {
				count('tags');
				edits.push({ start: at, end, replacement: asText(written) });
				pre = null;
			} else {
				const classed = tag.attributes.length > 0;
				const block = pre !== null && text.slice(pre.end, at).trim() === '' ? pre : null;
				if (classed || (query !== null && block !== null)) {
					if (block?.counted !== true) count('blocks');
				} else if (query !== null) count(/^\s*\$/.test(withoutEntities(text.slice(end, end + 100))) ? 'scripts' : 'queries');
				edits.push({ start: at, end, replacement: `${written.slice(0, 1 + tag.name.length)}>${query === null ? '' : '&#92;'}` });
				pre = tag.name === 'pre' ? { end, counted: classed } : null;
			}
		} else if (stays) {
			within = end;
			continue;
		} else {
			const web = readable && isAt(IN_MARKDOWN, text, at) && addresses.length > 0 && addresses.length <= MOST_LINKS && addresses.every(({ kind }) => kind === 'web');
			if (web) count('web', addresses.length);
			else count('tags');
			edits.push({ start: at, end, replacement: web ? asLinks(tag, addresses) : asText(written) });
		}
		open.lastIndex = end;
	}
	return spliceText(text, edits);
}
