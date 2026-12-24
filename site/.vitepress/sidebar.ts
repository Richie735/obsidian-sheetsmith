/*
 * The site's sidebar: the guide's pages, then the component list, as plain data.
 *
 * Plain rather than computed from the registry because VitePress loads its
 * config through a bundler that leaves bare imports external and applies no
 * alias, so reaching `src/components/` from here would load the real `obsidian`
 * package, which has no runtime (`docs/features/user-docs-site.md`). So the names
 * are written out, and `sidebar.test.ts` holds them to the registry instead:
 * every registered type has exactly one entry, each entry's name is the one the
 * layout editor shows, and every linked page exists.
 */

export interface ComponentEntry {
	/** The registered type, as a layout file names it. */
	type: string;
	/** What the layout editor calls it (`componentDisplayName`). */
	name: string;
	/** The page's path under the site root, where the page exists yet. */
	page?: string;
}

export interface ComponentGroup {
	heading: string;
	components: readonly ComponentEntry[];
}

export const COMPONENT_GROUPS: readonly ComponentGroup[] = [
	{
		heading: 'Values',
		components: [
			{ type: 'card', name: 'Card', page: '/components/card' },
			{ type: 'card-set', name: 'Card set', page: '/components/card-set' },
			{ type: 'pool', name: 'Pool', page: '/components/pool' },
			{ type: 'track', name: 'Track', page: '/components/track' },
			{ type: 'table', name: 'Table', page: '/components/table' },
			{ type: 'roster', name: 'Roster', page: '/components/roster' },
		],
	},
	{
		heading: 'Text and pictures',
		components: [
			{ type: 'rich-text', name: 'Rich text', page: '/components/rich-text' },
			{ type: 'image', name: 'Image', page: '/components/image' },
			{ type: 'passport', name: 'Passport', page: '/components/passport' },
		],
	},
	{
		heading: 'Records',
		components: [
			{ type: 'record-set', name: 'Record set', page: '/components/record-set' },
			{ type: 'stat-block', name: 'Stat block', page: '/components/stat-block' },
		],
	},
	{
		heading: 'Containers',
		components: [
			{ type: 'group', name: 'Group', page: '/components/group' },
			{ type: 'tab-set', name: 'Tab set', page: '/components/tab-set' },
		],
	},
];

/** One sidebar line: a link where the page exists, a "coming" line where not. */
export interface SidebarItem {
	text: string;
	link?: string;
}

export interface SidebarSection {
	text: string;
	items: SidebarItem[];
}

/**
 * The sidebar drawn from a component list, the site's own by default. Every
 * registered component has a page now, so the coming branch is reached only by
 * a list a test hands in.
 */
export function componentSidebar(groups: readonly ComponentGroup[] = COMPONENT_GROUPS): SidebarSection[] {
	return groups.map((group) => ({
		text: group.heading,
		items: group.components.map((entry) =>
			entry.page === undefined
				? { text: `${entry.name}, coming` }
				: { text: entry.name, link: entry.page },
		),
	}));
}

/** The guide's pages, first in the sidebar, above the components. */
export const GUIDE_SECTION: SidebarSection = {
	text: 'Guide',
	items: [
		{ text: 'Getting started', link: '/guide/getting-started' },
		{ text: 'Formulas', link: '/guide/formulas' },
		{ text: 'Recipes', link: '/guide/recipes' },
		{ text: 'Keep a character as it was', link: '/guide/snapshots' },
		{ text: 'Pick from a compendium', link: '/guide/compendium' },
	],
};

/** The whole sidebar: the guide first, then every component under its heading. */
export function siteSidebar(): SidebarSection[] {
	return [GUIDE_SECTION, ...componentSidebar()];
}
