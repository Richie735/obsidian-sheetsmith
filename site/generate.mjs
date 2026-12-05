/*
 * Writes the documentation site's generated fragments: each component page's
 * title line, settings tables, published names, and layout and note blocks.
 *
 * A Node step before VitePress, on `harness/build.mjs`'s precedent, because
 * VitePress loads its config and data loaders through a bundler that leaves bare
 * imports external and applies no alias, so a component's `import { setIcon }
 * from 'obsidian'` would reach the real package, which has no runtime
 * (`docs/features/user-docs-site.md`). Here esbuild bundles `generate/index.ts`
 * with `obsidian` aliased to the stub, the bundle is imported from memory, and
 * its fragments are written under `site/.generated/`, which is gitignored.
 */

import esbuild from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, '.generated');

const built = await esbuild.build({
	entryPoints: [join(here, 'generate', 'index.ts')],
	bundle: true,
	format: 'esm',
	platform: 'node',
	target: 'es2022',
	write: false,
	logLevel: 'warning',
	alias: { obsidian: join(root, 'src', 'test', 'obsidian-stub.ts') },
});

const source = built.outputFiles[0].text;
const module = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const fragments = module.fragments();

await rm(out, { recursive: true, force: true });
for (const [path, text] of Object.entries(fragments)) {
	const target = join(out, path);
	await mkdir(dirname(target), { recursive: true });
	await writeFile(target, text);
}
console.log(`Wrote ${Object.keys(fragments).length} fragments to site/.generated/`);
