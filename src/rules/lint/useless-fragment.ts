import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { createAncestorAtIndexChecker } from '../../utils/ast.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/useless-fragment';
const FRAGMENT_CONTEXT_TYPES: ReadonlySet<string> = new Set([
    'category',
    'file',
    'gallery-image',
    'imagemap-image',
]);

/**
 * 应用上游针对分类、文件等非页面链接中无效 `#fragment` 锚点的修复建议
 * （例如 `[[Category:Foo#bar]]` -> `[[Category:Foo]]`）。
 *
 * **安全边界（`safe`）**：
 * - MediaWiki 在解析分类与文件嵌入时会完全忽略目标中的 `#fragment`，移除后不改变渲染语义；
 * - 仅采纳位于分类或文件链接上下文内、`no-ignored` 下移除以 `#` 开头片段的 `LintError.fix`。
 */
export const uselessFragment = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, root, errors }): TextPatch[] {
        const isInFragmentContext = createAncestorAtIndexChecker(root, FRAGMENT_CONTEXT_TYPES);
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text === '' &&
                fix.range[1] > fix.range[0] &&
                source[fix.range[0]] === '#' &&
                isInFragmentContext(fix.range[0]),
        );
    },
});
