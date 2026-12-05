import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/*
 * The home page (`docs/features/user-docs-site.md`): a hero with the README's
 * two screenshots, and four cards that each link somewhere real.
 */

const home = readFileSync(new URL('./index.md', import.meta.url), 'utf8');
const [, frontmatter = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(home) ?? [];

/** The `/components/<slug>` and `/guide/<slug>` pages that exist, as the sidebar links them. */
function pageExists(path: string): boolean {
	const match = /^\/(components|guide)\/([a-z-]+)(?:#([a-z-]+))?$/.exec(path);
	if (match === null) return false;
	const file = new URL(`./${match[1] ?? ''}/${match[2] ?? ''}.md`, import.meta.url);
	if (!existsSync(file)) return false;
	const anchor = match[3];
	if (anchor === undefined) return true;
	// A heading VitePress slugs to the anchor: lower case, spaces to hyphens.
	const page = readFileSync(file, 'utf8');
	return page.split('\n').some(
		(line) => /^#{2,3} /.test(line) && line.replace(/^#+ /, '').toLowerCase().replace(/ /g, '-') === anchor,
	);
}

describe('the home page', () => {
	it('has no README include, so the README carries no markers for it', () => {
		expect(home).not.toContain('@include');
		const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
		expect(readme).not.toContain('#region');
		// And the README still points readers here.
		expect(readme).toContain('https://richie735.github.io/obsidian-sheetsmith/');
	});

	it("shows the README's screenshots, copied into the site rather than linked", () => {
		for (const [scheme, name] of [
			['light', 'character-sheet-light.png'],
			['dark', 'character-sheet.png'],
		] as const) {
			expect(frontmatter).toContain(`${scheme}: /images/${name}`);
			const copy = readFileSync(new URL(`./public/images/${name}`, import.meta.url));
			const original = readFileSync(new URL(`../images/${name}`, import.meta.url));
			expect(copy.equals(original), name).toBe(true);
		}
	});

	it('links every card to a page that exists', () => {
		const links = [...frontmatter.matchAll(/^ {4}link: '?([^'\n]+)'?$/gm)].map((match) => match[1] ?? '');
		expect(links.length).toBeGreaterThanOrEqual(3);
		expect(links.length).toBeLessThanOrEqual(4);
		for (const link of links) expect(pageExists(link), link).toBe(true);
	});

	it('opens with Get started, then Components, each to a page that exists', () => {
		const actions = [...frontmatter.matchAll(/^ {6}text: (.+)\n {6}link: (.+)$/gm)].map((match) => [match[1], match[2]]);
		expect(actions.map(([text]) => text)).toEqual(['Get started', 'Components', 'GitHub']);
		expect(actions[0]?.[1]).toBe('/guide/getting-started');
		expect(frontmatter).toMatch(/text: Components\n {6}link: \/components\/pool/);
		expect(frontmatter).toMatch(/- theme: alt\n {6}text: Components/);
		for (const [text, link] of actions.slice(0, 2)) expect(pageExists(link ?? ''), text).toBe(true);
	});

	it('links the formulas card to the formula reference', () => {
		expect(frontmatter).toMatch(/title: Connect cards with formulas\n.*\n {4}link: \/guide\/formulas\n {4}linkText: Read the formula reference/);
	});

	it('draws no example: the hero and the cards are the whole page', () => {
		expect(body.trim()).toBe('');
		expect(home).not.toContain('LiveExample');
	});

	it('uses no em dash', () => {
		expect(home).not.toContain('—');
	});
});
