/*
 * What a run detaches at the end of a check is decided here, and its one way
 * of being dangerous is closing a tab the owner had open before the run. So
 * every case below keeps the baseline's tabs and takes only the surplus.
 */

import { describe, expect, it } from 'vitest';

import { adoptableLeaf, describeLeaves, isWatched, surplusLeaves } from './leaves.mjs';

const NOTE = 'Characters/Mira.md';
const PATHS = [NOTE];
const sheet = (id, file = NOTE) => ({ id, type: 'sheetsmith-sheet', file });
const snapshot = (id, file) => ({ id, type: 'sheetsmith-snapshot', file });
const markdown = (id, file) => ({ id, type: 'markdown', file });

describe('which leaves a run watches', () => {
	it("watches Sheetsmith's views on any file, and markdown only on a feature's notes", () => {
		expect(isWatched(sheet('a', 'Other.md'), PATHS)).toBe(true);
		expect(isWatched(snapshot('b', 'Sheetsmith snapshots/Mira/Mira - Level 5.md'), PATHS)).toBe(true);
		expect(isWatched(markdown('c', NOTE), PATHS)).toBe(true);
		expect(isWatched(markdown('d', 'Journal.md'), PATHS)).toBe(false);
		expect(isWatched({ id: 'e', type: 'file-explorer', file: null }, PATHS)).toBe(false);
	});
});

describe('the leaves a check left behind', () => {
	it('is nothing where the leaves are as they were', () => {
		expect(surplusLeaves([sheet('a')], [sheet('a')], PATHS)).toEqual([]);
	});

	it('takes the tab opened after a reload, and keeps the one the owner had', () => {
		const owner = sheet('owner');
		expect(surplusLeaves([owner], [owner, sheet('reopened')], PATHS)).toEqual([sheet('reopened')]);
	});

	it('takes every sheet the run opened where the owner had none', () => {
		const left = surplusLeaves([], [sheet('restored'), sheet('reopened')], PATHS);
		expect(left.map((leaf) => leaf.id).sort()).toEqual(['reopened', 'restored']);
	});

	it('counts by kind, so a reload that renumbers every leaf still keeps as many as there were', () => {
		const left = surplusLeaves([sheet('old')], [sheet('new-1'), sheet('new-2')], PATHS);
		expect(left).toHaveLength(1);
	});

	it('takes a snapshot view left open, and never an unwatched tab', () => {
		const level = snapshot('s', 'Sheetsmith snapshots/Mira/Mira - Level 5.md');
		const journal = markdown('j', 'Journal.md');
		expect(surplusLeaves([], [journal, level], PATHS)).toEqual([level]);
	});

	it('never takes a leaf of a kind that has fewer now than before', () => {
		expect(surplusLeaves([sheet('a'), sheet('b')], [sheet('a')], PATHS)).toEqual([]);
	});

	it('describes the watched leaves one line each', () => {
		expect(describeLeaves([sheet('a'), markdown('j', 'Journal.md')], PATHS)).toEqual([`sheetsmith-sheet ${NOTE}`]);
	});
});

describe('the sheet a run adopts after a reload', () => {
	it("is the restored tab beyond the owner's, whatever its new id", () => {
		const owner = sheet('owner');
		expect(adoptableLeaf([owner], [owner, sheet('restored-under-a-new-id')], NOTE)).toEqual(sheet('restored-under-a-new-id'));
	});

	it('is none where nothing beyond the baseline is open, so a fresh tab is opened', () => {
		expect(adoptableLeaf([sheet('owner')], [sheet('owner')], NOTE)).toBeNull();
		expect(adoptableLeaf([], [], NOTE)).toBeNull();
	});

	it('is never a sheet on another file, nor a snapshot view on this one', () => {
		expect(adoptableLeaf([], [sheet('x', 'Other.md'), snapshot('s', NOTE)], NOTE)).toBeNull();
	});
});
