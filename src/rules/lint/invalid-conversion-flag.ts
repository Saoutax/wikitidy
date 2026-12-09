import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/invalid-conversion-flag';

/**
 * 应用上游针对语言转换器（`-{...}-`）中小写标志的修复建议，将其转换为大写
 * （例如 `-{h|foo}-` -> `-{H|foo}-`）。
 *
 * **安全边界（`unsafe`）**：
 * - 在 MediaWiki 中，小写转换标志原本处于无效/被忽略状态，转换为大写后会激活对应的转换规则并改变页面渲染输出，
 *   因此标记为 `unsafe` 且默认关闭。
 * - 受保护扩展标签（`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`）及 HTML 注释
 *   内部的诊断已由引擎 `lint-fix` 阶段统一过滤。
 */
export const invalidConversionFlag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ source, errors }): TextPatch[] {
        return collectLintFixes(
            errors,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text !== '' &&
                source.slice(fix.range[0], fix.range[1]).toUpperCase() === fix.text,
        );
    },
});
