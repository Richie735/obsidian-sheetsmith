import { expect, it } from 'vitest';
import { ahead } from './ahead';

it('finds the next match from each place on, and the end where there is none', () => {
	const next = ahead('a.b..c', /\./g);
	expect([0, 1, 2, 4, 5, 6].map(next)).toEqual([1, 1, 3, 4, 6, 6]);
});
