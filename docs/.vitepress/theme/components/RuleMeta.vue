<script setup lang="ts">
import { useData } from 'vitepress';
import { computed, onBeforeUnmount, ref } from 'vue';
import { parseRuleFrontmatter, type RuleDocMeta } from '../../shared/rule-meta.js';
import RuleBadge from './RuleBadge.vue';

const { frontmatter } = useData();

const meta = computed<RuleDocMeta | undefined>(() =>
    parseRuleFrontmatter(frontmatter.value as Readonly<Record<string, unknown>>),
);

const copiedTarget = ref<'id' | 'snippet' | null>(null);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

const configActionLabel = computed<string>(() =>
    meta.value?.zeroConfigEnabled ? '禁用此规则（零配置已默认开启）' : '启用此规则',
);

const configSnippet = computed<string>(() => {
    if (!meta.value) {
        return '';
    }
    const mode = meta.value.zeroConfigEnabled ? 'off' : 'on';
    return `tidy(wikitext, {\n    rules: {\n        '${meta.value.id}': '${mode}',\n    },\n});`;
});

const copyText = async (text: string, target: 'id' | 'snippet'): Promise<void> => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
        return;
    }
    try {
        await navigator.clipboard.writeText(text);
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
    <section v-if="meta" class="wt-rule-meta" aria-label="规则属性">
        <div class="wt-rule-meta__header">
            <div class="wt-rule-meta__badges">
                <RuleBadge kind="category" :value="meta.category" />
                <RuleBadge kind="safety" :value="meta.safety" />
            </div>
            <button
                type="button"
                class="wt-rule-meta__copy-btn"
                :aria-label="`复制规则 ID ${meta.id}`"
                @click="copyText(meta.id, 'id')"
            >
                <span aria-hidden="true">{{ copiedTarget === 'id' ? '✓' : '⧉' }}</span>
                <span>{{ copiedTarget === 'id' ? '已复制 ID' : '复制规则 ID' }}</span>
            </button>
        </div>

        <dl class="wt-rule-meta__props">
            <div class="wt-rule-meta__prop">
                <dt>零配置默认开启</dt>
                <dd :class="meta.zeroConfigEnabled ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.zeroConfigEnabled ? '✓' : '✗' }}</span>
                    <span>{{ meta.zeroConfigEnabled ? '是' : '否' }}</span>
                </dd>
            </div>
            <div class="wt-rule-meta__prop">
                <dt>所属分类启用时默认开启</dt>
                <dd :class="meta.defaultEnabled ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.defaultEnabled ? '✓' : '✗' }}</span>
                    <span>{{ meta.defaultEnabled ? '是' : '否' }}</span>
                </dd>
            </div>
            <div class="wt-rule-meta__prop">
                <dt>支持 <code>tidyAst</code></dt>
                <dd :class="meta.supportsTidyAst ? 'is-yes' : 'is-no'">
                    <span aria-hidden="true">{{ meta.supportsTidyAst ? '✓' : '✗' }}</span>
                    <span>{{ meta.supportsTidyAst ? '是' : '否' }}</span>
                </dd>
            </div>
        </dl>

        <div class="wt-rule-meta__snippet">
            <div class="wt-rule-meta__snippet-bar">
                <span class="wt-rule-meta__snippet-label">{{ configActionLabel }}</span>
                <button
                    type="button"
                    class="wt-rule-meta__copy-btn is-compact"
                    :aria-label="`复制${configActionLabel}配置片段`"
                    @click="copyText(configSnippet, 'snippet')"
                >
                    <span aria-hidden="true">{{ copiedTarget === 'snippet' ? '✓' : '⧉' }}</span>
                    <span>{{ copiedTarget === 'snippet' ? '已复制' : '复制配置' }}</span>
                </button>
            </div>
            <pre class="wt-rule-meta__code"><code>{{ configSnippet }}</code></pre>
            <p v-if="meta.safety === 'unsafe'" class="wt-rule-meta__unsafe-note">
                此规则标记为
                <code>unsafe</code
                >，可能影响边缘渲染语义或依赖启发式判断，启用前请先阅读下方的安全边界说明。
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
