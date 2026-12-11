<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useId, watch } from 'vue';
import type { DraftError } from '../../playground/option-draft.js';
import {
    createOptionDraft,
    optionSignature,
    readOptionDraft,
} from '../../playground/option-draft.js';
import type { ConfigurableRuleId, EditableOptions } from '../../playground/option-fields.js';
import type { DocLocale } from '../../shared/rule-meta.js';
import PlaygroundStringList from './PlaygroundStringList.vue';

const props = defineProps<{
    panelId: string;
    locale: DocLocale;
    ruleId: ConfigurableRuleId;
    options?: EditableOptions;
}>();
const emit = defineEmits<{
    change: [options: EditableOptions];
    close: [];
}>();

const messages = {
    en: {
        title: 'Configure',
        close: 'Close',
        defaults: 'Use default',
        addValue: 'Add value',
        addMatcher: 'Add matcher',
        addTemplate: 'Add template',
        addSeparator: 'Add separator',
        remove: 'Remove',
        matcherType: 'Match by',
        name: 'Template name',
        regex: 'Regular expression',
        pattern: 'Pattern',
        flags: 'Flags',
        separator: 'Separator',
        invalid: 'The last valid settings for this rule have been kept.',
        errors: {
            integer: 'Enter a whole number of at least {min}.',
            required: 'Fill in every entry or remove the empty row.',
            prefix: 'Enter a non-empty prefix without a colon.',
            separator: 'Enter a non-empty separator without whitespace, = or |.',
            regex: 'Enter a valid regular expression and flags.',
            'duplicate-template': 'Enter each template name only once.',
        } satisfies Record<DraftError, string>,
    },
    zh: {
        title: '配置',
        close: '关闭',
        defaults: '使用默认值',
        addValue: '添加值',
        addMatcher: '添加匹配条件',
        addTemplate: '添加模板',
        addSeparator: '添加分隔符',
        remove: '移除',
        matcherType: '匹配方式',
        name: '模板名',
        regex: '正则表达式',
        pattern: '表达式',
        flags: '标志',
        separator: '分隔符',
        invalid: '已保留此规则上一次有效的配置。',
        errors: {
            integer: '请输入不小于 {min} 的整数。',
            required: '请填写每一项，或移除空白行。',
            prefix: '请输入非空且不含冒号的前缀。',
            separator: '请输入非空且不含空白、= 或 | 的分隔符。',
            regex: '请输入有效的正则表达式和标志。',
            'duplicate-template': '每个模板名只能填写一次。',
        } satisfies Record<DraftError, string>,
    },
}[props.locale];

let lastKey = 0;
const nextKey = (): number => ++lastKey;
const fields = reactive(createOptionDraft(props.ruleId, props.options, nextKey));
const validation = computed(() => readOptionDraft(fields));
const heading = ref<HTMLHeadingElement>();
const uid = useId();
let signature = optionSignature(props.options ?? {});

watch(validation, ({ options }) => {
    if (options) {
        const next = optionSignature(options);
        if (next !== signature) {
            signature = next;
            emit('change', options);
        }
    }
});

const focusAfterRender = async (id: string): Promise<void> => {
    await nextTick();
    document.getElementById(id)?.focus();
};

const removeRow = async (
    rows: Array<{ readonly key: number }>,
    key: number,
    focusId: string,
): Promise<void> => {
    const index = rows.findIndex((row) => row.key === key);
    rows.splice(index, 1);
    await focusAfterRender(focusId);
};

const errorMessage = (field: (typeof fields)[number]): string => {
    const error = validation.value.errors[field.name];
    return error === 'integer' && field.kind === 'integer'
        ? messages.errors.integer.replace('{min}', String(field.definition.min))
        : error
          ? messages.errors[error]
          : '';
};

const closeOnEscape = (event: KeyboardEvent): void => {
    const panel = event.currentTarget as HTMLElement;
    if (CSS.supports('selector(:open)') && panel.querySelector('.pg-select:open')) {
        return;
    }
    emit('close');
};

onMounted(() => heading.value?.focus());
</script>

<template>
    <section
        :id="panelId"
        class="pg-options"
        :aria-labelledby="`${uid}-title`"
        @keydown.esc.stop="closeOnEscape"
    >
        <div class="pg-option-heading">
            <h2 :id="`${uid}-title`" ref="heading" tabindex="-1">
                {{ messages.title }} <code>{{ ruleId }}</code>
            </h2>
            <button type="button" @click="emit('close')">{{ messages.close }}</button>
        </div>
        <div class="pg-option-fields">
            <fieldset v-for="field in fields" :key="field.name" class="pg-option-field">
                <legend :id="`${uid}-${field.name}-label`" tabindex="-1">
                    {{ field.definition.label[locale] }}
                </legend>
                <template v-if="field.kind === 'choice' || field.kind === 'integer'">
                    <select
                        v-if="field.kind === 'choice'"
                        v-model="field.value"
                        class="pg-select"
                        :aria-label="field.definition.label[locale]"
                    >
                        <option value="">{{ messages.defaults }}</option>
                        <option
                            v-for="option in field.definition.choices"
                            :key="String(option.value)"
                            :value="String(option.value)"
                        >
                            {{ option.label[locale] }}
                        </option>
                    </select>
                    <input
                        v-else
                        v-model="field.value"
                        type="text"
                        inputmode="numeric"
                        autocomplete="off"
                        :placeholder="messages.defaults"
                        :aria-label="field.definition.label[locale]"
                        :aria-invalid="validation.errors[field.name] ? true : undefined"
                        :aria-describedby="
                            validation.errors[field.name]
                                ? `${uid}-${field.name}-error`
                                : field.definition.help
                                  ? `${uid}-${field.name}-help`
                                  : undefined
                        "
                    />
                </template>
                <PlaygroundStringList
                    v-else-if="field.kind === 'strings'"
                    v-model="field.rows"
                    :label="field.definition.label[locale]"
                    :add-label="messages.addValue"
                    :remove-label="messages.remove"
                    :error-id="
                        validation.errors[field.name] ? `${uid}-${field.name}-error` : undefined
                    "
                />
                <template v-else-if="field.kind === 'matchers'">
                    <div
                        v-for="(row, index) in field.rows"
                        :key="row.key"
                        class="pg-option-matcher"
                    >
                        <select
                            v-model="row.kind"
                            class="pg-select"
                            :aria-label="`${messages.matcherType} ${index + 1}`"
                        >
                            <option value="name">{{ messages.name }}</option>
                            <option value="regex">{{ messages.regex }}</option>
                        </select>
                        <input
                            :id="`${uid}-row-${row.key}`"
                            v-model="row.value"
                            type="text"
                            spellcheck="false"
                            :placeholder="row.kind === 'name' ? messages.name : messages.pattern"
                            :aria-label="`${row.kind === 'name' ? messages.name : messages.pattern} ${index + 1}`"
                            :aria-describedby="
                                validation.errors[field.name]
                                    ? `${uid}-${field.name}-error`
                                    : undefined
                            "
                        />
                        <input
                            v-if="row.kind === 'regex'"
                            v-model="row.flags"
                            type="text"
                            spellcheck="false"
                            :placeholder="messages.flags"
                            :aria-label="`${messages.flags} ${index + 1}`"
                            :aria-describedby="
                                validation.errors[field.name]
                                    ? `${uid}-${field.name}-error`
                                    : undefined
                            "
                        />
                        <button
                            type="button"
                            :aria-label="`${messages.remove} · ${field.definition.label[locale]} ${index + 1}`"
                            @click="removeRow(field.rows, row.key, `${uid}-${field.name}-add`)"
                        >
                            {{ messages.remove }}
                        </button>
                    </div>
                    <button
                        :id="`${uid}-${field.name}-add`"
                        type="button"
                        @click="
                            field.rows.push({ key: nextKey(), value: '', kind: 'name', flags: '' });
                            focusAfterRender(`${uid}-row-${lastKey}`);
                        "
                    >
                        {{ messages.addMatcher }}
                    </button>
                </template>
                <template v-else>
                    <div
                        v-for="(row, index) in field.rows"
                        :key="row.key"
                        class="pg-option-template"
                    >
                        <div class="pg-option-row">
                            <input
                                :id="`${uid}-row-${row.key}`"
                                v-model="row.name"
                                type="text"
                                spellcheck="false"
                                :placeholder="messages.name"
                                :aria-label="`${messages.name} ${index + 1}`"
                                :aria-describedby="
                                    validation.errors[field.name]
                                        ? `${uid}-${field.name}-error`
                                        : undefined
                                "
                            />
                            <button
                                type="button"
                                :aria-label="`${messages.remove} · ${field.definition.label[locale]} ${index + 1}`"
                                @click="removeRow(field.rows, row.key, `${uid}-${field.name}-add`)"
                            >
                                {{ messages.remove }}
                            </button>
                        </div>
                        <PlaygroundStringList
                            v-model="row.separators"
                            :label="messages.separator"
                            :add-label="messages.addSeparator"
                            :remove-label="messages.remove"
                            :error-id="
                                validation.errors[field.name]
                                    ? `${uid}-${field.name}-error`
                                    : undefined
                            "
                        />
                    </div>
                    <button
                        :id="`${uid}-${field.name}-add`"
                        type="button"
                        @click="
                            field.rows.push({ key: nextKey(), name: '', separators: [] });
                            focusAfterRender(`${uid}-row-${lastKey}`);
                        "
                    >
                        {{ messages.addTemplate }}
                    </button>
                </template>
                <button
                    v-if="field.kind !== 'choice' && field.kind !== 'integer' && field.rows.length"
                    type="button"
                    :aria-label="`${messages.defaults} · ${field.definition.label[locale]}`"
                    @click="
                        field.rows = [];
                        focusAfterRender(`${uid}-${field.name}-label`);
                    "
                >
                    {{ messages.defaults }}
                </button>
                <p
                    v-if="field.definition.help"
                    :id="`${uid}-${field.name}-help`"
                    class="pg-option-help"
                >
                    {{ field.definition.help[locale] }}
                </p>
                <p
                    v-if="validation.errors[field.name]"
                    :id="`${uid}-${field.name}-error`"
                    class="pg-option-error"
                    role="alert"
                >
                    {{ errorMessage(field) }}
                </p>
            </fieldset>
        </div>
        <p v-if="!validation.options" class="pg-option-help">{{ messages.invalid }}</p>
    </section>
</template>

<style scoped>
.pg-options {
    display: grid;
    margin: 0 14px 14px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 12px;
    background: var(--vp-c-bg);
    font-size: 13px;
}

.pg-option-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--vp-c-divider);
    border-radius: 11px 11px 0 0;
    background: var(--vp-c-bg-soft);
}

.pg-option-heading h2 {
    margin: 0;
    padding: 0;
    border: 0;
    font-size: 14px;
    line-height: 1.5;
    overflow-wrap: anywhere;
}

.pg-option-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
    align-items: start;
    gap: 15px 16px;
    padding: 14px;
}

.pg-option-field {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
}

.pg-option-field:only-child {
    max-inline-size: 360px;
}

.pg-option-field legend {
    margin-bottom: 6px;
    padding: 0;
    color: var(--vp-c-text-2);
    font-weight: 600;
    line-height: 1.4;
}

.pg-options :deep(:is(input, .pg-select)) {
    width: 100%;
}

.pg-options :deep(input) {
    min-width: 0;
    min-height: 36px;
    padding: 5px 10px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg);
    color: var(--vp-c-text-1);
}

.pg-options :deep([aria-invalid='true']) {
    border-color: var(--vp-c-danger-1);
}

.pg-options :deep(button) {
    padding: 2px 5px;
    border-radius: 4px;
    color: var(--vp-c-brand-1);
    text-align: start;
}

.pg-options :deep(button:hover) {
    background: var(--vp-c-default-soft);
}

.pg-options :deep(:is(input, button):focus-visible) {
    outline: 2px solid var(--vp-c-brand-1);
    outline-offset: 2px;
}

.pg-option-field :deep(.pg-option-row) {
    display: flex;
    align-items: center;
    gap: 6px;
}

.pg-option-field :deep(.pg-option-list),
.pg-option-matcher,
.pg-option-template {
    display: grid;
    gap: 4px;
}

.pg-option-matcher,
.pg-option-template {
    margin-bottom: 6px;
    padding: 8px;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg-soft);
}

.pg-option-help,
.pg-option-error {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.5;
}

.pg-option-help {
    color: var(--vp-c-text-2);
}

.pg-options > .pg-option-help {
    margin: 0 14px 14px;
}

.pg-option-error {
    color: var(--vp-c-danger-1);
}
</style>
