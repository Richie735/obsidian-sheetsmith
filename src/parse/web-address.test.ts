import { describe, expect, it } from 'vitest';
import { addressOf, spelledSafely, withoutEntities } from './web-address';

const WEB = 'https://h.example/m.png';

describe('where an address leads', () => {
	it.each([
		['a file in the vault', 'art/map.png'],
		['one from the vault\'s root', '/art/map.png'],
		['one with a heading that holds a colon', 'Rules#Step 1: Attack'],
		['one that starts with a time', '12:30.png'],
		['nothing', ''],
		['a picture held in the address itself', 'data:image/png;base64,AAAA'],
	])('the vault: %s', (_, raw) => {
		expect(addressOf(raw, true)).toMatchObject({ kind: 'vault', asWritten: true });
		expect(addressOf(raw, false)).toMatchObject({ kind: 'vault', asWritten: true });
	});

	it('is kept as written where it starts as a web address does', () => {
		expect(addressOf('https://h.example/A%20b?c=1&amp;d', true)).toEqual({ kind: 'web', href: 'https://h.example/A%20b?c=1&amp;d', asWritten: true });
	});

	it.each([
		['two slashes', '//h.example/m.png'],
		['two backslashes', '\\\\h.example\\m.png'],
		['one of each', '/\\h.example/m.png'],
		['no slashes', 'https:h.example/m.png'],
		['encoded', 'https&#58;//h.example/m.png'],
		['encoded in sixteens, with no semicolon', '&#x68ttps://h.example/m.png'],
		['with a named colon', 'https&colon;//h.example/m.png'],
		['with percent codes', 'https%3A%2F%2Fh.example/m.png'],
		['with a line break and a tab in it', 'ht\ntps:/\t/h.example/m.png'],
	])('the web, spelled out: %s', (_, raw) => {
		expect(addressOf(raw, false)).toEqual({ kind: 'web', href: WEB, asWritten: false });
	});

	it('keeps http as it is, and undoes a backslash only where one escapes', () => {
		expect(addressOf('HTTP:h.example/m.png', false).href).toBe('http://h.example/m.png');
		expect(addressOf('https\\://h.example/m.png', true)).toMatchObject({ kind: 'web', href: WEB });
	});

	it.each(['javascript:run()', 'JavaScript&colon;run()', 'java\nscript:run()', 'java&#115;cript:x', 'javascript%3Ax', 'file:///m.png', 'obsidian://open', 'data:text/html,x', 'C:\\map.png', 'a&zwj;b.png'])(
		'neither: %s',
		(raw) => {
			expect(addressOf(raw, true).kind).toBe('other');
			expect(addressOf(raw, false).kind).toBe('other');
		},
	);
});

it('undoes the entities it knows and leaves the rest', () => {
	expect(withoutEntities('&#61; &#x3d; &amp; &Colon; &unheard; &#0; &')).toBe('= = & : &unheard; \ufffd &');
});

it('spells an address so that nothing in it acts on markdown or HTML', () => {
	expect(spelledSafely(' https://h/![a](b)`~$<|>"\'%zz%20 c\n')).toBe('https://h/%21%5Ba%5D%28b%29%60%7E%24%3C%7C%3E%22%27%25zz%20%20c');
	expect(spelledSafely('https://h.example/a_b-c.png?d=e&f=g#h')).toBe('https://h.example/a_b-c.png?d=e&f=g#h');
});
