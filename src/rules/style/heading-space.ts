import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import type { AstChild } from '../../utils/ast.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';
import { readEnumOption } from '../../utils/options.js';

const RULE_ID = 'style/heading-space';
const SPACING_VALUES = ['always', 'never'] as const;

/** 标题两侧是否保留单个 ASCII 空格的模式。 */
export type HeadingSpaceSpacing = (typeof SPACING_VALUES)[number];

/** `style/heading-space` 规则的配置选项。 */
export interface HeadingSpaceOptions {
    /** 空格策略，默认为 `"always"`。 */
    readonly spacing?: HeadingSpaceSpacing;
}

const parseOptions = (options: RuleOptions): HeadingSpaceSpacing =>
    readEnumOption(options.spacing, 'spacing', RULE_ID, SPACING_VALUES, 'always');

/** 判断移除侧边空格后，忽略注释时是否会露出紧邻分隔符的等号。 */
const exposesEquals = (edge: AstChild, isStart: boolean): boolean => {
    const next = (node: AstChild): AstChild | undefined =>
        isStart ? node.nextSibling : node.previousSibling;
    for (let node = next(edge); node !== undefined; node = next(node)) {
        if (node.type === 'comment' || (node.type === 'text' && node.data === '')) {
            continue;
        }
        return (
            node.type === 'text' && (isStart ? node.data.startsWith('=') : node.data.endsWith('='))
        );
    }
    return false;
};

const normalizeEdge = (title: Token, side: 'start' | 'end', want: '' | ' '): boolean => {
    const isStart = side === 'start';
    const node = isStart ? title.firstChild : title.lastChild;
    if (node === undefined) {
        return false;
    }

    if (node.type === 'text') {
        const trimmed = isStart ? node.data.replace(/^ +/u, '') : node.data.replace(/ +$/u, '');
        // `"never"` 模式下若外侧紧邻 `=`，保留/补回单空格防止与标题等号粘连改变层级。
        const boundary = isStart ? trimmed.startsWith('=') : trimmed.endsWith('=');
        const keepSpace =
            boundary || (trimmed === '' && want === '' && exposesEquals(node, isStart));
        const pad = keepSpace ? ' ' : want;
        const next = isStart ? pad + trimmed : trimmed + pad;
        if (next !== node.data) {
            node.replaceData(next);
            return true;
        }
        return false;
    }

    // 紧邻注释的等号可能已参与标题分隔，补空格会改变其含义。
    if (want !== '' && !(node.type === 'comment' && exposesEquals(node, isStart))) {
        title.insertAt(want, isStart ? 0 : title.childNodes.length);
        return true;
    }
    return false;
};

/**
 * 规范化 `heading-title` 节点外侧的 ASCII 空格。
 *
 * 仅修改最外层首尾节点，因此嵌套节点中的注释与 `<nowiki>` 内容不会被改写。
 */
const normalizeTitleSpacing = (title: Token, spacing: HeadingSpaceSpacing): boolean => {
    const want = spacing === 'never' ? '' : ' ';
    const changedStart = normalizeEdge(title, 'start', want);
    const changedEnd = normalizeEdge(title, 'end', want);
    return changedStart || changedEnd;
};

/**
 * 规范化 wikitext 标题等号内侧的空格（`==标题==` <-> `== 标题 ==`）。
 *
 * **安全边界（`safe`）**：
 * - 仅修改标题最外层首尾的 ASCII 空格，不改写标题内部嵌套的注释、HTML 标签或 `<nowiki>`；
 * - 跳过仅含空白或注释的标题，并在 `"never"` 模式下为紧邻等号的正文保留防粘连单空格；
 * - 保留会影响标题层级的注释与等号边界；
 * - 跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 及 HTML 注释内部。
 */
export const headingSpace = defineRule<HeadingSpaceOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: true,
    },
    parseOptions,
    run({ root, options, parsedOptions }): boolean {
        const spacing = (parsedOptions as HeadingSpaceSpacing | undefined) ?? parseOptions(options);
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('heading')) {
                const title = token.firstChild;
                // 标题只有空白和注释时，增删空格都可能改变标题层级。
                if (
                    title.childNodes.some((c) =>
                        c.type === 'text' ? c.data.trim() !== '' : c.type !== 'comment',
                    ) &&
                    normalizeTitleSpacing(title, spacing)
                ) {
                    changed = true;
                }
                return false;
            }
            return true;
        });

        return changed;
    },
});
