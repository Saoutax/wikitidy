<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import type { TidyOptions } from '../../../../src/index.js';
import { getPlaygroundSnippets } from '../../playground/api-snippets.js';
import type { DocLocale } from '../../shared/rule-meta.js';

const props = defineProps<{ locale: DocLocale; options: TidyOptions }>();
const messages = {
    en: {
        title: 'API usage',
        call: 'tidy call',
        config: 'Configuration only',
        copy: 'Copy code',
        copied: 'Code copied.',
        copyFailure: 'Code selected for manual copying.',
    },
    zh: {
        title: 'API 用法',
        call: 'tidy 调用',
        config: '仅配置',
        copy: '复制代码',
        copied: '已复制代码。',
        copyFailure: '已选中代码，可以手动复制。',
    },
}[props.locale];

const views = ['call', 'config'] as const;
type View = (typeof views)[number];

const uid = useId();
const active = ref<View>('call');
const snippets = computed(() => getPlaygroundSnippets(props.options));
const currentCode = computed(() => snippets.value[active.value].code);
const status = ref('');
let copyVersion = 0;

const tabId = (view: View): string => `${uid}-tab-${view}`;
const panelId = (view: View): string => `${uid}-panel-${view}`;
const codeId = (view: View): string => `${uid}-code-${view}`;

watch([active, currentCode], () => {
    copyVersion++;
    status.value = '';
});

const navigateTabs = async (event: KeyboardEvent): Promise<void> => {
    switch (event.key) {
        case 'Home':
            active.value = 'call';
            break;
        case 'End':
            active.value = 'config';
            break;
        case 'ArrowLeft':
        case 'ArrowRight':
            active.value = active.value === 'call' ? 'config' : 'call';
            break;
        default:
            return;
    }
    event.preventDefault();
    await nextTick();
    document.getElementById(tabId(active.value))?.focus();
};

const copy = async (): Promise<void> => {
    const view = active.value;
    const code = currentCode.value;
    const version = ++copyVersion;
    try {
        await navigator.clipboard.writeText(code);
        if (version === copyVersion) {
            status.value = messages.copied;
        }
    } catch {
        if (version === copyVersion) {
            const block = document.getElementById(codeId(view));
            const selection = window.getSelection();
            if (block && selection) {
                block.focus();
                const range = document.createRange();
                range.selectNodeContents(block);
                selection.removeAllRanges();
                selection.addRange(range);
                status.value = messages.copyFailure;
            }
        }
    }
};
</script>

<template>
    <section class="pg-api" :aria-labelledby="`${uid}-heading`">
        <header class="pg-api-toolbar">
            <strong :id="`${uid}-heading`">{{ messages.title }}</strong>
            <div
                class="pg-api-tabs"
                role="tablist"
                :aria-label="messages.title"
                @keydown="navigateTabs"
            >
                <button
                    v-for="view in views"
                    :id="tabId(view)"
                    :key="view"
                    type="button"
                    role="tab"
                    :aria-selected="active === view"
                    :aria-controls="panelId(view)"
                    :tabindex="active === view ? 0 : -1"
                    @click="active = view"
                >
                    {{ messages[view] }}
                </button>
            </div>
            <button class="pg-api-copy" type="button" @click="copy">{{ messages.copy }}</button>
        </header>
        <div
            v-for="view in views"
            v-show="active === view"
            :id="panelId(view)"
            :key="view"
            role="tabpanel"
            :aria-labelledby="tabId(view)"
        >
            <pre
                :id="codeId(view)"
                class="pg-api-code"
                :aria-label="messages[view]"
                tabindex="0"
            ><code><span v-for="(token, index) in snippets[view].tokens" :key="index" :class="token.kind && `pg-api-${token.kind}`">{{ token.text }}</span></code></pre>
        </div>
        <p class="pg-api-status" role="status">{{ status }}</p>
    </section>
</template>

<style scoped>
.pg-api-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--vp-c-divider);
}

.pg-api-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
}

.pg-api-toolbar button {
    padding: 3px 9px;
    border-radius: 6px;
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.pg-api-toolbar button:hover {
    background: var(--vp-c-default-soft);
}

.pg-api-tabs button[aria-selected='true'] {
    background: var(--vp-c-brand-soft);
    color: var(--vp-c-brand-1);
    font-weight: 600;
}

.pg-api-toolbar .pg-api-copy {
    margin-inline-start: auto;
    color: var(--vp-c-brand-1);
}

.pg-api-code {
    --pg-api-color-keyword: #9d285e;
    --pg-api-color-string: #116333;
    --pg-api-color-number: #89460f;
    --pg-api-color-property: #164ba1;
    --pg-api-color-function: #6936a0;

    box-sizing: border-box;
    width: 100%;
    height: 21rem;
    min-height: 8rem;
    margin: 0;
    padding: 10px 14px;
    overflow: auto;
    resize: vertical;
    border-radius: 0 0 10px 10px;
    background: var(--vp-code-block-bg);
    color: var(--vp-c-text-1);
    font: 400 13px/1.6 var(--vp-font-family-mono);
    white-space: pre;
}

.dark .pg-api-code {
    --pg-api-color-keyword: #ff88b7;
    --pg-api-color-string: #a8dba2;
    --pg-api-color-number: #f7bd82;
    --pg-api-color-property: #9bbcff;
    --pg-api-color-function: #d7b4ff;
}

.pg-api-code code {
    font: inherit;
}

.pg-api-keyword {
    color: var(--pg-api-color-keyword);
}

.pg-api-string {
    color: var(--pg-api-color-string);
}

.pg-api-number {
    color: var(--pg-api-color-number);
}

.pg-api-property {
    color: var(--pg-api-color-property);
}

.pg-api-function {
    color: var(--pg-api-color-function);
}

.pg-api :is(button, pre):focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: -2px;
}

.pg-api .pg-api-status {
    margin: 0;
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.pg-api-status:not(:empty) {
    padding: 2px 14px;
}
</style>
