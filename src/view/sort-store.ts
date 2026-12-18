/*
 * Where a reader's sort is kept: per layout and per component, on this device
 * (`docs/features/sorted-entries.md` D13, SPEC §13).
 *
 * **One `localStorage` entry per layout**, through the app's vault-scoped
 * `saveLocalStorage` and `loadLocalStorage`, keyed `sheetsmith-sort:<layout
 * name>`. Never a vault file: the note and the layout are untouched, so
 * Constraint 3 holds by construction, and another device starts from the note's
 * order, which is the owner's choice of persistence (3) over (4).
 *
 * **One entry per layout rather than one per component, so a write can prune.**
 * No API lists a vault's keys, so an entry per component would gain one for
 * every component ever removed and none could be cleaned up later. Every write
 * drops the components the layout no longer has. The cost, accepted by the
 * owner: a component removed and put back, with a sort written in between, has
 * lost its sort.
 *
 * **Opaque to the view.** It validates the shape — a version, a map of lists of
 * `{ by, dir }` — and never reads a key against a column: which keys name a
 * sortable column is the component's to decide when drawing (D13, Reading). A
 * render never rewrites the entry; the reader's next change does.
 *
 * **Not `reader-posture.ts`**, which is cleared when the leaf moves to another
 * file, and this must not be: a sort is how the reader likes to read every
 * character on the layout. It imports nothing from `obsidian`, taking the two
 * app calls as an interface, so the harness and the documentation site hand it
 * a store in memory and nothing persists there (D14).
 */

import type { RenderContext, SortKey } from '../types';

/** The two app calls the store is kept through, or a stand-in in memory. */
export interface SortStorage {
	load(key: string): unknown;
	save(key: string, value: unknown): void;
}

/** The `localStorage` key one layout's sorts live under. */
export function sortStorageKey(layout: string): string {
	return `sheetsmith-sort:${layout}`;
}

/** The stored value's version, so a later shape can be told from this one. */
const VERSION = 1;

/**
 * One component's stored list, its shape checked: an item that is not a
 * `{ by, dir }` with a string `by` and a direction is dropped, and so is a
 * second item naming a `by` an earlier one named. Undefined where the list is
 * absent or is not a list, which is "never chose" (D13).
 */
function validKeys(raw: unknown): SortKey[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const keys: SortKey[] = [];
	const seen = new Set<string>();
	for (const item of raw as unknown[]) {
		if (typeof item !== 'object' || item === null) continue;
		const { by, dir } = item as { by?: unknown; dir?: unknown };
		if (typeof by !== 'string' || (dir !== 'asc' && dir !== 'desc')) continue;
		if (seen.has(by)) continue;
		seen.add(by);
		keys.push({ by, dir });
	}
	return keys;
}

/** The components of a stored value, or nothing where it is not this shape. */
function storedComponents(value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null) return {};
	const { version, components } = value as { version?: unknown; components?: unknown };
	if (version !== VERSION) return {};
	if (typeof components !== 'object' || components === null || Array.isArray(components)) {
		return {};
	}
	return components as Record<string, unknown>;
}

/**
 * The sorts this device keeps, with a session copy of every layout it has
 * read, written through.
 *
 * **Where the write throws** (a storage quota, say), the session copy stands
 * until Obsidian quits and nothing is reported: a view preference that does not
 * persist costs the reader one re-choice and no data (`docs/PATTERNS.md` §4).
 */
export class SortStore {
	/** Each layout's components as last read or written, by layout name. */
	private session = new Map<string, Record<string, unknown>>();

	constructor(private storage: SortStorage) {}

	private componentsOf(layout: string): Record<string, unknown> {
		let held = this.session.get(layout);
		if (held === undefined) {
			let loaded: unknown = null;
			try {
				loaded = this.storage.load(sortStorageKey(layout));
			} catch {
				loaded = null;
			}
			held = storedComponents(loaded);
			this.session.set(layout, held);
		}
		return held;
	}

	/** One component's keys, shape checked, or undefined where none were chosen. */
	keysFor(layout: string, id: string): SortKey[] | undefined {
		return validKeys(this.componentsOf(layout)[id]);
	}

	/**
	 * Keep one component's keys, pruning every component the layout no longer
	 * has. An empty list is kept as an empty list, never deleted, so "chose the
	 * note's order" stays told apart from "never chose" (SPEC §13, point 3).
	 */
	set(
		layout: string,
		id: string,
		keys: readonly SortKey[],
		components: Iterable<string>,
	): void {
		const live = new Set(components);
		live.add(id);
		const held = this.componentsOf(layout);
		const next: Record<string, SortKey[]> = {};
		for (const [other, raw] of Object.entries(held)) {
			if (other === id || !live.has(other)) continue;
			const kept = validKeys(raw);
			if (kept !== undefined) next[other] = kept;
		}
		next[id] = validKeys(keys) ?? [];
		this.session.set(layout, next);
		try {
			this.storage.save(sortStorageKey(layout), { version: VERSION, components: next });
		} catch {
			// The session copy stands; nothing is reported (the class comment).
		}
	}

	/**
	 * The sort pair for one component's context. `components` is every
	 * component id the layout has, which a write prunes to.
	 */
	contextFor(
		layout: string,
		id: string,
		components: () => Iterable<string>,
	): Pick<RenderContext, 'sortKeys' | 'onSort'> {
		return {
			sortKeys: this.keysFor(layout, id),
			onSort: (keys) => this.set(layout, id, keys, components()),
		};
	}
}

/** The app's two vault-scoped `localStorage` calls, as `App` declares them. */
export interface VaultLocalStorage {
	loadLocalStorage(key: string): unknown;
	saveLocalStorage(key: string, data: unknown): void;
}

/** One store per app, so every sheet open on a vault reads one session copy. */
const stores = new WeakMap<VaultLocalStorage, SortStore>();

/**
 * The store every sheet view on this app shares. **One, not one per view**:
 * a session copy per view would go stale the moment another sheet on the same
 * layout wrote, and D9 has that sheet take the new sort at its next render.
 */
export function sortStoreFor(app: VaultLocalStorage): SortStore {
	let store = stores.get(app);
	if (store === undefined) {
		store = new SortStore({
			load: (key) => app.loadLocalStorage(key),
			save: (key, value) => app.saveLocalStorage(key, value),
		});
		stores.set(app, store);
	}
	return store;
}

/**
 * A storage that keeps nothing past the page or the harness run: the one the
 * harness and the documentation site's examples hand the store (D14).
 */
export function memorySortStorage(seed?: ReadonlyMap<string, unknown>): SortStorage {
	const held = new Map<string, unknown>(seed ?? []);
	return {
		load: (key) => held.get(key) ?? null,
		save: (key, value) => {
			held.set(key, value);
		},
	};
}

/**
 * A storage in memory already holding one layout's sorts, as a reader would
 * have chosen them: the harness's sorted sheet and a documentation example that
 * opens sorted. **The stored shape is this module's**, so a host seeding it
 * names the keys and never spells the entry.
 */
export function seededSortStorage(
	layout: string,
	components: Readonly<Record<string, readonly SortKey[]>>,
): SortStorage {
	return memorySortStorage(new Map([[sortStorageKey(layout), { version: VERSION, components }]]));
}
