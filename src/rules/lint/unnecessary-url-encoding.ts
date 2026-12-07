import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/unnecessary-url-encoding';

/**
 * 应用上游针对内部链接目标及文件 `link=` 参数中不必要百分号编码的修复建议
 * （例如 `[[Foo%20Bar]]` -> `[[Foo Bar]]`）。
 *
 * **安全边界（`safe`）**：
 * - 仅使用 `wikiparser-node` 针对 `url-encoding` 提供的 `LintError.fix`，
 *   会自动保留 `%21`、`%3C`、`%3E`、`%5B`、`%5D`、`%7B`、`%7C`、`%7D` 等必须保持编码的字符。
 */
export const unnecessaryUrlEncoding = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'url-encoding');
    },
});
