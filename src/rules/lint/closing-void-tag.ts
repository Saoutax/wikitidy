import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/closing-void-tag';

/**
 * 修复将 HTML5 空元素（void 元素，如 `br`、`hr`、`wbr`）误写为闭合标签的问题
 * （例如 `</br>` -> `<br>`、`</br/>` -> `<br/>`、`</hr>` -> `<hr>`、`</wbr>` -> `<wbr>`）。
 *
 * **安全边界（`unsafe`）**：
 * - 仅接受“删除 `<` 后斜杠”形态的 `LintError.fix`：`fix.text` 为空、区间恰为
 *   `[startIndex + 1, startIndex + 2)` 且对应源码字符为 `/`；
 * - 虽然 `</br>` 在 HTML5 / MediaWiki 中原本就会按 `<br>` 渲染，但 `</hr>`、`</wbr>`
 *   等其他空元素的闭合写法在渲染时会被忽略，改写为开始标签会在页面上凭空插入元素、
 *   改变渲染语义，因此整条规则标记为 `unsafe` 且默认关闭，须显式开启。
 */
export const closingVoidTag = defineRule({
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
                error.rule === 'unmatched-tag' &&
                fix.text === '' &&
                fix.range[0] === error.startIndex + 1 &&
                fix.range[1] === error.startIndex + 2 &&
                source[error.startIndex + 1] === '/',
        );
    },
});
