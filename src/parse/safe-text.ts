/*
 * A compendium entry's text, made safe to show and to put in a note: it runs no
 * code, loads nothing from the web and breaks nothing around it
 * (`docs/features/safe-entry-text.md`).
 *
 * **An entry is written by somebody who is not the reader.** Obsidian draws its
 * text on a preview alone, so another plugin's code block would run and a picture
 * would tell its server who is looking. In a note the same text has three things
 * to break as well: a second `sheet` block, a line that starts a section or a
 * record, and a code block or display math left open over everything after it.
 *
 * **What is dangerous is changed wherever it stands, inside code too.** Readers
 * differ on what is code, and Obsidian's rules are not written down, so skipping
 * code would make every disagreement a way through. The reading of blocks only
 * chooses between two safe spellings.
 *
 * **It repeats until nothing changes**, so twice is the same as once, and what
 * the rewriting itself makes is caught.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { startsSection } from './character';
import { afterLine, openFenceAtEnd, opensBlock, OUTSIDE } from './open-fence';
import { startsRecord } from './records';
import { plainMath } from './safe-math';
import { plainPictures } from './safe-picture';
import { plainQueries } from './safe-query';
import { plainTags } from './safe-tag';
import { Count, NO_CHANGES } from './safe-text-changes';
import { LINE_START, QUERY } from './text-marks';
import { TextChanges } from '../types';

/**
 * Text that has been made safe, and what that changed. This module makes each one,
 * and the picker puts one together again from a picked record, whose text it made.
 */
export interface SafeText {
	readonly text: string;
	readonly changes: TextChanges;
}

const FENCE = new RegExp(`^(${LINE_START})(\`{3,}|~{3,})([^\\n]*)$`);
/** MathJax commands that take CSS, set attributes or load an extension. */
const MATH = /\\(?=(?:style|bbox|mmlToken|require)(?![A-Za-z]))/g;
/** Without one of these a text holds nothing that runs or loads, or hides what comes after it. */
const RISKY = new RegExp(`[!<\`\\\\]|~~~|%%|\\$[$=]|(?:^|\\n)${LINE_START}=`);
const STARTS_WITH_QUERY = new RegExp(`^([\\s>]*)(?=${QUERY})`);

/**
 * A line that starts with inline code in three or more backticks, which another
 * reader may take for a block. The same code in a run too short to open one, or
 * escaped where neither length is free.
 */
function shorterCode(before: string, run: string, rest: string): string {
	const close = [...rest.matchAll(/`+/g)].find(([one]) => one.length === run.length);
	const code = rest.slice(0, close?.index ?? 0);
	const held = new Set([...code.matchAll(/`+/g)].map(([one]) => one.length));
	const length = [1, 2].find((one) => !held.has(one));
	if (close === undefined || length === undefined) return `${before}\\${run}${rest}`;
	const short = '`'.repeat(length);
	return `${before}${short}${code}${short}${rest.slice(close.index + run.length)}`;
}

/** Every line that opens a block, or could to some reader, with no language. */
function plainFences(text: string, count: Count): string {
	if (!/`{3}|~{3}/.test(text)) return text;
	let state = OUTSIDE;
	/** Whether a block just lost its language and has shown no text yet. */
	let starting = false;
	return text
		.split('\n')
		.map((line) => {
			let safe = line;
			const [, before = '', run = '', rest = ''] = FENCE.exec(line) ?? [];
			if (rest.trim() !== '') {
				if (run.startsWith('`') && rest.includes('`')) safe = shorterCode(before, run, rest);
				else if (opensBlock(state, line)) {
					safe = before + run;
					count('blocks');
				} else {
					// A bare run here would close the block it is in.
					safe = `${before}\\${run}${rest}`;
				}
				starting = safe === before + run;
			} else if (starting && /[^\s>]/.test(line)) {
				// Counted with the block it starts, so not left for `plainQueries` to count again.
				safe = line.replace(STARTS_WITH_QUERY, '$1\\');
				starting = false;
			}
			state = afterLine(state, safe);
			return safe;
		})
		.join('\n');
}

/** Everything that would run or load, made plain, once over. */
function plainOnce(text: string, count: Count, lines: boolean): string {
	const inline = plainPictures(plainTags(text, count), count);
	// Before what reads code blocks, since math left open would take one in.
	let now = plainQueries(lines ? plainMath(inline) : inline, count, lines);
	now = now.replace(MATH, () => {
		count('math');
		return '\\ ';
	});
	now = now.replace(/<%/g, () => {
		count('commands');
		return '<\\%';
	});
	return lines ? plainFences(now, count) : now;
}

/**
 * Text that breaks nothing around it once it is in a note. A line that would start
 * a section or a record gets a backslash, inside a code block too, because neither
 * split tracks one. A code block still open is closed.
 */
function contained(text: string): string {
	const body = text
		.split('\n')
		.map((line) => (startsSection(line) !== null || startsRecord(line) !== null ? `\\${line}` : line))
		.join('\n')
		.trim();
	const left = openFenceAtEnd(body);
	return left === null ? body : `${body}\n${left}`;
}

/** Past this a text is one nobody wrote to be read. No text a test holds needs more than three. */
const MOST_TIMES = 10;
/** What any reader of markdown acts on. */
const ACTIVE = /[&\\`*_~[\]<>!$%=#|]/g;

/**
 * `step` until nothing changes. **It always ends**: a text that has not settled by
 * the last time comes out as its own words, every mark in it an entity, which no
 * reader acts on and no step changes. Exported for its test, since no text is known
 * to reach that.
 */
export function settled(text: string, step: (text: string) => string): string {
	let now = text;
	for (let times = 0; times < MOST_TIMES; times++) {
		const next = step(now);
		if (next === now) return now;
		now = next;
	}
	return step(text.replace(ACTIVE, (mark) => `&#${mark.charCodeAt(0)};`));
}

/**
 * Whether anything would run or load with Obsidian's comments taken out, which the
 * app may do before it reads the rest. Marks pair from the first or from the
 * second, since the first may be code to the app and no mark. One left without a
 * pair would take in whatever the note holds after this text, so it counts too.
 */
function hidesInComments(text: string, lines: boolean): boolean {
	return (text.match(/%%/g)?.length ?? 0) % 2 === 1 || [0, text.indexOf('%%') + 2].some((from) => {
		const bare = text.slice(0, from) + text.slice(from).replace(/%%[\s\S]*?%%/g, '');
		return plainOnce(bare, () => undefined, lines) !== bare;
	});
}

function makeSafe(text: string, lines: boolean): SafeText {
	const changes = { ...NO_CHANGES };
	const count: Count = (what, many = 1) => {
		changes[what] += many;
	};
	const finish = lines ? contained : (one: string): string => one;
	const once = (one: string): string => finish(RISKY.test(one) ? plainOnce(one, count, lines) : one);
	let safe = settled(text, once);
	if (safe.includes('%%') && hidesInComments(safe, lines)) {
		safe = settled(safe.replace(/%{2,}/g, (marks) => '\\%'.repeat(marks.length)), once);
	}
	return { text: safe, changes };
}

/** Text with a character that some readers drop, and join what is around it, as the one the rest show for it. */
const withoutNull = (text: string): string => text.replaceAll('\0', '\ufffd');

/** An entry's body, or one of its long texts. */
export function safeText(text: string): SafeText {
	return makeSafe(withoutNull(text).replace(/\r\n?/g, '\n'), true);
}

/** An entry's name, which a note holds as a record's heading. */
export function safeName(name: string): SafeText {
	return makeSafe(withoutNull(name), false);
}
