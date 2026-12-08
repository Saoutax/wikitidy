import type { Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import { walkTokens } from '../../utils/ast.js';

const RULE_ID = 'hygiene/duplicate-category';

type LineItem =
    | { readonly kind: 'text'; value: string }
    | { readonly kind: 'other'; readonly token: Token }
    | { readonly kind: 'category'; readonly token: Token };

interface LogicalLine {
    items: LineItem[];
    endedByNewline: boolean;
}

type SortKeyInfo =
    | { readonly kind: 'empty'; readonly value: '' }
    | { readonly kind: 'value'; readonly value: string }
    | { readonly kind: 'dynamic' };

interface CategoryOccurrence {
    readonly token: Token;
    readonly sortKey: SortKeyInfo;
    readonly removable: boolean;
}

/** 嵌入控制标签节点类型；出现任一此类节点即视为模板/可嵌入页面，整页跳过。 */
const INCLUDE_CONTROL_TYPES: ReadonlySet<string> = new Set(['include', 'noinclude', 'onlyinclude']);

/** 会触发 MediaWiki 行首块级语法的前缀（列表、定义列表、标题、水平线、表格）。 */
const LINE_START_BLOCK_SYNTAX = /^(?:[*#;:=]|----|\{\|)/u;

const isHorizontalWhitespaceOnly = (text: string): boolean => /^[ \t]*$/u.test(text);

/** 检查文档中是否存在 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 嵌入控制标签。 */
const hasIncludeControlTag = (root: Token): boolean => {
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

/** 将 `root.childNodes` 按顶层 `\n` 切分为逻辑行。 */
const splitTopLevelLines = (root: Token): LogicalLine[] => {
    const lines: LogicalLine[] = [{ items: [], endedByNewline: false }];
    let current = lines[0]!;

    for (const child of root.childNodes) {
        if (child.type === 'text') {
            const segments = child.data.split('\n');
            for (let i = 0; i < segments.length; i++) {
                const segment = segments[i]!;
                if (segment.length > 0) {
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

        if (child.is('category')) {
            current.items.push({ kind: 'category', token: child });
        } else {
            current.items.push({ kind: 'other', token: child });
            // 如 `heading` 的 `heading-trail` 自带末尾换行时，其后的节点位于新行行首。
            if (child.toString().endsWith('\n')) {
                current = { items: [], endedByNewline: false };
                lines.push(current);
            }
        }
    }

    return lines;
};

const isBlankOrEmptyLine = (line: LogicalLine): boolean =>
    line.items.every((item) => item.kind === 'text' && isHorizontalWhitespaceOnly(item.value));

const isBlankLine = (line: LogicalLine): boolean => line.endedByNewline && isBlankOrEmptyLine(line);

const isPreformattedLine = (line: LogicalLine): boolean => {
    const [first] = line.items;
    return first !== undefined && first.kind === 'text' && first.value.startsWith(' ');
};

const isAtLogicalLineStart = (kept: readonly LineItem[]): boolean =>
    kept.every((item) => item.kind === 'other' && item.token.type === 'comment');

/**
 * 计算逻辑行首受保护前缀的结束下标（半开区间 `[0, protectedEnd)`）。
 *
 * 跳过行首纯水平空白、HTML 注释与分类节点后，若新露出的文本在剥离行首水平空白后
 * 会触发 MediaWiki 行首块级语法（`*`、`#`、`;`、`:`、`=`、`----`、`{|`），
 * 则将该前缀中的所有分类标记为不可移除，避免改变渲染语义。
 */
const findProtectedPrefixEnd = (items: readonly LineItem[]): number => {
    let seenCategory = false;
    let i = 0;

    for (; i < items.length; i++) {
        const item = items[i]!;
        if (item.kind === 'category') {
            seenCategory = true;
            continue;
        }
        if (item.kind === 'text' && isHorizontalWhitespaceOnly(item.value)) {
            continue;
        }
        if (item.kind === 'other' && item.token.type === 'comment') {
            continue;
        }
        break;
    }

    if (!seenCategory || i >= items.length) {
        return 0;
    }

    const exposed = items[i]!;
    if (exposed.kind === 'text') {
        const leadingTrimmed = exposed.value.replace(/^[ \t]+/u, '');
        if (LINE_START_BLOCK_SYNTAX.test(leadingTrimmed)) {
            return i;
        }
    }
    return 0;
};

/**
 * 提取顶层分类节点的规范化分类键（`link.title`）与 `sortKey` 信息。
 *
 * 目标含非纯文本子节点、标题无效、跨维基或含 `#fragment` 时返回 `undefined`（不参与去重）。
 */
const extractCategoryKeyAndSortKey = (
    token: Token,
): { readonly key: string; readonly sortKey: SortKeyInfo } | undefined => {
    if (!token.is('category')) {
        return undefined;
    }
    const target = token.firstChild;
    if (
        target.childNodes.length === 0 ||
        !target.childNodes.every((child) => child.type === 'text')
    ) {
        return undefined;
    }

    const { link } = token;
    if (!link.valid || link.interwiki.length > 0 || link.fragment !== undefined) {
        return undefined;
    }

    const [, sortNode] = token.childNodes;
    let sortKey: SortKeyInfo;
    if (sortNode === undefined || sortNode.childNodes.length === 0) {
        sortKey = { kind: 'empty', value: '' };
    } else if (sortNode.childNodes.every((child) => child.type === 'text')) {
        // 利用 `CategoryToken.sortkey` 做 HTML 实体解码，且保留空格（如 `| ` 置顶排序）不做 trim。
        const decoded = token.sortkey ?? '';
        sortKey =
            decoded.length === 0 ? { kind: 'empty', value: '' } : { kind: 'value', value: decoded };
    } else {
        sortKey = { kind: 'dynamic' };
    }

    return { key: link.title, sortKey };
};

/**
 * 从同一分类的所有出现记录中计算可安全移除的节点集合。
 *
 * 严格遵循 MediaWiki 后者覆盖前者语义与 `safety: 'safe'` 边界：
 * - 组内任一条含动态 `sortKey` 时整组跳过；
 * - 全部无/空 `sortKey` 时仅保留一条（优先保留首条不可移除项，否则首条）；
 * - 存在非空 `sortKey` 时，仅当所有非空 `sortKey` 一致且其后不再出现无/空 `sortKey` 时才去重：
 *   移除前面的无/空 `sortKey` 项，并在后面的非空 `sortKey` 项中保留一条。
 */
const collectRemovableInGroup = (
    occurrences: readonly CategoryOccurrence[],
    tokensToRemove: Set<Token>,
): void => {
    if (occurrences.length < 2) {
        return;
    }

    let expectedValue: string | undefined;
    let firstValueIndex = -1;

    for (let i = 0; i < occurrences.length; i++) {
        const { sortKey } = occurrences[i]!;
        if (sortKey.kind === 'dynamic') {
            return;
        }
        if (sortKey.kind === 'value') {
            if (expectedValue === undefined) {
                expectedValue = sortKey.value;
                firstValueIndex = i;
            } else if (sortKey.value !== expectedValue) {
                // 存在多个不同的非空 sortKey：保守跳过整组。
                return;
            }
        } else if (firstValueIndex !== -1) {
            // 非空 sortKey 后又出现无/空 sortKey：后者会用默认排序覆盖前者，保守跳过整组。
            return;
        }
    }

    const keepCandidatesStart = firstValueIndex === -1 ? 0 : firstValueIndex;

    // 移除位于首个有效非空 sortKey 之前的全部可移除无/空 sortKey 条目。
    for (let i = 0; i < keepCandidatesStart; i++) {
        const entry = occurrences[i]!;
        if (entry.removable) {
            tokensToRemove.add(entry.token);
        }
    }

    // 在等价候选区间 `[keepCandidatesStart, occurrences.length)` 内选定唯一保留项：
    // 若存在不可移除项（如位于行首块级语法前缀或 `<pre>` 行），优先保留其中第一条，避免残留多余副本。
    let keepIndex = keepCandidatesStart;
    for (let i = keepCandidatesStart; i < occurrences.length; i++) {
        if (!occurrences[i]!.removable) {
            keepIndex = i;
            break;
        }
    }

    for (let i = keepCandidatesStart; i < occurrences.length; i++) {
        if (i === keepIndex) {
            continue;
        }
        const entry = occurrences[i]!;
        if (entry.removable) {
            tokensToRemove.add(entry.token);
        }
    }
};

/**
 * 从混合行中移除待删分类节点，同时清理相邻水平空白：
 * - 节点两侧均有水平空白时合并为单个空格；
 * - 位于逻辑行首（含仅前置 HTML 注释）的节点移除后，剥离新露出的行首水平空白（避免意外触发 `<pre>`）；
 * - 位于行尾的节点移除后，剥离新露出的行尾水平空白。
 */
const stripRemovedCategoriesFromMixedLine = (
    items: readonly LineItem[],
    tokensToRemove: ReadonlySet<Token>,
): LineItem[] => {
    const kept: LineItem[] = [];
    let removedSinceLastKept = false;
    let removedAtLineStart = false;

    for (const item of items) {
        if (item.kind === 'category' && tokensToRemove.has(item.token)) {
            if (isAtLogicalLineStart(kept)) {
                removedAtLineStart = true;
            }
            removedSinceLastKept = true;
            continue;
        }

        if (item.kind === 'text') {
            let { value } = item;
            if (isAtLogicalLineStart(kept) && removedAtLineStart) {
                value = value.replace(/^[ \t]+/u, '');
                removedAtLineStart = false;
            } else if (removedSinceLastKept) {
                const prev = kept[kept.length - 1];
                if (
                    prev !== undefined &&
                    prev.kind === 'text' &&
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
                if (prev !== undefined && prev.kind === 'text') {
                    prev.value += value;
                } else {
                    kept.push({ kind: 'text', value });
                }
            }
            continue;
        }

        removedSinceLastKept = false;
        if (!(item.kind === 'other' && item.token.type === 'comment')) {
            removedAtLineStart = false;
        }
        kept.push(item);
    }

    if (removedSinceLastKept) {
        const last = kept[kept.length - 1];
        if (last !== undefined && last.kind === 'text') {
            last.value = last.value.replace(/[ \t]+$/u, '');
            if (last.value.length === 0) {
                kept.pop();
            }
        }
    }

    return kept;
};

/** 合并相邻字符串片段，跳过空字符串，得到可直接用于 `root.append()` 的序列。 */
const compactParts = (parts: ReadonlyArray<Token | string>): Array<Token | string> => {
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

/**
 * 移除文档顶层中语义等价的重复分类，并在删除位置做局部空行与相邻空白善后。
 *
 * - 依据 `wikiparser-node` 的 `CategoryToken.link`（`Title`）判断分类是否等价，自动遵循
 *   调用方的 `Parser.config`（命名空间别名、下划线/空格归一化与 `capitalLinks`）。
 * - 严格遵守 MediaWiki 后者覆盖前者语义：
 *   - 均无/空 `sortKey` 或 `sortKey` 完全相同时，保留最早出现的条目；
 *   - 无/空 `sortKey` 在前且后续存在唯一非空 `sortKey` 时，移除前面的无 `sortKey` 条目并保留最早出现的带 `sortKey` 条目；
 *   - 非空 `sortKey` 后再次出现无/空 `sortKey`，或存在多个不同非空 `sortKey`，或含动态目标/`sortKey` 时整组跳过。
 * - 仅处理顶层分类；整页含 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 时整页跳过。
 * - 移除纯分类行时不留空行，且仅在本次删除位置局部收口拼接出的多余空行或首尾孤立空行，不改动文档其他位置原有的空行；
 *   保护 `<pre>` 行与行首块级语法。
 */
export const duplicateCategory = defineRule({
    meta: {
        id: RULE_ID,
        category: 'hygiene',
        safety: 'safe',
        phase: 'ast-fix',
        defaultEnabled: true,
    },
    run({ root }): boolean {
        if (hasIncludeControlTag(root)) {
            return false;
        }

        const originalCode = root.toString();
        const hasTrailingNewline = originalCode.endsWith('\n');
        const lines = splitTopLevelLines(root);

        const groups = new Map<string, CategoryOccurrence[]>();
        for (const line of lines) {
            const preformatted = isPreformattedLine(line);
            const protectedPrefixEnd = preformatted
                ? line.items.length
                : findProtectedPrefixEnd(line.items);

            for (let i = 0; i < line.items.length; i++) {
                const item = line.items[i]!;
                if (item.kind !== 'category') {
                    continue;
                }
                const info = extractCategoryKeyAndSortKey(item.token);
                if (info === undefined) {
                    continue;
                }
                const occurrence: CategoryOccurrence = {
                    token: item.token,
                    sortKey: info.sortKey,
                    removable: !preformatted && i >= protectedPrefixEnd,
                };
                const existing = groups.get(info.key);
                if (existing !== undefined) {
                    existing.push(occurrence);
                } else {
                    groups.set(info.key, [occurrence]);
                }
            }
        }

        const tokensToRemove = new Set<Token>();
        for (const occurrences of groups.values()) {
            collectRemovableInGroup(occurrences, tokensToRemove);
        }

        if (tokensToRemove.size === 0) {
            return false;
        }

        const keptLines: LogicalLine[] = [];
        let pendingCollapseAfterRemovedLine = false;
        let removedLeadingOnlyLines = true;
        let removedTrailingLine = false;

        for (const line of lines) {
            const hasRemoved = line.items.some(
                (item) => item.kind === 'category' && tokensToRemove.has(item.token),
            );

            if (!hasRemoved) {
                if (pendingCollapseAfterRemovedLine && isBlankLine(line)) {
                    const prevKept = keptLines[keptLines.length - 1];
                    if (prevKept === undefined || isBlankLine(prevKept)) {
                        pendingCollapseAfterRemovedLine = false;
                        continue;
                    }
                }
                pendingCollapseAfterRemovedLine = false;
                if (!isBlankOrEmptyLine(line)) {
                    removedLeadingOnlyLines = false;
                    removedTrailingLine = false;
                }
                keptLines.push(line);
                continue;
            }

            const isPureRemovedLine = line.items.every(
                (item) =>
                    (item.kind === 'category' && tokensToRemove.has(item.token)) ||
                    (item.kind === 'text' && isHorizontalWhitespaceOnly(item.value)),
            );

            if (isPureRemovedLine) {
                if (removedLeadingOnlyLines || keptLines.length > 0) {
                    pendingCollapseAfterRemovedLine = true;
                }
                removedTrailingLine = true;
                continue;
            }

            removedLeadingOnlyLines = false;
            removedTrailingLine = false;
            pendingCollapseAfterRemovedLine = false;
            keptLines.push({
                items: stripRemovedCategoriesFromMixedLine(line.items, tokensToRemove),
                endedByNewline: line.endedByNewline,
            });
        }

        // 仅当文档最末尾确实有纯分类行被移除时，收口因此新露出的末尾孤立空行。
        if (removedTrailingLine) {
            while (keptLines.length > 0 && isBlankOrEmptyLine(keptLines[keptLines.length - 1]!)) {
                keptLines.pop();
            }
        }

        const rawParts: Array<Token | string> = [];
        for (let i = 0; i < keptLines.length; i++) {
            const line = keptLines[i]!;
            for (const item of line.items) {
                rawParts.push(item.kind === 'text' ? item.value : item.token);
            }
            if (line.endedByNewline && i < keptLines.length - 1) {
                rawParts.push('\n');
            }
        }

        if (hasTrailingNewline && rawParts.length > 0) {
            const lastPart = rawParts[rawParts.length - 1]!;
            const lastText = typeof lastPart === 'string' ? lastPart : lastPart.toString();
            if (!lastText.endsWith('\n')) {
                rawParts.push('\n');
            }
        }

        const finalParts = compactParts(rawParts);
        const nextCode = finalParts
            .map((part) => (typeof part === 'string' ? part : part.toString()))
            .join('');
        if (nextCode === originalCode) {
            return false;
        }

        for (let i = root.childNodes.length - 1; i >= 0; i--) {
            root.childNodes[i]?.remove();
        }
        root.append(...finalParts);
        root.normalize();
        return true;
    },
});
