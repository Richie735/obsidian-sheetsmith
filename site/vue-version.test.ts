import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/*
 * `vue` is listed beside `vitepress` because the site's theme imports it and
 * Obsidian's plugin review reports an import `package.json` does not list
 * (`docs/features/user-docs-site.md` § Gates and dependency). VitePress brings
 * its own, so the listed one is a second version to keep in step. Out of step,
 * npm installs both, and the site is built on the listed one, which VitePress
 * looks for first, rather than on the one VitePress was installed with.
 */

const fromHere = createRequire(import.meta.url);
const versionOf = (require: ReturnType<typeof createRequire>, name: string): string =>
	(require(`${name}/package.json`) as { version: string }).version;

describe("the site's vue", () => {
	it('is pinned exactly to the version VitePress resolves', () => {
		const { devDependencies } = JSON.parse(
			readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
		) as { devDependencies: Record<string, string> };
		// Resolved from inside VitePress, so a copy nested under it is the one found.
		const fromVitePress = createRequire(fromHere.resolve('vitepress/package.json'));
		expect(devDependencies.vue).toBe(versionOf(fromVitePress, 'vue'));
	});
});
