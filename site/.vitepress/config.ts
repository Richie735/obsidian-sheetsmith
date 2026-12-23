/*
 * The documentation site's VitePress config.
 *
 * Built by `npm run docs:build` after `site/generate.mjs` has written the
 * generated fragments, and published to GitHub Pages by `docs.yml`
 * (`docs/features/user-docs-site.md`). Never bundled into main.js.
 */

import { defineConfig, postcssIsolateStyles } from 'vitepress';
import { siteSidebar } from './sidebar';

const REPOSITORY = 'https://github.com/Richie735/obsidian-sheetsmith';

export default defineConfig({
	title: 'Sheetsmith',
	description: 'A character sheet builder for Obsidian.',
	lang: 'en-US',
	// The repository's Pages path. A custom domain would make this '/'.
	base: '/obsidian-sheetsmith/',
	cleanUrls: true,
	// The generated fragments are pulled into pages by `<!--@include: -->` and
	// are never pages themselves.
	srcExclude: ['.generated/**'],
	themeConfig: {
		nav: [
			{ text: 'Home', link: '/' },
			{ text: 'Guide', link: '/guide/getting-started', activeMatch: '/guide/' },
			{ text: 'Components', link: '/components/pool', activeMatch: '/components/' },
		],
		sidebar: siteSidebar(),
		socialLinks: [{ icon: 'github', link: REPOSITORY }],
		search: { provider: 'local' },
		outline: { level: [2, 3] },
	},
	vite: {
		css: {
			postcss: {
				// The page's own typography — `.vp-doc p`, `table`, `ul`, `a` and the
				// rest — kept off a live example, which wears `vp-raw`. A sheet's
				// paragraphs, tables and lists are styled by `styles.css` alone, as
				// in the app. Only the doc sheet: VitePress's base reset of inputs
				// and buttons still reaches the example, which is what the line
				// under it tells the reader about text fields.
				plugins: [postcssIsolateStyles({ includeFiles: [/vp-doc\.css/] })],
			},
		},
		resolve: {
			alias: {
				// The plugin's components import `setIcon` from 'obsidian', which
				// exists only inside the app. The live example runs them against
				// the same stub vitest and the harness use, and only the
				// example's client-only chunk ever reaches it. The path is built
				// without `node:url`, an import Obsidian's plugin review reports.
				obsidian: `${import.meta.dirname}/../../src/test/obsidian-stub.ts`,
			},
		},
	},
});
