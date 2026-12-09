import Parser from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions, Token } from '../../core/types.js';
import { walkTokens } from '../../utils/ast.js';
import { readEnumOption } from '../../utils/options.js';

const RULE_ID = 'style/void-tag-style';
const STYLE_VALUES = ['html5', 'xhtml'] as const;

/** 需要规范化写法的 HTML 空元素标签名集合（均为小写）。 */
const VOID_TAGS: ReadonlySet<string> = new Set(['br', 'hr', 'wbr']);

/** 遇到这些受保护节点或注释时跳过其子树扫描，避免改写原文内容。 */
const PROTECTED_NODE_TYPES: ReadonlySet<string> = new Set(['ext', 'comment']);

/** 无属性 HTML 空元素的目标书写风格。 */
export type VoidTagStyle = (typeof STYLE_VALUES)[number];

/** `style/void-tag-style` 规则的配置选项。 */
export interface VoidTagStyleOptions {
    /**
     * 目标书写风格，默认为 `"html5"`：
     * - `"html5"`：规范为 `<br>`、`<hr>`、`<wbr>`；
     * - `"xhtml"`：规范为 `<br />`、`<hr />`、`<wbr />`。
     */
    readonly style?: VoidTagStyle;
}

const parseOptions = (options: RuleOptions): VoidTagStyle =>
    readEnumOption(options.style, 'style', RULE_ID, STYLE_VALUES, 'html5');

/**
 * 判断 `AttributesToken` 是否不包含任何属性、注释或模板等非空白内容。
 *
 * 在 `wikiparser-node` 中，标签名后的空白与注释均包裹在 `html-attr-dirty` 子节点内；
 * 仅当所有子节点均为 `html-attr-dirty` 且其内部只含纯空白文本节点时，才视为无属性。
 */
const isWhitespaceOnlyAttrs = (attrs: Token): boolean =>
    attrs.childNodes.every(
        (child) =>
            child.type === 'html-attr-dirty' &&
            child.childNodes.every((node) => node.type === 'text' && /^\s*$/u.test(node.data)),
    );

/**
 * 规范化无属性 HTML 空元素（`br`、`hr`、`wbr`）的书写风格与标签名大小写。
 *
 * - 支持 `"html5"`（`<br>`，默认）与 `"xhtml"`（`<br />`）两种风格。
 * - 统一将命中的标签名转为小写（例如 `<BR />` -> `<br>` 或 `<br />`）。
 * - **安全边界（`safe`）**：
 *   - 仅处理非闭合写法（`!token.closing`），跳过 `</br>`、`</br/>`、`</hr>`、`</wbr>` 等闭合标签，
 *     避免改变渲染语义或越界介入语法修复。
 *   - 跳过带属性、HTML 注释或模板/参数的标签（如 `<br class="a" />`、`<br <!-- c --> />`、`<br {{{1|}}} />`）。
 *   - 自动跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 等扩展标签及 HTML 注释内部。
 * - 属于偏主观的排版风格规则（`defaultEnabled: false`），需在配置中显式开启。
 */
export const voidTagStyle = defineRule<VoidTagStyleOptions>()({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: false,
    },
    parseOptions,
    run({ root, options, parsedOptions }): boolean {
        const style = (parsedOptions as VoidTagStyle | undefined) ?? parseOptions(options);
        let changed = false;

        walkTokens(root, (token) => {
            if (PROTECTED_NODE_TYPES.has(token.type)) {
                return false;
            }
            if (!token.is('html')) {
                return true;
            }
            if (token.closing || !VOID_TAGS.has(token.name)) {
                return false;
            }
            if (!isWhitespaceOnlyAttrs(token.firstChild)) {
                return false;
            }

            const target = style === 'html5' ? `<${token.name}>` : `<${token.name} />`;
            if (token.toString() === target) {
                return false;
            }

            if (style === 'html5') {
                token.selfClosing = false;
                token.firstChild.replaceChildren();
                if (token.toString() !== target) {
                    token.replaceTag(token.name);
                }
            } else {
                const replacement = Parser.parse(target).firstChild;
                if (replacement !== undefined) {
                    token.replaceWith(replacement);
                }
            }

            changed = true;
            return false;
        });

        return changed;
    },
});
