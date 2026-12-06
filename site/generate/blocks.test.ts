import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEW_LAYOUT_LABEL } from '../../src/editor/new-layout';
import { serialiseLayout } from '../../src/parse/layout';
import { PAGES } from '../samples';
import { layoutOf } from '../samples/files';
import { RECIPE_EXAMPLES } from '../samples/recipes';
import {
	BLANK_SOURCE_LABEL,
	ENTRY_KEYS,
	entryLines,
	entrySentences,
	fenceFor,
	layoutFence,
	layoutBlock,
	noteBlock,
	PASTE_SOURCE_LABEL,
	START_FROM_LABEL,
	withArticle,
} from './blocks';

/*
 * A page's layout and note blocks (`docs/features/user-docs-site.md`,
 * generation): the layout block is the serialiser's own output with the
 * documented entry highlighted, and the note block's fence outlasts the fences
 * inside it.
 */

const examples = Object.values(PAGES).flatMap((page) => Object.entries(page.examples));

describe('the layout block', () => {
	it.each(examples)('%s is the serialised layout, the documented entry highlighted', (_name, example) => {
		const serialised = serialiseLayout(layoutOf(example));
		const block = layoutBlock(example);
		// A component page's example always names the entry it documents.
		expect(example.documented).toBeDefined();
		const [first, last] = entryLines(serialised, example.documented ?? '');
		expect(block.startsWith(`\`\`\`json{${first}-${last}}\n${serialised}\`\`\`\n`)).toBe(true);
		const lines = serialised.split('\n');
		const entry = lines.slice(first - 1, last).join('\n');
		expect(JSON.parse(entry.replace(/,$/, ''))).toMatchObject({ id: example.documented });
	});

	it('highlights nothing where an example documents no one entry, as a recipe does', () => {
		const recipe = RECIPE_EXAMPLES.rests;
		if (recipe === undefined) throw new Error('No rest recipe.');
		const serialised = serialiseLayout(layoutOf(recipe));
		expect(layoutFence(recipe)).toBe(`\`\`\`json\n${serialised}\`\`\`\n`);
	});

	it("names the New layout dialog's controls in its own words", () => {
		const source = readFileSync(new URL('../../src/editor/new-layout.ts', import.meta.url), 'utf8');
		expect(source).toContain(`setName('${START_FROM_LABEL}')`);
		expect(source).toContain(`'${PASTE_SOURCE_LABEL}')`);
		expect(source).toContain(`'${BLANK_SOURCE_LABEL}')`);
		const block = layoutBlock(Object.values(PAGES)[0]?.examples.pool ?? examples[0]![1]);
		expect(block).toContain(
			`select **${NEW_LAYOUT_LABEL}** in the layout editor, set **${START_FROM_LABEL}** to **${PASTE_SOURCE_LABEL}**, and paste it.`,
		);
	});
});

describe("the layout block's sentences on id and label", () => {
	/** The sentences under a page's first example. */
	const said = (slug: string): string => {
		const example = Object.values(PAGES[slug]?.examples ?? {})[0];
		if (example === undefined) throw new Error(`No example on ${slug}.`);
		return entrySentences(example);
	};

	it.each(examples)('%s opens on what every entry carries', (_name, example) => {
		expect(layoutBlock(example)).toContain(`\n${ENTRY_KEYS} Here \`${example.documented ?? ''}\``);
	});

	it.each(['rich-text', 'image', 'group', 'tab-set'])('says %s publishes nothing', (slug) => {
		expect(said(slug)).toMatch(/publishes nothing, so no formula reads it\./);
		expect(said(slug)).not.toContain('formulas read');
	});

	it.each(['group', 'tab-set'])('says %s has no section in the note', (slug) => {
		expect(said(slug)).toMatch(/has no section in the note\.$/);
	});

	it("calls a Passport's id the first half of its names, and says its label is hidden here", () => {
		expect(said('passport')).toContain('Here `character` is the first half of every name Character publishes, as `character.name`.');
		expect(said('passport')).toContain('**Hide label** keeps it off the sheet here.');
	});

	it("takes an article by paste.ts's own rule", () => {
		/*
		 * `aType` in `src/editor/paste.ts` is the plugin's spelling, unexported, and
		 * exporting it would move `main.js`. So the rule is restated and held here
		 * to the same text, and to what it gives.
		 */
		const rule = "`${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`";
		for (const file of ['../../src/editor/paste.ts', './blocks.ts']) {
			expect(readFileSync(new URL(file, import.meta.url), 'utf8'), file).toContain(rule);
		}
		expect(withArticle('Image')).toBe('an Image');
		expect(withArticle('Pool')).toBe('a Pool');
	});

	it('calls a bare published id the name formulas read, and a list the first argument of sum() and count()', () => {
		expect(said('pool')).toContain('Here `hit_points` is the name formulas read Hit points by.');
		expect(said('record-set')).toContain('Here `features` is the first argument `sum()` and `count()` take to read the rows of Features.');
	});
});

describe('the note block', () => {
	it('is fenced one backtick longer than the longest run inside it', () => {
		expect(fenceFor('no fences')).toBe('```');
		expect(fenceFor('```sheet\nvalue: 1\n```')).toBe('````');
		expect(fenceFor('`````')).toBe('``````');
	});

	it.each(examples)('%s opens on its layout name and outlasts its sections', (_name, example) => {
		const block = noteBlock(example);
		const fence = /^`+/.exec(block)?.[0] ?? '';
		// Three where the note holds no fence of its own (a table, prose, an
		// embed); longer wherever it does, which the loop below holds.
		expect(fence.length).toBeGreaterThanOrEqual(3);
		expect(block).toContain(`sheet-layout: ${example.layoutName}`);
		const inner = block.slice(fence.length, block.lastIndexOf(fence));
		for (const run of inner.match(/`+/g) ?? []) expect(run.length).toBeLessThan(fence.length);
	});
});
