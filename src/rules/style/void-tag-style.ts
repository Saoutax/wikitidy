import Parser from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { RuleOptions } from '../../core/types.js';
import { isWhitespaceOnlyHtmlAttrs, readNodeConfig, walkTokens } from '../../utils/ast.js';
import { getParsedOptions, readEnumOption } from '../../utils/options.js';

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
        const style = getParsedOptions(parsedOptions, options, parseOptions);
        const config = readNodeConfig(root);
        let changed = false;

        walkTokens(root, token => {
            if (PROTECTED_NODE_TYPES.has(token.type)) {
                return false;
            }
            if (!token.is('html')) {
                return true;
            }
            if (
                token.closing ||
                !VOID_TAGS.has(token.name) ||
                !config.html[2].includes(token.name)
            ) {
                return false;
            }
            if (!isWhitespaceOnlyHtmlAttrs(token.firstChild)) {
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
                if (token === root) {
                    return false;
                }
                const replacement = Parser.parse(target, false, undefined, config).firstChild;
                if (!replacement?.is('html')) {
                    return false;
                }
                token.replaceWith(replacement);
            }

            changed = true;
            return false;
        });

        return changed;
    },
});
