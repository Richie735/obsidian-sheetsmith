/*
 * Bytes to text, or the first line that is not UTF-8
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * Read as text, a file saved in another encoding shows `�` for each letter it
 * lost and still parses, so writing it back would lose them for good. A `�` the
 * author typed looks the same by then: only the bytes tell the two apart.
 *
 * Pure, and imports nothing (Constraint 5).
 */

export type Decoded =
	| { ok: true; text: string }
	/** The first line, from 1, holding a byte that is not UTF-8. */
	| { ok: false; line: number };

const LINE_FEED = 0x0a;

/** Null where a byte is not UTF-8. A byte order mark stays in the text, as the file has it. */
function decode(bytes: Uint8Array): string | null {
	try {
		return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
	} catch {
		return null;
	}
}

export function decodeUtf8(bytes: Uint8Array): Decoded {
	const text = decode(bytes);
	if (text !== null) return { ok: true, text };
	// A line feed is never part of a longer UTF-8 letter, so each line stands alone.
	let line = 1;
	for (let start = 0; start < bytes.length; line++) {
		const found = bytes.indexOf(LINE_FEED, start);
		const end = found === -1 ? bytes.length : found + 1;
		if (decode(bytes.subarray(start, end)) === null) break;
		start = end;
	}
	return { ok: false, line };
}
