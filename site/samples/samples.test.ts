import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import { parseLayout, serialiseLayout } from '../../src/parse/layout';
import { isContainer } from '../../src/types';
import { walkLayout } from '../../src/view/grid-cells';
import { PAGES } from '.';
import { bodiesOf, layoutOf } from './files';

/*
 * Constraint 3 for every sample a page shows (`docs/features/user-docs-site.md`):
 * a page is the one place a reader copies a spelling from, so every layout it
 * prints has to survive the parser, and every section body has to read back and
 * write byte for byte.
 */

const examples = Object.values(PAGES).flatMap((page) => Object.entries(page.examples));

describe('a page sample', () => {
	it('exists', () => {
		expect(examples.length).toBeGreaterThan(2);
	});

	it.each(examples)('%s parses and serialises byte for byte', (_name, example) => {
		const text = serialiseLayout(layoutOf(example));
		expect(serialiseLayout(parseLayout(text))).toBe(text);
	});

	it.each(examples)('%s reads every section and writes it back unchanged', (_name, example) => {
		const bodies = bodiesOf(example);
		let read = 0;
		for (const { config } of walkLayout(layoutOf(example).components)) {
			const component = getComponent(config.type);
			expect(component, config.type).toBeDefined();
			if (component === undefined || isContainer(component)) continue;
			const body = bodies.get(config.id) ?? null;
			if (body === null) continue;
			const result = component.read(body, config);
			expect(result.ok, `${config.id}: ${'error' in result ? result.error : ''}`).toBe(true);
			if (!result.ok || result.data === null) continue;
			expect(component.write(result.data, body, config), config.id).toBe(body);
			read += 1;
		}
		expect(read).toBeGreaterThan(0);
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
