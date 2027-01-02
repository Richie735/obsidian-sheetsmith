/*
 * A control that acts on `pointerdown` says what it does for a finger.
 *
 * A scroll and a sidebar swipe go down on whatever is under them, exactly as a
 * tap does (`docs/PATTERNS.md` §6), and a listener that forgets it passes every
 * test written with a mouse: that is how a Track, a Pool and a Stat block came to
 * be changed by being scrolled past. So each one in `components/`, `interaction/`
 * and `ui/` either asks what pressed it or is named below with its reason. Not
 * `editor/`, whose canvas has a rule of its own (§6), nor `view/`, whose one
 * listener only refuses a press on a snapshot.
 *
 * **It reads that the question is asked, not that the answer is right**, which
 * the finger cases beside each control's own tests hold. A listener on the whole
 * document is left out: it hears a press that is somewhere else, to close what is
 * open, and changes nothing under the finger.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FOLDERS = ['components', 'interaction', 'ui'];

/** A press that changes nothing whoever makes it, by its file and how its listener begins. */
const HARMLESS: [file: string, listener: string, reason: string][] = [
	['components/pool.ts', "card.addEventListener('pointerdown', (event) => {\n\t\tconst target", 'a pressed look'],
	['components/table.ts', "discard.addEventListener('pointerdown'", 'keeps focus where it is; the click discards'],
	['components/table.ts', "box.addEventListener('pointerdown', onPress, true)", 'remembers that a press is down'],
	['ui/arm-on-typing.ts', "input.addEventListener('pointerdown'", 'closes the suggestions of a field already in use'],
];

interface Listener {
	file: string;
	/** The whole call, and the function it names where it names one. */
	text: string;
}

/**
 * The source without its comments, which may name the question without asking
 * it. Lines and blocks that begin where a comment here does, so a `//` inside a
 * string is left alone.
 */
const uncommented = (source: string): string =>
	source.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/.*$/gm, '$1');

/** A press listener, whatever it is added to: `a.b()`, `list[0]`, `found?.`. */
const LISTENER = /([\w.()[\]?!]+?)(?:\?\.|!?\.)addEventListener(?=\(\s*'pointerdown')/g;

/** From `(` at `from` to the `)` that closes it. */
function call(source: string, from: number): string {
	let depth = 0;
	for (let at = from; at < source.length; at++) {
		if (source[at] === '(') depth++;
		else if (source[at] === ')' && --depth === 0) return source.slice(from, at + 1);
	}
	return source.slice(from);
}

function listeners(): Listener[] {
	const found: Listener[] = [];
	for (const folder of FOLDERS) {
		const dir = new URL(`./${folder}/`, import.meta.url);
		for (const name of readdirSync(dir)) {
			if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
			const source = uncommented(readFileSync(new URL(name, dir), 'utf8'));
			for (const match of source.matchAll(LISTENER)) {
				if (match[1] === 'doc') continue;
				const args = call(source, match.index + match[0].length);
				const named = /^\(\s*'pointerdown',\s*(\w+)\s*[,)]/.exec(args)?.[1];
				const from = named === undefined ? -1 : source.indexOf(`const ${named} = (`);
				const body = from < 0 ? '' : source.slice(from, source.indexOf('\n\t};', from));
				found.push({ file: `${folder}/${name}`, text: `${match[0]}${args}${body}` });
			}
		}
	}
	return found;
}

describe('a control that acts on pointerdown', () => {
	const found = listeners();
	const excused = ({ file, text }: Listener) => HARMLESS.some(([at, listener]) => at === file && text.startsWith(listener));

	it('asks what pressed it, or is named as harmless', () => {
		const silent = found.filter((listener) => !/byFinger\(|pointerType/.test(listener.text) && !excused(listener));
		expect(silent.map(({ file, text }) => `${file}: ${text.split('\n')[0] ?? ''}`)).toEqual([]);
	});

	it('is found on whatever it is added to, and asks in its code and not its comments', () => {
		for (const receiver of ['el', 'this.el', 'field(input)', 'found?', 'steps[0]', 'steps[0]?', 'found!']) {
			expect(`${receiver}.addEventListener('pointerdown', act)`.match(LISTENER), receiver).not.toBeNull();
		}
		expect(uncommented("a(); // byFinger(event)\n/* pointerType */ b('//x');")).not.toMatch(/byFinger|pointerType/);
		expect(uncommented("b('https://x');")).toBe("b('https://x');");
	});

	it('is found by this scan, and every exception is still there', () => {
		// A scan that matches nothing would pass the rule above.
		expect(new Set(found.map(({ file }) => file))).toContain('components/track.ts');
		for (const [file, listener] of HARMLESS) {
			expect(found.filter((one) => one.file === file && one.text.startsWith(listener)), listener).toHaveLength(1);
		}
	});
});
