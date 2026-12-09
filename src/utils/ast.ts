import type { AST } from 'wikiparser-node';
import type { Token } from '../core/types.js';

/** 内部文本与格式不应被通用空白/列表规则改写的受保护或非普通文本容器节点类型。 */
export const PROTECTED_CONTAINER_TYPES: ReadonlySet<string> = new Set([
    'ext',
    'comment',
    'template',
    'magic-word',
    'arg',
    'table-attrs',
    'ext-attrs',
    'html-attrs',
    'translate-attr',
]);

/**
 * 文档契约承诺不改写其内部内容的受保护扩展标签名（小写）。
 *
 * 涵盖原文展示标签（`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<math>`）及保留排版与原文的 `<poem>`；
 * 不包含 `<ref>`、`<gallery>`、`<charinsert>` 等允许在内部执行常规整理的扩展标签。
 */
export const PROTECTED_EXT_TAGS: ReadonlySet<string> = new Set([
    'nowiki',
    'pre',
    'syntaxhighlight',
    'poem',
    'math',
]);

/**
 * 判断节点是否为应跳过内部内容改写的受保护节点（HTML 注释或 `PROTECTED_EXT_TAGS` 中的扩展标签）。
 */
export const isProtectedContentNode = (token: Token): boolean =>
    token.type === 'comment' ||
    (token.is('ext') && PROTECTED_EXT_TAGS.has((token.name ?? '').toLowerCase()));

/**
 * 按文档顺序深度优先遍历 AST 中的非文本节点。
 *
 * 若 `visit` 返回 `false`，则跳过当前节点的子树遍历。
 *
 * 修改时序约定：子节点在 `visit` 访问完当前节点后才快照入栈，因此
 * 向“已经处理完毕的位置”回插的新子节点不会被本次遍历访问；
 * 规则若依赖此类插入后的后续访问，需自行处理遍历时序。
 */
export const walkTokens = (root: Token, visit: (token: Token) => boolean | void): void => {
    const stack: Token[] = [root];

    for (let token = stack.pop(); token !== undefined; token = stack.pop()) {
        if (visit(token) === false) {
            continue;
        }
        const { childNodes } = token;
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            if (child !== undefined && child.type !== 'text') {
                stack.push(child);
            }
        }
    }
};

/**
 * 收集 `root` 下全部受保护内容区间（半开区间 `[start, end)`，相对 `root` 的 UTF-16 偏移）：
 * - `PROTECTED_EXT_TAGS` 扩展标签的内容体（`ext-inner`），不覆盖标签自身属性（`ext-attrs`）；
 * - HTML 注释节点（`comment`）整体。
 *
 * 借助公开 API `root.json()` 单遍同步遍历，避免逐节点调用 `getAbsoluteIndex()` 引发二次方退化。
 */
export const collectProtectedContentSpans = (root: Token): Array<readonly [number, number]> => {
    let hasProtected = false;
    walkTokens(root, (token) => {
        if (token !== root && isProtectedContentNode(token)) {
            hasProtected = true;
            return false;
        }
        return !hasProtected;
    });
    if (!hasProtected) {
        return [];
    }

    const jsonRoot = root.json();
    const [baseOffset] = jsonRoot.range;
    const spans: Array<readonly [number, number]> = [];
    const stack: Array<readonly [Token, AST]> = [[root, jsonRoot]];

    for (let pair = stack.pop(); pair !== undefined; pair = stack.pop()) {
        const [token, jsonNode] = pair;
        const { childNodes } = token;
        const jsonChildren = jsonNode.childNodes ?? [];

        if (token !== root && token.type === 'comment') {
            spans.push([jsonNode.range[0] - baseOffset, jsonNode.range[1] - baseOffset]);
            continue;
        }

        if (
            token !== root &&
            token.is('ext') &&
            PROTECTED_EXT_TAGS.has((token.name ?? '').toLowerCase())
        ) {
            for (let i = 0; i < childNodes.length; i++) {
                const child = childNodes[i];
                const jsonChild = jsonChildren[i];
                if (child !== undefined && jsonChild !== undefined && child.type === 'ext-inner') {
                    spans.push([jsonChild.range[0] - baseOffset, jsonChild.range[1] - baseOffset]);
                }
            }
            continue;
        }

        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            const jsonChild = jsonChildren[i];
            if (child !== undefined && jsonChild !== undefined && child.type !== 'text') {
                stack.push([child, jsonChild]);
            }
        }
    }

    return spans;
};

/**
 * 判断 `root` 中给定字符偏移 `index` 所在的节点及其祖先链是否包含指定类型的节点。
 */
export const hasAncestorAtIndex = (
    root: Token,
    index: number,
    types: ReadonlySet<string>,
): boolean => {
    const target = root.elementFromIndex(index);
    if (target === undefined) {
        return false;
    }
    return types.has(target.type) || target.getAncestors().some((node) => types.has(node.type));
};
