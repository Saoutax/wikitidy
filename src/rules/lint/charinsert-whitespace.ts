import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { createAncestorAtIndexChecker } from '../../utils/ast.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/charinsert-whitespace';
const CHARINSERT_CONTEXT_TYPES: ReadonlySet<string> = new Set(['charinsert-line']);

/**
 * 应用上游针对多行 `<charinsert>` 扩展标签内内容行之间换行符两侧多余空白的修复建议。
 *
 * **安全边界（`safe`）**：
 * - `<charinsert>` 按空白切分插入项，内容行之间换行符两侧的多余空白不产生有效字符项，移除后不改变渲染语义；
 * - 仅采纳位于 `charinsert-line` 上下文内、`no-ignored` 下移除纯空白片段的 `LintError.fix`。
 */
export const charinsertWhitespace = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, root, errors }): TextPatch[] {
        const isInCharinsert = createAncestorAtIndexChecker(root, CHARINSERT_CONTEXT_TYPES);
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text === '' &&
                /^\s+$/u.test(source.slice(fix.range[0], fix.range[1])) &&
                isInCharinsert(fix.range[0]),
        );
    },
});
