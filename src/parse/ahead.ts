/**
 * Where a pattern next matches at or after a place, asked for places in order, or
 * the text's length where it does not. The text is read once however many places
 * there are, which is what keeps a scan of a stranger's text linear
 * (`docs/features/safe-entry-text.md`, criterion 13). The pattern is global.
 */
export function ahead(text: string, pattern: RegExp): (from: number) => number {
	let at = -1;
	return (from) => {
		if (at < from) {
			pattern.lastIndex = from;
			at = pattern.exec(text)?.index ?? text.length;
		}
		return at;
	};
}
