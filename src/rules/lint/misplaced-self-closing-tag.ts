import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import {
    type AstChild,
    collectIncludeControlContent,
    isWhitespaceOnlyHtmlAttrs,
    nodeContainsNewline,
    walkTokens,
} from '../../utils/ast.js';

const RULE_ID = 'lint/misplaced-self-closing-tag';

/**
 * 仅针对常见且必须成对闭合的 HTML 行内格式标签生效：
 * - 天然排除 `br`、`hr`、`wbr` 等合法自闭合空元素；
 * - 排除 `div`、`span`、`p`、`td`、`tr` 等常被误用作空占位符或跨行布局的容器标签。
 */
const INLINE_FORMAT_TAGS: ReadonlySet<string> = new Set([
    'small',
    'big',
    'b',
    'strong',
    'i',
    'em',
    'u',
    's',
    'del',
    'ins',
    'strike',
    'sub',
    'sup',
    'code',
    'kbd',
    'samp',
    'var',
    'tt',
    'cite',
    'dfn',
    'abbr',
    'mark',
    'q',
    'bdi',
    'bdo',
]);

/** 遇到这些受保护节点、注释或嵌入控制标签时跳过其内部扫描。 */
const PROTECTED_NODE_TYPES: ReadonlySet<string> = new Set(['ext', 'comment']);

const hasSameLineClosingLater = (
    children: readonly AstChild[],
    startIndex: number,
    tagName: string,
): boolean => {
    for (let i = startIndex + 1; i < children.length; i++) {
        const sibling = children[i];
        if (sibling === undefined || nodeContainsNewline(sibling)) {
            return false;
        }
        if (
            sibling.type !== 'text' &&
            sibling.is('html') &&
            sibling.name.toLowerCase() === tagName &&
            sibling.closing &&
            !sibling.selfClosing
        ) {
            return true;
        }
    }
    return false;
};

const fixContainer = (container: Token, includeContent: ReadonlySet<Token>): boolean => {
    const children = container.childNodes;
    const openCounts = new Map<string, number>();
    let changed = false;

    for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child === undefined) {
            continue;
        }
        if (child.type !== 'text' && includeContent.has(child)) {
            openCounts.clear();
            continue;
        }
        const isHtml = child.type !== 'text' && child.is('html');
        // 尚无未闭合开始标签时，非 HTML 节点不会改变状态，无需扫描子树换行。
        if (!isHtml) {
            if (openCounts.size > 0 && nodeContainsNewline(child)) {
                openCounts.clear();
            }
            continue;
        }
        if (nodeContainsNewline(child)) {
            openCounts.clear();
            continue;
        }

        const tagName = child.name.toLowerCase();
        if (!INLINE_FORMAT_TAGS.has(tagName)) {
            continue;
        }

        if (!child.closing && !child.selfClosing) {
            openCounts.set(tagName, (openCounts.get(tagName) ?? 0) + 1);
            continue;
        }

        if (child.closing && !child.selfClosing) {
            const count = openCounts.get(tagName) ?? 0;
            if (count <= 1) {
                openCounts.delete(tagName);
            } else {
                openCounts.set(tagName, count - 1);
            }
            continue;
        }

        // 仅在无属性（含仅空白）、同一行前面恰好有 1 个未闭合同名开始标签，且后续同行无合法闭合标签时修正。
        if (
            !child.closing &&
            child.selfClosing &&
            isWhitespaceOnlyHtmlAttrs(child.firstChild) &&
            openCounts.get(tagName) === 1 &&
            !hasSameLineClosingLater(children, i, tagName)
        ) {
            if (child.firstChild.childNodes.length > 0) {
                child.firstChild.replaceChildren();
            }
            child.selfClosing = false;
            child.closing = true;
            openCounts.delete(tagName);
            changed = true;
        }
    }

    return changed;
};

/**
 * 启发式修复同一行内误将行内格式闭合标签写成自闭合标签的笔误（例如 `<small>文本<small/>` -> `<small>文本</small>`）。
 *
 * **安全边界（`unsafe`）**：
 * - 在 MediaWiki（RemexHtml）解析语义中，`<small>文本<small/>后续` 会将 `<small/>` 视为第二个开始标签，
 *   改写为 `</small>` 会改变后续内容的渲染样式，因此本规则标记为 `unsafe` 且默认关闭；
 * - 仅处理无属性的常见行内格式标签，不跨换行符、不跨同层直接子节点边界配对（嵌在模板等兄弟节点内部的闭合标签无法识别），
 *   遇到嵌套或后续同行存在 `</tag>` 时跳过。
 */
export const misplacedSelfClosingTag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'ast-fix',
        // 先于同阶段 `hygiene` 规则执行（如 `hygiene/redundant-heading-bold`），使组合场景单遍收敛。
        order: -20,
        defaultEnabled: false,
    },
    run({ root }): boolean {
        const includeContent = collectIncludeControlContent(root);
        let changed = false;

        walkTokens(root, token => {
            if (PROTECTED_NODE_TYPES.has(token.type) || includeContent.has(token)) {
                return false;
            }
            if (token.childNodes.length > 0 && fixContainer(token, includeContent)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
