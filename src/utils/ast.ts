import Parser, { type AST, type Config } from 'wikiparser-node';
import type { Token } from '../core/types.js';

/** `Token.childNodes` 中的单个子节点类型（`Token | AstText`）。 */
export type AstChild = Token['childNodes'][number];

/** `Token.childNodes` 中的纯文本节点类型（`AstText`）。 */
export type AstText = Extract<AstChild, { readonly type: 'text' }>;

interface ConfigBearer {
    getAttribute?(key: 'config'): Config | undefined;
}

/** 优先读取当前节点绑定的解析配置，缺失时回退至全局 `Parser.getConfig()`。 */
export const readNodeConfig = (token: Token): Config =>
    (token as ConfigBearer).getAttribute?.('config') ?? Parser.getConfig();

/** MediaWiki 模板命名空间 ID。 */
export const TEMPLATE_NS = 10;

/** 嵌入控制标签节点类型。 */
export const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set([
    'include',
    'noinclude',
    'onlyinclude',
]);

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
 * 涵盖 `<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>` 与 `<math>`；
 * 不包含 `<ref>`、`<gallery>`、`<charinsert>` 等允许常规整理的扩展标签。
 */
export const PROTECTED_EXT_TAGS: ReadonlySet<string> = new Set([
    'nowiki',
    'pre',
    'syntaxhighlight',
    'poem',
    'math',
]);

/** 恒以非换行语法分隔符结尾的节点类型，无需序列化子树即可判定不以 `\n` 结尾。 */
const NON_NEWLINE_TERMINATED_TYPES: ReadonlySet<string> = new Set([
    'template',
    'magic-word',
    'arg',
    'link',
    'category',
    'file',
    'ext-link',
    'free-ext-link',
    'magic-link',
    'html',
    'converter',
    'hr',
    'double-underscore',
    'quote',
    'list',
    'dd',
]);

/** 判断字符串是否仅包含 ASCII 水平空白（空格与制表符）。 */
export const isHorizontalWhitespaceOnly = (text: string): boolean => /^[ \t]*$/u.test(text);

/** 判断字符串是否仅包含 ASCII 水平空白与换行符。 */
export const isAsciiWhitespaceOnly = (text: string): boolean => /^[ \t\n]*$/u.test(text);

/** 统计字符串末尾连续换行符个数。 */
export const countTrailingNewlines = (text: string): number => {
    let count = 0;
    for (let i = text.length - 1; i >= 0 && text[i] === '\n'; i--) {
        count++;
    }
    return count;
};

/** 判断节点是否为应跳过内部内容改写的受保护节点（HTML 注释或 `PROTECTED_EXT_TAGS` 中的扩展标签）。 */
export const isProtectedContentNode = (token: Token): boolean =>
    token.type === 'comment' ||
    (token.is('ext') && PROTECTED_EXT_TAGS.has((token.name ?? '').toLowerCase()));

/**
 * 判断 HTML 标签的 `AttributesToken` 是否不包含任何属性、注释或模板等非空白内容。
 *
 * 在 `wikiparser-node` 中，标签名后的空白与注释均包裹在 `html-attr-dirty` 子节点内；
 * 仅当所有子节点均为 `html-attr-dirty` 且其内部只含纯空白文本节点时，才视为无属性。
 */
export const isWhitespaceOnlyHtmlAttrs = (attrs: Token): boolean =>
    attrs.childNodes.every(
        child =>
            child.type === 'html-attr-dirty' &&
            child.childNodes.every(node => node.type === 'text' && /^\s*$/u.test(node.data)),
    );

/**
 * 判断 AST 节点序列化后是否以 `\n` 结尾。
 *
 * 对已知恒以非换行闭合标记结束的重型节点走 O(1) 快速路径，避免序列化整棵子树。
 */
export const nodeEndsWithNewline = (node: AstChild): boolean => {
    if (node.type === 'text') {
        return node.data.endsWith('\n');
    }
    if (NON_NEWLINE_TERMINATED_TYPES.has(node.type)) {
        return false;
    }
    if (node.is('heading')) {
        const last = node.lastChild.lastChild;
        return last !== undefined && nodeEndsWithNewline(last);
    }
    if (node.is('table') || node.is('comment')) {
        return node.closed ? false : node.toString().endsWith('\n');
    }
    if (node.is('ext')) {
        return node.closed || node.selfClosing ? false : node.toString().endsWith('\n');
    }
    return node.toString().endsWith('\n');
};

/**
 * 判断 AST 节点序列化后是否包含换行符 `\n`。
 *
 * 通过迭代检查子孙文本节点短路返回，避免对多行大容器重复执行整子树 `toString()`。
 */
export const nodeContainsNewline = (node: AstChild): boolean => {
    if (node.type === 'text') {
        return node.data.includes('\n');
    }
    const stack: AstChild[] = [node];
    for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
        if (current.type === 'text') {
            if (current.data.includes('\n')) {
                return true;
            }
            continue;
        }
        const { childNodes } = current;
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            if (child !== undefined) {
                stack.push(child);
            }
        }
    }
    return false;
};

/** 安全清空 `container` 的全部子节点，再按序追加 `parts` 并合并相邻文本节点。 */
export const replaceChildrenInPlace = (
    container: Token,
    parts: ReadonlyArray<Token | string>,
): void => {
    container.replaceChildren(...parts);
    container.normalize();
};

/**
 * 深度优先查找 `root` 下是否存在满足 `predicate` 的非文本节点，命中即刻短路终止遍历。
 *
 * 默认仅检查子孙节点（不含 `root` 本身）；将 `includeRoot` 设为 `true` 时同时检查 `root`。
 */
export const someToken = (
    root: Token,
    predicate: (token: Token) => boolean,
    includeRoot = false,
): boolean => {
    const stack: Token[] = [root];

    for (let token = stack.pop(); token !== undefined; token = stack.pop()) {
        if ((includeRoot || token !== root) && predicate(token)) {
            return true;
        }
        const { childNodes } = token;
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            if (child !== undefined && child.type !== 'text') {
                stack.push(child);
            }
        }
    }
    return false;
};

/**
 * 按文档顺序深度优先遍历 AST 中的非文本节点。
 *
 * 若 `visit` 返回 `false`，则跳过当前节点的子树遍历。
 * 子节点在 `visit` 返回后才快照入栈，向已处理位置回插的节点不会被本次遍历访问。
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

/** 按文档顺序遍历节点及其相对根节点的 UTF-16 区间。返回 false 时跳过子树。 */
export const walkNodeRanges = (
    root: Token,
    visit: (node: AstChild, start: number, end: number) => boolean | void,
): void => {
    const jsonRoot = root.json();
    const [baseOffset] = jsonRoot.range;
    const stack: Array<readonly [AstChild, AST]> = [[root, jsonRoot]];

    for (let pair = stack.pop(); pair !== undefined; pair = stack.pop()) {
        const [node, jsonNode] = pair;
        const [start, end] = jsonNode.range;
        if (visit(node, start - baseOffset, end - baseOffset) === false || node.type === 'text') {
            continue;
        }
        const { childNodes } = node;
        const jsonChildren = jsonNode.childNodes ?? [];
        for (let i = childNodes.length - 1; i >= 0; i--) {
            const child = childNodes[i];
            const jsonChild = jsonChildren[i];
            if (child !== undefined && jsonChild !== undefined) {
                stack.push([child, jsonChild]);
            }
        }
    }
};

/**
 * 收集 `root` 下全部受保护内容区间（按起始偏移升序、互不重叠的半开区间 `[start, end)`）：
 * - `PROTECTED_EXT_TAGS` 扩展标签的内容体（`ext-inner`），不覆盖标签自身属性（`ext-attrs`）；
 * - HTML 注释节点（`comment`）整体。
 *
 * 借助 `root.json()` 提供的偏移收集区间。
 */
export const collectProtectedContentSpans = (root: Token): Array<readonly [number, number]> => {
    if (!someToken(root, isProtectedContentNode)) {
        return [];
    }

    const spans: Array<readonly [number, number]> = [];
    walkNodeRanges(root, (node, start, end) => {
        if (node === root || node.type === 'text') {
            return true;
        }
        const parent = node.parentNode;
        if (
            parent !== undefined &&
            parent !== root &&
            parent.is('ext') &&
            isProtectedContentNode(parent)
        ) {
            if (node.type === 'ext-inner') {
                spans.push([start, end]);
            }
            return false;
        }
        if (node.type === 'comment') {
            spans.push([start, end]);
            return false;
        }
        return true;
    });

    return spans;
};

/** 判断 `root` 中给定字符偏移 `index` 所在的节点及其祖先链是否包含指定类型的节点。 */
export const hasAncestorAtIndex = (
    root: Token,
    index: number,
    types: ReadonlySet<string>,
): boolean => {
    const target = root.elementFromIndex(index);
    if (target === undefined) {
        return false;
    }
    return types.has(target.type) || target.getAncestors().some(node => types.has(node.type));
};
