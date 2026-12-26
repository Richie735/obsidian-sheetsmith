/*
 * What Obsidian does with `$$`, measured there by drawing each text as a record
 * followed by two more (`docs/features/safe-entry-text.md`, **Math left open**).
 * Read by the rule's own test, and by the test that the independent reader sees it.
 */

/** Each takes in every record after it as it is written. */
export const LEFT_OPEN: readonly string[] = [
	'$$\nx+1', 'a\n$$\nx+1', 'a\n\n $$\nx+1', 'a\n\n   $$\nx+1', '$$\nx\n\n+1', '$$x+1\nmore',
	'$$\na $$ b', '$$\na\n$$ b', '$$\na\n$$\n\n$$\nb', '$$a$$\n\n$$b', '$$$\nx', '$$$$\nx', '$$$\nx\n$$',
	'$$\n```\nx\n```', '`a\n$$\nb`', 'It costs $$ here.\n$$', '> $$\n> x+1\n$$',
	// A line with another `$` in it closes nothing, and nor does one with more than spaces after its mark.
	'$$ is the price tier.\n\n$$x$$', '$$\na\n$$x$$', '$$\na $$ b $$', '$$\nx = \\text{if $y$} $$', '$$\na $x$ b $$', '$$\na \\$5 $$',
	'$$\na\n$$ $$', '$$\na\n$$\t\n\nb', '$$\na\n$$\u00a0\n\nb',
	// Straight under a list item it is in the item, and ends at the blank line.
	'- a\n$$\nx\n\ny\n$$', '1. a\n$$\nx\n\ny\n$$',
];

/** Each takes in nothing, and stays byte for byte. */
export const HARMLESS_MATH: readonly string[] = [
	'It costs $$ here.', 'x $$', 'Start $$ x+1\nmore', '$$a$$ b $$\nc',
	'> $$\n> x+1', '> [!note]\n> $$\n> x+1', '- $$\n  x+1', '- a\n  $$\n  x+1', '# $$', '| a |\n| --- |\n| $$ |',
	'```\n$$\nx\n```', '`$$ a`', 'a\n\n    $$\n    x',
	'$$\na\n$$', '$$\na $$', '$$a\nb$$', '$$a$$ b', '$$\n$$', '$$\na\n   $$', '$$\na\n$$  \n\nb',
	'$$\na $x$ b\n$$', '$$\na $$ b\n$$', '$$\na\n$$ b\n$$', '$$x$y\nz$$', '$$\na \\\\\n$$', '$$\na\n$$x$$\n$$', '$$\na\n$$\t\nb\n$$',
	'- a\n$$\nx\n$$', '- a\n\n$$\nx\n\ny\n$$', '- $$\n  x\n  $$\n\n$$\ny\n$$', '> a\n$$\nx\n\ny\n$$',
	'<b>Note</b>\n$$\nx\n$$', '[^1]: $$\nx', 'x\n\u3000$$\ny', 'x\n\u00a0$$\ny',
];

/** Each takes in nothing either, and changes: whether its marks are read as they are here is in doubt. */
export const HARMLESS_IN_DOUBT: readonly string[] = ['<div>\n$$\nx+1\n</div>', '<br>\n$$\nx+1', '$$\na\n$$$', '- $$\nx\n$$\n\nThen\n\n$$\ny\n$$'];

/**
 * With a tag and a code block, measured as the rule leaves them. It uncovers the block in the first, which then
 * takes in the note. So did the second, with a closing fence after it that the rule no longer adds. The third takes in nothing.
 */
export const UNCOVERS_A_BLOCK = '<div>\n```\n\n$$ b\n```\na $$';
export const GOT_A_CLOSING_FENCE = '<br>\n$$\n- $$\n  ```\n\nx';
export const UNCOVERS_NOTHING = '- <br>\n$$$\n  ```\na $$';
