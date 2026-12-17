/*
 * VitePress's default theme, extended with the live example a component page
 * opens with, the frame it draws in, and the few page styles the generated
 * content needs.
 */

import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import { LiveExample } from './live-example';
import './example.css';
import './page.css';

const theme: Theme = {
	extends: DefaultTheme,
	enhanceApp({ app }) {
		app.component('LiveExample', LiveExample);
	},
};

export default theme;
