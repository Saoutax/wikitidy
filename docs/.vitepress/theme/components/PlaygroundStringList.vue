<script setup lang="ts">
import { nextTick, ref, useId } from 'vue';
import type { StringRow } from '../../playground/option-draft.js';

defineProps<{
    label: string;
    addLabel: string;
    removeLabel: string;
    errorId?: string;
}>();

const rows = defineModel<StringRow[]>({ required: true });
const id = useId();
const addButton = ref<HTMLButtonElement>();
let lastKey = rows.value.reduce((largest, row) => Math.max(largest, row.key), 0);

const add = async (): Promise<void> => {
    const key = ++lastKey;
    rows.value = [...rows.value, { key, value: '' }];
    await nextTick();
    document.getElementById(`${id}-${key}`)?.focus();
};

const update = (key: number, event: Event): void => {
    const { value } = event.target as HTMLInputElement;
    rows.value = rows.value.map((row) => (row.key === key ? { key, value } : row));
};

const remove = (key: number): void => {
    rows.value = rows.value.filter((row) => row.key !== key);
    addButton.value?.focus();
};
</script>

<template>
    <div class="pg-option-list">
        <div v-for="(row, index) in rows" :key="row.key" class="pg-option-row">
            <input
                :id="`${id}-${row.key}`"
                type="text"
                spellcheck="false"
                :value="row.value"
                :aria-label="`${label} ${index + 1}`"
                :aria-invalid="errorId ? true : undefined"
                :aria-describedby="errorId"
                @input="update(row.key, $event)"
            />
            <button
                type="button"
                :aria-label="`${removeLabel} · ${label} ${index + 1}`"
                @click="remove(row.key)"
            >
                {{ removeLabel }}
            </button>
        </div>
        <button ref="addButton" type="button" :aria-label="addLabel" @click="add">
            {{ addLabel }}
        </button>
    </div>
</template>
