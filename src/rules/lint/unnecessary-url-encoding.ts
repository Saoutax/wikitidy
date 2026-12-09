import { defineRule } from '../../core/define-rule.js';
import type { TextPatch } from '../../core/types.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/unnecessary-url-encoding';

/**
 * 裁剪补丁与原文的公共前后缀，将替换区间收敛到最小实际变化范围。
 *
 * 上游 `url-encoding` 的 `fix.range` 会覆盖整个链接目标（包括未变化的 `#fragment` 等后缀），
 * 缩小区间可避免与 `lint/useless-fragment` 等相邻补丁产生虚假区间重叠。
 */
const shrinkPatch = (source: string, patch: TextPatch): TextPatch => {
    let [start, end] = patch.range;
    if (start < 0 || end < start || end > source.length) {
        return patch;
    }
    let textStart = 0;
    let textEnd = patch.text.length;

    while (start < end && textStart < textEnd && source[start] === patch.text[textStart]) {
        start++;
        textStart++;
    }
    while (end > start && textEnd > textStart && source[end - 1] === patch.text[textEnd - 1]) {
        end--;
        textEnd--;
    }

    return {
        range: [start, end],
        text: patch.text.slice(textStart, textEnd),
    };
};

/**
 * 应用上游针对内部链接目标及文件 `link=` 参数中不必要百分号编码的修复建议
 * （例如 `[[Foo%20Bar]]` -> `[[Foo Bar]]`）。
 *
 * **安全边界（`safe`）**：
 * - 仅使用 `wikiparser-node` 针对 `url-encoding` 提供的 `LintError.fix`，
 *   会自动保留 `%21`、`%3C`、`%3E`、`%5B`、`%5D`、`%7B`、`%7C`、`%7D` 等必须保持编码的字符。
 */
export const unnecessaryUrlEncoding = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'safe',
        phase: 'lint-fix',
        defaultEnabled: true,
    },
    fix({ source, errors }): TextPatch[] {
        return collectLintFixes(errors, (error) => error.rule === 'url-encoding').map((patch) =>
            shrinkPatch(source, patch),
        );
    },
});
