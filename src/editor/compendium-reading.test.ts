// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { SystemList } from '../compendiums';
import { CompendiumSystem } from '../parse/compendium';
import { EMBERFALL_FILES, systemOf } from '../test/compendium-example';
import { CompendiumFiles, CompendiumNow, CompendiumReading } from './compendium-reading';

/*
 * How the editor follows the compendium folder (`docs/features/compendium.md`,
 * **Q5**): what is asked for, when a region is filled again, and that a region
 * gone from the pane asks for nothing.
 */

const LIST: SystemList = {
	systems: [{ folder: 'Compendiums/Emberfall', id: 'emberfall', name: 'Emberfall' }],
	problems: [],
	sameGames: [],
	unread: [],
};

let asked: string[];
let system: CompendiumSystem | null;
let moved: (() => void)[];
let reading: CompendiumReading;

beforeEach(() => {
	document.body.replaceChildren();
	asked = [];
	moved = [];
	system = systemOf(EMBERFALL_FILES);
	const files: CompendiumFiles = {
		folder: 'Compendiums',
		list: async () => {
			asked.push('list');
			return LIST;
		},
		open: async (id) => {
			asked.push(id);
			return system;
		},
		onChange: (listener) => {
			moved.push(listener);
			return () => void moved.splice(moved.indexOf(listener), 1);
		},
	};
	reading = new CompendiumReading(files);
});

const region = (): HTMLElement => document.body.createDiv();
const turns = async (): Promise<void> => {
	await new Promise((resolve) => window.setTimeout(resolve, 0));
};

it('fills a region at once, and again when it is read', async () => {
	const seen: CompendiumNow[] = [];
	reading.follow(region(), { system: 'emberfall' }, (now) => seen.push(now));
	expect(seen).toEqual([{ folder: 'Compendiums', list: null, system: undefined }]);
	await turns();
	expect(seen).toHaveLength(2);
	expect(seen[1]?.system).toBe(system);
	expect(asked).toEqual(['emberfall']);
});

it('asks once for what several regions want, and only for that', async () => {
	reading.follow(region(), { system: 'emberfall' }, () => undefined);
	reading.follow(region(), { system: 'emberfall' }, () => undefined);
	await turns();
	expect(asked).toEqual(['emberfall']);
	reading.follow(region(), { list: true }, () => undefined);
	await turns();
	expect(asked.filter((one) => one === 'list')).toHaveLength(1);
});

it('hands a region drawn later what is already known', async () => {
	reading.follow(region(), { system: 'emberfall' }, () => undefined);
	await turns();
	const seen: CompendiumNow[] = [];
	reading.follow(region(), { system: 'emberfall' }, (now) => seen.push(now));
	expect(seen[0]?.system).toBe(system);
	await turns();
	// The same answer is not drawn twice, so a menu in use is left alone.
	expect(seen).toHaveLength(1);
});

it('reads again when a file changes, once for several changes together', async () => {
	const seen: CompendiumNow[] = [];
	reading.follow(region(), { system: 'emberfall' }, (now) => seen.push(now));
	await turns();
	system = null;
	for (let change = 0; change < 5; change++) for (const listener of moved) listener();
	await turns();
	expect(seen.at(-1)?.system).toBeNull();
	expect(seen).toHaveLength(3);
	expect(asked.length).toBeLessThanOrEqual(3);
});

describe('letting go', () => {
	it('asks nothing for a region gone from the pane', async () => {
		const el = region();
		reading.follow(el, { system: 'emberfall' }, () => undefined);
		await turns();
		el.remove();
		for (const listener of moved) listener();
		await turns();
		expect(asked).toEqual(['emberfall']);
	});

	it('stops listening, and starts again with the next region', async () => {
		reading.follow(region(), { system: 'emberfall' }, () => undefined);
		await turns();
		reading.close();
		expect(moved).toHaveLength(0);
		const seen: CompendiumNow[] = [];
		reading.follow(region(), { system: 'emberfall' }, (now) => seen.push(now));
		expect(moved).toHaveLength(1);
		expect(seen[0]?.system).toBeUndefined();
	});
});
