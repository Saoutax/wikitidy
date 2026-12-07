import type { Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { walkTokens } from '../../utils/ast.js';

const RULE_ID = 'lint/misplaced-self-closing-tag';

/**
 * 仅针对常见且必须成对闭合的 HTML 行内格式标签生效：
 * - 天然排除 `br`、`hr`、`wbr` 等合法自闭合空元素；
 * - 排除 `div`、`span`、`p`、`td`、`tr` 等常被误用作空占位符或跨行布局的容器标签。
 */
const INLINE_FORMAT_TAGS = new Set([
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

/** 遇到这些受保护节点或注释时跳过其内部扫描，避免误触原文。 */
const PROTECTED_NODE_TYPES = new Set(['ext', 'comment', 'noinclude', 'include', 'onlyinclude']);

/** `Token.childNodes` 中的单个子节点类型（`Token | AstText`）。 */
type AstNode = Token['childNodes'][number];

const hasLineBreak = (node: AstNode): boolean =>
    node.type === 'text' ? node.data.includes('\n') : node.toString().includes('\n');

const hasSameLineClosingLater = (
    children: readonly AstNode[],
    startIndex: number,
    tagName: string,
): boolean => {
    for (let i = startIndex + 1; i < children.length; i++) {
        const sibling = children[i];
        if (sibling === undefined || hasLineBreak(sibling)) {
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

const fixContainer = (container: Token): boolean => {
    const children = container.childNodes;
    const openCounts = new Map<string, number>();
    let changed = false;

    for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child === undefined) {
            continue;
        }
        if (hasLineBreak(child)) {
            openCounts.clear();
            continue;
        }
        if (child.type === 'text' || !child.is('html')) {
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
            if (count > 0) {
                openCounts.set(tagName, count - 1);
            }
            continue;
        }

        // 仅在无属性、同一行前面恰好有 1 个未闭合同名开始标签，且后续同行无合法闭合标签时修正。
        if (
            !child.closing &&
            child.selfClosing &&
            child.firstChild.childNodes.length === 0 &&
            openCounts.get(tagName) === 1 &&
            !hasSameLineClosingLater(children, i, tagName)
        ) {
            child.selfClosing = false;
            child.closing = true;
            openCounts.set(tagName, 0);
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
 *   改写为 `</small>` 会改变后续内容的渲染样式，因此本规则标记为 `unsafe` 且默认关闭。
 * - 仅处理无属性的常见行内格式标签，不跨换行符、不跨 AST 容器节点配对，遇到嵌套或后续存在 `</tag>` 的歧义情况时跳过。
 * - 启发式边界：配对检测只查看同层级的直接后续兄弟节点；真正的闭合标签若嵌在
 *   同一行的兄弟 token 内部（如模板/解析器函数返回值）将无法被识别，此时该
 *   自闭合写法会被保守地改写为闭合标签（已属 `unsafe` 范畴）。
 */
export const misplacedSelfClosingTag = defineRule({
    meta: {
        id: RULE_ID,
        category: 'lint',
        safety: 'unsafe',
        phase: 'ast-fix',
        defaultEnabled: false,
    },
    run({ root }): boolean {
        let changed = false;

        walkTokens(root, (token) => {
            if (PROTECTED_NODE_TYPES.has(token.type)) {
                return false;
            }
            if (token.childNodes.length > 0 && fixContainer(token)) {
                changed = true;
            }
            return true;
        });

        return changed;
    },
});
