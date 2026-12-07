import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';

const RULE_ID = 'lint/self-closing-end-tag';

/**
 * 应用上游针对“既是闭合标签又自闭合”的修复建议（例如 `</b/>` -> `</b>`）。
 *
 * 此处仅使用 `LintError.fix`；对于 `<b/>`、`<span/>` 等仅提供 `suggestions` 的
 * 歧义自闭合标签会刻意保持原样，避免在缺乏上下文时擅自改变语义。
 */
export const selfClosingEndTag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, errors }): TextPatch[] {
        const patches: TextPatch[] = [];
        for (const error of errors) {
            if (error.rule !== 'unmatched-tag' || error.fix === undefined) {
                continue;
            }
            if (!source.slice(error.startIndex, error.endIndex).includes('/>')) {
                continue;
            }
            const { range, text } = error.fix;
            patches.push({ range: [range[0], range[1]], text });
        }
        return patches;
    },
});
