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
