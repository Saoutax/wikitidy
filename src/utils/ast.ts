import type { AST, AstNodes, Config, TokenTypes } from 'wikiparser-node';
import type { Token } from '../core/types.js';

/** `Token.childNodes` 中的单个子节点类型（`Token | AstText`）。 */
export type AstChild = AstNodes;

export type { AstText } from 'wikiparser-node';

interface ConfigBearer {
    getAttribute(key: 'config'): Config;
}

/** 读取解析时绑定到节点、但未在上游公开类型中声明的站点配置。 */
export const readNodeConfig = (token: Token): Config =>
    (token as Token & ConfigBearer).getAttribute('config');

/** MediaWiki 模板命名空间 ID。 */
export const TEMPLATE_NS = 10;

/** 嵌入控制标签节点类型。 */
export const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set([
    'include',
    'noinclude',
    'onlyinclude',
] satisfies readonly TokenTypes[]);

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
] satisfies readonly TokenTypes[]);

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
] satisfies readonly TokenTypes[]);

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

/** 普通 HTML 开始标签与内容不构成子树，无法按扩展标签的方式隔离受保护内容。 */
export const hasProtectedHtmlFallback = (root: Token): boolean => {
    const document = root.getRootNode();
    const { ext, html } = readNodeConfig(document);
    for (const name of PROTECTED_EXT_TAGS) {
        if (
            !ext.includes(name) &&
            (html[0].includes(name) || html[1].includes(name)) &&
            someToken(
                document,
                token => token.is('html') && token.name === name && !token.closing,
                true,
            )
        ) {
            return true;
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

/** 收集嵌入控制节点及其内容，包括解析为独立起止节点的标签之间的兄弟节点。 */
export const collectIncludeControlContent = (root: Token): ReadonlySet<Token> => {
    const blocked = new Set<Token>();
    const opened = new Map<string, number>();
    walkTokens(root.getRootNode(), token => {
        if (token.type === 'noinclude') {
            const raw = token.toString();
            const match = /^<(\/?)(noinclude|includeonly|onlyinclude)(?=[\s/>])[^>]*>$/iu.exec(raw);
            const name = match?.[2]?.toLowerCase();
            if (name !== undefined && !raw.endsWith('/>')) {
                const depth = opened.get(name) ?? 0;
                if (match?.[1] === '/') {
                    if (depth <= 1) {
                        opened.delete(name);
                    } else {
                        opened.set(name, depth - 1);
                    }
                } else {
                    opened.set(name, depth + 1);
                }
            }
        }
        if (
            INCLUDE_CONTROL_TYPES.has(token.type) ||
            opened.size > 0 ||
            (token.parentNode !== undefined && blocked.has(token.parentNode))
        ) {
            blocked.add(token);
        }
        return !isProtectedContentNode(token);
    });
    return blocked;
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

/**
 * 创建基于单次 `root.json()` 快照的偏移定位器，等价于 `root.elementFromIndex(index)`，
 * 但在同一只读 AST 上批量查询时将复杂度由 O(M * N) 降至 O(N + M * log N)。
 *
 * `root.json()` 延迟到首次查询时才构建；仅适用于未被原地修改的只读 AST（如 `lint-fix` 阶段）。
 */
export const createElementIndexLocator = (root: Token): ((index: number) => Token | undefined) => {
    let jsonRoot: AST | undefined;

    return (rawIndex: number): Token | undefined => {
        jsonRoot ??= root.json();
        const [baseOffset, rootEnd] = jsonRoot.range;
        const length = rootEnd - baseOffset;
        if (Math.abs(rawIndex) > length) {
            return undefined;
        }
        const target = baseOffset + (rawIndex < 0 ? rawIndex + length : rawIndex);

        let current: AstChild = root;
        let jsonCurrent: AST = jsonRoot;

        while (current.type !== 'text') {
            const childNodes: readonly AstChild[] = current.childNodes;
            const jsonChildren = jsonCurrent.childNodes;
            if (jsonChildren === undefined || jsonChildren.length === 0) {
                break;
            }

            // 二分查找首个 range[1] >= target 的子节点。
            let lo = 0;
            let hi = jsonChildren.length;
            while (lo < hi) {
                const mid = (lo + hi) >>> 1;
                const midNode = jsonChildren[mid];
                if (midNode !== undefined && midNode.range[1] < target) {
                    lo = mid + 1;
                } else {
                    hi = mid;
                }
            }

            let descended = false;
            for (let i = lo; i < childNodes.length && i < jsonChildren.length; i++) {
                const jsonChild = jsonChildren[i];
                const child: AstChild | undefined = childNodes[i];
                if (jsonChild === undefined || child === undefined) {
                    break;
                }
                const [childStart, childEnd] = jsonChild.range;
                if (childStart > target) {
                    break;
                }
                if (childEnd > target) {
                    current = child;
                    jsonCurrent = jsonChild;
                    descended = true;
                    break;
                }
                if (childEnd === target && childEnd > childStart) {
                    const nextSibling = child.nextSibling;
                    if (
                        nextSibling === undefined ||
                        nextSibling.type === 'text' ||
                        (child.type !== 'text' &&
                            (child.toString().trim() !== '' ||
                                nextSibling.toString().trim() === ''))
                    ) {
                        current = child;
                        jsonCurrent = jsonChild;
                        descended = true;
                        break;
                    }
                }
            }

            if (!descended) {
                break;
            }
        }

        return current.type === 'text' ? current.parentNode : current;
    };
};

/** 创建基于 `createElementIndexLocator` 的祖先类型检查器，避免多次重复全树偏移扫描。 */
export const createAncestorAtIndexChecker = (
    root: Token,
    types: ReadonlySet<string>,
): ((index: number) => boolean) => {
    const locate = createElementIndexLocator(root);
    return (index: number): boolean => {
        const target = locate(index);
        if (target === undefined) {
            return false;
        }
        return types.has(target.type) || target.getAncestors().some(node => types.has(node.type));
    };
};
