import { describe, expect, it } from 'vitest';
import { wholeMark } from './compare-whole';

describe('wholeMark, the mark on a box marked whole', () => {
	it('marks nothing where nothing moved', () => {
		expect(wholeMark(false, false, '7')).toEqual([]);
	});

	it('tags the current value where the value alone moved', () => {
		expect(wholeMark(true, false, '7')).toEqual([{ part: null, kind: 'changed', now: '7' }]);
	});

	it('marks the box with no value where anything else moved, the value or not', () => {
		expect(wholeMark(true, true, '7')).toEqual([{ part: null, kind: 'changed', now: null }]);
		expect(wholeMark(false, true, '7')).toEqual([{ part: null, kind: 'changed', now: null }]);
	});
});
