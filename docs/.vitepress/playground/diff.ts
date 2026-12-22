import { diffChars, diffLines } from 'diff';

interface DiffPart {
    readonly text: string;
    readonly mark: boolean;
}

export interface DiffRow {
    readonly kind: 'same' | 'add' | 'del';
    readonly parts: readonly DiffPart[];
    readonly missingNewline?: boolean;
}

const MAX_DIFF_ROWS = 2000;
const MAX_DIFF_TEXT_LENGTH = 250_000;
const MAX_CHAR_PAIR_LENGTH = 512;
const MAX_CHAR_DIFF_TOTAL_LENGTH = 4000;

const splitLines = (text: string): string[] => {
    const lines = text.split('\n');
    if (lines.at(-1) === '') {
        lines.pop();
    }
    return lines;
};

/** 在 Worker 内计算差异。长行保留行级差异，超大对比可切回结果视图。 */
export const buildDiffRows = (input: string, output: string): readonly DiffRow[] | undefined => {
    if (input === output) {
        return [];
    }
    if (input.length + output.length > MAX_DIFF_TEXT_LENGTH) {
        return undefined;
    }
    const parts = diffLines(input, output, { timeout: 150, maxEditLength: 1000 });
    if (!parts) {
        return undefined;
    }

    const rows: DiffRow[] = [];
    let charBudget = MAX_CHAR_DIFF_TOTAL_LENGTH;
    for (let index = 0; index < parts.length; index++) {
        const part = parts[index];
        if (!part) {
            continue;
        }
        const lines = splitLines(part.value);
        const next = parts[index + 1];
        if (part.removed && next?.added) {
            const added = splitLines(next.value);
            if (rows.length + lines.length + added.length > MAX_DIFF_ROWS) {
                return undefined;
            }
            const removedRows: DiffRow[] = [];
            const addedRows: DiffRow[] = [];
            for (let line = 0; line < Math.max(lines.length, added.length); line++) {
                const before = lines[line];
                const after = added[line];
                if (before !== undefined && after !== undefined) {
                    const length = before.length + after.length;
                    if (length <= MAX_CHAR_PAIR_LENGTH && length <= charBudget) {
                        charBudget -= length;
                        const chars = diffChars(before, after, { maxEditLength: 256, timeout: 20 });
                        if (chars) {
                            removedRows.push({
                                kind: 'del',
                                parts: chars
                                    .filter(char => !char.added)
                                    .map(char => ({ text: char.value, mark: char.removed })),
                            });
                            addedRows.push({
                                kind: 'add',
                                parts: chars
                                    .filter(char => !char.removed)
                                    .map(char => ({ text: char.value, mark: char.added })),
                            });
                            continue;
                        }
                    }
                }
                if (before !== undefined) {
                    removedRows.push({ kind: 'del', parts: [{ text: before, mark: false }] });
                }
                if (after !== undefined) {
                    addedRows.push({ kind: 'add', parts: [{ text: after, mark: false }] });
                }
            }
            rows.push(...removedRows, ...addedRows);
            index++;
        } else {
            if (rows.length + lines.length > MAX_DIFF_ROWS) {
                return undefined;
            }
            const kind = part.added ? 'add' : part.removed ? 'del' : 'same';
            for (const text of lines) {
                rows.push({ kind, parts: [{ text, mark: false }] });
            }
        }
    }
    if (input.endsWith('\n') !== output.endsWith('\n')) {
        const kind = input.endsWith('\n') ? 'add' : 'del';
        const index = rows.findLastIndex(row => row.kind === kind);
        const row = rows[index];
        if (row !== undefined) {
            rows[index] = { ...row, missingNewline: true };
        }
    }
    return rows;
};
