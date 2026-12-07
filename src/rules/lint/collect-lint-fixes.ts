import type { LintError } from 'wikiparser-node';
import type { TextPatch } from '../../core/types.js';

/**
 * 从上游 `root.lint()` 诊断列表中筛选存在 `fix` 且满足条件的条目，转换为 `TextPatch[]`。
 *
 * 严格忽略仅有 `suggestions` 的诊断，避免擅自修改存在歧义的语法。
 */
export const collectLintFixes = (
    errors: readonly LintError[],
    predicate: (error: LintError, fix: NonNullable<LintError['fix']>) => boolean,
): TextPatch[] => {
    const patches: TextPatch[] = [];
    for (const error of errors) {
        const { fix } = error;
        if (fix === undefined || !predicate(error, fix)) {
            continue;
        }
        patches.push({ range: [fix.range[0], fix.range[1]], text: fix.text });
    }
    return patches;
};
