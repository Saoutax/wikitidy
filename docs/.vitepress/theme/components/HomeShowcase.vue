<script setup lang="ts">
import { useData, withBase } from 'vitepress';
import { computed, nextTick, ref, useId } from 'vue';
import { getLocalePrefix, type DocLocale } from '../../shared/rule-meta.js';

type ShowcaseTabId = 'style' | 'lint' | 'hygiene' | 'protected';

interface DiffLine {
    readonly kind: 'removed' | 'added' | 'unchanged';
    readonly text: string;
}

interface ShowcaseScenario {
    readonly id: ShowcaseTabId;
    readonly label: Readonly<Record<DocLocale, string>>;
    readonly caption: Readonly<Record<DocLocale, string>>;
    readonly before: readonly DiffLine[];
    readonly after: readonly DiffLine[];
    readonly rules: readonly string[];
}

const SCENARIOS: readonly ShowcaseScenario[] = [
    {
        id: 'style',
        label: { en: 'style', zh: 'style 格式' },
        caption: {
            en: 'Zero-config whitespace & layout normalization',
            zh: '零配置默认开启的空白与排版规范化',
        },
        before: [
            { kind: 'removed', text: '==Overview==' },
            { kind: 'removed', text: '*First item   ' },
            { kind: 'removed', text: '*See [https://example.org   official site]' },
        ],
        after: [
            { kind: 'added', text: '== Overview ==' },
            { kind: 'added', text: '* First item' },
            { kind: 'added', text: '* See [https://example.org official site]' },
        ],
        rules: ['style/heading-space', 'style/list-marker-space', 'style/extlink-space'],
    },
    {
        id: 'lint',
        label: { en: 'lint', zh: 'lint 修复' },
        caption: {
            en: 'Unambiguous syntax error fixes (opt-in)',
            zh: '明确语法错误的安全修复（按需开启）',
        },
        before: [
            { kind: 'removed', text: '<b>Bold</b/> and <span id="top" />' },
            { kind: 'removed', text: 'See [[Main%20Page]]' },
            { kind: 'removed', text: '[[Category:Docs#intro]]' },
        ],
        after: [
            { kind: 'added', text: '<b>Bold</b> and <span id="top"></span>' },
            { kind: 'added', text: 'See [[Main Page]]' },
            { kind: 'added', text: '[[Category:Docs]]' },
        ],
        rules: [
            'lint/self-closing-end-tag',
            'lint/invalid-self-closing-tag',
            'lint/unnecessary-url-encoding',
            'lint/useless-fragment',
        ],
    },
    {
        id: 'hygiene',
        label: { en: 'hygiene', zh: 'hygiene 清理' },
        caption: {
            en: 'Redundant syntax simplification & deduplication',
            zh: '通用冗余写法化简与重复分类去重',
        },
        before: [
            { kind: 'removed', text: "== '''Background''' ==" },
            { kind: 'removed', text: 'Read [[Wiki|Wiki]] via {{Template:Note|hi}}' },
            { kind: 'removed', text: '[[Category:Help]] [[Category:Help]]' },
        ],
        after: [
            { kind: 'added', text: '== Background ==' },
            { kind: 'added', text: 'Read [[Wiki]] via {{Note|hi}}' },
            { kind: 'added', text: '[[Category:Help]]' },
        ],
        rules: [
            'hygiene/redundant-heading-bold',
            'hygiene/redundant-link-pipe',
            'hygiene/redundant-template-prefix',
            'hygiene/duplicate-category',
        ],
    },
    {
        id: 'protected',
        label: { en: 'protected', zh: '受保护上下文' },
        caption: {
            en: 'Protected tags & comments stay untouched',
            zh: '自动跳过受保护标签与 HTML 注释',
        },
        before: [
            { kind: 'removed', text: '==Lead<!--keep  me-->==' },
            { kind: 'unchanged', text: '<nowiki>==untouched==</nowiki>' },
            { kind: 'unchanged', text: '<pre>[[Keep|Keep]]  </pre>' },
        ],
        after: [
            { kind: 'added', text: '== Lead<!--keep  me--> ==' },
            { kind: 'unchanged', text: '<nowiki>==untouched==</nowiki>' },
            { kind: 'unchanged', text: '<pre>[[Keep|Keep]]  </pre>' },
        ],
        rules: ['style/heading-space'],
    },
];

const { lang } = useData();
const locale = computed<DocLocale>(() => (lang.value.startsWith('zh') ? 'zh' : 'en'));
const localePrefix = computed<string>(() => getLocalePrefix(locale.value));

const idPrefix = useId();
const activeTab = ref<ShowcaseTabId>('style');
const tabButtonRefs = ref<Record<string, HTMLButtonElement | null>>({});

const uiText = computed(() =>
    locale.value === 'zh'
        ? {
              tablistAria: '整理示例分类',
              beforeLabel: '整理前',
              afterLabel: '整理后',
              appliedLabel: '命中规则',
          }
        : {
              tablistAria: 'Tidying examples by category',
              beforeLabel: 'Before',
              afterLabel: 'After',
              appliedLabel: 'Applied rules',
          },
);

const setTabRef = (id: ShowcaseTabId, el: unknown): void => {
    tabButtonRefs.value[id] = el instanceof HTMLButtonElement ? el : null;
};

const selectTab = async (id: ShowcaseTabId, moveFocus: boolean): Promise<void> => {
    activeTab.value = id;
    await nextTick();
    const button = tabButtonRefs.value[id];
    if (!button) {
        return;
    }
    if (moveFocus) {
        button.focus();
    }
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};

const onTabKeydown = (event: KeyboardEvent, currentIndex: number): void => {
    const count = SCENARIOS.length;
    let nextIndex: number | undefined;
    if (event.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % count;
    } else if (event.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + count) % count;
    } else if (event.key === 'Home') {
        nextIndex = 0;
    } else if (event.key === 'End') {
        nextIndex = count - 1;
    }
    if (nextIndex !== undefined) {
        event.preventDefault();
        void selectTab(SCENARIOS[nextIndex].id, true);
    }
};

const onPanelBeforeMatch = (id: ShowcaseTabId): void => {
    activeTab.value = id;
};

const tabId = (id: ShowcaseTabId): string => `${idPrefix}-tab-${id}`;
const ruleHref = (ruleId: string): string => withBase(`${localePrefix.value}/rules/${ruleId}`);

const linePrefix = (kind: DiffLine['kind']): string => {
    switch (kind) {
        case 'removed':
            return '−';
        case 'added':
            return '+';
        case 'unchanged':
            return ' ';
    }
};
</script>

<template>
    <div class="wt-showcase">
        <div class="wt-showcase__header">
            <div class="wt-showcase__tablist" role="tablist" :aria-label="uiText.tablistAria">
                <button
                    v-for="(scenario, index) in SCENARIOS"
                    :id="tabId(scenario.id)"
                    :key="scenario.id"
                    :ref="(el) => setTabRef(scenario.id, el)"
                    type="button"
                    role="tab"
                    class="wt-showcase__tab"
                    :aria-selected="activeTab === scenario.id"
                    :tabindex="activeTab === scenario.id ? 0 : -1"
                    @click="selectTab(scenario.id, false)"
                    @keydown="onTabKeydown($event, index)"
                >
                    {{ scenario.label[locale] }}
                </button>
            </div>
        </div>

        <div class="wt-showcase__panels">
            <div
                v-for="scenario in SCENARIOS"
                :key="scenario.id"
                role="tabpanel"
                class="wt-showcase__panel"
                :aria-labelledby="tabId(scenario.id)"
                :hidden="activeTab === scenario.id ? undefined : 'until-found'"
                @beforematch="onPanelBeforeMatch(scenario.id)"
            >
                <div class="wt-showcase__panel-body">
                    <p class="wt-showcase__caption">{{ scenario.caption[locale] }}</p>

                    <div class="wt-showcase__block is-before">
                        <div class="wt-showcase__block-head">
                            <span class="wt-showcase__dot is-before" aria-hidden="true" />
                            <span>{{ uiText.beforeLabel }}</span>
                        </div>
                        <pre class="wt-showcase__pre"><code><span
                            v-for="(line, idx) in scenario.before"
                            :key="idx"
                            class="wt-showcase__line"
                            :class="`is-${line.kind}`"
                        ><span class="wt-showcase__sigil" aria-hidden="true">{{ linePrefix(line.kind) }}</span><span class="wt-showcase__text">{{ line.text }}</span></span></code></pre>
                    </div>

                    <div class="wt-showcase__block is-after">
                        <div class="wt-showcase__block-head">
                            <span class="wt-showcase__dot is-after" aria-hidden="true" />
                            <span>{{ uiText.afterLabel }}</span>
                        </div>
                        <pre class="wt-showcase__pre"><code><span
                            v-for="(line, idx) in scenario.after"
                            :key="idx"
                            class="wt-showcase__line"
                            :class="`is-${line.kind}`"
                        ><span class="wt-showcase__sigil" aria-hidden="true">{{ linePrefix(line.kind) }}</span><span class="wt-showcase__text">{{ line.text }}</span></span></code></pre>
                    </div>

                    <div class="wt-showcase__footer">
                        <span class="wt-showcase__footer-label">{{ uiText.appliedLabel }}</span>
                        <div class="wt-showcase__rules">
                            <a
                                v-for="ruleId in scenario.rules"
                                :key="ruleId"
                                class="wt-showcase__rule-pill"
                                :href="ruleHref(ruleId)"
                            >
                                {{ ruleId }}
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.wt-showcase {
    position: relative;
    z-index: 1;
    width: 100%;
    max-width: 560px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 14px;
    background-color: var(--vp-c-bg-elv);
    box-shadow: var(--vp-shadow-3);
    overflow: hidden;
    text-align: left;
}

.wt-showcase__header {
    border-bottom: 1px solid var(--vp-c-divider);
    background-color: var(--vp-c-bg-soft);
    padding: 0 12px;
}

.wt-showcase__tablist {
    display: flex;
    align-items: center;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
}

.wt-showcase__tablist::-webkit-scrollbar {
    display: none;
}

.wt-showcase__tab {
    position: relative;
    flex: none;
    min-block-size: 40px;
    padding: 0 12px;
    border: 0;
    background: transparent;
    color: var(--vp-c-text-2);
    font-family: var(--vp-font-family-mono);
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition: color 0.18s ease;
}

.wt-showcase__tab:hover {
    color: var(--vp-c-text-1);
}

.wt-showcase__tab:focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: -3px;
    border-radius: 6px;
}

.wt-showcase__tab[aria-selected='true'] {
    color: var(--vp-c-brand-1);
}

.wt-showcase__tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    inset: auto 8px 0;
    border-block-end: 2px solid currentColor;
}

.wt-showcase__panels {
    display: grid;
}

.wt-showcase__panel {
    grid-area: 1 / 1;
    min-width: 0;
    position: relative;
    z-index: 1;
}

.wt-showcase__panel[hidden] {
    pointer-events: none;
    z-index: 0;
}

.wt-showcase__panel-body {
    padding: 14px 16px 16px;
    min-height: 396px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.wt-showcase__caption {
    margin: 0;
    color: var(--vp-c-text-2);
    font-size: 12.5px;
    line-height: 1.5;
}

.wt-showcase__block {
    border: 1px solid var(--vp-c-divider);
    border-radius: 10px;
    background-color: var(--vp-code-block-bg);
    overflow: hidden;
}

.wt-showcase__block-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-bottom: 1px solid var(--vp-c-divider);
    background-color: var(--vp-c-bg-soft);
    color: var(--vp-c-text-2);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
}

.wt-showcase__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
}

.wt-showcase__dot.is-before {
    background-color: var(--vp-c-danger-1);
}

.wt-showcase__dot.is-after {
    background-color: var(--vp-c-green-1);
}

.wt-showcase__pre {
    margin: 0;
    padding: 8px 0;
    overflow-x: auto;
    font-family: var(--vp-font-family-mono);
    font-size: 12.5px;
    line-height: 1.65;
}

.wt-showcase__pre code {
    display: flex;
    flex-direction: column;
    min-width: max-content;
    width: 100%;
}

.wt-showcase__line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 1px 12px;
    white-space: pre;
    color: var(--vp-c-text-1);
}

.wt-showcase__line.is-removed {
    background-color: var(--vp-c-danger-soft);
}

.wt-showcase__line.is-added {
    background-color: var(--vp-c-green-soft);
}

.wt-showcase__line.is-unchanged {
    color: var(--vp-c-text-2);
}

.wt-showcase__sigil {
    user-select: none;
    font-weight: 700;
    width: 1ch;
    flex-shrink: 0;
}

.wt-showcase__line.is-removed .wt-showcase__sigil {
    color: var(--vp-c-danger-1);
}

.wt-showcase__line.is-added .wt-showcase__sigil {
    color: var(--vp-c-green-1);
}

.wt-showcase__footer {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: auto;
    padding-top: 4px;
}

.wt-showcase__footer-label {
    color: var(--vp-c-text-3);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
}

.wt-showcase__rules {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.wt-showcase__rule-pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 999px;
    background-color: var(--vp-c-bg-soft);
    color: var(--vp-c-brand-1);
    font-family: var(--vp-font-family-mono);
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.5;
    text-decoration: none;
    transition:
        border-color 0.18s ease,
        background-color 0.18s ease;
}

.wt-showcase__rule-pill:hover {
    border-color: var(--vp-c-brand-1);
    background-color: var(--vp-c-brand-soft);
}

.wt-showcase__rule-pill:focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}
</style>
