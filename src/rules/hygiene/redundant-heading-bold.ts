import { defineRule } from '../../core/define-rule.js';
import type { Token } from '../../core/types.js';
import { isProtectedContentNode, walkTokens } from '../../utils/ast.js';

type ChildNode = Token['childNodes'][number];

const RULE_ID = 'hygiene/redundant-heading-bold';

/** 视为冗余加粗的 HTML 标签名（`wikiparser-node` 中已归一化为小写）。 */
const BOLD_HTML_TAGS: ReadonlySet<string> = new Set(['b', 'strong']);

/** 不可跨越的嵌入控制节点类型，避免破坏嵌入模式下的开闭配对。 */
const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set(['include', 'noinclude', 'onlyinclude']);

/**
 * 含全局转换表副作用、隐藏或非当前位置常规渲染的语言转换器有效标志：
 * 出现任一标志时跳过该转换器，避免改动全文规则或隐藏定义。
 */
const NON_INLINE_CONVERTER_FLAGS: ReadonlySet<string> = new Set([
    '+',
    '-',
    'A',
    'H',
    'T',
    'D',
    'N',
]);

type NodeAction = 'delete' | 'downgrade';

interface BoldPair {
    readonly openIndex: number;
    readonly closeIndex: number;
    readonly openAction: NodeAction;
    readonly closeAction: NodeAction;
}

interface Segment {
    readonly index: number;
    readonly text: string;
    readonly downgraded: boolean;
}

/**
 * 判断 HTML 开始/闭合标签是否完全不含属性（仅允许纯空白，不含属性、注释或脏内容）。
 */
const isEmptyHtmlAttrs = (tag: Token): boolean => {
    const attrs = tag.firstChild;
    if (attrs === undefined || !attrs.is('html-attrs')) {
        return false;
    }
    return attrs.toString().trim() === '' && attrs.getAttrNames().size === 0;
};

/**
 * 判断语言转换器是否仅在当前标题位置做常规文本展示且无全局副作用。
 */
const isVisibleInlineConverter = (converter: Token): boolean => {
    if (!converter.is('converter')) {
        return false;
    }
    const effectiveFlags = converter.getEffectiveFlags();
    if (effectiveFlags.size === 0) {
        return false;
    }
    for (const flag of effectiveFlags) {
        if (NON_INLINE_CONVERTER_FLAGS.has(flag)) {
            return false;
        }
    }
    return true;
};

/**
 * 递归收集章节标题内所有允许清理冗余加粗的直接渲染容器：
 * - `heading-title` 自身；
 * - 嵌套内部链接显示文本（`link-text`）与外部链接显示文本（`ext-link-text`）；
 * - 无全局副作用的可见语言转换器输出段（`converter-rule-to`）。
 *
 * 自动跳过所有扩展标签（含 `<ref>`、`<nowiki>`、`<pre>` 等）、HTML 注释、
 * 模板/魔术字/参数以及其他非标题直接展示节点。
 */
const collectEditableContainers = (container: Token, result: Token[]): void => {
    result.push(container);

    for (const child of container.childNodes) {
        if (child.type === 'text' || isProtectedContentNode(child)) {
            continue;
        }
        if (child.is('link')) {
            for (const part of child.childNodes) {
                if (part.type === 'link-text') {
                    collectEditableContainers(part, result);
                }
            }
            continue;
        }
        if (child.is('ext-link')) {
            for (const part of child.childNodes) {
                if (part.type === 'ext-link-text') {
                    collectEditableContainers(part, result);
                }
            }
            continue;
        }
        if (child.is('converter') && isVisibleInlineConverter(child)) {
            for (const ruleNode of child.childNodes) {
                if (!ruleNode.is('converter-rule')) {
                    continue;
                }
                for (const part of ruleNode.childNodes) {
                    if (part.type === 'converter-rule-to') {
                        collectEditableContainers(part, result);
                    }
                }
            }
        }
    }
};

/**
 * 检查 `[openIndex, closeIndex]` 区间内是否存在嵌入控制节点。
 */
const hasIncludeControlBetween = (
    children: readonly ChildNode[],
    openIndex: number,
    closeIndex: number,
): boolean => {
    for (let i = openIndex + 1; i < closeIndex; i++) {
        const node = children[i];
        if (node !== undefined && INCLUDE_CONTROL_TYPES.has(node.type)) {
            return true;
        }
    }
    return false;
};

/**
 * 在单个容器的直接子节点中收集全部成对闭合的冗余加粗候选。
 */
const collectBoldPairs = (container: Token): BoldPair[] => {
    const { childNodes } = container;
    const pairs: BoldPair[] = [];

    for (let i = 0; i < childNodes.length; i++) {
        const node = childNodes[i];
        if (node === undefined || node.type === 'text') {
            continue;
        }

        if (
            node.is('html') &&
            BOLD_HTML_TAGS.has(node.name) &&
            !node.closing &&
            !node.selfClosing &&
            isEmptyHtmlAttrs(node)
        ) {
            const close = node.findMatchingTag();
            if (
                close === undefined ||
                close.parentNode !== container ||
                !close.closing ||
                close.selfClosing ||
                !isEmptyHtmlAttrs(close)
            ) {
                continue;
            }
            const closeIndex = childNodes.indexOf(close);
            if (closeIndex <= i || hasIncludeControlBetween(childNodes, i, closeIndex)) {
                continue;
            }
            pairs.push({
                openIndex: i,
                closeIndex,
                openAction: 'delete',
                closeAction: 'delete',
            });
            continue;
        }

        if (
            node.is('quote') &&
            node.closing.bold === false &&
            (node.innerText === "'''" || node.innerText === "'''''")
        ) {
            const close = node.findMatchingQuote('bold');
            if (
                close === undefined ||
                close.parentNode !== container ||
                close.closing.bold !== true ||
                (close.innerText !== "'''" && close.innerText !== "'''''")
            ) {
                continue;
            }
            const closeIndex = childNodes.indexOf(close);
            if (closeIndex <= i || hasIncludeControlBetween(childNodes, i, closeIndex)) {
                continue;
            }
            pairs.push({
                openIndex: i,
                closeIndex,
                openAction: node.innerText === "'''''" ? 'downgrade' : 'delete',
                closeAction: close.innerText === "'''''" ? 'downgrade' : 'delete',
            });
        }
    }

    return pairs;
};

/**
 * 检查移除中间节点后，原本被隔离的 `left` 与 `right` 直接拼接是否可能触发新的行内 wikitext 语法。
 */
const hasHazardousJoin = (left: string, right: string, containerType: string): boolean => {
    if (left.length === 0 || right.length === 0) {
        return false;
    }
    const last = left.at(-1);
    const [first] = right;
    if (last === "'" && first === "'") {
        return true;
    }
    if (
        (last === '[' && first === '[') ||
        (last === ']' && first === ']') ||
        (last === '{' && first === '{') ||
        (last === '}' && first === '}') ||
        (last === '-' && first === '{') ||
        (last === '}' && first === '-') ||
        (last === '~' && first === '~') ||
        (last === '_' && first === '_')
    ) {
        return true;
    }
    if (last === '<' && first !== undefined && /^[A-Za-z/!?]/u.test(first)) {
        return true;
    }
    if (
        (/[A-Za-z]$/u.test(left) && right.startsWith('://')) ||
        (last === ':' && right.startsWith('//')) ||
        (left.endsWith(':/') && first === '/')
    ) {
        return true;
    }
    if (containerType === 'converter-rule-to' && last === '=' && first === '>') {
        return true;
    }
    return false;
};

/**
 * 验证候选操作集合在当前容器内应用后，是否满足防粘连与容器非空约束。
 */
const isCandidateActionsSafe = (
    container: Token,
    actions: ReadonlyMap<number, NodeAction>,
): boolean => {
    const { childNodes } = container;
    const segments: Segment[] = [];

    for (let i = 0; i < childNodes.length; i++) {
        const node = childNodes[i];
        if (node === undefined) {
            continue;
        }
        const action = actions.get(i);
        if (action === 'delete') {
            continue;
        }
        if (action === 'downgrade') {
            segments.push({ index: i, text: "''", downgraded: true });
            continue;
        }
        const text = node.toString();
        if (text.length > 0) {
            segments.push({ index: i, text, downgraded: false });
        }
    }

    let preview = '';
    for (let i = 0; i < segments.length; i++) {
        const current = segments[i];
        if (current === undefined) {
            continue;
        }
        preview += current.text;
        const prev = segments[i - 1];
        if (prev === undefined) {
            continue;
        }
        if (prev.downgraded || current.downgraded) {
            if (prev.text.endsWith("'") && current.text.startsWith("'")) {
                return false;
            }
        }
        if (
            current.index > prev.index + 1 &&
            hasHazardousJoin(prev.text, current.text, container.type)
        ) {
            return false;
        }
    }

    return preview.trim().length > 0;
};

/**
 * 若移除加粗后 `heading-title` 的首尾紧邻外侧标题等号（`=`），
 * 补回单个 ASCII 空格防止改变标题层级，并保证与 `style/heading-space` 任意模式单遍幂等。
 */
const guardHeadingEqualsBoundary = (title: Token): void => {
    const text = title.toString();
    if (text.startsWith('=')) {
        title.insertAt(' ', 0);
    }
    if (text.endsWith('=')) {
        title.insertAt(' ', title.childNodes.length);
    }
};

/**
 * 清理单个容器内所有通过安全校验的成对冗余加粗标记。
 */
const cleanContainer = (container: Token): boolean => {
    const pairs = collectBoldPairs(container);
    if (pairs.length === 0) {
        return false;
    }

    const accepted = new Map<number, NodeAction>();
    for (const pair of pairs) {
        if (accepted.has(pair.openIndex) || accepted.has(pair.closeIndex)) {
            continue;
        }
        const candidate = new Map(accepted);
        candidate.set(pair.openIndex, pair.openAction);
        candidate.set(pair.closeIndex, pair.closeAction);
        if (isCandidateActionsSafe(container, candidate)) {
            accepted.set(pair.openIndex, pair.openAction);
            accepted.set(pair.closeIndex, pair.closeAction);
        }
    }

    if (accepted.size === 0) {
        return false;
    }

    // 快照待修改节点引用，避免删除过程中下标偏移。
    const mutations: Array<readonly [ChildNode, NodeAction]> = [];
    for (const [index, action] of accepted) {
        const node = container.childNodes[index];
        if (node !== undefined) {
            mutations.push([node, action]);
        }
    }

    for (const [node, action] of mutations) {
        if (action === 'delete') {
            node.remove();
        } else if (node.is('quote')) {
            node.firstChild.replaceData("''");
        }
    }

    if (container.type === 'heading-title') {
        guardHeadingEqualsBoundary(container);
    }
    container.normalize();
    return true;
};

/**
 * 移除 1–6 级 wikitext 章节标题中的冗余加粗标记（`'''`、`'''''` 与无属性 `<b>` / `<strong>`）。
 *
 * - 将成对的 `'''...'''` 与无属性 `<b>...</b>`、`<strong>...</strong>`（大小写不敏感）直接移除；
 * - 将成对粗斜体中的 `'''''` 降级为 `''`，保留斜体样式；
 * - 递归清理标题内直接渲染的内部/外部链接显示文本与无全局副作用的可见语言转换器输出段；
 * - `order: -10` 确保先于 `hygiene/redundant-link-pipe` 执行，使 `== [[页面|'''页面''']] ==` 可单遍收敛。
 *
 * **安全边界（`unsafe`）**：
 * - 在部分皮肤（如 Vector 2022 的 `h2`）中标题默认并非粗体，且移除加粗可能改变目录（TOC）样式、
 *   `<b>`/`<strong>` DOM 语义或标题内局部强调对比，因此标记为 `unsafe` 且默认关闭，须显式开启；
 * - 仅处理成对闭合的加粗标记，跳过未闭合/孤立标记、带属性的 `<b>`/`<strong>`、CSS `style` 样式与 HTML `<h1>`–`<h6>` 标题；
 * - 跳过可能引发单引号或行内语法粘连、导致容器变空或跨越嵌入控制标签的加粗对；
 *   若移除后 `heading-title` 首尾紧邻 `=`，自动补单空格防止标题层级粘连；
 * - 跳过所有扩展标签（含 `<ref>`、`<nowiki>`、`<pre>`、`<syntaxhighlight>`、`<poem>`、`<math>`）、
 *   模板/魔术字参数与 HTML 注释内部。
 */
export const redundantHeadingBold = defineRule({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'unsafe',
        phase: 'ast-fix',
        order: -10,
        defaultEnabled: false,
    },
    run({ root }): boolean {
        let changed = false;

        walkTokens(root, (token) => {
            if (token !== root && isProtectedContentNode(token)) {
                return false;
            }
            if (!token.is('heading')) {
                return true;
            }

            const containers: Token[] = [];
            collectEditableContainers(token.firstChild, containers);
            for (const container of containers) {
                if (cleanContainer(container)) {
                    changed = true;
                }
            }
            // 已按白名单处理完当前标题的直接与嵌套容器，无需再向下重复遍历。
            return false;
        });

        return changed;
    },
});
