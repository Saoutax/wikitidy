import type { Token } from '../core/types.js';
import {
    INCLUDE_CONTROL_TYPES,
    isHorizontalWhitespaceOnly,
    nodeEndsWithNewline,
    someToken,
} from './ast.js';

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

/** 会触发 MediaWiki 行首块级语法的前缀（列表、定义列表、标题、水平线、表格）。 */
export const LINE_START_BLOCK_SYNTAX = /^(?:[*#;:=]|----|\{\|)/u;

/** 检查文档中是否存在 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 嵌入控制标签。 */
export const hasIncludeControlTag = (root: Token): boolean =>
    someToken(root, token => INCLUDE_CONTROL_TYPES.has(token.type), true);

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
            if (nodeEndsWithNewline(child)) {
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
    line.items.every(item => isTextItem(item) && isHorizontalWhitespaceOnly(item.value));

/** 判断逻辑行是否为以换行符结束的空行/纯水平空白行。 */
export const isBlankLine = <TKind extends string>(line: LogicalLine<TKind>): boolean =>
    line.endedByNewline && isBlankOrEmptyLine(line);

/** 判断逻辑行是否以 ASCII 空格开头（触发 MediaWiki 缩进 `<pre>` 块）。 */
export const isPreformattedLine = <TKind extends string>(line: LogicalLine<TKind>): boolean => {
    const first = line.items.find(item => !(isOtherItem(item) && item.token.type === 'comment'));
    return first !== undefined && isTextItem(first) && first.value.startsWith(' ');
};

/**
 * 计算逻辑行首受保护前缀的结束下标（半开区间 `[0, protectedEnd)`）。
 *
 * 跳过行首纯水平空白、HTML 注释与目标节点后：
 * - 若新露出的节点是非文本节点（如模板、解析器函数、参数、标签或链接），保守保护整个行首前缀；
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

/** 行内分隔符、实体与媒体维基魔术链接都可能在移除中间节点后跨边界匹配。 */
const INLINE_SYNTAX_AT_END =
    /[[\]{}'<>_~&:;/=-]$|&(?:#\w*|[a-z]\w*)$|(?:^|\W)(?:ISBN|ISB|IS|I|RFC|RF|R|PMID|PMI|PM|P)$/iu;
const INLINE_SYNTAX_AT_START = /^[[\]{}'<>_~&:;/=-]/u;

/** 判断移除元数据后是否会露出潜在标题，或把相邻片段粘成新的行内语法。 */
export const hasHazardousMetadataRemoval = <TKind extends string>(
    { items }: LogicalLine<TKind>,
    isTarget: (item: LineItem<TKind>) => boolean,
): boolean => {
    let previous: LineItem<TKind> | undefined;
    let removed = false;
    let startsWithEquals = false;
    let hasTarget = false;

    for (const item of items) {
        if (isTarget(item)) {
            hasTarget = true;
            removed = true;
            continue;
        }
        if (isOtherItem(item) && item.token.type === 'comment') {
            continue;
        }
        if (previous === undefined) {
            startsWithEquals = isTextItem(item) && /^[ \t]*=/u.test(item.value);
        } else if (removed) {
            const left = isTextItem(previous) ? previous.value : undefined;
            const right = isTextItem(item) ? item.value : undefined;
            if (
                !/[ \t]$/u.test(left ?? '') &&
                !/^[ \t]/u.test(right ?? '') &&
                (left === undefined ||
                    right === undefined ||
                    INLINE_SYNTAX_AT_END.test(left) ||
                    INLINE_SYNTAX_AT_START.test(right))
            ) {
                return true;
            }
        }
        previous = item;
        removed = false;
    }

    return hasTarget && startsWithEquals;
};

/**
 * 从混合行中移除满足 `shouldRemove` 的节点，同时清理相邻水平空白：
 * - 节点两侧均有水平空白时合并为单个空格；
 * - 位于逻辑行首（含仅前置 HTML 注释）的节点移除后，剥离新露出的行首水平空白（避免意外触发 `<pre>`）；
 * - 位于行尾的节点移除后，剥离新露出的行尾水平空白。
 */
export const stripItemsFromMixedLine = <TKind extends string>(
    items: ReadonlyArray<LineItem<TKind>>,
    shouldRemove: (item: LineItem<TKind>) => boolean,
): Array<LineItem<TKind>> => {
    const kept: Array<LineItem<TKind>> = [];
    let removedSinceLastKept = false;
    let removedAtLineStart = false;
    let atLineStart = true;

    for (const item of items) {
        if (shouldRemove(item)) {
            if (atLineStart) {
                removedAtLineStart = true;
            }
            removedSinceLastKept = true;
            continue;
        }

        if (isTextItem(item)) {
            let { value } = item;
            if (removedAtLineStart) {
                value = value.replace(/^[ \t]+/u, '');
                removedAtLineStart = false;
            } else if (removedSinceLastKept) {
                const prev = kept.at(-1);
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
                atLineStart = false;
                const prev = kept.at(-1);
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
            atLineStart = false;
        }
        kept.push(item);
    }

    if (removedSinceLastKept) {
        const last = kept.at(-1);
        if (last !== undefined && isTextItem(last)) {
            last.value = last.value.replace(/[ \t]+$/u, '');
            if (last.value.length === 0) {
                kept.pop();
            }
        }
    }

    return kept;
};

/** 顶层逻辑行裁剪结果。 */
export interface PruneLinesResult<TKind extends string> {
    readonly keptLines: Array<LogicalLine<TKind>>;
    /** 末尾是否存在被移除的纯目标行（其后不再有非空正文行）。 */
    readonly removedTrailingLine: boolean;
}

/**
 * 遍历逻辑行并移除满足 `shouldRemove` 的节点：
 * - 纯待移除目标行整行删除，并在删除点局部收口因相邻空行拼接产生的多余空行或文首孤立空行；
 * - 混合行仅剥离待移除节点并规范化相邻水平空白。
 */
export const pruneLogicalLines = <TKind extends string>(
    lines: ReadonlyArray<LogicalLine<TKind>>,
    shouldRemove: (item: LineItem<TKind>) => boolean,
): PruneLinesResult<TKind> => {
    const keptLines: Array<LogicalLine<TKind>> = [];
    let pendingCollapseAfterRemovedLine = false;
    let removedTrailingLine = false;

    for (const line of lines) {
        let hasRemoved = false;
        let isPureRemovedLine = true;

        for (const item of line.items) {
            if (shouldRemove(item)) {
                hasRemoved = true;
            } else if (!(isTextItem(item) && isHorizontalWhitespaceOnly(item.value))) {
                isPureRemovedLine = false;
            }
        }

        if (!hasRemoved) {
            if (pendingCollapseAfterRemovedLine && isBlankLine(line)) {
                const prevKept = keptLines.at(-1);
                if (
                    !isPreformattedLine(line) &&
                    (prevKept === undefined || isBlankLine(prevKept))
                ) {
                    pendingCollapseAfterRemovedLine = false;
                    continue;
                }
            }
            pendingCollapseAfterRemovedLine = false;
            if (!isBlankOrEmptyLine(line)) {
                removedTrailingLine = false;
            }
            keptLines.push(line);
            continue;
        }

        if (isPureRemovedLine) {
            pendingCollapseAfterRemovedLine = true;
            removedTrailingLine = true;
            continue;
        }

        removedTrailingLine = false;
        pendingCollapseAfterRemovedLine = false;
        keptLines.push({
            items: stripItemsFromMixedLine(line.items, shouldRemove),
            endedByNewline: line.endedByNewline,
        });
    }

    return { keptLines, removedTrailingLine };
};

/** 原地裁掉逻辑行列表末尾连续的纯空白行与空行。 */
export const trimTrailingBlankLines = <TKind extends string>(
    lines: Array<LogicalLine<TKind>>,
): void => {
    while (lines.length > 0) {
        const last = lines.at(-1);
        if (last !== undefined && isBlankOrEmptyLine(last) && !isPreformattedLine(last)) {
            lines.pop();
        } else {
            break;
        }
    }
};

/** 将逻辑行列表展平为可直接用于 `compactParts` 的 `Token | string` 序列（不含文末多余换行）。 */
export const serializeLogicalLines = <TKind extends string>(
    lines: ReadonlyArray<LogicalLine<TKind>>,
): Array<Token | string> => {
    const parts: Array<Token | string> = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line === undefined) {
            continue;
        }
        for (const item of line.items) {
            parts.push(isTextItem(item) ? item.value : item.token);
        }
        if (line.endedByNewline && i < lines.length - 1) {
            parts.push('\n');
        }
    }
    return parts;
};

/** 合并相邻字符串片段，跳过空字符串，得到可直接用于 `root.append()` 的序列。 */
export const compactParts = (parts: ReadonlyArray<Token | string>): Array<Token | string> => {
    const result: Array<Token | string> = [];
    for (const part of parts) {
        if (typeof part === 'string') {
            if (part.length === 0) {
                continue;
            }
            const prev = result.at(-1);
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
