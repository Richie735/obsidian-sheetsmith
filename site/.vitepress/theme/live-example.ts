/*
 * A component drawn live by the plugin's own code, on a documentation page.
 *
 * On the server and before hydration it is a frame saying the example needs
 * JavaScript. On mount it imports the demo chunk, which is where the stub, the
 * plugin's stylesheet and `src/standalone/` arrive, so a page with no example
 * never loads any of them (`docs/features/user-docs-site.md`). A render function
 * in a `.ts` file rather than a `.vue` one, so tsc and eslint read all of it.
 *
 * Vue owns the placeholder and the two empty elements; the demo owns what goes
 * inside those two. The render function reads only `ready`, so Vue never patches
 * the children the demo drew.
 */

import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useData, withBase } from 'vitepress';
import type { MountedExample } from './demo/mount';

/** The one line under every example: what it is, how it falls short, and that nothing is kept. */
export const EXAMPLE_CAPTION =
	"Drawn by the plugin's own code, in an approximation of Obsidian's default theme rather than yours, and only light or dark follows this site. Text fields are drawn without the app's own field styling, and a tablet gets the desktop controls. Nothing you change here is saved.";

export const LiveExample = defineComponent({
	name: 'LiveExample',
	props: {
		sample: { type: String, required: true },
	},
	setup(props) {
		const { isDark } = useData();
		const sheet = ref<HTMLElement | null>(null);
		const note = ref<HTMLElement | null>(null);
		const ready = ref(false);
		let mounted: MountedExample | null = null;
		let gone = false;

		onMounted(async () => {
			const { mountExample } = await import('./demo/mount');
			if (gone || sheet.value === null || note.value === null) return;
			mounted = mountExample(sheet.value, note.value, props.sample, isDark.value, withBase);
			ready.value = true;
		});
		watch(isDark, (dark) => mounted?.setDark(dark));
		onBeforeUnmount(() => {
			gone = true;
			mounted?.destroy();
			mounted = null;
		});

		return () =>
			h('div', { class: 'sheetsmith-docs-example vp-raw' }, [
				h('div', { class: 'sheetsmith-docs-frame' }, [
					ready.value
						? null
						: h('p', { class: 'sheetsmith-docs-waiting' }, 'The live example needs JavaScript.'),
					h('div', { ref: sheet, class: 'sheetsmith-docs-sheet' }),
				]),
				h('p', { class: 'sheetsmith-docs-caption' }, EXAMPLE_CAPTION),
				h('div', { ref: note, class: 'sheetsmith-docs-note' }),
			]);
	},
});
