/*
 * Every generated fragment the component pages and the guide pages include, by
 * its path under `site/.generated/`.
 *
 * Run in Node before VitePress by `site/generate.mjs`, which bundles this with
 * the `obsidian` alias VitePress's own config loader would not apply
 * (`docs/features/user-docs-site.md`). Nothing here needs a DOM: the field
 * specs, the samples, the layout serialiser and the note writers are pure.
 */

import { getComponent } from '../../src/components';
import type { ComponentDefinition } from '../../src/types';
import { componentDisplayName } from '../../src/editor/component-name';
import type { ComponentPage, PublishedName } from '../samples/example';
import { PAGES } from '../samples';
import { layoutBlock, noteBlock } from './blocks';
import { guideFragments } from './guide';
import { settingsTable } from './settings-table';

/** The page's title and its one line: the editor's name, and the picker's. */
function titleFragment(page: ComponentPage, component: ComponentDefinition): string {
	return `# ${componentDisplayName(page.type)}\n\n${component.description}\n`;
}

/** A value as the names table writes it: text in code, so a reader sees where it starts and ends. */
function valueText(value: PublishedName['value']): string {
	if (typeof value === 'string') return `\`${value}\``;
	return typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
}

/** The names the documented component publishes, with their worth on the example. */
function namesFragment(page: ComponentPage): string {
	const rows = page.published.map(
		(entry) => `| \`${entry.name}\` | ${entry.meaning} | ${valueText(entry.value)} |`,
	);
	return ['| Name | What it is | On the example |', '| --- | --- | --- |', ...rows, ''].join('\n');
}

export function fragments(): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [slug, page] of Object.entries(PAGES)) {
		const component = getComponent(page.type);
		if (component === undefined) throw new Error(`No component is registered as "${page.type}".`);
		out[`${slug}/title.md`] = titleFragment(page, component);
		out[`${slug}/settings.md`] = settingsTable(component.configFields, page.defaults);
		// A component that publishes nothing has no names table; its page says so in prose.
		if (page.published.length > 0) out[`${slug}/names.md`] = namesFragment(page);
		for (const [name, example] of Object.entries(page.examples)) {
			out[`${slug}/${name}.layout.md`] = layoutBlock(example);
			out[`${slug}/${name}.note.md`] = noteBlock(example);
		}
	}
	return { ...out, ...guideFragments() };
}
