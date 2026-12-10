import Parser from 'wikiparser-node';
import type { Config } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { isProtectedContentNode, readNodeConfig, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'style/extlink-space';

const normalizeExtLink = (extLink: Token, config: Config): boolean => {
    const urlNode = extLink.firstChild;
    if (urlNode === undefined) {
        return false;
    }

    const raw = extLink.toString();
    const urlStr = urlNode.toString();
    const hasText = extLink.childNodes.length > 1;
    const rest = raw.slice(1 + urlStr.length, -1);

    if (!hasText) {
        if (rest.length === 0) {
            return false;
        }
    } else if (rest.startsWith(' ') && rest.length > 1 && rest[1] !== ' ' && rest[1] !== '\t') {
        return false;
    }

    let nextSource: string;
    if (!hasText) {
        nextSource = `[${urlStr}]`;
    } else {
        const textNode = extLink.lastChild;
        if (textNode === undefined || textNode.type === 'text') {
            return false;
        }
        const trimmed = textNode.toString().replace(/^[ \t]+/u, '');
        nextSource = trimmed === '' ? `[${urlStr}]` : `[${urlStr} ${trimmed}]`;
    }

    if (raw === nextSource) {
        return false;
    }

    const parsed = Parser.parse(nextSource, false, undefined, config);
    const replacement = parsed.firstChild;
    if (parsed.childNodes.length !== 1 || replacement?.type !== 'ext-link') {
        return false;
    }

    extLink.safeReplaceWith(replacement);
    return true;
};

/**
 * 规范化外部链接 `[url text]` 中网址与显示文本之间的空白。
 *
 * **安全边界（`safe`）**：
 * - 将 URL 与显示文本之间的多个空白（含制表符 `\t`）折叠为单个 ASCII 空格；
 * - 移除无显示文本的外部链接（如 `[https://example.com   ]`）中的尾随空白；
 * - 跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 及 HTML 注释内部。
 */
export const extlinkSpace = defineRule({
    meta: {
        id: RULE_ID,
        category: 'style',
        safety: 'safe',
        phase: 'ast-format',
        defaultEnabled: true,
    },
    run({ root }): boolean {
        const config = readNodeConfig(root);
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (token.type === 'ext-link') {
                if (normalizeExtLink(token, config)) {
                    changed = true;
                }
                return false;
            }
            return true;
        });

        return changed;
    },
});
