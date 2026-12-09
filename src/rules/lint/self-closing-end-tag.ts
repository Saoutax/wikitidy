import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/self-closing-end-tag';

/**
 * 应用上游针对“既是闭合标签又自闭合”的修复建议（例如 `</b/>` -> `</b>`）。
 *
 * **安全边界（`safe`）**：
 * - 仅接受“删除 `>` 前斜杠”形态的 `LintError.fix`：`fix.text` 为空且区间恰为
 *   `[endIndex - 2, endIndex - 1)`。`</hr/>`、`</br/>` 等 void 元素写法的上游修复
 *   形态是“删除 `<` 后斜杠”（`desc: "open"`），会把闭合标签改写为开始标签
 *   `<hr/>`，从而在渲染中凭空插入元素，必须排除；
 * - 对于 `<b/>`、`<span/>` 等仅提供 `suggestions` 的歧义自闭合标签会刻意保持原样，
 *   避免在缺乏上下文时擅自改变语义。
 */
export const selfClosingEndTag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'unmatched-tag' &&
                fix.text === '' &&
                fix.range[0] === error.endIndex - 2 &&
                fix.range[1] === error.endIndex - 1,
        );
    },
});
