/*
 * Where an address in a compendium entry's text leads: into the vault, to the
 * web, or to another scheme (`docs/features/safe-entry-text.md`, **Pictures and
 * web content in markdown**).
 *
 * **The worst reading wins.** An address is judged as written, with its entities
 * and escapes undone, and with its percent codes undone, since each reader undoes
 * its own and nobody has written down which ones Obsidian does.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

export type AddressKind = 'vault' | 'web' | 'other';

export interface Address {
	readonly kind: AddressKind;
	/** The address as a link can hold it, for one on the web. */
	readonly href: string;
	/** Whether `href` is what was written, so nothing has to be rewritten. */
	readonly asWritten: boolean;
}

/** The named entities that could hide a scheme or a slash. Another one is in doubt, so not in the vault. */
const NAMED: Readonly<Record<string, string>> = {
	amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00a0', colon: ':', sol: '/', bsol: '\\', period: '.',
	comma: ',', num: '#', quest: '?', equals: '=', percnt: '%', dollar: '$', excl: '!', lpar: '(', rpar: ')', lsqb: '[',
	lbrack: '[', rsqb: ']', rbrack: ']', grave: '`', lowbar: '_', ast: '*', plus: '+', semi: ';', commat: '@', tab: '\t', newline: '\n',
};
const ENTITY = /&(?:#x([\da-f]+);?|#(\d+);?|([a-z][a-z\d]*);)/gi;

const character = (code: number): string => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd');

/** Text with its entities undone. One this does not know stays as it is written. */
export function withoutEntities(text: string): string {
	if (!text.includes('&')) return text;
	return text.replace(ENTITY, (whole, hex?: string, decimal?: string, name?: string) => {
		if (hex !== undefined) return character(Number.parseInt(hex, 16));
		if (decimal !== undefined) return character(Number.parseInt(decimal, 10));
		return NAMED[(name ?? '').toLowerCase()] ?? whole;
	});
}

// eslint-disable-next-line no-control-regex -- a browser takes these out of an address, so `java\nscript:` is a scheme
const UNSEEN = /[\s\u0000-\u001f\u007f-\u009f]+/g;
const ON_THE_WEB = /^\s*https?:\/\//i;

function kindOf(address: string): AddressKind {
	if (/^[\\/]{2}/.test(address)) return 'web';
	const scheme = /^([a-z][a-z\d+.-]*):/i.exec(address)?.[1]?.toLowerCase();
	if (scheme === undefined) return 'vault';
	if (scheme === 'http' || scheme === 'https') return 'web';
	return /^data:image\//i.test(address) ? 'vault' : 'other';
}

/**
 * An address with what markdown or HTML acts on percent-encoded, so that nothing
 * written with it can be read as more than an address.
 */
export function spelledSafely(address: string): string {
	return address
		.trim()
		.replace(/[\t\n\r\f]+/g, '')
		.replace(/%(?![\da-f]{2})/gi, '%25')
		.replace(/[\s!`~$<>|[\](){}"'\\^*]/g, (one) => `%${one.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

/** Judge an address, `escapes` where a backslash can escape, as in markdown. */
export function addressOf(raw: string, escapes: boolean): Address {
	if (ON_THE_WEB.test(raw)) return { kind: 'web', href: raw.trim(), asWritten: true };
	const decoded = withoutEntities(raw);
	const read = escapes ? [raw, decoded, decoded.replace(/\\([!-/:-@[-`{-~])/g, '$1')] : [raw, decoded];
	let web: string | null = null;
	for (const one of read.map((text) => text.replace(UNSEEN, ''))) {
		for (const address of [one, one.replace(/%([\da-f]{2})/gi, (_, code: string) => character(Number.parseInt(code, 16)))]) {
			const kind = kindOf(address);
			if (kind === 'other') return { kind, href: '', asWritten: false };
			if (kind === 'web') web ??= address;
		}
	}
	if (web === null) {
		// An entity this does not know may be a character no reader sees, in the middle of a scheme.
		const unknown = /&[a-z][a-z\d]*;/i.test(decoded);
		return { kind: unknown ? 'other' : 'vault', href: '', asWritten: !unknown };
	}
	const scheme = /^http:/i.test(web) ? 'http' : 'https';
	const rest = web.replace(/^(?:https?:)?[\\/]*/i, '').replace(/\\/g, '/');
	return { kind: 'web', href: spelledSafely(`${scheme}://${rest}`), asWritten: false };
}
