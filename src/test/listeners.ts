/*
 * What is listened for on a document or a window: everything that was added since
 * the watch began and has not been taken away again. A list, a menu or a press that
 * is over must leave nothing here, since what it hears with outlives what it drew.
 */

import { vi } from 'vitest';

export interface Listeners {
	/** Each as `document pointerdown`, in alphabetical order. */
	now: () => string[];
}

/** Watch these, by the names they are said with. `vi.restoreAllMocks` ends it. */
export function watchListeners(on: Readonly<Record<string, Document | Window>> = { document, window }): Listeners {
	const held = new Map<string, string>();
	const ids = new Map<unknown, number>();
	for (const [called, target] of Object.entries(on)) {
		const keyOf = ([type, heard, options]: readonly unknown[]): string => {
			if (!ids.has(heard)) ids.set(heard, ids.size);
			const capture = typeof options === 'object' && options !== null ? (options as AddEventListenerOptions).capture === true : options === true;
			return JSON.stringify([called, type, ids.get(heard), capture]);
		};
		const doc = target as Document;
		const [add, remove] = [doc.addEventListener.bind(doc), doc.removeEventListener.bind(doc)] as ((...args: unknown[]) => void)[];
		vi.spyOn(doc, 'addEventListener').mockImplementation((...args: unknown[]) => {
			held.set(keyOf(args), `${called} ${String(args[0])}`);
			add?.(...args);
		});
		vi.spyOn(doc, 'removeEventListener').mockImplementation((...args: unknown[]) => {
			held.delete(keyOf(args));
			remove?.(...args);
		});
	}
	return { now: () => [...held.values()].sort() };
}
