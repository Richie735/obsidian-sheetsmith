import { describe, expect, it } from 'vitest';
import { lineAt, pathOffset, syntaxErrorOffset, withoutEnginePosition } from './json-position';

describe('syntaxErrorOffset', () => {
	it('is null for text that is JSON', () => {
		expect(syntaxErrorOffset('{"a": [1, 2.5e3, "x\\n", true, null]}\n')).toBeNull();
	});

	it('places a comma missing at the end of a line just after that line\'s value', () => {
		const text = '{\n\t"a": 1\n\t"b": 2\n}';
		const offset = syntaxErrorOffset(text);
		expect(offset).toBe(text.indexOf('1') + 1);
		expect(lineAt(text, offset ?? 0)).toBe(2);
	});

	it('places it after trailing spaces are passed over, still on the value\'s line', () => {
		const text = '{\n\t"a": "x"   \n\n\t"b": 2\n}';
		expect(lineAt(text, syntaxErrorOffset(text) ?? 0)).toBe(2);
	});

	it('places a comma missing between array items after the item before', () => {
		const text = '[\n\t1\n\t2\n]';
		expect(syntaxErrorOffset(text)).toBe(text.indexOf('1') + 1);
	});

	it('places a missing comma on one line just after the value, not on the next key', () => {
		const text = '{"a": 1 "b": 2}';
		expect(syntaxErrorOffset(text)).toBe(text.indexOf('1') + 1);
	});

	it('stops at the end of an object never closed', () => {
		const text = '{\n\t"a": {\n\t\t"b": 1\n';
		expect(syntaxErrorOffset(text)).toBe(text.length);
	});

	it('stops at the brace after a trailing comma', () => {
		const text = '{"a": 1,\n}';
		expect(syntaxErrorOffset(text)).toBe(text.indexOf('}'));
	});

	it('stops at the start of an empty text', () => {
		expect(syntaxErrorOffset('')).toBe(0);
		expect(syntaxErrorOffset('   ')).toBe(3);
	});

	it('agrees with the engine about what is JSON, without reading its message', () => {
		for (const text of ['{}', '[]', '"x"', '{"a":}', '[1,]', '{"a" 1}', 'nul', '{"a":1}x', '"\\q"']) {
			let parses = true;
			try {
				JSON.parse(text);
			} catch {
				parses = false;
			}
			expect(syntaxErrorOffset(text) === null).toBe(parses);
		}
	});
});

describe('pathOffset', () => {
	const text = [
		'{',
		'\t"name": "X",',
		'\t"components": [',
		'\t\t{ "id": "a" },',
		'\t\t{',
		'\t\t\t"id": "g",',
		'\t\t\t"children": [',
		'\t\t\t\t{ "id": "b" }',
		'\t\t\t]',
		'\t\t}',
		'\t]',
		'}',
	].join('\n');

	it('maps a path to the line its value opens on', () => {
		expect(lineAt(text, pathOffset(text, ['components', 0]) ?? 0)).toBe(4);
		expect(lineAt(text, pathOffset(text, ['components', 1]) ?? 0)).toBe(5);
		expect(lineAt(text, pathOffset(text, ['components', 1, 'children', 0]) ?? 0)).toBe(8);
		expect(lineAt(text, pathOffset(text, ['name']) ?? 0)).toBe(2);
	});

	it('is null for a path the text does not hold', () => {
		expect(pathOffset(text, ['components', 7])).toBeNull();
	});
});

describe('withoutEnginePosition', () => {
	it("drops V8's position and line clause, and ends the sentence", () => {
		expect(
			withoutEnginePosition(
				"Layout file is not valid JSON: Expected ',' or '}' after property value in JSON at position 41 (line 3 column 2)",
			),
		).toBe("Layout file is not valid JSON: Expected ',' or '}' after property value.");
	});

	it("drops V8's older position clause without a line", () => {
		expect(withoutEnginePosition('Unexpected token } in JSON at position 12')).toBe(
			'Unexpected token }.',
		);
	});

	it("leaves WebKit's message, which carries no position, as it is", () => {
		expect(withoutEnginePosition("JSON Parse error: Expected '}'")).toBe(
			"JSON Parse error: Expected '}'",
		);
	});
});
