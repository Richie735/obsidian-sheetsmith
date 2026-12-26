import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { expect, it } from 'vitest';

/*
 * What only the tests may use stays out of what ships
 * (`docs/features/safe-entry-text.md`, criterion 23): the two packages that read a
 * text for the independent reader, and the reader itself.
 */
it('puts nothing of the tests in main.js', async () => {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const config = readFileSync(`${root}esbuild.config.mjs`, 'utf8');
	const external = [...(/external: \[([\s\S]*?)\]/.exec(config)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(([, name = '']) => name);
	expect(external).toContain('obsidian');
	const { metafile } = await build({
		absWorkingDir: root,
		entryPoints: ['src/main.ts'],
		bundle: true,
		external: [...external, ...builtinModules],
		format: 'cjs',
		target: 'es2022',
		write: false,
		metafile: true,
		logLevel: 'silent',
	});
	const inputs = Object.keys(metafile.inputs);
	// It read the plugin, the rule included, so what it does not find is not there.
	expect(inputs).toContain('src/parse/safe-text.ts');
	expect(inputs.length).toBeGreaterThan(200);
	expect(inputs.filter((path) => /node_modules\/(?:markdown-it|parse5)\/|^src\/test\//.test(path))).toEqual([]);
});
