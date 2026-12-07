import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/unescaped-query-equal';

/**
 * 应用上游针对匿名模板参数中 URL 查询字符串未转义 `=` 的修复建议，将其替换为 `{{=}}`
 * （例如 `{{cite web|https://example.com?a=1}}` -> `{{cite web|https://example.com?a{{=}}1}}`）。
 *
 * **收敛性**：上游诊断每遍 `lint()` 仅修复“当前参数分隔处的一个 `=`”，因此同一模板
 * 参数中含多个未转义 `=` 时，单遍 `tidy` 只会修复其一，需多次执行直至收敛（输出
 * 稳定、无损坏），并非单遍幂等。
 *
 * **安全边界（`unsafe`）**：
 * - 该修复会改变模板参数的键/值解析语义（从命名参数变为匿名位置参数），且依赖目标站点支持 `{{=}}` 魔术字或模板，
 *   因此标记为 `unsafe` 且默认关闭。
 */
export const unescapedQueryEqual = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'unescaped');
    },
});
