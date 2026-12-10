import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import HomeOverview from './components/HomeOverview.vue';
import HomeShowcase from './components/HomeShowcase.vue';
import LinkPreview from './components/LinkPreview.vue';
import RuleMeta from './components/RuleMeta.vue';
import './style.css';

const theme: Theme = {
    extends: DefaultTheme,
    Layout: () =>
        h(DefaultTheme.Layout, null, {
            'home-hero-image': () => h(HomeShowcase),
            'layout-bottom': () => h(LinkPreview),
        }),
    enhanceApp: ({ app }) => {
        app.component('RuleMeta', RuleMeta);
        app.component('HomeOverview', HomeOverview);
    },
};

export default theme;
