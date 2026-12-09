import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';

const RULE_ID = 'hygiene/redundant-link-pipe';

/**
 * 导致 `[[target]]` 与显式 `[[target|text]]` 语义或显示存在风险的敏感字符：
 * 百分号转义 `%` 在渲染标签中会被解码或规范化，竖线 `|` 会破坏链接语法；
 * 锚点 `#` 由 `Title.fragment` 精确识别。
 */
const DISPLAY_SENSITIVE = /[%|]/u;

const isPlainText = (token: Token): boolean =>
    token.childNodes.length > 0 && token.childNodes.every((child) => child.type === 'text');

const isRedundantPipe = (linkToken: Token, target: Token, text: Token): boolean => {
    if (target.childNodes.length !== 1 || text.childNodes.length !== 1) {
        return false;
    }
    if (!isPlainText(target) || !isPlainText(text)) {
        return false;
    }

    const targetRaw = target.text();
    const textRaw = text.text();
    if (targetRaw.length === 0 || textRaw !== textRaw.trim()) {
        return false;
    }
    if (targetRaw.trimStart().startsWith(':') || textRaw.startsWith(':')) {
        return false;
    }
    if (DISPLAY_SENSITIVE.test(targetRaw) || DISPLAY_SENSITIVE.test(textRaw)) {
        return false;
    }

    const targetTitle = linkToken.normalizeTitle(targetRaw, 0, { temporary: true, decode: true });
    const textTitle = linkToken.normalizeTitle(textRaw, 0, { temporary: true, decode: true });
    if (!targetTitle.valid || !textTitle.valid) {
        return false;
    }
    if (targetTitle.fragment !== undefined || textTitle.fragment !== undefined) {
        return false;
    }

    return (
        targetTitle.ns === textTitle.ns &&
        targetTitle.interwiki === textTitle.interwiki &&
        targetTitle.title === textTitle.title
    );
};

/**
 * 清理与目标等价且不改变最终显示结果的冗余内部链接管道符。
 *
 * **安全边界（`safe`）**：
 * - 先通过 `Token.normalizeTitle` 基于当前站点配置（含 `capitalLinks` 等）校验并比对目标与显示文本的规范化标题；
 *   当两者指向同一标题且不含 `%`、`|`、`#`、前导冒号或非纯文本节点时，将目标同步为显示文本并移除管道符
 *   （例如 `[[ Foo |Foo]]` -> `[[Foo]]`、`[[a_b|a b]]` -> `[[a b]]`、`[[foo|Foo]]` -> `[[Foo]]`）；
 * - 仅处理 AST 中的 `link` 节点；分类、文件等特殊命名空间依赖调用方在 `Parser.config` 中
 *   正确配置对应站点别名后才会由解析器识别为 `category` / `file` 节点并自动跳过；
 * - 跳过 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>` 及 HTML 注释内部。
 */
export const redundantLinkPipe = defineRule({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'safe',
        phase: 'ast-fix',
        defaultEnabled: true,
    },
    run({ root }): boolean {
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (token.is('link')) {
                const [target, text] = token.childNodes;
                if (
                    target !== undefined &&
                    text !== undefined &&
                    isRedundantPipe(token, target, text)
                ) {
                    const textRaw = text.text();
                    const firstTargetChild = target.firstChild;
                    if (target.text() !== textRaw && firstTargetChild?.type === 'text') {
                        firstTargetChild.replaceData(textRaw);
                    }
                    text.remove();
                    changed = true;
                    return false;
                }
            }
            return true;
        });

        return changed;
    },
});
