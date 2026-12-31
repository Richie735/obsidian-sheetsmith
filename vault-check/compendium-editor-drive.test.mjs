/*
 * That a check writes only what the runner puts back.
 */

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { asBuilt, outside } from './compendium-editor-drive.mjs';

it('writes no file that the running checks do not name', async () => {
	const vault = mkdtempSync(join(tmpdir(), 'sheetsmith-'));
	try {
		const ctx = { vault, mayWrite: ['Named.md'], evaluate: async () => true, log: () => undefined };
		await expect(outside(ctx, 'Other.md', Buffer.from('x'))).rejects.toThrow('Other.md is not among the files');
		expect(readdirSync(vault)).toEqual([]);
		await outside(ctx, 'Named.md', Buffer.from('x'));
		// Nor does putting a fixture back, which goes the same way.
		await expect(asBuilt({ ...ctx, mayWrite: [] }, { 'Named.md': Buffer.from('y') })).rejects.toThrow('Named.md is not among the files');
		expect(readdirSync(vault)).toEqual(['Named.md']);
	} finally {
		rmSync(vault, { recursive: true, force: true });
	}
});
