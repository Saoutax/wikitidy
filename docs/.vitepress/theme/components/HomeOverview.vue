<script setup lang="ts">
import { useData, withBase } from 'vitepress';
import { computed } from 'vue';
import { data as ruleStats } from '../../data/rule-stats.data.js';
import { getLocalePrefix, type DocLocale, type RuleCategory } from '../../shared/rule-meta.js';

interface CategoryCard {
    readonly id: RuleCategory;
    readonly badge: string;
    readonly title: string;
    readonly summary: string;
    readonly defaultPolicy: string;
    readonly sampleRuleId: string;
    readonly total: number;
}

const { lang } = useData();
const locale = computed<DocLocale>(() => (lang.value.startsWith('zh') ? 'zh' : 'en'));
const localePrefix = computed<string>(() => getLocalePrefix(locale.value));
const localizedPath = (target: string): string => withBase(`${localePrefix.value}${target}`);

const text = computed(() =>
    locale.value === 'zh'
        ? {
              categoriesHeading: '三层规则体系，按需组合',
              categoriesLead: `内置 ${ruleStats.total} 条规则（零配置默认开启 ${ruleStats.zeroConfigTotal} 条安全格式规则），按风险与职责清晰分层。`,
              browseAllRules: '查看全部规则',
              rulesCountUnit: '条规则',
              quickStartHeading: '几行代码即可上手',
              quickStartLead:
                  '纯同步调用，不改动全局 Parser.config；批量处理时可通过 createTidier() 复用已解析配置。',
              installTitle: '安装',
              usageTitle: '基本用法',
              reqNote:
                  '需要 Node.js ^22.13.0 || >=24.11.0，wikiparser-node 作为 peerDependencies 声明。',
              gettingStartedLink: '阅读入门指南',
              configLink: '查看配置指南',
              apiLink: '查看 API 参考',
          }
        : {
              categoriesHeading: 'Three Rule Categories, Composable by Design',
              categoriesLead: `${ruleStats.total} built-in rules (${ruleStats.zeroConfigTotal} safe style rules enabled with zero config), separated clearly by scope and safety.`,
              browseAllRules: 'Browse all rules',
              rulesCountUnit: 'rules',
              quickStartHeading: 'Up and Running in Seconds',
              quickStartLead:
                  'Strictly synchronous and respectful of your Parser.config. Reuse a resolved configuration across pages with createTidier().',
              installTitle: 'Install',
              usageTitle: 'Basic Usage',
              reqNote:
                  'Requires Node.js ^22.13.0 || >=24.11.0, with wikiparser-node as a peer dependency.',
              gettingStartedLink: 'Getting Started',
              configLink: 'Configuration',
              apiLink: 'API Reference',
          },
);

const categoryCards = computed<readonly CategoryCard[]>(() => {
    const stats = ruleStats.byCategory;
    if (locale.value === 'zh') {
        return [
            {
                id: 'style',
                badge: 'style',
                title: '格式整理',
                summary: '规范标题、列表、外链、模板布局与行尾空白，不改写语法节点。',
                defaultPolicy: `零配置默认开启 ${stats.style.zeroConfigCount} 条安全非主观规则`,
                sampleRuleId: 'style/heading-space',
                total: stats.style.total,
            },
            {
                id: 'lint',
                badge: 'lint',
                title: '语法修复',
                summary: '修复明确的 wikitext 与标签语法错误，遇到歧义写法保守跳过。',
                defaultPolicy: '默认关闭，需显式开启',
                sampleRuleId: 'lint/self-closing-end-tag',
                total: stats.lint.total,
            },
            {
                id: 'hygiene',
                badge: 'hygiene',
                title: '冗余清理',
                summary: '化简冗余链接管道符、模板前缀、标题加粗并去除重复分类与图片参数。',
                defaultPolicy: '默认关闭，需显式开启',
                sampleRuleId: 'hygiene/redundant-link-pipe',
                total: stats.hygiene.total,
            },
        ];
    }
    return [
        {
            id: 'style',
            badge: 'style',
            title: 'Formatting',
            summary:
                'Normalizes spacing, blank lines, and template layout without altering syntax semantics.',
            defaultPolicy: `${stats.style.zeroConfigCount} safe, non-opinionated rules on by default`,
            sampleRuleId: 'style/heading-space',
            total: stats.style.total,
        },
        {
            id: 'lint',
            badge: 'lint',
            title: 'Lint Fixes',
            summary:
                'Fixes unambiguous wikitext and HTML tag errors while leaving ambiguous markup untouched.',
            defaultPolicy: 'Opt-in (disabled by default)',
            sampleRuleId: 'lint/self-closing-end-tag',
            total: stats.lint.total,
        },
        {
            id: 'hygiene',
            badge: 'hygiene',
            title: 'Syntax Hygiene',
            summary:
                'Simplifies redundant pipes, template prefixes, heading bolding, and duplicate entries.',
            defaultPolicy: 'Opt-in (disabled by default)',
            sampleRuleId: 'hygiene/redundant-link-pipe',
            total: stats.hygiene.total,
        },
    ];
});
</script>

<template>
    <div class="wt-home-sections">
        <section class="wt-home-section">
            <div class="wt-home-section__head">
                <div>
                    <h2 class="wt-home-section__title">{{ text.categoriesHeading }}</h2>
                    <p class="wt-home-section__lead">{{ text.categoriesLead }}</p>
                </div>
                <a class="wt-home-section__more" :href="localizedPath('/rules/')">
                    {{ text.browseAllRules }}
                    <span aria-hidden="true">→</span>
                </a>
            </div>

            <div class="wt-cat-grid">
                <a
                    v-for="card in categoryCards"
                    :key="card.id"
                    class="wt-cat-card"
                    :class="`is-${card.id}`"
                    :href="localizedPath(`/rules/${card.sampleRuleId}`)"
                >
                    <div class="wt-cat-card__top">
                        <span class="wt-cat-card__badge">{{ card.badge }}</span>
                        <span class="wt-cat-card__count">
                            {{ card.total }} {{ text.rulesCountUnit }}
                        </span>
                    </div>
                    <h3 class="wt-cat-card__title">{{ card.title }}</h3>
                    <p class="wt-cat-card__summary">{{ card.summary }}</p>
                    <p class="wt-cat-card__policy">{{ card.defaultPolicy }}</p>
                </a>
            </div>
        </section>

        <section class="wt-home-section">
            <div class="wt-home-section__head">
                <div>
                    <h2 class="wt-home-section__title">{{ text.quickStartHeading }}</h2>
                    <p class="wt-home-section__lead">{{ text.quickStartLead }}</p>
                </div>
            </div>

            <div class="wt-qs-grid">
                <div class="wt-qs-card">
                    <div class="wt-qs-card__bar">
                        <span class="wt-qs-card__label">{{ text.installTitle }}</span>
                    </div>
                    <div class="wt-qs-card__slot vp-doc">
                        <slot name="install" />
                    </div>
                    <p class="wt-qs-card__note">{{ text.reqNote }}</p>
                    <div class="wt-qs-card__links">
                        <a class="wt-qs-link is-primary" :href="localizedPath('/getting-started')">
                            {{ text.gettingStartedLink }}
                        </a>
                        <a class="wt-qs-link" :href="localizedPath('/configuration')">
                            {{ text.configLink }}
                        </a>
                        <a class="wt-qs-link" :href="localizedPath('/api')">
                            {{ text.apiLink }}
                        </a>
                    </div>
                </div>

                <div class="wt-qs-card">
                    <div class="wt-qs-card__bar">
                        <span class="wt-qs-card__label">{{ text.usageTitle }}</span>
                    </div>
                    <div class="wt-qs-card__slot vp-doc">
                        <slot name="usage" />
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>

<style scoped>
.wt-home-sections {
    max-width: 1152px;
    margin: 48px auto 0;
    padding: 0 24px 32px;
    display: flex;
    flex-direction: column;
    gap: 56px;
}

@media (min-width: 640px) {
    .wt-home-sections {
        padding: 0 48px 40px;
    }
}

@media (min-width: 960px) {
    .wt-home-sections {
        padding: 0 64px 48px;
    }
}

.wt-home-section__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px 24px;
    margin-bottom: 20px;
}

.wt-home-section__title {
    margin: 0;
    border: 0;
    padding: 0;
    color: var(--vp-c-text-1);
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.3;
}

.wt-home-section__lead {
    margin: 6px 0 0;
    color: var(--vp-c-text-2);
    font-size: 15px;
    line-height: 1.6;
}

.wt-home-section__more {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--vp-c-brand-1);
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
}

.wt-home-section__more:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
}

.wt-cat-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
}

@media (min-width: 768px) {
    .wt-cat-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }
}

.wt-cat-card {
    display: flex;
    flex-direction: column;
    padding: 20px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    background-color: var(--vp-c-bg-soft);
    text-decoration: none;
    color: inherit;
    transition:
        border-color 0.2s ease,
        transform 0.2s ease,
        box-shadow 0.2s ease;
}

.wt-cat-card:hover {
    border-color: var(--vp-c-brand-1);
    box-shadow: var(--vp-shadow-2);
}

@media (prefers-reduced-motion: no-preference) {
    .wt-cat-card:hover {
        transform: translateY(-2px);
    }
}

.wt-cat-card:focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}

.wt-cat-card__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
}

.wt-cat-card__badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 10px;
    border-radius: 999px;
    font-family: var(--vp-font-family-mono);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.5;
}

.wt-cat-card.is-style .wt-cat-card__badge {
    color: var(--vp-c-brand-1);
    background-color: var(--vp-c-brand-soft);
}

.wt-cat-card.is-lint .wt-cat-card__badge {
    color: var(--vp-c-yellow-1);
    background-color: var(--vp-c-yellow-soft);
}

.wt-cat-card.is-hygiene .wt-cat-card__badge {
    color: var(--vp-c-purple-1);
    background-color: var(--vp-c-purple-soft);
}

.wt-cat-card__count {
    color: var(--vp-c-text-2);
    font-family: var(--vp-font-family-mono);
    font-size: 12px;
    font-weight: 600;
}

.wt-cat-card__title {
    margin: 0;
    color: var(--vp-c-text-1);
    font-size: 17px;
    font-weight: 600;
    line-height: 1.4;
}

.wt-cat-card__summary {
    margin: 8px 0 0;
    color: var(--vp-c-text-2);
    font-size: 14px;
    line-height: 1.6;
    flex: 1;
}

.wt-cat-card__policy {
    margin: 14px 0 0;
    padding-top: 12px;
    border-top: 1px solid var(--vp-c-divider);
    color: var(--vp-c-text-3);
    font-size: 12.5px;
    line-height: 1.5;
}

.wt-qs-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 16px;
}

@media (min-width: 768px) {
    .wt-qs-grid {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
    }
}

.wt-qs-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 18px 20px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    background-color: var(--vp-c-bg-soft);
}

.wt-qs-card__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
}

.wt-qs-card__label {
    color: var(--vp-c-text-1);
    font-size: 13px;
    font-weight: 600;
}

.wt-qs-card__slot {
    min-width: 0;
}

.wt-qs-card__slot :deep(div[class*='language-']) {
    margin: 0;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
}

.wt-qs-card__note {
    margin: 12px 0 0;
    color: var(--vp-c-text-2);
    font-size: 13px;
    line-height: 1.6;
    flex: 1;
}

.wt-qs-card__links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--vp-c-divider);
}

.wt-qs-link {
    display: inline-flex;
    align-items: center;
    min-block-size: 32px;
    padding: 0 12px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background-color: var(--vp-c-bg);
    color: var(--vp-c-text-1);
    font-size: 13px;
    font-weight: 500;
    text-decoration: none;
    transition:
        border-color 0.18s ease,
        color 0.18s ease,
        background-color 0.18s ease;
}

.wt-qs-link:hover {
    border-color: var(--vp-c-brand-1);
    color: var(--vp-c-brand-1);
}

.wt-qs-link.is-primary {
    border-color: var(--vp-c-brand-1);
    background-color: var(--vp-c-brand-soft);
    color: var(--vp-c-brand-1);
    font-weight: 600;
}

.wt-qs-link:focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}
</style>
