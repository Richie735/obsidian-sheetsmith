import { describe, expect, it } from 'vitest';
import { unreadNames } from './unread-names';

/*
 * What `RowValues.unread` holds. Read on its own because the engine looks a name up
 * in `values` first, so a name listed that has a value would show nowhere
 * (`docs/features/field-change-conditions.md`, 2).
 */

describe('the declared names a row gives no value', () => {
	it('lists those alone, each with why', () => {
		expect(unreadNames({ Level: 0, Lit: false }, [['Level', null], ['Lit', null], ['Range', 'text'], ['Cost', null]])).toEqual({
			unread: { Range: 'text', Cost: null },
		});
	});

	it('has no such member where every one has a value', () => {
		expect(unreadNames({ Level: 0 }, [['Level', null]])).toEqual({});
	});
});
