/*
 * The manifest is what proves a run left the vault as it found it, so its two
 * ways of being wrong are both silent: an exclusion that leaves out too much
 * hides a write, and a diff that misses a kind of change reports a clean vault.
 * Run against a temp folder, never a vault.
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	EXCLUDED,
	backupStore,
	createdProblem,
	describeDiff,
	diffManifests,
	digest,
	identityProblem,
	isClean,
	isExcluded,
	manifest,
	removeCreated,
	sameFolder,
} from './vault-guard.mjs';

let root;
let elsewhere;

const put = (path, text) => {
	mkdirSync(join(root, path, '..'), { recursive: true });
	writeFileSync(join(root, path), text);
};

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'sheetsmith-vault-guard-'));
	elsewhere = mkdtempSync(join(tmpdir(), 'sheetsmith-vault-guard-repo-'));
	put('Characters/Records.md', '# Records\n');
	put('Sheetsmith layouts/Record variations.sheetsmith', '{}\n');
	put('.obsidian/app.json', '{}\n');
	put('.obsidian/workspace.json', '{"a":1}\n');
	put('.obsidian/workspace-mobile.json', '{"a":1}\n');
	mkdirSync(join(root, '.obsidian/plugins'), { recursive: true });
	writeFileSync(join(elsewhere, 'main.js'), 'one');
	symlinkSync(elsewhere, join(root, '.obsidian/plugins/sheetsmith'));
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
	rmSync(elsewhere, { recursive: true, force: true });
});

describe('the exclusion list', () => {
	it('gives every entry a reason', () => {
		expect(EXCLUDED.length).toBeGreaterThan(0);
		for (const entry of EXCLUDED) expect(entry.why.length).toBeGreaterThan(10);
	});

	it('excludes a listed path and anything under it, and nothing that only shares a prefix', () => {
		expect(isExcluded('.obsidian/workspace.json')).toBe(true);
		expect(isExcluded('.obsidian/plugins/sheetsmith/main.js')).toBe(true);
		expect(isExcluded('.obsidian/plugins/sheetsmith-other/main.js')).toBe(false);
		expect(isExcluded('.obsidian/workspace.json.bak')).toBe(false);
	});

	it('leaves the excluded files out of the manifest and keeps every other file', () => {
		const files = manifest(root);
		expect(Object.keys(files)).toEqual([
			'.obsidian/app.json',
			'Characters/Records.md',
			'Sheetsmith layouts/Record variations.sheetsmith',
		]);
	});

	it('does not see a change inside an excluded path', () => {
		const before = manifest(root);
		put('.obsidian/workspace.json', '{"a":2}\n');
		writeFileSync(join(elsewhere, 'main.js'), 'two');
		expect(isClean(diffManifests(before, manifest(root)))).toBe(true);
	});
});

describe('the diff', () => {
	it('names a changed, an added and a removed file', () => {
		const before = manifest(root);
		put('Characters/Records.md', '# Records\nDuration: 1 minute\n');
		put('Characters/New.md', 'new\n');
		unlinkSync(join(root, '.obsidian/app.json'));
		const diff = diffManifests(before, manifest(root));
		expect(diff).toEqual({
			changed: ['Characters/Records.md'],
			added: ['Characters/New.md'],
			removed: ['.obsidian/app.json'],
		});
		expect(isClean(diff)).toBe(false);
		expect(describeDiff(diff)).toEqual([
			'changed: Characters/Records.md',
			'added: Characters/New.md',
			'removed: .obsidian/app.json',
		]);
	});

	it('reports a vault put back byte for byte as clean, with the same digest', () => {
		const before = manifest(root);
		put('Characters/Records.md', 'edited\n');
		put('Characters/Records.md', '# Records\n');
		const after = manifest(root);
		expect(isClean(diffManifests(before, after))).toBe(true);
		expect(digest(after)).toBe(digest(before));
	});
});

describe('the backup', () => {
	it('puts a changed fixture back, leaves an identical one alone, and is left over until cleared', () => {
		const store = backupStore(join(elsewhere, 'backup'));
		const fixtures = ['Characters/Records.md', 'Sheetsmith layouts/Record variations.sheetsmith'];
		const before = manifest(root);
		store.save(root, fixtures);
		expect(store.leftover()?.fixtures).toEqual(fixtures);
		put('Characters/Records.md', 'edited by a check\n');
		expect(store.restore(root, fixtures)).toEqual(['Characters/Records.md']);
		expect(isClean(diffManifests(before, manifest(root)))).toBe(true);
		store.clear();
		expect(store.leftover()).toBeNull();
	});
});

describe('the identity check', () => {
	// `elsewhere` stands in for this repository: the temp vault's plugin
	// symlink resolves to it in beforeEach.
	const check = (overrides = {}) =>
		identityProblem({ vault: root, appBasePath: root, repository: elsewhere, ...overrides });
	const plugin = () => join(root, '.obsidian/plugins/sheetsmith');

	it('accepts the open vault whose plugin links to this repository', () => {
		expect(check()).toBeNull();
	});

	it('refuses a path that does not exist', () => {
		expect(check({ vault: join(root, 'missing') })).toMatch(/does not exist/);
	});

	it('refuses when the app has another vault open', () => {
		const other = mkdtempSync(join(tmpdir(), 'sheetsmith-vault-guard-other-'));
		try {
			expect(check({ appBasePath: other })).toMatch(/not the one SHEETSMITH_TEST_VAULT names/);
		} finally {
			rmSync(other, { recursive: true, force: true });
		}
	});

	it('refuses a vault with no sheetsmith plugin folder', () => {
		unlinkSync(plugin());
		expect(check()).toMatch(/has no \.obsidian\/plugins\/sheetsmith/);
	});

	it('refuses a vault that installs the plugin as a copy', () => {
		unlinkSync(plugin());
		mkdirSync(plugin());
		writeFileSync(join(plugin(), 'main.js'), 'one');
		expect(check()).toMatch(/as a copy, not a symlink/);
	});

	it('refuses a symlink into another checkout', () => {
		const other = mkdtempSync(join(tmpdir(), 'sheetsmith-vault-guard-checkout-'));
		try {
			unlinkSync(plugin());
			symlinkSync(other, plugin());
			expect(check()).toMatch(/another checkout/);
		} finally {
			rmSync(other, { recursive: true, force: true });
		}
	});
});

describe('sameFolder', () => {
	it('resolves links before comparing, and treats a missing path as different', () => {
		expect(sameFolder(join(root, '.obsidian/plugins/sheetsmith'), elsewhere)).toBe(true);
		expect(sameFolder(root, elsewhere)).toBe(false);
		expect(sameFolder(join(root, 'missing'), join(root, 'missing'))).toBe(false);
	});
});

describe('the paths a check declares it creates', () => {
	const SNAPSHOT = 'Sheetsmith snapshots/Records/Records - Level 4.md';

	it('accepts a plain path that does not exist yet', () => {
		expect(createdProblem(root, [SNAPSHOT], manifest(root))).toBeNull();
	});

	it('refuses a path that already exists, which is the owner’s file', () => {
		expect(createdProblem(root, ['Characters/Records.md'], manifest(root))).toMatch(/already exists/);
	});

	it('refuses a path outside the vault, an absolute one, and an excluded one', () => {
		const files = manifest(root);
		expect(createdProblem(root, ['../elsewhere.md'], files)).toMatch(/not a plain vault-relative path/);
		expect(createdProblem(root, ['/etc/hosts'], files)).toMatch(/not a plain vault-relative path/);
		expect(createdProblem(root, ['.obsidian/plugins/sheetsmith/x.md'], files)).toMatch(/leaves out/);
	});

	it('deletes exactly the declared files that exist, and leaves every other addition for the verify', () => {
		const before = manifest(root);
		put(SNAPSHOT, 'taken\n');
		put('Sheetsmith snapshots/Records/Undeclared.md', 'taken\n');

		expect(removeCreated(root, [SNAPSHOT, 'Sheetsmith snapshots/Records/Never made.md'])).toEqual([SNAPSHOT]);

		expect(diffManifests(before, manifest(root))).toEqual({
			changed: [],
			added: ['Sheetsmith snapshots/Records/Undeclared.md'],
			removed: [],
		});
	});
});
