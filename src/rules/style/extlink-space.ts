import Parser, { type Config, type ExtLinkToken } from 'wikiparser-node';
import { defineRule } from '../../core/define-rule.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'style/extlink-space';
const LEADING_LABEL_SPACE = /^[ \t]+/u;

const normalizeExtLink = (
    extLink: ExtLinkToken,
    getParserConfig: () => Config | undefined,
): boolean => {
    const [urlNode, textNode] = extLink.childNodes;
    const raw = extLink.toString();
    const urlStr = urlNode.toString();
    const rest = raw.slice(1 + urlStr.length, -1);

    if (textNode === undefined) {
        if (rest.length === 0) {
            return false;
        }
    } else if (rest.startsWith(' ') && rest.length > 1 && rest[1] !== ' ' && rest[1] !== '\t') {
        return false;
    }

    let nextSource: string;
    if (textNode === undefined) {
        nextSource = `[${urlStr}]`;
    } else {
        const label = textNode.toString();
        // 制表符可以是标签本身。移除此类标签会使链接进入自动编号序列。
        if (
            LEADING_LABEL_SPACE.test(label) &&
            !textNode.childNodes.some(child => child.type === 'text' && /[^ \t]/u.test(child.data))
        ) {
            return false;
        }
        nextSource = `[${urlStr} ${label.replace(LEADING_LABEL_SPACE, '')}]`;
    }

    if (raw === nextSource) {
        return false;
    }

    const config = getParserConfig();
    if (config === undefined) {
        return false;
    }
    const parsed = Parser.parse(nextSource, false, undefined, config);
    const replacement = parsed.firstChild;
    if (
        parsed.childNodes.length !== 1 ||
        !replacement?.is('ext-link') ||
        replacement.firstChild.toString() !== urlStr ||
        replacement.childNodes.length !== extLink.childNodes.length
    ) {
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
 * - 若移除标签内的前导空白后无法确定仍有显示文本，则保留原文，避免改变自动编号；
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
    run({ root, getParserConfig }): boolean {
        let changed = false;

        walkTokens(root, token => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('ext-link')) {
                if (token !== root && normalizeExtLink(token, getParserConfig)) {
                    changed = true;
                }
                return false;
            }
            return true;
        });

        return changed;
    },
});
