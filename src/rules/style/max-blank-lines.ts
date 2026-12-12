import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import type { AstText } from '../../utils/ast.js';
import { countTrailingNewlines } from '../../utils/ast.js';
import { readIntOption } from '../../utils/options.js';

const RULE_ID = 'style/max-blank-lines';

/** `style/max-blank-lines` 规则的配置选项。 */
export interface MaxBlankLinesOptions {
    /** 顶层正文中允许连续保留的最大空行数，须为正整数，默认为 `1`。 */
    readonly max?: number;
}

const parseOptions = (options: RuleOptions): number =>
    readIntOption(options.max, 'max', RULE_ID, 1, 1);

/** 标题可能吸收其后的部分换行。仅合并纯换行后缀，正文侧至少保留一个换行。 */
const limitHeadingGap = (trail: Token, leading: number, limit: number): number | undefined => {
    const last = trail.lastChild;
    const suffix = last?.type === 'text' ? countTrailingNewlines(last.data) : 0;
    if (suffix + leading <= limit) {
        return undefined;
    }
    if (/\n[^\n]/u.test(trail.toString())) {
        return undefined;
    }
    if (last?.type === 'text' && suffix >= limit) {
        last.replaceData(last.data.slice(0, last.data.length - suffix + limit - 1));
        return 1;
    }
    return limit - suffix;
};

const limitBlankLines = (node: AstText, limit: number): boolean => {
    const { data } = node;
    // 首尾混合空白整体保留，避免把其中的纯换行片段当作正文间距。
    const start = node.previousSibling === undefined ? data.length - data.trimStart().length : 0;
    const end = node.nextSibling === undefined ? data.trimEnd().length : data.length;
    let changed = false;
    const next = data.replaceAll(/\n+/gu, (run: string, offset: number) => {
        if (offset < start || offset >= end) {
            return run;
        }
        if (offset === 0 && node.previousSibling?.is('heading')) {
            const keep = limitHeadingGap(node.previousSibling.lastChild, run.length, limit);
            if (keep === undefined) {
                return run;
            }
            changed = true;
            return run.slice(0, keep);
        }
        return run.length > limit ? run.slice(0, limit) : run;
    });
    if (next === data) {
        return changed;
    }
    node.replaceData(next);
    return true;
};

/**
 * 将顶层正文间的连续纯空行限制为最多 `max` 行（默认 1，须为正整数）。
 *
 * **安全边界（`unsafe`）**：折叠空行可能减少渲染出的空段落或换行，默认关闭。
 * 仅处理根级文本及相邻标题末尾的纯换行，跳过嵌套内容和文档首尾留白。
 * 水平空白会中断计数，不改写行首缩进或合并非空行。
 */
export const maxBlankLines = defineRule<MaxBlankLinesOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'unsafe',
        phase: 'ast-format',
        // 等分类重排、行尾清理、模板排版与标题空行调整完成后再限制正文间距。
        order: 20,
        defaultEnabled: false,
    },
    parseOptions,
    run({ root, options, parsedOptions }): boolean {
        if (root.type !== 'root') {
            return false;
        }
        const limit = ((parsedOptions as number | undefined) ?? parseOptions(options)) + 1;
        let changed = false;
        for (const child of root.childNodes) {
            if (child.type === 'text' && limitBlankLines(child, limit)) {
                changed = true;
            }
        }
        return changed;
    },
});
