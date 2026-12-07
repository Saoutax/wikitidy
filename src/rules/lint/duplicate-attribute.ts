import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/duplicate-attribute';

/**
 * 应用上游针对重复 HTML 或扩展标签属性的修复建议，移除空值或与前值相同的重复属性
 * （例如 `<span id="a" id="a">` -> `<span id="a">`）。
 *
 * **安全边界（`safe`）**：
 * - 仅使用 `wikiparser-node` 针对 `no-duplicate` 提供的 `LintError.fix`；
 * - 当同名属性存在不同取值时，上游仅提供 `suggestions` 而不提供 `fix`，本规则会保持原样。
 */
export const duplicateAttribute = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'no-duplicate');
    },
});
