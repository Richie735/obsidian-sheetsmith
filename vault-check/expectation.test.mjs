import { describe, expect, it } from 'vitest';

import { expect as expectSame, expectBytes } from './expectation.mjs';

describe('a check\'s expectation', () => {
	it('takes the same values in another key order, at any depth', () => {
		expect(() => expectSame({ height: 89, marks: [{ a: 1, b: 2 }] }, { marks: [{ b: 2, a: 1 }], height: 89 }, 'the row')).not.toThrow();
	});

	it('fails on another value, another order in a list, and a key only one side has', () => {
		expect(() => expectSame({ height: 89, marks: [] }, { marks: [], height: 90 }, 'the row')).toThrow(
			'the row: read {"height":89,"marks":[]}, expected {"height":90,"marks":[]}',
		);
		expect(() => expectSame(['a', 'b'], ['b', 'a'], 'the names')).toThrow();
		expect(() => expectSame({ a: 1 }, { a: 1, b: null }, 'the state')).toThrow();
		expect(() => expectSame({}, [], 'the list')).toThrow();
	});

	it('tells null, a missing value and text apart', () => {
		expect(() => expectSame(null, undefined, 'the label')).toThrow();
		expect(() => expectSame(1, '1', 'the count')).toThrow();
		expect(() => expectSame(null, null, 'the label')).not.toThrow();
	});
});

describe('two files held to the same bytes', () => {
	it('pass where they are, and say which bytes differ where they are not', () => {
		const wanted = Buffer.from('{ "range": "45 paces" }');
		expect(() => expectBytes(Buffer.from(wanted), wanted, 'the file')).not.toThrow();
		expect(() => expectBytes(Buffer.from('{ "range": "45 paces40 paces" }'), wanted, 'the file')).toThrow(/^the file: differs from byte 20\. Read 31 bytes, .*45 paces40 paces.*; expected 23, /);
		expect(() => expectBytes(Buffer.alloc(0), wanted, 'the file')).toThrow('the file: differs from byte 0. Read 0 bytes, ""; expected 23,');
	});
});
