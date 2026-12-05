import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { listComponentTypes } from '../../src/components';
import { componentDisplayName } from '../../src/editor/component-name';
import { COMPONENT_GROUPS, componentSidebar } from './sidebar';

/*
 * The site's navigation against the registry (`docs/features/user-docs-site.md`,
 * coverage). The sidebar is plain data, because VitePress's config loader cannot
 * reach the registry, so this is what keeps it whole: a component added to the
 * registry fails here until it is placed in the nav.
 */

const entries = COMPONENT_GROUPS.flatMap((group) => group.components);

describe('the component sidebar', () => {
	it('lists every registered component exactly once', () => {
		const registered = listComponentTypes();
		expect(registered.length).toBeGreaterThan(10);
		for (const type of registered) {
			expect(entries.filter((entry) => entry.type === type), type).toHaveLength(1);
		}
	});

	it('names no type the registry does not hold', () => {
		const registered = new Set(listComponentTypes());
		for (const entry of entries) expect(registered.has(entry.type), entry.type).toBe(true);
	});

	it('names each component as the layout editor does', () => {
		for (const entry of entries) expect(entry.name).toBe(componentDisplayName(entry.type));
	});

	it('links only to pages that exist', () => {
		const linked = entries.filter((entry) => entry.page !== undefined);
		expect(linked.length).toBeGreaterThan(0);
		for (const entry of linked) {
			const file = fileURLToPath(new URL(`..${entry.page ?? ''}.md`, import.meta.url));
			expect(existsSync(file), file).toBe(true);
		}
	});

	it('draws a page as a link and every other component as a coming line', () => {
		const items = componentSidebar().flatMap((section) => section.items);
		expect(items).toContainEqual({ text: 'Pool', link: '/components/pool' });
		expect(items).toContainEqual({ text: 'Record set, coming' });
		expect(items).toHaveLength(entries.length);
	});
});
