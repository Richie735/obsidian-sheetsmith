/*
 * What the layout editor knows of the compendium folder, kept current while the
 * pane stands (`docs/features/compendium.md`, **Q5. When files are read**).
 *
 * **A field asks for what it draws and is filled in place.** Reading is not
 * instant and a file may change under an open pane, so each region hands over a
 * way to draw itself: called at once with what is known, and again whenever a
 * read says something else. Nothing is redrawn around it, so a field being typed
 * in is left alone.
 *
 * **Only what something on screen asked for is read.** The Layout panel wants
 * each folder's `system.json`, and a form or a layout naming a system wants that
 * system. A region whose element is gone asks for nothing.
 */

import type { Compendiums, SystemList } from '../compendiums';
import { CompendiumSystem } from '../parse/compendium';

/** What one region draws from. */
export interface CompendiumNeed {
	/** Every system in the folder, for a menu of them. */
	list?: true;
	/** One system read whole, by id. */
	system?: string;
}

/** What is known now. */
export interface CompendiumNow {
	/** The compendium folder, as a sentence names it. */
	folder: string;
	/** Null while it is being read. */
	list: SystemList | null;
	/** Undefined while it is being read or was not asked for, null where there is none. */
	system: CompendiumSystem | null | undefined;
}

/** The part of the reader this holds: what it reads, and when that goes stale. */
export type CompendiumFiles = Pick<Compendiums, 'folder' | 'list' | 'open' | 'onChange'>;

interface Follower {
	el: HTMLElement;
	need: CompendiumNeed;
	fill: (now: CompendiumNow) => void;
	/** What it was last filled with, so the same answer is not drawn twice. */
	drawn: string;
	system: CompendiumSystem | null | undefined;
}

export class CompendiumReading {
	private followers: Follower[] = [];
	private list: SystemList | null = null;
	private readonly systems = new Map<string, CompendiumSystem | null>();
	private stop: (() => void) | null = null;
	private running = false;
	private stale = false;

	constructor(private readonly files: CompendiumFiles) {}

	/**
	 * Fill `el` with what is known now, then with each different answer, for as
	 * long as it is in the pane.
	 */
	follow(el: HTMLElement, need: CompendiumNeed, fill: (now: CompendiumNow) => void): void {
		this.stop ??= this.files.onChange(() => void this.read());
		const now = this.now(need);
		this.followers.push({ el, need, fill, drawn: signature(now), system: now.system });
		fill(now);
		void this.read();
	}

	/** Let go of every region, and stop listening. The next `follow` starts again. */
	close(): void {
		this.stop?.();
		this.stop = null;
		this.followers = [];
		this.list = null;
		this.systems.clear();
	}

	private now(need: CompendiumNeed): CompendiumNow {
		return {
			folder: this.files.folder,
			list: need.list === true ? this.list : null,
			system: need.system === undefined ? undefined : this.systems.get(need.system),
		};
	}

	/** Read what is asked for, once more if anything moved while reading. */
	private async read(): Promise<void> {
		this.stale = true;
		if (this.running) return;
		this.running = true;
		try {
			while (this.stale) {
				// After this turn, so a render has put its elements in the pane.
				await Promise.resolve();
				this.stale = false;
				this.followers = this.followers.filter(({ el }) => el.isConnected);
				await this.readOnce();
			}
		} finally {
			this.running = false;
		}
	}

	private async readOnce(): Promise<void> {
		const needs = this.followers.map(({ need }) => need);
		if (needs.some(({ list }) => list === true)) this.list = await this.files.list();
		const ids = new Set(needs.flatMap(({ system }) => (system === undefined ? [] : [system])));
		for (const id of ids) this.systems.set(id, await this.files.open(id));
		for (const follower of this.followers) {
			const now = this.now(follower.need);
			const drawn = signature(now);
			if (drawn === follower.drawn && now.system === follower.system) continue;
			follower.drawn = drawn;
			follower.system = now.system;
			if (follower.el.isConnected) follower.fill(now);
		}
	}
}

/** What a fill draws besides the system, which is compared by identity. */
function signature({ folder, list }: CompendiumNow): string {
	return JSON.stringify([folder, list]);
}
