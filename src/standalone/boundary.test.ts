import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

/*
 * The boundary around `src/standalone/`, driven through eslint itself, in the
 * style of `components/isolation.test.ts` (`docs/features/user-docs-site.md`).
 *
 * Two rules. Nothing the plugin reaches imports `standalone/`, so `main.js`
 * stays what it was whatever the documentation site needs; and `standalone/`
 * takes nothing from `obsidian` or from `src/test/`, so the site bundles no
 * test double by way of it.
 *
 * The first rule is the one that is easy to lose without noticing. Flat config
 * replaces `no-restricted-imports`' options per matched file, so the refusal is
 * repeated in each block that restricts imports for part of `src/`. A block
 * that forgot it would leave its folder free to import `standalone/`, and the
 * cases below name one file from each of those blocks so that shows up here.
 */

const RULE = 'no-restricted-imports';

const REPO = fileURLToPath(new URL('../../', import.meta.url));

/** Files the TypeScript project already knows, one per block that restricts imports. */
const AS = {
	view: fileURLToPath(new URL('../view/sheet-view.ts', import.meta.url)),
	main: fileURLToPath(new URL('../main.ts', import.meta.url)),
	parse: fileURLToPath(new URL('../parse/character.ts', import.meta.url)),
	formula: fileURLToPath(new URL('../formula/sheet.ts', import.meta.url)),
	component: fileURLToPath(new URL('../components/pool.ts', import.meta.url)),
	registry: fileURLToPath(new URL('../components/index.ts', import.meta.url)),
	standalone: fileURLToPath(new URL('./draw.ts', import.meta.url)),
} as const;

const eslint = new ESLint({ cwd: REPO });

async function lintAs(filePath: string, source: string): Promise<string[]> {
	const [result] = await eslint.lintText(`${source}\n`, { filePath });
	const parseErrors = (result?.messages ?? []).filter((m) => m.ruleId === null);
	// An unparseable snippet reports nothing restricted, which would read as
	// "allowed" when nothing was examined at all.
	expect(parseErrors.map((m) => m.message)).toEqual([]);
	return (result?.messages ?? []).filter((m) => m.ruleId === RULE).map((m) => m.message);
}

describe('src/standalone is out of the plugin', () => {
	// The first lint builds the type-aware program, which is slow cold.
	beforeAll(async () => {
		await lintAs(AS.view, "import { drawSheet } from '../standalone/draw';");
	}, 60_000);

	const REFUSED: [keyof typeof AS, string][] = [
		['view', "import { drawSheet } from '../standalone/draw';"],
		['view', "import { readSections } from '../standalone/sections';"],
		['main', "import { drawSheet } from './standalone/draw';"],
		['parse', "import { readSections } from '../standalone/sections';"],
		['formula', "import { sheetEnv } from '../standalone/draw';"],
		['component', "import { readSections } from '../standalone/sections';"],
		['registry', "import { drawSheet } from '../standalone/draw';"],
	];

	it.each(REFUSED)('refuses it from %s: %s', async (where, source) => {
		const messages = await lintAs(AS[where], source);
		expect(messages.some((m) => m.includes('src/standalone/'))).toBe(true);
	});

	it('still lets a view import what it always did', async () => {
		expect(await lintAs(AS.view, "import { renderGrid } from './grid-cells';")).toEqual([]);
	});
});

describe('src/standalone takes nothing from the app or the tests', () => {
	it.each([
		"import { Platform } from 'obsidian';",
		"import { App } from '../test/obsidian-stub';",
	])('refuses %s', async (source) => {
		const messages = await lintAs(AS.standalone, source);
		expect(messages).toHaveLength(1);
	});

	it('allows the plugin modules it draws through', async () => {
		expect(await lintAs(AS.standalone, "import { renderGrid } from '../view/grid-cells';")).toEqual([]);
	});
});
