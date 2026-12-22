import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { createAncestorAtIndexChecker } from '../../utils/ast.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/redirect-link-text';
const REDIRECT_CONTEXT_TYPES: ReadonlySet<string> = new Set(['redirect-target']);

/**
 * 应用上游针对重定向目标链接中无用显示文本的修复建议
 * （例如 `#REDIRECT [[Target|Display]]` -> `#REDIRECT [[Target]]`）。
 *
 * **安全边界（`safe`）**：
 * - MediaWiki 在处理重定向时会完全忽略管道符后的显示文本，移除后不改变跳转与渲染语义；
 * - 仅采纳位于 `redirect-target` 上下文内、`no-ignored` 下移除以 `|` 开头片段的 `LintError.fix`。
 */
export const redirectLinkText = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, root, errors }): TextPatch[] {
        const isInRedirect = createAncestorAtIndexChecker(root, REDIRECT_CONTEXT_TYPES);
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text === '' &&
                fix.range[1] > fix.range[0] &&
                source[fix.range[0]] === '|' &&
                isInRedirect(fix.range[0]),
        );
    },
});
