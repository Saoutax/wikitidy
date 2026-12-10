<script setup lang="ts">
import { useData } from 'vitepress';
import { computed, onBeforeUnmount, ref } from 'vue';
import { parseRuleFrontmatter, type RuleDocMeta } from '../../shared/rule-meta.js';
import RuleBadge from './RuleBadge.vue';

const { frontmatter, lang } = useData();
const isZh = computed<boolean>(() => lang.value.startsWith('zh'));

const meta = computed<RuleDocMeta | undefined>(() =>
    parseRuleFrontmatter(frontmatter.value as Readonly<Record<string, unknown>>),
);

const copiedTarget = ref<'id' | 'snippet' | null>(null);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

const text = computed(() =>
    isZh.value
        ? {
              sectionAria: '规则属性',
              copyIdAria: (id: string) => `复制规则 ID ${id}`,
              copiedId: '已复制 ID',
              copyId: '复制规则 ID',
              zeroConfigLabel: '零配置默认开启',
              categoryDefaultLabel: '所属分类启用时默认开启',
              supportsTidyAstPrefix: '支持 ',
              yes: '是',
              no: '否',
              disableAction: '禁用此规则（零配置已默认开启）',
              enableAction: '启用此规则',
              copySnippetAria: (action: string) => `复制${action}配置片段`,
              copiedSnippet: '已复制',
              copySnippet: '复制配置',
              unsafePrefix: '此规则标记为 ',
              unsafeSuffix:
                  '，可能影响边缘渲染语义或依赖启发式判断，启用前请先阅读下方的安全边界说明。',
          }
        : {
              sectionAria: 'Rule metadata',
              copyIdAria: (id: string) => `Copy rule ID ${id}`,
              copiedId: 'Copied ID',
              copyId: 'Copy rule ID',
              zeroConfigLabel: 'Enabled by default',
              categoryDefaultLabel: 'Enabled with category',
              supportsTidyAstPrefix: 'Supports ',
              yes: 'Yes',
              no: 'No',
              disableAction: 'Disable this rule (enabled by default)',
              enableAction: 'Enable this rule',
              copySnippetAria: (action: string) => `Copy config snippet: ${action}`,
              copiedSnippet: 'Copied',
              copySnippet: 'Copy snippet',
              unsafePrefix: 'This rule is marked ',
              unsafeSuffix:
                  '. It may affect edge-case rendering semantics or rely on heuristics — review the safety boundaries below before enabling.',
          },
);

const configActionLabel = computed<string>(() =>
    meta.value?.zeroConfigEnabled ? text.value.disableAction : text.value.enableAction,
);

const configSnippet = computed<string>(() => {
    if (!meta.value) {
        return '';
    }
    const mode = meta.value.zeroConfigEnabled ? 'off' : 'on';
    return `tidy(wikitext, {\n    rules: {\n        '${meta.value.id}': '${mode}',\n    },\n});`;
});

const copyText = async (content: string, target: 'id' | 'snippet'): Promise<void> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
        return;
    }
    try {
        await navigator.clipboard.writeText(content);
        copiedTarget.value = target;
        if (resetTimer !== undefined) {
            clearTimeout(resetTimer);
        }
        resetTimer = setTimeout(() => {
            copiedTarget.value = null;
            resetTimer = undefined;
        }, 1800);
    } catch {
        // 剪贴板权限不可用时静默忽略
    }
};

onBeforeUnmount(() => {
    if (resetTimer !== undefined) {
        clearTimeout(resetTimer);
    }
});
</script>

<template>
    <section v-if="meta" class="wt-rule-meta" :aria-label="text.sectionAria">
        <div class="wt-rule-meta__header">
            <div class="wt-rule-meta__badges">
                <RuleBadge kind="category" :value="meta.category" />
                <RuleBadge kind="safety" :value="meta.safety" />
            </div>
            <button
                type="button"
                class="wt-rule-meta__copy-btn"
                :aria-label="text.copyIdAria(meta.id)"
                @click="copyText(meta.id, 'id')"
            >
                <span aria-hidden="true">{{ copiedTarget === 'id' ? '✓' : '⧉' }}</span>
                <span>{{ copiedTarget === 'id' ? text.copiedId : text.copyId }}</span>
            </button>
        </div>

        <dl class="wt-rule-meta__props">
            <div class="wt-rule-meta__prop">
                <dt>{{ text.zeroConfigLabel }}</dt>
                <dd :class="meta.zeroConfigEnabled ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.zeroConfigEnabled ? '✓' : '✗' }}</span>
                    <span>{{ meta.zeroConfigEnabled ? text.yes : text.no }}</span>
                </dd>
            </div>
            <div class="wt-rule-meta__prop">
                <dt>{{ text.categoryDefaultLabel }}</dt>
                <dd :class="meta.defaultEnabled ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.defaultEnabled ? '✓' : '✗' }}</span>
                    <span>{{ meta.defaultEnabled ? text.yes : text.no }}</span>
                </dd>
            </div>
            <div class="wt-rule-meta__prop">
                <dt>{{ text.supportsTidyAstPrefix }}<code>tidyAst</code></dt>
                <dd :class="meta.supportsTidyAst ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.supportsTidyAst ? '✓' : '✗' }}</span>
                    <span>{{ meta.supportsTidyAst ? text.yes : text.no }}</span>
                </dd>
            </div>
        </dl>

        <div class="wt-rule-meta__snippet">
            <div class="wt-rule-meta__snippet-bar">
                <span class="wt-rule-meta__snippet-label">{{ configActionLabel }}</span>
                <button
                    type="button"
                    class="wt-rule-meta__copy-btn is-compact"
                    :aria-label="text.copySnippetAria(configActionLabel)"
                    @click="copyText(configSnippet, 'snippet')"
                >
                    <span aria-hidden="true">{{ copiedTarget === 'snippet' ? '✓' : '⧉' }}</span>
                    <span>{{
                        copiedTarget === 'snippet' ? text.copiedSnippet : text.copySnippet
                    }}</span>
                </button>
            </div>
            <pre class="wt-rule-meta__code"><code>{{ configSnippet }}</code></pre>
            <p v-if="meta.safety === 'unsafe'" class="wt-rule-meta__unsafe-note">
                {{ text.unsafePrefix }}<code>unsafe</code>{{ text.unsafeSuffix }}
            </p>
        </div>
    </section>
</template>

<style scoped>
.wt-rule-meta {
    margin: 16px 0 24px;
    padding: 16px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 10px;
    background-color: var(--vp-c-bg-soft);
}

.wt-rule-meta__header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.wt-rule-meta__badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}

.wt-rule-meta__copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 6px;
    background-color: var(--vp-c-bg);
    color: var(--vp-c-text-2);
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
    cursor: pointer;
    transition:
        color 0.2s ease,
        border-color 0.2s ease,
        background-color 0.2s ease;
}

.wt-rule-meta__copy-btn:hover {
    color: var(--vp-c-brand-1);
    border-color: var(--vp-c-brand-1);
}

.wt-rule-meta__copy-btn:focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}

.wt-rule-meta__copy-btn.is-compact {
    padding: 2px 8px;
    font-size: 11px;
}

.wt-rule-meta__props {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 10px;
    margin: 14px 0 0;
    padding: 12px 0 0;
    border-top: 1px solid var(--vp-c-divider);
}

.wt-rule-meta__prop {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    background-color: var(--vp-c-bg);
    border: 1px solid var(--vp-c-divider);
}

.wt-rule-meta__prop dt {
    margin: 0;
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.wt-rule-meta__prop dd {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
}

.wt-rule-meta__prop dd.is-yes {
    color: var(--vp-c-green-1);
}

.wt-rule-meta__prop dd.is-no {
    color: var(--vp-c-text-3);
}

.wt-rule-meta__snippet {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--vp-c-divider);
}

.wt-rule-meta__snippet-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
}

.wt-rule-meta__snippet-label {
    color: var(--vp-c-text-2);
    font-size: 12px;
    font-weight: 600;
}

.wt-rule-meta__code {
    margin: 0;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--vp-c-divider);
    background-color: var(--vp-code-block-bg);
    overflow-x: auto;
    font-size: 13px;
    line-height: 1.55;
}

.wt-rule-meta__code code {
    padding: 0;
    background: transparent;
    color: var(--vp-c-text-1);
    font-family: var(--vp-font-family-mono);
}

.wt-rule-meta__unsafe-note {
    margin: 10px 0 0;
    padding: 8px 10px;
    border-radius: 6px;
    background-color: var(--vp-c-danger-soft);
    color: var(--vp-c-danger-1);
    font-size: 12.5px;
    line-height: 1.55;
}
</style>
