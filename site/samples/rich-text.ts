/*
 * The Rich text page's samples.
 *
 * A backstory of two paragraphs, the second opening on a wikilink, so the link
 * is on screen in the note block and inside the box at any width. Written in
 * what the site can draw faithfully: `src/standalone/` has no markdown renderer,
 * so the component draws its own fallback, paragraphs and links and nothing
 * else (`docs/features/user-docs-site.md`, addendum, Rich text has no renderer
 * here). Nothing on screen is wrong; it is a subset of what the app draws.
 */

import type { ComponentPage } from './example';

export const RICH_TEXT_PAGE: ComponentPage = {
	type: 'rich-text',
	examples: {
		'rich-text': {
			layoutName: 'Rich text example',
			columns: 6,
			documented: 'backstory',
			samples: [
				{
					config: {
						id: 'backstory',
						type: 'rich-text',
						label: 'Backstory',
						position: { col: 1, row: 1, width: 4, height: 2 },
					},
					body: [
						'',
						'Raised on a river barge, Mira learned to read the water before she could read a map, and to keep a lantern lit through any storm.',
						'',
						'[[The Lantern Guild]] took her in the winter the barge went down, and she carries its messages now.',
						'',
					].join('\n'),
				},
			],
		},
	},
	published: [],
	defaults: {},
};
