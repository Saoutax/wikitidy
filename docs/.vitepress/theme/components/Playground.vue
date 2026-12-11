<script setup lang="ts">
import { diffChars, diffLines } from 'diff';
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { TidyResult } from '../../../../src/index.js';
import { data as rules } from '../../data/playground-rules.data.js';
import { getDefaultRuleIds, isSupportedRule } from '../../playground/rules.js';
import type { PlaygroundRequest, PlaygroundResponse } from '../../playground/run.js';
import { CATEGORY_GROUP_TITLES, getLocalePrefix, RULE_CATEGORIES } from '../../shared/rule-meta.js';
import type { DocLocale, RuleCategory } from '../../shared/rule-meta.js';

const { locale } = defineProps<{ locale: DocLocale }>();
const messages = {
    en: {
        input: 'Input wikitext',
        output: 'Output',
        rules: 'Rules',
        search: 'Search rules…',
        all: 'All',
        selectAll: 'Select all',
        clear: 'Clear',
        reset: 'Reset to default',
        enabled: 'enabled',
        noMatch: 'No matching rules.',
        unavailable: 'Unavailable in the playground',
        unsafe: 'May change how the wikitext renders',
        running: 'Tidying…',
        changed: 'Output updated.',
        unchanged: 'No changes.',
        failure: 'Could not tidy the text. Try again.',
        applied: 'Applied rules',
        warnings: 'Warnings',
        copy: 'Copy output',
        copied: 'Output copied.',
        copyFailure: 'Could not copy automatically. The output is selected for manual copying.',
        result: 'Result',
        diff: 'Diff',
        example: 'Load an example…',
        noDiff: 'No differences.',
        placeholder: 'Paste wikitext here…',
        examples: [
            {
                title: 'Headings and lists',
                input: '==Heading==  \n*item one\n#item two\n==Next==\ntext',
                rules: [],
            },
            {
                title: 'External links',
                input: '[http://example.org  Example site]\n[http://example.org/a]  ',
                rules: [],
            },
            {
                title: 'Redundant syntax',
                input: '{{:Template:Foo}}\n[[Page|]]\n[[File:A.png|thumb|thumb|alt=]]',
                rules: [
                    'hygiene/redundant-template-prefix',
                    'hygiene/redundant-link-pipe',
                    'hygiene/duplicate-image-option',
                ],
            },
        ],
    },
    zh: {
        input: '输入 wikitext',
        output: '输出',
        rules: '规则',
        search: '搜索规则…',
        all: '全部',
        selectAll: '全选',
        clear: '清空',
        reset: '恢复默认',
        enabled: '已启用',
        noMatch: '没有匹配的规则。',
        unavailable: '在线试用中暂不可用',
        unsafe: '可能改变 wikitext 的渲染结果',
        running: '正在整理…',
        changed: '输出已更新。',
        unchanged: '没有改动。',
        failure: '整理失败，请重试。',
        applied: '已应用的规则',
        warnings: '警告',
        copy: '复制输出',
        copied: '已复制输出。',
        copyFailure: '无法自动复制，已选中输出文本，可以手动复制。',
        result: '结果',
        diff: '差异',
        example: '载入示例…',
        noDiff: '没有差异。',
        placeholder: '在此粘贴 wikitext…',
        examples: [
            {
                title: '标题与列表',
                input: '==标题==  \n*条目一\n#条目二\n==下一节==\n正文',
                rules: [],
            },
            {
                title: '外部链接',
                input: '[http://example.org  示例网站]\n[http://example.org/a]  ',
                rules: [],
            },
            {
                title: '冗余语法',
                input: '{{:Template:Foo}}\n[[Page|]]\n[[File:A.png|thumb|thumb|alt=]]',
                rules: [
                    'hygiene/redundant-template-prefix',
                    'hygiene/redundant-link-pipe',
                    'hygiene/duplicate-image-option',
                ],
            },
        ],
    },
}[locale];

type Tab = 'result' | 'diff';
interface DiffPart {
    text: string;
    mark: boolean;
}
interface DiffRow {
    kind: 'same' | 'add' | 'del';
    parts: DiffPart[];
}

const defaults = getDefaultRuleIds(rules);
const input = ref('');
const checked = ref<string[]>([...defaults]);
const result = ref<TidyResult>();
const output = ref<HTMLTextAreaElement>();
const pending = ref(false);
const error = ref('');
const copyStatus = ref('');
const tab = ref<Tab>('diff');
const query = ref('');
const activeCategory = ref<RuleCategory | 'all'>('all');
let worker: Worker | undefined;

const categoryTabs = computed(() => [
    { id: 'all' as const, title: messages.all },
    ...RULE_CATEGORIES.map((category) => ({
        id: category,
        title: CATEGORY_GROUP_TITLES[locale][category].replace(/\s*\(.*\)$/u, ''),
    })),
]);

const visibleRules = computed(() => {
    const keyword = query.value.trim().toLowerCase();
    return rules.filter(
        (rule) =>
            (activeCategory.value === 'all' || rule.category === activeCategory.value) &&
            (!keyword || rule.id.toLowerCase().includes(keyword)),
    );
});

const selectableVisible = computed(() =>
    visibleRules.value.filter((rule) => isSupportedRule(rule.id)).map((rule) => rule.id),
);

const toggle = (id: string): void => {
    checked.value = checked.value.includes(id)
        ? checked.value.filter((item) => item !== id)
        : [...checked.value, id];
};
const selectAll = (): void => {
    checked.value = [...new Set([...checked.value, ...selectableVisible.value])];
};
const clearAll = (): void => {
    const hidden = new Set(selectableVisible.value);
    checked.value = checked.value.filter((id) => !hidden.has(id));
};
const resetRules = (): void => {
    checked.value = [...defaults];
};

const diffRows = computed<DiffRow[]>(() => {
    if (!result.value) {
        return [];
    }
    const rows: DiffRow[] = [];
    const parts = diffLines(input.value, result.value.code);
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part) {
            continue;
        }
        const next = parts[i + 1];
        const lines = (text: string): string[] => {
            const items = text.split('\n');
            if (items.at(-1) === '') {
                items.pop();
            }
            return items;
        };
        if (part.removed && next?.added) {
            const removed = lines(part.value);
            const added = lines(next.value);
            const pairs = Math.min(removed.length, added.length);
            const del: DiffRow[] = [];
            const add: DiffRow[] = [];
            for (let j = 0; j < Math.max(removed.length, added.length); j++) {
                if (j < pairs) {
                    const chars = diffChars(removed[j] ?? '', added[j] ?? '');
                    del.push({
                        kind: 'del',
                        parts: chars
                            .filter((c) => !c.added)
                            .map((c) => ({ text: c.value, mark: !!c.removed })),
                    });
                    add.push({
                        kind: 'add',
                        parts: chars
                            .filter((c) => !c.removed)
                            .map((c) => ({ text: c.value, mark: !!c.added })),
                    });
                } else if (j < removed.length) {
                    del.push({ kind: 'del', parts: [{ text: removed[j] ?? '', mark: false }] });
                } else {
                    add.push({ kind: 'add', parts: [{ text: added[j] ?? '', mark: false }] });
                }
            }
            rows.push(...del, ...add);
            i++;
        } else {
            const kind = part.added ? 'add' : part.removed ? 'del' : 'same';
            for (const line of lines(part.value)) {
                rows.push({ kind, parts: [{ text: line, mark: false }] });
            }
        }
    }
    return rows;
});
const hasDiff = computed(() => diffRows.value.some((row) => row.kind !== 'same'));

let timer: ReturnType<typeof setTimeout> | undefined;
let dirty = false;

const stopWorker = (): void => {
    worker?.terminate();
    worker = undefined;
};

const fail = (): void => {
    stopWorker();
    pending.value = false;
    dirty = false;
    error.value = messages.failure;
};

const run = (): void => {
    clearTimeout(timer);
    if (pending.value) {
        dirty = true;
        return;
    }
    error.value = '';
    copyStatus.value = '';
    if (!input.value) {
        result.value = undefined;
        return;
    }
    pending.value = true;
    try {
        if (!worker) {
            worker = new Worker(new URL('../../playground/tidy.worker.ts', import.meta.url), {
                type: 'module',
            });
            worker.onmessage = ({ data }: MessageEvent<PlaygroundResponse>): void => {
                pending.value = false;
                if (dirty) {
                    dirty = false;
                    run();
                    return;
                }
                if ('error' in data) {
                    result.value = undefined;
                    error.value = `${messages.failure} ${data.error}`;
                } else {
                    result.value = data.result;
                }
            };
            worker.onerror = fail;
            worker.onmessageerror = fail;
        }
        const request: PlaygroundRequest = { input: input.value, ruleIds: [...checked.value] };
        worker.postMessage(request);
    } catch {
        fail();
    }
};

watch([input, checked], () => {
    error.value = '';
    copyStatus.value = '';
    clearTimeout(timer);
    timer = setTimeout(run, 250);
});

const loadExample = (event: Event): void => {
    const select = event.target as HTMLSelectElement;
    const example = messages.examples[Number(select.value)];
    select.value = '';
    if (!example) {
        return;
    }
    input.value = example.input;
    checked.value = [...new Set([...defaults, ...example.rules.filter(isSupportedRule)])];
};

const copy = async (): Promise<void> => {
    if (!result.value) {
        return;
    }
    const current = result.value;
    try {
        await navigator.clipboard.writeText(current.code);
        if (result.value === current) {
            copyStatus.value = messages.copied;
        }
    } catch {
        if (result.value === current) {
            tab.value = 'result';
            await Promise.resolve();
            output.value?.focus();
            output.value?.select();
            copyStatus.value = messages.copyFailure;
        }
    }
};

const status = computed(
    () =>
        copyStatus.value ||
        (pending.value
            ? messages.running
            : result.value
              ? result.value.changed
                  ? messages.changed
                  : messages.unchanged
              : ''),
);

onBeforeUnmount(() => {
    clearTimeout(timer);
    stopWorker();
});
</script>

<template>
    <form class="playground" @submit.prevent>
        <section class="pg-card pg-rules" :aria-label="messages.rules">
            <header class="pg-toolbar">
                <strong>
                    {{ messages.rules }}
                    <span class="pg-count"
                        >{{ checked.length }}/{{ rules.length }} {{ messages.enabled }}</span
                    >
                </strong>
                <input
                    v-model="query"
                    type="search"
                    class="pg-search"
                    :placeholder="messages.search"
                    :aria-label="messages.search"
                />
                <div class="pg-links">
                    <button type="button" class="pg-link" @click="selectAll">
                        {{ messages.selectAll }}
                    </button>
                    <button type="button" class="pg-link" @click="clearAll">
                        {{ messages.clear }}
                    </button>
                    <button type="button" class="pg-link" @click="resetRules">
                        {{ messages.reset }}
                    </button>
                </div>
            </header>
            <div class="pg-tabs" role="tablist">
                <button
                    v-for="item in categoryTabs"
                    :key="item.id"
                    type="button"
                    role="tab"
                    class="pg-tab"
                    :aria-selected="activeCategory === item.id"
                    @click="activeCategory = item.id"
                >
                    {{ item.title }}
                </button>
            </div>
            <ul class="pg-chips">
                <li v-for="rule in visibleRules" :key="rule.id">
                    <label
                        class="pg-chip"
                        :class="{ on: checked.includes(rule.id), off: !isSupportedRule(rule.id) }"
                        :title="
                            isSupportedRule(rule.id)
                                ? rule.safety === 'unsafe'
                                    ? messages.unsafe
                                    : rule.id
                                : messages.unavailable
                        "
                    >
                        <input
                            type="checkbox"
                            :checked="checked.includes(rule.id)"
                            :disabled="!isSupportedRule(rule.id)"
                            @change="toggle(rule.id)"
                        />
                        <span v-if="activeCategory === 'all'" class="pg-cat"
                            >{{ rule.category }}/</span
                        >{{ rule.name }}
                        <span v-if="rule.safety === 'unsafe'" class="pg-unsafe" aria-hidden="true"
                            >⚠</span
                        >
                    </label>
                    <a
                        class="pg-doc"
                        :href="withBase(`${getLocalePrefix(locale)}/rules/${rule.id}`)"
                        :aria-label="rule.id"
                        target="_blank"
                        rel="noopener"
                        >↗</a
                    >
                </li>
            </ul>
            <p v-if="!visibleRules.length" class="pg-empty">{{ messages.noMatch }}</p>
        </section>

        <div class="pg-editors">
            <section class="pg-card pg-pane">
                <header class="pg-toolbar">
                    <label :for="'pg-input'"><strong>{{ messages.input }}</strong></label>
                    <select class="pg-select" :aria-label="messages.example" @change="loadExample">
                        <option value="">{{ messages.example }}</option>
                        <option
                            v-for="(example, index) in messages.examples"
                            :key="index"
                            :value="index"
                        >
                            {{ example.title }}
                        </option>
                    </select>
                </header>
                <textarea
                    id="pg-input"
                    v-model="input"
                    spellcheck="false"
                    :placeholder="messages.placeholder"
                />
            </section>
            <section class="pg-card pg-pane">
                <header class="pg-toolbar">
                    <strong>{{ messages.output }}</strong>
                    <div class="pg-tabs" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            class="pg-tab"
                            :aria-selected="tab === 'result'"
                            @click="tab = 'result'"
                        >
                            {{ messages.result }}
                        </button>
                        <button
                            type="button"
                            role="tab"
                            class="pg-tab"
                            :aria-selected="tab === 'diff'"
                            @click="tab = 'diff'"
                        >
                            {{ messages.diff }}
                        </button>
                    </div>
                    <button type="button" class="pg-link" :disabled="!result" @click="copy">
                        {{ messages.copy }}
                    </button>
                </header>
                <textarea
                    v-show="tab === 'result'"
                    ref="output"
                    :value="result?.code ?? ''"
                    readonly
                    spellcheck="false"
                />
                <div v-show="tab === 'diff'" class="pg-diff">
                    <p v-if="result && !hasDiff" class="pg-empty">{{ messages.noDiff }}</p>
                    <div
                        v-for="(row, index) in diffRows"
                        :key="index"
                        class="pg-row"
                        :class="row.kind"
                    >
                        <span class="pg-sign" aria-hidden="true">{{
                            row.kind === 'add' ? '+' : row.kind === 'del' ? '−' : ' '
                        }}</span>
                        <span class="pg-line"
                            ><template v-for="(part, i) in row.parts" :key="i"
                                ><mark v-if="part.mark">{{ part.text }}</mark
                                ><template v-else>{{ part.text }}</template></template
                            ></span
                        >
                    </div>
                </div>
            </section>
        </div>

        <div class="pg-actions">
            <span role="status" class="pg-status">{{ status }}</span>
        </div>
        <p v-if="error" class="pg-error" role="alert">{{ error }}</p>
        <div v-if="result?.appliedRules.length" class="pg-meta">
            <strong>{{ messages.applied }}</strong>
            <a
                v-for="id in result.appliedRules"
                :key="id"
                class="pg-tag"
                :href="withBase(`${getLocalePrefix(locale)}/rules/${id}`)"
                ><code>{{ id }}</code></a
            >
        </div>
        <div v-if="result?.warnings.length" class="pg-meta">
            <strong>{{ messages.warnings }}</strong>
            <ul>
                <li v-for="(warning, index) in result.warnings" :key="index">{{ warning }}</li>
            </ul>
        </div>
    </form>
</template>

<style scoped>
.playground {
    display: grid;
    gap: 14px;
    margin-top: 20px;
}

.pg-card {
    min-width: 0;
    border: 1px solid var(--vp-c-divider);
    border-radius: 10px;
    background: var(--vp-c-bg-soft);
}

.pg-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 10px 14px;
}

.pg-count {
    margin-inline-start: 6px;
    color: var(--vp-c-text-2);
    font-size: 12px;
    font-weight: 400;
}

.pg-search,
.pg-select {
    padding: 4px 10px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 6px;
    background: var(--vp-c-bg);
    color: var(--vp-c-text-1);
    font-size: 13px;
}

.pg-search {
    flex: 1 1 160px;
    max-width: 260px;
}

.pg-select {
    margin-inline-start: auto;
    padding: 3px 28px 3px 12px;
    appearance: none;
    border-radius: 999px;
    background-color: var(--vp-c-bg);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238e8e93' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 10px center;
    cursor: pointer;
    transition:
        border-color 0.15s,
        background-color 0.15s;
}

.pg-select:hover {
    border-color: var(--vp-c-brand-2);
    background-color: var(--vp-c-brand-soft);
}

.pg-links {
    display: flex;
    gap: 4px;
    margin-inline-start: auto;
}

.pg-link {
    padding: 2px 8px;
    border-radius: 6px;
    color: var(--vp-c-brand-1);
    font-size: 13px;
}

.pg-link:hover:not(:disabled) {
    background: var(--vp-c-default-soft);
}

.pg-link:disabled {
    color: var(--vp-c-text-3);
    cursor: default;
}

.pg-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding-inline: 14px;
}

.pg-toolbar .pg-tabs {
    padding-inline: 0;
    margin-inline-start: auto;
}

.pg-tab {
    padding: 3px 12px;
    border-radius: 999px;
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.pg-tab:hover {
    color: var(--vp-c-text-1);
}

.pg-tab[aria-selected='true'] {
    background: var(--vp-c-brand-soft);
    color: var(--vp-c-brand-1);
    font-weight: 600;
}

.pg-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 10px 14px 14px;
    list-style: none;
}

.pg-chips li {
    display: inline-flex;
    align-items: center;
    margin: 0;
    border: 1px solid var(--vp-c-divider);
    border-radius: 999px;
    background: var(--vp-c-bg);
}

.pg-chips li:has(.on) {
    border-color: var(--vp-c-brand-2);
    background: var(--vp-c-brand-soft);
}

.pg-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 4px 3px 12px;
    font: 13px/1.5 var(--vp-font-family-mono);
    cursor: pointer;
    user-select: none;
}

.pg-chip.off {
    cursor: not-allowed;
    opacity: 0.45;
}

.pg-chip input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
}

.pg-chip:has(input:focus-visible) {
    border-radius: 999px;
    outline: 2px solid var(--vp-c-brand-1);
}

.pg-cat {
    color: var(--vp-c-text-3);
}

.pg-unsafe {
    color: var(--vp-c-warning-1);
}

.pg-doc {
    padding: 0 10px 0 4px;
    color: var(--vp-c-text-3);
    font-size: 12px;
    text-decoration: none;
}

.pg-doc:hover {
    color: var(--vp-c-brand-1);
}

.pg-empty {
    margin: 0;
    padding: 8px 14px 14px;
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.pg-editors {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}

.pg-pane {
    display: flex;
    flex-direction: column;
}

.pg-pane textarea,
.pg-diff {
    box-sizing: border-box;
    width: 100%;
    height: 340px;
    min-height: 200px;
    margin: 0;
    padding: 10px 14px;
    resize: vertical;
    overflow: auto;
    border: 0;
    border-top: 1px solid var(--vp-c-divider);
    border-radius: 0 0 10px 10px;
    background: var(--vp-code-block-bg);
    color: var(--vp-c-text-1);
    font: 400 13px/1.6 var(--vp-font-family-mono);
    tab-size: 4;
}

.pg-diff {
    padding: 6px 0;
    resize: vertical;
    white-space: pre-wrap;
    word-break: break-word;
}

.pg-row {
    display: flex;
    padding-inline: 6px 14px;
}

.pg-row.add {
    background: var(--vp-c-green-soft);
}

.pg-row.del {
    background: var(--vp-c-red-soft);
}

.pg-sign {
    flex: none;
    width: 1.5em;
    color: var(--vp-c-text-3);
    text-align: center;
    user-select: none;
}

.pg-line {
    min-height: 1.6em;
}

.pg-row.add mark {
    background: color-mix(in srgb, var(--vp-c-green-1) 35%, transparent);
}

.pg-row.del mark {
    background: color-mix(in srgb, var(--vp-c-red-1) 35%, transparent);
}

mark {
    color: inherit;
}

.pg-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
}

.pg-status {
    color: var(--vp-c-text-2);
    font-size: 13px;
}

.pg-error {
    margin: 0;
    color: var(--vp-c-danger-1);
}

.pg-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    font-size: 14px;
}

.pg-meta ul {
    margin: 0;
}

.pg-tag {
    padding: 0 8px;
    border-radius: 999px;
    background: var(--vp-c-default-soft);
    text-decoration: none;
}

.pg-pane textarea:focus-visible {
    outline: none;
}

.pg-pane {
    transition:
        border-color 0.15s,
        box-shadow 0.15s;
}

.pg-pane:focus-within {
    border-color: var(--vp-c-brand-2);
    box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.playground :is(button, input, select, a):focus-visible {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}

@media (max-width: 768px) {
    .pg-editors {
        grid-template-columns: minmax(0, 1fr);
    }

    .pg-select,
    .pg-links {
        margin-inline-start: 0;
    }
}
</style>
