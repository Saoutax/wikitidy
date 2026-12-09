import type { Token } from '../../core/types.js';
import { defineRule } from '../../core/define-rule.js';
import type { LineItem, LogicalLine } from '../../utils/top-level-lines.js';
import {
    compactParts,
    findProtectedPrefixEnd,
    hasIncludeControlTag,
    isBlankLine,
    isBlankOrEmptyLine,
    isHorizontalWhitespaceOnly,
    isPreformattedLine,
    splitTopLevelLines,
    stripItemsFromMixedLine,
} from '../../utils/top-level-lines.js';

const RULE_ID = 'hygiene/duplicate-category';

type CategoryLineItem = LineItem<'category'>;
type CategoryLogicalLine = LogicalLine<'category'>;

type SortKeyInfo =
    | { readonly kind: 'empty'; readonly value: '' }
    | { readonly kind: 'value'; readonly value: string }
    | { readonly kind: 'dynamic' };

interface CategoryOccurrence {
    readonly token: Token;
    readonly sortKey: SortKeyInfo;
    readonly removable: boolean;
}

const isCategoryItem = (item: CategoryLineItem): boolean => item.kind === 'category';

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
        const entry = occurrences[i];
        if (entry === undefined) {
            continue;
        }
        const { sortKey } = entry;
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
        const entry = occurrences[i];
        if (entry?.removable) {
            tokensToRemove.add(entry.token);
        }
    }

    // 在等价候选区间 `[keepCandidatesStart, occurrences.length)` 内选定唯一保留项：
    // 若存在不可移除项（如位于行首受保护前缀或 `<pre>` 行），优先保留其中第一条，避免残留多余副本。
    let keepIndex = keepCandidatesStart;
    for (let i = keepCandidatesStart; i < occurrences.length; i++) {
        const entry = occurrences[i];
        if (entry !== undefined && !entry.removable) {
            keepIndex = i;
            break;
        }
    }

    for (let i = keepCandidatesStart; i < occurrences.length; i++) {
        if (i === keepIndex) {
            continue;
        }
        const entry = occurrences[i];
        if (entry?.removable) {
            tokensToRemove.add(entry.token);
        }
    }
};

/**
 * 移除文档顶层中语义等价的重复分类，并在删除位置做局部空行与相邻空白善后。
 *
 * **安全边界（`safe`）**：
 * - 依据 `wikiparser-node` 的 `CategoryToken.link`（`Title`）判断分类是否等价，自动遵循
 *   调用方的 `Parser.config`（命名空间别名、下划线/空格归一化与 `capitalLinks`）；
 * - 严格遵守 MediaWiki 后者覆盖前者语义：
 *   - 均无/空 `sortKey` 或 `sortKey` 完全相同时，保留最早出现的条目；
 *   - 无/空 `sortKey` 在前且后续存在唯一非空 `sortKey` 时，移除前面的无 `sortKey` 条目并保留最早出现的带 `sortKey` 条目；
 *   - 非空 `sortKey` 后再次出现无/空 `sortKey`，或存在多个不同非空 `sortKey`，或含动态目标/`sortKey` 时整组跳过；
 * - 仅处理顶层分类；整页含 `<noinclude>` / `<includeonly>` / `<onlyinclude>` 时整页跳过；
 * - 移除纯分类行时不留空行，仅在本次删除位置局部收口拼接出的多余空行或首尾孤立空行；
 *   保护 `<pre>` 行、行首块级语法以及移除后会暴露到逻辑行首的非文本节点（如模板、魔术字、链接等）。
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
        const lines = splitTopLevelLines<'category'>(root, (token) =>
            token.is('category') ? 'category' : 'other',
        );

        const groups = new Map<string, CategoryOccurrence[]>();
        for (const line of lines) {
            const preformatted = isPreformattedLine(line);
            const protectedPrefixEnd = preformatted
                ? line.items.length
                : findProtectedPrefixEnd(line.items, isCategoryItem);

            for (let i = 0; i < line.items.length; i++) {
                const item = line.items[i];
                if (item === undefined || item.kind !== 'category') {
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

        const keptLines: CategoryLogicalLine[] = [];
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
                items: stripItemsFromMixedLine(
                    line.items,
                    (item) => item.kind === 'category' && tokensToRemove.has(item.token),
                ),
                endedByNewline: line.endedByNewline,
            });
        }

        // 仅当文档最末尾确实有纯分类行被移除时，收口因此新露出的末尾孤立空行。
        if (removedTrailingLine) {
            while (keptLines.length > 0) {
                const last = keptLines[keptLines.length - 1];
                if (last !== undefined && isBlankOrEmptyLine(last)) {
                    keptLines.pop();
                } else {
                    break;
                }
            }
        }

        const rawParts: Array<Token | string> = [];
        for (let i = 0; i < keptLines.length; i++) {
            const line = keptLines[i];
            if (line === undefined) {
                continue;
            }
            for (const item of line.items) {
                rawParts.push(item.kind === 'text' ? item.value : item.token);
            }
            if (line.endedByNewline && i < keptLines.length - 1) {
                rawParts.push('\n');
            }
        }

        if (hasTrailingNewline && rawParts.length > 0) {
            const lastPart = rawParts[rawParts.length - 1];
            if (lastPart !== undefined) {
                const lastText = typeof lastPart === 'string' ? lastPart : lastPart.toString();
                if (!lastText.endsWith('\n')) {
                    rawParts.push('\n');
                }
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
