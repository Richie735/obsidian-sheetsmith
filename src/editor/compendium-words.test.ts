import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/*
 * What the compendium editor calls a book that may be changed, everywhere at once
 * (`docs/features/compendium-editor-layout.md`, **The names**). It is read from the
 * source and not from a page, since a sentence nobody drew in a test is one nobody
 * looked at.
 */

const SRC = new URL('../', import.meta.url);

/** The files whose words are the compendium's: every module of it, and the words two of them share. */
const FILES = ['', 'editor/', 'view/'].flatMap((folder) =>
	readdirSync(new URL(folder === '' ? '.' : folder, SRC))
		.filter((name) => /^compendium.*\.ts$/.test(name) && !name.endsWith('.test.ts'))
		.map((name) => folder + name),
).concat('en.ts');

/** Every piece of text a file spells out, a template's between what it fills in. */
function textsIn(source: string): string[] {
	const found: string[] = [];
	const read = (node: ts.Node): void => {
		if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) found.push(node.text);
		ts.forEachChild(node, read);
	};
	read(ts.createSourceFile('a.ts', source, ts.ScriptTarget.Latest));
	return found;
}

const OLD = /\bmine\b|\b(?:my|your) version\b|\b(?:is|not|are) yours\b|\bas yours\b/i;

describe('the words for what may be changed', () => {
	it('are read out of the source, a template\'s too', () => {
		// `mine` in a name or a comment is nobody's to read.
		expect(textsIn('const mine = `This book is ${mine} mine`; /* mine */ say("as yours")').filter((text) => OLD.test(text))).toEqual([' mine', 'as yours']);
		expect(FILES).toContain('editor/compendium-entry-page.ts');
		expect(FILES.length).toBeGreaterThan(40);
	});

	it.each(FILES)('are not the old ones in %s', (file) => {
		expect(textsIn(readFileSync(new URL(file, SRC), 'utf8')).filter((text) => OLD.test(text))).toEqual([]);
	});
});
