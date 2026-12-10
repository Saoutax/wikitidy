import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import { readNodeConfig } from '../../utils/ast.js';

const RULE_ID = 'style/redirect-syntax';
const CANONICAL_REDIRECT_KEYWORD_LOWER = '#redirect';
const CANONICAL_REDIRECT_SYNTAX = '#REDIRECT ';

/** 判断当前站点配置是否支持标准英文 `#redirect`（大小写不敏感）重定向魔术字。 */
const supportsCanonicalRedirect = (config: Config): boolean =>
    config.redirection.some(
        (keyword) => keyword.toLowerCase() === CANONICAL_REDIRECT_KEYWORD_LOWER,
    );

/**
 * 规范化 MediaWiki 重定向语法前缀为标准的 `#REDIRECT `（全大写、无冒号、与目标链接间保留单个空格）。
 *
 * **安全边界（`safe`）**：
 * - 默认关闭（`defaultEnabled: false`），作为偏主观的写法规范须在 `rules` 中显式开启；
 * - 严格站点无关：仅处理当前站点配置识别为合法重定向节点（`redirect`）的语法前缀，
 *   并在改写前校验当前站点 `config.redirection` 是否支持 `#redirect`（大小写不敏感）；
 *   若自定义站点未启用英文 `#redirect` 魔术字，则保守跳过以避免破坏重定向语义；
 * - 仅改写重定向魔术字至目标链接 `[[` 之间的语法前缀（如 `#重定向 `、`#重新導向:`、`#redirect  `、
 *   `＃リダイレクト\n` -> `#REDIRECT `），保留重定向前的原有前导空白/空行与目标链接之后的原有内容；
 * - 仅作用于文档首部合法重定向节点，天然跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、
 *   `<poem>`、`<math>`、HTML 注释、`<includeonly>`、模板调用内部及非首行普通文本。
 */
export const redirectSyntax = defineRule({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        // 早于 `style/trailing-whitespace`（0），避免前缀内跨行空白先被修剪而产生多余命中记录。
        order: -5,
        defaultEnabled: false,
    },
    run({ root }): boolean {
        const first = root.firstChild;
        if (first === undefined || first.type === 'text' || !first.is('redirect')) {
            return false;
        }

        const syntaxToken = first.firstChild;
        const raw = syntaxToken.toString();
        if (raw === CANONICAL_REDIRECT_SYNTAX) {
            return false;
        }

        const config = readNodeConfig(root);
        if (!supportsCanonicalRedirect(config)) {
            return false;
        }

        syntaxToken.replaceChildren(CANONICAL_REDIRECT_SYNTAX);
        return syntaxToken.toString() !== raw;
    },
});
