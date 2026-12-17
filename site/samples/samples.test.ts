import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import { parseLayout, serialiseLayout } from '../../src/parse/layout';
import { isContainer } from '../../src/types';
import { walkLayout } from '../../src/view/grid-cells';
import { namedExamples, PAGES } from '.';
import { bodiesOf, layoutOf } from './files';

/*
 * Constraint 3 for every sample a page shows (`docs/features/user-docs-site.md`):
 * a page is the one place a reader copies a spelling from, so every layout it
 * prints has to survive the parser, and every section body has to read back and
 * write byte for byte. The guide pages' examples and the formula reference's are
 * walked with the component pages' (the fourth addendum).
 */

const examples = namedExamples();

describe('a page sample', () => {
	it('exists', () => {
		expect(examples.length).toBeGreaterThan(2);
	});

	it.each(examples)('%s parses and serialises byte for byte', (_name, example) => {
		const text = serialiseLayout(layoutOf(example));
		expect(serialiseLayout(parseLayout(text))).toBe(text);
	});

	it('has a name no other example on the site has', () => {
		const names = examples.map(([name]) => name);
		expect(names.length).toBeGreaterThan(Object.keys(PAGES).length);
		expect(new Set(names).size).toBe(names.length);
	});

	it.each(examples)('%s reads every section and writes it back unchanged', (_name, example) => {
		const bodies = bodiesOf(example);
		let read = 0;
		let stored = 0;
		for (const { config } of walkLayout(layoutOf(example).components)) {
			const component = getComponent(config.type);
			expect(component, config.type).toBeDefined();
			if (component === undefined || isContainer(component)) continue;
			const body = bodies.get(config.id) ?? null;
			if (body === null) continue;
			stored += 1;
			const result = component.read(body, config);
			expect(result.ok, `${config.id}: ${'error' in result ? result.error : ''}`).toBe(true);
			if (!result.ok || result.data === null) continue;
			expect(component.write(result.data, body, config), config.id).toBe(body);
			read += 1;
		}
		// The formula ring stores nothing: two Computed cards, each reading the other.
		expect(read).toBe(stored);
	});

	it('stores a section in every example but the formula ring', () => {
		for (const [name, example] of examples.filter(([named]) => named !== 'formula-ring')) {
			expect([...bodiesOf(example).values()].some((body) => body !== null), name).toBe(true);
		}
	});

	it.each(Object.entries(PAGES))('%s documents its own type in every example', (_slug, page) => {
		for (const example of Object.values(page.examples)) {
			const documented = walkLayout(layoutOf(example).components).find(
				(entry) => entry.config.id === example.documented,
			);
			expect(documented?.config.type).toBe(page.type);
		}
	});

	it('maps every picture to a file the site serves', () => {
		const mapped = examples.flatMap(([, example]) => Object.values(example.pictures ?? {}));
		expect(mapped.length).toBeGreaterThan(0);
		for (const path of mapped) {
			const file = fileURLToPath(new URL(`../public${path}`, import.meta.url));
			expect(existsSync(file), file).toBe(true);
		}
	});
});

/**
 * A markdown table's header rows, each with the separator line under it: a pipe
 * line followed by a line of dashes. The separator is held too, because the
 * plugin writes it `|---|` and a sample once printed `| --- |`, which reads and
 * round-trips alike but is not what a new table in the note looks like.
 */
function headerRows(text: string): string[] {
	const lines = text.split('\n');
	return lines.flatMap((line, at) => {
		const next = lines[at + 1] ?? '';
		return line.startsWith('|') && /^\|\s*-/.test(next) ? [line, next] : [];
	});
}

describe("a sample note's table", () => {
	/*
	 * A computed column is never written to the note, not even its heading
	 * (`table.ts` and `roster.ts`, `storedColumns`), so a sample showing one
	 * would print a note the plugin never writes. Held against the component's
	 * own write of the same data into a section that does not exist yet.
	 */
	/*
	 * The blank line after the heading. The plugin opens every section it
	 * creates on one (`freshBody` in `parse/fenced.ts`, `freshTable` in
	 * `parse/table.ts`, `writeBodyText` in `parse/markdown-body.ts`), so a sample
	 * opens the same way, held to the component's own write of the same data
	 * into a section that does not exist yet.
	 */
	it('opens on the blank line the component writes after a new heading', () => {
		const checked: string[] = [];
		for (const [name, example] of examples) {
			const bodies = bodiesOf(example);
			for (const { config } of walkLayout(layoutOf(example).components)) {
				const component = getComponent(config.type);
				const body = bodies.get(config.id) ?? null;
				if (component === undefined || isContainer(component) || body === null) continue;
				const result = component.read(body, config);
				if (!result.ok || result.data === null) continue;
				const written = component.write(result.data, null, config);
				if (written.trim() === '') continue;
				const lead = (text: string): string => /^\n*/.exec(text)?.[0] ?? '';
				expect(lead(body), `${name}: ${config.id}`).toBe(lead(written));
				checked.push(`${name}: ${config.id}`);
			}
		}
		expect(checked).toEqual(
			expect.arrayContaining(['pool: hit_points', 'table: inventory', 'roster: abilities', 'tab-set: notes', 'group: armor_class']),
		);
	});

	it('heads its columns, separator included, exactly as the component writes them', () => {
		const checked: string[] = [];
		for (const [name, example] of examples) {
			const bodies = bodiesOf(example);
			for (const { config } of walkLayout(layoutOf(example).components)) {
				const component = getComponent(config.type);
				const body = bodies.get(config.id) ?? null;
				if (component === undefined || isContainer(component) || body === null) continue;
				const result = component.read(body, config);
				if (!result.ok || result.data === null) continue;
				const written = headerRows(component.write(result.data, null, config));
				// A component whose fresh write holds no table has nothing to hold the sample to.
				if (written.length === 0) continue;
				expect(headerRows(body), `${name}: ${config.id}`).toEqual(written);
				checked.push(`${name}: ${config.id}`);
			}
		}
		expect(checked).toEqual(expect.arrayContaining(['table: inventory', 'roster: abilities', 'formulas: inventory']));
	});
});
