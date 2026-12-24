import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { listComponentTypes } from '../../src/components';
import { componentDisplayName } from '../../src/editor/component-name';
import { COMPONENT_GROUPS, componentSidebar, GUIDE_SECTION, siteSidebar } from './sidebar';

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

	it('draws every component as a link to its page, with no coming line left', () => {
		const items = componentSidebar().flatMap((section) => section.items);
		expect(items).toHaveLength(entries.length);
		expect(items).toContainEqual({ text: 'Pool', link: '/components/pool' });
		expect(items).toContainEqual({ text: 'Tab set', link: '/components/tab-set' });
		for (const item of items) expect(item.link, item.text).toBeDefined();
	});

	it('draws a component with no page yet as a coming line', () => {
		// Synthetic: every real entry has a page, so only a handed-in list reaches this branch.
		const sections = componentSidebar([
			{
				heading: 'Later',
				components: [
					{ type: 'pool', name: 'Pool', page: '/components/pool' },
					{ type: 'future', name: 'Future' },
				],
			},
		]);
		expect(sections).toEqual([
			{
				text: 'Later',
				items: [{ text: 'Pool', link: '/components/pool' }, { text: 'Future, coming' }],
			},
		]);
	});
});

describe('the guide section', () => {
	it('comes first, above the components', () => {
		const sections = siteSidebar();
		expect(sections[0]).toBe(GUIDE_SECTION);
		expect(sections[1]?.text).toBe('Values');
		expect(sections.slice(1)).toEqual(componentSidebar());
	});

	it('links only to pages that exist', () => {
		expect(GUIDE_SECTION.items.map((item) => item.text)).toEqual([
			'Getting started',
			'Formulas',
			'Recipes',
			'Keep a character as it was',
			'Pick from a compendium',
		]);
		for (const item of GUIDE_SECTION.items) {
			const file = fileURLToPath(new URL(`..${item.link ?? ''}.md`, import.meta.url));
			expect(existsSync(file), file).toBe(true);
		}
	});
});
