import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/blank-alt';

/**
 * 应用上游针对文件嵌入中空白 `alt=` 参数的修复建议
 * （例如 `[[File:Example.png|alt=]]` -> `[[File:Example.png]]`）。
 *
 * **安全边界（`unsafe`）**：
 * - 在 MediaWiki 中，显式声明 `alt=` 会输出空替代文本 `alt=""`（向屏幕阅读器标记为装饰性图片）；
 *   移除 `|alt=` 后，`alt` 属性可能回退为图注或文件名，改变无障碍与 HTML 输出，因此标记为 `unsafe` 且默认关闭。
 */
export const blankAlt = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'blank-alt');
    },
});
