import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import LinkPreview from './components/LinkPreview.vue';
import RuleMeta from './components/RuleMeta.vue';
import './style.css';

const theme: Theme = {
    extends: DefaultTheme,
    Layout: () =>
        h(DefaultTheme.Layout, null, {
            'layout-bottom': () => h(LinkPreview),
        }),
    enhanceApp: ({ app }) => {
        app.component('RuleMeta', RuleMeta);
    },
};

export default theme;
