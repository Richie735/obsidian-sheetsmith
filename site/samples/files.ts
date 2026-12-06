/*
 * An example as the two files a reader would have: its layout, and the
 * character note holding its values.
 *
 * Shared by the generator, which prints both as code blocks, and the live
 * example, which keeps the note in step with every press. One builder for both,
 * so the note under a live example and the note block beside it are the same
 * text whenever nothing has been pressed.
 */

import type { Layout } from '../../src/parse/layout';
import {
	newCharacterNote,
	parseCharacter,
	serialiseCharacter,
	setSectionBody,
} from '../../src/parse/character';
import { walkLayout } from '../../src/view/grid-cells';
import type { Sample } from '../../src/standalone/sample';
import type { ComponentConfig } from '../../src/types';
import type { Example } from './example';

/**
 * A `sheet` fence holding these lines and nothing around it: the shape a record
 * or a Stat block's own fence takes inside a section body that has its own
 * framing. A whole section body is `sheetFence`.
 */
export function fenceBlock(...lines: string[]): string {
	return ['```sheet', ...lines, '```'].join('\n');
}

/**
 * A section body that is one `sheet` fence holding these lines, the shape a
 * scalar component stores, opening on the blank line the plugin writes after a
 * heading it creates (`freshBody` in `src/parse/fenced.ts`). For writing a
 * sample's body, which `samples.test.ts` then holds to reading back and writing
 * byte for byte, and to opening as the component's own write does.
 */
export function sheetFence(...lines: string[]): string {
	return `\n${fenceBlock(...lines)}`;
}

/**
 * A Computed card, as the component picker's **Computed** entry sets one up:
 * only the derived number shows, unsigned, and the note stores nothing for it.
 * One spelling for the guide's samples, so no two of them disagree on the flags.
 */
export function computed(id: string, label: string, derived: string, position: ComponentConfig['position']): Sample {
	return {
		config: {
			id,
			type: 'card',
			label,
			derived,
			signed: false,
			hideValue: true,
			hideNote: true,
			position,
		} as ComponentConfig,
		body: null,
	};
}

/** The example's layout file, as `serialiseLayout` would be handed it. */
export function layoutOf(example: Example): Layout {
	return {
		name: example.layoutName,
		columns: example.columns,
		...(example.triggers === undefined ? {} : { triggers: example.triggers }),
		...(example.functions === undefined ? {} : { functions: example.functions }),
		...(example.modifiers === undefined ? {} : { modifiers: example.modifiers }),
		components: example.samples.map((sample) => sample.config),
	};
}

/**
 * What the note stores for each component, by id, in layout order and
 * including a container's children, as the harness keys its bodies.
 */
export function bodiesOf(example: Example): Map<string, string | null> {
	return new Map(
		example.samples.flatMap((sample) =>
			walkLayout([sample.config]).map(
				(entry): [string, string | null] => [
					entry.config.id,
					entry.config === sample.config
						? sample.body
						: (sample.children?.[entry.config.id] ?? null),
				],
			),
		),
	);
}

/**
 * The character note: frontmatter naming the layout, then one section per
 * component that stores anything, written through the plugin's own writers.
 */
export function noteText(
	example: Example,
	bodies: ReadonlyMap<string, string | null>,
): string {
	let note = parseCharacter(newCharacterNote(example.layoutName));
	for (const { config } of walkLayout(layoutOf(example).components)) {
		const body = bodies.get(config.id) ?? null;
		if (body === null) continue;
		note = setSectionBody(note, config.label, body);
	}
	return serialiseCharacter(note);
}
