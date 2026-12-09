import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/inline-table-pipe';

/**
 * 应用上游针对表格单元格文本中出现未换行 `||` 的修复建议，将其拆分为换行新单元格。
 *
 * 上游按单元格 subtype 决定插入的新行首标记：数据单元格（td）替换为 `\n|`，
 * 表头单元格（th）替换为 `\n!`，标题行（caption）替换为 `\n|+`。
 *
 * **安全边界（`unsafe`）**：
 * - 将文本中的 `||` 改写为新单元格分隔符会直接改变表格结构与渲染输出，且若文本本身有意包含 `||` 会产生误改，
 *   因此标记为 `unsafe` 且默认关闭。
 * - 仅使用 `wikiparser-node` 针对 `pipe-like` 提供的 `LintError.fix`（不使用单个 `|` 的 `suggestions`）。
 */
export const inlineTablePipe = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'pipe-like');
    },
});
