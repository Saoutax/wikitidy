import type { TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';

const RULE_ID = 'lint/wikilink-in-extlink';

/**
 * 应用上游针对“外部链接文字中嵌套内部链接或带链接文件”的修复建议
 * （例如 `[https://example.com [[Foo|bar]]]` -> `[https://example.com bar]`，
 * `[https://example.com [[File:Example.png]]]` -> `[https://example.com [[File:Example.png|link=]]]`）。
 *
 * **安全边界（`unsafe`）**：
 * - 拆解内部链接会移除原本的内链跳转语义，为文件嵌入补充 `|link=` 会取消图片点击跳转，
 *   均会改变链接交互与渲染输出，因此标记为 `unsafe` 且默认关闭。
 * - 仅使用 `wikiparser-node` 针对 `[[...]]` 节点提供的 `LintError.fix`，
 *   不处理 `<ref>` 嵌套等未提供 `fix` 或非 `[[...]]` 形式的诊断。
 */
export const wikilinkInExtlink = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ source, errors }): TextPatch[] {
        const patches: TextPatch[] = [];
        for (const error of errors) {
            if (error.rule !== 'nested-link' || error.fix === undefined) {
                continue;
            }
            if (source.slice(error.startIndex, error.startIndex + 2) !== '[[') {
                continue;
            }
            const { range, text } = error.fix;
            patches.push({ range: [range[0], range[1]], text });
        }
        return patches;
    },
});
