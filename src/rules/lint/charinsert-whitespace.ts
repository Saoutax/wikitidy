import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/charinsert-whitespace';

/**
 * 应用上游针对多行 `<charinsert>` 扩展标签内首尾无效空白的修复建议。
 *
 * **安全边界（`safe`）**：
 * - `<charinsert>` 按空白切分插入项，行首尾多余空白不产生有效字符项，移除后不改变渲染语义。
 * - 仅采纳 `no-ignored` 下移除纯空白片段的 `LintError.fix`。
 */
export const charinsertWhitespace = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, errors }): TextPatch[] {
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text === '' &&
                /^\s+$/u.test(source.slice(fix.range[0], fix.range[1])),
        );
    },
});
