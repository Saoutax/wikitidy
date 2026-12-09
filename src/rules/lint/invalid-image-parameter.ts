import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/invalid-image-parameter';

/**
 * 应用上游针对 `<gallery>` 或 `[[File:...]]` 中无效图片参数及多余 `px` 单位的修复建议
 * （例如 `[[File:A.png|frame|100px]]` -> `[[File:A.png|frame]]`）。
 *
 * **安全边界（`unsafe`）**：
 * - 在 `<gallery>` 等上下文中，移除无效参数可能会删除原本被当作图注（caption）渲染的文本，
 *   改变页面输出，因此标记为 `unsafe` 且默认关闭。
 * - 仅使用 `wikiparser-node` 针对 `invalid-gallery` 提供的 `LintError.fix`。
 */
export const invalidImageParameter = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'invalid-gallery');
    },
});
