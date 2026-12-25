import { describe, expect, it } from 'vitest';
import { folderNameOf } from './file-name';

describe('a folder named for something', () => {
	it.each([
		['Emberfall', 'Emberfall'],
		['Ember: fall / two?', 'Ember fall two'],
		['  .hidden ', 'hidden'],
		['Emberfall 2.', 'Emberfall 2'],
		['Two\nlines', 'Two lines'],
		['../../up', 'up'],
		['???', ''],
		['...', ''],
	])('%j is %j', (name, folder) => {
		expect(folderNameOf(name)).toBe(folder);
	});

	it('is cut short where a platform would refuse the path', () => {
		expect(folderNameOf('a'.repeat(300))).toHaveLength(100);
	});
});
