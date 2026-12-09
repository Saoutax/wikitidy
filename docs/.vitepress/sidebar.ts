import type { DefaultTheme } from 'vitepress';
import { loadRuleDocs, type RuleDocEntry } from './shared/rule-docs.js';
import { CATEGORY_GROUP_TITLES, type RuleCategory } from './shared/rule-meta.js';

const CATEGORIES: readonly RuleCategory[] = ['style', 'lint', 'hygiene'];

const escapeHtml = (text: string): string =>
    text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');

const formatSidebarRuleText = (entry: RuleDocEntry): string => {
    const badges: string[] = [];
    if (entry.meta.zeroConfigEnabled) {
        badges.push('<span class="wt-sidebar-badge is-default" title="零配置默认开启">默认</span>');
    }
    if (entry.meta.safety === 'unsafe') {
        badges.push(
            '<span class="wt-sidebar-badge is-unsafe" title="可能影响语义或依赖启发式边界">unsafe</span>',
        );
    }
    const nameHtml = `<span class="wt-sidebar-rule-name">${escapeHtml(entry.meta.name)}</span>`;
    if (badges.length === 0) {
        return nameHtml;
    }
    return `<span class="wt-sidebar-rule-item">${nameHtml}<span class="wt-sidebar-badges">${badges.join('')}</span></span>`;
};

/** 生成全站侧边栏：指南分组手写，规则分组自动扫描 `docs/rules/<category>/*.md` 生成。 */
export const buildSidebar = (): DefaultTheme.SidebarItem[] => {
    const ruleDocs = loadRuleDocs();
    const byCategory = new Map<RuleCategory, RuleDocEntry[]>();
    for (const category of CATEGORIES) {
        byCategory.set(category, []);
    }
    for (const entry of ruleDocs) {
        byCategory.get(entry.meta.category)?.push(entry);
    }

    const guideGroup: DefaultTheme.SidebarItem = {
        text: '指南',
        items: [
            { text: '入门指南', link: '/getting-started' },
            { text: '配置指南', link: '/configuration' },
            { text: 'API 参考', link: '/api' },
            { text: '规则参考', link: '/rules/' },
        ],
    };

    const ruleGroups: DefaultTheme.SidebarItem[] = CATEGORIES.map((category) => {
        const entries = byCategory.get(category) ?? [];
        return {
            text: CATEGORY_GROUP_TITLES[category],
            collapsed: false,
            items: entries.map((entry) => ({
                text: formatSidebarRuleText(entry),
                link: entry.url,
            })),
        };
    });

    return [guideGroup, ...ruleGroups];
};
