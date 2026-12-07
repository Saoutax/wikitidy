import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/unbalanced-heading-quote';

/**
 * 应用上游针对章节标题末尾孤立未闭合粗体/斜体引号的修复建议
 * （例如 `== 标题 '' ==` -> `== 标题  ==`）。
 *
 * **安全边界（`unsafe`）**：
 * - 移除标题末尾孤立的 `''` 或 `'''` 会改变标题最终渲染出的字面文本，因此标记为 `unsafe` 且默认关闭。
 * - 仅使用 `wikiparser-node` 针对 `format-leakage` 提供的 `LintError.fix`。
 */
export const unbalancedHeadingQuote = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'format-leakage');
    },
});
