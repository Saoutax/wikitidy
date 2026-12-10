<script setup lang="ts">
import { useData } from 'vitepress';
import { computed } from 'vue';
import type { RuleCategory, RuleSafety } from '../../shared/rule-meta.js';

const props = defineProps<
    | { readonly kind: 'category'; readonly value: RuleCategory }
    | { readonly kind: 'safety'; readonly value: RuleSafety }
>();

const { lang } = useData();
const isZh = computed<boolean>(() => lang.value.startsWith('zh'));

const label = computed<string>(() => props.value);

const title = computed<string>(() => {
    if (props.kind === 'category') {
        if (isZh.value) {
            switch (props.value) {
                case 'style':
                    return '分类：格式整理（仅调整空白与排版）';
                case 'lint':
                    return '分类：语法修复（明确语法错误）';
                case 'hygiene':
                    return '分类：冗余清理（化简与去重）';
            }
        }
        switch (props.value) {
            case 'style':
                return 'Category: style (whitespace and layout formatting only)';
            case 'lint':
                return 'Category: lint (unambiguous syntax error fixes)';
            case 'hygiene':
                return 'Category: hygiene (redundant syntax simplification and deduplication)';
        }
    }
    if (isZh.value) {
        return props.value === 'safe'
            ? '安全性：safe（不改变渲染语义）'
            : '安全性：unsafe（可能影响边缘渲染语义或依赖启发式边界）';
    }
    return props.value === 'safe'
        ? 'Safety: safe (preserves rendered semantics)'
        : 'Safety: unsafe (may affect edge-case rendering semantics or rely on heuristics)';
});

const variantClass = computed<string>(() => `wt-badge--${props.kind}-${props.value}`);
</script>

<template>
    <span class="wt-badge" :class="variantClass" :title="title">{{ label }}</span>
</template>

<style scoped>
.wt-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid transparent;
    font-family: var(--vp-font-family-mono);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.5;
    white-space: nowrap;
}

.wt-badge--category-style {
    color: var(--vp-c-indigo-1);
    background-color: var(--vp-c-indigo-soft);
    border-color: color-mix(in srgb, var(--vp-c-indigo-1) 24%, transparent);
}

.wt-badge--category-lint {
    color: var(--vp-c-yellow-1);
    background-color: var(--vp-c-yellow-soft);
    border-color: color-mix(in srgb, var(--vp-c-yellow-1) 28%, transparent);
}

.wt-badge--category-hygiene {
    color: var(--vp-c-purple-1);
    background-color: var(--vp-c-purple-soft);
    border-color: color-mix(in srgb, var(--vp-c-purple-1) 24%, transparent);
}

.wt-badge--safety-safe {
    color: var(--vp-c-green-1);
    background-color: var(--vp-c-green-soft);
    border-color: color-mix(in srgb, var(--vp-c-green-1) 24%, transparent);
}

.wt-badge--safety-unsafe {
    color: var(--vp-c-danger-1);
    background-color: var(--vp-c-danger-soft);
    border-color: color-mix(in srgb, var(--vp-c-danger-1) 30%, transparent);
}
</style>
