/*
 * The Image page's samples.
 *
 * A portrait, two columns wide and three tall, whose note holds an embed. The
 * example's own `pictures` map turns the embed's name into the site's own
 * drawing, so the picture comes from the site and no request leaves it.
 */

import type { ComponentPage } from './example';

export const IMAGE_PAGE: ComponentPage = {
	type: 'image',
	examples: {
		image: {
			layoutName: 'Image example',
			columns: 6,
			documented: 'portrait',
			samples: [
				{
					config: {
						id: 'portrait',
						type: 'image',
						label: 'Portrait',
						position: { col: 1, row: 1, width: 2, height: 3 },
					},
					body: '\n![[Portrait.png]]\n',
				},
			],
			pictures: { 'Portrait.png': '/images/samples/portrait.svg' },
		},
	},
	published: [],
	defaults: {},
};
