import { describe, expect, it } from 'vitest';
import { decodeUtf8 } from './utf8';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const latin = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));

describe('UTF-8 comes back exactly', () => {
	it.each([
		['a � the author typed', '{\n"a": "gr\ufffdm"}'],
		['a byte order mark', '\ufeff{ "a": 1 }'],
		['Windows line endings', '{\r\n"a": 1\r\n}\r\n'],
		['an emoji with Japanese', '{ "a": "🌊 霧の歩み" }'],
		['nothing', ''],
	])('%s', (_, text) => {
		const read = decodeUtf8(bytes(text));
		expect(read).toEqual({ ok: true, text });
		expect(read.ok && [...bytes(read.text)]).toEqual([...bytes(text)]);
	});
});

describe('anything else names its first bad line', () => {
	it('a Latin-1 letter', () => {
		expect(decodeUtf8(latin('{\n"a": 1,\n"name": "\u00c9clat",\n"b": "\u00c9"\n}'))).toEqual({ ok: false, line: 3 });
	});

	it('a letter cut in half', () => {
		expect(decodeUtf8(bytes('one\ntwo 霧').slice(0, -1))).toEqual({ ok: false, line: 2 });
	});

	it('UTF-16', () => {
		const text = '\ufeff{\n"a": 1}';
		const wide = new Uint8Array(new Uint16Array(Array.from(text, (char) => char.charCodeAt(0))).buffer);
		expect(decodeUtf8(wide)).toEqual({ ok: false, line: 1 });
	});
});
