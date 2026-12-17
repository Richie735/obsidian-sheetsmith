/*
 * Pairing a snapshot's records with now's, by name heading
 * (`docs/features/snapshot-compare.md` § Records).
 *
 * **A reading rule local to compare.** SPEC §2 identifies a record by its
 * position among the `###` blocks, and nothing here changes that for editing.
 * Position cannot pair across time, though: a record deleted above another
 * shifts every record under it, so two snapshots of one list would disagree
 * at every line after the deletion. The name heading is the one thing a record
 * carries from one moment to the next, so records pair by it, and **duplicate
 * names pair in order** — the first *Maneuver* with the first.
 *
 * **A swap reads as one record removed and one added**, a feat traded for
 * another: pairing that needs an identity beyond the name heading, which is a
 * note-format change and out of scope.
 *
 * Pure, and in `parse/` because it is the `###` format's reading: it imports
 * nothing, and nothing from `obsidian` (Constraint 5).
 */

/** Where a drawn record comes from: the snapshot's list, or now's alone. */
export interface PairedRecord {
	from: 'then' | 'now';
	/** Its position in that list. */
	at: number;
}

/** How two lists of record names pair, and the order a compare draws them in. */
export interface RecordPairing {
	/** For each snapshot record, the now record it pairs with, or null where it is gone since. */
	thenToNow: (number | null)[];
	/** For each now record, the snapshot record it pairs with, or null where it is new since. */
	nowToThen: (number | null)[];
	/**
	 * Every record a compare draws, in order: the snapshot's in the snapshot's
	 * order, and each record only now has straight after the nearest record
	 * before it in now's list, or first where it has none.
	 */
	order: PairedRecord[];
}

/** How two headings are told apart: trimmed, and otherwise exactly as spelled. */
function nameKey(name: string): string {
	return name.trim();
}

/** Pair `then`'s records with `now`'s by name heading, duplicates in order. */
export function pairRecords(then: readonly string[], now: readonly string[]): RecordPairing {
	// Each name's snapshot positions, consumed in order as now meets them.
	const waiting = new Map<string, number[]>();
	then.forEach((name, at) => {
		const key = nameKey(name);
		waiting.set(key, [...(waiting.get(key) ?? []), at]);
	});
	const thenToNow: (number | null)[] = then.map(() => null);
	const nowToThen: (number | null)[] = now.map((name, at) => {
		const queue = waiting.get(nameKey(name));
		const partner = queue?.shift();
		if (partner === undefined) return null;
		thenToNow[partner] = at;
		return partner;
	});

	const order: PairedRecord[] = then.map((_name, at) => ({ from: 'then' as const, at }));
	/** Where a now record is drawn in `order`: its partner's place, or its own. */
	const placeOf = (nowAt: number): number => {
		const partner = nowToThen[nowAt];
		return order.findIndex((one) =>
			partner === null || partner === undefined
				? one.from === 'now' && one.at === nowAt
				: one.from === 'then' && one.at === partner,
		);
	};
	nowToThen.forEach((partner, at) => {
		if (partner !== null) return;
		// Every earlier now record is already drawn, paired or inserted, so the
		// nearest one before this is simply the one before it.
		const after = at === 0 ? -1 : placeOf(at - 1);
		order.splice(after + 1, 0, { from: 'now', at });
	});
	return { thenToNow, nowToThen, order };
}
