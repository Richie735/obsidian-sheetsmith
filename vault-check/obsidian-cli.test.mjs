/*
 * The CLI exits 0 on every failure, so this parser is the only thing standing
 * between a failure and a silent pass. Each string below is one the CLI really
 * printed on 2026-12-03, against Obsidian 1.15.1.
 */

import { describe, expect, it } from 'vitest';

import { parseCdp, parseEvaluate, parseOutput } from './obsidian-cli.mjs';

const EXCEPTION_REPLY = `{
  "exceptionDetails": {
    "columnNumber": 0,
    "exception": {
      "className": "Error",
      "description": "Error: boom\\n    at <anonymous>:1:7",
      "subtype": "error",
      "type": "object"
    },
    "exceptionId": 2,
    "lineNumber": 0,
    "text": "Uncaught"
  },
  "result": {
    "className": "Error",
    "description": "Error: boom\\n    at <anonymous>:1:7",
    "subtype": "error",
    "type": "object"
  }
}
`;

const VALUE_REPLY = `{
  "result": {
    "description": "2",
    "type": "number",
    "value": 2
  }
}
`;

describe('parseOutput', () => {
	it.each([
		['Vault not found.\n', 'Vault not found.'],
		['Error: x\n', 'Error: x'],
		["Error: 'Bogus.method' wasn't found\n", "Error: 'Bogus.method' wasn't found"],
	])('throws the line the CLI printed for %j', (stdout, line) => {
		expect(() => parseOutput(stdout)).toThrow(line);
		expect(() => parseCdp(stdout)).toThrow(line);
		expect(() => parseEvaluate(stdout)).toThrow(line);
	});

	it('passes ordinary output through', () => {
		expect(parseOutput('No errors captured.\n')).toBe('No errors captured.');
		expect(parseOutput('name\tvault\n')).toBe('name\tvault');
	});
});

describe('parseEvaluate', () => {
	it("throws what the page threw, from a dev:cdp exceptionDetails reply", () => {
		expect(() => parseEvaluate(EXCEPTION_REPLY)).toThrow('Error: boom');
	});

	it('returns the value of a {"result":…} reply', () => {
		expect(parseEvaluate(VALUE_REPLY)).toBe(2);
	});
});

describe('parseCdp', () => {
	it('returns the protocol JSON as it is', () => {
		expect(parseCdp('{"data":"aGk="}\n')).toEqual({ data: 'aGk=' });
	});

	it('refuses output that is not JSON rather than reading it as a value', () => {
		expect(() => parseCdp('=> 2\n')).toThrow('not JSON');
	});
});
