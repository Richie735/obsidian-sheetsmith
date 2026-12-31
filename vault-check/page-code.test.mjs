/*
 * The code a check sends to the page, parsed here: a mistake in it is otherwise
 * found only in a run in the app, which stops a step that may take minutes to reach.
 *
 * **What a call puts into it stands as an optional chain**, `x?.y`, since that is what the
 * helpers that find an element answer: the element, or nothing. So does `EDITOR`. So
 * `${one(ENTRIES)}.scrollTop = 0` fails here as it does there. Any other name stands as
 * a plain one, such as a global a check sets. That something is missing or wrong is not
 * seen here, nor is code a check keeps in a constant before it sends it.
 */

import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const partOf = (put) => (ts.isCallExpression(put) || (ts.isIdentifier(put) && put.text === 'EDITOR') ? 'x?.y' : 'x');

/** The text of each literal that is handed to `evaluate`, with the line it is on. */
function sent(name, text) {
	const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
	const found = [];
	const walk = (node) => {
		if (ts.isCallExpression(node)) {
			const called = ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : node.expression.getText(source);
			const [code] = node.arguments;
			if (called === 'evaluate' && code !== undefined) {
				const line = source.getLineAndCharacterOfPosition(code.getStart(source)).line + 1;
				if (ts.isNoSubstitutionTemplateLiteral(code) || ts.isStringLiteral(code)) found.push({ line, code: code.text });
				else if (ts.isTemplateExpression(code)) found.push({ line, code: code.head.text + code.templateSpans.map(({ expression, literal }) => partOf(expression) + literal.text).join('') });
			}
		}
		ts.forEachChild(node, walk);
	};
	walk(source);
	return found;
}

/** Why the page would refuse it, or null. */
function refused(code) {
	try {
		new vm.Script(code);
		return null;
	} catch (error) {
		return error.message;
	}
}

const files = ['./', './checks/'].flatMap((folder) =>
	readdirSync(new URL(folder, import.meta.url))
		.filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'))
		.map((name) => `${folder}${name}`),
);

describe('the code a check sends to the page', () => {
	it('is read out of a source, and refused where it assigns to an optional chain', () => {
		const [first, second] = sent('one.mjs', 'ctx.evaluate(`${one(ENTRIES)}.scrollTop = 0`);\nawait ctx.evaluate(`((el) => { el.scrollTop = ${to}; return true; })(${one(ENTRIES)})`);');
		expect(refused(first.code)).toContain('Invalid left-hand side in assignment');
		expect([second.line, refused(second.code)]).toEqual([2, null]);
	});

	it('can be parsed, in every check and what they share', () => {
		const all = files.flatMap((name) => sent(name, readFileSync(new URL(name, import.meta.url), 'utf8')).map((one) => ({ name, ...one })));
		expect(all.length).toBeGreaterThan(200);
		expect(all.flatMap(({ name, line, code }) => (refused(code) === null ? [] : [`${name}:${line} ${refused(code)}`]))).toEqual([]);
	});
});
