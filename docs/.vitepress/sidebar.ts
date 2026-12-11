import type { DefaultTheme } from 'vitepress';
import { loadRuleDocs, type RuleDocEntry } from './shared/rule-docs.js';
import {
    CATEGORY_GROUP_TITLES,
    getLocalePrefix,
    RULE_CATEGORIES,
    type DocLocale,
    type RuleCategory,
} from './shared/rule-meta.js';

const escapeHtml = (text: string): string =>
    text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');

const SIDEBAR_TEXT: Readonly<
    Record<
        DocLocale,
        {
            readonly guideTitle: string;
            readonly gettingStarted: string;
            readonly playground: string;
            readonly configuration: string;
            readonly api: string;
            readonly rules: string;
            readonly defaultBadgeText: string;
            readonly defaultBadgeTitle: string;
            readonly unsafeBadgeTitle: string;
        }
    >
> = {
    en: {
        guideTitle: 'Guide',
        gettingStarted: 'Getting Started',
        playground: 'Playground',
        configuration: 'Configuration',
        api: 'API Reference',
        rules: 'Rules Reference',
        defaultBadgeText: 'default',
        defaultBadgeTitle: 'Enabled by default with zero configuration',
        unsafeBadgeTitle: 'May affect edge-case rendering semantics or rely on heuristics',
    },
    zh: {
        guideTitle: '指南',
        gettingStarted: '入门指南',
        playground: '在线试用',
        configuration: '配置指南',
        api: 'API 参考',
        rules: '规则参考',
        defaultBadgeText: '默认',
        defaultBadgeTitle: '零配置默认开启',
        unsafeBadgeTitle: '可能影响语义或依赖启发式边界',
    },
};

const formatSidebarRuleText = (entry: RuleDocEntry, locale: DocLocale): string => {
    const text = SIDEBAR_TEXT[locale];
    const badges: string[] = [];
    if (entry.meta.zeroConfigEnabled) {
        badges.push(
            `<span class="wt-sidebar-badge is-default" title="${escapeHtml(text.defaultBadgeTitle)}">${escapeHtml(text.defaultBadgeText)}</span>`,
        );
    }
    if (entry.meta.safety === 'unsafe') {
        badges.push(
            `<span class="wt-sidebar-badge is-unsafe" title="${escapeHtml(text.unsafeBadgeTitle)}">unsafe</span>`,
        );
    }
    const nameHtml = `<span class="wt-sidebar-rule-name">${escapeHtml(entry.meta.name)}</span>`;
    if (badges.length === 0) {
        return nameHtml;
    }
    return `<span class="wt-sidebar-rule-item">${nameHtml}<span class="wt-sidebar-badges">${badges.join('')}</span></span>`;
};

/** 生成指定语言的侧边栏：指南分组手写，规则分组基于对应语言规则文档列表按分类生成。 */
export const buildSidebar = (
    locale: DocLocale,
    ruleDocs: readonly RuleDocEntry[] = loadRuleDocs(locale),
): DefaultTheme.SidebarItem[] => {
    const byCategory = new Map<RuleCategory, RuleDocEntry[]>();
    for (const category of RULE_CATEGORIES) {
        byCategory.set(category, []);
    }
    for (const entry of ruleDocs) {
        byCategory.get(entry.meta.category)?.push(entry);
    }

    const prefix = getLocalePrefix(locale);
    const text = SIDEBAR_TEXT[locale];
    const categoryTitles = CATEGORY_GROUP_TITLES[locale];

    const guideGroup: DefaultTheme.SidebarItem = {
        text: text.guideTitle,
        items: [
            { text: text.gettingStarted, link: `${prefix}/getting-started` },
            { text: text.playground, link: `${prefix}/playground` },
            { text: text.configuration, link: `${prefix}/configuration` },
            { text: text.api, link: `${prefix}/api` },
            { text: text.rules, link: `${prefix}/rules/` },
        ],
    };

    const ruleGroups: DefaultTheme.SidebarItem[] = RULE_CATEGORIES.map((category) => {
        const entries = byCategory.get(category) ?? [];
        return {
            text: categoryTitles[category],
            collapsed: false,
            items: entries.map((entry) => ({
                text: formatSidebarRuleText(entry, locale),
                link: entry.url,
            })),
        };
    });

    return [guideGroup, ...ruleGroups];
};
