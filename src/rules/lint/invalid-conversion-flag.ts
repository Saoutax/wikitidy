import type { Token, TextPatch } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { collectLintFixes } from './collect-lint-fixes.js';

const RULE_ID = 'lint/invalid-conversion-flag';

/**
 * 逐字显示的原文扩展标签。上游仍会对 `<pre>` 内的转换标志报告诊断，
 * 因此须排除这些区间内的修复；`<poem>`、`<charinsert>` 等按 wikitext 解析的扩展不在此列。
 */
const RAW_DISPLAY_EXT_TAGS = new Set(['pre', 'nowiki', 'syntaxhighlight', 'math']);

const collectRawExtSpans = (root: Token): Array<readonly [number, number]> => {
    const spans: Array<readonly [number, number]> = [];
    const stack: Token[] = [root];

    for (let token = stack.pop(); token !== undefined; token = stack.pop()) {
        if (token.is('ext') && RAW_DISPLAY_EXT_TAGS.has((token.name ?? '').toLowerCase())) {
            const inner = token.lastChild;
            if (inner !== undefined && inner.type === 'ext-inner') {
                const start = inner.getAbsoluteIndex();
                spans.push([start, start + inner.toString().length]);
            }
            continue;
        }
        const { childNodes } = token;
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            if (child !== undefined && child.type !== 'text') {
                stack.push(child);
            }
        }
    }

    return spans;
};

/**
 * 应用上游针对语言转换器（`-{...}-`）中小写标志的修复建议，将其转换为大写
 * （例如 `-{h|foo}-` -> `-{H|foo}-`）。
 *
 * **安全边界（`unsafe`）**：
 * - 在 MediaWiki 中，小写转换标志原本处于无效/被忽略状态，转换为大写后会激活对应的转换规则并改变页面渲染输出，
 *   因此标记为 `unsafe` 且默认关闭。
 * - 跳过原文扩展内容（`<pre>`、`<nowiki>`、`<syntaxhighlight>`、`<math>`）内的诊断，
 *   避免改变逐字显示的原文。
 */
export const invalidConversionFlag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'lint-fix',
        defaultEnabled: false,
    },
    fix({ source, root, errors }): TextPatch[] {
        const rawExtSpans = collectRawExtSpans(root);
        const applicable =
            rawExtSpans.length === 0
                ? errors
                : errors.filter(
                      (error) =>
                          !rawExtSpans.some(
                              ([start, end]) => error.startIndex < end && start < error.endIndex,
                          ),
                  );

        return collectLintFixes(
            applicable,
            (error, fix) =>
                error.rule === 'no-ignored' &&
                fix.text !== '' &&
                source.slice(fix.range[0], fix.range[1]).toUpperCase() === fix.text,
        );
    },
});
