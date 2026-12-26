/*
 * The pictures and embeds in a compendium entry's text, with every one that is
 * not in the vault made a link or text (`docs/features/safe-entry-text.md`,
 * **Pictures and web content in markdown**).
 *
 * **Every `![` is looked at, inside code too**, since whether a line is code
 * depends on the reader. One that can be read whole becomes a link. One that
 * cannot is escaped, which is safe under any reader and keeps every word.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { ahead } from './ahead';
import { Count } from './safe-text-changes';
import { isEscaped, LINE_START, PARAGRAPH_END } from './text-marks';
import { spliceText, TextEdit } from './text-splice';
import { Address, AddressKind, addressOf, spelledSafely } from './web-address';

/** How many brackets deep an address may go, as in CommonMark, so a scan for its end is short. */
const DEEPEST = 32;

/** The destination of a link or a picture, from its `(`. */
interface Destination {
	/** The address with its angle brackets, where it has them. */
	readonly from: number;
	readonly to: number;
	readonly address: string;
	/** Just past the `)`. */
	readonly end: number;
}

const START = /\([ \t]*(?:\n[ \t]*)?/y;
const ANGLED = /<([^<>\n\\]*(?:\\.[^<>\n\\]*)*)>/y;
const TITLE = /(?:[ \t]*\n[ \t]*|[ \t]+)(?:"[^"\\]*(?:\\[\s\S][^"\\]*)*"|'[^'\\]*(?:\\[\s\S][^'\\]*)*'|\([^()\\]*(?:\\[\s\S][^()\\]*)*\))/y;
const FINISH = /[ \t]*(?:\n[ \t]*)?\)/y;

/** Where a pattern's match at `at` ends, or null. */
function matchedTo(pattern: RegExp, text: string, at: number): number | null {
	pattern.lastIndex = at;
	return pattern.test(text) ? pattern.lastIndex : null;
}

function readDestination(text: string, at: number, stop: number): Destination | null {
	const from = matchedTo(START, text, at);
	if (from === null) return null;
	let to = from;
	let address: string;
	if (text[from] === '<') {
		to = matchedTo(ANGLED, text, from) ?? from;
		if (to === from) return null;
		address = text.slice(from + 1, to - 1);
	} else {
		for (let deep = 0; to < stop; to++) {
			const char = text[to] ?? '';
			if (char <= ' ') break;
			if (char === '\\' && (text[to + 1] ?? ' ') > ' ') to++;
			else if (char === '(' && ++deep > DEEPEST) return null;
			else if (char === ')' && --deep < 0) break;
		}
		address = text.slice(from, to);
	}
	const end = matchedTo(FINISH, text, matchedTo(TITLE, text, to) ?? to);
	return end === null || end > stop ? null : { from, to, address, end };
}

/** The bracket each bracket pairs with, or -1, within a paragraph. */
function pairs(text: string): Int32Array {
	const partner = new Int32Array(text.length).fill(-1);
	const blank = ahead(text, PARAGRAPH_END);
	let open: number[] = [];
	for (let at = 0; at < text.length; at++) {
		const char = text[at];
		if (char === '\\') at++;
		else if (char === '[') open.push(at);
		else if (char === ']') {
			const from = open.pop();
			if (from !== undefined) {
				partner[from] = at;
				partner[at] = from;
			}
		}
		// Nothing in brackets goes on past a blank line.
		if (text[at] === '\n' && blank(at) === at) open = [];
	}
	return partner;
}

interface Definition {
	readonly address: Address;
	/** The address in brackets, as a picture or a link written out would hold it. */
	readonly tail: string;
	/** Whether that reads back as one, and as no more pictures to write out in their turn. */
	readonly fits: boolean;
}

const DEFINITION = new RegExp(
	String.raw`(?:^|\n)${LINE_START}\[([^[\]\\]*(?:\\.[^[\]\\]*)*)\]:[ \t]*(?:\n[ \t>]*)?(<[^<>\n]*>|[^\s<]\S*)[ \t]*(?=\n|["'(]|$)`,
	'g',
);
/** What may be the name of a definition. CommonMark takes no more of one, and no bracket in it. */
const LABEL = /^[^[\]]{0,999}$/;
/** What a text's pictures by reference may add to it, so that many of one long address do not multiply it. */
const roomIn = (text: string): number => 1000 + 4 * text.length;

const labelled = (label: string): string => label.trim().replace(/\s+/g, ' ').toLowerCase();
const WORST: readonly AddressKind[] = ['vault', 'web', 'other'];
const worse = (one: AddressKind, other: AddressKind): AddressKind => (WORST.indexOf(one) > WORST.indexOf(other) ? one : other);

/** What each label is defined as. Where one is defined twice, the worst wins. */
function definitions(text: string): ReadonlyMap<string, Definition> {
	const found = new Map<string, Definition>();
	if (!text.includes(']:')) return found;
	for (const [, label = '', raw = ''] of text.matchAll(DEFINITION)) {
		const address = addressOf(raw.replace(/^<|>$/g, ''), true);
		const before = found.get(labelled(label));
		if (before !== undefined && worse(address.kind, before.address.kind) === before.address.kind) continue;
		const tail = `(${address.asWritten || address.kind === 'other' ? raw : address.href})`;
		const fits = !tail.includes('![') && readDestination(tail, 0, tail.length)?.end === tail.length;
		found.set(labelled(label), { address, tail, fits });
	}
	return found;
}

/** Text that reads the same with no bracket, picture or address of another scheme left in it. */
function asPlain(text: string): string {
	return text.replace(/\\[\s\S]|https?:|[[\]!:]|<(?=[a-z][\w+.-]*:)/gi, (one) => (one.length > 1 ? one : `\\${one}`));
}

const SIZE = /\|\s*\d+(?:x\d+)?\s*$/;
const ONLY_SIZE = /^\s*\d+(?:x\d+)?\s*$/;
const EMBED = /!\[\[([^[\]\n]*)\]\]/y;

export function plainPictures(text: string, count: Count): string {
	if (!text.includes('![')) return text;
	const partner = pairs(text);
	const defined = definitions(text);
	const otherDefined = [...defined.values()].some(({ address }) => address.kind === 'other');
	const blank = ahead(text, PARAGRAPH_END);
	// A bracket behind one of these may be text to a reader, so an alt with one is in doubt.
	const doubtful = ahead(text, /[`<$]|\[\[/g);
	const inline = ahead(text, /\]\(/g);
	const worstFrom = worstInlineFrom(text);
	let room = roomIn(text);

	const edits: TextEdit[] = [];
	const replace = (start: number, end: number, replacement: string): void => void edits.push({ start, end, replacement });
	/** A `!` that no longer makes a picture, nor joins what is around it into one. */
	const escape = (at: number): void => replace(at, at, '\\');

	for (let at = text.indexOf('!['); at >= 0; at = text.indexOf('![', at)) {
		const start = at;
		at += 2;
		if (isEscaped(text, start)) continue;
		const stop = blank(start);

		EMBED.lastIndex = start;
		const embed = EMBED.exec(text);
		if (embed !== null) {
			const end = EMBED.lastIndex;
			const { kind, href } = addressOf((embed[1] ?? '').split('|')[0] ?? '', true);
			if (kind === 'web') {
				const address = spelledSafely(href);
				dropped(start, end, `[${address}](${address})`);
				count('web');
			} else if (kind === 'other') {
				count('pictures');
				replace(start, end, asPlain(text.slice(start, end)));
			}
			if (kind !== 'vault') at = end;
			// Followed by an address it is a picture to a reader that knows no embeds.
			if (kind !== 'vault' || (text[end] !== '(' && text[end] !== '[')) continue;
		}

		const close = partner[start + 1] ?? -1;
		const alt = close < 0 ? '' : text.slice(start + 2, close);
		const destination = close >= 0 && text[close + 1] === '(' ? readDestination(text, close + 1, stop) : null;
		const second = close >= 0 && text[close + 1] === '[' ? (partner[close + 1] ?? -1) : -1;
		const label = (second < 0 ? '' : text.slice(close + 2, second)) || alt;
		if (close < 0 || doubtful(start + 2) < close || (destination === null && (text[close + 1] === '(' || !LABEL.test(label)))) {
			// Which address is the picture's cannot be told, so it is one no more, whichever it was.
			const worst = worstFrom(start, stop);
			if (worst === 'other' || otherDefined) {
				// None of them is left to act.
				count('pictures');
				replace(start, stop, asPlain(text.slice(start, stop)));
				at = stop;
				continue;
			}
			const named = destination === null && LABEL.test(label) ? defined.get(labelled(label))?.address.kind : undefined;
			if (worst === 'web' || named === 'web') count('web');
			else if (destination !== null || named !== undefined) count('pictures');
			escape(start);
			continue;
		}

		let end = destination?.end ?? close + 1;
		let address: Address;
		/** The address and all after it, as the link will hold them. */
		let tail: string;
		if (destination !== null) {
			address = addressOf(destination.address, true);
			tail = address.asWritten
				? text.slice(close + 1, end)
				: `${text.slice(close + 1, destination.from)}${address.href}${text.slice(destination.to, end)}`;
		} else {
			if (second >= 0) end = second + 1;
			const found = defined.get(labelled(label));
			// A footnote's mark after a `!` is as good as no picture.
			if (found === undefined || (found.address.kind === 'vault' && label.startsWith('^'))) {
				escape(start);
				continue;
			}
			({ address, tail } = found);
			const fits = found.fits && tail.length <= room;
			if (fits) room -= tail.length;
			else if (address.kind === 'other') tail = text.slice(close + 1, end);
			else {
				count(address.kind === 'web' ? 'web' : 'pictures');
				escape(start);
				continue;
			}
			if (address.kind === 'vault') replace(close + 1, end, tail);
		}
		if (address.kind === 'vault') continue;
		if (address.kind === 'other') {
			count('pictures');
			replace(start, end, asPlain(`${text.slice(start, close + 1)}${destination === null ? tail : text.slice(close + 1, end)}`));
			at = end;
			continue;
		}

		count('web');
		const respelled = destination === null || !address.asWritten;
		if (inline(start) < close) {
			// It holds a link, and links do not nest, so its words stay as they are.
			escape(start);
			if (respelled) replace(close + 1, end, tail);
			continue;
		}
		const shown = spelledSafely(address.href);
		const words = ONLY_SIZE.test(alt) ? '' : alt.replace(SIZE, '');
		const page =
			text[start - 1] === '[' && !isEscaped(text, start - 1) && text[start - 2] !== '!' && partner[start - 1] === end && text[end + 1] === '('
				? readDestination(text, end + 1, stop)
				: null;
		if (page !== null) {
			// Not nested either, so the page's keeps the words and the picture's comes after it.
			replace(start - 1, page.end, `[${words.trim() === '' ? shown : words}]${text.slice(end + 1, page.end)} [${shown}]${tail}`);
			at = page.end;
			continue;
		}
		dropped(start, start + 1, '');
		if (words.trim() === '') replace(start + 2, close, shown);
		else if (words.length < alt.length) replace(start + 2 + words.length, close, '');
		if (respelled) replace(close + 1, end, tail);
	}

	/** Put `now` where a `!` was. */
	function dropped(from: number, to: number, now: string): void {
		const before = text[from - 1];
		// After a `]` the link's text would be the label of what is before it.
		if (before === ']') replace(from, to, `\\!${now}`);
		// Another `!` in front would make a picture of the link.
		else if (before === '!' && !isEscaped(text, from - 1)) replace(from - 1, to, `\\!${now}`);
		else replace(from, to, now);
	}

	return spliceText(text, edits);
}

/**
 * The worst kind of address after any `](` between two places. Each address runs
 * to the next `](` or blank line at the most, so all of them together are read once.
 */
function worstInlineFrom(text: string): (from: number, stop: number) => AddressKind {
	let places: number[] | null = null;
	let worst: AddressKind[] = [];
	const read = (): number[] => {
		const found = [...text.matchAll(/\]\(/g)].map(({ index }) => index);
		const blank = ahead(text, PARAGRAPH_END);
		const stops = found.map((at) => blank(at));
		worst = new Array<AddressKind>(found.length);
		for (let k = found.length - 1; k >= 0; k--) {
			const at = found[k] ?? 0;
			const stop = stops[k] ?? text.length;
			const next = found[k + 1] ?? text.length;
			const { kind } = addressOf(text.slice(at + 2, Math.min(next, stop)).replace(/^[\s<>]+/, ''), true);
			worst[k] = next < stop ? worse(kind, worst[k + 1] ?? 'vault') : kind;
		}
		return found;
	};
	let next = 0;
	return (from, stop) => {
		places ??= read();
		while ((places[next] ?? Infinity) < from) next++;
		return (places[next] ?? Infinity) < stop ? (worst[next] ?? 'vault') : 'vault';
	};
}
