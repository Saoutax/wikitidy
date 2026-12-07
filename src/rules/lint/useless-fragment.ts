import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/useless-fragment';

/**
 * 应用上游针对分类、文件等非页面链接中无效 `#fragment` 锚点的修复建议
 * （例如 `[[Category:Foo#bar]]` -> `[[Category:Foo]]`）。
 *
 * **安全边界（`safe`）**：
 * - MediaWiki 在解析分类与文件嵌入时会完全忽略目标中的 `#fragment`，移除后不改变渲染语义。
 * - 仅采纳 `no-ignored` 下移除以 `#` 开头片段的 `LintError.fix`。
 */
export const uselessFragment = defineRule({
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
                source.slice(fix.range[0], fix.range[1]).startsWith('#'),
        );
    },
});
