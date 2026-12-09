import type { Token } from '../core/types.js';
import { walkTokens } from './ast.js';

/** 逻辑行中的纯文本片段项。 */
export interface TextLineItem {
    readonly kind: 'text';
    value: string;
}

/** 逻辑行中的普通非目标节点项。 */
export interface OtherLineItem {
    readonly kind: 'other';
    readonly token: Token;
}

/** 逻辑行中带有特定分类标记的目标节点项（如 `category`、`langlink`）。 */
export interface TaggedLineItem<TKind extends string> {
    readonly kind: TKind;
    readonly token: Token;
}

/** 顶层逻辑行中的单个元素项。 */
export type LineItem<TKind extends string = never> =
    | TextLineItem
    | OtherLineItem
    | TaggedLineItem<TKind>;

/** 按顶层 `\n` 切分出的逻辑行结构。 */
export interface LogicalLine<TKind extends string = never> {
    items: Array<LineItem<TKind>>;
    endedByNewline: boolean;
}

/** 嵌入控制标签节点类型；出现任一此类节点即视为模板/可嵌入页面，整页跳过。 */
export const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set([
    'include',
    'noinclude',
    'onlyinclude',
]);

/** 会触发 MediaWiki 行首块级语法的前缀（列表、定义列表、标题、水平线、表格）。 */
export const LINE_START_BLOCK_SYNTAX = /^(?:[*#;:=]|----|\{\|)/u;

/** 判断字符串是否仅包含 ASCII 水平空白（空格与制表符）。 */
export const isHorizontalWhitespaceOnly = (text: string): boolean => /^[ \t]*$/u.test(text);

/** 检查文档中是否存在 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 嵌入控制标签。 */
export const hasIncludeControlTag = (root: Token): boolean => {
    let found = false;
    walkTokens(root, (token) => {
        if (INCLUDE_CONTROL_TYPES.has(token.type)) {
            found = true;
            return false;
        }
        return !found;
    });
    return found;
};

/**
 * 将 `root.childNodes` 按顶层 `\n` 切分为逻辑行。
 *
 * 调用方通过 `classifyToken` 指定需要特殊归类的顶层非文本节点，其余节点记为 `'other'`。
 */
export const splitTopLevelLines = <TKind extends string>(
    root: Token,
    classifyToken: (token: Token) => TKind | 'other',
): Array<LogicalLine<TKind>> => {
    let current: LogicalLine<TKind> = { items: [], endedByNewline: false };
    const lines: Array<LogicalLine<TKind>> = [current];

    for (const child of root.childNodes) {
        if (child.type === 'text') {
            const segments = child.data.split('\n');
            for (let i = 0; i < segments.length; i++) {
                const segment = segments[i];
                if (segment !== undefined && segment.length > 0) {
                    current.items.push({ kind: 'text', value: segment });
                }
                if (i < segments.length - 1) {
                    current.endedByNewline = true;
                    current = { items: [], endedByNewline: false };
                    lines.push(current);
                }
            }
            continue;
        }

        const kind = classifyToken(child);
        if (kind === 'other') {
            current.items.push({ kind: 'other', token: child });
            // 如 `heading` 的 `heading-trail` 自带末尾换行时，其后的节点位于新行行首。
            if (child.toString().endsWith('\n')) {
                current = { items: [], endedByNewline: false };
                lines.push(current);
            }
        } else {
            current.items.push({ kind, token: child });
        }
    }

    return lines;
};

/** 判断逻辑行中的元素项是否为纯文本项。 */
const isTextItem = <TKind extends string>(item: LineItem<TKind>): item is TextLineItem =>
    item.kind === 'text';

/** 判断逻辑行中的元素项是否为普通非目标节点项。 */
const isOtherItem = <TKind extends string>(item: LineItem<TKind>): item is OtherLineItem =>
    item.kind === 'other';

/** 判断逻辑行是否仅含水平空白或完全为空（不区分是否以换行结束）。 */
export const isBlankOrEmptyLine = <TKind extends string>(line: LogicalLine<TKind>): boolean =>
    line.items.every((item) => isTextItem(item) && isHorizontalWhitespaceOnly(item.value));

/** 判断逻辑行是否为以换行符结束的空行/纯水平空白行。 */
export const isBlankLine = <TKind extends string>(line: LogicalLine<TKind>): boolean =>
    line.endedByNewline && isBlankOrEmptyLine(line);

/** 判断逻辑行是否以 ASCII 空格开头（触发 MediaWiki 缩进 `<pre>` 块）。 */
export const isPreformattedLine = <TKind extends string>(line: LogicalLine<TKind>): boolean => {
    const [first] = line.items;
    return first !== undefined && isTextItem(first) && first.value.startsWith(' ');
};

/** 判断已保留前缀是否仍处于逻辑行首（为空或仅含 HTML 注释）。 */
export const isAtLogicalLineStart = <TKind extends string>(
    kept: ReadonlyArray<LineItem<TKind>>,
): boolean => kept.every((item) => isOtherItem(item) && item.token.type === 'comment');

/**
 * 计算逻辑行首受保护前缀的结束下标（半开区间 `[0, protectedEnd)`）。
 *
 * 跳过行首纯水平空白、HTML 注释与目标节点后：
 * - 若新露出的节点是非文本节点（如模板、解析器函数、参数、标签或链接），为防止模板/动态节点
 *   展开后在逻辑行首触发块级语法或改变渲染语义，保守保护整个行首前缀；
 * - 若新露出的文本在剥离行首水平空白后会触发 MediaWiki 行首块级语法
 *   （`*`、`#`、`;`、`:`、`=`、`----`、`{|`），同样保护整个行首前缀。
 */
export const findProtectedPrefixEnd = <TKind extends string>(
    items: ReadonlyArray<LineItem<TKind>>,
    isTarget: (item: LineItem<TKind>) => boolean,
): number => {
    let seenTarget = false;
    let i = 0;

    for (; i < items.length; i++) {
        const item = items[i];
        if (item === undefined) {
            break;
        }
        if (isTarget(item)) {
            seenTarget = true;
            continue;
        }
        if (isTextItem(item) && isHorizontalWhitespaceOnly(item.value)) {
            continue;
        }
        if (isOtherItem(item) && item.token.type === 'comment') {
            continue;
        }
        break;
    }

    if (!seenTarget || i >= items.length) {
        return 0;
    }

    const exposed = items[i];
    if (exposed === undefined) {
        return 0;
    }
    if (!isTextItem(exposed)) {
        return i;
    }

    const leadingTrimmed = exposed.value.replace(/^[ \t]+/u, '');
    return LINE_START_BLOCK_SYNTAX.test(leadingTrimmed) ? i : 0;
};

/**
 * 从混合行中移除满足 `shouldRemove` 的节点，同时清理相邻水平空白：
 * - 节点两侧均有水平空白时合并为单个空格；
 * - 位于逻辑行首（含仅前置 HTML 注释）的节点移除后，剥离新露出的行首水平空白（避免意外触发 `<pre>`）；
 * - 位于行尾的节点移除后，剥离新露出的行尾水平空白。
 */
export const stripItemsFromMixedLine = <TKind extends string>(
    items: ReadonlyArray<LineItem<TKind>>,
    shouldRemove: (item: LineItem<TKind>, index: number) => boolean,
): Array<LineItem<TKind>> => {
    const kept: Array<LineItem<TKind>> = [];
    let removedSinceLastKept = false;
    let removedAtLineStart = false;

    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item === undefined) {
            continue;
        }
        if (shouldRemove(item, i)) {
            if (isAtLogicalLineStart(kept)) {
                removedAtLineStart = true;
            }
            removedSinceLastKept = true;
            continue;
        }

        if (isTextItem(item)) {
            let { value } = item;
            if (isAtLogicalLineStart(kept) && removedAtLineStart) {
                value = value.replace(/^[ \t]+/u, '');
                removedAtLineStart = false;
            } else if (removedSinceLastKept) {
                const prev = kept[kept.length - 1];
                if (
                    prev !== undefined &&
                    isTextItem(prev) &&
                    /[ \t]+$/u.test(prev.value) &&
                    /^[ \t]+/u.test(value)
                ) {
                    prev.value = prev.value.replace(/[ \t]+$/u, ' ');
                    value = value.replace(/^[ \t]+/u, '');
                }
            }
            removedSinceLastKept = false;
            if (value.length > 0) {
                const prev = kept[kept.length - 1];
                if (prev !== undefined && isTextItem(prev)) {
                    prev.value += value;
                } else {
                    kept.push({ kind: 'text', value });
                }
            }
            continue;
        }

        removedSinceLastKept = false;
        if (!(isOtherItem(item) && item.token.type === 'comment')) {
            removedAtLineStart = false;
        }
        kept.push(item);
    }

    if (removedSinceLastKept) {
        const last = kept[kept.length - 1];
        if (last !== undefined && isTextItem(last)) {
            last.value = last.value.replace(/[ \t]+$/u, '');
            if (last.value.length === 0) {
                kept.pop();
            }
        }
    }

    return kept;
};

/** 合并相邻字符串片段，跳过空字符串，得到可直接用于 `root.append()` 的序列。 */
export const compactParts = (parts: ReadonlyArray<Token | string>): Array<Token | string> => {
    const result: Array<Token | string> = [];
    for (const part of parts) {
        if (typeof part === 'string') {
            if (part.length === 0) {
                continue;
            }
            const prev = result[result.length - 1];
            if (typeof prev === 'string') {
                result[result.length - 1] = prev + part;
            } else {
                result.push(part);
            }
        } else {
            result.push(part);
        }
    }
    return result;
};
